// convert also serves non-party scenes. Only GameCanvas supplies a party level.
export function bpLocalAppearance(player, registry, century, rare, nativeColor, nativeEffect) {
  if (player?.colorOverride) {
    return { color: `hsl(${player.hue},75%,62%)`, effect: undefined };
  }
  if (player?.ball) {
    return { color: player.ball.color, effect: registry.get(player.ball.key)?.effect };
  }
  return {
    color: rare ? '#ffd76b' : nativeColor,
    effect: century || rare ? undefined : nativeEffect,
  };
}

// A new Rapier world can miss the outgoing world's one-shot teleport.
// Initialize each body/attempt before either driver steps, leaving the native
// after-step teleport intact for trajectory, waypoint and hazard bookkeeping.
export function bpPlaceBall({
  body,
  game,
  attempt,
  position,
  scene,
  zero,
  dynamic,
  sunk,
  mesh,
  marker,
  century,
}) {
  if (!body || (attempt.current?.body === body && attempt.current.seq === game.attemptSeq)) {
    return;
  }
  attempt.current = { body, seq: game.attemptSeq };
  if (game.phase !== 'aiming' || game.strokes !== 0) {
    return;
  }
  const [horizontal, height, depth] = position;
  body.setTranslation({ x: horizontal, y: height, z: depth }, true);
  body.setLinvel(zero, true);
  body.setAngvel(zero, true);
  if (sunk.current) {
    sunk.current = false;
    body.setBodyType(dynamic, true);
    if (mesh) {
      mesh.visible = true;
    }
    if (marker) {
      marker.visible = century;
    }
  }
  scene.discontinuitySeq++;
  scene.ballPos.set(...position);
}
