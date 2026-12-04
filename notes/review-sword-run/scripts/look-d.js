// look-d: the real Sword in a village: a realm-I One Line tap through a house and its folk; a Crescent tap among trees
const T0 = Date.now(), left = () => 840000 - (Date.now() - T0);
const t = g.touch, s = g.powers.sword, p = g.player, out = {}, map = g.map, E = g.engine, F = g.folk;
if (!F) return 'no folk';
await h.show(3);
const v = F.villages.find(v => v.on); if (!v) return 'no village awake';
const houses = v.houses.filter(q => q.style !== 4 && !q.cut && q.damage < 0.3);
const hs = houses[0]; out.house = { x: hs.x, z: hs.z, rad: hs.rad };
const people = F.creatures.filter(c => c.K.person && !c.gone && !c.hidden && c.village === v).sort((a, b) => Math.hypot(a.x - hs.x, a.z - hs.z) - Math.hypot(b.x - hs.x, b.z - hs.z));
// a person put just beside the house, on the line
const yaw = 0.6, fx = Math.sin(yaw), fz = -Math.cos(yaw), nx = -fz, nz = fx;
const px = hs.x - fx * (hs.rad + 3), pz = hs.z - fz * (hs.rad + 3);
if (people[0]) { const c = people[0]; c.x = px + fx * 2; c.z = pz + fz * 2; c.y = map.solidAt(c.x, c.z); c.state = 'calm'; c.vx = c.vz = 0; c.gx = c.x; c.gz = c.z; c.t = 9; }
h.look(px, pz, yaw, 0.25, 6); await h.show(2);
t.setSword(true); t.setRealm(1); t.setAbility(0);
const pad = t.buttons.find(b => b.kind === 'pad');
let c0 = s.count, now = performance.now(); t._castBegin(now, pad.cx, pad.cy); await h.show(1); t._castEnd(now + 60);
for (let k = 0; k < 12 && s.count === c0; k++) await h.show(1);
await h.show(3);
out.cut = { count: s.count, houseCut: !!hs.cut, halves: F._cut ? F._cut.halves.filter(q => q.on).length : -1, houseHalves: F._cut ? F._cut.houseHalves.filter(q => q.on).length : -1 };
// views: from the side of the line, 12 m off, and from behind
h.look(hs.x + nx * (hs.rad + 10) - fx * 3, hs.z + nz * (hs.rad + 10) - fz * 3, Math.atan2(-nx, nz) - 0.25, 0.3, 6); p.yaw = 0; await h.shot('house-side');
await h.show(20);
h.look(hs.x + nx * (hs.rad + 10) - fx * 3, hs.z + nz * (hs.rad + 10) - fz * 3, Math.atan2(-nx, nz) - 0.25, 0.3, 6); await h.shot('house-side-1s');
out.cut1 = { halves: F._cut ? F._cut.halves.filter(q => q.on).length : -1, houseHalves: F._cut ? F._cut.houseHalves.filter(q => q.on).length : -1 };
// trees: a Crescent tap (radius 8 m at 1.1 m) beside the tree with the most neighbours near the start
if (left() > 250000) {
  const P = E.plants, D = P._data, ki = P.kinds.findIndex(k => k.reach > 1000);
  if (ki >= 0) {
    const K = P.kinds[ki]; const all = [];
    for (let c = 0; c < K.chunks.length / 4; c++) { const a = K.chunks[c * 4], e = a + K.chunks[c * 4 + 1]; for (let i = a; i < e; i++) if (D[i * 4 + 2] > 0 && map.inside(D[i * 4], D[i * 4 + 1], 80) && Math.hypot(D[i * 4] - p.x, D[i * 4 + 1] - p.z) < 500) all.push(i); }
    let best = -1, bd = -1;
    for (let q = 0; q < all.length; q += Math.max(1, all.length >> 8)) { const i = all[q]; let n = 0; for (const j of all) if (Math.hypot(D[j * 4] - D[i * 4], D[j * 4 + 1] - D[i * 4 + 1]) < 10) n++; if (n > bd) { bd = n; best = i; } }
    const tx = D[best * 4], tz = D[best * 4 + 1]; out.tree = { tx, tz, near: bd };
    h.look(tx + 3, tz + 3, Math.atan2(-3, 3), 0.2, 7); await h.show(2);
    t.setAbility(1);
    c0 = P.cutStats ? P.cutStats.hits : 0; now = performance.now(); t._castBegin(now, pad.cx, pad.cy); await h.show(1); t._castEnd(now + 60);
    await h.show(4);
    out.treeHits = P.cutStats ? P.cutStats.hits - c0 : -1;
    h.look(tx + 14, tz + 10, Math.atan2(-14, 10), 0.15, 6); await h.shot('trees-0s');
    await h.show(25);
    h.look(tx + 14, tz + 10, Math.atan2(-14, 10), 0.15, 6); await h.shot('trees-1s');
  }
}
out.took = (Date.now() - T0) / 1000;
return out;
