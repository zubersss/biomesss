// What the fine dust (round G7, game/fines.js) costs on the desert, and that its motes do not crowd out the rest.
// A 25 m/s wind for 60 s (the phone's schedule), then ?n frames (default 40) timed by the GPU's own stopwatch: the
// sand and snow stage and the particles (mean ms a frame, over all frames: they do not run every frame), and the
// particles in view by kind (the census: 1 dust and sand, 2 snow and shards, 3 leaves, 8 flames). Then a 12 m/s wind
// and the window moved 300 m east: the GPU's time over the window's copies (Sim.moveCopyMs: the shifted copies, the
// copies back). Run with &fines=0 for the same without the dust. Heavy: run it alone.
// node tools/phys.cjs tools/tests/fines-cost.js --port 8130 --url "?place=desert&nofolk&nogov&unroll=0" --out /tmp/fc.png --w 1204 --h 540
const prm = new URLSearchParams(location.search), E = g.engine, sim = E.sim, world = g.world, out = {};
const n = +(prm.get('n') || 40), T = E.timer, names = T ? T.names || [] : [];
if (g.map.meta.id !== 'desert') throw Error('Use ?place=desert');
out.fines = !!sim.words.fines; out.timer = !!T;
if (!T) return out;
const want = names.map((s, i) => [s, i]).filter(([s]) => /sand and snow|particles/.test(s));
const [sx, sz] = g.map.meta.start, yaw = g.map.meta.startYaw || 0;
g.pause(true); sim.setSchedule(2); world.rain = 0; world.gust = 0;
await h.stand(sx, sz, yaw, -0.12, 7);
world.wind = [25, 0];
await h.run(60 * 30);
const measure = async () => {
  const acc = new Float64Array(names.length), cen = new Float64Array(16); let k = 0, c = 0;
  const prev = T.onResult;
  T.onResult = (f, ms, ...rest) => { if (prev) prev(f, ms, ...rest); for (let i = 0; i < names.length; i++) acc[i] += ms[i] || 0; k++; };
  for (let j = 0; j < n; j += 4) { await h.show(4); for (let q = 1; q < 16; q++) cen[q] += sim.census[q]; c++; }
  T.onResult = prev;
  const o = {};
  for (const [s, i] of want) o[s] = +(acc[i] / Math.max(k, 1)).toFixed(3);
  o.frames = k;
  o.inView = { dust: Math.round(cen[1] / c), snow: Math.round(cen[2] / c), leaves: Math.round(cen[3] / c), flames: Math.round(cen[8] / c), all: Math.round(cen.reduce((a, b) => a + b, 0) / c) };
  return o;
};
out.storm = await measure();
await h.shot('storm');
// the window moved: a 12 m/s wind, the eye 300 m east
world.wind = [12, 0];
const seq0 = sim.moveCopySeq;
await h.stand(sx + 300, sz, yaw, -0.12, 7);
for (let j = 0; j < 40 && sim.moveCopySeq === seq0; j++) await h.show(2);
out.move = { copies: sim.moveCopySeq - seq0, shiftedMs: +sim.moveCopyMs[0].toFixed(3), backMs: +sim.moveCopyMs[1].toFixed(3) };
out.errors = g.gpu.errors || 0;
return out;
