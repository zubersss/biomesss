// Trees' trunks in the way (game/trunks.js): the player stops at a trunk and slides round it (Player.bump, the way into
// it lost as at a house's wall), the camera's eye comes in rather than look through one, a cut tree is in nobody's way,
// and the looking costs next to nothing a frame. Until then only the land, the houses and the Sword's cuts stopped the
// player, and the eye kept clear of the land alone.
// The review of round 3 found: a long step (a sprint at 10 fps, fast flight) went through a trunk, landing past its
// middle and pushed out of its far side; a giant near the edge of its cell was found only with the player well inside
// it; the eye in flight pumped in and out on the posts of a wood; trees the black hole took and crowns a fireball burnt
// still stood. Each is tested here. node --test tools/tests/trunks.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { Trunks, TREES, TRUNK_MOST, CROWN_MOST, SIZE_MOST } from '../../src/game/trunks.js';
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
  assert.equal(T._tiles.filter(x => x).length, 1, 'only the square looked into is sorted (and the empty ones round it found empty)');
  assert.equal(T._tiles[3 * T._per + 3], undefined, 'the oak far off is not');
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

// ---- review of round 3
// (how near a frame's step from (ax, az) to (bx, bz) came to the middle of a trunk at (cx, cz))
function stepNear(ax, az, bx, bz, cx, cz) {
  const wx = bx - ax, wz = bz - az, l2 = wx * wx + wz * wz, t = l2 > 0 ? Math.max(0, Math.min(1, ((cx - ax) * wx + (cz - az) * wz) / l2)) : 0;
  return Math.hypot(ax + wx * t - cx, az + wz * t - cz);
}
// the trunk's radius as the drawing has it (size, own: its girth 1/sqrt of its height, gpu/plants.js)
const barkOf = (name, size, own) => { const t = TREES[name], k = t.palm ? 0 : t.conifer ? 1 : 2, f = own * 13.71 - Math.floor(own * 13.71); return t.r * size / (k === 0 ? 1 : Math.sqrt(k === 1 ? 0.88 + 0.26 * f : 0.84 + 0.36 * f)); };

test('a long step does not go through a trunk: a sprint at 10 fps, a boosted flight, fast flight low over a wood', () => {
  // (the reviewer: at dt 0.1 a sprint went through a larch in 624 runs of 868, a pine in 450; fast flight at 100 m/s
  // through a larch at 30 fps 4 times of 13, a douglas at dt 0.1 every time)
  const sprint = { ...run, sprint: true }, own = 0.37;
  const cases = [['larch', 0.7, 0.1, 0], ['pine', 0.8, 0.1, 0], ['broadleaf', 1, 0.1, 0], ['larch', 0.7, 1 / 15, 0], ['larch', 0.7, 1 / 30, 0],
    ['larch', 0.7, 0.1, 17], ['larch', 0.7, 1 / 30, 100], ['douglas', 1, 0.1, 100], ['douglas', 1, 1 / 30, 54]];
  for (const [name, size, dt, fly] of cases) {
    const rr = barkOf(name, size, own) + 0.35;
    let through = 0, n = 0;
    for (let off = -0.3; off <= 0.3001; off += 0.05) for (let ph = 0; ph < 3; ph++) {
      const T = new Trunks(); T.setMap(mapOf([{ name, x: 100, z: 100, size, own }]));
      const p = new Player(); p.place(100 + off, 0, 80 + ph * 0.13, Math.PI);
      if (fly) { p.takeOff(); p.fast = fly > 30; p.y = 1.2; p.vy = 0; p.vz = fly; }
      let crossed = false;
      for (let i = 0; i < Math.ceil(3 / dt); i++) {
        const x0 = p.x, z0 = p.z;
        p.update(dt, fly ? run : sprint, Math.PI, flat, 0);
        if (fly && p.vz > 0.5) p.vz = Math.max(p.vz, fly);     // (held at its speed until it meets the trunk)
        p.bump(T);
        if (stepNear(x0, z0, p.x, p.z, 100, 100) < rr - 1e-3) crossed = true;
      }
      n++; if (crossed) through++;
    }
    assert.equal(through, 0, `${name} ${size} at dt ${dt.toFixed(3)}${fly ? ', flying ' + fly + ' m/s' : ''}: through it ${through} times of ${n}`);
  }
});

test('a flyer at speed is stopped by a trunk met head on, every time, at any frame rate', () => {
  // (fast flight held into it, low over the ground: the reviewer saw the same douglas stop a flyer at 54 m/s dead and
  // let one at 100 m/s through)
  for (const dt of [1 / 60, 1 / 30, 1 / 15, 0.1]) for (const v of [54, 100]) {
    const T = new Trunks(); T.setMap(mapOf([{ name: 'douglas', x: 100, z: 100, size: 1, own: 0.37 }]));
    const p = new Player(); p.place(100, 0, 60, Math.PI); p.takeOff(); p.fast = true; p.y = 1.2; p.vy = 0; p.vz = v;
    let least = 1e9, fastest = 0;
    for (let i = 0; i < Math.ceil(2 / dt); i++) { p.update(dt, run, Math.PI, flat, 0); fastest = Math.max(fastest, p.vz); p.bump(T); least = Math.min(least, 100 - p.z); }
    assert.ok(fastest > 40, 'it flew fast: ' + fastest.toFixed(1));
    const rr = barkOf('douglas', 1, 0.37) + 0.35;
    assert.ok(least >= rr - 1e-3 && p.z < 100, `dt ${dt.toFixed(3)}, ${v} m/s: came within ${least.toFixed(3)} of its middle (bark ${rr.toFixed(3)}), ended at z ${p.z.toFixed(2)}`);
    assert.ok(Math.abs(p.vz) < 0.5, `the way into it lost: vz ${p.vz.toFixed(2)}`);
  }
});

test('a leap (a doorway, a blink) is not a way gone along: only where it lands is looked at', () => {
  const T = new Trunks(); T.setMap(mapOf([{ name: 'oak', x: 100, z: 100 }]));
  const p = new Player(); p.place(100, 0, 60, Math.PI);
  p.update(1 / 30, still, Math.PI, flat); p.z = 140;        // (carried through a doorway between update and bump)
  assert.equal(p.bump(T), false); assert.equal(p.z, 140);
  // and a place() (a blink, the teleport) starts the next frame's way afresh
  p.place(100, 0, 90); p.x = 100; p.z = 110; assert.ok(p.bump(T) && p.z < 100, 'from 90 to 110 through the oak: stopped at it, at ' + p.z);
  p.place(100, 0, 110); assert.equal(p.bump(T), false, 'placed past it: nothing in the way');
});

test('a giant at the edge of its cell is found as soon as it is met (it was found with the player 1.4 m inside it)', () => {
  // (the reviewer's: a kapok 3.9 times its size at x 103.9, just inside the cell [96, 104), walked into from x 115)
  const rr = barkOf('kapok', 3.9, 0.5) + 0.35;
  for (const grow of [false, true]) {
    const m = mapOf([{ name: 'kapok', x: 103.9, z: 100, size: grow ? 1.3 : 3.9, own: 0.5 }]), T = new Trunks(); T.setMap(m);
    // (grown after its square was sorted: gpu/plants.js tells the trunks as it writes the size)
    if (grow) { T.pushOut(115, 0, 100, 0.35, 1.8); m.plants.data[2] = 3.9; T.grew(0, 3.9); }
    const p = new Player(); p.place(115, 0, 100, -Math.PI / 2);
    let least = 1e9, jump = 0, px = p.x;
    for (let i = 0; i < 150; i++) { p.update(1 / 30, run, -Math.PI / 2, flat); p.bump(T); least = Math.min(least, Math.hypot(p.x - 103.9, p.z - 100)); jump = Math.max(jump, Math.abs(p.x - px)); px = p.x; }
    assert.ok(least >= rr - 1e-3, `${grow ? 'grown' : 'giant'}: within ${least.toFixed(2)} of its middle (bark and body ${rr.toFixed(2)})`);
    assert.ok(jump < 0.2, 'no popping back: the most in a frame ' + jump.toFixed(2));
  }
  // what a look reaches: as far as the biggest tree stands out
  assert.ok(TRUNK_MOST >= TREES.kapok.r * SIZE_MOST && CROWN_MOST >= TREES.kapok.cr * SIZE_MOST, `${TRUNK_MOST} ${CROWN_MOST}`);
});

test('a giant\'s crown is met however far it stands out of its cell; the camera finds a giant\'s trunk too', () => {
  // a kapok 3.9 times its size: its crown some 26 m round, from 85 to 134 m up; a fireball's way 20 m off its foot,
  // three cells away (a look reached 11 m out of its box for crowns)
  const m = mapOf([{ name: 'kapok', x: 103.9, z: 100, size: 3.9, own: 0.5 }]), T = new Trunks(); T.setMap(m);
  const u = T.wayHit(83.9, 110, 70, 83.9, 110, 130, 1);
  assert.ok(u >= 0 && u <= 1 && Math.abs(T.hit.z - 100) < 20, 'met its crown: ' + u);
  // (a kapok as a map grows it is not met there)
  m.plants.data[2] = 1.3; const N = new Trunks(); N.setMap(m);
  assert.equal(N.wayHit(83.9, 110, 70, 83.9, 110, 130, 1), -1);
  // the eye's line passing 3 m from the giant's middle meets its bark (3.2 m round)
  m.plants.data[2] = 3.9; const E = new Trunks(); E.setMap(m);
  assert.ok(E.lineFree(110, 1.7, 97, -1, 0, 0, 12, 0.3) < 10);
});

test('the camera: flying low through a wood the trunks change nothing; running through it the eye is not jerked in and out', () => {
  // a douglas wood: one every 7.4 m, jittered, 0.76-1.36 their size (the reviewer's)
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const list = [];
  for (let z = 200; z < 1400; z += 7.4) for (let x = 400; x < 700; x += 7.4) list.push({ name: 'douglas', x: x + (rnd() - 0.5) * 5, z: z + (rnd() - 0.5) * 5, size: 0.76 + 0.6 * rnd(), own: rnd() });
  const T = new Trunks(); T.setMap(mapOf(list));
  const ride = (flying, h, speed, secs, trunks) => {
    const p = { x: 551.3, y: h, z: 1350, yaw: 0, flying, flyBlend: flying ? 1 : 0, speed, airSpeed: speed, altitude: h };
    const c = new FollowCamera(); c.snap(p); c.trunks = trunks; if (flying) c.fly = 1;
    const o = { ds: [], snaps: 0, least: 1e9, travel: 0, inBark: 0 };
    for (let i = 0; i < secs * 30; i++) {
      p.z -= speed / 30; p.x = 551.3 + 6 * Math.sin(i / 30 * 0.4);
      const was = c._d; c.update(1 / 30, 0, 0, p, 16 / 9, () => 0);
      if (i < 30) continue;
      o.ds.push(c._d); o.least = Math.min(o.least, c._d); o.travel += Math.abs(c._d - was); if (was - c._d > (flying ? 2 : 1.5)) o.snaps++;
      if (T.inBark(c.x, c.y, c.z, 0)) o.inBark++;
    }
    return o;
  };
  // in flight, 3 m and 8 m up at 15 m/s: as with no trees (it was some 31 snaps in of over 2 m in 48 s, to 0.35 m)
  for (const h of [3, 8]) {
    const a = ride(true, h, 15, 48, null), b = ride(true, h, 15, 48, T);
    assert.deepEqual(b.ds, a.ds, `flying ${h} m up`);
  }
  // on foot at a run (it was 21 snaps of over 1.5 m in 60 s, as near as 0.35 m, the eye going in and out 3.6 m a second)
  const r = ride(false, 0, 4.8, 60, T);
  assert.ok(r.snaps <= 8 && r.least > 0.8 && r.travel / 60 < 2.6, `running: ${r.snaps} snaps, as near as ${r.least.toFixed(2)}, in and out ${(r.travel / 60).toFixed(2)} m/s`);
  assert.equal(r.inBark, 0, 'the eye never in the bark');
  const w = ride(false, 0, 1.9, 60, T);
  assert.ok(w.snaps <= 8 && w.travel / 60 < 2, `walking: ${w.snaps} snaps, in and out ${(w.travel / 60).toFixed(2)} m/s`);
  assert.equal(w.inBark, 0, 'the eye never in the bark');
});

// The game's powers as the trunks read them (game/powers.js Powers: the black hole, the clock, the brushes)
const powersOf = () => ({ hole: { on: false, x: 0, z: 0, reach: 320, pull: 0 }, timeAt: () => ({ scale: 1, rewind: 0 }), b: new Float32Array(96) });

test('the black hole tears trees out, and bloom brings them back', () => {
  // oaks 40 m and 250 m from where the hole opens; it pulls at full strength for 4 s
  const T = new Trunks(), P = powersOf(); T.setMap(mapOf([{ name: 'oak', x: 1040, z: 1000 }, { name: 'oak', x: 1250, z: 1000 }]));
  const at = x => T.pushOut(x + 0.2, 0, 1000, 0.35, 1.8);
  assert.ok(at(1040) && at(1250));
  Object.assign(P.hole, { on: true, x: 1000, z: 1000, pull: 1 });
  for (let i = 0; i < 120; i++) T.step(1 / 30, P);
  assert.ok(!at(1040), 'torn out, 40 m from it: not in the way');
  assert.ok(at(1250), 'barely pulled at 250 m: still standing (as drawn there, a hundredth of the way to the hole)');
  assert.equal(T.wayHit(1040, 8, 990, 1040, 8, 1010, 1), -1, 'nor in a fireball\'s way');
  // the hole gone, its marks stay; bloom held over the place for a few seconds stands them up again
  P.hole.on = false;
  for (let i = 0; i < 60; i++) T.step(1 / 30, P);
  assert.ok(!at(1040));
  P.b.set([1040, 1000, 30, 9, 0, 0, 1, 0], 0);
  for (let i = 0; i < 300; i++) T.step(1 / 30, P);
  assert.ok(at(1040), 'grown back');
  // rewind too (time, kind 16, mode 2)
  Object.assign(P.hole, { on: true, pull: 1 }); P.b.fill(0);
  for (let i = 0; i < 120; i++) T.step(1 / 30, P);
  P.hole.on = false; assert.ok(!at(1040));
  P.b.set([1040, 1000, 30, 16, 0, 0, 1, 2], 0);
  for (let i = 0; i < 150; i++) T.step(1 / 30, P);
  assert.ok(at(1040), 'rewound');
  // the game's Reset
  Object.assign(P.hole, { on: true, pull: 1 }); P.b.fill(0); for (let i = 0; i < 120; i++) T.step(1 / 30, P);
  T.clearMarks(); assert.ok(at(1040));
});

test('a fireball\'s patch burns the crowns over it: a stub of trunk is left, bloom grows them back', () => {
  const T = new Trunks(), P = powersOf(); T.setMap(mapOf([{ name: 'broadleaf', x: 500, z: 470 }, { name: 'broadleaf', x: 540, z: 470 }]));
  const crown = x => T.wayHit(x, 8.5, 450, x, 8.5, 490, 1) >= 0;
  assert.ok(crown(500) && crown(540));
  T.burnt(500, 470, 6, 2.4);
  assert.ok(crown(500), 'still burning: the crown is there');
  for (let i = 0; i < 80; i++) T.step(1 / 30, P);
  assert.ok(!crown(500), 'burnt: flown through');
  assert.ok(crown(540), 'the tree 40 m off is not burnt');
  // its trunk a tenth as tall: in the player's way at the feet, not in the eye's at 1.7 m, nor a ball's 3 m up
  assert.ok(T.pushOut(500.2, 0, 470, 0.35, 1.8), 'the stub stops the player');
  assert.equal(T.lineFree(500, 1.7, 460, 0, 0, 1, 20, 0.3), 20, 'the eye sees over it');
  assert.equal(T.wayHit(500, 3, 450, 500, 3, 490, 1), -1);
  assert.ok(T.wayHit(500, 0.3, 450, 500, 0.3, 490, 1) >= 0, 'a ball rolling along the ground meets the stub');
  P.b.set([500, 470, 20, 9, 0, 0, 1, 0], 0);
  for (let i = 0; i < 60; i++) T.step(1 / 30, P);
  assert.ok(crown(500), 'bloom: the crown is back');
});

test('the marks move with the window', () => {
  const m = mapOf([{ name: 'oak', x: 1040, z: 1000 }]), T = new Trunks(); T.setMap(m); const P = powersOf();
  Object.assign(P.hole, { on: true, x: 1000, z: 1000, pull: 1 });
  for (let i = 0; i < 120; i++) T.step(1 / 30, P);
  assert.ok(!T.pushOut(1040.2, 0, 1000, 0.35, 1.8));
  // the window moves 384 m east: the oak is now at 656, and still torn out; one brought in at 1040 is not
  m.plants = plantsOf([{ name: 'oak', x: 656, z: 1000 }, { name: 'oak', x: 1040, z: 1000 }]); T.shift(384, 0);
  assert.ok(!T.pushOut(656.2, 0, 1000, 0.35, 1.8), 'the torn-out oak, moved with the window');
  assert.ok(T.pushOut(1040.2, 0, 1000, 0.35, 1.8), 'a new one where it was');
});

test('the marks cost little a frame: a black hole of 320 m, bloom over all it tore out', () => {
  const T = new Trunks(), P = powersOf(); T.setMap(mapOf([{ name: 'oak', x: 100, z: 100 }]));
  Object.assign(P.hole, { on: true, x: 1500, z: 1500, pull: 1 });
  const time = (n) => { for (let i = 0; i < 200; i++) T.step(1 / 30, P); const t0 = performance.now(); for (let i = 0; i < n; i++) T.step(1 / 30, P); return (performance.now() - t0) / n * 1000; };
  const hole = time(800);
  P.hole.on = false; P.b.set([1500, 1500, 400, 9, 0, 0, 1, 0], 0);
  const bloom = time(800);
  P.b.fill(0); const idle = time(4000);
  console.log(`marks a frame: ${hole.toFixed(1)} us with the hole, ${bloom.toFixed(1)} us blooming it back, ${idle.toFixed(2)} us idle`);
  assert.ok(hole < 40 && bloom < 40 && idle < 5, `${hole} ${bloom} ${idle}`);
});
