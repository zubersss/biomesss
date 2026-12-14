// One wind for all (physics round W6): a gust crossing a prairie meadow, grass and trees moving together.
//   strip   six frames a second apart, looking across the wind at the player's start (-g0 .. -g5)
//   travel  the gust pattern in the wind grid along the wind through the player: how fast its peaks travel
//           (the cross-correlation of the speed along that line 1 s apart, its best lag over 1 s). The Kaimal gusts
//           ride the air, so about the mean wind
//   steady  no value that is not a number; how much the speed varies along the line (sd / mean)
// node tools/phys.cjs tools/tests/gust-strip.js --url "?place=prairie&nofolk&nogov" --out shots/gust.png --w 640 --h 360
// It runs alone (a heavy map). On ?gusts=0 it reports the old pattern's numbers; it exits 1 only on NaN.
g.pause(true);
const { engine, world, gpu } = g, dev = gpu.device;
const U = 10;
world.windBase = [U, 0]; world.wind = [U, 0]; world.gust = 0.6; world.rain = 0; h.clearBrushes();
const X = g.player.x, Z = g.player.z;
h.look(X, Z - 30, 0, 0.12, 22);
await h.run(150);
const nw = engine.sim.fields.wind.n, cw = g.map.n * g.map.cell / nw, j = Math.max(0, Math.min(nw - 1, Math.floor(Z / cw)));
const line = w => { const a = []; for (let i = 0; i < nw; i++) a.push(Math.hypot(w[(j * nw + i) * 4], w[(j * nw + i) * 4 + 1])); return a; };
let nan = 0;
const read = async () => { const w = await h.read('wind'); for (const v of w) if (!Number.isFinite(v)) { nan++; break; } return line(w); };
async function frame(shot) { world.time += world.dt; engine.frame(g.scene); await dev.queue.onSubmittedWorkDone(); if (gpu.errors || gpu.lost) throw Error('Frame failed'); if (shot) await window.__shot(shot); }
const lines = [await read()];
for (let s = 0; s < 6; s++) {
  for (let i = 0; i < 30; i++) await frame(i === 29 ? 'g' + s : null);
  lines.push(await read());
}
// the best lag (cells) between consecutive lines, by cross-correlation of the deviations, averaged over the pairs
const dev0 = a => { const m = a.reduce((x, y) => x + y, 0) / a.length; return a.map(v => v - m); };
const lags = [];
for (let k = 1; k < lines.length; k++) {
  const a = dev0(lines[k - 1]), b = dev0(lines[k]); let best = -1e9, bl = 0;
  const C = {};
  for (let L = -4; L <= 4; L++) { let c = 0; for (let i = 6; i < nw - 6; i++) c += a[i] * b[i + L]; C[L] = c; if (c > best) { best = c; bl = L; } }
  // (a parabola through the best and its neighbours: the lag to a fraction of a cell)
  const cm = C[bl - 1], cp = C[bl + 1], den = cm === undefined || cp === undefined ? 0 : cm - 2 * best + cp;
  lags.push(+(bl + (den < 0 ? 0.5 * (cm - cp) / den : 0)).toFixed(2));
}
const lag = lags.reduce((x, y) => x + y, 0) / lags.length;
const last = lines[lines.length - 1], mean = last.reduce((x, y) => x + y, 0) / nw, sd = Math.sqrt(last.reduce((x, y) => x + (y - mean) ** 2, 0) / nw);
return { travel: +(lag * cw).toFixed(1), meanWind: U, lags, speedMean: +mean.toFixed(2), sdOverMean: +(sd / mean).toFixed(3), nan, pass: nan === 0 };
