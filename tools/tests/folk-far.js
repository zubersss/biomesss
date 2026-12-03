// The village near the start, living its life, seen from further and further off: from the ground 50 m away, then
// from 60, 150 and 300 m up (the people must still read as people, not specks). Also how they stand about: what
// chores and carried things the village's people have after a while.
// node tools/phys.cjs tools/tests/folk-far.js --url "?place=prairie&nogov" --out shots/far.png --w 1204 --h 540
// (?views=ground,60,150,300 picks the pictures; ?steps=40 how long the village lives first)
const F = g.folk; if (!F) return 'no folk';
const sim = g.engine.sim, out = {}, P = new URLSearchParams(location.search);
const only = (P.get('views') || 'ground,60,150,300').split(',');
g.pause(true);
g.engine.parts.figure = false;
async function step(n) {
  for (let i = 0; i < n; i++) {
    F.update({ dt: 1 / 30, player: g.player, cam: g.camera, powers: g.powers, sim, world: g.world });
    await g.engine.simulate(1, g.world);
    if ((i & 3) === 3) await new Promise(r => setTimeout(r, 0));
  }
}
await step(6);
const v = F.villages.find(v => v.on); if (!v) return 'no village awake';
const look = (x, z, tx, tz, pitch, up, dist = 10) => {
  const yaw = Math.atan2(tx - x, -(tz - z));
  h.look(x, z, yaw, pitch, dist);
  if (up) { g.player.y = g.map.solidAt(x, z) + up; g.player.vy = 0; g.player.onGround = false; if ('flying' in g.player) g.player.flying = true; g.camera._fx = undefined; g.camera.update(1 / 30, 0, 0, g.player, innerWidth / innerHeight, (a, b) => g.map.solidAt(a, b)); }
};
// (the player stands well off, so no one stops to stare at them)
look(v.lx + 60, v.lz + 30, v.lx, v.lz, 0.1, 0);
await step(+(P.get('steps') || 40));
const doing = {};
for (const c of F.creatures) if (c.K.person) { const k = c.state + ':' + c.action + '/' + c.chore; doing[k] = (doing[k] || 0) + 1; }
out.doing = doing;
// (from here on the rows stay as they are: each picture shows the same moment)
async function pic(name, x, z, pitch, up, dist) {
  look(x, z, v.lx, v.lz, pitch, up, dist);
  F.fill(g.engine.folk, g.camera);
  g.engine.folk.hold = true;
  await h.run(1); await h.shot(name);
  g.engine.folk.hold = false;
}
if (only.includes('ground')) await pic('ground', v.lx + 40, v.lz + 25, 0.08, 0, 6);
if (only.includes('60')) await pic('up60', v.lx + 70, v.lz + 50, 0.55, 60, 12);
if (only.includes('150')) await pic('up150', v.lx + 150, v.lz + 110, 0.7, 150, 12);
if (only.includes('300')) await pic('up300', v.lx + 260, v.lz + 200, 0.75, 300, 12);
return out;
