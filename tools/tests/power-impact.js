// Tap Gravity over four materials. The same power, camera, steps and schedule in each build.
// node tools/phys.cjs tools/tests/power-impact.js --url "?place=lab&nofolk&nogov&unroll=0" --out shots/impact.png
// Repeat with &impact=0. Optional &site=pond,meadow,snow,sand and &repeat=3 to hit the same place again.
g.pause(true);
const { engine, world, player, gpu, powers, map } = g, { sim, timer } = engine;
const dev = gpu.device, params = new URLSearchParams(location.search);
if (map.meta.id !== 'lab') throw Error('Use ?place=lab');
await dev.queue.onSubmittedWorkDone();
const sites = { pond: [420, 625, 23, 0.25], meadow: [200, 540, 23, 0.20],
  snow: [384, 135, 15, 0.61], sand: [610, 410, 24, 0.24] };
const rows = {}, times = {};
if (timer) {
  timer.maxMs = 60000;
  timer.onResult = (no, ms, busy, ran) => {
    if (sim.steps < 5) return;
    timer.names.forEach((name, i) => {
      if (ran[i] && /sand and snow|particles|picture|water flux|wind|flowers$|ground state/.test(name)) (times[name] ??= []).push(ms[i]);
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
  let out = 0, up = 0;
  for (let i = 0; i < p.length; i += 8) {
    if (p[i + 3] <= 0) continue;
    const dx = p[i] - x, dz = p[i + 2] - z, d = Math.hypot(dx, dz);
    if (!Number.isFinite(d + p[i + 1] + p[i + 4] + p[i + 5] + p[i + 6])) throw Error('Bad particle');
    if (d > 30) continue;
    count[Math.floor(p[i + 7])]++;
    if (dx * p[i + 4] + dz * p[i + 6] > 4 * d) out++;
    if (p[i + 5] > 2) up++;
  }
  buf.unmap(); buf.destroy();
  const W = await h.read('wind'), nw = Math.sqrt(W.length / 4);
  let peak = 0;
  for (let i = 0; i < nw * nw; i++) {
    const dx = (i % nw + 0.5) * map.size / nw - x, dz = (Math.floor(i / nw) + 0.5) * map.size / nw - z;
    if (Math.hypot(dx, dz) < 30) peak = Math.max(peak, Math.hypot(W[4 * i], W[4 * i + 1]));
  }
  const row = { dust: count[1], powder: count[2], leaves: count[3], petals: count[11], blades: count[15],
    drops: count[14], out, up, peakWind: +peak.toFixed(2) };
  if (name.startsWith('pond')) {
    const H = await h.read('H'), D = await h.read('D'), V = await h.read('V'), n = map.n;
    let spikes = 0, flow = 0;
    for (let j = -9; j <= 9; j++) for (let i = -9; i <= 9; i++) {
      const k = h.cell(x, z) + j * n + i;
      if (!Number.isFinite(H[k] + D[k] + V[4 * k] + V[4 * k + 1]) || D[k] < 0) throw Error('Bad water');
      if (D[k] < 0.05) continue;
      flow = Math.max(flow, Math.hypot(V[4 * k], V[4 * k + 1]));
      if ([-1, 1, -n, n].every(o => D[k + o] > 0.05 && H[k] + D[k] > H[k + o] + D[k + o] + 0.5)) spikes++;
    }
    Object.assign(row, { spikes, flow: +flow.toFixed(2) });
  }
  rows[name] = row;
  console.log('row ' + name, JSON.stringify(row));
}
for (const site of (params.get('site') || Object.keys(sites).join(',')).split(',')) {
  const [x, z, back, pitch] = sites[site];
  sim.setSchedule(2); sim.reset(); powers.reset(); h.clearBrushes();
  world.time = 0; world.dt = 1 / 30; world.whirls.fill(0);
  h.look(x, z + back, 0, pitch, 9);
  world.footX = player.x; world.footZ = player.z; world.footDown = player.speed = player.yaw = 0;
  const aim = { x, y: map.solidAt(x, z), z, hit: true };
  const cast = { down: false, pressed: false, released: false, heldMs: 0, dx: 0, dy: 0, hasDir: false, mag: 1, peak: 1 };
  const input = { sel: 3, area: Math.log(10 / 4) / Math.log(50 / 4), cast };
  for (let i = 0; i < 4; i++) await step();
  for (let r = 0; r < +(params.get('repeat') || 1); r++) {
    const tag = site + (r ? '-' + r : '');
    for (let i = 0; i <= 16; i++) {
      cast.down = cast.pressed = i === 0; cast.released = i === 1; cast.heldMs = i ? 55 : 0;
      const hint = powers.update(world.dt, input, player, aim, 0, map.size);
      if (i === 1 && hint !== 'Slam') throw Error('Expected Slam, got ' + hint);
      await step(i === 10 ? tag : null);
      if (i === 10) await sample(tag, x, z);
    }
  }
  if (site === 'pond' || site === 'meadow') {
    for (let i = 0; i < 36; i++) {
      powers.update(world.dt, input, player, aim, 0, map.size);
      await step(i === 35 ? site + '-after' : null);
    }
    await sample(site + '-after', x, z);
  }
}
for (const [name, a] of Object.entries(times)) {
  a.sort((x, y) => x - y);
  times[name] = { runs: a.length, medianMs: +((a[(a.length - 1) >> 1] + a[a.length >> 1]) / 2).toFixed(2) };
}
return { rows, times, errors: gpu.errors, schedule: sim.schedule, particles: sim.particleCount };
