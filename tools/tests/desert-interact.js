// The upgraded interactions in the desert, for looking at: a whirl among the palms, the grove crushed, the pool gathered.
const out = {};
const whirl = (x, z, r, speed) => { g.forced.whirl = speed ? { x, z, r, speed } : null; g.world.whirls.set([x, z, r, speed], 0); if (speed) h.brush(0, { kind: 1, x, z, r, s: speed, mode: 1 }); else h.clearBrushes(); };
await h.run(40);
await h.stand(1000, 2150, -1.0, 0.06, 8);
whirl(968, 2130, 22, 45);
await h.run(100);
await h.shot('1-whirl-palms');
whirl(0, 0, 0, 0); await h.run(60);
// the pool gathered to a point
await h.stand(962, 2120, -1.0, 0.10, 8);
h.brush(0, { kind: 4, x: 925, z: 2096, r: 22, s: 34, mode: 2, last: 0 });
await h.run(110);
await h.shot('2-gather-pool');
h.clearBrushes(); await h.run(90);
// the grove crushed
await h.stand(1000, 2150, -1.0, 0.16, 8);
const X0 = await h.read('X');
h.brush(0, { kind: 4, x: 970, z: 2132, r: 22, s: 5.5, mode: 3, last: 1 });
await h.run(75); h.clearBrushes(); await h.run(15);
await h.shot('3-crushed-grove');
const E = await h.read('E'), n = g.map.n, cell = g.map.cell, k = Math.floor(2132 / cell) * n + Math.floor(970 / cell);
out.crush = { pressed_m: +E[k * 4 + 1].toFixed(2), cracked: +E[k * 4].toFixed(2), flattened: +E[k * 4 + 2].toFixed(2) };
return out;
