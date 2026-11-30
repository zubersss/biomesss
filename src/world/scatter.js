// Places plants by rule: for each kind a jittered grid, each point kept with the chance its density map gives.
// The result is sorted into square chunks of the map, so the drawing can skip what is far away or out of view.
//   kinds: [{ name, spacing (m), of(cellIndex) -> 0..1, size: [min, max], seed }]
// Returns { data: Float32Array of (x, z, size, own number 0..1) for all kinds one after another,
//           kinds: [{ name, chunks: Float32Array of (first, count, centre x, centre z) per chunk }], chunk: size in m }
import { rand01 } from './noise.js';
export const CHUNK = 96;

export function scatter(n, size, kinds) {
  const cell = size / n, perRow = Math.ceil(size / CHUNK);
  const all = [], out = [];
  let first = 0;
  for (const kind of kinds) {
    const buckets = new Map();
    const g = Math.floor(size / kind.spacing);
    for (let j = 0; j < g; j++) for (let i = 0; i < g; i++) {
      const id = j * g + i;
      const x = (i + rand01(id, kind.seed)) * kind.spacing, z = (j + rand01(id, kind.seed + 1)) * kind.spacing;
      const k = Math.min(n - 1, Math.floor(z / cell)) * n + Math.min(n - 1, Math.floor(x / cell));
      const d = kind.of(k);
      if (d <= 0 || rand01(id, kind.seed + 2) > d) continue;
      const own = rand01(id, kind.seed + 3);
      const c = Math.floor(z / CHUNK) * perRow + Math.floor(x / CHUNK);
      let b = buckets.get(c); if (!b) { b = []; buckets.set(c, b); }
      b.push(x, z, kind.size[0] + (kind.size[1] - kind.size[0]) * rand01(id, kind.seed + 4) * (0.5 + 0.5 * d), own);
    }
    const chunks = [];
    for (const [c, b] of [...buckets.entries()].sort((a, b) => a[0] - b[0])) {
      chunks.push(first, b.length / 4, ((c % perRow) + 0.5) * CHUNK, (Math.floor(c / perRow) + 0.5) * CHUNK);
      for (const v of b) all.push(v);
      first += b.length / 4;
    }
    out.push({ name: kind.name, chunks: new Float32Array(chunks) });
  }
  return { data: new Float32Array(all), kinds: out, chunk: CHUNK };
}
