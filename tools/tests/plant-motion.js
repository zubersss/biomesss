// Gust over crowns and daisies in the lab. Repeat with &plants=0.
// node tools/phys.cjs tools/tests/plant-motion.js --url "?place=lab&nofolk&nogov&nostream&unroll=0" --out shots/trees.png
// ?place=desert with the same options for the short palm test, including rendered trees.
g.pause(true);
const { engine, world, player, gpu, powers, map } = g, { sim, timer } = engine;
const dev = gpu.device, params = new URLSearchParams(location.search);
const desert = map.meta.id === 'desert';
if (!desert && map.meta.id !== 'lab') throw Error('Use ?place=lab or ?place=desert');
await dev.queue.onSubmittedWorkDone();
const rows = {}, times = {};
if (timer) {
  timer.maxMs = 60000;
  timer.onResult = (no, ms, busy, ran) => {
    if (sim.steps < 5) return;
    timer.names.forEach((name, i) => {
      if (ran[i] && /sand and snow|particles|picture|wind|flowers|ground state|plants/.test(name)) (times[name] ??= []).push(ms[i]);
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
  let high = 0, twigs = 0, rest = 0, east = 0;
  for (let i = 0; i < p.length; i += 8) {
    if (p[i + 3] <= 0) continue;
    const dx = p[i] - x, dz = p[i + 2] - z, d = Math.hypot(dx, dz);
    if (!Number.isFinite(d + p[i + 1] + p[i + 4] + p[i + 5] + p[i + 6])) throw Error('Bad particle');
    if (d > 30) continue;
    const kind = Math.floor(p[i + 7]); count[kind]++;
    if (kind === 3 && p[i + 7] > 3.98) twigs++;
    if (kind === 3 || kind === 11 || kind === 15) {
      if (p[i + 4] > 6) east++;
      const height = p[i + 1] - map.solidAt(p[i], p[i + 2]);
      if (height > 4) high++;
      if (height < 0.12 && Math.hypot(p[i + 4], p[i + 5], p[i + 6]) < 0.6) rest++;
    }
  }
  buf.unmap(); buf.destroy();
  const row = { foliage: count[3], twigs, petals: count[11], blades: count[15], high, rest, east };
  rows[name] = row;
  console.log('row ' + name, JSON.stringify(row));
}
// Find a patch of crowns from the actual initial canopy, not a guessed spot in the meadow.
const X = await h.read('X');
let best = -1, grove;
const bounds = desert ? [30, map.size - 30, 30, map.size - 30, 9] : [490, 575, 140, 260, 3];
for (let z = bounds[0]; z <= bounds[1]; z += bounds[4]) for (let x = bounds[2]; x <= bounds[3]; x += bounds[4]) {
  let sum = 0;
  for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) sum += X[4 * (h.cell(x, z) + j * map.n + i) + 1];
  if (sum > best) { best = sum; grove = [x, z, 15, 0.06]; }
}
if (best < 5) throw Error('No canopy');
const sites = desert ? { palms: [grove[0], grove[1], 20, 0.02] } : { grove, daisies: [270, 600, 12, 0.18] };
for (const site of (params.get('site') || Object.keys(sites).join(',')).split(',')) {
  const [x, z, back, pitch] = sites[site];
  sim.setSchedule(2); sim.reset(); powers.reset(); h.clearBrushes();
  world.time = 0; world.dt = 1 / 30; world.whirls.fill(0);
  h.look(x, z + back, 0, pitch, 9);
  world.footX = player.x; world.footZ = player.z; world.footDown = player.speed = player.yaw = 0;

  for (let i = 0; i < 4; i++) await step();
  h.brush(0, { kind: 1, x, z, r: 13, s: site === 'daisies' ? 18 : 34, dx: 1 });
  for (let i = 1; i <= (desert ? 11 : 39); i++) {
    if (i === 12) h.clearBrushes();
    const name = i === 11 ? site : i === 39 ? site + '-after' : null;
    await step(name);
    if (name) await sample(name, x, z);
  }
}
for (const [name, a] of Object.entries(times)) {
  a.sort((x, y) => x - y);
  times[name] = { runs: a.length, medianMs: +((a[(a.length - 1) >> 1] + a[a.length >> 1]) / 2).toFixed(2) };
}
return { rows, times, grove, errors: gpu.errors, schedule: sim.schedule, particles: sim.particleCount };
