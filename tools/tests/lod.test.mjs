// The ground's level of detail, in node (no GPU): how many pieces of ground are drawn from the ground and from the
// air on the three worlds, the old metric (distance in the ground plane, one height box for every piece) against the
// new one (3D distance with the frame's one height hc, each piece's own height range), and a crack check: for every
// pair of neighbouring pieces, the vertex shader's sliding (mirrored here from LOD_WGSL) must put the vertices of
// their shared edge in the same places.
// Usage: node tools/tests/lod.test.mjs [prairie desert snow]   (builds each world, about 4 s each)
import { buildView } from '../../src/world/build.js';
import { packWorld } from '../../src/world/stream.js';
import { view, WORLD } from '../../src/world/region.js';
import { TerrainLOD, LOD_WGSL, GRID } from '../../src/gpu/terrainlod.js';
import { lookAt, perspectiveZO, mul, mat4 } from '../../src/core/math.js';

const ids = process.argv.slice(2).length ? process.argv.slice(2) : ['prairie', 'desert', 'snow'];
let failures = 0;
const fail = (msg) => { failures++; console.log('  FAIL ' + msg); };

// ---- the mirror of LOD_WGSL: the reach of each level and the distance the levels go by
const REACH = LOD_WGSL.match(/array<f32, \d+>\(([^)]*)\)/)[1].split(',').map(Number);
if (!/sqrt\(dot\(v, v\) \+ F\.lod\.z \* F\.lod\.z\)/.test(LOD_WGSL)) fail('LOD_WGSL lodDist is not the metric this test mirrors');
for (const w of ['let l = floor(inst.w); let edges = u32(fract(inst.w) * 16.0 + 0.5);', '(grid.x == 0.0 && (edges & 1u) != 0u) || (grid.x == ' + GRID + '.0 && (edges & 2u) != 0u)',
  '(grid.y == 0.0 && (edges & 4u) != 0u) || (grid.y == ' + GRID + '.0 && (edges & 8u) != 0u)', 'clamp((lodDist(xz) - range * F.lod.y) / (range * (1.0 - F.lod.y)), 0.0, 1.0), 0.0, held)'])
  if (!LOD_WGSL.includes(w)) fail('LOD_WGSL lodMorph is not what this test mirrors: ' + w);
const MORPH = 0.7;                                           // u[65], F.lod.y
const reach = (range0, l) => range0 * 2 ** l * REACH[Math.min(l, REACH.length - 1)];
// where a vertex of a piece ends up (x, z), as the vertex shader slides it: grid (gx, gz) in 0..GRID
function morphed(px, pz, cell, w, gx, gz, cam, range0, hc, flags = true) {
  const f = Math.fround;
  let x = f(px + gx * cell), z = f(pz + gz * cell);
  const level = Math.floor(w), edges = Math.round((w - level) * 16);
  const r = reach(range0, level), dx = x - cam.x, dz = z - cam.z;
  const d = Math.sqrt(dx * dx + dz * dz + hc * hc);
  const held = flags && ((gx === 0 && edges & 1) || (gx === GRID && edges & 2) || (gz === 0 && edges & 4) || (gz === GRID && edges & 8));
  const k = held ? 0 : Math.min(1, Math.max(0, (d - r * MORPH) / (r * (1 - MORPH))));
  x -= (gx % 2) * cell * k; z -= (gz % 2) * cell * k;
  return [x, z];
}
// Crack check: neighbouring pieces must agree on the vertices of their shared edge (as sets of points along it).
// (flags false: as before this change, every vertex slid by its distance alone)
function cracks(lod, cam, flags = true) {
  const n = lod.count, P = lod.inst, hc = lod.hc, r0 = lod.range0;
  let bad = 0, pairs = 0;
  const edge = (i, axis, fixed, lo, hi) => {     // the points of piece i's edge on the line axis = fixed, within [lo, hi]
    const px = P[i * 4], pz = P[i * 4 + 1], c = P[i * 4 + 2], l = P[i * 4 + 3], out = [];
    for (let g = 0; g <= GRID; g++) {
      const gx = axis === 'x' ? Math.round((fixed - px) / c) : g, gz = axis === 'x' ? g : Math.round((fixed - pz) / c);
      const along = axis === 'x' ? pz + g * c : px + g * c;
      if (along < lo - 1e-6 || along > hi + 1e-6) continue;
      const [x, z] = morphed(px, pz, c, l, gx, gz, cam, r0, hc, flags);
      out.push(axis === 'x' ? z : x);
    }
    out.sort((a, b) => a - b);
    return out.filter((v, j) => j === 0 || Math.abs(v - out[j - 1]) > 1e-3);
  };
  for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) {
    const ax = P[a * 4], az = P[a * 4 + 1], as = P[a * 4 + 2] * GRID, bx = P[b * 4], bz = P[b * 4 + 1], bs = P[b * 4 + 2] * GRID;
    let axis = null, fixed = 0, lo = 0, hi = 0;
    if (ax + as === bx || bx + bs === ax) { axis = 'x'; fixed = ax + as === bx ? bx : ax; lo = Math.max(az, bz); hi = Math.min(az + as, bz + bs); }
    else if (az + as === bz || bz + bs === az) { axis = 'z'; fixed = az + as === bz ? bz : az; lo = Math.max(ax, bx); hi = Math.min(ax + as, bx + bs); }
    if (!axis || hi - lo <= 1e-6) continue;
    pairs++;
    const ea = edge(a, axis, fixed, lo, hi), eb = edge(b, axis, fixed, lo, hi);
    if (ea.length !== eb.length || ea.some((v, j) => Math.abs(v - eb[j]) > 1e-3)) {
      bad++;
    }
  }
  return { bad, pairs };
}

// ---- the camera, as the game builds it (phone landscape: 2746 x 1093)
const ASPECT = 2746 / 1093, FOV = 62 * Math.PI / 180;
function camera(x, y, z, yaw, pitch) {
  const sy = Math.sin(yaw), cy = Math.cos(yaw), sp = Math.sin(pitch), cp = Math.cos(pitch);
  const fx = sy * cp, fy = -sp, fz = -cy * cp;
  const v = lookAt(mat4(), x, y, z, x + fx, y + fy, z + fz, sy * sp, cp, -cy * sp), p = perspectiveZO(mat4(), FOV, ASPECT, 0.25, 60000, true);
  return { x, y, z, viewProj: mul(mat4(), p, v) };
}
const levelsOf = (lod) => { const c = new Array(lod.levels).fill(0); for (let i = 0; i < lod.count; i++) c[Math.floor(lod.inst[i * 4 + 3])]++; return c; };
// the level of the piece holding (x, z), or -1
function levelAt(lod, x, z) {
  for (let i = 0; i < lod.count; i++) { const o = i * 4, s = lod.inst[o + 2] * GRID; if (x >= lod.inst[o] && x < lod.inst[o] + s && z >= lod.inst[o + 1] && z < lod.inst[o + 1] + s) return Math.floor(lod.inst[o + 3]); }
  return -1;
}

for (const id of ids) {
  const place = await import(`../../src/world/places/${id}.js`);
  const c = buildView(place, view(0, 0, 1024, WORLD / 1024), 7, 0, true), coarse = packWorld(c);
  const d = buildView(place, null, 7, 64, false);
  const n = 1024, cell = 3, size = n * cell, home = place.meta.home;
  const map = { size, n, cell, ground: d.ground, layers: d.layers };
  const top = new Float32Array(n * n); for (let k = 0; k < n * n; k++) top[k] = d.ground[k] + d.layers[k * 4] + d.layers[k * 4 + 1] + d.layers[k * 4 + 3];
  const heightAt = (x, z) => { const fx = Math.min(n - 1.001, Math.max(0, x / cell - 0.5)), fz = Math.min(n - 1.001, Math.max(0, z / cell - 0.5)), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * n + i;
    return top[k] * (1 - u) * (1 - v) + top[k + 1] * u * (1 - v) + top[k + n] * (1 - u) * v + top[k + n + 1] * u * v; };
  const make = (x0 = home[0], z0 = home[1]) => {
    const W = { size: WORLD, x0, z0, coarse };
    const lod = new TerrainLOD(map, W);
    // (as engine.load sets the boxes)
    let lo = 1e9, hi = -1e9; const g = map.ground; for (let k = 0; k < g.length; k += 7) { if (g[k] < lo) lo = g[k]; if (g[k] > hi) hi = g[k]; }
    const gLo = lo, gHi = hi; const f = new Float32Array(coarse.data.buffer); for (let k = 0; k < f.length; k += 20) { if (f[k] < lo) lo = f[k]; if (f[k] > hi) hi = f[k]; }
    lod.yMin = lo - 30; lod.yMax = hi + 60; lod.setHeights(map, W, gLo, gHi);
    return lod;
  };
  const oldL = make(), newL = make();
  // the window's own land and water against the pyramid (the eye's height hc and the culling trust it within 60 m over, 30 m under)
  { const P = newL._pyr, f = P.base, cc = P.c; let up = -1e9, dn = 1e9;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const wx = home[0] + (i + 0.5) * cell, wz = home[1] + (j + 0.5) * cell, i0 = Math.floor(wx / cc - 0.5), j0 = Math.floor(wz / cc - 0.5);
      let mx = -1e9, mn = 1e9; for (let b = j0; b <= j0 + 1; b++) for (let a = i0; a <= i0 + 1; a++) { const v = f[b * P.n + a]; if (v > mx) mx = v; if (v < mn) mn = v; }
      const t = top[j * n + i]; if (t - mx > up) up = t - mx; if (t - mn < dn) dn = t - mn;
    }
    console.log(`  the window's land stands at most ${up.toFixed(1)} m over the pyramid and ${(-dn).toFixed(1)} m under it`);
    if (up > 30) fail(`${id}: the window's land stands ${up.toFixed(1)} m over the pyramid (the margin is 60)`);
    if (-dn > 25) fail(`${id}: the window's land lies ${(-dn).toFixed(1)} m under the pyramid (the margin is 30)`); }
  oldL.use3d = false;
  console.log(`${id}: global box ${oldL.yMin.toFixed(0)}..${oldL.yMax.toFixed(0)} m, window box ${newL.winMin.toFixed(0)}..${newL.winMax.toFixed(0)} m`);
  // spots: round the window's middle, eight yaws each
  const spots = [[1536, 1536], [900, 2100], [2300, 800]];
  const cases = [
    { name: 'ground 2 m, pitch 0.08', up: 2, pitch: 0.08 },
    { name: '300 m, pitch 0.35', up: 300, pitch: 0.35 },
    { name: '300 m, level', up: 300, pitch: 0 },
    { name: '300 m, looking down', up: 300, pitch: 1.45 },
    { name: '1000 m, pitch 0.35', up: 1000, pitch: 0.35 },
  ];
  for (const cs of cases) {
    let nOld = 0, nNew = 0, nFloor = 0, cOld = 0, cNew = 0, cFloor = 0, pairs = 0, coarser = 0, runs = 0, tOld = 0, tNew = 0;
    const lvOld = new Array(13).fill(0), lvNew = new Array(13).fill(0);
    for (const [sx, sz] of spots) for (let k = 0; k < 8; k++) {
      const cam = camera(sx, heightAt(sx, sz) + cs.up, sz, k * Math.PI / 4 + 0.3, cs.pitch);
      oldL.setDetail(44); let t = performance.now(); oldL.select(cam.viewProj, cam.x, cam.z); tOld += performance.now() - t;
      newL.setDetail(44); t = performance.now(); newL.select(cam.viewProj, cam.x, cam.z, cam.y); tNew += performance.now() - t;
      nOld += oldL.count; nNew += newL.count; runs++;
      levelsOf(oldL).forEach((v, i) => lvOld[i] += v); levelsOf(newL).forEach((v, i) => lvNew[i] += v);
      const ko = cracks(oldL, cam, false), kn = cracks(newL, cam); cOld += ko.bad; cNew += kn.bad; pairs += kn.pairs;
      if (cs.up <= 2) for (let i = 0; i < newL.count; i++) {      // no piece within 300 m coarser than before
        const o = i * 4, s = newL.inst[o + 2] * GRID, mx = newL.inst[o] + s / 2, mz = newL.inst[o + 1] + s / 2;
        if (Math.hypot(mx - cam.x, mz - cam.z) > 300) continue;
        const lo = levelAt(oldL, mx, mz); if (lo >= 0 && Math.floor(newL.inst[o + 3]) > lo) coarser++;
      }
      // the same at the sharpness floor (render height 546 of 1093: range0 27.5)
      newL.setDetail(44 * 546 / 875); newL.select(cam.viewProj, cam.x, cam.z, cam.y); nFloor += newL.count; cFloor += cracks(newL, cam).bad;
    }
    const mO = nOld / runs, mN = nNew / runs;
    console.log(`  ${cs.name.padEnd(24)} pieces ${mO.toFixed(0).padStart(4)} -> ${mN.toFixed(0).padStart(4)} (${(100 * (mN / mO - 1)).toFixed(0)}%), at the floor ${(nFloor / runs).toFixed(0).padStart(4)}; cracks before ${cOld}, now ${cNew}, at the floor ${cFloor}, of ${pairs} pairs; select ${(tOld / runs).toFixed(2)} -> ${(tNew / runs).toFixed(2)} ms` +
      (cs.up <= 2 ? `; nearer than 300 m and coarser: ${coarser}` : ''));
    console.log(`    by level old ${lvOld.slice(0, newL.levels).map(v => (v / runs).toFixed(0)).join(' ')} | new ${lvNew.slice(0, newL.levels).map(v => (v / runs).toFixed(0)).join(' ')}`);
    if (cNew || cFloor) fail(`${id} ${cs.name}: ${cNew + cFloor} crack mismatches`);
    if (cs.up <= 2) { if (Math.abs(mN / mO - 1) > 0.03) fail(`${id} ${cs.name}: ground pieces changed by more than 3%`); if (coarser) fail(`${id} ${cs.name}: ${coarser} near pieces coarser`); }
    if (cs.name === '300 m, pitch 0.35' && nFloor / runs > 300) fail(`${id} ${cs.name}: ${(nFloor / runs).toFixed(0)} pieces at the floor (at most 300)`);
  }
  // after the window moves: the window's box follows, still no cracks
  {
    const l = make(); l.setWindow(WORLD, home[0] + 384 * 4, home[1] - 384 * 2);
    const cam = camera(1536, heightAt(1536, 1536) + 300, 1536, 0.7, 0.35); l.setDetail(44); l.select(cam.viewProj, cam.x, cam.z, cam.y);
    const k = cracks(l, cam);
    console.log(`  after a window move: window box ${l.winMin.toFixed(0)}..${l.winMax.toFixed(0)} m, hc ${l.hc.toFixed(0)} m, ${l.count} pieces, cracks ${k.bad} of ${k.pairs}`);
    if (k.bad) fail(`${id} after a window move: ${k.bad} cracks`);
  }
}
console.log(failures ? `${failures} failed` : 'all passed');
process.exit(failures ? 1 : 0);
