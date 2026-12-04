// Smooth shores (ground-grass port 4): the terrain shader's shoreLevel and its vertex/fragment combination, ported to
// JS, with the water's edge pushed through real triangles of 0.5, 1, 2 and 4 m over the window's 3 m cells.
// Cases: round ponds with the prairie's pond profile (prairie-world.js, pondApply) at r = 22, 40 and 58 m, and straight
// banks at 20 and 37 degrees to the grid at slopes 0.03, 0.1 and 0.2. The edge is where the drawn depth falls to 2 mm
// (water is drawn where smoothstep(0.002, 0.025, depth): its outermost trace). It is measured along rays across the shore against two
// truths: where the drawn ground (the triangles) meets the pond's level, and where the cells' bilinear ground does.
// Also: a sheet sloping a few cm per cell, and a dry cell below the level, fall back to the plain bilinear depth.
// node tools/tests/shore.test.mjs
const C = 3;                                   // the window's cell (m)
const N = 120;                                 // cells per side of the test patch
const f16 = (() => { const f = new Float32Array(1), u = new Uint32Array(f.buffer);
  return x => { // round to the nearest half float (normal range is all we need here)
    if (x === 0) return 0; f[0] = x; const e = ((u[0] >>> 23) & 255) - 127; const step = Math.pow(2, e - 10); return Math.round(x / step) * step; }; })();
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const smooth = sstep;

function makeField(hAt, L) {
  const H = new Float32Array(N * N), D = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const h = hAt((i + 0.5) * C, (j + 0.5) * C); H[j * N + i] = h; D[j * N + i] = h < L ? f16(L - h) : 0;
  }
  return { H, D, V: new Float32Array(N * N) };          // V: the water's speed in each cell (m/s)
}
const cl = i => Math.min(N - 1, Math.max(0, i));
function bil(T, x, z) {
  const fx = x / C - 0.5, fz = z / C - 0.5, ix = Math.floor(fx), iz = Math.floor(fz), u = fx - ix, v = fz - iz;
  const a = T[cl(iz) * N + cl(ix)], b = T[cl(iz) * N + cl(ix + 1)], c = T[cl(iz + 1) * N + cl(ix)], d = T[cl(iz + 1) * N + cl(ix + 1)];
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}
// shoreLevel, as in painted.js: x the level times y, y how sure, z how much of it to use
function shoreLevel(F, x, z) {
  const fx = Math.floor(x / C - 0.5), fz = Math.floor(z / C - 0.5);
  const i0 = [cl(fx), cl(fz)], i1 = [cl(fx + 1), cl(fz + 1)];
  const cells = [[i0[0], i0[1]], [i1[0], i0[1]], [i0[0], i1[1]], [i1[0], i1[1]]];
  const d = cells.map(([i, j]) => F.D[j * N + i]);
  if (d.every(v => v === 0)) return [0, 0, 1];
  const hc = cells.map(([i, j]) => F.H[j * N + i]);
  const say = d.map(v => sstep(0, 0.004, v));
  const ssum = say.reduce((s, v) => s + v, 0);
  const L = hc.reduce((s, h, k) => s + (h + d[k]) * say[k], 0) / Math.max(ssum, 1e-6);
  const off = hc.map((h, k) => Math.abs(h + d[k] - L) * say[k]);
  // running water keeps the cells' depth: the speed of the deepest of the four cells
  const ib = d.indexOf(Math.max(...d)), [bi, bj] = cells[ib];
  const flow = 1 - sstep(0.05, 0.2, F.V[bj * N + bi]);
  const y = (1 - sstep(0.02, 0.04, Math.max(...off))) * flow;
  return [L * y, y, y];
}
// what a vertex hands on: its ground, the depth it draws and the shore interpolant (lw = 1: a 0.5-2 m piece)
function vertex(F, x, z, on) {
  const h = bil(F.H, x, z); let depth = bil(F.D, x, z); let shore = [0, 0, 0];
  if (on) {
    const sl = shoreLevel(F, x, z);
    const own = sl[1] > 1e-4 ? Math.min(Math.max(sl[0] / Math.max(sl[1], 1e-4) - h, 0), depth) : 0;
    shore = [sl[0], sl[1], sl[2]];
    depth = depth * (1 - shore[2]) + own * shore[2];
  }
  return { h, depth, shore };
}
// the depth a pixel at (x, z) draws on pieces of size s (each square split along its rising diagonal)
function pixel(F, x, z, s, on, cache) {
  const gx = Math.floor(x / s), gz = Math.floor(z / s), u = x / s - gx, v = z / s - gz;
  const V = (a, b) => { const k = a + ',' + b; let r = cache.get(k); if (!r) { r = vertex(F, a * s, b * s, on); cache.set(k, r); } return r; };
  // triangle (0,0),(1,0),(1,1) when u >= v, else (0,0),(1,1),(0,1)
  const A = V(gx, gz), B = u >= v ? V(gx + 1, gz) : V(gx + 1, gz + 1), Cc = u >= v ? V(gx + 1, gz + 1) : V(gx, gz + 1);
  const w = u >= v ? [1 - u, u - v, v] : [1 - v, u, v - u];
  const lerp = f => w[0] * f(A) + w[1] * f(B) + w[2] * f(Cc);
  const ground = lerp(r => r.h), Vw = bil(F.D, x, z);
  if (!on) return { depth: Vw, ground };
  const sx = lerp(r => r.shore[0]), sy = lerp(r => r.shore[1]), sz = lerp(r => r.shore[2]);
  let depth = Vw;
  const wS = sz * (1 - sstep(0.05, 0.2, bil(F.V, x, z)));
  if (wS > 0) { const lvl = sy > 1e-4 ? Math.min(Math.max(sx / Math.max(sy, 1e-4) - ground, 0), Vw) : Vw; depth = Vw * (1 - wS) + lvl * wS; }
  return { depth, ground };
}
// along a ray from (x0, z0) in direction (dx, dz), from deep water out: where the drawn depth falls under 1 cm, where
// the drawn ground rises to the level and where the bilinear ground does
function edgeOnRay(F, L, x0, z0, dx, dz, len, s, on, cache) {
  let edge = NaN, drawn = NaN, bilin = NaN;
  for (let t = 0; t <= len; t += 0.01) {
    const x = x0 + dx * t, z = z0 + dz * t, p = pixel(F, x, z, s, on, cache);
    if (isNaN(edge) && p.depth <= 0.002) edge = t;
    if (isNaN(drawn) && p.ground >= L) drawn = t;
    if (isNaN(bilin) && bil(F.H, x, z) >= L) bilin = t;
    if (!isNaN(edge) && !isNaN(drawn) && !isNaN(bilin)) break;
  }
  return { edge, drawn, bilin };
}
const stats = a => { const m = a.reduce((s, v) => s + v, 0) / a.length; return { mean: +m.toFixed(3), maxAbs: +Math.max(...a.map(Math.abs)).toFixed(3), p2p: +(Math.max(...a) - Math.min(...a)).toFixed(3) }; };
const fails = [], rows = [];
function check(name, F, L, rays, sizes) {
  for (const s of sizes) for (const on of [false, true]) {
    const cache = new Map(), eD = [], eB = [];
    for (const r of rays) { const e = edgeOnRay(F, L, ...r, s, on, cache); eD.push(e.edge - e.drawn); eB.push(e.edge - e.bilin); }
    const sd = stats(eD), sb = stats(eB);
    rows.push(`${name.padEnd(22)} ${String(s).padStart(3)} m ${on ? 'new' : 'old'}   vs drawn ground ${JSON.stringify(sd)}   vs bilinear ground ${JSON.stringify(sb)}`);
    if (on && sd.maxAbs > 0.2) fails.push(`${name} ${s} m: edge ${sd.maxAbs} m from the drawn ground's shore`);
    if (on && s <= 2 && sb.maxAbs > 0.2) fails.push(`${name} ${s} m: edge ${sb.maxAbs} m from the bilinear ground's shore`);
  }
}
const SIZES = [0.5, 1, 2, 4];
// ---- round ponds, the prairie's profile (pondApply, without its wobble): land 1.6 m over the level round it
for (const r of [22, 40, 58]) {
  const L = 100, cx = 180.37, cz = 179.81, h0 = L + 1.6;
  const hAt = (x, z) => { const d = Math.hypot(x - cx, z - cz); let h = h0; if (d < r * 2.4) { const lvl = smooth(r * 2.4, r * 1.15, d); h = h * (1 - lvl) + (L + 0.5) * lvl; h -= smooth(r * 1.05, r * 0.2, d) * 3.4; } return h; };
  const F = makeField(hAt, L);
  const rays = []; for (let k = 0; k < 90; k++) { const a = k / 90 * 2 * Math.PI + 0.013; rays.push([cx + Math.cos(a) * r * 0.5, cz + Math.sin(a) * r * 0.5, Math.cos(a), Math.sin(a), r * 0.9]); }
  check(`pond r ${r}`, F, L, rays, SIZES);
}
// ---- straight banks
for (const deg of [20, 37]) for (const sl of [0.03, 0.1, 0.2]) {
  const L = 50, a = deg * Math.PI / 180, nx = Math.cos(a), nz = Math.sin(a), c0 = 180;
  const hAt = (x, z) => L + sl * (x * nx + z * nz - c0);
  const F = makeField(hAt, L);
  const reach = Math.max(Math.min(0.6 / sl, 25), 6);
  const rays = []; for (let k = 0; k < 90; k++) { const t = (k - 45) * 0.73; const px = c0 * nx - nz * t, pz = c0 * nz + nx * t; rays.push([px - nx * reach, pz - nz * reach, nx, nz, 2 * reach]); }
  check(`bank ${deg} deg, ${sl}`, F, L, rays, SIZES);
}
// ---- falls back to the plain bilinear depth
{
  // a sheet of water running down a slope of g per cell (its surface slopes the same), and a dry cell below the level
  const sheet = g => { const F = makeField((x, z) => 10 - g * x / C, -1e9); for (let k = 0; k < N * N; k++) { F.D[k] = 0.3; } return F; };
  for (const g of [0.02, 0.04, 0.08]) {
    const F = sheet(g); const y = shoreLevel(F, 100.2, 100.9)[1];
    let worst = 0; const cache = new Map();
    for (let k = 0; k < 400; k++) { const x = 90 + (k % 20) * 0.37, z = 90 + Math.floor(k / 20) * 0.41; worst = Math.max(worst, Math.abs(pixel(F, x, z, 1, true, cache).depth - bil(F.D, x, z))); }
    rows.push(`sheet sloping ${g} m per cell: how sure y = ${y.toFixed(3)}, drawn depth differs from bilinear by at most ${(worst * 100).toFixed(2)} cm`);
    if (g >= 0.08 && y > 1e-6) fails.push(`a sheet sloping ${g} m per cell should give plain bilinear (y ${y})`);
    if (worst > 0.015) fails.push(`a sheet sloping ${g} m per cell draws ${worst.toFixed(3)} m off the bilinear depth`);
  }
  // dry hollows below a pond's level that the water has not reached (the map fills a pond only out to 1.3 r): no water
  // may be drawn where the cells hold none, nor deeper than they hold anywhere
  {
    const L = 20, cx = 180.4, cz = 179.6, r = 30;
    const F = makeField((x, z) => { const d = Math.hypot(x - cx, z - cz); return L - 2 + 3 * sstep(r * 0.5, r * 1.5, d); }, L);       // (below the level out to about 1.2 r)
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) if (Math.hypot((i + 0.5) * C - cx, (j + 0.5) * C - cz) > r) F.D[j * N + i] = 0;
    let worst = 0, wetInHollow = 0; const cache = new Map();
    for (let k = 0; k < 40000; k++) { const a = k * 2.399963, d = r * 0.9 + (k % 200) / 200 * r * 1.2, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
      const p = pixel(F, x, z, 1, true, cache), b = bil(F.D, x, z); worst = Math.max(worst, p.depth - b); if (b === 0 && p.depth > 0.002) wetInHollow++; }
    rows.push(`dry hollows below the level beyond a pond: drawn deeper than the cells by at most ${(worst * 100).toFixed(3)} cm; water where the cells hold none: ${wetInHollow} of 40000 points`);
    if (worst > 1e-6 || wetInHollow) fails.push('water drawn in a dry hollow below the level');
  }
  // bone dry all round: z = 1, no level
  const Fd = makeField(() => 5, 0); const s0 = shoreLevel(Fd, 50, 50);
  if (s0[0] !== 0 || s0[1] !== 0 || s0[2] !== 1) fails.push('bone-dry corners should give (0, 0, 1)');
}
// ---- a running creek one cell wide (banks 0.3 m above its bed, water 0.15 m deep, flowing 0.6 m/s): drawn as the
// cells draw it (the bilinear depth), its full width, not a thread along the cell's axis
{
  const Lc = 30, F = makeField((x, z) => Math.abs(Math.floor(x / C) - 60) === 0 ? Lc - 0.15 : Lc + 0.15, Lc);
  for (let j = 0; j < N; j++) { F.V[j * N + 60] = 0.6; }
  for (const s of SIZES) {
    const cache = new Map(); let worst = 0, wOld = 0, wNew = 0;
    for (let k = 0; k < 2000; k++) { const x = 174 + (k % 100) * 0.12, z = 150 + Math.floor(k / 100) * 0.53;
      const p = pixel(F, x, z, s, true, cache), b = bil(F.D, x, z); worst = Math.max(worst, Math.abs(p.depth - b)); if (b > 0.002) wOld++; if (p.depth > 0.002) wNew++; }
    rows.push(`running creek one cell wide, ${s} m pieces: drawn width ${(wNew / 20 * 0.12).toFixed(2)} m (cells: ${(wOld / 20 * 0.12).toFixed(2)} m), depth off the cells' by at most ${(worst * 100).toFixed(2)} cm`);
    if (worst > 1e-6) fails.push(`a running creek on ${s} m pieces is not drawn as the cells draw it`);
  }
  // the same creek still (no flow): level in its block, so drawn to where the level meets the banks (narrower)
  F.V.fill(0); const cache = new Map(); let wNew = 0;
  for (let k = 0; k < 100; k++) { const x = 174 + k * 0.12; if (pixel(F, x, 160.3, 1, true, cache).depth > 0.002) wNew++; }
  rows.push(`the same creek still: drawn ${(wNew * 0.12).toFixed(2)} m wide (a still pool meets its banks)`);
}
console.log(rows.join('\n'));
console.log(fails.length ? 'FAIL\n' + fails.join('\n') : 'ALL PASS');
process.exit(fails.length ? 1 : 0);
