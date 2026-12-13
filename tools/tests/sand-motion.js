// Side-on dune, a runner, a crosswind, then a hard gust and its aftermath. Same number of steps in both runs.
// node tools/phys.cjs tools/tests/sand-motion.js --url "?place=lab&nofolk&nostream&nogov&unroll=0" --out shots/new.png
// Repeat with &sand=0. ?place=desert&ridge uses a sharp desert crest. &short stops after the crosswind.
g.pause(true);
const { engine, world, gpu, map, player } = g, { sim, timer } = engine;
const dev = gpu.device, lab = map.meta.id === 'lab', q = new URLSearchParams(location.search);
await dev.queue.onSubmittedWorkDone();
sim.setSchedule(2);
sim.reset();
world.time = 0;
world.dt = 1 / 30;
world.whirls.fill(0);
h.clearBrushes();
const [x, z, yaw] = lab ? [633, 410, 0.26] : q.has('ridge') ? [1714, 1543, 0.40] : [1620, 1380, 0.15];
h.look(x, z, yaw, 0.26, 5.5);
player.yaw = yaw;
world.footX = x;
world.footZ = z;
world.footDown = player.speed = 0;
const rows = {}, times = {};
if (timer) {
  timer.maxMs = 60000;
  timer.onResult = (no, ms, busy, ran) => {
    if (no < 5) return;
    timer.names.forEach((name, i) => {
      if (ran[i] && /sand and snow|particles|picture/.test(name)) (times[name] ??= []).push(ms[i]);
    });
  };
}
async function run(n) {
  for (let i = 0; i < n; i++) {
    world.time += world.dt;
    const enc = dev.createCommandEncoder();
    timer?.begin();
    sim.step(enc, world, timer);
    timer?.resolve(enc, sim.steps);
    dev.queue.submit([enc.finish()]);
    sim.afterSubmit();
    timer?.afterSubmit();
    await dev.queue.onSubmittedWorkDone();
  }
}
const ground = async () => h.volume(await h.read('L'));
const initial = await ground();
async function sample(name) {
  // While paused the player doesn't follow the changing ground. Use the actual height, not the coarse cover.
  player.y = map._bilinear(await h.read('H'), x, z);
  g.camera.snap(player);
  g.camera.update(world.dt, 0, 0, player, innerWidth / innerHeight, (a, b) => map.solidAt(a, b));
  world.time += world.dt;
  const shown = gpu.framesShown;
  engine.frame(g.scene);
  await dev.queue.onSubmittedWorkDone();
  for (let k = 0; k < 100 && gpu.framesShown === shown; k++) await new Promise(r => setTimeout(r, 10));
  if (gpu.framesShown === shown || gpu.errors || gpu.lost) throw Error('Frame failed: ' + name);
  await window.__shot(name);
  const H = await h.read('H'), A = await h.read('A'), M = await h.read('M');
  const air = h.volume(A) / 1000, bed = await ground();
  const bytes = sim.particleCount * 32;
  const buf = dev.createBuffer({ size: bytes, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
  const enc = dev.createCommandEncoder();
  enc.copyBufferToBuffer(sim.particleBuf, 0, buf, 0, bytes);
  dev.queue.submit([enc.finish()]);
  await buf.mapAsync(GPUMapMode.READ);
  const p = new Float32Array(buf.getMappedRange());
  let grains = 0, low = 0, close = 0, sliding = 0, rising = 0;
  for (let k = 0; k < p.length; k += 8) {
    if (p[k + 3] <= 0 || Math.floor(p[k + 7]) !== 1) continue;
    const height = p[k + 1] - map._bilinear(H, p[k], p[k + 2]);
    if (!Number.isFinite(height + p[k + 4] + p[k + 5] + p[k + 6])) throw Error('non-finite grain');
    grains++;
    if (height >= 0 && height < 0.35) low++;
    if (p[k + 5] > 0.3) rising++;
    if (Math.hypot(p[k] - x, p[k + 2] - z) < 3) close++;
  }
  buf.unmap(); buf.destroy();
  for (let k = 0; k < M.length; k += 4) if (M[k] >= 0.3) sliding++;
  rows[name] = { step: sim.steps, grains, low, rising, close, sliding, airM3: +air.toFixed(3),
    deltaPct: +(100 * (bed + air - initial) / initial).toFixed(5), visible: sim.census[1] };
  console.log('row ' + name, JSON.stringify(rows[name]));
}
await run(11);
await sample('slope');
player.speed = 6;
for (let i = 0; i < 12; i++) {
  world.footZ = z + (11 - i) * 0.2;
  world.footDown = +(i % 9 === 0);
  await run(1);
}
await sample('step');
player.speed = world.footDown = 0;
const wind = s => h.brush(0, { kind: 1, x: x + 1, z: z - 15, r: 26, dx: 1, dz: 0, s });
wind(10);
await run(19);
await sample('wind');
if (!q.has('short')) {
  wind(38);
  await run(23);
  await sample('gust');
  h.clearBrushes();
  await run(35);
  await sample('after');
}
for (const [key, arr] of Object.entries(times)) {
  arr.sort((a, b) => a - b);
  const median = (arr[(arr.length - 1) >> 1] + arr[arr.length >> 1]) / 2;
  times[key] = { runs: arr.length, medianMs: +median.toFixed(2), minMs: +arr[0].toFixed(2) };
}
return { rows, times, errors: gpu.errors, schedule: sim.schedule, particles: sim.particleCount };
