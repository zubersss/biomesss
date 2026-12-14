// The city's street life without the browser: the real land round the city and the real plan, the folk's own code,
// and a stand-in for the simulation that answers "nothing is happening" everywhere except where this test lights a
// fire or sends a wind. Checks that
//   - the city wakes with the player on its square: every quarter awake, its houses within the pool, the streets'
//     crowd up to its number, the fully awake within theirs;
//   - the crowd walks on the streets: nobody inside a house, nobody far from a street or path;
//   - a fire in a street wakes the crowd it touches to full people who run from it, and its houses catch;
//     a wind strong enough to knock people down wakes them too (what befalls a village befalls a street);
//   - the valve: told the page is over its budget the crowd steps down the ladder, and back up when it is under;
//   - walking away puts the city to sleep and frees every slot;
// and prints what a frame of it costs the page (ms per folk.update), beside the same with the player out on the
// open prairie (a city out of sight must cost nothing).
// Usage: node tools/tests/city-life.mjs
let seed = 12345; Math.random = () => { seed = (seed + 0x6D2B79F5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const prairie = await import('../../src/world/places/prairie.js');
const { FOLK_POINTS, FOLK_OUT } = await import('../../src/gpu/wgsl/sim.js');      // (numbers the simulation answers per creature: FOLK_OUT x 4)
const { buildView } = await import('../../src/world/build.js');
const { GameMap } = await import('../../src/world/map.js');
const { packWorld } = await import('../../src/world/stream.js');
const { WORLD } = await import('../../src/world/region.js');
const { Folk, MAX_HOUSES, MAX_CREATURES } = await import('../../src/game/folk.js');
const { Powers } = await import('../../src/game/powers.js');
const { cityStart } = await import('../../src/game/city.js');

let bad = 0;
const check = (ok, what) => { if (!ok) { bad++; console.log('FAIL: ' + what); } };
const far = cityStart('prairie', 'square');
const fine = buildView(prairie, { x0: far.corner[0], z0: far.corner[1], n: 1024, cell: 3, size: 3072 }, 7, 64, false);
const coarse = buildView(prairie, { x0: 0, z0: 0, n: 1024, cell: WORLD / 1024, size: WORLD }, 7, 0, true);
const map = new GameMap({ meta: prairie.meta, ...fine });
map.world = { size: prairie.meta.world, x0: far.corner[0], z0: far.corner[1], coarse: packWorld(coarse) };
far.start = [prairie.meta.start[0] + (prairie.meta.home ? prairie.meta.home[0] : 9216), prairie.meta.start[1] + (prairie.meta.home ? prairie.meta.home[1] : 9216)];
far.home = null;
const F = new Folk(map, far), C = F.city, P = C.plan;
check(!!C, 'the prairie has a city');
const brushes = new Float32Array(96), Pw = new Powers(brushes); Pw.setMap(map);
// ---- the villages of the world with the city's round kept clear, against the world without a city: which differ
{
  const { planWorld } = await import('../../src/game/villages.js');
  const keep = [{ x: far.start[0], z: far.start[1], r: 380 }];
  const without = planWorld(map.world, 'prairie', 7, keep), withCity = planWorld(map.world, 'prairie', 7, keep.concat([{ x: P.x, z: P.z, r: 900 }]));
  const same = (a, b) => a && b && a.x === b.x && a.z === b.z && a.size === b.size && a.plan === b.plan;
  const was = new Map(without.map(v => [v.id, v])), is = new Map(withCity.map(v => [v.id, v]));
  const gone = without.filter(v => !same(v, is.get(v.id))), come = withCity.filter(v => !same(v, was.get(v.id)));
  const dC = v => Math.hypot(v.x - P.x, v.z - P.z), dS = v => Math.hypot(v.x - far.start[0], v.z - far.start[1]);
  console.log(`villages of the world: ${without.length} without a city, ${withCity.length} with it; gone or moved: ${gone.map(v => v.id + ' (' + Math.round(dC(v)) + ' m from the square)').join(', ') || 'none'}; new: ${come.map(v => v.id + ' (' + Math.round(dC(v)) + ' m)').join(', ') || 'none'}`);
  check(gone.every(v => dC(v) < 900) && come.every(v => dC(v) < 2400), 'only villages in the city\'s round go, and what comes instead is near it');
  check(gone.concat(come).every(v => dS(v) > 2500), 'no village within 2.5 km of the start changes');
}
// the simulation's stand-in: every asked spot answered calm (its ground, no water, fire, wind or pull, gravity 1),
// except what `trouble` adds
const sim = { resetGen: 0, folkGot: -1, folkSeq: 0, folkData: new Float32Array(FOLK_POINTS * FOLK_OUT * 4), folkPoints: new Float32Array((FOLK_POINTS + 1) * 4), folkN: 0, addFuel() {} };
let trouble = null;
const answer = () => {
  const p = sim.folkPoints, d = sim.folkData;
  for (let s = 0; s < sim.folkN; s++) {
    const x = p[(s + 1) * 4], z = p[(s + 1) * 4 + 1], a = s * FOLK_OUT * 4;
    d.fill(0, a, a + 20); d[a] = map.solidAt(x, z); d[a + 4] = 15; d[a + 8] = 1;
    if (trouble) trouble(x, z, d, a);
  }
  sim.folkSeq++; sim.folkGot = sim.folkSeq;
};
const wx = x => x - map.world.x0, wz = z => z - map.world.z0;
const at = (a, b) => [wx(P.x + a * P.ux + b * P.wx), wz(P.z + a * P.uz + b * P.wz)];
const player = { x: wx(far.x), y: 0, z: wz(far.z), vx: 0, vy: 0, vz: 0, flying: false, yaw: far.yaw };
const put = (x, z) => { player.x = x; player.z = z; player.y = map.solidAt(x, z); };
put(player.x, player.z);
const ctx = { dt: 1 / 30, player, cam: { x: player.x, y: player.y + 3, z: player.z + 6 }, powers: Pw, sim, world: { sky: { rainCall: 0 } }, leap: { how: '', x: 0, y: 0, z: 0 } };
const input = { sel: 0, area: 0.5, cast: { down: false, pressed: false, released: false, heldMs: 0, dx: 0, dy: 0, hasDir: false, mag: 1, peak: 1 } };
const aim = { x: player.x, y: player.y, z: player.z, hit: true };
const frame = () => { ctx.cam.x = player.x; ctx.cam.y = player.y + 3; ctx.cam.z = player.z + 6; Pw.update(1 / 30, input, player, aim, 0, map.size); F.update(ctx); answer(); };
const run = n => { for (let i = 0; i < n; i++) frame(); };
const time = n => { const t0 = performance.now(); run(n); return (performance.now() - t0) / n; };
C.valve = false;                                       // (the valve's own clock is tried by hand below; the timing of this machine is not the phone's)

// ---- the city wakes
run(450);
const n0 = F.count();
const quarters = F.villages.filter(v => v.quarter !== undefined);
console.log(`on the square after 15 s: ${quarters.filter(v => v.on).length} of ${quarters.length} quarters awake, ${F.houses.length} houses, ${n0.people} people (${n0.city.awake} fully awake, ${n0.city.crowd} the streets' crowd), ${n0.animals} animals`);
check(C.on && quarters.every(v => v.on), 'every quarter is awake with the player on the square');
check(F.houses.length <= MAX_HOUSES && F.houses.length >= 110, 'the houses awake fit their pool (' + F.houses.length + ' of ' + MAX_HOUSES + ')');
check(n0.city.crowd >= 100 && n0.city.crowd <= 136, 'the crowd is up to its number (' + n0.city.crowd + ')');
check(n0.city.awake <= 64 + 40, 'the fully awake are within theirs (' + n0.city.awake + ')');
check(F.creatures.length <= MAX_CREATURES - 20, 'slots are left for herds, shots and what the player calls up (' + F.creatures.length + ' of ' + MAX_CREATURES + ' in use)');

// ---- on the streets, not in walls
const offStreet = () => {
  let inHouse = 0, astray = 0, worst = 0;
  for (const c of F.creatures) {
    if (!c.city) continue;
    for (const h of F.houses) {
      if (h.style === 4) continue;
      const cs = Math.cos(h.yaw), sn = Math.sin(h.yaw), dx = c.x - h.x, dz = c.z - h.z, u = Math.abs(dx * cs + dz * sn), v = Math.abs(-dx * sn + dz * cs);
      if (u < h.w / 2 - 0.3 && v < h.d / 2 - 0.3) { inHouse++; break; }
    }
    if (!c.crowd) continue;
    let best = 1e9;
    for (const e of P.edges) { const ax = C.nx[e.i], az = C.nz[e.i], t = Math.max(0, Math.min(e.len, (c.x - ax) * e.dx + (c.z - az) * e.dz)), d = Math.hypot(c.x - ax - e.dx * t, c.z - az - e.dz * t) - e.w / 2; if (d < best) best = d; }
    if (best > 3) astray++; if (best > worst) worst = best;
  }
  return { inHouse, astray, worst };
};
run(300);
const os = offStreet();
console.log(`after 10 s more: ${os.inHouse} city people inside a house's walls, ${os.astray} of the crowd more than 3 m off a street (the furthest ${os.worst.toFixed(1)} m)`);
check(os.inHouse === 0, 'nobody is inside a house'); check(os.astray === 0, 'the crowd keeps to the streets');
const moving = F.creatures.filter(c => c.crowd && c.speed > 0.3).length, crowdN = F.creatures.filter(c => c.crowd).length;
console.log(`of the crowd ${moving} of ${crowdN} are walking, the rest stand about`);
check(moving > crowdN * 0.5, 'most of the crowd is walking');

// ---- what it costs the page
const msCity = time(900);
console.log(`a frame of the folk with the city awake: ${msCity.toFixed(3)} ms (this machine; ${F.count().people} people, ${F.houses.length} houses)`);

// ---- a fire in the High Street, 60 m up it from the square (beyond where the crowd wakes for the player's nearness)
const [fx, fz] = at(-95, 0), near = (c, r) => Math.hypot(c.x - fx, c.z - fz) < r;
const crowdBy = F.creatures.filter(c => c.crowd && near(c, 14)).length;
const housesBy = F.houses.filter(h => Math.hypot(h.x - fx, h.z - fz) < 16).length;
trouble = (x, z, d, a) => { if (Math.hypot(x - fx, z - fz) < 16) { d[a + 3] = 0.8; d[a + 4] = 240; d[a + 19] = 1; } };
let woke = 0, fled = 0, peak = 0;
for (let i = 0; i < 150; i++) {
  frame();
  const by = F.creatures.filter(c => c.city && near(c, 30));
  woke = Math.max(woke, by.filter(c => !c.crowd).length); fled = Math.max(fled, by.filter(c => !c.crowd && c.state !== 'calm').length);
  peak = Math.max(peak, F.creatures.filter(c => c.crowd && near(c, 9)).length);
}
const lit = F.houses.filter(h => Math.hypot(h.x - fx, h.z - fz) < 16 && (h.fire > 0.05 || h.burnt > 0.02 || h.lit)).length;
const stillCrowdIn = F.creatures.filter(c => c.crowd && near(c, 9)).length;
console.log(`a fire in the High Street: ${crowdBy} of the crowd were within 14 m; within 30 m up to ${woke} woke to full people, up to ${fled} of them alarmed or running; of ${housesBy} houses by it ${lit} burn; crowd still walking in the flames at the end: ${stillCrowdIn}`);
check(woke > 0 && fled > 0, 'a fire in a street wakes the crowd it touches, and they run'); check(lit > 0, 'the houses by a fire in a street catch'); check(stillCrowdIn === 0, 'nobody strolls through the flames');
trouble = null; run(240);

// ---- a wind down Cross Street strong enough to knock people over
const [gx, gz] = at(0, 95);
trouble = (x, z, d, a) => { if (Math.hypot(x - gx, z - gz) < 22) { d[a + 6] = 26; d[a + 7] = 8; } };
let blown = 0;
for (let i = 0; i < 90; i++) { frame(); blown = Math.max(blown, F.creatures.filter(c => c.city && !c.crowd && Math.hypot(c.x - gx, c.z - gz) < 40 && (c.knocked > 0.05 || c.state !== 'calm' || c.air > 0)).length); }
console.log(`a gale in Cross Street: up to ${blown} people there knocked about or alarmed`);
check(blown > 0, 'a gale in a street knocks its people about');
trouble = null; run(300);

// ---- the valve: over its budget the crowd steps down, under it back up
C.valve = true;
const L0 = C.level;
for (let i = 0; i < 60; i++) { C.clock(2.6, 1 / 30); }
const L1 = C.level; run(120);
const c1 = F.count().city.crowd;
for (let i = 0; i < 200; i++) C.clock(2.6, 1 / 30);
const L2 = C.level; run(150);
const c2 = F.count().city;
console.log(`the valve: 2 s over budget: rung ${L0} -> ${L1}, crowd ${c1} (at most ${86}); 7 s more: rung ${L2}, crowd ${c2.crowd}, poses a frame ${C.poses}, fully awake at most ${C.capAwake}`);
check(L1 === L0 + 1 && c1 <= 86, 'two seconds over budget take the crowd down a rung'); check(L2 >= 4 && c2.crowd <= 16, 'kept over budget it goes on down');
for (let i = 0; i < 30 * 60; i++) C.clock(0.3, 1 / 30);
const L3 = C.level;
C.valve = false;                                       // (from here this machine's own timing is kept out of it again)
run(300);
const c3 = F.count().city;
console.log(`a minute under budget: rung ${L3}, crowd ${c3.crowd} (with ${c3.awake} fully awake; ${F.creatures.length} creatures in all, ${F.freeSlots.length} slots free)`);
check(L3 === 0 && c3.crowd + c3.awake >= 170, 'under budget the streets fill again (after the fire and the gale more of them are awake: the town is alarmed)');
// (and the governor's far knob: two steps nearer, the crowd two rungs down)
C.asked(2); const capFar = C.capCrowd; C.asked(0);
check(capFar === 56 && C.capCrowd === 136, 'the governor\'s far knob takes the crowd down with it (' + capFar + ', then ' + C.capCrowd + ')');

// ---- away: the city sleeps and frees its slots (its quarters sleep as villages do, 1500 m from the player)
put(...at(-1800, 0)); run(120);
console.log(`1.8 km up the road: city ${C.on ? 'awake' : 'asleep'}, ${quarters.filter(v => v.on).length} quarters awake, ${F.creatures.filter(c => c.city).length} city people, ${F.houses.length} houses`);
check(!C.on && quarters.every(v => !v.on) && F.creatures.every(c => !c.city), 'out of reach the city sleeps and holds no one');
const msAway = time(900);
console.log(`a frame of the folk out on the prairie, the city asleep: ${msAway.toFixed(3)} ms`);
console.log(bad ? `city-life: ${bad} FAILED` : 'city-life: all passed');
process.exit(bad ? 1 : 0);
