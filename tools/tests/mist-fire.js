// Does a Mist still put out a grass fire once fog only wets the ground as fast as it really does (round G4)? On the
// lab's meadow: a fire lit and left 3 s to spread, then thick fog (0.9) laid over 60 m round it for 8 s; the area
// burning (fire over 0.1) every second, and the wetness under the fog. Before / after: add &powerground=0.
// node tools/phys.cjs tools/tests/mist-fire.js --port 8130 --url "?place=lab&nofolk&nogov&unroll=0" --out /tmp/mf.png --w 640 --h 360
g.pause(true);
const { engine, world, gpu, powers, map } = g, { sim } = engine;
if (map.meta.id !== 'lab') throw Error('Use ?place=lab');
const n = map.n, cell = map.cell, A = cell * cell, out = { rows: [] };
sim.setSchedule(2); sim.reset(); powers.reset(); h.clearBrushes(); world.time = 0; world.dt = 1 / 30; world.wind = [3, 1]; world.rain = 0; world.gust = 0;
world.fogs = null; await h.run(16);
const X = 200, Z = 560;
const state = async () => { const S = await h.read('S'); let burning = 0, wet = 0, k0 = 0;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * n + i, d = Math.hypot((i + 0.5) * cell - X, (j + 0.5) * cell - Z); if (d > 70) continue; if (S[k * 4 + 3] > 0.1) burning += A; if (d < 40) { wet += S[k * 4]; k0++; } }
  return { burningM2: Math.round(burning), meanWet: +(wet / k0).toFixed(3) }; };
h.brush(0, { kind: 2, x: X, z: Z, r: 4, s: 3000, mode: 0 }); await h.run(15); h.clearBrushes();
await h.run(75); out.lit = await state();
world.fogs = new Float32Array([X, Z, 60, 0.9]);
for (let s = 1; s <= 8; s++) { await h.run(30); out.rows.push({ t: s, ...(await state()) }); }
world.fogs = null;
out.errors = gpu.errors || 0;
out.verdict = out.rows[out.rows.length - 1].burningM2 <= 0.1 * Math.max(out.lit.burningM2, 1) ? 'out' : 'still burning';
return out;
