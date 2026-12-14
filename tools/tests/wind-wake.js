// Wind that remembers (physics round "wind"): the wind grid (12 m cells; 64 x 64 on the lab) on four counts.
//   wake    a 25 m/s stream power, 30 m in radius, held 5 s over the lab's dunes in calm air blowing north, then let
//           go: how far past its rim the air runs at over 30 % of its speed while held, and at any time in the
//           20 s after it stops (until round "wind" it was gone within a cell or two)
//   eddy    a steady 12 m/s wind from the west past the lab's hill at (384, 150): after 30 s, for 10 s, the cells
//           of its lee where the air runs back (x below nought) and the slowest of them
//   calm    the air the stream stirred left for 30 s in calm weather: the grid's kinetic energy (sum of u2 / 2 x cell
//           area, m4/s2) every 5 s; it must not grow, and every value must be a number
//   storm   1 minute of a 28.6 m/s gusty storm wind (gust 0.8): the same energy, bounded (the last 30 s's highest
//           under 1.5 times the first 15 s's), no cell over 1.6 x 1.8 x the wind, every value a number
// (cut to the fewest steps that answer: a step of the whole simulation takes about a quarter of a second here)
// Shots: the dust and sand the wake carries, 1.5 s and 4 s after the stream is let go (-wake1, -wake2).
// node tools/phys.cjs tools/tests/wind-wake.js --port 8130 --url "?place=lab&nofolk&nogov&unroll=0" --out shots/wake.png --w 640 --h 360
// Run it on the build before as well: the numbers are what to compare; it exits 1 when it fails.
// (each step of the whole simulation takes about a quarter of a second under SwiftShader, so the parts can be run
// apart: &parts=wake,eddy,storm in the url (wake includes the calm and the shots); all of them by default)
if (g.map.meta.id !== 'lab') throw Error('Use ?place=lab');
g.pause(true);
const { engine, world, gpu } = g, dev = gpu.device, out = {}, fails = [];
const want = (name, ok, info) => { if (!ok) fails.push(name + ' ' + JSON.stringify(info)); };
const nw = engine.sim.fields.wind.n, cw = g.map.n * g.map.cell / nw;
const idx = (x, z) => (Math.min(nw - 1, Math.max(0, Math.floor(z / cw))) * nw + Math.min(nw - 1, Math.max(0, Math.floor(x / cw)))) * 4;
let nan = 0;
const readWind = async () => { const w = await h.read('wind'); for (let k = 0; k < w.length; k++) if (!Number.isFinite(w[k])) { nan++; break; } return w; };
const energy = w => { let e = 0; for (let k = 0; k < nw * nw; k++) e += 0.5 * (w[k * 4] ** 2 + w[k * 4 + 1] ** 2); return e * cw * cw; };
world.rain = 0; h.clearBrushes();
const parts = (new URLSearchParams(location.search).get('parts') || 'wake,eddy,storm').split(',');
const say = m => console.log('row wind-wake: ' + m);

// ---- wake: the stream at (640, 220) blowing north (+z) along the dunes; its rim at z = 250 (out here: the shots
// at the end use them too)
const SX = 640, SZ = 220, SR = 30, SS = 25, rim = SZ + SR;
if (parts.includes('wake')) {
const reach = w => { let far = 0; for (let z = rim + cw / 2; z < 760; z += cw) { let u = 0; for (let x = SX - cw; x <= SX + cw; x += cw) u = Math.max(u, w[idx(x, z) + 1]); if (u > 0.3 * SS) far = Math.max(far, z - rim); } return Math.round(far); };
world.wind = [0.01, 0]; world.gust = 0;
h.look(SX - 70, SZ + 110, Math.PI / 2, 0.25, 30);
await h.run(60);
h.brush(0, { kind: 1, x: SX, z: SZ, r: SR, s: SS, dx: 0, dz: 1, mode: 0 });
await h.run(150);
const held = await readWind();
out.wake = { held: reach(held) };
h.clearBrushes();
let after = 0; const trace = [];
for (let t = 0; t < 40; t++) { await h.run(15); const w = await readWind(); const r = reach(w); after = Math.max(after, r); if (t % 4 === 3) trace.push(r); }
out.wake.after = after; out.wake.trace = trace;
want('wake: the air runs on at over 30 % of the stream 100 m past its rim after it stops', after >= 100, out.wake);

// ---- calm: what the stream stirred, left alone for 2 minutes (from where the wake run ended)
const ec = [];
for (let t = 0; t < 6; t++) { await h.run(150); ec.push(Math.round(energy(await readWind()) / 1e3)); }
out.calm = { energyK: ec };
want('calm: the stirred air settles (energy does not grow)', ec[ec.length - 1] <= Math.max(ec[0], 1) && nan === 0, out.calm);

say('wake and calm done');
}
if (parts.includes('eddy')) {
// ---- eddy behind the hill: 12 m/s from the west
world.wind = [12, 0]; world.gust = 0;
await h.run(900);
let revSum = 0, minU = 99, frames = 0, revMax = 0;
for (let t = 0; t < 10; t++) {
  await h.run(30);
  const w = await readWind(); let r = 0; frames++;
  for (let j = 0; j < nw; j++) for (let i = 0; i < nw; i++) {
    const x = (i + 0.5) * cw, z = (j + 0.5) * cw;
    if (x < 450 || x > 720 || z < 40 || z > 280) continue;
    const u = w[(j * nw + i) * 4]; if (u < 0) r++; minU = Math.min(minU, u);
  }
  revSum += r; revMax = Math.max(revMax, r);
}
out.eddy = { reversedCellsMean: +(revSum / frames).toFixed(2), reversedCellsMost: revMax, slowestU: +minU.toFixed(2) };
want('eddy: the air runs back somewhere in the hill\'s lee', out.eddy.reversedCellsMean >= 1 && out.eddy.slowestU < -0.5, out.eddy);

say('eddy done');
}
if (parts.includes('storm')) {
// ---- storm: 2 minutes of a gusty 28.6 m/s wind
world.wind = [26, 12]; world.gust = 0.8;
const es = [];
for (let t = 0; t < 12; t++) { await h.run(150); es.push(Math.round(energy(await readWind()) / 1e3)); }
out.storm = { energyK: es };
want('storm: bounded', Math.max(...es.slice(6)) <= 1.5 * Math.max(...es.slice(0, 3)), out.storm);
// (and no cell faster than the most the target can ask, 1.6 x 1.8 x the wind: the review of round "wind")
{ const w = await readWind(); let top = 0; for (let k = 0; k < nw * nw; k++) top = Math.max(top, Math.hypot(w[k * 4], w[k * 4 + 1])); out.storm.top = +top.toFixed(1); want('storm: no cell over 1.6 x 1.8 x 28.6 m/s', top <= 1.6 * 1.8 * Math.hypot(26, 12), out.storm); }
say('storm done');
}
out.nanReads = nan;
want('no value that is not a number', nan === 0, { nan });

if (parts.includes('wake')) {
// ---- shots: the wake carrying dust, drawn
world.wind = [0.01, 0]; world.gust = 0;
await h.run(300);
async function frame(shot) { world.time += world.dt; engine.frame(g.scene); await dev.queue.onSubmittedWorkDone(); if (gpu.errors || gpu.lost) throw Error('Frame failed'); if (shot) await window.__shot(shot); }
h.look(SX - 80, SZ + 120, Math.PI / 2, 0.22, 34);
h.brush(0, { kind: 1, x: SX, z: SZ, r: SR, s: SS, dx: 0, dz: 1, mode: 0 });
for (let i = 0; i < 150; i++) await frame();
h.clearBrushes();
for (let i = 0; i < 120; i++) await frame(i === 44 ? 'wake1' : i === 119 ? 'wake2' : null);
}
out.pass = fails.length === 0;
if (fails.length) out.fails = fails;
return out;
