// A thrown body meets the ground as a body does (folk.js LAND, skid; from build 1062): the hit's friction takes off part
// of its way, a hard hit bounces it up again, and once down it skids on to a stop over some metres, far on ice; one that
// comes down gently lands on its feet as before, and one that comes down low but too fast to run it off goes over.
// Until then every landing kept a third of the speed for a moment and the body stopped dead where it fell.
// Run: node tools/tests/land-skid.test.mjs
let seed = 4242; Math.random = () => { seed = (seed + 0x6D2B79F5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const { Folk, LAND, skid } = await import('../../src/game/folk.js');
const size = 3072, cell = 3, n = size / cell, ground = 20;
const map = { meta: { id: 'prairie', seed: 7, start: [1500, 1500], startYaw: 0 }, size, cell, n, world: null,
  solidAt: () => ground, inside(x, z, m = 0) { return x >= m && z >= m && x <= size - m && z <= size - m; },
  _bilinear: () => 0, soil: null, layers: null, ice: null, bloom: null };
let fails = 0;
const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails++; };
const dt = 1 / 30, air = { ground, surface: ground, wx: 0, wz: 0, g: 1, px: 0, py: 0, pz: 0, sx: 0, sz: 0, depth: 0 };
// throw one: from h m up at (vx, vy); fly it until it lies still (the ground step's skid, as _creature runs it)
const go = (kind, vx, vy, h, ice = 0) => {
  const F = new Folk(map); F._whirls = null;
  const c = F.spawn(kind, 1000, 1000, {});
  c.air = true; c.vx = vx; c.vz = 0; c.vy = vy; c.y = ground + h; c.spin = 1;
  let touch = null, bounces = 0, t = 0, wasAir = true, top = 0;
  for (let i = 0; i < 600; i++) {
    if (c.air) {
      const before = c.y; F._fly(c, dt, air); top = Math.max(top, c.y - ground);
      if (c.y <= ground + 1e-6 && before > ground) { if (touch === null) touch = c.x; if (c.air) bounces++; }
    } else {
      if (wasAir && touch === null) touch = c.x;
      if (c.skid && c.state === 'down') { if (skid(c, dt, ice, 0, 0) < 0.3) c.skid = false; c.x += c.vx * dt; }
      else break;
      t += dt;
    }
    wasAir = c.air;
  }
  return { down: c.state === 'down', bounces, slid: +(c.x - touch).toFixed(1), secs: +t.toFixed(2), left: +Math.hypot(c.vx, c.vz).toFixed(2) };
};
// a villager flung hard (20 m/s along, coming down from 8 m)
const hard = go(0, 20, -2, 8);
console.log('flung villager', JSON.stringify(hard));
check(hard.down, 'flung villager: goes down');
check(hard.bounces >= 1, `flung villager: bounces (${hard.bounces})`);
check(hard.slid > 6 && hard.slid < 25, `flung villager: tumbles and skids on ${hard.slid} m past where it first struck (until build 1062 about 1 m)`);
check(hard.secs < 3.5 && hard.left < 0.3, `flung villager: comes to rest (${hard.secs} s skidding)`);
// the same on ice: it slides far
const icy = go(0, 20, -2, 8, 1);
console.log('on ice', JSON.stringify(icy));
check(icy.slid > 2.5 * hard.slid, `on ice it slides much further (${icy.slid} m against ${hard.slid} m)`);
// a gentle drop: on its feet, no bounce, not down
const soft = go(0, 2, -4, 1);
console.log('gentle drop', JSON.stringify(soft));
check(!soft.down && soft.bounces === 0, 'gentle drop: lands on its feet');
// low but fast: it cannot run that off and goes over
const skim = go(0, 12, -2, 0.5);
console.log('low and fast', JSON.stringify(skim));
check(skim.down && skim.bounces === 0 && skim.slid > 3, `low and fast: goes over and skids ${skim.slid} m`);
// a bison dropped from a lift straight down (a hit of some 13 m/s): it bounces and lies where it fell
const drop = go(14, 0, 0, 9);
console.log('bison dropped', JSON.stringify(drop));
check(drop.down && Math.abs(drop.slid) < 0.5, `bison dropped straight: down where it fell (moved ${drop.slid} m)`);
// thrown at a house: it strikes the wall and falls outside, never through it or into it; from above it slides off
for (const [name, house, from] of [
  ['house', { style: 0, w: 8, d: 6, yaw: 0.4 }, { h: 2, vx: 18, vy: 2 }], ['long hall', { style: 0, long: true, w: 16, d: 7, yaw: 1.2 }, { h: 2, vx: 24, vy: 1 }],
  ['round hut', { style: 4, w: 5, d: 5, yaw: 0 }, { h: 2, vx: 18, vy: 2 }], ['roof', { style: 0, w: 8, d: 6, yaw: 0.4 }, { h: 14, vx: 4, vy: 0, at: 999 }]]) {
  const F = new Folk(map); F._whirls = null;
  F.houses.push({ x: 1000, z: 1000, y: ground, hh: 5, damage: 0, rad: Math.hypot(house.w, house.d) / 2, ...house });
  const c = F.spawn(0, from.at || 980, 1000.6, {}); c.air = true; c.vx = from.vx; c.vz = 0; c.vy = from.vy; c.y = ground + from.h; c.spin = 1;
  const h = F.houses.at(-1), cy = Math.cos(h.yaw), sy = Math.sin(h.yaw); let inside = 0;
  const within = () => { const dx = c.x - h.x, dz = c.z - h.z; return h.style < 4 ? Math.abs(dx * cy + dz * sy) < h.w / 2 && Math.abs(dz * cy - dx * sy) < h.d / 2 : Math.hypot(dx, dz) < h.rad; };
  for (let i = 0; i < 300 && c.air; i++) { F._fly(c, dt, air); if (within() && c.y < ground + h.hh - 0.01) inside++; }
  check(inside === 0 && !c.air && !within(), `thrown at a ${name}: stays outside (${inside} steps within, ends at ${(c.x - 1000).toFixed(1)}, ${(c.z - 1000).toFixed(1)})`);
}
// a newcomer waits for an answer that is about its own spot (the one already on its way is about someone else's)
{
  const F = new Folk(map), sim = { folkPoints: new Float32Array(4096), folkSeq: 7, folkGot: 6, folkN: 0 };
  F._ask(sim); const c = F.spawn(10, 1200, 1200, {});       // asked at 7, then it appears: the asking of that frame is number 8
  sim.folkSeq = 8; sim.folkGot = 8; check(F._answer(c, sim) === -1, 'a newcomer does not take the answer asked before it came');
  F._ask(sim); check(sim.folkPoints[(c.slot + 1) * 4] === 1200, 'it is asked about next');
  sim.folkSeq = 9; sim.folkGot = 9; check(F._answer(c, sim) >= 0, 'and takes its own answer');
}
// the friction law itself
const c = { vx: 10, vz: 0 }; const left = skid(c, 1, 0, 0, 0);
check(Math.abs(left - (10 - LAND.mu * 9.8)) < 1e-6, `skid: loses mu g a second on earth (${left.toFixed(2)} m/s left of 10)`);
const c2 = { vx: 10, vz: 0 }; skid(c2, 1, 1, 0, 0);
check(c2.vx > 8, `skid on ice: hardly slows (${c2.vx.toFixed(2)} m/s left of 10)`);
process.exit(fails ? 1 : 0);
