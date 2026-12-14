// Trees' trunks in the way (game/trunks.js): the player stops at a trunk and slides round it (Player.bump, the way into
// it lost as at a house's wall), the camera's eye comes in rather than look through one, a cut tree is in nobody's way,
// and the looking costs next to nothing a frame. Until then only the land, the houses and the Sword's cuts stopped the
// player, and the eye kept clear of the land alone. node --test tools/tests/trunks.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { Trunks, TREES } from '../../src/game/trunks.js';
import { Player } from '../../src/game/player.js';
import { FollowCamera } from '../../src/game/camera.js';
import { plantsOf, mapOf } from './trees-map.mjs';

const still = { moveX: 0, moveY: 0, sprint: false, jumpPressed: false, jumpHeld: false, flyPressed: false, descend: false };
const run = { ...still, moveY: 1 };
const flat = { solid: 0, water: 0, ice: 0, windX: 0, windZ: 0, gravity: 1, pullX: 0, pullY: 0, pullZ: 0, slopeX: 0, slopeZ: 0, heightAt: () => 0, top: 1400 };
// a broadleaf at size 1, own 0: drawn 0.84 as tall and 1/sqrt(0.84) as thick (gpu/plants.js), so its trunk is this round
const BROAD_R = TREES.broadleaf.r / Math.sqrt(0.84);
// the player runs north-to-south (+z) for `s` seconds from (x, 90) at 30 fps, bumping into trunks as main.js has them
function runInto(trunks, x, s = 3) {
  const p = new Player(); p.place(x, 0, 90, Math.PI);
  let most = 0;
  for (let i = 0; i < s * 30; i++) { p.update(1 / 30, run, Math.PI, flat); if (trunks) p.bump(trunks); most = Math.max(most, p.z); }
  return { p, most };
}

test('running straight at a trunk: the player stops at its bark, and the legs stop running into it', () => {
  const T = new Trunks(); T.setMap(mapOf([{ name: 'broadleaf', x: 100, z: 100 }]));
  const free = runInto(null, 100);
  assert.ok(free.p.z > 102, 'with nothing in the way the player runs on: z ' + free.p.z.toFixed(1));
  const { p, most } = runInto(T, 100);
  const stop = 100 - BROAD_R - 0.35;
  assert.ok(most <= stop + 1e-3 && p.z > stop - 0.05, `stopped at z ${p.z.toFixed(3)} (bark at ${stop.toFixed(3)}; furthest ${most.toFixed(3)})`);
  assert.ok(Math.abs(p.vz) < 0.05 && p.speed < 0.1, 'no speed left into it: ' + p.vz.toFixed(3));
});

test('running at a trunk a little to one side: the player slides round it and goes on', () => {
  const T = new Trunks(); T.setMap(mapOf([{ name: 'broadleaf', x: 100, z: 100 }]));
  const { p } = runInto(T, 100.3, 4);
  assert.ok(p.z > 102, 'went past it: z ' + p.z.toFixed(2));
  // (and never inside it on the way)
  const q = new Player(); q.place(100.3, 0, 90, Math.PI); let least = 9;
  for (let i = 0; i < 120; i++) { q.update(1 / 30, run, Math.PI, flat); q.bump(T); least = Math.min(least, Math.hypot(q.x - 100, q.z - 100)); }
  assert.ok(least >= BROAD_R + 0.35 - 1e-3, 'kept out of the trunk: ' + least.toFixed(3));
});

test('a cut tree (size 0 in the places) is in nobody\'s way; a giant\'s trunk is thicker at once', () => {
  const m = mapOf([{ name: 'kapok', x: 100, z: 100 }]), T = new Trunks(); T.setMap(m);
  assert.ok(runInto(T, 100).most < 99);
  m.plants.data[2] = 0;
  assert.ok(runInto(T, 100).p.z > 102, 'cut: run through');
  m.plants.data[2] = 3;
  assert.ok(runInto(T, 100).most < 100 - 3 * TREES.kapok.r, 'a giant: stopped further off');
});

test('the trunk is a post: a palm leaning away is met only at its foot, a flyer over the trees meets nothing', () => {
  const T = new Trunks(); T.setMap(mapOf([{ name: 'pine', x: 100, z: 100 }]));
  assert.ok(T.pushOut(100.2, 0, 100, 0.35, 1.8), 'standing at its foot');
  assert.ok(!T.pushOut(100.2, 30, 100, 0.35, 1.8), 'high above it');
  assert.ok(!T.pushOut(100.2, -5, 100, 0.35, 1.8), 'well under its foot (a cave, a cut)');
  const L = new Trunks(); L.setMap(mapOf([{ name: 'leanpalm', x: 100, z: 100 }]));
  assert.ok(L.pushOut(100.2, 0, 100, 0.35, 1.8) && !L.pushOut(100.2, 1.6, 100, 0.35, 1.8));
  const p = new Player(); p.place(100.2, 45, 100); p.takeOff(); p.altitude = 45;
  assert.equal(p.bump(T), false);
});

test('the camera comes in rather than look through a trunk behind the player', () => {
  // the player at (100, 100) facing north (-z): the eye hangs 6.2 m back over the right shoulder (x 100.55), toward +z
  const p = new Player(); p.place(100, 0, 100, 0);
  const cam = trunks => { const c = new FollowCamera(); c.snap(p); c.trunks = trunks; for (let i = 0; i < 30; i++) c.update(1 / 30, 0, 0, p, 16 / 9, () => 0); return c; };
  const open = cam(null);
  assert.ok(Math.abs(open._d - 6.2) < 0.01 && open.z > 105, 'open ground: 6.2 m back');
  const T = new Trunks(); T.setMap(mapOf([{ name: 'broadleaf', x: 100.55, z: 103 }]));
  const c = cam(T);
  assert.ok(c._d < 3 - BROAD_R && c._d >= 0.8, 'came in: ' + c._d.toFixed(2));
  assert.ok(Math.hypot(c.x - 100.55, c.z - 103) > BROAD_R + 0.25, 'the eye is out of the trunk');
  // a trunk right at the player's back: in over the shoulder, not inside the bark
  const back = new Trunks(); back.setMap(mapOf([{ name: 'broadleaf', x: 100.55, z: 101.2 }]));
  const b = cam(back);
  assert.ok(Math.hypot(b.x - 100.55, b.z - 101.2) > BROAD_R + 0.25 && b._d >= 0.35, `eye ${b._d.toFixed(2)} back, ${Math.hypot(b.x - 100.55, b.z - 101.2).toFixed(2)} from the trunk's middle`);
  // a trunk beside the line (not on it), or a cut one, changes nothing
  const side = new Trunks(); side.setMap(mapOf([{ name: 'broadleaf', x: 103, z: 103 }]));
  assert.ok(Math.abs(cam(side)._d - 6.2) < 0.01);
  const m = mapOf([{ name: 'broadleaf', x: 100.55, z: 103 }]); m.plants.data[2] = 0; const cut = new Trunks(); cut.setMap(m);
  assert.ok(Math.abs(cam(cut)._d - 6.2) < 0.01);
});

test('each square is sorted once; new places (the window moved) are looked up afresh', () => {
  const m = mapOf([{ name: 'oak', x: 100, z: 100 }, { name: 'oak', x: 300, z: 300 }]), T = new Trunks(); T.setMap(m);
  T.pushOut(100.2, 0, 100, 0.35, 1.8);
  const tile = T._tiles[1 * T._per + 1];
  assert.ok(tile && tile.list.length === 1);
  T.pushOut(100.3, 0, 100, 0.35, 1.8);
  assert.equal(T._tiles[1 * T._per + 1], tile, 'the same sorting, not made again');
  assert.equal(T._tiles.filter(x => x !== undefined).length, 1, 'only the square looked into is sorted');
  // the window moves 384 m east: the places are new, the oak once at 300 now at -84 (gone), and one at 500 at 116
  m.plants = plantsOf([{ name: 'oak', x: 116, z: 300 }]);
  assert.ok(!T.pushOut(300.2, 0, 300, 0.35, 1.8) && T.pushOut(116.2, 0, 300, 0.35, 1.8));
});

test('a busy forest: a frame\'s looks (player, eye, three fireballs) cost a few microseconds', () => {
  // trees every 4 m over a square of 600 m round the player: as thick as the snow's pinewoods, and then some
  const list = [], names = Object.keys(TREES);
  for (let z = 1200; z < 1800; z += 4) for (let x = 1200; x < 1800; x += 4) list.push({ name: names[(x * 7 + z * 3) % names.length], x: x + ((x * 13 + z) % 3), z, size: 0.7 + ((x + z) % 7) / 10, own: ((x * 31 + z * 17) % 97) / 97 });
  const T = new Trunks(); T.setMap(mapOf(list));
  let x = 1500, z = 1500, sink = 0;
  const frame = () => {
    x += 0.27; z += 0.11;
    if (T.pushOut(x, 0, z, 0.35, 1.8)) sink++;
    sink += T.lineFree(x + 0.5, 1.7, z, 0.1, 0.2, 0.97, 9.3, 0.3);
    for (let b = 0; b < 3; b++) sink += T.wayHit(x + 20 * b, 6, z + 10, x + 20 * b + 1, 6.1, z + 11, 1.5, x, z);
  };
  for (let i = 0; i < 2000; i++) frame();
  const t0 = performance.now(), N = 4000;
  for (let i = 0; i < N; i++) frame();
  const us = (performance.now() - t0) / N * 1000;
  console.log(`a frame's trunk looks: ${us.toFixed(2)} us (${list.length} trees)`);
  assert.ok(Number.isFinite(sink));
  assert.ok(us < 25, us.toFixed(2) + ' us');      // (a phone is about five times slower: still well under 0.1 ms)
});
