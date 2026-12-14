// Drifting sand (round G2) on the lab's dunes: a steady 12 m/s wind across the ridges for 30 s, at the phone's schedule.
//   kept    the sand in the dune field, on the ground and in the air (what the wind takes out of the box goes on
//           down wind over the lab's own ground: counted as what lies in the strip beyond it)
//   walk    how far the sand above the dune field's floor moved down wind (its centre of mass along the wind, m)
//   lee     where the ground falls away down wind (the lee faces) against where it rises (the windward faces): the
//           mean change of the bed (cm)
//   grains  blown sand in the air within 40 m of the eye at the end (the picture's grains)
// Before / after on the same build: add &drift=0 for the pickup before G2.
// node tools/phys.cjs tools/tests/drift-rig.js --port 8130 --url "?place=lab&nofolk&nogov&unroll=0" --out /tmp/drift.png --w 640 --h 360
g.pause(true);
const { engine, world, gpu, powers, map } = g, { sim } = engine;
const dev = gpu.device;
if (map.meta.id !== 'lab') throw Error('Use ?place=lab');
const n = map.n, cell = map.cell, A = cell * cell, out = {}, fails = [];
const want = (name, ok, info) => { if (!ok) fails.push(name + ' ' + JSON.stringify(info)); };
sim.setSchedule(2); sim.reset(); powers.reset(); h.clearBrushes();
world.time = 0; world.dt = 1 / 30; world.whirls.fill(0); world.rain = 0; world.gust = 0;
world.wind = [0.5, 0]; await h.run(16);
// the dune field (lab.js: x 540..720, z 160..640) and the strip down wind of it
const inBox = (x, z) => x > 540 && x < 720 && z > 170 && z < 630, beyond = (x, z) => x >= 720 && x < 760 && z > 170 && z < 630;
const H0 = await h.read('H'), L0 = await h.read('L');
const state = async () => {
  const L = await h.read('L'), Aa = await h.read('A');
  let box = 0, strip = 0, air = 0, cx = 0, w = 0, bad = 0;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i, x = (i + 0.5) * cell, z = (j + 0.5) * cell;
    if (!Number.isFinite(L[k * 4]) || !Number.isFinite(Aa[k * 4])) bad++;
    if (inBox(x, z)) { box += L[k * 4] * A; air += Aa[k * 4] / 1000 * A; const e = Math.max(L[k * 4] - 0.5, 0); cx += e * x; w += e; }
    else if (beyond(x, z)) strip += L[k * 4] * A + Aa[k * 4] / 1000 * A;
  }
  return { L, box: +box.toFixed(1), air: +air.toFixed(2), strip: +strip.toFixed(1), centre: cx / w, bad };
};
const s0 = await state();
world.wind = [12, 0];
await h.run(900);
const s1 = await state();
// lee and windward: by the slope of the surface along the wind at the start
let lee = 0, nl = 0, wind = 0, nw = 0;
for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) {
  const k = j * n + i, x = (i + 0.5) * cell, z = (j + 0.5) * cell;
  if (!inBox(x, z) || L0[k * 4] < 0.3) continue;
  const slope = (H0[k + 1] - H0[k - 1]) / (2 * cell), d = (s1.L[k * 4] - L0[k * 4]) * 100;
  if (slope < -0.15) { lee += d; nl++; } else if (slope > 0.15) { wind += d; nw++; }
}
// grains in the air near the eye, looking across the field
h.look(630, 420, -1.5708, 0.25, 12);
world.time += world.dt; engine.frame(g.scene); await dev.queue.onSubmittedWorkDone();
const bytes = sim.particleCount * 32, buf = dev.createBuffer({ size: bytes, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
for (let f = 0; f < 6; f++) { world.time += world.dt; engine.frame(g.scene); await dev.queue.onSubmittedWorkDone(); }
{ const enc = dev.createCommandEncoder(); enc.copyBufferToBuffer(sim.particleBuf, 0, buf, 0, bytes); dev.queue.submit([enc.finish()]); }
await buf.mapAsync(GPUMapMode.READ);
const P = new Float32Array(buf.getMappedRange()); let grains = 0;
for (let i = 0; i < P.length; i += 8) if (P[i + 3] > 0 && Math.floor(P[i + 7]) === 1 && Math.hypot(P[i] - 630, P[i + 2] - 420) < 40) grains++;
buf.unmap(); buf.destroy();
await h.shot('dunes');
const all0 = s0.box + s0.air + s0.strip, all1 = s1.box + s1.air + s1.strip;
out.kept = { before: +all0.toFixed(1), after: +all1.toFixed(1), changePct: +(100 * (all1 - all0) / all0).toFixed(3), inAir: s1.air, leftTheBox: +(s1.strip - s0.strip).toFixed(1) };
out.walk = +(s1.centre - s0.centre).toFixed(2);
out.lee = { cells: nl, meanCm: +(lee / Math.max(nl, 1)).toFixed(2) };
out.windward = { cells: nw, meanCm: +(wind / Math.max(nw, 1)).toFixed(2) };
out.grains = grains;
want('the dune field keeps its sand (with what blew beyond it) within 1 %', Math.abs(all1 - all0) < 0.01 * all0, out.kept);
want('the sand walks down wind', out.walk > 0, out.walk);
want('the lee gains on the windward face', out.lee.meanCm > out.windward.meanCm, { lee: out.lee, windward: out.windward });
want('every value a number', !s1.bad, s1.bad);
out.errors = gpu.errors || 0;
want('no GPU errors', !out.errors, out.errors);
out.fails = fails; out.verdict = fails.length ? 'FAILED' : 'ALL PASS';
return out;
