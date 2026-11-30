// Water: pour into the hollow near the start; it must pool level, rise, and spill over the low lip to the south-east.
const n = g.map.n, cell = g.map.cell, lab = g.map.meta.id === "lab", CX = lab ? 200 : 1470, CZ = lab ? 200 : 1580, R = lab ? 14 : 25;
const solid = k => g.map.ground[k] + g.map.layers[k * 4] + g.map.layers[k * 4 + 1];
h.look(CX - 20, CZ + (lab ? 75 : 150), 0.25, 0.36, 16);
await h.shot('0-before');
h.brush(0, { kind: 3, x: CX, z: CZ, r: R, s: 8 });
await h.run(120);
h.clearBrushes();
await h.run(150);
const w1 = await h.read('D'); const H1 = await h.read('H');
await h.shot('1-pool');
let surf = [], maxD = 0;
for (let j = Math.floor((CZ - 60) / cell); j < Math.floor((CZ + 60) / cell); j++) for (let i = Math.floor((CX - 60) / cell); i < Math.floor((CX + 60) / cell); i++) {
  const k = j * n + i, d = w1[k];
  if (d > 0.25) { surf.push(H1[k] + d); if (d > maxD) maxD = d; }
}
surf.sort((a, b) => a - b);
const q = f => +(surf[Math.floor(surf.length * f)] || 0).toFixed(3);
const res = { poolCells: surf.length, maxDepth: +maxD.toFixed(2), surfaceP5: q(0.05), surfaceP50: q(0.5), surfaceP95: q(0.95) };
res.levelWithin_m = +(q(0.95) - q(0.05)).toFixed(3);
// keep pouring until it spills
h.brush(0, { kind: 3, x: CX, z: CZ, r: R, s: 8 });
await h.run(260);
h.clearBrushes();
await h.run(120);
const w2 = await h.read('D'); const v2 = await h.read('V');
let spilled = 0, elsewhere = 0, maxV = 0;
for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
  const x = (i + 0.5) * cell - CX, z = (j + 0.5) * cell - CZ; const along = (x + z) * 0.7071, across = Math.abs((x - z) * 0.7071);
  const k = (j * n + i) * 4, vol = w2[k / 4] * cell * cell, r = Math.hypot(x, z);
  if (along > (lab ? 50 : 75) && along < 900 && across < (lab ? 30 : 60)) spilled += vol; else if (r > (lab ? 62 : 75) && r < (lab ? 150 : 400)) elsewhere += vol;
  if (r < 500) maxV = Math.max(maxV, Math.hypot(v2[k], v2[k + 1]));
}
res.spilledDownChannel_m3 = Math.round(spilled); res.leakedElsewhere_m3 = Math.round(elsewhere); res.fastestWater_ms = +maxV.toFixed(1);
let bad = 0; for (let k = 0; k < w2.length; k++) if (!(w2[k] === w2[k]) || Math.abs(w2[k]) > 1e6) bad++;
res.badNumbers = bad;
h.look(CX + (lab ? 90 : 70), CZ + (lab ? 120 : 170), -0.45, 0.4, 16);
await h.shot('2-spill');
return res;
