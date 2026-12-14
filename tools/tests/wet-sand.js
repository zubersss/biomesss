// Wet sand (physics round F4), on the lab's dunes: a 3 m heap laid on one cell (slope 1:1 to its neighbours, steeper
// than dry sand's 0.66) with the sand round it dry, damp (40%) and saturated (100%); after 10 s, how steep it still
// stands (its rise over the mean of its four neighbours, per 3 m cell). Dry sand slumps to some 0.55-0.66 (29-33 deg),
// saturated sand flatter still; damp sand holds most of the heap (it may stand to 2.1, 65 deg). Until F4 saturated
// sand held as damp did. (Lab, ?wetsand=0 -> new: dry 0.54 -> 0.54, damp 0.82 -> 0.82, saturated 0.83 -> 0.40)
// node tools/phys.cjs tools/tests/wet-sand.js --port 8130 --url "?place=lab&nofolk&nogov&unroll=0" --w 640 --h 360
// Add &wetsand=0 for the grip as it was. Exits 1 when it fails.
if (g.map.meta.id !== 'lab') throw Error('Use ?place=lab');
const sim = g.engine.sim, dev = g.gpu.device, n = g.map.n, cell = g.map.cell, out = {}, fails = [];
const want = (name, ok, info) => { if (!ok) fails.push(name + ' ' + JSON.stringify(info)); };
g.world.wind = [0.01, 0]; g.world.gust = 0; g.world.rain = 0;
h.clearBrushes();
// f32 -> f16 bits
const f16 = v => { const f = new Float32Array(1), u = new Uint32Array(f.buffer); f[0] = v; const x = u[0], s = (x >>> 16) & 0x8000; let e = ((x >>> 23) & 0xff) - 127 + 15, m = x & 0x7fffff; if (e <= 0) return s; if (e >= 31) return s | 0x7c00; return s | (e << 10) | (m >>> 13); };
const put = (name, i, j, w, vals) => {      // vals(di, dj, old4) -> new 4: written into both copies of the field
  return sim.read(name).then(r => {
    const d = new Uint16Array(w * w * 4);
    for (let b = 0; b < w; b++) for (let a = 0; a < w; a++) { const k = ((j + b) * n + (i + a)) * 4, nv = vals(a, b, [r.data[k], r.data[k + 1], r.data[k + 2], r.data[k + 3]]); for (let c = 0; c < 4; c++) d[(b * w + a) * 4 + c] = f16(nv[c]); }
    for (const t of sim.fields[name].tex) dev.queue.writeTexture({ texture: t, origin: [i, j] }, d, { bytesPerRow: w * 8 }, [w, w]);
  });
};
const H = 7;     // the patch, cells across; the heap in its middle
const cases = [['dry', 0], ['damp', 0.4], ['saturated', 1.0]];
let base = 0;
for (const [name, wet] of cases) {
  const X = 530 + base, Z = 384; base += 45;
  await h.stand(X, Z + 20, 0, 0.6, 20); await h.run(10);
  const i0 = Math.floor(X / cell) - 3, j0 = Math.floor(Z / cell) - 3;
  await put('L', i0, j0, H, (a, b, o) => [a === 3 && b === 3 ? o[0] + 3 : o[0], o[1], o[2], o[3]]);
  await put('S', i0, j0, H, (a, b, o) => [wet, o[1], o[2], o[3]]);
  await h.run(300);
  const Hs = await h.read('H'), S = await h.read('S');
  const k = (j0 + 3) * n + i0 + 3, around = (Hs[k - 1] + Hs[k + 1] + Hs[k - n] + Hs[k + n]) / 4;
  out[name] = { slope: +((Hs[k] - around) / cell).toFixed(3), wetNow: +S[k * 4].toFixed(2) };
}
want('dry sand slumps to its 0.66 (within 0.15)', Math.abs(out.dry.slope - 0.66) < 0.15, out);
want('damp sand holds steeper than 0.75 (it slumps a little in the first steps, before the grip is worked out from the water laid)', out.damp.slope > 0.75, out);
want('saturated sand slumps at least as far as dry (under 0.6)', out.saturated.slope < 0.6, out);
out.errors = g.gpu.errors || 0;
want('no GPU errors', !out.errors, out.errors);
out.fails = fails; out.verdict = fails.length ? 'FAILED' : 'ALL PASS';
return out;
