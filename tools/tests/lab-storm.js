// On the small test map with the painted look: wind over the dunes, to judge blown sand. Fast.
await h.stand(560, 400, 1.57, 0.06, 6.2);
h.brush(0, { kind: 1, x: 640, z: 400, r: 26, dx: 1, dz: 0, s: 60, x0: 562, z0: 400 });
await h.run(120);
await h.shot('storm');
h.clearBrushes();
const s = g.engine.sim; return { seeThrough: +s.seeThrough.toFixed(2), sandInView: s.census[1] };
