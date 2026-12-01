// Physics pass 3, measured on the small map: winds that clash, wind that shapes sand and shoves water aside, the
// whirl's funnel, a crush with a raised rim, the black hole, and ice (grown, melted by heat, shattered by gravity).
const n = g.map.n, cell = g.map.cell, size = g.map.size;
const idx = (x, z) => Math.floor(z / cell) * n + Math.floor(x / cell);
const out = {};
g.world.wind = [1, 0]; g.world.gust = 0;
const ringMean = (a, ch, stride, x0, z0, r0, r1) => { let s = 0, c = 0; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const d = Math.hypot((i + 0.5) * cell - x0, (j + 0.5) * cell - z0); if (d >= r0 && d < r1) { s += a[(j * n + i) * stride + ch]; c++; } } return c ? s / c : 0; };
const boxMean = (a, ch, stride, x0, x1, z0, z1) => { let s = 0, c = 0; for (let j = Math.floor(z0 / cell); j < z1 / cell; j++) for (let i = Math.floor(x0 / cell); i < x1 / cell; i++) { s += a[(j * n + i) * stride + ch]; c++; } return c ? s / c : 0; };
const total = (a, ch, stride) => { let s = 0; for (let k = ch; k < a.length; k += stride) s += a[k]; return s * cell * cell; };
const census = () => { const s = g.engine.sim, c = s.census; return { sand: c[1], snow: c[2], spray: c[6], drops: c[7], flame: c[8], steam: c[10], screens: +s.seeThrough.toFixed(2) }; };
const hole = (x, z, y, pull, age01, eventR) => { const h = pull > 0 ? { x, y, z, pull, flash: 0, eventR, reach: 46, deep: 7, age: age01 * 7.5 } : null; g.forced.hole = h || { x: 0, y: 0, z: 0, pull: 0, flash: 0, eventR: 0, reach: 46, deep: 7, age: 0 }; g.world.hole.set([x, z, 46, pull, eventR, y, age01, 7]); };

// ---- 1. two winds driven at each other over the dunes
await h.stand(620, 440, 0, 0.10, 9);
let L0 = await h.read('L');
h.brush(0, { kind: 1, x: 600, z: 400, r: 22, dx: 1, dz: 0, s: 35, mode: 0 });
h.brush(1, { kind: 1, x: 640, z: 400, r: 22, dx: -1, dz: 0, s: 35, mode: 0 });
await h.run(150);
let L1 = await h.read('L'), M1 = await h.read('M'), W1 = await h.read('wind');
const nw = Math.round(Math.sqrt(W1.length / 4)), wAt = (x, z) => { const k = (Math.floor(z / size * nw) * nw + Math.floor(x / size * nw)) * 4; return [+W1[k].toFixed(1), +W1[k + 1].toFixed(1), +W1[k + 3].toFixed(1)]; };
out.windsClash = { sandDepthChange_m: { underLeftWind: +(boxMean(L1, 0, 4, 585, 600, 392, 408) - boxMean(L0, 0, 4, 585, 600, 392, 408)).toFixed(2), whereTheyMeet: +(boxMean(L1, 0, 4, 614, 626, 392, 408) - boxMean(L0, 0, 4, 614, 626, 392, 408)).toFixed(2), underRightWind: +(boxMean(L1, 0, 4, 640, 655, 392, 408) - boxMean(L0, 0, 4, 640, 655, 392, 408)).toFixed(2) },
  loftWhereTheyMeet_m: +M1[idx(620, 400) * 4 + 2].toFixed(1), gridWindWhereTheyMeet_x_z_up: wAt(620, 400), sandChange_pct: +((total(L1, 0, 4) + total(await h.read('A'), 0, 4) * 0.001 - total(L0, 0, 4)) / total(L0, 0, 4) * 100).toFixed(3) };
await h.shot('1-winds-clash'); out.windsClash.seen = census();
h.clearBrushes(); await h.run(90);

// ---- 2. one wind over the dunes: a trench where it blows, a bank where it stops
await h.stand(560, 520, 1.57, 0.12, 9);
L0 = await h.read('L');
h.brush(0, { kind: 1, x: 600, z: 520, r: 15, dx: 1, dz: 0, s: 40, mode: 0 });
await h.run(240); h.clearBrushes(); await h.run(60);
L1 = await h.read('L');
out.windShapesSand = { depthChange_m: { inTheWind: +(ringMean(L1, 0, 4, 600, 520, 0, 8) - ringMean(L0, 0, 4, 600, 520, 0, 8)).toFixed(2), justDownWind: +(boxMean(L1, 0, 4, 615, 633, 510, 530) - boxMean(L0, 0, 4, 615, 633, 510, 530)).toFixed(2), upWind: +(boxMean(L1, 0, 4, 570, 584, 510, 530) - boxMean(L0, 0, 4, 570, 584, 510, 530)).toFixed(2) } };
await h.shot('2-wind-shapes-sand');

// ---- 3. wind over the pond: the water is shoved aside
await h.stand(420, 596, 3.14, 0.14, 9);
const D0 = await h.read('D');
h.brush(0, { kind: 1, x: 420, z: 640, r: 22, dx: 1, dz: 0, s: 40, mode: 0 });
await h.run(150);
const D1 = await h.read('D');
out.windOnWater = { depth_m: { upWindSide: [+boxMean(D0, 0, 1, 398, 412, 632, 648).toFixed(2), +boxMean(D1, 0, 1, 398, 412, 632, 648).toFixed(2)], middle: [+boxMean(D0, 0, 1, 414, 426, 632, 648).toFixed(2), +boxMean(D1, 0, 1, 414, 426, 632, 648).toFixed(2)], downWindSide: [+boxMean(D0, 0, 1, 430, 446, 632, 648).toFixed(2), +boxMean(D1, 0, 1, 430, 446, 632, 648).toFixed(2)] } };
await h.shot('3-wind-on-water'); out.windOnWater.seen = census();
h.clearBrushes(); await h.run(120);

// ---- 4. ice: grown on the sand, a wall, melted by heat, shattered by a crush
await h.stand(560, 330, 1.57, 0.12, 9);
h.brush(0, { kind: 5, x: 590, z: 330, r: 12, s: 1.2, mode: 0, last: 5 });
await h.run(120);
let V1 = await h.read('V'), H1 = await h.read('H'), S1 = await h.read('S');
out.ice = { grown4s: { thickness_m: +V1[idx(590, 330) * 4 + 2].toFixed(2), atRim_m: +V1[idx(600, 330) * 4 + 2].toFixed(2), groundTemp: Math.round(S1[idx(590, 330) * 4 + 1]) } };
h.clearBrushes();
h.brush(0, { kind: 5, x: 590 + 40, z: 300, r: 4, dx: 1, dz: 0, s: 2.0, mode: 0, x0: 590, z0: 300, last: 7 });
await h.run(90); h.clearBrushes();
V1 = await h.read('V');
out.ice.wall = { along_m: [590, 600, 610, 620, 630].map(x => +V1[idx(x, 300) * 4 + 2].toFixed(1)), beside_m: +V1[idx(610, 312) * 4 + 2].toFixed(1) };
await h.shot('4-ice');
// left alone in the sun for ten seconds
await h.run(300); let V2 = await h.read('V'); out.ice.leftAlone10s_m = +V2[idx(590, 330) * 4 + 2].toFixed(2);
// heat on half of it
const Dz = await h.read('D');
h.brush(0, { kind: 2, x: 590, z: 330, r: 10, s: 2200, mode: 1 });
await h.run(90); h.clearBrushes();
V2 = await h.read('V'); const Dm = await h.read('D');
out.ice.heated3s = { thickness_m: +V2[idx(590, 330) * 4 + 2].toFixed(2), waterNearBy_m3: Math.round((total(Dm, 0, 1) - total(Dz, 0, 1))) };
await h.shot('4-ice-melting'); out.ice.heated3s.seen = census();
await h.run(60);
// a crush on the wall
await h.stand(575, 300, 1.57, 0.14, 9);
const Lb = await h.read('L');
h.brush(0, { kind: 4, x: 610, z: 300, r: 20, s: 5.5, mode: 3, last: 1 });
await h.run(45);
await h.shot('4-ice-shatter'); out.ice.shatterSeen = census();
await h.run(30); h.clearBrushes(); await h.run(20);
V2 = await h.read('V'); const La = await h.read('L');
out.ice.crushed = { wallLeft_m: [590, 600, 610, 620, 630].map(x => +V2[idx(x, 300) * 4 + 2].toFixed(1)), rubbleLying_m: +La[idx(610, 300) * 4 + 1].toFixed(2), wasThere_m: +Lb[idx(610, 300) * 4 + 1].toFixed(2) };

// ---- 5. a crush on the dunes: a hollow with a raised rim
const Hb = await h.read('H');
h.brush(0, { kind: 4, x: 660, z: 560, r: 15, s: 5.5, mode: 3, last: 1 });
await h.run(90); h.clearBrushes(); await h.run(30);
const Ha = await h.read('H'), E = await h.read('E');
out.crush = { ground_m: { middle: +(Ha[idx(660, 560)] - Hb[idx(660, 560)]).toFixed(2), rim: +(E[idx(660 + 17, 560) * 4 + 1] * -1).toFixed(2), outside: +(E[idx(660 + 26, 560) * 4 + 1] * -1).toFixed(2) } };

// ---- 6. the black hole, over the dunes
await h.stand(560, 600, 1.57, 0.10, 12);
L0 = await h.read('L'); const H0 = await h.read('H');
for (let i = 0; i < 195; i++) { const a = i / 30; hole(610, 600, g.map.solidAt(610, 600) + 4.5, Math.min(1, a / 0.8) * Math.min(1, (6.5 - a) / 0.35), a / 7.5, 0.6 + 1.9 * Math.min(1, a / 2.5)); await h.run(1); if (i === 100) { await h.shot('6-black-hole'); out.holeSeen = census(); } }
hole(0, 0, 0, 0, 0, 0); await h.run(60);
L1 = await h.read('L'); const H2 = await h.read('H'), E2 = await h.read('E');
out.blackHole = { sandSwallowed_m3: Math.round(total(L0, 0, 4) - total(L1, 0, 4)), holeLeft_m: { middle: +(H0[idx(610, 600)] - H2[idx(610, 600)]).toFixed(1), at12m: +(H0[idx(622, 600)] - H2[idx(622, 600)]).toFixed(1), at24m: +(H0[idx(634, 600)] - H2[idx(634, 600)]).toFixed(1), at45m: +(H0[idx(655, 600)] - H2[idx(655, 600)]).toFixed(1) }, plantsTakenAt10m: +E2[idx(620, 600) * 4 + 3].toFixed(2) };
await h.shot('6-hole-left');
return out;
