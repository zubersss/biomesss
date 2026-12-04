// node --expose-gc tools/tests/sword-show.test.mjs: the Sword post seam (engine._swordSeam) puts every ground point in view on its
// true side; the sword light's prepare, the seam and the tip make no garbage per frame.
// The seam's side, against many random eyes and lines: every ground point in view on the stopped side of the line must
// come out at s >= 0, every one on the running side at s < 0, except within a hair of the line on screen; the player
// may stand on either side.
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
  // (the core orders a stop's ends so the stopped side is n = (-(z1-z0), x1-x0) of them: here +n as written, -n swapped.
  // The first 2000 trials stop the side away from the player; the last 1000 keep +n stopped wherever the player is, so
  // half of them stand on the stopped side, as after walking over the line: review show-1)
  const cross = trial >= 2000, swap = !cross && d < 0;
  const ex0 = mx - nz * L / 2, ez0 = mz + nx * L / 2, ex1 = mx + nz * L / 2, ez1 = mz - nx * L / 2;
  const post = new Float32Array(swap ? [1, 0.6, ex1, ez1, ex0, ez0, 0, 0] : [1, 0.6, ex0, ez0, ex1, ez1, 0, 0]);
  const p = new Float32Array(16); p[4] = 1; seam.call({}, { post }, cam, pl, p);
  const farN = cross ? 1 : Math.sign(d);  // the stopped side along n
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

// ---- no garbage per frame: the sword light's prepare (every kind, flying swords' and the tip's trails), the seam
const { SwordFx } = await import('../../src/gpu/swordfx.js');
const fu = new Float32Array([0, 0, 0, 0.3, 1, 0, 0, 0, 1, 0.5, 1, 2]);
const eng = { device: { queue: { writeBuffer() {} } }, figUBO: { data: fu }, time: 0, swordDetail: 0 };
const fxo = new SwordFx(eng);
const swo = { fx: new Float32Array(64 * 16), nFx: 20, warm: 0, post: new Float32Array([0.6, 0.65, -40, 30, 40, 30, 0.02, 0]) };
for (let i = 0; i < 20; i++) { swo.fx[i * 16] = i % 10; swo.fx[i * 16 + 1] = 0.4; swo.fx[i * 16 + 2] = 2; }
const camo = { x: 0, y: 3, z: -8, viewProj: (() => { const V = mat4(), P = mat4(), VP = mat4(); lookAt(V, 0, 3, -8, 0, 1.5, 10); perspectiveZO(P, 1, 2.2, 0.1, 1e5); mul(VP, P, V); return VP; })() };
const plo = { x: 0, y: 0, z: 0 }, po = new Float32Array(16);
// (one plain loop: closures in between would box numbers themselves, and that is the harness's garbage, not the Sword's)
const frames = (from, n) => {
  for (let i = from; i < from + n; i++) {
    fu[9] = (i % 30) / 30; for (let k = 0; k < 20; k++) swo.fx[k * 16 + 4] = ((i + k * 7) % 40) - 20;
    fxo.prepare(swo, camo, plo); po[4] = 1; seam.call(eng, swo, camo, plo, po);
  }
};
seam.call(eng, swo, camo, plo, po); frames(0, 60000);
if (global.gc) {
  // (the least of three windows: a collection or a late optimisation can land in any one of them)
  let b = Infinity;
  for (let k = 0; k < 3; k++) { gc(); const h0 = process.memoryUsage().heapUsed; frames(60000 + k * 30000, 30000); b = Math.min(b, (process.memoryUsage().heapUsed - h0) / 30000); }
  console.log('bytes per frame (the sword light\'s prepare, the tip, the seam):', b.toFixed(1), '; instances:', fxo.count);
  if (b > 4) { console.log('FAIL: garbage per frame'); process.exit(1); }
  console.log('no garbage: passed');
} else console.log('(run with --expose-gc for the garbage check)');
