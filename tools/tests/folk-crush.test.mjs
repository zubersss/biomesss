// The ground's 'flat' mark and the folk (the review of W6-W8, item 2). The wind's felling (W7) raises the same mark a
// crush does, and the mark stays once made: so the folk count it only while something that crushes acts there
// (folk.js crushing: gravity half again its own, a ring of force, a gather's pull), and a house breaks by it only
// then; the wind breaks a house by its own rule, past 42 m/s.
//   felled wood    a villager standing 10 s on a felled patch (flat 1, nothing crushing): unhurt
//   felling        the mark rising to 1 under a 30 m/s wind alone: hurt no more than the same wind with no mark
//   crush          the mark rising under gravity 2: hurt; and on ground already flat (felled, or crushed before) too
//   house          the mark rising to 0.8 under a 30 m/s wind: whole; a 45 m/s wind: damaged; a crush: broken
// Run: node tools/tests/folk-crush.test.mjs
let seed = 4242; Math.random = () => { seed = (seed + 0x6D2B79F5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const { Folk, VILLAGER, CHILD, SPEAR, ARCHER, DEER, WOLF, BISON } = await import('../../src/game/folk.js');
const size = 3072, cell = 3, n = size / cell, RIDGE = 1800;
// flat land at 20 m, and a ridge 14 m high running north-south at x = 1800
const height = (x, z) => 20 + 14 * Math.exp(-(((x - RIDGE) / 14) ** 2));
const makeMap = () => ({ meta: { id: 'prairie', seed: 7, start: [1500, 1500], startYaw: 0 }, size, cell, n, world: null,
  solidAt: height, inside(x, z, m = 0) { return x >= m && z >= m && x <= size - m && z <= size - m; }, _bilinear: () => 0, soil: null, layers: null, ice: null, bloom: null });
// what the powers write and the folk read (the fields named in folk.js), made by hand
const fakePowers = () => ({ b: new Float32Array(96), thunder: [], fogs: new Float32Array(32), fogRise: new Float32Array(8), portals: new Float32Array(8), blink: null,
  hole: { on: false, x: 0, z: 0, reach: 46, pull: 0 }, tapped: -1, reticle: { x: 0, z: 0, r: 10 }, charge: 0, sky: { rain: 0, rainX: 0, rainZ: 0, radius: 90 },
  timeAt: () => ({ scale: 1, rewind: 0 }), throughPortal: () => null });
const yawTo = (dx, dz) => Math.atan2(dx, -dz);

let ok = true;
const check = (name, cond, info) => { if (!cond) ok = false; console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : '  ' + JSON.stringify(info))); };

// A world for one scene: the home village woken, its own people and animals sent away, no herds; the scene then
// puts its made-up creatures where it wants them.
function world() {
  const map = makeMap(), F = new Folk(map), P = fakePowers();
  const sim = { resetGen: 0, folkGot: -1, folkSeq: 0, folkData: new Float32Array(400 * 20), folkPoints: new Float32Array(400 * 4), folkN: 0, addFuel() {} };
  const player = { x: 1500, y: 20, z: 1500, vx: 0, vy: 0, vz: 0, flying: false, yaw: 0 };
  const ctx = { dt: 1 / 30, player, cam: { x: 1500, y: 23, z: 1506 }, powers: P, sim, world: { sunDir: [0.5, 0.6, 0.5] }, leap: { how: '', x: 0, y: 0, z: 0 } };
  const news = [], pins = [];
  F._roam = () => {};                                   // (no herds wandering in)
  const w = { map, F, P, sim, player, ctx, news,
    // the made-up creatures stay where they are put, facing the way they are put, unless the scene lets them go
    put(kind, x, z, facing, o = {}) { const c = F.spawn(kind, x, z, { village: o.wild ? null : w.v, ...o }); c.x = x; c.z = z; c.y = height(x, z); c.yaw = facing; c.chore = 0; c.action = 0; if (!o.wild) w.v.people.push(c); if (!o.free) pins.push([c, x, z, facing]); return c; },
    free(c) { const i = pins.findIndex(p => p[0] === c); if (i >= 0) pins.splice(i, 1); },
    stand(x, z, up = 0) { player.x = x; player.z = z; player.y = height(x, z) + up; player.flying = up > 0; },
    run(secs, each) {
      for (let i = 0, k = Math.round(secs * 30); i < k; i++) {
        for (const [c, x, z, f] of pins) if (c.state === 'calm' || c.state === 'confused') { c.x = x; c.z = z; c.gx = x; c.gz = z; c.vx = c.vz = 0; c.yaw = f; c.t = Math.max(c.t, 5); }
        if (each) each(i);
        F.update(ctx); ctx.leap.how = ''; P.thunder.length = 0; P.tapped = -1;
        for (const t of F.news) news.push(t);
      }
    },
    // a bolt out of the sky at (x, z): what the lightning power writes on the frame it strikes
    bolt(x, z) { P.thunder.push({ x, z, power: 1 }); },
    brush(i, o) { const b = P.b, k = i * 12; b[k] = o.x; b[k + 1] = o.z; b[k + 2] = o.r || 10; b[k + 3] = o.kind; b[k + 4] = o.dx || 0; b[k + 5] = o.dz || 0; b[k + 6] = o.s === undefined ? 1 : o.s; b[k + 7] = o.mode || 0; b[k + 8] = o.x0 === undefined ? o.x : o.x0; b[k + 9] = o.z0 === undefined ? o.z : o.z0; b[k + 11] = o.last === undefined ? 1 : o.last; },
    states() { const o = {}; for (const c of F.creatures) o[c.state + (c.hidden ? '(hid)' : '')] = (o[c.state + (c.hidden ? '(hid)' : '')] || 0) + 1; return o; },
  };
  for (let i = 0; i < 3; i++) F.update(ctx);
  w.v = F.villages.find(v => v.on);
  for (const c of w.v.people) c.gone = true; w.v.people = [];
  F.update(ctx); F.news.length = 0;
  return w;
}
const OX = 1300, OZ = 1500;
// the simulation's answer for one creature or house each frame: ground, then what the scene says
const feed = (w, e, o) => { const k = e.slot * 20, d = w.sim.folkData; w.sim.folkGot = 1e9; d.fill(0, k, k + 20); d[k] = height(e.x, e.z); d[k + 4] = 10; d[k + 8] = o.g || 1; d[k + 6] = o.wind || 0; d[k + 13] = o.flat || 0; d[k + 19] = 1; };
const villager = (o) => {
  const w = world(), c = w.put(VILLAGER, OX, OZ, 0); w.stand(OX + 200, OZ); const hp0 = c.hp;
  w.run(o.secs || 10, i => { const t = i / 30; feed(w, c, { g: o.g, wind: o.wind, flat: typeof o.flat === 'function' ? o.flat(t) : o.flat }); if (c.y < height(c.x, c.z) - 1) c.y = height(c.x, c.z); });
  return +(hp0 - c.hp).toFixed(3);
};
const lost = { felledWood: villager({ flat: 1 }), felling: villager({ wind: 30, flat: t => Math.min(t / 2, 1) }), sameWind: villager({ wind: 30, flat: 0 }), crush: villager({ g: 2, flat: t => Math.min(t / 2, 1) }), crushOnFlat: villager({ g: 2, flat: 1 }) };
check('felled wood: a villager standing on it is unhurt', lost.felledWood === 0, lost);
check('felling under a 30 m/s wind alone hurts no more than the wind', lost.felling <= lost.sameWind + 1e-9, lost);
check('a crush (the mark rising under gravity 2) hurts, and on ground already flat', lost.crush > 0.5 && lost.crushOnFlat > 0.5, lost);
const house = (o) => {
  const w = world(), h = w.v.houses.filter(h => h.style !== 4)[0]; w.stand(OX + 200, OZ);
  w.run(4, i => { const t = i / 30; feed(w, h, { g: o.g, wind: o.wind, flat: Math.min(t / 2, 1) * 0.8 }); });
  return +h.damage.toFixed(3);
};
const dmg = { wind30: house({ wind: 30 }), wind45: house({ wind: 45 }), crush: house({ g: 2 }) };
check('a house: the mark rising under a 30 m/s wind leaves it whole; past 42 m/s the wind breaks it; a crush does', dmg.wind30 === 0 && dmg.wind45 > 0 && dmg.crush >= 0.3, dmg);
console.log(JSON.stringify({ lost, dmg }));
if (!ok) { console.log('FAILED'); process.exit(1); }
console.log('folk-crush: all pass');
