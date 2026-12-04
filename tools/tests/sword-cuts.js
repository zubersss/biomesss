// Pictures and checks of the Sword's cuts in the ground (sword-ground): the carve pass and the faces.
// Run: node tools/phys.cjs tools/tests/sword-cuts.js --url "?place=prairie&nogov" --out x.png --w 1204 --h 540
// (?cuts=a,b,... picks the views: smoke, line, split, inside, level, shaft, sand, water, cross, move, rewind)
const s = g.powers.sword, P = g.powers, map = g.map, out = {}, want = (new URLSearchParams(location.search).get('cuts') || 'smoke').split(',');
const ground = (x, z) => map.solidAt(x, z);
// a strike as the Sword makes it (sword.js _strike), without the gesture
// (strikes wait for the next powers.update and are made right after it: then the frame's engine sees their events)
const waiting = [];
if (!P._swordTest) { P._swordTest = true; const up = P.update.bind(P); P.update = (...a) => { const r = up(...a); while (waiting.length) waiting.shift()(); return r; }; }
const strike = (realm, ab, A, B, value, extra = {}) => waiting.push(() => strikeNow(realm, ab, A, B, value, extra));
const strikeNow = (realm, ab, A, B, value, extra = {}) => {
  const d = { on: false, t: 0, ab, realm, tap: false, ax: A[0], ay: ground(A[0], A[1]), az: A[1], bx: B[0], by: ground(B[0], B[1]), bz: B[1], px: g.player.x, pz: g.player.z, py: g.player.y,
    bear0: 0, sweep: 6.2832, value, whole: value === Infinity, vx: 0, vz: -1, rx: 1, rz: 0, ...extra };
  s._strike(d, g.player, g.camera);
};
const frames = async n => { for (let i = 0; i < n; i++) await h.show(1); };
const readField = async (name, x, z, w = 8) => {
  const sim = g.engine.sim, f = sim.fields[name], c = map.cell, i0 = Math.floor(x / c - w / 2), j0 = Math.floor(z / c - w / 2);
  const tex = f.tex[f.curAt(sim.phase, sim.schedule)], bpp = f.format === 'r32float' ? 4 : 8, row = Math.ceil(w * bpp / 256) * 256;
  const buf = g.gpu.device.createBuffer({ size: row * w, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
  const enc = g.gpu.device.createCommandEncoder(); enc.copyTextureToBuffer({ texture: tex, origin: [i0, j0, 0] }, { buffer: buf, bytesPerRow: row }, [w, w, 1]); g.gpu.device.queue.submit([enc.finish()]);
  await buf.mapAsync(GPUMapMode.READ); const a = new Uint8Array(buf.getMappedRange().slice(0)); buf.unmap(); buf.destroy();
  return { a, row, bpp, w };
};
const p = g.player;
if (want.includes('smoke')) {
  h.look(p.x, p.z, g.camera.yaw, 0.18);
  await frames(3);
  const c0 = { ...g.engine.counts };
  const f = [Math.sin(g.camera.yaw), -Math.cos(g.camera.yaw)], r = [Math.cos(g.camera.yaw), Math.sin(g.camera.yaw)];
  const at = (u, v) => [p.x + f[0] * u + r[0] * v, p.z + f[1] * u + r[1] * v];
  strike(1, 0, at(6, -6), at(14, 6), 12);
  strike(2, 0, at(30, -60), at(40, 80), 600);
  await frames(16);
  out.smoke = { idle: c0, now: { ...g.engine.counts }, records: s.count, pieces: g.engine.cuts.nPieces, carves: g.engine.cuts.stats };
  await h.shot('smoke');
  h.look(p.x + f[0] * 20 - r[0] * 70, p.z + f[1] * 20 - r[1] * 70, g.camera.yaw + 1.2, 0.35);
  await frames(4);
  await h.shot('smoke-side');
}
return out;
