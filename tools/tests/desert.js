// The desert as it opens: is the sand at rest, does the spring hold the pool at its level, is sand blowing off the
// crests in the prevailing wind; and a look at a dust devil. (Short: a step of the full map is slow in the test browser.)
const n = g.map.n, cell = g.map.cell;
const idx = (x, z) => Math.floor(z / cell) * n + Math.floor(x / cell);
const out = {};
const pool = async () => { const H = await h.read('H'), D = await h.read('D'); const k = idx(900, 2080); let vol = 0, cells = 0; for (let i = 0; i < D.length; i++) if (D[i] > 0.01) { vol += D[i]; cells++; } return { surfaceAtSpring: +(H[k] + D[k]).toFixed(2), wetCells: cells, water_m3: Math.round(vol * cell * cell) }; };
out.poolAtStart = await pool();
await h.run(90);
const M = await h.read('M'), A = await h.read('A'), L = await h.read('L');
let sliding = 0, inAir = 0, airMax = 0, sand = 0;
for (let k = 0; k < n * n; k++) { if (M[k * 4] > 0.3) sliding++; inAir += A[k * 4]; if (A[k * 4] > airMax) airMax = A[k * 4]; sand += L[k * 4]; }
out.after3s = { cellsWithSandSliding: sliding, sandInAir_m3: Math.round(inAir * 0.001 * cell * cell), mostInAir_mm: +airMax.toFixed(1), sand_m3: Math.round(sand * cell * cell), pool: await pool() };
// boil a hole in the pool, then let the spring fill it again
h.brush(0, { kind: 2, x: 900, z: 2080, r: 30, s: 3000, mode: 1 });
await h.run(120); h.clearBrushes();
out.afterHeat4s = await pool();
await h.run(240);
out.then8sLater = await pool();
// a dust devil 120 m ahead
await h.stand(1500, 1420, 1.2, 0.02, 6.2);
const d = g.devils[0]; d.x = 1500 + Math.sin(1.2) * 120; d.z = 1420 - Math.cos(1.2) * 120; d.T = 40; d.life = 20; d.wob = 0; g.devils[1].wait = 999;
await h.run(60);
await h.shot('devil');
return out;
