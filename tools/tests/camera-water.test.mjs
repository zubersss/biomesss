// The camera's eye and the water (game/camera.js waterAt, coverWaterLevel): the eye keeps above the water's surface as
// it keeps above the ground, and comes closer rather than dip under it; there is no picture from under the water.
// Until then it kept clear of the solid ground only, so swimming and looking up, or with the eye swung out over a pond,
// it sat under the drawn surface. node --test tools/tests/camera-water.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { FollowCamera, coverWaterLevel } from '../../src/game/camera.js';
import { Player } from '../../src/game/player.js';

const swimmer = () => { const p = new Player(); p.place(100, -1.15, 100, 0); p.swimming = true; p.onGround = false; return p; };
// the camera after `n` frames of the right thumb dragged up (lookDY < 0: looking up) or still
const run = (p, { heightAt, waterAt = null, lookDY = 0, n = 45, pitch }) => {
  const c = new FollowCamera(); c.snap(p); c.waterAt = waterAt; if (pitch !== undefined) c.pitch = pitch;
  for (let i = 0; i < n; i++) c.update(1 / 30, 0, i < 15 ? lookDY : 0, p, 16 / 9, heightAt);
  return c;
};

test('swimming in a lake and looking up: the eye stays above the surface (it sat 2 m under it before)', () => {
  const bed = () => -3, surface = () => 0;
  const before = run(swimmer(), { heightAt: bed, lookDY: -300 });
  assert.ok(before.y < -1, 'as it was: under the water, at ' + before.y.toFixed(2));
  const c = run(swimmer(), { heightAt: bed, waterAt: surface, lookDY: -300 });
  assert.ok(c.pitch < -1, 'looking up: pitch ' + c.pitch.toFixed(2));
  assert.ok(c.y >= 0.3 - 1e-6, 'eye at ' + c.y.toFixed(3));
  // (it came in close rather than hang under the water further back)
  assert.ok(c._d <= 1.0, 'distance ' + c._d.toFixed(2));
});

test('swimming and looking down as usual: the camera is where it was', () => {
  const bed = () => -3, surface = () => 0;
  const a = run(swimmer(), { heightAt: bed }), b = run(swimmer(), { heightAt: bed, waterAt: surface });
  assert.ok(Math.abs(a._d - b._d) < 1e-9 && Math.abs(a.y - b.y) < 1e-9, `${a._d} ${a.y} vs ${b._d} ${b.y}`);
});

test('on dry land the water changes nothing', () => {
  const hill = (x, z) => 0.1 * (z - 100), dry = () => -Infinity;
  const p = new Player(); p.place(100, 0, 100, 0);
  const a = run(p, { heightAt: hill, lookDY: -300 }), b = run(p, { heightAt: hill, waterAt: dry, lookDY: -300 });
  assert.equal(a.y, b.y); assert.equal(a._d, b._d); assert.equal(a.x, b.x); assert.equal(a.z, b.z);
});

test('standing on a bank with the eye swung out over a pond: the eye stays out of the pond', () => {
  // land 1 m high up to z = 101, a pond behind (its bed 2 m down, its surface at 0); looking up a little, the camera
  // hangs over the pond
  const ground = (x, z) => (z < 101 ? 1 : -2), pond = (x, z) => (z < 101 ? -Infinity : 0);
  const p = new Player(); p.place(100, 1, 100, 0);
  const before = run(p, { heightAt: ground, pitch: -0.5 });
  assert.ok(before.z > 101 && before.y < 0, `as it was: over the pond (z ${before.z.toFixed(1)}) and in it (y ${before.y.toFixed(2)})`);
  const c = run(p, { heightAt: ground, waterAt: pond, pitch: -0.5 });
  assert.ok(c.z > 101 && c.y >= 0.3 - 1e-6, `eye at y ${c.y.toFixed(2)}, z ${c.z.toFixed(2)}`);
  assert.ok(c._d > 3, 'it comes in only as far as the water makes it: ' + c._d.toFixed(2));
});

test('the coarse report gives the level of the water, whatever the bed under it', () => {
  // the GPU's cover cell: 4 x 4 of the map's 3 m cells, its depth the mean at four spots (wgsl/sim.js COVER)
  const cell = 3, k = 4, nw = 16, surface = 5;
  const bed = (x, z) => 3 - 0.02 * x - 0.0004 * (z - 96) * (z - 96) - (x > 120 ? 2 : 0);   // a lake bed, sloping, curved and stepped
  const map = { cell, solidAt: (x, z) => (x < 60 ? 9 : bed(x, z)) };                         // (dry land at x < 60, above the surface)
  const water = new Float32Array(nw * nw);
  for (let j = 0; j < nw; j++) for (let i = 0; i < nw; i++) {
    let d = 0;
    for (const [a, b] of [[1, 1], [3, 1], [1, 3], [3, 3]]) { const x = (i * k + a + 0.5) * cell, z = (j * k + b + 0.5) * cell; d += Math.max(0, surface - map.solidAt(x, z)); }
    water[j * nw + i] = d / 4;
  }
  for (const [x, z] of [[100, 30], [130, 90], [170, 150], [75, 170]]) {
    const lv = coverWaterLevel(water, nw, k, map, x, z);
    assert.ok(Math.abs(lv - surface) < 1e-4, `level at ${x}, ${z}: ${lv}`);
  }
  assert.equal(coverWaterLevel(water, nw, k, map, 20, 50), -Infinity, 'dry land: no water');
  // (outside the report: its nearest cell)
  assert.ok(Math.abs(coverWaterLevel(water, nw, k, map, 1e5, 30) - surface) < 1e-4);
});
