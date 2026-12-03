// Chooses which pieces of ground to draw, and how finely (continuous distance-dependent level of detail).
// The ground is one small grid mesh drawn many times: near the camera each copy covers a few metres with
// half-metre cells, far away a copy covers kilometres. Where two levels meet, the finer one slides its extra
// vertices onto the coarser grid (in the vertex shader), so there are no cracks and no popping.
// Runs on the CPU each frame: a few hundred nodes, no allocation.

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
export const LOD_WGSL = /* wgsl */`
fn lodReach(l : f32) -> f32 {
  let r = array<f32, ${REACH.length}>(${REACH.map(x => x.toFixed(3)).join(', ')});
  return F.lod.x * exp2(l) * r[min(u32(l), ${REACH.length - 1}u)];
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
    this.inst = new Float32Array(MAX_INST * 4);    // x0, z0, cell size, level: finest (nearest) pieces first
    this._tmp = new Float32Array(MAX_INST * 4); this._perLevel = new Int32Array(this.levels + 1);
    this.count = 0;
    this.yMin = -60; this.yMax = 520;
    this._stack = new Int32Array(64 * 4);
    this._planes = new Float32Array(16);           // 4 side planes of the view (a, b, c, d)
    this.tris = 0;
  }
  setDetail(range0) { this.range0 = range0; }
  // The root square centred on the world, in the coordinates of the window whose corner is at (x0, z0) in it.
  // (Every corner is a whole number of leaves: the window moves in steps of 384 m.)
  setWindow(worldSize, x0, z0) { const pad = (this.rootSize - worldSize) / 2; this.rootX = -x0 - pad; this.rootZ = -z0 - pad; }
  rangeOf(level) { return this.range0 * (1 << level) * REACH[Math.min(level, REACH.length - 1)]; }

  _setPlanes(m) {
    const p = this._planes;
    // left, right, bottom, top from the rows of the view-projection matrix (column-major)
    const row = (i, s, o) => { p[o] = m[3] + s * m[i]; p[o + 1] = m[7] + s * m[4 + i]; p[o + 2] = m[11] + s * m[8 + i]; p[o + 3] = m[15] + s * m[12 + i]; };
    row(0, 1, 0); row(0, -1, 4); row(1, 1, 8); row(1, -1, 12);
  }
  _visible(x0, z0, s) {
    const p = this._planes, y0 = this.yMin, y1 = this.yMax, x1 = x0 + s, z1 = z0 + s;
    for (let i = 0; i < 16; i += 4) {
      const a = p[i], b = p[i + 1], c = p[i + 2];
      if (a * (a > 0 ? x1 : x0) + b * (b > 0 ? y1 : y0) + c * (c > 0 ? z1 : z0) + p[i + 3] < 0) return false;
    }
    return true;
  }
  // Squared distance in the ground plane from the camera to a square.
  _dist2(x0, z0, s, cx, cz) {
    const dx = cx < x0 ? x0 - cx : cx > x0 + s ? cx - x0 - s : 0, dz = cz < z0 ? z0 - cz : cz > z0 + s ? cz - z0 - s : 0;
    return dx * dx + dz * dz;
  }
  _emit(x0, z0, s, level) {
    if (this.count >= MAX_INST) return;
    if (!this._visible(x0, z0, s)) return;
    const o = this.count++ * 4, inst = this._tmp;
    inst[o] = x0; inst[o + 1] = z0; inst[o + 2] = s / GRID; inst[o + 3] = level;
    this._perLevel[level + 1]++;
  }

  select(viewProj, cx, cz) {
    this._setPlanes(viewProj);
    this.count = 0; this._perLevel.fill(0);
    this._node(this.levels - 1, this.rootX, this.rootZ, cx, cz);
    // Draw the near (fine) pieces first: what lies behind them is then thrown away before it is shaded.
    const start = this._perLevel, tmp = this._tmp, inst = this.inst;
    for (let l = 1; l <= this.levels; l++) start[l] += start[l - 1];
    for (let i = 0; i < this.count; i++) {
      const o = i * 4, d = start[tmp[o + 3]]++ * 4;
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
    if (!this._visible(x0, z0, s)) return true;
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
