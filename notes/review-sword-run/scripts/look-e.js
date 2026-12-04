// look-e: a realm-II Heaven Splitter tap, frames around the strike itself (the signature mid-swing), from the side; then inside the cleft
const T0 = Date.now(), left = () => 840000 - (Date.now() - T0);
const t = g.touch, s = g.powers.sword, p = g.player, out = { f: [] }, map = g.map;
const st = map.meta.start, yaw = map.meta.startYaw || 0;
h.look(st[0], st[1], yaw, 0.12, 9); await h.show(2);
t.setSword(true); t.setRealm(2); t.setAbility(0); t.setArea(0.581);
const pad = t.buttons.find(b => b.kind === 'pad');
// a three-quarter view: the camera turned 0.6 rad off the cut's heading, the figure keeps facing the cut
const now = performance.now(); t._castBegin(now, pad.cx, pad.cy); await h.show(1); t._castEnd(now + 60);
await h.show(1);
g.camera.yaw = yaw - 0.7;
let struck = -1;
for (let k = 0; k < 22 && left() > 400000; k++) {
  await h.show(1);
  if (s.count > 0 && struck < 0) struck = k;
  out.f.push([k, s.count, +s.pose[1].toFixed(2), s.nFx, +(g.powers.flash || 0).toFixed(2)]);
  if (k >= 6 && (struck < 0 || k <= struck + 5)) await window.__shot('strike-' + k);
  if (struck >= 0 && k > struck + 5) break;
}
out.struck = struck;
await h.show(20);
const r = s.records, ax = r[0], az = r[1], bx = r[2], bz = r[3], half = r[4];
const L = Math.hypot(bx - ax, bz - az), tx = (bx - ax) / L, tz = (bz - az) / L, nx = -tz, nz = tx;
const mx = ax + tx * L * 0.5, mz = az + tz * L * 0.5, yawAlong = Math.atan2(tx, -tz);
const fl = s.floorAt(mx, mz, map.solidAt(mx, mz), true); out.floor = fl; out.ground = map.solidAt(mx, mz);
// inside: put the player on the cleft floor, near one wall, and let the game settle
const ix = mx + nx * (half - 2.5), iz = mz + nz * (half - 2.5);
h.look(ix, iz, yawAlong, 0.15, 5); p.y = s.floorAt(ix, iz, map.solidAt(ix, iz), true); p.vy = 0; p.onGround = true;
await h.show(4); out.inside = { py: +p.y.toFixed(2), floor: +s.floorAt(p.x, p.z, map.solidAt(p.x, p.z), true).toFixed(2), x: +p.x.toFixed(1), z: +p.z.toFixed(1) };
await h.shot('inside');
g.camera.pitch = -0.25; await h.shot('inside-up');
// the air: the player flying 120 m up beside the line
out.took = (Date.now() - T0) / 1000;
return out;
