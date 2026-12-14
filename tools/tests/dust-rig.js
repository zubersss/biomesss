// Sand and dust, two sizes (round G7, game/fines.js) on the lab's dunes: a 20 m/s wind for 60 s, then calm for 60 s.
// Every 15 s: the fine dust that hangs (m3 of the bed's sand), its layer's mean depth, the thickest column's load and
// how far one would see through it (Koschmieder, 0.6 m2/g), and the sand in all (the bed's, the saltating, the dust).
// The dust must come up only with the saltation, still hang a minute after the wind drops, and nothing be made or
// lost. Before / after: add &fines=0 (then there is no dust).
// node tools/phys.cjs tools/tests/dust-rig.js --port 8130 --url "?place=lab&nofolk&nogov&unroll=0" --out /tmp/dust.png --w 640 --h 360
g.pause(true);
const { engine, world, gpu, powers, map } = g, { sim } = engine;
if (map.meta.id !== 'lab') throw Error('Use ?place=lab');
const n = map.n, cell = map.cell, A = cell * cell, out = {}, fails = [], dev = gpu.device, on = !!sim.words.fines;
const want = (name, ok, info) => { if (!ok) fails.push(name + ' ' + JSON.stringify(info)); };
sim.setSchedule(2); sim.reset(); powers.reset(); h.clearBrushes(); world.time = 0; world.dt = 1 / 30; world.rain = 0; world.gust = 0;
world.wind = [0.01, 0]; await h.run(16);
// (the dust's words, read back: two 16-bit floats a cell, load in um of the bed's sand and the layer's depth in m)
const half = b => { const s = b & 0x8000 ? -1 : 1, e = (b >> 10) & 31, m = b & 1023; return e === 0 ? s * m * 2 ** -24 : e === 31 ? NaN : s * (1 + m / 1024) * 2 ** (e - 15); };
async function dust() {
  if (!on) return { m3: 0, depth: 0, top: 0, sight: Infinity };
  const w = sim.words.fines, rb = dev.createBuffer({ size: w.bytes, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
  const enc = dev.createCommandEncoder(); enc.copyBufferToBuffer(w.old(sim.steps, sim.schedule), 0, rb, 0, w.bytes); dev.queue.submit([enc.finish()]);
  await rb.mapAsync(GPUMapMode.READ); const u = new Uint32Array(rb.getMappedRange().slice(0)); rb.unmap(); rb.destroy();
  let m = 0, mh = 0, top = 0, topH = 1, bad = 0;
  for (let k = 0; k < n * n; k++) { const L = half(u[k] & 0xffff), H = half(u[k] >>> 16); if (!Number.isFinite(L) || !Number.isFinite(H)) { bad++; continue; } m += L; mh += L * H; if (L > top) { top = L; topH = H; } }
  const c = top * 1e-6 * 1600 / Math.max(topH, 2);
  return { m3: m * 1e-6 * A, depth: m > 0 ? mh / m : 0, top, topDepth: topH, sight: c > 0 ? 3.9 / (600 * c) : Infinity, bad };
}
const sandAll = async () => { const L = await h.read('L'), Aa = await h.read('A'); let s = 0; for (let k = 0; k < n * n; k++) s += L[k * 4] * A + Aa[k * 4] / 1000 * A; return s; };
const row = async t => { const d = await dust(), s = await sandAll(); return { t, dustM3: +d.m3.toFixed(3), depthM: +d.depth.toFixed(0), thickestUm: +d.top.toFixed(2), sightM: +d.sight.toFixed(0), sandM3: +s.toFixed(2), allM3: s + d.m3, bad: d.bad || 0 }; };
const series = [await row(0)];
const s0 = series[0].allM3;
world.wind = [20, 0];
for (let t = 15; t <= 60; t += 15) { await h.run(15 * 30); series.push(await row(t)); }
h.look(640, 470, 0, 0.3, 40); await h.shot('storm');
world.wind = [0.01, 0];
for (let t = 75; t <= 120; t += 15) { await h.run(15 * 30); series.push(await row(t)); }
await h.shot('after');
for (const r of series) { r.changePct = +(100 * (r.allM3 - s0) / s0).toFixed(4); delete r.allM3; }
out.series = series;
const at60 = series.find(r => r.t === 60), at120 = series.find(r => r.t === 120);
if (on) {
  want('the storm raises dust', at60.dustM3 > 0, at60);
  want('a minute after the wind drops, most of it still hangs (over 80 %)', at120.dustM3 > 0.8 * at60.dustM3, { at60, at120 });
  want('nothing made or lost (sand, saltation and dust, within 0.01 %)', series.every(r => Math.abs(r.changePct) < 0.01), series);
  want('every word a number', series.every(r => r.bad === 0), series);
}
out.fines = on; out.errors = gpu.errors || 0; want('no GPU errors', !out.errors, out.errors);
out.fails = fails; out.verdict = fails.length ? 'FAILED' : 'ALL PASS';
return out;
