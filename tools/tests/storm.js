// The storm power in the game: a storm is held over the land ahead of the eye at a set size, then let go; pictures
// of it held and by itself, and what the sky and the simulation made of it (the rain in the sky map, the wet and
// the water on the ground, the tower the clouds draw, the brushes).
// node tools/phys.cjs tools/tests/storm.js --url "?place=prairie&nogov&nofolk&size=300" --out shots/storm.png --w 1204 --h 540
//   size   the storm's radius, m (4 .. 1500), or `whole` for the whole map      (default 50)
//   hold   ms the power is held                                                (default 5200: full strength)
//   after  steps it then runs by itself before the second picture              (default 45)
//   form   held (default) | slid (chain lightning) | tap (one bolt)
//   ahead  how far ahead of the eye the aim is, m                              (default 60)
//   up     the eye's pitch for the pictures (negative: up)                     (default -0.12)
//   two    1: a second storm is made 140 m to the side after the first is let go (three storms: two=2)
const prm = new URLSearchParams(location.search), P = g.powers, E = g.engine, out = {};
const size = prm.get('size') || '50', whole = size === 'whole';
const hold = +(prm.get('hold') || 5200), after = +(prm.get('after') || 45), form = prm.get('form') || 'held';
const dist = +(prm.get('ahead') || 60), pitch = +(prm.get('up') || -0.12), more = +(prm.get('two') || 0);
const area = whole ? 1 : 0.95 * Math.log(+size / 4) / Math.log(1500 / 4);
//   at     x,z,yaw: stand there instead of the place's start (e.g. at=1480,1838,3.14: the prairie pond's bank)
const atP = prm.get('at') ? prm.get('at').split(',').map(Number) : null;
const [sx, sz] = atP ? atP : g.map.meta.start, yaw = atP ? atP[2] : (g.map.meta.startYaw || 0);
const ahead = (d, side = 0) => [sx + Math.sin(yaw) * d + Math.cos(yaw) * side, sz - Math.cos(yaw) * d + Math.sin(yaw) * side];
const frames = +(prm.get('frames') || 8);
g.pause(true); await h.run(8);
await h.stand(sx, sz, yaw, pitch, 7);
// a picture taken while the powers stand still (several frames, so that the clouds' picture settles)
const still = async name => { const u = P.update; P.update = () => P.hint; try { await h.show(frames); await h.shot(name); } finally { P.update = u; } };
const input = { sel: 5, area, cast: { down: false, pressed: false, released: false, heldMs: 0, dx: 0, dy: 0, hasDir: false, mag: 1, peak: 1 } };
const aim = { x: 0, y: 0, z: 0 };
const tick = async () => { P.update(1 / 30, input, g.player, aim, g.camera.yaw, g.map.size); for (const t of P.thunder) bolts.push([Math.round(t.x - g.player.x), Math.round(t.z - g.player.z)]); await h.run(1); };
const bolts = [];
// cast the power at (x, z) for ms; dir: the way the thumb slides (none: held still)
const cast = async (x, z, ms, dir, shotAt = -1, name = '') => {
  aim.x = x; aim.z = z; aim.y = g.map.solidAt(x, z);
  const c = input.cast; c.down = true; c.pressed = true; c.hasDir = !!dir; c.dx = dir ? dir[0] : 0; c.dy = dir ? dir[1] : 0;
  for (let t = 0; t <= ms; t += 33.3) { c.heldMs = t; await tick(); c.pressed = false; if (shotAt >= 0 && Math.abs(t - shotAt) < 17) await still(name); }
  c.down = false; c.released = true; c.heldMs = ms; await tick(); c.released = false; c.hasDir = false;
};
const idle = async n => { for (let i = 0; i < n; i++) await tick(); };
// what the sky map holds: its rain (m/s of water), how many columns rain, the rain at a spot, the light there
const sky = async (x, z) => {
  const K = await h.read('K'), n = Math.sqrt(K.length / 4), S = g.map.size;
  let mx = 0, cols = 0, sum = 0; for (let k = 0; k < K.length; k += 4) { if (K[k] > mx) mx = K[k]; if (K[k] > 1e-6) cols++; sum += K[k]; }
  const ci = Math.min(n - 1, Math.max(0, Math.floor((x + 0.5 * S) / (2 * S) * n))), cj = Math.min(n - 1, Math.max(0, Math.floor((z + 0.5 * S) / (2 * S) * n)));
  const cell = 2 * S / n;
  return { maxMmS: +(mx * 1000).toFixed(3), columns: cols, of: n * n, m3s: +(sum * cell * cell).toFixed(1), hereMmS: +(K[(cj * n + ci) * 4] * 1000).toFixed(3), lightHere: +K[(cj * n + ci) * 4 + 1].toFixed(2) };
};
const ground = async (x, z) => {
  const S4 = await h.read('S'), D = await h.read('D'), k = h.cell(x, z);
  let wet = 0, n = 0; for (let i = 0; i < S4.length; i += 4 * 97) { wet += S4[i] > 0.5 ? 1 : 0; n++; }
  let vol = 0; for (let i = 0; i < D.length; i++) vol += D[i];
  return { wetHere: +S4[k * 4].toFixed(2), wetShare: +(wet / n).toFixed(3), water_m3: Math.round(vol * g.map.cell * g.map.cell) };
};
const state = () => ({ storms: Array.from(P.storms).map(v => +v.toFixed(2)).filter((v, i) => P.storms[Math.floor(i / 12) * 12 + 3] > 0), tower: Array.from(E.skyFx.storm).map(v => +v.toFixed(2)),
  brushes: [0, 1, 2, 3, 4, 5, 6, 7].map(i => g.brushes[i * 12 + 3] ? [g.brushes[i * 12 + 3], +g.brushes[i * 12 + 2].toFixed(0), +g.brushes[i * 12 + 6].toFixed(1), g.brushes[i * 12 + 7]] : 0).filter(Boolean),
  marks: E.cloudEdit ? { live: E.cloudEdit.live, gather: +E.cloudEdit.by.toFixed(3) } : null, probeRainMmS: +(E.sim.probe[52] * 1000).toFixed(3), seeThrough: +E.sim.seeThrough.toFixed(2) });
const [tx, tz] = ahead(dist);
out.before = await ground(tx, tz);
if (form === 'tap') { await cast(tx, tz, 60); await idle(2); await still('tap'); out.bolts = bolts.slice(); return out; }
if (form === 'slid') { await cast(tx, tz, Math.min(hold, 3000), [0, 1], Math.min(hold, 3000) - 100, 'slid'); out.bolts = bolts.slice(); out.state = state(); return out; }
await cast(tx, tz, hold, null, hold - 40, 'held');
out.held = { sky: await sky(tx, tz), ...state(), bolts: bolts.length };
for (let k = 0; k < more; k++) { const [ux, uz] = ahead(dist, (k ? -1 : 1) * Math.max(140, 2.2 * (whole ? 100 : +size))); await cast(ux, uz, 2000); }
await idle(after);
await still('free');
out.free = { sky: await sky(tx, tz), ...state(), ground: await ground(tx, tz), bolts: bolts.length };
out.boltsAt = bolts.slice(-12);
out.counts = { passes: E.counts.passes, stages: E.counts.stages, draws: E.counts.draws };
return out;
