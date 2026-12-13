"""December 12 GameCanvas/convert adapter for staged copies only.

Use patch_canvas for GameCanvas-Dp5_D-Sc.js and patch_ball for convert-CdfKMYkw.js.
Keep runtime_patch and pause_physics_patch on runtime and Overlays respectively.
The latter gates both the legacy frame callbacks and the v2 fixed-step clock.
"""

import hashlib
from pathlib import Path

# cosmetics-B4RpYGv4 imports N (Jo, keyed by cosmetic key). A is now a POST handler.
REGISTRY = 'import{N as bpBallRegistry}from"./index-DLtiV-XW.js";'
RUNTIME = "./runtime-B1o-3aWy.js"
SOCKET_START = "function en(e,t,n={})"
SOCKET_END = "function tn({width:e,height:t},n)"
SOCKET_DIGEST = "81d2768cbd862accba51827df99915a9bd7c0f470084571b0c619cf55c5a3c49"

# Zn -> en. These are the module bindings used by the original switch,
# subscription and presence timer. Wn shadows several of them locally.
CANVAS_BINDINGS = """
const transportPartyStore = T;
const transportGameStore = A;
const transportSettings = C;
const transportScene = M;
const registerTransportSender = re;
const setTransportIdentity = ne;
const updateTransportParty = D;
const setTransportFlyCamera = te;
const setTransportRoster = ue;
const setTransportBoard = oe;
const setTransportFinal = ee;
const removeTransportGhost = F;
const showTransportCompletion = L;
const transportGhostHue = ve;
const setTransportError = E;
const updateTransportGhost = ye;
const isTransportSpectator = le;
const followUseFrame = R;
const followUseThree = z;
const followReact = W;
const FollowVector = P;
const followGhosts = I;
const followScene = M;
"""

# Preserve en's reconnect handling before the adapter checks the local attempt.
# Zt prefers this socket for duplicate UIDs. Qt only re-ranks on duplicates.
NORMALIZE_PLAYERS = """
if (message.t === 'roster' && Array.isArray(message.players)) {
  message.players = Zt(message.players, connectionId);
}
if ((message.t === 'board' || message.t === 'final') && Array.isArray(message.standings)) {
  const standings = Qt(message.standings);
  if (message.t === 'final' && standings !== message.standings) {
    message.podium = standings.slice(0, 3);
  }
  message.standings = standings;
}
"""

VIEW_STATE = """
const bpSpectating=x(T,state=>state.active && state.selfRole==='spectator');
const bpHideLocalBall=x(T,state=>state.active && (
  !state.bpInitialSnapshot || state.selfRole==='spectator' ||
  !state.roster.some(player=>player.uid===state.self?.uid)
));
const bpWatchPhase=x(transportGameStore,state=>state.phase);
const bpFollowId=x(T,state=>followTarget(state,bpWatchPhase)?.id??null);
const bpObserver=x(T,state=>canWatch(state,bpWatchPhase));
const it=ke||rt||bpSpectating||bpObserver;
const bpObserverCamera=bpFollowId ? BpFollowCamera : En;
"""

# Dn -> Je. m is the rigid body, y the rendered group, b the century
# marker and B the kinematic/sunk flag. N runs before Ga at priority -100.
BALL_SETUP = """
const bpAttempt = L.useRef(null);
const bpSpawn = bpLevel ? ut(bpLevel).spawn : null;
const bpPosition = bpSpawn ? [bpSpawn[0],bpSpawn[1]+F.ballRadius,bpSpawn[2]] : [0,F.ballRadius,0];
const bpReady = () => bpRuntimeReady.current && w.state.level?.id === bpLevel.id;
N(() => {
  if (bpLevel && bpReady()) {
    bpPlaceBall({
      body:m.current, game:w.state, attempt:bpAttempt, position:bpPosition,
      scene:D, zero:Y, dynamic:s.Dynamic, sunk:B, mesh:y.current, marker:b.current, century:e
    });
  }
}, -101);
"""


def _replace(source: str, anchor: str, replacement: str, expected: int = 1) -> str:
    count = source.count(anchor)
    if count != expected:
        raise ValueError(f"Expected {expected} occurrences of {anchor!r}, found {count}")
    return source.replace(anchor, replacement)


def _script(root: Path, name: str) -> str:
    return "\n" + (root / "scripts" / name).read_text(encoding="utf-8") + "\n"


def _transport(source: str, root: Path) -> str:
    start = source.index(SOCKET_START)
    end = source.index(SOCKET_END, start)
    adapter = source[start:end]
    if hashlib.sha256(adapter.encode()).hexdigest() != SOCKET_DIGEST:
        raise ValueError("Unreviewed party socket implementation")
    transport = _replace(_script(root, "party-transport.js"), "export { connectBetterParty };", "")
    dispatch = "switch (message.t) {"
    transport = _replace(transport, dispatch, NORMALIZE_PLAYERS + dispatch)
    source = _replace(source, adapter, CANVAS_BINDINGS + transport)
    return _replace(
        source, "return en(U,T.state.self,", "return connectBetterParty(U,T.state.self,"
    )


def _ghosts(source: str, root: Path) -> str:
    # The shader meshes must also remain visible when following with ghosts off.
    source = _replace(source, "t!==void 0&&!V&&!H&&(0,G.jsxs)", "(H||t!==void 0&&!V)&&(0,G.jsxs)")
    source = _replace(source, "if(!C.state.ghosts)return", "if(!bpShowGhosts())return", 2)
    source = _replace(source, "visible=!!i&&C.state.ghosts", "visible=!!i&&bpShowGhosts()")
    source = _replace(
        source, "let s=C.state.ghosts,c=H(s,I.size,At)", "let s=bpShowGhosts(),c=H(s,I.size,At)"
    )
    source += """
function bpShowGhosts() {
  return transportSettings.state.ghosts || !!followTarget(transportPartyStore.state, transportGameStore.state.phase);
}
"""
    source = _replace(source, "d=0;for(let[e,t]of I)", "d=0;let bpAnimated=0;for(let[e,t]of I)")
    # The trajectory sample shadows the roster id in just this branch.
    source = _replace(
        source,
        "let e=be(t.tr,t.trDt,(l-t.trStart)/1e3);t.cx=e.x,t.cy=e.y,t.cz=e.z,e.done",
        "let sample=be(t.tr,t.trDt,(l-t.trStart)/1e3);t.cx=sample.x,t.cy=sample.y,t.cz=sample.z,sample.done",
    )
    source = _replace(
        source,
        "t.ballColor?X.set(t.ballColor):X.setHSL(t.hue/360,.75,.62)",
        "bpGhostColor(e,t,X,bpAnimated,Ct),t.ballEffect&&bpAnimated++",
        2,
    )
    source += _replace(
        _script(root, "bp-ghost-color.js"), "export function bpGhostColor", "function bpGhostColor"
    )
    source = _replace(
        source,
        "function Yt({player:e}){",
        """function Yt({player:e}){
const bpPutts=x(T,state=>state.board?.putts?.find(player=>player.uid===e.uid)?.strokes??null);
""",
    )
    source = _replace(
        source,
        "map:Jt(qt(e.name),e.hue)",
        "map:bpPutts===null?Jt(qt(e.name),e.hue):bpPartyNametag(qt(e.name),e.hue,bpPutts,ge)",
    )
    source = _replace(source, "[e.name,e.hue]", "[e.name,e.hue,bpPutts]")
    source = _replace(source, "scale:[.26,.13,1]", "scale:[bpPutts===null?0.26:0.39,0.13,1]")
    return source + _replace(
        _script(root, "party-nametag.js"),
        "export function bpPartyNametag",
        "function bpPartyNametag",
    )


def patch_canvas(source: str, root: Path) -> str:
    source = _transport(source, root)
    source = _ghosts(source, root)
    source = _replace(
        source, "Date.now()<r.timerEndsAt", "(!r.timerEndsAt||Date.now()<r.timerEndsAt)"
    )
    source = _replace(
        source,
        "Nn(E);let D=",
        """Nn(E);
const bpPaused=x(T,state=>!!state.bpPausedAt);
const bpAdminAttempt=x(T,state=>state.bpAttempt??0);
let D=""",
    )
    source = _replace(
        source,
        "ge=(0,W.useCallback)(()=>{window.setTimeout(()=>pe(!0),2500)},[])",
        "ge=(0,W.useCallback)(()=>{bpScenePrepared(E.id);window.setTimeout(()=>pe(!0),2500)},[E,bpAdminAttempt])",
    )
    source = _replace(source, "paused:Le(E)===2,debug:Pn", "paused:Le(E)===2||bpPaused,debug:Pn")
    source = _replace(
        source,
        "Le(E)===2?`${E.id}:2`:`legacy`",
        '(Le(E)===2?`${E.id}:2`:`legacy`)+":"+bpAdminAttempt',
    )
    source = _replace(source, ",it=ke||rt;return", ";" + VIEW_STATE + "return")
    source = _replace(
        source,
        "(0,G.jsx)(Ve,{century:re})",
        "!bpHideLocalBall&&(0,G.jsx)(Ve,{century:re,bpLevel:H?E:void 0,bpRuntimeReady:B})",
    )
    # He and Ge render shadow and aim. kt shows the first-shot hint.
    # Leave We (pointer tracking), et (particles) and the course mounted.
    for component in ("He", "Ge", "kt"):
        mount = f"(0,G.jsx)({component},{{}})"
        source = _replace(source, mount, "!bpHideLocalBall&&" + mount)
    source = _replace(
        source,
        "it?(0,G.jsx)(En,{}):(0,G.jsx)(Tn,",
        "it?(0,G.jsx)(bpObserverCamera,{targetId:bpFollowId},bpFollowId):(0,G.jsx)(Tn,",
    )
    source = _replace(source, "(0,G.jsx)(b,{})", "(0,G.jsx)(b,{}),(0,G.jsx)(BpDeviceClock,{})")
    return (
        REGISTRY + "import{bpConnection,bpAck,bpScenePrepared,transportSceneReadyLevelId,"
        f'receiveTransportHostToken,clearTransportHostToken,bpReceiveVote,bpWatchLive,bpHostNotice}}from"{RUNTIME}";'
        'import{followTarget,canWatch,liveGhost}from"./bp-spectator-follow.js";'
        + source
        + _script(root, "follow-camera.js")
        + _script(root, "device-clock.js")
    )


def patch_ball(source: str, root: Path) -> str:
    source = _replace(source, "!t&&e&&n>0?(K.copy", "!t&&e&&n>0&&y()?(K.copy")
    source = _replace(
        source,
        "function Je({century:e=!1,quiet:t=!1}){",
        """function Je({century:e=!1,quiet:t=!1,bpLevel,bpRuntimeReady}){
const bpPlayer=f(bpPartyStore,state=>bpLevel?state.roster.find(player=>player.uid===state.self?.uid):undefined);
""",
    )
    source = _replace(
        source,
        ",P=!e&&!O?A:void 0,me=",
        """;
const bpAppearance=bpLocalAppearance(bpPlayer,bpBallRegistry,e,O,ce,A);
const P=bpAppearance.effect;
let me=""",
    )
    source = _replace(
        source, "O?c.color.set(`#ffd76b`):c.color.set(ce)", "c.color.set(bpAppearance.color)"
    )
    source = _replace(source, "color:O?`#ffd76b`:ce", "color:bpAppearance.color")
    source = _replace(
        source,
        "return c((t,a)=>{let o=i?a:Math.min(a,Ie)",
        BALL_SETUP + "return c((t,a)=>{let o=i?a:Math.min(a,Ie)",
    )
    source = _replace(
        source,
        "let d=w.state;if(d.teleport)",
        "let d=w.state;if(bpLevel&&!bpReady()){return;}if(d.teleport)",
    )
    source = _replace(
        source,
        "position:[0,F.ballRadius,0],onCollisionEnter",
        "position:bpPosition,onCollisionEnter",
    )
    helper = _replace(_script(root, "upgrade-ball.js"), "export function bp", "function bp", 2)
    return REGISTRY + f'import{{E as bpPartyStore}}from"{RUNTIME}";' + source + helper


def _check_capture(root: Path) -> None:
    """Offline regression check. Parse in memory and compare native simulation regions."""
    import subprocess

    assets = root / "private-client" / "assets"
    canvas = (assets / "GameCanvas-Dp5_D-Sc.js").read_text(encoding="utf-8")
    ball = (assets / "convert-CdfKMYkw.js").read_text(encoding="utf-8")
    patched_canvas = patch_canvas(canvas, root)
    patched_ball = patch_ball(ball, root)
    for module in (patched_canvas, patched_ball):
        subprocess.run(
            ["node", "--input-type=module", "--check"], input=module, text=True, check=True
        )

    for original, patched, start, end in (
        (canvas, patched_canvas, "function An(", "function Mn("),  # course events
        (canvas, patched_canvas, "M.zones=E.pieces.flatMap", "M.hazards=_(E)"),
        (ball, patched_ball, "function Ae(", "var je="),  # fan and radial forces
        (ball, patched_ball, "if(d.teleport)", "position:[0,F.ballRadius,0]"),
        (ball, patched_ball, "onCollisionEnter:", "color:O?`#ffd76b`:ce"),
    ):
        offset = original.index(start)
        region = original[offset : original.index(end, offset)]
        if patched.count(region) != 1:
            raise ValueError(f"Native simulation changed at {start!r}")


if __name__ == "__main__":
    _check_capture(Path(__file__).resolve().parents[1])
