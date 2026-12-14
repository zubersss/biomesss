// Floaters and ripples (physics round F7), on the lab pond.
//   rings   a body afloat bobbing (its rise 0.3 sin(pi t) m/s, as game/folk.js tells U.bobs) for 3 s: the ripples' RMS
//           height 1.5 to 3 m round it (the rings it sends); ?float=0 sends none
//   ride    200 leaves laid on the pond, a splash 3 m off: over the next 2 s, how far each leaf's height strays from its
//           own mean (RMS), against the fine window's ripple height under them: leaves afloat move with it (1.70 mm on
//           1.74 mm); ?float=0 they do not, and jitter 3.1 mm as they fall a step and are set back on the water
// node tools/phys.cjs tools/tests/float-bob.js --port 8130 --url "?place=lab&nofolk&nogov&unroll=0" --w 640 --h 360
if (g.map.meta.id !== 'lab') throw Error('Use ?place=lab');
const sim = g.engine.sim, dev = g.gpu.device, n = g.map.n, cell = g.map.cell, FC = 0.25, FN = 512, out = {}, fails = [];
const want = (name, ok, info) => { if (!ok) fails.push(name + ' ' + JSON.stringify(info)); };
g.world.wind = [0.01, 0]; g.world.gust = 0; g.world.rain = 0; h.clearBrushes();
g.world.footX = g.world.footZ = -1e4; g.world.footDown = 0; g.world.wade = 0;
const X = 420, Z = 640;
await h.stand(X, Z + 20, 0, 0.6, 10); g.world.footX = g.world.footZ = -1e4; await h.run(60);
const fineAt = (x, z) => { const cx = Math.floor(x / FC), cz = Math.floor(z / FC); return ((((cz % FN) + FN) % FN) * FN + (((cx % FN) + FN) % FN)) * 4; };
// rings
g.world.bobs = new Float32Array(8);
for (let s = 0; s < 90; s++) { g.world.bobs.set([X, Z, 0.3 * Math.sin(Math.PI * s / 30), 0.45]); await h.run(1); }
g.world.bobs.fill(0);
{ const Fi = await h.read('Fi'); let s2 = 0, c = 0; for (let a = 0; a < 64; a++) for (const r of [1.5, 2, 2.5, 3]) { const k = fineAt(X + r * Math.cos(a * Math.PI / 32), Z + r * Math.sin(a * Math.PI / 32)); if (Fi[k + 2] > 2048) continue; s2 += Fi[k + 1] ** 2; c++; } out.rings = { rmsMm: +(1000 * Math.sqrt(s2 / Math.max(c, 1))).toFixed(2) }; }
await h.run(150);
// ride
const D = await h.read('D'), at = (x, z) => Math.floor(z / cell) * n + Math.floor(x / cell);
const N = 200, first = sim.particleCount - N, data = new Float32Array(N * 8);
for (let i = 0; i < N; i++) { const a = i * 2.39996, r = 4 * Math.sqrt((i + 0.5) / N), x = X + r * Math.cos(a), z = Z + r * Math.sin(a); data.set([x, g.map.solidAt(x, z) + D[at(x, z)] + 0.03, z, 60, 0, 0, 0, 3.5], i * 8); }
dev.queue.writeBuffer(sim.particleBuf, first * 32, data);
await h.run(10);
const level = g.map.solidAt(X, Z) + D[at(X, Z)];
const sp = g.world.splashes; sp.a.fill(0); sp.add(X + 3, Z, 8, 1);
let s2 = 0, c = 0;
const read = async () => { const bytes = N * 32, buf = dev.createBuffer({ size: bytes, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST }); const enc = dev.createCommandEncoder(); enc.copyBufferToBuffer(sim.particleBuf, first * 32, buf, 0, bytes); dev.queue.submit([enc.finish()]); await buf.mapAsync(GPUMapMode.READ); const p = new Float32Array(buf.getMappedRange().slice(0)); buf.unmap(); buf.destroy(); return p; };
// (each leaf against its own mean height over the 2 s: the pond's level differs a little across 8 m, the ripples are what
// move a leaf up and down where it lies)
const ys = Array.from({ length: N }, () => []);
let fs2 = 0, fc = 0;
for (let s = 0; s < 60; s++) { await h.run(1); sp.step(g.world.dt); if (s % 6) continue; const p = await read(), Fi = await h.read('Fi'); for (let i = 0; i < N; i++) if (p[i * 8 + 3] > 0 && Math.abs(p[i * 8 + 1] - 0.03 - level) < 0.5) { ys[i].push(p[i * 8 + 1]); const fy = Fi[fineAt(p[i * 8], p[i * 8 + 2]) + 1]; fs2 += fy * fy; fc++; } }
out.ripplesUnderMm = +(1000 * Math.sqrt(fs2 / Math.max(fc, 1))).toFixed(2);
for (const y of ys) { if (y.length < 5) continue; const m = y.reduce((a, b) => a + b, 0) / y.length; for (const v of y) { s2 += (v - m) ** 2; c++; } }
out.ride = { rmsMm: +(1000 * Math.sqrt(s2 / Math.max(c, 1))).toFixed(2), samples: c };
want('a bobbing body sends rings (RMS over 1 mm 1.5-3 m out)', out.rings.rmsMm > 1, out);
want('leaves afloat move with the ripples under them (their RMS within 25% of the water\'s there)', Math.abs(out.ride.rmsMm / Math.max(out.ripplesUnderMm, 1e-6) - 1) < 0.25 && out.ripplesUnderMm > 0.5 && out.ride.samples > 500, out);
out.errors = g.gpu.errors || 0;
want('no GPU errors', !out.errors, out.errors);
out.fails = fails; out.verdict = fails.length ? 'FAILED' : 'ALL PASS';
return out;
