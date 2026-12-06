# Step B, the rest: the seed map looks at the bodies, the body follows fast while they move, the engine steps and
# sends them, the air aim's mirror, the game's hook.
import sys
root = sys.argv[1]
def patch(path, pairs):
    p = root + '/' + path
    s = open(p).read()
    for a, b in pairs:
        assert s.count(a) == 1, (path, a[:70], s.count(a))
        s = s.replace(a, b)
    open(p, 'w').write(s)
    print('patched', path)

patch('src/gpu/wgsl/cloudbody.js', [
("""  for (var dj = -1; dj <= 1; dj++) {
    for (var di = -1; di <= 1; di++) {
      let q = ((c.y + dj + SG) % SG) * SG + ((c.x + di + SG) % SG);
""",
"""  // (the nine cells round the spot, then the clouds the powers have taken off the grid, the bodies: as many as there
  // are, none on an idle frame. gpu/cloudbodies.js; their count is the whole part of CP.cutK[1].w)
  let nB = i32(CP.cutK[1].w);
  for (var n = 0; n < 9 + nB; n++) {
    {
      var q = SG * SG + n - 9;
      if (n < 9) { q = ((c.y + n / 3 - 1 + SG) % SG) * SG + ((c.x + n % 3 - 1 + SG) % SG); }
"""),
("""  rate = max(rate, min(ed.x + ed.y, 1.0) * (1.0 - exp(-adt / 1.5)));
""",
"""  rate = max(rate, min(ed.x + ed.y, 1.0) * (1.0 - exp(-adt / 1.5)));
  // (while the powers move clouds about (gpu/cloudbodies.js: the half in CP.cutK[1].w) the body follows the seed map
  // within a second: real cloud is where a pushed cloud is, and gone from where it was)
  rate = max(rate, step(0.25, fract(CP.cutK[1].w)) * (1.0 - exp(-adt / 0.6)));
"""),
])
patch('src/gpu/sim.js', [
("size: SEED_COUNT * SEED_FLOATS * 4, usage:", "size: (SEED_COUNT + FREE_MAX) * SEED_FLOATS * 4, usage:"),
])
import re
p = root + '/src/gpu/sim.js'; s = open(p).read()
m = re.search(r"import \{([^}]*)\} from './cloudseeds.js';", s)
assert m and 'FREE_MAX' not in m.group(1), 'sim.js import'
s = s.replace(m.group(0), "import {" + m.group(1).rstrip() + ", FREE_MAX } from './cloudseeds.js';"); open(p, 'w').write(s)

patch('src/gpu/engine.js', [
("import { CloudSeeds, SEED_COUNT, SEED_FLOATS, SEED_PERIOD } from './cloudseeds.js';",
 "import { CloudSeeds, SEED_COUNT, SEED_FLOATS, SEED_PERIOD } from './cloudseeds.js';\nimport { CloudBodies, FORCE_FLOATS, FORCE_MAX } from './cloudbodies.js';"),
("    this.cloudCuts = new Float32Array(2 * 8);",
 "    // (the powers' forces on the clouds as bodies, world m: game/cloudpush.js writes them each frame; cloudbodies.js)\n"
 "    this.cloudForces = new Float32Array(FORCE_MAX * FORCE_FLOATS); this.cloudForceN = 0; this._bodiesSent = 0;\n"
 "    this.cloudCuts = new Float32Array(2 * 8);"),
("      if (!sd || sd.place !== cl) sd = this.cloudSeeds = new CloudSeeds(cl);",
 "      if (!sd || sd.place !== cl) { sd = this.cloudSeeds = new CloudSeeds(cl); new CloudBodies(sd); this._bodiesSent = 0; }"),
("    sd.step(scene.dt || 1 / 30, dr[0], dr[1]);\n",
 "    sd.step(scene.dt || 1 / 30, dr[0], dr[1]);\n"
 "    // (the clouds the powers push about: stepped here, on the CPU; nothing when no force acts and none is out)\n"
 "    const bd = sd.bodies; sd.baseM = this.cloudBaseM;\n"
 "    bd.step((scene.dt || 1 / 30) * Math.min(scene.pace ?? 1, 3), this.cloudForces, this.cloudForceN);\n"),
("      sd.dirty0 = sd.dirty1 = 0;\n    }\n",
 "      sd.dirty0 = sd.dirty1 = 0;\n    }\n"
 "    // (the seeds changed out of turn, and the bodies' own numbers after the grid's while any moves)\n"
 "    if (sd.touched.length) { for (const t of sd.touched) q.writeBuffer(buf, t * SEED_FLOATS * 4, D.buffer, D.byteOffset + t * SEED_FLOATS * 4, SEED_FLOATS * 4); sd.touched.length = 0; }\n"
 "    const nb2 = Math.max(bd.n, this._bodiesSent);\n"
 "    if (nb2 > 0 && (bd.moved || bd.n !== this._bodiesSent)) { q.writeBuffer(buf, SEED_COUNT * SEED_FLOATS * 4, D.buffer, D.byteOffset + SEED_COUNT * SEED_FLOATS * 4, nb2 * SEED_FLOATS * 4); this._bodiesSent = bd.n; }\n"),
("    cp[38] = under;\n",
 "    cp[38] = under;\n"
 "    cp[39] = bd.n + (bd.quick > 0 ? 0.5 : 0);     // (the bodies: how many the seed map looks at; + a half while the body follows fast)\n"),
])
patch('src/game/airaim.js', [
("import { SEED_GRID, SEED_CELL, SEED_PERIOD, SEED_FLOATS } from '../gpu/cloudseeds.js';",
 "import { SEED_GRID, SEED_CELL, SEED_PERIOD, SEED_FLOATS, SEED_COUNT } from '../gpu/cloudseeds.js';"),
("""  for (let j = cj - 1; j <= cj + 1; j++) for (let i = ci - 1; i <= ci + 1; i++) {
    const o = (mod(j, SEED_GRID) * SEED_GRID + mod(i, SEED_GRID)) * SEED_FLOATS;
""",
"""  // (the nine cells round the point, then the clouds the powers have taken off the grid: gpu/cloudbodies.js)
  for (let n = 0, nn = 9 + (seeds.nFree || 0); n < nn; n++) {
    const o = (n < 9 ? mod(cj + ((n / 3) | 0) - 1, SEED_GRID) * SEED_GRID + mod(ci + n % 3 - 1, SEED_GRID) : SEED_COUNT + n - 9) * SEED_FLOATS;
"""),
])
patch('src/main.js', [
("import { Powers, NAMES, sizeLabel, benchArea, SWORD } from './game/powers.js';",
 "import { Powers, NAMES, sizeLabel, benchArea, SWORD, MIST } from './game/powers.js';\nimport { CloudPush } from './game/cloudpush.js';"),
("const powers = new Powers(brushes);",
 "const powers = new Powers(brushes);\nconst cloudPush = new CloudPush();      // (the powers' forces on the clouds as bodies: game/cloudpush.js)"),
("window.__game = { play:", "window.__game = { cloudPush, play:"),
])
p = root + '/src/main.js'; s = open(p).read()
i = s.index("  const hint = powers.update(dt, input, player,"); j = s.index("\n", i)
s = s[:j + 1] + "  cloudPush.update(dt, powers, world, engine, camera, MIST);     // (what the clouds are pushed by this frame: right after the powers)\n" + s[j + 1:]
open(p, 'w').write(s); print('patched src/main.js hook')
