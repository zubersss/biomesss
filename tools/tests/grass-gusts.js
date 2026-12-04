// The grass near the eye leans in gusts (ground-grass port 1): after 60 frames at the prairie's start, the clumps the
// grass stage wrote are read back and the spread of their lean measured: the share of calm clumps (lean under 0.55 x
// the mean) and of gusting ones (over 1.45 x the mean), the mean and the largest lean. Clumps within 1.25 m of the
// foot (pushed aside) and any flattened ones (a trail, a lift) are left out.
// node tools/phys.cjs tools/tests/grass-gusts.js --url "?place=prairie&nogov&nofolk" --w 1204 --h 540 --out shots/gg.png
const E = g.engine, sim = E.sim, dev = E.device;
async function readBuf(buf, bytes) {
  const rb = dev.createBuffer({ size: bytes, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
  const e = dev.createCommandEncoder(); e.copyBufferToBuffer(buf, 0, rb, 0, bytes); dev.queue.submit([e.finish()]);
  await rb.mapAsync(GPUMapMode.READ); const f = new Float32Array(rb.getMappedRange().slice(0)); rb.unmap(); rb.destroy();
  return f;
}
await h.show(60);
const fx = g.world.footX, fz = g.world.footZ;
const a = await readBuf(sim.grassBuf, sim.grassBuf.size);
await h.shot('grass');
const L = []; let live = 0, nan = 0;
for (let k = 0; k < a.length; k += 16) {
  if (!(a[k + 3] > 0)) continue; live++;
  const lx = a[k + 4], lz = a[k + 5];
  if (!Number.isFinite(lx) || !Number.isFinite(lz)) { nan++; continue; }
  if (Math.hypot(a[k] - fx, a[k + 2] - fz) <= 1.25 || a[k + 6] > 0) continue;
  L.push(Math.hypot(lx, lz));
}
const m = L.reduce((s, v) => s + v, 0) / Math.max(L.length, 1);
L.sort((x, y) => x - y);
const pct = q => +L[Math.min(L.length - 1, Math.floor(q * L.length))].toFixed(3);
const calm = L.filter(v => v < 0.55 * m).length / L.length, gust = L.filter(v => v > 1.45 * m).length / L.length, fails = [];
// (before port 1: about 3 % calm and 1-3 % gusting; after: about 34 % and 29 %)
if (!(calm > 0.25)) fails.push('calm ' + calm.toFixed(3)); if (!(gust > 0.18)) fails.push('gusting ' + gust.toFixed(3)); if (nan) fails.push('NaN ' + nan);
return { result: fails.length ? 'FAIL ' + fails.join('; ') : 'PASS', wind: [+g.world.wind[0].toFixed(2), +g.world.wind[1].toFixed(2)], live, used: L.length, nan, mean: +m.toFixed(4),
  calm: +(L.filter(v => v < 0.55 * m).length / L.length).toFixed(3), gust: +(L.filter(v => v > 1.45 * m).length / L.length).toFixed(3),
  max: +L[L.length - 1].toFixed(3), p5: pct(0.05), p50: pct(0.5), p95: pct(0.95) };
