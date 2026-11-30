// Running water must cut into sand and carry it on: a jet held on a dune flank makes a channel and a fan below it.
const n = g.map.n, cell = g.map.cell, X = 600, Z = 400;
g.world.wind = [0, 0]; g.world.gust = 0;
await h.run(60);
const L0 = await h.read('L');
h.look(X - 50, Z + 40, 1.0, 0.3, 14);
h.brush(0, { kind: 3, x: X, z: Z, r: 8, s: 3 });
await h.run(360);
h.clearBrushes();
await h.shot('1-jet');
await h.run(150);
const L1 = await h.read('L'); const W1 = await h.read('W');
let cut = 0, fill = 0, deepest = 0, total0 = 0, total1 = 0, wet = 0;
for (let k = 0; k < L0.length; k += 4) { const d = L1[k] - L0[k]; total0 += L0[k]; total1 += L1[k]; if (d < 0) { cut -= d; if (-d > deepest) deepest = -d; } else fill += d; if (W1[k] > 0.05) wet++; }
const half = v => { const s = (v & 0x8000) ? -1 : 1, e = (v >> 10) & 31, m = v & 1023; return e === 0 ? s * 2 ** -14 * (m / 1024) : e === 31 ? NaN : s * 2 ** (e - 15) * (1 + m / 1024); };
const A = await h.read('A'); let inTransport = 0; for (let k = 0; k < A.length; k += 4) inTransport += half(A[k]);
await h.shot('2-after');
return { cut_m3: Math.round(cut * cell * cell), deposited_m3: Math.round(fill * cell * cell), deepestCut_m: +deepest.toFixed(2), stillCarried_m3: Math.round(inTransport * cell * cell / 1000),
  sandChange_pct: +(100 * (total1 + inTransport / 1000 - total0) / total0).toFixed(3) };
