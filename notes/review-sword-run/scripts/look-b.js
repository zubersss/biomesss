// look-b: rim views of a Heaven Splitter at several distances, parts toggled; a realm-I One Line tap (prairie, real game)
const T0 = Date.now(), left = () => 820000 - (Date.now() - T0);
const t = g.touch, s = g.powers.sword, p = g.player, out = {}, map = g.map, E = g.engine;
const st = map.meta.start, yaw = g.map.meta.startYaw || 0;
h.look(st[0], st[1], yaw, 0.12, 7); await h.show(2);
t.setSword(true); t.setRealm(2); t.setAbility(0); t.setArea(0.581);
const pad = t.buttons.find(b => b.kind === 'pad');
let now = performance.now(); t._castBegin(now, pad.cx, pad.cy); await h.show(1); t._castEnd(now + 60);
for (let k = 0; k < 40 && s.count === 0; k++) await h.show(1);
out.countAfter = s.count;
await h.show(6);
const r = s.records, ax = r[0], az = r[1], bx = r[2], bz = r[3], half = r[4];
const L = Math.hypot(bx - ax, bz - az), tx = (bx - ax) / L, tz = (bz - az) / L, nx = -tz, nz = tx;
const mx = ax + tx * L * 0.4, mz = az + tz * L * 0.4, yawAlong = Math.atan2(tx, -tz), yawAcross = Math.atan2(-nx, nz);
out.rec = Array.from(r.slice(0, 16)).map(v => +v.toFixed(2));
const cam = () => ({ x: +g.camera.pos?.[0]?.toFixed?.(1), cy: g.camera.eye ? Array.from(g.camera.eye).map(v => +v.toFixed(1)) : null, py: +p.y.toFixed(2), px: +p.x.toFixed(1), pz: +p.z.toFixed(1), gr: +map.solidAt(p.x, p.z).toFixed(2), fl: +s.floorAt(p.x, p.z, map.solidAt(p.x, p.z), true).toFixed(2) });
for (const [nm, off, dist, pitch] of [['rim3', 3, 6, 0.45], ['rim15', 15, 8, 0.5], ['rim40', 40, 12, 0.35]]) {
  if (left() < 250000) break;
  h.look(mx + nx * (half + off), mz + nz * (half + off), yawAcross, pitch, dist); await h.shot(nm); out[nm] = cam();
}
h.look(mx + nx * (half + 3), mz + nz * (half + 3), yawAcross, 0.45, 6); E.parts.sword = false; await h.shot('rim3-nosword'); E.parts.sword = true; out.rim3b = cam();
// a realm-I One Line tap 80 m to the side, seen from 4 m
if (left() > 200000) {
  t.setRealm(1); t.setAbility(0);
  const ox = mx + nx * 80, oz = mz + nz * 80;
  h.look(ox, oz, yawAlong, 0.3, 5); await h.show(1);
  now = performance.now(); const c0 = s.count; t._castBegin(now, pad.cx, pad.cy); await h.show(1); t._castEnd(now + 60);
  for (let k = 0; k < 20 && s.count === c0; k++) await h.show(1);
  out.oneCount = s.count;
  await window.__shot('oneline-swing');
  await h.show(6);
  const b = (s.count - 1) * 16, x0 = r[b], z0 = r[b + 1], x1 = r[b + 2], z1 = r[b + 3]; out.oneRec = Array.from(r.slice(b, b + 16)).map(v => +v.toFixed(2));
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  h.look(cx + nx * 2.5, cz + nz * 2.5, yawAcross, 0.6, 3); await h.shot('oneline-rim');
  h.look(x0 - tx * 4, z0 - tz * 4, yawAlong, 0.5, 4); await h.shot('oneline-along');
}
out.took = (Date.now() - T0) / 1000;
return out;
