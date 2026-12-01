// Ice in the desert, for looking at: the pool frozen over, and a wall of ice thrown up on the sand.
await h.run(30);
await h.stand(962, 2120, -1.0, 0.14, 8);
h.brush(0, { kind: 5, x: 925, z: 2096, r: 30, s: 0.8, mode: 1, last: 3 });
await h.run(100); h.clearBrushes(); await h.run(20);
await h.shot('1-frozen-pool');
await h.stand(1500, 1420, 1.2, 0.08, 8);
const dx = Math.sin(1.2), dz = -Math.cos(1.2), ax = 1500 + dx * 14 - dz * 20, az = 1420 + dz * 14 + dx * 20;
h.brush(0, { kind: 5, x: ax + dz * 40, z: az - dx * 40, r: 4, dx: dz, dz: -dx, s: 2.0, mode: 1, x0: ax, z0: az, last: 8 });
await h.run(100); h.clearBrushes(); await h.run(20);
await h.shot('2-ice-wall');
const s = g.engine.sim, c = s.census; return { snowMotes: c[2], screens: +s.seeThrough.toFixed(2) };
