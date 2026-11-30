// Fire: lit in the dry meadow it must spread, faster down wind; it must burn fuel to char, and stop at soaked ground.
const n = g.map.n, cell = g.map.cell;
const half = v => { const s = (v & 0x8000) ? -1 : 1, e = (v >> 10) & 31, m = v & 1023; return e === 0 ? s * 2 ** -14 * (m / 1024) : e === 31 ? NaN : s * 2 ** (e - 15) * (1 + m / 1024); };
const X = 200, Z = 540;
g.world.wind = [5, 0]; g.world.gust = 0; g.world.quickFire = location.search.includes('quickfire');
// soak a band of ground across the wind, 45 m down wind of the fire
h.brush(1, { kind: 3, x: X + 45, z: Z + 60, x0: X + 45, z0: Z - 60, r: 7, s: 0.02 });
await h.run(60);
h.clearBrushes();
await h.run(30);
const S0 = await h.read('S');
const fuel0 = (() => { let s = 0; for (let k = 2; k < S0.length; k += 4) s += half(S0[k]); return s; })();
const wetBand = half(S0[(Math.floor(Z / cell) * n + Math.floor((X + 45) / cell)) * 4]);
h.look(X - 10, Z + 34, 0.4, 0.3, 9);
// light it
h.brush(0, { kind: 2, x: X, z: Z, r: 5.5, s: 9000 });
await h.run(14);
h.clearBrushes();
const out = { fuelCells0: Math.round(fuel0), wetnessOfBand: +wetBand.toFixed(2), frames: [] };
for (const t of (g.world.quickFire ? [3, 12] : [3, 10, 20, 35, 60])) {
  await h.run(Math.round(t * 30) - (out.frames.length ? Math.round(out.frames[out.frames.length - 1].t * 30) : 0));
  const S = await h.read('S'); const Xf = await h.read('X');
  let burning = 0, minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9, charred = 0, maxT = 0, beyond = 0;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = (j * n + i) * 4; const f = half(S[k + 3]); const T = half(S[k + 1]); if (T > maxT) maxT = T;
    const ch = half(Xf[k]); if (ch > 0.5) { charred++; const x = (i + 0.5) * cell, z = (j + 0.5) * cell; if (x > X + 55 && Math.abs(z - Z) < 35) beyond++; }
    if (f > 0.2) { burning++; const x = (i + 0.5) * cell, z = (j + 0.5) * cell; minX = Math.min(minX, x); maxX = Math.max(maxX, x); minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z); } }
  out.frames.push({ t, burningCells: burning, downWind_m: burning ? Math.round(maxX - X) : 0, upWind_m: burning ? Math.round(X - minX) : 0, across_m: burning ? Math.round((maxZ - minZ) / 2) : 0, charredCells: charred, charredBeyondWetBand: beyond, hottest: Math.round(maxT) });
  if (t === 10 || t === 12) await h.shot('1-burning');
}
await h.shot('2-after');
return out;
