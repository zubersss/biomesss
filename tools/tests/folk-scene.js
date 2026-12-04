// Pictures of the village near the start living its life and answering the powers (behaviour and drawing together):
// calm; mist over calm people (puzzled); the player seen flying, then a house set alight (its people run and hide, the armed come at the player); the fight; a storm over a herd;
// the burnt village from above.
// node tools/phys.cjs tools/tests/folk-scene.js --url "?place=prairie&nogov" --out shots/folk.png --w 1204 --h 540
const F = g.folk; if (!F) return 'no folk';
const sim = g.engine.sim, out = {}, P = new URLSearchParams(location.search), only = (P.get('views') || 'calm,fire,fight,storm,mist,above').split(',');
g.pause(true);
async function step(n) {
  for (let i = 0; i < n; i++) {
    F.update({ dt: 1 / 30, player: g.player, cam: g.camera, powers: g.powers, sim, world: g.world, leap: { how: '' } });
    await g.engine.simulate(1, g.world);
    if ((i & 3) === 3) await new Promise(r => setTimeout(r, 0));
  }
}
const states = () => { const o = {}; for (const c of F.creatures) { const k = c.state + (c.hidden ? '(hid)' : '') + (c.air ? '(air)' : ''); o[k] = (o[k] || 0) + 1; } return o; };
await step(10);
const v = F.villages.find(v => v.on); if (!v) return 'no village awake';
// stand 45 m off, looking at the village
const look = (x, z, tx, tz, pitch = 0.12, up = 0) => {
  const yaw = Math.atan2(tx - x, -(tz - z));
  h.look(x, z, yaw, pitch, 8);
  if (up) { g.player.y += up; g.player.onGround = false; if ('flying' in g.player) g.player.flying = true; g.camera._fx = undefined; g.camera.update(1 / 30, 0, 0, g.player, innerWidth / innerHeight, (a, b) => g.map.solidAt(a, b)); }
};
const at = (ox, oz) => [v.lx + ox, v.lz + oz];
look(...at(40, 22), v.lx, v.lz);
await step(30);
if (only.includes('calm')) { await h.shot('calm'); out.calm = states(); }
if (only.includes('mist')) {
  // mist over calm villagers: they stop and look about, puzzled (no one is hurt, so no one runs)
  const ppl = F.creatures.filter(c => c.K.person && !c.hidden && c.state === 'calm');
  if (ppl.length) {
    const m = ppl[0];
    g.powers.fogs[0] = m.x; g.powers.fogs[1] = m.z; g.powers.fogs[2] = 14; g.powers.fogs[3] = 1;
    await step(12);
    look(m.x + 14, m.z + 6, m.x, m.z, 0.1);
    await h.shot('mist'); out.mist = { near: ppl.filter(c => Math.hypot(c.x - m.x, c.z - m.z) < 18).length, states: states() };
    g.powers.fogs[3] = 0; g.powers.fogs[2] = 0;
    for (const c of F.creatures) if (c.state === 'confused') { c.state = 'calm'; c.t = 1; c.action = 0; }
    look(...at(40, 22), v.lx, v.lz);
  }
}
const [px, pz] = at(40, 22), hs = v.houses.filter(h => h.style !== 4).sort((a, b) => Math.hypot(a.x - px, a.z - pz) - Math.hypot(b.x - px, b.z - pz))[0];
if (only.includes('fire') || only.includes('fight')) {
  // (first the village sees the player fly: only then is a fire near them the player's to blame; see folk-blame.js)
  if (only.includes('fight')) {
    for (const c of F.creatures) if (c.K.person && !c.hidden) c.yaw = Math.atan2(px - c.x, -(pz - c.z));
    look(px, pz, v.lx, v.lz, 0.12, 7); await step(45); look(px, pz, v.lx, v.lz); g.player.flying = false;
    out.knows = v.knows;
  }
  h.brush(0, { kind: 2, x: hs.x, z: hs.z, r: 8, s: 2500, mode: 1 });
  await step(40);
  h.brush(0, { kind: 0, x: 0, z: 0, s: 0 });
  look(...at(40, 22), v.lx, v.lz);
  if (only.includes('fire')) { await h.shot('fire'); out.fire = { states: states(), shots: F.shots.length, house: [+hs.fire.toFixed(2), +hs.char.toFixed(2)] }; }
  // the player walks in close: the angry come at them
  look(...at(16, 9), v.lx, v.lz);
  await step(50);
  look(...at(16, 9), v.lx, v.lz, 0.05);
  if (only.includes('fight')) { await h.shot('fight'); out.fight = { states: states(), shots: F.shots.length }; }
}
if (only.includes('storm')) {
  const herd = F.herds.find(hd => hd.members.some(c => !c.gone && !c.K.bird));
  if (herd) {
    look(herd.x - 45, herd.z + 10, herd.x, herd.z, 0.1);
    await step(4);
    h.brush(1, { kind: 1, x: herd.x - 25, z: herd.z, r: 40, s: 45, dx: 1, dz: 0 });
    await step(22);
    const live = herd.members.filter(c => !c.gone), mx = live.reduce((a, c) => a + c.x, 0) / live.length, mz = live.reduce((a, c) => a + c.z, 0) / live.length;
    look(mx - 40, mz + 12, mx, mz, 0.05);
    await h.shot('storm'); out.storm = { kind: herd.kind, states: herd.members.map(c => c.state + (c.air ? '(air)' : '')) };
    h.brush(1, { kind: 0, x: 0, z: 0, s: 0 });
  }
}
if (only.includes('above')) { look(v.lx + 60, v.lz + 60, v.lx, v.lz, 0.55, 90); await h.shot('above'); }
out.count = F.count();
return out;
