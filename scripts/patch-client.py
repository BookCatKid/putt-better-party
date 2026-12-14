"""Apply hash-pinned changes to copies of the original client bundles."""

import hashlib
import importlib.util
import json
import os
import re
import shutil
import sys
from pathlib import Path

root = Path(__file__).resolve().parent.parent
private = root / "private-client"

# Preparation builds into a staging directory and publishes it only when every
# patch has applied and every patched bundle still parses, so a failed or partial
# build can never be served. `BP_STAGE_WEB` is that staging directory. It is set
# by prepare-client.py; running this module directly without it is a mistake that
# should be loud rather than quietly rewriting the live client.
#
# `--check-anchors <dir>` is the read-only alternative: every patch body is run
# against the bundles in <dir> - a staged upstream capture, matched by logical
# name because hash suffixes differ - and a JSON report of which anchors hold,
# which are missing and which have changed multiplicity is printed. Nothing is
# written in that mode, so no staging directory is required. The patch bodies and
# helpers are importable for diff-capture.py; only the execution paths below are
# guarded behind __main__.


# Executed by prepare-client.py after copying immutable bundles.
def authored_module(path):
    """
    Read a script written as an ES module for concatenation into the bundle.

    The `export` markers exist so the file lints and reads as a module, but the
    bundle shares one scope, so they are stripped on the way in. Only the
    keyword ahead of a declaration is removed: `export function` would also
    match the start of an identifier like `exportPlaylist`, which is why the
    lookahead names the declaration forms rather than the word alone.
    """
    return re.sub(r"export (?=(?:async )?function |const |let |var )", "", path.read_text())


def replace_once(s, a, b):
    return replace_count(s, a, b, 1)


def replace_count(s, a, b, expected):
    """
    Replace an anchor that legitimately occurs `expected` times.

    Every anchor is counted: a missing or ambiguous one fails the patch run
    rather than silently leaving the bundle half-patched. `expected` is part of
    the contract - it documents how many upstream sites the patch intends to
    change, so an upstream rebuild that adds or removes a site is reviewed
    instead of absorbed.
    """
    count = s.count(a)
    assert count == expected, (a[:100], count, expected)
    return s.replace(a, b)


# Patch bodies register rather than run: apply mode plays them back against the
# staging bundles in order, and check-anchors mode dry-runs the same bodies
# against a capture. One list is the contract of what a new upstream build must
# still contain.
PATCHES = []


def patch(name, fn):
    PATCHES.append((name, fn))


def index_patch(s):
    # Retain router/React/shared exports, replace only the site's hydration entry.
    a = "(0,k.startTransition)(()=>{(0,Tc.hydrateRoot)(document,(0,A.jsx)(k.StrictMode,{children:(0,A.jsx)(wc,{})}))});"
    b = (root / "scripts/client-bootstrap.js").read_text()
    return replace_once(s, a, b)


patch("index-DLtiV-XW.js", index_patch)


def route_patch(source):
    source = replace_once(
        source,
        "let t=await o({data:{id:e}})",
        'let t=await fetch("/api/map/"+encodeURIComponent(e)).then(r=>r.json())',
    )
    start = source.index("function E(){")
    end = source.index("export{E as component}", start)
    return (
        'import{N as partyBallRegistry}from"./index-DLtiV-XW.js";\n'
        + source[:start]
        + """
const partyRouteReact = y, partyRouteJsx = x, partyRouteStore = u;
const selectPartyRouteState = l, joinPartyRuntime = f, resetPartyRuntime = p;
const defaultPartyLevel = C, defaultPartySeed = S, loadPartyLevel = T;
const setPartyMapReady = d, sanitizePartyLevel = m, validatePartyLevel = h, PartyGameRoot = g;
"""
        + (root / "scripts/party-loading.js").read_text()
        + (root / "scripts/party-overlay.js").read_text()
        + (root / "scripts/party-entry.js").read_text()
        + (root / "scripts/party-route.js").read_text()
        + source[end:].replace("export{E as component}", "export{PartyRoute as component}", 1)
    )


patch("party._code-CsVOfThW.js", route_patch)


# The December client moved ball physics out of the canvas and re-bound its
# gameplay transport. The reverse-engineered adapters operate on immutable
# copies and assert every relevant upstream anchor.
spec = importlib.util.spec_from_file_location(
    "upgrade_canvas", root / "scripts/upgrade-canvas-patch.py"
)
if spec is None or spec.loader is None:
    raise RuntimeError("Cannot load December canvas adapter")
upgrade_canvas = importlib.util.module_from_spec(spec)
spec.loader.exec_module(upgrade_canvas)


def transport_patch(source):
    return upgrade_canvas.patch_canvas(source, root)


patch("GameCanvas-Dp5_D-Sc.js", transport_patch)


def ball_patch(source):
    return upgrade_canvas.patch_ball(source, root)


patch("convert-CdfKMYkw.js", ball_patch)


def pause_physics_patch(source):
    source = 'import{bpPhysicsPaused}from"./runtime-B1o-3aWy.js";' + source
    source = replace_once(
        source, "r?.version!==2&&e(t,n)", "r?.version!==2&&!bpPhysicsPaused()&&e(t,n)"
    )
    source = replace_once(
        source,
        "if(document.hidden){e.clock.setHidden(!0);return}let a=[...e.subscribers]",
        "let bpHidden=document.hidden||bpPhysicsPaused();if(e.clock.hidden!==bpHidden)e.clock.setHidden(bpHidden);if(bpHidden)return;let a=[...e.subscribers]",
    )
    return source


patch("Overlays-1csfaxv9.js", pause_physics_patch)


def runtime_patch(s):
    # The original playable gate treats timerEndsAt=0 as unlimited.
    s = replace_once(s, "&&n?n+e.timerMs:0", "&&n&&e.timerMs?n+e.timerMs:0")
    s = replace_once(
        s,
        "active:!0,code:e,hostToken:n,self:t,selfRole:",
        "active:!0,leaderboardResults:[],replayId:null,vote:null,bpAttempt:0,bpResetPending:false,bpPausedAt:null,bpCoHost:false,bpPuttingLocked:false,bpStrokeAdjustment:0,bpHostNotice:null,bpWatchChoice:null,bpWatchLive:false,bpInitialSnapshot:false,bpSceneReady:null,bpConnected:false,bpEverConnected:false,bpConnectionError:null,awaitingPlayers:0,roster:[],board:null,final:null,matchHistory:[],teams:[],tournament:null,code:e,hostToken:n,self:t,selfRole:",
    )
    s = replace_once(
        s,
        "active:!1,selfRole:",
        "active:!1,leaderboardResults:[],replayId:null,vote:null,bpAttempt:0,bpResetPending:false,bpPausedAt:null,bpCoHost:false,bpPuttingLocked:false,bpStrokeAdjustment:0,bpHostNotice:null,bpWatchChoice:null,bpWatchLive:false,bpInitialSnapshot:false,bpSceneReady:null,bpConnected:false,bpEverConnected:false,bpConnectionError:null,awaitingPlayers:0,matchHistory:[],teams:[],tournament:null,selfRole:",
    )
    s = replace_once(
        s,
        "phase:e.phase,holeIndex:e.holeIndex",
        "bpPlaylistRevision:e.playlistRevision??0,bpPausedAt:e.pausedAt?Date.now()+e.pausedAt-e.now:null,recordEligible:e.recordEligible!==false,leaderboardEligibility:e.leaderboardEligibility??null,leaderboardResults:e.leaderboardResults??[],replayId:e.replayId??null,vote:e.vote?{...e.vote,endsAt:Date.now()+e.vote.endsAt-e.now}:null,bpInitialSnapshot:true,recoveryNotice:!!e.recoveryNotice,randomHistoryCount:e.randomHistoryCount??0,preparing:!!e.preparing,awaitingPlayers:e.awaitingPlayers??0,nextError:e.nextError??null,playlistTitles:e.playlistTitles??{},roundHistory:e.roundHistory??[],matchHistory:e.matchHistory??[],teams:e.teams??[],tournament:e.tournament??null,initialPlayers:e.initialPlayers??0,phase:e.phase,holeIndex:e.holeIndex",
    )
    s = replace_once(
        s,
        "e.active?c()||e.phase!==`playing`||!e.mapReady",
        "e.active?!e.bpConnected||bpInputBlocked()||c()||e.phase!==`playing`||!e.mapReady",
    )
    s = replace_once(
        s,
        "t.state.active&&(e.phase===`holed`",
        "(t.state.active||(i.state.active&&i.state.phase===`playing`&&i.state.selfRole===`player`))&&(e.phase===`holed`",
    )
    # Roster updates also carry host-issued attempt epochs and the input gate.
    # Preserve the native store identity and role/fly-camera transitions.
    s = replace_once(
        s,
        "roster:e,count:e.length,isHost:a?.isHost??t.isHost",
        "roster:e,count:e.length,bpCoHost:!!a?.coHost,bpPuttingLocked:!!a?.puttingLocked,bpResetPending:!!a?.resetPending,bpStrokeAdjustment:a?.strokeAdjustment??0,bpAttempt:a?.attempt??0,...((a?.attempt??0)!==(t.bpAttempt??0)?{mapReady:false,bpSceneReady:null}:{}),isHost:a?.isHost??t.isHost",
    )
    # The release path checks the same input authorization as pointer-down.
    # Cancel charging without touching an already rolling ball.
    s = replace_once(
        s,
        "function A(e){w.state.phase===`charging`&&",
        "function A(e){if(bpInputBlocked()){V.aim.active=false;V.aim.power=0;k();return}w.state.phase===`charging`&&",
    )
    return s + "\nconst partyRuntimeStore = i;\n" + (root / "scripts/party-runtime.js").read_text()


patch("runtime-B1o-3aWy.js", runtime_patch)


def game_patch(s):
    s = replace_once(s, "children:pt(c)", "children:i?pt(c):`∞`")
    s = replace_once(s, "let c=i?i-Date.now():0", "let c=i?i-bpClockNow():0")
    s = (
        'import{bpHostAction,bpPickerBusy,bpLeaveParty,bpCastVote,bpSelectWatchTarget,bpClockNow}from"./runtime-B1o-3aWy.js";'
        + s
    )
    a = s.index("function lt(")
    b = s.index("function ut(", a)
    s = (
        s[:a]
        + "\nconst BetterPartyReact = Q, useBetterPartyState = A, betterPartyStore = V, updateBetterPartyConfig = B;\n"
        # The picker is split by responsibility. Each sibling is authored as a
        # module; the bundle is concatenated, so the `export` keywords are
        # stripped here the same way results-export.js is handled below.
        + "".join(
            authored_module(root / "scripts" / name)
            for name in (
                "picker-playlist.js",
                "picker-ui.js",
                "picker-catalog.js",
                "picker-generator.js",
                "picker.js",
            )
        )
        + "\nfunction lt(props){return CommunityCoursePicker(props)}\n"
        + s[b:]
    )
    # Replace only the lobby overlay; retain the original scene, camera,
    # route, stores and Ready/Start runtime functions unchanged.
    a = s.index("function dt(")
    b = s.index("function ft(", a)
    # The export helpers are pure and used by both the scorecard and the lobby, so
    # they go in once, ahead of both. They are authored as a module; the bundle is
    # concatenated, so the `export` keywords are stripped here.
    results_export_source = authored_module(root / "scripts/results-export.js")
    s = (
        s[:a]
        + "\nconst bpSetReady = H, bpStartMatch = z, BpOriginalLobbyPlayer = ut;\n"
        + results_export_source
        + (root / "scripts/lobby.js").read_text()
        + "\nfunction dt(){return (0,$.jsx)(BpLobbyDashboard,{})}\n"
        + s[b:]
    )
    s = replace_once(
        s,
        "children:d?`Tallying the winners…`:`Next hole starting…`",
        "children:V.state.preparing?`Loading next community hole…`:d?`Tallying the winners…`:`Next hole starting…`",
    )
    s = replace_once(
        s,
        "a.holes-1||c<=1",
        "a.holes-1||(a.elimination&&(c===0||(V.state.initialPlayers>1&&c===1)))",
    )
    # Leaving on purpose tells the server so, which hands host authority on at
    # once instead of waiting out the reconnect grace period.
    s = replace_once(
        s,
        "{href:`/party`,className:`mt-3 block text-xs font-semibold text-white/40 no-underline hover:text-white/70`,children:`Leave party`}",
        "{href:`/party`,onClick:()=>bpLeaveParty(),className:`mt-3 block text-xs font-semibold text-white/40 no-underline hover:text-white/70`,children:`Leave party`}",
    )
    s = replace_once(
        s,
        "b?x===`playing`&&i!==`holed`&&i!==`forfeit`&&(0,$.jsx)(St,{}):w?null:",
        "b?x===`playing`&&i!==`holed`&&i!==`forfeit`&&(0,$.jsx)(St,{}):w?T===`playing`&&!D&&i!==`holed`&&i!==`forfeit`&&(0,$.jsx)(St,{}):",
    )
    s = replace_once(
        s,
        "(0,$.jsx)(ht,{}),(0,$.jsx)(gt,{})",
        "(0,$.jsx)(ht,{}),(0,$.jsx)(BpConnectionNotice,{}),(0,$.jsx)(gt,{})",
    )
    s = replace_once(
        s,
        "children:[`alive `,a.alive,` · holed `,a.holed]}),",
        "children:[`alive `,a.alive,` · holed `,a.holed]}),(0,$.jsx)(BpUpcoming,{}),",
    )
    # The results screen is where the next course is actually loaded, so the upcoming
    # line belongs there too - otherwise "loading" and "could not load" can never be
    # seen, because the in-game HUD only renders while playing.
    s = replace_once(
        s,
        "children:[c,` still in`]}),",
        "children:[c,` still in`]}),(0,$.jsx)(BpUpcoming,{}),",
    )
    s = replace_once(
        s,
        "pointer-events-none absolute right-3 top-3 z-10 w-56 rounded-2xl bg-black/60 p-3",
        "pointer-events-none absolute right-3 z-10 w-56 rounded-2xl bg-black/60 p-3 bp-party-status",
    )
    # Preserve the original ranked rows but collapse them on narrow/short
    # viewports. Never hide the round number, timer or alive/holed summary.
    # The exact row fragment is from the December 12 original ht() component.
    rows = (
        "(0,$.jsx)(`ul`,{className:`flex flex-col gap-1`,children:d.map(e=>(0,$.jsx)(mt,{row:e,isSelf:e.uid===o},e.uid))}),"
        "p&&(0,$.jsxs)($.Fragment,{children:[(0,$.jsx)(`div`,{className:`my-1 border-t border-white/10`}),"
        "(0,$.jsx)(`ul`,{className:`flex flex-col gap-1`,children:(0,$.jsx)(mt,{row:p,isSelf:!0})})]})"
    )
    start = s.index("function ht(")
    end = s.index("function ", start + 10)
    hud = s[start:end]
    hud = replace_once(
        hud,
        rows,
        "(0,$.jsx)(BpMobileStandings,{count:u.length,children:(0,$.jsxs)($.Fragment,{children:["
        + rows
        + "]})})",
    )
    s = s[:start] + hud + s[end:]
    s = replace_once(
        s,
        '(0,$.jsx)(a,{to:`/`,"aria-label":`Back to home`,className:`pointer-events-auto shrink-0 rounded-xl bg-black/50 p-2 text-white transition hover:bg-black/70`',
        '(0,$.jsx)(`a`,{href:`/home`,"aria-label":`Back to home`,className:`pointer-events-auto shrink-0 rounded-xl bg-black/50 p-2 text-white transition hover:bg-black/70 bp-toolbar-home`',
    )
    s = replace_once(
        s,
        "className:`flex shrink-0 items-start gap-2`,children:[s&&",
        "className:`flex shrink-0 items-start gap-2 bp-toolbar`,children:[s&&",
    )
    # Party spectators use the original free camera, with no local score or
    # putting controls. The overlay uses the same HUD typography and contrast.
    s = replace_once(s, "O=re||E,k=()=>", "O=re||E||D,k=()=>")
    s = replace_once(
        s,
        "children:[s&&(0,$.jsx)(`div`,{className:`rounded-xl bg-black/50 px-4",
        "children:[s&&!D&&(0,$.jsx)(`div`,{className:`rounded-xl bg-black/50 px-4",
    )
    s = replace_once(
        s,
        "i===`charging`&&(0,$.jsx)(`p`,{className:`rounded-full bg-black/50",
        "i===`charging`&&!D&&(0,$.jsx)(`p`,{className:`rounded-full bg-black/50",
    )
    s = replace_once(
        s,
        "w&&(i===`holed`||i===`forfeit`||D))&&(0,$.jsx)(`button`",
        "w&&!D&&(i===`holed`||i===`forfeit`))&&(0,$.jsx)(`button`",
    )
    s = replace_once(
        s,
        "children:[w&&T===`playing`&&i===`holed`",
        "children:[(0,$.jsx)(BpSpectating,{}),w&&!D&&T===`playing`&&i===`holed`",
    )
    # Extend the existing results panel and scoreboard, retaining the archived HUD.
    s = replace_once(
        s,
        "o=A(V,e=>e.self?.uid);if(!e||t!==`hole-results`)",
        "o=A(V,e=>e.self?.uid),bpVote=A(V,e=>e.vote);if(!e||t!==`hole-results`)",
    )
    s = replace_once(
        s,
        "className:`mx-6 max-h-[88dvh] w-full max-w-sm overflow-y-auto rounded-3xl bg-[#11272b]/95 p-6 text-center shadow-2xl`,children:[(0,$.jsxs)(`p`,{className:`text-xs font-bold uppercase tracking-widest text-white/45`",
        "className:`mx-6 max-h-[88dvh] w-full ${bpVote?`max-w-3xl`:`max-w-sm`} overflow-y-auto rounded-3xl bg-[#11272b]/95 p-6 text-center shadow-2xl`,children:[(0,$.jsxs)(`p`,{className:`text-xs font-bold uppercase tracking-widest text-white/45`",
    )
    s = replace_once(
        s,
        "(0,$.jsx)(`p`,{className:`text-sm font-semibold text-white/60`,children:V.state.preparing?",
        "bpVote?(0,$.jsx)(BpCourseVote,{}):(0,$.jsx)(`p`,{className:`text-sm font-semibold text-white/60`,children:V.state.preparing?",
    )
    # The original results HUD normally assumes a completed round. An opening
    # ballot must never say that hole one is already done or announce winners.
    s = replace_once(
        s,
        "if(!e||t!==`hole-results`)return null;let s=n?.standings",
        "if(!e||t!==`hole-results`)return null;if(bpVote?.target===0)return(0,$.jsx)(`div`,{className:`pointer-events-auto absolute inset-0 z-10 flex items-center justify-center bg-black/50`,children:(0,$.jsx)(`div`,{className:`mx-6 max-h-[88dvh] w-full max-w-3xl overflow-y-auto rounded-3xl bg-[#11272b]/95 p-6 text-center shadow-2xl`,children:(0,$.jsx)(BpCourseVote,{})})});let s=n?.standings",
    )
    for name, total in [("mt", False), ("gt", False), ("xt", True)]:
        a = s.index("function " + name + "(")
        b = s.index("function ", a + 10)
        part = s[a:b]
        part = replace_once(
            part,
            "children:[`⛳`,e.holesSurvived,` · `,e.totalStrokes]})",
            "children:[`⛳`,e.holesSurvived,` · `,e.totalStrokes]}),(0,$.jsx)(BpPlayerTime,{row:e"
            + (",total:true" if total else "")
            + "})",
        )
        s = s[:a] + part + s[b:]
    s = replace_once(
        s,
        "(0,$.jsx)(BpSpectating,{}),w&&!D",
        "(0,$.jsx)(BpSpectating,{}),(0,$.jsx)(BpHoleClock,{}),w&&!D",
    )
    # Observer-only controls use the original renderer's ghost positions and
    # never mount alongside the ordinary active-player camera.
    s = (
        'import{canWatch,watchChoice,watchCandidates,followTarget}from"./bp-spectator-follow.js";'
        + s
    )
    s = replace_once(
        s,
        "(0,$.jsxs)(`span`,{className:`flex-1 truncate text-xs font-medium ${e.alive?`text-white/90`:`text-white/35 line-through`}`,children:[e.name,t?` (you)`:``]})",
        "(0,$.jsx)(BpWatchName,{row:e,isSelf:t})",
    )
    s = replace_once(
        s,
        "(0,$.jsx)(BpSpectating,{}),(0,$.jsx)(BpHoleClock,{})",
        "(0,$.jsx)(BpSpectating,{}),(0,$.jsx)(BpFollowControls,{}),(0,$.jsx)(BpHoleClock,{})",
    )
    s = replace_once(
        s,
        "O=re||E||D,k=()=>",
        "bpStrokeAdjustment=A(V,e=>e.bpStrokeAdjustment??0),bpObserver=w&&T===`playing`&&(D||i===`holed`||i===`forfeit`),O=re||E||D||bpObserver,k=()=>",
    )
    s = replace_once(
        s,
        "w&&!D&&(i===`holed`||i===`forfeit`))&&(0,$.jsx)(`button`",
        "w&&!bpObserver&&!D&&(i===`holed`||i===`forfeit`))&&(0,$.jsx)(`button`",
    )
    s = replace_once(
        s,
        "O&&(0,$.jsx)(`p`,{className:`rounded-full bg-black/50 px-4 py-1.5 text-xs font-medium`,children:`Free cam:",
        "O&&!bpObserver&&(0,$.jsx)(`p`,{className:`rounded-full bg-black/50 px-4 py-1.5 text-xs font-medium`,children:`Free cam:",
    )
    s += "\nconst followGameStore=W;\n" + (root / "scripts/follow-controls.js").read_text()
    s = replace_once(
        s,
        "children:[o,` `,(0,$.jsxs)",
        "children:[Math.max(0,o+bpStrokeAdjustment),` `,(0,$.jsxs)",
    )
    s = replace_once(
        s,
        "(0,$.jsx)(BpWatchName,{row:e,isSelf:t})",
        "(0,$.jsx)(BpWatchName,{row:e,isSelf:t}),(0,$.jsx)(BpPlayerMenu,{uid:e.uid})",
    )
    s = replace_once(
        s,
        "children:e.role===`spectator`?`👀`:e.ready?`✅`:`·`})]",
        "children:e.role===`spectator`?`👀`:e.ready?`✅`:`·`}),(0,$.jsx)(BpPlayerMenu,{uid:e.uid})]",
    )
    s = replace_once(
        s,
        "(0,$.jsx)(BpSpectating,{}),(0,$.jsx)(BpFollowControls,{})",
        "(0,$.jsx)(BpSpectating,{}),(0,$.jsx)(BpManagementNotice,{}),(0,$.jsx)(BpFollowControls,{})",
    )
    # Host menu is a sibling of the settings wrapper, not inside it.
    a = s.index("function ht(")
    s = s[:a] + (root / "scripts/match-details.js").read_text() + s[a:]
    s = (
        s[:a]
        + (root / "scripts/host-menu.js").read_text()
        + (root / "scripts/player-management.js").read_text()
        + s[a:]
    )
    s = replace_once(
        s,
        '})]})]})]})]}),(0,$.jsxs)(`div`,{"data-overview-hud":`bottom`',
        '})]})]}),(0,$.jsx)(BpHostMenu,{settingsOpen:ie,closeSettings:()=>j(false)})]})]}),(0,$.jsxs)(`div`,{"data-overview-hud":`bottom`',
    )
    s = replace_once(
        s,
        "children:[e.name,e.uid===r?` (you)`:``]}),(0,$.jsxs)(`span`,{className:`shrink-0 text-sm tabular-nums text-white/70`",
        "children:[e.name,e.uid===r?` (you)`:``,(0,$.jsx)(BpLeftMark,{row:e})]}),(0,$.jsxs)(`span`,{className:`shrink-0 text-sm tabular-nums text-white/70`",
    )
    a = s.index("function xt(")
    b = s.index("function ", a + 10)
    part = s[a:b]
    part = replace_once(
        part,
        "(0,$.jsx)(`ul`,{className:`mb-5 flex flex-col",
        "(0,$.jsx)(BpTournament,{}),(0,$.jsx)(BpScorecard,{}),(0,$.jsx)(`ul`,{className:`mb-5 flex flex-col",
    )
    s = s[:a] + part + s[b:]
    for component_name in ("gt", "xt"):
        start = s.index("function " + component_name + "(")
        end = s.index("function ", start + 10)
        part = s[start:end]
        part = replace_once(part, "(0,$.jsx)(Qe,{mode:`party`})", "(0,$.jsx)(BpReplayLink,{})")
        s = s[:start] + part + s[end:]
    # Put this hole's result in the existing between-hole player row instead
    # of adding a separate card or confusing the match total with this hole.
    start = s.index("function gt(")
    end = s.index("function ", start + 10)
    part = s[start:end]
    part = replace_once(
        part,
        "children:[e.name,e.uid===o?` (you)`:``,e.alive?``:` · out`]}),",
        "children:[e.name,e.uid===o?` (you)`:``,e.alive?``:` · out`]}),(0,$.jsx)(BpRoundPutts,{uid:e.uid}),",
    )
    s = s[:start] + part + s[end:]

    # The final results list contains player UIDs in individual play. In team
    # play the row UID is a team, so an extra per-player list covers that mode
    # and players who left before finalization.
    start = s.index("function xt(")
    end = s.index("function ", start + 10)
    part = s[start:end]
    part = replace_once(
        part,
        "children:[e.name,e.uid===r?` (you)`:``,(0,$.jsx)(BpLeftMark,{row:e})]}),",
        "children:[e.name,e.uid===r?` (you)`:``,(0,$.jsx)(BpLeftMark,{row:e})]}),(0,$.jsx)(BpPlayerLeaderboardResult,{uid:e.uid}),",
    )
    part = replace_once(
        part,
        "(0,$.jsx)(BpScorecard,{})",
        "(0,$.jsx)(BpLeaderboardExtraPlayers,{}),(0,$.jsx)(BpScorecard,{})",
    )
    s = s[:start] + part + s[end:]
    # Six sites by contract: every rounded-full swatch that fell back to the
    # roster hue - lobby rows, standings, the podium circle and feed entries -
    # prefers a selected ball colour when the player has one.
    s = replace_count(
        s,
        "background:`hsl(${e.hue} 75% 62%)`",
        "background:e.ball?.color??`hsl(${e.hue} 75% 62%)`",
        6,
    )
    s += "\n" + (root / "scripts/mobile-standings.js").read_text()
    return s


patch("GameRoot-CeayFVAQ.js", game_patch)


def replay_patch(source):
    return (
        'import{sampleAt as bpSampleAt,activeNodesAt as bpActiveNodesAt}from"./replay-timeline.js";\n'
        + source
        + "\n"
        + (root / "scripts/party-replay-scene.js").read_text()
    )


patch("Replay3D-DUC5tVmn.js", replay_patch)


def logical_name(path):
    """The upstream hash suffix is a build artifact; patches pin by stem."""
    name = Path(path).name
    match = re.fullmatch(r"(.+)-[\w-]{8}\.(js|css)", name)
    return match.group(1) + "." + match.group(2) if match else name


def check_anchors(directory):
    """
    Dry-run every registered patch body against the bundles in `directory`.

    A patched name like `GameRoot-CeayFVAQ.js` never appears verbatim in a new
    upstream build - the hash suffix changes - so each patch is matched by
    logical name. The patch body is run on the captured text exactly as apply
    mode would run it: every `replace_count` assertion fires on a drifted
    anchor and `str.index` raises on a moved splice point, so a failure names
    the anchor that no longer holds. Nothing is written.
    """
    captured_assets = sorted((directory / "assets").glob("*.js"))
    report = []
    for pinned, fn in PATCHES:
        candidates = [
            path for path in captured_assets if logical_name(path) == logical_name(pinned)
        ]
        if not candidates:
            report.append(
                {
                    "bundle": pinned,
                    "status": "missing",
                    "detail": "no captured bundle by that logical name",
                }
            )
            continue
        for candidate in candidates:
            try:
                fn(candidate.read_text())
            except Exception as error:
                detail = getattr(error, "args", None)
                report.append(
                    {
                        "bundle": pinned,
                        "candidate": candidate.name,
                        "status": "failed",
                        "detail": repr(detail[0] if detail else error),
                    }
                )
            else:
                report.append({"bundle": pinned, "candidate": candidate.name, "status": "ok"})
    return report


if __name__ != "__main__":
    # Imported for check_anchors or the PATCHES registry (diff-capture.py):
    # registration already ran above; nothing else executes.
    pass
elif "--check-anchors" in sys.argv:
    try:
        target_directory = Path(sys.argv[sys.argv.index("--check-anchors") + 1])
    except IndexError:
        raise SystemExit("--check-anchors needs a capture directory") from None
    print(json.dumps(check_anchors(target_directory), indent=2))
    raise SystemExit(0)
else:
    _stage = os.environ.get("BP_STAGE_WEB")
    if not _stage:
        raise SystemExit("patch-client.py must run through prepare-client.py")
    web = Path(_stage)
    if not web.is_dir():
        raise SystemExit(f"Staging directory does not exist: {web}")

    for name, fn in PATCHES:
        target = web / "assets" / name
        target.write_text(fn(target.read_text()))

    # Strip the captured CSS import of Google fonts for isolated local mode.
    p = web / "assets/styles-DyWsVqf1.css"
    s = p.read_text()
    p.write_text(
        re.sub(r'^@import "[^"]+";', "", s, count=1)
        + "\n"
        + (root / "scripts/better-party.css").read_text()
    )
    # Server-side original validator import closure. This is generated output, so it is
    # written into the staging directory next to the prepared client and published with
    # it. It must never be written under private-client/, which holds the immutable
    # archived originals that the lock hashes.
    validation = web / "validation"
    validation.mkdir(exist_ok=True)
    for path in json.loads((root / "scripts/client-lock.json").read_text()):
        if path.startswith("/assets/") and path.endswith(".js"):
            source = private / path.lstrip("/")
            shutil.copyfile(source, validation / source.name)
    (validation / "index-DLtiV-XW.js").write_text("export const ln={};")
    # A build stamp, so a prepared client can say which source produced it. Without
    # one, a `web/` left over from an earlier checkout starts silently and serves a
    # client whose patches do not match the server that is running - the failure shows
    # up as a broken button rather than an error. The hash is over the patcher's own
    # inputs: the Python patcher and every snippet it splices, so any change to the
    # client build changes the stamp.
    build_inputs = [
        root / "scripts" / "patch-client.py",
        root / "scripts" / "upgrade-canvas-patch.py",
        root / "scripts" / "upgrade-ball.js",
        root / "scripts" / "device-clock.js",
    ] + sorted(
        root / "scripts" / name
        for name in (
            "client-bootstrap.js",
            "party-loading.js",
            "party-overlay.js",
            "party-entry.js",
            "party-route.js",
            "party-runtime.js",
            "party-transport.js",
            "picker-playlist.js",
            "picker-ui.js",
            "picker-catalog.js",
            "picker-generator.js",
            "picker.js",
            "results-export.js",
            "bp-ghost-color.js",
            "lobby.js",
            "match-details.js",
            "mobile-standings.js",
            "host-menu.js",
            "player-management.js",
            "better-party.css",
            "party-replay-scene.js",
            "replay-timeline.js",
            "replay-page.js",
            "spectator-follow.js",
            "follow-camera.js",
            "follow-controls.js",
        )
    )
    build_hash = hashlib.sha256()
    for path in build_inputs:
        build_hash.update(path.name.encode())
        build_hash.update(path.read_bytes())
    # Include the exact upstream asset lock in the build identity; two patches
    # applied to different original bundles are different clients even when
    # the authored patch files themselves happen to be identical.
    lock_bytes = (root / "scripts/client-lock.json").read_bytes()
    upstream_pin = hashlib.sha256(lock_bytes).hexdigest()[:16]
    build_hash.update(lock_bytes)
    (web / "build.json").write_text(
        json.dumps(
            {
                "clientBuild": build_hash.hexdigest()[:16],
                "upstreamPin": upstream_pin,
                "assets": len(json.loads(lock_bytes)),
            },
            indent=2,
        )
        + "\n"
    )
    print(
        "Patched isolated browser bootstrap, local join, local catalog, original validation; Party transport, scene readiness, and initial ball placement patched; shot physics unchanged."
    )
