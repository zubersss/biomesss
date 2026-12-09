// The aim in the air (game/airaim.js): the eye's middle ray against the clouds' seeds, and open sky.
// node tools/tests/airaim.test.mjs
import { airAim, inCloud, AIR_REACH, AIR_NEAR } from '../../src/game/airaim.js';
import { SEED_GRID, SEED_CELL, SEED_FLOATS, SEED_COUNT } from '../../src/gpu/cloudseeds.js';
let ok = true;
const check = (name, cond, info) => { console.log((cond ? 'PASS ' : 'FAIL ') + name + (info !== undefined ? ' ' + JSON.stringify(info) : '')); if (!cond) ok = false; };
// one cloud: seed (2, 1) at frame (1500, 900), radius 300, 200 m thick at its middle, a heap, fully standing; base 0
const seeds = { data: new Float32Array(SEED_COUNT * SEED_FLOATS) };
// (a seed lives in the cell its middle lies in, whatever the grid's size: the i, j given are the cells of the 672 m grid the test was written on)
const put = (i0, j0, x, z, r, h, s, base = 0, flat = 0, at = null) => { const i = at ? at[0] : Math.floor(x / SEED_CELL), j = at ? at[1] : Math.floor(z / SEED_CELL); const o = (j * SEED_GRID + i) * SEED_FLOATS; seeds.data.set([x, z, r, h, s, base, flat, 0], o); };
put(2, 1, 1500, 900, 300, 200, 1);
const base = 800, band = [780, 1060], out = {};
check('inside its middle', inCloud(seeds, base, 0, 0, 1500, 900, 900));
check('above its dome at the middle (over 1000 m)', !inCloud(seeds, base, 0, 0, 1500, 1010, 900));
check('under its base', !inCloud(seeds, base, 0, 0, 1500, 790, 900));
check('beside it', !inCloud(seeds, base, 0, 0, 1900, 900, 900));
// the seed's shape is the seed map's (wgsl/cloudbody.js CLOUD_SEEDS): a middle dome out to 0.71 r, three lower shoulders
check('the middle dome is lower away from the middle (150 m out: 141 m thick)', [0, 1, 2, 3, 4, 5].every(k => { const a = k * 1.047, x = 1500 + 150 * Math.cos(a), z = 900 + 150 * Math.sin(a); return inCloud(seeds, base, 0, 0, x, 935, z) && !inCloud(seeds, base, 0, 0, x, 990, z); }));
{ // round the ring 0.8 r out, 30 m over the base: cloud where a shoulder stands, none between them (a lumpy outline, not one wide dome)
  let inN = 0, n = 0; for (let a = 0; a < 6.283; a += 0.05) { n++; if (inCloud(seeds, base, 0, 0, 1500 + 240 * Math.cos(a), 830, 900 + 240 * Math.sin(a))) inN++; }
  check('0.8 r out: cloud in the shoulders only (some of the ring, not all)', inN > 0.15 * n && inN < 0.85 * n, { share: +(inN / n).toFixed(2) });
  let rim = 0; for (let a = 0; a < 6.283; a += 0.05) if (inCloud(seeds, base, 0, 0, 1500 + 285 * Math.cos(a), 815, 900 + 285 * Math.sin(a))) rim++;
  check('at the rim (0.95 r): none', rim === 0, { rim }); }
check('a seed that hardly stands is no cloud', (() => { put(2, 1, 1500, 900, 300, 200, 0.05); const r = !inCloud(seeds, base, 0, 0, 1500, 900, 900); put(2, 1, 1500, 900, 300, 200, 1); return r; })());
check('the drift and the window: the cloud moved by (ox, oz)', inCloud(seeds, base, 200, -100, 1700, 900, 800) && !inCloud(seeds, base, 200, -100, 1300, 900, 900));
// the eye on the ground under the cloud's middle, looking straight up: the cloud's base at 800 m
let a = airAim(seeds, band, base, 0, 0, 1500, 10, 900, 0, 1, 0, Infinity, false, out);
check('looking up from under it: the cloud, at its base', a.on && a.cloud && Math.abs(a.y - 800) < 31 * 0.05 + 1, a);
// looking up at open sky (no cloud): the clouds' base plane
const s2 = Math.SQRT1_2;
a = airAim(seeds, band, base, 0, 0, 5000, 10, 5000, s2, s2, 0, Infinity, false, out);
check('open sky, looking up 45 degrees: the base plane, 790 m up, about 1117 m along', a.on && !a.cloud && Math.abs(a.y - 800) < 1e-6 && Math.abs(a.dist - 790 / s2) < 1e-3, a);
// too far: the base plane beyond AIR_REACH
a = airAim(seeds, band, base, 0, 0, 5000, 10, 5000, 0.999, 0.0447, 0, Infinity, false, out);
check('open sky nearly level: the base too far, nothing in the air', !a.on, { reach: AIR_REACH });
// looking at the ground (a ground hit 40 m off) under the cloud: the ground wins
a = airAim(seeds, band, base, 0, 0, 1500, 10, 900, 0, -1, 0, 40, true, out);
check('looking down at the ground: nothing in the air', !a.on, a);
// a flyer in the band, the cloud nearer than the ground far below
a = airAim(seeds, band, base, 0, 0, 1000, 900, 900, 1, 0, 0, 3000, true, out);
check('a flyer beside it 100 m over the base, looking at it: the middle dome\'s side, 184 m from its middle', a.on && a.cloud && Math.abs(a.x - 1316) < 3, a);
// a flyer in clear air between heaps, inside the seed's radius but outside its domes, looking at the heap: the heap
// (one wide dome a seed used to be: the eye counted as inside it and nothing was aimed at)
a = airAim(seeds, band, base, 0, 0, 1500 - 270, 900, 900, 1, 0, 0, 3000, true, out);
check('a flyer inside the seed\'s radius, outside its cloud: aims at the cloud', !inCloud(seeds, base, 0, 0, 1230, 900, 900) && a.on && a.cloud && a.dist > AIR_NEAR, a);
// the eye itself inside a seed's cloud (on high ground, or flying low among the clouds): no cloud is aimed at, so the
// powers still reach the ground (2026-12-06: the point used to come out on the eye, 0 m off)
a = airAim(seeds, band, base, 0, 0, 1500, 900, 900, 1, 0, 0, Infinity, false, out);
check('the eye inside the cloud: nothing in the air', !a.on, a);
a = airAim(seeds, band, base, 0, 0, 1500, 900, 900, 0.8, -0.6, 0, 500, true, out);
check('the eye inside the cloud, looking down at the ground: the ground wins', !a.on, a);
// a cloud whose rim is nearer than AIR_NEAR: the aim is no nearer than that (a point on the eye is no aim)
a = airAim(seeds, band, base, 0, 0, 1285, 850, 900, 1, 0, 0, Infinity, false, out);
check('a cloud 10 m ahead: the point is ' + AIR_NEAR + ' m off, not on the eye', a.on && a.cloud && a.dist >= AIR_NEAR - 1e-6, { dist: a.dist });
// just under the base, looking up at open sky: the base plane a few metres off is no aim
a = airAim(seeds, band, base, 0, 0, 5000, 790, 5000, 0, 1, 0, Infinity, false, out);
check('open sky 10 m under the base, looking up: nothing in the air', !a.on, a);
// a patch of deck (flat = 1): cloud where its domes stand, holes between them and toward its rim, as the body draws it
// (the ring 0.75 r out: 0.86 r until build 1016, when a deck kept its cover to 0.7 r and 0.39 of its thickness at its
// rim; now, as the seed map, its cover fades from 0.6 r and it thins to nothing at its rim, and at 0.86 r none is left:
// the owner's star-shaped hole with straight sides in a storm's deck, round 3)
{ put(5, 5, 3700, 3700, 500, 120, 1, 0, 1);
  let inN = 0, n = 0; for (let a2 = 0; a2 < 6.283; a2 += 0.05) { n++; if (inCloud(seeds, base, 0, 0, 3700 + 375 * Math.cos(a2), 840, 3700 + 375 * Math.sin(a2))) inN++; }
  check('a deck: cloud at its middle', inCloud(seeds, base, 0, 0, 3700, 840, 3700));
  check('a deck 0.75 r out: holes between its domes (some of the ring is cloud, not all)', inN > 0 && inN < 0.9 * n, { share: +(inN / n).toFixed(2) });
  let rim = 0; for (let a2 = 0; a2 < 6.283; a2 += 0.05) if (inCloud(seeds, base, 0, 0, 3700 + 470 * Math.cos(a2), 820, 3700 + 470 * Math.sin(a2))) rim++;
  check('a deck at its rim (0.94 r): none', rim === 0, { rim });
  put(5, 5, 0, 0, 0, 0, 0, 0, 0, [Math.floor(3700 / SEED_CELL), Math.floor(3700 / SEED_CELL)]); }
// no garbage: the same object back, many calls
let same = true; for (let k = 0; k < 1000; k++) same = same && airAim(seeds, band, base, 0, 0, 1500, 10, 900, 0, 1, 0, Infinity, false, out) === out;
check('one object, rewritten', same);
console.log(ok ? 'all passed' : 'FAILED'); process.exit(ok ? 0 : 1);
