// A compact extension of the original colored-initials sprite, not a new HUD.
// Called only when an opponent's accepted stroke count changes. React's memo
// and the original sprite cleanup dispose the previous texture.
export function bpPartyNametag(initials, hue, strokes, CanvasTexture) {
  const canvas = globalThis.document.createElement('canvas');
  canvas.width = 192;
  canvas.height = 64;
  const context = canvas.getContext('2d');
  context.fillStyle = `hsl(${hue} 70% 45%)`;
  context.beginPath();
  context.roundRect(6, 6, 180, 52, 16);
  context.fill();
  context.fillStyle = '#ffffff';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.font = 'bold 32px system-ui, sans-serif';
  context.fillText(initials, 62, 34, 94);
  context.fillStyle = 'rgba(255, 255, 255, .35)';
  context.fillRect(122, 17, 2, 32);
  context.fillStyle = '#ffffff';
  context.font = '700 31px system-ui, sans-serif';
  context.fillText(String(strokes), 154, 34, 45);
  const texture = new CanvasTexture(canvas);
  texture.anisotropy = 4;
  return texture;
}
