// A grove burnt down, for looking at: heat held on the palms for some seconds, then the fire left to finish.
await h.run(20); g.world.shed = 0;
await h.stand(1000, 2150, -1.0, 0.10, 8);
h.brush(0, { kind: 2, x: 972, z: 2132, r: 16, s: 2600, mode: 1 });
await h.run(210); h.clearBrushes(); await h.run(120);
await h.shot('burning');
await h.run(260);
g.engine.parts.particles = false; await h.shot('stumps'); g.engine.parts.particles = true;
const X = await h.read('X'), n = g.map.n, cell = g.map.cell, k = Math.floor(2132 / cell) * n + Math.floor(972 / cell);
let gone = 0, had = 0; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const q = (j * n + i), x = (i + 0.5) * cell, z = (j + 0.5) * cell; if (Math.hypot(x - 972, z - 2132) < 14 && g.map.soil[q * 4 + 3] > 0.2) { had++; if (X[q * 4 + 1] < 0.03 && X[q * 4] > 0.9) gone++; } }
return { char: +X[k * 4].toFixed(2), crownLeft: +X[k * 4 + 1].toFixed(2), cellsWithPalmsWithin14m: had, ofThoseBurntDown: gone };
