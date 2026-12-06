# Plan for round 2 (from build at 5ad3e7c)

Made by the round-plan workflow (`tools/workflows/round-plan.js`): a sceptic per audit lens checked the auditors' findings,
then planner -> critic -> final. Each package is worked by its own cloud session on branch `ccr-b27f577a-uc4k9k-<name>`,
reviewed adversarially by a reviewer session and merged by the coordinator in the merge order. The audit itself is in
`AUDIT-R2.md`.

## Since this plan was written (coordinator, 2026-12-03 17:30 UTC): read this first

The plan was made against `r2base` = 5ad3e7c with clouds-r1 (245bc7c) and sim-tiles (95117ab) merged in locally. The
sessions branch from the development branch at **d9bb85c (build 324, published)**, which also holds:
- **Clouds' review fixes.** cloudground.js keeps the home cloud ground per world (`W.cloudG0`). `Engine.destroy()`
  frees `this.cloudHist` and every `this.cloudNoise` texture. There is a new `Engine.resetSky()` (engine.js, after
  `_skyPowers`), called from main.js's reset branch: it zeroes `skyFx` storm/whirl/push/lag, forces a full shadow
  refresh and sets `cloudPrev = null`.
- **Sim-tiles' follow-ups.** The census is read back every 2 s by the clock from step 8 after a reset (not every 60
  steps). `tileCensus()` keeps `waterDry`, `waterTiles` and `marksQuiet`, and adds since-loading fields: `looks`,
  `dryShare`, `waterRuns`, `waterFull`, `groundRuns`, `marksRested`. main.js's `census:` line in `startBenchmark` was
  rewritten to print them. The notes placeholders are filled.
- **Notes.** NOTES.md's untrue statements are corrected (integration-4: clock, 16 of 16 textures, cloud base, resolve
  weight, cloud cap). Round 1's notes/*.md are folded into NOTES.md ("Round 1: performance first ...") and removed
  from notes/.

So:
- **Line numbers.** engine.js: +8 lines after 611 (`resetSky`), and `destroy()` is now about 686-698 with 3 more
  lines. sim.js: the constructor's `_tiles`, `tileCensus()`, the `step()` stage loop (two counting lines) and the
  census read-back in `afterSubmit()` changed (+6 to +10 lines below 111). main.js: the reset line and the `census:`
  line. Anchor on function names and the code you find, not on the plan's line numbers, wherever they differ.
- **sand-rest.** Task 1's notes part is done (the placeholders are filled and the notes are now in NOTES.md); still
  run the base runs as your baseline. Add your counts to the new census object, beside the since-loading fields. You
  may change the one `census:` line in main.js `startBenchmark` to print them; no other package owns that line.
  integration-4 is done.
- **lifecycle.** integration-1's texture part, integration-7 and integration-4 are done. Still to do from task 1:
  drop the CPU references in `destroy()`. Task 5: `resetSky()` exists and sets `cloudPrev = null`, while this plan
  said not to (start-up grain). Take pictures after a Reset under a storm, for a few frames, with and without that
  line, and keep the better one (one line in engine.js `resetSky`, which you may change). The rest of the package
  stands.
- Every other package stands as written.

**Merge order:** far-flight -> air-flowers -> sand-rest -> gov-knobs -> snow-valley -> sharpen -> village-grass -> villages-look -> lifecycle

## Why this split

Round 2 has 9 packages that own disjoint files:
- 4 performance or mixed: sand-rest, far-flight, air-flowers, gov-knobs.
- 4 quality: sharpen, village-grass, villages-look, snow-valley.
- 1 robustness: lifecycle.

I re-read every anchor in the r2base checkout. Each package proves its change with counts and before/after pictures at 1204x540; no phone timings come before round 4.

**Estimated savings at full clock**
- Prairie and desert ground: about 0.46-0.76 ms (sand rest 0.29-0.33 at simulation level 2, air 0.15-0.4, far land 0.02-0.03).
- 300 m: about 0.47-0.7 ms (far land 0.15-0.35, sand rest 0.3, folk frustum cull 0.02-0.05).
- 1000 m: about 0.6-1.1 ms.
- gov-knobs adds governor steps for when the phone is still over budget: clouds at 10 steps (0.15-0.3) and the worldShape skip (0.1-0.3 at 300 m). It also makes the work figure 4-14 % truer.

**The gap of 3-5 ms that remains.** The critic is right that these cuts are small next to it.
- Round 1's own estimated cuts are not yet measured on the phone.
- The audit found no other exact lever of that size.
- The next three big levers each wait on a number this round produces or the phone's Costs:
  - a calm-snow class (sand-rest measures the bit-static share on snow);
  - flower compaction (air-flowers counts dead instances first, with compaction as a gated stretch);
  - the groves (they need the Costs 'groves' part).
- All three are in deferred, each with its reason.

**The critic's points, one by one**
1. Anchors fixed at r2base:
   - engine.js: far-flight inserts u[416] after 398; sharpen owns the post UBO at 405-407; air-flowers owns the timer names (300, a new line after 306) and inserts encodeAir after 446, so the air uses this frame's cloud history and runs with clouds off; destroy() is at 678-682.
   - sim.js: lifecycle's warmMove goes after 453.
   - wgsl/sim.js: village-grass owns 2016-2208; the villageRows binding is emitted only when !giant.
   - The kind codes are those at wgsl/folk.js 1559-1560.
2. Base is defined in every acceptance list as the dev branch tip that the package last merged, built and served on 8081.
3. The sharpen is its own small package. Its amount is 0 at resolution levels 0-4, so default-level test pictures are unchanged and the 3 MP cost never arises. It is on only at the canvas-fit levels 5-6, inside a step that saves about 0.5 ms. The resolution knob owns its cost, so there is no separate knob with a gain below trial noise.
4. The haze gate is relative to the colour (toe of the tonemap), with a fallback of dropping it.
5. air-flowers' A/B covers prairie, desert, snow and the test place.
6. The air pass gets its own timer slot and follows parts.flowers and parts.grass.
7. bench-dry draws nothing, so:
   - pipeline creation is checked by gov-knobs' no-compile.js, plus a wrapper in each test that adds a pipeline;
   - the timer-quantum line is a unit-tested pure function;
   - the copy timings run through move-harness' mock.
8. Vertex loads are counted statically from the WGSL (vs-count.mjs).
9. tK and tWind stay outside the beyond-the-window branch.
10. The 3D let-go uses the chunk's _qHi plus the tallest tree plus 40 m in the window, with dy = 0 below that, only while _tight. It is optional.
11. far-flight checks ?place=test and plants-draws after a window move.
12. snow-valley:
    - its terms sit outside `if (fine)`, at wavelengths of 90 m or more;
    - it adds home-area coarse-match spots, a +5 % limit on plant index-verts, a river check and an invariants script.
13. Village rows:
    - village-grass reads the uncut rows with a 64-row cap;
    - villages-look cuts near paths into a buffer of its own, so the shared array and its contract do not change;
    - the per-village cone drops only villages behind the eye;
    - village-grass.js tests a window move and is in villages-look's acceptance.
14. The fine field grid is tied to the far knob (farFolk < 2), which on the ground comes after plants, instead of to the plants knob.
15. lifecycle:
    - one warm-up shared by main.js and the harness;
    - an async 'move copies' event;
    - an explicit destroy for its query set;
    - createQuerySet in the leak check.
16. bench.js reads hooks.governor, which main.js 551 already passes, so main.js 545-592 stays untouched. levels-test runs in gov-knobs and sharpen, and clouds level 3 is checked in snow.
17. Calibration uses a trimmed mean, with an outlier test case.
18. Sizes: the sharpen is split out, and look-9 moves out of far-flight into snow-valley as a test-only diagnosis.
19. sand-rest:
    - it fills sim-tiles' notes from base runs made before any edit;
    - its census uses engine.simulate;
    - it runs the full rest-ab matrix only at sched=2, with subsets at sched 0 and 1;
    - it measures the overhead of the rest decision on snow and gates it if that is over 2 %.
20. Merging goes by readiness. depends_on lists only the real constraints:
    - gov-knobs after far-flight, to see the far step work;
    - villages-look after village-grass, so it can run village-grass.js;
    - lifecycle last, so its leak check covers everything.
    village-grass does not depend on sand-rest: their ranges in the shared sim files are disjoint, and the Sim struct reaches GRASS_NEAR through ${SIM_COMMON} without edits. merge_order is only the preferred order among packages that are ready at the same time, performance first.

**Shared files, split by line ranges at r2base**
- engine.js:
  - gov-knobs: line 30
  - far-flight: line 204, and a new line after 398
  - air-flowers: line 300, a new line after 306, and a block after 446
  - village-grass: a new line after 347
  - sharpen: lines 405-407
  - lifecycle: 678-682
- main.js:
  - gov-knobs: lines 199 and 225-235
  - lifecycle: lines 163-191, a block after 214, lines 311-338 and line 610
  - 192-198 and 215-224 stay unedited, so the hunks do not abut
- sim.js:
  - sand-rest: 108, 111, 259-270, 405-413 and 662-836
  - village-grass: 206-212, 277, 279, and a method before read()
  - lifecycle: 419-500 and 636-651
- wgsl/sim.js:
  - sand-rest: the constants, the struct lane, REST, GRANULAR and GROUND
  - village-grass: 2016-2208
- common.js: line 67 is far-flight's; the rest is air-flowers'.

**Interfaces.** All are default-safe:
- engine.farShape (?? 1), written to u[416] and read as F.worldx[0].x;
- the Sim lane rest2 at SIM_REST+4;
- Sim.setVillageRows, with the row count in its own buffer header;
- Flowers.encodeAir(enc, cur, show, desc) and the timer slot 'pass: flowers air';
- post p[6];
- the frozen folk ground-row contract.

Nothing raises phone cost without a knob:
- the village grass test is off at the plants knob's lowest level;
- the fine field grid is owned by the far knob;
- the sharpen is owned by the resolution levels;
- clouds level 3 and the far-shape step are knob steps themselves.

No physics changes: sand rest is bit-exact, gated by rest-ab. The cloud height is untouched.

**Refuted findings** (gpu-4, gpu-11, look-7, look-9, integration-6) are used only through their sceptics' better fixes.

No memory facts bore on this plan, and there is nothing new to save.

## Package `sand-rest` (perf, size L)

**Goal.** Let empty sand-and-snow tiles rest bit for bit, as dry water tiles already do (sim-1 with the sim sceptic's five corrections). This takes the largest remaining every-cell cost of the simulation off prairie and desert without changing any physics. The package also fills sim-tiles' notes from runs of the unchanged base, and measures how much of the snow world is bit-static, which round 3 needs to size a calm-snow class.

**Findings:** sim-1, integration-4  
**Depends on (merge order):** none

**Tasks**

1. Base runs first, on the unchanged checkout and before any edit. Run node tools/phys.cjs tools/tests/rest-ab.js at sched=2 with &nofolk at 1204x540: prairie with all scenarios, and snow with &ab=dry,rain,lift,crush,weightless,burn,shift. Fill RESULTS_PLACEHOLDER, COUNTS_PLACEHOLDER and PICS_PLACEHOLDER in notes/sim-tiles.md from these runs, labelled as runs of the merged base and not of sand-rest. Commit that notes-only change first. These runs are also sand-rest's baseline.
2. Census, as a new test only: tools/tests/gran-census.js. Drive the simulation with engine.simulate in batches of 30 (no drawing, &nofolk, small page) for 600 steps, with about 120 steps of rain (world.rain 0.004) and 8-10 m/s wind in the middle, on prairie and desert. Read back L, A, M, H, Gd and the water and ground words. Count the 8x8 tiles that are EMPTY with a full 8-neighbour halo: L = A = M = +0 bit-exact, H == Gd, water word dry, no fire. Count separately the tiles that fail only because of values within 2 f16 ulps of 0 (dither16c leftovers). On snow, also count bit-static tiles: tiles whose L, A, M and H are bit-identical across two consecutive sand-and-snow runs. Report steps/s and keep each run under 900 s; use fewer steps if needed. Stop rule: if the EMPTY share at the end is under 15 % on both prairie and desert, write the notes and ship no shader change.
3. src/gpu/wgsl/sim.js GRANULAR (794-1135): give 'sand and snow' a tile-word pair of its own. Add new Words 'tiles: sand rest' in src/gpu/sim.js beside wG; the stage reads the previous copy and writes the target copy, as water depth does with wW in REST (496-512). Word layout: bit 1 is EMPTY (every cell of the tile ended the run with L = A = M = +0, H == Gd and no fire, and the water word is dry); bits 2-3 are a streak 0..3. The decision is made in lane 0 and broadcast with workgroupUniformLoad. A tile skips its reads only when all of these hold: U.rest2.x == 1; the audit's conditions (no time, fog, portal, streams or whirls flag; U.rest.z set, so G and therefore H are unchanged); and the tile AND all 8 neighbours were EMPTY with streak >= 2 in the previous copy (correction 1: mAdv samples M bilinearly upwind and can reach a diagonal tile). A resting tile stores L = A = M = 0 and H = Gd until both copies hold them, then stores nothing, exactly like DRY water tiles. wG's bits 1 (snow) and 2 (lifted water) keep their meaning.
4. Correction 2 (crowns shed): the wind map is 256^2, 4 cells per texel, so take the wind maximum over the tile's whole bilinear footprint, wind texels 2t-1..2t+2 (4x4), loaded by lanes 0-15 the way water depth loads K. A tile also never rests while U.extra[3].x > 0 (world.shed): stripOf sheds in a calm, and places without a weather table default to shed 1. The tile does not rest when crowns are present in its halo (x0.y > 0, recorded as a word bit) and the footprint maximum is >= 8 m/s, or when shed > 0.
5. Correction 3 (snowfall): do not rely on GROUND's 'warm' bit. Rest only when there is no K anywhere in the footprint and wind.w == 0. Alternatively, add a GROUND 'cold' word bit (some cell has T <= 0.5) in GROUND (1136-1386) and test that.
6. Correction 4 (gravity): the Grav field stays negative for about 4-5 frames after a lift or the black hole ends, and loft then rises on empty cells. Preferred, because it is exact: lanes 0-15 test grav.x >= 0 at every Grav texel of the tile's footprint, and the tile rests only if all pass. Fallback: writeUniforms counts frames since any brush that changes Grav (heavy, light or lift) or the hole last acted, and rest2.x is 1 only at >= 8.
7. Correction 5 (streak): add wakeRuns['sand and snow'] = 2 in the constructor (sim.js 108) and in wake() (405-408). Decrement it in step() next to the water stages (780). While it counts down, every tile is worked in full and the streaks restart.
8. Uniforms: append `rest2 : vec4f` right after `rest` in the Sim struct (wgsl/sim.js SIM_COMMON, line 74-75). Add 4 to SIM_FLOATS (324 -> 328) and add SIM_REST2 = SIM_REST + 4 (wgsl/sim.js 18-31). In writeUniforms (662-753) set u[SIM_REST2] = restOk && calm && wakeRuns['sand and snow'] === 0 (&& the gravity counter, if the fallback is used) ? 1 : 0; y..w stay 0, documented as spare. Add the new word pair, wW and wS to the 'sand and snow' declare (269). ?rest=0 must keep working.
9. Census of skips: tileCensus (410-413) and the census read-back (step 808-813, afterSubmit 825-836) also read the new word, with a second read-back buffer kept as a top-level {buf} field so that Sim.destroy sweeps it. The new counts are sandSkipped and sandTiles.
10. Overhead on places where nothing rests (snow): in the notes, give a static count of the loads that the rest decision adds per tile (16 wind loads, up to 9 word loads, the Grav loads) against the loads a full tile makes. If the overhead is over 2 %, add the gate: writeUniforms sets rest2.x = 0 when the last two censuses counted no EMPTY tile, lane 0 tests U.rest2.x first (a uniform branch, so no loads), and rest is turned back on through wakeRuns['sand and snow'] = 2.
11. tools/tests/rest-ab.js: add four scenarios: lift then drop at level 0; a diagonal 9 m/s wind over lift residue; a lab place (shed = 1) with crowns; a gravity brush released and then 10 frames. Print the sand tiles skipped per scenario. Run matrix (at most two browsers in parallel): prairie at sched=2 with all scenarios; desert, snow and ?place=test at sched=2 with &ab=dry,rain,lift,crush,weightless,burn,shift plus the four new ones; prairie at sched=0 and sched=1 with &ab=dry,lift,crush plus the four new ones.
12. Write notes/sand-rest.md: the census at the end and its time course, the skip share per place and level, the overhead count, the estimated ms, the scenarios run, and the bit-static share on snow (for round 3).

**Files owned**

- src/gpu/wgsl/sim.js: constants 18-31 (SIM_FLOATS, new SIM_REST2), the SIM_COMMON Sim struct (one new lane after `rest`, lines 74-75), REST 496-512, GRANULAR 794-1135, GROUND 1136-1386 (only for an optional 'cold' word bit)
- src/gpu/sim.js: constructor lines 108 and 111 (wakeRuns, _tiles), the Words list and census read-back 259-263, the 'sand and snow' and 'ground state' declares 269-270, wake() 405-408, tileCensus() 410-413, writeUniforms() 662-753, step() 755-823, afterSubmit()'s census block 825-836
- tools/tests/rest-ab.js
- tools/tests/gran-census.js (new)
- notes/sim-tiles.md (the three placeholders only)
- notes/sand-rest.md

**Must not touch**

- src/gpu/wgsl/sim.js 2016-2208 (flowersNear template and GRASS_NEAR: village-grass) and everything outside the named ranges
- src/gpu/sim.js 206-212, 277-279 and the new method before read() (village-grass); 415-500 and 636-651 (lifecycle)
- WATER_FLUX and WATER_DEPTH logic, and the meaning of the existing word bits (wW, wF, wG bits 1 and 2, wS)
- any physics: rest must be bit-exact
- src/gpu/engine.js, src/main.js (the bench census line stays as it is)

**Interfaces.** The Sim struct gains `rest2 : vec4f` right after `rest`, at SIM_REST2 = SIM_REST + 4, so SIM_FLOATS goes from 324 to 328. Only .x is used (1: sand-and-snow tiles may rest this run); .yzw are spare. Every stage whose WGSL includes ${SIM_COMMON}, village-grass's near stages among them, picks the lane up without edits. No other package changes the struct. sim.wakeRuns gains the key 'sand and snow' (2 after a wake), and wake() stays counter-only and safe at any time. tileCensus() gains sandSkipped and sandTiles, read by tests only. The new words and read-back buffer are kept where Sim.destroy already sweeps (this.words, top-level {buf}).

**Acceptance**

- npm install, then node tools/build.mjs: builds with no errors
- node tools/tests/flight.test.mjs, powers.test.mjs, governor.test.mjs, lod.test.mjs, makerect.test.mjs and node --expose-gc tools/tests/bench-costs.test.mjs: all pass
- With node tools/serve.mjs 8080 dist running: node tools/bench-dry.cjs check, node tools/bench-dry.cjs check "&benchplace=snow" and node tools/bench-dry.cjs check "&benchplace=desert" each end 'errors: none'
- The rest-ab matrix of the tasks, e.g. node tools/phys.cjs tools/tests/rest-ab.js --url "?place=prairie&nogov&nofolk&sched=2" --w 1204 --h 540: every field, both copies, bit-identical in every scenario including the four new ones; sand tiles skipped printed and recorded (non-zero on prairie and desert, unless the stop rule fired)
- ?rest=0 still runs, and rest-ab passes with it
- notes/sim-tiles.md placeholders filled from the base runs (committed before any code change)
- gran-census numbers in notes/sand-rest.md: EMPTY share at the end of 600 steps with rain and wind on prairie and desert, the ulp-only failures, and the bit-static share on snow
- Base = the dev branch tip this branch last merged, built into a second folder and served on 8081. tools/tests/still-ab.js with &nofolk at 1204x540 on prairie, desert and snow, against base: pixel-identical
- The overhead count is in the notes; if it is over 2 %, the census gate is in and rest-ab still passes on snow

**Expected gain.** About 0.29-0.33 ms of work per frame at full clock at simulation level 2 on prairie and desert (0.58-0.67 at level 1), and the phase-0 spike drops by about 1.2 ms. Nothing on snow, where the bit-static census sizes round 3's calm class. Probably somewhat less after long play: the 16-step census was an upper bound.

**Risks.** A missed input that reaches an empty tile would break bit-exactness; the new rest-ab scenarios are the guard, and the reviewer should also try gusts, bloom and portals. Values stuck at 1-2 f16 ulps can keep tiles from ever being EMPTY, which lowers the gain but is harmless. The 600-step censuses and the rest-ab matrix take time on the software GPU: use engine.simulate for the census and run two browsers in parallel.

## Package `far-flight` (perf, size L)

**Goal.** Cut the far land's per-pixel and per-vertex cost in flight with exact changes: the guarded worldCell, the window reads skipped beyond the window, landAtW, and the dead haze varying. Cull plant and grove chunks with the tight per-node box. Add the shader side of a far-knob step that skips worldShape beyond the window. Fix the comb of snow ripples seen from the air.

**Findings:** gpu-1, gpu-2, gpu-6, gpu-3, gpu-10, integration-3, look-4  
**Depends on (merge order):** none

**Tasks**

1. src/gpu/wgsl/painted.js worldCell (36-41): add the in-world fast path `if (all(i >= vec2i(0)) && all(i < vec2i(n))) { return textureLoad(tWorld, i, 0); }` before the mirror, so the 4 signed modulos run only outside the world. LAND_WGSL is shared with plants.js and folk.js groundY; they stay exact.
2. painted.js vertex shader (288-312): write landAtW(xz) -> vec2f (height, far water) from the centre worldAt, and use its .y where wb >= 1 instead of farWater(xz) (that saves 4 duplicate tWorld loads per far vertex). Restructure the depth block so tD is read once, under a real branch, in the blend band (integration-3).
3. Remove the constant haze varying (integration-3). In painted.js: VOut location 2 (278-284; water moves from 3 to 2), the write at 311 and the fragment read. In src/gpu/wgsl/terrain.js: the same varying at 31/50, renumbered the same way. Drop struct Relief (124) and worldHeight's unused .y if nothing reads them.
4. gpu-2(a) in the painted.js fragment shader: wrap the window-field reads tL, tV, tS, tX, tPaint (468-472, including the farLand.z mix at 470), tSh (473) and tE (476), and the tGr read (676), in `if (!(beyond && F.world.z > 0.0))`. Beyond the window, the values that 497-507 and wkM = 1 already substitute stay exactly as they are. The tK read (skyMap, 475) and the tWind read (658) stay outside the branch: the sky map covers twice the window, and the wind still feeds the wisps and strokes. The textureSample calls at 454-456 stay in uniform control flow; only textureSampleLevel goes inside. Verify, with a ground-gates counter, that wk == wkM == 1 at every 'beyond' pixel of a world.
5. gpu-10, shader side: beyond the window, skip worldShape (436-443) when F.worldx[0].x < 0.5, giving exactly what near3 = 0 gives: `if (near3 > 0.0 && (!beyond || F.worldx[0].x > 0.5))`. In src/gpu/engine.js insert one new line after 398 (`u.set(this.worldPos, 380);`): `u[416] = this.farShape ?? 1;`. In src/gpu/wgsl/common.js line 67 (comment only), document worldx[0].x as the far-shape flag (1 full, 0 skip beyond the window) and slots 417-431 as reserved.
6. look-4: at painted.js 721, multiply only the snow ripple term (t1*0.085*aa1*rippleSnow) by (1.0 - smoothstep(0.25, 0.7, px)); px is in scope from 465. Leave sand and the 0.21 m term unchanged.
7. gpu-3: at src/gpu/engine.js 204, use `this._seen = (x, z, s) => this.lod._visibleNode(x, z, s);`. That covers plant chunks (plants.js 702) and grove chunks (604), and it is also gpu-4's better-fix part 1. Then, last and optional, in src/gpu/plants.js draw() (683-704): a 3D let-go term per tree chunk, only while this.engine.lod._tight. Take the chunk's top as lod._query over the chunk square in world coordinates, giving _qHi, plus the kind's tallest tree height, plus 40 m when the chunk lies in the window. dy = max(0, cam.y - top). Skip the chunk when d2 > g*g - dy*dy, with g the same let-go distance the code already uses (big[c]*letGo + half*1.42). Drop this term if the pop check from 300 m and 1000 m in snow is not clean.
8. Counts. tools/tests/ground-gates.js: per-pixel tWorld loads by path (window, band, beyond), worldCell mirror paths taken, and the wk/wkM check; its &ab= mode shows bit-identity for tasks 1-4. Vertex work cannot be counted in the vertex stage, so add tools/tests/vs-count.mjs (node): a static count of tWorld, tH and tD loads on the vertex shader's far path and near path, expanded from the WGSL call graph of TERRAIN_PAINTED, printed for base (via --from) and branch.
9. Write notes/far-flight.md: read counts before and after, plants-draws counts, pictures, the farShape = 0 look from 300 m, and what was dropped.

**Files owned**

- src/gpu/wgsl/painted.js (whole file)
- src/gpu/wgsl/terrain.js (whole file)
- src/gpu/plants.js (whole file)
- src/gpu/engine.js: line 204 (_seen) and one new line inserted after 398 (u[416])
- src/gpu/wgsl/common.js: line 67 (the worldx comment) only
- tools/tests/ground-gates.js
- tools/tests/vs-count.mjs (new)
- notes/far-flight.md

**Must not touch**

- src/gpu/wgsl/common.js except line 67 (air-flowers)
- src/gpu/engine.js except line 204 and the one new line after 398 (lines 405-407 are sharpen's, 300-306 and 446 air-flowers')
- src/core/knobs.js and governor.js (gov-knobs sets engine.farShape)
- src/gpu/terrainlod.js (use _visibleNode and _query as they are)
- src/gpu/farlight.js, src/gpu/wgsl/clouds.js
- no new texture bindings, samplers or textureGather variants (deferred)

**Interfaces.** Reads `engine.farShape` (a number, default 1 through ??; 0 means skip worldShape beyond the window), which gov-knobs' new far-knob level 3 sets. It is written to frame UBO slot 416 and read in WGSL as F.worldx[0].x; slots 417-431 stay reserved. engine._seen now calls lod._visibleNode(x, z, s), same signature (it falls back to _visible under 40 m). LAND_WGSL keeps its function names and signatures (landAt, worldAt, worldHeight, worldCell), so the folk.js and plants.js callers compile unchanged; landAtW is new. Terrain VOut locations become world 0, nrm 1, water 2, in painted.js and terrain.js alike.

**Acceptance**

- npm install, then node tools/build.mjs: builds with no errors
- node tools/tests/flight.test.mjs, powers.test.mjs, governor.test.mjs, lod.test.mjs, makerect.test.mjs and node --expose-gc tools/tests/bench-costs.test.mjs: all pass
- With node tools/serve.mjs 8080 dist running: node tools/bench-dry.cjs check, check "&benchplace=snow" and check "&benchplace=desert" each end 'errors: none'
- With node tools/serve.mjs 8082 . running: node tools/phys.cjs tools/tests/ground-gates.js --port 8082 --url "dist/?place=prairie&nogov" --w 1204 --h 540, and the same with place=snow (views ground,300,1000). tWorld loads per far pixel fall beyond and in the band; mirror paths are 0 inside the world; wk = wkM = 1 at every beyond pixel; &ab= gives a bit-identical picture for tasks 1-4
- node tools/tests/vs-count.mjs: loads per far vertex fall by 4 (worldAt is no longer repeated for the water) and the near-vertex tD reads by 1 in the band; numbers for base and branch in notes
- Base = the dev branch tip this branch last merged, served on 8081. tools/tests/still-ab.js at 1204x540 against base: prairie (start, h300out, h300down, h60), desert (start, h300) and ?place=test (start, h300) pixel-identical; snow (start, h60, h300, h300b) differs only in the snow ripples seen from the air (difference image in notes)
- node tools/phys.cjs tools/tests/plants-draws.js on prairie and snow at the start, at 300 m and at 1000 m, and once after a window move (teleport about 600 m along x, wait for the move, lift to 300 m): plant and grove index-verts and draws before and after. They must fall from altitude, and the matching pictures must show nothing missing
- Pictures from 300 m on prairie and snow with engine.farShape = 0 set from the test are in notes, for the coordinator's look check
- views-high.js, views-far.js and far-knobs.js pictures are unchanged apart from the snow ripples

**Expected gain.** From 300 m: about 0.15-0.35 ms of work at full clock (worldCell guard 0.1-0.2, window reads skipped beyond the window 0.03-0.1, tight plant box 0.01-0.05, landAtW and the varying 0.005-0.02). From 1000 m: about 0.3-0.7 ms, with snow plant culling 0.05-0.15. On the ground: about 0.02-0.03 ms. The farShape knob step gives a further 0.1-0.3 ms at 300 m when the governor takes it. Look: no even comb over snowfields from the air.

**Risks.** _visibleNode's +60 m box (+40 m in the window) could cut a very tall tree or piled snow at the top of the screen; check the pictures from 300 m and the snow wall. Removing the varying renumbers locations, and terrain.js and painted.js must agree. If wk is not exactly 1 at some beyond pixel, gpu-2(a) is not exact: then gate it on wk >= 1.0 as well. The worldShape skip is a look change seen only from the air; it belongs to the knob and is never on by default.

## Package `air-flowers` (perf, size M)

**Goal.** Cut what the air (haze, cloud shadow, veil) costs on the ground. Count the dead flower instances first, make skyBase cheap, skip haze too faint to see, and work out the flowers' and grass's air once per instance instead of once per vertex, from the cloud picture of the same frame, in a timed pass.

**Findings:** gpu-5, gpu-7  
**Depends on (merge order):** none

**Tasks**

1. First, new test tools/tests/flowers-live.js: at the prairie start, daisies, dandelions and h60 views (and the desert and snow starts), read back the three instance buffers and print, per draw (square and kind), the total, live and dead instances and the live and dead vertex invocations. It also wraps device.createRenderPipeline(Async), createComputePipeline(Async) and createShaderModule after load and prints how many calls happened over 30 frames (must be 0). These numbers decide the stretch task and gpu-5(b).
2. skyBase (src/gpu/wgsl/common.js 135-166), rewritten exactly up to float rounding: compute e = exp(-u0) once and get exp(-u0*k) for k = 9, 7, 6, 14, 5 as integer powers of e (squaring and multiplying), keeping exp(-2.6*u0) separate; get s^3, s^12 and s^70 by squaring. About 14 transcendentals become about 4.
3. Haze gate in hazeOver (211), relative to the colour. Compute t and T first, and skip airTint (and so skyBase) only when max(1 - T) * Amax < 0.008 * lum(col * T) + 3e-5. Amax is a uniform-only upper bound of airTint's channels (sky colours, the forward sun glow, dust), derived in WGSL from Frame uniforms; check it in notes against airTint evaluated over all directions for the four places' skies. When skipping, return col * T. This keeps the change under about 1/255 on screen even on dark shaded pixels (the toe of the tonemap). If the A/B cannot meet 1/255 with a useful share of gated pixels, drop the gate and say so.
4. Before moving the air per instance, check from the WGSL which of airBetween's parts after timeTint (cloudShadow, hazeOver, cloudsOver, fogBanks) are affine per channel in col (col*M + A). Keep any part that is not affine per vertex, together with timeTint, and record which.
5. Per-instance air: in src/gpu/flowers.js, add a compute pipeline 'flowers air', created at load. Per frame, upload the offsets of the visible tiles (from this.list, list2 and list3, already built in prepare) and dispatch over those tiles only, following show.flowers and show.grass as draw() does. It reads engine.sim.flowerBuf, giantBuf and grassBuf (64 B stride, read-only storage); instances with scale <= 0 exit early. For each live instance it computes M and A at the instance's mid-height point and writes them to a per-instance buffer of its own (two float16x4, or float32x4 if the A/B shows banding), indexed like the instance buffers. The pass has its own bind-group layout with compute visibility over engine.frameUBO, the cloud history picture and its sampler; build one group per history picture at load. Use textureSampleLevel only.
6. FLOWER_DRAW (flowers.js 178-305): read M and A as two instance-step attributes at shader locations 7 and 8 from that buffer, in every draw of draw() (467-490). Replace `o.color = airBetween(...)` with the per-vertex non-affine part followed by col * M + A.
7. src/gpu/engine.js: in the timer block, append 'pass: flowers air' to the names at line 300 and set `this._tAir = nS + 6;` on a new line after 306. Insert after 446 (`this.bgFrame = this.bgFrames[cur]; ...`), where the cloud history is this frame's whether or not clouds are on: `if (this.parts.plants && nInst && (this.flowers.count || this.flowers.count2 || this.flowers.count3)) this.flowers.encodeAir(enc, cur, this.parts, timer ? timer.compute(this._tAir) : undefined);`. Destroy the new buffers in Flowers.destroy (490).
8. Stretch, only after every task above passes, and only if flowers-live shows more than 50 % of vertex invocations dead: compact live instances in the same air pass into one region per (square, kind), bound with a vertex-buffer offset and firstInstance 0, and drawn with drawIndexedIndirect. That needs no 'indirect-first-instance'. Keep the old path behind ?compact=0, and require pictures identical to the uncompacted path. Otherwise only record the numbers for round 3.
9. Write notes/air-flowers.md: the live and dead counts, the affinity findings, the haze-gate bound and hit rate, the picture differences, and the estimate.

**Files owned**

- src/gpu/wgsl/common.js (whole file except line 67)
- src/gpu/flowers.js (whole file)
- src/gpu/engine.js: the timer names at line 300, one new line after 306 (_tAir), and a new block inserted after 446 (the encodeAir call)
- tools/tests/flowers-live.js (new)
- notes/air-flowers.md

**Must not touch**

- src/gpu/wgsl/common.js line 67 and the Frame struct (far-flight)
- src/gpu/wgsl/sim.js and src/gpu/sim.js (the instance layout a, b, c, d of 64 B and the buffer names stay as they are)
- src/gpu/engine.js outside lines 300, the new line after 306 and the new block after 446 (in particular _skyUniforms 534-603 and 405-407)
- src/gpu/wgsl/painted.js, src/gpu/wgsl/clouds.js
- the cloud height

**Interfaces.** Consumes engine.sim.flowerBuf, giantBuf and grassBuf: 64 B instances in the existing layout, written by the 'flowers near', 'giants near' and 'grass near' stages in sim.step (engine.js about 419), before the new call after 446. village-grass keeps that layout and those names. Adds Flowers.encodeAir(enc, cur, show, desc): cur is the history index made current at 446, show is engine.parts, desc is the timer descriptor or undefined. New timer slot 'pass: flowers air' at index nS + 6; bench groups it under 'other', so busy and work include it. hazeOver and skyBase keep their signatures, so every caller compiles unchanged.

**Acceptance**

- npm install, then node tools/build.mjs: builds with no errors
- node tools/tests/flight.test.mjs, powers.test.mjs, governor.test.mjs, lod.test.mjs, makerect.test.mjs and node --expose-gc tools/tests/bench-costs.test.mjs: all pass
- With node tools/serve.mjs 8080 dist running: node tools/bench-dry.cjs check, check "&benchplace=snow" and check "&benchplace=desert" each end 'errors: none'
- node tools/phys.cjs tools/tests/flowers-live.js --url "?place=prairie&nogov&nofolk" --w 1204 --h 540: live and dead counts per draw recorded; 0 pipeline or shader-module creations after load
- Base = the dev branch tip this branch last merged, served on 8081. tools/tests/still-ab.js at 1204x540 with &nofolk against base on prairie (start, daisies, dandelions, sunward, h60, h300out), desert (start, h300), snow (start, h60, h300) and ?place=test (start, h300): at most 2/255 on flower and grass pixels, at most 1/255 elsewhere, including dark shaded grass and the desert's dust. Difference histograms in notes
- views-sky.js and views-air.js pictures against base: at most 1/255 (skyBase rewrite)
- ground-gates.js (repository root served on 8082) on prairie, views ground,300,1000: skyBase evaluations per pixel before and after; the &ab picture is within 1/255
- lab-flowers.js, lab-giants.js and lab-grass.js pictures at 1204x540 before and after, in notes: fire, scorch and frost colours unchanged
- Where the browser offers timestamp-query, engine.timer.names includes 'pass: flowers air' and its slot reports a time; otherwise the slot index is checked in the test

**Expected gain.** On the prairie ground: about 0.15-0.4 ms of work at full clock. Per-instance air gives 0.1-0.25 (render pass only), the skyBase rewrite 0.03-0.08 (part of it in the sky pass in every view), and the haze gate 0.03-0.1 on plants, folk and near ground. The stretch compaction could add 0.3-1 ms if most instances are dead; that is unknown until flowers-live runs.

**Risks.** Air worked out at an instance's mid-height instead of per vertex can show on tall giants near fog banks or cloud edges; keep within the A/B limits or keep that part per vertex. f16 precision of A on bright haze: use f32 if banding shows. The added compute pass runs between the cloud resolve and the main pass, over visible tiles only.

## Package `gov-knobs` (mixed, size M)

**Goal.** Make the governor's clock reading true (one fix for sim-2 and integration-2, including the bench report's own read-outs), and give the governor two new cheap steps: a 4th clouds level of 10 steps, and a far-knob step that turns worldShape off beyond the window. Add the test that proves no pipeline is compiled after load at any knob level.

**Findings:** sim-2, integration-2, gpu-8, gpu-10  
**Depends on (merge order):** far-flight

**Tasks**

1. src/core/governor.js _reading (161-202): keep the 16-reading Window for lastRef. Add a second Window(256) of accepted readings, and replace the min-ratchet at 202: ref is lowered only when that window holds at least 64 readings and its mean is below ref. Give the hold rule (173-196) an absolute floor: hold only when the newest-4 mean rose by more than 25 % AND by more than 0.06 ms, so that quantization noise cannot trigger it.
2. src/main.js calibration (225-235): when burst > 2, raise calFrames from 28 to 40, and calibrate ref and unit with a trimmed mean of the last 24 readings (drop the highest 4 and the lowest 4) instead of the upper median of 12 (`mid`). This resists the clock-up ramp's outliers. The software path (5 frames) uses the mean of whatever readings exist.
3. src/core/bench.js: take the per-frame clock from this.h.governor.lastRef (the hooks already pass the governor, main.js 551, so no main.js change) instead of the single _lastRef (237-238), and make clockOf (432) use a mean, not a median. Add a pure exported function smallestStep(readings) and a Quick-check report line with the smallest nonzero step seen between raw light readings, so that a later round learns the phone's timer quantum. Unit-test the function in bench-costs.test.mjs with synthetic readings, because bench-dry draws nothing and gets no timer readings.
4. tools/tests/governor.test.mjs: add cases for a jittered reference (5 and 10 %), a quantized short reference (0.1 ms and 65.5 us steps on 0.16 ms), a slow drift, and calibration readings with ramp outliers. Assert that the clock reads 0.97-1.03 of the true value within 8 s, and that quantization noise does not trigger the hold.
5. gpu-8: in src/gpu/engine.js line 30 set CLOUD_STEPS = [30, 22, 15, 10]. In src/core/knobs.js give the clouds knob 4 levels, loss [1.2, 3.5, 5]. In src/main.js line 199 clamp ?clouds= to 0..3. Check clouds-r1's fine near steps from inside the layer at ?clouds=3 (views-clouds.js, cloud-history.js), and the snow start, where cloud decks lie over it. Only if bands show near the eye, adjust the near-step share for N < 15 in src/gpu/wgsl/clouds.js (the march step layout, about 440-500). Levels 0-2 must stay pixel-identical, and the cloud height, base and thickness do not change.
6. gpu-10, knob side: the far knob gets a 4th level. It keeps level 2's settings (landDetail, groveReach, farFolk = 2) and sets engine.farShape = 0; levels 0-2 set farShape = 1. Extend FAR_GROUND to [3, 6, 9] and FAR_HIGH to [0.8, 2, 3], keeping the ranking above 150 m. Document farShape in the engine-properties table at the top of knobs.js.
7. Bump KNOBS_VERSION to 2, and update the levels tables in governor.test.mjs, bench-costs.test.mjs and far-knobs.js for the new levels.
8. New test tools/tests/no-compile.js (phys.cjs): after load, wrap device.createRenderPipeline(Async), createComputePipeline(Async), createShaderModule and createBindGroupLayout. Walk every level of every knob with governor.force, drawing 4 frames at each, and fail on any call. Other packages' new pipelines are checked by it on the merged tree.
9. Write notes/gov-knobs.md with the governor test numbers, the clouds level 3 pictures, the knob table and the calibration change.

**Files owned**

- src/core/governor.js
- src/core/knobs.js
- src/core/bench.js
- src/main.js: line 199 (clouds clamp) and lines 225-235 (calibration) only
- src/gpu/engine.js: line 30 (CLOUD_STEPS) only
- src/gpu/wgsl/clouds.js: the march step layout for N < 15 only (about 440-500), and only if needed
- tools/tests/governor.test.mjs, tools/tests/bench-costs.test.mjs, tools/tests/far-knobs.js
- tools/tests/no-compile.js (new)
- notes/gov-knobs.md

**Must not touch**

- src/main.js 163-191, the new block after 214, 311-338 and 610 (lifecycle); lines 192-198 and 215-224 stay unedited, so that the hunks do not abut
- src/main.js 545-592 (the bench handle: not needed, bench.js reads hooks.governor)
- src/gpu/engine.js outside line 30
- src/gpu/wgsl/painted.js (far-flight reads engine.farShape); src/gpu/wgsl/post.js (sharpen)
- the cloud height, base and thickness (clouds.js and engine.js u[396-398])
- the reference stage: keep 'sim: light', with no second timing and no load units in play

**Interfaces.** Sets `engine.farShape` (1 or 0) from the far-knob level. far-flight writes it to u[416] and reads it as F.worldx[0].x; until far-flight merges, the step is a no-op on the GPU. CLOUD_STEPS gains index 3 = 10, so engine.cloudQuality can be 3. KNOBS_VERSION = 2, and the far and clouds knobs have 4 levels each. engine.plantReach keeps [1, .72, .5, .36] and engine.farFolk keeps 0..2, because village-grass and villages-look key their own costs on them. bench.js exports smallestStep(readings).

**Acceptance**

- npm install, then node tools/build.mjs: builds with no errors
- node tools/tests/flight.test.mjs, powers.test.mjs, lod.test.mjs, makerect.test.mjs, node --expose-gc tools/tests/bench-costs.test.mjs (with the smallestStep cases) and node tools/tests/governor.test.mjs (with the jitter, quantum, drift and outlier cases): all pass
- With node tools/serve.mjs 8080 dist running: node tools/bench-dry.cjs check, check "&benchplace=snow" and check "&benchplace=desert" each end 'errors: none'
- node tools/levels-test.cjs prairie and node tools/levels-test.cjs snow: no graphics errors at any level, the new ones included
- node tools/phys.cjs tools/tests/no-compile.js --url "?place=prairie&nogov" --w 1204 --h 540: 0 creations at every knob level
- Base = the dev branch tip this branch last merged, served on 8081. tools/tests/still-ab.js at ?clouds=0, 1 and 2, 1204x540, prairie and snow, against base: pixel-identical
- views-clouds.js and cloud-history.js at ?clouds=3 from inside and below the layer on prairie, and views-snow.js start at ?clouds=3: pictures in notes, with no bands near the eye
- far-knobs.js runs with the far knob at level 3 and sees engine.farShape == 0 (on the merged tree after far-flight, the 300 m picture changes only beyond the window)

**Expected gain.** Clouds level 3 saves about 0.15-0.3 ms when taken; the far step saves about 0.1-0.3 ms at 300 m once far-flight is in. The work figure becomes about 4-14 % truer, so the governor over-commits sharpness by about 0.5-1.8 ms less near the ceiling. The bench report's clock and work-at-full-clock columns become trustworthy for later rounds.

**Risks.** Coarser near steps at level 3 can band inside the layer. Changing the calibration changes every remembered level, which the KNOBS_VERSION bump handles. A trimmed mean that still starts high is corrected within about 8 s by the long window. There are several small edits in main.js: keep strictly to lines 199 and 225-235.

## Package `sharpen` (quality, size S)

**Goal.** Sharpen the picture at the two lowest sharpness steps, where the phone sits about 92 % of the time and the browser stretches a 0.75-0.94 MP picture to the screen (look-8). Its cost belongs to the resolution knob: it is on only at levels 5-6, where the post pass works 1:1 instead of over 3 MP, and off (amount 0, branch skipped) at levels 0-4. So the default level-2 pictures of every other package stay identical.

**Findings:** look-8, gpu-9  
**Depends on (merge order):** none

**Tasks**

1. src/gpu/wgsl/post.js: under a uniform branch on U.grade.z > 0, take the centre and 4 neighbours one picture texel apart: textureSampleLevel at uv plus or minus 1/textureDimensions(tColor), which works both 1:1 (canvas fit) and stretched (read-back rig). Tonemap each tap and apply a CAS-style limiter and negative lobe on the tonemapped values or tonemapped luma, never on raw HDR, which halos the sun. Then mix in the red rim as today. U.grade.w stays spare.
2. src/gpu/engine.js 405-407: set p[6] = (this.resLevel >= 5 && !this._sharpenOff) ? 0.22 * ss(0.9, 0.5, w / this.cw) : 0, using the existing ss helper; this is about 0.21-0.22 at levels 5-6. Read ?sharpen=0 once into this._sharpenOff (`??=` with URLSearchParams, as engine.js 146 reads lod3d).
3. New test tools/tests/sharpen.js: prairie start, h300out and snow h300 at ?res=5 and ?res=6 with &present=canvas (the canvas-fit path) and with the read-back presenter, sharpen on and off, at 1204x540. Also a crop around the sun at a low sun and a crop of grass at the start, to check halos and grass aliasing.
4. Write notes/sharpen.md: pictures, the chosen amount, and the cost by pixel count (4 more taps at 0.75-0.94 MP, inside a resolution step that saves about 0.5 ms of post work).

**Files owned**

- src/gpu/wgsl/post.js
- src/gpu/engine.js: lines 405-407 (post UBO) only
- tools/tests/sharpen.js (new)
- notes/sharpen.md

**Must not touch**

- src/gpu/engine.js outside 405-407 (far-flight's new line after 398 sits just above: leave 399-404 as they are)
- src/core/knobs.js and governor.js (no new knob: the resolution knob owns the cost)
- the tonemap curve and exposure

**Interfaces.** postUBO p[6] (U.grade.z) holds the sharpen amount, 0 at resolution levels 0-4; p[7] stays spare. ?sharpen=0 forces it off. It reads engine.resLevel and this.cw only.

**Acceptance**

- npm install, then node tools/build.mjs: builds with no errors
- node tools/tests/flight.test.mjs, powers.test.mjs, governor.test.mjs, lod.test.mjs, makerect.test.mjs and node --expose-gc tools/tests/bench-costs.test.mjs: all pass
- With node tools/serve.mjs 8080 dist running: node tools/bench-dry.cjs check, check "&benchplace=snow" and check "&benchplace=desert" each end 'errors: none'
- Base = the dev branch tip this branch last merged, served on 8081. tools/tests/still-ab.js at the default level, 1204x540, prairie and snow, against base: pixel-identical. At ?res=6&sharpen=0: pixel-identical to base at ?res=6
- node tools/levels-test.cjs prairie: no graphics errors, levels 5 and 6 included
- tools/tests/sharpen.js pictures in notes: crisper ridges, houses and cloud edges, with no halos at the sun or bright sky edges and no extra grass shimmer

**Expected gain.** A cost, not a saving: about +0.03-0.06 ms at levels 5-6, inside a step that saves about 0.5 ms of post work, and 0 at levels 0-4. Look: crisper ridges, houses and cloud edges at the phone's real sharpness.

**Risks.** A limiter tuned too hard shows halos or grass shimmer; keep the amount mild. In the read-back rig, levels 5-6 are stretched in the shader rather than by the browser, so check both presenters.

## Package `village-grass` (quality, size M)

**Goal.** Keep tall grass and small flowers off village yards, paths and crops, and give wheat and pasture their own look (look-5), with an analytic test against the field rows the village code already writes each frame.

**Findings:** look-5  
**Depends on (merge order):** none

**Tasks**

1. src/gpu/sim.js, in the instance-buffer block (206-212): create a small storage buffer as a top-level Sim field `villageRows`, so that Sim.destroy sweeps it. It holds a vec4 header (count, flags, 0, 0) and up to 64 rows of two vec4 each: (x, z, yaw, kind) and (halfLen, halfWidth, seed, strength).
2. src/gpu/sim.js: add a method setVillageRows(rows, n, camX, camZ, on), inserted after addFuel() and before `async read` (908). From engine.folk.ground (uncut rows, exactly as _fillVillages writes them) it picks the nearest 64 field, yard, path and crop rows whose rectangle comes within 60 m of the eye, and uploads them with writeBuffer each frame. When `on` is false, the count is 0.
3. src/gpu/engine.js: insert one new line after 347: `this.sim.setVillageRows(this.folk ? this.folk.ground : null, this.folk ? this.folk.nGround : 0, cam.x, cam.z, (this.plantReach ?? 1) > 0.36);`. The test is skipped at the plants knob's lowest level, so that knob owns its cost.
4. src/gpu/sim.js 277 and 279: add the villageRows buffer to the 'flowers near' and 'grass near' declares only; 'giants near' (278) is unchanged. The pipelines are created at load as today.
5. src/gpu/wgsl/sim.js: in the flowersNear template (2025-2107), emit the villageRows binding and the row test only when !giant. Also add both to GRASS_NEAR (2115-2208). Per clump: a bounding-circle early-out per row, then the rotated-rectangle test. Yards (6) and paths (0) kill clumps with a soft 1 m edge broken by mott noise copied (not imported) from the FIELDS fragment shader. Wheat (1) gets an even height of about 0.8 and a straw colour; pasture (4) is scaled to about 0.15. Giants and trees are left alone. The instance layout (64 B: a, b, c, d) and o.c's meaning stay as they are.
6. New test tools/tests/village-grass.js, in the prairie home village: on the ground in the yard at 4 yaws (no grass pops into view when turning), by a wheat field, and from 60 m. Then teleport to a village more than 400 m away so that the window moves, and check that the culled clumps still lie on the rows. Print the clumps culled and the rows uploaded, save pictures at 1204x540 before and after, and wrap the pipeline-creation calls after load (must be 0).
7. Write notes/village-grass.md, including why the per-village view cone in _fillVillages (slack 1.3 R) only drops villages behind the eye, where the grass is not drawn either.

**Files owned**

- src/gpu/wgsl/sim.js: the flowersNear template and GRASS_NEAR, 2016-2208
- src/gpu/sim.js: the instance-buffer block 206-212, the declares at 277 and 279, and the new setVillageRows method inserted before read() (908)
- src/gpu/engine.js: one new line inserted after 347
- tools/tests/village-grass.js (new)
- notes/village-grass.md

**Must not touch**

- src/gpu/wgsl/sim.js outside 2016-2208 (sand-rest owns the Sim struct, REST, GRANULAR and GROUND)
- src/gpu/sim.js outside the named ranges (sand-rest: 108, 111, 259-270, 405-413, 662-836; lifecycle: 415-500, 636-651)
- src/gpu/folk.js, src/gpu/wgsl/folk.js, src/game/folk.js (villages-look)
- src/gpu/flowers.js (air-flowers)
- the Sim uniform struct: no new lanes

**Interfaces.** Reads engine.folk.ground (a Float32Array, GROUND_FLOATS = 8 per row: g0 = (x, z, yaw, kind), g1 = (halfLen, halfWidth, seed, strength), in window coordinates, moved by FolkDraw.shift) and engine.folk.nGround. They are filled by folk.fill (main.js 485) before engine.frame (490). The kind codes are those of the FIELDS comment at src/gpu/wgsl/folk.js 1559-1560 (0 path or road, 1 wheat, 2 green crop, 3 ploughed, 4 pasture, 5 kitchen garden, 6 trodden yard, 7 paddock, 8 desert garden); villages-look freezes them. Adds Sim.setVillageRows(rows, n, camX, camZ, on) and Sim.villageRows (a GPUBuffer whose header holds the row count). flowerBuf, giantBuf and grassBuf keep their names, sizes and 64 B layout (air-flowers reads them). Reads engine.plantReach.

**Acceptance**

- npm install, then node tools/build.mjs: builds with no errors
- node tools/tests/flight.test.mjs, powers.test.mjs, governor.test.mjs, lod.test.mjs, makerect.test.mjs and node --expose-gc tools/tests/bench-costs.test.mjs: all pass
- With node tools/serve.mjs 8080 dist running: node tools/bench-dry.cjs check, check "&benchplace=snow" and check "&benchplace=desert" each end 'errors: none'
- Base = the dev branch tip this branch last merged, served on 8081. tools/tests/still-ab.js with &nofolk (no rows) on prairie and snow against base: pixel-identical
- node tools/phys.cjs tools/tests/village-grass.js --url "?place=prairie&nogov" --w 1204 --h 540: yards and paths are clear, wheat and pasture read as such, nothing pops when turning, the rows stay aligned after the window move, culled counts are printed, and 0 pipelines are created after load (pictures in notes)
- villages-view.js on prairie and desert (run only, not edited): pictures from the ground and at 60 m in notes
- rest-ab.js on prairie with &ab=dry,water still passes (the near stages write no physics fields)

**Expected gain.** Quality: yards, paths and crops show from the ground. Cost: about +0.01-0.03 ms of compute when a village is near, partly paid back by the culled clumps' draws; off at the plants knob's lowest level.

**Risks.** Rows taken in the wrong coordinate frame after a window move (the move step checks this). The 64-row cap in the biggest villages: take the nearest rows first. A visible grass edge pattern if the mott-noise copy drifts from the FIELDS version.

## Package `villages-look` (quality, size L)

**Goal.** Make villages read right from near and from the air: whole fields with no missing strips or crawling rows (look-2), wisps of smoke instead of pillars (look-3), houses and people that cast sun-directed shadows (look-6), and a frustum cull for folk rows (gpu-11's better fix). Also fold in the folk housekeeping (sim-7, integration-3) and fix the flaky villages-view test.

**Findings:** look-2, look-3, look-6, gpu-11, sim-7, integration-3  
**Depends on (merge order):** village-grass

**Tasks**

1. look-2, fields. In src/gpu/wgsl/folk.js FIELDS (1562), add a near-field pipeline with a 6x24 grid (an override constant) for rows within about 400 m; far rows keep 2x8. Cut near paths into pieces of 24 m or less in FolkDraw.prepare, in a separate near-field instance buffer of FolkDraw's own (destroyed in FolkDraw.destroy). The shared CPU array engine.folk.ground keeps its rows exactly as _fillVillages writes them, because village-grass reads them. Keep the 1.005 nudge. Create both pipelines at load. Use the fine grid only while (engine.farFolk ?? 0) < 2 (far-knob levels 0-1); that knob owns the cost. In the fragment shader (about 1609) use `mpp = max(v.k2.y, max(fwidth(v.loc.x), fwidth(v.loc.y)))` for every row kind and the garden beds.
2. look-3, smoke (SMOKE 1731): before plumeAt, compute Hn = mix(24, 42, smoothstep(300, 1500, distance(F.cam.xyz, foot))) * size. Set near alpha to about 0.4 with a stronger fade toward the top, and mix the top colour toward airColor. Keep the lean floor, the blue-grey base and the far widening.
3. look-6, shadows (SHADOWS 1359; src/gpu/folk.js drawShadows 995 and the shadow rows in prepare 826). Put the caster's height in s0.z: wall height plus roof rise for houses, body height for people and animals. In the vertex shader, shift each vertex by shadowVec * t, where t ramps 0..1 across the footprint away from the sun and shadowVec = -sunDir.xz / max(sunDir.y, 0.25) * height, clamped to 3x height. Cast strength = smoothstep(0.05, 0.3, sunDir.y) * landLit(spot) * cloud shadow, so that a house already in a mountain's or a cloud's shadow casts none. Always keep the contact blob, and keep the row's own yaw.
4. gpu-11: in FolkDraw.prepare (src/gpu/folk.js 826), skip creatures and houses whose bounding sphere (roof height included) lies outside the 4 view planes in engine.lod._planes, as terrainlod._visible uses them. Apply the same test to their shadows and marks. Keep the far-figure growth and the 1800 m house cut as designed.
5. sim-7: in src/game/folk.js, make _answer (449-452) return an offset, or -1, and have its 3 callers (471, 509, 1085) index sim.folkData directly.
6. integration-3, folk items: use dt in _blendAct (577), remove the duplicate comment (830-831) and the first, overwritten st.damage (343-344), and document ground row fields 15 and 23 in the gpu/folk.js row doc (25, 28).
7. The flaky test: villages-view.js desert home60 counts change from run to run. Find the camera flake and make the test deterministic (fixed frame counts and a settle wait), so that three runs print identical counts. Also wrap the pipeline-creation calls after load in that test (must be 0).
8. Write notes/villages-look.md.

**Files owned**

- src/gpu/folk.js
- src/gpu/wgsl/folk.js
- src/game/folk.js
- tools/tests/villages-view.js
- notes/villages-look.md

**Must not touch**

- the ground-row contract: GROUND_FLOATS = 8; the field order (x, z, yaw, kind | halfLen, halfWidth, seed, strength); the kind codes as documented at src/gpu/wgsl/folk.js 1559-1560; MAX_GROUND; the names engine.folk.ground and nGround; and what _fillVillages writes into that array (cut pieces go into the near buffer only)
- src/gpu/engine.js, src/main.js
- src/gpu/wgsl/painted.js (LAND_WGSL is imported, not edited)
- src/gpu/terrainlod.js (read _planes only)

**Interfaces.** Keeps the engine.folk.ground and nGround contract for village-grass (above). Reads engine.farFolk (the far knob, 0..2) for the near-field grid, and engine.lod._planes for the frustum test. Any new GPU object is destroyed in FolkDraw.destroy (lifecycle's leak check enforces this).

**Acceptance**

- npm install, then node tools/build.mjs: builds with no errors
- node tools/tests/flight.test.mjs, powers.test.mjs, governor.test.mjs, lod.test.mjs, makerect.test.mjs and node --expose-gc tools/tests/bench-costs.test.mjs: all pass
- With node tools/serve.mjs 8080 dist running: node tools/bench-dry.cjs check, check "&benchplace=snow" and check "&benchplace=desert" each end 'errors: none'
- node tools/phys.cjs tools/tests/villages-view.js on prairie, desert and snow, three runs each: identical counts and 0 pipeline creations after load. Pictures before and after at 1204x540 show whole fields with no strips and no crawl when moving
- folk-scene.js and folk-look.js pictures at 1204x540 at a low sun and at noon: shadows lie away from the sun and none show inside mountain or cloud shadow; smoke reads as wisps near and stays visible far
- folk-far.js counts: folk index-verts at 300 m, at 1000 m and in snow fall (from about 94k, 37k and 58k), with no far house or figure lost in the matching pictures
- Once village-grass has merged, run tools/tests/village-grass.js on the merged tree: same culled counts and pictures as on village-grass's branch
- Base = the dev branch tip this branch last merged, served on 8081. tools/tests/still-ab.js with &nofolk against base: pixel-identical

**Expected gain.** In flight about 0.02-0.05 ms less, from the frustum cull. Near smoking villages, 0-0.05 ms less blended fill. Near villages, +0.02-0.06 ms for the fine field grid, owned by the far knob. Shadows cost about 0. About 5-10 kB less garbage per frame. Look: whole fields, wisps instead of pillars, and houses and people that stand on the ground.

**Risks.** A long shadow at low sun can sink into bumpy land: watch the 3x clamp. A frustum sphere that is too small pops tall houses at the screen edge: use the roof height. The fine grid's near buffer must follow FolkDraw.shift on a window move.

## Package `snow-valley` (quality, size M)

**Goal.** Make the snow home valley read as a glacial trough instead of a ruled canal with a rectangular floor forest (look-1, the only high-severity look item), in the window and the coarse world alike. Restore the broken 'mouth' regression view (look-10). Diagnose, with tests only, which layer draws the dark forest 'mat' from the air (look-9's lead), for round 3.

**Findings:** look-1, look-10, look-9  
**Depends on (merge order):** none

**Tasks**

1. In src/world/places/snow-home.js homeGround (80-111), every new term sits OUTSIDE `if (fine)`, because homeGround is also the coarse world's ground (snow.js:70, fine = false) and the rivers' point ground (snow.js pointGround). Use only wavelengths of 90 m or more, which the coarse lattice (21-42 m) can carry. Widen the per-side 2D noise on half (lane 4, fbm x/300) from 45 to about 100-120, and add a slower 2D term (lane 3, fbm/1100) of about 60, so that the two walls wander independently.
2. Soften the wall's start: replace the hard t = max(0, d - half*0.5)/900 onset with a softplus-like ramp over 20-40 m whose start is moved by noise. The floor edge, the forest edge and the rock line then stop being one ruled crease.
3. Shift s only away from the centreline: s' = s + 40*n(x/90, z/90)*smooth(30, 90, d), with n either a new 6th homeFields lattice lane or evaluated directly; window build time must stay within +5 % (maps-stats prints it). Feed the same s' to floorAt AND to the moraine term mo = |s' - (sLake+150)|. Do not bend VALLEY.
4. Invariants, checked by a node script in the notes: floorAt along the centreline (d < 30 m) is unchanged, so the stream, SPRING, sBed and snow-net's homeFloorAt(s) are unchanged; the start spot's ground height changes by under 0.1 m; LAKE_LEVEL is unchanged and the lake's ice area is within 10 %.
5. look-10: in tools/tests/views-snow.js, move the 'mouth' standpoint about 40 m south-east, off the gravel bed onto the grass, to about (550, 2810) with yaw 0.75. Check it with node tools/mapview.mjs snow out.png home. Do not change the wet-gravel colour.
6. look-9, diagnosis only, with a new test tools/tests/far-forest.js and no shader change. At views-sky a300 over the snow start, at ?res=6, toggle the engine parts that exist (plants, trees, groves). If the crown wash has no switch, identify it as what remains with all of them off. Find which layer draws the dark mat and the flat dark-green pine tongue 400-600 m out on the valley wall. Record the culprit and a proposed one-line change for round 3: for example, meanC's snow share at painted.js 954, which is painted.js and therefore not this package's file.
7. Write notes/snow-valley.md with mapview crops before and after (home and world), the invariants, the views and the look-9 diagnosis.

**Files owned**

- src/world/places/snow-home.js
- tools/tests/views-snow.js
- tools/tests/far-forest.js (new)
- notes/snow-valley.md

**Must not touch**

- VALLEY, SPRING, sBed, LAKE_LEVEL, the start spot, snow-net.js, snow-rivers.js, snow.js
- other places' map code (only the snow home hash may change)
- any GPU code (painted.js included: the look-9 change waits for round 3)

**Interfaces.** None at runtime: the snow home map data changes on purpose, in the window and the coarse world alike. The plants scattered on the floor follow the new floor.

**Acceptance**

- npm install, then node tools/build.mjs: builds with no errors
- node tools/tests/flight.test.mjs, powers.test.mjs, governor.test.mjs, lod.test.mjs, makerect.test.mjs and node --expose-gc tools/tests/bench-costs.test.mjs: all pass
- node tools/home-hash.mjs: only the snow line changes (prairie and desert identical to base)
- node tools/coarse-match.mjs snow (default spots unchanged) and node tools/coarse-match.mjs snow 11116,10296 10556,11006 10146,11546 (home spots): the coarse world agrees with the window as well as before (mean and 99th-percentile differences in notes, not worse than base)
- node tools/tests/maps-stats.mjs snow: no new over-steep loose snow beyond a small increase, build time within +5 % (stats in notes)
- node tools/mapview.mjs snow home.png home and node tools/mapview.mjs snow world.png world: the walls wander independently, there is no rectangular forest, the stream, lake and start are unchanged, and the world's rivers show no new breaks
- views-snow.js start, down, ridge and mouth at 1204x540: the mouth shows the green valley mouth again
- villages-view.js snow (run only): the home village stands on the floor
- plants-draws.js snow: plant index-verts at most +5 % at the start, h60 and h300
- With node tools/serve.mjs 8080 dist running: node tools/bench-dry.cjs check, check "&benchplace=snow" and check "&benchplace=desert" each end 'errors: none'
- Base = the dev branch tip this branch last merged, served on 8081. tools/tests/still-ab.js on prairie and desert against base: pixel-identical

**Expected gain.** 0 ms on the GPU: it is map data built in workers at load, with at most one extra 2D noise per home-map cell. Look: the first view after take-off in snow reads as a glacial trough, seen alike near and from afar.

**Risks.** A shifted moraine or floor could leave the start spot or the stream perched or buried (the invariants script guards this). The world's river courses near home can change through pointGround (mapview world checks this). Plant counts on the floor change (plants-draws checks this).

## Package `lifecycle` (robustness, size L)

**Goal.** Free the old place before the new one loads, and catch GPU objects that outlive their engine on the merged tree. Clear the storm on Reset, take out the cold first-move hitches with a warm-up both the game and the harness run, time the move's GPU copies, and fix the stale notes.

**Findings:** sim-8, integration-1, integration-5, integration-7, sim-4, sim-3, integration-4, integration-6  
**Depends on (merge order):** sand-rest, far-flight, air-flowers, gov-knobs, sharpen, village-grass, villages-look, snow-valley

**Tasks**

1. integration-1: Engine.destroy (src/gpu/engine.js 678-682) also destroys the textures in this.cloudHist (an array) and this.cloudNoise (an object): `for (const t of this.cloudHist || []) t.destroy(); for (const t of Object.values(this.cloudNoise || {})) t?.destroy?.();`. After destroying, it drops its CPU references: map, sim, plants, flowers and folk set to null.
2. sim-8: Sim.destroy (src/gpu/sim.js 636-651) adds kept.clear(), _keep = null and map = null, and explicitly destroys lifecycle's own query set (kill() only catches textures and buffers). WorldStream.destroy (src/world/stream.js 41) also drops this.spare and any pending job's next arrays.
3. src/main.js 163-191, before loadMap: move governor.saveLevels() up from line 191, then call engine.destroy(), set engine = null, call powers.setMap(null), and set folk = null, map = null and governor = null. First check every use of these names between loadMap and line 192: around, setPlace and camera read only the new map, the error handler tolerates null, and the frame loop is stopped. Thus the old place, the old governor's knob closures included, is unreachable while the new map is built.
4. integration-5: tools/tests/place-change.js wraps g.gpu.device.createTexture, createBuffer, createQuerySet and their destroy, tagging each object with an engine generation that is bumped at each g.play. After each change it fails on any undestroyed object from an older generation, except an explicit allow-list of device-level objects (device.js read-back and presenter buffers). It reports performance.memory, where available, before and after each change. For one real window move it reports the textures and buffers created, without asserting zero.
5. integration-7: in the reset branch (src/main.js 610) add `engine.skyFx.storm[3] = 0; if (engine._shadowRef) engine._shadowRef.ok = false;`. Do not null cloudPrev, which would bring back the start-up grain.
6. sim-4: export one warm-up that both the game and the harness call. WorldStream gets a warm(map) method: 2-3 movePlants calls through the same code path a real move takes (a nonzero step, on the home window's plants, results discarded; first check that movePlants does not mutate its inputs). Sim gets warmMove(), inserted after _loadMove ends (after 453): one _rect piece per field, built and discarded, never uploaded. main.js calls both in a new block inserted after 214, behind the loading screen; tools/tests/move-harness.mjs calls the same two before its first move. Output must not change.
7. sim-3 step 1: in Sim.shift (sim.js 455-500), when the device has 'timestamp-query', time enc1 (the shifted copy) and enc2 (the copy back) separately. Use a small query set of the Sim's own, made in _loadMove, and empty compute passes with timestampWrites around each group of copies, resolved and read back asynchronously into sim.moveCopyMs = [shifted, back] with a sequence number. The result arrives a few frames later, so followWindow (main.js 311-338) checks the sequence on later frames and marks a separate event 'move copies: X ms shifted, Y ms back'. Add createQuerySet and resolveQuerySet to move-harness's mock so the path runs in node. The copies themselves are unchanged.
8. integration-4: in NOTES.md fix line 104 (the clock stage is now 'sim: light') and line 1026 (the terrain fragment stage reads 15 textures plus the frame group's cloud picture: 16 of 16) in place. Add one-line '(since round 1: ...)' annotations under the far-light and dense-clouds session sections, and leave line 440 as it is. The sim-tiles placeholders are sand-rest's.
9. integration-6: update the comment at src/gpu/util.js 34-37 to say that the device asks for 10 storage buffers and 8 storage textures while layouts are held to 8 and 4.
10. On the merged tree, before reporting: run gov-knobs' tools/tests/no-compile.js and the extended place-change.js over everything the other packages added.
11. Write notes/lifecycle.md with leak counts, memory figures and move-harness numbers.

**Files owned**

- src/main.js: lines 163-191 (place change), a new block inserted after 214 (warm-up), 311-338 (followWindow: the copy-timing event only), 610 (reset branch)
- src/gpu/engine.js: destroy() 678-682
- src/gpu/sim.js: _loadMove 419-453 (not the comment at 415-418), the new warmMove inserted after 453, shift() 455-500, destroy() 636-651
- src/world/stream.js: destroy() (41), the spare handling it needs, and the new warm(map) method
- src/gpu/util.js: the comment at 34-37
- tools/tests/place-change.js, tools/tests/move-harness.mjs
- NOTES.md
- notes/lifecycle.md

**Must not touch**

- src/main.js 192-199, 215-235 and 545-592 (gov-knobs edits 199 and 225-235)
- src/gpu/engine.js outside destroy()
- src/gpu/sim.js outside the named ranges (sand-rest: 108, 111, 259-270, 405-413, 662-836; village-grass: 206-212, 277-279, before read())
- the window move's output bytes (move-harness --check must stay byte-exact)
- cloudPrev (keep the history on Reset)

**Interfaces.** Every package that creates GPU objects destroys them in its own destroy(), or keeps them as top-level GPUTexture or GPUBuffer fields of Engine or Sim (or {buf} objects on Sim), which the sweeps catch; place-change.js enforces this on the merged tree. Adds WorldStream.warm(map), Sim.warmMove() and sim.moveCopyMs with its sequence number, and a 'move copies' event.

**Acceptance**

- npm install, then node tools/build.mjs: builds with no errors
- node tools/tests/flight.test.mjs, powers.test.mjs, governor.test.mjs, lod.test.mjs, makerect.test.mjs and node --expose-gc tools/tests/bench-costs.test.mjs: all pass
- node tools/phys.cjs tools/tests/place-change.js --url "?place=prairie&govmem=1" --w 1204 --h 540: it fails on base (cloud history and noise textures left alive) and passes on this branch, merged with every other package, with zero leaked objects; memory figures in notes
- node tools/tests/move-harness.mjs --check: byte-exact; the first three moves' prepare frames no longer show the 5-7 ms cold spikes (numbers before and after in notes); the mock timestamp path produces moveCopyMs
- With node tools/serve.mjs 8080 dist running: node tools/bench-dry.cjs check, check "&benchplace=snow" and check "&benchplace=desert" each end 'errors: none'
- A scripted Reset during a storm (in place-change.js or a small test of its own): storm[3] reads 0 on the next frame and the shadow re-marches
- node tools/phys.cjs tools/tests/no-compile.js on the merged tree: 0 creations at every knob level
- Base = the dev branch tip this branch last merged, served on 8081. tools/tests/still-ab.js against base on prairie, desert and snow: pixel-identical (no look change)

**Expected gain.** No frame time. About 50-60 MB lower peak CPU memory on a typical place change (up to about 100 MB with a full kept set) and about 25 MB lower peak GPU memory, so less risk of Android killing the tab. The 10-30 ms page-work spikes of a session's first 2-3 window moves go away. After Reset the sky matches the world at once instead of up to 40 s later. The copy timings decide the deferred sim-3 flip.

**Risks.** Nulling names before loadMap can break a reference made during load: check every use. The leak check can flag legitimate device-level objects: keep the allow-list explicit. The warm calls must not mutate the live map or plants (move-harness --check guards this). On a software GPU without timestamp-query, only the mock covers the timing path.

## Deferred

- snow calm-tile class (material SLEEP in sand and snow, 48 % of snow tiles): Not bit-exact by construction: snow lying still still runs slide, melt and carry tests, and needs phone-sim-1's full condition list. sand-rest builds the word machinery it would reuse, and its census measures the share of truly bit-static snow tiles. Round 3 sizes and builds it from that number.
- gpu-5 (b): indirect compaction of flower draws: A stretch task in air-flowers, only if its flowers-live counts show more than 50 % dead vertex invocations and every other task passes. Otherwise it is round 3's first item, with the counts in hand. It needs a vertex-buffer offset per region (no 'indirect-first-instance'), and Dawn adds a validation pass per indexed indirect draw.
- gpu-4 and the far groves on the ground (0.63 M index-verts per prairie ground frame): gpu-4 is refuted as written: no cap culls anything from the start, and the near-skip never fires. The tight-box part ships in far-flight but helps only from altitude. On the ground the grove cards are mostly hidden behind grass, and BRIEF's phone note (cutting triangles from 3 M to 2 M changed nothing) argues against vertex-count cuts. Finer chunks or a far-card LOD wait for the phone Costs 'groves' part.
- sim-5: A 4th simulation level would become the phone's normal physics (level 2 was held 91 % of the time). The owner would feel half-speed slides, steppy fire and capped storm carry, and at period 8 lifted water comes down 1.6 times. Wait for sand-rest and the next Quick check.
- sim-3 (step 2, the flip; step 3): The flip is M-L: it touches bind groups across engine, plants, folk and sim, and leaves a cloud-slab seam mid-cycle. Its gain is unknown until lifecycle's copy timings come back from the phone. Step 3 (cover and K) saves under 1 MB of about 240 and puts rain in the wrong place.
- sim-6: Page work only, while the phone is GPU-bound, so it buys no sharpness. A camera-keyed cache risks popping houses at the screen edge in fast turns.
- sim-4 (slicing movePlants): Only if the warm prepare frame still shows in the phone's hitch list after lifecycle's warm-up has taken out the cold spikes.
- sim-7 (_square and folkpose garbage) and cpu-7 folkpose rework: No phone trace shows GC pauses, and the out-parameter rework risks aliasing bugs. Only the certain _answer part ships, in villages-look.
- gpu-2 (b): the .z/.w bake: It removes about 3 of about 40 reads, at the cost of a 17th texture slot, 20 MB and a switch only the owner can turn.
- gpu-1/gpu-2 textureGather on tWorld, gpu-6 tH textureGather: The bytes fetched stay the same (128-bit texels), and the gain is unproven without a phone A/B. far-flight's guard removes the modulos anyway. The gathers need a new sampler binding in the terrain layout, on top of far-flight's shader changes: round 3.
- look-9 fix: Refuted as a frost dusting: it would contradict the 70 m snow line. snow-valley runs the diagnosis (tests only); the change, likely one line in painted.js, comes in round 3, once the culprit layer is known.
- look-7: Refuted: each proposed fix is a no-op or a regression, and the cause of the holes is not established. Measure first with cloud-history.js at views-sky a300 and ?clouds=2.
- gpu-9, gpu-11 (as written), integration-6: gpu-9 is a statement; its sharpen ships as the sharpen package. gpu-11's size cut is refuted; its frustum-test better fix ships in villages-look. integration-6 is refuted as a risk, and only the stale util.js comment is fixed (lifecycle).
- window-move steady 48 MB of spare map arrays; AHEAD_MS as a knob: The spare arrays are a deliberate double buffer that avoids allocating about 48 MB on every move; they are freed on a place change (lifecycle). AHEAD_MS is the move frame's own page work spread out: a knob would add complexity and save nothing.
- sky-1 (cloud occluder) and sky-10 (skyBase table): The bench flight holds under the cloud base, so sky-1 gains about nothing on the route. sky-10 needs a 17th texture, and air-flowers' exact skyBase rewrite takes most of its gain without one.
- far-light leftovers (afar-6, integ-5, integ-3, the mirrored r-channel past the rim) and round 1's low items (near-8, near-9, afar-9, merge-2/3/4/5/7/9, integ-2/4/6/7): Not re-audited this round, so there is no new evidence. They are low-value look items next to this round's measurable ones; they stay on the list for round 3's audit.

## The critic's review of the draft (addressed in the final plan above)

- (issues) Wrong engine.js line numbers (checked on r2base). far-flight's 'new line after 383' lands inside the brushes for-loop (382-393). gov-knobs' 'post UBO 389-391' is the end of that same loop; the post UBO is really at 405-407. air-flowers' 'after 432' is `cp.end()` inside `if (this.parts.clouds)`, before the resolve; the right spot is after 446 (`this.bgFrame = this.bgFrames[cur]`). destroy() is at 678-682, not 677-681. A session that follows the numbers would put two packages' edits 6 lines apart in one block. It would also give the flowers a 2-frame-old cloud history and skip the air pass whenever clouds are off, which leaves the flowers black in the Costs run's clouds block. Fix the anchors to these lines: 398 (after u.set(this.worldPos, 380)), 405-407 and 446.
- (issues) 'The base build on 8081' is not defined once earlier packages have merged. Each session merges the dev branch before reporting, but compares against ccr-b27f577a-uc4k9k as it was at the start. After far-flight (snow ripples), air-flowers (haze gate, skyBase) and gov-knobs (sharpen) merge, the 'pixel-identical vs base' checks of village-grass, villages-look, snow-valley and lifecycle fail, or get ignored. State the rule: base = the dev branch tip that the package last merged in.
- (issues) The sharpen as fed: p[6] = 0.22*smoothstep(0.9,0.5,w/cw). At the default resolution level 2 (the rig and the phone's start) that is 0.034, so every test picture changes. At levels 2-4 the post pass covers the full canvas of about 3 MP, so the sharpen costs 0.1-0.2 ms for an amount of 0.03-0.16 that nobody can see. Only at the canvas-fit levels 5-6 is it 0.03-0.06 ms. Gate it to levels 5-6 (or amount >= 0.1). Also put the knob's loss value in the plan; 'read the governor's choice rule' leaves the design to the session. Note that a 0.05 ms saving is below the trial noise: the governor would judge it as 'saved nothing' and put the sharpen back, so in practice no knob controls it.
- (issues) air-flowers' haze gate is not 'under 1/255 by construction'. The term it drops is airTint*(1-T), up to about 0.0035 x sky colour (about 0.8) in linear HDR. After exposure 0.72, the ACES curve and pow(1/2.2), that changes a dark pixel (linear col 0.03) by about 2.2/255 (33.9 to 36.1). The 1/255 check will fail on shaded grass and folk. Make the gate relative to the colour, for example skip only when max(1-T) times an upper bound of the air colour (from uniforms) is under about 0.003*(lum(col)+0.01), or lower the threshold to about 0.001.
- (issues) air-flowers' A/B covers only the prairie. The haze gate and the skyBase rewrite change every place: the desert's dust (F.air.x mixes dust into airTint), the snow's fog and ?place=test. Add still-ab on desert, snow and ?place=test.
- (issues) air-flowers' new compute pass has no timer slot, and the plan forbids touching the timer names at engine.js 300-310. So the governor's busy and work readings, and the Costs table, never see its cost. encodeAir should also follow the same parts.flowers and parts.grass switches as flowers.draw, so the Costs 'flowers' and 'grass' parts include it.
- (issues) bench-dry.cjs replaces engine.frame with a stub (bench-dry.cjs:17), so it draws nothing and gets no timer results. Three acceptance items therefore verify nothing: air-flowers' 'no pipeline created after load', gov-knobs' 'report shows the quantum line' (it would hold no readings) and lifecycle's 'move marks carry the copy timings'. Replace them with a phys.cjs test that wraps createRenderPipeline(Async), createComputePipeline(Async) and createShaderModule after load and asserts zero calls over N real frames, including at the new knob levels. Check the timestamp path with move-harness' mock, since SwiftShader may not offer timestamp-query.
- (issues) far-flight's 'tWorld loads per far vertex' count cannot be instrumented the way ground-gates works: ground-gates counts per pixel in the fragment shader, and WebGPU forbids storage writes in the vertex stage. Specify a static count from the WGSL, or pass a flat varying through to the fragment.
- (issues) far-flight gpu-2(a): the named range 468-476 includes the tK read (skyMap, line 475). The sky map covers twice the window, so beyond the window it holds real rain, cloud and smoke values. Skipping it changes the look. Name the 7 reads to skip (tL, tV, tS, tX, tPaint, tSh, tE) and say tK stays outside the branch.
- (issues) far-flight gpu-3's 3D let-go uses 'map.solidAt at the chunk centre + 40 m'. Plant chunks are 96 m (scatter.js CHUNK), so on the snow valley walls a chunk spans 58-96 m of height. Centre + 40 m can sit below the chunk's top trees, which then disappear at their reach. Use the chunk's highest land from lod._query (_qHi) plus the tallest tree, and dy = 0 when the eye is below that.
- (issues) far-flight never checks ?place=test, which is not a world: beyond the window it uses the mirrored map, and the haze varying and the beyond-window gating touch that path. It also never checks a window move. Grove and plant chunks now go through _visibleNode, which maps window coordinates through _wx0 while the groves use worldPos. Add still-ab on ?place=test, and plants-draws after a window move.
- (issues) snow-valley: homeGround serves both the window (fine) and the coarse world (fine=false, snow.js:70). The new wall-width noise, the soft wall start and the s' jitter must sit outside `if (fine)`. Otherwise the window and the far land disagree: a step at the window edge in the valley, and the old canal seen when looking back from afar. coarse-match's snow spots are far from home (9216-12288), so they cannot catch this. Add a check of the home area, coarse against fine. Also replace 'pine draws must not grow much further' with a number, for example index-verts at most +5 % at start, h60 and h300.
- (issues) village-grass reads engine.folk.ground after _fillVillages has already culled it with a camera cone (`seen`, game/folk.js:1196) and faded it by reach, and the grass then caps it at 32 rows. Yards beside or under the eye can be missing while the grass there is still drawn. villages-look's 24 m path pieces will then crowd the 32-row cap within 60 m. Add village-grass.js to villages-look's acceptance, and a window-move step to village-grass.js, whose rows must stay in the frame FolkDraw.shift uses. The kind codes live in wgsl/folk.js:1559-1560, not in gpu/folk.js's row doc as the plan says.
- (issues) look-2's fine field grid only runs while plantReach >= 0.72 (plants levels 0-1). When the phone is over budget the plants knob is likely at level 2-3, so fields stay cut in two exactly where this medium look fix was meant to show. Either keep it always on within about 200-400 m (+0.02-0.06 ms, only near villages) or tie it to the far knob.
- (issues) lifecycle's sim-4 check: move-harness runs in node and never runs main.js, so a warm-up block added after main.js:214 is not exercised. Export one warm function (in stream.js or sim.js) that both main.js and the harness call. The copy timings come back asynchronously, so they cannot go into the synchronous move mark at main.js:336; emit a later 'move copies' event. Sim.destroy's kill() only destroys objects with createView or mapAsync, so the new GPUQuerySet needs an explicit destroy, and the leak check should wrap createQuerySet too.
- (issues) gov-knobs' bench.js task needs governor.lastRef, but bench only sees the handle built at main.js ~545-592 (`ref: () => governor.ref ?? calibration.ref`, line 552), which no package owns. Either assign those lines to gov-knobs or have bench.js keep its own mean of the last 16 readings. Also add `node tools/levels-test.cjs prairie` to walk the new levels (clouds 3, far 3, sharpen) in a browser, and check clouds level 3 in the snow (cloud decks over the start), not only on views-clouds.
- (issues) gov-knobs' calibration uses a mean of the last 24 readings, but the sim-2 sceptic warned that a mean takes in outliers from the clock-up ramp and stalls. Use a trimmed mean (drop the top and bottom 4 of the 24), and add an outlier case to governor.test.
- (issues) Package size. gov-knobs mixes three unrelated jobs (governor measurement, a new clouds level with picture checks in the layer, and a look feature that needs halo tuning). far-flight carries the refuted look-9 diagnosis, which needs many picture runs, on top of 8 exact edits. Move the sharpen (post.js plus p[6]) to its own small package or a later round, and make look-9 optional or round 3, so the two perf packages land.
- (issues) sand-rest fills sim-tiles' RESULTS, COUNTS and PICS from runs of its own modified code, which would mislabel sim-tiles' record. Run rest-ab on the unchanged base first; that run also gives sand-rest its baseline. Runtime is also a problem: two censuses of about 900 steps plus 12 rest-ab runs and 4 new scenarios, on a software GPU at about 1 step/s, against the handover's ~250-step / 900 s guideline. Run the full matrix only at sched=2 and pick subsets with &ab= at 0 and 1.
- (issues) Merge order. The strict line starts with sand-rest, the slowest package, which holds up far-flight, air-flowers and snow-valley although they do not depend on it. Merge as packages are ready, keeping only the real constraints: village-grass after sand-rest, villages-look after village-grass, gov-knobs after far-flight, lifecycle last.
- (issues) The biggest costs are left alone. By the plan's own figures the round saves about 0.45-1.1 ms against a 3-5 ms gap. (1) The snow world's sand-and-snow stage: 48 % of its tiles hold calm material (sim-1 audit: 'a separate step'). That is about 0.6 ms a frame at level 2, where sand-rest gives snow nothing. It is neither planned nor deferred with a reason. (2) gpu-5(b), indirect compaction of dead flower instances, possibly 0.3-1 ms on the prairie ground. It waits for flowers-live counts that air-flowers produces within this round. Make flowers-live its first task, and either allow (b) as a stretch goal when more than about 50 % of vertex invocations are dead, or put it first in round 3. (3) The far groves send 0.63 M index-vertices every prairie ground frame and remain untouched; the tight box only helps from altitude.
- (issues) sand-rest adds 16 wind loads per tile and reads the 8 neighbours' words in every stage. On snow, where almost nothing rests, that is pure added cost, and no knob controls it. Measure it in the notes, or skip the test where it cannot pass, for example when the world holds no empty tiles at all.
- (overlaps) src/gpu/engine.js:382-393 (the brushes loop). Taken literally, far-flight's 'insert after 383' and gov-knobs' 'edit 389-391' both land in this block, 6 lines apart, which risks a merge conflict and broken code. The real targets are 398 (u[416] beside u.set(this.worldPos, 380)) and 405-407 (the post UBO).
- (overlaps) src/gpu/engine.js:425-446. air-flowers' anchor 'after 432' is inside lifecycle- and clouds-adjacent code, in the clouds-only march block before the resolve. It must go after 446; no other package edits 425-446.
- (overlaps) src/main.js:545-592, the bench handle (ref at line 552). gov-knobs' bench.js change needs a lastRef accessor here, but these lines belong to no package; lifecycle owns 163-191, 214, 311-338 and 610, and gov-knobs owns 199 and 225-235.
- (overlaps) src/gpu/sim.js:405-448. sand-rest owns wake() and tileCensus() (405-413). lifecycle adds warmMove 'beside _loadMove' (419-448). If it goes in before _loadMove's comment (415-418), the hunks touch and conflict; put it after line 448.
- (overlaps) src/gpu/sim.js:259-279. sand-rest edits the Words list and the 'sand and snow' and 'ground state' declares (259-262, 269-270); village-grass edits the near-stage declares (277, 279). They are disjoint, but if village-grass gives only 'flowers near' the new binding, the shared flowersNear(giant) template (wgsl/sim.js:2025) must emit it only when !giant.
- (overlaps) src/gpu/wgsl/sim.js:2010-2016. village-grass' range '2010-2201' starts inside FLOWERS (which ends at 2015); flowersNear really starts at 2025 and GRASS_NEAR ends at about 2207. No other package owns those lines, so this is a wrong number, not a clash.
- (overlaps) src/gpu/wgsl/folk.js:1559-1560, the ground-row kind codes. villages-look owns the file; village-grass depends on the codes. The plan cites gpu/folk.js's row doc instead; freeze these lines in the contract.
- (overlaps) src/gpu/sim.js:638-651, Sim.destroy (lifecycle). It must also cover sand-rest's new word pair (already swept through this.words), village-grass' villageRows (swept as a top-level field) and lifecycle's own query set (not swept by kill(): needs an explicit destroy).
- (overlaps) src/world/places/snow-home.js:80-111 (homeGround). snow-valley owns it, but it is also the coarse world's ground (snow.js:70, fine=false), and the coarse world feeds far-flight's far-land pictures and look-9's far-forest views. The new terms must sit outside `if (fine)`.

Verdict: The plan is sound in outline, but it needs fixes before the sessions start; it is not ready as written. It covers every verified high or medium finding, and each deferral has a reason. File ownership is mostly disjoint, and the interfaces (engine.farShape at slot 416, rest2 at SIM_REST+4, the village rows in their own buffer, encodeAir, the frozen ground-row layout) are enough to work in parallel. Six things must be fixed first:
1. Several engine.js line numbers are wrong for the r2base checkout. The plan's "after 383", "389-391" and "after 432" land inside the brushes loop and inside the clouds-only block before the cloud resolve.
2. "Base build" is not defined for packages that merge after others. The pixel-identical checks then fail, or get waved through.
3. air-flowers' haze gate is not within 1/255 on screen.
4. The sharpen costs most at levels 2-4, where it does almost nothing. It is also on at the test rig's default level, and the governor can hardly turn it off.
5. Some acceptance checks cannot run as written: bench-dry stubs out the frame, WebGPU cannot count per-vertex loads, and the container may have no timestamps.
6. snow-valley's map change must apply to both the coarse world and the window.
The estimated gain for the round (about 0.45-1.1 ms) is small next to a gap of 3-5 ms. Two large levers have no plan and no recorded reason: resting calm snow tiles in the snow world, and gpu-5(b), which the plan's own counts could unlock within this round. Merge by readiness, keeping the depends_on order, not as one fixed line that starts with the slowest package.

## The sceptics' verdicts on the audit

### Lens `gpu`

I checked every gpu finding against /tmp/claude-0/s/755881504675/scratchpad/r2base (5ad3e7c with clouds-r1 and sim-tiles merged). painted.js, common.js and plants.js are unchanged since the audit base. folk.js differs only by plants-folk's review fix 2e8d3e3, and the clouds-r1 source is identical to 40a2096.

Confirmed:
- **gpu-1** is real, exact and cheap: the guard over the 4 i32 modulos in worldCell (painted.js:36-41). This is the best value in the lens.
- **gpu-2(a)** is real and exact, but small. Also skip the tGr read, keep the tWind read (it feeds the sand wisps), and gate on F.world.z > 0.
- **gpu-6, gpu-7 and gpu-8** are real, low-severity and exact (gpu-8 trades a little look for time). gpu-8's 'light steps 2' is already true at 15 steps.
- **gpu-9 and gpu-10** are accurate statements; neither saves anything on its own.

Corrected:
- **gpu-2(b) gain is wrong.** The bake as planned (.z/.w and far light) still leaves worldAt's 4 and worldShape's 12 rgba32uint loads, because those read .x and .y. It saves about 3 reads, not 15-20, so it is not worth the 17th-texture risk. A textureGather path on tWorld with a nearest, mirror-repeat sampler is exact and needs no new texture slot. It also removes gpu-1's modulos on those reads, but it fetches the same bytes, so it needs a phone A/B.
- **gpu-3's cause is incomplete.** Adding height to the let-go test barely changes the cull at 300 m: it removes about 3 % of the area there and about 38 % at 1000 m. The bigger hole is that plant and grove chunks are frustum-tested by engine._seen with one box spanning the whole world's heights. From any eye below the world's top, everything under the eye passes. land-lod's tight _visibleNode (pyramid bounds) is already written for terrain; reuse it for plants.
- **gpu-5(a) cannot be done as worded**, because vertices in a vertex shader cannot share work per instance. The options are a haze-amount gate in hazeOver (exact to 1/255) or per-instance air written by the 'near' stages, which run every frame. (b) indirect draws also need 'indirect-first-instance' or one buffer per list, and Dawn adds a validation pass.

Refuted:
- **gpu-4.** Groves exist only inside the 21.5 km world and the start is its centre. The farthest chunk centre is 13.0 km away, so neither 16 km nor the proposed 12.7 km cap culls anything. The inside-the-window skip can never fire (3072 m chunks against a ~450 m let-go radius).
- **gpu-11.** Far figures are grown on purpose to stay visible, and houses stay at 10 px or more, so a size cut removes almost nothing. The likely cause of 0 px is that the rows are outside the view; the fix is a CPU frustum test.

Across the lens, 'vertex work paid twice' overstates the gain for geometry the GPU culls: binning shades it once and the render pass skips it. BRIEF's own phone note (cutting triangles from 3 M to 2 M changed nothing) also argues for low expectations on vertex-count cuts.

No memory facts bore on this task; nothing new to save.

- **gpu-1** [medium] This is real on the merged checkout. painted.js:36-41 worldCell runs `((i % p) + p) % p` on a vec2i every time it is called: 4 signed i32 modulos, and p = 2*textureDimensions is not a constant. Tint replaces each i32 % with its tint_mod helper (a zero / MIN%-1 guard, then a division), and Adreno has no integer divider. farlight.js:141-147 already guards its mirror this way; worldCell was left unguarded. The call counts check out. A far vertex calls landAt 5 times (worldAt, 4 cells each) plus farWater (4 cells) = 24 worldCell calls. A far pixel makes 4 calls through worldAt (whenever wkM > 0, which also covers the 80-420 m band inside the window), 12 through worldShape while near3 > 0, and up to 4 through crownCanopy. painted.js has not changed since the audit base. The cause is right. The estimate is a little high: p is uniform, so the compiler may compute its reciprocal once, which puts the cost at the low end. The fix is exact: inside the world the mirror changes nothing, so the look and the physics are untouched. The branch is coherent, because the rim is more than 10 km from the start, which sits at the world's centre (HOME 9216 of 21504). Better fix: Apply the guard as written: `if (all(i >= vec2i(0)) && all(i < vec2i(n))) { return textureLoad(tWorld, i, 0); }`. Check it with ground-gates' &ab= A/B for bit-identity. If the worldShape reads move to textureGather (see gpu-2), give that sampler addressMode 'mirror-repeat'. Mirror-repeat reproduces worldCell's mirror exactly, so the modulos disappear on those 12 calls as well. Gain: About 0.1-0.2 ms at 300 m, 0.25-0.5 ms at 1000 m, and about 0.02 ms on the ground, plus about 0.03-0.08 ms of far-vertex work (binning and render). How I got it: 64-80 modulos per far pixel x about 15-25 Adreno instructions each (fewer if 1/p is hoisted) x 0.15 MP of far pixels at 300 m or 0.40 MP at 1000 m, priced at about 1.2 ms per 1000 instructions per megapixel. Confirm with the Costs 'farLand' part.
- **gpu-2** [medium] (a) holds and is exact. Beyond the window of a world, wk = wkM = 1, so painted.js:497-507 fully replaces L, Vw, S, X, P, Sh and E. The only thing carried over is X.w, which nothing in the fragment shader reads (it is only passed through at 501 and 507). The tGr read at about line 678 is also fully replaced beyond (gk = mix(tGr, farTall, wkM = 1)), so it can be skipped too. tWind (wv) beyond still feeds the sand wisps (659) and the strokes (790), so skipping it would change the look. Leave it. Because sLin is clamp-to-edge, these reads land on cached edge texels, so the saving is small. (b) The gain is wrong for the bake as planned (PLAN-227 lines 239 and 455: only the .z/.w layers plus far light). worldAt still has to point-load the same 4 rgba32uint cells for .x (height) and .y (shore code), and worldShape's 12 loads read .x only. So the planned bake removes about 3 of the roughly 40 reads (far light 4 -> 1) and turns the 4 canopy taps into mipped samples. Its 'saves 15-20 reads' only holds for the original pic-2 bake with height/normal/water layers, which round 1 deferred for look reasons. As planned it is not worth the 17th-texture risk, the 20 MB and the switch that only the owner can turn on. Better fix: (a) Now: wrap the 7 window-field reads and the tGr read in `if (!(beyond && F.world.z > 0.0))`. Today 'beyond' already implies a world, because farLand.z = 0 for worlds, but the explicit test is more robust. Keep the tWind read. (b) Do not ship the .z/.w bake as planned. To cut the 12 worldShape loads, try textureGather on tWorld (component 0) with a new non-filtering sampler (nearest, mirror-repeat): 3 gathers instead of 12 loads, and one gather for the vertex shader's farWater. It is exact (sample at (fl+1)/n, n is a power of two), needs no new texture slot (the terrain pipeline has 4 samplers) and removes gpu-1's modulos there. Texels are 128-bit, so the bytes fetched stay the same: A/B it on the phone. A height/normal bake layer only with a look check from 300 m. Gain: (a) About 0.03-0.1 ms at 300 m: about 0.14 MP beyond x 8 cached samples, roughly 1.1 M fetches at the cache-hit rate. (b) as planned: about 0.05-0.15 ms at 1000 m, not 1-2 ms. The gather variant: about 9 fewer fetch instructions per far pixel within about 4 km of a 300 m eye, maybe 0.1-0.3 ms at 300 m if fetch issue is the limit. Unproven; measure it.
- **gpu-3** [low] The code facts are real. The tree chunk test (plants.js:694-704) uses horizontal d2 only, while the shader lets a tree go on the 3D distance. The proposed fix gains little, though. Snow pines are size 0.4-1.5 (snow.js:397), so a chunk's biggest tree lets go at g ≈ 1.5 x 7/(2.5 x 0.0026) ≈ 1.6 km at the floor. Adding height shrinks the horizontal reach to √(g²−Δy²): 1587 m from 300 m up (about 3 % less area) and about 1270 m from 1000 m up (about 38 % less). At 300 m the trees sent are mostly visible small trees (2.1 % px), so there is little waste there. The bigger hole, which the audit missed: plants and groves are tested by engine._seen (engine.js:204) -> terrainlod._visible, which uses one box from the whole world's lowest land to its highest + 60 m (engine.js:141-144). From any eye below the world's top, every chunk under the eye passes the frustum test. land-lod tightened this only for terrain pieces (_visibleNode, using the height pyramid). Trees exist only in the 3 km window, so from 1000 m nearly all of them lie under the bottom of the view, which matches 489k index-verts for 0 px. 'Paid twice' is also overstated for geometry the GPU culls: it is shaded once in binning and skipped in the render pass. Better fix: Test plant and grove chunks against the tight per-node box: `this._seen = (x, z, s) => this.lod._visibleNode(x, z, s)`, or a separate seen for plants. That box already adds 60 m over the chunk's highest land, plus 40 m and the window's lowest land inside the window, which covers trees and piled snow. It is exact, already written and tested for terrain, and a few pyramid cells per chunk on the CPU. Add the audit's 3D let-go term on top (per-chunk top from map.solidAt + 40 m) as a cheap extra for 1000 m. Gain: With the tight frustum box: snow 1000 m about 0.05-0.15 ms (most of the 489k index-verts, about 165k triangles, culled on the CPU instead of in binning); snow 300 m about 0.01-0.03; prairie flight about 0.02-0.05. The audit's let-go term alone: about 0.01-0.04 ms at 1000 m and about 0 at 300 m.
- **gpu-4** [REFUTED] The fix as written cuts almost nothing. (1) Groves are built only inside the 21.5 km world (buildGroves loops over coarse cells 2..n-2), in 7x7 chunks of 3072 m, and the start is at the world's centre (HOME = 9216). The farthest chunk centre is √2 x 9216 = 13.0 km away, and the CPU test is on chunk centres with a half x 1.42 margin. So groveR = 16 km culls nothing from the start, and neither would the proposed 12.7 km cap (12.7 + 2.2 km is more than 13.0 km). The '37 % less area' assumes the world fills the 16 km disc; it does not. (2) 'Skip chunks wholly inside the window and nearer than the let-go distance' can never fire: the let-go radius inside the window is 7/(6 x misc.w x fine.w) ≈ 450 m at the floor, and a chunk is 3072 m across. (3) The identical 627,156 index-verts in the ground, flowers, 300 m and 1000 m views, with 1.4-2 % px, points to occlusion (grass covers 87-89 % of the ground view) and to the loose frustum box (see gpu-3). No distance cap reaches either. The per-card let-go itself is cheap ALU; most of the cost is primitive culling.
- **gpu-5** [medium] The code facts are real. flowers.js:187 returns early for instances with scale <= 0 or of another kind, but only after every vertex of the mesh has run. Giant tiles are drawn once per kind present (_square adds a draw per kind bit), so in a mixed tile most of the 256 instances are dead in each draw. Every live vertex calls airBetween (flowers.js:303): cloudShadow (1 read), hazeOver -> airTint -> airColor -> skyBase (about 12-16 transcendentals), and cloudsOver (a mat4 and 1-2 reads). (a) cannot be done as worded: vertices in a vertex shader cannot share work per instance. Moving the air into the 'flowers near'/'giants near'/'grass near' stages is possible: they are not in SCHEDULES, so they run every frame. But it needs the frame uniforms and the cloud picture bound in compute, plus a wider instance (the 64 B are fully used). Unless the cloud passes come first, it would read last frame's cloud picture, a one-frame lag of the veil. (b) is plausible but costs more than stated: drawIndexedIndirect with a non-zero firstInstance needs the 'indirect-first-instance' feature (else use one buffer or offset per list), and Dawn adds a validation compute pass for indexed indirect draws. The 'half are empty' figure is a guess. Better fix: A cheap exact step first: in hazeOver (common.js:211), compute t = airTau and T first, and skip airTint/skyBase when max(1−T) is under about 0.003-0.004. The haze it would add is then under 1/255 by construction (prairie haze 0.00017/m gives 1−T ≈ 0.003 at 20 m). It helps flowers, plants, folk and near ground in one line, but it only pays within about 25-30 m, while flowers reach 50-127 m. For the full per-instance saving, write the air's multiply and add (rgb each) per instance in the near stages, after making sure the cloud picture is this frame's. Do (b) only if the Costs 'flowers' part is still over about 1 ms. Gain: The haze gate: about 0.03-0.1 ms on the prairie legs. Per-instance air in the near stages: about 0.1-0.25 ms (about 0.4-0.5 M live vertex invocations x about 250-300 ALU-equivalents, colour only, so the render pass only). (b): unknown until measured, possibly 0.3-1 ms if most instances are dead.
- **gpu-6** [low] This is real and the fix is exact. In the vertex shader (painted.js:289-301), h = landAt(xz) loads the 4 world cells through worldAt, then farWater(xz) loads the same 4 cells again for .y, and worldAt already computes o.water = farWaterMix(...).x, the same value. A landAtW that returns (height, water) from one worldAt saves 4 loads per far vertex with no change. Near pieces: 5 fieldBilinear(tH) + tD = 24 loads, of which about 12 texels are distinct when e = 3 m (land-lod's notes:175-179 say the same; that helper needs a branch for e == 3 m and the block inside the map). The terrain vertex counts (22k-66k distinct) make this small, as stated. Better fix: Do landAtW (exact). Instead of the 4x4 helper, read tH (r32float, unfilterable) with textureGather and a non-filtering clamp-to-edge sampler. That is one gather per fieldBilinear(...).r instead of 4 loads: 20 -> 5 for a near terrain vertex, and 4 -> 1 in the tree and grove vertex shaders. It is exact (clamp-to-edge matches fieldBilinear's clamp; sample at (fl+1)/N with N = 1024), needs no branch, and textureGather is allowed in vertex shaders. Gain: About 0.02-0.06 ms together: about 30k far vertices x 4 loads, plus about 30-60k near vertices x 8-15 fetches, paid in binning and render. Tree vertices, a few hundred thousand x 3 fetches, are paid once.
- **gpu-7** [low] This is real: common.js is unchanged since build 222. skyBase (135-166) calls exp(-u0*k) with k = 9, 2.6 and 7, plus 6, 14 and 5 in the low-sun branch, pow(s,3), pow(s,12) and pow(s,70), and 2 normalizes. It runs per sky pixel, per ground pixel (through airTint), per live flower or plant vertex, and per march pixel. The rewrite is exact up to float rounding: e = exp(-u0) with integer powers by multiplication, keeping exp(-2.6*u0); s³, s¹² and s⁷⁰ by squaring; airTint's hue ratio is uniform-only, so it can move to the CPU. That is about 14 -> 4 transcendentals. The estimate is a little high, because Adreno's compiler may already turn pow with small integer constants (3, 12) into multiplications. The separate exps cannot be merged by the compiler, though. Round 1 deferred sky-10 as a lookup table that needs a 17th texture; this version needs none. Better fix: As proposed. Verify with ground-gates' A/B (at most 1/255). If gpu-5's haze gate is done, it removes many of the per-vertex skyBase calls first, so this one then pays mainly in the sky pass. Gain: About 0.03-0.08 ms: 0.29 MP of sky x about 8-10 transcendentals saved (at about 4 ALU slots each), plus about 0.1 MP of ground and up to about 0.5 M flower vertices.
- **gpu-8** [low] The facts are right. CLOUD_STEPS = [30, 22, 15] (engine.js:30); the clouds knob has 3 levels (knobs.js:39); box rays take 7 steps (clouds.js:466) and highLayers runs at the end. Ground rays below the base skip the layer part and do only box steps, so the level change acts only on sky rays, which carry most of the march cost. The bench flight holds at 300 m (benchscript.js:68), under the 860 m prairie base, so sky-1's occluder gives about nothing on the route. One part of the fix is already true: the light steps are select(2, 3, N > 16), so they are 2 at 15 steps too. Risks the audit did not name: clouds-r1's fine near steps from inside the layer (2 -> 6 within 2 km at 15 steps) get coarser at 10 steps, so check views-clouds for bands near the eye; and the governor test and its levels table change. Better fix: As proposed: CLOUD_STEPS gains 10 or 11, the clouds knob goes to 4 levels with a loss of about 5, and views-clouds and cloud-history pictures from inside the layer are checked. Keep sky-1 deferred. Gain: About 0.15-0.3 ms when the governor takes it: 15 -> 10.5 layer steps is about 30 % of the layer part of the about 1.0-1.1 ms march at full clock.
- **gpu-9** [low] This is a fact, not a saving. _fitCanvas (engine.js:319-324) makes the canvas the picture's size at resolution levels 5 and 6 (RES_STEPS 0.56 and 0.5, i.e. 0.94 and 0.75 MP), so post is 1:1, and about 0.67 ms x 0.75/3.0 ≈ 0.17 ms is a fair estimate by pixel count. Drawing straight into the swap chain is rightly rejected (HDR particles, smoke, decals and exposure). The sharpen is a look item that adds cost; it belongs with the look lens. Better fix: No performance action. If sky-9's sharpen is taken up, ship it as a look change, mild and keyed on renderW/cw, at a cost of about 4 extra cached reads per pixel at 0.75 MP. Gain: 0 ms saved; the sharpen would add about 0.03-0.06 ms.
- **gpu-10** [low] The table matches knobs.js. resolution; plants = plantReach + treeLetGo; far = landDetail + groveReach + farFolk, ranked to go first above 150 m; clouds have 3 levels with no level below 15 steps. No knob reaches the far land's per-pixel cost except resolution: landDetail trims pieces, not pixels. Adding a step that skips worldShape (12 of about 40 reads) beyond the window under 'far' would give the far knob real savings in flight, at a look cost seen only from the air (the light on ridges and gullies of a few cells). Better fix: First make worldShape cheap without any look change (gpu-1's guard, and gpu-2's gather path). Then, if flight is still over budget, add the worldShape skip to the 'far' knob's top step, which needs a uniform flag (for example a free farMat or farView slot) and a check from 300 m. Gain: The knob step would give about 0.1-0.3 ms at 300 m when taken (12 of about 40 reads on about 0.15 MP); less if the gather path lands first.
- **gpu-11** [REFUTED] drawSolid (folk.js:971-993) does draw every row of creatures and awake houses with no view test. But the proposed sub-pixel test would cut little and works against the design. Far figures are grown on purpose to stay visible: people by gr up to about 2.35x, animals toward about 7 px up to 3.2x (folk.js:858-866). Houses (8 m and more), within the 1800 m horizontal cut that was chosen on purpose (840dfac), stay at 10 px or more from 300 m. So 7·size/(d·misc.w) < 2.5 removes almost nothing at 300 m. The likely cause of '93,735 index-verts for 0 px' is that the rows lie outside the view: the home village and the animals under and behind the eye when flying at 300 m. That calls for a frustum test, not a size test.

### Lens `sim`

I checked all eight sim findings against the merged checkout at /tmp/claude-0/s/755881504675/scratchpad/r2base. All eight are real on 5ad3e7c, and none is refuted, but several have fixes or estimates that need correcting before they go into the plan.

- **sim-1** (sand and snow EMPTY class): the bit-exact idea holds, but the fix as written has five gaps. Without them it would not be bit-exact.
  - The upwind M sample reaches diagonal tiles, so EMPTY must be judged from all 8 neighbours, not 4.
  - The wind max needs the whole 4x4-texel footprint, not 2x2, plus the shed>0 case.
  - Snowfall needs a 'cold' test; the existing 'warm' bit cannot rule it out.
  - A gravity guard is needed: the gravity field stays negative for about 4-5 frames after a lift, while rest.z can already be 1 at levels 0-1.
  - The new streak needs its own wake counter.
  - The honest gain is about 0.29-0.33 ms a frame at level 2 (prairie, desert), nothing on snow. The 16-step census is probably an upper bound for long play.
- **sim-2** (governor clock): the mechanism is real; my simulation reproduces 0.95 and 0.91 at 5% and 10% jitter. The saturation rule re-learns the cap in the same biased units, so it is low severity. Do only fix (b), a 64-reading ratchet, plus a test. Skip (a), summing wind into the reference, and (c), a mean calibration.
- **sim-3** (window-move copies): the byte count is confirmed by move-harness (48 copies, 15.78 MB written). The ms figure is unmeasured and partly hidden under page work.
  - Measure enc1 and enc2 separately.
  - Step 3 (cover, K) saves nothing.
  - Step 2 (flip) must keep the slab-stepped cloud box on copy-back, and it is M-L effort, not M.
- **sim-4** (prepare frame): reproduced in node; warm prepare frames are 1.2-2.2 ms, about 2.5-9 on the phone, not 6-25. Only the first 2-3 cold moves (about 10-30 ms on the phone) cost frames. Warm movePlants and _rect behind the loading screen first; slice movePlants only if still needed.
- **sim-5** (level 3, period 8): the arithmetic is right, but the physics check missed one thing. At period 8, lifted water comes down 1.6 times (water from nothing), and fire steps at 3.75 Hz. The phone sits at its floor about 91% of the time, so this would become its normal physics. Defer it.
- **sim-6, sim-7**: real, low, page work and garbage only, no sharpness gain.
- **sim-8**: real, but the proposed fix does not free the memory. powers.map still holds the old map, and the old governor's knob closures keep the old Engine and Sim alive. The destroy calls must drop their CPU-side references too. Typical saving is about 50-60 MB, not 100.

Nothing in the repository was changed. My only scratch file is the clock simulation, /tmp/claude-0/s/755881504675/scratchpad/plan-r2/sceptic-sim/ratchet.mjs.

- **sim-1** [medium] The core claim holds on the merged code. GRANULAR (wgsl/sim.js 828-833, granCell 846-1131) works every cell of every run. On a dry cell with L=A=M=0 and empty 4-neighbours, every term is either 0 or scales what lies there, except the ones the auditor lists, so the stores are L=A=M=0 and H=G. G is the Gd field, bound at sim.js:280. So a bit-exact EMPTY class is possible, and the barrier already exists.

The fix as written has five correctness gaps:
(1) mAdv (line 985) samples M bilinearly upwind. At normal winds that reaches under 1 cell, and from a corner cell it can land in the DIAGONAL tile. A 4-neighbour word test misses lifted water or loft drifting in from there.
(2) The wind map is 256² (4 cells per texel). The cells of an 8-cell tile sample texels 2t-1..2t+2 (4x4), not 2x2, so a 2x2 max does not bound u for the crowns test. The test must also cover world.shed>0: stripOf sheds in a calm. All three places set shed 0, but places without a weather table default to 1.
(3) Snowfall needs T<=0.5 somewhere in the tile. GROUND's existing bit only says some cell is above 0, so it cannot rule snowfall out.
(4) rest.z guards gravity only through marksQuiet>=2 ground runs. After a lift or the black hole ends, the Grav field relaxes (exp(-7dt) a frame) and stays negative for about 4-5 frames. `if (g0<0) loft += -g0*dt*9` then raises loft on empty cells. At levels 0 and 1, rest.z can already be 1 in that window.
(5) The streak needs its own wakeRuns, as the water stages have.

Estimate: the audit's 1.3-1.5 ms a run ignores its own tenth-cost assumption. 25-29% x 5.14 x 0.9 gives 1.16-1.34 a run, so 0.29-0.33 ms a frame at level 2. The census was taken only 16 steps after load. Two things can lower the long-run share. Desert sand spreads onto rock over minutes. And dither16c stores values under 6.2e-5 without dithering, so decaying A and M values can stick at 1-2 f16 ulps for good, if the phone keeps f16 denormals. The census is likely an upper bound. I could not re-run it (it needs a browser). Better fix: Keep the plan, with these changes:
(1) Judge EMPTY from the tile and all 8 neighbours. The census already used a full halo, so no gain is lost.
(2) Take the wind max over the tile's whole bilinear footprint, 4x4 wind texels (loaded by lanes 0-15 as water depth does for K). Add `U.extra[3].x > 0` to the 'crowns shed' condition.
(3) Drop the temperature part of the snowfall test: no K anywhere in the footprint and wind.w = 0. Or add a GROUND 'cold' bit (some cell T <= 0.5).
(4) Add a gravity guard: no gravity brush or hole (U.sun.w) for the last 8+ frames, or grav.x >= 0 at every texel of the footprint.
(5) Add wakeRuns['sand and snow'] = 2 in wake(), and work every tile in full while it counts down.

Re-run the census after about 900 steps including a storm, on prairie and desert, before sizing the package. Gate with rest-ab at levels 0, 1 and 2, adding: lift then drop at level 0, a diagonal wind over lift residue, and a lab (shed=1) run with crowns. Gain: About 0.29-0.33 ms a frame at level 2 on prairie and desert (0.58-0.67 at level 1), from the 16-step census minus the tenth-cost skip. Nothing on snow. Likely less after long play. The phase-0 spike drops by about 1.2 ms.
- **sim-2** [low] The mechanism is real. governor.js:200-202: ref only ever falls, to the lowest 16-reading mean seen, and clock = min(1, ref/lastRef) at line 145. My own simulation (scratch ratchet.mjs, 18000 frames at a true clock of 1) reproduces the audit's numbers: 5% jitter reads 0.95, 10% reads 0.91. A 64-reading ratchet gives 0.977 and 0.958.

Once settled, ref is a constant multiplier, so the clock reads low at every clock, not only at full clock. But the saturation rule (line 315: cap = min(cap, work)) re-learns the ceiling in the same biased units. The bias therefore mostly shows in:
- the reported 'work at full clock' figures in the Quick check and Costs tables;
- a transient over-commit before the first saturation (capCool 11.0 came from the old water-depth yardstick);
- a slow drift as the minimum keeps falling over a session.

The 5-10% jitter on a 0.16 ms stage is assumed; nothing on the phone has measured it. No 0.1 ms quantization: the 1.51 ms calibration is one actual reading (main.js:233 takes b[len>>1]), not a multiple of 0.1. So the 0.797 row does not apply. Better fix: Do only (b): ratchet ref on a 64-reading mean (a second Window(64)), or lower ref by a small share of the gap per reading. Add the noisy-reference case to governor.test.

Skip (a). Summing wind brings power-dependent cost (whirlAt and powerWind loops) back into the yardstick, which the move to light was made to avoid. Running light at period 2 is a separate change with a look cost.

Skip (c). Without quantization, the upper median of 12 resists ramp-up outliers in the burst better than a mean does. Gain: No GPU ms. The clock reads about 2-8% truer, depending on the phone's unknown timer jitter. In practice: more accurate full-clock figures, and roughly 0.2-0.9 ms less over-commit in the minutes before the first saturation re-learns the cap.
- **sim-3** [medium] Confirmed: sim.js shift() lines 454-500. Each field gets a shifted copy, cur to oth, in enc1, then a full copy back in enc2. The stills go through scratch and back. 13 fields of 1024² at 92 B a cell checks out. I ran move-harness in node: the move frame asks for 48 copies and 75 writeTexture (15.78 MB), as stated. engine.shift adds paint, about 7.5 MB. So about 240 MB copied. Only page work is timed (main.js:338).

The 8-15 ms is bytes divided by an assumed bandwidth (Adreno's frame-buffer compression could make it faster, slow memory clocks slower). It is also not purely additive: enc1 is submitted first and runs while the CPU writes the strips, so part of it hides under the move frame's own page work. Step 1 (measure) is right and cheap.

Step 3 is worthless. Cover and K are under 1 MB of about 240. And K is only rewritten every 4th frame, so not shifting it would put rain 384 m off for up to 4 frames.

Step 2 (flip) is M-L, not M. Engine (terrain, cloud, figure), plants (two lists), folk (two lists), the sim stages, keepReady/_census and _restore (which writes othOf) all index the copies. And the cloud box C is stepped in 4 slabs, one a frame (SLABS). A flip mid-cycle leaves the not-yet-written slabs of the copy being written unshifted: a seam that the cloud simulation then carries on. Better fix: 1. Measure with timestamp pairs inside enc1 and inside enc2 separately, not one interval from the start of enc1 to the end of enc2. That interval would include the GPU idling while the CPU writes the strips. Report them in the move event.
2. Only if the copies show as a real number: the flip with mirrored bind groups through one sim.groupIndex getter, keeping C (1.8 MB) on copy-back. Add stills' second copies in the same change.
3. Drop step 3. Gain: Not known until measured. Flip plus stills removes about 45-50% of the bytes (about 240 to 120 MB), roughly 3-7 ms of GPU on each move frame by the same bytes-per-bandwidth estimate. That is one move every 5 s at 77 m/s. Less of it is felt where the copies overlap page work.
- **sim-4** [low] Confirmed. followWindow calls stream.prepare (stream.js 231-238) in one go on its own frame, and movePlants (252-282) is one unsliced pass over every plant. I reproduced it with tools/tests/move-harness.mjs (8 moves, node):
- prepare frame: 7.4, 6.2 and 5.2 ms on the first three moves, then 1.2-2.2 warm (mean 2.9);
- frames ahead: max 6.2 cold, 2.4-2.9 warm, median 2.1, 99% 4.2.

At 2-4x for the phone, the warm prepare frame is 2.5-9 ms, not 6-25. That is probably absorbed at about 4 ms of normal page work. The costly ones are the first moves of a session, cold, at about 10-30 ms. The way the cold cost falls over three moves points to JIT warm-up rather than allocation. Better fix: First, with no change to output: warm movePlants (2-3 calls on the home window's plants, dx=dz=0, discarded) and one _rect piece per field behind the loading screen. That takes out the cold spikes, which are the ones that cost frames.

Slice movePlants with a cursor and AHEAD_MS (the audit's fix, same bytes) only if the warm prepare frame still shows in the phone's hitch list. Check both with move-harness --check. Gain: Takes out about 10-30 ms page-work spikes on the first 2-3 moves of a session. Warm moves: about 2.5-9 ms, rarely a late frame. No GPU or sharpness gain.
- **sim-5** [medium] The arithmetic is right:
- rs = min((0.05+0.1sl)*PERIOD, 0.2) is already 0.2 at period 4;
- the carry cap 0.45*3/(PERIOD/30) is 10.1 m/s at period 4 and 5.06 at period 8;
- heat diffusion is 0.0015*8 = 0.012 per run;
- curAt agrees for every schedule at s ≡ 0 mod 16.

But the physics review misses a break in conservation. settleOf = (1-smoothstep)*clamp(stepDt*6, 0, 1). At period 8, sand and snow clamps it to 1.0, while water depth (period 2) adds m0.w*0.4 on each of its 4 runs, from the same unchanged M: 1.6 against 1.0. Lifted water coming down after a lift would bring 60% extra water out of nothing. Period 4 is exact (0.8 = 2 x 0.4). The min(snow, ...) melt overcount also doubles.

The ground state at period 8 updates fire at 3.75 Hz (visible stepping of the front), and the 8*covered*dt term overshoots.

CYCLE 16 doubles every per-cycle bind-group list (sim, engine, plants, folk) and halves how often a schedule switch can happen.

Most important: build 222 sat at simulation level 2 for 91% of the time. A 4th level would become the phone's normal physics, not an emergency step. The owner would feel half-speed slides, wind carry capped at 5 m/s in every storm, and steppy fire. Better fix: Defer until sim-1 lands and round 1's Quick check shows whether the phone still sits at its floor.

If it is built:
- give the water stage the settle share of the sand-and-snow period (settleOf at granular dt ÷ water runs per granular run);
- re-check every pair of stages that must agree (melt, lift, spout, clash, splash, settle);
- consider period 8 for sand and snow only, keeping ground state at 4 so fire stays at 7.5 Hz (about 0.55-0.65 ms instead of 0.9);
- test at ?sched=3 with fire, desert-wind, rest-ab, plus a lift-over-a-lake water-balance check. Gain: About 0.9 ms a frame at the floor without sim-1, about 0.6-0.7 with it (sand and snow only: about 0.5-0.65). Bought with slower, coarser physics in the state the phone is mostly in.
- **sim-6** [low] Confirmed. game/folk.js _fillVillages (1190-1277) rebuilds every far house, ground patch, fence and smoke row each frame, culled and faded by camera distance and direction. gpu/folk.js prepare (938-948) uploads all four buffers every frame. The upload figures (26.4 of 45.6 kB) and the folk.fill time (0.17 ms in the container, of which the far rows are only a part) come from the auditor's pagework.js, which I could not re-run.

This is page work, not GPU. The phone is GPU-bound (busy 73% of the frame, 87.8% of frames not done within 33.4 ms), so it buys no sharpness. Caching on camera position and turn needs care: seen() and the fades depend on the camera, so a stale cache pops houses at the screen edge in fast turns. Better fix: Low priority. If done: skip the far-houses and ground loops (and their writeBuffer) when no village state changed, the camera moved under about 20 m and turned under about 5°, and it has been fewer than 4 frames. Fences and smoke near awake villages stay per frame. Gain: About 0.05-0.15 ms of page work a frame and about 26 kB less upload. No GPU ms, no sharpness.
- **sim-7** [low] Partly confirmed. game/folk.js:449-452 `_answer` returns sim.folkData.subarray(...), a new view for each creature, house and shot every frame. It has 3 callers (471, 509, 1085). With about 60-100 entities that is roughly 5-10 kB a frame.

The _square share (15.1 kB) is not visible in the code: plants-folk already hoisted its arrays, and the sort is garbage-free apart from one subarray per call. So '30-40 kB from the cheap ones' is unverified, and only the _answer part is certain. The effect is fewer minor GCs, not steady ms. Nothing measured on the phone shows GC pauses. Better fix: Make _answer return an offset (or -1) and have the 3 callers index sim.folkData. That is housekeeping, S effort. Leave _square and folkpose until a phone trace shows GC pauses in the hitch list. Gain: About 5-10 kB a frame less garbage (a few percent fewer scavenges, 0.5-2 ms each). No steady ms, no GPU.
- **sim-8** [low] The overlap is real. main.js:165 awaits loadMap before engine.destroy() (line 177), while map, engine and folk still point at the old place.

The proposed fix would not free most of it:
- powers.map holds the old map (powers.setMap runs only after loadMap, line 166);
- the old governor's knob closures capture the old engine (knobs.js addKnobs: `apply: l => engine.setResolution(l)` and others). The old Engine, and through it Sim.map, Sim.kept and the CPU arrays of flowers and plants, stays reachable until `governor = new Governor(...)`, after engine.load;
- Engine.destroy and Sim.destroy only destroy GPU objects and leave the CPU references in place.

Also, kept stores only pieces the player changed, so it is usually far below its 53 MB worst case. The typical overlap is the old map, about 50 MB. Better fix: - In Sim.destroy: kept.clear(), _keep = null, map = null. In Engine.destroy: drop map and the CPU arrays it holds.
- Call engine.destroy() before loadMap, then powers.setMap(null), folk = null, map = null. The frame loop is already stopped: playing is false after quit, paused is true in __game.play.
- Either save the governor's levels before loadMap and set governor = null, or rely on the destroy-side release above.
- Check with place-change.js. Gain: About 50-60 MB lower peak CPU memory on a typical place change (up to about 100 MB with a full kept set). Less risk of Android killing the tab. No ms.

### Lens `look`

I checked all 10 look findings on the merged r2base (5ad3e7c + clouds-r1 245bc7c + sim-tiles). It matches the build the auditor saw: since then only HOUSES/FAR_HOUSES changed in wgsl/folk.js, and the clouds code is identical. Seven stand (look-1, 2, 3, 4, 5, 6, 10, plus look-8 with corrections); two are refuted (look-7, look-9).

**Confirmed, with sharper causes or smaller fixes:**
- **look-1 (snow valley "canal"):** I confirmed it with my own map render. Beyond the straight floor (floorAt depends only on distance along the valley; floor width effectively constant at 75-105 m, wandering about 7 m), the valley's centreline points are almost collinear. The floor meets the walls at a hard crease.
  - The audit's unexplained "canopy rectangle" has the same cause. A dump of the pines channel shows the floor forest cut off by the straight creases and by a straight tree line across the floor.
  - Safer fix: give each wall its own 2D width noise, soften the crease, and shift the step ends only away from the centreline (applied to the moraine too). That leaves the stream, the spring, the world's valley network, the start spot and the lake level unchanged.
- **look-2 (fields cut in two):** real (2x8 vertex grid). The shimmering crop rows have a one-line cause: the fragment shader measures the pixel footprint along the field (loc.x), but every row pattern varies across it (loc.y). Fix: mpp = max(k2.y, fwidth(loc.x), fwidth(loc.y)). The near-grid cost is about 0.02-0.06 ms, not 0.01-0.03.
- **look-3, 4, 5:** confirmed as described. look-3 (smoke) is mostly taste.
- **look-6 (no house shadows):** confirmed, but the cast shadow must be multiplied by the land's lit term and the cloud shadow. Otherwise houses already standing in shade get a second, double-dark shadow.
- **look-10:** confirmed with a map crop. The "mouth" standpoint sits on the stream line. Move it about 40 m south-east onto the grass and keep the yaw.

**look-8 (sharpen): real, but the evidence is out of date.** Since land-lod's canvas fit, at levels 5-6 the screen pass copies 1:1 and the browser does the stretch. So the cost at the floor is about 0.03-0.06 ms, not 0.1-0.2. The sharpen should work on tonemapped values to avoid halos around the sun and bright sky.

**Refuted:**
- **look-7 (cloud pinholes):** fix (c) does nothing for the pixels it targets, because own pixels already blend new samples at weight 1/(n+1), i.e. 1 and 0.5 for n < 2. Fix (a) also does nothing: for an own pixel the "smooth read" is its own sample. Its one-sided neighbours would also grow cloud edges, making the stairs worse. Fix (b) has no finer guide to work from over open sky. The speckle itself is plausible; measure where it comes from first with cloud-history.js.
- **look-9 (snow forest as a dark mat):** there is no "frost" uniform lane, and snow on crowns, per-crown speckle and grove-card frost already exist by temperature. Forest below 70 m is snow-free by design. One code lead to check after diagnosing which layer draws the mat: the far mean carries only cold*0.12 snow, so snowy forest darkens with distance, sooner at 0.75 MP.

Scratch files (no repository changes; I ran mapview and my own node script read-only):
- /tmp/claude-0/s/755881504675/scratchpad/plan-r2/sceptic-look/home.png
- /tmp/claude-0/s/755881504675/scratchpad/plan-r2/sceptic-look/mouth-crop.png
- /tmp/claude-0/s/755881504675/scratchpad/plan-r2/sceptic-look/canopy.png
- /tmp/claude-0/s/755881504675/scratchpad/plan-r2/sceptic-look/canopy-head.png
- /tmp/claude-0/s/755881504675/scratchpad/plan-r2/sceptic-look/scripts/canopy.mjs

Nothing new for memory.

- **look-1** [high] Confirmed on 5ad3e7c from the code and from a map I drew myself. snow-home.js:16-20: floorAt(s) depends only on s, the distance along the valley, so every level change on the floor ends on a straight line across the valley. homeGround (snow-home.js:86-89) puts the floor edge at d = half*0.5, with half = 150 + 60*smooth(0, vlen/2, s) + 45*fbm(x/300) (lane 4). So the floor half-width runs 75-105 m and wanders only about +-7 m, which is effectively constant. Past the edge the wall starts with a hard crease: slope 0 to about 0.6 at t = 0 (wall = 300*(1-exp(-1.8t)) + 60t). The auditor missed one more cause: the VALLEY points (line 10) all head the same way, so the centreline itself is almost straight. `node tools/mapview.mjs snow ... home` (scratch: plan-r2/sceptic-look/home.png) shows a ruler-straight white band from the head to the mouth, with a straight band across it at the moraine. The 'canopy rectangle' has the same cause. I dumped the pines channel (scratch: canopy.png, canopy-head.png, scripts/canopy.mjs): the floor forest is cut off by the straight floor-edge creases, where the slope test in snow.js:345 trips all at once, and by a straight tree line across the floor where floorAt(s) passes 135-205 m. So no separate bug in the pines inputs is needed. The proposed fix works in principle but has gaps. w(s) from a 1D noise moves both walls together (a bulging canal). The s-jitter as written would also shift the floor along the centreline, but the centreline is shared: snow-net.js:218 (homeFloorAt(s) for the world's valley network), SPRING/sBed, the stream bed, and the start spot about 15 m off the line on the moraine. And the moraine term (mo = |s - (sLake+150)|) is not jittered, so the moraine and the step it sits on would come apart. Phone estimate (0 ms) is right: the map is built in workers at load. Better fix: In homeGround: (1) widen the existing per-side 2D noise on half (lane 4, fbm x/300: 45 -> about 100-120) and add a slower 2D term (lane 3, fbm/1100, about 60), so the two walls wander independently. (2) Soften the wall's start: t = softplus-like ramp over 20-40 m, its start moved by noise, so the floor edge, forest edge and rock line stop being one ruled crease. (3) Shift s only away from the centreline, s' = s + 40*n2(x/90, z/90)*smooth(30, 90, d), and feed the same s' to floorAt AND the moraine term. Then the stream, SPRING, snow-net's homeFloorAt(s), the start and LAKE_LEVEL stay as they are. Do not bend VALLEY (it would move the lake, start and stream). Checks: home-hash (snow only should change), coarse-match snow, maps-stats snow, mapview home, villages-view snow (the home village on the floor), views-snow start/down/ridge. Gain: 0 ms on the GPU (map data). One extra 2D noise per home-map cell when a window is built in a worker: negligible against the 3 s budget. Look: the first view after take-off in snow reads as a glacial trough, and the floor forest's rectangle goes too.
- **look-2** [medium] Confirmed in code and unchanged since round 1 (git diff 0db4492..HEAD touches only HOUSES and FAR_HOUSES in wgsl/folk.js). FIELDS vs (wgsl/folk.js:1572-1596) draws 2 x 8 quads, 96 vertices non-indexed (gpu/folk.js:1022). groundY = landAt (fieldBilinear inside the window, painted.js:191-204) is read only at those vertices, with a +0.05 m lift and pos.z *= 1.005 (reversed-Z: about 0.5 % of distance, so about 0.5 m at 100 m). Round 1's probe measured 0.21-0.64 m of land rising between vertices, so from 60-300 m the land cuts through. Paths are cut into pieces of up to 160 m (game/folk.js:1211). The crawling rows are also real, and the cause is sharper than the audit says. In the fs, mpp = max(v.k2.y, fwidth(v.loc.x)) (wgsl/folk.js:1609), and loc.x is the ALONG coordinate. But every row pattern varies ACROSS: rows(v.loc.y, ...) for wheat, green crop, ploughed and the desert garden, and fract(v.loc.y/1.2) for kitchen beds. When the rows lie across the line of sight, their footprint is never seen, so the existing fade (smoothstep(0.25, 0.6, mpp/p)) does not fire. Cost estimate is low. A 6x24 grid is 864 vertex invocations per near field (non-indexed), not 'a few thousand vertices' in all. With 30-60 near fields x 3 fieldBilinear that is about 26-52k invocations, and on a tile-based GPU the vertex work is partly repeated in binning. I'd say 0.02-0.06 ms, still small. MAX_GROUND is 1536 rows, so cutting near paths into 24 m pieces fits. Better fix: Do the near-field pipeline as proposed (override grid 6x24 within about 400 m; far rows and paths stay 2x8; near paths cut into pieces of 24 m or less on the CPU; keep the 1.005 nudge). Create both pipelines at load. For the crawl, use the one-line fix in place of a separate fade: mpp = max(v.k2.y, max(fwidth(v.loc.x), fwidth(v.loc.y))). That fixes every row kind and the garden beds at once. Gain: About +0.02-0.06 ms for near fields, only when a village is within 400 m. The row-footprint fix is 0 ms. Look: whole fields with no missing strips, and no shimmering rows when flying.
- **look-3** [low] Confirmed in code (wgsl/folk.js:1745-1800, unchanged). H = 42*size*(0.75..1.25), and size is about 1 near a village (game/folk.js:1240: size = 1 + min(1.5, d/4000)), so near plumes are 31-52 m tall. Peak alpha is 0.6, the base colour is light blue-grey and gets paler toward the top, and the lean floor is 0.12, so in calm air they stand upright. The fix is round 1's sceptic version, and it keeps far plumes (they are a deliberate cue for seeing villages from afar). This is mostly taste: real wood smoke in calm air does rise tall, so it should not outrank the measurable items. H must come from distance(F.cam, foot), worked out before plumeAt; the per-vertex dist in the vs is computed after the plume's position. 'Negative cost' is fair but small: shorter near plumes cover about 40 % fewer blended pixels, and only when the eye is near a village. Better fix: As proposed: Hn = mix(24, 42, smoothstep(300, 1500, distance(F.cam.xyz, foot))) * size, worked out before plumeAt. Near alpha about 0.4 with a stronger fade toward the top, and the top colour mixed toward airColor/sky. Keep the lean floor, the blue-grey base and the far widening. Gain: About 0 to -0.05 ms, and only in views close to smoking villages (less blended fill on a tile GPU). Look: wisps, not pillars.
- **look-4** [medium] Confirmed. painted.js:721 adds t1*0.085*aa1*rippleSnow. aa1 = 1 - smoothstep(0.16, 0.45, fwidth(ph1)) (line 463) is a Nyquist fade only: the 2.7 m ripples stay at full strength until there are about 6 px or fewer per ripple. From 300 m that never happens in the rig, and at the phone's 0.75 MP only partly. px (line 465) is defined at function scope, so it can be used at line 721. No round-1 package touched this term. The fix (snow term only, multiplied by 1 - smoothstep(0.25, 0.7, px)) is the round-1 sceptic's version. Sand and the 0.21 m term are left alone. From the ground the ripples stay out to tens of metres, since px there is about 0.02-0.2. Better fix: None smaller: as proposed. Check snow from 300 m and from the ground, and that the desert (sand) is pixel-identical. Gain: 0 ms. Look: no even comb over snowfields from the air.
- **look-5** [medium] Confirmed. GRASS_NEAR (wgsl/sim.js:2115-2200), a compute pass over 176 x 176 = 31k clumps (GRASS_GRID, line 430), reads only sim fields, tKind and tGr. There is no village data anywhere in wgsl/sim.js, and sim-tiles did not change that. tGr regrows toward the map's own tall grass. The ground rows from _fillVillages are in window coordinates (x = v.x - origin) and are moved by FolkDraw.shift (gpu/folk.js:953-963). That is the same frame as the grass's q (0..map size), so the analytic test lines up. Cost: 31k invocations x up to 32 rotated-rectangle tests, about 10-15 ALU each, is about 15M ALU, roughly 0.01-0.03 ms. The grass compute runs every frame while grass is on (sim.js:772/790). Plumbing: one small uniform buffer added to the 'grass near' and 'flowers near' declares. These stages bind 12 and 11 sampled textures, so there is room, and the pipelines must be created at load. Better fix: As proposed. Pick the rows on the CPU from the rows _fillVillages already writes: nearest 32 within 60 m of the eye, uploaded with writeBuffer each frame. In the shader, a bounding-circle early-out per row before the rotated test. Kill clumps on yards and paths with a soft 1 m edge using the same mott noise as the FIELDS fs. On wheat, an even height of about 0.8 and a straw colour; on pasture, scale to about 0.15. Skip the test at the grass knob's lowest level. Leave giants and trees out. Gain: About +0.01-0.03 ms of compute, minus the culled clumps' draw. Look: yards, paths and crops show from the ground.
- **look-6** [medium] Confirmed. In the SHADOWS vs (wgsl/folk.js:1359-1374), s0.z is written (ground y for creatures, gpu/folk.js:871; house y, gpu/folk.js:898) but never read. The shadow is a 3x3 grid centred under the caster, with the sun never used. HEAD gives the vs landLit() (textureSampleLevel, fine in a vs), SKY (cloud shadow) and F.sunDir, so the shear can be done in the vs with no new bindings. The one-line summary in the audit drops a needed part of round 1's sceptic version: multiply the cast part by the land's lit term and the cloud shadow. Without it, a house standing in a mountain's or a cloud's shadow would still cast a sun shadow (double dark). With a 3x3 grid, a long low-sun shadow (up to 3x height, about 20 m) has cells of about 7 m and can sink into bumpy land, the same issue as look-2. The 1.004 nudge covers about 0.4 m at 100 m. Better fix: Sceptic r1 version in full. Height in s0.z: house wall height + roof rise; people and animals, body height. In the vs, shift each vertex by shadowVec*t (t ramps 0 to 1 across the footprint, away from the sun), with shadowVec = -sunDir.xz/max(sunDir.y, 0.25)*height, clamped to 3x height. Cast strength = smoothstep(0.05, 0.3, sunDir.y) * landLit(spot) * cloud shadow. Keep the contact blob at all times, and keep the row's own yaw. Gain: About 0 ms: the same 54 vertices per shadow, a few ALU, a few more blended pixels at low sun. Look: houses and people sit on the ground.
- **look-7** [REFUTED] The symptom is plausible (notes/clouds-r1.md:93 admits sky-coloured speckle at thin cloud edges), but none of the three fixes works as written against CLOUD_RESOLVE (clouds.js:524-579, identical to the audited build). (c) is a no-op for the pixels it targets: an own pixel already takes kOwn = max(R.shift.z, 1/(n+1), ...), which is 1 at n=0 and 0.5 at n=1. For non-own pixels, raising k toward cur (the smooth read of the march) would throw away their single own sample: blurrier, not sharper. The grain 2 frames after a jump is by design: each half-size pixel gets its own march once per 4-frame cycle (SUB_ORDER), and the first samples are single raw jittered rays. Reducing it means blending the fresh own sample toward a spatial mean, the opposite of (c). (a): for an own pixel f falls exactly on its sample (the code says so), so the 'smooth read' IS the own sample and swapping one for the other changes nothing. And a00..a11 are always the own, right, down and down-right samples, so an outlier test on them is one-sided. At the upper-left edges of clouds it would refuse true sky samples and grow the cloud by a march pixel, which makes the 4 px stairs worse. (b): a 'joint bilateral' needs a guide finer than the march, and over open sky there is none. Cost (0-0.02 ms) would be fine, but the cause is not established.
- **look-8** [medium] Real: there is no sharpen. post.js:15-16 takes one bilinear tap. But part of the evidence is stale. Since land-lod's gov-7 (engine.js:319-324 _fitCanvas), at levels 5-6, where the phone sits about 92 % of the time, the canvas backing store is renderW x renderH. The pass to the screen then copies 1:1, and the browser compositor does the 2x stretch, not post.js. The rig uses read-back and never shows this. The fix still works as a pre-sharpen before the compositor's upscale: the amount key renderW/this.cw (cw is the full device size, unchanged by the fit) is 0.5 at level 6, so the amount is at full. But the cost estimate is wrong for the case that matters. At the floor the post pass writes 0.75-0.96 MP, not 3 MP, so 4 more loads cost about 0.03-0.06 ms. The 0.1-0.2 ms only applies at levels 2-4 (canvas back at 3 MP, amount 0.4-0.8). Applying an RCAS-style negative lobe to HDR values before ACES risks halos at the sun and the bright sky edges, since CAS limiters are tuned for display-space values. Better fix: As round 1's sceptic said: textureLoad of the centre and 4 neighbours. amount = 0.2-0.25*smoothstep(0.9, 0.5, renderW/this.cw), set from engine.js p[6..7]; uniform branch skipped at amount 0. Work out the CAS limiter and the lobe on tonemapped values (tonemap the 5 taps, cheap) or on tonemapped luma, not on raw HDR. Compare pictures at levels 5-6 with ?present=canvas, and watch grass aliasing and cloud dither. Gain: A cost, not a saving: about +0.03-0.06 ms at the floor (1:1 at 0.75 MP), up to +0.1-0.2 ms at levels 2-4. Look: crisper ridges, houses and cloud edges at the phone's real sharpness.
- **look-9** [REFUTED] Neither the cause nor the fix holds up in the code. The fix keys on 'F.crown frost > 0' and 'plants.js grove frost (F.crown.w per place)'. No frost lane exists: F.crown is farView[0..3], crown colour plus style (engine.js:124-128), and w is the style. Both things the fix would add are already there. The crown wash puts snow on crown tops where it is cold (painted.js:939-943: snowy = cold*smoothstep over cr.n.y*0.6, mixed 0.75), and has per-crown hash tone, a cast shade and clump grain fading with px (painted.js:933-962). Grove cards (plants.js:537-540), pines and junipers (plants.js:374-391) carry snow by temperature too. Temperature is airTemp - lapse*h with freezing at 70 m (snow.js:31, sim.js:330/388). So forest below about 70 m, toward the green mouth, is snow-free by design, and a frost dusting there would contradict the snow line. Which layer draws the 'mat' (single pines, grove cards or crown wash) was not found. One real lead in the code: the far mean meanC carries only cold*0.12 snow (painted.js:953), much less than the crowns' snowy share. As detail = 1 - smoothstep(2.5, 6.5, px) fades, a snowy forest darkens with distance, and at the phone's 0.75 MP that happens at about half the distance it does in the rig.
- **look-10** [low] Confirmed. views-snow.js:9 stands at (520, 2780), home coordinates (the stand helper puts player x/z straight in; the start view at (1392, 1716) matches meta.start). That point lies exactly on the straight stretch of VALLEY between (700, 2600) and (440, 2860), which is the stream's course from sBed to the mouth (snow-rivers.js:61-62). My map crop (scratch: plan-r2/sceptic-look/mouth-crop.png) shows the spot on the blue stream line inside its grey gravel bed, with grass on both sides. The yaw (0.75) already faces up the valley, so only the position needs to move. Lightening the wet-gravel colour would change every wet bed in the snow world for the sake of one test view: leave it. Better fix: Move the standpoint about 40 m south-east, perpendicular to the valley onto the grass: about (550, 2810), yaw 0.75. Check it with mapview home. Don't change the bed colour. Gain: None (test only). The regression view shows the green valley mouth again.

### Lens `integration`

I checked all seven integration findings against the merged checkout (/tmp/claude-0/s/755881504675/scratchpad/r2base) and re-ran the clock question with the real Governor class (scratch scripts /tmp/claude-0/s/755881504675/scratchpad/plan-r2/sceptic-integration/govq.mjs, govfix.mjs, govj.mjs).

Confirmed:
- integration-1 (low): cloudHist and cloudNoise are never destroyed. It is transient, about 25 MB per place change; GC frees it.
- integration-2 (medium): confirmed, magnitude corrected. The phone's build-222 report printed one raw reading as 1.51 ms, so it does not quantize at 0.1 ms. A ~65 us step or none fits, and the simulated bias is then 4-14 % low, not 13-26 %. Two causes were missed: the hold rule fires on noise, and bench.js reads the clock from single readings and medians. The fix should also cover bench.js. Same finding as sim-2; merge them.
- integration-3 (low): every leftover is real. The gain is about 0.005-0.02 ms; terrain.js has the same constant haze varying; the landAtW part duplicates gpu-6.
- integration-4 (low): only NOTES.md:104 and :1026 and the sim-tiles placeholders need fixing. sim-tiles is already merged on dev with the placeholders. 440 is a historical benchmark record; the far-light and dense-clouds lines are 'as written' session notes and need an annotation, not a rewrite.
- integration-5 (low): confirmed test gap.
- integration-7 (low): confirmed. The smaller fix is to zero storm[3] and force the shadow re-march; nulling cloudPrev would bring back the start-up grain.

Refuted:
- integration-6: no device requests more than the default 16 vertex attributes, so a breach fails in the first test run anyway, and Dawn's error names the pipeline. The storage-limit gap is deliberate; only a comment is stale.

Nothing in memory bore on this task, and I have nothing new to suggest saving.

- **integration-1** [low] The leak is real on the merged checkout. Engine.destroy (src/gpu/engine.js:678-682) frees only fields that are themselves a GPUTexture or GPUBuffer. this.cloudHist (engine.js:84) is an array of two layered rgba16float textures, and this.cloudNoise (engine.js:209, from cloudnoise.js:127-170) is a plain object holding shape, detail, weather and blue. Neither is ever destroyed. this.cloudMarch is a GPUTexture, so the loop already frees it. Every other engine field that holds a texture or buffer is a top-level GPUTexture/GPUBuffer (I grepped every create call in engine.js), and main.js:177-178 calls destroy before `new Engine`. The size estimate is fair. With RES_STEPS[2]=0.8 on the phone's 2746x1093 canvas, halfW=1099 and halfH=438, so each history is 1099x438x3 layers x 8 B = 11.6 MB, 23.1 MB for both. The noise is 64^3x4x1.14 + 32^3x4x1.14 + 256^2x4x1.33 + 4 KB, about 1.7 MB. That is about 25 MB per place change or Quick-check start. It is transient, though: governor and knobs are rebuilt per place (main.js:191-197), so the old engine becomes unreachable and GC frees it. Low rather than low-medium. Better fix: As proposed, two lines in Engine.destroy: `for (const t of this.cloudHist || []) t.destroy(); for (const t of Object.values(this.cloudNoise || {})) t?.destroy?.();`. Skip caching the noise per device for now. It would save load time, but destroy would then have to leave it alone, which adds a special case for 1.7 MB. The OOM-message mapping in device.js is optional and independent. Gain: No frame time. About 25 MB lower peak GPU memory during each place change or Quick-check start (11.6 MB x 2 histories + 1.7 MB noise at 2746x1093).
- **integration-2** [medium] The mechanism is real and present on the merged code. clockSlot = 'sim: light' (engine.js:308). Calibration is the median of the last 12 single readings (main.js:233-235), and ref only ever follows the 16-reading mean down (governor.js:200-202). Light is short: build 222 put it at 0.16 ms at full clock (phone-222.txt line 31). The magnitude claim rests on 0.1 ms timestamp steps, and the phone's own data contradicts that. In build 222 the printed 'full-clock reference: stage 1.51 ms' was calibration.ref (git show 761d1ae: bench prints info.ref = calibration.ref). That value is b[6] of the sorted 12, one raw begin/end difference (timer.js:41, one timestamp pair per slot), and 1.51 is not a multiple of 0.1. phone-findings:489 noted the same, and the auditor did not address it. A ~65.5 us quantum (Dawn-style mask; 23 x 65.536 us = 1.507) or no quantum at all both fit. I re-ran the real Governor class (scratch govq.mjs and govj.mjs), reading clock/true at full clock over 6000 frames:
- 0.1 ms steps: 0.80 / 0.93 / 0.90 / 0.85 at 0.16 / 0.20 / 0.23 / 0.25 ms. This matches the auditor.
- 65.5 us steps: 0.86-0.89.
- No quantum, 5 / 10 / 20 % jitter: 0.963 / 0.926 / 0.839.
- Old 1.51 ms stage: 0.98.
So the bias exists whatever the phone does, but the realistic size is about 4-14 % low, not 13-26 %. Two causes the finding missed:
- The hold detector (governor.js:173-196, newest 4 vs the 4 before, >25 %) fires on noise with a 2-3-quantum stage. It held 20-37 % of readings in my 0.16 ms runs, and its pops bias lastRef low.
- bench.js has two biased read-outs. It reads the per-frame clock from the single last reading (237-238), and clockOf uses a median (432). So the report's 'as work at full clock' figures stay biased even after the governor is fixed.
The auditor's fix works in simulation: mean calibration plus a ref that follows down only a 256-reading mean read 0.97-0.99 in every case, including 0.1 ms steps (govfix.mjs). This is the same finding as sim-2 (sim lens); merge them. It matters now because round 1 is meant to bring work (13.5-15.5 ms) near the ceiling (8-11), where a 4-14 % under-read lets the governor step up sharpness that does not fit. Better fix: In governor.js, add a separate Window(256) of accepted readings, and lower ref only when that window's mean is below it. Keep the 16-mean for lastRef. In main.js, calibrate with a mean, not a median: raise calFrames from 28 to about 40 and average the last 24, so the clock-up ramp is skipped. If the mean still starts a little high, the long window corrects it within about 8 s. In bench.js, take the per-frame clock from governor.lastRef instead of the single _lastRef (237-238), and make clockOf use a mean, not a median (432). Optionally give the hold rule an absolute floor: hold only when the 4-mean rose by more than 25 % and by more than about 0.06 ms, so quantization noise cannot trigger it. Add a quantized/jittered short-reference case to governor.test.mjs. Have the Quick check print the smallest nonzero step seen in raw light readings, so we learn the phone's quantum. Do not time light twice or add load units: that costs GPU time. Gain: No frame time. The governor's work figure becomes about 4-14 % more accurate (0.5-1.8 ms at 13 ms of work), so it over-commits sharpness less once work nears the ceiling. The report's 'clock' and 'work at full clock' columns can then be trusted for rounds 2-4.
- **integration-3** [low] Every item checks out on the merged code:
- haze is written as the constant (0,0,0,1) at painted.js:312 and applied at :1165.
- struct Relief (painted.js:124) is unused.
- worldHeight's .y is never read (only worldShape calls it, with .x).
- In the vertex shader, wb >= 1 skips tD (297), but farWater(xz) still repeats the 4 tWorld loads the centre landAt->worldAt made. In the blend band, tD is read twice (299-300).
- game/folk.js:577 calls _blendAct(c, dt0) while dt = dt0*c.slow (504).
- The comment line is duplicated (folk.js:830-831), and st.damage is assigned twice (343-344).
- gpu/folk.js rows 15 and 23 are still marked '-' (lines 25 and 28).
- worldx (common.js:67, slots 416-431) is neither written nor read anywhere in src.
The gain is overstated. Only farWater's 4 duplicate tWorld loads per far vertex remain in the common case. The second tD read sits in a dominated block of the same pure call, which a compiler can CSE. Adreno keeps varyings on chip, so a constant vec4 output costs very little. Realistic total: about 0.005-0.02 ms, not 0.01-0.04. The finding missed that src/gpu/wgsl/terrain.js:31/50 carries the same constant haze varying. The landAtW part duplicates gpu-6, and the worldCell region is gpu-1's. These are all pixel-identical, except _blendAct, whose blend in slowed time becomes correct. Better fix: Split by owner:
- The painted.js vertex-shader items (landAtW returning height and far water from the centre worldAt; tD under a real branch) go into the gpu-1/gpu-6 package that already edits that function, so two packages do not touch painted.js vs.
- Remove the haze varying in both painted.js and terrain.js (VOut, the vertex write and the fragment line), renumbering water's location consistently.
- Drop struct Relief and worldHeight's .y.
- The folk.js items (dt in _blendAct, the duplicate comment, the first st.damage) and the gpu/folk.js row doc go to whichever package owns folk.js this round.
- Document worldx as reserved, or drop it and set FRAME_FLOATS to 416. Dropping it only saves a 64 B upload, so documenting it is the safer choice. Gain: About 0.005-0.02 ms of terrain vertex work (4 fewer tWorld loads per far vertex, one fewer vec4 varying). Blends run at the right speed under the time power.
- **integration-4** [low] The live statements are real:
- NOTES.md:104 (the design summary) still says the clock is read off water depth; it is light now (engine.js:308).
- NOTES.md:1026 says the terrain fragment stage reads 15 textures. engine.js:182-185 shows 15 fragment textures in group 1, plus the frame group's cloud picture (L.tex(1,'vf')), so 16 of 16.
- device.js:35 asks for up to 24, and util.js:44 allows terrain a 17th only where granted.
- notes/sim-tiles.md still has the three PLACEHOLDERs. sim-tiles is already merged on the dev branch (899b975) with them, so 'ask sim-tiles to fill them before merge' is too late.
Three of the cited lines should not be 'corrected':
- NOTES.md:440 is the build-15 benchmark record, true for that build.
- 1228-1229 (far light) and 1373 / 1388-1401 (dense clouds) sit in sections the file itself labels 'What each session wrote follows, as written'. Rewriting them would falsify the record. They need a dated 'since changed' note.
The cloud facts are right (base no longer over the window's mean, resolve weight max(R.shift.z, 1/(n+1)) at clouds.js:567, sizes capped at RES_STEPS[2]), but they belong in the current-design text or an annotation. Better fix: When notes/*.md are folded into NOTES.md, fix 104 and 1026 in place. Leave 440 as it is. Add one-line '(since round 1: ...)' annotations under the far-light and dense-clouds session sections instead of editing their text. Fill sim-tiles' RESULTS, COUNTS and PICS from its rest-ab runs and report (ask that session for a notes-only commit, or do it in the fold). Gain: None (documentation). It keeps round-2 sessions from acting on stale facts (the clock stage, the texture budget).
- **integration-5** [low] Confirmed. tools/tests/place-change.js (27 lines) checks only the problem screen, the governor's place and memory, and levels. Its header claim 'the old engine destroyed cleanly' is not tested, which is why integration-1's undestroyed cloud textures pass. Nothing else in tools/tests counts live GPU objects across a real place change. move-harness counts textures made on its mock only. Better fix: In place-change.js, before the first g.play:
1. Wrap g.gpu.device.createTexture, createBuffer and their destroy, tagging each object with an engine generation number bumped at each play.
2. After each change, list objects from older generations that are not destroyed, and fail on any.
3. Allow-list device-level objects that legitimately outlive an engine (device.js readback and presenter buffers).
For the window move, report the textures and buffers created across one real move rather than asserting zero (far light restarts on a move; check that it reuses its targets first). move-harness already covers the mock. Gain: None directly. It stops integration-1's 25 MB (and any new package's resources) from coming back silently.
- **integration-6** [REFUTED] The code facts are true: people use vertex locations 0-14 (gpu/folk.js:780-786, inst(3,12)), and renderPipeline (util.js:94-105) does not count vertex attributes. The claimed risk is not real, for two reasons.
- device.js does not request maxVertexAttributes or maxVertexBuffers. Every device, the test container's included, runs at WebGPU's default of 16 and 8, so a 17th attribute fails at load in the first test run. A sampled texture is different: the device may be granted up to 24 there, which is why that check exists.
- Dawn's validation error names the descriptor's label, so the message already points at 'folk people'.
The storage mismatch is the device asking more (10 buffers, 8 storage textures) than the design budget (8, 4) that checkLayout enforces. That is deliberate and safe. Only the comment at util.js:34-37 is stale, which is a documentation line.
- **integration-7** [low] Confirmed. The reset branch (main.js:610) calls folk.reset, sim.reset, flowers.clearGrown and powers.reset, but never touches engine.skyFx. _skyPowers (engine.js:632-664) decays storm[3] at dt/40 once rainCall is 0, so a full storm lingers for up to 40 s after 'The world is as it was.'. One detail is wrong: powers.reset (game/powers.js:129-134) does not clear sky.rain. Rain stops because update() zeroes it every frame (powers.js:373) unless the lightning power is held, and in the menu it is not. The result is the same: a storm with no rain. whirl, push and lag are recomputed every step from live whirls and brushes, which the reset clears, so only storm[3] lingers. Setting cloudPrev = null is unnecessary and harmful: engine.js:565 then restarts the history fresh, bringing back the start-up grain look-7 describes. The history converges by itself in a few frames. Better fix: In the reset branch: `engine.skyFx.storm[3] = 0; if (engine._shadowRef) engine._shadowRef.ok = false;` The second line makes the shadow map re-march at once instead of over its 4 rotating bands. Do not null cloudPrev. An engine.resetSky() wrapper holding those two lines is fine if preferred. Gain: None in frame time. After Reset the sky matches the reset world at once instead of up to 40 s later.

