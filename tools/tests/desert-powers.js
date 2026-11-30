// The powers at work in the desert, for looking at: fire in the oasis grass, a wind-raised sandstorm, water and heat on sand.
const out = {};
const census = () => { const s = g.engine.sim; return { seeThrough: +s.seeThrough.toFixed(2), puffs: +s.puffs.toFixed(2) }; };
await h.run(40);
// fire in the grass under the palms, fanned by a breeze
await h.stand(985, 2140, -1.0, 0.14, 6.2);
h.brush(0, { kind: 2, x: 968, z: 2130, r: 6, s: 9000 });
await h.run(20); h.clearBrushes();
await h.run(160);
await h.shot('fire'); out.fire = census();
// a stream of wind over the dunes
await h.stand(1500, 1420, 1.2, 0.04, 6.2);
h.brush(0, { kind: 1, x: 1500 + Math.sin(1.2) * 40, z: 1420 - Math.cos(1.2) * 40, r: 60, dx: Math.sin(1.2), dz: -Math.cos(1.2), s: 40 });
await h.run(150);
await h.shot('storm'); out.storm = census();
h.clearBrushes();
// water on the sand, then heat
await h.stand(1700, 1500, 1.2, 0.12, 6.2);
h.brush(0, { kind: 3, x: 1700 + Math.sin(1.2) * 16, z: 1500 - Math.cos(1.2) * 16, r: 8, s: 3 });
await h.run(120); h.clearBrushes();
await h.shot('water');
h.brush(0, { kind: 2, x: 1700 + Math.sin(1.2) * 16, z: 1500 - Math.cos(1.2) * 16, r: 18, s: 2500, mode: 1 });
await h.run(120);
await h.shot('steam'); out.steam = census();
h.clearBrushes();
// gravity: the sand of a dune lifted, then pulled sideways
await h.stand(1560, 1400, 1.2, 0.10, 6.2);
h.brush(0, { kind: 4, x: 1560 + Math.sin(1.2) * 22, z: 1400 - Math.cos(1.2) * 22, r: 20, s: 2.5, mode: 3, last: -1 });
await h.run(110);
await h.shot('lift'); out.lift = census();
h.clearBrushes();
return out;
