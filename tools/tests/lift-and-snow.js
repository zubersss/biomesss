// Round "lift" in the real game: the air rising up the lab hill's windward face in a 12 m/s wind and a flyer hovering
// there, the melt of a snowfield in warm sun, and (on ?place=snow) the feet in deep snow. Run on a build and on the base,
// same script; ?lift=0 gives the old laws in the same build.
//   node tools/phys.cjs tools/tests/lift-and-snow.js --port 8130 --url "?place=lab&nofolk&nogov&unroll=0" --out shot.png --w 640 --h 360
//   node tools/phys.cjs tools/tests/lift-and-snow.js --port 8130 --url "?place=snow&nofolk&nogov&unroll=0" --out shot.png --w 640 --h 360
// The game is played frame by frame without drawing (as powers2-phys.js): each frame is a thirtieth of a second.
const e = g.engine, sim = e.sim, pl = g.player, T = g.touch, map = g.map, n = map.n, cell = map.cell;
// (lift: the build has this round's laws and they are on; the base has no probe numbers past the 64th)
const out = { place: map.meta.id, lift: !/lift=0/.test(location.search) && sim.probe.length > 64 };
let vt = performance.now();
const realFrame = e.frame;
const noDraw = function () { this.frameNo++; const no = this.frameNo; Promise.resolve().then(() => this.onGpuDone && this.onGpuDone(no, 5)); };
g.setClock(() => vt);
async function play(frames, each) {
  e.frame = noDraw;
  for (let k = 0; k < frames; k++) {
    vt += 33.3333; if (each) each(k);
    g.pause(false); g.pacer.onFrame(vt, 33.3333); g.pause(true);
    await e.simulate(1, g.world);
    if ((k & 15) === 15) await new Promise(r => setTimeout(r, 0));
  }
  e.frame = realFrame;
}
const idle = () => { T.moveX = 0; T.moveY = 0; T.sprint = false; };
const r3 = v => (v === undefined || v === null ? null : +(+v).toFixed(3));
idle();

if (map.meta.id === 'lab') {
  // ---- a snowfield in warm sun: the lab's snowy hill with the air at 30 C at sea level (24 C at the hill's foot,
  // about 10 C on its top), 20 s of play after 5 s to warm. A clear sky and a breeze: no rain to fall as snow on the
  // ground the snow holds near 0 C, no wind to drift it; only the cells with snow at the start are counted
  g.world.windBase = [0.5, 0]; g.world.wind = [0.5, 0]; g.weather.cloud = -1; g.world.sky.cloudiness = 0;
  map.meta.airTemp = 30;
  await h.stand(384, 330, 0, 0.3, 6);
  let mask = null;
  const snowIn = (L, S) => { let v = 0, t = 0, k = 0; if (!mask) { mask = new Uint8Array(n * n); for (let c = 0; c < n * n; c++) { const x = (c % n + 0.5) * cell, z = (Math.floor(c / n) + 0.5) * cell;
      mask[c] = Math.hypot(x - 384, (z - 150) * 1.2) < 150 && L[c * 4 + 1] > 0.05 ? 1 : 0; } }
    for (let c = 0; c < n * n; c++) if (mask[c]) { v += L[c * 4 + 1]; if (L[c * 4 + 1] > 0.01) { t += S[c * 4 + 1]; k++; } }
    return { v: v * cell * cell, T: k ? t / k : null, cells: k }; };
  await play(300);
  const a = snowIn(await h.read('L'), await h.read('S'));
  await play(600);
  const b = snowIn(await h.read('L'), await h.read('S'));
  out.sky = { rainHere: r3(sim.probe[52] * 1000), cloudiness: r3(g.world.sky.cloudiness) };
  const area = a.cells * cell * cell;
  out.melt = { snowM3: r3(a.v), cells: a.cells, meltedM3: r3(a.v - b.v), cmPerHour: r3((a.v - b.v) / Math.max(area, 1) * 100 * 3600 / 20), groundUnderSnowC: [r3(a.T), r3(b.T)] };
  map.meta.airTemp = 12; g.weather.cloud = 0.5;
  // ---- a 12 m/s wind from the south (toward -z): the hill at (384, 150) has its windward face to the south
  g.world.windBase = [0, -12]; g.world.wind = [0, -12]; g.world.gust = 0; g.weather.gust = 0; g.weather.clock = 0;
  await h.stand(384, 330, 0, 0.3, 6);
  await play(240);                               // (eight seconds: the wind grid comes to the new wind)
  const face = [];
  for (const z of [320, 300, 280, 260, 245, 230, 215, 200]) {
    await h.stand(384, z, 0, 0.3, 6); await play(4);
    const p = sim.probe;
    face.push({ z, ground: r3(p[0]), wind: r3(Math.hypot(p[4], p[5])), ridge0: r3(p[64]), ridge48: r3(p[68]), ridge192: r3(p[69]), warm: r3(p[65]), heat: r3(p[66]) });      // (the wind up the slope across 6, 48, 192 m)
  }
  out.face = face;
  // high on the face (where the lift is most on this build): a flyer hovers 30 m over it for five seconds, letting go
  // of everything. The same spot on every build
  const best = face.find(f => f.z === 200);
  await h.stand(384, best.z, 0, 0.3, 6);
  const y0 = map.solidAt(384, best.z) + 30;
  pl.place(384, y0, best.z, 0); pl.takeOff(); pl.vy = 0; pl.y = y0;
  await play(2); pl.y = y0; pl.vy = 0;
  const ups = [];
  await play(150, k => { if (k % 30 === 29) ups.push(r3(g.around.airUp || 0)); });
  out.flyer = { z: best.z, start: r3(y0), climbed: r3(pl.y - y0), vy: r3(pl.vy), airUp: ups, wind: r3(Math.hypot(g.around.windX, g.around.windZ)) };
  await h.shot('flyer');
  pl.stopFlying();

  // (the melt is reported, not judged: on the lab hill the snow gains some 15 cm in 20 s of calm on the base build as on
  // this one, from something this round did not find, which swamps a melt of a few millimetres an hour; the law is
  // judged by its CPU twin, tools/tests/lift.test.mjs)
  const pass = out.lift ? (best.ridge0 > 2 && out.flyer.climbed > 1.5) : true;
  out.pass = pass && !g.gpu.errors;
} else {
  // ---- deep snow underfoot: the deepest snow near the start, flat enough to stand on
  const L = await h.read('L'), H = await h.read('H');
  const sx = pl.x, sz = pl.z; let best = null;
  for (let j = 2; j < n - 2; j++) for (let i = 2; i < n - 2; i++) {
    const x = (i + 0.5) * cell, z = (j + 0.5) * cell; if (Math.hypot(x - sx, z - sz) > 200) continue;
    const c = j * n + i, s = L[c * 4 + 1], sl = Math.abs(H[c + 1] - H[c - 1]) + Math.abs(H[c + n] - H[c - n]);
    if (s > 0.4 && s < 1.5 && sl < 0.6 && L[c * 4] < 0.01 && (!best || s > best.s)) best = { x, z, s };
  }
  if (!best) return { pass: false, why: 'no deep snow near the start' };
  await h.stand(best.x, best.z, 0, 0.3, 6); await play(10);
  const p = sim.probe;
  out.feet = { snow: r3(p[13]), solid: r3(p[0]), body: r3(pl.y), sink: r3(p[0] - pl.y), sinkProp: r3(pl.sink) };
  // walking across it for three seconds, the stick held at a walk's full (0.55)
  const x0 = pl.x, z0 = pl.z; T.moveY = 0.55;
  await play(90);
  out.walk = { metres: r3(Math.hypot(pl.x - x0, pl.z - z0)), speed: r3(pl.speed), snowNow: r3(sim.probe[13]) };
  idle(); await play(15);
  // a jump out of it
  const yb = pl.y; let top = yb; T.jumpPressed = true; T.flyPressed = false;
  await play(60, k => { if (k === 1) T.jumpPressed = false; top = Math.max(top, pl.y); });
  out.jump = { height: r3(top - yb) };
  // (pictures of the feet down in the snow: the eye low and close, from two sides, as a trunk may stand in one)
  for (const [yaw, name] of [[Math.PI / 2, 'feet-e'], [-Math.PI / 2, 'feet-w']]) { await h.stand(best.x, best.z, yaw, 0.12, 3.5); await play(10); await h.shot(name); }
  out.pass = (out.lift ? out.feet.sink > 0.15 : true) && !g.gpu.errors;
}
out.errors = g.gpu.errors;
return out;
