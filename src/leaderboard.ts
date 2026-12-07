import type { Database } from 'bun:sqlite';
import type { Room } from './room.js';
import type { PartySnapshot } from './room-types.js';

/** The same match-level gate is used by the public leaderboard and the party UI. */
function leaderboardExclusion(room: Room): string | null {
  if (room.config.mapSource !== 'random') {
    return 'Custom playlists do not count toward the leaderboard.';
  }
  if (room.config.courseVoting) {
    return 'Course voting makes this match ineligible.';
  }
  if (room.phase === 'lobby') {
    return [...room.players.values()].some((player) => player.hostSpectator || player.puttingLocked)
      ? 'A host-assigned spectator or putting-locked player prevents leaderboard scores.'
      : null;
  }
  if (!room.recordEligible) {
    return 'A restricted player or gameplay-changing host action made this match ineligible.';
  }
  if (
    room.roundHistory.length > room.config.holes ||
    !room.roundHistory.every(
      (round, index) => round.status === 'completed' && round.index === index,
    )
  ) {
    return 'A hole was skipped, ended early, or recorded out of order.';
  }
  if (room.phase === 'final' && room.roundHistory.length !== room.config.holes) {
    return 'The match ended before every hole was completed.';
  }
  return null;
}

/** A player must have a valid holed score on every round played so far. */
function qualifyingRows(room: Room, uid: string) {
  const rows = room.roundHistory.map((round) => round.rows.find((row) => row.uid === uid));
  return rows.every(
    (row) =>
      row?.status === 'holed' &&
      Number.isInteger(row.strokes) &&
      (row.strokes ?? 0) >= 1 &&
      typeof row.timeMs === 'number' &&
      Number.isFinite(row.timeMs) &&
      row.timeMs >= 0,
  )
    ? rows
    : null;
}

/** Before the match ends, eligibility is conditional on each player's finishes. */
export function leaderboardEligibility(room: Room): PartySnapshot['leaderboardEligibility'] {
  const exclusion = leaderboardExclusion(room);
  if (exclusion) {
    return { status: 'ineligible', detail: exclusion };
  }
  if (room.phase === 'final') {
    const qualified = eligibleScores(room).length;
    return qualified
      ? {
          status: 'qualified',
          detail: `${qualified} ${qualified === 1 ? 'player' : 'players'} qualified; only improved personal bests update the leaderboard.`,
        }
      : { status: 'ineligible', detail: 'No player finished every hole.' };
  }
  if (
    room.phase !== 'lobby' &&
    room.roundHistory.length > 0 &&
    ![...room.players.keys()].some((uid) => qualifyingRows(room, uid))
  ) {
    return {
      status: 'ineligible',
      detail: 'No remaining player has finished every completed hole.',
    };
  }
  return {
    status: 'possible',
    detail: 'Players must hole out on every hole for their scores to count.',
  };
}

export interface BestScore {
  name: string;
  holes: number;
  strokes: number;
  timeMs: number;
  achievedAt: number;
  /** The match whose replays document this score, when one was recorded. */
  replayId: string | null;
}
export function eligibleScores(room: Room, now = Date.now()): BestScore[] {
  if (room.phase !== 'final' || leaderboardExclusion(room)) {
    return [];
  }
  return [...room.players.values()].flatMap((player) => {
    const rows = qualifyingRows(room, player.uid);
    if (!rows) {
      return [];
    }
    return [
      {
        name: player.name,
        holes: room.config.holes,
        strokes: rows.reduce((total, row) => total + (row?.strokes ?? 0), 0),
        timeMs: rows.reduce((total, row) => total + (row?.timeMs ?? 0), 0),
        achievedAt: now,
        // Only claim a replay that was actually written; the read path still
        // checks the archive before advertising a link, because a later prune can
        // remove a match the leaderboard outlives.
        replayId: room.replayAvailable ? room.replayId : null,
      },
    ];
  });
}
export class Leaderboard {
  constructor(private readonly db: Database) {
    db.exec(`CREATE TABLE IF NOT EXISTS party_best_scores (
      name_key TEXT NOT NULL, name TEXT NOT NULL, holes INTEGER NOT NULL,
      strokes INTEGER NOT NULL, timeMs INTEGER NOT NULL, achievedAt INTEGER NOT NULL,
      replayId TEXT,
      PRIMARY KEY (name_key, holes)
    ); CREATE INDEX IF NOT EXISTS party_best_rank ON party_best_scores(holes, strokes, timeMs, achievedAt);`);
    this.addReplayColumn();
  }
  /**
   * Add `replayId` to a table created before it existed.
   *
   * `CREATE TABLE IF NOT EXISTS` does nothing when the table is already there, so a
   * database written by an earlier build keeps its old shape. The rows it holds
   * remain valid — they simply have no replay to link to — and that is the right
   * outcome, because the matches they describe are long gone from the archive.
   */
  private addReplayColumn() {
    const columns = this.db
      .query<{ name: string }, []>('PRAGMA table_info(party_best_scores)')
      .all();
    if (!columns.some((column) => column.name === 'replayId')) {
      this.db.exec('ALTER TABLE party_best_scores ADD COLUMN replayId TEXT');
    }
  }
  record(room: Room) {
    const scores = eligibleScores(room);
    if (!scores.length) {
      return;
    }
    const upsert = this.db.query(`INSERT INTO party_best_scores
      (name_key, name, holes, strokes, timeMs, achievedAt, replayId)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(name_key, holes) DO UPDATE SET name=excluded.name, strokes=excluded.strokes,
      timeMs=excluded.timeMs, achievedAt=excluded.achievedAt, replayId=excluded.replayId
      WHERE excluded.strokes < party_best_scores.strokes OR
      (excluded.strokes = party_best_scores.strokes AND excluded.timeMs < party_best_scores.timeMs)`);
    this.db.transaction(() => {
      for (const score of scores) {
        upsert.run(
          score.name.normalize('NFKC').toLowerCase(),
          score.name,
          score.holes,
          score.strokes,
          score.timeMs,
          score.achievedAt,
          score.replayId,
        );
      }
    })();
  }
  list(holes: number, search: string, offset: number) {
    const query =
      '%' +
      search
        .normalize('NFKC')
        .toLowerCase()
        .replace(/[\\%_]/g, (char) => '\\' + char) +
      '%';
    const rows = this.db
      .query<BestScore & { rank: number }, [number, string, number]>(
        `WITH ranked AS (SELECT name, holes, strokes, timeMs, achievedAt, replayId,
        ROW_NUMBER() OVER (ORDER BY strokes, timeMs, achievedAt, name_key) AS rank, name_key
        FROM party_best_scores WHERE holes = ?)
        SELECT name, holes, strokes, timeMs, achievedAt, replayId, rank FROM ranked
        WHERE name_key LIKE ? ESCAPE '\\' ORDER BY rank LIMIT 101 OFFSET ?`,
      )
      .all(holes, query, offset);
    return { rows: rows.slice(0, 100), nextOffset: rows.length > 100 ? offset + 100 : null };
  }
}
