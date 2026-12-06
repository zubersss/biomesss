// The city, looked at: from the bluff above it (where ?at=city opens the game), from 150 m up at 2.5 km (it must read
// as a town from the air, to be found), from 300 m up over its edge, on its square and in its streets at eye height,
// and at dusk. With each picture: what the frame drew (draw calls, triangles), how many people are fully awake and
// how many are the streets' crowd, and how many of the people in view were drawn fine and coarse.
// node tools/phys.cjs tools/tests/city-view.js --port 8091 --url "?place=prairie&nogov&at=city" --out shots/city.png --w 1204 --h 540
// (?views=bluff,far,up300,square,street,dusk picks the pictures; ?steps=90 how long the streets live before each
// near picture; with &at=square the near pictures need no window move and come sooner)
const F = g.folk; if (!F) return 'no folk';
const C = F.city; if (!C) return 'no city in this place';
const sim = g.engine.sim, out = {}, Q = new URLSearchParams(location.search);
const only = (Q.get('views') || 'bluff,far,up300,square,street,dusk').split(','), steps = +(Q.get('steps') || 90);
g.pause(true);
g.engine.parts.figure = false;
const W = g.map.world, P = C.plan;
// (the plan is in world m; the game in the window's)
const wx = x => x - g.map.world.x0, wz = z => z - g.map.world.z0;
const at = (a, b) => [wx(P.x + a * P.ux + b * P.wx), wz(P.z + a * P.uz + b * P.wz)];
async function step(n) {
  for (let i = 0; i < n; i++) {
    F.update({ dt: 1 / 30, player: g.player, cam: g.camera, powers: g.powers, sim, world: g.world });
    await g.engine.simulate(1, g.world);
    if ((i & 3) === 3) await new Promise(r => setTimeout(r, 0));
  }
}
const look = (x, z, tx, tz, pitch, up, dist = 10) => {
  const yaw = Math.atan2(tx - x, -(tz - z));
  h.look(x, z, yaw, pitch, dist);
  if (up) { g.player.y = g.map.solidAt(x, z) + up; g.player.vy = 0; g.player.onGround = false; if ('flying' in g.player) g.player.flying = true; g.camera._fx = undefined; g.camera.update(1 / 30, 0, 0, g.player, innerWidth / innerHeight, (a, b) => g.map.solidAt(a, b)); }
  else if ('flying' in g.player) g.player.flying = false;
};
// the window follows the player as in play (the game's own loop is paused here): wait for it to settle on them
async function settle(a, b) {
  const st = g.stream, t0 = performance.now(); if (!st) return;
  for (;;) {
    g.player.x = P.x + a * P.ux + b * P.wx - g.map.world.x0; g.player.z = P.z + a * P.uz + b * P.wz - g.map.world.z0;
    const w = st.wanted(g.player.x, g.player.z);
    if ((w[0] === st.x0 && w[1] === st.z0) || performance.now() - t0 > 240000) break;
    g.follow(); await new Promise(r => setTimeout(r, 30));
  }
}
async function pic(name, x, z, tx, tz, pitch, up, dist, live) {
  look(x, z, tx, tz, pitch, up, dist);
  if (live) await step(live);
  F.fill(g.engine.folk, g.camera);
  g.engine.folk.hold = true;
  await h.run(1); await h.shot(name);
  g.engine.folk.hold = false;
  const c = g.engine.counts || {}, n = F.count(), d = g.engine.folk;
  out[name] = { draws: c.draws, tris: c.tris, people: n.people, city: n.city, fine: d._nFine, coarse: d._fam[0] - d._nFine, posed: d.posedNow, houses: d._nHouses, far: d.nFar, ground: d.nGround, smoke: d.nSmoke };
}
let sq = [wx(P.x), wz(P.z)];
if (only.includes('bluff')) { const b = [wx(P.bluff[0]), wz(P.bluff[1])]; await step(4); await pic('bluff', b[0], b[1], sq[0], sq[1], 0.12, 0, 8); }
if (only.includes('dusk')) { const b = [wx(P.bluff[0]), wz(P.bluff[1])]; g.setSun(0.07); await step(2); await pic('dusk', b[0], b[1], sq[0], sq[1], 0.12, 0, 8); g.setSun(Math.asin(g.scene.sky.base.sunDir[1])); }
if (only.includes('far')) {
  // 2.5 km off toward the start, 150 m up
  const dx = P.site.road[0][0] - P.x, dz = P.site.road[0][1] - P.z, l = Math.hypot(dx, dz), x = sq[0] + dx / l * 2500, z = sq[1] + dz / l * 2500;
  await step(2); await pic('far', x, z, sq[0], sq[1], 0.1, 150, 10);
}
// the near pictures: the window is brought over the city first, as the player's walk there would
const near = ['up300', 'up120', 'square', 'street', 'lane', 'quay', 'night'].filter(k => only.includes(k));
if (near.length) {
  await settle(0, 0); sq = [wx(P.x), wz(P.z)];
  look(...at(-24, 0), ...sq, 0.1, 0, 6);
  await step(steps);
  out.awake = F.villages.filter(v => v.quarter !== undefined && v.on).length;
  if (only.includes('up300')) await pic('up300', ...at(-430, -120), ...sq, 0.62, 300, 12, 6);
  if (only.includes('up120')) await pic('up120', ...at(-210, 60), ...sq, 0.5, 120, 12, 6);
  // (from the square's south-east corner, between the stalls, toward the hall and its tower)
  if (only.includes('square')) await pic('square', ...at(24, 3), ...at(-38, -24), 0.05, 0, 5, 30);
  if (only.includes('street')) await pic('street', ...at(-150, 2), ...at(0, 0), 0.05, 0, 5, 30);
  if (only.includes('lane')) await pic('lane', ...at(-100, -46), ...at(60, -46), 0.07, 0, 5, 30);
  if (only.includes('quay')) await pic('quay', ...at(150, 30), ...at(215, -30), 0.07, 0, 5, 30);
  if (only.includes('night')) { g.setSun(0.035); await pic('night', ...at(-30, 4), ...at(40, -4), 0.06, 0, 5, 6); g.setSun(Math.asin(g.scene.sky.base.sunDir[1])); }
}
out.window = [g.map.world.x0, g.map.world.z0];
return out;
