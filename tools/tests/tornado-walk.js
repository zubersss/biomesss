// The Tornado walking over a grove (physics round W12, game/tornado.js). A tornado of the power's (R 36 m, v_max
// TORNADO.speed[1], 70 m/s, with ?tornado=0 too) walks east at 12 m/s through the thickest grove round the player in a
// 6 m/s west wind, its ground speed in its air (Sim.whirlGo); then: the cells whose trees lie (the 'flat' mark over
// 0.5) on each side of its track, and the way the felled trees lie (their springs: a felled tree keeps the lean it
// fell with), as the tornado twin measures it: in toward the track (+) and along it (+ forward). `strong`: the side
// where its turning, (-r.z, r.x), runs with its walk (z below the track); `weak`: the other.
// node tools/phys.cjs tools/tests/tornado-walk.js --url "?place=desert&nofolk&nogov&nostream" --out shots/tw.png --w 320 --h 180
// (and &tornado=0 for the whirl of before). Heavy maps: run it alone. It exits 1 on GPU errors or NaN.
g.pause(true);
const { engine, world, gpu, map } = g, dev = gpu.device, P = engine.plants;
const honest = !/tornado=0/.test(location.search);
const V = 70, R = 36, GO = 12;
world.gust = 0; world.rain = 0; h.clearBrushes();
async function step(shot) { world.time += world.dt; engine.frame(g.scene); await dev.queue.onSubmittedWorkDone(); if (gpu.errors || gpu.lost) throw Error('Frame failed'); if (shot) await window.__shot(shot); }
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
const out = { grove: [Math.round(X), Math.round(Z)], honest, vmax: V };
let nan = 0;
world.windBase = [6, 0]; world.wind = [6, 0];
h.look(X, Z + 150, 0, 0.45, 70);
await h.run(60);
for (let i = 0; i < 4; i++) await step(i === 3 ? 'tw-before' : null);
// the walk: from 2.5 R west of the grove to 2.5 R east of it, three steps at a time
const wl = world.whirls, go = world.whirlGo || (world.whirlGo = new Float32Array(16));
let cx = X - 2.5 * R; const n3 = 3;
while (cx < X + 2.5 * R) {
  wl[0] = cx; wl[1] = Z; wl[2] = R; wl[3] = V; go[0] = GO; go[1] = 0; go[2] = 1;
  await h.run(n3); cx += GO * world.dt * n3;
  // (a frame drawn every three steps: a tree's spring takes its lean only when drawn, and a felled one lies the way it
  // leaned when it went; with none drawn while it walks, every felled tree took the wind of after as it came into view)
  await step();
}
wl[3] = 0; go[2] = 0;
await h.run(20);
for (let i = 0; i < 4; i++) await step(i === 3 ? 'tw-after' : null);
const E = await h.read('E'), n = map.n, cell = map.cell;
const side = { strong: { cells: 0 }, weak: { cells: 0 } };
for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
  const x = (i + 0.5) * cell, z = (j + 0.5) * cell, k = (j * n + i) * 4; if (Math.abs(x - X) > 45 || Math.abs(z - Z) > 1.2 * R) continue;
  if (!Number.isFinite(E[k + 2])) nan++;
  if (E[k + 2] > 0.5 && Math.abs(z - Z) > 0.15 * R) side[z < Z ? 'strong' : 'weak'].cells++;
}
// the felled trees' lean, read from the springs of the plants drawn last frame in a felled cell
{
  let lo = Infinity, hi = -1;
  for (let i = 0; i < pl.length / 4; i++) if (Math.abs(pl[i * 4] - X) <= 45 && Math.abs(pl[i * 4 + 1] - Z) <= 1.2 * R) { lo = Math.min(lo, i); hi = Math.max(hi, i); }
  if (hi >= 0 && P.swayBuf) {
    const span = hi - lo + 1, b1 = dev.createBuffer({ size: span * 16, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST }), b2 = dev.createBuffer({ size: span * 4, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
    const enc = dev.createCommandEncoder(); enc.copyBufferToBuffer(P.swayBuf, lo * 16, b1, 0, span * 16); enc.copyBufferToBuffer(P.swayAtBuf, lo * 4, b2, 0, span * 4); dev.queue.submit([enc.finish()]);
    await Promise.all([b1.mapAsync(GPUMapMode.READ), b2.mapAsync(GPUMapMode.READ)]);
    const s = new Float32Array(b1.getMappedRange()), at = new Uint32Array(b2.getMappedRange());
    for (const w of ['strong', 'weak']) Object.assign(side[w], { trees: 0, inward: 0, forward: 0 });
    for (let jj = 0; jj < span; jj++) {
      const i = lo + jj, x = pl[i * 4], z = pl[i * 4 + 1];
      if (at[jj] !== engine.frameNo || Math.abs(x - X) > 45 || Math.abs(z - Z) > 1.2 * R || Math.abs(z - Z) <= 0.15 * R) continue;
      const k = (Math.floor(z / cell) * n + Math.floor(x / cell)) * 4; if (!(E[k + 2] > 0.5)) continue;
      const lx = s[jj * 4], lz = s[jj * 4 + 1], l = Math.hypot(lx, lz); if (!Number.isFinite(l)) { nan++; continue; } if (l < 1e-3) continue;
      const w = side[z < Z ? 'strong' : 'weak']; w.trees++; w.inward += -Math.sign(z - Z) * lz / l; w.forward += lx / l;
    }
    for (const w of ['strong', 'weak']) { const q = side[w]; if (q.trees) { q.inward = +(q.inward / q.trees).toFixed(3); q.forward = +(q.forward / q.trees).toFixed(3); } }
    b1.unmap(); b2.unmap(); b1.destroy(); b2.destroy();
  }
}
out.side = side;
out.nan = nan; out.errors = gpu.errors || 0;
out.pass = !out.errors && !nan;
return out;
