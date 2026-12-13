import { expect, test } from 'bun:test';
import { validateCourse } from '../src/upstream/client-adapter.js';

// Read from the December client's original validator. This deliberately avoids
// reimplementing the schema: accepting a map with these features proves that
// the server's catalog entrypoint preserves its recognized December payload.
const level = () => ({
  id: 'december-geometry',
  name: 'Original title',
  runtimeVersion: 2,
  par: 3,
  theme: 'day',
  pieces: [
    {
      piece: 'start',
      x: 0,
      z: 3,
      y: 0,
      appearance: { color: '#112233', part: 'both', sideColor: '#445566' },
    },
    { piece: 'straight', x: 0.25, z: 2.25, y: -0.5 },
  ],
  ball: { x: 0, z: 2.8, y: 0 },
  cup: { x: 0, z: -6.5, y: 0 },
  overlays: [
    { kind: 'box', x: 1, z: 1, y: 0, size: [2, 1, 2], solid: true },
    { kind: 'sphere', x: 0, z: 1, y: 0, size: [1, 1, 1], solid: false },
    { kind: 'cylinder', x: 1, z: 3, y: 0, radius: 0.6, height: 1, solid: true },
    { kind: 'cone', x: 2, z: 4, y: 0, radius: 0.6, height: 1, solid: true },
    { kind: 'hazard', x: 2, z: 2, y: 0, width: 2, depth: 3, look: 'water', border: false },
    { kind: 'hazard', x: 0, z: 4, y: 0, width: 2, depth: 3, look: 'lava', border: true },
  ],
  decor: [{ x: 1, y: 0, z: 1, items: ['bridge-stone', 'cliff-waterfall', 'river-pond'] }],
});

test('the pinned validator preserves December geometry and hazard fields', () => {
  const original = level();
  const validated = validateCourse(original, 'Community title');
  expect(validated.name).toBe('Community title');
  expect(validated.par).toBe(3);
  expect(validated.pieces).toEqual(original.pieces);
  expect(validated.overlays).toEqual(original.overlays);
  expect(validated.decor).toEqual(original.decor);
  expect(original.name).toBe('Original title');
});

test('the December validator rejects invalid new shape parameters', () => {
  const invalid = level();
  invalid.overlays[0].size = [2, -1, 2];
  expect(() => validateCourse(invalid, 'Community title')).toThrow();
});
