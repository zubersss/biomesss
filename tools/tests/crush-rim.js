// A crush's hollow and its rim (round G4): a Crushing field, 4 g over 12 m, held 5 s on the lab's bare ground, then
// let go 2 s. The profile across it (surface change, m, every 3 m from the middle out to 30 m), the hollow's and the
// rim's volumes, what compaction took (the first 0.5 m of each cell's sinking) and what was pushed out past it. Before / after: add &powerground=0.
// node tools/phys.cjs tools/tests/crush-rim.js --port 8130 --url "?place=lab&nofolk&nogov&unroll=0" --out /tmp/cr.png --w 640 --h 360
g.pause(true);
const { engine, world, gpu, powers, map } = g, { sim } = engine;
if (map.meta.id !== 'lab') throw Error('Use ?place=lab');
const n = map.n, cell = map.cell, A = cell * cell, out = {}, fails = [], on = new URLSearchParams(location.search).get('powerground') !== '0';
const want = (name, ok, info) => { if (!ok) fails.push(name + ' ' + JSON.stringify(info)); };
sim.setSchedule(2); sim.reset(); powers.reset(); h.clearBrushes(); world.time = 0; world.dt = 1 / 30; world.wind = [0.01, 0]; world.rain = 0; world.gust = 0;
await h.run(16);
const X = 440, Z = 420, H0 = await h.read('H');
h.brush(1, { kind: 4, x: X, z: Z, r: 12, s: 4, mode: 1, last: 0 }); await h.run(150); h.clearBrushes(); await h.run(60);
const H1 = await h.read('H');
let hollow = 0, rim = 0, pressedCells = 0, compacted = 0; const prof = [];
for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * n + i, d = Math.hypot((i + 0.5) * cell - X, (j + 0.5) * cell - Z); if (d > 36) continue;
  const c = H1[k] - H0[k]; if (c < 0) { hollow -= c * A; compacted += Math.min(-c, 0.5) * A; } else rim += c * A; if (d < 12) pressedCells++; }
for (let r = 0; r <= 30; r += 3) { const i = Math.floor((X + r) / cell), j = Math.floor(Z / cell), k = j * n + i; prof.push(+(H1[k] - H0[k]).toFixed(2)); }
out.profileEastM = prof; out.hollowM3 = +hollow.toFixed(1); out.rimM3 = +rim.toFixed(1); out.lostToCompactionM3 = +(hollow - rim).toFixed(1);
out.compactionCapM3 = +(0.5 * pressedCells * A).toFixed(1);
// (what the first 0.5 m of each cell's sinking took, and what went past it: that, pushed out, is what the rim must hold)
out.compactedM3 = +compacted.toFixed(1); out.pushedM3 = +(hollow - compacted).toFixed(1); out.rimOverPushed = +(rim / Math.max(hollow - compacted, 1e-6)).toFixed(3);
h.look(X, Z + 28, 0, 0.5, 18); await h.shot('crush');
if (on) {
  // (a150854: 1.02 m in the middle on bare earth, 4 g x the soft factor 0.3 less 0.6; hollow 242 m3, its ring 122)
  want('the hollow is as deep as before (1.02 m in the middle on bare earth)', Math.abs(prof[0] + 1.02) < 0.05, out);
  want('the rim holds what was pushed out past the 0.5 m of compaction (within 10 %)', Math.abs(out.rimOverPushed - 1) <= 0.1, out);
}
out.errors = gpu.errors || 0; want('no GPU errors', !out.errors, out.errors);
out.fails = fails; out.verdict = fails.length ? 'FAILED' : 'ALL PASS';
return out;
