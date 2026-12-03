// The far light over the whole world, as four pictures side by side: sunlit (all land casting), sunlit (only land
// beyond the window casting), open sky, ridges and gullies. The window is outlined.
// node tools/phys.cjs tools/tests/far-light-map.js --url "?place=snow&nogov" --out shots/farmap.png --w 1600 --h 420
const fl = g.engine.farLight, dev = g.engine.device, n = fl.n;
g.pause(true); await h.run(3);
const rb = dev.createBuffer({ size: n * n * 4, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
const enc = dev.createCommandEncoder(); enc.copyBufferToBuffer(fl.buf, 0, rb, 0, n * n * 4); dev.queue.submit([enc.finish()]);
await rb.mapAsync(GPUMapMode.READ); const d = new Uint8Array(rb.getMappedRange().slice(0)); rb.unmap();
const s = Math.floor(Math.min(innerWidth / 4, innerHeight)), cv = document.createElement('canvas'); cv.width = s * 4; cv.height = s;
cv.style.cssText = 'position:fixed;left:0;top:0;z-index:99999;background:#000'; document.body.appendChild(cv);
const cx = cv.getContext('2d'), img = cx.createImageData(s * 4, s), stats = [0, 0, 0, 0];
for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
  const k = (Math.floor(y * n / s) * n + Math.floor(x * n / s)) * 4;
  for (let c = 0; c < 4; c++) { const o = (y * s * 4 + c * s + x) * 4, v = d[k + c]; img.data[o] = img.data[o + 1] = img.data[o + 2] = v; img.data[o + 3] = 255; }
}
for (let k = 0; k < n * n; k++) for (let c = 0; c < 4; c++) stats[c] += d[k * 4 + c] / 255 / (n * n);
cx.putImageData(img, 0, 0);
const wp = g.engine.worldPos; cx.strokeStyle = '#f00';
for (let c = 0; c < 4; c++) cx.strokeRect(c * s + wp[0] / wp[2] * s, wp[1] / wp[2] * s, g.map.size / wp[2] * s, g.map.size / wp[2] * s);
await window.__shot('');
return { n, reaches: fl.reaches, relief: fl.relief, ridgeScale: fl.ridgeScale, mean: stats, sun: fl.sun };
