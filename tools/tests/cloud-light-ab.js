// Still pictures of the clouds that two builds draw alike, for comparing their shading pixel by pixel (after
// still-ab.js: the game held, the simulation put back, a fixed number of frames drawn by hand for each view).
// node tools/phys.cjs tools/tests/cloud-light-ab.js --url "?place=prairie&nogov&nofolk" --out shots/cl.png --w 1204 --h 540
// views (?views=a,b): out (the start, looking out at the horizon), up (looking up), sun (toward the sun), away (away
// from it), h300 (flying at 300 m, looking out), h300sun (the same toward the sun), dusk, duskaway (the sun 4 degrees
// up, from the ground); ?frames=12 frames per view; ?count=1 also reads back the march's layer 1 .w (a build that
// counts there: see notes/cloud-light.md. Since build 1117 that channel is the share the march's distances are
// multiplied by, which the history divides them by: a counting build must run with &cl_dfix=0, or count elsewhere.)
const prm = new URLSearchParams(location.search), st = g.map.meta.start, sy = g.map.meta.startYaw || 0;
const sd = g.scene.sky.sunDir, sunYaw = Math.atan2(sd[0], -sd[2]);
const V = {
  out: [sy, 0.02, 6.2, 0], up: [sunYaw + 1.6, -0.6, 7, 0], sun: [sunYaw + 0.3, -0.12, 7, 0], away: [sunYaw + 3.14, -0.1, 7, 0],
  h300: [sy + 0.8, 0.05, 24, 300], h300sun: [sunYaw + 0.3, 0.02, 24, 300], dusk: [sunYaw + 0.3, -0.06, 7, 0, 4], duskaway: [sunYaw + 3.14, -0.06, 7, 0, 4],
};
const only = (prm.get('views') || 'out,up,sun,away,h300,h300sun').split(',').filter(Boolean), frames = +(prm.get('frames') || 12);
const E = g.engine, out = {};
g.pause(true); await new Promise(r => setTimeout(r, 300));
const half = x => { const s = x >> 15, ex = (x >> 10) & 31, m = x & 1023; return (s ? -1 : 1) * (ex === 0 ? m / 1024 * 2 ** -14 : ex === 31 ? NaN : (1 + m / 1024) * 2 ** (ex - 15)); };
const readMarch = async () => {
  const t = E.cloudMarch, W = E.cloudW, H = E.cloudH, bpr = Math.ceil(W * 8 / 256) * 256, res = [];
  for (const layer of [0, 1]) {
    const buf = E.device.createBuffer({ size: bpr * H, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
    const enc = E.device.createCommandEncoder();
    enc.copyTextureToBuffer({ texture: t, origin: [0, 0, layer] }, { buffer: buf, bytesPerRow: bpr }, [W, H, 1]);
    E.device.queue.submit([enc.finish()]); await buf.mapAsync(GPUMapMode.READ);
    res.push(new Uint16Array(buf.getMappedRange().slice(0))); buf.unmap(); buf.destroy();
  }
  const hw = Math.round(E.frameUBO.data[384] * W * 2), hh = Math.round(E.frameUBO.data[385] * H * 2);     // (the part in use, in march pixels: half the history's)
  const sum = new Float64Array(7); let rays = 0, sky = 0;
  for (let y = 0; y < Math.min(H, hh); y++) for (let x = 0; x < Math.min(W, hw); x++) {
    const o = y * bpr / 2 + x * 4, a = res[0], b = res[1];
    const v = [half(a[o]), half(a[o + 1]), half(a[o + 2]), half(a[o + 3]), half(b[o + 3]), half(b[o]), half(b[o + 1])];
    rays++; if (v[0] > 0) sky++;
    for (let k = 0; k < 7; k++) sum[k] += v[k];
  }
  // per ray: samples, cloudy samples, main field reads, light reads k0, light reads k1+, light reads k1+ beyond 8 km,
  // cloudy samples beyond 8 km
  return { rays, marched: sky, perMarched: [...sum].map(s => +(s / Math.max(sky, 1)).toFixed(2)), perRay: [...sum].map(s => +(s / rays).toFixed(2)) };
};
for (const name of only) {
  const v = V[name]; if (!v) continue;
  const [yaw, pitch, dist, H, el] = v;
  if (g.setSun) { g.setSun(el !== undefined ? el * Math.PI / 180 : Math.asin(Math.min(1, (g.scene.sky.base || { sunDir: sd }).sunDir[1]))); }
  E.sim.reset(); E.time = 0; E.frameNo = 0; g.world.time = 0;
  h.look(st[0], st[1], yaw, pitch, dist);
  if (H > 0) { g.player.y = g.map.solidAt(st[0], st[1]) + H; g.player.vy = 0; g.player.onGround = false; g.player.flying = true; }
  else { g.player.flying = false; }
  g.camera._fx = undefined;
  g.camera.update(1 / 30, 0, 0, g.player, innerWidth / innerHeight, (a, b) => g.map.solidAt(a, b));
  g.scene.dt = 1 / 30;
  for (let i = 0; i < frames; i++) { E.frame(g.scene); await E.device.queue.onSubmittedWorkDone(); }
  await new Promise(r => setTimeout(r, 200));
  if (prm.get('count')) out[name] = await readMarch();
  await window.__shot(name);
}
return out;
