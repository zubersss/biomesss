// Gravity: "lighter" over the pond must lift water into the air and hold it; letting go must bring it back.
const n = g.map.n, cell = g.map.cell, X = 420, Z = 640;
const half = v => { const s = (v & 0x8000) ? -1 : 1, e = (v >> 10) & 31, m = v & 1023; return e === 0 ? s * 2 ** -14 * (m / 1024) : e === 31 ? NaN : s * 2 ** (e - 15) * (1 + m / 1024); };
const near = async () => { const W = await h.read('W'), M = await h.read('M'); let w = 0, air = 0, loft = 0, c = 0;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = (i + 0.5) * cell - X, z = (j + 0.5) * cell - Z; if (x * x + z * z < 110 * 110) { const k = (j * n + i) * 4; w += W[k]; air += half(M[k + 3]); if (half(M[k + 2]) > 1) { loft += half(M[k + 2]); c++; } } }
  return { onGround_m3: Math.round(w * cell * cell), inAir_m3: Math.round(air * cell * cell), meanLoft_m: c ? +(loft / c).toFixed(1) : 0, liftedCells: c }; };
g.world.wind = [0, 0]; g.world.gust = 0;
h.look(X - 30, Z + 70, 0.35, 0.3, 20);
const res = { before: await near() };
h.brush(0, { kind: 4, x: X, z: Z, r: 30, s: 2.4, mode: 0 });
await h.run(90);
res.held3s = await near();
const G = await h.read('grav'); const ng = Math.sqrt(G.length / 4);
res.gravityAtCentre = +half(G[(Math.floor(Z / (g.map.size / ng)) * ng + Math.floor(X / (g.map.size / ng))) * 4]).toFixed(2);
await h.shot('1-lifted');
h.clearBrushes();
await h.run(120);
res.released4s = await near();
await h.shot('2-released');
// gather: a gravity point
h.brush(0, { kind: 4, x: X, z: Z, r: 20, s: 10, mode: 2 });
await h.run(150);
res.gathered5s = await near();
h.clearBrushes();
await h.run(150);
res.afterAll = await near();
res.total_change_pct = +(100 * (res.afterAll.onGround_m3 + res.afterAll.inAir_m3 - res.before.onGround_m3) / res.before.onGround_m3).toFixed(2);
return res;
