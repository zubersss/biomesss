// What the folk cost the page a frame, in the real game, by part: their step (folk.update), handing their rows to the
// drawing (folk.fill) and the drawing's own preparing of them (poses, shadows, what is in view: engine.folk.prepare).
// These are the three places the page's time goes for people and houses; the game's loop is paused and each is
// timed here over 30 frames (?frames=), the simulation stepping between as in play.
//   ?where=here     where the game opened (with &at=square: the city awake round the player)
//   ?where=village  30 m from the home village
//   ?where=open     the open prairie: the spot of the window furthest from every village (none awake)
// node tools/phys.cjs tools/tests/folk-page-cost.js --port 8091 --url "?place=prairie&nogov&at=square" --w 600 --h 300
// (the rig's processor is not the phone's: read the three places against each other)
const F = g.folk; if (!F) return 'no folk';
const sim = g.engine.sim, Q = new URLSearchParams(location.search), where = Q.get('where') || 'here', out = { where };
g.pause(true);
const ctx = () => ({ dt: 1 / 30, player: g.player, cam: g.camera, powers: g.powers, sim, world: g.world });
async function step(n) { for (let i = 0; i < n; i++) { F.update(ctx()); await g.engine.simulate(1, g.world); if ((i & 3) === 3) await new Promise(r => setTimeout(r, 0)); } }
const ox = g.map.world ? g.map.world.x0 : 0, oz = g.map.world ? g.map.world.z0 : 0;
if (where === 'village') { const v = F.villages[0]; h.look(v.x - ox + 30, v.z - oz + 10, -1.2, 0.15, 8); }
if (where === 'open') {
  let best = null, bd = 0;
  for (let x = 500; x < g.map.size - 500; x += 100) for (let z = 500; z < g.map.size - 500; z += 100) {
    let d = 1e9; for (const v of F.villages) d = Math.min(d, Math.hypot(v.x - ox - x, v.z - oz - z));
    if (d > bd && g.map.layers[(Math.floor(z / 3) * g.map.n + Math.floor(x / 3)) * 4 + 3] <= 0) { bd = d; best = [x, z]; }
  }
  out.nearestVillage = Math.round(bd); h.look(best[0], best[1], 0.5, 0.15, 8);
}
await step(+(Q.get('steps') || 75));
// (one frame drawn, so that the drawing has this view's planes to cull by)
await h.show(1);
out.frame = { draws: g.engine.counts.draws, tris: g.engine.counts.tris };
let tU = 0, tF = 0, tP = 0; const N = +(Q.get("frames") || 30);
for (let i = 0; i < N; i++) {
  const t0 = performance.now(); F.update(ctx());
  const t1 = performance.now(); F.fill(g.engine.folk, g.camera);
  const t2 = performance.now(); g.engine.folk.prepare(g.scene.camera, g.engine.renderH);
  const t3 = performance.now();
  tU += t1 - t0; tF += t2 - t1; tP += t3 - t2;
  await g.engine.simulate(1, g.world);
  if ((i & 3) === 3) await new Promise(r => setTimeout(r, 0));
}
const n = F.count(), d = g.engine.folk;
out.ms = { update: +(tU / N).toFixed(3), fill: +(tF / N).toFixed(3), prepare: +(tP / N).toFixed(3), all: +((tU + tF + tP) / N).toFixed(3) };
out.people = n.people; out.animals = n.animals; out.houses = n.houses; out.villagesAwake = n.villages; if (n.city) out.city = n.city;
out.drawn = { people: d._fam[0], fine: d._nFine, posed: d.posedNow, housesInView: d._nHouses, shadows: d._nShadows, farHouses: d.nFar, groundRows: d.nGround, smoke: d.nSmoke };
return out;
