// The new clouds fill the near sky at once (clouds-new): the cells of the cloud body that hold cloud, by quarter of
// its rows (the body is worked a quarter a frame), 24 drawn frames after the load and 24 after the menu's Reset. Each
// quarter at load must hold at least 0.7 of what it holds after Reset (a quarter left empty at load grew back only
// over tens of seconds), and Reset must not leave the sky emptier than the load did.
// node tools/phys.cjs tools/tests/cloud-reset.js --url "?place=prairie&nogov&nofolk" --w 320 --h 180
const sim = g.engine.sim, dev = sim.device, f = sim.fields.CV, N = f.n, L = f.depth;
const buf = dev.createBuffer({ size: N * 4 * N * L, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
const cells = async () => {
  const enc = dev.createCommandEncoder();
  enc.copyTextureToBuffer({ texture: f.tex[f.curAt(sim.steps, sim.schedule)] }, { buffer: buf, bytesPerRow: N * 4, rowsPerImage: N }, [N, N, L]);
  dev.queue.submit([enc.finish()]); await buf.mapAsync(GPUMapMode.READ);
  const d = new Uint8Array(buf.getMappedRange()), q = [0, 0, 0, 0];
  for (let k = 0; k < L; k++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) if (d[((k * N + j) * N + i) * 4] > 20) q[(j / (N / 4)) | 0]++;
  buf.unmap(); return q;
};
g.pause(true); await h.show(24);
const load = await cells();
document.querySelector('#menu [data-act="reset"]').click();
await h.show(24);
const reset = await cells();
const ratio = load.map((v, i) => +(v / Math.max(reset[i], 1)).toFixed(2));
const sum = a => a.reduce((s, v) => s + v, 0);
return { load, reset, ratio, ok: ratio.every(r => r >= 0.7) && sum(reset) >= 0.85 * sum(load) };
