// Ice under load (physics round F5), on the lab pond: ice 1.5 cm thick (under the 2.1 cm that bears 80 kg) and 5 cm
// thick (over the 4.8 cm that is safe) laid on the water in two places; the player's foot put on each for 10 steps.
// The thin sheet gives way (its ice becomes water), the thick one holds.
// node tools/phys.cjs tools/tests/ice-load.js --port 8130 --url "?place=lab&nofolk&nogov&unroll=0" --w 640 --h 360
// Add &iceload=0 for ice that bears anything. Exits 1 when it fails.
if (g.map.meta.id !== 'lab') throw Error('Use ?place=lab');
const sim = g.engine.sim, dev = g.gpu.device, n = g.map.n, cell = g.map.cell, out = {}, fails = [];
const want = (name, ok, info) => { if (!ok) fails.push(name + ' ' + JSON.stringify(info)); };
g.world.wind = [0.01, 0]; g.world.gust = 0; g.world.rain = 0;
h.clearBrushes();
const f16 = v => { const f = new Float32Array(1), u = new Uint32Array(f.buffer); f[0] = v; const x = u[0], s = (x >>> 16) & 0x8000; let e = ((x >>> 23) & 0xff) - 127 + 15, m = x & 0x7fffff; if (e <= 0) return s; if (e >= 31) return s | 0x7c00; return s | (e << 10) | (m >>> 13); };
await h.stand(420, 660, 0, 0.6, 10); await h.run(30);
const spots = { thin: [414, 640, 0.015], thick: [426, 640, 0.05] };
const V0 = await h.read('V');
for (const [, [x, z, ice]] of Object.entries(spots)) {
  const i = Math.floor(x / cell), j = Math.floor(z / cell), k = (j * n + i) * 4;
  const d = new Uint16Array([f16(0), f16(0), f16(ice), f16(V0[k + 3])]);
  for (const t of sim.fields.V.tex) dev.queue.writeTexture({ texture: t, origin: [i, j] }, d, { bytesPerRow: 8 }, [1, 1]);
}
const iceAt = (V, x, z) => V[(Math.floor(z / cell) * n + Math.floor(x / cell)) * 4 + 2];
const D0 = await h.read('D');
for (const [name, [x, z, ice]] of Object.entries(spots)) {
  g.player.onGround = true; g.world.footX = x + 0.2; g.world.footZ = z - 0.3; g.world.footDown = 1;
  await h.run(10);
  const V = await h.read('V');
  out[name] = { laid: ice, depth: +D0[Math.floor(z / cell) * n + Math.floor(x / cell)].toFixed(2), after: +iceAt(V, x, z).toFixed(4) };
}
g.world.footX = g.world.footZ = -1e4; g.world.footDown = 0;
want('the thin sheet gives way under the foot', out.thin.after < 0.001, out);
want('the thick one holds (some of it may melt in the lab\'s warm air)', out.thick.after > 0.04, out);
out.errors = g.gpu.errors || 0;
want('no GPU errors', !out.errors, out.errors);
out.fails = fails; out.verdict = fails.length ? 'FAILED' : 'ALL PASS';
return out;
