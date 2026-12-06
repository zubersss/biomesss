// The powers' marks on the clouds (CLOUD_EDIT in wgsl/clouds.js): under a cloudy sky, heat held at full burns a hole
// in the clouds over it (the map's burn rises at the stamp, the clouds read the map), a lift gathers cloud (and the
// hole does not fade the faster for it), time turned back heals what is there, the menu's Reset clears it all (the
// clouds stop reading it), and a gale tears cloud thin. Nothing is marked outside the box the engine paints in (and the
// box of one heat mark is small, and its one-texel margin holds no mark). Pictures looking up at the clouds over the heat: before,
// burnt, after Reset.
// node tools/phys.cjs tools/tests/cloud-edits.js --url "?place=prairie&nogov&nofolk" --out shots/ce.png --w 1204 --h 540
const E = g.engine, out = {}, N = 512, ed = E.cloudEdit;
const half = E.sim.constructor.halfTable;
const readEdit = async () => {
  const dev = E.device, buf = dev.createBuffer({ size: N * N * 4, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
  const enc = dev.createCommandEncoder();
  enc.copyTextureToBuffer({ texture: E.editTex }, { buffer: buf, bytesPerRow: N * 4 }, [N, N, 1]);
  dev.queue.submit([enc.finish()]);
  await buf.mapAsync(GPUMapMode.READ);
  const u = new Uint16Array(buf.getMappedRange().slice(0)); buf.unmap(); buf.destroy();
  let bx = 0, by = 0, nb = 0, ng = 0;
  for (let i = 0; i < N * N; i++) { const x = half[u[i * 2]], y = half[u[i * 2 + 1]]; if (x > bx) bx = x; if (y > by) by = y; if (x > 0) nb++; if (y > 0) ng++; }
  // (and nothing marked outside the box the engine paints in: span is the box's spans and first lengths in texels,
  // outside the texels marked outside it)
  let outside = 0; const inSpan = (v, r, n) => { for (let i = 0; i < n; i++) if (((v - r[i * 2]) % N + N) % N < r[i * 2 + 1]) return true; return false; };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x; if ((half[u[i * 2]] > 0 || half[u[i * 2 + 1]] > 0) && !(ed.has && inSpan(x, ed.rx, ed.nx) && inSpan(y, ed.ry, ed.ny))) outside++; }
  // (and the box's one-texel margin holds no mark: a stamp's whole reach lies inside the box, so its rim texels stay 0)
  let edge = 0;
  if (ed.has) {
    const onRim = (v, r, n) => { for (let i = 0; i < n; i++) { const o = ((v - r[i * 2]) % N + N) % N; if (o >= r[i * 2 + 1]) continue; const first = i === 0 && o === 0, last = i === n - 1 && o === r[i * 2 + 1] - 1; if (first || last) return true; } return false; };
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x; if ((half[u[i * 2]] > 0 || half[u[i * 2 + 1]] > 0) && (onRim(x, ed.rx, ed.nx) || onRim(y, ed.ry, ed.ny))) edge++; }
  }
  return { edge, burnMax: +bx.toFixed(3), gatherMax: +by.toFixed(3), burnt: nb, gathered: ng, live: ed.live, boundB: +ed.bx.toFixed(3), boundG: +ed.by.toFixed(3),
    span: ed.has ? [ed.nx, ed.ny, ed.rx[1], ed.ry[1]] : null, outside };
};
// the clouds' flag each frame (r[51]: whether the march reads the map)
const flags = []; const q = E.device.queue, wb = q.writeBuffer.bind(q);
q.writeBuffer = (buf, off, data, ...rest) => { if (buf === E.cloudUBO) flags.push(data[51]); return wb(buf, off, data, ...rest); };
const [sx, sz] = g.map.meta.start, yaw = g.map.meta.startYaw || 0;
// (the powers act 600 m ahead, so that the clouds over them stand in the middle of a picture looking up; and the
// lift 1.4 km to the right of that, clear of the hole)
const hx = sx + Math.sin(yaw) * 600, hz = sz - Math.cos(yaw) * 600, lx = hx + Math.cos(yaw) * 1400, lz = hz + Math.sin(yaw) * 1400;
g.world.sky = g.world.sky || {}; g.world.sky.cloudiness = 1;
g.pause(true); await h.run(6);
await h.stand(sx, sz, yaw, -0.9, 9);
await h.show(8);
out.empty = await readEdit();
out.flagEmpty = flags.slice(-3);
await h.shot('before');
// heat at full, 40 m, for two seconds of frames
h.clearBrushes(); h.brush(0, { x: hx, z: hz, r: 40, kind: 2, s: 3500, mode: 1, last: 1 });
await h.show(60);
out.burnt = await readEdit();
out.flagBurnt = flags.slice(-3);
// a lift away from it gathers cloud; and the hole must not fade the faster for another power being held
h.clearBrushes(); h.brush(0, { x: lx, z: lz, r: 40, kind: 4, s: 3, mode: 3, last: -1 });
await h.show(30);
out.lifted = await readEdit();
h.clearBrushes();
await h.shot('burnt');
// time turned back over the hole heals it
h.brush(0, { x: hx, z: hz, r: 50, kind: 16, s: 1, mode: 2 });
await h.show(50);
out.rewound = await readEdit();
h.clearBrushes();
// heat again, then Reset
h.brush(0, { x: hx, z: hz, r: 40, kind: 2, s: 3500, mode: 1, last: 1 }); await h.show(20); h.clearBrushes();
out.burntAgain = await readEdit();
document.querySelector('#menu [data-act="reset"]').click();
await h.show(3);
out.afterReset = await readEdit();
out.flagAfterReset = flags.slice(-2);
await h.shot('reset');
// a gale tears the cloud thin too
h.brush(0, { x: hx, z: hz, r: 50, kind: 1, dx: 1, dz: 0, s: 45, mode: 0 }); await h.show(16); h.clearBrushes();
out.gale = await readEdit();
out.ok = out.empty.burnMax === 0 && !out.empty.live && out.flagEmpty.every(v => v === 0)
  && out.burnt.burnMax > 0.5 && out.burnt.outside === 0 && out.lifted.outside === 0 && out.burnt.edge === 0 && out.lifted.edge === 0 && out.burnt.span && out.burnt.span[2] < 64 && out.burnt.live && out.flagBurnt.every(v => v === 1) && out.burnt.boundB >= out.burnt.burnMax
  && out.lifted.gatherMax > 0.1 && out.burnt.burnMax - out.lifted.burnMax < 0.015 && out.lifted.boundG >= out.lifted.gatherMax
  && out.rewound.burnMax < out.lifted.burnMax * 0.6
  && out.burntAgain.burnMax > 0.2 && out.afterReset.burnMax === 0 && out.afterReset.gatherMax === 0 && !out.afterReset.live && out.flagAfterReset.every(v => v === 0)
  && out.gale.burnMax > 0.04 && out.gale.live;
return out;
