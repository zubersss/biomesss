// The people, animals and villages, without drawing them: that a village stands near the start, that the
// simulation's answers reach them, and that they answer the powers: fire on a house (it burns; its people flee or
// hide; the armed come at the player and shoot), mist (they are puzzled), a storm over a herd (knocked down, thrown).
// node tools/phys.cjs tools/tests/folk-act.js --url "?place=prairie&nogov" --out shots/folk-act.png --w 600 --h 300
const F = g.folk; if (!F) return 'no folk';
const sim = g.engine.sim, out = {};
g.pause(true);
let hits = [];
async function step(n) {
  for (let i = 0; i < n; i++) {
    F.update({ dt: 1 / 30, player: g.player, cam: g.camera, powers: g.powers, sim, world: g.world });
    for (const x of F.hits) hits.push(x.what);
    await g.engine.simulate(1, g.world);
    if ((i & 3) === 3) await new Promise(r => setTimeout(r, 0));
  }
}
const states = () => { const o = {}; for (const c of F.creatures) { const k = (c.K.person ? 'p:' : 'a:') + c.state + (c.hidden ? '(hid)' : '') + (c.air ? '(air)' : ''); o[k] = (o[k] || 0) + 1; } return o; };
await step(20);
const v = F.villages.find(v => v.on);
out.villages = F.villages.length; out.awake = F.villages.filter(v => v.on).map(v => [v.id, Math.round(v.lx), Math.round(v.lz), v.houses.length, v.people.length]);
out.start = g.map.meta.start;
out.count0 = F.count();
out.answers = sim.folkGot;
// (the numbers the simulation answers per creature, FOLK_OUT x 4: its answers over its points, FOLK_POINTS)
const stride = sim.folkData.length / (sim.folkPoints.length / 4 - 1);
const c0 = F.creatures[0]; if (c0) { const o = c0.slot * stride; out.sample = { kind: c0.kind, solidSim: +sim.folkData[o].toFixed(2), solidMap: +g.map.solidAt(c0.x, c0.z).toFixed(2), temp: +sim.folkData[o + 4].toFixed(1), g: +sim.folkData[o + 8].toFixed(2) }; }
if (!v || new URLSearchParams(location.search).has('quick')) return out;
// the player stands 35 m off the village; fire on its biggest house
const hs = v.houses.filter(h => h.style !== 4).sort((a, b) => b.w * b.d - a.w * a.d)[0];
g.player.place(v.lx + 35, g.map.solidAt(v.lx + 35, v.lz), v.lz, 0);
h.brush(0, { kind: 2, x: hs.x, z: hs.z, r: 9, s: 2500, mode: 1 });
await step(60);
h.brush(0, { kind: 0, x: 0, z: 0, s: 0 });
out.afterFire = { house: { fire: +hs.fire.toFixed(2), char: +hs.char.toFixed(2), damage: +hs.damage.toFixed(2), burnt: +hs.burnt.toFixed(2) }, states: states(), shots: F.shots.length, angry: Math.round(v.angry) };
await step(90);
out.later = { house: { fire: +hs.fire.toFixed(2), char: +hs.char.toFixed(2), damage: +hs.damage.toFixed(2), burnt: +hs.burnt.toFixed(2) }, states: states(), shots: F.shots.length, hits: hits.length, what: [...new Set(hits)] };
// mist over a few villagers who are about
const calm = F.creatures.filter(c => c.state === 'calm' && !c.hidden && c.K.person);
if (calm.length) {
  const m = calm[0]; g.powers.fogs[0] = m.x; g.powers.fogs[1] = m.z; g.powers.fogs[2] = 15; g.powers.fogs[3] = 1;
  await step(15);
  out.mist = { near: calm.filter(c => Math.hypot(c.x - m.x, c.z - m.z) < 20).length, puzzled: F.creatures.filter(c => c.state === 'confused').length };
  g.powers.fogs[3] = 0;
}
// a storm over a herd
const herd = F.herds.find(hd => hd.members.some(c => !c.gone && !c.K.bird));
if (herd) {
  h.brush(1, { kind: 1, x: herd.x - 20, z: herd.z, r: 45, s: 45, dx: 1, dz: 0 });
  await step(30);
  out.storm = { kind: herd.kind, members: herd.members.filter(c => !c.gone).map(c => c.state + (c.air ? '(air)' : '')) };
  h.brush(1, { kind: 0, x: 0, z: 0, s: 0 });
}
out.count1 = F.count();
return out;
