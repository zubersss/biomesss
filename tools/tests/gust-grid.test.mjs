// The gusts the wind grid holds (review of W3): the CPU twin of the wind stage (wind-memory.test.mjs) on open level
// ground in a steady wind with the weather's gustiness, 10 minutes, at 30 and at 60 steps a second. At 16 spots
// across the grid: the 3 s gust over the 10 minutes as a share of the mean speed there (the gust factor), and the
// turbulence intensity (sd / mean of the speed), and how well the grid's speed there follows the gusts' own field
// (game/gusts.js gustVec; the review of W6-W8). The grid must hold the intensity it is asked for, in step with the
// field, the same at either rate. (Over open land the 3 s gust factor is 1.4 to 1.6, Wieringa 1973; the grid holds
// none of the gusts under 24 m, so its own is a little less.) Slow (minutes): node tools/tests/gust-grid.test.mjs (exits 1 on a failure)
import { makeGrid, step } from './wind-memory.test.mjs';
import { GUST, gustI, gustVec } from '../../src/game/gusts.js';
const fails = [], out = {};
const check = (name, ok, info) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : ' ' + JSON.stringify(info))); if (!ok) fails.push(name); };
const N = 64, gust = Number(process.env.GUSTINESS || 0.35);
let U = Number(process.env.U || 10);
// (weather: the weather's own slow turns and squalls as main.js turnWeather makes them, its clock from 140 s, so the
// ten minutes from 200 s hold two squalls)
const weatherAt = (t, out) => {
  const ph = (t - 200) % 300, sq = t < 200 ? 0 : ph < 8 ? ph / 8 : ph < 33 ? 1 : ph < 48 ? 1 - (ph - 33) / 15 : 0;
  const f = 1 + 0.15 * Math.sin(t / 47 + 1.1) + 0.08 * Math.sin(t / 17.3 + 4) + 0.25 * sq, turn = 0.20 * Math.sin(t / 83 + 0.4) + 0.06 * Math.sin(t / 29) + 0.25 * sq;
  out.wind[0] = U * Math.cos(turn) * f; out.wind[1] = U * Math.sin(turn) * f; out.gust = gust * (1 + 0.6 * sq);
};
function run(hz, weather = false) {
  const g = makeGrid(), env = { wind: [U, 0], windBase: [U, 0], gust, terrain: false, drift: [0, 0], hz };
  let clock = 140; const tick = () => { if (weather) { weatherAt(clock, env); clock += 1 / hz; } env.drift[0] += env.wind[0] / hz; env.drift[1] += env.wind[1] / hz; };
  for (let k = 0; k < N * N; k++) g.w[k * 4] = U;
  const spots = []; for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) spots.push(((8 + 16 * b) * N + 8 + 16 * a) * 4);
  for (let s = 0; s < hz * 60; s++) { tick(); step(g, env, 'new'); }     // (a minute to settle)
  const n = hz * 600, win = hz * 3, series = spots.map(() => new Float32Array(n)), asked = spots.map(() => new Float32Array(n)), gv = [0, 0];
  const CW = 768 / N;
  for (let s = 0; s < n; s++) { tick(); step(g, env, 'new'); spots.forEach((k, i) => {
    series[i][s] = Math.hypot(g.w[k], g.w[k + 1]);
    // (the gusts' own field at the spot's middle: the speed the target asks for there)
    const c = k / 4, x = (c % N + 0.5) * CW, z = (Math.floor(c / N) + 0.5) * CW; gustVec(x, z, U, 0, U, gust, env.drift[0], env.drift[1], gv); asked[i][s] = Math.hypot(U + gv[0], gv[1]);
  }); }
  let G = 0, I = 0, C = 0;
  series.forEach((sp, i) => { const a = asked[i]; let ma = 0, ms = 0; for (let t = 0; t < n; t++) { ma += a[t] / n; ms += sp[t] / n; }
    let sab = 0, saa = 0, sbb = 0; for (let t = 0; t < n; t++) { sab += (a[t] - ma) * (sp[t] - ms); saa += (a[t] - ma) ** 2; sbb += (sp[t] - ms) ** 2; }
    C += sab / Math.sqrt(saa * sbb) / series.length; });
  for (const sp of series) {
    let mean = 0; for (const v of sp) mean += v / n;
    let sd = 0; for (const v of sp) sd += (v - mean) ** 2 / n; sd = Math.sqrt(sd);
    let run = 0, best = 0; for (let i = 0; i < n; i++) { run += sp[i]; if (i >= win) run -= sp[i - win]; if (i >= win - 1) best = Math.max(best, run / win); }
    G += best / mean / series.length; I += sd / mean / series.length;
  }
  return { gustFactor: +G.toFixed(3), intensity: +I.toFixed(3), correlation: +C.toFixed(3) };
}
out.wind = U; out.gustiness = gust; out.iTarget = +gustI(gust).toFixed(3);
out.at30 = run(30);
out.at60 = run(60);
// (and at 25 m/s, at 30 Hz: what the grid loses grows with the wind, GUST.grid)
{ const u0 = U; U = 25; out.at25 = run(30); U = u0; }
// (and with the weather's own turns and squalls on, main.js turnWeather, at 30 Hz: the whole ten minutes' gust factor,
// the grid's gusts and the weather's swings together, is what is measured over open land, 1.4 to 1.6 (the review of
// W6-W8, item 5: 1.485 at 10 m/s and 1.462 at 6, where the weather's 109 s swing lies inside the Kaimal band))
out.weather = run(30, true);
console.log(JSON.stringify(out));
check('the grid holds the turbulence intensity it is asked for (gustI) within 6 %, at 30 and 60 Hz, and at 25 m/s', [out.at30, out.at60, out.at25].every(r => Math.abs(r.intensity / out.iTarget - 1) <= 0.06), out);
check('in step with the gusts\' own field (correlation over 0.8)', out.at30.correlation > 0.8 && out.at60.correlation > 0.8, out);
check('the gust factor the grid holds, 1.3 to 1.6 (the 3 s gusts under 24 m it cannot hold are the plants\' own), the same at 60 Hz within 0.05', out.at30.gustFactor >= 1.3 && out.at30.gustFactor <= 1.6 && Math.abs(out.at30.gustFactor - out.at60.gustFactor) <= 0.05, out);
check('with the weather turning and its squalls: the ten minutes\' gust factor is 1.4 to 1.6 (Wieringa 1973)', out.weather.gustFactor >= 1.4 && out.weather.gustFactor <= 1.6, out.weather);
if (fails.length) { console.log('FAILED: ' + fails.join('; ')); process.exit(1); }
console.log('gust-grid: all pass');
