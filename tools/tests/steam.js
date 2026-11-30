// The stutter of the build 15 benchmark: water poured on sand near the player, then heat on it.
// Counts the particles by kind and adds up how much of the screen their cards cover (in screens).
const X = 600, Z = 400;
g.world.wind = [1, 0]; g.world.gust = 0;
h.look(X - 16, Z + 6, 1.2, 0.12, 6.2);
// the particles' own count (the game reads the same numbers back every frame)
const census = async () => {
  await h.show(2);
  const sim = g.engine.sim, c = sim.census, names = ['', 'sand', 'snow', 'leaf', 'rain', 'ember', 'spray', 'lifted water', 'flame', 'smoke', 'steam'];
  const count = {}, cover = {};
  for (let k = 1; k <= 10; k++) if (c[k]) { count[names[k]] = c[k]; cover[names[k]] = +(c[16 + k] / 65536).toFixed(2); }
  return { inView: count, screensCovered: cover, allTogether: +sim.seeThrough.toFixed(2), bigPuffs: +sim.puffs.toFixed(2), gate: +sim.particleGate.toFixed(2) };
};
const out = {};
h.brush(0, { kind: 3, x: X, z: Z, r: 8, s: 3 });
await h.run(150);
h.clearBrushes();
out.afterWater = await census();
h.brush(0, { kind: 2, x: X, z: Z, r: 20, s: 2500, mode: 1 });
await h.run(150);
out.afterHeat5s = await census();
await h.shot('heat');
h.clearBrushes();
return out;
