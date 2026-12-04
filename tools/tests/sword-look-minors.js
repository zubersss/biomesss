// Sword look-2..5 (notes/sword-look-minors.md): a realm-I One Line in dry sand seen as its walls let go, a realm-II
// Heaven Splitter tap (150 m) seen from 7 m behind, then its rims from 47 m and 150 m up and its floor from inside.
// node tools/phys.cjs tools/tests/sword-look-minors.js --url "?place=desert&nogov&nofolk" --out shots/minors.png --w 960 --h 432
// (&nosand: skip the sand part; &noviews: skip the rim, floor and air views)
const T0 = Date.now(), left = () => 1500000 - (Date.now() - T0);
const t = g.touch, s = g.powers.sword, p = g.player, out = { frames: [] }, map = g.map, S = map.size, st = map.meta.start;
const Ly = map.layers; let spot = null;
const pad = t.buttons.find(b => b.kind === 'pad');
const tap = async () => { const now = performance.now(); t._castBegin(now, pad.cx, pad.cy); await h.show(1); t._castEnd(now + 60); };
// ---- look-5: realm-I One Line over dry sand
for (let r = 0; r < 1400 && !spot; r += 6) for (let a = 0; a < 32 && !spot; a++) { const x = st[0] + r * Math.cos(a * 0.196), z = st[1] + r * Math.sin(a * 0.196); if (x < 60 || z < 60 || x > S - 60 || z > S - 60) continue; const k = h.cell(x, z); if (Ly[k * 4] > 0.8 && Ly[k * 4 + 3] === 0) spot = [x, z]; }
out.spot = spot && spot.map(Math.round);
const yaw = 0.6, fx = Math.sin(yaw), fz = -Math.cos(yaw), nx = -fz, nz = fx;
if (spot && !new URLSearchParams(location.search).has('nosand')) {
  h.look(spot[0] - fx * 7, spot[1] - fz * 7, yaw, 0.3, 6); await h.show(2);
  t.setSword(true); t.setRealm(1); t.setAbility(0);
  const c0 = s.count; await tap();
  for (let k = 0; k < 15 && s.count === c0; k++) await h.show(1);
  const b = (s.count - 1) * 16, r = s.records; out.rec1 = Array.from(r.slice(b, b + 16)).map(v => +v.toFixed(2));
  const cx = (r[b] + r[b + 2]) / 2, cz = (r[b + 1] + r[b + 3]) / 2;
  const side = () => h.look(cx + nx * 6, cz + nz * 6, Math.atan2(-nx, nz), 0.6, 5);
  await h.run(90); s.clock += 3.3; side(); await h.shot('sand-a');
  s.clock += 0.7; side(); await h.shot('sand-b');
}
out.t5 = (Date.now() - T0) / 1000;
// ---- look-4: a realm-II Heaven Splitter tap (150 m), the camera 7 m behind
const sx = st[0] + 300, sz = st[1] + 300, yaw2 = (map.meta.startYaw || 0);
h.look(sx, sz, yaw2, 0.12, 7); await h.show(2);
t.setSword(true); t.setRealm(2); t.setAbility(0); t.setArea(0.581);
const n0 = s.count; await tap();
const skip = new URLSearchParams(location.search).has('nosand');
for (let k = 0, after = 0; k < 45 && after < 9 && left() > 500000; k++) {
  await h.show(1);
  if (s.count > n0) after++;
  out.frames.push({ k, count: s.count, nFx: s.nFx, fx0: s.nFx ? +s.fx[0].toFixed(2) : null, age0: s.nFx ? +s.fx[1].toFixed(2) : null });
  if (s.count > n0 && (after === 1 || after >= 4)) await window.__shot('sig-' + k);
}
const b2 = n0 * 16, r = s.records;
out.rec2 = Array.from(r.slice(b2, b2 + 16)).map(v => +v.toFixed(2));
if (s.count > n0 && left() > 300000 && !new URLSearchParams(location.search).has('noviews')) {
  s.clock += 3; await h.run(30); await h.show(1);
  const ax = r[b2], az = r[b2 + 1], bx = r[b2 + 2], bz = r[b2 + 3], half = r[b2 + 4];
  const L = Math.hypot(bx - ax, bz - az), tx = (bx - ax) / L, tz = (bz - az) / L, mx2 = -tz, mz2 = tx;
  const mx = ax + tx * L * 0.4, mz = az + tz * L * 0.4, yawAlong = Math.atan2(tx, -tz), yawAcross = Math.atan2(-mx2, mz2);
  out.geom = { ax, az, bx, bz, half, L };
  // look-2: from the ground 47 m off, and 150 m up
  h.look(mx + mx2 * (half + 40), mz + mz2 * (half + 40), yawAcross, 0.35, 12); await h.shot('rim40');
  // look-3: the eye on the floor
  const fl = s.floorAt(mx, mz, map.solidAt(mx, mz), true); out.floor = fl; out.ground = map.solidAt(mx, mz);
  h.look(mx, mz, yawAlong, 0.1, 4); p.y = fl; g.camera.update(1 / 30, 0, 0, p, innerWidth / innerHeight, (a, b) => s.floorAt(a, b, map.solidAt(a, b), true));
  await h.shot('inside');
  p.flying = true; h.look(mx - tx * 120, mz - tz * 120, yawAlong, 0.6, 30); p.y = map.solidAt(mx, mz) + 150; p.flying = true; p.onGround = false;
  await h.shot('air');
}
out.gpuNotes = g.engine.gpuNotes || null; out.pipes = { color: !!(g.engine.cuts && g.engine.cuts.pColor.every(Boolean)), lid: !!(g.engine.cuts && g.engine.cuts.pLid.every(Boolean)) };
out.took = (Date.now() - T0) / 1000;
return out;
