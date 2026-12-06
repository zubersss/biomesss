// The far grass answers the big things: a fire's burnt patch, a patch the wind mowed, a strong wind, a slope, water.
// Pictures (and the counts of tufts standing in each ring) before and after each.
// node tools/phys.cjs tools/tests/grass-far-events.js --url "?place=prairie&nogov" --out shots/gfe.png --w 1204 --h 540
// &at=x,z where the eye stands  &yaw  &reach=0.36 (the plants knob)  &only=burn,mow,wind
const prm = new URLSearchParams(location.search);
const at = (prm.get('at') || '1250,1560').split(',').map(Number), yaw = +(prm.get('yaw') || -1.2);
const only = (prm.get('only') || 'burn,mow,wind').split(',');
const E = g.engine, sim = E.sim, out = {};
E.plantReach = +(prm.get('reach') || 0.36);
g.pause(true); await h.run(20);
// (the stages these events do not need are switched off: a step on the test GPU takes about a second with them all)
for (const st of ['water flux', 'water depth', 'sand and snow', 'clouds', 'rain and shadow', 'particles', 'flowers near', 'giants near', 'cover']) sim.off.add(st);
const t0 = performance.now(); await h.run(10); out.msPerStep = Math.round((performance.now() - t0) / 10);
// how many tufts stand in each ring's buffer (height over 3 cm), and the mean of their lean
const rings = async () => {
  const res = [];
  for (const buf of sim.farBuf) {
    const size = buf.size, rb = g.gpu.device.createBuffer({ size, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
    const enc = g.gpu.device.createCommandEncoder(); enc.copyBufferToBuffer(buf, 0, rb, 0, size); g.gpu.device.queue.submit([enc.finish()]);
    await rb.mapAsync(GPUMapMode.READ); const a = new Float32Array(rb.getMappedRange().slice(0)); rb.unmap(); rb.destroy();
    let n = 0, lean = 0, tall = 0, bad = 0;
    for (let k = 0; k < a.length; k += 16) { if (a[k + 3] > 0.03) { n++; tall += a[k + 3]; lean += Math.hypot(a[k + 4], a[k + 5]); } for (let f = 0; f < 16; f++) if (!Number.isFinite(a[k + f])) bad++; }
    res.push({ standing: n, tall: +(tall / Math.max(n, 1)).toFixed(2), lean: +(lean / Math.max(n, 1)).toFixed(3), notNumbers: bad });
  }
  return res;
};
// a spot ahead of the eye, d metres along the view
const ahead = d => ({ x: at[0] + Math.sin(yaw) * d, z: at[1] - Math.cos(yaw) * d });       // (the camera looks along (sin yaw, -cos yaw))
// (seen from `up` metres over the ground, looking down a little: from the ground the standing grass hides a patch)
const up = +(prm.get('up') || 14);
const view = async name => {
  h.look(at[0], at[1], yaw, 0.3, 12);
  g.player.y = g.map.solidAt(at[0], at[1]) + up; g.player.vy = 0; g.player.onGround = false; if ('flying' in g.player) g.player.flying = true;
  g.camera._fx = undefined; g.camera.update(1 / 30, 0, 0, g.player, innerWidth / innerHeight, (a, b) => g.map.solidAt(a, b));
  await h.run(3); await h.shot(name); out[name] = await rings();
};
await view('start');
if (only.includes('burn')) {
  // a fire 90 m ahead, held a while, then left to burn out
  const p = ahead(100);
  h.brush(0, { x: p.x, z: p.z, r: 22, kind: 2, s: 3500 }); await h.run(60); h.clearBrushes(); await h.run(150);
  await view('burnt');
}
if (only.includes('mow')) {
  // a hard wind held 60 m ahead and to the side: it mows the grass there
  const p = ahead(70), q = { x: p.x + Math.cos(yaw) * 34, z: p.z + Math.sin(yaw) * 34 };
  h.brush(0, { x: q.x, z: q.z, r: 18, kind: 1, dx: 1, dz: 0, s: 45 }); await h.run(120); h.clearBrushes(); await h.run(20);
  await view('mown');
}
if (only.includes('wind')) {
  g.world.wind = [14, 4]; g.world.windBase = [14, 4]; await h.run(60);
  await view('gale');
}
return out;
