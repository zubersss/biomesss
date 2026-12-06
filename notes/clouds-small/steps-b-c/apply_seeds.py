# Step B, the seeds' part: room for the bodies after the grid's seeds, the cells whose cloud is off as a body.
import sys
root = sys.argv[1]
p = root + '/src/gpu/cloudseeds.js'
s = open(p).read()
def rep(a, b, n=1):
    global s
    assert s.count(a) == n, (a, s.count(a))
    s = s.replace(a, b)
rep("export const SEED_FLOATS = 8, SEED_COUNT = SEED_GRID * SEED_GRID;",
    "export const SEED_FLOATS = 8, SEED_COUNT = SEED_GRID * SEED_GRID;\n"
    "// The clouds the powers have taken off the grid, the BODIES (gpu/cloudbodies.js): at most this many at once. Their\n"
    "// numbers (the same eight) stand after the grid's seeds in `data` and in the GPU's buffer.\n"
    "export const FREE_MAX = 48;")
rep("    this.data = new Float32Array(SEED_COUNT * SEED_FLOATS);",
    "    this.data = new Float32Array((SEED_COUNT + FREE_MAX) * SEED_FLOATS);\n"
    "    // (the bodies: how many there are now; the cells whose cloud is off as one (its slot + 1); the seeds changed out\n"
    "    // of turn, for the engine to send; the layer's base over the land, m)\n"
    "    this.nFree = 0; this.freed = new Int16Array(SEED_COUNT); this.touched = []; this.bodies = null; this.baseM = 70;")
# one(): a freed cell holds nothing
rep("d[o + 6] = deck; d[o + 7] = lump;\n  }",
    "d[o + 6] = deck; d[o + 7] = lump;\n"
    "    if (this.freed[q]) d[o + 4] = 0;                       // (its cloud is off as a body: cloudbodies.js)\n  }")
rep("  all() { for (let q = 0; q < SEED_COUNT; q++) this.one(q); this.dirty0 = 0; this.dirty1 = SEED_COUNT; this.band(); }",
    "  all() { for (let q = 0; q < SEED_COUNT; q++) this.one(q); this.dirty0 = 0; this.dirty1 = SEED_COUNT; this.band(); }\n"
    "  // A seed changed out of turn (a cloud taken off the grid, a cell left empty): the engine sends it this frame.\n"
    "  touch(q) { this.touched.push(q); }\n"
    "  // The cell a body left: empty as a burnt one, for the weather's own cloud to grow in over some minutes.\n"
    "  emptied(q) {\n"
    "    const had = this.burn[q] > 0 || this.gather[q] > 0; this.burn[q] = 1; this.gather[q] = 0;\n"
    "    if (!had) this.marked++;\n"
    "    this._at[q] = this.clock; this.one(q); this.touch(q);\n"
    "  }\n"
    "  // How far the land lifts a cloud's base at a spot of the drifting frame (as one() has it: `follow`), and the\n"
    "  // lowest a base may stand there against the layer's (14 m clear of the land's mean).\n"
    "  liftAt(fx, fz) {\n"
    "    if (!this.landAt) return 0;\n"
    "    return clamp(this.landAt(mod(fx + this.drift[0], SEED_PERIOD), mod(fz + this.drift[1], SEED_PERIOD)) - this.land0, -this.follow[0], this.follow[1]);\n"
    "  }\n"
    "  floorAt(fx, fz) {\n"
    "    if (!this.landAt) return 14 - this.baseM;\n"
    "    return this.landAt(mod(fx + this.drift[0], SEED_PERIOD), mod(fz + this.drift[1], SEED_PERIOD)) - this.land0 + 14 - this.baseM;\n"
    "  }")
rep("    for (let q = 0, o = 0; q < SEED_COUNT; q++, o += SEED_FLOATS) if (d[o + 4] > 0.004) { lo = Math.min(lo, d[o + 5]); hi = Math.max(hi, d[o + 5] + d[o + 3]); }",
    "    for (let q = 0, o = 0, n = SEED_COUNT + this.nFree; q < n; q++, o += SEED_FLOATS) if (d[o + 4] > 0.004) { lo = Math.min(lo, d[o + 5]); hi = Math.max(hi, d[o + 5] + d[o + 3]); }")
rep("    out[0] = lo; out[1] = hi; return out;\n  }",
    "    // (and the bodies within reach)\n"
    "    for (let k = 0, o = SEED_COUNT * SEED_FLOATS; k < this.nFree; k++, o += SEED_FLOATS) {\n"
    "      if (d[o + 4] <= 0.004) continue;\n"
    "      let dx = d[o] - x, dz = d[o + 1] - z; dx -= SEED_PERIOD * Math.round(dx / SEED_PERIOD); dz -= SEED_PERIOD * Math.round(dz / SEED_PERIOD);\n"
    "      if (Math.max(Math.abs(dx), Math.abs(dz)) < R + d[o + 2]) { lo = Math.min(lo, d[o + 5]); hi = Math.max(hi, d[o + 5] + d[o + 3]); }\n"
    "    }\n"
    "    out[0] = lo; out[1] = hi; return out;\n  }")
rep("  reset() { this.burn.fill(0); this.gather.fill(0); this.marked = 0; this.storms.fill(0); this.all(); }",
    "  reset() { if (this.bodies) this.bodies.reset(); this.freed.fill(0); this.burn.fill(0); this.gather.fill(0); this.marked = 0; this.storms.fill(0); this.all(); }")
open(p, 'w').write(s)
print('seeds patched')
