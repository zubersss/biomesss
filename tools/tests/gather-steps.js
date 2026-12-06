// What a held Gather costs the simulation, the cheap way: the wall-clock time of simulation steps run without
// drawing (on this rig the GPU is software, so the time is the shaders' own work), with no power, with a gather as it
// was (34 m/s2, no might), with a great gather at the full (75 m/s2, might 1), with a lift and with a crush to
// compare. Each: the least of three runs of `steps` steps, in ms a step. Read them against each other, and against
// the same test on the build before (the phone's milliseconds are not these).
// Usage: node tools/phys.cjs tools/tests/gather-steps.js --url "?place=prairie&nogov&nofolk&steps=16"
const N = +(new URLSearchParams(location.search).get('steps') || 16);
const x = g.player.x + 30, z = g.player.z - 30;
g.pause(true); await h.run(20);
const time = async () => { let best = 1e9; for (let k = 0; k < 3; k++) { const t0 = performance.now(); await h.run(N); await g.engine.sim.device.queue.onSubmittedWorkDone(); best = Math.min(best, (performance.now() - t0) / N); } return +best.toFixed(1); };
const out = {};
h.clearBrushes(); out.none = await time();
h.brush(0, { kind: 4, x, z, r: 50, s: 34, mode: 2, last: 0 }); await h.run(4); out.gather = await time();
h.brush(0, { kind: 4, x, z, r: 50, s: 74.8, mode: 2, last: 1 }); await h.run(4); out.great = await time();
h.brush(0, { kind: 4, x, z, r: 50, s: 3, mode: 3, last: -1 }); await h.run(4); out.lift = await time();
h.brush(0, { kind: 4, x, z, r: 50, s: 5.5, mode: 3, last: 1 }); await h.run(4); out.crush = await time();
h.clearBrushes(); await h.run(4); out.noneAgain = await time();
return out;
