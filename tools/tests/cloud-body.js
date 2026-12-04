// The cloud body's volume read back (clouds-new): per channel the largest value, and the column with the most cloud
// layer by layer (cloud, murk, optical depth to the sun, from above), after ?steps= steps (default 60).
// node tools/phys.cjs tools/tests/cloud-body.js --url "?place=prairie&nogov"
const prm = new URLSearchParams(location.search);
g.pause(true); await h.run(+(prm.get('steps') || 60));
const sim = g.engine.sim, f = sim.fields.CV, dev = sim.device;
const tex = f.tex[f.curAt(sim.steps, sim.schedule)];
const N = f.n, L = f.depth, bpr = N * 4;
const buf = dev.createBuffer({ size: bpr * N * L, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
const enc = dev.createCommandEncoder(); enc.copyTextureToBuffer({ texture: tex }, { buffer: buf, bytesPerRow: bpr, rowsPerImage: N }, [N, N, L]);
dev.queue.submit([enc.finish()]); await buf.mapAsync(GPUMapMode.READ);
const d = new Uint8Array(buf.getMappedRange());
const mx = [0, 0, 0, 0]; let best = -1, bs = 0, cells = 0;
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
  let s = 0;
  for (let k = 0; k < L; k++) { const o = ((k * N + j) * N + i) * 4; for (let c = 0; c < 4; c++) mx[c] = Math.max(mx[c], d[o + c]); s += d[o]; if (d[o] > 20) cells++; }
  if (s > bs) { bs = s; best = j * N + i; }
}
const col = [];
for (let k = 0; k < L; k++) { const o = ((k * N + ((best / N) | 0)) * N + best % N) * 4; col.push([d[o], d[o + 1], d[o + 2], d[o + 3]].join(',')); }
const cp = g.engine._cpData;
return { max: mx, cloudyCells: cells, col: col.join(' | '), band: g.engine.cloudBand, cp: Array.from(cp).map(x => +x.toFixed(1)), seeds: { lo: g.engine.cloudSeeds.lowest, hi: g.engine.cloudSeeds.highest } };
