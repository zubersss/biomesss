// The powers in a street of the city, in the real game (no drawing): what fire, wind and water do to villagers and
// houses they must do to a street's people and its rows of shops. The player stands on the square; each power falls
// well up a street from them, where the people are the streets' cheap crowd, not yet full villagers.
//   fire  on a row of shops 120 m up the High Street: the row burns, the crowd by it wakes and runs;
//   wind  a gale down Cross Street: people knocked off their feet;
//   water poured into the High Street by the quay: people wading or swept wake and make off.
// node tools/phys.cjs tools/tests/city-powers.js --port 8091 --url "?place=prairie&nogov&at=square" --out shots/city-powers.png --w 600 --h 300
// (?only=fire,wind,water picks: on a slow rig run them one at a time; ?warm=30 steps before; ?shot draws the fire at the end)
const F = g.folk, C = F && F.city; if (!C) return 'no city in this place';
const sim = g.engine.sim, out = {}, Q = new URLSearchParams(location.search), only = (Q.get('only') || 'fire,wind,water').split(',');
g.pause(true);
const scale = +(Q.get("scale") || 1), N = n => Math.max(8, Math.round(n * scale));      // (?scale=0.6: shorter, for a slow rig)
const P = C.plan, at = (a, b) => [P.x + a * P.ux + b * P.wx - g.map.world.x0, P.z + a * P.uz + b * P.wz - g.map.world.z0];
async function step(n, each) {
  for (let i = 0; i < n; i++) {
    F.update({ dt: 1 / 30, player: g.player, cam: g.camera, powers: g.powers, sim, world: g.world });
    if (each) each();
    await g.engine.simulate(1, g.world);
    if ((i & 3) === 3) await new Promise(r => setTimeout(r, 0));
  }
}
const by = (x, z, r) => F.creatures.filter(c => c.city && Math.hypot(c.x - x, c.z - z) < r);
const tally = (x, z, r) => { const p = by(x, z, r); return { people: p.length, crowd: p.filter(c => c.crowd).length, awake: p.filter(c => !c.crowd).length, upset: p.filter(c => !c.crowd && c.state !== 'calm').length, down: p.filter(c => c.knocked > 0.05 || c.air).length }; };
await step(+(Q.get("warm") || 30));
out.city = F.count().city; out.houses = F.houses.length; out.answers = sim.folkGot;
if (only.includes('fire')) {
  const [x, z] = at(-120, -10), row = F.houses.filter(h => h.long).sort((p, q) => Math.hypot(p.x - x, p.z - z) - Math.hypot(q.x - x, q.z - z))[0];
  const o = { before: tally(row.x, row.z, 30), row: [+row.w.toFixed(1), +row.d.toFixed(1)] };
  h.brush(0, { kind: 2, x: row.x, z: row.z, r: 9, s: 2500, mode: 1 });
  let woke = 0, upset = 0, fire = 0;
  await step(N(75), () => { const t = tally(row.x, row.z, 30); woke = Math.max(woke, t.awake); upset = Math.max(upset, t.upset); fire = Math.max(fire, row.fire); });
  h.brush(0, { kind: 0, x: 0, z: 0, s: 0 });
  o.rowFire = +fire.toFixed(2); o.rowBurnt = +row.burnt.toFixed(3); o.wokeMost = woke; o.upsetMost = upset; o.after = tally(row.x, row.z, 30);
  o.housesAlight = F.houses.filter(hh => hh.fire > 0.05).length;
  out.fire = o;
  if (Q.has('shot')) { g.engine.parts.figure = false; h.look(...at(-78, 3), Math.atan2(row.x - at(-78, 3)[0], -(row.z - at(-78, 3)[1])), 0.08, 6); F.fill(g.engine.folk, g.camera); await h.shot('fire'); }
}
if (only.includes('wind')) {
  const [x, z] = at(0, 100);
  const o = { before: tally(x, z, 28) };
  h.brush(1, { kind: 1, x, z, r: 32, s: 42, dx: P.wx, dz: P.wz });
  let down = 0, woke = 0;
  await step(N(40), () => { const t = tally(x, z, 40); down = Math.max(down, t.down); woke = Math.max(woke, t.awake); });
  h.brush(1, { kind: 0, x: 0, z: 0, s: 0 });
  o.downMost = down; o.wokeMost = woke; out.wind = o;
}
if (only.includes('water')) {
  const [x, z] = at(120, 0);
  const o = { before: tally(x, z, 25) };
  h.brush(2, { kind: 3, x, z, r: 12, s: 6 });
  let woke = 0, upset = 0, deep = 0;
  await step(N(90), () => { const t = tally(x, z, 30); woke = Math.max(woke, t.awake); upset = Math.max(upset, t.upset); for (const c of by(x, z, 30)) { const a = F._answer(c, sim); if (a >= 0) deep = Math.max(deep, sim.folkData[a + 1]); } });
  h.brush(2, { kind: 0, x: 0, z: 0, s: 0 });
  o.wokeMost = woke; o.upsetMost = upset; o.deepestAtSomeone = +deep.toFixed(2); out.water = o;
}
out.cityAfter = F.count().city;
return out;
