# Plan for round 1 (from build 227): the performance packages

Made by the perf-plan workflow (planner -> critic -> final) from the phone report of build 222 and the four-lens analysis
of it (`tools/workflows/phone-findings.md`, each finding checked by a sceptic). Each package is worked by its own cloud
session on branch `ccr-b27f577a-uc4k9k-<name>`, reviewed adversarially and merged by the coordinator in the merge order.
A quality round (from the quality audit) follows in its own section once planned.

**Merge order:** governor -> sim-tiles -> land-lod -> ground-shader -> plants-folk -> window-move -> measure

## Why this split

The 34 verified findings are grouped into seven packages, split by the files they touch so they can run in parallel. Three packages carry the headline gains on the phone's two heavy cases:
- land-lod for the 300 m flight view: the terrain pieces roughly halve.
- sim-tiles for the simulation: about 0.7-1.0 ms in dry weather.
- ground-shader for the ground's per-pixel cost.

The other four support them:
- governor gives back every saved ms as sharpness and owns the new far costs through knobs.
- plants-folk gives those knobs something to act on and cuts page work.
- window-move removes most of the flight hitches.
- measure makes the next Quick check truthful and adds a Costs run.

Shared files are split by function or line range. In engine.js:
- governor: none.
- sim-tiles: line 295.
- land-lod: 52-60, 134-137, 300, a new line before 316, 316, 331.
- ground-shader: 138-146, 171-181, 288, a new line after 289, 393, 603-606.
- plants-folk: a new line after 336, and 424-451 except 434.
- window-move: 475-498.
- measure: mark lines at the top of frame(), after 383, before 456 and around 463.

In main.js:
- governor: 189-204 and 563.
- plants-folk: one line before 225.
- measure: 231-234, the frame() marks, 481-484 and startBenchmark.
- window-move: followWindow.

In sim.js, sim-tiles owns the structure, stepping, reset and destroy; window-move owns makeRect/writeRect, shift through _restore, and addFuel, plus one line after 237. In painted.js, land-lod owns only vs; ground-shader owns the rest. In flowers.js, window-move owns only shift().

How each point of the critic's review is answered:
1. Motion rule in flight: the inconclusive threshold scales with height (max(40 m, 0.5 x above), 30 deg turn, or a cast), so cruising at 300 m and 30-77 m/s (about 32-82 m per trial) can still be judged. A governor.test flight scenario proves it, and overloaded step-downs are kept without being learned.
2. sim-5 and ping-pong: count GROUND runs, not frames, and skip the G/E writes only after two quiet runs, when both copies are equal. Reset on casts, off changes, reset, shift and schedule change. The DRY class uses the same two-run rule, and its tile words are ping-ponged through build().
3. u[87] reading 0: the crown wash uses max(F.fine.w, 1.0), so the look is unchanged until plants-folk writes treeLetGo. ground-shader merges before plants-folk.
4. Texture limit: request min(24, adapter), check per pipeline layout, allow 17 only for terrain when granted, choose the path at run time, keep the full 16-texture fallback (?tex16), and update BRIEF. The bake is not shipped if this container cannot test 17.
5. wake() safety: counter-only, no GPU access, safe before load and idempotent. window-move calls this.wake?.(), so merge order cannot break it.
6. destroy ownership: sim-tiles owns Sim.destroy, a generic sweep of fields, this.scratch, this._moveRes and shiftUBO; window-move only fills those dicts. ground-shader owns FarLight.destroy and its engine.destroy line.
7. Far-light ran flag: encode calls timer.compute only when it really encodes, so idle frames leave ran false and ms 0. measure passes the ran flags to the bench, so per-run averages are not diluted.
8. RES_STEPS hand-off: values and length stay frozen. knobs.js receives RES_STEPS as resSteps, setResolution keeps its signature, and _fitCanvas keys on level index >= 5.
9. Step-up ranking: loss / max(gain, 0.05) both ways. Step-down takes the lowest; step-up takes the highest among knobs that fit the headroom, so knobs that save nothing sink.
10. measure's size and length: trimmed to existing draw-skip switches plus a far-light slot, 1 s ABBA blocks in two quads, a ground leg and a 300 m hold, at most 4 min. The Quick check's broken parts block is simply removed.
11. land-lod's fallback and acceptance: a single per-frame hc keeps the vertex morph equal to the CPU choice. Per-node bounds are used only for culling, with the global box kept for window, mirrored and pyramid-less nodes. ?lod3d=0 gives A/B. lod.test.mjs counts pieces and mirrors LOD_WGSL to prove there are no cracks; pictures and window-shift tests follow.
12. gov-7: not deferred. It sits in land-lod, at levels 5-6 only, skipped under readback and tested with ?present=canvas, because the phone spends 92 % of its time at the floor, where it is worth about 0.34 ms.

Rules for every package:
- Every perf change is checked with before/after pictures at 1204x540.
- No package raises phone cost without a governor knob: land-lod only lowers detail (range0 is unchanged at full render height); fades use geometry, not alpha; the bake replaces point loads; the overload jump only lowers; remembered levels are clamped.
- The refuted findings pic-3, pic-7, pic-9, sim-6 and sim-8 are not planned.
- pic-10 is addressed through the plants (trees) and far knobs. The resolution floor of 0.5 stays, because a lower step is a look decision for the quality round.

Honest gains, sized by the sceptic: ground about 17.4 -> 13.5-15.5 ms of work at full clock; flight at 300 m about 23.4 -> 16.5-20 ms, plus 1-3 ms tradable through knobs; move hitches about 20-25 ms shorter, and the first move up to 120 ms shorter. The prairie ground will still be over the cap of 11. The next round should be chosen from the Costs table (ground fragment content, sky, flower and grass vertex work), and the quality round must not add cost.

## Package `governor` (size L)

**Goal.** Make the governor trust its clock, recover from overload in seconds rather than one step a second, rank steps by look lost per ms saved, judge trials fairly in flight, remember settled levels per place, and give it knobs for the far costs that grew (trees, far groves, far land detail, far folk).

**Findings:** gov-1, gov-3, gov-5, gov-6, gov-8, cpu-4, pic-10, sim-3  
**Depends on (merge order):** none

**Tasks**

1. governor.js workSample (105-111): keep a ring of the last 16 valid (>0) reference readings. lastRef = their mean; ref = min(ref, mean16). This replaces the 0.7/0.3 average and the 0.02 creep at 109. Add getters `ref` and `clock` (ref/lastRef).
2. governor.js reference-anomaly and cap guards (gov-1 d): keep 3 s medians of lastRef and of busy. When lastRef rises more than 25 % above its median while busy stays within 10 %, hold lastRef (the reading is not accepted); this blocks the false step-up under the time power. In _trialWork (176-227, cap cut at 186), never lower cap from a step-up trial during which that condition held. Extend a trial by 30 frames when clock < 0.85 x its 60 s maximum (DVFS lag).
3. governor.js context: add setContextSource(fn). Once per update the governor calls fn(ctx) with one reused object {above, x, z, yaw, casting, place}; no allocation. Motion-scaled inconclusive rule: a trial is inconclusive when, during it, the camera moved more than max(40 m, 0.5 x above), turned more than 30 deg, or a cast began. Then the step is put back, uselessFor is not doubled and nothing is learned. While work > 1.4 x cap, a step-down is kept but its saving is not learned.
4. governor.js ranking (gov-3, gov-5): _stepDown (309-331) picks the lowest loss / max(learned gain, 0.05). _stepUpWork (163-174) picks the highest loss / max(gain, 0.05) among knobs whose learned cost fits the headroom. uselessFor doubling (214) only after conclusive trials.
5. governor.js overload jump (gov-6 part c, cpu-4): when work > 1.4 x cap and no trial is running, step the knob with the best loss per ms by up to 3 levels at once. For resolution, jump to the level whose pixels fit: MP x cap x fill / work, rounded to the next RES_STEPS level. Judge it after 4 settle + 12 measure frames.
6. governor.js remembered levels (cpu-4, gov-6 per place only): when ctx.place changes, save the current levels to localStorage key `biomesss.levels.<place>.<KNOBS_VERSION>` (inside try/catch) and load the new place's levels, clamped to at most 3 steps below each knob's default. Disabled under ?nogov, ?res, ?sched, during any benchmark, when gpu.software, and while `benching` is true, unless ?govmem=1 (tests). Add resetLevels() (back to defaults, clears this place's key) and a `benching` flag (no trials, no saving).
7. New src/core/knobs.js exporting KNOBS_VERSION and addKnobs(governor, engine, {params, resSteps}). It holds the table now at main.js 194-202, with the same levels, losses and kinds for resolution (levels = resSteps.length), particles, simulation and clouds. plants also sets engine.treeLetGo = [1, 1.25, 1.6, 2][level] next to plantReach. New 'far' knob (kind 'work', levels 0-2): apply sets engine.landDetail = [1, 0.8, 0.65], engine.groveReach = [1, 0.6, 0.35] and engine.farFolk = [0, 1, 2]. Its loss per step is [3, 6] on the ground and [0.8, 2] when ctx.above > 150 m. Apply functions only set engine properties or call the existing engine.setResolution.
8. main.js 189-204: create the Governor as today; call addKnobs(governor, engine, {params, resSteps: RES_STEPS}); call setContextSource with a closure that fills ctx from camera, player, powers and the current place without allocating. Keep the ?sched/?nogov handling. main.js 563: add `play` (the place-change entry) to window.__game.
9. tools/tests/governor.test.mjs (gov-8): import the real table from src/core/knobs.js with a stub engine, and delete the copies. Add scenarios: reference x2.3 for 6 s with busy unchanged gives no step-up, an unchanged cap and nothing learned. A fixed 7 ms part of work. A knob saving -0.5 ms is tried at most twice in 3 min. A 60-frame DVFS lag never cuts the cap from a step-up trial. Start overload at 2.2 x cap gets under cap within 3 s. Flight at 300 m at 30-77 m/s: trials still conclude, and 'far' is stepped before resolution reaches its floor. Ground walking: 'far' stays at 0 while resolution has room. Remembered levels: the clamp and the skip list.
10. tools/levels-test.cjs: accept a place argument (lab and prairie). New tools/tests/place-change.js: prairie -> desert -> test -> snow in one page through __game.play with ?govmem=1. Check: no errors, one level key per place, the grey test place unchanged, and engine.destroy leaves no validation errors.

**Files owned**

- src/core/governor.js
- src/core/knobs.js (new)
- src/main.js lines 189-204 (governor creation and knob table) and line 563 (window.__game)
- tools/tests/governor.test.mjs
- tools/levels-test.cjs
- tools/tests/place-change.js (new)
- notes/governor.md

**Must not touch**

- src/gpu/* (engine.js included; knobs only set engine properties)
- src/main.js outside 189-204 and 563 (calibration 221-230, onResult 231-234, frame(), followWindow, startBenchmark)
- src/core/bench.js, src/game/benchscript.js
- src/gpu/terrainlod.js, src/gpu/plants.js, folk files

**Interfaces.** knobs.js exports `KNOBS_VERSION` and `addKnobs(governor, engine, {params, resSteps})`.
Engine properties set by the knobs and read by other packages with `??` defaults: engine.plantReach (existing), engine.treeLetGo (1|1.25|1.6|2), engine.landDetail (1|0.8|0.65), engine.groveReach (1|0.6|0.35), engine.farFolk (0|1|2).
Governor API: governor.ref (full-clock reference ms, read by measure), governor.clock, governor.setContextSource(fn(ctx)) with ctx = {above, x, z, yaw, casting, place}, governor.resetLevels(), governor.benching (bool).
Also: window.__game.play, and the URL switch ?govmem=1.

**Acceptance**

- node tools/tests/governor.test.mjs: every old and new scenario passes. grep shows no knob table copied into the test (it imports src/core/knobs.js).
- node tools/levels-test.cjs on lab and on prairie: knobs step down and recover, no errors.
- node tools/phys.cjs tools/tests/place-change.js --url "?place=prairie&govmem=1" --out <dir>/pc.png --w 1204 --h 540: all four places load in one page; localStorage holds biomesss.levels.<place>.<KNOBS_VERSION> for each; no validation errors.
- node tools/tests/flight.test.mjs and node tools/tests/powers.test.mjs pass.
- node tools/bench-dry.cjs check, then with "&benchplace=snow" and "&benchplace=desert": each ends 'errors: none'.
- Pictures at 1204x540 before/after (?place=prairie&nogov default view, views-high.js): identical, since level 0 is unchanged.

**Expected gain.** 0 ms of work directly. Start view: overload drops from about 11 s to about 3 s. The cap stays at 11 instead of being cut to 8.1 by the time power. In flight, 1-3 ms becomes tradable through the 'far' and 'plants' knobs (once land-lod and plants-folk read the properties) instead of all of it coming out of sharpness.

**Risks.** Wrong thresholds could cause oscillation or slow recovery; the test scenarios guard against it. A stale remembered level could survive a change in the knob table: the key includes KNOBS_VERSION, and loads are clamped to 3 steps. A context closure that allocates would add garbage: reuse ctx. Until land-lod and plants-folk merge, 'far' saves nothing and sinks through the ranking. That is harmless; learned savings live only for the session.

## Package `sim-tiles` (size L)

**Goal.** Skip the work the water and ground-mark stages do on dry and quiet tiles, bit-exactly, behind a runtime switch and an A/B harness. First move the governor's clock reference to a stage whose cost does not depend on content.

**Findings:** sim-2, sim-3, sim-4, sim-5, sim-7, sim-10  
**Depends on (merge order):** governor

**Tasks**

1. engine.js line 295: clockSlot = names.indexOf('sim: light'). Light runs every frame at every level with a fixed sun and no power loops; it must stay every frame (sim-9's light half stays deferred).
2. sim.js constructor: this.rest = true, or false when the URL has ?rest=0 (guard for node). Changing it at run time applies at the next step and calls wake().
3. sim.js declare/build (88, 93-132): per-tile class words for water depth and flux, plus the GRANULAR 'has snow' and GROUND 'some cell above 0 C' words used for melt. They are storage buffers ping-ponged like the fields, so each cycle's bind group gets the right parity. Allocate them the same way whether rest is on or off.
4. src/gpu/wgsl/sim.js water depth and water flux (sim-2): DRY class. A tile is DRY when it held no water and nothing can bring water this run. DRY tiles skip all reads; after two consecutive DRY runs (both copies equal) they also skip the writes. Full wake list, so a tile is never DRY when any of these holds: melt (GRANULAR has-snow AND GROUND warm); M.w lifted water; the window's rim tiles; springs within their radius; open portals; time/rewind; clash, spout, splash, lift; water or ice brushes over it; rain K non-zero at any texel of the tile's bilinear footprint, together with U.wind.w.
5. GROUND G/E (sim-5): writeUniforms/step count GROUND runs, not frames, since the last mark-making cast. When marksQuiet >= 2, a uniform branch skips the G and E writes (both ping-pong copies already hold the same values). The counter resets on mark-making casts, sim.off changes, reset, shift (through wake) and schedule changes.
6. sim-7: in GRANULAR and WATER_DEPTH, drop samples and loops whose result is multiplied by zero or never used. Only changes with exactly identical output.
7. wake(): counter-only. It sets the wake and quiet counters so the next two runs of every rest stage run in full. No GPU access, safe before load, idempotent. Call it in reset() (284-296), in setSchedule() (135), when step() sees sim.off differ from the last run, and when rest flips.
8. tileCensus(): returns one reused object {waterDry, waterTiles, marksQuiet}, filled from a small async readback of the tile words at most every 2 s (staging buffer created in load; mapAsync only, never a sync map). Zeros until the first result.
9. Sim.destroy (459-467): a generic sweep that destroys every GPUTexture/GPUBuffer among the Sim's own fields and inside this.scratch and this._moveRes (dicts window-move fills), plus shiftUBO.
10. Rewrite the schedule comment (37-53) with today's per-stage costs from the phone report and the rest classes (sim-10).
11. tools/tests/rest-ab.js (sim-4), all in one page with &nofolk: run about 100 steps with sim.rest = false, h.read every field (L, A, M, H, D, V, S, X, Gd, E, flowers), sim.reset(), repeat with rest = true, and compare bit-exactly. Scenarios: dry prairie; fire on snow; rain on warm ground; a spring; rewind (time); a portal; lift then drop; the window rim; burn, then compare both ping-pong copies; weightless gravity, then release; ash in 5-6.5 m/s wind; a bench sim.off toggle; a prairie window shift. Run at ?sched=0, 1 and 2 on lab, prairie, desert and snow, split so each run stays under about 250 steps.

**Files owned**

- src/gpu/sim.js: schedule comment 37-53, Field 56-73, constructor 76-82, declare 88, build 93-132, setSchedule 135, load 137-237 except the makeRect/writeRect implementations it calls, reset 284-296, destroy 459-467, writeUniforms 478-553, step 557-608, afterSubmit 611, new wake() and tileCensus() placed after step
- src/gpu/wgsl/sim.js (water depth, water flux, ground state and granular stage code)
- src/gpu/engine.js line 295 only
- tools/tests/rest-ab.js (new)
- notes/sim-tiles.md

**Must not touch**

- sim.js makeRect/writeRect/_zeros (242-283), shift through _restore (302-457), addFuel (658-684): window-move
- Light and wind stages: never skipped, never made content-dependent
- engine.js except line 295
- src/core/governor.js, src/main.js, src/core/bench.js

**Interfaces.** sim.wake(): no arguments, counter-only, safe before load. window-move calls this.wake?.() at the end of shift, _restore, writeRect and addFuel.
sim.rest (boolean, runtime): measure's Costs run toggles it as the 'rest' part. URL switch ?rest=0.
sim.tileCensus() returns the reused {waterDry, waterTiles, marksQuiet}; measure prints it.
this.scratch (the existing dict that engine.shift reads as sim.scratch['rgba8unorm']) and this._moveRes hold GPU objects that Sim.destroy sweeps; window-move fills them.
engine.clockSlot now names 'sim: light'. The governor's 16-reading mean smooths it, and the bench keeps reading ms[clockSlot].

**Acceptance**

- node tools/phys.cjs tools/tests/rest-ab.js --url "?place=<lab|prairie|desert|snow>&nogov&nofolk&sched=<0|1|2>" --out <dir>/ab.png --w 1204 --h 540: every field is bit-identical between rest off and rest on in every scenario.
- Census on dry prairie after 3 runs: at least 80 % of water tiles are DRY, and marksQuiet >= 2 with no casts.
- At ?sched=0 and ?sched=2, sand.js, snow.js, water.js, level.js, fire.js, powers-phys.js, world-keep.js and folk-act.js finish without errors and match their before-pictures.
- node tools/tests/powers.test.mjs and node tools/tests/governor.test.mjs pass. bench-dry check and the snow and desert rehearsals each end 'errors: none'.
- The calibration log shows the reference read from 'sim: light'. Pictures at 1204x540 (prairie, desert, snow) are identical before and after.

**Expected gain.** In dry weather on all three maps: water depth 0.75 -> about 0.03-0.17 ms, flux 0.16 -> about 0.02-0.08 ms (0.6-0.85 ms together), ground marks 0.1-0.15 ms, micro-skips at most 0.05 ms. That is about 0.7-1.0 ms of work at full clock per frame. Near zero under warm rain across the window.

**Risks.** A missed wake would freeze water or melt, which is a physics change. The A/B harness at every schedule level is the gate. Light as the reference reads noisier (0.16-0.25 ms); the governor's 16-reading mean covers it. When everything is wet, the tile-word bookkeeping must cost at most one extra read per cell. Check the wet scenario uses no more passes than before.

## Package `land-lod` (size M)

**Goal.** Draw the ground mesh at the detail the screen can show: distance measured in 3D with a crack-safe height, per-node height bounds for culling, detail tied to the picture's height and to the 'far' knob, and a canvas that follows the picture at the two lowest sharpness steps.

**Findings:** pic-6, gov-4, gov-7  
**Depends on (merge order):** governor

**Tasks**

1. terrainlod.js: at load, build a CPU min/max height pyramid per node in world coordinates (from the coarse world for worlds, from map.ground for places without one), with the same 60 m top margin as today's box.
2. terrainlod.js: _visibleNode(x0, z0, s), used by select/_node, tests each node's own y-bounds. Nodes in the mirrored region beyond the world's edges, nodes overlapping the simulated window, and places without a pyramid fall back to today's global box. _visible (shared with plants and flowers through engine._seen) is unchanged.
3. terrainlod.js 3D metric: hc = max(0, camY - yRefCam), where yRefCam = max(lod.yMax, pyramid max within R = max(1 km, 3 x (camY - ground)) of the camera). _dist2 adds hc^2 to the horizontal distance squared. hc is one value per frame for every piece; it is written to u[66] (F.lod.z) and used by lodReach in LOD_WGSL, so the vertex morph equals the CPU choice and cannot crack.
4. terrainlod.js setWindow (called from engine.shift): refresh the window box from the pyramid, taking the max with the load-time map.ground value. No per-cell scan on the move frame.
5. select(viewProj, cx, cz, cy, skipBeyond): with skipBeyond (engine.parts.farLand === false), drop nodes outside the window (for measure's Costs run). The extra arguments are optional.
6. engine.js 134-137: lod creation, the pyramid, yMin/yMax. New line before 316: lod.setDetail(Math.max(20, 44 * clamp(renderH / 875, 0.6, 1) * (this.landDetail ?? 1))), where renderH is the render target's height. Line 316 passes cam.y and skipBeyond. Line 331 writes u[64] = range0, u[65] = 0.7, u[66] = hc, u[67] = 0 (kept for land-lod).
7. painted.js vs (287-312) and the vertex function of wgsl/terrain.js: the morph uses the 3D distance with F.lod.z. The landAt calls are unchanged.
8. gov-7: setResolution(level) (300) calls a new _fitCanvas(). At levels >= 5 it sets the canvas width/height to the render size, using separate canvas-size fields so this.cw/ch and the targets stay put; below 5 it goes back to full size. It acts only on a level change and is skipped when gpu.readback is set. Lines 52-60 honour the fitted size when the window resizes.
9. tools/tests/lod.test.mjs (node): count pieces at the ground and at 300 m pitch 0.35 on prairie-, desert- and snow-sized worlds, today vs new. Crack check: for every pair of adjacent selected pieces, a JS mirror of LOD_WGSL gives the same morph factor along the shared edge. ?lod3d=0 restores today's metric for A/B.

**Files owned**

- src/gpu/terrainlod.js
- src/gpu/wgsl/painted.js: the vs function only (287-312)
- src/gpu/wgsl/terrain.js: its vertex function only
- src/gpu/engine.js: lines 52-60 (canvas size), 134-137, 300 setResolution plus a new _fitCanvas method beside it, a new setDetail line before 316, line 316, line 331
- tools/tests/lod.test.mjs (new)
- notes/land-lod.md

**Must not touch**

- painted.js outside vs (LAND_WGSL/landAt, fragment code, crown wash: ground-shader)
- wgsl/terrain.js outside its vertex function
- engine.js lines 138-146, 171-181, 288-295, 336, 383, 393, 424-463, 475-498, 603-606
- RES_STEPS values and length
- src/core/governor.js, src/core/knobs.js
- plants.js and flowers.js (they keep using _visible)

**Interfaces.** Reads engine.landDetail ?? 1 (governor's 'far' knob) and engine.parts.farLand !== false (measure).
Writes F.lod: u[64] = range0, u[65] = 0.7, u[66] = hc in metres, u[67] reserved (0).
TerrainLOD.select(viewProj, cx, cz, cy, skipBeyond); _visible(x, z, s) unchanged for engine._seen.
engine.setResolution(level) keeps its signature; RES_STEPS is unchanged and knobs.js receives it as resSteps.
?lod3d=0 for A/B; works with ?present=canvas.

**Acceptance**

- node tools/tests/lod.test.mjs: at 300 m pitch 0.35, pieces about 600 -> at most 300. Ground view (2 m): pieces within +-3 % of today, and no piece within 300 m coarser than today. Zero crack mismatches.
- Pictures at 1204x540 before/after (views-high.js at 300 m and 1000 m, views-prairie.js, views-desert.js, views-snow.js, ?place=test): no cracks and no visible pop; differences limited to sub-pixel far mesh.
- world-walk.js and world-keep.js on prairie (window shifts): no cracks after a shift.
- ?present=canvas with &res=4, &res=5 and &res=6: the canvas size follows only at 5-6, and the picture keeps its shape. The readback path is unchanged.
- bench-dry check and the snow and desert rehearsals end 'errors: none'; flight.test.mjs passes.

**Expected gain.** Flight at 300 m: terrain pieces about 600 -> about 250, roughly 1.5-3 ms of picture-pass work at full clock (the vertex shader's five landAt calls and sub-pixel slivers). Ground at the sharpness floor: range0 drops to about 0.6x at render height 525, about 0.3-0.8 ms. gov-7: about 0.34 ms at level 6 (about 0.2 at level 5) in the to-screen pass.

**Risks.** Cracks if the vertex and CPU metrics differ: one global hc plus the mirror test guard against it. Coarser near hills if the conservative height is wrong: window nodes keep the global box. Each level change at 5-6 reconfigures the canvas, a small hitch on knob changes only. Morph changes could swim at the ground: check the pictures.

## Package `ground-shader` (size L)

**Goal.** Cut the ground picture's per-pixel work without changing its look: exact gates for far grass and the sky, rock and far-light terms; far land and far light read from one mipped baked texture where the device allows a 17th texture; and far light timed and counted in 'GPU at work'.

**Findings:** pic-4, pic-5, pic-2, gov-9, pic-8  
**Depends on (merge order):** land-lod

**Tasks**

1. painted.js grass from afar (pic-4): gate the ~36 integer hashes, the 4 crown hashes, the gust and the patchwork behind the exact conditions that make their contribution zero (coverage, distance band, weights). Where they still run, the output is identical.
2. painted.js (pic-5): evaluate skyBase once per ground pixel and reuse it (today about 2.5 times). Compute the rock streak only where the rock weight is > 0, and far light only where its weight is > 0.
3. painted.js crown wash (866-868) and leafy (977): scale the start as dist * F.misc.w * max(F.fine.w, 1.0), so the wash follows the tree let-go that plants-folk writes to u[87]. Today u[87] is 0 and reads as 1: no change.
4. device.js: request maxSampledTexturesPerShaderStage = min(24, the adapter's value) and expose engine.texLimit from device.limits. util.js: checkLayout per pipeline layout, against 16 for every pipeline except terrain, which may use 17 only when texLimit >= 17.
5. Bake (pic-2), shipped only if this container's adapter grants >= 17. One rgba8unorm 2d-array texture, created at load before farLight.load (engine.js 138-146). Its layers are the coarse world's .z and .w channels, with mips built on the CPU at load, plus one far-light layer (mip 0 only) written by FarLight's PACK compute pass. Add terrain binding 22 in lTerrain/bgTerrain (171-181). LAND_WGSL and the far material functions sample it with textureSampleLevel, using an explicit level 0 for the far-light layer. Keep the 16-texture path complete (no binding 22; today's point loads and far-light buffer) when texLimit < 17 or with ?tex16. If the container cannot grant 17, do not ship the bake; leave it deferred and say so.
6. Far-light timer slot (gov-9): engine.js 288 appends 'pass: far light' to the names; a new line after 289 sets this._tFarLight. Line 393 becomes this.farLight.encode(enc, sky.sunDir, false, this.timer, this._tFarLight). encode(enc, sunDir, now = false, timer = null, slot = -1) passes timer.compute(slot) as timestampWrites only when it really encodes. On idle frames it does not call compute(), so ran stays false and ms stays 0.
7. farlight.js: add FarLight.destroy() (buffers, bake views) and the matching line in engine.destroy (603-606).
8. BRIEF.md, 'Rules of this kind of phone': add one line saying the terrain shader may bind a 17th sampled texture only when device.limits grants it, with the 16-texture path kept.
9. tools/tests/ground-gates.js: pictures, plus a count of texture reads and hashes per ground pixel by path (near, edge, beyond), taken from the WGSL.

**Files owned**

- src/gpu/wgsl/painted.js except the vs function (287-312)
- src/gpu/wgsl/terrain.js except its vertex function
- src/gpu/farlight.js and its WGSL
- src/gpu/device.js
- src/gpu/util.js
- src/gpu/landbake.js (new, only if the bake ships)
- src/gpu/engine.js: lines 138-146, 171-181, 288 (timer names), a new line after 289, 393, 603-606
- BRIEF.md (one line)
- tools/tests/ground-gates.js (new)
- notes/ground-shader.md

**Must not touch**

- painted.js vs (land-lod)
- src/gpu/terrainlod.js
- src/gpu/timer.js (measure's; use timer.compute as it is)
- engine.js lines 52-60, 134-137, 295, 300, 316, 331, 336, 424-451, 456-463, 475-498
- plants.js (tree and grove shaders)
- src/gpu/sim.js

**Interfaces.** Reads F.fine.w (u[87], written by plants-folk as engine.treeLetGo; 0 until then) as max(F.fine.w, 1.0) for the crown wash.
landAt and LAND_WGSL keep their signatures (land-lod's vs, plants and folk call them).
engine.texLimit (number), printed in measure's census line.
engine._tFarLight slot; farLight.encode(enc, sunDir, now = false, timer = null, slot = -1).
Terrain binding 22 exists only on the 17-texture path; ?tex16 forces the fallback. timer.compute(i) is used unchanged.

**Acceptance**

- Pictures at 1204x540 before/after (views-prairie, views-high at 300 m and 1000 m, views-desert, views-snow, views-far, ?place=test): max per-pixel difference <= 2/255 from the gates. The bake's filtering of far land is shown side by side and described.
- node tools/phys.cjs tools/tests/ground-gates.js: hashes per far-grass pixel about 36 -> at most 12 where gated; skyBase evaluations per pixel about 2.5 -> 1.
- The log shows the adapter's and the device's maxSampledTexturesPerShaderStage. With ?tex16 the terrain draws and matches the before-pictures. The util.js check passes for every pipeline.
- The rehearsal lists 'pass: far light' among the timer slots and in busy. bench-dry check and the snow and desert rehearsals end 'errors: none'.
- grep: no mip generation and no texture creation outside load.

**Expected gain.** Ground: pic-4 0.2-0.4 ms plus pic-5 0.1-0.2 ms, about 0.3-0.6 ms per frame at full clock. Flight: the bake saves 1-3 ms if a 17th texture is granted (0 on the fallback). gov-9 saves 0 ms but makes 'GPU at work' complete.

**Risks.** A 17th texture on a device that does not grant it draws nothing, silently. The path is chosen from device.limits at run time, the full fallback is kept, and the bake is never shipped untested. The gates must be exact: the A/B pictures check it. Far-light timing adds one timestamp pair, only on frames where it runs.

## Package `plants-folk` (size L)

**Goal.** Stop vertex-shading trees and far groves the eye cannot see, join draw calls, give the governor's plants and far knobs something to act on (with fades, not pops), and cut per-frame JS, garbage and the first-frame hitch.

**Findings:** pic-8, cpu-5, cpu-6, cpu-7, cpu-8, gov-3, pic-10  
**Depends on (merge order):** governor, ground-shader

**Tasks**

1. plants.js tree vertex shader: early-out before its ~20 reads beyond the let-go distance (the same smoothstep as today, scaled by u[87] = treeLetGo). Scale the GROVES VS letgo, smoothstep(3, 6, 7/(dist0*misc.w)), the same way. CPU cull in draw (640-662): skip tree chunks beyond the let-go distance; today they are drawn out to 3200 m whatever the scale.
2. plants.js: join contiguous chunk draws in plants.draw and drawGroves (571-588) into one draw per run, with order and state unchanged.
3. groveReach: drawGroves far = 16000 * min(1, plantReach * groveReach * 1.2), with a vertex-shader fade over the last 15 % using u[83] (camUp.w) = that reach. Fade by sinking or shrinking, never by alpha.
4. Part switches read with `!== false`: parts.trees and parts.groves in plants.js; parts.folkNear, parts.folkFar, parts.folkGround and parts.smoke inside FolkDraw (drawSolid, drawFar, drawGround, drawShadows, drawSmoke, drawMarks).
5. engine.js: a new line after 336 sets u[83] = grove fade reach and u[87] = this.treeLetGo ?? 1. The draw call sites at 424-451 (plants, groves, flowers, folk) pass this.parts and the reaches; arguments only, and the terrain draw at 434 is untouched.
6. farFolk (0/1/2): far houses 9000 -> 5000 -> 3000 m (game/folk.js 1193/1196/1223 and the far villages in gpu/folk.js), ANIMAL_FAR 1300 -> 900 -> 600, PEOPLE_FAR 600 -> 450 -> 300. Each fades by sinking or shrinking over its last 15 %.
7. folk.warm(): run folk.update and folk.fill once or twice during the calibration frames (one new main.js line before 225). Afterwards restore only the RNG state and world time; keep v.lay, the woken home village and its fuel.
8. Garbage and JS (cpu-7 cheap part, cpu-8): in the per-frame paths of game/folk.js, gpu/folk.js, flowers.js and game/powers.js, replace Math.hypot with Math.sqrt(a*a + b*b [+ c*c]). Move the literal arrays in flowers._square to module constants. Pose people beyond 150 m at half rate (alternate halves by index parity; always pose on a state change).
9. Optional: order flower draws by detail band, then offset, and join runs, only if the picture stays identical.
10. tools/tests/plants-draws.js: counts of draw calls, pass calls and drawn tree and grove instances at the ground and at 300 m, and bytes allocated per frame over 300 frames (CDP heap sampling).

**Files owned**

- src/gpu/plants.js and its shaders
- src/gpu/flowers.js except shift() (394-399)
- src/gpu/folk.js
- src/gpu/wgsl/folk.js
- src/game/folk.js (warm(), far reaches, posing rate, hypot)
- src/game/powers.js (Math.hypot replacements only)
- src/gpu/engine.js: a new line after 336, and the draw call sites 424-451 except line 434
- src/main.js: one new line before 225
- tools/tests/plants-draws.js (new)
- notes/plants-folk.md

**Must not touch**

- src/gpu/wgsl/painted.js (the crown wash is ground-shader's)
- flowers.js shift() (window-move)
- engine.js and main.js outside the lines above
- src/core/governor.js, src/core/knobs.js
- folkpose (its rework is deferred)
- src/gpu/sim.js

**Interfaces.** Reads engine.treeLetGo ?? 1, engine.groveReach ?? 1, engine.farFolk ?? 0 and engine.plantReach (set by governor's knobs.js).
Writes u[83] (camUp.w) = grove fade reach and u[87] (fine.w) = treeLetGo; ground-shader's crown wash reads max(F.fine.w, 1.0).
Part flags trees, groves, folkNear, folkFar, folkGround and smoke are read with !== false; measure sets them.
folk.warm() is called from main.js before the calibration loop.

**Acceptance**

- node tools/phys.cjs tools/tests/plants-draws.js --url "?place=prairie&nogov" --out <dir>/pd.png --w 1204 --h 540: plant chunk draws about 283 -> at most 30; pass calls about 640 -> at most 420; zero drawn tree instances beyond the let-go distance; bytes allocated per frame about 700 kB -> at most 350 kB.
- Pictures at 1204x540 before/after at default levels (views-prairie, views-forest, views-high at 300 m, folk-scene calm and above, villages-view): identical within 2/255. With plants at level 3 and far at level 2 forced, folk-far.js shows no pops across a short flight.
- First play frame JS in the container about 25 ms -> at most 10 ms (folk warmed). folk-act.js shows the same villages and RNG sequence after warm.
- folk-act.js, folk-anim.js, beasts-act.js, flight.test.mjs and powers.test.mjs pass. bench-dry check and the snow and desert rehearsals end 'errors: none'.

**Expected gain.** GPU: pic-8 0.1-0.3 ms. Page work: about 0.3-0.6 ms (joined draws, less garbage, half-rate posing) and fewer GC pauses. First-frame hitch about 50-75 ms -> about 15 ms on the phone. Tradable by knobs: about 0.5-1.5 ms in flight (groves, far folk, trees).

**Risks.** Draw joins must keep order and state. The tree early-out and the crown wash must move together; ground-shader merges first. Geometry fades can show as houses sinking at the edge. folk.warm must not change village layout or the RNG, hence the restore. Replacing hypot with sqrt has no overflow risk at these magnitudes.

## Package `window-move` (size M)

**Goal.** Cut the window move's page work: a byte-exact plain-loop makeRect, everything the move needs created at load with async pipelines, and flowers shifted in place. Measure with a mock-GPU harness first, and only then consider strip caching.

**Findings:** cpu-1, cpu-2, cpu-3  
**Depends on (merge order):** sim-tiles

**Tasks**

1. tools/tests/move-harness.mjs: node with a mock GPU device (records writeTexture, copyTextureToTexture and createTexture without doing work) and a prairie map. Times sim.makeRect per field, writeRect, stream.move, engine.shift's JS and flowers.shift for one strip move, and prints ms per part.
2. tools/tests/makerect.test.mjs: compares old and new makeRect output byte for byte, for every field, on random and real map data.
3. sim.js makeRect (242-274): one plain loop per field, arrays hoisted, no closures, a clamped integer form instead of Math.round(255 * Math.min(1, x)). The makeRect and writeRect signatures stay frozen (reset and load call them).
4. sim.js _loadMove(): create the shift pipeline (pShift, today sync at 360), the census pipeline (cPipe, 405) and 'house fuel' (layout 'auto'; getBindGroupLayout(0) when its bind group is made) with createComputePipelineAsync. Create the shift scratch textures (in this.scratch, keyed by format as today), shiftUBO and the fuel atlases/buffers (in this._moveRes). Called from one new line right after `this.reset()` (237) in load.
5. Add this.wake?.() at the end of shift, _restore, writeRect and addFuel.
6. flowers.shift (394-399): copy in place using a preallocated scratch array, with no new Uint8Array per move.
7. Only if the harness still shows more than about 25 ms of JS on the move frame at phone scale: build each strip's bytes ahead, one field per frame between stream.ready and the move, cached under the move target. Add back buffers for the map arrays (cpu-2) only if stream.move then dominates; grep for cached map.X references first. Otherwise leave both out and say so in the notes.

**Files owned**

- src/gpu/sim.js: makeRect/writeRect/_zeros (242-283); shift through _restore (302-457, including _shiftParticles, keepReady/_census/_census1 and _save/_restore); addFuel (658-684); a new _loadMove() method and its single call line after 237
- src/world/stream.js
- src/world/mapgen.worker.js (only for the optional strip cache)
- src/gpu/engine.js shift() (475-498)
- src/main.js followWindow() (303-324)
- src/gpu/flowers.js shift() (394-399)
- tools/tests/move-harness.mjs and tools/tests/makerect.test.mjs (new)
- notes/window-move.md

**Must not touch**

- sim.js constructor, declare, build, setSchedule, the load body, reset, destroy, writeUniforms, step (sim-tiles)
- flowers.js outside shift()
- engine.js outside shift(); main.js outside followWindow()
- the plants buffer, movePlants and plants.reload

**Interfaces.** Calls this.wake?.() (sim-tiles' counter-only wake), so it also works before sim-tiles merges.
Puts load-time GPU objects in this.scratch (keeps the existing sim.scratch['rgba8unorm'] lookup in engine.shift working) and in this._moveRes. Sim.destroy (sim-tiles) sweeps both.
makeRect and writeRect signatures are frozen.

**Acceptance**

- node tools/tests/makerect.test.mjs: byte-identical for every field.
- node tools/tests/move-harness.mjs: makeRect per move about 20 ms -> at most 7 ms in node, and the whole move frame's JS printed per part, before and after.
- grep -n 'createComputePipeline(' src/gpu/sim.js finds nothing (only the Async form). In a world-walk.js run, sim.scratch and sim._moveRes are filled before the first move.
- world-walk.js and world-keep.js on prairie: pictures at 1204x540 before and after a window shift are identical. The rest-ab.js window-shift scenario passes.
- bench-dry check and the snow and desert rehearsals end 'errors: none'; powers.test.mjs passes.

**Expected gain.** Window-move hitch on the phone: about 20-25 ms less page work per move (makeRect), and the first move no longer pays 45-120 ms for pipeline compiles and texture creation. Steady-state work: 0 ms.

**Risks.** The clamped integer form must be byte-exact: the test checks it. Load must await the async pipelines before play starts. The strip cache would add memory and complexity, so it is built only if measured necessary.

## Package `measure` (size L)

**Goal.** Make the Quick check truthful and cheap, and add an on-demand Costs run that measures each part's real work at full clock at the phone's own quality, so the next round is chosen from numbers.

**Findings:** gov-2, gov-9, cpu-9, sim-10, cpu-4, pic-1  
**Depends on (merge order):** governor, sim-tiles, land-lod, ground-shader, plants-folk

**Tasks**

1. benchscript.js: remove the check script's parts block (around line 144). This removes its 4 hitches and 8 s of overload.
2. startBenchmark (main.js 497-541) and bench.js: add a freezeQuality(on) hook (governor.enabled = !on, levels kept); fixQuality and the full benchmark's ladder stay unchanged. Every run sets governor.benching = true; 'full' runs call governor.resetLevels?.() at the start so the ladder begins from defaults. Add hooks.ref() = governor.ref, and cache target and refresh at the start, so bench.gpuTimes stops calling info() every frame.
3. timer.js: onResult(frame, ms, busy, ran), where ran is a reused Uint8Array of the ran flags. main.js 231-234 passes ran on to bench.gpuTimes. The report prints sim ms per run (runs counted from the ran flags) and at full clock.
4. Census line in the report: sim.tileCensus?.(), terrain pieces, draws, triangles and engine.texLimit.
5. Page-work split: performance.now() marks into preallocated arrays. In main.js frame(), around followWindow (374), folk.update (462), folk.fill (470), engine.frame (475) and governor.update (480). In engine.frame, at its top, after 383, before 456 and around the submit at 463. Report the mean and p95 per part.
6. Costs run: a 'Costs' button next to Quick check (src/ui/shell.js and the menu markup) starts startBenchmark('costs'). It keeps the current levels (freezeQuality) and sets benching. Each part is timed in two ABBA quads (on, off, off, on, twice) of 1 s blocks: picture-pass ms from the GPU stopwatch, scaled by a clock from a setUnits(8) load-unit probe. Two legs: the ground (start spot, static scene, no casts), and a 300 m hold, using a new FlightPilot `hold` option to climb to 300 m and hover (the check script does not use it). Then a sharpness sweep of 2 s per RES_STEPS level with resolution held. Parts: terrain, farLand, trees, groves, plants, flowers, folkNear, folkFar, sky, clouds, particles, and rest (sim.rest). Total at most 4 min. Table: part, on/off delta at full clock (mean of pairs), spread.
7. tools/tests/bench-costs.test.mjs: checks the ABBA arithmetic on synthetic timings (sign, mean, drift cancelling). tools/bench-dry.cjs accepts 'costs' and must end 'errors: none' with every part in the report.

**Files owned**

- src/core/bench.js
- src/game/benchscript.js
- src/gpu/timer.js
- src/ui/shell.js (benchmark buttons) and the menu markup for the Costs button
- src/main.js: lines 231-234; the single page-work mark lines in frame() beside 374, 462, 470, 475 and 480; lines 481-484; startBenchmark (497-541)
- src/gpu/engine.js: mark lines at the top of frame(), after 383, before 456 and around 463
- tools/bench-dry.cjs
- tools/tests/bench-costs.test.mjs (new)
- notes/measure.md

**Must not touch**

- src/core/governor.js, src/core/knobs.js (use only governor.ref, enabled, benching and resetLevels)
- engine.js other lines; src/gpu/sim.js
- plants, folk and terrainlod files (only set the part flags they read)
- main.js lines 189-204, 225, 303-324 and 563

**Interfaces.** Consumes governor.ref, governor.enabled, governor.benching and governor.resetLevels?.() (governor).
Consumes sim.rest and sim.tileCensus?.() (sim-tiles).
Consumes engine.parts.farLand (land-lod) and parts.trees, groves, folkNear, folkFar, folkGround and smoke (plants-folk).
Consumes engine._tFarLight and engine.texLimit (ground-shader).
Provides timer.onResult(frame, ms, busy, ran), the FlightPilot option hold: {height: 300}, and the 'costs' benchmark kind.
Uses optional chaining throughout, so it still runs if a provider is missing.

**Acceptance**

- node tools/bench-dry.cjs check, and with &benchplace=snow and &benchplace=desert: 'errors: none'. The check has no parts block, and its report shows the page-work split, sim ms per run and the census line.
- node tools/bench-dry.cjs costs: 'errors: none'. The report lists every part for both legs plus the sharpness sweep, in at most 4 min of virtual time.
- node tools/tests/bench-costs.test.mjs passes.
- grep shows no info() call per frame in bench.gpuTimes. Per-frame garbage on the bench path is unchanged or lower (heap sampling over 300 frames).
- node tools/tests/governor.test.mjs and flight.test.mjs pass.

**Expected gain.** 0 ms of work. The Quick check loses 4 hitches and 8 s of overload. The next report gives each part's ms at full clock (far land, far light, groves and folk included) and the page-work split, which together choose the next round.

**Risks.** Toggling parts in 1 s blocks can still flicker. It only happens in the on-demand run, which is shown as measuring. The probe clock is an estimate; the ABBA pairs cancel drift. Many small edits in main.js and engine.js are conflict-prone, so measure merges last.

## Deferred

- sim-1: FULL/LEAN/SLEEP for sand and snow is large. LEAN cannot be bit-exact (FMA contraction plus dither amplify differences), so it needs a statistical gate. It comes after sim-2 proves the tile machinery and the A/B harness.
- sim-9: Light is now the clock reference and must run every frame (sim-3's sceptic), so the light-at-period-2 half is out. The 'pause fine detail in flight' half waits for the Costs table.
- cpu-10: The GPU side of the move is unmeasured: the copies sit outside the timestamped passes and overlap page work today. The flip needs mirrored bind groups for hundreds of groups. Measure it after window-move.
- cpu-2 (beyond window-move's optional step): Map-array back buffers and plants-buffer changes come only if the move harness still shows stream.move dominating after makeRect. movePlants and plants.reload stay as they are.
- pic-2 normal layer and vertex side: Baking normals and moving the vertex-side landAt reads changes the look and needs texture budget beyond the 17th slot. Only the .z/.w and far-light layers are planned.
- pic-4 tnoise: Not an exact gate: it would change the look, which belongs to the quality round.
- pic-1 shader bits and split passes: Splitting the picture pass for attribution depends on refuted pic-3 and has unproven gains. The Costs run's ABBA toggles give the attribution first.
- gov-2 1000 m leg and shader flags: Per the sceptic, only existing draw-skip switches, a far-light slot and the 300 m hold are added now. Shader flags and the 1000 m leg wait until the Costs numbers show they are needed.
- gov-6 altitude bands: Only part (c), the overload jump, and per-place memory ship now. Bands wait for flight measurements, once the new knobs exist.
- gov-3 farLand levels and cloud-history skipping: The sceptic says to leave them until the paired bench shows they pay. The 'far' knob covers draw-distance changes only.
- cpu-7 folkpose rework: The out-parameter rework risks aliasing bugs. It waits for a phone trace that shows GC pauses after the cheap garbage cuts.
- cpu-8 far-village row cache: It needs keying on camera position and direction to stay correct. Half-rate posing ships; the cache waits for the page-work split.
- pic-5 far-light point load: The bake replaces it on the 17-texture path. On the 16-texture fallback it stays, since there is no exact cheaper read without a texture slot.
- gov-1 flag ring and probe on flagged frames: Moving the reference to light (no power loops), the 16-reading mean, the reference-anomaly hold and the cap guard cover the failure. Add the ring only if the next Quick check shows false step-ups during the time power.
- gov-5 per-pass judging: Judging each draw knob on its own pass needs the knob-to-pass map the Costs table provides. The motion-scaled inconclusive rule ships now.
- pic-2 bake (whole) if this container cannot grant 17 sampled textures: A 17th texture that cannot be tested here could draw nothing on the phone. If the container's adapter refuses 17, ground-shader ships the gates only and the bake waits.

## The critic's review of the draft (addressed in the final plan above, see 'Why this split')

- HIGH (governor): the inconclusive-trial rule (put the step back and learn nothing if the eye moved more than 15 m, turned more than 0.2 rad or climbed more than 10 m) makes every trial in flight inconclusive. At 300 m, flySpeed is about 48 m/s x 1.6 boost, roughly 77 m/s, so the eye moves about 80 m in one SETTLE 8 + MEASURE 24 trial. In flight the governor can never keep a step-down. That cancels the 'far' and tree knobs exactly where they matter (the hitches at 300 m) and makes the knobs pump: step down, put back after 32 frames, step down again after 6. Fix: scale motion by viewing distance, e.g. moved/max(heightAboveGround, 20) < 0.1 and turned < 0.2. In overload, keep the step but do not learn from it. Add a governor.test case with an eye moving at 30-77 m/s at 300 m that must still get under the cap by stepping 'far'.
- HIGH (sim-tiles, sim-5): the per-tile 'marks quiet' skip as written breaks the ping-pong. On the first quiet run after a power, skipping the G/E store leaves the two copies different (curAt alternates), so marks flicker or revert. The spec must require a per-tile 2-run quiet history (skip only after two consecutive quiet GROUND runs, so both copies hold the same marks), or the sceptic's global marksQuiet >= 2 GROUND-runs counter. Add a rest-ab scenario: burn, wait, then compare both copies.
- HIGH (cross-package uniform lane): painted.js crown wash (around line 866-868, owned by ground-shader) will read u[87] = F.fine.w, which plants-folk writes on a new line after engine.js:336. Unwritten lanes are 0, not 1, and today only F.fine.x/y/z are used (painted.js:550-553, terrain.js:61-65). So in ground-shader's own branch, and in the build between the ground-shader and plants-folk merges, the crown wash is multiplied by 0 and the forest-from-afar look breaks. Fix: shaders read max(F.fine.w, 1.0), which is exact because treeLetGo >= 1. Or one package owns both the write and the read and lands it first.
- HIGH (ground-shader texture limit and fallback): at pipeline level the terrain fragment stage already samples 16 textures: 15 in lTerrain (engine.js:171-181) plus lFrame's 2d-array. util.js checkLayout (39-50) counts per bind-group layout, so it reports 15 today, and with binding 22 it would say 16 while the real count is 17, over BRIEF's 16. The ?tex16 / adapter-below-17 fallback must drop binding 22 from both lTerrain and bgTerrain, not only set BAKE=false in the WGSL. checkLayout should count per pipeline layout. device.js:23-30 never requests maxSampledTexturesPerShaderStage, so even on adapters that offer 17+ the device gets the default 16 and pipeline creation fails. Request it when the adapter has it. The container's SwiftShader may offer only 16, so the bake path may be untestable there: check the adapter limit before relying on pictures. Ordering: the bake must exist before farLight.load builds bgPack ('right after farLight.load' at engine.js:145 is the wrong way round). A mip pass during play goes against BRIEF's 'no mip generation during play'. Justify it as a precompiled compute pass, give it a timer slot, and count it in Costs.
- MEDIUM (sim-tiles, sim-2 DRY conditions): the plan's list of conditions under which a tile may skip is looser than the sceptic's verified list. The spec must name every wake source: melt (GRANULAR has-snow AND a warm word in GROUND), M.w lifted water, rim tiles (L0.z), springs tested by radius (prairie has 4), portals (writeUniforms 478-555), the time power and rewind, clash/spout/splash/lift, and K over the tile's bilinear footprint together with U.wind.w. It must also require the early return to come after barriers, or a workgroupUniformLoad-based uniform branch (WGSL uniformity). rest-ab must cover fire on snow, the rain power on warm ground, a spring, time rewind, a portal, water lifted then dropped, and the rim. Today none of these is in its scenario list, so a frozen sim would pass.
- MEDIUM (sim-tiles wake()): wake() is reached from writeRect during load (the stills loop at sim.js:172) before any tile buffer exists, and from reset() (284-299). It must be counter-only, allocation-free and safe before load. 'Detect engine.parts.sim change in step()' cannot work because Sim has no engine reference, and it is not needed: drop it, or have engine call sim.wakeAll() where parts change.
- MEDIUM (governor, overload jump): the big-overload jump always drops resolution first. That conflicts with the plan's own 'far is chosen before resolution at 300 m' and altitude-aware ranking, and with the sceptic's gov-6 fix (jump the knob with the best loss per ms by up to 3 levels).
- MEDIUM (governor ranking): only _stepDown (governor.js:309-331) gets loss-per-ms ranking. _stepUpWork (163-174) still picks the largest loss, so a step-up can undo what the step-down picked and two knobs can see-saw. Use the same metric both ways. The gain priors and governor.test.mjs expectations (they copy the knobs, refMs = 0.52/f) must be retuned in the same package, or the existing tests fail for the wrong reason.
- MEDIUM (governor interface): knobs.js is said to 'import nothing from src/gpu', but the resolution knob needs RES_STEPS from engine.js. The addKnobs signature gives no way to receive it. Specify params.resSteps (or move RES_STEPS to src/core). Otherwise the governor and window-move/land-lod packages that touch engine.js guess differently.
- MEDIUM (measure, far-light slot): who sets the timer's ran flag when farLight.encode (farlight.js:221-249) returns early with nothing to do? measure owns timer.js and the call at engine.js:393. ground-shader owns farlight.js and may change encode's signature (it adds the bake). timer.js turns d <= 0 into 0 ms and busy sums all slots, so a stale ran flag breaks the clock or the Costs line. Freeze: encode(enc, sunDir, now, tw) where tw is the timestampWrites object or null, and encode reports whether it ran.
- MEDIUM (place changes and destroy): no package owns Sim.destroy() (sim.js:459-467). sim-tiles adds tile, census and MAP_READ buffers, and window-move adds scratch textures, the pShift UBO and fuel resources. FarLight has no destroy(), so a bake texture created in farlight.js leaks on every place change. engine.destroy (603-606) frees only fields on the engine. No acceptance check changes place: add prairie -> desert -> ?place=test -> snow in one page without reload, checking for no errors and stable buffer counts.
- MEDIUM (plants-folk): folk.warm 'restores ... awake state' undoes cpu-5's purpose, because the home village wakes on frame 1 again and the start-view hitch comes back. Restore only the RNG and time; keep v.lay and the woken village. Define 'trees' for parts.trees (kinds with reach > 1000, plants.js draw 640-662). The grove fade must combine plantReach (u[95]) with groveReach, or groves and near trees fade to different distances.
- MEDIUM (measure, too big and too long): about 17 draw parts plus about 16 sim parts, each timed in 1 s ABBA blocks x 3 quads (about 12 s per part), comes to roughly 6-7 min on the ground, plus the 300 m hold and the sweep. That is too long for the owner and the phone heats up, which skews later parts. Cap the run at about 4 min (2 quads, merge small parts). The scene must be static during Costs: no casts (the pond part casts TIME at 22.5 and 27 in benchscript.js), player and camera still, hover at 300 m. Using the 0.16 ms LIGHT stage as the clock fails the 0.1 ms rounding in bench-costs.test. Use setUnits(8) (the 0.74 ms probe) as the clock during Costs. Changing fixQuality's meaning (main.js:516-519) also changes the full benchmark's ladder. 'Cache ref at bench start' contradicts 'governor.ref everywhere'. FlightPilot's hold (benchscript.js:72-122) must not change the check's flight (flight.test). The package is size L, not M; split it into measure-timers and measure-costs, or cut scope.
- MEDIUM (land-lod): it must fall back for places that are not worlds: ?place=test (size 3072, n 1024) and lab (768, 256) have no coarse pyramid, and farHeight is undefined beyond the map. At 1204x540 in the container the resolution tie always hits the 0.6 floor (range0 = 26.4 instead of 44), which contradicts 'no visible coarsening within ~100 m'. Restate the check against what is measurable there. Per-node bounds depend on the rootX/worldPos mapping that setWindow (engine.js:494) changes, so add a window-shift / world-walk check. _visible (terrainlod.js:54-61) is shared with plants and flowers through engine._seen and lod._planes, so changing its box changes their culling too: say so and test it. lodReach is in terrainlod.js:15-21, not terrain.js as the plan says (still land-lod's file).
- MEDIUM (acceptance coverage): tools/levels-test.cjs walks gov.knobs only on ?place=lab, where 'far' (groves, far folk, land detail) does nothing, so a broken 'far' knob passes. Run it on a world place (prairie) too. bench-dry.cjs stubs engine.frame, so it checks no GPU path. Each package that touches the GPU also needs pictures at 1204x540 in prairie, desert, snow and ?place=test.
- LOW-MEDIUM (dependency): sim-3's one-line clockSlot change (engine.js:295, names.indexOf('sim: water depth')) ties sim-tiles to the governor's review. Have the coordinator commit it before fan-out, or ship it inside sim-tiles, so the two packages are independent.
- MEDIUM (phone cost without a knob): sim-tiles' atomics, barriers and workgroupUniformLoad are pure overhead when the whole map is awake (rain, storms), and the only off switch is a URL flag. Add 'sim rest' as a Costs part and a knob, or prove it costs nothing. Smaller unknobbed costs: the bake's mip pass (ground-shader), and window-move's strip work spread over about 14 frames (1-3 ms each, during the hitch it replaces; acceptable but should be measured).
- HIGH (the plan does not free enough): by its own estimates the ground goes from 17.4 ms to about 14.5-16 ms against a cap of 11 (8.1 under the time power), so the phone stays at its sharpness floor, which is the goal it was meant to reach. The sceptic-sized gains are below the plan's upper ends (pic-4 0.2-0.4, pic-5 0.1-0.2, pic-8 0.1-0.3). These measured costs belong to no package: the 6-7 ms of picture that does not scale with pixels (terrain VS with 5 landAt per vertex at painted.js:288-312, binning, grove cards about 170k vertices at plants.js:571-587), the sky pass, the fields and paths drawGround (landAt x3 per vertex, out to 7 km), the 4.7 ms fixed flower-leg cost (flowers.js: one draw per tile), and the cloud history. gov-7 (to-screen 0.67 ms, about 0.34 ms saved at levels 5-6 where the phone sits 92 % of the time) was deferred because 'its gain exists only at the floor, which this round aims to leave'. The plan's own numbers say the phone will not leave the floor, so that reason fails.

# Round 1, quality packages (from AUDIT-227.md)

Planned by the coordinator from the quality audit's surviving findings (`AUDIT-227.md`: full evidence, fixes and the
sceptics' better fixes; use the better fix where one is given). Only findings whose files the seven performance packages
above do not own are planned now; the rest wait for round 2 (listed at the end). The cloud height (afar-1) is not
changed: lowering the clouds was the owner's wish and their answer to the taste question is still pending.

## Package `clouds` (size L)

**Goal.** Clouds that hold still in the world, show no comb of stripes in flight, settle in a few frames instead of 32,
get fine steps near the eye when flying inside the layer, and cost less where work cannot show. No look change except
the defects named.

**Findings, in priority order:** afar-3 (base follows the window's mean ground; use the sceptic's split: world-fixed for
prairie and desert, a wide slow mean for snow), afar-2 (animated spatial jitter instead of a value offset), sky-2 (cap
MAXD_eff = min(46000, 1.9*F.skyMid.w), keep the power curve; add `?clouds=N`), afar-5 (same MAXD cap and the march lod),
sky-6 (a: sample count, b: rain/lightning share, d: rain noise mip from the screen footprint; drop c), sky-7 (base ramp
widened with distance), sky-12 (drift wrap that the detail noise and high layers tile with), sky-3 (hoist uniform-only
and per-ray work; drop the resolve's duplicate reads), sky-4 (skip light march and detail once 70 % is hidden), sky-11
(particles and bolts covered by clouds), then if time allows sky-8 (sceptic's version: no new bindings, reuse the
previous frame's layer 2, march a 64-row band) and sky-5 (cap at RES_STEPS[2], with the r.pix correction).

**Files owned:** src/gpu/wgsl/clouds.js (all of it); src/gpu/cloudnoise.js; src/gpu/wgsl/common.js: cloud functions only
(cloudsBetween, cloudShadow and their helpers; not skyBase/airColor/airAmt, which stay as they are); src/gpu/engine.js:
cloud texture allocation (lines 69-78), the frame bind groups line 95, the cloud pipelines and passes (202, 210-220),
hwv/hhv (371-373), the cloud passes in frame() (about 400-416), _skyUniforms, _windowGround and _skyPowers (501-570);
src/main.js: one new line after line 204 for `?clouds=N` (governor.force('clouds', N)); src/gpu/wgsl/particles.js and
src/gpu/wgsl/streaks.js vertex stages (sky-11); tools/tests/cloud-map.js, tools/tests/views-sky.js,
tools/tests/views-clouds.js; notes/clouds-r1.md.

**Must not touch:** everything the performance packages own (see their sections): painted.js, terrain.js, farlight.js,
device.js, util.js, governor.js, knobs.js, sim.js, plants.js, flowers.js, folk files, bench.js, main.js outside the one
line. Do not add a texture or binding to lFrame (the terrain fragment stage is at 16 sampled textures).

**Interfaces.** `?clouds=N` forces the clouds knob level (0-2) for pictures. The governor package keeps the clouds knob
(levels and losses unchanged); if the march gets cheaper, say by how much in the notes so the knob's prior can be retuned.

**Acceptance.**
- Pictures before/after at 1204 x 540 with `?clouds=2` (what the phone runs) and default: views-sky (a300, a1000, top,
  above), views-clouds, views-high, in prairie and snow; a storm view (folk-scene storm or views-clouds storm) to show
  the sparkle gone; settle test (same view at frames 4, 12, 28) to show history settling in about 4-8 frames.
- Stripe test: an FFT or row-difference count over a cloud side in a flight view: no peak at 9-13 px.
- Snow flight across the world: cloud base change under about 150 m (log it from _skyUniforms); prairie and desert
  constant.
- No new bindings; node tools/build.mjs; the three unit tests; the three rehearsals end "errors: none"; ?place=test
  still draws its sky.

**Expected gain.** Visible: no stripes, no drift, steadier storms, finer near clouds. Cost: march 0.05-0.3 ms cheaper
(sky-2/afar-5/sky-3/sky-4), history 0.05-0.1 ms (sky-8) at the phone's floor.

**Risks.** Bands round the eye coming back (check a300 near clouds); history ghosting on fast turns; the snow world's
decks meeting high ground.

## Package `villages-life` (size M)

**Goal.** Villages that agree between far and near, livestock that stay in their pastures, people whose idle motion
follows bent time, and a natural edge to the snow start's forest.

**Findings:** near-4 (sceptic's version: the same five-point rule in checkLayout as in _fits, and paths/gardens of a
dropped house marked not-ok; no nudging), near-6 (calm goal inside the pasture rectangle, no 0.6 pull, a small pairwise
push among one village's stock; no clamp), near-10 (sceptic's packing: slot + 1 + min(slow, 7.99)/16 in C[o+23], read with
floor/fract; scale the pose clocks), afar-8 (sceptic's version: smooth(0.72+0.18n, 0.30+0.10n, slope) with the gate at
slope < 0.90, n a 60-150 m noise identical in coarse and fine views; rebuild hashes, coarse-match), integ-8 (horizon tool
reads the shore code as a code).

**Files owned:** src/game/villages.js; src/game/folk.js: _fits, _wake (only what near-4 needs), the calm-goal branch of
_think (about 915-930) and a new stock-spacing helper, and the one line that writes C[o+23] for people; src/gpu/folkpose.js
(pose clock, reading slot/slow); src/world/places/snow.js (pines); tools/horizon.mjs; tools/home-hash.mjs and
tools/coarse-match.mjs (only the expected values); notes/villages-life.md.

**Must not touch:** the plants-folk package's parts of src/game/folk.js (warm(), far reaches, the posing rate, Math.hypot
replacements) and src/gpu/folk.js / src/gpu/wgsl/folk.js entirely; everything else the performance packages own.

**Interfaces.** C[o+23] for people becomes slot + 1 + slow/16 (fractional); folkpose reads Math.floor for the slot. Tell
the coordinator if plants-folk's half-rate posing could conflict (it calls pose() less often: scale by the real dt).

**Acceptance.** villages-view.js (ground, home60, near) before/after in snow and prairie: no spokes to nothing; a probe
that counts houses drawn far (checkLayout ok) vs built at wake for every village within 3 km of each start: equal;
folk-scene calm over ~200 steps: stock stay inside their pasture (log distances); a time-bubble probe: idle m.time
advances at the bubble's rate; snow start at 300 m picture before/after (forest edge irregular, a fringe up the wall foot);
plant count before/after; home-hash and coarse-match updated and passing; the unit tests; the three rehearsals.

**Expected gain.** Visible quality near and from just above villages; no phone cost (CPU at wake only; a few more trees
at the snow start, counted).

**Risks.** Fewer far houses in wooded villages (they now agree with what wakes); the snow home map changes on purpose.

## Deferred to round 2 (files owned by round 1's performance packages)
- Far light: merge-1/afar-4 (mirror at the world rim; also sent to ground-shader as an add-on, since it owns
  farlight.js), afar-6 (signed shadows), integ-5 (re-march after a move), integ-3 (far shadows on groves/houses).
- Villages near: near-1 (yards under grass, sceptic's analytic rectangles), near-3 (houses vanish high; sent to
  plants-folk as a one-line add-on), near-2 (field decals sinking), near-5 (sun-directed shadows), near-7 (smoke),
  near-8 (feet on slopes), near-9 (fences).
- Ground look: afar-9 (far silhouettes), afar-12 (ripple fade), merge-3/4/5/9, integ-4 (crown style per place), integ-6
  (groves on drawn land), integ-7 (indexed fields/far houses).
- Clean-up and limits: integ-1 (leaks on place change), integ-2 (per-pipeline limit check), merge-2, merge-7.
- Sky: sky-1 (cloud occluder in the main pass), sky-9 (sharpen), sky-10 (skyBase table: needs a 17th texture).
