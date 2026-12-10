// One that a whirl throws is carried round its funnel and up it (folk.js funnelAir, WHIRL_HOLD; from build 1058), and
// not flung straight out of its side as before. A villager, a rabbit and a bison are thrown at the foot of a whirl of
// the wind power's (15 m, 30 m/s air) and flown for four seconds with the air the simulation would report at their
// spot (the whirl's air at the foot, as FOLK_PROBE has it: whirlAt, its lift x 1.4), once with the whirls known to the
// folk (now) and once without (as it was). Run: node tools/tests/whirl-carry.test.mjs
let seed = 12345; Math.random = () => { seed = (seed + 0x6D2B79F5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const { Folk, funnelAir } = await import('../../src/game/folk.js');
const size = 3072, cell = 3, n = size / cell;
const height = () => 20;
const map = { meta: { id: 'prairie', seed: 7, start: [1500, 1500], startYaw: 0 }, size, cell, n, world: null,
  solidAt: height, inside(x, z, m = 0) { return x >= m && z >= m && x <= size - m && z <= size - m; },
  _bilinear: () => 0, soil: null, layers: null, ice: null, bloom: null };
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const W = { x: 1000, z: 1000, R: 15, s: 30 };
const whirls = new Float32Array(16); whirls[0] = W.x; whirls[1] = W.z; whirls[2] = W.R; whirls[3] = W.s;
// the whirl's air at the foot as the simulation reports it to the folk (oneWhirl with drawIn 1; lift x 1.4)
const atFoot = (x, z) => {
  const rx = x - W.x, rz = z - W.z, d = Math.hypot(rx, rz), f = 1 - sm(0.5, 1, d / W.R);
  if (f <= 0) return [0, 0, 0];
  const nx = rx / Math.max(d, 0.3), nz = rz / Math.max(d, 0.3), X = d / Math.max(W.R * 0.33, 0.5), sw = W.s * X / (0.5 + 0.5 * X * X);
  const core = (1 - sm(0.1, 0.7, d / W.R)) * f;
  return [(-nz * sw - nx * sw * 0.4) * f, (nx * sw - nz * sw * 0.4) * f, W.s * 0.5 * core * 1.4];
};
let fails = 0;
const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails++; };
const fly = (kind, known) => {
  const F = new Folk(map);
  F._whirls = known ? whirls : null;
  const c = F.spawn(kind, W.x + 3, W.z, {});
  c.air = true; c.vx = 0; c.vz = 0; c.vy = 3; c.y = 20.5; c.spin = 1;
  let most = 0, top = 0, inside = 0, steps = 0, turned = 0, a0 = Math.atan2(c.z - W.z, c.x - W.x);
  for (let i = 0; i < 120; i++) {
    const [wx, wz, py] = atFoot(c.x, c.z);
    F._fly(c, 1 / 30, { ground: 20, surface: 20, wx, wz, g: 1, px: 0, py, pz: 0, sx: 0, sz: 0, depth: 0 });
    const d = Math.hypot(c.x - W.x, c.z - W.z); most = Math.max(most, d); top = Math.max(top, c.y - 20);
    const a1 = Math.atan2(c.z - W.z, c.x - W.x); let da = a1 - a0; da -= Math.round(da / (2 * Math.PI)) * 2 * Math.PI; turned += da; a0 = a1;
    if (c.air) { steps++; if (d < W.R * 1.15) inside++; }
    if (!c.air) break;
  }
  return { most: +most.toFixed(1), top: +top.toFixed(1), insideShare: +(inside / Math.max(steps, 1)).toFixed(2), turns: +(turned / (2 * Math.PI)).toFixed(2), endUp: +(c.y - 20).toFixed(1), stillUp: c.air };
};
for (const [name, kind] of [['villager', 0], ['rabbit', 16], ['bison', 14]]) {
  const K = typeof kind === 'string' ? kind : kind;
  let now, before;
  try { now = fly(K, true); before = fly(K, false); } catch (e) { console.log('could not spawn', name, e.message); continue; }
  console.log(name, 'now', JSON.stringify(now), 'before', JSON.stringify(before));
  if (name !== 'bison') {
    check(now.insideShare > 0.9 && now.most < W.R * 1.2, `${name}: carried round inside the funnel (furthest ${now.most} m of ${W.R}; before ${before.most})`);
    check(now.top > 8, `${name}: carried up it (highest ${now.top} m; before ${before.top})`);
    check(Math.abs(now.turns) > 0.9 && Math.abs(now.turns) > 2 * Math.abs(before.turns), `${name}: whirled round (${now.turns} turns in 4 s; before ${before.turns})`);
  } else check(now.top < 20, `bison: too heavy to be carried high (highest ${now.top} m; before ${before.top})`);
}
// the funnel's air itself: round, drawn to its wall, up
const o = funnelAir(whirls, W.x + 3, W.z, 1, [0, 0, 0, 0]);
check(o[1] > 20 && o[2] > 10, `funnel at its wall (3 m out, 1 m up): round ${o[1].toFixed(1)}, up ${o[2].toFixed(1)} m/s`);
const o2 = funnelAir(whirls, W.x + 12, W.z, 1, [0, 0, 0, 0]);
check(o2[0] < -5, `funnel outside its wall (12 m out): drawn in at ${(-o2[0]).toFixed(1)} m/s`);
const none = funnelAir(whirls, W.x + 40, W.z, 1, [0, 0, 0, 0]);
check(none[3] === 0, 'nothing beyond the whirl');
process.exit(fails ? 1 : 0);
