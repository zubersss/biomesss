// A small picture of tiling noise for the ground's shading, with smaller copies of itself for the distance.
// Four different noises, one per colour channel:
//   r, g  soft and cloudy (two of them, unrelated)      b  fine speckle      a  soft, a size between
// Made once while loading; returns one Uint8Array per size, largest first.
export function makeNoise(N = 256) {
  let seed = 12345;
  const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  const fade = t => t * t * (3 - 2 * t);
  const channel = periods => {
    const out = new Float32Array(N * N); let amp = 1, total = 0;
    for (const P of periods) {
      const g = new Float32Array(P * P); for (let i = 0; i < g.length; i++) g[i] = rnd();
      for (let y = 0; y < N; y++) {
        const fy = y * P / N, y0 = Math.floor(fy), v = fade(fy - y0), ya = (y0 % P) * P, yb = ((y0 + 1) % P) * P;
        for (let x = 0; x < N; x++) {
          const fx = x * P / N, x0 = Math.floor(fx), u = fade(fx - x0), xa = x0 % P, xb = (x0 + 1) % P;
          const a = g[ya + xa] + (g[ya + xb] - g[ya + xa]) * u, b = g[yb + xa] + (g[yb + xb] - g[yb + xa]) * u;
          out[y * N + x] += (a + (b - a) * v) * amp;
        }
      }
      total += amp; amp *= 0.55;
    }
    // spread the values evenly over 0..1, so thresholds mean the same in every channel
    let lo = 1e9, hi = -1e9; for (const v of out) { if (v < lo) lo = v; if (v > hi) hi = v; }
    for (let i = 0; i < out.length; i++) out[i] = (out[i] - lo) / (hi - lo);
    return out;
  };
  const ch = [channel([4, 8, 16, 32, 64]), channel([4, 8, 16, 32, 64]), channel([32, 64, 128]), channel([8, 16, 32, 64])];
  const top = new Uint8Array(N * N * 4);
  for (let i = 0; i < N * N; i++) for (let c = 0; c < 4; c++) top[i * 4 + c] = Math.round(ch[c][i] * 255);
  const levels = [top];
  for (let n = N >> 1; n >= 1; n >>= 1) {
    const src = levels[levels.length - 1], w = n * 2, dst = new Uint8Array(n * n * 4);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) for (let c = 0; c < 4; c++)
      dst[(y * n + x) * 4 + c] = (src[((y * 2) * w + x * 2) * 4 + c] + src[((y * 2) * w + x * 2 + 1) * 4 + c] + src[((y * 2 + 1) * w + x * 2) * 4 + c] + src[((y * 2 + 1) * w + x * 2 + 1) * 4 + c] + 2) >> 2;
    levels.push(dst);
  }
  return levels;
}
