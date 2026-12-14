// Ice under load (physics round F5), on the lab pond: ice 1.5 cm thick (under the 2.1 cm that bears 80 kg) and 6 cm
// thick (over the 4.8 cm that is safe, with room for the lab's warm air to melt some) laid on the water in two places; the player's foot put on each for 10 steps.
// The thin sheet gives way (its ice becomes water), the thick one holds. And (F6) a 3 cm sheet, between Gold's failing
// 2.1 and safe 4.8 cm, holds but cracks round the foot (the fine window's -w on ice).
// node tools/phys.cjs tools/tests/ice-load.js --port 8130 --url "?place=lab&nofolk&nogov&unroll=0" --w 640 --h 360
// Add &iceload=0 for ice that bears anything. Exits 1 when it fails.
if (g.map.meta.id !== 'lab') throw Error('Use ?place=lab');
const sim = g.engine.sim, dev = g.gpu.device, n = g.map.n, cell = g.map.cell, out = {}, fails = [];
const want = (name, ok, info) => { if (!ok) fails.push(name + ' ' + JSON.stringify(info)); };
g.world.wind = [0.01, 0]; g.world.gust = 0; g.world.rain = 0;
h.clearBrushes();
const f16 = v => { const f = new Float32Array(1), u = new Uint32Array(f.buffer); f[0] = v; const x = u[0], s = (x >>> 16) & 0x8000; let e = ((x >>> 23) & 0xff) - 127 + 15, m = x & 0x7fffff; if (e <= 0) return s; if (e >= 31) return s | 0x7c00; return s | (e << 10) | (m >>> 13); };
await h.stand(420, 660, 0, 0.6, 10); await h.run(30);
const spots = { thin: [409.5, 640.5, 0.015], thick: [427.5, 640.5, 0.06], bends: [418.5, 628.5, 0.03] };      // (cell centres, 9 m apart)
const V0 = await h.read('V');
for (const [, [x, z, ice]] of Object.entries(spots)) {
  // (over 3 x 3 cells, so that what is read between cell centres round the middle one is the same sheet)
  const i = Math.floor(x / cell) - 1, j = Math.floor(z / cell) - 1, d = new Uint16Array(9 * 4);
  for (let b = 0; b < 3; b++) for (let a = 0; a < 3; a++) { const k = ((j + b) * n + i + a) * 4; d.set([f16(0), f16(0), f16(ice), f16(V0[k + 3])], (b * 3 + a) * 4); }
  for (const t of sim.fields.V.tex) dev.queue.writeTexture({ texture: t, origin: [i, j] }, d, { bytesPerRow: 24 }, [3, 3]);
}
const iceAt = (V, x, z) => V[(Math.floor(z / cell) * n + Math.floor(x / cell)) * 4 + 2];
const D0 = await h.read('D');
for (const [name, [x, z, ice]] of Object.entries(spots)) {
  g.player.onGround = true; g.world.footX = x + 0.1; g.world.footZ = z - 0.1; g.world.footDown = 1;
  await h.run(10);
  const V = await h.read('V');
  const Fi = await h.read('Fi'), cx = Math.floor((x + 0.1) / 0.25), cz = Math.floor((z - 0.1) / 0.25), t = (((cz % 512) + 512) % 512) * 512 + (((cx % 512) + 512) % 512);
  out[name] = { laid: ice, depth: +D0[Math.floor(z / cell) * n + Math.floor(x / cell)].toFixed(2), after: +iceAt(V, x, z).toFixed(4), cracks: +Math.max(-Fi[t * 4 + 3], 0).toFixed(3) };
}
g.world.footX = g.world.footZ = -1e4; g.world.footDown = 0;
want('the thin sheet gives way under the foot', out.thin.after < 0.001, out);
want('the thick one holds (some of it may melt in the lab\'s warm air)', out.thick.after > 0.05, out);
want('the thick one does not crack', out.thick.cracks < 0.05, out);
want('the 3 cm sheet holds and cracks under the foot', out.bends.after > 0.02 && out.bends.cracks > 0.3, out);
// the player (F5's review): with the game running, put on a 4 cm sheet over 1.2 m of water it stands on the sheet at
// the water's surface; on a 1.8 cm sheet the sheet breaks and the player is in the water (until the review: on the bed
// under any sheet). Its feet against the surface and the bed after 3 s of drawn frames.
{
  const Vp = await h.read('V'), Dp = await h.read('D'), Hp = await h.read('H');
  const lay = (x, z, ice) => { const i = Math.floor(x / cell) - 1, j = Math.floor(z / cell) - 1, d = new Uint16Array(9 * 4); for (let b = 0; b < 3; b++) for (let a = 0; a < 3; a++) { const k = ((j + b) * n + i + a) * 4; d.set([f16(0), f16(0), f16(ice), f16(Vp[k + 3])], (b * 3 + a) * 4); } for (const t of sim.fields.V.tex) dev.queue.writeTexture({ texture: t, origin: [i, j] }, d, { bytesPerRow: 24 }, [3, 3]); };
  for (const [name, x, z, ice] of [['onSheet', 436.5, 628.5, 0.04], ['through', 400.5, 628.5, 0.018]]) {
    lay(x, z, ice); const k = Math.floor(z / cell) * n + Math.floor(x / cell), bed = Hp[k], surface = Hp[k] + Dp[k];
    h.look(x, z, 0, 0.5, 6); g.player.y = surface + 0.05;
    await h.show(90);
    out[name] = { sheet: ice, bed: +bed.toFixed(2), surface: +surface.toFixed(2), feet: +g.player.y.toFixed(2), iceAfter: +(await h.read('V'))[k * 4 + 2].toFixed(4) };
    g.pause(true);
  }
  want('on a sheet that bears it, the player stands at the water\'s surface (within 10 cm)', Math.abs(out.onSheet.feet - out.onSheet.surface) < 0.1, out.onSheet);
  want('through a sheet that breaks, the player is in the water (feet 30 cm or more under the surface) and the hole is open', out.through.surface - out.through.feet > 0.3 && out.through.iceAfter <= 0, out.through);
}
out.errors = g.gpu.errors || 0;
want('no GPU errors', !out.errors, out.errors);
out.fails = fails; out.verdict = fails.length ? 'FAILED' : 'ALL PASS';
return out;
