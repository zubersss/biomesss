// Heat that drifts (physics round W5): ground held hot by a heat brush (r 12 m) at (200, 384) on the lab in a steady
// 12 m/s wind from the west, for 20 s. The rising heat in wind.w (m/s) along the row through the brush: its mean over
// the 60 m down wind of the brush's rim (the trail), how far down wind it stays over 3 m/s, and the most of it over
// the brush. (The grass the brush lights burns down wind too, a front some 110 to 140 m off after 20 s in either
// build: the trail is what tells the two apart.) Until W5 it stayed over its own cell.
// node tools/phys.cjs tools/tests/wind-plume.js --url "?place=lab&nofolk&nogov&unroll=0" --out shots/plume.png
// Run it on the build before (or with &plume=0) to compare; it exits 1 when it fails (not on the old build: there it
// only reports).
if (g.map.meta.id !== 'lab') throw Error('Use ?place=lab');
g.pause(true);
const { engine, world } = g;
world.wind = [12, 0]; world.gust = 0; world.rain = 0; h.clearBrushes();
const X = 200, Z = 384, R = 12;
await h.run(60);
h.brush(0, { kind: 2, x: X, z: Z, r: R, s: 9000 });
await h.run(600);
const w = await h.read('wind'), nw = engine.sim.fields.wind.n, cw = g.map.n * g.map.cell / nw;
const j = Math.floor(Z / cw), row = [];
let reach = 0, peak = 0, bad = 0, trail = 0, nt = 0;
for (let i = 0; i < nw; i++) {
  const x = (i + 0.5) * cw, up = w[(j * nw + i) * 4 + 3];
  if (!Number.isFinite(up)) bad++;
  if (x > X - 30 && x < X + 300) row.push(+up.toFixed(1));
  if (x > X + R && x < X + R + 60) { trail += up; nt++; }
  if (x > X + R && up > 3) reach = Math.max(reach, Math.round(x - X - R));
  if (Math.abs(x - X) < cw) peak = Math.max(peak, up);
}
h.clearBrushes();
const plume = !/(plume|heatadv|windmem)=0/.test(location.search);
return { trail: +(trail / Math.max(nt, 1)).toFixed(1), reach, peakOverFire: +peak.toFixed(1), row, nan: bad, pass: bad === 0 && (!plume || trail / Math.max(nt, 1) > 5) };
