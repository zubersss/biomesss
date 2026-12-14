// The dust wall at a downburst's gust front (physics round W11): a burst of R0 60 m from a 2 km base at full strength
// (U_max 33.75 m/s) over the lab's dunes at (630, 390), as the Storm makes it (a wind brush of mode 0.375, R in y,
// its column widening and coming up and down as game/downburst.js has it), stepped for 20 s. Every 2 s: by ring of
// 20 m round it, the height what hangs in the air is held at (M.z, m: the mean over the cells that carry sand) and
// the sand in the air (A.x). The wall: its highest ring, and how high, at each time; how long after the burst the
// air's load is down under a metre everywhere. And (the review of W8-W12) the sand budget, the ground's (L.x, m) and
// the air's (A.x, mm) summed over the whole map, against its sum at the start: nothing made or lost over the wall's
// life; and the wall's front, the radius (10 m bins) where the air holds most sand outside the column, with its speed
// over the burst's first 12 s (a straight line through it).
// node tools/phys.cjs tools/tests/dust-wall.js --url "?place=lab&nofolk&nogov&unroll=0" --out shots/dw.png --w 320 --h 180
// With &dustwall=0 for the build before; it exits 1 on NaN, or (with the wall) when nothing rose over 10 m.
if (g.map.meta.id !== 'lab') throw Error('Use ?place=lab');
g.pause(true);
const { world } = g, n = g.map.n, cell = g.map.cell, X = 630, Z = 390, R0 = 60, U = 33.75, wall = !/dustwall=0|downburst=0/.test(location.search);
world.wind = [2, 0]; world.gust = 0; world.rain = 0; h.clearBrushes();
const env = t => (t < 0 || t > 12) ? 0 : Math.min(1, t / 2) * Math.min(1, (12 - t) / 4.8), Rof = t => R0 * (1 + 0.6 * Math.min(Math.max(t, 0), 12) / 12);
await h.run(60);
let nan = 0; const rows = [], budget = [], front = []; let budget0 = null;
const read = async t => {
  const M = await h.read('M'), A = await h.read('A'), L = await h.read('L'), rings = new Array(8).fill(0).map(() => [0, 0, 0]), fine = new Float64Array(24);
  let ground = 0, air = 0;
  for (let k = 0; k < n * n; k++) { ground += L[k * 4]; air += A[k * 4] / 1000; }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const r = Math.hypot((i + 0.5) * cell - X, (j + 0.5) * cell - Z), b = Math.floor(r / 20); if (b >= 8) continue;
    const k = (j * n + i) * 4; if (!Number.isFinite(M[k + 2]) || !Number.isFinite(A[k])) { nan++; continue; }
    if (A[k] > 0.01) { rings[b][0] += M[k + 2]; rings[b][1]++; } rings[b][2] += A[k];
    const fb = Math.floor(r / 10); if (fb < 24) fine[fb] += A[k];
  }
  // (the front: the 10 m bin outside the column's radius then that holds the most sand in the air)
  let fr = -1, fv = 0; for (let b = Math.ceil(Rof(t) / 10); b < 24; b++) if (fine[b] > fv) { fv = fine[b]; fr = b * 10 + 5; }
  const total = ground + air; if (budget0 === null) budget0 = total;
  budget.push(+((total - budget0) / budget0).toExponential(2)); front.push([t, fv > 1 ? fr : null]);
  const loft = rings.map(q => +(q[1] ? q[0] / q[1] : 0).toFixed(1)), sand = rings.map(q => +q[2].toFixed(1));
  let top = 0, at = -1; loft.forEach((v, b) => { if (v > top) { top = v; at = b; } });
  rows.push({ t, wallRing: at >= 0 ? `${at * 20}-${at * 20 + 20} m` : '-', wallTop: top, loft, sand });
  return top;
};
let downAt = null;
for (let t = 0; t <= 40; t += 2) {
  const top = await read(t);
  if (t > 12 && downAt === null && top < 1) downAt = t;
  for (let s = 0; s < 60; s++) {
    const tt = t + s / 30, e = env(tt);
    if (e > 0) h.brush(0, { kind: 1, x: X, z: Z, r: 3 * Rof(tt), s: U * e, dx: 0, dz: 0, mode: 0.375, y: Rof(tt) }); else h.clearBrushes();
    await h.run(1);
  }
}
h.clearBrushes();
const highest = Math.max(...rows.map(r => r.wallTop));
// (the front's speed: least squares through its radius over the burst's 2nd to 12th second)
const fp = front.filter(([t, r]) => r !== null && t >= 2 && t <= 12); let speed = null;
if (fp.length >= 3) { const mt = fp.reduce((a, q) => a + q[0], 0) / fp.length, mr = fp.reduce((a, q) => a + q[1], 0) / fp.length; let sxy = 0, sxx = 0; for (const [t, r] of fp) { sxy += (t - mt) * (r - mr); sxx += (t - mt) ** 2; } speed = +(sxy / sxx).toFixed(2); }
const drift = Math.max(...budget.map(v => Math.abs(v)));
return { dustwall: wall, highest, downAfter: downAt, budget: { worstShare: drift, each2s: budget }, front: { speed, at: front }, rows: rows.filter((r, i) => i % 2 === 0), nan, pass: nan === 0 && (!wall || highest > 10) && drift < 1e-3 };
