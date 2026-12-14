// Round L2, the Fire power in still air: a flame tapped on the ground near the start (litter under the crowns in the
// jungle and the snow forest, grass in the open elsewhere) must show a fire for its life, however slowly Rothermel says
// it creeps. Counts the cells burning at 2, 5, 10, 15, 20 and 40 s and the peak; pictures at 5 and 15 s.
//   node tools/phys.cjs tools/tests/fire-calm-biomes.js --port 8130 --url "?place=jungle&nofolk&nogov&unroll=0" --out shot.png --w 640 --h 360
const n = g.map.n, cell = g.map.cell, pl = g.player;
g.world.windBase = [0, 0]; g.world.wind = [0, 0]; g.world.gust = 0; g.weather.gust = 0;
await h.run(60);
const S0 = await h.read('S'), X0 = await h.read('X');
// the nearest cell with fuel to burn, not under water, within 60 m of the start
let best = null;
for (let dz = -60; dz <= 60; dz += 3) for (let dx = -60; dx <= 60; dx += 3) {
  const x = pl.x + dx, z = pl.z + dz, c = Math.floor(z / cell) * n + Math.floor(x / cell);
  if (S0[c * 4 + 2] + X0[c * 4 + 1] > 0.3 && (!best || Math.hypot(dx, dz) < best.d)) best = { x, z, d: Math.hypot(dx, dz), c };
}
if (!best) return { pass: false, why: 'no fuel near the start' };
const out = { place: g.map.meta.id, site: [Math.round(best.x), Math.round(best.z)], fuel: +S0[best.c * 4 + 2].toFixed(2), canopy: +X0[best.c * 4 + 1].toFixed(2), wet: +S0[best.c * 4].toFixed(2), humidity: g.world.sky.humidity, at: [] };
h.brush(0, { kind: 2, x: best.x, z: best.z, r: 3, s: 9000 }); await h.run(10); h.clearBrushes();
let peakAll = 0, t0 = 0;
for (const t of [2, 5, 10, 15, 20, 40]) {
  await h.run(Math.round((t - t0) * 30)); t0 = t;
  const S = await h.read('S'); let burning = 0, peak = 0;
  for (let dz = -30; dz <= 30; dz += 3) for (let dx = -30; dx <= 30; dx += 3) { const c = Math.floor((best.z + dz) / cell) * n + Math.floor((best.x + dx) / cell); const f = S[c * 4 + 3]; if (f > 0.1) burning++; peak = Math.max(peak, f); }
  peakAll = Math.max(peakAll, peak); out.at.push({ t, burning, peak: +peak.toFixed(2) });
  if (t === 5 || t === 15) { await h.stand(best.x - 8, best.z + 8, 2.4, 0.4, 8); await h.shot('t' + t); }
}
// the Fire power held (heat 2000 a second over 6 m, 3 s) on fuel 40 m away: what shows while it is held and after
{ const hx = best.x + 40, hz = best.z; const count = async () => { const S = await h.read('S'); let b = 0, pk = 0;
    for (let dz = -15; dz <= 15; dz += 3) for (let dx = -15; dx <= 15; dx += 3) { const c = Math.floor((hz + dz) / cell) * n + Math.floor((hx + dx) / cell); if (S[c * 4 + 3] > 0.1) b++; pk = Math.max(pk, S[c * 4 + 3]); } return { burning: b, peak: +pk.toFixed(2) }; };
  h.brush(1, { kind: 2, x: hx, z: hz, r: 6, s: 2000, mode: 1 }); await h.run(45); out.held = { t1_5: await count() }; await h.run(45); out.held.t3 = await count();
  h.clearBrushes(); await h.run(150); out.held.after5 = await count(); }
out.pass = !g.gpu.errors && out.at[out.at.length - 1].burning > 0;
out.errors = g.gpu.errors;
return out;
