// Round L6 in the game: the plume over a grass fire on open lab grass, and over a held Fire power, base against this
// round (?plume=0 for the old law in the same build): the rise the wind grid carries (.w, m/s), at most and over the
// fire, and how many particles go up faster than 2 m/s near it.
//   node tools/phys.cjs tools/tests/plume-rig.js --port 8130 --url "?place=lab&nofolk&nogov&unroll=0" --out shot.png --w 640 --h 360
const n = g.map.n, cell = g.map.cell, size = g.map.size;
g.world.windBase = [3, 0]; g.world.wind = [3, 0]; g.world.gust = 0; g.weather.gust = 0; g.weather.cloud = -1; g.world.sky.cloudiness = 0;
await h.run(120);
const S0 = await h.read('S'), X0 = await h.read('X');
let X = 92, Z = 686;
{ let best = null; const at = (x, z) => (Math.floor(z / cell) * n + Math.floor(x / cell));
  for (let dz = -240; dz <= 240; dz += 6) for (let dx = -150; dx <= 400; dx += 6) { const x = 170 + dx, z = 560 + dz; if (x < 40 || x > 660 || z < 40 || z > 720) continue; let ok = true;
    for (let s = -15; s <= 30 && ok; s += 3) for (let w = -15; w <= 15 && ok; w += 3) { const c = at(x + s, z + w); if (X0[c * 4 + 1] > 0.05 || S0[c * 4 + 2] < 0.3) ok = false; }
    if (ok && (!best || Math.hypot(dx, dz) < best.d)) best = { x, z, d: Math.hypot(dx, dz) }; }
  if (best) { X = best.x; Z = best.z; } }
const plume = async () => { const W = await h.read('wind'), nw = Math.sqrt(W.length / 4); let most = 0, sum = 0, k = 0;
  for (let j = 0; j < nw; j++) for (let i = 0; i < nw; i++) { const x = (i + 0.5) * size / nw, z = (j + 0.5) * size / nw; if (Math.hypot(x - X, z - Z) > 60) continue;
    const w = W[(j * nw + i) * 4 + 3]; most = Math.max(most, w); sum += w; k++; } return { most: +most.toFixed(2), mean: +(sum / k).toFixed(2) }; };
const out = { plume: !/plume=0/.test(location.search), site: [X, Z], grass: {}, power: {} };
h.look(X - 25, Z + 25, 2.4, 0.35, 18);
h.brush(0, { kind: 2, x: X, z: Z, r: 3, s: 9000 }); await h.run(10); h.clearBrushes();
for (const t of [5, 15]) { await h.run(t === 5 ? 140 : 300); out.grass['t' + t] = await plume(); }
await h.shot('grass');
// the Fire power held on bare ground away from the grass fire: heat 2000 a second over 6 m for 4 s
const PX = X, PZ = Z - 90;
h.brush(1, { kind: 2, x: PX, z: PZ, r: 6, s: 2000, mode: 1 }); await h.run(120);
{ const W = await h.read('wind'), nw = Math.sqrt(W.length / 4); let most = 0;
  for (let j = 0; j < nw; j++) for (let i = 0; i < nw; i++) { const x = (i + 0.5) * size / nw, z = (j + 0.5) * size / nw; if (Math.hypot(x - PX, z - PZ) < 30) most = Math.max(most, W[(j * nw + i) * 4 + 3]); }
  const S = await h.read('S'); let hot = 0; for (let c = 0; c < n * n; c++) hot = Math.max(hot, S[c * 4 + 1]);
  out.power = { plumeMost: +most.toFixed(2), hottestGround: Math.round(hot) }; }
h.look(PX - 25, PZ + 25, 2.4, 0.35, 18); await h.shot('power');
h.clearBrushes();
out.pass = !g.gpu.errors;
out.errors = g.gpu.errors;
return out;
