// Places plants by rule: for each kind a jittered grid anchored to the world (so the same plant stands in the same
// spot whichever view of the world is being built), each point kept with the chance its density map gives.
// The result is sorted into square chunks of the view, so the drawing can skip what is far away or out of view.
//   v: the view ({ x0, z0, n, cell }); kinds: [{ name, spacing (m), of(cellIndex) -> 0..1, size: [min, max], seed }]
// Returns { data: Float32Array of (x, z, size, own number 0..1) for all kinds one after another, positions relative to
//           the view's corner, kinds: [{ name, chunks: Float32Array of (first, count, centre x, centre z) per chunk }],
//           chunk: size in m }
import { rand2 } from './region.js';
export const CHUNK = 96;

export function scatter(v, kinds) {
  const { n, cell } = v, size = n * cell, perRow = Math.ceil(size / CHUNK);
  const all = [], out = [];
  let first = 0;
  for (const kind of kinds) {
    const buckets = new Map(), sp = kind.spacing, sd = kind.seed;
    const gi0 = Math.floor(v.x0 / sp), gi1 = Math.ceil((v.x0 + size) / sp), gj0 = Math.floor(v.z0 / sp), gj1 = Math.ceil((v.z0 + size) / sp);
    for (let gj = gj0; gj < gj1; gj++) for (let gi = gi0; gi < gi1; gi++) {
      const x = (gi + rand2(gi, gj, sd)) * sp - v.x0, z = (gj + rand2(gi, gj, sd + 1)) * sp - v.z0;
      if (x < 0 || z < 0 || x >= size || z >= size) continue;
      const k = Math.min(n - 1, Math.floor(z / cell)) * n + Math.min(n - 1, Math.floor(x / cell));
      const d = kind.of(k);
      if (d <= 0 || rand2(gi, gj, sd + 2) > d) continue;
      const own = rand2(gi, gj, sd + 3);
      const sz = kind.size[0] + (kind.size[1] - kind.size[0]) * rand2(gi, gj, sd + 4) * (0.5 + 0.5 * d);
      const c = Math.floor(z / CHUNK) * perRow + Math.floor(x / CHUNK);
      let b = buckets.get(c); if (!b) { b = []; buckets.set(c, b); }
      b.push(x, z, sz, own);
      // Natural ecological grouping: spawn deterministic younger sibling companions around parent trees
      // (brother/sister clusters in groves, or 1-2 smaller saplings beside solitary landmark trees!)
      const sib = kind.siblings;
      if (sib && (sib.sparseMax === undefined || d <= sib.sparseMax)) {
        const minD = sib.minOf !== undefined ? sib.minOf : 0.02;
        for (let s = 0; s < sib.max; s++) {
          if (rand2(gi, gj, sd + 11 + s * 5) > sib.chance) continue;
          const r = sib.radius[0] + (sib.radius[1] - sib.radius[0]) * rand2(gi, gj, sd + 12 + s * 5);
          const ang = rand2(gi, gj, sd + 13 + s * 5) * Math.PI * 2;
          const sx = x + Math.cos(ang) * r, sz2 = z + Math.sin(ang) * r;
          if (sx < 0 || sz2 < 0 || sx >= size || sz2 >= size) continue;
          const sk = Math.min(n - 1, Math.floor(sz2 / cell)) * n + Math.min(n - 1, Math.floor(sx / cell));
          if (kind.of(sk) <= minD) continue;
          const sScale = sib.sizeScale[0] + (sib.sizeScale[1] - sib.sizeScale[0]) * rand2(gi, gj, sd + 14 + s * 5);
          const sOwn = rand2(gi, gj, sd + 15 + s * 5);
          const sc = Math.floor(sz2 / CHUNK) * perRow + Math.floor(sx / CHUNK);
          let sb = buckets.get(sc); if (!sb) { sb = []; buckets.set(sc, sb); }
          sb.push(sx, sz2, Math.max(kind.size[0] * 0.72, sz * sScale), sOwn);
        }
      }
    }
    const chunks = [];
    for (const [c, b] of [...buckets.entries()].sort((a, b) => a[0] - b[0])) {
      chunks.push(first, b.length / 4, ((c % perRow) + 0.5) * CHUNK, (Math.floor(c / perRow) + 0.5) * CHUNK);
      for (const val of b) all.push(val);
      first += b.length / 4;
    }
    out.push({ name: kind.name, chunks: new Float32Array(chunks) });
  }
  return { data: new Float32Array(all), kinds: out, chunk: CHUNK };
}

// Cuts plants made for a bigger view down to a smaller one inside it (its corner `di`, `dj` cells in, `n` cells
// across): those outside are dropped, the rest moved to the smaller view's corner and put into its chunks again.
export function cropPlants(pl, cell, di, dj, n) {
  const size = n * cell, ox = di * cell, oz = dj * cell, perRow = Math.ceil(size / CHUNK);
  const all = [], kinds = [];
  let first = 0;
  for (const kd of pl.kinds) {
    const buckets = new Map(), ch = kd.chunks;
    for (let c = 0; c < ch.length; c += 4) {
      for (let p = ch[c]; p < ch[c] + ch[c + 1]; p++) {
        const x = pl.data[p * 4] - ox, z = pl.data[p * 4 + 1] - oz;
        if (x < 0 || z < 0 || x >= size || z >= size) continue;
        const b2 = Math.floor(z / CHUNK) * perRow + Math.floor(x / CHUNK);
        let b = buckets.get(b2); if (!b) { b = []; buckets.set(b2, b); }
        b.push(x, z, pl.data[p * 4 + 2], pl.data[p * 4 + 3]);
      }
    }
    const chunks = [];
    for (const [c, b] of [...buckets.entries()].sort((a, b) => a[0] - b[0])) {
      chunks.push(first, b.length / 4, ((c % perRow) + 0.5) * CHUNK, (Math.floor(c / perRow) + 0.5) * CHUNK);
      for (const val of b) all.push(val);
      first += b.length / 4;
    }
    kinds.push({ name: kd.name, chunks: new Float32Array(chunks) });
  }
  return { data: new Float32Array(all), kinds, chunk: CHUNK };
}
