// Every power in every form, cast at full strength on the lab's dunes (and the snowy hill, the meadow, the pond),
// through the powers' own logic, then the ground is checked for what would show as glitches: numbers that are not
// numbers, sudden towers and pits, cliffs steeper than anything before, and sand or snow made from nothing.
// Run: node tools/phys.cjs tools/tests/lab-spikes.js --url "?place=lab&nogov&look=desert"
// (?only=3,9 runs only the scenarios whose names start with those power numbers)
const n = g.map.n, cell = g.map.cell, P = g.powers, out = { rows: [] }, fails = [];
const only = (new URLSearchParams(location.search).get('only') || '').split(',').filter(Boolean);
const want = (name, ok, info) => { if (!ok) fails.push(name + ' ' + JSON.stringify(info)); };
g.world.fogs = P.fogs; g.world.fogRise = P.fogRise; g.world.portals = P.portals;
// (the black hole as the game's own loop hands it to the simulation each frame, main.js: without this the hole the
// powers open never reaches the simulation here)
const holeStep = () => { const o = P.hole, w = g.world.hole; w[0] = o.x; w[1] = o.z; w[2] = o.reach; w[3] = o.pull; w[4] = o.eventR; w[5] = o.y; w[6] = Math.min(1, o.age / 7.5); w[7] = o.deep; };
const cast = async (sel, x, z, area, ms, dir, str = 1) => {
  g.player.x = x - 20; g.player.z = z + 20;          // (near enough: an aim further off is drawn back toward the player)
  const input = { sel, area, cast: { down: true, pressed: true, released: false, heldMs: 0, dx: dir ? dir[0] : 0, dy: dir ? dir[1] : 0, hasDir: !!dir, mag: str, peak: str } };
  const aim = { x, y: g.map.solidAt(x, z), z };
  for (let t = 0; t <= ms; t += 33.3) { input.cast.heldMs = t; P.update(1 / 30, input, g.player, aim, g.camera.yaw, g.map.size); input.cast.pressed = false; holeStep(); await h.run(1); }
  input.cast.down = false; input.cast.released = true; input.cast.heldMs = ms; P.update(1 / 30, input, g.player, aim, g.camera.yaw, g.map.size); input.cast.released = false;
  const idle = { sel, area, cast: { down: false, pressed: false, released: false, heldMs: 0, dx: 0, dy: 0, hasDir: false } };
  return async steps => { for (let i = 0; i < steps; i++) { P.update(1 / 30, idle, g.player, aim, g.camera.yaw, g.map.size); holeStep(); await h.run(1); } };
};
const bad = a => { let c = 0; for (let i = 0; i < a.length; i++) if (!Number.isFinite(a[i])) c++; return c; };
// the state of the ground in a box round (x, z): heights, the steepest step between neighbours, lone towers
const look = async (x, z, R) => {
  const H = await h.read('H'), L = await h.read('L'), D = await h.read('D'), V = await h.read('V'), S = await h.read('S'), G = await h.read('G');
  const i0 = Math.max(1, Math.floor((x - R) / cell)), i1 = Math.min(n - 2, Math.floor((x + R) / cell)), j0 = Math.max(1, Math.floor((z - R) / cell)), j1 = Math.min(n - 2, Math.floor((z + R) / cell));
  let steep = 0, towers = 0;
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const k = j * n + i, hh = H[k], nb = [H[k - 1], H[k + 1], H[k - n], H[k + n]];
    for (const o of nb) steep = Math.max(steep, Math.abs(hh - o));
    if (nb.every(o => hh - o > 1.5)) towers++;
  }
  let loose = 0; for (let k = 0; k < n * n; k++) loose += L[k * 4] + L[k * 4 + 1];
  return { H, box: [i0, i1, j0, j1], steep, towers, loose: loose * cell * cell, nan: bad(H) + bad(L) + bad(D) + bad(V) + bad(S) + bad(G) };
};
const SAND = [650, 300], SNOW = [384, 175], MEADOW = [200, 540], POND = [420, 620];
// name, power, where, area (0..1 on the slider), held ms (60: a tap), slide (null: held still), steps after
const S = [
  ['0 wind whirl', 0, SAND, 0.3, 3000, null, 90], ['0 wind stream', 0, SAND, 0.3, 3000, [0, 1], 90], ['0 wind gust', 0, SAND, 0.3, 60, null, 60],
  ['1 fire heat', 1, MEADOW, 0.8, 3000, null, 90], ['1 fire driven', 1, MEADOW, 0.8, 3000, [1, 0], 90],
  ['2 water pour', 2, SAND, 0.8, 3000, null, 120], ['2 water surge', 2, SAND, 0.8, 3000, [1, 0], 120], ['2 water burst', 2, SAND, 0.8, 60, null, 90],
  ['3 gravity gather', 3, SAND, 0.8, 3000, null, 90], ['3 gravity lift', 3, SAND, 0.8, 3000, [0, 1], 90], ['3 gravity crush', 3, SAND, 0.8, 3000, [0, -1], 90],
  ['3 gravity pull', 3, SAND, 0.8, 3000, [1, 0], 90], ['3 gravity slam', 3, SAND, 0.8, 60, null, 90], ['3 black hole', 3, SAND, 0.0, 4000, null, 300],
  // (a gather held on until it has built to the full, 2.4 + 7 s, on a middling area, and on snow. Not the widest
  // here: at 50 m it reaches 130 m, which on these dunes takes in the lab's sea; the water it drags over the heap
  // wets it, and wet sand stands steeper than the bound below allows (4.1 m a cell against 3.4). The widest is
  // checked on dry dunes by tools/tests/gather.js in the desert: 1.9 m a cell after, 1.7 before; see notes/gather.md)
  ['3 great gather 20 m', 3, SAND, 0.64, 10500, null, 150], ['3 great gather snow', 3, SNOW, 0.8, 10500, null, 150],
  ['3 gravity lift snow', 3, SNOW, 0.8, 3000, [0, 1], 90], ['3 gravity crush snow', 3, SNOW, 0.8, 3000, [0, -1], 90],
  ['4 ice grow', 4, POND, 0.8, 3000, null, 90], ['4 ice wall', 4, SAND, 0.8, 3000, [1, 0], 90], ['4 ice burst', 4, POND, 0.8, 60, null, 90],
  // (the storm's slider runs on to the whole map: 0.324 is the 30 m that 0.8 is for the others)
  ['5 storm', 5, SAND, 0.324, 4000, null, 90], ['5 chain lightning', 5, SAND, 0.324, 3000, [1, 0], 90], ['5 bolt', 5, SAND, 0.324, 60, null, 60],
  ['6 mist', 6, SNOW, 0.8, 3000, null, 120], ['7 bloom', 7, SAND, 0.8, 3000, null, 90], ['7 wild growth', 7, SAND, 0.8, 3000, [1, 0], 90],
  ['8 slow time', 8, SAND, 0.8, 3000, null, 90], ['8 fast forward', 8, SAND, 0.8, 3000, [0, 1], 90], ['8 rewind', 8, SAND, 0.8, 3000, [0, -1], 90], ['8 stop time', 8, SAND, 0.8, 60, null, 120],
  ['9 portal pair on the dunes', 9, SAND, 0.8, 1500, [1, 0], 400], ['9 portal pair from the pond', 9, POND, 0.8, 1500, [0, 1], 300], ['9 blink', 9, SAND, 0.8, 60, null, 30],
];
// some powers together: fast forward over a sandstorm; a crush rewound; slow time over pouring water
const COMBOS = [
  ['8+0 fast forward in a sandstorm', async () => { const a = await cast(0, SAND[0], SAND[1], 0.4, 3000, [0, 1]); const b = await cast(8, SAND[0], SAND[1], 0.6, 3000, [0, 1]); await b(60); }],
  ['8+3 crush, then rewind', async () => { await cast(3, SAND[0], SAND[1], 0.8, 3000, [0, -1]); const b = await cast(8, SAND[0], SAND[1], 0.8, 3000, [0, -1]); await b(60); }],
  ['8+2 water poured in slow time', async () => { await cast(8, SAND[0], SAND[1], 0.8, 1500, null); const b = await cast(2, SAND[0], SAND[1], 0.5, 3000, null); await b(90); }],
  ['9+3 a portal by a crush', async () => { const p = await cast(9, SAND[0], SAND[1], 0.6, 1500, [1, 0]); await p(10); const c = await cast(3, P.portals[0], P.portals[1], 0.5, 3000, [0, -1]); await c(120); }],
];
g.pause(true);
const run = async (name, where, fn) => {
  if (only.length && !only.some(o => name.startsWith(o))) return;
  g.engine.sim.reset(); g.engine.flowers.clearGrown(); P.reset(); await h.run(12);
  const [x, z] = where, R = 90;
  const a = await look(x, z, R);
  await fn();
  // (a portal's exit may lie outside the box round the aim: look there too)
  const ex = P.portals[7] > 0 ? [P.portals[4], P.portals[5]] : null;
  P.reset(); g.brushes.fill(0); holeStep(); await h.run(4);
  const b = await look(x, z, R);
  let rise = 0, drop = 0; const [i0, i1, j0, j1] = b.box;
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = j * n + i, d = b.H[k] - a.H[k]; if (d > rise) rise = d; if (-d > drop) drop = -d; }
  if (ex) { const b2 = await look(ex[0], ex[1], 40); const [e0, e1, f0, f1] = b2.box;
    for (let j = f0; j <= f1; j++) for (let i = e0; i <= e1; i++) { const k = j * n + i, d = b2.H[k] - a.H[k]; if (d > rise) rise = d; }
    b.towers += b2.towers; b.steep = Math.max(b.steep, b2.steep); }
  const row = { name, nan: b.nan, rise: +rise.toFixed(2), drop: +drop.toFixed(2), steep: [+a.steep.toFixed(2), +b.steep.toFixed(2)], towers: [a.towers, b.towers], looseM3: Math.round(b.loose - a.loose) };
  out.rows.push(row);
  want(name + ': all numbers are numbers', row.nan === 0, row);
  want(name + ': no lone towers', b.towers <= a.towers, row);
  // (an ice wall is meant to stand as a wall: it may be as steep as it is tall over one cell)
  const steepOk = name.startsWith('4 ice wall') ? b.steep <= 4.6 : b.steep <= Math.max(a.steep * 1.3, a.steep + 1.0);
  want(name + ': no cliff much steeper than before', steepOk, row);
};
for (const [name, sel, where, area, ms, dir, after] of S) await run(name, where, async () => { const f = await cast(sel, where[0], where[1], area, ms, dir); await f(after); });
for (const [name, fn] of COMBOS) await run(name, SAND, fn);
out.fails = fails; out.verdict = fails.length ? 'FAILED' : 'ALL PASS';
return out;
