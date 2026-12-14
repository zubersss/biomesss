// Round L2: how fast a grass fire runs in the lab's meadow, against Rothermel's rate for short grass (game/fire.js).
// One case a run: ?case=calm or ?case=wind (8 m/s along +x). Lit with a tapped flame; the front is where the cells have
// caught (burning, or charred), measured between 10 and 30 s after the light so its catching does not count.
//   node tools/phys.cjs tools/tests/fire-spread.js --port 8130 --url "?place=lab&nofolk&nogov&unroll=0&case=wind" --out shot.png --w 640 --h 360
const n = g.map.n, cell = g.map.cell, which = new URLSearchParams(location.search).get('case') || 'wind';
let X = 170, Z = 560; const U = which === 'calm' ? 0 : 8;
g.world.windBase = [U, 0]; g.world.wind = [U, 0]; g.world.gust = 0; g.weather.gust = 0; g.weather.cloud = -1; g.world.sky.cloudiness = 0;
await h.run(240);           // (the wind grid comes to the wind)
const W = await h.read('wind'), nw = Math.sqrt(W.length / 4);
const S0 = await h.read('S'), X0 = await h.read('X');
// (the meadow has groves: under a crown the fuel is litter, game/fire.js, which creeps. Lit where the grass is open, with
// 60 m of open grass down wind of it, the nearest such to the meadow's middle)
{ let best = null; const at = (x, z) => (Math.floor(z / cell) * n + Math.floor(x / cell));
  for (let dz = -240; dz <= 240; dz += 6) for (let dx = -150; dx <= 400; dx += 6) { const x = 170 + dx, z = 560 + dz; if (x < 40 || x > 660 || z < 40 || z > 720) continue; let ok = true;
    for (let s = 0; s <= 60 && ok; s += 3) for (let w = -9; w <= 9 && ok; w += 3) { const c = at(x + s, z + w); if (X0[c * 4 + 1] > 0.05 || S0[c * 4 + 2] < 0.3) ok = false; }
    if (ok && (!best || Math.hypot(dx, dz) < best.d)) best = { x, z, d: Math.hypot(dx, dz) }; }
  if (best) { X = best.x; Z = best.z; } }
const wk = (Math.floor(Z / g.map.size * nw) * nw + Math.floor(X / g.map.size * nw)) * 4;
let wet = 0, fuel = 0, k0 = 0;
for (let j = -6; j <= 6; j++) for (let i = -6; i <= 6; i++) { const k = ((Math.floor(Z / cell) + j) * n + Math.floor(X / cell) + i) * 4; wet += S0[k]; fuel += S0[k + 2]; k0++; }
h.look(X - 30, Z - 20, 2.2, 0.6, 16);
h.brush(0, { kind: 2, x: X, z: Z, r: 3, s: 9000 });
await h.run(10);
h.clearBrushes();
const out = { case: which, site: [X, Z], canopy: +X0[(Math.floor(Z / cell) * n + Math.floor(X / cell)) * 4 + 1].toFixed(3), openWind: g.world.wind.map(v => +v.toFixed(2)), windAtFire: [+W[wk].toFixed(2), +W[wk + 1].toFixed(2)], wet: +(wet / k0).toFixed(3), fuel: +(fuel / k0).toFixed(3), at: [] };
let t = 0;
// every two seconds: where the front is, and each caught cell's peak fire and the fuel it had and has
const peak = new Float32Array(n * n), fuel0 = new Float32Array(n * n).fill(-1), fuelNow = new Float32Array(n * n);
for (let T = 2; T <= 30; T += 2) {
  await h.run(Math.round((T - t) * 30)); t = T;
  const S = await h.read('S'), Xf = await h.read('X');
  let x1 = X, x0 = X, z1 = Z, burning = 0;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const c = j * n + i, x = (i + 0.5) * cell, z = (j + 0.5) * cell;
    if (Math.hypot(x - X, z - Z) > 200) continue;
    if (fuel0[c] < 0) fuel0[c] = S0[c * 4 + 2];
    peak[c] = Math.max(peak[c], S[c * 4 + 3]); fuelNow[c] = S[c * 4 + 2];
    const caught = S[c * 4 + 3] > 0.1 || Xf[c * 4] > 0.05; if (!caught) continue;
    if (S[c * 4 + 3] > 0.1) burning++;
    if (Math.abs(z - Z) < 6) { x1 = Math.max(x1, x); x0 = Math.min(x0, x); }
    if (Math.abs(x - X) < 6) z1 = Math.max(z1, z); }
  if (T % 10 === 0) out.at.push({ t: T, head: +(x1 - X).toFixed(1), back: +(X - x0).toFixed(1), flank: +(z1 - Z).toFixed(1), burning });
  if (T === 20) await h.shot('burning');
}
const a = out.at[0], b = out.at[2];
out.rate = { head: +((b.head - a.head) / 20).toFixed(3), back: +((b.back - a.back) / 20).toFixed(3), flank: +((b.flank - a.flank) / 20).toFixed(3) };
// the cells caught: how hard they burnt, and the share of their fuel used (of those with fuel to burn)
let caughtN = 0, hard = 0, used = 0, spots = 0;
for (let c = 0; c < n * n; c++) if (peak[c] > 0.1 && fuel0[c] > 0.05) { caughtN++; if (peak[c] >= 0.5) hard++; used += 1 - fuelNow[c] / fuel0[c];
  const x = (c % n + 0.5) * cell; if (x - X > b.head + 6) spots++; }
out.caught = { cells: caughtN, peakOver05: hard, meanFuelUsed: +(used / Math.max(caughtN, 1)).toFixed(3), spotsAheadOfHead: spots };
out.pass = !g.gpu.errors;
out.errors = g.gpu.errors;
return out;
