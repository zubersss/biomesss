// Wind pushes water (physics round W8): the water stage's wind stress (game/windwater.js), in a 1-D twin of its flux
// form (WATER_FLUX: the flux through a face grows by dt (dflow g dh + wst cell), the depth by what flows in and out).
//   setup     a closed pond 60 m long and 4 m deep under a steady stress settles with its surface leaning by
//             tau L / (rho_w g h) (within 5 %), for the weather's honest stress and for a Wind stream's
//   gentle    the weather at its strongest over a big lake (500 m, 3 m deep, 20 m/s): a few centimetres at most
//   shove     a 40 m/s Wind stream across a 60 m pond 4 m deep: 0.3 to 0.6 m (visibly to one side)
//   mass      the water is the same to round-off after a minute of it
//   shader    the stage carries these coefficients
// node tools/tests/windwater.test.mjs (exits 1 on a failure)
import { stressOf, WW, surfaceDrift } from '../../src/game/windwater.js';
import { WATER_FLUX } from '../../src/gpu/wgsl/sim.js';
const fails = [], out = {};
const check = (name, ok, info) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : ' ' + JSON.stringify(info))); if (!ok) fails.push(name); };
const G = 9.81;
// a pond of n cells of `cell` m on a flat bed, depth h, under stress wst (m2/s2, tau / rho_w) along it, for T s
function pond(L, h, wst, T = 300, cell = 3) {
  const n = Math.round(L / cell), d = new Float64Array(n).fill(h), f = new Float64Array(n + 1);   // f[i]: the face left of cell i, m3/s per m of width x cell
  const dt = 1 / 15, fr = Math.exp(-dt * 0.15), m0 = d.reduce((a, b) => a + b, 0);
  for (let s = 0; s < T / dt; s++) {
    for (let i = 1; i < n; i++) { const dh = d[i - 1] - d[i]; f[i] = f[i] * fr + dt * (Math.min(d[i - 1], d[i]) * G * dh + wst * cell); }
    f[0] = 0; f[n] = 0;
    for (let i = 0; i < n; i++) d[i] += dt * (f[i] - f[i + 1]) / (cell * cell);
  }
  return { lean: d[n - 1] - d[0], massErr: Math.abs(d.reduce((a, b) => a + b, 0) - m0) / m0 };
}
const theory = (wst, L, h) => wst * L / (G * h);
for (const [name, U, stream, L, h] of [['breeze 7 m/s, 60 m pond', 7, false, 60, 4], ['gale 20 m/s, 500 m lake', 20, false, 500, 3], ['stream 40 m/s, 60 m pond', 40, true, 60, 4]]) {
  const wst = stressOf(U, stream ? 1 : 0), r = pond(L, h, wst, L > 100 ? 1500 : 300), want = theory(wst, L, h) * (L - 3) / L;   // (cell centres span L - cell)
  out[name] = { wst: +wst.toExponential(3), lean: +r.lean.toFixed(4), theory: +want.toFixed(4), massErr: r.massErr };
  check(`setup: ${name} leans as tau L / (rho g h), within 5 %`, Math.abs(r.lean - want) < 0.05 * want, out[name]);
  check(`mass: ${name} kept to round-off`, r.massErr < 1e-12, out[name]);
}
check('gentle: the weather at 20 m/s over a 500 m lake sets up under 5 cm', out['gale 20 m/s, 500 m lake'].lean < 0.05, out);
check('shove: a 40 m/s stream across a 60 m pond sets it up 0.3 to 0.6 m', out['stream 40 m/s, 60 m pond'].lean > 0.3 && out['stream 40 m/s, 60 m pond'].lean < 0.6, out);
check('shader: the water stage carries the drag law and the stream\'s factor', WATER_FLUX.includes(WW.kStream.toFixed(1)) && WATER_FLUX.includes('0.065'), {});
// a small floating thing: the water's current (nought at the middle of a closed pond), its surface drift, and the
// fine stage's leeway of 1.5 % of the wind for a leaf, against the observed 3 to 5 % of the wind for small floaters
out.leaf = [5, 10].map(U => { const d = surfaceDrift(U, 0)[0], lw = 0.015 * U; return { U, drift: +d.toFixed(3), leeway: +lw.toFixed(3), total: +(d + lw).toFixed(3), shareOfU: +((d + lw) / U).toFixed(3) }; });
out.streamDrift = +surfaceDrift(40, 0, 1)[0].toFixed(2);
check('drift: 2.5 % of the wind at 10 m/s (Stokes and Ekman); a leaf with its leeway 3 to 5 %', Math.abs(surfaceDrift(10, 0)[0] - 0.25) < 1e-9 && out.leaf.every(q => q.shareOfU >= 0.03 && q.shareOfU <= 0.05), out.leaf);
console.log(JSON.stringify(out));
if (fails.length) { console.log('FAILED: ' + fails.join('; ')); process.exit(1); }
console.log('windwater: all pass');
