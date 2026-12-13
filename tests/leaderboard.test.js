import { test, expect } from 'bun:test';
import { Database } from 'bun:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Room } from '../src/room.js';
import { Leaderboard, eligibleScores, leaderboardSaveFailed } from '../src/leaderboard.js';
import { ReplayArchive, newReplayId } from '../src/replays.js';
import { leaderboardPage } from '../src/http-routes.js';

const course = { id: 'level', name: 'Hole', par: 3 };
const maps = new Map([
  ['one', { id: 'one', spec: course }],
  ['two', { id: 'two', spec: course }],
]);
function finalized(name, strokes, timeMs, holes = 2) {
  const room = new Room('ABCDE', maps);
  const identity = room.issue(name);
  room.players.set(identity.uid, { ...identity, name, participated: true });
  room.phase = 'final';
  room.config.holes = holes;
  room.roundHistory = Array.from({ length: holes }, (_unused, index) => ({
    index,
    id: 'one',
    title: 'Hole',
    status: 'completed',
    rows: [{ uid: identity.uid, strokes, timeMs, status: 'holed' }],
  }));
  return room;
}
test('all time scores persist, update only when improved, split by hole count, rank by strokes then time and keep global search rank', () => {
  const directory = mkdtempSync(path.join(tmpdir(), 'bp-ranks-'));
  const file = path.join(directory, 'scores.sqlite');
  let db = new Database(file);
  const board = new Leaderboard(db);
  try {
    board.record(finalized('Simon', 5, 2000));
    board.record(finalized('simon', 6, 1000));
    board.record(finalized('SIMON', 5, 1000));
    board.record(finalized('Alex', 4, 3000));
    board.record(finalized('Zed', 5, 500));
    board.record(finalized('Simon', 2, 1000, 4));
    expect(
      board.list(2, '', 0).rows.map((row) => [row.name, row.strokes, row.timeMs, row.rank]),
    ).toEqual([
      ['Alex', 8, 6000, 1],
      ['Zed', 10, 1000, 2],
      ['SIMON', 10, 2000, 3],
    ]);
    expect(board.list(2, 'simon', 0).rows[0].rank).toBe(3);
    expect(board.list(2, '%', 0).rows).toEqual([]);
    expect(board.list(4, '', 0).rows[0].strokes).toBe(8);
    db.close();
    db = new Database(file);
    expect(new Leaderboard(db).list(2, '', 0).rows).toHaveLength(3);
  } finally {
    db.close();
    rmSync(directory, { recursive: true, force: true });
  }
});
test('exclude playlists, restarted matches, skipped or ended holes, timeout and late joiners', () => {
  const room = finalized('Player', 2, 100);
  expect(eligibleScores(room)).toHaveLength(1);
  room.config.mapSource = 'picked';
  expect(eligibleScores(room)).toEqual([]);
  room.config.mapSource = 'random';
  room.config.courseVoting = true;
  expect(eligibleScores(room)).toEqual([]);
  room.config.courseVoting = false;
  room.recordEligible = false;
  expect(eligibleScores(room)).toEqual([]);
  room.recordEligible = true;
  room.roundHistory[0].status = 'skipped';
  expect(eligibleScores(room)).toEqual([]);
  room.roundHistory[0].status = 'ended';
  expect(eligibleScores(room)).toEqual([]);
  room.roundHistory[0].status = 'completed';
  room.roundHistory[0].rows[0].status = 'timeout';
  expect(eligibleScores(room)).toEqual([]);
  room.roundHistory[0].rows = [];
  expect(eligibleScores(room)).toEqual([]);
});
test('party snapshots explain the same leaderboard gate that records scores', () => {
  const room = finalized('Player', 2, 100);
  const player = [...room.players.values()][0];
  room.phase = 'lobby';
  expect(room.snapshot().leaderboardEligibility.status).toBe('possible');
  expect(room.snapshot().leaderboardEligibility.detail).toContain('Multiplayer elimination');
  room.config.elimination = false;
  expect(room.snapshot().leaderboardEligibility.detail).not.toContain('elimination');
  room.config.elimination = true;

  room.config.mapSource = 'picked';
  expect(room.snapshot().leaderboardEligibility).toMatchObject({ status: 'ineligible' });
  room.config.mapSource = 'random';
  room.config.courseVoting = true;
  expect(room.snapshot().leaderboardEligibility.detail).toContain('voting');
  room.config.courseVoting = false;
  player.hostSpectator = true;
  expect(room.snapshot().leaderboardEligibility.status).toBe('ineligible');
  player.hostSpectator = false;
  player.puttingLocked = true;
  expect(room.snapshot().leaderboardEligibility.status).toBe('ineligible');
  player.puttingLocked = false;

  room.phase = 'playing';
  room.roundHistory = [];
  expect(room.snapshot().leaderboardEligibility.status).toBe('possible');
  room.recordEligible = false;
  expect(room.snapshot().leaderboardEligibility.status).toBe('ineligible');
  room.recordEligible = true;
  room.roundHistory = [
    {
      index: 0,
      id: 'one',
      title: 'Hole',
      status: 'completed',
      rows: [{ uid: player.uid, strokes: 5, timeMs: 100, status: 'timeout' }],
    },
  ];
  expect(room.snapshot().leaderboardEligibility.detail).toContain('No remaining player');
  room.roundHistory[0].rows[0].status = 'holed';
  expect(room.snapshot().leaderboardEligibility.status).toBe('possible');
  room.roundHistory = [{ index: 0, id: 'one', title: 'Hole', status: 'skipped', rows: [] }];
  expect(room.snapshot().leaderboardEligibility.detail).toContain('skipped');

  room.phase = 'final';
  room.roundHistory = [
    {
      index: 0,
      id: 'one',
      title: 'Hole',
      status: 'completed',
      rows: [{ uid: player.uid, strokes: 2, timeMs: 100, status: 'holed' }],
    },
  ];
  expect(room.snapshot().leaderboardEligibility.detail).toContain('every hole');
  room.roundHistory.push({
    index: 1,
    id: 'two',
    title: 'Hole',
    status: 'completed',
    rows: [{ uid: player.uid, strokes: 2, timeMs: 100, status: 'holed' }],
  });
  expect(eligibleScores(room)).toHaveLength(1);
  expect(room.snapshot().leaderboardEligibility.status).toBe('qualified');
  room.roundHistory[0].rows[0].status = 'timeout';
  expect(eligibleScores(room)).toHaveLength(0);
  expect(room.snapshot().leaderboardEligibility).toMatchObject({
    status: 'ineligible',
    detail: 'No player finished every hole.',
  });
});
test('multiplayer scores qualify independently and the party status stays eligible for finishers', () => {
  const room = finalized('Alice', 2, 100);
  const bob = room.issue('Bob');
  const charlie = room.issue('Charlie');
  room.players.set(bob.uid, { ...bob, participated: true });
  room.players.set(charlie.uid, { ...charlie, participated: true });
  for (const [index, round] of room.roundHistory.entries()) {
    round.rows.push(
      { uid: bob.uid, strokes: 3, timeMs: 200, status: 'holed' },
      {
        uid: charlie.uid,
        strokes: index === 0 ? 8 : 4,
        timeMs: 300,
        status: index === 0 ? 'timeout' : 'holed',
      },
    );
  }
  const allRounds = room.roundHistory;
  const db = new Database(':memory:');
  const board = new Leaderboard(db);
  try {
    room.phase = 'playing';
    room.roundHistory = allRounds.slice(0, 1);
    expect(room.snapshot().leaderboardEligibility.status).toBe('possible');

    room.roundHistory = allRounds;
    room.phase = 'final';
    expect(eligibleScores(room).map(({ name }) => name)).toEqual(['Alice', 'Bob']);
    expect(room.snapshot().leaderboardEligibility).toMatchObject({
      status: 'qualified',
      detail: expect.stringContaining('2 players qualified'),
    });

    board.record(room);
    expect(board.list(2, '', 0).rows.map(({ name, strokes }) => [name, strokes])).toEqual([
      ['Alice', 4],
      ['Bob', 6],
    ]);

    room.roundHistory[0].rows[0].status = 'timeout';
    expect(room.snapshot().leaderboardEligibility.detail).toContain('1 player qualified');
    room.roundHistory[0].rows[1].status = 'timeout';
    expect(room.snapshot().leaderboardEligibility.status).toBe('ineligible');
  } finally {
    room.dispose();
    db.close();
  }
});

test('a multiplayer finisher who leaves during results still receives their earned score', async () => {
  const db = new Database(':memory:');
  const board = new Leaderboard(db);
  const room = new Room('ABCDE', maps, {
    countdown: 1,
    results: 40,
    onFinalize: (finished) => board.record(finished),
  });
  const enter = (name, host = false) => {
    const identity = room.issue(name);
    const ws = { data: {}, send() {}, close() {} };
    room.handle(ws, {
      t: 'join',
      ...identity,
      protocol: 2,
      ...(host ? { host: room.hostToken } : {}),
    });
    return { ws, identity };
  };
  try {
    const host = enter('Host', true);
    const guest = enter('Guest');
    room.handle(host.ws, { t: 'config', config: { holes: 1, elimination: false } });
    room.handle(host.ws, { t: 'start' });
    for (let attempt = 0; attempt < 100 && room.phase !== 'playing'; attempt++) {
      await Bun.sleep(5);
    }
    expect(room.phase).toBe('playing');
    room.handle(host.ws, { f: 1, s: 2, p: 3 });
    room.handle(guest.ws, { f: 1, s: 3, p: 3 });
    expect(room.phase).toBe('hole-results');
    expect(room.roundHistory[0].rows).toHaveLength(2);
    room.handle(guest.ws, { t: 'leave' });
    expect(room.players.has(guest.identity.uid)).toBe(false);
    for (let attempt = 0; attempt < 100 && room.phase !== 'final'; attempt++) {
      await Bun.sleep(5);
    }
    expect(room.phase).toBe('final');
    expect(room.snapshot().leaderboardResults).toMatchObject([
      { name: 'Host', status: 'posted' },
      { name: 'Guest', status: 'posted' },
    ]);
    expect(
      board
        .list(1, '', 0)
        .rows.map(({ name }) => name)
        .sort(),
    ).toEqual(['Guest', 'Host']);
  } finally {
    room.dispose();
    db.close();
  }
});

test('per-player results distinguish a saved best, an existing record, and ineligible play', () => {
  const db = new Database(':memory:');
  const board = new Leaderboard(db);
  try {
    const first = finalized('Alice', 3, 120);
    const posted = board.record(first);
    expect(posted).toMatchObject([{ name: 'Alice', status: 'posted' }]);
    expect(board.record(first)).toMatchObject([{ status: 'not-improved' }]);
    expect(board.record(finalized('ALICE', 4, 20))).toMatchObject([{ status: 'not-improved' }]);
    expect(board.record(finalized('Alice', 3, 80))).toMatchObject([{ status: 'posted' }]);
    const excluded = finalized('Alice', 1, 10);
    excluded.config.courseVoting = true;
    expect(board.record(excluded)).toMatchObject([
      { status: 'ineligible', detail: expect.stringContaining('voting') },
    ]);
    expect(board.list(2, '', 0).rows.map(({ strokes, timeMs }) => [strokes, timeMs])).toEqual([
      [6, 160],
    ]);
  } finally {
    db.close();
  }
});

test('two players with the same name receive outcomes matching the stored record', () => {
  const db = new Database(':memory:');
  const board = new Leaderboard(db);
  const room = finalized('Alex', 3, 200);
  const second = room.issue('Alex');
  room.players.set(second.uid, { ...second, participated: true });
  for (const round of room.roundHistory) {
    round.rows.push({ uid: second.uid, strokes: 2, timeMs: 100, status: 'holed' });
  }
  try {
    const result = board.record(room);
    expect(result.map(({ status }) => status)).toEqual(['not-improved', 'posted']);
    expect(board.list(2, '', 0).rows).toHaveLength(1);
    expect(board.list(2, '', 0).rows[0].strokes).toBe(4);
  } finally {
    db.close();
    room.dispose();
  }
});

test('a match with eligible and ineligible teammates reports each player separately', () => {
  const db = new Database(':memory:');
  const board = new Leaderboard(db);
  const room = finalized('Host', 2, 100);
  const teammate = room.issue('Teammate');
  room.players.set(teammate.uid, { ...teammate, participated: true });
  room.config.teams = true;
  for (const [index, round] of room.roundHistory.entries()) {
    round.rows.push({
      uid: teammate.uid,
      strokes: 3,
      timeMs: 150,
      status: index === 0 ? 'timeout' : 'holed',
    });
  }
  try {
    expect(board.record(room).map(({ status }) => status)).toEqual(['posted', 'ineligible']);
    expect(board.list(2, '', 0).rows.map(({ name }) => name)).toEqual(['Host']);
  } finally {
    room.dispose();
    db.close();
  }
});

test('failed writes are explicitly marked not saved, never posted', () => {
  const db = new Database(':memory:');
  const board = new Leaderboard(db);
  const room = finalized('Alice', 2, 100);
  db.exec('DROP TABLE party_best_scores');
  try {
    expect(() => board.record(room)).toThrow();
    expect(
      leaderboardSaveFailed(room, new Error('no such table: party_best_scores')),
    ).toMatchObject([
      { status: 'error', detail: expect.stringContaining('Server database error') },
    ]);
    for (const [error, detail] of [
      ['database or disk is full', 'Server storage is full.'],
      ['SQLITE_FULL', 'Server storage is full.'],
      ['database is locked', 'Leaderboard database is busy.'],
      ['SQLITE_READONLY', 'Leaderboard database is read-only.'],
      ['disk I/O error', 'Server storage I/O error.'],
    ]) {
      expect(leaderboardSaveFailed(room, new Error(error))[0].detail).toBe(detail);
    }
  } finally {
    db.close();
    room.dispose();
  }
});

test('a database failure does not disguise an ineligible player as a failed save', () => {
  const room = finalized('Finisher', 2, 100);
  const nonFinisher = room.issue('Timed out');
  room.players.set(nonFinisher.uid, { ...nonFinisher, participated: true });
  room.roundHistory[0].rows.push({
    uid: nonFinisher.uid,
    strokes: 3,
    timeMs: 100,
    status: 'timeout',
  });
  room.roundHistory[1].rows.push({
    uid: nonFinisher.uid,
    strokes: 2,
    timeMs: 100,
    status: 'holed',
  });
  try {
    expect(leaderboardSaveFailed(room, new Error('database or disk is full'))).toMatchObject([
      { name: 'Finisher', status: 'error', detail: 'Server storage is full.' },
      { name: 'Timed out', status: 'ineligible', detail: 'Timed out on at least one hole.' },
    ]);
  } finally {
    room.dispose();
  }
});

test('real room finalization writes a completed random match once and excludes a host restart', async () => {
  const db = new Database(':memory:');
  const board = new Leaderboard(db);
  const room = new Room('ABCDE', maps, {
    countdown: 1,
    results: 1,
    onFinalize: (finished) => board.record(finished),
  });
  function enter(name, host = false) {
    const identity = room.issue(name);
    const ws = { data: {}, send() {}, close() {} };
    room.handle(ws, {
      t: 'join',
      ...identity,
      protocol: 2,
      host: host ? room.hostToken : undefined,
    });
    return ws;
  }
  async function wait(condition) {
    for (let attempt = 0; attempt < 100; attempt++) {
      if (condition()) {
        return;
      }
      await Bun.sleep(5);
    }
    throw Error('Round did not advance');
  }
  try {
    const host = enter('Host', true);
    const guest = enter('Guest');
    room.handle(host, { t: 'config', config: { holes: 2, elimination: false } });
    room.handle(host, { t: 'start' });
    for (let index = 0; index < 2; index++) {
      await wait(() => room.phase === 'playing' && room.holeIndex === index);
      room.handle(host, { f: 1, s: 2, p: 3 });
      room.handle(guest, { f: 1, s: 3, p: 3 });
    }
    await wait(() => room.phase === 'final');
    expect(board.list(2, '', 0).rows.map((row) => row.strokes)).toEqual([4, 6]);
    expect(room.snapshot().leaderboardResults.map(({ status }) => status)).toEqual([
      'posted',
      'posted',
    ]);
    room.handle(host, { t: 'rematch' });
    expect(room.snapshot().leaderboardResults).toEqual([]);
    room.handle(host, { t: 'start' });
    await wait(() => room.phase === 'playing');
    room.handle(host, { t: 'host-action', action: 'restart', matchId: room.matchId, holeIndex: 0 });
    for (let index = 0; index < 2; index++) {
      await wait(() => room.phase === 'playing' && room.holeIndex === index);
      room.handle(host, { f: 1, s: 1, p: 3 });
      room.handle(guest, { f: 1, s: 1, p: 3 });
    }
    await wait(() => room.phase === 'final');
    expect(board.list(2, '', 0).rows.map((row) => row.strokes)).toEqual([4, 6]);
    expect(room.snapshot().leaderboardResults.map(({ status }) => status)).toEqual([
      'ineligible',
      'ineligible',
    ]);
  } finally {
    room.dispose();
    db.close();
  }
});
test('a best score records the match it came from and the link survives only while the archive holds that replay', () => {
  const db = new Database(':memory:');
  const board = new Leaderboard(db);
  try {
    const withReplay = finalized('Simon', 5, 2000);
    withReplay.replayId = 'a'.repeat(32);
    withReplay.replayAvailable = true;
    board.record(withReplay);
    expect(board.list(2, '', 0).rows[0].replayId).toBe('a'.repeat(32));
    // A match whose replay was never written must not claim one, so the page cannot
    // offer a link to a recording that does not exist.
    const withoutReplay = finalized('Alex', 4, 1000);
    withoutReplay.replayId = 'b'.repeat(32);
    withoutReplay.replayAvailable = false;
    board.record(withoutReplay);
    expect(board.list(2, '', 0).rows.find((row) => row.name === 'Alex').replayId).toBeNull();
    // Improving the same score replaces the link along with the score, because the
    // newer match is the one that now documents the record.
    const improved = finalized('Simon', 4, 1500);
    improved.replayId = 'c'.repeat(32);
    improved.replayAvailable = true;
    board.record(improved);
    const simon = board.list(2, '', 0).rows.find((row) => row.name === 'Simon');
    expect(simon.strokes).toBe(8);
    expect(simon.replayId).toBe('c'.repeat(32));
    // A worse run does not overwrite the record, and must not overwrite its link.
    const worse = finalized('Simon', 6, 100);
    worse.replayId = 'd'.repeat(32);
    worse.replayAvailable = true;
    board.record(worse);
    expect(board.list(2, '', 0).rows.find((row) => row.name === 'Simon').replayId).toBe(
      'c'.repeat(32),
    );
  } finally {
    db.close();
  }
});
test('a leaderboard row advertises its replay only while the archive still holds it', () => {
  const db = new Database(':memory:');
  try {
    const board = new Leaderboard(db);
    const archive = new ReplayArchive(db);
    const kept = newReplayId();
    const gone = newReplayId();
    const round = (index) => ({
      index,
      title: 'Hole',
      status: 'completed',
      level: course,
      durationMs: 100,
      tracks: [
        {
          id: 1,
          name: 'Player',
          hue: 10,
          status: 'holed',
          strokes: 1,
          timeMs: 100,
          truncated: false,
          samples: [0, 100, 10, 200, 1],
        },
      ],
    });
    expect(archive.record(gone, round(0))).toBe(true);
    expect(archive.record(kept, round(0))).toBe(true);
    // Make `gone` the older match, then prune one byte under the total so the real
    // eviction path drops it. This is the state a ranked score can be left in.
    const age = db.query('UPDATE replay_matches SET created = ? WHERE id = ?');
    age.run(Date.now() - 365 * 86400000, gone);
    age.run(Date.now(), kept);
    const size = db
      .query('SELECT COALESCE(SUM(length(payload)+length(summary)),0) AS size FROM replay_rounds')
      .get().size;
    archive.prune(size - 1);
    expect(archive.retained([gone, kept])).toEqual(new Set([kept]));
    const keptRoom = finalized('Kept', 3, 1000);
    keptRoom.replayId = kept;
    keptRoom.replayAvailable = true;
    board.record(keptRoom);
    const goneRoom = finalized('Gone', 4, 1000);
    goneRoom.replayId = gone;
    goneRoom.replayAvailable = true;
    board.record(goneRoom);
    const page = leaderboardPage(board, archive, 2, '', 0);
    expect(page.rows.map((row) => [row.name, row.replayId])).toEqual([
      ['Kept', kept],
      ['Gone', null],
    ]);
    // The score itself is never hidden just because its recording is gone.
    expect(page.rows.map((row) => row.strokes)).toEqual([6, 8]);
  } finally {
    db.close();
  }
});

test('a database written before the replay column existed is upgraded in place and keeps its scores', () => {
  const directory = mkdtempSync(path.join(tmpdir(), 'bp-migrate-'));
  const file = path.join(directory, 'scores.sqlite');
  // The exact shape the previous build created, with a row already ranked in it.
  const legacy = new Database(file);
  try {
    legacy.exec(`CREATE TABLE party_best_scores (
      name_key TEXT NOT NULL, name TEXT NOT NULL, holes INTEGER NOT NULL,
      strokes INTEGER NOT NULL, timeMs INTEGER NOT NULL, achievedAt INTEGER NOT NULL,
      PRIMARY KEY (name_key, holes)
    );`);
    legacy
      .query('INSERT INTO party_best_scores VALUES (?, ?, ?, ?, ?, ?)')
      .run('legacy', 'Legacy', 2, 7, 1000, 1);
  } finally {
    legacy.close();
  }
  const db = new Database(file);
  try {
    const board = new Leaderboard(db);
    const rows = board.list(2, '', 0).rows;
    expect(rows).toHaveLength(1);
    expect(rows[0].strokes).toBe(7);
    // The old row keeps its place and simply has no replay to link to.
    expect(rows[0].replayId).toBeNull();
    const columns = db
      .query('PRAGMA table_info(party_best_scores)')
      .all()
      .map((column) => column.name);
    expect(columns).toContain('replayId');
    // Rebuilding on the same file is not an error, and the new column is written.
    const upgraded = finalized('Legacy', 3, 500);
    upgraded.replayId = 'e'.repeat(32);
    upgraded.replayAvailable = true;
    new Leaderboard(db).record(upgraded);
    expect(board.list(2, '', 0).rows[0].replayId).toBe('e'.repeat(32));
  } finally {
    db.close();
    rmSync(directory, { recursive: true, force: true });
  }
});
