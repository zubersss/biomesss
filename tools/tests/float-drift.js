// Things that float (physics round F3), on the lab pond: what lies on the water drifts with the current and a few per
// cent of the wind (game/float.js driftStep). Leaves and twigs are laid on the still pond in a steady 5 m/s wind; their
// mean speed downwind over 3 s is measured. A leaf should go at 1.5% of the wind, a twig at 1%, plus the water's
// wind-driven surface current (the stand-in's 2.5%, ?surfdrift= to change it) and the pond's own current (measured).
// node tools/phys.cjs tools/tests/float-drift.js --port 8130 --url "?place=lab&nofolk&nogov&unroll=0" --w 640 --h 360
// Add &float=0 for the drift as it was. Exits 1 when it fails.
if (g.map.meta.id !== 'lab') throw Error('Use ?place=lab');
const sim = g.engine.sim, dev = g.gpu.device, out = {}, fails = [];
const want = (name, ok, info) => { if (!ok) fails.push(name + ' ' + JSON.stringify(info)); };
// (?fdwind= sets the wind, ?surfdrift= the wind round's surface current as a share of it: the stand-in's 2.5% unless set)
const P = new URLSearchParams(location.search), W = +(P.get('fdwind') || 5), SD = P.get('surfdrift') === null ? 0.025 : +P.get('surfdrift');
g.world.wind = [W, 0]; g.world.gust = 0; g.world.rain = 0;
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
await h.run(120);                                  // (they take on their speed: a twig over 1 s, so 4 s)
const p0 = await read(), Va = await h.read('V');
await h.run(90);
const p1 = await read(), Vb = await h.read('V');
// (and against the wind it lies in: the field's own over the pond, some 0.9 of the wind asked; the leeway and the
// surface drift are shares of that)
const Wf = await h.read('wind'), nw = Math.round(Math.sqrt(Wf.length / 4)), wcs = n * cell / nw;
const wAt = (x, z) => (Math.floor(z / wcs) * nw + Math.floor(x / wcs)) * 4;
// (each floater against the water's own current along its path: the field's x speed where it started and where it ended,
// at both times; what is left over the surface drift is its leeway, the review of F6)
const T = 90 * g.world.dt;
const mean = (lo, hi) => { let s = 0, lee = 0, ws = 0, c = 0, bad = 0; for (let i = lo; i < hi; i++) { const k = (first + i) * 8; if (p1[k + 3] <= 0 || p0[k + 3] <= 0) continue; if (!Number.isFinite(p1[k])) { bad++; continue; }
  const u = (Va[at(p0[k], p0[k + 2]) * 4] + Vb[at(p1[k], p1[k + 2]) * 4] + Va[at(p1[k], p1[k + 2]) * 4] + Vb[at(p0[k], p0[k + 2]) * 4]) / 4, sp = (p1[k] - p0[k]) / T;
  const w = (Wf[wAt(p0[k], p0[k + 2])] + Wf[wAt(p1[k], p1[k + 2])]) / 2;
  s += sp; lee += (sp - u - SD * w) / w; ws += w; c++; }
  return { speed: +(s / Math.max(c, 1)).toFixed(3), windThere: +(ws / Math.max(c, 1)).toFixed(2), leeway: +(lee / Math.max(c, 1)).toFixed(4), alive: c, bad }; };
out.leaves = mean(0, N / 2); out.twigs = mean(N / 2, N);
out.expect = { wind: W, surfaceDrift: SD, leaves: +(cur + (0.015 + SD) * W).toFixed(3), twigs: +(cur + (0.01 + SD) * W).toFixed(3) };
want('a leaf\'s leeway, over its own current and the surface drift, is 1.5% of the wind (within 0.2%)', Math.abs(out.leaves.leeway - 0.015) < 0.002 && out.leaves.alive > 100, out);
want('a twig\'s leeway is 1% of the wind (within 0.2%)', Math.abs(out.twigs.leeway - 0.01) < 0.002 && out.twigs.alive > 100, out);
want('a leaf\'s drift beyond its current is 3 to 5% of the wind with the surface current', SD !== 0.025 || (out.leaves.leeway + SD >= 0.03 && out.leaves.leeway + SD <= 0.05), out.leaves);
want('every particle a number', !out.leaves.bad && !out.twigs.bad, out);
out.errors = g.gpu.errors || 0;
want('no GPU errors', !out.errors, out.errors);
out.fails = fails; out.verdict = fails.length ? 'FAILED' : 'ALL PASS';
return out;
