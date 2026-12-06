// Moving water over time (water-look, port 1): the ripples must not go weak and strong together every 1.5 s, moving
// water must not repeat every 3 s, and the foam's flecks must stay flecks however long the game has run.
// node tools/phys.cjs tools/tests/water-time.js --url "?place=prairie&nogov&nofolk" --out shots/wt.png --w 1204 --h 540
// (?parts=pulse,loop,foam picks the parts. The game's clock is held still for every picture (engine.time, and
// engine.shown where the build has it) and the simulation's stages are switched off while pictures are taken, so two
// pictures differ only by the clock. Pixels are read from the canvas itself, as far-forest.js does.)
// The plants, grass, flowers and figure are left out, and only the near water (the lower half of the picture, where
// the sun's far sparkle, which flips with the clock cell by cell, is not drawn) is measured. "Ripple strength" is
// the mean absolute 4-neighbour Laplacian of the luminance: the fine detail, not the sky's broad reflection.
// (a) pulse: at the pond, the ripple strength at t = 60 + 0.75 k, k = 0..31 (phases 0, 0.25, 0.5, 0.75 of the 3 s
//     cross-fade, 8 cycles): mid-blend frames over end frames, pass >= 0.92 (was about 0.71).
// (b) loop: the near water at t = 40.4 against t = 43.4 (3 s later) and against t = 41.9 (half a turn later, where
//     the copies are unrelated): the 3 s difference must be at least 0.7 of the half-turn one (it was near 0).
// (c) foam: water poured down a gentle slope until it runs at 2.5-6 m/s; over the white water, the fine detail
//     (static is fine-grained) and the change between two frames 1/30 s apart, at t = 6 and at t = 600: the
//     ratios late / early must be about 1 (they grew with the clock).
const prm = new URLSearchParams(location.search);
const parts = (prm.get('parts') || 'pulse,loop,foam').split(',');
const E = g.engine, sim = E.sim;
let T = 60;
// hold the clock: every frame drawn sees exactly T
Object.defineProperty(E, 'time', { get: () => T, set: () => {}, configurable: true });
Object.defineProperty(E, 'shown', { get: () => T, set: () => {}, configurable: true });
// (and the world's own clock, which sways the grass: held at one value, so only the water moves with T)
const wt0 = g.world.time; Object.defineProperty(g.world, 'time', { get: () => wt0, set: () => {}, configurable: true });
const allOff = () => { for (const s of sim.stages) sim.off.add(s.name); };
const allOn = () => sim.off.clear();
const P = E.parts; P.plants = P.flowers = P.grass = P.figure = P.folk = P.particles = false;
let W = 0, Hh = 0;
const grab = () => {
  const src = g.gpu.canvas || document.querySelector('canvas'), c = document.createElement('canvas');
  c.width = W = src.width; c.height = Hh = src.height;
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(src, 0, 0);
  const d = x.getImageData(0, 0, c.width, c.height).data, L = new Float32Array(c.width * c.height);
  for (let k = 0; k < L.length; k++) L[k] = 0.2126 * d[k * 4] + 0.7152 * d[k * 4 + 1] + 0.0722 * d[k * 4 + 2];
  return L;
};
// (the wind's travel and the clouds' drift go on by the frame, not by the clock: put back before each picture, so
// each is drawn from the same state and only T differs)
let drift0 = null, cloud0 = null;
const hold = () => { drift0 = Float32Array.from(g.world.drift); cloud0 = E.cloudDrift ? Array.from(E.cloudDrift) : null; };
const at = async t => { T = t; if (drift0) { g.world.drift.set(drift0); if (cloud0) for (let i = 0; i < cloud0.length; i++) E.cloudDrift[i] = cloud0[i]; } await h.show(2); return grab(); };
// fly the eye a few metres over a spot, looking down at it
const over = async (x, z, H, pitch = 0.9, dist = 6) => {
  h.look(x, z, g.camera.yaw, pitch, dist);
  g.player.y = g.map.solidAt(x, z) + H; g.player.vy = 0; g.player.onGround = false; if ('flying' in g.player) g.player.flying = true;
  g.camera._fx = undefined; g.camera.update(1 / 30, 0, 0, g.player, innerWidth / innerHeight, (a, b) => g.map.solidAt(a, b));
  await h.run(2);
};
// the water: the pixels that change when only the clock moves by 1.5 s or 0.75 s (water is the only thing drawn by the clock here)
const waterMask = async (t0, minD = 6) => {
  const a = await at(t0), b = await at(t0 + 1.5), c = await at(t0 + 0.75);
  const m = new Uint8Array(a.length); let n = 0;
  for (let y = 1; y < Hh - 1; y++) for (let x = 1; x < W - 1; x++) {
    const k = y * W + x;
    if ((x > W * 0.72 && y > Hh * 0.55) || x > W * 0.94 || (x < 60 && y < 60) || (x < 140 && y > Hh - 30)) continue;   // (the buttons)
    if (Math.abs(a[k] - b[k]) > minD || Math.abs(a[k] - c[k]) > minD) { m[k] = 1; n++; }
  }
  return { m, n };
};
const lap = (L, m) => { let s = 0, n = 0; for (let k = 0; k < L.length; k++) if (m[k]) { s += Math.abs(4 * L[k] - L[k - 1] - L[k + 1] - L[k - W] - L[k + W]); n++; } return n ? s / n : 0; };
const mad = (A, B, m) => { let s = 0, n = 0; for (let k = 0; k < A.length; k++) if (m[k]) { s += Math.abs(A[k] - B[k]); n++; } return n ? s / n : 0; };
const st = g.stream, home = g.map.meta.home || [0, 0];
const wx0 = st ? home[0] - st.x0 : 0, wz0 = st ? home[1] - st.z0 : 0;
const out = { build: document.title };
g.pause(true); await h.run(10);

if (parts.includes('pulse') || parts.includes('loop')) {
  // the pond's deepest cell within 120 m of its bank view, and the eye 4 m over it looking down
  const n = g.map.n, cell = g.map.cell, D = await h.read('D');
  const bi = Math.floor((1480 + wx0) / cell), bj = Math.floor((1838 + wz0) / cell), r = Math.floor(120 / cell);
  let deep = { d: 0, i: bi, j: bj };
  for (let j = bj - r; j <= bj + r; j++) for (let i = bi - r; i <= bi + r; i++) { const d = D[j * n + i]; if (d > deep.d && d < 3) deep = { d, i, j }; }
  out.pondAt = [Math.round((deep.i + 0.5) * cell), Math.round((deep.j + 0.5) * cell), +deep.d.toFixed(2)];
  await over((deep.i + 0.5) * cell, (deep.j + 0.5) * cell, 4 + deep.d);
  allOff(); await h.show(3); hold();
  if (parts.includes('pulse')) {
    const { m, n } = await waterMask(60);
    const ends = [], mids = [];
    for (let k = 0; k < 32; k++) { const s = lap(await at(60 + 0.75 * k), m); (k % 2 ? mids : ends).push(s); }
    const avg = a => a.reduce((x, y) => x + y, 0) / a.length;
    out.pulse = { waterPx: n, mid: +avg(mids).toFixed(3), ends: +avg(ends).toFixed(3), ratio: +(avg(mids) / avg(ends)).toFixed(3) };
    out.pulse.pass = out.pulse.ratio >= 0.92;
    T = 60.75; await h.shot('pond-mid');
  }
  if (parts.includes('loop')) {
    const { m, n } = await waterMask(40);
    const a = await at(40.4), b = await at(43.4), c = await at(41.9);
    out.loop = { waterPx: n, diff3s: +mad(a, b, m).toFixed(3), diffHalfTurn: +mad(a, c, m).toFixed(3) };
    out.loop.pass = out.loop.diff3s >= 0.7 * out.loop.diffHalfTurn;
  }
  allOn();
}

if (parts.includes('foam')) {
  // a steep slope near the start: the cell within 400 m whose ground falls most over 12 m
  const n = g.map.n, cell = g.map.cell, H = await h.read('H');
  const [sx, sz] = [g.player.x, g.player.z];
  let best = null;
  const r = Math.floor(400 / cell), ci = Math.floor(sx / cell), cj = Math.floor(sz / cell);
  for (let j = cj - r; j <= cj + r; j += 2) for (let i = ci - r; i <= ci + r; i += 2) {
    if (i < 8 || j < 8 || i >= n - 8 || j >= n - 8) continue;
    const gx = (H[j * n + i + 4] - H[j * n + i - 4]) / (8 * cell), gz = (H[(j + 4) * n + i] - H[(j - 4) * n + i]) / (8 * cell), s = Math.hypot(gx, gz);
    if (s > 0.06 && s < 0.12 && (!best || Math.abs(s - 0.09) < Math.abs(best.s - 0.09))) best = { i, j, s, gx, gz };
  }
  const x = (best.i + 0.5) * cell, z = (best.j + 0.5) * cell, dl = Math.hypot(best.gx, best.gz);
  const down = [-best.gx / dl, -best.gz / dl];
  out.slope = { at: [Math.round(x), Math.round(z)], grade: +best.s.toFixed(2) };
  h.look(x, z, 0, 0.3, 16);
  const px = x - down[0] * 12, pz = z - down[1] * 12;               // pour a little above it
  h.brush(0, { kind: 3, x: px, z: pz, r: 5, s: 4 });
  await h.run(150);
  const V = await h.read('V'); let fast = 0, vmax = 0, fx = 0, fz = 0;
  for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) {
    if (i < 0 || j < 0 || i >= n || j >= n) continue;
    const k = (j * n + i) * 4, sp = Math.hypot(V[k], V[k + 1]);
    if (sp > 2.5 && sp < 6 && V[k + 3] > 0.02) { fast++; fx += i; fz += j; }
    if (V[k + 3] > 0.02) vmax = Math.max(vmax, sp);
  }
  out.slope.fastCells = fast; out.slope.fastest = +vmax.toFixed(2);
  h.clearBrushes();
  // look at the fast water from the side, from 25 m away, a little above it
  const fxw = fast ? (fx / fast + 0.5) * cell : x, fzw = fast ? (fz / fast + 0.5) * cell : z;
  await over(fxw, fzw, 8, 0.9, 8);
  allOff(); await h.show(3); hold();
  const { m, n: wn } = await waterMask(6, 4);
  // the white water: water pixels that are bright in any of the frames below
  const fr = { e0: await at(6), e1: await at(6 + 1 / 30), l0: await at(600), l1: await at(600 + 1 / 30) };
  const fm = new Uint8Array(m.length); let nf = 0;
  for (let k = 0; k < m.length; k++) if (m[k] && Math.max(fr.e0[k], fr.e1[k], fr.l0[k], fr.l1[k]) > 185) { fm[k] = 1; nf++; }
  const early = mad(fr.e0, fr.e1, fm), late = mad(fr.l0, fr.l1, fm), dE = lap(fr.e0, fm), dL = lap(fr.l0, fm);
  out.foam = { waterPx: wn, foamPx: nf, changeEarly: +early.toFixed(3), changeLate: +late.toFixed(3), changeRatio: +(late / Math.max(early, 1e-3)).toFixed(2),
    detailEarly: +dE.toFixed(3), detailLate: +dL.toFixed(3), detailRatio: +(dL / Math.max(dE, 1e-3)).toFixed(2) };
  out.foam.pass = nf > 50 && out.foam.changeRatio < 1.5 && out.foam.detailRatio < 1.3;
  T = 600; await h.shot('foam-600');
  T = 6; await h.shot('foam-6');
  allOn();
}
return out;
