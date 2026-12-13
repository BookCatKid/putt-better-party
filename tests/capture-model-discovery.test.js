import { expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import path from 'node:path';

const captureScript = path.resolve(import.meta.dir, '../scripts/capture-client.py');

/** The model filenames are dynamically resolved from tables in the original bundles. */
test('capture discovers piece and decoration models across old and new module names', () => {
  const bundles = {
    '/assets/registry-12345678.js': 'var pieces={straight:`straight.glb`};',
    '/assets/hazard-12345678.js': 'var pieces={"ramp-new":`ramp-new.glb`};',
    '/assets/courseEventRuntime-12345678.js':
      'var decor={tree:`tree_default.glb`,"golf-club":`club-red.glb`};',
    '/assets/Decor-12345678.js':
      'var decor={"cliff-block":`cliff_block_rock.glb`,"lost-ball-green":`ball-green.glb`};',
    '/assets/index-12345678.js': 'const sound="/sfx/putt-1.mp3";',
    '/assets/audio-12345678.js': 'var sounds={putt:1,bounce:2,hole:1,iron:1,drive:1};',
  };
  const script = `
import importlib.util, json
spec = importlib.util.spec_from_file_location('capture', ${JSON.stringify(captureScript)})
capture = importlib.util.module_from_spec(spec)
spec.loader.exec_module(capture)
files = json.loads(${JSON.stringify(JSON.stringify(bundles))})
print(json.dumps(sorted(capture.registry_media({name: content.encode() for name, content in files.items()}))))
`;
  const result = spawnSync('python3', ['-c', script], { encoding: 'utf8' });
  expect(result.status).toBe(0);
  expect(JSON.parse(result.stdout)).toEqual([
    '/models/decor/cliff_block_rock.glb',
    '/models/decor/tree_default.glb',
    '/models/minigolf/ball-green.glb',
    '/models/minigolf/club-red.glb',
    '/models/minigolf/ramp-new.glb',
    '/models/minigolf/straight.glb',
    '/sfx/bounce-1.mp3',
    '/sfx/bounce-2.mp3',
    '/sfx/drive-1.mp3',
    '/sfx/hole-1.mp3',
    '/sfx/iron-1.mp3',
    '/sfx/putt-1.mp3',
  ]);
});
