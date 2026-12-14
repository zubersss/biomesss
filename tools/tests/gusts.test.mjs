// Gusts with a real spectrum (physics round W3): the WIND stage's gust field (src/gpu/wgsl/sim.js GUST, gustModes),
// worked out here as the shader works it, at a spot that the air drifts past at the mean wind (Taylor).
//   variance  the speed's standard deviation is I x U, less the 8 % of the Kaimal variance the grid cannot hold
//             (between 0.85 and 1 of I U)
//   gust      the 3 s gust over 10 minutes, averaged over 40 such spans: 1.4 to 1.6 over open land (I 0.14 to 0.19)
//   spectrum  the variance in each decade of wavelength against the Kaimal spectrum's share of it (within 25 %)
//   rate      the gust at a spot depends only on how far the air has drifted: the same at 30 and at 60 Hz
// node tools/tests/gusts.test.mjs (exits 1 on a failure)
import { GUST, gustModes, gustAt } from '../../src/game/gusts.js';
const M = gustModes(), fails = [], out = {};
const check = (name, ok, info) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : ' ' + JSON.stringify(info))); if (!ok) fails.push(name); };
// the shader's gu at along-wind a, across-wind c (the air's drift already taken off)
const gu = (a, c) => { let s = 0; for (const m of M) s += m[2] * Math.cos(m[0] * a + m[1] * c + m[3]); return s; };
const U = 12, hz = 30;
{ // variance over a long record
  let s = 0, s2 = 0, n = 0;
  for (let t = 0; t < 3600 * 4; t += 1 / 5) { const v = gu(-U * t, 37); s += v; s2 += v * v; n++; }
  const sd = Math.sqrt(s2 / n - (s / n) ** 2);
  out.sigmaOverI = +sd.toFixed(3);
  check('variance: sd of u\' / (I U) between 0.85 and 1', sd > 0.85 && sd < 1.0, out);
}
for (const gustiness of [0.3, 0.4]) {
  const I = Math.min(GUST.iPerGust * gustiness, 0.35), Gs = [];
  for (let w = 0; w < 40; w++) {
    const c = w * 53.7, t0 = w * 600, N = 600 * hz, avgN = 3 * hz, sp = new Float64Array(N);
    let mean = 0;
    for (let i = 0; i < N; i++) { sp[i] = U * Math.max(1 + I * gu(-U * (t0 + i / hz), c), 0.2); mean += sp[i] / N; }
    let run = 0, best = 0;
    for (let i = 0; i < N; i++) { run += sp[i]; if (i >= avgN) run -= sp[i - avgN]; if (i >= avgN - 1) best = Math.max(best, run / avgN); }
    Gs.push(best / mean);
  }
  const G = Gs.reduce((a, b) => a + b, 0) / Gs.length;
  out['gust' + gustiness] = { I: +I.toFixed(3), G: +G.toFixed(3) };
  if (gustiness === 0.3 || gustiness === 0.4) check(`gust factor at gustiness ${gustiness} (I ${I.toFixed(3)}) in 1.35..1.65`, G > 1.35 && G < 1.65, out['gust' + gustiness]);
}
{ // the variance in decades of wavelength against Kaimal's share
  const kaimal = (k0, k1) => { const F = kap => -((1 + 6 * kap) ** (-2 / 3)); return F(k1 * GUST.L / (2 * Math.PI)) - F(k0 * GUST.L / (2 * Math.PI)); };
  const bands = [[24, 100], [100, 340], [340, 3400]], rows = [];
  let ok = true;
  for (const [l0, l1] of bands) {
    const k0 = 2 * Math.PI / l1, k1 = 2 * Math.PI / l0;
    let v = 0; for (const m of M) { const k = Math.hypot(m[0], m[1]); if (k >= k0 && k < k1) v += m[2] * m[2] / 2; }
    const want = kaimal(k0, k1); rows.push([l0, l1, +v.toFixed(3), +want.toFixed(3)]);
    if (Math.abs(v - want) > 0.25 * want) ok = false;
  }
  out.bands = rows;
  check('spectrum: each decade of wavelength holds Kaimal\'s share, within 25 %', ok, rows);
}
{ // frame rate: the gust at a spot after 7 s of drift, stepped at 30 and at 60 Hz
  let d30 = 0, d60 = 0; for (let i = 0; i < 7 * 30; i++) d30 += U / 30; for (let i = 0; i < 7 * 60; i++) d60 += U / 60;
  check('rate: the same gust at 30 and 60 Hz', Math.abs(gu(-d30, 5) - gu(-d60, 5)) < 1e-9, { d30, d60 });
}
{ // the CPU's gustAt is the shader's own sum (round W6: what feels the wind on the CPU reads it)
  const x = 333, z = 477, dx = 900, dz = 150, wx = 9, wz = -4, bl = Math.hypot(wx, wz), ax = x - dx, az = z - dz;
  const a = (ax * wx + az * wz) / bl, c = (-ax * wz + az * wx) / bl, want = Math.max(1 + Math.min(GUST.iPerGust * 0.4, 0.35) * gu(a, c), 0.2);
  check('gustAt: the shader\'s gust at a spot', Math.abs(gustAt(x, z, wx, wz, 0.4, dx, dz) - want) < 1e-12, { got: gustAt(x, z, wx, wz, 0.4, dx, dz), want });
}
console.log(JSON.stringify(out));
if (fails.length) { console.log('FAILED: ' + fails.join('; ')); process.exit(1); }
console.log('gusts: all pass');
