// Round L3, wet and dry, in the game: a patch of the lab soaked by the water power, then left in a clear noon's sun
// and a 3 m/s wind; how fast its wetness and its puddles go (game/wet.js Penman), and how far the player slides
// to a stop on it against dry ground (the grip). ?wet=0 gives the old laws in the same build.
//   node tools/phys.cjs tools/tests/wet-dry.js --port 8130 --url "?place=lab&nofolk&nogov&unroll=0" --out shot.png --w 640 --h 360
const e = g.engine, sim = e.sim, pl = g.player, T = g.touch, map = g.map, n = map.n, cell = map.cell;
const X = 300, Z = 420, R = 12;
const out = { wet: !/wet=0/.test(location.search) };
g.world.windBase = [3, 0]; g.world.wind = [3, 0]; g.world.gust = 0; g.weather.gust = 0; g.weather.cloud = -1; g.world.sky.cloudiness = 0;
if (g.setSun) g.setSun(0.8);
let vt = performance.now();
const realFrame = e.frame;
const noDraw = function () { this.frameNo++; const no = this.frameNo; Promise.resolve().then(() => this.onGpuDone && this.onGpuDone(no, 5)); };
g.setClock(() => vt);
async function play(frames, each) {
  e.frame = noDraw;
  for (let k = 0; k < frames; k++) { vt += 33.3333; if (each) each(k); g.pause(false); g.pacer.onFrame(vt, 33.3333); g.pause(true); await e.simulate(1, g.world); if ((k & 15) === 15) await new Promise(r => setTimeout(r, 0)); }
  e.frame = realFrame;
}
// soak it: the water power poured gently for two seconds, then three seconds to run off
h.brush(0, { kind: 3, x: X, z: Z, r: R, s: 0.004 });
await h.run(60); h.clearBrushes(); await h.run(90);
const patch = async () => { const S = await h.read('S'), D = await h.read('D'); let w = 0, d = 0, k = 0;
  for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) { const c = (Math.floor(Z / cell) + j) * n + Math.floor(X / cell) + i; w += S[c * 4]; d += D[c]; k++; }
  return { wet: w / k, depth: d / k }; };
const a = await patch();
await h.run(600);
const b = await patch();
out.patch = { wet0: +a.wet.toFixed(4), wet20s: +b.wet.toFixed(4), wetLostPerMin: +((a.wet - b.wet) * 3).toFixed(5), puddleMm0: +(a.depth * 1000).toFixed(3), puddleMmLostPerHour: +((a.depth - b.depth) * 1000 * 180).toFixed(2) };
// the player walks onto ground (wet patch, then dry ground) for two seconds and lets go: how far to a stop
const stopOn = async (x, z) => {
  await h.stand(x - 4, z, Math.PI / 2, 0.3, 6); g.camera.yaw = Math.PI / 2; T.moveX = 0; T.moveY = 0.55; T.sprint = false;
  await play(45); const x0 = pl.x, z0 = pl.z, w = g.around.wet; T.moveY = 0;
  await play(60); return { metres: +Math.hypot(pl.x - x0, pl.z - z0).toFixed(3), wetUnderfoot: +(w || 0).toFixed(3) };
};
out.stop = { wet: await stopOn(X, Z), dry: await stopOn(X, Z - 60) };
await h.stand(X - 10, Z + 14, 2.4, 0.5, 10); await h.shot('patch');
out.pass = !g.gpu.errors && (!out.wet || (out.stop.wet.metres > out.stop.dry.metres * 1.5 || out.stop.wet.wetUnderfoot < 0.3));
out.errors = g.gpu.errors;
return out;
