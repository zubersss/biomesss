// The Gather, measured: cast through the powers' own logic on the lab's dunes, snowy hill, meadow and pond, held for
// a while, then let go. For each: how much sand, snow and water stands within 10, 25, 50 and 100 m of the middle
// before, at the end of the hold and after it is let go; how much hangs in the air; how high the heap in the middle
// stands; what is left of the flowers, the grass and the crowns; and the guards: nothing made or lost, no towers,
// no numbers that are not numbers.
// Run: node tools/phys.cjs tools/tests/gather.js --url "?place=lab&nogov&look=desert&area=1&ms=9000&site=sand"
// (area: the place on the size slider 0..1; ms: how long it is held; site: sand, snow, meadow, pond, or all;
//  after: steps run after letting go, 240 if not given; shots=1 takes pictures; fast=1: pictures only, no numbers)
// In a real place: --url "?place=desert&nogov&x=1500&z=1420&area=1&ms=9000" (x, z: where; or site=start: 60 m from
// where the player starts; or site=village: on the nearest village that is awake, with its people, animals and
// houses stepped and counted: how many stand within the reach, how far off they are on average, how the houses fare)
const q = new URLSearchParams(location.search), n = g.map.n, cell = g.map.cell, P = g.powers;
const area = +(q.get('area') ?? 1), ms = +(q.get('ms') ?? 9000), after = +(q.get('after') ?? 240), shots = q.get('shots');
const SITES = { sand: [650, 300], snow: [384, 175], meadow: [200, 540], pond: [420, 620] };
const F = g.folk, sim = g.engine.sim;
// (the black hole as the game's own loop hands it to the simulation each frame: main.js)
const holeStep = () => { const o = P.hole, w = g.world.hole; w[0] = o.x; w[1] = o.z; w[2] = o.reach; w[3] = o.pull; w[4] = o.eventR; w[5] = o.y; w[6] = Math.min(1, o.age / 7.5); w[7] = o.deep; };
const folkStep = () => { holeStep(); if (F && q.get('site') === 'village') F.update({ dt: 1 / 30, player: g.player, cam: g.camera, powers: P, sim, world: g.world }); };
if (q.has('x')) SITES.at = [+q.get('x'), +q.get('z')];
if (q.get('site') === 'start') { const [sx, sz] = g.map.meta.start; SITES.start = [sx + 40, sz - 45]; }
if (q.get('site') === 'village') { for (let i = 0; i < 20; i++) { folkStep(); await h.run(1); } const v = F.villages.filter(v => v.on).sort((a, b) => Math.hypot(a.lx - g.player.x, a.lz - g.player.z) - Math.hypot(b.lx - g.player.x, b.lz - g.player.z))[0]; if (!v) return 'no village awake'; SITES.village = [v.lx, v.lz]; }
const which = q.has('x') ? ['at'] : (q.get('site') || 'all') === 'all' ? ['sand', 'snow', 'meadow', 'pond'] : q.get('site').split(',');
// the people, animals and houses within 140 m of (x, z)
const folkNear = (x, z) => { const o = { people: 0, animals: 0, meanDist: 0, within25: 0, states: {}, houses: 0, housesBroken: 0, damage: 0 }; let n = 0;
  for (const c of F.creatures) { const d = Math.hypot(c.x - x, c.z - z); if (d > 140) continue; n++; o.meanDist += d; if (d < 25) o.within25++; if (c.K.person) o.people++; else o.animals++; o.states[c.state] = (o.states[c.state] || 0) + 1; }
  o.meanDist = n ? r1(o.meanDist / n) : 0;
  for (const hs of F.houses) { const d = Math.hypot(hs.x - x, hs.z - z); if (d > 140) continue; o.houses++; o.damage += hs.damage; if (hs.damage > 0.5) o.housesBroken++; }
  o.damage = o.houses ? r3(o.damage / o.houses) : 0; return o; };
g.world.fogs = P.fogs; g.world.fogRise = P.fogRise; g.world.portals = P.portals;
g.world.wind = [0, 0]; g.world.gust = 0;
const RINGS = [10, 25, 50, 100];
const bad = a => { let c = 0; for (let i = 0; i < a.length; i++) if (!Number.isFinite(a[i])) c++; return c; };
const r1 = v => +v.toFixed(1), r3 = v => +v.toFixed(3);
// (fast=1: pictures only, nothing read back)
const look = async (x, z) => { if (q.get('fast')) return { all: {}, top: 0, towers: 0, steep: 0, nan: 0 }; return lookFull(x, z); };
const lookFull = async (x, z) => {
  const H = await h.read('H'), L = await h.read('L'), D = await h.read('D'), A = await h.read('A'), M = await h.read('M'), B = await h.read('B'), Gr = await h.read('Gr'), X = await h.read('X'), E = await h.read('E');
  const o = { sand: [0, 0, 0, 0], snow: [0, 0, 0, 0], water: [0, 0, 0, 0], airSand: 0, airSnow: 0, airLeaves: 0, airWater: 0, flowers: [0, 0, 0, 0], petals: [0, 0, 0, 0], grass: [0, 0, 0, 0], crowns: [0, 0, 0, 0], flat: [0, 0, 0, 0], cells: [0, 0, 0, 0] };
  let top = -1e9, steep = 0, towers = 0, allSand = 0, allSnow = 0, allWater = 0, allAir = [0, 0, 0, 0];
  for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) {
    const k = j * n + i, k4 = k * 4, dx = (i + 0.5) * cell - x, dz = (j + 0.5) * cell - z, d = Math.sqrt(dx * dx + dz * dz);
    allSand += L[k4]; allSnow += L[k4 + 1]; allWater += D[k] + M[k4 + 3]; allAir[0] += A[k4]; allAir[1] += A[k4 + 1]; allAir[2] += A[k4 + 2];
    if (d > 130) continue;
    const hh = H[k], nb = [H[k - 1], H[k + 1], H[k - n], H[k + n]];
    for (const v of nb) steep = Math.max(steep, Math.abs(hh - v));
    if (nb.every(v => hh - v > 1.5)) towers++;
    if (d < 6) top = Math.max(top, hh);
    for (let r = 0; r < 4; r++) if (d < RINGS[r]) {
      o.sand[r] += L[k4]; o.snow[r] += L[k4 + 1]; o.water[r] += D[k]; o.cells[r]++;
      o.flowers[r] += B[k4]; o.petals[r] += B[k4 + 1] * B[k4]; o.grass[r] += Gr[k4]; o.crowns[r] += X[k4 + 1]; o.flat[r] += E[k4 + 2];
    }
    if (d < 100) { o.airSand += A[k4]; o.airSnow += A[k4 + 1]; o.airLeaves += A[k4 + 2]; o.airWater += M[k4 + 3]; }
  }
  const c2 = cell * cell;
  for (const key of ['sand', 'snow', 'water']) o[key] = o[key].map(v => Math.round(v * c2));
  // (what hangs in the air is kept in thousandths of a metre)
  o.airSand = r1(o.airSand * c2 / 1000); o.airSnow = r1(o.airSnow * c2 / 1000); o.airLeaves = r1(o.airLeaves * c2 / 1000); o.airWater = r1(o.airWater * c2);
  for (const key of ['flowers', 'petals', 'grass', 'crowns', 'flat']) o[key] = o[key].map((v, r) => r3(v / o.cells[r]));
  delete o.cells;
  o.top = r1(top); o.steep = r1(steep); o.towers = towers;
  o.nan = bad(H) + bad(L) + bad(D) + bad(A) + bad(M) + bad(B) + bad(Gr);
  o.all = { sand: r1((allSand + allAir[0] / 1000) * c2), snow: r1((allSnow + allAir[1] / 1000) * c2), water: r1(allWater * c2) };
  return o;
};
// a picture taken while the powers stand still (the game's own loop would otherwise run them with no thumb down)
const still = async name => { const u = P.update; P.update = () => P.hint; try { await h.shot(name); } finally { P.update = u; } };
const out = { area, ms, R: null };
g.pause(true);
for (const site of which) {
  const [x, z] = SITES[site];
  if (which.length > 1) { g.engine.sim.reset(); if (g.engine.flowers.clearGrown) g.engine.flowers.clearGrown(); P.reset(); }
  // (the eye stands back to the south-west and a little up, far enough to see the whole reach)
  const back = +(q.get('back') ?? 1);
  h.look(x - 45 * back, z + 60 * back, 0.64, 0.42, 30 * back);
  g.player.x = x - 45 * back; g.player.z = z + 60 * back;
  await h.run(12);
  const res = { before: await look(x, z) };
  if (site === 'village') res.folkBefore = folkNear(x, z);
  const input = { sel: 3, area, cast: { down: true, pressed: true, released: false, heldMs: 0, dx: 0, dy: 0, hasDir: false, mag: 1, peak: 1 } };
  const aim = { x, y: g.map.solidAt(x, z), z };
  let most = 0, shake = 0, form = '';
  for (let t = 0; t <= ms; t += 33.3) {
    input.cast.heldMs = t; P.update(1 / 30, input, g.player, aim, g.camera.yaw, g.map.size); input.cast.pressed = false; folkStep(); await h.run(1);
    most = Math.max(most, g.brushes[6]); shake = Math.max(shake, P.shake); if (P.form) form = P.form;
    if (shots && Math.abs(t - ms / 2) < 17) await still(site + '-1-half');
  }
  out.R = r1(g.brushes[2]); res.brush = { strength: r1(most), last: r3(g.brushes[11]), shake: r3(shake), form, hint: P.hint, hole: P.hole.on, holeReach: P.hole.reach };
  res.held = await look(x, z);
  if (site === 'village') res.folkHeld = folkNear(x, z);
  if (shots) await still(site + '-2-held');
  input.cast.down = false; input.cast.released = true; input.cast.heldMs = ms; P.update(1 / 30, input, g.player, aim, g.camera.yaw, g.map.size); input.cast.released = false;
  const idle = { sel: 3, area, cast: { down: false, pressed: false, released: false, heldMs: 0, dx: 0, dy: 0, hasDir: false } };
  for (let i = 0; i < after; i++) { P.update(1 / 30, idle, g.player, aim, g.camera.yaw, g.map.size); folkStep(); await h.run(1); if (shots && i === 20) await still(site + '-3-letgo'); }
  res.after = await look(x, z);
  if (site === 'village') res.folkAfter = folkNear(x, z);
  if (shots) await still(site + '-4-after');
  // the guards
  const b = res.before, a = res.after, hd = res.held;
  res.guards = {
    sandKept_pct: b.all.sand > 1 ? r3(100 * (a.all.sand - b.all.sand) / b.all.sand) : 0,
    snowKept_pct: b.all.snow > 1 ? r3(100 * (a.all.snow - b.all.snow) / b.all.snow) : 0,
    waterKept_pct: b.all.water > 1 ? r3(100 * (a.all.water - b.all.water) / b.all.water) : 0,
    towers: Math.max(hd.towers, a.towers) - b.towers, steepHeld: hd.steep, steepAfter: a.steep, steepBefore: b.steep, nan: hd.nan + a.nan,
    heapHeld_m: r1(hd.top - b.top), heapAfter_m: r1(a.top - b.top) };
  out[site] = res;
}
return out;
