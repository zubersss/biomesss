// A close look at fire on the small map: a grass fire with a little wind, seen from a few metres.
g.world.wind = [2.5, 0]; g.world.gust = 0.2; g.world.shed = 0;
await h.stand(190, 546, 1.2, 0.16, 3.2);
h.brush(0, { kind: 2, x: 200, z: 542, r: 5, s: 9000 });
await h.run(14); h.clearBrushes(); await h.run(100);
await h.shot('near');
g.engine.parts.particles = false; await h.shot('near-no-particles'); g.engine.parts.particles = true;
g.engine.plants && 0;
await h.stand(170, 560, 1.0, 0.10, 8);
await h.run(60);
await h.shot('wide');
const s = g.engine.sim, c = s.census; return { byKind: Array.from(c.slice(1, 11)), names: 'sand snow leaf rain ember spray drops flame smoke steam', screens: +s.seeThrough.toFixed(2) };
