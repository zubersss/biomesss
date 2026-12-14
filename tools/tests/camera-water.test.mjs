// The camera's eye and the water (game/camera.js waterAt, coverWaterLevel): the eye keeps above the water's surface as
// it keeps above the ground, and comes closer rather than dip under it; there is no picture from under the water.
// Until then it kept clear of the solid ground only, so swimming and looking up, or with the eye swung out over a pond,
// it sat under the drawn surface. node --test tools/tests/camera-water.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { FollowCamera, coverWaterLevel, eyeWaterLevel } from '../../src/game/camera.js';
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

// The coarse report as the GPU makes it (wgsl/sim.js COVER): each cover cell is k x k of the map's 3 m cells, its depth
// the mean at four spots of it (k/4 and 3k/4 cells in), of the water standing at `surface(x, z)` over map.solidAt
function coverOf(map, nw, k, surface) {
  const water = new Float32Array(nw * nw), cell = map.cell;
  for (let j = 0; j < nw; j++) for (let i = 0; i < nw; i++) {
    let d = 0;
    for (const [a, b] of [[1, 1], [3, 1], [1, 3], [3, 3]]) { const x = (i * k + a + 0.5) * cell, z = (j * k + b + 0.5) * cell; d += Math.max(0, surface(x, z) - map.solidAt(x, z)); }
    water[j * nw + i] = d / 4;
  }
  return water;
}

test('the coarse report gives the level of the water, whatever the bed under it', () => {
  const cell = 3, k = 4, nw = 16, surface = 5;
  const bed = (x, z) => 3 - 0.02 * x - 0.0004 * (z - 96) * (z - 96) - (x > 120 ? 2 : 0);   // a lake bed, sloping, curved and stepped
  const map = { cell, solidAt: (x, z) => (x < 60 ? 9 : bed(x, z)) };                         // (dry land at x < 60, above the surface)
  const water = coverOf(map, nw, k, () => surface);
  for (const [x, z] of [[100, 30], [130, 90], [170, 150], [75, 170]]) {
    const lv = coverWaterLevel(water, nw, k, map, x, z);
    assert.ok(Math.abs(lv - surface) < 1e-4, `level at ${x}, ${z}: ${lv}`);
  }
  assert.equal(coverWaterLevel(water, nw, k, map, 20, 50), -Infinity, 'dry land: no water');
  // (outside the report: its nearest cell)
  assert.ok(Math.abs(coverWaterLevel(water, nw, k, map, 1e5, 30) - surface) < 1e-4);
});

test('a shore inside a cell of the coarse report: the level is the water\'s, not lifted by the dry bank', () => {
  // (review of round 3: the shore above fell on a cell's edge, x = 60. Here the banks cross cells anywhere: a lake with
  // its shore winding through the cells, and banks of every height over it. Until then each dry spot of a cell added
  // a quarter of its bank's height over the water.)
  const cell = 3, k = 4, nw = 24, surface = 1.5;
  const ground = (x, z) => { const r = Math.hypot(x - 150, z - 140); return r < 70 + 9 * Math.sin(z * 0.11) ? -3 + 0.02 * r : 1.5 + 0.4 * (r - 60) + 3 * Math.sin(x * 0.07); };
  const map = { cell, solidAt: ground }, water = coverOf(map, nw, k, () => surface);
  let wet = 0, shore = 0, worst = 0;
  for (let j = 0; j < nw; j++) for (let i = 0; i < nw; i++) {
    if (!(water[j * nw + i] > 0.05)) continue;
    const x = (i + 0.5) * k * cell, z = (j + 0.5) * k * cell, lv = coverWaterLevel(water, nw, k, map, x, z);
    wet++; worst = Math.max(worst, Math.abs(lv - surface));
    let dry = 0; for (const [a, b] of [[1, 1], [3, 1], [1, 3], [3, 3]]) if (ground((i * k + a + 0.5) * cell, (j * k + b + 0.5) * cell) > surface) dry++;
    if (dry) shore++;
  }
  assert.ok(wet > 40 && shore > 10, `${wet} wet cells, ${shore} of them on the shore`);
  assert.ok(worst < 1e-4, 'off by ' + worst.toFixed(5) + ' m at the worst');
});

test('swimming in a river narrower than a cell, between high banks: the eye stays where the river puts it', () => {
  // the reviewer's river: 8 m wide (x 102..110) between banks 8 m high, its bed 2 m down, its surface at 0; the cover
  // cell [96, 108) holds a dry spot of the bank and a wet one of the river in each row. The mean level was 4 m there.
  const cell = 3, k = 4, nw = 32, ground = (x, z) => (x > 102 && x < 110 ? -2 : 8), map = { cell, solidAt: ground };
  const water = coverOf(map, nw, k, () => 0), coarse = (x, z) => coverWaterLevel(water, nw, k, map, x, z);
  for (const x of [97, 103, 106, 107.9]) assert.ok(Math.abs(coarse(x, 100)) < 1e-4, `level at x ${x}: ${coarse(x, 100)}`);
  // (the next cell's spots, at x 112.5 and 118.5, are all on the bank: the report sees no water there)
  assert.equal(coarse(109, 100), -Infinity);
  // the swimmer mid-river facing along it (north): the eye as with the true surface, and as with none
  const p = new Player(); p.place(106, -1.15, 100, 0); p.swimming = true; p.onGround = false;
  const exact = (x, z) => (x > 102 && x < 110 ? 0 : -Infinity);
  const a = run(p, { heightAt: ground }), b = run(p, { heightAt: ground, waterAt: exact }), c = run(p, { heightAt: ground, waterAt: coarse });
  // and as main.js hands it the level: the probe's under the player, the coarse one elsewhere; were the coarse one
  // still lifted by the banks, near the player the probe's is taken all the same
  const probe = { level: 0, x: 106, z: 100 }, lifted = (x, z) => coarse(x, z) + 4;
  const d = run(p, { heightAt: ground, waterAt: (x, z) => eyeWaterLevel(probe, x, z, coarse) });
  const e = run(p, { heightAt: ground, waterAt: (x, z) => eyeWaterLevel(probe, x, z, lifted) });
  for (const [name, q] of [['exact', b], ['coarse', c], ['main.js', d], ['main.js, lifted coarse', e]])
    assert.ok(Math.abs(q._d - a._d) < 1e-6 && Math.abs(q.y - a.y) < 1e-6, `${name}: ${q._d.toFixed(2)} m back at y ${q.y.toFixed(2)} (no water: ${a._d.toFixed(2)}, ${a.y.toFixed(2)})`);
  assert.ok(a._d > 6 && a.y < 2.5, `${a._d} ${a.y}`);
  // (where the probe found no water, or far from it, the coarse level is used)
  assert.equal(eyeWaterLevel({ level: -Infinity, x: 106, z: 100 }, 106, 100, () => 7), 7);
  assert.equal(eyeWaterLevel(probe, 106, 140, () => 7), 7);
  assert.equal(eyeWaterLevel(probe, 106, 140, null), -Infinity);
});
