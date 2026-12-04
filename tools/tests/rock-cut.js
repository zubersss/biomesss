// The water power cuts bare ground (ground-grass port 5): a pour (kind 3, r 8, s 3) held on a bare slope wears a
// channel into the hard ground (E.y, how far it has gone down; G = ground0 - E.y), never deeper than 1.5 m, never a
// pit, never a cliff between neighbours; nothing changes without a water brush or far from one; a whole-map surge cuts
// only within about 390 m of its aim; rewind brings it back. Stages that do not matter are off (they hand on).
// node tools/phys.cjs tools/tests/rock-cut.js --url "?place=prairie&nogov&nofolk"   (&steps=900; &desert=1 for the
// desert form: run with ?place=desert, it checks that ground under 0.3 m of sand or more is not cut)
const P = new URLSearchParams(location.search), sim = g.engine.sim, n = g.map.n, cell = g.map.cell, out = {}, fails = [];
const STEPS = +(P.get('steps') || 900);
const OFF = ['sand and snow', 'clouds', 'rain and shadow', 'particles', 'flowers', 'flowers near', 'giants near', 'grass near', 'light', 'cover'];
if (P.get('desert') === '1') OFF.shift();          // (in the desert the sand must be able to move as it would)
g.world.wind = [0, 0]; g.world.windBase = null; g.world.gust = 0; g.world.rain = 0;
for (const st of OFF) sim.off.add(st);
const ix = k => k % n, iz = k => Math.floor(k / n);
// a bare slope near the player: hard ground with no sand or snow, falling at least 0.12 over a cell, room round it
const H0 = await h.read('H'), L0 = await h.read('L'), E0 = await h.read('E'), G0 = await h.read('G');
const px = Math.floor(g.player.x / cell), pz = Math.floor(g.player.z / cell);
let spot = null, best = -1;
for (let dz = -60; dz <= 60; dz += 2) for (let dx = -60; dx <= 60; dx += 2) {
  const i = px + dx, j = pz + dz; if (i < 8 || j < 8 || i >= n - 8 || j >= n - 8) continue;
  const k = j * n + i; const want = P.get('desert') === '1' ? 1 : 0;
  if (want === 0 && (L0[k * 4] > 0.02 || L0[k * 4 + 1] > 0.01)) continue;
  const sl = Math.hypot(H0[k + 1] - H0[k - 1], H0[k + n] - H0[k - n]) / (2 * cell);
  if (sl > 0.12 && sl < 0.5 && sl > best) { best = sl; spot = [i, j]; }
}
if (!spot) return { result: 'FAIL no bare slope found near the player' };
const sx = (spot[0] + 0.5) * cell, sz = (spot[1] + 0.5) * cell;
out.spot = [+sx.toFixed(1), +sz.toFixed(1)]; out.slope = +best.toFixed(3);
// ---- 0. no water brush: nothing of the ground moves (a sanity check only: with no brush the marks rest and the cut
// cannot run; that rest on and off agree is rest-ab.js's to show)
await h.run(60);
const G1 = await h.read('G'); let gDiff = 0; for (let k = 0; k < G0.length; k++) if (G1[k] !== G0[k]) gDiff++;
out.noBrushGChanged = gDiff; if (gDiff) fails.push('the ground moved with no water brush: ' + gDiff + ' cells');
// ---- 1. the pour
const Hb = await h.read('H'), Eb = await h.read('E');
h.brush(0, { kind: 3, x: sx, z: sz, r: 8, s: 3 });
await h.run(STEPS);
h.clearBrushes();
const E1 = await h.read('E'), H1 = await h.read('H');
let maxDown = 0, cutCells = 0, far = 0, pits = 0, cliff = 0, farthest = 0;
for (let k = 0; k < n * n; k++) {
  const d = E1[k * 4 + 1] - Eb[k * 4 + 1];
  if (d > 0.002) { cutCells++; maxDown = Math.max(maxDown, E1[k * 4 + 1]); const r = Math.hypot((ix(k) + 0.5) * cell - sx, (iz(k) + 0.5) * cell - sz); farthest = Math.max(farthest, r); if (r > 8 + 90 + 2 * cell) far++; }
  const i = ix(k), j = iz(k); if (i < 1 || j < 1 || i >= n - 1 || j >= n - 1) continue;
  if (E1[k * 4 + 1] > 1.502) fails.push('cut below 1.5 m at ' + i + ',' + j + ': ' + E1[k * 4 + 1]);
  const nb = [k - 1, k + 1, k - n, k + n];
  // (a new pit: lower than all four neighbours by more than a 16-bit step, where before it was not)
  const pitNow = nb.every(m => H1[k] < H1[m] - 0.002), pitBefore = nb.every(m => Hb[k] < Hb[m]);
  if (d > 0.002 && pitNow && !pitBefore) pits++;
  for (const m of [k + 1, k + n]) if (Math.abs(E1[k * 4 + 1] - E1[m * 4 + 1]) > 3.6) cliff++;
}
// (in the desert: no cut where at least 0.3 m of sand lies on the ground)
let sandCut = 0; for (let k = 0; k < n * n; k++) if (L0[k * 4] >= 0.3 && E1[k * 4 + 1] - Eb[k * 4 + 1] > 0.002) sandCut++;
out.cutUnderSand = sandCut; if (sandCut) fails.push(sandCut + ' cells cut under 0.3 m of sand or more');
Object.assign(out, { cutCells, deepest_m: +maxDown.toFixed(3), farthestCut_m: +farthest.toFixed(1), newPits: pits, cliffs: cliff });
if (!(maxDown > 0.2)) fails.push('the pour cut no more than ' + maxDown.toFixed(3) + ' m (want > 0.2)');
if (far) fails.push(far + ' cells cut beyond the pour\'s reach');
if (pits) fails.push(pits + ' new pits');
if (cliff) fails.push(cliff + ' neighbour pairs differ by more than 3.6 m');
await h.shot('pour');
// ---- 2. a whole-map surge cuts only near its aim (min(r, 300) + 90 m)
const Es = await h.read('E');
h.brush(0, { kind: 3, x: sx, z: sz, r: 1500, s: 3 });
await h.run(150);
h.clearBrushes();
const E2 = await h.read('E'); let beyond = 0, sMax = 0;
for (let k = 0; k < n * n; k++) if (E2[k * 4 + 1] - Es[k * 4 + 1] > 0.002) { const r = Math.hypot((ix(k) + 0.5) * cell - sx, (iz(k) + 0.5) * cell - sz); sMax = Math.max(sMax, r); if (r > 390 + 2 * cell) beyond++; }
out.surgeFarthestCut_m = +sMax.toFixed(1); if (beyond) fails.push('the surge cut ' + beyond + ' cells beyond 390 m');
// ---- 3. rewind over the channel brings it back toward nothing
const before = E2.reduce((s, v, k) => (k % 4 === 1 ? s + Math.max(v, 0) : s), 0);
h.brush(0, { kind: 16, x: sx, z: sz, r: 60, s: 1, mode: 2 });
await h.run(60);
h.clearBrushes(); await h.run(4);
const E3 = await h.read('E'); const after = E3.reduce((s, v, k) => (k % 4 === 1 ? s + Math.max(v, 0) : s), 0);
out.rewind = { downSumBefore: +before.toFixed(2), downSumAfter: +after.toFixed(2) };
if (!(after < before * 0.7)) fails.push('rewind did not fill the channel back');
for (const st of OFF) sim.off.delete(st);
out.result = fails.length ? 'FAIL ' + fails.join('; ') : 'PASS';
return out;
