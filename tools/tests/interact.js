// How the powers act on the world and on each other, measured in the fields on the small test map, with pictures.
// (What the owner asked for after build 20: a whirl that whirls, a gather and a crush with force, ground that
// dents and cracks, sand that piles up, water that answers the powers, heat that boils it off, wind that feeds fire.)
const n = g.map.n, cell = g.map.cell, size = g.map.size;
const idx = (x, z) => Math.floor(z / cell) * n + Math.floor(x / cell);
const out = {};
g.world.wind = [3, 1]; g.world.gust = 0;
const whirl = (x, z, r, speed) => { g.forced.whirl = speed ? { x, z, r, speed } : null; g.world.whirls.set([x, z, r, speed], 0); if (speed) h.brush(0, { kind: 1, x, z, r, s: speed, mode: 1 }); else h.clearBrushes(); };
const ringMean = (a, ch, stride, x0, z0, r0, r1) => { let s = 0, c = 0; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const d = Math.hypot((i + 0.5) * cell - x0, (j + 0.5) * cell - z0); if (d >= r0 && d < r1) { s += a[(j * n + i) * stride + ch]; c++; } } return c ? s / c : 0; };
const total = (a, ch, stride) => { let s = 0; for (let k = ch; k < a.length; k += stride) s += a[k]; return s * cell * cell; };
const census = () => { const s = g.engine.sim, c = s.census; return { sand: c[1], spray: c[6], liftedWater: c[7], flame: c[8], steam: c[10], screens: +s.seeThrough.toFixed(2) }; };

// ---- 1. a whirl on the dunes: does it lift the sand and carry it up and round?
await h.stand(590, 400, 1.57, 0.02, 9);
let L0 = await h.read('L');
whirl(620, 400, 15, 45);
await h.run(150);
let L1 = await h.read('L'), A1 = await h.read('A'), M1 = await h.read('M');
out.whirlOnSand = { sandInAir_m3: Math.round(total(A1, 0, 4) * 0.001), loftAtCore_m: +M1[idx(622, 400) * 4 + 2].toFixed(1),
  sandDepthChange_m: { core: +(ringMean(L1, 0, 4, 620, 400, 0, 6) - ringMean(L0, 0, 4, 620, 400, 0, 6)).toFixed(2), rim: +(ringMean(L1, 0, 4, 620, 400, 12, 22) - ringMean(L0, 0, 4, 620, 400, 12, 22)).toFixed(2) } };
await h.shot('1-whirl-sand'); out.whirlOnSand.seen = census();
whirl(0, 0, 0, 0); await h.run(120);

// ---- 2. a whirl on the pond: a waterspout
await h.stand(420, 600, 3.14, 0.06, 9);
const D0 = await h.read('D');
whirl(420, 640, 15, 45);
await h.run(120);
const D1 = await h.read('D'), M2 = await h.read('M'), V1 = await h.read('V');
out.whirlOnWater = { depthAtCore_m: [+D0[idx(420, 640)].toFixed(2), +D1[idx(420, 640)].toFixed(2)], waterInAir_m3: Math.round(total(M2, 3, 4)), waterTurning_ms: +Math.hypot(V1[idx(426, 640) * 4], V1[idx(426, 640) * 4 + 1]).toFixed(1) };
await h.shot('2-whirl-water'); out.whirlOnWater.seen = census();
whirl(0, 0, 0, 0); await h.run(150);

// ---- 3. gravity gathers the sand of the dunes to a point, then lets go
await h.stand(590, 430, 1.57, 0.08, 9);
L0 = await h.read('L');
h.brush(0, { kind: 4, x: 620, z: 430, r: 20, s: 34, mode: 2, last: 0 });
await h.run(120);
L1 = await h.read('L'); A1 = await h.read('A');
out.gather = { held4s: { sandInAir_m3: Math.round(total(A1, 0, 4) * 0.001), depthChange_m: { middle: +(ringMean(L1, 0, 4, 620, 430, 0, 8) - ringMean(L0, 0, 4, 620, 430, 0, 8)).toFixed(2), round: +(ringMean(L1, 0, 4, 620, 430, 14, 30) - ringMean(L0, 0, 4, 620, 430, 14, 30)).toFixed(2) } } };
await h.shot('3-gather'); out.gather.seen = census();
h.clearBrushes(); await h.run(150);
let L2 = await h.read('L');
out.gather.letGo5s = { depthChange_m: { middle: +(ringMean(L2, 0, 4, 620, 430, 0, 8) - ringMean(L0, 0, 4, 620, 430, 0, 8)).toFixed(2), round: +(ringMean(L2, 0, 4, 620, 430, 14, 30) - ringMean(L0, 0, 4, 620, 430, 14, 30)).toFixed(2) }, sandChange_pct: +((total(L2, 0, 4) - total(L0, 0, 4)) / total(L0, 0, 4) * 100).toFixed(3) };
await h.shot('3-gather-after');

// ---- 4. gravity crushes: the ground dents, cracks, what grows is flattened
await h.stand(170, 540, 1.57, 0.12, 9);
const H0 = await h.read('H');
h.brush(0, { kind: 4, x: 200, z: 540, r: 15, s: 5.5, mode: 3, last: 1 });
await h.run(90); h.clearBrushes(); await h.run(20);
const H1 = await h.read('H'), E1 = await h.read('E'), X1 = await h.read('X');
out.crushOnMeadow = { groundSank_m: +(H0[idx(200, 540)] - H1[idx(200, 540)]).toFixed(2), atTheRim_m: +(H0[idx(213, 540)] - H1[idx(213, 540)]).toFixed(2), outside_m: +(H0[idx(222, 540)] - H1[idx(222, 540)]).toFixed(2),
  cracked: +E1[idx(200, 540) * 4].toFixed(2), flattened: +E1[idx(200, 540) * 4 + 2].toFixed(2), crownLeft: +X1[idx(200, 540) * 4 + 1].toFixed(2) };
await h.stand(183, 540, 1.57, 0.42, 5);
await h.shot('4-crush');
// a single tap (a slam) on the dunes
await h.stand(560, 470, 1.57, 0.10, 9);
const H2 = await h.read('H');
for (let t = 0; t < 33; t++) { h.brush(4, { kind: 4, x: 590, z: 470, r: 15, s: 5.5 * Math.min(1, (33 - t) / 16.5), mode: 1 }); await h.run(1); }
h.clearBrushes(); await h.run(30);
const H3 = await h.read('H');
out.slamOnDune = { groundSank_m: +(H2[idx(590, 470)] - H3[idx(590, 470)]).toFixed(2) };

// ---- 5. heat on water: poured into the hollow, then boiled off
await h.stand(170, 200, 1.57, 0.14, 9);
h.brush(0, { kind: 3, x: 200, z: 200, r: 12, s: 1.2 }); await h.run(90); h.clearBrushes(); await h.run(60);
const W0 = await h.read('D'); const vol0 = total(W0, 0, 1) ;
const local = a => { let s = 0; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (Math.hypot((i + 0.5) * cell - 200, (j + 0.5) * cell - 200) < 60) s += a[j * n + i]; return Math.round(s * cell * cell); };
const p0 = local(W0);
h.brush(0, { kind: 2, x: 200, z: 200, r: 25, s: 1800, mode: 1 });
await h.run(60); const p1 = local(await h.read('D'));
await h.shot('5-boil'); const seenBoil = census();
await h.run(90); const p2 = local(await h.read('D'));
h.clearBrushes();
out.heatOnWater = { waterInHollow_m3: { before: p0, after2s: p1, after5s: p2 }, seen: seenBoil };

// ---- 6. wind on fire: the same fire lit twice in the meadow, once in still air and once with a wind driven over it
const burn = async (z, windy) => {
  g.world.wind = [0.5, 0]; h.clearBrushes();
  await h.run(30);
  h.brush(0, { kind: 2, x: 150, z, r: 5.5, s: 9000 }); await h.run(14); h.clearBrushes();
  if (windy) h.brush(1, { kind: 1, x: 165, z, r: 45, dx: 1, dz: 0, s: 16, mode: 0 });
  await h.run(300);
  const S = await h.read('S'), X = await h.read('X'); let burning = 0, hottest = 0, charred = 0, maxX = 0;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const zc = (j + 0.5) * cell; if (Math.abs(zc - z) > 45) continue; const k = (j * n + i) * 4; if (S[k + 3] > 0.2) { burning++; maxX = Math.max(maxX, (i + 0.5) * cell - 150); } if (S[k + 1] > hottest) hottest = S[k + 1]; if (X[k] > 0.5) charred++; }
  h.clearBrushes();
  return { burningCells: burning, charredCells: charred, reachDownwind_m: Math.round(maxX), hottest: Math.round(hottest) };
};
out.fireStillAir = await burn(500, false);
out.fireFanned = await burn(600, true);
await h.stand(140, 600, 1.57, 0.10, 9); await h.shot('6-fanned-fire'); out.fireFanned.seen = census();
return out;
