// node tools/tests/sword-seam.test.mjs: the Sword post seam (engine._swordSeam) puts every ground point in view on its true side.
// The seam's side, against many random eyes and lines: every ground point in view beyond the line (away from the
// player) must come out at s >= 0, every one before it at s < 0, except within a hair of the line on screen.
import { mat4, perspectiveZO, lookAt, mul } from '../../src/core/math.js';
globalThis.GPUBufferUsage = {}; globalThis.GPUTextureUsage = {};
const src = await import('../../src/gpu/engine.js').catch(e => { console.log('import', e.message); process.exit(1); });
const seam = src.Engine ? src.Engine.prototype._swordSeam : Object.values(src).find(v => v?.prototype?._swordSeam).prototype._swordSeam;
let hist = [0, 0, 0], shown = 0, bad = 0, n = 0, R = (a, b) => a + Math.random() * (b - a);
for (let trial = 0; trial < 3000; trial++) {
  const pl = { x: R(-50, 50), z: R(-50, 50) }, yaw = R(-Math.PI, Math.PI), pitch = R(-0.2, 0.6), dist = R(4, 30);
  const fx = Math.sin(yaw), fz = -Math.cos(yaw);
  const cam = { x: pl.x - fx * dist * Math.cos(pitch), y: 2 + dist * Math.sin(pitch), z: pl.z - fz * dist * Math.cos(pitch) };
  const V = mat4(), P = mat4(), VP = mat4(); lookAt(V, cam.x, cam.y, cam.z, pl.x, 1.5, pl.z); perspectiveZO(P, 1.0, 1204 / 540, 0.1, 1e5); mul(VP, P, V); cam.viewProj = VP;
  // a line somewhere around, not through the player
  const a = R(0, Math.PI), d = R(5, 200) * (Math.random() < 0.5 ? 1 : -1), L = R(10, 300);
  const nx = Math.cos(a), nz = Math.sin(a), mx = pl.x + nx * d, mz = pl.z + nz * d;
  const post = new Float32Array([1, 0.6, mx - nz * L / 2, mz + nx * L / 2, mx + nz * L / 2, mz - nx * L / 2, 0, 0]);
  const p = new Float32Array(16); p[4] = 1; seam.call({}, { post }, cam, pl, p);
  const farN = Math.sign(d);              // the far side: away from the player along n
  let tb = 0, tn = 0;
  for (let k = 0; k < 200; k++) {
    const x = pl.x + R(-400, 400), z = pl.z + R(-400, 400), y = 0;
    const w = VP[3] * x + VP[7] * y + VP[11] * z + VP[15]; if (w < 0.2) continue;
    const u = (VP[0] * x + VP[4] * y + VP[8] * z + VP[12]) / w * 0.5 + 0.5, v = 0.5 - (VP[1] * x + VP[5] * y + VP[9] * z + VP[13]) / w * 0.5;
    if (u < 0 || u > 1 || v < 0 || v > 1) continue;
    const s = p[8] * u + p[9] * v - p[10], side = ((x - mx) * nx + (z - mz) * nz) * farN;   // >0 beyond
    if (Math.abs(s) < 0.003) continue;
    n++; tn++; if ((s >= 0) !== (side > 0)) { bad++; tb++; }
  }
  if (tn) { const f = tb / tn; hist[f === 0 ? 0 : f === 1 ? 2 : 1]++; if (f > 0 && shown++ < 4) console.log(f.toFixed(2), JSON.stringify({d: +d.toFixed(1), L: +L.toFixed(0), p: Array.from(p.slice(8, 11), x => +x.toFixed(3)), camOK: true})); }
}
console.log('trials all right / some wrong / all wrong', hist);
console.log('points', n, 'on the wrong side', bad); if (bad) { console.log('FAIL'); process.exit(1); } console.log('all passed');
