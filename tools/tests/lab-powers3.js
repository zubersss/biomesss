// Time, space, mist and bloom on the lab, measured in the fields, each against the others and the older powers:
// bloom grows flowers and tall grass on bare ground, a hard wind mows that grass; time stopped holds a fire back,
// fast-forward makes mowed grass grow back sooner, rewind brings burnt ground and poured water back to how they were
// built; a pair of portals carries water and sand from the way in to the way out; mist wets the ground, puts a fire
// down, and on frozen ground falls as snow.
// Run: node tools/phys.cjs tools/tests/lab-powers3.js --url "?place=lab&nogov&look=desert"
const n = g.map.n, cell = g.map.cell, out = {}, fails = [];
const want = (name, ok, info) => { if (!ok) fails.push(name + ' ' + JSON.stringify(info)); };
const k1 = (x, z) => Math.floor(z / cell) * n + Math.floor(x / cell);
const k4 = (x, z) => k1(x, z) * 4;
const W = g.world;
const sumIn = (F, ch, stride, x0, z0, r) => { let s = 0; for (let z = z0 - r; z <= z0 + r; z += cell) for (let x = x0 - r; x <= x0 + r; x += cell) if (Math.hypot(x - x0, z - z0) <= r) s += F[k1(x, z) * stride + ch]; return s; };
const countIn = (F, ch, stride, x0, z0, r, over) => { let c = 0; for (let z = z0 - r; z <= z0 + r; z += cell) for (let x = x0 - r; x <= x0 + r; x += cell) if (Math.hypot(x - x0, z - z0) <= r && F[k1(x, z) * stride + ch] > over) c++; return c; };
const noFog = () => { W.fogs = new Float32Array(32); W.fogRise = new Float32Array(8); };
const noPortals = () => { W.portals = new Float32Array(8); };
g.pause(true); noFog(); noPortals();
await h.run(20);

// ---- bloom on bare ground: flowers and tall grass come up where none grew
const BX = 384, BZ = 420;
{ const B0 = await h.read('B'), G0 = await h.read('Gr');
  out.bareBefore = { flowers: +B0[k4(BX, BZ)].toFixed(2), grass: +G0[k4(BX, BZ)].toFixed(2) };
  h.brush(0, { kind: 9, x: BX, z: BZ, r: 14, s: 1, mode: 0 }); await h.run(150); h.clearBrushes(); await h.run(5);
  const B = await h.read('B'), G = await h.read('Gr');
  out.bloomed = { flowers: +B[k4(BX, BZ)].toFixed(2), petals: +B[k4(BX, BZ) + 1].toFixed(2), grass: +G[k4(BX, BZ)].toFixed(2), grassCells: countIn(G, 0, 4, BX, BZ, 14, 0.5) };
  want('bloom grows flowers on bare ground', out.bareBefore.flowers < 0.1 && out.bloomed.flowers > 0.5, [out.bareBefore, out.bloomed]);
  want('bloom grows tall grass there too', out.bloomed.grass > 0.6 && out.bloomed.grassCells > 30, out.bloomed);
  want('the picture knows to draw them there', g.engine.flowers.anyGrown === true, g.engine.flowers.anyGrown); }
// ---- a hard wind mows the grown grass and strips the petals
{ h.brush(0, { kind: 1, x: BX, z: BZ, r: 22, s: 40, mode: 0, dx: 1, dz: 0 }); await h.run(180); h.clearBrushes(); await h.run(5);
  const B = await h.read('B'), G = await h.read('Gr');
  out.mowed = { grass: +G[k4(BX, BZ)].toFixed(2), petals: +B[k4(BX, BZ) + 1].toFixed(2) };
  want('a hard wind tears the grass away', out.mowed.grass < out.bloomed.grass * 0.6, [out.bloomed.grass, out.mowed.grass]);
  want('and the petals', out.mowed.petals < out.bloomed.petals * 0.8, [out.bloomed.petals, out.mowed.petals]); }

// ---- time stopped holds a fire back: two fires on the meadow, alight alike; time stops over one of them
const FA = [150, 520], FB = [250, 520];
{ const S0 = await h.read('S'); out.meadowFuel = [+S0[k4(FA[0], FA[1]) + 2].toFixed(2), +S0[k4(FB[0], FB[1]) + 2].toFixed(2)];
  h.brush(0, { kind: 2, x: FA[0], z: FA[1], r: 6, s: 2500, mode: 1 }); h.brush(1, { kind: 2, x: FB[0], z: FB[1], r: 6, s: 2500, mode: 1 });
  await h.run(25); h.clearBrushes();
  h.brush(0, { kind: 16, x: FA[0], z: FA[1], r: 30, s: 0.98, mode: 3 }); await h.run(240); h.clearBrushes(); await h.run(2);
  const X = await h.read('X'); out.burnt = { stopped: countIn(X, 0, 4, FA[0], FA[1], 30, 0.5), running: countIn(X, 0, 4, FB[0], FB[1], 30, 0.5) };
  want('in stopped time a fire spreads far less', out.burnt.running > 12 && out.burnt.stopped < out.burnt.running * 0.5, out.burnt); }
// ---- rewind: the burnt ground by the running fire comes back as it was (char gone, fuel back)
{ await h.run(300);
  const S1 = await h.read('S'), X1 = await h.read('X');
  out.beforeRewind = { fuel: +S1[k4(FB[0], FB[1]) + 2].toFixed(2), char: +X1[k4(FB[0], FB[1])].toFixed(2) };
  h.brush(0, { kind: 16, x: FB[0], z: FB[1], r: 26, s: 1, mode: 2 }); await h.run(200); h.clearBrushes(); await h.run(2);
  const S2 = await h.read('S'), X2 = await h.read('X');
  out.rewound = { fuel: +S2[k4(FB[0], FB[1]) + 2].toFixed(2), char: +X2[k4(FB[0], FB[1])].toFixed(2), asBuilt: out.meadowFuel[1] };
  want('rewind takes the char away', out.beforeRewind.char > 0.5 && out.rewound.char < 0.15, [out.beforeRewind, out.rewound]);
  want('rewind brings the fuel back', out.rewound.fuel > out.meadowFuel[1] * 0.7, [out.beforeRewind, out.rewound]); }
// ---- rewind takes poured water away
const WX = 470, WZ = 420;
{ h.brush(0, { kind: 3, x: WX, z: WZ, r: 8, s: 1, mode: 0 }); await h.run(90); h.clearBrushes(); await h.run(10);
  const D = await h.read('D'); out.poured = +(sumIn(D, 0, 1, WX, WZ, 30) * cell * cell).toFixed(1);
  h.brush(0, { kind: 16, x: WX, z: WZ, r: 34, s: 1, mode: 2 }); await h.run(200); h.clearBrushes(); await h.run(2);
  const D2 = await h.read('D'); out.afterRewind = +(sumIn(D2, 0, 1, WX, WZ, 30) * cell * cell).toFixed(1);
  want('rewind takes poured water away', out.poured > 30 && out.afterRewind < out.poured * 0.3, [out.poured, out.afterRewind]); }

// ---- fast-forward: grass in the lab's belt, mowed in two places; time runs eight times as fast over one of them
let gx = 0; for (let d = 100; d < 175 && !gx; d += 3) if (g.map.tall[k1(200 + d, 540)] > 120) gx = 200 + d;
const GA = [gx, 540 - 21], GB = [gx, 540 + 21];
{ h.brush(0, { kind: 1, x: GA[0], z: GA[1], r: 10, s: 40, mode: 0, dx: 1, dz: 0 }); h.brush(1, { kind: 1, x: GB[0], z: GB[1], r: 10, s: 40, mode: 0, dx: 1, dz: 0 });
  await h.run(180); h.clearBrushes(); await h.run(2);
  const G0 = await h.read('Gr'); out.beltMowed = [+G0[k4(GA[0], GA[1])].toFixed(2), +G0[k4(GB[0], GB[1])].toFixed(2)];
  h.brush(0, { kind: 16, x: GA[0], z: GA[1], r: 14, s: 7, mode: 1 }); await h.run(300); h.clearBrushes(); await h.run(2);
  const G = await h.read('Gr'); out.regrown = { fast: +G[k4(GA[0], GA[1])].toFixed(2), normal: +G[k4(GB[0], GB[1])].toFixed(2) };
  want('fast-forward grows mowed grass back sooner', gx > 0 && out.regrown.fast - out.beltMowed[0] > 2 * Math.max(0.02, out.regrown.normal - out.beltMowed[1]), [out.beltMowed, out.regrown]); }

// ---- space: a pair of portals, the way in in the pond, the way out on dry land; the water pours through
let px = 0, pz = 0; { const D = await h.read('D'); let best = 0; for (let z = 560; z < 720; z += 3) for (let x = 300; x < 560; x += 3) { const d = D[k1(x, z)]; if (d > best) { best = d; px = x; pz = z; } } out.pond = { x: px, z: pz, depth: +best.toFixed(2) }; }
const EX = px + Math.round((360 - px) / cell) * cell, EZ = pz + Math.round((470 - pz) / cell) * cell;
{ const D0 = await h.read('D'); const dry0 = sumIn(D0, 0, 1, EX, EZ, 24);
  W.portals = new Float32Array([px, pz, 6, 1, EX, EZ, 30, 1]); await h.run(200); noPortals(); await h.run(5);
  const D = await h.read('D'); out.throughPortal = { waterAtExitM3: +((sumIn(D, 0, 1, EX, EZ, 24) - dry0) * cell * cell).toFixed(1), exit: [EX, EZ] };
  want('water pours through a portal from the pond to dry land', out.pond.depth > 0.5 && out.throughPortal.waterAtExitM3 > 20, [out.pond, out.throughPortal]); }
// ... and sand from the dunes
{ const SX = 640, SZ = 300, TX = SX + Math.round((470 - SX) / cell) * cell, TZ = SZ + Math.round((330 - SZ) / cell) * cell;
  const L0 = await h.read('L'); const before = sumIn(L0, 0, 4, TX, TZ, 20), atDunes = L0[k4(SX, SZ)];
  W.portals = new Float32Array([SX, SZ, 6, 1, TX, TZ, 30, 1]); await h.run(200); noPortals(); await h.run(5);
  const L = await h.read('L'); out.sandThrough = { dunesSand: +atDunes.toFixed(2), m3: +((sumIn(L, 0, 4, TX, TZ, 20) - before) * cell * cell).toFixed(1) };
  want('sand falls through a portal too', out.sandThrough.dunesSand > 0.5 && out.sandThrough.m3 > 10, out.sandThrough); }

// ---- mist: it wets dry ground and a fire under it gutters out
const MX = 330, MZ = 300;
{ const S0 = await h.read('S'); out.dryBefore = +S0[k4(MX, MZ)].toFixed(2);
  W.fogs = new Float32Array(32); W.fogs.set([MX, MZ, 25, 1], 0); W.fogRise = new Float32Array(8);
  await h.run(200);
  const S = await h.read('S'); out.misted = +S[k4(MX, MZ)].toFixed(2);
  want('mist wets the ground it lies on', out.misted > out.dryBefore + 0.2, [out.dryBefore, out.misted]);
  // the same mist lifted high by the lift no longer touches the ground
  W.fogRise[0] = 30; const S1 = await h.read('S'); await h.run(200); const S2 = await h.read('S');
  out.lifted = [+S1[k4(MX, MZ)].toFixed(2), +S2[k4(MX, MZ)].toFixed(2)];
  want('mist the lift has carried up wets nothing below it', S2[k4(MX, MZ)] <= S1[k4(MX, MZ)] + 0.01, out.lifted);
  noFog(); }
{ // two fires in the meadow, one under a thick mist
  const A = [150, 600], B = [250, 600];
  W.fogs = new Float32Array(32); W.fogs.set([A[0], A[1], 30, 1], 0); W.fogRise = new Float32Array(8);
  h.brush(0, { kind: 2, x: A[0], z: A[1], r: 6, s: 2500, mode: 1 }); h.brush(1, { kind: 2, x: B[0], z: B[1], r: 6, s: 2500, mode: 1 });
  await h.run(25); h.clearBrushes(); await h.run(200); noFog(); await h.run(2);
  const X = await h.read('X'); out.fogFire = { misted: countIn(X, 0, 4, A[0], A[1], 30, 0.5), clear: countIn(X, 0, 4, B[0], B[1], 30, 0.5) };
  want('a fire under mist burns less', out.fogFire.clear > 10 && out.fogFire.misted < out.fogFire.clear * 0.7, out.fogFire); }
{ // on ground the ice power has frozen, mist falls as snow
  const A = [470, 340], B = [470, 280];
  h.brush(0, { kind: 5, x: A[0], z: A[1], r: 16, s: 1, mode: 0 }); h.brush(1, { kind: 5, x: B[0], z: B[1], r: 16, s: 1, mode: 0 });
  W.fogs = new Float32Array(32); W.fogs.set([A[0], A[1], 22, 1], 0); W.fogRise = new Float32Array(8);
  await h.run(300); h.clearBrushes(); noFog(); await h.run(2);
  const L = await h.read('L'), S = await h.read('S'); out.fogSnow = { misted: +L[k4(A[0], A[1]) + 1].toFixed(3), iceOnly: +L[k4(B[0], B[1]) + 1].toFixed(3), temp: +S[k4(A[0], A[1]) + 1].toFixed(1) };
  want('mist on frozen ground falls as snow', out.fogSnow.misted > out.fogSnow.iceOnly + 0.01, out.fogSnow); }

out.fails = fails; out.verdict = fails.length ? 'FAILED' : 'ALL PASS';
return out;
