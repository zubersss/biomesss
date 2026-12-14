// Send a held Water surge across sand, snow and open water. Repeat with &liquid=0.
// node tools/phys.cjs tools/tests/liquid-motion.js --url "?place=lab&look=prairie&nogov&nofolk&nostream&unroll=0" --out shots/wash.png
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
      if (ran[i] && /particles|picture|water flux|fine detail|ground state/.test(name)) (times[name] ??= []).push(ms[i]);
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

const sites = { sand: [610, 410, 11, 0.50], snow: [384, 156, 9, 0.54], pond: [420, 625, 12, 0.44] };
for (const site of (params.get('site') || Object.keys(sites).join(',')).split(',')) {
  const [x, z, back, pitch] = sites[site];
  sim.setSchedule(2); sim.reset(); powers.reset(); h.clearBrushes();
  world.time = 0; world.dt = 1 / 30; world.whirls.fill(0);
  h.look(x, z + back, 0, pitch, 9);
  player.y += site === 'snow' ? 7 : 3;
  g.camera._fx = undefined;
  g.camera.update(world.dt, 0, 0, player, innerWidth / innerHeight, (a, b) => map.solidAt(a, b));
  world.footX = player.x; world.footZ = player.z; world.footDown = player.speed = player.yaw = 0;

  for (let i = 0; i < 4; i++) await step();
  // Water, full strength, eastward, 10 m radius. Leave the water to run on after release.
  h.brush(0, { kind: 3, x: x - 3, z, r: 10, dx: 1, s: 1.35, last: 0.08 });
  for (let i = 1; i <= 44; i++) {
    if (i === 19) h.clearBrushes();
    const name = i === 18 ? site : i === 44 ? site + '-after' : null;
    await step(name);
    if (!name) continue;
    const D = await h.read('D'), V = await h.read('V'), S = await h.read('S'), Fi = await h.read('Fi');
    let damp = 0, peak = 0, volume = 0, wetBank = 0, fast = 0, ripples = 0, stops = 0;
    for (let j = -18; j <= 18; j++) for (let l = -18; l <= 18; l++) {
      const k = h.cell(x, z) + j * map.n + l, d = D[k], wet = S[4 * k];
      const speed = Math.hypot(V[4 * k], V[4 * k + 1]);
      if (!Number.isFinite(d + wet + speed) || d < 0 || wet < 0 || wet > 1) throw Error('Bad water or wetness');
      volume += d * map.cell ** 2;
      if (d < 0.012 && wet > 0.15) damp++;
      if (d < 0.012 && wet > 0.5) wetBank++;
      if (d > 0.02) { peak = Math.max(peak, speed); if (speed > 2.5) fast++; }
    }
    for (let k = 1; k < Fi.length; k += 4) {
      const a = Math.abs(Fi[k]);
      if (!Number.isFinite(a)) throw Error('Bad ripple');
      if (a > 0.01) ripples++;
      if (a >= 0.249) stops++;
    }
    rows[name] = { volume: +volume.toFixed(2), wetBank, damp, fast, peak: +peak.toFixed(2), ripples, stops };
    console.log('row ' + name, JSON.stringify(rows[name]));
  }
}
for (const [name, a] of Object.entries(times)) {
  a.sort((x, y) => x - y);
  times[name] = { runs: a.length, medianMs: +((a[(a.length - 1) >> 1] + a[a.length >> 1]) / 2).toFixed(2) };
}
return { rows, times, errors: gpu.errors, schedule: sim.schedule, particles: sim.particleCount };
