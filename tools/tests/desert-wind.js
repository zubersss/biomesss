// The prevailing wind over the dunes after ten seconds: how fast it is at the crests and how much sand it lifts there.
const n = g.map.n, cell = g.map.cell;
await h.run(300);
const W = await h.read('wind'), A = await h.read('A'), nw = Math.round(Math.sqrt(W.length / 4));
let fast = 0, vmax = 0, sum = 0, cnt = 0;
for (let j = 60; j < nw - 60; j++) for (let i = 60; i < nw - 60; i++) { const k = (j * nw + i) * 4, v = Math.hypot(W[k], W[k + 1]); sum += v; cnt++; if (v > vmax) vmax = v; if (v > 7) fast++; }
let lifted = 0, amax = 0, cells = 0;
for (let k = 0; k < n * n; k++) { const a = A[k * 4]; lifted += a; if (a > amax) amax = a; if (a > 0.5) cells++; }
await h.stand(1620, 1380, 1.15, 0.06, 6.2);
await h.run(30);
await h.shot('crest');
return { meanWind: +(sum / cnt).toFixed(1), fastestWind: +vmax.toFixed(1), shareOfWindCellsOver7: +(fast / cnt).toFixed(3), sandInAir_m3: Math.round(lifted * 0.001 * cell * cell), mostInAir_mm: +amax.toFixed(1), cellsWithSandInAir: cells, sandParticlesInView: g.engine.sim.census[1] };
