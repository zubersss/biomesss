// The city's site and plan, in plain node (no browser): the land under it as the game builds it (cells of 3 m), and
// the plan laid over it. Checks that
//   - the built part is level and dry, nothing tall grows in it, and the fields' belt is clear of trees;
//   - every piece (house, row, barn, stall, well) passes the one rule for standing (houseFits in villages.js), stands
//     clear of the river, the creek and the streets, and no two overlap;
//   - the streets' net is whole (from any point to any other) and no lane of it runs through a piece;
//   - the road's points are dry, and how often it fords the creek;
//   - the plan comes out the same twice; and how many pieces each quarter holds (the houses' pool is 160).
// Prints a small map of the plan with --map. Usage: node tools/tests/city-site.mjs [--map]
import { generate } from '../../src/world/places/prairie.js';
import { prairieWorld, CITY, cityAt } from '../../src/world/places/prairie-world.js';
import { planCity } from '../../src/game/city.js';
import { houseFits } from '../../src/game/villages.js';

const seed = 7, t0 = performance.now();
const city = planCity(CITY, seed), tPlan = performance.now() - t0;
let bad = 0;
const check = (ok, what) => { if (!ok) { bad++; console.log('FAIL: ' + what); } };

// ---- the land (a window of the game's size and grain, with the city in it)
const cell = 3, n = 1024, v = { x0: 9216, z0: 13440, n, cell, size: n * cell };
const o = generate(v, seed, null, { coarse: false });
const at = (x, z) => Math.min(n - 1, Math.max(0, Math.floor((z - v.z0) / cell))) * n + Math.min(n - 1, Math.max(0, Math.floor((x - v.x0) / cell)));
const land = { h: (x, z) => o.ground[at(x, z)] + o.layers[at(x, z) * 4], water: (x, z) => o.layers[at(x, z) * 4 + 3], canopy: (x, z) => o.soil[at(x, z) * 4 + 3], rock: (x, z) => o.soil[at(x, z) * 4 + 1] };
const P = (a, b) => [city.x + a * city.ux + b * city.wx, city.z + a * city.uz + b * city.wz];
const h0 = land.h(city.x, city.z);

// ---- the built part: level, dry, bare of tall grass and trees; the belt: no trees
let lo = 1e9, hi = -1e9, wet = 0, tall = 0, trees = 0, cells = 0, beltTrees = 0, beltCells = 0, beltTall = 0;
for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
  const x = v.x0 + (i + 0.5) * cell, z = v.z0 + (j + 0.5) * cell, m = cityAt(x, z); if (!m) continue;
  const k = j * n + i, a = (x - city.x) * city.ux + (z - city.z) * city.uz;
  if (m[0] > 0.99 && a < 196) { cells++; const h = o.ground[k]; lo = Math.min(lo, h); hi = Math.max(hi, h); if (o.layers[k * 4 + 3] > 0.02) wet++; if (o.tall[k] > 40) tall++; if (o.soil[k * 4 + 3] > 0.05) trees++; }
  if (m[1] > 0.99) { beltCells++; if (o.soil[k * 4 + 3] > 0.05 && o.layers[k * 4 + 3] <= 0) beltTrees++; if (o.tall[k] > 60) beltTall++; }
}
console.log(`the built part: ${cells} cells (${(cells * 9 / 1e4).toFixed(1)} ha), heights ${(lo - h0).toFixed(2)} to ${(hi - h0).toFixed(2)} m about the square's; wet cells ${wet}, with tall grass ${tall}, under trees ${trees}`);
console.log(`the belt with it: ${beltCells} cells (${(beltCells * 9 / 1e4).toFixed(1)} ha); under trees ${beltTrees}, with tall grass ${beltTall}`);
check(hi - lo < 1.5, 'the built part is level to within 1.5 m'); check(wet === 0, 'no water in the built part'); check(tall === 0, 'no tall grass in the built part'); check(trees === 0 && beltTrees === 0, 'no trees in the city or its belt');

// ---- the pieces
const W = prairieWorld(seed), creek = W.creeks.find(c => c.home);
const creekDist = (x, z) => { let d = 1e9; for (let q = 0; q < creek.m; q++) { const e = Math.hypot(creek.X[q] - x, creek.Z[q] - z); if (e < d) d = e; } return d; };
let stand = 0, nearRiver = 1e9, nearCreek = 1e9, overlap = 0;
const all = [];
for (const q of city.quarters) for (const h of q.lay.houses) all.push([q, h]);
for (const [q, h] of all) {
  const x = q.x + h.x, z = q.z + h.z;
  if (houseFits(land, h, x, z)) stand++; else console.log('  cannot stand:', h.what, 'at a', h.a.toFixed(0), 'b', h.b.toFixed(0), 'of', q.name);
  const rd = W.riverDist(x, z); nearRiver = Math.min(nearRiver, rd[0] - W.river.half[Math.floor(rd[1])] - h.rad); nearCreek = Math.min(nearCreek, creekDist(x, z) - h.rad);
}
for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) { const A = all[i][1], B = all[j][1]; if (Math.abs(A.a - B.a) < A.ea + B.ea && Math.abs(A.b - B.b) < A.eb + B.eb) overlap++; }
const kinds = {}; for (const [, h] of all) kinds[h.what] = (kinds[h.what] || 0) + 1;
console.log(`pieces: ${all.length} (${Object.entries(kinds).map(([k, c]) => c + ' ' + k).join(', ')}); can stand: ${stand}; overlapping pairs: ${overlap}`);
console.log(`nearest piece to the river's edge: ${nearRiver.toFixed(0)} m, to the creek: ${nearCreek.toFixed(0)} m`);
check(stand === all.length, 'every piece can stand'); check(overlap === 0, 'no two pieces overlap'); check(nearRiver > 8, 'pieces clear of the river'); check(nearCreek > 10, 'pieces clear of the creek');
check(all.length <= 130, 'no more than 130 pieces (the pool is 160, and a neighbouring village needs its share)');
for (const q of city.quarters) console.log(`  ${q.name}: ${q.lay.houses.length} pieces, ${q.lay.fields.length} ground rows, ${q.lay.paths.length} paths, ${q.lay.fenceAll.length} fence rails${q.lay.pasture ? ', the pasture' : ''}`);
let smokes = 0; for (const [, h] of all) if (h.smoke && h.seed <= 0.62) smokes++;
console.log(`chimneys that smoke: ${smokes}`);

// ---- the streets' net
const N = city.nodes.length; let cut = 0, inWall = 0, wetNode = 0, len = 0;
for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) if (i !== j && city.next[i * N + j] === 255) cut++;
for (const nd of city.nodes) if (land.water(nd.x, nd.z) > 0.05) wetNode++;
for (const e of city.edges) {
  len += e.len;
  for (let t = 0; t <= e.len; t += 1.5) for (const off of e.w > 5 ? [-2.7, -1.1, 1.1, 2.7] : [-0.9, 0.9]) {
    const x = e.ax + e.dx * t - e.dz * off, z = e.az + e.dz * t + e.dx * off, a = (x - city.x) * city.ux + (z - city.z) * city.uz, b = (x - city.x) * city.wx + (z - city.z) * city.wz;
    for (const [, h] of all) if (Math.abs(h.a - a) < h.ea + 0.2 && Math.abs(h.b - b) < h.eb + 0.2) { inWall++; break; }
  }
}
console.log(`the net: ${N} points, ${city.edges.length} pieces of street, ${len.toFixed(0)} m; pairs with no way between: ${cut}; points in water: ${wetNode}; lane samples inside a piece: ${inWall}`);
check(cut === 0, 'the net is whole'); check(inWall === 0, 'no lane runs through a piece'); check(wetNode === 0, 'no point of the net in water'); check(N < 255, 'fewer than 255 points');

// ---- the road
let fords = 0, wasNear = false, roadLen = 0, wetPts = 0;
for (let i = 0; i + 1 < city.road.length; i++) {
  const A = city.road[i], B = city.road[i + 1], L = Math.hypot(B[0] - A[0], B[1] - A[1]); roadLen += L;
  for (let t = 0; t < L; t += 2) { const near = creekDist(A[0] + (B[0] - A[0]) * t / L, A[1] + (B[1] - A[1]) * t / L) < 3; if (near && !wasNear) fords++; wasNear = near; }
}
for (const p of city.road) if (W.pointLand(p[0], p[1]).water > 0.05) wetPts++;
console.log(`the road: ${city.road.length - 1} straight pieces, ${roadLen.toFixed(0)} m, fords the creek ${fords} times; points in standing water: ${wetPts}`);
check(wetPts === 0, 'the road stands out of standing water'); check(fords <= 8, 'the road fords the creek 8 times at most');

// ---- the same twice
const again = planCity(CITY, seed), key = c => JSON.stringify([c.quarters.map(q => [q.x, q.z, q.lay.houses.map(h => [h.x, h.z, h.yaw, h.w, h.d, h.hh, h.seed, h.style]), q.lay.fields.map(f => [f.x, f.z, f.hl, f.hw, f.kind, f.seed])]), c.nodes.map(p => [p.x, p.z]), c.edges.map(e => [e.i, e.j])]);
check(key(city) === key(again), 'the plan is the same twice');
console.log(`planning took ${tPlan.toFixed(1)} ms`);

if (process.argv.includes('--map')) {
  // a map in the city's frame, 4 m a character: north gate at the top, the river at the bottom
  const rows = [];
  for (let a = -230; a <= 250; a += 4) {
    let s = '';
    for (let b = -400; b <= 260; b += 4) {
      const [x, z] = P(a, b); let ch = ' ';
      const m = cityAt(x, z); if (m) ch = m[0] > 0.5 ? '.' : m[1] > 0.5 ? ',' : ' ';
      if (land.water(x, z) > 0.05) ch = '~'; else if (land.canopy(x, z) > 0.3) ch = 't';
      for (const q of city.quarters) for (const f of q.lay.fields) { const c = Math.cos(f.yaw), sn = Math.sin(f.yaw), dx = x - q.x - f.x, dz = z - q.z - f.z, u = c * dx + sn * dz, w = -sn * dx + c * dz; if (Math.abs(u) < f.hl && Math.abs(w) < f.hw) ch = f.kind === 1 ? 'w' : f.kind === 2 ? 'c' : f.kind === 3 ? 'p' : f.kind === 4 ? 'm' : f.kind === 5 ? 'g' : ch === '.' ? 'o' : ch; }
      for (const e of city.edges) { const dx = x - e.ax, dz = z - e.az, t = dx * e.dx + dz * e.dz, off = Math.abs(-dx * e.dz + dz * e.dx); if (t >= 0 && t <= e.len && off < Math.max(2, e.w / 2)) ch = ':'; }
      for (const [, h] of all) if (Math.abs(h.a - a) < h.ea + 1 && Math.abs(h.b - b) < h.eb + 1) ch = h.style === 3 ? 'B' : h.style === 5 ? '^' : h.style === 4 ? 'O' : h.what === 'home' ? 'h' : h.what === 'row' ? '#' : 'H';
      s += ch;
    }
    rows.push(s);
  }
  console.log(rows.join('\n'));
}
console.log(bad ? `city-site: ${bad} FAILED` : 'city-site: all passed');
process.exit(bad ? 1 : 0);
