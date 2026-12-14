// Plants as springs (physics round 4, build 1146: PLANT_FACTS). Every plant's lean is read from its spring (plants'
// swayBuf) round the thickest grove:
//   blast     a ring of force (a slam's or a thunderclap's) runs out through the grove at 42 m/s, as the powers send it:
//             the share of the plants it laid well over that swing back past upright once its front has gone by (a
//             spring with a weight; until build 1145 the lean was worked out from the wind of the moment and only fell
//             back), and of those the ratio of the second swing to the first (damped: neither dead nor growing)
//   held      a 25 m/s stream held over the grove for a second: how far the plants lean its way (the steady lean)
//   let go    the stream let go: the air it set moving runs on for a while, and the plants follow that air back (no
//             overshoot is asked of them here: the wind does not drop at once)
// node tools/phys.cjs tools/tests/sway-spring.js --url "?place=desert&nofolk&nogov&nostream" --out shots/sway.png --w 640 --h 360
// (the lab grows no trees; the desert's oasis palms and bushes stand near its start)
// It exits 1 when it fails; on ?sway=0 there is no spring to read and it says so.
g.pause(true);
const { engine, world, gpu, map } = g, dev = gpu.device, P = engine.plants;
if (!P.swayBuf) return { pass: true, note: 'no plant springs here (?sway=0 or ?facts=0): nothing to measure' };
await dev.queue.onSubmittedWorkDone();
world.wind = [0.3, 0]; world.gust = 0; world.rain = 0;
// the thickest grove: the plants' own places, counted in 30 m squares round the player (palms, bushes, all)
const pl0 = P._pl ? P._pl.data : null;
if (!pl0 || !pl0.length) throw Error('No plants here: use ?place=desert&nostream');
let X = g.player.x, Z = g.player.z; {
  const cnt = new Map(); let best = 0;
  for (let i = 0; i < pl0.length; i += 4) {
    if (pl0[i + 2] <= 0 || Math.hypot(pl0[i] - g.player.x, pl0[i + 1] - g.player.z) > 400) continue;
    const key = Math.floor(pl0[i] / 30) + ',' + Math.floor(pl0[i + 1] / 30), c = (cnt.get(key) || 0) + 1; cnt.set(key, c);
    if (c > best) { best = c; const [a, b] = key.split(',').map(Number); X = (a + 0.5) * 30; Z = (b + 0.5) * 30; }
  }
}
async function step(shot) {
  world.time += world.dt;
  engine.frame(g.scene);
  await dev.queue.onSubmittedWorkDone();
  if (gpu.errors || gpu.lost) throw Error('Frame failed');
  if (shot) await window.__shot(shot);
}
const pl = P._pl.data;
// every plant drawn on the last frame within R of the grove: place index, x, z, and its spring (lean x, z, speed x, z)
// (only the stretch of places that holds the grove is copied back: the whole buffer is megabytes)
let lo = Infinity, hi = -1;
for (let i = 0; i < pl.length / 4; i++) if (Math.hypot(pl[i * 4] - X, pl[i * 4 + 1] - Z) <= 30) { lo = Math.min(lo, i); hi = Math.max(hi, i); }
if (hi < 0) throw Error('No plants in the grove');
const span = hi - lo + 1;
const rb1 = dev.createBuffer({ size: span * 16, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST }),
  rb2 = dev.createBuffer({ size: span * 4, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
async function readSprings(R) {
  const enc = dev.createCommandEncoder();
  enc.copyBufferToBuffer(P.swayBuf, lo * 16, rb1, 0, span * 16); enc.copyBufferToBuffer(P.swayAtBuf, lo * 4, rb2, 0, span * 4);
  dev.queue.submit([enc.finish()]);
  await Promise.all([rb1.mapAsync(GPUMapMode.READ), rb2.mapAsync(GPUMapMode.READ)]);
  const s = new Float32Array(rb1.getMappedRange()), at = new Uint32Array(rb2.getMappedRange()), frame = engine.frameNo, o = new Map();
  for (let j = 0; j < span; j++) {
    const i = lo + j;
    if (at[j] !== frame) continue;
    const x = pl[i * 4], z = pl[i * 4 + 1];
    if (Math.hypot(x - X, z - Z) > R) continue;
    o.set(i, [s[j * 4], s[j * 4 + 1], s[j * 4 + 2], s[j * 4 + 3], pl[i * 4 + 2]]);
  }
  rb1.unmap(); rb2.unmap();
  return o;
}
h.look(X, Z + 38, 0, 0.18, 14);
h.clearBrushes();
console.log('sway: grove', X, Z);
for (let i = 0; i < 8; i++) await step();
const calm = await readSprings(30);
console.log('sway: calm done');
// the blast: a ring from 45 m west of the grove, its front run out frame by frame as the powers run it
const RX = X - 45, RZ = Z, RR = 160, run = 42;
const radial = (i, v) => { const x = pl[i * 4] - RX, z = pl[i * 4 + 1] - RZ, l = Math.hypot(x, z) || 1; return (v[0] * x + v[1] * z) / l; };
const series = new Map(); let t = 0;
for (let f = 0; f < 78; f += 3) {
  for (let k = 0; k < 3; k++) { t += world.dt; h.brush(0, { kind: 15, x: RX, z: RZ, r: RR, s: 0.8, mode: Math.min(run * t, RR) }); await step(f === 21 && k === 2 ? 'blast' : null); }
  const now = await readSprings(30);
  for (const [i, v] of now) { if (!series.has(i)) series.set(i, []); series.get(i).push(radial(i, v)); }
  for (const v of now.values()) if (!v.slice(0, 4).every(Number.isFinite)) throw Error('A spring is not a number');
}
h.clearBrushes();
console.log('sway: blast done', series.size);
let laid = 0, over = 0; const ratios = [], backAt = [];
for (const s of series.values()) {
  if (s.length < 20) continue;
  let p = 0, pAt = -1; for (let k = 0; k < s.length; k++) if (s[k] > p) { p = s[k]; pAt = k; }
  if (p < 0.15) continue;
  laid++;
  let m1 = 0, m1At = -1; for (let k = pAt + 1; k < s.length; k++) if (s[k] < m1) { m1 = s[k]; m1At = k; }
  if (m1 < -0.1 * p) { over++; backAt.push((m1At - pAt) * 3); let m2 = 0; for (let k = m1At + 1; k < s.length; k++) m2 = Math.max(m2, s[k]); ratios.push(-m1 / p); }
}
ratios.sort((a, b) => a - b); backAt.sort((a, b) => a - b);
// the stream: held, then let go (and the wind's own speed over the grove, read from the wind field, as it goes)
for (let i = 0; i < 20; i++) await step();
h.brush(0, { kind: 1, x: X, z: Z, r: 45, s: 25, dx: 1, dz: 0 });
for (let i = 0; i < 30; i++) await step(i === 29 ? 'held' : null);
const held = await readSprings(30);
let meanHeld = 0; for (const v of held.values()) meanHeld += v[0]; meanHeld /= Math.max(held.size, 1);
h.clearBrushes();
const letGo = []; let wc = -1;
for (let f = 0; f < 30; f += 6) {
  for (let k = 0; k < 6; k++) await step();
  const W = await h.read('wind'), nw = Math.round(Math.sqrt(W.length / 4)); if (wc < 0) wc = Math.floor(Z / (map.size / nw)) * nw + Math.floor(X / (map.size / nw));
  const now = await readSprings(30); let m = 0; for (const v of now.values()) m += v[0];
  letGo.push({ frame: f + 6, wind: +Math.hypot(W[wc * 4], W[wc * 4 + 1]).toFixed(2), lean: +(m / Math.max(now.size, 1)).toFixed(3) });
}
const out = {
  grove: [Math.round(X), Math.round(Z)], drawn: held.size, calmMeanLean: +([...calm.values()].reduce((a, v) => a + Math.hypot(v[0], v[1]), 0) / Math.max(calm.size, 1)).toFixed(3),
  blast: { laidOver: laid, swungBack: over, share: +(over / Math.max(laid, 1)).toFixed(3),
    backSwingOverFirst: ratios.length ? +ratios[ratios.length >> 1].toFixed(3) : null,
    framesFromPeakToBack: backAt.length ? [backAt[0], backAt[backAt.length >> 1], backAt[backAt.length - 1]] : null },
  held: { meanLeanAlong: +meanHeld.toFixed(3) }, letGo,
  errors: gpu.errors || 0,
};
const fails = [];
if (out.blast.laidOver < 10) fails.push('too few plants laid over by the blast');
if (out.blast.share < 0.6) fails.push('most plants the blast laid over should swing back past upright');
if (out.blast.backSwingOverFirst !== null && (out.blast.backSwingOverFirst < 0.05 || out.blast.backSwingOverFirst > 0.95)) fails.push('the back swing should be smaller than the lean, and not nothing');
if (out.held.meanLeanAlong < 0.3) fails.push('the plants should lean well over in a held stream');
if (out.errors) fails.push('GPU errors');
out.fails = fails; out.verdict = fails.length ? 'FAILED' : 'ALL PASS';
return out;
