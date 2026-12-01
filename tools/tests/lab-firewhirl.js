// A whirl put on a grass fire, on the small map: the flames should climb it.
g.world.wind = [1.5, 0]; g.world.gust = 0.2; g.world.shed = 0;
await h.stand(176, 552, 1.2, 0.06, 7);
h.brush(1, { kind: 2, x: 200, z: 542, r: 7, s: 9000 });
await h.run(16); h.clearBrushes(); await h.run(70);
g.forced.whirl = { x: 200, z: 542, r: 12, speed: 45 }; g.world.whirls.set([200, 542, 12, 45], 0); g.scene.whirlOn[0] = 2;
h.brush(0, { kind: 1, x: 200, z: 542, r: 12, s: 45, mode: 1 });
await h.run(100);
await h.shot('whirl');
const s = g.engine.sim, c = s.census; return { flames: c[8], embers: c[5], smoke: c[9], screens: +s.seeThrough.toFixed(2) };
