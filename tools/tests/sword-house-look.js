// Sword look-1 (review-sword-run): a house cut by the real Sword shows its walls, roof and windows, and the cut face
// only where the inside shows. A realm-I One Line tap through the first house of the awake village (as look-d),
// seen at 0 s and 1 s from the 13 m side, 8 m on both sides and along the line; then (test only) one half is moved
// 8 m off so the other's cut face shows. Folk must be on:
// node tools/phys.cjs tools/tests/sword-house-look.js --url "?place=prairie&nogov" --out shots/hl.png --w 960 --h 432
const T0 = Date.now(), left = () => 1500000 - (Date.now() - T0);
const t = g.touch, s = g.powers.sword, p = g.player, out = {}, map = g.map, E = g.engine, F = g.folk;
if (!F) return 'no folk';
await h.show(2);
const v = F.villages.find(v => v.on); if (!v) return 'no village awake';
const hs = v.houses.filter(q => q.style !== 4 && !q.cut && q.damage < 0.3)[0];
out.house = { x: +hs.x.toFixed(1), z: +hs.z.toFixed(1), rad: +hs.rad.toFixed(2), style: hs.style, yaw: +hs.yaw.toFixed(3) };
const yaw = 0.6, fx = Math.sin(yaw), fz = -Math.cos(yaw), nx = -fz, nz = fx;
const px = hs.x - fx * (hs.rad + 3), pz = hs.z - fz * (hs.rad + 3);
h.look(px, pz, yaw, 0.25, 6); await h.show(2);
t.setSword(true); t.setRealm(1); t.setAbility(0);
const pad = t.buttons.find(b => b.kind === 'pad');
let c0 = s.count, now = performance.now(); t._castBegin(now, pad.cx, pad.cy); await h.show(1); t._castEnd(now + 60);
for (let k = 0; k < 12 && s.count === c0; k++) await h.show(1);
await h.show(3);
const hh = () => F._cut.houseHalves.filter(q => q.on && q.h === hs);
out.cut = { count: s.count, houseCut: !!hs.cut, halves: hh().length, t: hh().map(q => +q.t.toFixed(2)) };
const views = {
  side13: () => h.look(hs.x + nx * (hs.rad + 10) - fx * 3, hs.z + nz * (hs.rad + 10) - fz * 3, Math.atan2(-nx, nz) - 0.25, 0.3, 6),
  plus8: () => h.look(hs.x + nx * (hs.rad + 1.5), hs.z + nz * (hs.rad + 1.5), Math.atan2(-nx, nz), 0.25, 4),
  minus8: () => h.look(hs.x - nx * (hs.rad + 1.5), hs.z - nz * (hs.rad + 1.5), Math.atan2(nx, -nz), 0.25, 4),
  along8: () => h.look(hs.x + fx * (hs.rad + 1.5), hs.z + fz * (hs.rad + 1.5), Math.atan2(-fx, fz), 0.35, 4),
};
for (const [k, f] of Object.entries(views)) { f(); await h.shot(k + '-0s'); }
const tA = hh()[0] ? hh()[0].t : 0;
for (let k = 0; k < 60 && hh()[0] && hh()[0].t < tA + 1.0 && left() > 300000; k++) await h.show(2);
out.t1 = hh().map(q => +q.t.toFixed(2));
for (const [k, f] of Object.entries(views)) { f(); await h.shot(k + '-1s'); }
// (test only: the half on the +n side moved 8 m further off, so the far half's cut face can be seen)
const near = hh().find(q => q.dx * nx + q.dz * nz > 0);
if (near) { near.x0 += nx * 8; near.z0 += nz * 8; await h.show(2);
  h.look(hs.x + nx * 4 + fx * 4, hs.z + nz * 4 + fz * 4, Math.atan2(-(nx * 4 + fx * 4), nz * 4 + fz * 4), 0.3, 4); await h.shot('apart-face');
  h.look(hs.x + nx * 4 - fx * 4, hs.z + nz * 4 - fz * 4, Math.atan2(-(nx * 4 - fx * 4), nz * 4 - fz * 4), 0.3, 4); await h.shot('apart-face2'); }
out.took = (Date.now() - T0) / 1000;
return out;
