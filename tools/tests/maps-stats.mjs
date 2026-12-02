// The maps measured against the simulation's own rules, in plain node (no browser): each place is built as the game
// builds it (1024 x 1024 cells of 3 m, seed 7), timed, and checked for what would start to move by itself the moment
// it opens, whether its water can run where it should, and how much its wind would lift.
//   - loose sand or snow standing steeper than the simulation lets it (it slumps or sets off an avalanche at once)
//   - lone towers: cells more than 1.5 m above all four neighbours (ground + sand + snow)
//   - a steady wind worked out as the simulation's wind stage does (faster up a windward face, slack in the lee,
//     slowed by trees), and over the gusts how often it is over what lifts sand (7 m/s), snow (5) or dry grass (6.5)
//   - beds: from every cell of a bed a way down that always falls to where the water leaves; closed hollows on it
//   - ponds: the level their rim holds water to (by filling the map from its edges) against the level they keep
//   - springs: cubic metres a second (the rate is metres of depth a second at the middle, falling off to the radius)
// Ends by listing what a map should not have (loose stuff steeper than it stands, towers, a bed without a way down,
// a pond whose rim does not hold its level, a spring that freezes) and fails if any is found.
// Run: node tools/tests/maps-stats.mjs [desert] [snow] [prairie] [--from <folder with src/world>]  (all three if none)
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const args = process.argv.slice(2);
const fi = args.indexOf('--from');
const root = fi >= 0 ? path.resolve(args[fi + 1]) : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const ids = args.filter((a, i) => !a.startsWith('--') && (fi < 0 || i !== fi + 1));
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const fails = [];
const want = (what, ok, info = '') => { if (!ok) fails.push(what + (info ? ' (' + info + ')' : '')); };
const pct = (a, b) => (100 * a / Math.max(1, b)).toFixed(1) + '%';
const f1 = v => v.toFixed(1), f2 = v => v.toFixed(2);

// The gusts: 1 + gust * X, X as the wind stage makes it (two layers of value noise); its spread, as 64 even steps.
const GX = (() => {
  let s = 12345; const rnd = () => (s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 4294967296;
  const vn = () => { const a = rnd(), b = rnd(), c = rnd(), d = rnd(); let u = rnd(), v = rnd(); u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v; };
  const x = []; for (let i = 0; i < 200000; i++) x.push(vn() * 1.4 + vn() * 0.6 - 1);
  x.sort((a, b) => a - b); return Array.from({ length: 64 }, (_, q) => x[Math.floor((q + 0.5) / 64 * x.length)]);
})();
// average over the gusts of f(gust factor)
const overGusts = (G, f) => { let s = 0; for (const x of GX) s += f(1 + G * x); return s / GX.length; };

// The steady wind with no gust (as the wind stage would settle to it on its 12 m grid), then the 3 m speed-up and
// shelter the sand stage adds. Returns the wind speed at every cell (m/s): it scales with the gust factor.
function windField(m, meta) {
  const { n, cell, size, ground: g, layers: L, soil: S, ice } = m;
  const H = new Float32Array(n * n); for (let k = 0; k < n * n; k++) H[k] = g[k] + L[k * 4] + L[k * 4 + 1] + (ice ? ice[k] : 0);
  const nw = 256, cw = size / nw;
  const hAt = (x, z) => H[Math.min(n - 1, Math.max(0, Math.floor(z / cell))) * n + Math.min(n - 1, Math.max(0, Math.floor(x / cell)))];
  const base = meta.wind, bl = Math.hypot(...base), bx = base[0] / bl, bz = base[1] / bl;
  const W = new Float32Array(nw * nw * 2), can = new Float32Array(nw * nw);
  for (let j = 0; j < nw; j++) for (let i = 0; i < nw; i++) {
    const x = (i + .5) * cw, z = (j + .5) * cw, h0 = hAt(x, z), up = f => hAt(x - bx * cw * f, z - bz * cw * f);
    const rise = (hAt(x + bx * cw * 1.5, z + bz * cw * 1.5) - up(1.5)) / (3 * cw);
    const shade = Math.max((up(1.5) - h0) / (1.5 * cw), (up(4) - h0) / (4 * cw), (up(9) - h0) / (9 * cw)) - 0.10;
    const f = Math.min(1.7, Math.max(0.45, 1 + 2 * rise)) * (1 - 0.88 * Math.min(1, Math.max(0, shade * 3.5)));
    W[(j * nw + i) * 2] = base[0] * f; W[(j * nw + i) * 2 + 1] = base[1] * f;
    can[j * nw + i] = S[(Math.min(n - 1, Math.floor(z / cell)) * n + Math.min(n - 1, Math.floor(x / cell))) * 4 + 3];
  }
  let V = new Float32Array(W.length), V2 = new Float32Array(W.length);
  for (let k = 0; k < nw * nw; k++) { V[k * 2] = base[0]; V[k * 2 + 1] = base[1]; }
  const rel = 1 - Math.exp(-1 / 75), tr = Math.exp(-0.9 / 30);
  for (let it = 0; it < 450; it++) {
    for (let j = 0; j < nw; j++) for (let i = 0; i < nw; i++) { const c0 = Math.pow(tr, can[j * nw + i]); for (let c = 0; c < 2; c++) {
      const k = (j * nw + i) * 2 + c, a = (j * nw + Math.max(0, i - 1)) * 2 + c, b = (j * nw + Math.min(nw - 1, i + 1)) * 2 + c, d = (Math.max(0, j - 1) * nw + i) * 2 + c, u = (Math.min(nw - 1, j + 1) * nw + i) * 2 + c;
      let v = V[k]; v += (0.25 * (V[a] + V[b] + V[d] + V[u]) - v) * 0.04; v += (W[k] - v) * rel; V2[k] = v * c0; } }
    const t = V; V = V2; V2 = t;
  }
  const U = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = (i + .5) * cell, z = (j + .5) * cell, k = j * n + i;
    const fx = Math.min(nw - 1.001, Math.max(0, x / cw - 0.5)), fz = Math.min(nw - 1.001, Math.max(0, z / cw - 0.5));
    const ii = fx | 0, jj = fz | 0, a = fx - ii, b = fz - jj, w = [0, 0];
    for (let c = 0; c < 2; c++) { const p = V[(jj * nw + ii) * 2 + c], q = V[(jj * nw + ii + 1) * 2 + c], r = V[((jj + 1) * nw + ii) * 2 + c], s = V[((jj + 1) * nw + ii + 1) * 2 + c]; w[c] = p + (q - p) * a + (r - p + (s - r - q + p) * a) * b; }
    const u = Math.hypot(w[0], w[1]), ux = -Math.round(w[0] / u), uz = -Math.round(w[1] / u);
    const at = (di, dj) => H[Math.min(n - 1, Math.max(0, j + dj)) * n + Math.min(n - 1, Math.max(0, i + di))];
    const h0 = H[k], h1 = at(ux, uz), h3 = at(3 * ux, 3 * uz), hd = at(-ux, -uz);
    const rise = (hd - h1) / (2 * cell), shade = Math.max((h1 - h0) / cell, (h3 - h0) / (3 * cell)) - 0.12;
    U[k] = u * Math.min(1.7, Math.max(0.6, 1 + 1.3 * rise)) * (1 - 0.8 * Math.min(1, Math.max(0, shade * 3.5)));
  }
  return U;
}

// Lowest level water at each cell could stand at before it runs off the map (fill from the edges, lowest first).
function fillFromEdges(H, n) {
  const F = new Float32Array(n * n).fill(Infinity), seen = new Uint8Array(n * n);
  const heap = new Heap();
  for (let i = 0; i < n; i++) for (const k of [i, (n - 1) * n + i, i * n, i * n + n - 1]) if (!seen[k]) { seen[k] = 1; F[k] = H[k]; heap.push(H[k], k); }
  while (heap.size) { const k = heap.pop(), v = F[k], i = k % n; for (const q of [i > 0 ? k - 1 : -1, i < n - 1 ? k + 1 : -1, k - n, k + n]) { if (q < 0 || q >= n * n || seen[q]) continue; seen[q] = 1; F[q] = Math.max(H[q], v); heap.push(F[q], q); } }
  return F;
}
class Heap {
  constructor() { this.k = []; this.v = []; this.size = 0; }
  push(v, k) { const K = this.k, V = this.v; let c = this.size++; K[c] = k; V[c] = v; while (c > 0) { const p = (c - 1) >> 1; if (V[p] <= V[c]) break; [K[p], K[c]] = [K[c], K[p]]; [V[p], V[c]] = [V[c], V[p]]; c = p; } }
  pop() { const K = this.k, V = this.v, k = K[0]; this.size--; K[0] = K[this.size]; V[0] = V[this.size]; let c = 0; for (;;) { const l = 2 * c + 1, r = l + 1; let s = c; if (l < this.size && V[l] < V[s]) s = l; if (r < this.size && V[r] < V[s]) s = r; if (s === c) break; [K[s], K[c]] = [K[c], K[s]]; [V[s], V[c]] = [V[c], V[s]]; c = s; } return k; }
}

// A bed: from every cell (bed[k] 1) a way down through the bed that always falls to where the water leaves
// (bed[k] 2)? And the hollows along it, filled from where it leaves (without leaving the bed).
function bedCheck(H0, n, cell, bed, L) {
  const H = H0.slice(); for (let k = 0; k < n * n; k++) if (bed[k] === 2) H[k] += L[k * 4 + 3];       // (where it leaves: a pond counts at its surface)
  const cells = []; for (let k = 0; k < n * n; k++) if (bed[k] === 1) cells.push(k);
  cells.sort((a, b) => H[a] - H[b]);
  const ok = new Uint8Array(n * n); for (let k = 0; k < n * n; k++) if (bed[k] === 2) ok[k] = 1;
  let good = 0;
  for (const k of cells) { const i = k % n; for (const q of [i > 0 ? k - 1 : -1, i < n - 1 ? k + 1 : -1, k - n, k + n]) if (q >= 0 && q < n * n && ok[q] && H[q] < H[k]) { ok[k] = 1; good++; break; } }
  const F = new Float32Array(n * n), seen = new Uint8Array(n * n), heap = new Heap();
  for (let k = 0; k < n * n; k++) if (bed[k] === 2) { seen[k] = 1; F[k] = H[k]; heap.push(H[k], k); }
  while (heap.size) { const k = heap.pop(), i = k % n; for (const q of [i > 0 ? k - 1 : -1, i < n - 1 ? k + 1 : -1, k - n, k + n]) { if (q < 0 || q >= n * n || seen[q] || bed[q] !== 1) continue; seen[q] = 1; F[q] = Math.max(H[q], F[k]); heap.push(F[q], q); } }
  let vol = 0, hollows = 0, cut = 0, stranded = 0; const mark = new Uint8Array(n * n);
  for (const k of cells) { if (!seen[k]) { stranded++; continue; } vol += (F[k] - H[k]) * cell * cell; }
  for (const k of cells) { if (!seen[k] || mark[k] || F[k] - H[k] < 0.01) continue; hollows++; const st = [k]; mark[k] = 1; while (st.length) { const c = st.pop(), i = c % n; for (const q of [i > 0 ? c - 1 : -1, i < n - 1 ? c + 1 : -1, c - n, c + n]) if (q >= 0 && q < n * n && bed[q] === 1 && !mark[q] && F[q] - H[q] >= 0.01) { mark[q] = 1; st.push(q); } } }
  const text = `bed cells ${cells.length}: a falling way down from ${pct(good, cells.length)} (${cells.length - good} without one); closed hollows ${hollows} holding ${vol.toFixed(0)} m3${stranded ? `, ${stranded} cells cut off from the outlet` : ''}`;
  return { text, ok: cells.length > 0 && good === cells.length };
}

function springs(m, meta) {
  const { n, cell, ground } = m, lapse = meta.airTemp / meta.snowLine;
  return m.sources.map(s => {
    let sum = 0; const r = Math.ceil(s.radius / cell) + 1, ci = Math.floor(s.x / cell), cj = Math.floor(s.z / cell);
    for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) { const d = Math.hypot((i + .5) * cell - s.x, (j + .5) * cell - s.z); const x = Math.min(1, Math.max(0, 1 - d / s.radius)); sum += x * x * (3 - 2 * x); }
    const k = Math.min(n - 1, cj) * n + Math.min(n - 1, ci), T = meta.airTemp - lapse * Math.max(0, ground[k]);
    return `(${s.x.toFixed(0)}, ${s.z.toFixed(0)}) ${(s.rate * sum * cell * cell).toFixed(2)} m3/s${s.level ? ` up to ${s.level.toFixed(2)} m` : ''}, ground ${f1(ground[k])} m at ${f1(T)} C`;
  }).join('; ');
}

async function measure(id) {
  const place = await import(path.join(root, 'src/world/places', id + '.js'));
  const { buildView, homeView } = await import(path.join(root, 'src/world/build.js'));
  // (a place that is a world is measured on its home window: its old hand-made map, built as the game builds it,
  // with a margin round it; its other windows and the coarse whole are looked at after)
  const meta = place.meta, hv = homeView(meta), n = hv.n, cell = hv.cell, size = n * cell;
  const t0 = performance.now();
  const out = buildView(place, hv, 7, meta.world ? 64 : 0, false);
  const ms = performance.now() - t0;
  const info = { beds: out.beds };
  const m = { n, cell, size, ...out }, { ground: g, layers: L, soil: S } = m, ice = m.ice || null, N = n * n;
  const lines = [`== ${id}: built in ${ms.toFixed(0)} ms (from ${root})`];
  const say = s => lines.push('  ' + s);
  const H = new Float32Array(N); for (let k = 0; k < N; k++) H[k] = g[k] + L[k * 4] + L[k * 4 + 1] + (ice ? ice[k] : 0);
  const T3 = new Float32Array(N); for (let k = 0; k < N; k++) T3[k] = g[k] + L[k * 4] + L[k * 4 + 1];

  // ---- what slumps at once, and towers
  let sandC = 0, sandSteep = 0, snowC = 0, snowSteep = 0, towers = [];
  for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) {
    const k = j * n + i, nb = [k - 1, k + 1, k - n, k + n];
    const hs = g[k] + L[k * 4];
    if (L[k * 4] > 0.02) { sandC++; const hold = Math.min(S[k * 4 + 2] + 0.5 * smooth(0.2, 0.7, S[k * 4]), 1), tan = 0.66 * (1 + 2.2 * hold);
      if (nb.some(q => hs - (g[q] + L[q * 4]) > tan * cell)) sandSteep++; }
    if (L[k * 4 + 1] > 0.05) { snowC++; if (nb.some(q => T3[k] - T3[q] > 0.84 * cell)) snowSteep++; }
    if (nb.every(q => T3[k] - T3[q] > 1.5)) towers.push(`(${((i + .5) * cell).toFixed(0)}, ${((j + .5) * cell).toFixed(0)}) ${f1(T3[k] - Math.max(...nb.map(q => T3[q])))} m up: ground ${f1(g[k])} sand ${f2(L[k * 4])} snow ${f2(L[k * 4 + 1])}`);
  }
  if (sandC) say(`sand: ${sandC} cells; steeper than it stands (tan 0.66, more where damp or rooted): ${sandSteep}`);
  if (snowC) say(`snow: ${snowC} cells; steeper than it stands (tan 0.84): ${snowSteep}`);
  say(`lone towers (over 1.5 m above all four neighbours): ${towers.length}${towers.length ? ': ' + towers.slice(0, 6).join('; ') : ''}`);
  want(`${id}: no loose sand or snow steeper than it stands`, sandSteep + snowSteep === 0, `${sandSteep} sand, ${snowSteep} snow`);
  want(`${id}: no lone towers`, towers.length === 0, towers.length);
  say(`springs: ${springs(m, meta)}`);
  if (out.damp) {
    let s = 0, w3 = 0, off = 0; for (let k = 0; k < N; k++) { const d = out.damp[k] / 255; s += d; if (d > 0.3) w3++; if (L[k * 4 + 3] <= 0 && Math.abs(S[k * 4 + 2] - d) > 0.01) off++; }
    say(`damp (water table): mean ${f2(s / N)}, ${pct(w3, N)} of cells over 0.3; starting wetness differing from it on dry land: ${off} cells`);
  } else say('damp (water table): none');

  // ---- the wind
  const U = windField(m, meta), G = meta.weather.gust, wl = Math.hypot(...meta.wind);
  say(`wind ${meta.wind.join(', ')} (${f2(wl)} m/s), gust ${G}: on open flat ground it is over 5 m/s ${pct(GX.filter(x => (1 + G * x) * wl > 5).length, GX.length)}, over 7 m/s ${pct(GX.filter(x => (1 + G * x) * wl > 7).length, GX.length)} of the time`);

  // ---- per place
  if (id === 'desert') {
    const STAR = [1960, 1240];
    let c = 0, over = 0, lift = 0, star = 0;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const k = j * n + i, s = L[k * 4]; if (s <= 0.02 || L[k * 4 + 3] > 0.01) continue; c++;
      const dry = 1 - Math.min(S[k * 4 + 2] * 1.15, 0.97), held = 1 - 0.85 * smooth(0.15, 0.6, S[k * 4]), u = U[k];
      const p = overGusts(G, f => f * u > 7 ? 1 : 0), r = overGusts(G, f => { const v = f * u; return v > 7 ? 0.0002 * (v - 7) ** 2 * (1 + 2 * smooth(12, 25, v)) : 0; }) * dry * held * cell * cell * 60;
      over += p; lift += r; if (Math.hypot((i + .5) * cell - STAR[0], (j + .5) * cell - STAR[1]) < 260) star += r;
    }
    say(`sand in the wind: over 7 m/s on ${pct(over, c)} of the sand (time-averaged over the gusts); lifts ${lift.toFixed(0)} m3/min, ${star.toFixed(0)} of it (${pct(star, lift)}) off the star dune`);
    let sum = 0, vol = 0; for (let k = 0; k < N; k++) { vol += L[k * 4] * cell * cell; if (Math.hypot((k % n + .5) * cell - STAR[0], (((k / n) | 0) + .5) * cell - STAR[1]) < 260) sum += L[k * 4] * cell * cell; }
    say(`sand ${vol.toExponential(3)} m3, star dune ${sum.toExponential(2)} m3`);
    // the wadi: its bed from what the place says, or from the gravel painted on it
    let bed = info.beds && info.beds.wadi;
    if (!bed) { bed = new Uint8Array(N); for (let k = 0; k < N; k++) { if (m.paint[k * 4 + 2] >= 64) bed[k] = 2; else if (m.paint[k * 4 + 1] >= 178) bed[k] = 1; } }
    const wb = bedCheck(H, n, cell, bed, L); say('wadi ' + wb.text); want('desert: a falling way down to the playa from all the wadi', wb.ok);
    {
      // the floor along the wadi's line (lowest within 6 m), from the head of the slot canyon at the map's edge
      const W = place.WADI || [[40, 500], [170, 560], [300, 640], [520, 760], [760, 980], [900, 1250], [1010, 1560], [1120, 1800], [1330, 1960], [1600, 2040], [1880, 2160], [2140, 2330], [2330, 2420]];
      const { curve } = await import(path.join(root, 'src/world/line.js')).catch(() => ({}));
      if (curve) {
        const ws = curve(W), hx = ws[3] - ws[0], hz = ws[4] - ws[1], hl = Math.hypot(hx, hz), row = [];
        for (const s of [-36, 0, 100, 200, 300, 400, 500, 1000, 1500, 2000, 2500, 3000]) {
          let x, z; if (s <= 0) { x = ws[0] + hx / hl * s; z = ws[1] + hz / hl * s; } else { let q = 0; while (q + 5 < ws.length && ws[q + 5] < s) q += 3; x = ws[q]; z = ws[q + 1]; }
          let lo = Infinity; for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) { const i = Math.floor(x / cell) + di, j = Math.floor(z / cell) + dj; if (i >= 0 && j >= 0 && i < n && j < n) lo = Math.min(lo, H[j * n + i]); }
          row.push(`${s}: ${f1(lo)}`);
        }
        say('wadi floor (m) at metres along it (below nought: the canyon toward the map edge): ' + row.join(', '));
      }
    }
    const F = fillFromEdges(H, n), pool = m.sources[0], kp = Math.floor(pool.z / cell) * n + Math.floor(pool.x / cell);
    say(`oasis pool: kept at ${f2(pool.level)} m; its rim holds water to ${f2(F[kp])} m`);
    want('desert: the oasis rim holds the pool', F[kp] >= pool.level - 0.01);
  }
  if (id === 'snow') {
    let hi = 0, hiW = 0, depth = 0, exp = 0, expD = 0, shel = 0, shelD = 0, c = 0, over = 0, bare = 0, lift = 0, edge = 0, all = 0;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const k = j * n + i, sn = L[k * 4 + 1];
      if (g[k] > meta.snowLine && !(ice && ice[k] > 0)) { hi++; if (sn > 0.05) hiW++; depth += sn; if (U[k] > 5.5) { exp++; expD += sn; } else if (U[k] < 4) { shel++; shelD += sn; } }
      if (sn > 0.05) all++;
      if (sn <= 0.05) continue; c++;
      const u = U[k]; over += overGusts(G, f => f * u > 5 ? 1 : 0);
      const r = overGusts(G, f => { const v = f * u; return v > 5 ? 0.0003 * (v - 5) ** 2 : 0; }); lift += r * cell * cell * 60; if (sn < r * 300) bare++;
      if (Math.min(size - (i + .5) * cell, size - (j + .5) * cell) < 150) edge += sn * cell * cell;
    }
    say(`snow cover: ${pct(hiW, hi)} of the land above the snow line white (over 5 cm), ${pct(all, N)} of the whole map; mean depth there ${f2(depth / hi)} m; exposed (over 5.5 m/s) ${f2(expD / Math.max(1, exp))} m on ${pct(exp, hi)}, sheltered (under 4 m/s) ${f2(shelD / Math.max(1, shel))} m on ${pct(shel, hi)}`);
    say(`snow in the wind: over 5 m/s on ${pct(over, c)} of the snow (time-averaged over the gusts); lifts ${lift.toExponential(2)} m3/min; bare within 5 minutes ${pct(bare, c)} of snow cells; within 150 m of the east and south edges ${edge.toExponential(2)} m3`);
    if (ice) {
      let lk = [], cr = 0, crMax = 0; const lakeLevel = meta.lakeLevel;
      for (let k = 0; k < N; k++) if (ice[k] > 0) { if (Math.abs(g[k] + ice[k] - lakeLevel) < 0.01) lk.push(ice[k]); else { cr++; crMax = Math.max(crMax, ice[k]); } }
      lk.sort((a, b) => a - b);
      say(`lake ice: ${lk.length} cells, ${f2(lk[0] || 0)} to ${f2(lk[lk.length - 1] || 0)} m thick (median ${f2(lk[lk.length >> 1] || 0)}); other ice (the frozen creek): ${cr} cells, up to ${f2(crMax)} m`);
    }
    const bed = info.beds && info.beds.stream;
    const sb = bed ? bedCheck(H, n, cell, bed, L) : { text: 'bed: none marked', ok: false }; say('stream ' + sb.text);
    want('snow: a falling way down off the map from all the stream', sb.ok);
    const lapse = meta.airTemp / meta.snowLine;
    for (const s of m.sources) { const k = Math.floor(s.z / cell) * n + Math.floor(s.x / cell); want('snow: the spring is above freezing', meta.airTemp - lapse * g[k] > 0, `${f1(g[k])} m`); }
    let wc = 0; for (let k = 0; k < N; k++) if (L[k * 4 + 3] > 0) wc++; say(`water at the start: ${wc} cells`);
  }
  if (id === 'prairie') {
    let lv = 0, lvTall = 0, lift = 0, c = 0, over = 0;
    for (let k = 0; k < N; k++) {
      const v = L[k * 4 + 2]; if (v <= 0) continue; c++; lv += v * cell * cell; if (m.tall && m.tall[k] >= 153) lvTall += v * cell * cell;
      if (S[k * 4 + 2] >= 0.6) continue;
      const u = U[k]; over += overGusts(G, f => f * u > 6.5 ? 1 : 0);
      lift += Math.min(v, 60 * overGusts(G, f => 0.0015 * Math.max(0, f * u - 6.5))) * cell * cell;
    }
    say(`litter (dry grass on the ground): ${lv.toFixed(0)} m3 on ${c} cells, ${lvTall.toFixed(0)} m3 of it under tall grass; over 6.5 m/s on ${pct(over, c)} of it (time-averaged); lifted in the first minute ${lift.toFixed(0)} m3`);
    const F = fillFromEdges(H, n);
    say('ponds: ' + m.sources.filter(s => s.level).map(s => { const k = Math.floor(s.z / cell) * n + Math.floor(s.x / cell); want(`prairie: the pond at ${s.x}, ${s.z} holds its level`, F[k] >= s.level - 0.01, `${f2(F[k])} < ${f2(s.level)}`); return `(${s.x}, ${s.z}) kept at ${f2(s.level)}, rim holds to ${f2(F[k])}`; }).join('; '));
    const bed = info.beds && info.beds.creek;
    const cb = bed ? bedCheck(H, n, cell, bed, L) : { text: 'bed: none marked', ok: false }; say('creek ' + cb.text);
    want('prairie: a falling way down from all the creek (to the pond below the start, or off the map)', cb.ok);
    if (bed && m.bloomKind) { let gi = 0; for (let k = 0; k < N; k++) if (bed[k] === 1 && m.bloomKind[k] > 0) gi++; say(`creek cells among giant flowers: ${gi}`); }
  }
  // ---- a place that is a world: windows elsewhere in it, and the whole of it at a coarse grain
  if (meta.world) {
    const { view, WORLD } = await import(path.join(root, 'src/world/region.js'));
    const spots = [[-1, 0], [1, 1], [0, -2], [2, -1], [-3, 2], [3, -3]];
    for (const [a, b] of spots) {
      const x0 = hv.x0 + a * size, z0 = hv.z0 + b * size;
      if (x0 < 0 || z0 < 0 || x0 + size > WORLD || z0 + size > WORLD) continue;
      const t1 = performance.now(), w = buildView(place, view(x0, z0, n, cell), 7, 64, false), ms1 = performance.now() - t1;
      const g2 = w.ground, L2 = w.layers, S2 = w.soil, ice2 = w.ice || null;
      const T = k => g2[k] + L2[k * 4] + L2[k * 4 + 1] + (ice2 ? ice2[k] : 0);
      let bad = 0, steep = 0, tw = 0, lo = Infinity, hi = -Infinity, wet = 0, plants = 0;
      for (let k = 0; k < N; k++) { const t = T(k); if (!Number.isFinite(t) || !Number.isFinite(L2[k * 4 + 3])) bad++; else { lo = Math.min(lo, t); hi = Math.max(hi, t); } if (L2[k * 4 + 3] > 0.01) wet++; }
      for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) {
        const k = j * n + i, nb = [k - 1, k + 1, k - n, k + n];
        if (L2[k * 4] > 0.02) { const hold = Math.min(S2[k * 4 + 2] + 0.5 * smooth(0.2, 0.7, S2[k * 4]), 1), tan = 0.66 * (1 + 2.2 * hold), hs = g2[k] + L2[k * 4];
          if (nb.some(q => hs - (g2[q] + L2[q * 4]) > tan * cell)) steep++; }
        if (L2[k * 4 + 1] > 0.05 && nb.some(q => (g2[k] + L2[k * 4] + L2[k * 4 + 1]) - (g2[q] + L2[q * 4] + L2[q * 4 + 1]) > 0.84 * cell)) steep++;
        if (nb.every(q => T(k) - T(q) > 1.5)) tw++;
      }
      if (w.plants) plants = w.plants.data.length / 4;
      say(`window at ${x0}, ${z0}: built in ${ms1.toFixed(0)} ms; heights ${f1(lo)} to ${f1(hi)} m; water on ${pct(wet, N)}; plants ${plants}; springs ${(w.sources || []).length}; loose stuff too steep ${steep}; towers ${tw}; not numbers ${bad}`);
      want(`${id}: window at ${x0}, ${z0} has only numbers`, bad === 0, bad);
      want(`${id}: window at ${x0}, ${z0} has no loose stuff steeper than it stands`, steep === 0, steep);
      want(`${id}: window at ${x0}, ${z0} has no lone towers`, tw === 0, tw);
      want(`${id}: window at ${x0}, ${z0} builds in under 6 s`, ms1 < 6000, ms1.toFixed(0));
    }
    // seams: two windows that overlap (as the game's window does after a move) must agree where they do
    {
      const { STEP } = await import(path.join(root, 'src/world/region.js'));
      const A = buildView(place, view(hv.x0 + STEP, hv.z0, n, cell), 7, 64, false), B = buildView(place, view(hv.x0 + 2 * STEP, hv.z0 + STEP, n, cell), 7, 64, false);
      const di = STEP / cell, dj = STEP / cell;
      const top = (w, k) => w.ground[k] + w.layers[k * 4] + w.layers[k * 4 + 1] + (w.ice ? w.ice[k] : 0);
      let most = 0, over = 0, wat = 0, cnt = 0;
      for (let j = dj; j < n; j++) for (let i = di; i < n; i++) {
        const ka = j * n + i, kb = (j - dj) * n + (i - di), d = Math.abs(top(A, ka) - top(B, kb));
        cnt++; if (d > most) most = d; if (d > 0.05) over++;
        if (Math.abs(A.layers[ka * 4 + 3] - B.layers[kb * 4 + 3]) > 0.05) wat++;
      }
      say(`seams: two windows a step apart agree on ${cnt} cells: height differs by up to ${f2(most)} m, by over 5 cm on ${pct(over, cnt)}; water by over 5 cm on ${pct(wat, cnt)}`);
      want(`${id}: windows agree where they overlap (height within 0.3 m)`, most < 0.3, f2(most));
      want(`${id}: windows agree where they overlap (over 5 cm on under 0.2 % of cells)`, over / cnt < 0.002, pct(over, cnt));
      want(`${id}: windows agree where they overlap (water)`, wat / cnt < 0.002, pct(wat, cnt));
    }
    const t2 = performance.now(), cw = buildView(place, view(0, 0, 1024, WORLD / 1024), 7, 0, true), ms2 = performance.now() - t2;
    let bad = 0, lo = Infinity, hi = -Infinity; for (let k = 0; k < 1024 * 1024; k++) { const t = cw.ground[k] + cw.layers[k * 4] + cw.layers[k * 4 + 1]; if (!Number.isFinite(t)) bad++; else { lo = Math.min(lo, t); hi = Math.max(hi, t); } }
    say(`the whole world, 1024 cells of ${f1(WORLD / 1024)} m: built in ${ms2.toFixed(0)} ms; heights ${f1(lo)} to ${f1(hi)} m; not numbers ${bad}`);
    want(`${id}: the whole world has only numbers`, bad === 0, bad);
    want(`${id}: the whole world builds in under 6 s`, ms2 < 6000, ms2.toFixed(0));
    // the coarse whole must agree with the fine home window it covers (the far land is blended into the window):
    // each 21 m cell against the mean of the 7 x 7 cells of 3 m inside it
    {
      const cc = WORLD / 1024, r = Math.round(cc / cell), top = k => out.ground[k] + out.layers[k * 4] + out.layers[k * 4 + 1] + (out.ice ? out.ice[k] : 0);
      const ctop = k => cw.ground[k] + cw.layers[k * 4] + cw.layers[k * 4 + 1] + (cw.ice ? cw.ice[k] : 0);
      const diffs = []; let wetF = 0, wetC = 0, wetBoth = 0;
      for (let cj = Math.ceil(hv.z0 / cc); (cj + 1) * cc <= hv.z0 + size; cj++) for (let ci = Math.ceil(hv.x0 / cc); (ci + 1) * cc <= hv.x0 + size; ci++) {
        const i0 = Math.round((ci * cc - hv.x0) / cell), j0 = Math.round((cj * cc - hv.z0) / cell);
        let s = 0, w = 0; for (let j = j0; j < j0 + r; j++) for (let i = i0; i < i0 + r; i++) { s += top(j * n + i); w += out.layers[(j * n + i) * 4 + 3]; }
        const kc = cj * 1024 + ci; diffs.push(Math.abs(ctop(kc) - s / (r * r)));
        const fw = w / (r * r) > 0.05, cwt = cw.layers[kc * 4 + 3] > 0.05; if (fw) wetF++; if (cwt) wetC++; if (fw && cwt) wetBoth++;
      }
      diffs.sort((a, b) => a - b);
      const mean = diffs.reduce((a, b) => a + b, 0) / diffs.length, p99 = diffs[Math.floor(diffs.length * 0.99)];
      say(`the whole world over the home window (${diffs.length} cells of ${f1(cc)} m): height differs by ${f2(mean)} m on average, ${f1(p99)} m at the 99th percentile; water on ${wetF} fine / ${wetC} coarse cells, ${wetBoth} both`);
      want(`${id}: the coarse world agrees with the home window (mean)`, mean < 2, f2(mean));
      want(`${id}: the coarse world agrees with the home window (99th percentile)`, p99 < 15, f1(p99));
      want(`${id}: the coarse world has water where the home window has it`, wetF === 0 || wetBoth > 0.5 * wetF, `${wetBoth} of ${wetF}`);
    }
  }
  console.log(lines.join('\n'));
}

for (const id of ids.length ? ids : ['desert', 'snow', 'prairie']) await measure(id);
console.log(fails.length ? 'FAILED:\n  ' + fails.join('\n  ') : 'all well');
process.exitCode = fails.length ? 1 : 0;
