// Gusts with a real spectrum (physics round W3, as the review of W3 left it): game/gusts.js, the field the wind stage
// adds and what the CPU reads (gustVec, windAt).
//   variance    the along-wind gust's sd is I U x the Kaimal variance between 24 m (two cells) and 1 km (the weather's
//               own turns carry the slower): 0.74 of I U (8 % of the variance lies under 24 m, 37 % over 1 km)
//   bands       each band of wavelength holds Kaimal's share of the along-wind variance (within 15 %)
//   free        the field is divergence free (the pressure leaves it be): |div| under 1 % of |curl|
//   shape       gusts are longer along the wind than across it (the along-wind gust's correlation at 60 m along the
//               wind is higher than at 60 m across it)
//   sweep       an hour of the weather's turns (main.js turnWeather) at a spot: the rate the gust changes keeps to the
//               wind's own (rms dg/dt over the last 10 minutes within 30 % of the first's; the review of W3 found it
//               grew without end when the modes were laid on the wind now: 650 m/s at an hour)
//   rate        the gust at a spot depends only on how far the air has drifted: the same at 30 and at 60 Hz
// node tools/tests/gusts.test.mjs (exits 1 on a failure)
import { GUST, GUST_MODES, gustVec, gustI, windAt } from '../../src/game/gusts.js';
const fails = [], out = {};
const check = (name, ok, info) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : ' ' + JSON.stringify(info))); if (!ok) fails.push(name); };
const W = [10, 0], gs = 0.3, I = gustI(gs), U = 10;
const g = (x, z, dx = 0, dz = 0, b = W) => gustVec(x, z, b[0], b[1], U, gs, dx, dz, [0, 0]);
{ let s = 0, s2 = 0, n = 0;
  for (let t = 0; t < 3600 * 3; t += 0.5) { const v = g(37, 91, U * t, 0)[0] / (I * U); s += v; s2 += v * v; n++; }
  out.sdOverIU = +Math.sqrt(s2 / n - (s / n) ** 2).toFixed(3);
  check('variance: along-wind sd is 0.65 to 0.82 of I U', out.sdOverIU > 0.65 && out.sdOverIU < 0.82, out);
}
{ const F = kap => -((1 + 6 * kap) ** (-2 / 3)), rows = []; let ok = true;
  const lo = GUST.L / GUST.lambdaMax, hi = GUST.L / (2 * GUST.cell), edges = [];
  for (let i = 0; i <= GUST.bands; i++) edges.push(Math.exp(Math.log(lo) + (Math.log(hi) - Math.log(lo)) * i / GUST.bands));
  for (let b = 0; b < GUST.bands; b++) {
    let v = 0; for (const m of GUST_MODES) { const kap = Math.hypot(m[0], m[1]) * GUST.L / (2 * Math.PI); if (kap >= edges[b] && kap < edges[b + 1]) v += (m[2] * Math.abs(m[1])) ** 2 / 2; }
    const want = F(edges[b + 1]) - F(edges[b]); rows.push([+(GUST.L / edges[b + 1]).toFixed(0), +(GUST.L / edges[b]).toFixed(0), +v.toFixed(4), +want.toFixed(4)]);
    if (Math.abs(v - want) > 0.15 * want) ok = false;
  }
  out.bands = rows;
  check('bands: each holds Kaimal\'s along-wind share within 15 %', ok, rows);
}
{ let dmax = 0, cmax = 0; const e = 0.5;
  for (let i = 0; i < 200; i++) { const x = i * 13.7, z = i * 7.3;
    const dudx = (g(x + e, z)[0] - g(x - e, z)[0]) / (2 * e), dwdz = (g(x, z + e)[1] - g(x, z - e)[1]) / (2 * e);
    const dwdx = (g(x + e, z)[1] - g(x - e, z)[1]) / (2 * e), dudz = (g(x, z + e)[0] - g(x, z - e)[0]) / (2 * e);
    dmax = Math.max(dmax, Math.abs(dudx + dwdz)); cmax = Math.max(cmax, Math.abs(dwdx - dudz)); }
  out.div = +dmax.toExponential(2); out.curl = +cmax.toExponential(2);
  check('free: divergence under 1 % of the curl', dmax < 0.01 * cmax, out);
}
{ const corr = (ox, oz) => { let s = 0, a2 = 0, b2 = 0; for (let i = 0; i < 4000; i++) { const x = i * 31.1, z = i * 17.9, a = g(x, z)[0], b = g(x + ox, z + oz)[0]; s += a * b; a2 += a * a; b2 += b * b; } return s / Math.sqrt(a2 * b2); };
  out.corrAlong60 = +corr(60, 0).toFixed(3); out.corrAcross60 = +corr(0, 60).toFixed(3);
  check('shape: longer along the wind than across', out.corrAlong60 > out.corrAcross60, out);
}
{ // an hour of main.js's turnWeather (its veers and swells) for a place's wind of 6 m/s from the west-north-west
  const base = [6.0, 1.7], world = { wind: [0, 0], windBase: base, gust: 0.3, drift: new Float32Array(4) }, dt = 1 / 30, rates = [];
  let prev = null, acc = 0, cnt = 0;
  for (let t = 0; t < 3600; t += dt) {
    const f = 1 + 0.15 * Math.sin(t / 47 + 1.1) + 0.08 * Math.sin(t / 17.3 + 4), turn = 0.20 * Math.sin(t / 83 + 0.4) + 0.06 * Math.sin(t / 29), c = Math.cos(turn), s = Math.sin(turn);
    world.wind[0] = (base[0] * c - base[1] * s) * f; world.wind[1] = (base[0] * s + base[1] * c) * f;
    world.drift[2] += world.wind[0] * dt; world.drift[3] += world.wind[1] * dt;
    const w = windAt(world, 500, 500, [0, 0]), gx = w[0] - world.wind[0], gz = w[1] - world.wind[1];
    if (prev) { acc += ((gx - prev[0]) ** 2 + (gz - prev[1]) ** 2) / (dt * dt); cnt++; }
    prev = [gx, gz];
    if (cnt === 600 * 30) { rates.push(Math.sqrt(acc / cnt)); acc = 0; cnt = 0; }
  }
  out.sweep = rates.map(r => +r.toFixed(3));
  check('sweep: the gust changes as fast in the last 10 minutes of an hour as in the first (within 30 %)', rates[rates.length - 1] < 1.3 * rates[0] && rates[rates.length - 1] > 0.7 * rates[0], out.sweep);
}
{ let d30 = 0, d60 = 0; for (let i = 0; i < 7 * 30; i++) d30 += U / 30; for (let i = 0; i < 7 * 60; i++) d60 += U / 60;
  check('rate: the same gust at 30 and 60 Hz', Math.hypot(g(5, 9, d30)[0] - g(5, 9, d60)[0], g(5, 9, d30)[1] - g(5, 9, d60)[1]) < 1e-9, { d30, d60 });
}
console.log(JSON.stringify(out));
if (fails.length) { console.log('FAILED: ' + fails.join('; ')); process.exit(1); }
console.log('gusts: all pass');
