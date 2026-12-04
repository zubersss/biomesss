// look-a: the Sword's interface and a realm-II Heaven Splitter tap with the real game (prairie)
const T0 = Date.now(), left = () => 800000 - (Date.now() - T0);
const t = g.touch, s = g.powers.sword, p = g.player, out = { frames: [] }, map = g.map;
const st = map.meta.start, yaw = g.map.meta.startYaw || 0;
h.look(st[0], st[1], yaw, 0.12, 7);
let tf = Date.now(); await h.show(3); out.msPerFrame = (Date.now() - tf) / 3;
t.setSword(true); t.setRealm(1); t.setAbility(0);
await h.shot('ui-realm1');
t.setRealm(2); t.setAbility(0); t.setArea(0.581);
await h.shot('ui-realm2');
out.label = t.elSizeLabel && t.elSizeLabel.textContent;
// tap: Heaven Splitter 150 m along the view
const pad = t.buttons.find(b => b.kind === 'pad');
const now = performance.now();
t._castBegin(now, pad.cx, pad.cy);
await h.show(1);
t._castEnd(now + 60);
for (let k = 0; k < 9 && left() > 300000; k++) { await h.show(1); out.frames.push({ k, count: s.count, pose: Array.from(s.pose).map(v => +v.toFixed(2)), post: Array.from(s.post).slice(0, 4).map(v => +v.toFixed(2)), nFx: s.nFx, flash: +(g.powers.flash || 0).toFixed(2) }); await window.__shot('sig-' + k); }
out.rec = Array.from(s.records.slice(0, 16)).map(v => +v.toFixed(2));
// let time pass ~3 s
for (let k = 0; k < 30 && left() > 200000; k++) await h.show(1);
const r = s.records, ax = r[0], az = r[1], bx = r[2], bz = r[3], half = r[4];
const L = Math.hypot(bx - ax, bz - az), tx = (bx - ax) / L, tz = (bz - az) / L, nx = -tz, nz = tx;
const mx = ax + tx * L * 0.4, mz = az + tz * L * 0.4, yawAlong = Math.atan2(tx, -tz), yawAcross = Math.atan2(-nx, nz);
out.geom = { ax, az, bx, bz, half, L };
// rim: standing beside the edge looking across
h.look(mx + nx * (half + 3), mz + nz * (half + 3), yawAcross, 0.45, 6); await h.shot('rim');
// rim looking along the cleft
h.look(mx + nx * (half + 2), mz + nz * (half + 2), yawAlong, 0.35, 5); await h.shot('rim-along');
// inside: the player at the floor of the cleft
const fl = s.floorAt(mx, mz, map.solidAt(mx, mz), true); out.floor = fl; out.ground = map.solidAt(mx, mz);
h.look(mx, mz, yawAlong, 0.1, 4); p.y = fl; g.camera.update(1 / 30, 0, 0, p, innerWidth / innerHeight, (a, b) => s.floorAt(a, b, map.solidAt(a, b), true));
await h.shot('inside');
// air: 150 m up, looking down at the line
p.flying = true; h.look(mx - tx * 120, mz - tz * 120, yawAlong, 0.6, 30); p.y = map.solidAt(mx, mz) + 150; p.flying = true; p.onGround = false;
await h.shot('air');
out.took = (Date.now() - T0) / 1000;
return out;
