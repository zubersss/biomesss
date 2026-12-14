// Bodies that hit things (physics round 3, folk.js): the folk on ledges and slopes (LEDGE, _slope, slide), the air's
// drag by each kind's area for its weight and a ring of force that throws along the ground (KINDS.vt, SHOCK), bodies
// against each other (CROWD), quick time cut into steps that keep bodies out of houses and slide them round them
// (SUB, _keepOut), shots that hit bodies and trees' trunks (SHOT_HIT, TREES), and birds killed in the air that fall
// (DEAD). Each against a made-up map and a made-up simulation that answers the folk's probe as the GPU would; the
// ledge and the houses at several frame rates and paces of time (PACES).
// node --test tools/tests/folk-bodies.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
let seed = 777; Math.random = () => { seed = (seed + 0x6D2B79F5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const { Folk, VILLAGER, ARCHER, BISON, RABBIT, BIRD, DEER, WOLF, HORSE, groundMu, skid, LAND, SUB } = await import('../../src/game/folk.js');
const { FOLK_POINTS, FOLK_OUT } = await import('../../src/gpu/wgsl/sim.js');

const size = 3072, cell = 3, n = size / cell, DT = 1 / 30, G = 9.8;
const makeMap = (height, plants = null) => ({ meta: { id: 'prairie', seed: 7, start: [1500, 1500], startYaw: 0 }, size, cell, n, world: null,
  solidAt: height, inside(x, z, m = 0) { return x >= m && z >= m && x <= size - m && z <= size - m; }, _bilinear: () => 0, soil: null, layers: null, ice: null, bloom: null, plants });
const fakePowers = scale => ({ b: new Float32Array(96), thunder: [], fogs: new Float32Array(32), fogRise: new Float32Array(8), portals: new Float32Array(8), blink: null,
  hole: { on: false, x: 0, z: 0, reach: 46, pull: 0 }, tapped: -1, reticle: { x: 0, z: 0, r: 10 }, charge: 0, sky: { rain: 0, rainX: 0, rainZ: 0, radius: 90 },
  timeAt: () => ({ scale, rewind: 0 }), throughPortal: () => null });
// A world with no villages or herds of its own; the player at (px, pz). probe(c) gives what the simulation says at a
// creature's spot ({ ice, snow, sx, sz, wx, wz }), answered every frame (the land's height its own: no correction).
// o.dt: the frame's length (1/30 s by default); o.time: the Time power's pace there.
function world(height, o = {}) {
  const DT = o.dt || 1 / 30;
  const map = makeMap(height, o.plants || null), F = new Folk(map); F.villages = []; F._roam = () => {};
  const sim = { resetGen: 0, folkGot: o.probe ? 1e9 : -1, folkSeq: 0, folkData: new Float32Array(FOLK_POINTS * FOLK_OUT * 4), folkPoints: new Float32Array((FOLK_POINTS + 1) * 4), folkN: 0, addFuel() {} };
  const px = o.px ?? 1000, pz = o.pz ?? 1060;
  const player = { x: px, y: height(px, pz), z: pz, vx: 0, vy: 0, vz: 0, flying: false, yaw: 0 };
  const ctx = { dt: DT, player, cam: { x: px, y: player.y + 3, z: pz + 6 }, powers: fakePowers(o.time || 1), sim, world: { sunDir: [0.5, 0.6, 0.5] }, leap: { how: '', x: 0, y: 0, z: 0 } };
  let frame = 0;
  const answer = () => {
    if (!o.probe) return;
    const d = sim.folkData;
    for (const c of F.creatures) {
      const a = c.slot * FOLK_OUT * 4, p = o.probe(c, frame * DT) || {};
      d.fill(0, a, a + 20); d[a] = map.solidAt(c.qx, c.qz); d[a + 2] = p.ice || 0; d[a + 4] = 10; d[a + 6] = p.wx || 0; d[a + 7] = p.wz || 0; d[a + 8] = 1;
      d[a + 16] = p.sx || 0; d[a + 17] = p.sz || 0; d[a + 18] = p.snow || 0; d[a + 19] = 1;
    }
  };
  return { map, F, sim, player, ctx, DT,
    put(kind, x, z) { const c = F.spawn(kind, x, z, {}); c.x = x; c.z = z; c.y = height(x, z); c.gx = x; c.gz = z; c.t = 999; c.chore = 0; c.action = 0; return c; },
    // knocked out cold: it lies where it is put, whatever happens to it
    out(c) { c.state = 'down'; c.out = 999; c.t = 999; c.tilt = 1; },
    step(each) { answer(); F.update(ctx); frame++; if (each) each(frame * DT); },
    run(secs, each) { for (let i = 0, k = Math.round(secs / DT); i < k; i++) this.step(each); } };
}
const flat = () => 20;
const rough = (x, z) => 20 + 0.4 * Math.sin(x * 1.3) * Math.cos(z * 1.1) + 0.3 * Math.sin(x * 0.37 + z * 0.71);
// the frame rates and paces of time a body's step must not hang on: 30 fps, 20 fps, 10 fps, and the Time power x4
// and x12 (whose steps are cut in up to four: SUB)
const PACES = [['30 fps', {}], ['20 fps', { dt: 0.05 }], ['10 fps', { dt: 0.1 }], ['time x4', { time: 4 }], ['time x12', { time: 12 }], ['time x12 at 10 fps', { time: 12, dt: 0.1 }]];
// a round house of radius 3.5 at (x, z), as a village's
function house(w, x, z, k = 0) {
  const v = { houses: [], fear: 0, angry: 0, people: [] };
  const h = { v, i: k, style: 1, x, z, y: 20, yaw: 0, w: 6, d: 5, hh: 2.6, seed: 0.5, found: 0.5, rad: 3.5, smoke: false, damage: 0, burnt: 0, char: 0, fire: 0, lit: false, blamed: false,
    outT: 0, ice: 0, snowRoof: 0, slot: w.F.houseSlots.pop(), since: -1, long: false, reach: 4.4 };
  w.F.houses.push(h); v.houses.push(h); return h;
}
// one running flat out from a threat behind it (to -x), kept running
const flee = c => { c.t = 99; if (c.state !== 'down') { c.state = 'flee'; c.threatX = c.x - 50; c.threatZ = c.z; } };

// ---------------------------------------------------------------------------------------------------- ledges and slopes
test('a body skidding off a 6 m step flies off it, lands well beyond the edge and is down (it was snapped down the step)', () => {
  const w = world((x, z) => (x < 1000 ? 26 : 20));
  const c = w.put(VILLAGER, 998, 1000); w.out(c); c.skid = true; c.vx = 8; c.vz = 0;
  let left = -1, landed = -1, landX = 0;
  w.run(4, t => {
    if (c.air && left < 0) left = t;
    if (left >= 0 && !c.air && landed < 0) { landed = t; landX = c.x; }
  });
  assert.ok(left > 0, 'it left the ground at the edge');
  assert.ok(landed - left >= 0.8, `in the air ${(landed - left).toFixed(2)} s (a 6 m fall is 1.1 s)`);
  assert.ok(landX >= 1004, `landed at x ${landX.toFixed(1)}, ${(landX - 1000).toFixed(1)} m beyond the edge`);
  assert.equal(c.state, 'down');
  assert.ok(c.y >= 20 - 0.05, 'on the lower ground, not in it');
});

test('runners on rough ground never leave it, and a body sliding fast over it hardly hops', () => {
  const w = world(rough);
  const runners = [];
  for (let i = 0; i < 6; i++) { const c = w.put(VILLAGER, 990 + i * 3, 1000 - i * 4); c.state = 'flee'; c.threatX = c.x - 50; c.threatZ = c.z; c.t = 99; c.hid = true; runners.push(c); }
  const slider = w.put(VILLAGER, 1000, 1030); w.out(slider); slider.skid = true; slider.vx = 15;
  let hops = 0, was = false;
  w.run(8, () => {
    for (const c of runners) assert.ok(!c.air, `a runner left the ground at x ${c.x.toFixed(1)}`);
    if (slider.air && !was) hops++; was = slider.air;
  });
  assert.ok(runners.every(c => c.x > 1020), 'they ran');
  assert.ok(hops <= 1, `the slider left the ground ${hops} times`);
});

test('deer, horses and wolves running flat out over rough ground stay on their feet at any frame rate and under time x4 and x12', () => {
  // (until the review of round 3 the ledge's test was the ground's drop under a step alone: the step's length went
  // into it, and under time x12 a herd fleeing over this ground left it again and again and was knocked down coming
  // down, its speed halved)
  for (const [pace, o] of PACES) {
    for (const kind of [DEER, HORSE, WOLF]) {
      const w = world(rough, o), tm = o.time || 1;
      const cs = []; for (let i = 0; i < 4; i++) { const c = w.put(kind, 990 + i * 3, 1000 - i * 4); flee(c); c.hid = true; cs.push(c); }
      const secs = 4 / Math.sqrt(tm);
      let air = 0, down = 0;
      w.run(secs, () => { for (const c of cs) { if (c.air) air++; if (c.state === 'down') down++; flee(c); } });
      assert.equal(down, 0, `${pace}, kind ${kind}: knocked down`);
      assert.equal(air, 0, `${pace}, kind ${kind}: off the ground`);
      const sp = cs.reduce((s, c) => s + (c.x - 990), 0) / cs.length / secs / tm, run = cs[0].K.run;
      assert.ok(sp > 0.85 * run, `${pace}, kind ${kind}: ran ${sp.toFixed(1)} m/s of the land's time (its run ${run})`);
    }
  }
});

test('a deer running off a 1.8 m bank comes down on its feet and runs on; off a 25 m cliff it falls and is knocked down', () => {
  for (const [pace, o] of PACES) {
    for (const [drop, hard] of [[1.8, false], [25, true]]) {
      const w = world((x, z) => (x < 1000 ? 20 + drop : 20), o);
      const c = w.put(DEER, 990, 1000); c.scale = 1; flee(c); c.hid = true;
      let left = false, landed = -1, before = 0, after = 0, downT = -1;
      w.run(hard ? 6 : 3, t => {
        if (c.air && !left) { left = true; before = c.vx; }
        if (left && !c.air && landed < 0) landed = t;
        if (landed >= 0 && t - landed < 0.5) after = Math.max(after, c.vx);
        if (c.state === 'down' && downT < 0) downT = t;
        if (!hard || downT < 0) flee(c);
      });
      // (under time x12 at 10 fps its step is 3.3 m, which does not tell a 1.8 m bank from a slope of 1 in 2 under
      // it: it runs down that)
      const step = w.ctx.dt * (o.time || 1), coarse = step / Math.min(SUB.most, Math.ceil(step / SUB.dt)) * c.K.run > 2;
      assert.ok((coarse && !hard) || (left && landed > 0), `${pace}, ${drop} m: it left the ground at the edge and came down`);
      if (hard) { assert.ok(downT >= 0, `${pace}: off the cliff it was knocked down`); continue; }
      assert.ok(downT < 0 && c.state === 'flee', `${pace}: on its feet (${c.state})`);
      if (left) assert.ok(after > 0.9 * before, `${pace}: it ran on at ${after.toFixed(1)} m/s (${before.toFixed(1)} as it left the bank)`);
      assert.ok(c.x > 1015, `${pace}: and on (x ${c.x.toFixed(1)})`);
    }
  }
});

test('a body sliding over a crest flies off it alike at any frame rate or time: past a kink down to a slope of 3 it does, to 1 it does not', () => {
  for (const [pace, o] of PACES) {
    for (const [p, flies] of [[3, true], [1, false]]) {
      for (const off of [0, 0.15, 0.3]) {
        const w = world((x, z) => (x < 1000 ? 45 : 45 - Math.min((x - 1000) * p, 25)), o);
        const c = w.put(VILLAGER, 998.5 + off, 1000); w.out(c); c.skid = true; c.vx = 9; c.vz = 0;
        let left = false; w.run(1.5 / Math.sqrt(o.time || 1), () => { if (c.air) left = true; });
        assert.equal(left, flies, `${pace}, slope ${p}, from ${(998.5 + off).toFixed(2)}: ${left ? 'flew' : 'held to the ground'}`);
      }
    }
  }
});

test('lying on a 35 degree icy slope a body slides away down it, faster and faster; on a 10 degree earth slope it stops', () => {
  const t35 = Math.tan(35 * Math.PI / 180), t10 = Math.tan(10 * Math.PI / 180);
  const w = world((x, z) => 200 - (x - 1000) * t35, { probe: () => ({ ice: 1 }) });
  const c = w.put(VILLAGER, 1000, 1000); w.out(c); c.vx = 0; c.vz = 0; c.iceWas = 1;     // (old ice: it does not freeze them)
  const xs = []; w.run(2, t => { if (Math.abs(t - 1) < 1e-6 || Math.abs(t - 2) < 1e-6) xs.push([c.x, c.vx]); });
  const along = (G * (Math.sin(35 * Math.PI / 180) - LAND.ice * Math.cos(35 * Math.PI / 180))) * Math.cos(35 * Math.PI / 180);
  assert.ok(xs[1][1] > xs[0][1] && xs[0][1] > 0.5 * along, `sliding faster: ${xs.map(q => q[1].toFixed(2)).join(' then ')} m/s along the level`);
  assert.ok(Math.abs(xs[1][1] / 2 - along) / along < 0.1, `at g (sin - mu cos) down the slope: ${(xs[1][1] / 2).toFixed(2)} against ${along.toFixed(2)} m/s2 along the level`);
  assert.ok(!c.air, 'it slides on the ground');
  const w2 = world((x, z) => 200 - (x - 1000) * t10);
  const d = w2.put(VILLAGER, 1000, 1000); w2.out(d); d.vx = 3; d.skid = true;
  w2.run(3);
  assert.ok(d.x - 1000 < 2 && Math.abs(d.vx) < 0.05, `on earth it stopped ${(d.x - 1000).toFixed(2)} m on`);
});

test('dropped on a hillside a body comes down the hill (the hit along the ground\'s normal); on the level it stays where it fell', () => {
  const t30 = Math.tan(30 * Math.PI / 180);
  const fall = height => {
    const w = world(height);
    const c = w.put(VILLAGER, 1000, 1000); c.air = true; c.y = height(1000, 1000) + 6; c.vx = 0; c.vz = 0; c.vy = 0; c.spin = 0;
    w.run(4); return c.x - 1000;
  };
  const hill = fall((x, z) => 200 - (x - 1000) * t30), level = fall(flat);
  assert.ok(hill > 0.3, `on the hillside it came to rest ${hill.toFixed(2)} m down from where it struck`);
  assert.ok(Math.abs(level) < 0.05, `on the level it moved ${level.toFixed(3)} m`);
});

test('the ground\'s friction: ice, snow, sand and earth (a body skids furthest on ice, then snow, then sand, then earth)', () => {
  const dist = (ice, snow, sand) => { const c = { vx: 10, vz: 0 }; let x = 0; for (let i = 0; i < 3000 && skid(c, 1 / 120, ice, snow, 0, sand) > 0; i++) x += c.vx / 120; return x; };
  const mu = d => 100 / (2 * G * d);
  const ice = mu(dist(1, 0, 0)), snow = mu(dist(0, 0.3, 0)), sand = mu(dist(0, 0, 0.5)), earth = mu(dist(0, 0, 0));
  assert.ok(Math.abs(ice - 0.05) < 0.01 && Math.abs(snow - 0.15) < 0.01 && Math.abs(sand - 0.45) < 0.02 && Math.abs(earth - 0.6) < 0.02,
    `mu: ice ${ice.toFixed(3)}, snow ${snow.toFixed(3)}, sand ${sand.toFixed(3)}, earth ${earth.toFixed(3)}`);
  assert.ok(groundMu(1, 0.3, 0.5, 0) === LAND.ice, 'ice under snow and sand is ice');
});

// ---------------------------------------------------------------------------------------------------- the air
test('falling from high up a man tends to some 50 m/s, a rabbit to much less, a bison to more', () => {
  const air = { ground: 20, surface: 20, wx: 0, wz: 0, g: 1, px: 0, py: 0, pz: 0, sx: 0, sz: 0, depth: 0 };
  const fall = kind => { const F = new Folk(makeMap(flat)); F._whirls = null; const c = F.spawn(kind, 1000, 1000, {}); c.scale = 1; c.air = true; c.y = 3000; c.vx = c.vz = c.vy = 0; c.spin = 0;
    for (let i = 0; i < 30 * 20; i++) F._fly(c, DT, air); return -c.vy; };
  const man = fall(VILLAGER), rabbit = fall(RABBIT), bison = fall(BISON);
  assert.ok(man > 48 && man < 52, `a man after 20 s: ${man.toFixed(1)} m/s (until round 3 it tended to 65)`);
  assert.ok(rabbit < 0.6 * man && bison > 1.3 * man, `rabbit ${rabbit.toFixed(1)}, man ${man.toFixed(1)}, bison ${bison.toFixed(1)} m/s`);
});

test('in a 30 m/s wind a rabbit in the air is swept along at least 3 times as hard as a bison', () => {
  const air = { ground: 20, surface: 20, wx: 30, wz: 0, g: 1, px: 0, py: 0, pz: 0, sx: 0, sz: 0, depth: 0 };
  const accel = kind => { const F = new Folk(makeMap(flat)); F._whirls = null; const c = F.spawn(kind, 1000, 1000, {}); c.air = true; c.y = 60; c.vx = c.vz = c.vy = 0; c.spin = 0;
    F._fly(c, DT, air); return c.vx / DT; };
  const rabbit = accel(RABBIT), bison = accel(BISON);
  assert.ok(rabbit >= 3 * bison, `rabbit ${rabbit.toFixed(2)}, bison ${bison.toFixed(2)} m/s2`);
});

test('a ring of force throws along the ground more than up, and a rabbit much further than a bison', () => {
  // a ring running out from (1000, 1000) at 42 m/s, its band 3.2 m each side, 0.8 strong: what shockAt gives
  const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const ring = (c, t) => { const rx = c.x - 1000, rz = c.z - 1000, d = Math.hypot(rx, rz), band = (1 - sm(0, 3.2, Math.abs(d - 42 * t))) * 0.8 * (t < 1 ? 1 : 0); return { sx: rx / d * band, sz: rz / d * band }; };
  const w = world(flat, { probe: ring });
  const man = w.put(VILLAGER, 1010, 1000), rabbit = w.put(RABBIT, 1000, 1010), bison = w.put(BISON, 990, 1000);
  for (const c of [man, rabbit, bison]) c.yaw = 0;
  let top = 0; w.run(5, () => { top = Math.max(top, man.y - 20); for (const c of [man, rabbit, bison]) if (c.state !== 'down') { c.gx = c.x; c.gz = c.z; c.vx *= 0.5; c.vz *= 0.5; } });
  const away = (c, x, z) => Math.hypot(c.x - 1000, c.z - 1000) - Math.hypot(x - 1000, z - 1000);
  const m = away(man, 1010, 1000), r = away(rabbit, 1000, 1010), b = away(bison, 990, 1000);
  assert.ok(m >= 1.5 * top && m > 2, `the man: ${m.toFixed(2)} m along the ground, ${top.toFixed(2)} m up`);
  assert.ok(r > 2 * b && r > m, `the rabbit ${r.toFixed(2)} m, the man ${m.toFixed(2)} m, the bison ${b.toFixed(2)} m`);
});

// ---------------------------------------------------------------------------------------------------- body against body
test('a villager flung at 15 m/s into one standing knocks it down, momentum kept; two standing too close only step apart', () => {
  const w = world(flat);
  const b = w.put(VILLAGER, 1000, 1000), a = w.put(VILLAGER, 997, 1000);
  a.air = true; a.y = 21; a.vx = 15; a.vy = 0; a.vz = 0; a.spin = 0; a.scale = b.scale = 1;
  let before = null, after = null;
  for (let i = 0; i < 20 && !after; i++) {
    const p = [a.vx + b.vx, a.vz + b.vz, b.vx];
    w.step();
    if (Math.abs(b.vx) > 1 && !after) { before = p; after = [a.vx + b.vx, a.vz + b.vz, b.vx]; }
  }
  assert.ok(after, 'they met');
  const dv = after[2] - before[2];
  assert.ok(dv > 5 && dv < 9.5, `the one struck took ${dv.toFixed(2)} m/s`);
  assert.ok(Math.abs(after[0] - before[0]) < 0.05 * Math.abs(before[0]), `momentum along: ${before[0].toFixed(2)} then ${after[0].toFixed(2)}`);
  assert.equal(b.state, 'down');
  // two standing a little too close: apart, nobody knocked or shoved
  const w2 = world(flat);
  const p = w2.put(VILLAGER, 1000, 1000), q = w2.put(VILLAGER, 1000.3, 1000); p.scale = q.scale = 1;
  w2.step();
  assert.ok(Math.hypot(q.x - p.x, q.z - p.z) >= 0.6 - 1e-6, `apart: ${Math.hypot(q.x - p.x, q.z - p.z).toFixed(3)} m`);
  assert.ok(p.state === 'calm' && q.state === 'calm' && !p.air && !q.air, 'still standing');
  assert.ok(Math.abs(p.vx) < 1e-9 && Math.abs(q.vx) < 1e-9, `no shove: ${p.vx}, ${q.vx}`);
  // one flying over the heads of those standing does not touch them
  const w3 = world(flat);
  const s = w3.put(VILLAGER, 1000, 1000), f = w3.put(VILLAGER, 997, 1000); f.air = true; f.y = 23; f.vx = 15; f.vy = 4;
  w3.run(0.5);
  assert.ok(s.state !== 'down' && Math.abs(s.vx) < 1e-9, 'the one passed over is untouched');
});

// ---------------------------------------------------------------------------------------------------- quick time
test('under time x12 villagers flung at 20 m/s at a ring of houses are stopped by them, not through them (8 m a frame)', () => {
  const w = world(flat, { time: 12 });
  const v = { houses: [], fear: 0, angry: 0, people: [] };
  for (let k = 0; k < 8; k++) {
    const a = k / 8 * Math.PI * 2, hx = 1000 + Math.cos(a) * 15, hz = 1000 + Math.sin(a) * 15;
    const h = { v, i: k, style: 1, x: hx, z: hz, y: 20, yaw: 0, w: 6, d: 5, hh: 2.6, seed: 0.5, found: 0.5, rad: 3.5, smoke: false, damage: 0, burnt: 0, char: 0, fire: 0, lit: false, blamed: false,
      outT: 0, ice: 0, snowRoof: 0, slot: w.F.houseSlots.pop(), since: -1, long: false, reach: 4.4 };
    w.F.houses.push(h); v.houses.push(h);
  }
  // eight at the houses, eight between them (out cold, so that none walks off round a house afterwards)
  const at = [], between = [];
  for (let k = 0; k < 16; k++) {
    const a = (k >> 1) / 8 * Math.PI * 2 + (k & 1 ? Math.PI / 8 : 0.05), c = w.put(VILLAGER, 1000 + Math.cos(a) * 2, 1000 + Math.sin(a) * 2);
    w.out(c); c.air = true; c.y = 21; c.vx = Math.cos(a) * 20; c.vz = Math.sin(a) * 20; c.vy = 2; c.spin = 0; (k & 1 ? between : at).push(c);
  }
  let worst = 9, far = 0;
  w.run(2, () => {
    for (const c of at) far = Math.max(far, Math.hypot(c.x - 1000, c.z - 1000));
    for (const c of [...at, ...between]) for (const h of w.F.houses) if (c.y < h.y + h.hh) worst = Math.min(worst, Math.hypot(c.x - h.x, c.z - h.z) - (h.rad + 0.35));
  });
  assert.ok(far < 13, `those flung at a house got ${far.toFixed(1)} m out (its wall 11.5 m, its middle 15 m)`);
  assert.ok(worst >= -1e-6, `deepest inside a house at a frame's end: ${(-worst).toFixed(2)} m`);
  assert.ok(between.every(c => Math.hypot(c.x - 1000, c.z - 1000) > 20), 'those flung between the houses went on');
});

test('a villager whose way lies behind a round house goes round it, and one fleeing through it runs on past it, at 30 fps and under time x12', () => {
  // (in round 3 the way swept into a house stopped dead at its wall: a walker on the wall stayed there, its way along
  // it lost, as the push out from its end never did)
  for (const [pace, o] of [['30 fps', {}], ['time x12', { time: 12 }], ['time x12 at 10 fps', { time: 12, dt: 0.1 }]]) {
    const w = world(flat, o), h = house(w, 1000, 1000), tm = o.time || 1;
    const walker = w.put(VILLAGER, 990, 1000.5); walker.state = 'calm'; walker.gx = 1012; walker.gz = 1000.5; walker.t = 60;
    let near = 1e9, inside = 0;
    w.run(20 / tm, () => {
      near = Math.min(near, Math.hypot(walker.x - 1012, walker.z - 1000.5)); walker.gx = 1012; walker.gz = 1000.5;
      inside = Math.max(inside, h.rad + 0.4 - 1e-6 - Math.hypot(walker.x - h.x, walker.z - h.z));
    });
    assert.ok(near < 7, `${pace}: the walker came within ${near.toFixed(1)} m of its goal behind the house (its wall 3.9 m round)`);
    assert.ok(walker.x > 1004, `${pace}: it went round to the far side (x ${walker.x.toFixed(1)})`);
    assert.ok(inside <= 0, `${pace}: never inside the house (${inside.toFixed(3)} m in)`);
    for (const off of [0.3, 1, 2]) {
      const w2 = world(flat, o); house(w2, 1000, 1000);
      const c = w2.put(VILLAGER, 990, 1000 + off); c.hid = true; flee(c);
      w2.run(6 / Math.sqrt(tm), () => flee(c));
      assert.ok(c.x > 1008, `${pace}: fleeing at ${off} m off the house's middle it got by it (x ${c.x.toFixed(1)})`);
    }
  }
});

// ---------------------------------------------------------------------------------------------------- shots
test('an arrow whose way crosses a villager hits it: hurt, not thrown, and the player is not blamed', () => {
  const w = world(flat, { px: 1000, pz: 1040 });
  const archer = w.put(ARCHER, 975, 1000), b = w.put(VILLAGER, 990, 1000);
  b.scale = 1; const hp = b.hp;
  w.F._launch(0, 975.4, 21.45, 1000, 1000, 20.9, 1000, 34, archer);
  const s = w.F.shots[0];
  w.run(1.5);
  assert.ok(b.hp < hp, `its hp ${b.hp.toFixed(2)} of ${hp}`);
  assert.equal(s.hit, b);
  assert.ok(!b.air, 'not thrown');
  assert.ok(Math.abs(s.x - 990) < 1, `the arrow fell at its feet (x ${s.x.toFixed(2)})`);
  assert.ok(!b.downBlamed, 'nobody blames the player for it');
});

test('a shot at a tree stops at its trunk: an arrow sticks in it, a stone drops at its foot', () => {
  const tx = 1000, tz = 1000, size2 = 2, r = Math.max(0.12 * size2, 0.15);
  const plants = { data: new Float32Array([tx, tz, size2, 1]), kinds: [{ name: 'oak', chunks: new Float32Array([0, 1, Math.floor(tx / 96) * 96 + 48, Math.floor(tz / 96) * 96 + 48]) }], chunk: 96 };
  for (const kind of [0, 2]) {
    const w = world(flat, { px: 1000, pz: 1030, plants });
    w.F._launch(kind, 980, 21.5, 1000.1, 1020, 21.5, 1000.1, kind === 2 ? 15 : 34, null);
    const s = w.F.shots[0];
    w.run(3);
    assert.ok(s.stuck, 'it came to rest');
    if (kind === 0) {
      const d = Math.hypot(s.x - tx, s.z - tz);
      assert.ok(s.tree && d >= r && d <= r + 0.35 && s.y > 20.5, `the arrow sticks in the trunk: its middle ${d.toFixed(2)} m from the axis (radius ${r.toFixed(2)}), ${(s.y - 20).toFixed(2)} m up`);
    } else assert.ok(s.x < tx - r + 0.05 && s.y < 20.2, `the stone dropped before the trunk (x ${s.x.toFixed(2)}, ${(s.y - 20).toFixed(2)} m up)`);
  }
  // cut (size 0 in the places, as the Sword's cut leaves it): passed by
  const cut = { ...plants, data: new Float32Array([tx, tz, 0, 1]) };
  const w = world(flat, { px: 1000, pz: 1030, plants: cut });
  w.F._launch(0, 980, 21.5, 1000.1, 1020, 21.5, 1000.1, 34, null); const s = w.F.shots[0]; w.run(3);
  assert.ok(!s.tree && s.x > tx + 5, `past a cut tree (x ${s.x.toFixed(1)})`);
});

// ---------------------------------------------------------------------------------------------------- dead birds
test('a bird killed 30 m up falls, lies where it fell for 20 s, then is gone', () => {
  const w = world(flat);
  const c = w.F.spawn(BIRD, 1000, 1000, {}); c.y = 50; c.vx = c.vz = c.vy = 0; c.hp = 0;
  let down = -1, gone = -1, lowest = 1e9;
  w.run(30, t => {
    if (c.gone) { if (gone < 0) gone = t; return; }
    lowest = Math.min(lowest, c.y - 20);
    if (!c.air && down < 0) down = t;
  });
  assert.ok(down >= 2.5 && down <= 4, `on the ground after ${down.toFixed(2)} s`);
  assert.ok(lowest > -0.05, 'not into the ground');
  assert.ok(gone - down >= 10 && gone <= 25, `gone ${gone.toFixed(1)} s after it was killed, ${(gone - down).toFixed(1)} s after it came down`);
  assert.ok(w.F.lost && w.F.lost.some(e => e.kind === BIRD), 'remembered, for Revive');
});
