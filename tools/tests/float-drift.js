// Things that float (physics round F3), on the lab pond: what lies on the water drifts with the current and a few per
// cent of the wind (game/float.js driftStep). Leaves and twigs are laid on the still pond in a steady 5 m/s wind; their
// mean speed downwind over 3 s is measured. A leaf should go at 3% of the wind (0.15 m/s), a twig at 2% (0.10), plus
// what the pond's own current does (measured too, from the water's velocity under them).
// node tools/phys.cjs tools/tests/float-drift.js --port 8130 --url "?place=lab&nofolk&nogov&unroll=0" --w 640 --h 360
// Add &float=0 for the drift as it was. Exits 1 when it fails.
if (g.map.meta.id !== 'lab') throw Error('Use ?place=lab');
const sim = g.engine.sim, dev = g.gpu.device, out = {}, fails = [];
const want = (name, ok, info) => { if (!ok) fails.push(name + ' ' + JSON.stringify(info)); };
g.world.wind = [5, 0]; g.world.gust = 0; g.world.rain = 0;
h.clearBrushes();
const X = 420, Z = 640;
await h.stand(X, Z + 25, 0, 0.6, 8);
await h.run(150);
const read = async () => {
  const bytes = sim.particleCount * 32;
  const buf = dev.createBuffer({ size: bytes, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
  const enc = dev.createCommandEncoder(); enc.copyBufferToBuffer(sim.particleBuf, 0, buf, 0, bytes); dev.queue.submit([enc.finish()]);
  await buf.mapAsync(GPUMapMode.READ); const p = new Float32Array(buf.getMappedRange().slice(0)); buf.unmap(); buf.destroy(); return p;
};
// lay them: 200 leaves and 200 twigs on the water within 6 m of the middle, at rest, in the last slots of the pool
const D = await h.read('D'), V = await h.read('V'), n = g.map.n, cell = g.map.cell;
const at = (x, z) => Math.floor(z / cell) * n + Math.floor(x / cell);
const N = 400, first = sim.particleCount - N, data = new Float32Array(N * 8);
for (let i = 0; i < N; i++) {
  const a = i * 2.39996, r = 6 * Math.sqrt((i + 0.5) / N), x = X + r * Math.cos(a), z = Z + r * Math.sin(a);
  const y = g.map.solidAt(x, z) + D[at(x, z)];
  data.set([x, y + 0.03, z, 60, 0, 0, 0, i < N / 2 ? 3.5 : 3.99], i * 8);
}
dev.queue.writeBuffer(sim.particleBuf, first * 32, data);
let cur = 0; for (let i = 0; i < N; i++) { const k = at(data[i * 8], data[i * 8 + 2]); cur += V[k * 4]; } cur /= N;
out.current = +cur.toFixed(3);
await h.run(30);                                   // (they take on their speed)
const p0 = await read();
await h.run(90);
const p1 = await read();
const mean = (lo, hi) => { let s = 0, c = 0, bad = 0; for (let i = lo; i < hi; i++) { const k = (first + i) * 8; if (p1[k + 3] <= 0 || p0[k + 3] <= 0) continue; if (!Number.isFinite(p1[k])) { bad++; continue; } s += p1[k] - p0[k]; c++; } return { speed: +(s / Math.max(c, 1) / (90 * g.world.dt)).toFixed(3), alive: c, bad }; };
out.leaves = mean(0, N / 2); out.twigs = mean(N / 2, N);
out.expect = { leaves: +(cur + 0.03 * 5).toFixed(3), twigs: +(cur + 0.02 * 5).toFixed(3) };
want('leaves drift at the current plus 3% of the wind (within 0.05 m/s)', Math.abs(out.leaves.speed - out.expect.leaves) < 0.05 && out.leaves.alive > 100, out);
want('twigs drift at the current plus 2% of the wind (within 0.05 m/s)', Math.abs(out.twigs.speed - out.expect.twigs) < 0.05 && out.twigs.alive > 100, out);
want('every particle a number', !out.leaves.bad && !out.twigs.bad, out);
out.errors = g.gpu.errors || 0;
want('no GPU errors', !out.errors, out.errors);
out.fails = fails; out.verdict = fails.length ? 'FAILED' : 'ALL PASS';
return out;
