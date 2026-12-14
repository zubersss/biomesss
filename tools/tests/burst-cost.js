// What a downburst costs (physics round W10): the worst the game makes, three storms at once (their gust streams)
// and the held one's downburst (one burst live at most: only the held storm makes them, and the streams hold four).
// Over ?n frames (default 12) each: the three storms' gusts alone, then with the burst. Reported: the GPU stopwatch
// per simulation stage (mean ms, the dearest), their sum, and the stages' cells per ms (the map's cells over the sum).
// The software GPU's times are not the phone's: the ratio between the two rows is what to read.
// node tools/phys.cjs tools/tests/burst-cost.js --url "?place=lab&nofolk&nogov&unroll=0&n=12" --w 320 --h 180
const prm = new URLSearchParams(location.search), E = g.engine, T = E.timer, names = T ? T.names || [] : [], n = +(prm.get('n') || 12);
if (T) T.maxMs = 1e5;
g.pause(true); h.clearBrushes(); g.world.wind = [6, 0]; g.world.gust = 0.3;
const storms = () => { for (let i = 0; i < 3; i++) h.brush(i, { kind: 1, x: 200 + 180 * i, z: 384, r: 200, s: 20, dx: 1, dz: 0, mode: 0.25 }); };
const measure = async () => {
  const acc = new Float64Array(names.length); let k = 0; const prev = T ? T.onResult : null;
  if (T) T.onResult = (f, ms, ...r) => { if (prev) prev(f, ms, ...r); for (let i = 0; i < names.length; i++) acc[i] += ms[i] || 0; k++; };
  await h.show(n);
  if (T) T.onResult = prev;
  const rows = names.map((s, i) => [s, acc[i] / Math.max(k, 1)]).filter(([s]) => /^sim:/.test(s)).sort((a, b) => b[1] - a[1]);
  let sum = 0; for (const [, v] of rows) sum += v;
  return { simMs: +sum.toFixed(2), cellsPerMs: Math.round(g.map.n * g.map.n / Math.max(sum, 1e-6)), top: Object.fromEntries(rows.slice(0, 6).map(([s, v]) => [s, +v.toFixed(3)])) };
};
storms(); await h.run(30);
const without = await measure();
storms(); h.brush(3, { kind: 1, x: 384, z: 384, r: 3 * 120, s: 33.75, dx: 0, dz: 0, mode: 0.375, y: 120 }); await h.run(30);
const withBurst = await measure();
h.clearBrushes();
return { timer: !!T, without, withBurst, ratio: +(withBurst.simMs / Math.max(without.simMs, 1e-6)).toFixed(3), pass: !g.gpu.errors };
