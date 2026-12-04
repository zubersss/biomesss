// The cloud body's reactions to the powers, counted (clouds-new): the cloud in a column round a power's spot, read back
// from the volume, before and 1 and 5 s after the power starts (it is held throughout), for ?powers= any of:
// heat (a fire, strong), lift (gravity lifting), ice (a wide freeze), hole (the black hole), cut (the Sword's cut: a lane across the spot, engine.cloudCut), none (nothing: the drift
// and the weather alone). Each starts afresh (Reset) at the cloudiest spot near the start.
// node tools/phys.cjs tools/tests/cloud-react.js --url "?place=prairie&nogov&nofolk&powers=heat,lift"
const prm = new URLSearchParams(location.search);
const only = (prm.get('powers') || 'none,heat,lift,ice,hole').split(',');
const E = g.engine, sim = E.sim, dev = sim.device, f = sim.fields.CV, N = f.n, L = f.depth, SPAN = N * 48;
const buf = dev.createBuffer({ size: N * 4 * N * L, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
const read = async () => {
  const enc = dev.createCommandEncoder();
  enc.copyTextureToBuffer({ texture: f.tex[f.curAt(sim.steps, sim.schedule)] }, { buffer: buf, bytesPerRow: N * 4, rowsPerImage: N }, [N, N, L]);
  dev.queue.submit([enc.finish()]); await buf.mapAsync(GPUMapMode.READ);
  const d = new Uint8Array(buf.getMappedRange()).slice(); buf.unmap(); return d;
};
const mod = (a, m) => a - Math.floor(a / m) * m;
const cellOf = (x, z) => [Math.floor(mod(x + E.worldPos[0] - E.cloudDrift[0], SPAN) / 48), Math.floor(mod(z + E.worldPos[1] - E.cloudDrift[1], SPAN) / 48)];
// the cloud (sum of cloud water, cells x layers) within R m of a spot (window m)
const amount = (d, x, z, R) => {
  const [ci, cj] = cellOf(x, z), k = Math.ceil(R / 48); let s = 0;
  for (let dj = -k; dj <= k; dj++) for (let di = -k; di <= k; di++) {
    if (di * di + dj * dj > k * k) continue;
    const i = mod(ci + di, N), j = mod(cj + dj, N);
    for (let l = 0; l < L; l++) s += d[((l * N + j) * N + i) * 4] / 127.5;
  }
  return +s.toFixed(1);
};
const [sx, sz] = g.map.meta.start;
g.pause(true); await h.show(30);
// the cloudiest spot within 1.2 km of the start
const pick = async () => {
  const d = await read(); let best = 0, bx = sx, bz = sz;
  for (let a = -1200; a <= 1200; a += 150) for (let b = -1200; b <= 1200; b += 150) { const v = amount(d, sx + a, sz + b, 150); if (v > best) { best = v; bx = sx + a; bz = sz + b; } }
  return [bx, bz];
};
const out = {};
for (const pw of only) {
  // (drawn past the body's fresh window, which resetSky opens for 20 steps: inside it every update sets the body to
  // its target, and the flag stays set through undrawn steps, so a reaction read then is the target's, not the body's)
  E.resetSky(); h.clearBrushes(); await h.show(Math.max(16, E._volFresh - E.sim.steps + 2));
  const [x, z] = await pick();
  const series = [];
  const R = pw === 'hole' ? 600 : pw === 'cut' ? 60 : 300;
  series.push(amount(await read(), x, z, R));
  if (pw === 'heat') h.brush(0, { x, z, r: 40, kind: 2, s: 3500, mode: 1, last: 1 });
  if (pw === 'lift') h.brush(0, { x, z, r: 50, kind: 4, s: 3, mode: 3, last: -1 });
  if (pw === 'cut') E.cloudCut(x - 800, z, x + 800, z, 6, 2, 20);
  if (pw === 'ice') h.brush(0, { x, z, r: 300, kind: 5, s: 1, mode: 1, last: 1 });
  const P = g.powers;
  if (pw === 'hole') {
    // (the black hole: gravity gathering on the smallest area, held 6 s, as the player makes it)
    const input = { sel: 3, area: 0, cast: { down: true, pressed: true, released: false, heldMs: 0, dx: 0, dy: 0, hasDir: false, mag: 1, peak: 1 } };
    const aim = { x, y: g.map.solidAt(x, z), z };
    for (let t = 0; t <= 6200; t += 33.3) { input.cast.heldMs = t; P.update(1 / 30, input, g.player, aim, g.camera.yaw, g.map.size); input.cast.pressed = false; await h.run(1); }
    input.cast.down = false; input.cast.released = true; P.update(1 / 30, input, g.player, aim, g.camera.yaw, g.map.size);
  }
  const u0 = P.update; P.update = () => P.hint;
  try {
    // (steps without drawing, then a few drawn frames: the marks are painted, and the body's numbers sent, on drawn frames)
    let at = 0;
    for (const t of [1, 5]) { const n = Math.round((t - at) * 30); await h.run(n - 4); await h.show(4); at = t; series.push(amount(await read(), x, z, R)); }
  } finally { P.update = u0; }
  out[pw] = { at: [Math.round(x), Math.round(z)], cloud: series.join(' -> '), marks: E.cloudEdit.live };
  h.clearBrushes();
}
return out;
