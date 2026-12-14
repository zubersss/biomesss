// Avalanches (round G6) on the lab's snowy hill (or ?place=snow): find a loaded slope (over 0.5 m of snow, 32..45
// degrees, its top), set it off with a ring of force (a bolt's thunderclap, 2 kPa), and over 30 s at the phone's
// schedule measure: the area released, the fastest flow (M.y = 2 + u / 60), how far down it ran (its farthest deposit
// and the alpha angle from the release's top), and the snow in all (ground and air) before and after.
// Before / after: add &avalanche=0; &cold=1 takes the melt out of the snow's budget. node tools/phys.cjs tools/tests/avalanche-rig.js --port 8130 --url "?place=lab&nofolk&nogov&unroll=0" --out /tmp/av.png --w 640 --h 360
g.pause(true);
const { engine, world, gpu, powers, map } = g, { sim } = engine;
const n = map.n, cell = map.cell, A = cell * cell, out = {}, fails = [], on = new URLSearchParams(location.search).get('avalanche') !== '0';
const want = (name, ok, info) => { if (!ok) fails.push(name + ' ' + JSON.stringify(info)); };
sim.setSchedule(2); sim.reset(); powers.reset(); h.clearBrushes();
// (&cold=1: the air 30 degrees colder everywhere, after the reset so its cooling with height stands: no snow melts,
// so the budget is the avalanche's alone)
if (new URLSearchParams(location.search).get('cold') === '1') map.meta.airTemp -= 30; world.time = 0; world.dt = 1 / 30; world.wind = [0.01, 0]; world.rain = 0; world.gust = 0;
// (let what stands past its angle of rest at the start run first: the hill settles before the test)
await h.run(300);
const G = await h.read('G'), M0 = await h.read('M');
// a slope of the land itself at 32..42 degrees, high on the hill; there a slab of 1 m of snow is laid
let best = -1, bestH = -1e9;
for (let j = 2; j < n - 2; j++) for (let i = 2; i < n - 2; i++) {
  const k = j * n + i;
  const drop = Math.max(G[k] - G[k - 1], G[k] - G[k + 1], G[k] - G[k - n], G[k] - G[k + n]), deg = Math.atan(drop / cell) * 180 / Math.PI;
  if (deg >= 32 && deg <= 42 && G[k] > bestH) { bestH = G[k]; best = k; }
}
if (best < 0) throw Error('no slope of 32..42 degrees found');
{
  const f32a = new Float32Array(1), u32a = new Uint32Array(f32a.buffer);
  const half = x => { f32a[0] = x; const b = u32a[0], sg = (b >>> 16) & 0x8000, e = ((b >>> 23) & 0xff) - 127 + 15, m = b & 0x7fffff; if (e <= 0) return sg; if (e >= 31) return sg | 0x7c00; return sg | (e << 10) | (m >> 13); };
  const L = await h.read('L'), bi = best % n, bj = Math.floor(best / n);
  for (let j = -5; j <= 5; j++) for (let i = -5; i <= 5; i++) { const k = (bj + j) * n + bi + i; if (Math.hypot(i, j) <= 5) L[k * 4 + 1] = Math.max(L[k * 4 + 1], 1.0); }
  const d = new Uint16Array(L.length); for (let k = 0; k < L.length; k++) d[k] = half(L[k]);
  for (const t of sim.fields.L.tex) gpu.device.queue.writeTexture({ texture: t }, d, { bytesPerRow: n * 8 }, [n, n, 1]); sim.wake?.();
  await h.run(4);
}
const H0 = await h.read('H'), L0 = await h.read('L');
bestH = H0[best];
const X = (best % n + 0.5) * cell, Z = (Math.floor(best / n) + 0.5) * cell;
out.release = { at: [+X.toFixed(1), +Z.toFixed(1)], top: +bestH.toFixed(1), snow: +L0[best * 4 + 1].toFixed(2) };
const total = async () => { const L = await h.read('L'), Aa = await h.read('A'); let s = 0; for (let k = 0; k < n * n; k++) s += L[k * 4 + 1] * A + Aa[k * 4 + 1] / 1000 * A; return s; };
const s0 = await total();
h.look(X, Z + 40, 0, 0.35, 30); await h.shot('before');
h.brush(1, { kind: 15, x: X, z: Z, r: 12, s: 1, mode: 0 }); await h.run(6); h.clearBrushes();
let umax = 0, released = 0;
for (let t = 0; t < 30; t++) {
  await h.run(30); const M = await h.read('M');
  let rel = 0; for (let k = 0; k < n * n; k++) { if (M[k * 4 + 1] > 1.5) { rel++; umax = Math.max(umax, (M[k * 4 + 1] - 2) * 60); } }
  released = Math.max(released, rel);
}
const L1 = await h.read('L'), s1 = await total();
// how far down: the farthest cell (from the release) that gained over 5 cm of snow, and the drop to it
let far = 0, drop = 0;
for (let k = 0; k < n * n; k++) { if (L1[k * 4 + 1] - L0[k * 4 + 1] < 0.05) continue; const d = Math.hypot((k % n + 0.5) * cell - X, (Math.floor(k / n) + 0.5) * cell - Z); if (d > far) { far = d; drop = bestH - H0[k]; } }
out.flow = { releasedM2: released * A, fastestMs: +umax.toFixed(1), runOutM: +far.toFixed(1), dropM: +drop.toFixed(1), alphaDeg: far > 0 ? +(Math.atan(drop / far) * 180 / Math.PI).toFixed(1) : null };
out.snow = { beforeM3: +s0.toFixed(1), afterM3: +s1.toFixed(1), changePct: +(100 * (s1 - s0) / s0).toFixed(3) };
await h.shot('after');
if (on) {
  want('a ring of force releases the loaded slope', released > 3, out.flow);
  want('it runs as a dense flow (over 5 m/s at the phone\'s step, where 3 m cells carry it at most 5.6 m/s)', umax > 5, out.flow);
  want('nothing made or lost (within 1 %)', Math.abs(out.snow.changePct) < 1, out.snow);
}
out.avalanche = on; out.errors = gpu.errors || 0; want('no GPU errors', !out.errors, out.errors);
out.fails = fails; out.verdict = fails.length ? 'FAILED' : 'ALL PASS';
return out;
