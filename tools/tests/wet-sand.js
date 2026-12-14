// Wet sand holds as far as it really does (round G4w): three heaps of sand on the lab's flat ground, 9 m tall over 3 x 3
// cells (no roots: the fuel under them cleared), one dry, one damp (half its pores full), one saturated, and a damp and a dry step of 0.35 m over the dry angle;
// 10 s at the phone's schedule. Then the steepest each stands at, and the steps. Before / after: add &wetsand=0.
// node tools/phys.cjs tools/tests/wet-sand.js --port 8130 --url "?place=lab&nofolk&nogov&unroll=0" --out /tmp/ws.png --w 640 --h 360
g.pause(true);
const { engine, world, gpu, powers, map } = g, { sim } = engine;
if (map.meta.id !== 'lab') throw Error('Use ?place=lab');
const n = map.n, cell = map.cell, dev = gpu.device, out = {}, fails = [], on = new URLSearchParams(location.search).get('wetsand') !== '0';
const want = (name, ok, info) => { if (!ok) fails.push(name + ' ' + JSON.stringify(info)); };
sim.setSchedule(2); sim.reset(); powers.reset(); h.clearBrushes(); world.time = 0; world.dt = 1 / 30; world.wind = [0.01, 0]; world.rain = 0; world.gust = 0;
await h.run(8);
// (16-bit floats, as the fields hold them)
const f32 = new Float32Array(1), u32 = new Uint32Array(f32.buffer);
const half = x => { f32[0] = x; const b = u32[0], s = (b >>> 16) & 0x8000, e = ((b >>> 23) & 0xff) - 127 + 15, m = b & 0x7fffff; if (e <= 0) return s; if (e >= 31) return s | 0x7c00; return s | (e << 10) | (m >> 13); };
const L = await h.read('L'), S = await h.read('S');
const put = (name, arr) => { const d = new Uint16Array(arr.length); for (let k = 0; k < arr.length; k++) d[k] = half(arr[k]); for (const t of sim.fields[name].tex) dev.queue.writeTexture({ texture: t }, d, { bytesPerRow: n * 8 }, [n, n, 1]); sim.wake?.(); };
const sites = { dry: [270, 380, 0.0], damp: [330, 380, 0.5], soaked: [390, 380, 1.0] }, ci = (x) => Math.floor(x / cell);
for (const [x, z, w] of Object.values(sites)) for (let j = -8; j <= 8; j++) for (let i = -8; i <= 8; i++) {
  const k = (ci(z) + j) * n + ci(x) + i;
  S[k * 4] = w; S[k * 4 + 2] = 0; L[k * 4 + 1] = 0;
  if (Math.abs(i) <= 1 && Math.abs(j) <= 1) L[k * 4] = 9;
}
// the steps: 0.35 m higher than the dry angle allows across one cell side, a row of cells
const steps = { stepDry: [270, 440, 0.0], stepDamp: [330, 440, 0.5] };
for (const [x, z, w] of Object.values(steps)) for (let j = -8; j <= 8; j++) for (let i = -8; i <= 8; i++) {
  const k = (ci(z) + j) * n + ci(x) + i; S[k * 4] = w; S[k * 4 + 2] = 0; L[k * 4 + 1] = 0; L[k * 4] = i < 0 ? 1 + 0.66 * cell + 0.35 : 1;
}
put('L', L); put('S', S);
await h.run(300);
const H = await h.read('H'), L1 = await h.read('L');
const steepest = (x, z) => { let s = 0; for (let j = -7; j <= 7; j++) for (let i = -7; i <= 7; i++) { const k = (ci(z) + j) * n + ci(x) + i;
  for (const m of [k + 1, k + n]) if (L1[k * 4] > 0.02 && L1[m * 4] > 0.02) s = Math.max(s, Math.abs(H[k] - H[m]) / cell); } return +s.toFixed(3); };
for (const [name, [x, z]] of Object.entries(sites)) out[name] = { steepest: steepest(x, z), deg: +(Math.atan(steepest(x, z)) * 180 / Math.PI).toFixed(1) };
for (const [name, [x, z]] of Object.entries(steps)) { const k = ci(z) * n + ci(x); out[name] = { face: +(H[k - 1] - H[k]).toFixed(3), built: +(0.66 * cell + 0.35).toFixed(3) }; }
h.look(330, 405, 0, 0.45, 18);
await h.shot('heaps');
// (a heap or a face that has run settles at the running angle, 0.51 dry, as build 1124 has it: so damp sand's
// cohesion shows as what it adds to that, 0.40 m over a 3 m cell: 0.133, and as 0.40 m more face)
if (on) {
  want('dry sand stands no steeper than its 33 degrees at rest (0.66)', out.dry.steepest <= 0.68, out.dry);
  want('a tall damp heap stands 0.40 m a cell (0.133) steeper than a dry one, within 0.04: not the 65 degrees of before', Math.abs(out.damp.steepest - out.dry.steepest - 0.40 / cell) <= 0.04, { damp: out.damp, dry: out.dry });
  want('saturated sand, once moving, flows far flatter (under 0.5)', out.soaked.steepest < 0.5, out.soaked);
  want('a damp face stands 0.40 m higher than a dry one, within 0.06 (the cohesive height)', Math.abs(out.stepDamp.face - out.stepDry.face - 0.40) <= 0.06, { damp: out.stepDamp, dry: out.stepDry });
}
out.wetsand = on;
out.errors = gpu.errors || 0; want('no GPU errors', !out.errors, out.errors);
out.fails = fails; out.verdict = fails.length ? 'FAILED' : 'ALL PASS';
return out;
