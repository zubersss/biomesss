// Chooses which pieces of ground to draw, and how finely (continuous distance-dependent level of detail).
// The ground is one small grid mesh drawn many times: near the camera each copy covers a few metres with
// half-metre cells, far away a copy covers kilometres. Where two levels meet, the finer one slides its extra
// vertices onto the coarser grid (in the vertex shader), so there are no cracks and no popping.
// Runs on the CPU each frame: a few hundred nodes, no allocation.
// Distance is measured in 3D, but with one height for the whole frame (hc: how far the eye is above the highest land
// near it, plus a margin), so that the CPU's choice and the vertex shader's sliding use the same number and no cracks
// open: from 300 m up the land under the eye is drawn as coarsely as the screen can show, on the ground nothing changes.
// Each node is tested against the view with its own height range, from a min/max pyramid of the coarse world.

import { terrainDetail, lowLod } from '../core/mobile.js';
export const GRID = 16;                // quads along one side of the mesh (one quadrant of a node)
const LEAF = 16;                       // metres: size of the finest node
const LEVELS = 11;                     // node sizes 16 m .. 16384 m (13 for a world: up to 65536 m)
const MAX_INST = 3072;
// How far each level reaches, as a share of range0 doubled level by level: the levels beyond about 11 km (in the haze,
// mostly the land past a world's edge) hand over to coarser pieces sooner, so that drawing a world out to 60 km costs
// little. (Each level must still reach at least half again as far as the one before, or neighbours could differ by
// two levels and crack; and the vertex shader slides vertices by the same reach: see LOD_WGSL.)
const REACH = [1, 1, 1, 1, 1, 1, 1, 1, 1, 0.85, 0.7, 0.6, 0.5];
// (the same for the vertex shader: the reach of level l, with l a float holding a whole number)
// The land over the Sword's carved cuts (gpu/cuts.js lodCuts): up to LOD_CUTS cuts, each a capsule (kind 0: the
// distance to its segment less its half width) or a ring (kind 1: a level cut's rim). Near them the distance the
// levels go by is min(d, d * LOD_NEAR + distance to the cut): up to two levels finer, so the coarse land does not sag
// into a carved hole past its drawn rim. The metric's slope stays under 1.6, so neighbouring pieces still differ by at
// most one level (no crack). With no cut (LC[0].x = 0) it is the distance exactly as before.
export const LOD_CUTS = 8, LOD_NEAR = 0.25, LOD_CUT_K = 1.0;
export const LOD_WGSL = /* wgsl */`
@group(1) @binding(22) var<uniform> LC : array<vec4f, ${1 + 2 * 8}>;      // n, near factor, cut factor, - | per cut: x0 z0 x1 z1, r kind - -
// (the distance the levels are chosen by: in the ground plane, with the frame's one height hc = F.lod.z added)
fn lodDist(xz : vec2f) -> f32 {
  let v = xz - F.cam.xz; let d = sqrt(dot(v, v) + F.lod.z * F.lod.z);
  let n = i32(LC[0].x);
  if (n <= 0) { return d; }
  var dc = 1e9;
  for (var i = 0; i < n; i++) {
    let a = LC[1 + i * 2]; let b = LC[2 + i * 2];
    let ab = a.zw - a.xy; let t = clamp(dot(xz - a.xy, ab) / max(dot(ab, ab), 1e-6), 0.0, 1.0);
    let e = length(xz - a.xy - ab * t);
    dc = min(dc, select(max(e - b.x, 0.0), abs(e - b.x), b.y > 0.5));
  }
  return min(d, d * LC[0].y + LC[0].z * dc);
}
fn lodReach(l : f32) -> f32 {
  let r = array<f32, ${REACH.length}>(${REACH.map(x => x.toFixed(3)).join(', ')});
  return F.lod.x * exp2(l) * r[min(u32(l), ${REACH.length - 1}u)];
}
// How far a vertex of a piece slides onto the coarser grid (0..1): grid is its place in the mesh (0..${GRID}), inst the
// piece (x0, z0, cell, level + edges / 16), xz where it is. An edge whose neighbour is finer (edges: 1 west, 2 east,
// 4 north, 8 south) keeps this level's grid, which the neighbour's vertices have slid onto: no crack, whatever range0.
fn lodMorph(grid : vec2f, inst : vec4f, xz : vec2f) -> f32 {
  let l = floor(inst.w); let edges = u32(fract(inst.w) * 16.0 + 0.5);
  let range = lodReach(l);
  let held = (grid.x == 0.0 && (edges & 1u) != 0u) || (grid.x == ${GRID}.0 && (edges & 2u) != 0u) ||
             (grid.y == 0.0 && (edges & 4u) != 0u) || (grid.y == ${GRID}.0 && (edges & 8u) != 0u);
  return select(clamp((lodDist(xz) - range * F.lod.y) / (range * (1.0 - F.lod.y)), 0.0, 1.0), 0.0, held);
}`;

export class TerrainLOD {
  // world: for a place that is a world, { size (m), x0, z0: the window's corner in it }; the land is then drawn over
  // the whole world (in window coordinates, which move with the window)
  constructor(map, world = null) {
    // (a world is drawn well past its edges, the world mirrored there, so that from anywhere in it, high up too, the
    // land runs on into the haze: with 32 km the land's end showed as a band of sky under the horizon)
    this.levels = world ? LEVELS + 2 : LEVELS;
    const root = LEAF * (1 << (this.levels - 1));
    this.rootX = map.size / 2 - root / 2; this.rootZ = map.size / 2 - root / 2; this.rootSize = root;
    if (world) this.setWindow(world.size, world.x0, world.z0);
    this.range0 = 44;                  // metres within which the finest level is used; each level doubles it
    this.inst = new Float32Array(MAX_INST * 4);    // x0, z0, cell size, level + edges held / 16: finest (nearest) first
    this._tmp = new Float32Array(MAX_INST * 4); this._perLevel = new Int32Array(this.levels + 1);
    this.count = 0;
    this.yMin = -60; this.yMax = 520;
    this._stack = new Int32Array(64 * 4);
    this._planes = new Float32Array(16);           // 4 side planes of the view (a, b, c, d)
    this.tris = 0;
    this.mapSize = map.size;
    this.cut = new Float32Array(4 + 8 * LOD_CUTS); this.cut[1] = LOD_NEAR; this.cut[2] = LOD_CUT_K;   // (see LOD_WGSL; gpu/cuts.js fills it)
    this.hc = 0; this._hc2 = 0;        // this frame's height of the eye over the land near it (m), and its square
    this.use3d = true;                 // false: today's metric and one box for all (?lod3d=0, for A/B)
    this._skip = false;                // drop what lies beyond the window (measure's Costs run)
    this._pyr = null;                  // the height pyramid (setHeights)
    this._above = 0; this._tight = false;   // the eye's height over the ground under it; whether nodes use their own heights
    this.winMin = this.yMin; this.winMax = this.yMax;   // the window's land, with the box's margins
    this._gLo = 0; this._gHi = 0;      // the window's ground as loaded
    this._qLo = 0; this._qHi = 0;      // (result of _query)
    this._wx0 = 0; this._wz0 = 0; this._wSize = map.size; this._cx = 0; this._cz = 0;
    if (world) { this._wx0 = world.x0; this._wz0 = world.z0; this._wSize = world.size; }
  }
  // Keep the tested edge relationships. Apply the lower budget to the whole
  // hierarchy so the CPU and the morph in the vertex stage stay in lockstep.
  setDetail(range0) { this.range0 = terrainDetail && lowLod ? Math.min(27.5,range0) : range0; }
  // The root square centred on the world, in the coordinates of the window whose corner is at (x0, z0) in it.
  // (Every corner is a whole number of leaves: the window moves in steps of 384 m.)
  setWindow(worldSize, x0, z0) {
    const pad = (this.rootSize - worldSize) / 2; this.rootX = -x0 - pad; this.rootZ = -z0 - pad;
    this._wx0 = x0; this._wz0 = z0; this._wSize = worldSize;
    if (this._pyr) this._windowBox();
  }
  // The heights the culling and the 3D distance go by, built once at load: a min/max pyramid over the coarse world
  // (world: { size, coarse: { n, data } }), or over the map's own land for a place that is not a world: the top of
  // the land and the water on it, as the vertices stand. gLo, gHi: the window's ground as loaded (the window's box
  // never goes below or above it).
  setHeights(map, world, gLo, gHi) {
    let n, c, base;
    if (world) {
      n = world.coarse.n; c = world.size / n; base = new Float32Array(n * n);
      const f = new Float32Array(world.coarse.data.buffer, world.coarse.data.byteOffset, n * n * 4);
      // (the water's number: its depth over open water, 8192 + the thickness over lake ice, below nothing on land)
      for (let k = 0; k < n * n; k++) { const w = f[k * 4 + 1]; base[k] = f[k * 4] + (w > 0 && w < 4096 ? w : 0); }
    } else {
      n = map.n; c = map.cell; base = new Float32Array(n * n);
      const g = map.ground, ly = map.layers;
      for (let k = 0; k < n * n; k++) base[k] = g[k] + (ly ? ly[k * 4] + ly[k * 4 + 1] + ly[k * 4 + 3] : 0);
    }
    const stride = 1;
    // level 0 is the base itself (min = max); level l > 0 holds the min and max over 2^l x 2^l cells
    const lo = [null], hi = [null], size = [n];
    for (let l = 1, m = n; m > 1; l++) {
      const pm = m; m = Math.ceil(m / 2);
      const a = new Float32Array(m * m), b = new Float32Array(m * m);
      for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) {
        let mn = Infinity, mx = -Infinity;
        for (let dj = 0; dj < 2; dj++) for (let di = 0; di < 2; di++) {
          const ii = Math.min(2 * i + di, pm - 1), jj = Math.min(2 * j + dj, pm - 1);
          let vl, vh;
          if (l === 1) { vl = vh = base[(jj * n + ii) * stride]; } else { vl = lo[l - 1][jj * pm + ii]; vh = hi[l - 1][jj * pm + ii]; }
          if (vl < mn) mn = vl; if (vh > mx) mx = vh;
        }
        a[j * m + i] = mn; b[j * m + i] = mx;
      }
      lo.push(a); hi.push(b); size.push(m);
    }
    this._pyr = { n, c, base, stride, lo, hi, size };
    this._gLo = gLo; this._gHi = gHi;
    this._windowBox();
  }
  // Min and max height over the cells whose bilinear reach touches world x in [xa, xb], z in [za, zb] (clamped to the
  // world: beyond its edge the land is mirrored, and the cells at the edge are what the clamp reads). Into _qLo, _qHi.
  // (A few blocks of the level whose blocks are at least half the span: a little wider than the area, never narrower.)
  _query(xa, za, xb, zb) {
    const P = this._pyr, n = P.n, ic = 1 / P.c;
    let i0 = Math.floor(xa * ic - 0.5), i1 = Math.floor(xb * ic - 0.5) + 1, j0 = Math.floor(za * ic - 0.5), j1 = Math.floor(zb * ic - 0.5) + 1;
    i0 = i0 < 0 ? 0 : i0 > n - 1 ? n - 1 : i0; i1 = i1 < 0 ? 0 : i1 > n - 1 ? n - 1 : i1;
    j0 = j0 < 0 ? 0 : j0 > n - 1 ? n - 1 : j0; j1 = j1 < 0 ? 0 : j1 > n - 1 ? n - 1 : j1;
    const span = Math.max(i1 - i0, j1 - j0) + 1;
    let L = 0; while ((2 << L) < span) L++;
    let mn = Infinity, mx = -Infinity;
    if (L === 0) {
      const b = P.base, st = P.stride;
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const v = b[(j * n + i) * st]; if (v < mn) mn = v; if (v > mx) mx = v; }
    } else {
      const lo = P.lo[L], hi = P.hi[L], m = P.size[L];
      for (let j = j0 >> L; j <= j1 >> L; j++) for (let i = i0 >> L; i <= i1 >> L; i++) { const k = j * m + i; if (lo[k] < mn) mn = lo[k]; if (hi[k] > mx) mx = hi[k]; }
    }
    this._qLo = mn; this._qHi = mx;
  }
  // The window's box: its land in the pyramid, and the ground it was loaded with, with today's margins (-30, +60).
  _windowBox() {
    this._query(this._wx0, this._wz0, this._wx0 + this.mapSize, this._wz0 + this.mapSize);
    this.winMin = Math.min(this._qLo, this._gLo) - 30; this.winMax = Math.max(this._qHi, this._gHi) + 60;
  }
  // The eye's height over the land near it, the same for every piece this frame: the highest land of the pyramid
  // within max(1 km, 3 x the eye's height over the ground) of the eye, with the box's 60 m over it. (The window's own
  // land, finer than the pyramid's 21 m cells, stands at most 9 m over it on the three worlds, and lies 24 m under it at
  // most, as built: tools/tests/lod.test.mjs checks it.) Beyond that radius a higher hill is drawn at most about 5 %
  // coarser than true 3D distance would give. Without a pyramid, or beyond the world's edge, the box of all the land.
  _heightAbove(cx, cz, cy) {
    let ref = this.yMax; this._above = 0;
    if (this._pyr) {
      const wx = cx + this._wx0, wz = cz + this._wz0, W = this._wSize;
      if (wx >= 0 && wz >= 0 && wx <= W && wz <= W) {
        this._query(wx, wz, wx, wz);
        this._above = cy - this._qLo;
        const R = Math.max(1000, 3 * this._above);
        this._query(wx - R, wz - R, wx + R, wz + R);
        ref = this._qHi + 60;
      }
    }
    const h = cy - ref;
    return h > 0 ? h : 0;
  }
  rangeOf(level) { return this.range0 * (1 << level) * REACH[Math.min(level, REACH.length - 1)]; }
  _setPlanes(m) {
    const p = this._planes;
    // left, right, bottom, top from the rows of the view-projection matrix (column-major)
    const row = (i, s, o) => { p[o] = m[3] + s * m[i]; p[o + 1] = m[7] + s * m[4 + i]; p[o + 2] = m[11] + s * m[8 + i]; p[o + 3] = m[15] + s * m[12 + i]; };
    row(0, 1, 0); row(0, -1, 4); row(1, 1, 8); row(1, -1, 12);
    // (widened by `slack` m: while space is bent, what lies outside the view may be drawn into it; see engine)
    if (this.slack > 0) for (let o = 0; o < 16; o += 4) p[o + 3] += this.slack * Math.hypot(p[o], p[o + 1], p[o + 2]);
  }
  _visible(x0, z0, s) {
    const p = this._planes, y0 = this.yMin, y1 = this.yMax, x1 = x0 + s, z1 = z0 + s;
    for (let i = 0; i < 16; i += 4) {
      const a = p[i], b = p[i + 1], c = p[i + 2];
      if (a * (a > 0 ? x1 : x0) + b * (b > 0 ? y1 : y0) + c * (c > 0 ? z1 : z0) + p[i + 3] < 0) return false;
    }
    return true;
  }
  // The same with a node's own height range: from the pyramid where the node lies inside the world (with more room
  // where it overlaps the window: the simulation changes the land there); today's box for all of it beyond the
  // world's edges (mirrored), for a place without a pyramid, with ?lod3d=0, and with the eye under 40 m up.
  _visibleNode(x0, z0, s) {
    if (!this._tight) return this._visible(x0, z0, s);
    const wx = x0 + this._wx0, wz = z0 + this._wz0, W = this._wSize;
    if (wx < 0 || wz < 0 || wx + s > W || wz + s > W) return this._visible(x0, z0, s);
    this._query(wx, wz, wx + s, wz + s);
    let y0 = this._qLo - 30, y1 = this._qHi + 60;
    // (in the window the simulation piles sand, snow, ice and water on the land: 40 m more over it, and under it the
    // window's lowest)
    const M = this.mapSize;
    if (x0 < M && z0 < M && x0 + s > 0 && z0 + s > 0) { y1 += 40; if (this.winMin < y0) y0 = this.winMin; }
    const p = this._planes, x1 = x0 + s, z1 = z0 + s;
    for (let i = 0; i < 16; i += 4) {
      const a = p[i], b = p[i + 1], c = p[i + 2];
      if (a * (a > 0 ? x1 : x0) + b * (b > 0 ? y1 : y0) + c * (c > 0 ? z1 : z0) + p[i + 3] < 0) return false;
    }
    return true;
  }
  // Squared distance from the camera to a square: in the ground plane, plus this frame's hc squared.
  _dist2(x0, z0, s, cx, cz) {
    const dx = cx < x0 ? x0 - cx : cx > x0 + s ? cx - x0 - s : 0, dz = cz < z0 ? z0 - cz : cz > z0 + s ? cz - z0 - s : 0;
    const d2 = dx * dx + dz * dz + this._hc2, c = this.cut, n = c[0];
    if (!(n > 0)) return d2;
    // (near the Sword's carved cuts: as LOD_WGSL, taken over the square: from its middle, less half its diagonal)
    const mx = x0 + s / 2, mz = z0 + s / 2, hd = s * 0.7072;
    let dc = 1e9;
    for (let i = 0; i < n; i++) {
      const o = 4 + i * 8, ax = c[o], az = c[o + 1], bx = c[o + 2] - ax, bz = c[o + 3] - az, L2 = bx * bx + bz * bz;
      const t = L2 > 1e-6 ? Math.min(1, Math.max(0, ((mx - ax) * bx + (mz - az) * bz) / L2)) : 0;
      const e = Math.hypot(mx - ax - bx * t, mz - az - bz * t), r = c[o + 4];
      const q = c[o + 5] > 0.5 ? Math.abs(e - r) : Math.max(e - r, 0);
      if (q < dc) dc = q;
    }
    const d = Math.sqrt(d2), de = Math.min(d, d * c[1] + c[2] * Math.max(dc - hd, 0));
    return de * de;
  }
  // (a piece is the square of a node one level down, s across; that node's neighbour of the same size is drawn finer
  // exactly when it lies within the finer level's range: then this piece's edge facing it must not slide)
  _emit(x0, z0, s, level) {
    if (this.count >= MAX_INST) return;
    if (!this._visibleNode(x0, z0, s)) return;
    let edges = 0;
    if (level > 0) {
      const r = this.rangeOf(level - 1), r2 = r * r, cx = this._cx, cz = this._cz;
      if (this._dist2(x0 - s, z0, s, cx, cz) <= r2) edges |= 1;
      if (this._dist2(x0 + s, z0, s, cx, cz) <= r2) edges |= 2;
      if (this._dist2(x0, z0 - s, s, cx, cz) <= r2) edges |= 4;
      if (this._dist2(x0, z0 + s, s, cx, cz) <= r2) edges |= 8;
    }
    const o = this.count++ * 4, inst = this._tmp;
    inst[o] = x0; inst[o + 1] = z0; inst[o + 2] = s / GRID; inst[o + 3] = level + edges / 16;
    this._perLevel[level + 1]++;
  }

  // cy: the eye's height (none: distance in the ground plane, as before). skipBeyond: draw nothing beyond the window.
  select(viewProj, cx, cz, cy, skipBeyond = false) {
    this.hc = this.use3d && cy !== undefined ? this._heightAbove(cx, cz, cy) : 0;
    this._hc2 = this.hc * this.hc; this._skip = !!skipBeyond; this._cx = cx; this._cz = cz;
    // (each node's own heights only pay off with the eye some way up: on the ground nearly every node is in view)
    this._tight = this.use3d && cy !== undefined && this._pyr !== null && this._above > 40;
    this._setPlanes(viewProj);
    this.count = 0; this._perLevel.fill(0);
    this._node(this.levels - 1, this.rootX, this.rootZ, cx, cz);
    // Draw the near (fine) pieces first: what lies behind them is then thrown away before it is shaded.
    const start = this._perLevel, tmp = this._tmp, inst = this.inst;
    for (let l = 1; l <= this.levels; l++) start[l] += start[l - 1];
    for (let i = 0; i < this.count; i++) {
      const o = i * 4, d = start[tmp[o + 3] | 0]++ * 4;
      inst[d] = tmp[o]; inst[d + 1] = tmp[o + 1]; inst[d + 2] = tmp[o + 2]; inst[d + 3] = tmp[o + 3];
    }
    this.tris = this.count * GRID * GRID * 2;
    return this.count;
  }
  // Returns false when the node lies wholly beyond this level's range (its parent must draw that area).
  _node(level, x0, z0, cx, cz) {
    const s = LEAF * (1 << level);
    const d2 = this._dist2(x0, z0, s, cx, cz);
    const r = this.rangeOf(level);
    if (d2 > r * r) return false;
    if (this._skip && (x0 >= this.mapSize || z0 >= this.mapSize || x0 + s <= 0 || z0 + s <= 0)) return true;
    if (!this._visibleNode(x0, z0, s)) return true;
    const h = s / 2;
    if (level === 0) { this._emit(x0, z0, h, 0); this._emit(x0 + h, z0, h, 0); this._emit(x0, z0 + h, h, 0); this._emit(x0 + h, z0 + h, h, 0); return true; }
    const rf = this.rangeOf(level - 1);
    if (d2 > rf * rf) { this._emit(x0, z0, h, level); this._emit(x0 + h, z0, h, level); this._emit(x0, z0 + h, h, level); this._emit(x0 + h, z0 + h, h, level); return true; }
    if (!this._node(level - 1, x0, z0, cx, cz)) this._emit(x0, z0, h, level);
    if (!this._node(level - 1, x0 + h, z0, cx, cz)) this._emit(x0 + h, z0, h, level);
    if (!this._node(level - 1, x0, z0 + h, cx, cz)) this._emit(x0, z0 + h, h, level);
    if (!this._node(level - 1, x0 + h, z0 + h, cx, cz)) this._emit(x0 + h, z0 + h, h, level);
    return true;
  }
}
