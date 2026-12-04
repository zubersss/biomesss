// The menu's Reset restores the new clouds at once (clouds-new): the cells of the cloud body that hold cloud, before
// Reset and 20 drawn frames after it (the near sky must not be left empty while the cloud grows back).
// node tools/phys.cjs tools/tests/cloud-reset.js --url "?place=prairie&nogov&nofolk" --w 320 --h 180
const sim = g.engine.sim, dev = sim.device, f = sim.fields.CV, N = f.n, L = f.depth;
const buf = dev.createBuffer({ size: N * 4 * N * L, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
const cells = async () => {
  const enc = dev.createCommandEncoder();
  enc.copyTextureToBuffer({ texture: f.tex[f.curAt(sim.steps, sim.schedule)] }, { buffer: buf, bytesPerRow: N * 4, rowsPerImage: N }, [N, N, L]);
  dev.queue.submit([enc.finish()]); await buf.mapAsync(GPUMapMode.READ);
  const d = new Uint8Array(buf.getMappedRange()); let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 20) n++; buf.unmap(); return n;
};
g.pause(true); await h.show(30);
const before = await cells();
document.querySelector('#menu [data-act="reset"]').click();
await h.show(20);
const after = await cells();
return { before, after, ok: after > before * 0.6 };
