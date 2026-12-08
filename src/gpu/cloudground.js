// The ground the clouds stand over (the layer's base is this + CLOUD_BASE, wgsl/cloudbody.js, 100 m over it), and the
// land under each cloud, which its own base follows (landAt, below; cloudseeds.js).
// Clouds belong to the world, not to the window that follows the player: their base must not rise and sink as the
// window moves (it used to ease to the window's mean ground, so in the snow world every cloud in the sky moved up and
// down by hundreds of metres in a long flight). So, for a place that is a world:
// - where the land is of one height on the whole (prairie, desert: the 3 km window means spread by under ~250 m),
//   the clouds' ground is one fixed figure: the mean ground of the window the place starts in (as before, there);
// - where it is not (the snow world: valleys at 300 m, ranges at 1600), a deck at one fixed height would lie on the
//   high ground, so the ground follows, weakly (0.4 of it), a very wide mean of the land (a tent 12 km in radius
//   round the window's middle), taken from that same figure at the start. Flying across the world it changes by at most
//   about 150 m (eased over 40 s), and it is the same at the same spot whenever one comes back.
// A place that is one map keeps its own mean ground (its window never moves).
// Worked out once, from the coarse world (blocks of 336 m), when the place loads.
export const CLOUD_GROUND_EASE = 40;      // seconds: how slowly the snow world's cloud ground follows the wide mean
const B = 64, WIDE_R = 12000, WIDE_K = 0.4;

export function makeCloudGround(W, meta, windowMean) {
  if (!W || !W.coarse) return { fixed: true, at: () => windowMean, k: 0, landAt: null };
  const WIN = meta.size || 3072;            // (the window's side, m)
  const n = W.coarse.n, f = new Float32Array(W.coarse.data.buffer, W.coarse.data.byteOffset, n * n * 4), size = W.size;
  const sea = meta.seaLevel || 0, bs = n / B, bm = size / B;
  const blk = new Float64Array(B * B), top = new Float64Array(B * B).fill(-1e9);
  // (every other cell each way: a quarter of the work while loading, the same means within a metre or two)
  for (let j = 0; j < n; j += 2) for (let i = 0; i < n; i += 2) {
    const b = ((j / bs) | 0) * B + ((i / bs) | 0), v = Math.max(f[(j * n + i) * 4], sea);
    blk[b] += v; if (v > top[b]) top[b] = v;
  }
  for (let k = 0; k < B * B; k++) blk[k] /= Math.max(1, Math.ceil(bs / 2) * Math.ceil(bs / 2));
  const box = (cx, cz) => {
    let s = 0, w = 0; const hw = WIN / 2;
    for (let j = 0; j < B; j++) { const z = (j + 0.5) * bm; if (Math.abs(z - cz) >= hw) continue;
      for (let i = 0; i < B; i++) { const x = (i + 0.5) * bm; if (Math.abs(x - cx) < hw) { s += blk[j * B + i]; w++; } } }
    return w ? s / w : windowMean;
  };
  const wide = (cx, cz) => {
    let s = 0, w = 0;
    for (let j = 0; j < B; j++) for (let i = 0; i < B; i++) {
      const k = 1 - Math.hypot((i + 0.5) * bm - cx, (j + 0.5) * bm - cz) / WIDE_R;
      if (k > 0) { s += blk[j * B + i] * k; w += k; }
    }
    return w ? s / w : windowMean;
  };
  // how unlike one 3 km of the world is to the next: the spread (10 % .. 90 %) of the window means
  const ms = [], hw = WIN / 2;
  for (let cz = hw; cz <= size - hw; cz += 1024) for (let cx = hw; cx <= size - hw; cx += 1024) ms.push(box(cx, cz));
  ms.sort((a, b) => a - b);
  const spread = ms.length ? ms[Math.floor(0.9 * (ms.length - 1))] - ms[Math.floor(0.1 * (ms.length - 1))] : 0;
  const t = Math.min(1, Math.max(0, (spread - 250) / 200)), k = WIDE_K * t * t * (3 - 2 * t);
  // the window the place starts in (its home, meta.home: every world sets it): its mean ground is what the clouds stood
  // over before, at the start, and still do there. It is worked out once per world and kept on it (W.cloudG0), from
  // the engine's own figure when it loads at home, as it does; an engine made later with the window elsewhere (the
  // same world) reuses it, so the clouds stay where they were; only a world never loaded at home takes the coarse
  // world's figure for its home window
  const home = meta.home || [W.x0, W.z0], hw2 = WIN / 2;
  const sx = home[0] + hw2, sz = home[1] + hw2;
  if (W.cloudG0 === undefined) W.cloudG0 = W.x0 === home[0] && W.z0 === home[1] ? windowMean : box(sx, sz);
  const g0 = W.cloudG0, w0 = wide(sx, sz);
  // the land under a cloud (world x, z; the world repeats): the blocks' heights read smoothly between the four nearest,
  // each then half-blended with its neighbours, so a cloud's base follows the land some 700 m across (cloudseeds.js).
  // A block's height is half way from its mean to its highest ground (its mean alone until build 950: the clouds over
  // the dunes' crests, the rims and the mesas, 20 to 60 m over that mean, stood 10 to 50 m over them; the owner on
  // 950: "some of the clouds are way too low make them be above 80 meters")
  const hi = new Float64Array(B * B);
  for (let k = 0; k < B * B; k++) hi[k] = top[k] > -1e8 ? 0.5 * (blk[k] + top[k]) : blk[k];
  const soft = new Float32Array(B * B), wr = v => ((v % B) + B) % B;
  for (let j = 0; j < B; j++) for (let i = 0; i < B; i++) {
    soft[j * B + i] = 0.5 * hi[j * B + i] + 0.125 * (hi[j * B + wr(i - 1)] + hi[j * B + wr(i + 1)] + hi[wr(j - 1) * B + i] + hi[wr(j + 1) * B + i]);
  }
  const landAt = (x, z) => {
    const fx = x / bm - 0.5, fz = z / bm - 0.5, i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
    return (soft[wr(j) * B + wr(i)] * (1 - u) + soft[wr(j) * B + wr(i + 1)] * u) * (1 - v) + (soft[wr(j + 1) * B + wr(i)] * (1 - u) + soft[wr(j + 1) * B + wr(i + 1)] * u) * v;
  };
  return { fixed: k === 0, k, spread, g0, landAt, at: k === 0 ? () => g0 : (cx, cz) => g0 + k * (wide(cx, cz) - w0) };
}
