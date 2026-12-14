// The same eastward launch in a west wind, with and without drag.
import assert from 'node:assert/strict';
import test from 'node:test';
import { Powers } from '../../src/game/powers.js';

async function flight(on, fps = 30) {
  const saved = globalThis.location;
  let P;
  try {
    globalThis.location = { search: on ? '' : '?airmotion=0' };
    const { Powers: WithFlag } = await import('../../src/game/powers.js?air-test=' + Number(on));
    P = new WithFlag(new Float32Array(96));
  } finally {
    if (saved === undefined) delete globalThis.location;
    else globalThis.location = saved;
  }
  P.windAt = (x, z, w) => { w[0] = -3; w[1] = 0; return w; };
  P._puff(100, 100, 7, 1, 30, 5.5, 0);
  const xs = [];
  for (let i = 1; i <= 8 * fps; i++) {
    P._mist(1 / fps);
    if (i % fps === 0) xs.push(P.fogs[0]);
  }
  return xs;
}
test('after the throw a small bank comes back with the breeze, at both time steps', async () => {
  const before = await flight(false), after = await flight(true), fine = await flight(true, 60);
  assert.ok(Math.abs(before[7] - 124.8) < 0.01);
  assert.equal(before[0], after[0]);
  assert.ok(after[1] > after[0] && after[7] < 100);
  assert.ok(Math.abs(after[7] - fine[7]) < 0.2);
  console.log('after 8 seconds, x relative to start', before[7] - 100, after[7] - 100);
});
test('a stopped puff neither moves nor loses its launch speed', () => {
  const P = new Powers(new Float32Array(96));
  P._puff(100, 100, 7, 1, 30, 5.5, 0);
  const p = P._fogs[0]; p.life = 24;
  P.timeAt = () => ({ scale: 0, rewind: 0 });
  P._mist(1 / 30);
  assert.deepEqual([p.x, p.z, p.vx, p.life], [100, 100, 5.5, 24]);
});
