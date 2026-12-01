// Fields of giant flowers: round fields with ragged rims, each of one kind (1 dandelion, 2 daisy, 3 sunflower),
// set well apart from each other by the place that has them.
import { smooth } from './noise.js';

// fields: [{ kind, x, z, r }]. wobble: a noise value about -1..1 at the spot (it frays the rim).
// Returns null away from every field, or [kind, how thickly they grow 0..1, how near the field is 0..1] (the last
// reaches a little past the rim: the place's small flowers and its trees keep off by it).
export function giantField(fields, x, z, wobble) {
  for (const f of fields) {
    const d = Math.hypot(x - f.x, z - f.z);
    if (d > f.r + 30) continue;
    const dd = d + wobble * 9;
    return [f.kind, smooth(f.r, f.r * 0.85, dd), smooth(f.r + 16, f.r + 3, dd)];
  }
  return null;
}
