// What a cut of the real Sword looks like, and how the place answers it: the two abilities the owner kept (the Heaven
// Splitter and the Iaido Dash), cast through the real touch pad and the real frame loop, then pictured from the ground
// and from 30 m up, at once and some seconds later. Numbers of the ground under the cut come back with the pictures.
// node tools/phys.cjs tools/tests/sword-cut-look.js --port 8090 --url "?place=prairie&nogov&nofolk&scn=split" --out shots/cut.png --w 1204 --h 540
//   &scn=  split  a tapped Heaven Splitter (the slider's own length unless &len=)
//          draw   a Heaven Splitter drawn by hold-and-turn (a short cleft)
//          iaido  an Iaido Dash through the nearest tree
//   &yaw=  the heading of the cut, radians from the map's start heading (0.4: across the ground's grid)
//   &len=  the tapped length, m       &wait= seconds of game time between the 'at once' and the 'later' pictures
//   &base  a picture and the frame's counts before the cut too       &more  more eyes       &long=s  a third set, s later
//   &at=x,z  where to stand (window m; the map's start otherwise)       &water  pour a pond across the line first
//   &on=sand|snow|water  stand at the nearest spot where the cut would run through deep sand (2 m), snow (0.8 m), or
//          from dry land into standing water
const prm = new URLSearchParams(location.search), scn = prm.get('scn') || 'split';
const t = g.touch, s = g.powers.sword, P = g.player, E = g.engine, C = g.camera, map = g.map, S = map.size, out = { place: map.meta.id, cell: map.cell };
const ground = (x, z) => map.solidAt(Math.max(1, Math.min(S - 1, x)), Math.max(1, Math.min(S - 1, z)));
const pad = () => t.buttons.find(b => b.kind === 'pad');
// game frames (the Sword's ticks), not presents
const tick = async n => { const f0 = s._frame; let guard = 0; while (s._frame < f0 + n && guard++ < n * 6 + 6) await h.show(1); };
const waitHeld = async () => { let k = 0; while (!s.held && k++ < 8) await h.show(1); };
const tap = async (after = 6) => { const p = pad(); t._castBegin(performance.now(), p.cx, p.cy); await waitHeld(); t._castEnd(t.cast.since + 100); await tick(after); };
const hold = async (k, dyaw = 0.04, after = 6) => { const p = pad(); t._castBegin(performance.now(), p.cx, p.cy); t.cast.moved = true; await waitHeld();
  for (let i = 0; i < k; i++) { C.yaw += dyaw; await tick(1); }
  t._castEnd(Math.max(performance.now(), t.cast.since + 400)); await tick(after); };
// the Sword's buttons (touch.js SWORD_KEPT): 0 the Iaido Dash, 1 the Heaven Splitter
const choose = (i, area) => { t.setSword(true); t.setAbility(i); if (area !== undefined) t.setArea(area); };
// seconds of game time: the simulation stepped without drawing (fast on a slow rig), the Sword's clock moved with it,
// and one real frame after each half second so that the Sword's tick sends what is due (releases) and the carve runs
// (and the powers' pulses moved with it, as powers.update moves them in the frame loop: a gust travels, a ring grows)
const pulses = dt => { const W = g.powers; for (const p of W.pulses) { if (p.t > 0) { const a = p.args, env = p.keep ? 1 : Math.min(1, p.t / (p.T * 0.5));
  if (p.vx || p.vz) { a[0] += p.vx * dt; a[1] += p.vz * dt; } a[7] += p.grow * dt; W._set(p.slot, a[0], a[1], a[2], a[3], a[4], a[5], a[6] * env, a[7], a[10], a[11], a[8], a[9]); p.t -= dt; } else W._clear(p.slot); } };
const wait = async sec => { const n = Math.round(sec * 30); for (let i = 0; i < n; i += 3) { const k = Math.min(3, n - i); await h.run(k); s.clock += k / 30; pulses(k / 30); if ((i + k) % 15 === 0 || i + k >= n) await tick(1); } };
// a still from a free eye: the point looked at is (x, y, z), the eye dist back along the view; frames drawn by hand
// (the Sword's last events are not seen twice: its tick would have cleared them)
const still = async (name, x, y, z, yaw, pitch, dist, figure = false) => {
  const keep = [P.x, P.y, P.z, P.flying, P.onGround, C.yaw, C.pitch, C.dist, C._d, C.fly];
  h.look(x, z, yaw, pitch, dist);
  P.x = x; P.y = y; P.z = z; P.flying = false; P.onGround = true; P.speed = 0; P.airSpeed = undefined;
  C.fly = 0; C._fx = undefined; C._d = dist; C.dist = dist; C.yaw = yaw; C.pitch = pitch;
  C.update(1 / 30, 0, 0, P, innerWidth / innerHeight, () => -1e4); g.scene.dt = 1 / 30;
  const fig = E.parts.figure; E.parts.figure = figure;
  s.nEvents = 0;
  for (let i = 0; i < 3; i++) { E.frame(g.scene); await E.device.queue.onSubmittedWorkDone(); }
  await new Promise(r => setTimeout(r, 150)); await window.__shot(name);
  out[name] = { draws: E.counts.draws, tris: Math.round(E.counts.tris), passes: E.counts.passes, pieces: E.cuts.count };
  E.parts.figure = fig;
  [P.x, P.y, P.z, P.flying, P.onGround, C.yaw, C.pitch, C.dist, C._d, C.fly] = keep; C._fx = undefined;
  E.sim.jumpTo(P.x, P.z);
};
// from h m up, looking down at the ground point (x, z) along yaw
const above = (name, x, z, yaw, hgt = 30, pitch = 0.62) => still(name, x, ground(x, z) + 1, z, yaw, pitch, hgt / Math.sin(pitch));
// the ground across the cut at u m along it, every `step` m from -wide to +wide: solid height, water, sand, snow
// (each a row of numbers, so the report stays short)
const profile = async (A, f, u, wide, step) => { const H = await h.read('H'), D = await h.read('D'), L = await h.read('L'), n = [-f[1], f[0]], o = { H: [], D: [], sand: [], snow: [] };
  for (let v = -wide; v <= wide + 1e-6; v += step) { const x = A[0] + f[0] * u + n[0] * v, z = A[1] + f[1] * u + n[1] * v, k = h.cell(x, z);
    o.H.push(+H[k].toFixed(1)); o.D.push(+D[k].toFixed(2)); o.sand.push(+L[k * 4].toFixed(2)); o.snow.push(+L[k * 4 + 1].toFixed(2)); }
  return { u, step, H: o.H.join(' '), D: o.D.join(' '), sand: o.sand.join(' '), snow: o.snow.join(' ') }; };
const st = prm.get('at') ? prm.get('at').split(',').map(Number) : map.meta.start, yaw = (map.meta.startYaw || 0) + (+prm.get('yaw') || 0);
const f = [Math.sin(yaw), -Math.cos(yaw)], nrm = [-f[1], f[0]], later = +prm.get('wait') || 2;
g.pause(true);
await h.stand(st[0], st[1], yaw, 0.3, 7);
await h.show(2);
if (prm.get('on')) {
  const on = prm.get('on'), Lf = await h.read('L'), Df = await h.read('D'), n = map.n, c = map.cell;
  const val = (x, z) => { if (x < 30 || z < 30 || x > S - 30 || z > S - 30) return -1; const k = h.cell(x, z); return on === 'sand' ? Lf[k * 4] : on === 'snow' ? Lf[k * 4 + 1] : Df[k]; };
  let best = null, bd = 1e9;
  for (let iz = 8; iz < n - 8; iz += 3) for (let ix = 8; ix < n - 8; ix += 3) {
    const x = (ix + 0.5) * c, z = (iz + 0.5) * c, d = Math.hypot(x - st[0], z - st[1]); if (d >= bd) continue;
    let ok = true;
    if (on === 'water') ok = val(x, z) < 0.01 && val(x + f[0] * 12, z + f[1] * 12) < 0.01 && val(x + f[0] * 40, z + f[1] * 40) > 0.4 && val(x + f[0] * 60, z + f[1] * 60) > 0.4;
    else { const th = on === 'sand' ? 2 : 0.8; for (const u of [0, 20, 40, 70, 100, 140]) if (!(val(x + f[0] * u, z + f[1] * u) >= th)) { ok = false; break; } }
    if (ok) { bd = d; best = [x, z]; }
  }
  out.on = { what: on, at: best, from: bd === 1e9 ? null : +bd.toFixed(0) };
  if (best) { await h.stand(best[0], best[1], yaw, 0.3, 7); await h.show(2); }
}
const px = P.x, pz = P.z;

if (scn === 'split' || scn === 'draw') {
  if (prm.has('water')) {      // a pond 40 m ahead, across the line
    h.brush(0, { x: px + f[0] * 45 + nrm[0] * 10, z: pz + f[1] * 45 + nrm[1] * 10, r: 14, kind: 3, s: 1 });
    await h.run(60); h.clearBrushes(); await h.run(30);
  }
  const len = +prm.get('len') || 0;
  // (before the cut, the same eye as '0-up-near': what a frame draws with no cut alive)
  if (prm.has('base')) await above('b-up-near', px + f[0] * 22, pz + f[1] * 22, yaw, 30);
  choose(1);
  if (len) { // the slider's place for that length (length 4..1500 m over 0..0.95, each step multiplying)
    t.setArea(Math.min(0.949, Math.log(len / 4) / Math.log(1500 / 4) * 0.95)); }
  if (scn === 'split') await tap(16); else await hold(8, +prm.get('turn') || 0.03, 16);
  out.records = []; for (let i = 0; i < s.count; i++) { const o = i * 16, r = s.records; out.records.push({ A: [+r[o].toFixed(1), +r[o + 1].toFixed(1)], B: [+r[o + 2].toFixed(1), +r[o + 3].toFixed(1)], half: +r[o + 4].toFixed(2), depth: r[o + 5], flags: r[o + 8], kind: r[o + 7] }); }
  if (!s.count) { out.err = 'no record'; return out; }
  const r = s.records, A = [r[0], r[1]], B = [r[2], r[3]], L = Math.hypot(B[0] - A[0], B[1] - A[1]), cf = [(B[0] - A[0]) / L, (B[1] - A[1]) / L], cyaw = Math.atan2(cf[0], -cf[1]), cn = [-cf[1], cf[0]];
  out.L = +L.toFixed(1);
  const mid = u => [A[0] + cf[0] * u, A[1] + cf[1] * u];
  // at once: the player's own view; from 30 m up at the near end, along; and with &more from 30 m up where it is
  // widest, across it and at the far end (later: the first two and the widest)
  await h.shot('0-own');
  const um = Math.min(L * 0.5, 60), un = Math.min(22, L * 0.3), uw = Math.min(L * 0.5, Math.max(L * 0.22, 40));
  await above('0-up-near', ...mid(un), cyaw, 30);
  if (prm.has('more')) { await above('0-up-wide', ...mid(uw), cyaw, 30); await above('0-up-across', ...mid(um), cyaw + Math.PI / 2, 30); await above('0-up-tip', ...mid(L - Math.min(30, L * 0.2)), cyaw, 30); }
  out.profile0 = await profile(A, cf, L * 0.5, 15, map.cell);
  // later: the same eyes after some seconds of the game
  await wait(later);
  await h.shot('1-own');
  await above('1-up-near', ...mid(un), cyaw, 30);
  await above('1-up-wide', ...mid(uw), cyaw, 30);
  if (prm.has('more')) await above('1-up-across', ...mid(um), cyaw + Math.PI / 2, 30);
  out.profile1 = await profile(A, cf, L * 0.5, 15, map.cell);
  if (prm.has('long')) { await wait(+prm.get('long') || 20); await h.shot('2-own'); await above('2-up-near', ...mid(un), cyaw, 30); await above('2-up-wide', ...mid(uw), cyaw, 30);
    out.profile2 = await profile(A, cf, L * 0.5, 15, map.cell); }
}
if (scn === 'iaido') {
  // the nearest tree ahead: stand 8 m short of it, dash through it
  const PL = map.plants; let best = null, bd = 1e9;
  if (PL && PL.data && PL.kinds) for (const k of PL.kinds) { if (k.name !== 'pine' && k.name !== 'palm' && k.name !== 'thorn') continue;
    for (let n = 0; n < k.chunks.length; n += 4) for (let m = k.chunks[n], e = k.chunks[n] + k.chunks[n + 1]; m < e; m++) { const sz = PL.data[m * 4 + 2]; if (!(sz > 0.6)) continue; const x = PL.data[m * 4], z = PL.data[m * 4 + 1], d = Math.hypot(x - px, z - pz); if (d > 12 && d < bd) { bd = d; best = [x, z, sz, k.name]; } } }
  out.tree = best;
  if (!best) { out.err = 'no tree'; return out; }
  const dx = best[0] - px, dz = best[1] - pz, d = Math.hypot(dx, dz), ty = Math.atan2(dx, -dz);
  await h.stand(best[0] - dx / d * 8, best[1] - dz / d * 8, ty, 0.25, 7); await h.show(2);
  choose(0, 0.45);
  await h.shot('0-before');
  await tap(3); await h.shot('1-dash');
  await wait(0.5); await still('2-half', best[0], ground(best[0], best[1]) + 1.5, best[1], ty + 1.2, 0.2, 12);
  await wait(1.0); await still('3-later', best[0], ground(best[0], best[1]) + 1.5, best[1], ty + 1.2, 0.2, 12);
  await wait(2.0); await still('4-end', best[0], ground(best[0], best[1]) + 1.5, best[1], ty + 1.2, 0.2, 12);
}
out.err = document.getElementById('message').style.display === 'flex' ? document.getElementById('msgDetail').textContent.slice(0, 400) : '';
out.gpuNotes = E.gpuNotes || null;
out.lineForm = E.cuts ? Array.from(E.cuts.lineForm) : null;      // (which form of the lines' shaders was built: 0, or ?cutsline=1..3)
return out;
