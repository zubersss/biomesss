// Physics pass 3 in the desert, for looking at: fire in the grass, a whirl on the dunes, the pool frozen, a black hole in the palm grove.
const out = {};
const whirl = (x, z, r, speed) => { g.forced.whirl = speed ? { x, z, r, speed } : null; g.world.whirls.set([x, z, r, speed], 0); if (speed) h.brush(0, { kind: 1, x, z, r, s: speed, mode: 1 }); else h.clearBrushes(); };
const hole = (x, z, y, pull, age01, eventR) => { g.forced.hole = { x, y, z, pull, flash: 0, eventR, reach: 46, deep: 7, age: age01 * 7.5 }; g.world.hole.set([x, z, 46, pull, eventR, y, age01, 7]); };
await h.run(40);
// fire in the grass, close by
await h.stand(985, 2140, -1.0, 0.16, 5);
h.brush(0, { kind: 2, x: 975, z: 2134, r: 5, s: 9000 });
await h.run(16); h.clearBrushes(); await h.run(110);
await h.shot('1-fire');
// the pool frozen over
await h.stand(962, 2120, -1.0, 0.12, 8);
h.brush(0, { kind: 5, x: 925, z: 2096, r: 30, s: 0.8, mode: 1, last: 3 });
await h.run(100); h.clearBrushes();
await h.shot('2-frozen-pool');
// a black hole among the palms
await h.stand(1004, 2152, -1.0, 0.06, 10);
for (let i = 0; i < 110; i++) { const a = i / 30; hole(972, 2132, g.map.solidAt(972, 2132) + 4.5, Math.min(1, a / 0.8), a / 7.5, 0.6 + 1.9 * Math.min(1, a / 2.5)); await h.run(1); }
await h.shot('3-black-hole');
for (let i = 110; i < 200; i++) { const a = i / 30; hole(972, 2132, g.map.solidAt(972, 2132) + 4.5, Math.min(1, (6.6 - a) / 0.35) > 0 ? Math.min(1, Math.max(0, (6.6 - a) / 0.35)) : 0, a / 7.5, 2.5); await h.run(1); }
hole(0, 0, 0, 0, 0, 0); await h.run(40);
await h.shot('4-hole-left');
// a whirl on the dunes
await h.stand(1480, 1425, 1.2, 0.02, 9);
whirl(1500 + Math.sin(1.2) * 26, 1425 - Math.cos(1.2) * 26, 15, 45);
await h.run(120);
await h.shot('5-whirl');
whirl(0, 0, 0, 0);
return out;
