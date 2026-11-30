// Sand: (1) left alone, dunes keep their shape and no sand is made or lost; (2) a strong wind moves sand down wind.
const n = g.map.n, cell = g.map.cell;
const total = async () => { const L = await h.read('L'); const A = await h.read('A'); let s = 0; for (let k = 0; k < L.length; k += 4) s += L[k]; return { L, sand: s * cell * cell }; };
const half = v => { const s = (v & 0x8000) ? -1 : 1, e = (v >> 10) & 31, m = v & 1023; return e === 0 ? s * 2 ** -14 * (m / 1024) : e === 31 ? NaN : s * 2 ** (e - 15) * (1 + m / 1024); };
const air = async () => { const A = await h.read('A'); let s = 0; for (let k = 0; k < A.length; k += 4) s += half(A[k]); return s * cell * cell / 1000; };
g.world.wind = [0, 0]; g.world.gust = 0;
const t0 = await total();
await h.run(90);
const t1 = await total();
let moved = 0, maxMove = 0; for (let k = 0; k < t0.L.length; k += 4) { const d = Math.abs(t1.L[k] - t0.L[k]); moved += d; if (d > maxMove) maxMove = d; }
const res = { sand0_m3: Math.round(t0.sand), sandAfter3sCalm_m3: Math.round(t1.sand), changeCalm_pct: +(100 * (t1.sand - t0.sand) / t0.sand).toFixed(4),
  settledVolume_m3: Math.round(moved * cell * cell / 2), biggestSettle_m: +maxMove.toFixed(2) };
// blow hard across a dune crest for 6 s
const lab = g.map.meta.id === "lab"; const X = lab ? 630 : 2450, Z = lab ? 400 : 1300;
h.look(X - 40, Z + 50, 0.6, 0.22, 9);
await h.shot('0-dune');
h.brush(0, { kind: 1, x: X - 170, z: Z, x0: X + 60, z0: Z, r: 40, dx: -1, dz: 0, s: 40 });
await h.run(180);
const W = await h.read('wind');
const nw = Math.sqrt(W.length / 4), kw = (Math.floor(Z / (g.map.size / nw)) * nw + Math.floor(X / (g.map.size / nw))) * 4;
res.windAtBrush_ms = [+half(W[kw]).toFixed(1), +half(W[kw + 1]).toFixed(1)];
await h.shot('1-blowing');
h.clearBrushes();
await h.run(150);
const t2 = await total();
const inAir = await air();
// where did the sand go: centre of mass of the change, relative to the brush
let lost = 0, gained = 0, gx = 0, lx = 0;
for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = (j * n + i) * 4, d = t2.L[k] - t1.L[k]; const x = (i + 0.5) * cell;
  if (Math.abs((j + 0.5) * cell - Z) < 200 && Math.abs(x - X) < 600) { if (d < 0) { lost -= d; lx += -d * x; } else { gained += d; gx += d * x; } } }
res.erodedNearBrush_m3 = Math.round(lost * cell * cell); res.depositedNear_m3 = Math.round(gained * cell * cell);
res.erosionCentreX = Math.round(lx / (lost || 1)); res.depositCentreX = Math.round(gx / (gained || 1));
res.sandEnd_m3 = Math.round(t2.sand); res.stillInAir_m3 = Math.round(inAir); res.changeTotal_pct = +(100 * (t2.sand + inAir - t1.sand) / t1.sand).toFixed(4);
await h.shot('2-after');
return res;
