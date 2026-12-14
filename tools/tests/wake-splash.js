// Wakes and splashes (physics round F2), on the lab pond.
//   wake    the player standing in 0.8 m of water, heading north-east, drawn as if wading at 1.5 m/s and standing
//           still (world.wakeSpeed); two shots, wake-on and wake-off, from above and behind. The pixels that differ
//           are counted outside the page (python3 tools/tests/wake-shots.py <out base>): 2875 with the wake, 446 with
//           ?wake=0 (the water's own motion between the shots); here only that it draws without error
//   splash  a grown villager (size 1) striking the water at 8 m/s: the spray's drops (kind 14) over the next 1.2 s,
//           their highest point above the water (a crown of 0.25 V^2 / g = 1.63 m), and how many
// node tools/phys.cjs tools/tests/wake-splash.js --port 8130 --url "?place=lab&nofolk&nogov&unroll=0" --out /tmp/ws.png --w 640 --h 360
// Add &wake=0 for the splash and picture as they were. Exits 1 when it fails.
if (g.map.meta.id !== 'lab') throw Error('Use ?place=lab');
const sim = g.engine.sim, dev = g.gpu.device, out = {}, fails = [];
const want = (name, ok, info) => { if (!ok) fails.push(name + ' ' + JSON.stringify(info)); };
g.world.wind = [0.01, 0]; g.world.gust = 0; g.world.rain = 0;
h.clearBrushes();
const X = 420, Z = 652;
await h.stand(X, Z, 0, 0.75, 5);
await h.run(60);
const D = await h.read('D'), n = g.map.n, cell = g.map.cell;
out.depth = +D[Math.floor(Z / cell) * n + Math.floor(X / cell)].toFixed(2);
// drawn frames with the game's own loop held: the player's heading and speed through the water set by hand
const draw = async k => { for (let i = 0; i < k; i++) { g.world.time += g.world.dt; g.engine.frame(g.scene); await dev.queue.onSubmittedWorkDone(); } };
g.pause(true);
g.player.yaw = 0.8; g.camera.yaw = 0.8 + Math.PI; g.camera.pitch = 0.75; g.camera.dist = 5;
for (const [name, U] of [['wake-on', 1.5], ['wake-off', 0]]) {
  // (speed through the water and heading, packed as game/wake.js packWake does: cm/s x 1024 + 1024ths of a turn)
  g.world.wakeSpeed = U > 0 ? Math.round(U * 100) * 1024 + Math.round((0.8 / (2 * Math.PI)) * 1024) % 1024 : 0; g.world.footX = g.world.footZ = -1e4; g.world.footDown = 0; g.world.wade = 0;
  g.camera.update(1 / 30, 0, 0, g.player, innerWidth / innerHeight, (a, b) => g.map.solidAt(a, b));
  await draw(3); await window.__shot(name);
}
g.world.wakeSpeed = 0;

// the splash
const read = async () => {
  const bytes = sim.particleCount * 32;
  const buf = dev.createBuffer({ size: bytes, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
  const enc = dev.createCommandEncoder(); enc.copyBufferToBuffer(sim.particleBuf, 0, buf, 0, bytes); dev.queue.submit([enc.finish()]);
  await buf.mapAsync(GPUMapMode.READ); const p = new Float32Array(buf.getMappedRange().slice(0)); buf.unmap(); buf.destroy(); return p;
};
const SX = 418, SZ = 648, level = g.map.solidAt(SX, SZ) + D[Math.floor(SZ / cell) * n + Math.floor(SX / cell)];
const sp = g.world.splashes; sp.a.fill(0); sp.add(SX, SZ, 8, 1);
out.slot = Array.from(sp.a.slice(0, 4)).map(v => +v.toFixed(3));
let top = 0, most = 0, bad = 0;
for (let s = 0; s < 36; s++) {
  await h.run(1); sp.step(g.world.dt);
  if (s % 3) continue;
  const p = await read(); let c = 0;
  for (let i = 0; i < p.length; i += 8) {
    if (p[i + 3] <= 0 || Math.floor(p[i + 7]) !== 14) continue;
    if (!Number.isFinite(p[i] + p[i + 1] + p[i + 2])) { bad++; continue; }
    if (Math.hypot(p[i] - SX, p[i + 2] - SZ) > 4) continue;
    c++; top = Math.max(top, p[i + 1] - level);
  }
  most = Math.max(most, c);
}
out.splash = { crownTop: +top.toFixed(2), dropsMost: most, expectTop: +(0.25 * 64 / 9.81).toFixed(2) };
want('splash: drops are thrown', most > 20, out.splash);
want('splash: the crown rises to 0.25 V^2 / g within 40% (drag and the drops\' spread aside)', Math.abs(top / (0.25 * 64 / 9.81) - 1) < 0.4, out.splash);
want('every particle a number', bad === 0, { bad });
out.errors = g.gpu.errors || 0;
want('no GPU errors', !out.errors, out.errors);
out.fails = fails; out.verdict = fails.length ? 'FAILED' : 'ALL PASS';
return out;
