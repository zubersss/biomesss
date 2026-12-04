// Whom the folk blame, in a village, drawn: a house set alight with the player standing by in plain view, before
// anyone knows what they are (people run and hide, nobody turns on the player); the player flies up before their eyes
// (they stop and stare: now they know, and the game says so); another house set alight (now the armed come at them).
// node tools/phys.cjs tools/tests/folk-blame.js --url "?place=prairie&nogov" --out shots/blame.png --w 1204 --h 540
const F = g.folk; if (!F) return 'no folk';
const sim = g.engine.sim, out = { news: [] };
g.pause(true);
async function step(n) {
  for (let i = 0; i < n; i++) {
    F.update({ dt: 1 / 30, player: g.player, cam: g.camera, powers: g.powers, sim, world: g.world, leap: { how: '' } });
    for (const t of F.news) out.news.push(t);
    await g.engine.simulate(1, g.world);
    if ((i & 3) === 3) await new Promise(r => setTimeout(r, 0));
  }
}
const states = () => { const o = {}; for (const c of F.creatures) { if (!c.K.person) continue; const k = c.state + (c.hidden ? '(hid)' : ''); o[k] = (o[k] || 0) + 1; } return o; };
await step(10);
const v = F.villages.find(v => v.on); if (!v) return 'no village awake';
const look = (x, z, tx, tz, pitch = 0.12, up = 0) => {
  h.look(x, z, Math.atan2(tx - x, -(tz - z)), pitch, 8);
  if (up) { g.player.y += up; g.player.onGround = false; g.player.flying = true; g.camera._fx = undefined; g.camera.update(1 / 30, 0, 0, g.player, innerWidth / innerHeight, (a, b) => g.map.solidAt(a, b)); }
};
const [px, pz] = [v.lx + 38, v.lz + 20];
look(px, pz, v.lx, v.lz);
await step(25);
// (everyone turned toward the player, as a stranger walking up: they are in each other's view)
for (const c of F.creatures) if (c.K.person && !c.hidden) c.yaw = Math.atan2(px - c.x, -(pz - c.z));
const houses = v.houses.filter(h => h.style !== 4).sort((a, b) => Math.hypot(a.x - px, a.z - pz) - Math.hypot(b.x - px, b.z - pz));
// 1. fire on the nearest house, before anyone knows
h.brush(0, { kind: 2, x: houses[0].x, z: houses[0].z, r: 7, s: 2500, mode: 1 });
await step(35);
h.brush(0, { kind: 0, x: 0, z: 0, s: 0 });
await step(10);
look(px, pz, v.lx, v.lz);
out.unknown = { states: states(), angry: Math.round(v.angry), knows: v.knows, shots: F.shots.length, news: out.news.slice() };
await h.shot('unknown');
// 2. some time later (the fright over: the half minute it lasts is cut short here), the player flies up before their
// eyes (those come out of hiding see it; the rest are told)
v.fear = 0;
for (const c of F.creatures) if (c.K.person && !c.gone && c.state !== 'down') { c.hidden = false; c.inside = null; c.hid = false; c.state = 'calm'; c.t = 3; c.yaw = Math.atan2(px - c.x, -(pz - c.z)); }
look(px, pz, v.lx, v.lz, 0.18, 7);
await step(60);
out.flew = { states: states(), knows: v.knows, know: F.count().know, news: out.news.slice() };
await h.shot('flew');
// 3. down again; fire on the next house: now it is theirs to blame
look(px - 14, pz - 8, v.lx, v.lz);
g.player.flying = false;
await step(10);
h.brush(0, { kind: 2, x: houses[1].x, z: houses[1].z, r: 7, s: 2500, mode: 1 });
await step(35);
h.brush(0, { kind: 0, x: 0, z: 0, s: 0 });
await step(30);
look(px - 14, pz - 8, v.lx, v.lz, 0.05);
out.known = { states: states(), angry: Math.round(v.angry), shots: F.shots.length, news: out.news.slice() };
await h.shot('known');
return out;
