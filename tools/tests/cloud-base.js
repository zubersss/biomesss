// The clouds' base along flights across the world (the window put at each spot in turn, as a flight would take it,
// and the ground the clouds stand over read as _skyUniforms reads it): it must not follow the window's own mean
// ground. Prairie and desert: one figure everywhere; snow: a weak share of a very wide mean (under ~150 m of change
// along any flight from the start). Returns per flight direction the lowest and highest base, and the window's own
// mean ground there (what the base used to follow).
// node tools/phys.cjs tools/tests/cloud-base.js --url "?place=snow&nogov" --out shots/cb.png
const e = g.engine, W = g.map.world;
if (!W) return { world: false, ground: e._cloudGroundAt() };
const cg = e.cloudGround, cl = g.scene.sky.clouds || {}, size = W.size, half = g.map.size / 2, wp = e.worldPos;
const base = gr => Math.round(gr + e.cloudBaseM);      // (CLOUD_BASE in wgsl/cloudbody.js: the layer's base over the clouds' ground)
const home = g.map.meta.home || [W.x0, W.z0], st = g.map.meta.start;
const sx = home[0] + st[0], sz = home[1] + st[1];
const keep = [wp[0], wp[1]], out = { fixed: cg.fixed, k: cg.k, spread: Math.round(cg.spread), startBase: base(e._cloudGroundAt()), flights: [] };
// the coarse world's 3 km mean round a point (what the window's mean ground was, roughly)
const cn = W.coarse.n, cf = new Float32Array(W.coarse.data.buffer, W.coarse.data.byteOffset, cn * cn * 4), cell = size / cn, sea = g.map.meta.seaLevel || 0;
const winMean = (cx, cz) => { let s = 0, n = 0; for (let z = cz - 1536; z < cz + 1536; z += 96) for (let x = cx - 1536; x < cx + 1536; x += 96) {
  const i = Math.min(cn - 1, Math.max(0, Math.floor(x / cell))), j = Math.min(cn - 1, Math.max(0, Math.floor(z / cell))); s += Math.max(cf[(j * cn + i) * 4], sea); n++; } return s / n; };
let worst = 0;
for (let a = 0; a < 8; a++) {
  const dx = Math.cos(a / 8 * 2 * Math.PI), dz = Math.sin(a / 8 * 2 * Math.PI);
  let lo = 1e9, hi = -1e9, wlo = 1e9, whi = -1e9;
  for (let t = 0; t < 30000; t += 256) {
    const x = sx + dx * t, z = sz + dz * t;
    if (x < half || z < half || x > size - half || z > size - half) break;
    wp[0] = x - half; wp[1] = z - half;
    const b = base(e._cloudGroundAt()), wb = base(winMean(x, z));
    lo = Math.min(lo, b); hi = Math.max(hi, b); wlo = Math.min(wlo, wb); whi = Math.max(whi, wb);
  }
  worst = Math.max(worst, hi - lo);
  out.flights.push({ dir: a * 45, base: [lo, hi], change: hi - lo, oldBaseWouldBe: [wlo, whi] });
}
wp[0] = keep[0]; wp[1] = keep[1];
out.worstChange = worst;
return out;
