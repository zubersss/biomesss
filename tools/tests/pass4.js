// Physics pass 4, measured on the small map: a storm digging, clashing winds over water, a fire that burns a grove
// down and leaves soot, glass made and broken, the lift drawing up the land and what grows on it.
const n = g.map.n, cell = g.map.cell, size = g.map.size;
const idx = (x, z) => Math.floor(z / cell) * n + Math.floor(x / cell);
const out = {};
g.world.wind = [1, 0]; g.world.gust = 0; g.world.shed = 0;
const ringMean = (a, ch, stride, x0, z0, r0, r1) => { let s = 0, c = 0; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const d = Math.hypot((i + 0.5) * cell - x0, (j + 0.5) * cell - z0); if (d >= r0 && d < r1) { s += a[(j * n + i) * stride + ch]; c++; } } return c ? s / c : 0; };
const total = (a, ch, stride) => { let s = 0; for (let k = ch; k < a.length; k += stride) s += a[k]; return s * cell * cell; };
const census = () => { const s = g.engine.sim, c = s.census; return { sand: c[1], snow: c[2], leaf: c[3], ember: c[5], spray: c[6], drops: c[7], flame: c[8], smoke: c[9], steam: c[10], screens: +s.seeThrough.toFixed(2) }; };

// ---- 1. a storm on the dunes for three seconds: how deep does it dig?
let L0 = await h.read('L');
h.brush(0, { kind: 1, x: 600, z: 520, r: 15, dx: 1, dz: 0, s: 45, mode: 0 });
await h.run(90); h.clearBrushes(); await h.run(45);
let L1 = await h.read('L');
out.stormDigs3s = { inTheWind_m: +(ringMean(L1, 0, 4, 600, 520, 0, 8) - ringMean(L0, 0, 4, 600, 520, 0, 8)).toFixed(2), sandChange_pct: +((total(L1, 0, 4) + total(await h.read('A'), 0, 4) * 0.001 - total(L0, 0, 4)) / total(L0, 0, 4) * 100).toFixed(3) };

// ---- 2. two winds head on over the pond: the water is thrown up
await h.stand(420, 596, 3.14, 0.10, 9);
const D0 = await h.read('D');
h.brush(0, { kind: 1, x: 420, z: 640, r: 20, dx: 1, dz: 0, s: 40, mode: 0 });
h.brush(1, { kind: 1, x: 420, z: 640, r: 20, dx: -1, dz: 0, s: 40, mode: 0 });
await h.run(90);
const M1 = await h.read('M');
out.windsClashOnWater = { waterInAir_m3: Math.round(total(M1, 3, 4)), loft_m: +M1[idx(420, 640) * 4 + 2].toFixed(1) };
await h.shot('2-clash-on-water'); out.windsClashOnWater.seen = census();
h.clearBrushes(); await h.run(120);

// ---- 3. a fire in the grove (the meadow has crowns): does it burn the crowns away, char the ground, and leave soot down wind?
g.world.wind = [4, 0];
await h.stand(170, 548, 1.3, 0.10, 8);
const X0 = await h.read('X'), La = await h.read('L');
const crownSum = X => { let s = 0, c = 0; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = (i + 0.5) * cell, z = (j + 0.5) * cell; if (Math.hypot(x - 200, z - 540) < 30) { s += X[(j * n + i) * 4 + 1]; c++; } } return +(s / c).toFixed(3); };
h.brush(0, { kind: 2, x: 195, z: 540, r: 8, s: 9000 });
await h.run(20); h.clearBrushes();
await h.run(160);
await h.shot('3-fire'); const seenFire = census();
await h.run(420);
const X1 = await h.read('X'), Lb = await h.read('L');
let sootCells = 0; for (let k = 0; k < n * n; k++) if (Lb[k * 4 + 3] > 0.003 && X1[k * 4] < 0.3) sootCells++;
out.fire = { crownWithin30m: [crownSum(X0), crownSum(X1)], charAtStart: +X1[idx(195, 540) * 4].toFixed(2), ashAtStart_mm: +(Lb[idx(195, 540) * 4 + 3] * 1000).toFixed(1), sootyCellsBeyondTheBurn: sootCells, seen: seenFire };
await h.shot('3-burnt');
g.world.wind = [1, 0];

// ---- 4. sand to glass with heat, glass back to sand under a crush
await h.stand(575, 380, 1.57, 0.2, 7);
h.brush(0, { kind: 2, x: 600, z: 380, r: 8, s: 3000, mode: 1 }); await h.run(90); h.clearBrushes(); await h.run(60);
let X2 = await h.read('X');
out.glass = { made: +X2[idx(600, 380) * 4 + 2].toFixed(2), grip: +X2[idx(600, 380) * 4 + 3].toFixed(1) };
await h.shot('4-glass');
h.brush(0, { kind: 4, x: 600, z: 380, r: 12, s: 5.5, mode: 3, last: 1 }); await h.run(30);
await h.shot('4-glass-shatter'); out.glass.shardsSeen = census().snow;
await h.run(45); h.clearBrushes(); await h.run(20);
X2 = await h.read('X'); const E2 = await h.read('E');
out.glass.afterCrush = +X2[idx(600, 380) * 4 + 2].toFixed(2); out.glass.cracked = +E2[idx(600, 380) * 4].toFixed(2);

// ---- 5. the lift on a small area: the land is drawn up, what grows is pulled out, sand and water hang in the air
await h.stand(176, 590, 1.57, 0.06, 9);
const Hb = await h.read('H');
h.brush(0, { kind: 4, x: 205, z: 590, r: 8, s: 3.0, mode: 3, last: -1 });
await h.run(100);
const Hl = await h.read('H'), El = await h.read('E'), Ml = await h.read('M');
out.liftSmall = { landRose_m: { middle: +(Hl[idx(205, 590)] - Hb[idx(205, 590)]).toFixed(2), halfWay: +(Hl[idx(209, 590)] - Hb[idx(209, 590)]).toFixed(2), outside: +(Hl[idx(216, 590)] - Hb[idx(216, 590)]).toFixed(2) }, uprooted: +El[idx(205, 590) * 4 + 2].toFixed(2), hangingAt_m: +Ml[idx(205, 590) * 4 + 2].toFixed(1) };
await h.shot('5-lift');
h.clearBrushes(); await h.run(90);
const Hr = await h.read('H');
out.liftSmall.afterLettingGo_m = +(Hr[idx(205, 590)] - Hb[idx(205, 590)]).toFixed(2);
await h.shot('5-lift-after');
// a wide lift: the land rises less
const Hw0 = await h.read('H');
h.brush(0, { kind: 4, x: 300, z: 480, r: 50, s: 3.0, mode: 3, last: -1 }); await h.run(100); h.clearBrushes(); await h.run(30);
const Hw1 = await h.read('H');
out.liftWide50m = { landRose_m: +(Hw1[idx(300, 480)] - Hw0[idx(300, 480)]).toFixed(2) };
return out;
