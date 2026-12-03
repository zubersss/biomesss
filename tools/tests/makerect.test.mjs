// sim.makeRect, the plain-loop form, against the form it replaced (build 231, a closure per cell), byte for byte:
// every field and picture, over the whole window and over the strips a window move brings in (both ways, both axes,
// and odd rectangles), on the prairie's home window as built, on the snow place's (ice), and on made-up data with
// the awkward numbers (negative, above 1, tiny, NaN, huge, -0) and with the optional arrays missing.
// Run: node tools/tests/makerect.test.mjs [--quick] (--quick: made-up data only, no maps built)
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const imp = p => import(pathToFileURL(path.join(root, p)).href);
globalThis.GPUBufferUsage = globalThis.GPUBufferUsage || {}; globalThis.GPUTextureUsage = globalThis.GPUTextureUsage || {};
const { Sim } = await imp('src/gpu/sim.js');
const { toHalf } = await imp('src/gpu/util.js');
const quick = process.argv.includes('--quick');
if (!Sim.halfTable) { const t = new Float32Array(65536); for (let i = 0; i < 65536; i++) { const sg = (i & 0x8000) ? -1 : 1, e = (i >> 10) & 31, m = i & 1023; t[i] = e === 0 ? sg * Math.pow(2, -14) * (m / 1024) : e === 31 ? 0 : sg * Math.pow(2, e - 15) * (1 + m / 1024); } Sim.halfTable = t; }

// ---- the old form, as it was (this = { map, n, lapse })
function oldMakeRect(name, fn, depth, r) {
  const map = this.map, n = this.n, { i0, j0, w, h } = r, W = w * h;
  const lp = this.lapse, t0 = map.meta.airTemp, cold = map.meta.coldest === undefined ? -40 : map.meta.coldest;
  const each = (ch, Arr, fn2) => { const d = new Arr(W * ch); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) fn2(d, (j * w + i) * ch, (j0 + j) * n + i0 + i); return d; };
  const ly = map.layers, so = map.soil, ice = map.ice, g = map.ground, t = Sim.halfTable;
  switch (name) {
    case 'L': return each(4, Uint16Array, (d, o, k) => { d[o] = toHalf(ly[k * 4]); d[o + 1] = toHalf(ly[k * 4 + 1]); d[o + 2] = toHalf(ly[k * 4 + 2]); });
    case 'D': return each(1, Float32Array, (d, o, k) => { d[o] = ly[k * 4 + 3]; });
    // the solid surface must agree exactly with what the 16-bit sand and snow hold
    case 'H': return each(1, Float32Array, (d, o, k) => { d[o] = g[k] + t[toHalf(ly[k * 4])] + t[toHalf(ly[k * 4 + 1])] + (ice ? t[toHalf(ice[k])] : 0); });
    case 'V': return each(4, Uint16Array, (d, o, k) => { d[o + 3] = toHalf(ly[k * 4 + 3]); if (ice) d[o + 2] = toHalf(ice[k]); });
    // (the air cools with height; on the highest peaks of a world no colder than the place's coldest)
    case 'S': return each(4, Uint16Array, (d, o, k) => { d[o] = toHalf(so[k * 4 + 2]); d[o + 1] = toHalf(Math.max(cold, t0 - Math.max(0, g[k]) * lp)); d[o + 2] = toHalf(so[k * 4]); });
    case 'X': return each(4, Uint16Array, (d, o, k) => { d[o + 1] = toHalf(so[k * 4 + 3]); });
    case 'G': case 'ground': return each(1, Float32Array, (d, o, k) => { d[o] = g[k]; });
    // flowers: as thick as the map says, with all their petals
    case 'B': { const bl = map.bloom; if (!bl) return null; const one = toHalf(1); return each(4, Uint16Array, (d, o, k) => { if (bl[k]) { d[o] = toHalf(bl[k] / 255); d[o + 1] = one; } }); }
    case 'Gr': { const tl = map.tall; if (!tl) return null; return each(4, Uint16Array, (d, o, k) => { if (tl[k]) d[o] = toHalf(tl[k] / 255); }); }
    case 'wind': { const d = new Uint16Array(W * 4), wx = toHalf(map.meta.wind[0]), wz = toHalf(map.meta.wind[1]); for (let q = 0; q < W; q++) { d[q * 4] = wx; d[q * 4 + 1] = wz; } return d; }
    case 'grav': { const d = new Uint16Array(W * 4), one = toHalf(1); for (let q = 0; q < W; q++) d[q * 4] = one; return d; }
    // lit everywhere to begin with; the shadows grow in over the first frames
    case 'Sh': { const s2 = n / fn, d = new Uint16Array(W * 4);
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const c = ((j0 + j) * s2) * n + (i0 + i) * s2, hh = toHalf(g[c] + ly[c * 4] + ly[c * 4 + 1]), o = (j * w + i) * 4; d[o] = hh; d[o + 2] = hh; d[o + 3] = hh; }
      return d; }
    // as built: fuel, crowns, flowers, grass (what bloom and rewind bring back)
    case 'orig': { const bl = map.bloom, tl = map.tall; return each(4, Uint8Array, (d, o, k) => { d[o] = Math.round(255 * Math.min(1, so[k * 4])); d[o + 1] = Math.round(255 * Math.min(1, so[k * 4 + 3])); d[o + 2] = bl ? bl[k] : 0; d[o + 3] = tl ? tl[k] : 0; }); }
    // ... and the sand, snow, water and ice as built (what turning time back brings back)
    case 'L0': return each(4, Uint16Array, (d, o, k) => { d[o] = toHalf(ly[k * 4]); d[o + 1] = toHalf(ly[k * 4 + 1]); d[o + 2] = toHalf(ly[k * 4 + 3]); d[o + 3] = ice ? toHalf(ice[k]) : 0; });
    // which kind of flower grows here; how tall the grass grew; how damp the water under it keeps the ground
    case 'kind': { const bk = map.bloomKind, tl = map.tall, dp = map.damp; return each(4, Uint8Array, (d, o, k) => { if (bk) d[o] = bk[k]; if (tl) d[o + 1] = tl[k]; if (dp) d[o + 2] = dp[k]; }); }
  }
  return null;
}


// ---- the cases
const FIELDS = [['L', 1], ['D', 1], ['H', 1], ['V', 1], ['S', 1], ['X', 1], ['G', 1], ['ground', 1], ['B', 1], ['Gr', 1], ['wind', 4], ['grav', 4], ['Sh', 2], ['orig', 1], ['L0', 1], ['kind', 1], ['A', 1], ['E', 1]];
const rects = fn => {
  const s = Math.max(1, fn >> 3), out = [{ i0: 0, j0: 0, w: fn, h: fn }, { i0: fn - s, j0: 0, w: s, h: fn }, { i0: 0, j0: 0, w: s, h: fn }, { i0: 0, j0: fn - s, w: fn, h: s }, { i0: 0, j0: 0, w: fn, h: s }];
  out.push({ i0: 3, j0: 5, w: Math.min(17, fn - 3), h: Math.min(9, fn - 5) }, { i0: fn - 1, j0: fn - 1, w: 1, h: 1 });
  return out;
};
let checked = 0, bytes = 0; const fails = [];
const same = (a, b) => {
  if (a === null || b === null) return a === b;
  if (a.constructor !== b.constructor || a.length !== b.length) return false;
  const x = new Uint8Array(a.buffer, a.byteOffset, a.byteLength), y = new Uint8Array(b.buffer, b.byteOffset, b.byteLength);
  for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return false;
  return true;
};
function check(label, map) {
  const sim = Object.create(Sim.prototype); sim.map = map; sim.n = map.n; sim.lapse = map.meta.airTemp / map.meta.snowLine;
  const ctx = { map, n: map.n, lapse: sim.lapse };
  for (const [name, div] of FIELDS) {
    const fn = map.n / div;
    for (const r of rects(fn)) {
      const a = oldMakeRect.call(ctx, name, fn, 1, r), b = sim.makeRect(name, fn, 1, r);
      checked++; if (a) bytes += a.byteLength;
      if (!same(a, b)) fails.push(`${label}: ${name} over ${JSON.stringify(r)} differs`);
    }
  }
}
// made-up data with the awkward numbers
function madeUp(n, seed, opts) {
  let s = seed; const rnd = () => (s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 4294967296;
  const odd = [0, -0, 1, -1, 0.5, 1e-30, -1e-30, 2, 255, 1e6, -1e6, NaN, 0.0019607843, 0.998, 1.0000001, 65504, 70000, 6e-8, -0.002, 0.49999 / 255];
  const val = () => { const r = rnd(); return r < 0.25 ? odd[(rnd() * odd.length) | 0] : r < 0.6 ? rnd() : r < 0.8 ? rnd() * 4 - 1 : (rnd() - 0.5) * 300; };
  const F = len => { const a = new Float32Array(len); for (let i = 0; i < len; i++) a[i] = val(); return a; };
  const B = len => { const a = new Uint8Array(len); for (let i = 0; i < len; i++) a[i] = rnd() < 0.3 ? 0 : (rnd() * 256) | 0; return a; };
  const N = n * n;
  return { n, meta: { airTemp: 14 + rnd() * 10, snowLine: 600 + rnd() * 900, coldest: opts.coldest, wind: [rnd() * 9 - 4, rnd() * 9 - 4] },
    ground: F(N), layers: F(N * 4), soil: F(N * 4), ice: opts.ice ? F(N) : null,
    bloom: opts.bloom ? B(N) : null, bloomKind: opts.bloom ? B(N) : null, tall: opts.tall ? B(N) : null, damp: opts.damp ? B(N) : null };
}
check('made-up, all arrays', madeUp(64, 1, { ice: true, bloom: true, tall: true, damp: true, coldest: -25 }));
check('made-up, none optional', madeUp(64, 2, { coldest: undefined }));
check('made-up, ice only', madeUp(32, 3, { ice: true, coldest: -60 }));
check('made-up, flowers, no grass', madeUp(128, 4, { bloom: true, damp: true }));
// the maps as the game builds them
if (!quick) {
  const { buildView, homeView } = await imp('src/world/build.js');
  for (const id of ['prairie', 'snow']) {
    const place = await imp(`src/world/places/${id}.js`), hv = homeView(place.meta);
    const out = buildView(place, hv, 7, place.meta.world ? 64 : 0, false);
    check(id + ' home window', { n: hv.n, meta: place.meta, ice: null, ...out });
  }
}
console.log(`makeRect: ${checked} cases, ${(bytes / 1e6).toFixed(1)} MB compared` + (fails.length ? `\nFAIL:\n  ${fails.slice(0, 30).join('\n  ')}` : '; byte-identical for every field'));
process.exit(fails.length ? 1 : 0);
