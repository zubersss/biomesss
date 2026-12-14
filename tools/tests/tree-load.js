// Trees under wind load (physics round W7). Two parts (&part=sway or &part=fell in the url; both by default):
//   sway   in the thickest grove round the player, the plants' springs (their lean, as a share of how far they bend)
//          in steady winds of 8 and 20 m/s from the west (a drawn jungle frame takes many seconds under SwiftShader): the mean lean along the wind and its spread (the
//          sway the gusts drive), and the wind the grid holds there. Run it on the jungle as the review asked, with
//          ?windmem=0&treeload=0 for the wind and the trees of before round "wind" (functionally identical)
//   fell   a 40 m/s Wind stream, 30 m wide, held 3 s across the grove: the cells of the grove whose trees lie (the
//          'flat' mark over 0.5) in the stream's path and beside it, and shots before and after (-before, -after)
// node tools/phys.cjs tools/tests/tree-load.js --url "?place=jungle&nofolk&nogov&part=sway" --out shots/tl.png --w 640 --h 360
// node tools/phys.cjs tools/tests/tree-load.js --url "?place=desert&nofolk&nogov&nostream&part=fell" --out shots/tl.png
// Heavy maps: run it alone. It exits 1 on GPU errors, on NaN, or (with treeload) when the stream fells nothing.
g.pause(true);
const { engine, world, gpu, map } = g, dev = gpu.device, P = engine.plants;
const part = new URLSearchParams(location.search).get('part') || 'sway,fell';
const treeload = !/treeload=0/.test(location.search);
world.gust = 0.3; world.rain = 0; h.clearBrushes();
async function step(shot) { world.time += world.dt; engine.frame(g.scene); await dev.queue.onSubmittedWorkDone(); if (gpu.errors || gpu.lost) throw Error('Frame failed'); if (shot) await window.__shot(shot); }
// the thickest grove round the player (30 m squares)
const pl = P._pl && P._pl.data;
if (!pl || !pl.length) throw Error('No plants here');
let X = g.player.x, Z = g.player.z; {
  const cnt = new Map(); let best = 0;
  for (let i = 0; i < pl.length; i += 4) {
    if (pl[i + 2] <= 0 || Math.hypot(pl[i] - g.player.x, pl[i + 1] - g.player.z) > 300) continue;
    const key = Math.floor(pl[i] / 30) + ',' + Math.floor(pl[i + 1] / 30), c = (cnt.get(key) || 0) + 1; cnt.set(key, c);
    if (c > best) { best = c; const [a, b] = key.split(',').map(Number); X = (a + 0.5) * 30; Z = (b + 0.5) * 30; }
  }
}
const out = { grove: [Math.round(X), Math.round(Z)], treeload };
let nan = 0;
// the springs of the plants drawn last frame within R of the grove: lean x, z
let lo = Infinity, hi = -1;
for (let i = 0; i < pl.length / 4; i++) if (Math.hypot(pl[i * 4] - X, pl[i * 4 + 1] - Z) <= 40) { lo = Math.min(lo, i); hi = Math.max(hi, i); }
async function springs(R) {
  if (hi < 0 || !P.swayBuf) return [];
  const span = hi - lo + 1, b1 = dev.createBuffer({ size: span * 16, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST }), b2 = dev.createBuffer({ size: span * 4, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
  const enc = dev.createCommandEncoder(); enc.copyBufferToBuffer(P.swayBuf, lo * 16, b1, 0, span * 16); enc.copyBufferToBuffer(P.swayAtBuf, lo * 4, b2, 0, span * 4); dev.queue.submit([enc.finish()]);
  await Promise.all([b1.mapAsync(GPUMapMode.READ), b2.mapAsync(GPUMapMode.READ)]);
  const s = new Float32Array(b1.getMappedRange()), at = new Uint32Array(b2.getMappedRange()), o = [];
  for (let j = 0; j < span; j++) { const i = lo + j; if (at[j] !== engine.frameNo || Math.hypot(pl[i * 4] - X, pl[i * 4 + 1] - Z) > R) continue; if (!Number.isFinite(s[j * 4])) nan++; o.push([s[j * 4], s[j * 4 + 1]]); }
  b1.unmap(); b2.unmap(); b1.destroy(); b2.destroy();
  return o;
}
if (part.includes('sway')) {
  h.look(X, Z + 40, 0, 0.2, 16);
  out.sway = [];
  for (const U of [8, 20]) {
    world.windBase = [U, 0]; world.wind = [U, 0];
    await h.run(120);
    const s = []; let wsum = 0;
    for (let k = 0; k < 4; k++) {
      for (let f = 0; f < 4; f++) await step();
      const sp = await springs(30); s.push(...sp.map(v => v[0]));
    }
    const W = await h.read('wind'), nw = engine.sim.fields.wind.n, c = map.size / nw, wc = (Math.floor(Z / c) * nw + Math.floor(X / c)) * 4;
    const m = s.reduce((a, b) => a + b, 0) / Math.max(s.length, 1), sd = Math.sqrt(s.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(s.length, 1));
    out.sway.push({ U, gridWind: +Math.hypot(W[wc], W[wc + 1]).toFixed(2), leanMean: +m.toFixed(3), leanSd: +sd.toFixed(3), samples: s.length });
  }
}
if (part.includes('fell')) {
  world.windBase = [4, 0]; world.wind = [4, 0];
  h.look(X - 20, Z + 70, 0.25, 0.3, 30);
  await h.run(60);
  for (let i = 0; i < 4; i++) await step(i === 3 ? 'before' : null);
  // the stream from the west across the grove, 30 m in radius
  // (held 3 s: the simulation runs it, then a few frames are drawn so the felled trees are seen)
  h.brush(0, { kind: 1, x: X, z: Z, r: 30, s: 40, dx: 1, dz: 0, mode: 0 });
  for (let i = 0; i < 9; i++) { await h.run(10); await step(); }
  h.clearBrushes();
  await h.run(30);
  for (let i = 0; i < 4; i++) await step(i === 3 ? 'after' : null);
  const E = await h.read('E'), X1 = await h.read('X'), n = map.n, cell = map.cell;
  let inPath = 0, inPathTrees = 0, beside = 0, besideTrees = 0;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = (i + 0.5) * cell, z = (j + 0.5) * cell, k = (j * n + i) * 4; if (Math.abs(x - X) > 30) continue;
    const dz = Math.abs(z - Z), orig = X1[k + 1] > 0.05 || E[k + 2] > 0.5; if (!Number.isFinite(E[k + 2])) nan++;
    if (dz < 12) { if (orig) inPathTrees++; if (E[k + 2] > 0.5) inPath++; }
    else if (dz > 40 && dz < 70) { if (orig) besideTrees++; if (E[k + 2] > 0.5) beside++; }
  }
  out.fell = { felledInPath: inPath, treeCellsInPath: inPathTrees, felledBeside: beside, treeCellsBeside: besideTrees };
}
if (part.includes('burst')) {
  // (round W10) a downburst on the grove: a column of R 60 m from a 2 km base at full strength (U 36.5 m/s), held 6 s,
  // as the Storm power makes it (a wind brush of mode 0.375 with its radius in y); the felled cells' directions from
  // its middle (the starburst): how many lie in each eighth of the compass, and none in the middle
  world.windBase = [2, 0]; world.wind = [2, 0];
  h.look(X, Z + 150, 0, 0.75, 60);
  await h.run(60);
  for (let i = 0; i < 4; i++) await step(i === 3 ? 'burst-before' : null);
  const R0 = 60;
  for (let i = 0; i < 18; i++) { h.brush(0, { kind: 1, x: X, z: Z, r: 3 * R0, s: 36.5, dx: 0, dz: 0, mode: 0.375, y: R0 }); await h.run(10); }
  h.clearBrushes();
  await h.run(30);
  for (let i = 0; i < 4; i++) await step(i === 3 ? 'burst-after' : null);
  const E = await h.read('E'), n = map.n, cell = map.cell, sectors = new Array(8).fill(0); let mid = 0, felled = 0;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = (i + 0.5) * cell - X, z = (j + 0.5) * cell - Z, r = Math.hypot(x, z); if (r > 3 * R0) continue; const k = (j * n + i) * 4; if (!Number.isFinite(E[k + 2])) nan++;
    if (E[k + 2] > 0.5) { felled++; if (r < 0.4 * R0) mid++; sectors[Math.floor(((Math.atan2(z, x) + Math.PI) / (2 * Math.PI)) * 8) % 8]++; } }
  out.burst = { felled, inMiddle: mid, sectors };
}
out.nan = nan; out.errors = gpu.errors || 0;
out.pass = !out.errors && !nan && (!out.fell || !treeload || out.fell.felledInPath > 0);
return out;
