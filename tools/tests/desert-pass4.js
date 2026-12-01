// Physics pass 4 in the desert, for looking at: fire as particles in the grove, the grove burnt down, palms lifted
// out by the roots over a dome of land, sand fused to glass and broken.
await h.run(30);
g.world.shed = 0;
await h.stand(1000, 2150, -1.0, 0.10, 8);
h.brush(0, { kind: 2, x: 972, z: 2132, r: 7, s: 9000 });
await h.run(18); h.clearBrushes(); await h.run(130);
await h.shot('1-fire');
await h.run(360);
await h.shot('2-burnt');
// the lift, on palms further along the shore
await h.stand(1030, 2080, -1.25, 0.04, 9);
h.brush(0, { kind: 4, x: 1030 + Math.sin(-1.25) * 24, z: 2080 - Math.cos(-1.25) * 24, r: 9, s: 3.0, mode: 3, last: -1 });
await h.run(90);
await h.shot('3-lift');
h.clearBrushes(); await h.run(75);
await h.shot('4-lift-after');
// glass on the dunes, then a crush
await h.stand(1500, 1420, 1.2, 0.2, 7);
const gx = 1500 + Math.sin(1.2) * 16, gz = 1420 - Math.cos(1.2) * 16;
h.brush(0, { kind: 2, x: gx, z: gz, r: 9, s: 3000, mode: 1 }); await h.run(100); h.clearBrushes(); await h.run(90);
await h.shot('5-glass');
h.brush(0, { kind: 4, x: gx, z: gz, r: 12, s: 5.5, mode: 3, last: 1 }); await h.run(22);
await h.shot('6-glass-breaking');
h.clearBrushes();
const c = g.engine.sim.census; return { shards: c[2], screens: +g.engine.sim.seeThrough.toFixed(2) };
