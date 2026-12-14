// The dust wall at a downburst's gust front (physics round W11): a burst of R0 60 m from a 2 km base at full strength
// (U_max 33.75 m/s) over the lab's dunes at (630, 390), as the Storm makes it (a wind brush of mode 0.375, R in y,
// its column widening and coming up and down as game/downburst.js has it), stepped for 20 s. Every 2 s: by ring of
// 20 m round it, the height what hangs in the air is held at (M.z, m: the mean over the cells that carry sand) and
// the sand in the air (A.x). The wall: its highest ring, and how high, at each time; how long after the burst the
// air's load is down under a metre everywhere.
// node tools/phys.cjs tools/tests/dust-wall.js --url "?place=lab&nofolk&nogov&unroll=0" --out shots/dw.png --w 320 --h 180
// With &dustwall=0 for the build before; it exits 1 on NaN, or (with the wall) when nothing rose over 10 m.
if (g.map.meta.id !== 'lab') throw Error('Use ?place=lab');
g.pause(true);
const { world } = g, n = g.map.n, cell = g.map.cell, X = 630, Z = 390, R0 = 60, U = 33.75, wall = !/dustwall=0|downburst=0/.test(location.search);
world.wind = [2, 0]; world.gust = 0; world.rain = 0; h.clearBrushes();
const env = t => (t < 0 || t > 12) ? 0 : Math.min(1, t / 2) * Math.min(1, (12 - t) / 4.8), Rof = t => R0 * (1 + 0.6 * Math.min(Math.max(t, 0), 12) / 12);
await h.run(60);
let nan = 0; const rows = [];
const read = async t => {
  const M = await h.read('M'), A = await h.read('A'), rings = new Array(8).fill(0).map(() => [0, 0, 0]);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const r = Math.hypot((i + 0.5) * cell - X, (j + 0.5) * cell - Z), b = Math.floor(r / 20); if (b >= 8) continue;
    const k = (j * n + i) * 4; if (!Number.isFinite(M[k + 2]) || !Number.isFinite(A[k])) { nan++; continue; }
    if (A[k] > 0.01) { rings[b][0] += M[k + 2]; rings[b][1]++; } rings[b][2] += A[k];
  }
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
return { dustwall: wall, highest, downAfter: downAt, rows: rows.filter((r, i) => i % 2 === 0), nan, pass: nan === 0 && (!wall || highest > 10) };
