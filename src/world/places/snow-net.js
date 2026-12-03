// The snow world's valleys: one network of them over the whole world, worked out once (for a seed) and the same
// whatever part of the world is being built. Every valley drains, branch by branch, to one of a few lakes in the
// low basins; the home map's own valley is one of its branches (its mouth leads down a valley to the big lake).
//   - a routing grid of 112 x 112 points (192 m apart, each moved off its square a little at random) is drained
//     from the lakes outwards, lowest ground first (the ground here: a slow lie of the land): every point drains to
//     the one it was reached from
//   - how much ground drains through each point makes the valleys: those that drain enough are valleys, wider and
//     deeper and with gentler floors the more they drain (a floor falls about 0.7 / sqrt(drained points) a metre)
//   - their courses are smoothed (corners cut) into chains of straight stretches; along each, its floor's height
//     and half width, its trough's depth and width, and how far it is from the lake along the water's way
//   - the ground of the world (before the rocks and the detail) is the lowest, over all valleys near by, of the
//     floor there plus the valley's side at that distance, the side made higher or lower by the relief of the range
//     there: ridges stand where the sides of two valleys meet (the lowest is taken softly, so that the ridge and
//     everything worked out from the valley a spot falls to change smoothly across it)
// A spot is looked up among the stretches that can matter to its square of 384 m (worked out once).
import { WORLD, HOME, rand2 } from '../region.js';
import { noiseOf, smooth } from './snow-noise.js';
import { vs as HOME_VS, vlen as HOME_VLEN, floorAt as homeFloorAt, SIZE as HOME_SIZE } from './snow-home.js';

export const GRID = 192, NG = WORLD / GRID;
export const BUCKET = 384, NB = WORLD / BUCKET + 2;      // squares of 384 m, one ring beyond the world on each side
// the lakes the valleys drain to: where, at what level, how far their arms reach up the valleys, how deep
// (the four low ones are open water: the air there is above freezing; the two high ones are frozen)
export const LAKES = [
  { name: 'big lake', x: 6900, z: 14700, level: 6, reach: 2600, depth: 32 },
  { name: 'north-east lake', x: 14600, z: 4700, level: 34, reach: 2000, depth: 26 },
  { name: 'east lake', x: 18000, z: 11700, level: 21, reach: 2200, depth: 30 },
  { name: 'north-west lake', x: 4300, z: 7500, level: 47, reach: 1700, depth: 22 },
  { name: 'south high lake', x: 12700, z: 18100, level: 430, reach: 900, depth: 14, base: 40 },
  { name: 'north high lake', x: 9700, z: 3400, level: 290, reach: 900, depth: 12, base: 25 },
];
// where the home valley leaves the home map (world), and the way it heads on
export const MOUTH = [HOME + 150, HOME + 3110];
const MOUTH_DIR = (() => { const n = HOME_VS.length; const dx = HOME_VS[n - 3] - HOME_VS[n - 9], dz = HOME_VS[n - 2] - HOME_VS[n - 8], l = Math.hypot(dx, dz); return [dx / l, dz / l]; })();
const HOME_AREA = 256;                  // the home map drains through its mouth: as much as 256 points of the grid
const HEAD = 170;                       // how far a valley's head climbs on past the last point that drains enough (m)
const THRESHOLD = 8;                    // a point that drains at least this many is a valley (more near the world's
                                        // edge, so that the wall of peaks there is not notched by a comb of gullies)
// a valley's floor half width (m), and the depth (m) and width (m) of its trough, for how much it drains
export const segProfile = A => { const r = Math.sqrt(A); return [Math.max(3, 6.5 * (r - 1.2)), 50 + 11 * r, 60 + 9 * r]; };
export const SLOPE = 0.75;              // the open mountainside's slope above the troughs (before the relief)
const TAU = 9;                          // how softly the lowest is taken (m): ridges rounded by about 6 m
const TAU_X = 4;                        // how softly what belongs to each valley is blended (m)
const STRIDE = 18;                      // numbers per stretch (see build)

// How near the world's edge (0 within, 1 at the edge, rising over about `width` metres): the band's inner side
// wanders in and out (by up to about a third of its width), so that the wall of peaks round the world is no frame.
export function edgeOf(seed) {
  const N = noiseOf(seed + 511);
  return (x, z, width) => {
    const d = Math.min(x, z, WORLD - x, WORLD - z), wd = width * (1 + 0.42 * N.fbm(x / 2600, z / 2600, 2));
    const t = Math.min(1, Math.max(0, 1 - d / wd));
    return t * t * (3 - 2 * t);
  };
}

// The relief of the range: how much higher than plain the valley sides stand here. Massifs, ridges along the
// crests of a warped ridged noise, more toward the world's edge. Also gives the ridged noise (for the edge's peaks).
export function reliefOf(seed) {
  const N1 = noiseOf(seed + 501), N2 = noiseOf(seed + 503), nearEdge = edgeOf(seed);
  const out = [0, 0, 0, 0];
  return (x, z) => {
    const edge = nearEdge(x, z, 2200);
    const mass = 0.72 + 0.62 * smooth(-0.32, 0.42, N1.fbm(x / 6800, z / 6800, 3));
    const wx = x + 900 * N2.fbm(x / 4200 + 3.1, z / 4200, 2), wz = z + 900 * N2.fbm(x / 4200, z / 4200 - 7.7, 2);
    const rg = N1.ridged(wx / 2900, wz / 2900, 3);
    out[0] = mass * (0.55 + 0.72 * rg) * (1 + 0.35 * edge); out[1] = rg; out[2] = edge; out[3] = mass;
    out.wx = wx; out.wz = wz;
    return out;
  };
}

const cache = new Map();
export function network(seed) {
  let net = cache.get(seed);
  if (!net) { net = build(seed); cache.set(seed, net); if (cache.size > 4) cache.delete(cache.keys().next().value); }
  return net;
}

function segDist(px, pz, ax, az, bx, bz) {
  const ux = bx - ax, uz = bz - az, l2 = ux * ux + uz * uz || 1;
  let t = ((px - ax) * ux + (pz - az) * uz) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t;
  return Math.hypot(px - ax - ux * t, pz - az - uz * t);
}

function build(seed) {
  const t0 = performance.now();
  const N1 = noiseOf(seed + 401), N2 = noiseOf(seed + 409), nearEdge = edgeOf(seed);
  const N = NG * NG;
  // ---- the routing grid
  const px = new Float64Array(N), pz = new Float64Array(N), blocked = new Uint8Array(N);
  for (let j = 0; j < NG; j++) for (let i = 0; i < NG; i++) {
    const k = j * NG + i;
    px[k] = (i + 0.5 + 0.72 * (rand2(i, j, seed + 11) - 0.5)) * GRID; pz[k] = (j + 0.5 + 0.72 * (rand2(i, j, seed + 12) - 0.5)) * GRID;
    if (px[k] > HOME && px[k] < HOME + HOME_SIZE && pz[k] > HOME && pz[k] < HOME + HOME_SIZE) blocked[k] = 1;
  }
  // the point at the home valley's mouth sits on it
  let mouth = -1; { let best = 1e9; for (let k = 0; k < N; k++) if (!blocked[k]) { const d = Math.hypot(px[k] - MOUTH[0], pz[k] - MOUTH[1]); if (d < best) { best = d; mouth = k; } } }
  px[mouth] = MOUTH[0] + MOUTH_DIR[0] * 30; pz[mouth] = MOUTH[1] + MOUTH_DIR[1] * 30;
  // ---- the lie of the land the water finds its way down (only its order matters): away from the lakes, up to the
  // world's edge, up round the home map (its ridges go on into the range) but for a trench out of its mouth
  const tr0 = [px[mouth], pz[mouth]], tr1 = [px[mouth] + MOUTH_DIR[0] * 800, pz[mouth] + MOUTH_DIR[1] * 800];
  const lie = (x, z) => {
    let cone = 1e9;
    for (const L of LAKES) cone = Math.min(cone, Math.hypot(x - L.x, z - L.z) * 0.03 + (L.base || 0));
    const edge = nearEdge(x, z, 1600);
    const hd = Math.max(HOME - x, x - HOME - HOME_SIZE, HOME - z, z - HOME - HOME_SIZE);       // (outside the home map: > 0)
    const bump = hd > 0 ? 160 * Math.exp(-hd * hd / (260 * 260)) * smooth(300, 900, Math.hypot(x - MOUTH[0], z - MOUTH[1])) : 0;
    const trench = -260 * smooth(420, 0, segDist(x, z, tr0[0], tr0[1], tr1[0], tr1[1]));
    return cone + 450 * edge + bump + trench + 330 * N1.fbm(x / 5200, z / 5200, 3) + 110 * N2.fbm(x / 1700, z / 1700, 2) + 35 * N1.fbm(x / 600, z / 600, 2);
  };
  const B = new Float64Array(N); for (let k = 0; k < N; k++) B[k] = lie(px[k], pz[k]);
  // ---- drained from the lakes outwards, lowest first
  const down = new Int32Array(N).fill(-2), order = new Int32Array(N), basin = new Int8Array(N).fill(-1);
  let no = 0;
  const heap = new MinHeap();
  const lakeNode = LAKES.map((L, li) => {
    let best = 1e9, kk = -1; for (let k = 0; k < N; k++) if (!blocked[k]) { const d = Math.hypot(px[k] - L.x, pz[k] - L.z); if (d < best) { best = d; kk = k; } }
    px[kk] = L.x; pz[kk] = L.z; down[kk] = -1; basin[kk] = li; heap.push(B[kk] - 1e6, kk);
    return kk;
  });
  const seen = new Uint8Array(N);
  while (heap.size) {
    const k = heap.pop(); if (seen[k]) continue; seen[k] = 1; order[no++] = k;
    const i = k % NG, j = (k - i) / NG;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue;
      const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= NG || jj >= NG) continue;
      const q = jj * NG + ii; if (seen[q] || blocked[q] || down[q] !== -2) continue;
      down[q] = k; basin[q] = basin[k]; heap.push(B[q], q);
    }
  }
  // ---- how much drains through each point; the main branch above each
  const A = new Float64Array(N), main = new Int32Array(N).fill(-1), dist = new Float64Array(N), thr = new Float64Array(N);
  for (let k = 0; k < N; k++) thr[k] = THRESHOLD + 40 * nearEdge(px[k], pz[k], 1500);
  const isCh = k => A[k] >= thr[k];
  for (let o = no - 1; o >= 0; o--) { const k = order[o]; A[k] += 1 + (k === mouth ? HOME_AREA : 0); if (down[k] >= 0) A[down[k]] += A[k]; }
  for (let o = 0; o < no; o++) { const k = order[o], d = down[k]; if (d >= 0) dist[k] = dist[d] + Math.hypot(px[k] - px[d], pz[k] - pz[d]); }
  for (let o = 0; o < no; o++) { const k = order[o], d = down[k]; if (d >= 0 && isCh(k) && (main[d] < 0 || A[k] > A[main[d]])) main[d] = k; }
  main[mouth] = -1;                     // (the home valley is the mouth's main branch: whatever else drains there joins it)
  // the chain each point's valley belongs to: up the main branches from where it joins another (or from its lake)
  const chain = new Int32Array(N).fill(-1);
  for (let o = 0; o < no; o++) { const k = order[o], d = down[k]; chain[k] = d >= 0 && main[d] === k ? chain[d] : k; }
  // ---- the floors: up from each lake's bottom, each stretch rising by its length times the fall of a valley that
  // drains that much (steeper under the lakes, so that their arms reach no further than they should)
  const inc = new Float64Array(N), floor = new Float64Array(N);
  const fall = a => Math.min(0.55, 0.72 / Math.sqrt(a));
  for (let o = 0; o < no; o++) {
    const k = order[o], d = down[k]; if (d < 0) continue;
    inc[k] = Math.hypot(px[k] - px[d], pz[k] - pz[d]) * fall(A[k]);
  }
  const settleFloors = () => {
    for (let o = 0; o < no; o++) {
      const k = order[o], d = down[k], L = LAKES[basin[k]];
      if (d < 0) { floor[k] = L.level - L.depth; continue; }
      let f = floor[d] + inc[k];
      if (floor[d] < L.level) f = Math.max(f, floor[d] + Math.hypot(px[k] - px[d], pz[k] - pz[d]) * L.depth / L.reach);
      floor[k] = f;
    }
  };
  settleFloors();
  // the way from the home mouth down to the big lake rises to 18 m at the mouth (where the home valley's floor is)
  const big = LAKES[0];
  for (let it = 0; it < 6; it++) {
    const path = []; for (let k = mouth; k >= 0; k = down[k]) path.push(k);
    let shore = path.findIndex(k => floor[k] <= big.level + 0.5); if (shore < 0) shore = path.length - 1;
    const want = 18 - floor[path[shore]], have = floor[mouth] - floor[path[shore]];
    if (have > 0) for (let q = 0; q < shore; q++) inc[path[q]] *= want / have;
    settleFloors();
  }

  // ---- the chains of stretches: corners cut (each stretch between two points gives points a quarter and three
  // quarters of the way along), tributaries meeting their main branch on its smoothed line. Per stretch, at both
  // ends: x, z; floor; floor's half width; trough depth; trough width; distance along the water's way; then the
  // point of the grid that owns it and the chain it belongs to.
  const S = [];
  // (each point's trough deeper or shallower, wider or narrower than its size alone gives: walls that are not the
  // same all along a valley)
  const NJ = noiseOf(seed + 509);
  const prof = k => {
    const p = segProfile(A[k]), a = NJ.gn(px[k] / 700, pz[k] / 700), b = NJ.gn(px[k] / 700 + 40.3, pz[k] / 700);
    const hd = main[k] < 0 && k !== mouth ? 0.5 : 1;       // (a head: its trough shoaling and narrowing towards it)
    return [p[0] * hd, p[1] * hd * (1 + 0.26 * a + 0.07 * (2 * rand2(k, 1, seed + 13) - 1)), p[2] * (0.4 + 0.6 * hd) * (1 + 0.24 * b + 0.05 * (2 * rand2(k, 2, seed + 13) - 1))];
  };
  const at = (k, d, a) => {           // a point a of the way from k to d, with everything blended
    const pk = prof(k), pd = prof(d);
    return [px[k] + (px[d] - px[k]) * a, pz[k] + (pz[d] - pz[k]) * a, floor[k] + (floor[d] - floor[k]) * a,
      pk[0] + (pd[0] - pk[0]) * a, pk[1] + (pd[1] - pk[1]) * a, pk[2] + (pd[2] - pk[2]) * a, dist[k] + (dist[d] - dist[k]) * a];
  };
  const mid = (a, b) => a.map((v, i) => (v + b[i]) / 2);
  const push = (a, b, k) => S.push(a[0], a[1], b[0], b[1], a[2], b[2], a[3], b[3], a[4], b[4], a[5], b[5], a[6], b[6], k, chain[k]);
  let heads = 0;
  for (let o = 0; o < no; o++) {
    const k = order[o], d = down[k];
    if (!isCh(k) || d < 0) continue;
    const q = at(k, d, 0.25), r = at(k, d, 0.75);
    if (main[k] < 0) {
      // (a valley's head: the trough narrows and shoals as its floor climbs on steeply into the mountainside, a gully
      // up to the ridge rather than a round end)
      const h0 = at(k, d, 0), l = Math.hypot(px[d] - px[k], pz[d] - pz[k]) || 1, ex = HEAD / l;
      const top = [px[k] - (px[d] - px[k]) * ex, pz[k] - (pz[d] - pz[k]) * ex, h0[2] + HEAD * 0.62, 2, h0[4] * 0.45, h0[5] * 0.6, h0[6] + HEAD];
      push(top, h0, k); push(h0, q, k); heads++;
    }
    push(q, r, k);
    const dd = down[d];
    if (dd < 0) push(r, at(d, d, 0), k);
    else if (main[d] === k) push(r, at(d, dd, 0.25), k);
    else push(r, mid(main[d] >= 0 ? at(main[d], d, 0.75) : at(d, d, 0), at(d, dd, 0.25)), k);
  }
  // the home valley itself, from its head to its mouth (its own floor; inside the home map the map's own ground is
  // used, these keep the world round it in keeping with it)
  {
    let last = null;
    const add = cur => { if (last) S.push(last[0], last[1], cur[0], cur[1], last[2], cur[2], last[3], cur[3], last[4], cur[4], last[5], cur[5], last[6], cur[6], mouth, chain[mouth]); last = cur; };
    for (let k = 0; k < HOME_VS.length; k += 6) {
      const s = HOME_VS[k + 2], w = 0.5 * (150 + 60 * smooth(0, HOME_VLEN * 0.5, s)), a = smooth(HOME_VLEN - 900, HOME_VLEN, s);
      const pm = prof(mouth);
      add([HOME + HOME_VS[k], HOME + HOME_VS[k + 1], homeFloorAt(s), w + (pm[0] - w) * a, 170 + (pm[1] - 170) * a, 330 + (pm[2] - 330) * a, dist[mouth] + HOME_VLEN - s]);
    }
    add(at(mouth, mouth, 0));
  }
  // (and per stretch: how fast the floor falls on past its lower end, as the stretch after it in its chain falls, so
  // that where a level floor reaches past the joint it goes on as the next stretch does)
  const NS = S.length / 16, seg = new Float64Array(NS * STRIDE), starts = new Map();
  for (let c = 0; c < NS; c++) { for (let i = 0; i < 16; i++) seg[c * STRIDE + i] = S[c * 16 + i]; starts.set(`${S[c * 16]},${S[c * 16 + 1]},${S[c * 16 + 15]}`, c); }
  const fallOf = c => { const o = c * STRIDE; return Math.min(0.15, Math.max(0, (seg[o + 4] - seg[o + 5]) / (Math.hypot(seg[o + 2] - seg[o], seg[o + 3] - seg[o + 1]) || 1))); };
  // (a tributary's last stretch goes on as the stretch of the valley it joins, the one its end lies on, falls)
  const tails = [];
  for (let c = 0; c < NS; c++) {
    const o = c * STRIDE, nx = starts.get(`${seg[o + 2]},${seg[o + 3]},${seg[o + 15]}`);
    // (and no lower than where that next stretch ends)
    if (nx !== undefined) { seg[o + 16] = fallOf(nx); seg[o + 17] = Math.min(seg[o + 5], seg[nx * STRIDE + 5]); }
    else { seg[o + 16] = 0; seg[o + 17] = seg[o + 5]; tails.push(c); }   // (none: a lake's bottom)
  }
  for (const c of tails) {
    const o = c * STRIDE, x = seg[o + 2], z = seg[o + 3];
    for (let c2 = 0; c2 < NS; c2++) {
      const o2 = c2 * STRIDE;
      if (seg[o2 + 15] !== seg[o + 15] && segDist(x, z, seg[o2], seg[o2 + 1], seg[o2 + 2], seg[o2 + 3]) < 1 && Math.hypot(x - seg[o2 + 2], z - seg[o2 + 3]) > 1) { seg[o + 16] = fallOf(c2); seg[o + 17] = Math.min(seg[o + 5], seg[o2 + 5]); break; }
    }
  }

  // ---- for every square of 384 m, the stretches that can be the lowest anywhere in it: none whose lowest possible
  // side anywhere in the square stands above the highest the lowest can be there (with the relief there at its
  // least and its most)
  const relief = reliefOf(seed);
  const nb = NB, cand = new Array(nb * nb), candLo = new Array(nb * nb);
  // (stretches sorted into squares of 1536 m by their middle, for a quick first look)
  const SB = 1536, ns = Math.ceil(WORLD / SB) + 2, sup = Array.from({ length: ns * ns }, () => []);
  let longest = 0, fLo = Infinity;
  for (let c = 0; c < NS; c++) {
    const o = c * STRIDE, mx = (seg[o] + seg[o + 2]) / 2, mz = (seg[o + 1] + seg[o + 3]) / 2;
    sup[(Math.floor(mz / SB) + 1) * ns + Math.floor(mx / SB) + 1].push(c);
    longest = Math.max(longest, Math.hypot(seg[o + 2] - seg[o], seg[o + 3] - seg[o + 1])); fLo = Math.min(fLo, seg[o + 4], seg[o + 5]);
  }
  const r = BUCKET * Math.SQRT1_2;
  const gather = (cx, cz, R) => {
    const out = [], i0 = Math.max(0, Math.floor((cx - R) / SB) + 1), i1 = Math.min(ns - 1, Math.floor((cx + R) / SB) + 1), j0 = Math.max(0, Math.floor((cz - R) / SB) + 1), j1 = Math.min(ns - 1, Math.floor((cz + R) / SB) + 1);
    for (let jj = j0; jj <= j1; jj++) for (let ii = i0; ii <= i1; ii++) for (const c of sup[jj * ns + ii]) out.push(c);
    return out;
  };
  for (let bj = 0; bj < nb; bj++) for (let bi = 0; bi < nb; bi++) {
    const cx = (bi - 1 + 0.5) * BUCKET, cz = (bj - 1 + 0.5) * BUCKET;
    let aLo = Infinity, aHi = 0;
    for (let q = 0; q < 25; q++) { const a = relief(cx + ((q % 5) / 4 - 0.5) * BUCKET, cz + (Math.floor(q / 5) / 4 - 0.5) * BUCKET)[0]; aLo = Math.min(aLo, a); aHi = Math.max(aHi, a); }
    aLo *= 0.97; aHi *= 1.03;
    // the highest the lowest can be anywhere in the square (from the stretches near by)
    let ub = Infinity;
    for (const c of gather(cx, cz, SB)) ub = Math.min(ub, envHi(seg, c, segDist(cx, cz, seg[c * STRIDE], seg[c * STRIDE + 1], seg[c * STRIDE + 2], seg[c * STRIDE + 3]) + r, aHi));
    // (no stretch further than this can come under it)
    const reach = r + 450 + (ub - fLo) / (SLOPE * aLo) + longest / 2;
    const list = [];
    for (const c of gather(cx, cz, reach)) {
      const o = c * STRIDE, d = segDist(cx, cz, seg[o], seg[o + 1], seg[o + 2], seg[o + 3]), lb = envLo(seg, c, Math.max(0, d - r), aLo);
      if (lb <= ub + 5 * TAU) list.push([lb, c]);
    }
    // (lowest bound first: a look-up can stop at the first whose bound is above the lowest found so far)
    list.sort((a, b) => a[0] - b[0]);
    cand[bj * nb + bi] = Int32Array.from(list, a => a[1]); candLo[bj * nb + bi] = Float32Array.from(list, a => a[0]);
  }
  let cmax = 0, csum = 0; for (const l of cand) { cmax = Math.max(cmax, l.length); csum += l.length; }
  const stats = { ms: performance.now() - t0, stretches: NS, heads, channelPoints: 0, candMean: csum / cand.length, candMax: cmax };
  for (let k = 0; k < N; k++) if (isCh(k)) stats.channelPoints++;
  return { seg, NS, cand, candLo, px, pz, A, down, floor, dist, basin, lakeNode, order, no, main, mouth, stats, isCh, relief };
}
// the highest and the lowest a stretch's valley side can be at a distance from its line (for the bounds)
function envHi(seg, c, d, amp) {
  const o = c * STRIDE, f = Math.max(seg[o + 4], seg[o + 5]), w = Math.min(seg[o + 6], seg[o + 7]);
  return f + amp * side(Math.max(0, d - w), Math.max(seg[o + 8], seg[o + 9]), Math.min(seg[o + 10], seg[o + 11]));
}
function envLo(seg, c, d, amp) {
  const o = c * STRIDE, w = Math.max(seg[o + 6], seg[o + 7]), f = Math.min(seg[o + 4], seg[o + 5] - Math.min(seg[o + 5] - seg[o + 17], seg[o + 16] * w) - 0.5, seg[o + 5] - 3);
  return f + amp * side(Math.max(0, d - w), Math.min(seg[o + 8], seg[o + 9]), Math.max(seg[o + 10], seg[o + 11]));
}

// A valley's side: u metres out from the edge of its floor, a trough `depth` deep over about `width` metres (a U:
// level at the floor, steepest part way up, easing off), then the open mountainside at SLOPE (rise over run).
// (It rises with u and with depth, and falls as width grows: the bounds above rely on that.)
export function side(u, depth, width) {
  let a = u / (1.8 * width); a = a > 1 ? 1 : a;
  let b = u / (1.5 * width); b = b > 1 ? 1 : b;
  return depth * a * a * (3 - 2 * a) + SLOPE * u * b * b * (3 - 2 * b);
}

// The lowest of the valley sides at a spot, the sides made `amp` times as high: fills out[0..] with the ground (m),
// and, blended over the (at most two) valleys it softly falls to: the floor of the valley, how far out from that
// floor's edge (m), how far along the water's way (of the one it falls to most); then, of the one it falls to most:
// the point of the grid that owns that stretch, how far from the stretch's line (m); the surface a glacier filling
// the valleys would have there (its top level across the floor at the floor's level on the line abreast of the spot
// plus its thickness, curving down to the valley's sides; the highest of the valleys near by); blended: the floor's
// half width; blended, extra(along, u, chain) for each valley it falls to (something that belongs to each
// valley; chain: which valley); and last (out[9]) how far above the lowest the next valley's side stands (a ridge: near 0).
// The lowest is taken softly only between two chains of stretches (one chain is one valley: taking two stretches of
// it softly would dimple it at every joint). On a valley's level floor a spot lies as low as the floor anywhere
// within the floor's half width of it (so its height does not depend on where one stretch ends and the next begins;
// the floor is carried on past the stretch's end for that, by up to 3 m). Past either end of a stretch how far along goes on
// round the end (by the angle round it, less the further round), so that what is laid out along the valley's sides,
// such as couloirs, runs down into the valley round its head and fans out on the spur outside a bend, not in rings
// round them; two stretches that meet at a bend agree half way round it.
const E = new Float64Array(4096), F = new Float64Array(4096), U = new Float64Array(4096), DD = new Float64Array(4096), WW = new Float64Array(4096), T0 = new Float64Array(4096), LAT = new Float64Array(4096), LEN = new Float64Array(4096);
const ROUND = 250;                      // round a stretch's end, how far along a turn counts for (m per radian)
// how far along the q-th stretch looked at in lowest() the spot is (worked out only for those that need it)
function along(seg, list, q) {
  const o = list[q] * STRIDE, t0 = T0[q];
  if (t0 >= 0 && t0 <= 1) return seg[o + 12] + (seg[o + 13] - seg[o + 12]) * t0;
  const len = Math.sqrt(LEN[q]);
  return seg[o + (t0 < 0 ? 12 : 13)] - ROUND * Math.atan2((t0 < 0 ? -t0 : t0 - 1) * len, Math.abs(LAT[q]) / len);
}
export function lowest(net, x, z, amp, out, extra = null) {
  const bi = Math.min(NB - 1, Math.max(0, Math.floor(x / BUCKET) + 1)), bj = Math.min(NB - 1, Math.max(0, Math.floor(z / BUCKET) + 1));
  const list = net.cand[bj * NB + bi], lo = net.candLo[bj * NB + bi], seg = net.seg;
  let best = Infinity, bq = 0, nq = list.length;
  for (let q = 0; q < nq; q++) {
    if (lo[q] > best + 5 * TAU) { nq = q; break; }
    const o = list[q] * STRIDE;
    const ax = seg[o], az = seg[o + 1], ux = seg[o + 2] - ax, uz = seg[o + 3] - az, l2 = ux * ux + uz * uz || 1;
    const rx = x - ax, rz = z - az;
    const t0 = (rx * ux + rz * uz) / l2, t = t0 < 0 ? 0 : t0 > 1 ? 1 : t0;
    const ex = rx - ux * t, ez = rz - uz * t, d = Math.sqrt(ex * ex + ez * ez);
    const fa = seg[o + 4], fb = seg[o + 5], w = seg[o + 6] + (seg[o + 7] - seg[o + 6]) * t;
    const u = d > w ? d - w : 0;
    let tf = t;
    if (d < w) { const sh = Math.min(w, Math.sqrt(w * w - d * d)) / Math.sqrt(l2); tf = fb < fa ? t + sh : t - sh; }
    let f = tf > 1 ? Math.max(seg[o + 17], fb - seg[o + 16] * (tf - 1) * Math.sqrt(l2)) : fa + (fb - fa) * tf;
    if (f < (fa < fb ? fa : fb) - 3 && tf <= 1) f = (fa < fb ? fa : fb) - 3;
    const e = f + amp * side(u, seg[o + 8] + (seg[o + 9] - seg[o + 8]) * t, seg[o + 10] + (seg[o + 11] - seg[o + 10]) * t);
    E[q] = e; F[q] = f; U[q] = u; DD[q] = d; WW[q] = w; T0[q] = t0; LAT[q] = rx * uz - rz * ux; LEN[q] = l2;
    if (e < best) { best = e; bq = q; }
  }
  // the lowest of any other chain
  const ob = list[bq] * STRIDE, bch = seg[ob + 15];
  let e2 = Infinity, q2 = -1;
  for (let q = 0; q < nq; q++) {
    if (E[q] >= e2 || E[q] > best + 5 * TAU || seg[list[q] * STRIDE + 15] === bch) continue;
    e2 = E[q]; q2 = q;
  }
  let e = best, w1 = 1, w2 = 0;
  // (softly where the two meet up a mountainside, rounding the ridge; all but sharply down on a valley's floor, where
  // a tributary's floor lies level with the valley's it joins and taking them softly would sink a dimple there)
  if (q2 >= 0) {
    const fl = F[bq] < F[q2] ? F[bq] : F[q2], tau = TAU * (0.06 + 0.94 * smooth(4, 45, best - fl));
    const k = Math.exp((best - e2) / tau); e = best - tau * Math.log(1 + k); w2 = k / (1 + k); w1 = 1 - w2;
  }
  const j = q2 >= 0 ? q2 : bq;
  out[0] = e; out[1] = w1 * F[bq] + w2 * F[j]; out[2] = w1 * U[bq] + w2 * U[j]; out[3] = along(seg, list, bq);
  out[4] = seg[ob + 14]; out[5] = DD[bq]; out[7] = w1 * WW[bq] + w2 * WW[j];
  // (how far the side of the next valley over stands above this one's here: small along a ridge where two meet)
  out[9] = q2 >= 0 ? e2 - best : 1e4;
  // (a valley whose sides stand well above the lowest counts for less, and for nothing (its glacier under the ground)
  // well before it might drop out of those looked at)
  let gl = -Infinity;
  for (let q = 0; q < nq; q++) {
    const over = E[q] - best; if (over >= 5 * TAU) continue;
    // (past the stretch's lower end its level goes on falling, so that it does not stand as a dome round the joint)
    const o = list[q] * STRIDE, fa = seg[o + 4], fb = seg[o + 5], t0 = T0[q], g = U[q] / 110, th = 9 + 0.26 * WW[q];
    const lv = t0 > 1 ? Math.max(seg[o + 17], fb - seg[o + 16] * (t0 - 1) * Math.sqrt(LEN[q])) : fa + (fb - fa) * (t0 < 0 ? 0 : t0);
    const v = lv + (th < 45 ? th : 45) * (1 - g * g) - 4.2 * (over > 15 ? over - 15 : 0);
    if (v > gl) gl = v;
  }
  out[6] = gl;
  // (the extra blended over all that come near the lowest: stretches of one chain tie round its joints)
  if (extra) {
    let sw = 0, sx = 0;
    for (let q = 0; q < nq; q++) { if (E[q] > best + 6 * TAU_X) continue; const wt = Math.exp((best - E[q]) / TAU_X); sw += wt; sx += wt * extra(along(seg, list, q), U[q], seg[list[q] * STRIDE + 15]); }
    out[8] = sx / sw;
  } else out[8] = 0;
  return out;
}

class MinHeap {
  constructor() { this.k = new Int32Array(1024); this.v = new Float64Array(1024); this.size = 0; }
  push(v, k) {
    if (this.size === this.k.length) { const a = new Int32Array(this.size * 2); a.set(this.k); this.k = a; const b = new Float64Array(this.size * 2); b.set(this.v); this.v = b; }
    const K = this.k, V = this.v; let c = this.size++;
    while (c > 0) { const p = (c - 1) >> 1; if (V[p] <= v) break; K[c] = K[p]; V[c] = V[p]; c = p; }
    K[c] = k; V[c] = v;
  }
  pop() {
    const K = this.k, V = this.v, top = K[0], ek = K[--this.size], ev = V[this.size];
    let c = 0;
    for (;;) { const l = 2 * c + 1, r = l + 1; let s = -1, sv = ev; if (l < this.size && V[l] < sv) { s = l; sv = V[l]; } if (r < this.size && V[r] < sv) s = r; if (s < 0) break; K[c] = K[s]; V[c] = V[s]; c = s; }
    K[c] = ek; V[c] = ev;
    return top;
  }
}
