// Where villages stand in a world, and how each one is laid out: its houses, its paths and roads, its fields,
// pastures and gardens, the fences round them and the chimneys that smoke. All of it follows from the world and
// the village's own number, the same every time, so a village far off can be drawn (from its layout alone, without
// waking it) exactly where its houses will stand when the player comes near and it comes to life (see folk.js).
//
// Where: people settle on gentle, dry land near water (a river, a lake's shore, an oasis), at the edge of a forest
// rather than in it, low in a valley rather than on a bare crest (most of all in the snow, where shelter matters),
// and never on a cliff, on rock, in water or deep in a forest. Each square of VCELL metres of the world is looked
// over at a few dozen spots; the best spot, if good enough, holds a settlement whose size follows from how good it
// is: a farmstead, a hamlet or a village.
//
// How: a village by water strings along the shore; one on open land along a road that follows the lie of the land,
// or round a square with a well; a hamlet on the prairie is farms scattered over the land with paths between them.
// Prairie settlements have fields (wheat, green crops, ploughed earth), fenced pastures and kitchen gardens; desert
// ones have green gardens only where there is water; snow ones a fenced paddock for the sheep. Every settlement has
// trodden ground round its houses and a road out; neighbours not too far apart are joined by a road.
import { clamp } from '../core/math.js';
import { coarseHeight } from '../world/stream.js';

export const VCELL = 1152;          // one settlement at most in each square of this side (world m)
const SPACING = 520;                // and none nearer than this to another

const hash = (a, b, c) => { let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 2246822519); h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
export const rngOf = seed => { let s = (seed >>> 0) || 1; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

// What each place builds: dwellings (styles, see HOUSE in folk.js: 0 adobe, 1 log cabin, 2 timber house, 3 barn,
// 4 well, 5 tent or yurt), whether a settlement has a well and barns, its fields, and how readily people settle
// there (the score a spot needs; lower: more settlements)
const BUILD = {
  prairie: { homes: [2], well: true, barn: 3, fields: 'crops', need: 1.55 },
  desert: { homes: [0, 0, 5], well: true, barn: -1, fields: 'gardens', need: 1.6 },
  snow: { homes: [1, 1, 5], well: false, barn: -1, fields: 'paddock', need: 1.7 },
  // (the jungle's natives: huts round a trodden yard, gardens where the forest was cleared, water from the lake)
  jungle: { homes: [6, 6, 6, 6], well: false, barn: -1, fields: 'gardens', need: 1.5 },
};
// field kinds (drawn by FIELDS in gpu/wgsl/folk.js): 1 wheat, 2 green crop, 3 ploughed, 4 pasture (fenced),
// 5 kitchen garden (fenced), 6 trodden yard (round), 7 paddock in the snow (fenced), 8 irrigated garden (desert)
export const F_WHEAT = 1, F_GREEN = 2, F_PLOUGH = 3, F_PASTURE = 4, F_GARDEN = 5, F_YARD = 6, F_PADDOCK = 7, F_OASIS = 8;
const FENCED = { [F_PASTURE]: 1, [F_GARDEN]: 1, [F_PADDOCK]: 1 };

// ---- reading the coarse world (packed, see packWorld in world/stream.js)
export function coarseReader(W) {
  const cw = W.coarse, n = cw.n, c = W.size / n, f = cw.f || (cw.f = new Float32Array(cw.data.buffer)), u = cw.data;
  const at = (x, z) => (clamp(Math.floor(z / c), 0, n - 1) * n + clamp(Math.floor(x / c), 0, n - 1)) * 4;
  return {
    size: W.size,
    h: (x, z) => coarseHeight(cw, x, z),
    water: (x, z) => f[at(x, z) + 1],
    canopy: (x, z) => (u[at(x, z) + 2] >>> 24) / 255,
    rock: (x, z) => (u[at(x, z) + 3] & 255) / 255,
  };
}
const DIRS12 = Array.from({ length: 12 }, (_, k) => [Math.cos(k * Math.PI / 6), Math.sin(k * Math.PI / 6)]);

// How good a spot is to live on (or null where no one would): w is a reader of the land (h, water, canopy, rock)
export function siteScore(w, x, z, place) {
  const h0 = w.h(x, z);
  if (w.water(x, z) > 0.02 || w.rock(x, z) > 0.5 || w.canopy(x, z) > 0.35) return null;
  // gentle: the land within 60 m rises or falls no more than 7 m; dry for 45 m round; not in the trees
  let rise = 0, wood = w.canopy(x, z);
  for (const [dx, dz] of DIRS12) {
    const px = x + dx * 60, pz = z + dz * 60;
    rise = Math.max(rise, Math.abs(w.h(px, pz) - h0));
    if (w.water(x + dx * 45, z + dz * 45) > 0.02 || w.rock(px, pz) > 0.6) return null;
    wood += w.canopy(px, pz);
  }
  if (rise > 7 || wood / 13 > 0.3) return null;
  // (land dead level for 60 m round is a frozen lake: the coarse world has no ice of its own, but a lake's ice is
  // flat to the centimetre and land never is)
  if (place === 'snow' && rise < 0.08) return null;
  // water near: the nearest within 360 m, and which way it lies
  let wd = Infinity, wdir = null;
  for (const r of [80, 125, 180, 250, 330]) {
    for (const [dx, dz] of DIRS12) if (w.water(x + dx * r, z + dz * r) > 0.15) { wd = r; wdir = [dx, dz]; break; }
    if (wdir) break;
  }
  // the edge of a forest: trees in some directions 110-230 m off, not all round
  let edge = 0;
  for (const [dx, dz] of DIRS12) if (w.canopy(x + dx * 110, z + dz * 110) > 0.4 || w.canopy(x + dx * 230, z + dz * 230) > 0.4) edge++;
  edge /= 12;
  // shelter: lower than the land 450 m round
  let ring = 0; for (const [dx, dz] of DIRS12) ring += w.h(x + dx * 450, z + dz * 450); ring /= 12;
  const low = clamp((ring - h0) / 25, -1, 1);
  const wet = wdir ? 1 - wd / 400 : 0;
  let s = 1.2 * (1 - rise / 7) + (edge > 0 && edge < 0.75 ? 0.9 * Math.min(1, edge * 3) : 0);
  if (place === 'desert') s += wdir ? 2.8 * wet + 0.6 : -0.3;
  else s += 2.0 * wet;
  s += low * (place === 'snow' ? 1.4 : 0.5);
  return { s, wd, wdir, edge, low, rise, h0 };
}

// The way the land runs most level through a spot (a road follows it), as an angle
function levelWay(w, x, z) {
  let best = 0, bd = Infinity;
  for (let k = 0; k < 6; k++) {
    const a = k * Math.PI / 6, dx = Math.cos(a) * 90, dz = Math.sin(a) * 90;
    const d = Math.abs(w.h(x + dx, z + dz) - w.h(x - dx, z - dz)) + Math.abs(w.h(x + dx, z + dz) + w.h(x - dx, z - dz) - 2 * w.h(x, z)) * 0.5;
    if (d < bd) { bd = d; best = a; }
  }
  return best;
}

// A settlement's kind and plan from its spot: size (0 farmstead, 1 hamlet, 2 village); plan: 'farm', 'square',
// 'road', 'shore', 'scatter'; dir: the way its road runs (radians, the angle of (cos, sin) in x, z)
function settle(v, sc, w, place, r) {
  const B = BUILD[place];
  const good = sc.s - B.need;
  v.size = v.home ? 2 : good > 0.9 + r() * 0.6 ? 2 : good > 0.35 + r() * 0.4 ? 1 : 0;
  v.dir = levelWay(w, v.x, v.z);
  if (v.size === 0) v.plan = 'farm';
  else if (sc.wdir && sc.wd <= 220 && place !== 'desert' && r() < 0.6) { v.plan = 'shore'; v.dir = Math.atan2(sc.wdir[0], -sc.wdir[1]); v.water = sc.wdir; }
  else if (place === 'desert') { v.plan = 'square'; if (sc.wdir) v.water = sc.wdir; }
  else if (place === 'prairie' && v.size === 1) v.plan = r() < 0.6 ? 'scatter' : 'square';
  else v.plan = r() < (place === 'snow' ? 0.65 : 0.45) ? 'square' : 'road';
  if (sc.wdir && !v.water) v.water = sc.wdir;
}

// ---- the plan of the world: every settlement (world m). keep: [{ x, z, r }] rounds kept free (round the start and
// the home village); W: map.world
export function planWorld(W, place, seed, keep = []) {
  const w = coarseReader(W), out = [];
  if (!BUILD[place]) return out;
  const cells = Math.floor(W.size / VCELL), G = 6;
  for (let cj = 0; cj < cells; cj++) for (let ci = 0; ci < cells; ci++) {
    let best = null;
    for (let gj = 0; gj < G; gj++) for (let gi = 0; gi < G; gi++) {
      const x = (ci + (gi + 0.2 + 0.6 * hash(ci * G + gi, cj * G + gj, seed + 11)) / G) * VCELL, z = (cj + (gj + 0.2 + 0.6 * hash(ci * G + gi, cj * G + gj, seed + 12)) / G) * VCELL;
      if (x < 400 || z < 400 || x > W.size - 400 || z > W.size - 400) continue;
      if (keep.some(k => Math.hypot(x - k.x, z - k.z) < k.r)) continue;
      const sc = siteScore(w, x, z, place); if (!sc) continue;
      sc.s += (hash(ci * G + gi, cj * G + gj, seed + 13) - 0.5) * 0.5;      // (people are not all of one mind)
      if (!best || sc.s > best.s) { best = sc; best.x = x; best.z = z; }
    }
    if (!best || best.s < BUILD[place].need) continue;
    if (out.some(o => Math.hypot(o.x - best.x, o.z - best.z) < SPACING) || keep.some(k => Math.hypot(k.x - best.x, k.z - best.z) < k.r)) continue;
    const v = { id: ci + ',' + cj, x: best.x, z: best.z, seed: Math.floor(hash(ci, cj, seed + 99) * 1e9) };
    settle(v, best, w, place, rngOf(v.seed ^ 0x2545F491));
    out.push(v);
  }
  return out;
}
// The home village's kind and plan (on the map as built: m is a reader over the map, window m)
export function settleHome(v, m, place, x, z) {
  const sc = siteScore(m, x, z, place) || { s: 3, wd: Infinity, wdir: null, edge: 0, low: 0, rise: 0 };
  const at = { ...v, x, z };
  settle(at, sc, m, place, rngOf(v.seed ^ 0x2545F491));
  v.size = at.size; v.plan = at.plan; v.dir = at.dir; v.water = at.water;
}

// Roads between neighbouring settlements (world m): each joins the nearest one or two within reach, bending once,
// unless the way crosses water or climbs too steeply. Returns [{ a: [x, z], m: [x, z], b: [x, z] }]
export function planRoads(W, vs, seed) {
  const w = coarseReader(W), roads = [], done = new Set();
  for (let i = 0; i < vs.length; i++) {
    const a = vs[i], near = [];
    for (let j = 0; j < vs.length; j++) if (j !== i) { const d = Math.hypot(vs[j].x - a.x, vs[j].z - a.z); if (d < 2600) near.push([d, j]); }
    near.sort((p, q) => p[0] - q[0]);
    for (const [, j] of near.slice(0, a.size === 2 ? 2 : 1)) {
      const key = Math.min(i, j) + ':' + Math.max(i, j); if (done.has(key)) continue; done.add(key);
      const b = vs[j], dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz);
      const bend = (hash(i, j, seed + 5) - 0.5) * 0.35 * L;
      const m = [(a.x + b.x) / 2 - dz / L * bend, (a.z + b.z) / 2 + dx / L * bend];
      let ok = true, ph = w.h(a.x, a.z);
      for (let k = 1; k <= 40 && ok; k++) {
        const t = k / 40, s = t < 0.5 ? t * 2 : (t - 0.5) * 2;
        const px = t < 0.5 ? a.x + (m[0] - a.x) * s : m[0] + (b.x - m[0]) * s, pz = t < 0.5 ? a.z + (m[1] - a.z) * s : m[1] + (b.z - m[1]) * s;
        const hh = w.h(px, pz);
        if (w.water(px, pz) > 0.3 || w.rock(px, pz) > 0.6 || Math.abs(hh - ph) > L / 40 * 0.22) ok = false;
        ph = hh;
      }
      if (ok) roads.push({ a: [a.x, a.z], m, b: [b.x, b.z], i, j });
    }
  }
  return roads;
}

// ---- a settlement's layout, in metres from its middle (x, z as the world's), the same every time:
// houses: [{ x, z, yaw, style, w, d, hh, seed, smoke }] (smoke: where its chimney smokes, [x, y, z] in the
// house's own frame, or null); fields: [{ x, z, yaw, hl, hw, kind, seed }] (half length along yaw's x, half width);
// paths: [{ ax, az, bx, bz, w }]; fences: [{ ax, az, bx, bz }]
const SIZES = { 0: { w: [5, 7], d: [4, 6], h: [2.6, 3.2] }, 1: { w: [5, 7], d: [4.5, 6], h: [2.5, 2.9] }, 2: { w: [5.5, 7.5], d: [4.5, 6], h: [2.8, 3.3] },
  3: { w: [9, 11], d: [6.5, 8], h: [4.2, 5] }, 4: { w: [2.2, 2.4], d: [2.2, 2.4], h: [1, 1.1] }, 5: { w: [4, 5], d: [4, 5], h: [2.4, 2.9] },
  6: { w: [4.4, 5.6], d: [4.4, 5.6], h: [1.6, 2.0] } };
// where each style's chimney (or smoke hole) is, at its own size (see buildHouses in gpu/folk.js): [x, top y, z];
// the y is above the walls' top, in the style's roof (stretched with the house)
const CHIMNEY = { 0: [1.4, 0.3, 1.0], 1: [3.32, 3.35, 0], 2: [-1.62, 2.55, 0.82], 5: [0, 1.62, 0], 6: [0, 3.15, 0] };
const CANON = { 0: [6, 5, 3], 1: [6, 5, 2.4], 2: [7, 5.5, 2.8], 3: [9, 12, 4], 4: [1.8, 1.8, 0.8], 5: [5.5, 5.5, 1.7], 6: [5, 5, 1.5] };
const yawTo = (dx, dz) => Math.atan2(dx, -dz);

export function layout(v, place) {
  if (v.lay) return v.lay;
  const B = BUILD[place] || BUILD.prairie, r = rngOf((v.seed ^ 0x51ED27) >>> 0);
  const houses = [], fields = [], paths = [], fences = [];
  const ca = Math.cos(v.dir || 0), sa = Math.sin(v.dir || 0);
  // the plan's own frame: u along the road, s across it
  const P = (u, s) => [ca * u - sa * s, sa * u + ca * s];
  const free = (x, z, rad) => houses.every(h => Math.hypot(h.x - x, h.z - z) > h.rad + rad + 2.5)
    && fields.every(f => { const q = toField(f, x, z); return Math.abs(q[0]) > f.hl + rad + 1.5 || Math.abs(q[1]) > f.hw + rad + 1.5; });
  const house = (style, x, z, faceX, faceZ, spin = 0) => {
    const S = SIZES[style], w = S.w[0] + r() * (S.w[1] - S.w[0]), d = S.d[0] + r() * (S.d[1] - S.d[0]), hh = S.h[0] + r() * (S.h[1] - S.h[0]);
    const seed = r(), rad = Math.max(w, d) / 2;
    if (!free(x, z, rad)) return null;
    const C = CHIMNEY[style], cn = CANON[style];
    const h = { x, z, yaw: yawTo(faceX - x, faceZ - z) + spin, style, w, d, hh, seed, rad, smoke: null };
    if (C && (style !== 0 || seed > 0.55)) {
      const rf = style === 1 || style === 2 ? w / cn[0] : style === 5 || style === 6 ? w / cn[0] : 1;   // (roofs keep their pitch: stretched with the width)
      h.smoke = [C[0] * w / cn[0], hh + C[1] * rf, C[2] * d / cn[1]];
    }
    houses.push(h); return h;
  };
  const home = () => B.homes[Math.floor(r() * B.homes.length) % B.homes.length];
  const field = (x, z, hl, hw, kind, yaw = v.dir || 0) => {
    const f = { x, z, yaw, hl, hw, kind, seed: r() };
    const ok = houses.every(h => { const q = toField(f, h.x, h.z); return Math.abs(q[0]) > hl + h.rad + 3 || Math.abs(q[1]) > hw + h.rad + 3; })
      && fields.every(g => Math.abs(g.x - x) > 1e9 || !overlap(f, g));
    if (ok) fields.push(f);
    return ok ? f : null;
  };
  // (a path or garden that belongs to one house is marked with it: where the house cannot stand, they go too)
  const path = (a, b, wd, h = null) => { const p = { ax: a[0], az: a[1], bx: b[0], bz: b[1], w: wd, house: h }; paths.push(p); return p; };
  const crops = () => { const k = r(); return k < 0.4 ? F_WHEAT : k < 0.7 ? F_GREEN : F_PLOUGH; };
  const n = v.size === 2 ? 7 + Math.floor(r() * 6) : v.size === 1 ? 3 + Math.floor(r() * 3) : 1;
  const prairie = B.fields === 'crops';
  let yardR = 0;

  if (v.plan === 'square') {
    // round a square: a well (or the oldest yurt) in the middle, houses facing in
    if (B.well) house(4, 0, 0, 0, -1, r() * 6.3);
    const R = 12 + n * 1.9;
    for (let i = 0; i < n; i++) {
      const a = (i + 0.5) / n * Math.PI * 2 + (r() - 0.5) * 0.45;
      for (let t = 0, rr = R + r() * 6; t < 5; t++, rr += 5) if (house(home(), Math.cos(a) * rr, Math.sin(a) * rr, 0, 0)) break;
    }
    if (B.barn >= 0) for (let k = 0; k < (v.size === 2 ? 2 : 1); k++) { const a = r() * 6.3, rr = R + 16; house(B.barn, Math.cos(a) * rr, Math.sin(a) * rr, 0, 0); }
    yardR = R + 6;
    // spokes from the square to each door, and the road out both ways
    for (const h of houses) if (h.style !== 4) { const f = [h.x + Math.sin(h.yaw) * (h.d / 2 + 1), h.z - Math.cos(h.yaw) * (h.d / 2 + 1)]; path([f[0] * 0.25, f[1] * 0.25], f, 1.6, h); }
    path(P(-R - 140 - r() * 80, 0), P(-R * 0.4, 0), 3.2); path(P(R * 0.4, 0), P(R + 120 + r() * 100, 0), 3.2);
    // fields round about, off the road
    const nf = prairie ? (v.size === 2 ? 7 : 4) : 0;
    for (let i = 0, t = 0; i < nf && t < 40; t++) {
      const a = r() * Math.PI * 2, d0 = R + 30 + r() * 70, hl = 18 + r() * 22, hw = 12 + r() * 18;
      const [u, s] = [Math.cos(a) * d0, Math.sin(a) * d0];
      if (Math.abs(s) < hw + 5) continue;
      const [x, z] = P(u, s);
      if (field(x, z, hl, hw, i === 0 ? F_PASTURE : crops())) i++;
    }
  } else if (v.plan === 'road' || v.plan === 'shore') {
    // along a road (or a shore): houses on both sides facing it, a well in the middle; strip fields behind. By
    // water the houses keep to the land's side (s > 0: the road runs nearer the water)
    const shore = v.plan === 'shore';
    const span = shore ? n * 14 : Math.ceil(n / 2) * 30, u0 = -span / 2;
    if (B.well) house(4, ...P(0, shore ? 6 : 5), ...P(0, 0), r() * 6.3);
    for (let i = 0; i < n; i++) {
      const s = (shore || i % 2 ? 1 : -1) * (10 + r() * 3);
      const u = u0 + (shore ? i * 14 : Math.floor(i / 2) * 30 + (i % 2) * 9) + (r() - 0.5) * 3;
      const [x, z] = P(u, s), [fx, fz] = P(u, 0);
      house(home(), x, z, fx, fz);
    }
    if (B.barn >= 0) { const [x, z] = P(u0 - 20, 15); house(B.barn, x, z, ...P(u0 - 20, 0)); }
    yardR = Math.max(16, span * 0.35);
    path(P(u0 - 120 - r() * 80, 0), P(u0 + span + 120 + r() * 80, 0), 3.4);
    for (const h of houses) if (h.style !== 4) { const q = toPlan(v.dir, h.x, h.z); path([h.x, h.z], P(q[0], 0), 1.5, h); }
    if (prairie) {
      // long strips behind the houses
      for (const sd of shore ? [1] : [-1, 1]) {
        let u = u0 - 10;
        for (let k = 0; u < u0 + span + 10 && k < 8; k++) {
          const hl = 9 + r() * 9, hw = 25 + r() * 25, s = sd * (22 + hw + r() * 4);
          const [x, z] = P(u + hl, s);
          field(x, z, hl, hw, k === 1 ? F_PASTURE : crops());
          u += hl * 2 + 2 + r() * 3;
        }
      }
    }
  } else if (v.plan === 'scatter') {
    // farms over the land, each a house and a barn with its fields, paths to a meeting place
    const nfarm = n;
    if (B.well) house(4, 0, 0, 0, -1, r() * 6.3);
    for (let i = 0; i < nfarm; i++) {
      const a = (i + r() * 0.6) / nfarm * Math.PI * 2, d0 = 55 + r() * 70;
      const x = Math.cos(a) * d0, z = Math.sin(a) * d0;
      const hm = house(home(), x, z, 0, 0); if (!hm) continue;
      if (B.barn >= 0) house(B.barn, x + Math.cos(a + 1.4) * 16, z + Math.sin(a + 1.4) * 16, x, z);
      path([0, 0], [x, z], 2.2, hm);
      if (prairie) {
        const [u, s] = toPlan(v.dir, x * 1.6, z * 1.6);
        const [fx, fz] = P(u, s); field(fx, fz, 18 + r() * 14, 14 + r() * 12, i === 0 ? F_PASTURE : crops());
        const [gx, gz] = P(u + (r() < 0.5 ? -1 : 1) * 40, s); field(gx, gz, 14 + r() * 10, 12 + r() * 10, crops());
      }
    }
    yardR = 14;
    path(P(-170 - r() * 60, 0), P(170 + r() * 60, 0), 3.0);
  } else {
    // a farmstead: one home (and a barn) with its fields
    house(home(), 0, 0, ...P(0, -20));
    if (B.barn >= 0) house(B.barn, ...P(15, 4), 0, 0); else if (r() < 0.5) house(home(), ...P(-12, 5), 0, 0);
    yardR = 12;
    path(P(0, -4), P(-20 - r() * 40, -90 - r() * 60), 2.4);
    if (prairie) { field(...P(0, 34), 20 + r() * 10, 14 + r() * 6, F_PASTURE); field(...P(48, 30), 18 + r() * 10, 16 + r() * 8, crops()); field(...P(-46, 30), 16 + r() * 10, 16 + r() * 8, crops()); }
  }
  // kitchen gardens behind some homes; in the desert green gardens toward the water; in the snow a paddock
  for (const h of houses.slice()) {
    if (h.style === 4 || h.style === 3) continue;
    if (prairie && r() < 0.45) { const bx = h.x - Math.sin(h.yaw) * (h.d / 2 + 7), bz = h.z + Math.cos(h.yaw) * (h.d / 2 + 7); const g = field(bx, bz, 4 + r() * 2, 3.5 + r() * 1.5, F_GARDEN, h.yaw + Math.PI / 2); if (g) g.house = h; }
  }
  if (B.fields === 'gardens' && v.water) {
    const [wx, wz] = v.water;
    for (let i = 0, t = 0; i < (v.size + 1) * 2 && t < 20; t++) {
      const d0 = yardR + 14 + r() * 50, a = Math.atan2(wz, wx) + (r() - 0.5) * 1.6;
      if (field(Math.cos(a) * d0, Math.sin(a) * d0, 8 + r() * 10, 6 + r() * 8, F_OASIS)) i++;
    }
  }
  if (B.fields === 'paddock') for (let i = 0, t = 0; i < (v.size ? 1 : 0) + 1 && t < 12; t++) {
    const a = r() * 6.3, d0 = yardR + 18 + r() * 20;
    if (field(Math.cos(a) * d0, Math.sin(a) * d0, 10 + r() * 6, 8 + r() * 5, F_PADDOCK)) i++;
  }
  // trodden ground round the houses (first, so it lies under the rest)
  fields.unshift({ x: 0, z: 0, yaw: v.dir || 0, hl: yardR * (v.plan === 'road' || v.plan === 'shore' ? 1.5 : 1), hw: yardR, kind: F_YARD, seed: r() });
  // fences round pastures, gardens and paddocks, with a gate on the side toward the middle
  for (const f of fields) if (FENCED[f.kind]) {
    const c = Math.cos(f.yaw), s = Math.sin(f.yaw), q = toField(f, 0, 0);
    const gate = Math.abs(q[0]) / f.hl > Math.abs(q[1]) / f.hw ? (q[0] > 0 ? 1 : 3) : (q[1] > 0 ? 2 : 0);
    const C = [[-f.hl, -f.hw], [f.hl, -f.hw], [f.hl, f.hw], [-f.hl, f.hw]].map(([a, b]) => [f.x + c * a - s * b, f.z + s * a + c * b]);
    for (let k = 0; k < 4; k++) {
      const A = C[k], Bp = C[(k + 1) % 4];
      // (sides 0: -hw, 1: +hl, 2: +hw, 3: -hl)
      const sideId = k === 0 ? 0 : k === 1 ? 1 : k === 2 ? 2 : 3;
      const L = Math.hypot(Bp[0] - A[0], Bp[1] - A[1]), nseg = Math.max(1, Math.round(L / 5));
      for (let j = 0; j < nseg; j++) {
        if (sideId === gate && j === Math.floor(nseg / 2)) continue;
        const t0 = j / nseg, t1 = (j + 1) / nseg;
        fences.push({ ax: A[0] + (Bp[0] - A[0]) * t0, az: A[1] + (Bp[1] - A[1]) * t0, bx: A[0] + (Bp[0] - A[0]) * t1, bz: A[1] + (Bp[1] - A[1]) * t1, f });
      }
    }
  }
  return (v.lay = { houses, fields, paths, fences, fenceAll: fences, pasture: fields.find(f => f.kind === F_PASTURE || f.kind === F_PADDOCK) || null });
}
// a point in a field's own frame (along its length, across)
function toField(f, x, z) { const c = Math.cos(f.yaw), s = Math.sin(f.yaw), dx = x - f.x, dz = z - f.z; return [c * dx + s * dz, -s * dx + c * dz]; }
function toPlan(dir, x, z) { const c = Math.cos(dir || 0), s = Math.sin(dir || 0); return [c * x + s * z, -s * x + c * z]; }
function overlap(f, g) {
  // (two rectangles: by their corners in each other's frame, with a 2 m gap; near enough for fields)
  const corners = (a) => { const c = Math.cos(a.yaw), s = Math.sin(a.yaw); return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([p, q]) => [a.x + c * p * (a.hl + 1) - s * q * (a.hw + 1), a.z + s * p * (a.hl + 1) + c * q * (a.hw + 1)]); };
  const inside = (a, pts) => pts.some(([x, z]) => { const q = toField(a, x, z); return Math.abs(q[0]) < a.hl + 1 && Math.abs(q[1]) < a.hw + 1; });
  return inside(f, corners(g)) || inside(g, corners(f)) || Math.hypot(f.x - g.x, f.z - g.z) < Math.min(f.hl, f.hw) + Math.min(g.hl, g.hw);
}

// Whether a house of a layout can stand at (hx, hz): its middle and four corners within 3.5 m of each other in
// height, none in water or on ice, none among trees, its middle off rock and clear of the giant flowers. r is a
// reader of the land (h, water, canopy, rock, giants?) in the same coordinates as (hx, hz): the coarse world while a
// village is far, the map as built once it is in the window. The one rule for both: what is drawn from afar is what
// is built when the village wakes (folk.js _fits). Returns the lowest and highest corner, or null.
const FOOT = [[0, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]];
export function houseFits(r, L, hx, hz) {
  const cy = Math.cos(L.yaw), sy = Math.sin(L.yaw);
  let lo = 1e9, hi = -1e9, wet = 0, wood = 0;
  for (const [cx, cz] of FOOT) {
    const px = hx + (cx * L.w / 2) * cy - (cz * L.d / 2) * sy, pz = hz + (cx * L.w / 2) * sy + (cz * L.d / 2) * cy, h = r.h(px, pz);
    lo = Math.min(lo, h); hi = Math.max(hi, h); wet = Math.max(wet, r.water(px, pz)); wood = Math.max(wood, r.canopy(px, pz));
  }
  return hi - lo > 3.5 || wet > 0.05 || wood > 0.45 || r.rock(hx, hz) >= 0.6 || (r.giants && r.giants(hx, hz)) ? null : { lo, hi };
}

// Which parts of a layout can lie where they are (not in water, not on rock): r is a reader of the land in the
// same coordinates as (x0, z0), the village's middle. Marks each house, field and path with ok (a house by the same
// rule as at its waking; the spoke path and the kitchen garden of a house that cannot stand go with it), and keeps
// in lay.fences the fences of the fields that can lie.
export function checkLayout(lay, r, x0, z0) {
  const dry = (x, z) => r.water(x, z) <= 0.05 && r.rock(x, z) < 0.6 && !(r.giants && r.giants(x, z));
  for (const h of lay.houses) h.ok = !!houseFits(r, h, x0 + h.x, z0 + h.z);
  for (const f of lay.fields) {
    const c = Math.cos(f.yaw), s = Math.sin(f.yaw);
    f.ok = f.kind === F_YARD || (!f.house || f.house.ok) && FOOT.every(([a, b]) => dry(x0 + f.x + c * a * f.hl * 0.8 - s * b * f.hw * 0.8, z0 + f.z + s * a * f.hl * 0.8 + c * b * f.hw * 0.8));
  }
  for (const p of lay.paths) p.ok = (!p.house || p.house.ok) && dry(x0 + (p.ax + p.bx) / 2, z0 + (p.az + p.bz) / 2);
  // a fence goes with its field
  for (const e of lay.fenceAll) e.ok = e.f.ok;
  lay.fences = lay.fenceAll.filter(e => e.ok);
  lay.fenceOk = lay.fences.length > 0;
  let R = 20; for (const f of lay.fields) R = Math.max(R, Math.hypot(f.x, f.z) + Math.hypot(f.hl, f.hw)); for (const p of lay.paths) R = Math.max(R, Math.hypot(p.ax, p.az), Math.hypot(p.bx, p.bz));
  lay.R = R;
}
