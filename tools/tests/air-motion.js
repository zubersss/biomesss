// Wind moving through different materials, with a still camera. Repeat with &airmotion=0.
// node tools/phys.cjs tools/tests/air-motion.js --url "?place=lab&nogov&nofolk&nostream&unroll=0" --out shots/air.png
g.pause(true);
const { engine, world, player, gpu, powers, map } = g, { sim, timer } = engine;
const dev = gpu.device, params = new URLSearchParams(location.search);
if (map.meta.id !== 'lab') throw Error('Use ?place=lab');
await dev.queue.onSubmittedWorkDone();
const rows = {}, times = {};
if (timer) {
  timer.maxMs = 60000;
  timer.onResult = (no, ms, busy, ran) => {
    if (sim.steps < 5) return;
    timer.names.forEach((name, i) => {
      if (ran[i] && /sand and snow|particles|picture|wind|flowers$|ground state|trees/.test(name)) (times[name] ??= []).push(ms[i]);
    });
  };
}
async function step(shot) {
  world.time += world.dt;
  if (shot) {
    const shown = gpu.framesShown;
    engine.frame(g.scene);
    await dev.queue.onSubmittedWorkDone();
    for (let k = 0; k < 100 && gpu.framesShown === shown; k++) await new Promise(r => setTimeout(r, 10));
    if (gpu.framesShown === shown || gpu.errors || gpu.lost) throw Error('Frame failed ' + shot);
    await window.__shot(shot);
  } else {
    const enc = dev.createCommandEncoder();
    timer?.begin(); sim.step(enc, world, timer); timer?.resolve(enc, sim.steps);
    dev.queue.submit([enc.finish()]); sim.afterSubmit(); timer?.afterSubmit();
    await dev.queue.onSubmittedWorkDone();
  }
}

// Count flying material near the impact, independent of the asynchronous screen census.
async function sample(name, x, z) {
  const bytes = sim.particleCount * 32;
  const buf = dev.createBuffer({ size: bytes, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
  const enc = dev.createCommandEncoder();
  enc.copyBufferToBuffer(sim.particleBuf, 0, buf, 0, bytes);
  dev.queue.submit([enc.finish()]);
  await buf.mapAsync(GPUMapMode.READ);
  const p = new Float32Array(buf.getMappedRange()), count = new Uint32Array(16);
  let up = 0, east = 0, orbit = 0, airborne = 0;
  for (let i = 0; i < p.length; i += 8) {
    if (p[i + 3] <= 0) continue;
    const dx = p[i] - x, dz = p[i + 2] - z, d = Math.hypot(dx, dz);
    if (!Number.isFinite(d + p[i + 1] + p[i + 4] + p[i + 5] + p[i + 6])) throw Error('Bad particle');
    if (d > 30) continue;
    const kind = Math.floor(p[i + 7]); count[kind]++;
    if (kind === 1 || kind === 2 || kind === 3 || kind === 11 || kind === 15) {
      if (p[i + 4] > 6) east++;
      if (dx * p[i + 6] - dz * p[i + 4] > 6 * d) orbit++;
      if (p[i + 1] > map.solidAt(p[i], p[i + 2]) + 3) airborne++;
    }
    if (p[i + 5] > 2) up++;
  }
  buf.unmap(); buf.destroy();
  const W = await h.read('wind'), nw = Math.sqrt(W.length / 4);
  let peak = 0, lift = 0, turn = 0;
  for (let i = 0; i < nw * nw; i++) {
    const dx = (i % nw + 0.5) * map.size / nw - x, dz = (Math.floor(i / nw) + 0.5) * map.size / nw - z;
    const d = Math.hypot(dx, dz);
    if (d < 30) {
      const vx = W[4 * i], vz = W[4 * i + 1];
      if (!Number.isFinite(vx + vz + W[4 * i + 2] + W[4 * i + 3])) throw Error('Bad air');
      peak = Math.max(peak, Math.hypot(vx, vz));
      lift = Math.max(lift, W[4 * i + 3]);
      turn = Math.max(turn, (dx * vz - dz * vx) / Math.max(d, 1));
    }
  }
  const row = { dust: count[1], powder: count[2], leaves: count[3], petals: count[11], blades: count[15],
    smoke: count[9], east, orbit, airborne, up, peakWind: +peak.toFixed(2), lift: +lift.toFixed(2), turn: +turn.toFixed(2) };
  rows[name] = row;
  console.log('row ' + name, JSON.stringify(row));
}

const sites = { whirl: [200, 540, 26, 0.09], dune: [610, 410, 22, 0.22], snow: [384, 156, 12, 0.36] };
for (const site of (params.get('site') || Object.keys(sites).join(',')).split(',')) {
  const [x, z, back, pitch] = sites[site];
  sim.setSchedule(2); sim.reset(); powers.reset(); h.clearBrushes();
  world.time = 0; world.dt = 1 / 30; world.whirls.fill(0);
  h.look(x, z + back, 0, pitch, 9);
  world.footX = player.x; world.footZ = player.z; world.footDown = player.speed = player.yaw = 0;

  g.scene.whirlOn.fill(0);
  for (let i = 0; i < 4; i++) await step();
  const vortex = site === 'whirl';
  if (vortex) { world.whirls.set([x, z, 16, 36]); g.scene.whirlOn[0] = 2; }
  h.brush(0, { kind: 1, x, z, r: 16, s: vortex ? 36 : 27, mode: vortex ? 1 : 0, dx: vortex ? 0 : 1 });
  const hold = vortex ? 28 : 14;
  for (let i = 1; i <= hold + 13; i++) {
    if (i === hold + 1) { h.clearBrushes(); world.whirls.fill(0); g.scene.whirlOn.fill(0); }
    const name = i === hold ? site : i === hold + 13 ? site + '-after' : null;
    await step(name);
    if (name) await sample(name, x, z);
  }
}
for (const [name, a] of Object.entries(times)) {
  a.sort((x, y) => x - y);
  times[name] = { runs: a.length, medianMs: +((a[(a.length - 1) >> 1] + a[a.length >> 1]) / 2).toFixed(2) };
}
return { rows, times, errors: gpu.errors, schedule: sim.schedule, particles: sim.particleCount };
