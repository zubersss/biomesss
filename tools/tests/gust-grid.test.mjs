// The gusts the wind grid holds (review of W3): the CPU twin of the wind stage (wind-memory.test.mjs) on open level
// ground in a steady wind with the weather's gustiness, 10 minutes, at 30 and at 60 steps a second. At 16 spots
// across the grid: the 3 s gust over the 10 minutes as a share of the mean speed there (the gust factor), and the
// turbulence intensity (sd / mean of the speed). Over open land the gust factor is 1.4 to 1.6 (Wieringa 1973); the
// two rates must agree within 0.05. Slow (minutes): node tools/tests/gust-grid.test.mjs (exits 1 on a failure)
import { makeGrid, step } from './wind-memory.test.mjs';
import { GUST, gustI } from '../../src/game/gusts.js';
const fails = [], out = {};
const check = (name, ok, info) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : ' ' + JSON.stringify(info))); if (!ok) fails.push(name); };
const N = 64, U = Number(process.env.U || 10), gust = Number(process.env.GUSTINESS || 0.35);
function run(hz) {
  const g = makeGrid(), env = { wind: [U, 0], windBase: [U, 0], gust, terrain: false, drift: [0, 0], hz };
  for (let k = 0; k < N * N; k++) g.w[k * 4] = U;
  const spots = []; for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) spots.push(((8 + 16 * b) * N + 8 + 16 * a) * 4);
  for (let s = 0; s < hz * 60; s++) { step(g, env, 'new'); env.drift[0] += U / hz; }     // (a minute to settle)
  const n = hz * 600, win = hz * 3, series = spots.map(() => new Float32Array(n));
  for (let s = 0; s < n; s++) { step(g, env, 'new'); env.drift[0] += U / hz; spots.forEach((k, i) => { series[i][s] = Math.hypot(g.w[k], g.w[k + 1]); }); }
  let G = 0, I = 0;
  for (const sp of series) {
    let mean = 0; for (const v of sp) mean += v / n;
    let sd = 0; for (const v of sp) sd += (v - mean) ** 2 / n; sd = Math.sqrt(sd);
    let run = 0, best = 0; for (let i = 0; i < n; i++) { run += sp[i]; if (i >= win) run -= sp[i - win]; if (i >= win - 1) best = Math.max(best, run / win); }
    G += best / mean / series.length; I += sd / mean / series.length;
  }
  return { gustFactor: +G.toFixed(3), intensity: +I.toFixed(3) };
}
out.wind = U; out.gustiness = gust; out.iTarget = +gustI(gust).toFixed(3);
out.at30 = run(30);
out.at60 = run(60);
console.log(JSON.stringify(out));
check('the grid holds a gust factor of 1.4 to 1.6 at 30 Hz', out.at30.gustFactor >= 1.4 && out.at30.gustFactor <= 1.6, out);
check('the same at 60 Hz, within 0.05', Math.abs(out.at30.gustFactor - out.at60.gustFactor) <= 0.05, out);
if (fails.length) { console.log('FAILED: ' + fails.join('; ')); process.exit(1); }
console.log('gust-grid: all pass');
