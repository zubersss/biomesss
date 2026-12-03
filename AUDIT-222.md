# Audit and plan after build 222 (2026-12-03)

Made by two multi-agent workflows in the coordinating session (see HANDOVER.md, IN FLIGHT). Twelve read-only auditors (8 areas of the code and pictures + 4 reading the owner's phone report of build 222) each had a sceptic try to refute every finding; a planner turned the 116 surviving findings into 10 work packages; a critic reviewed the draft; the planner revised it. This file is the final plan in readable form. The machine-readable sources (use them for the full text of any finding id):

- `tools/workflows/plan.json`: the final plan (packages, merge order, deferred, owner questions, rationale).
- `tools/workflows/audit-results.json`: the 8 audit lenses' findings (`audit:<lens>`) and their sceptics' verdicts (`verify:<lens>`). Finding ids: afar-, ground-, veg-, sky-, folk-, integ-, merge-, near-.
- `tools/workflows/phone-report-result.json`: the 4 phone lenses (phone-pic-, phone-cpu-, phone-sim-, phone-gov-), with verdicts.
- `tools/workflows/plan-critique.json`: the critic's review of the draft (addressed in the final plan's rationale), the refuted findings and the per-area summaries.
- `tools/workflows/phone-222.txt`: the owner's raw Quick check of build 222. `tools/workflows/*.js`: the workflow scripts.

Plan only findings whose verdict is not refuted; where a sceptic gave a `better_fix`, it supersedes the original fix.

## The honest outcome (planner's rationale)

Honest outcome. The phone shows 17.4 ms of work at full clock against a ceiling of 11. The picture pass is 11.2 ms at 1.92 MP, of which about 6-7 ms does not shrink with sharpness. Even at the 0.75 MP floor, work is about 14.5 ms, so the phone is overloaded all the time.

The packages' realistic savings, after the sceptic's adjustments:
- picture: -2.2 to -5.1 ms on the route mean, and -2 to -4 ms more on flight frames;
- sky: -0.65 to -0.85 ms;
- simulation: -0.5 to -0.9 ms;
- page work: -0.4 to -0.8 ms;
- window-move hitches: 57-104 ms down to about 15-25 ms.

That puts work at the floor at about 7.6-11 ms. This round therefore mainly ends the overload and the flight hitches. Sharpness will lift to roughly 1.0-1.4 MP on the ground at the optimistic end, will stay near the floor while flying high at the pessimistic end, and rises by a further ~0.4 MP if the owner accepts the 12 ms cap. The owner should be told exactly that. A second wave (phone-sim-1 LEAN, the far-light bake layer, veg-5, folk-2, sky-7, merge-7) is planned from measure's first Quick check.

Every new cost is governable or paid for in its own package:
- new knobs: groves, folkFar and farDetail (F.lod.w);
- the plants knob now reaches trees;
- the snow ripples are paid for by ground-paint's grass and gate savings;
- the village clearing costs no per-frame work (it runs once per instance or per version change);
- grove and village ground heights are computed once per instance in a compute pass, not per vertex.

Contracts:
- C1 uniformity: only the prologue has derivatives; ground-far moves line 1013 into it; ground-paint adds none.
- C2: farLightAt keeps its signature and meaning; nobody reads farL directly.
- C3: nearGround is an unculled 32×8 list, nearest first, with a version number.
- C4: F.lod.w = engine.farDetail, levels defined in the governor package.
- C5: Sim.onMoved and onRestored hooks.
- C6: knobs are judged on named timer slots; measure keeps the slot names stable and adds 'pass: far light'.
- C7: parts flags groves and farFolk, with setter methods for the governor.

Critic's points:
1. Sharpness. Stated honestly above. FILL rises to 0.85. The step-up order gives ms to resolution first while near the floor. CAP_COOL 12 depends on owner question 1. The second wave is named.
2. Flight frames. phone-pic-2's bake is in ground-far. farDetail is a knob and is toggled in measure's 300 m hover segment. terrain-mesh takes the 300 m+ piece count.
3. Measure's acceptance. FakeTimer, bench-dry &faketimer and bench-cost.test.mjs make it runnable here.
4. Costing design. ABBA blocks of 8-12 frames. Far light is reported as a run-mean slot, not a toggle. The 300 m segment hovers. 'sim: light' is excluded from toggles. Move copies are timed by window-move's own timer (engine.moveGpuMs).
5. Ownership gaps. sim-cost owns the declare lines 220-223 and the tile buffer created just before them. window-move owns load()'s scratch, staging and pipeline lines. measure owns insert-only marks in engine 454-470. governor owns the main.js onResult callbacks (lines 231-234). window-move owns sim.addFuel with its separate submit. measure owns only the FarLight.encode descriptor line. afar-3 is redone with distance-continuous filtered heights (crack-safe).
6. Uniformity contract. C1, enforced by a grep check in ground-far's acceptance.
7. farLightAt contract. C2.
8. Ground-row contract. C3, unculled, with folk merged before vegetation.
9. Sky canvas. MAX_CANVAS_PIXELS stays 3.0e6, no texture resizing, &present=canvas, skipped in readback.
10. levels-test. It gets a prairie pass with &present=canvas, and knobs.js gives a loss for every level, with cloud levels derived from CLOUD_STEPS.
11. sim-cost wake rules. Complete (brushes, portals, time bubbles, holes, rim, springs, rain, melt, reset, schedule, sim.off, moves and restores). The matrix is trimmed so each run stays under 250 steps.
12. Window-move risks. Queue ordering of staging uploads, edits between prepare and move, _restore after the copy, cached references grepped, a ≤ 30 MB budget, and back buffers only if still needed.
13. Package sizes. Folk is trimmed to M with most near-* deferred. Ground is split into ground-far and ground-paint. Vegetation sheds veg-5, veg-9 and veg-2 step 2.
14. Costs without a knob. Village mask per instance on the CPU and once per version in a compute pass; grove landAt once per card at load; snow ripple ALU paid for in the same package.
15. Governor acceptance. A big-overload threshold of cap + 4 ms or 1.4×. Resolution is judged on picture + to screen + clouds + cloud history. The warm-up covers the home village and the nearest layouts. First-frame page work under 5 ms here.
16. Coverage. afar-3 is in terrain-mesh, afar-2 in sky, phone-pic-2 in ground-far.

Overlaps:
- veg-4 is only in vegetation; measure only labels the count.
- u[64-66] belong to terrain-mesh (line 331); ground-far adds its own u[67] line after it.
- farlight.js is split: ground-paint owns the body, measure owns the encode descriptor line, folk and vegetation only use FAR_LIGHT_READ.
- Sim.load is split between window-move and sim-cost by named lines.
- worldShape is replaced by the bake (ground-3 merged into ground-far).
- marchStep belongs only to sky.
- The painted.js split is by line ranges and named functions.

Split findings, each half owned once:
- merge-3: groves in vegetation, villages in folk.
- phone-cpu-7: folk; flowers._square in vegetation.
- sky-6: the SKY_PASS half in sky; the per-ground-pixel half under ground-6 in ground-paint.
- phone-sim-10: per-run ms in measure; SCHEDULES and census in sim-cost.
- near-8: part (b) in folk.
- ground-10 and ground-11: partly in, rest deferred.

Refuted findings (phone-pic-3, -7, -9, phone-sim-6, -8) are not planned.

Merge order follows the dependencies:
1. measure first, so later numbers are trustworthy.
2. governor next: it moves the clock before sim-cost changes water depth.
3. window-move.
4. terrain-mesh, then ground-far (they share the terrain layout and the u[64-67] lines).
5. ground-paint, rebased on the early exit.
6. sky.
7. folk, then vegetation (vegetation uses nearGround).
8. sim-cost last (it uses window-move's hooks and the governor's new clock).

## Questions for the owner (taste; nothing below waits on them unless it says so)

- Sharper picture against a warmer phone: we can let the phone run its graphics a little harder (about 10% more work each frame). The picture gets noticeably sharper, but the phone gets warmer and the battery drains faster in long sessions. Do you want that, or should it stay as cool as now?
- When the phone has to give something up while you fly high, which should go first: fine detail on distant mountains, distant forests, or distant villages (or a slightly softer picture instead of any of these)?
- Still open from build 222: should the clouds stay low enough to fly into (you can end up inside one at about 1000 m), or be raised about 200-300 m for clearer high views? Nothing changes there until you say.

## Merge order

measure -> governor -> window-move -> terrain-mesh -> ground-far -> ground-paint -> sky -> folk -> vegetation -> sim-cost

`depends_on` below is mostly merge order and the shared contracts C1-C7 in the rationale, not finished code: the packages can be worked in parallel if each session is given the contracts and told which lines it owns; later ones then merge the development branch and rebase their changes in the order above.

## Package `measure` (size M; depends on: nothing)

**Goal.** Make the Quick check measure the right things. It should time GPU work at full clock rather than finish time, and its per-part table should cover every part, including the ones it leaves out today (clouds, far land via far detail, far light, far groves, folk, villages). Page work should be split by part. All of this must be checkable in this container with a fake GPU timer.

**Expected gain.** No phone ms by itself. It makes every later number trustworthy: per-part costs at full clock that never come out negative, all the missing parts covered, a page-work split, and fixed and per-MP picture costs. The second wave is planned from its first phone report.

**Findings.** phone-pic-1, phone-gov-2, phone-gov-9, phone-cpu-9, phone-sim-10, integ-6, sky-8

**Tasks.**

1. timer.js: add `lastRan`, a copy of r.ran for the frame whose times were just delivered, so a slot that did not run reads as 'not run' and never as 0 ms. Also add a FakeTimer class with the same interface (names, ms, busy, onResult, begin/compute/attach/mark/resolve/afterSubmit). FakeTimer makes per-slot times from an injected cost model: each part's cost × a clock factor that ramps ±30% over 20 s, rounded to 0.1 ms. It also exposes fakeFrame(frameNo) for bench-dry's stubbed frames.
2. engine.js, 'the GPU's own stopwatch' section (names array, attach lines, _t* indices; NOT the clockSlot line): add the slot 'pass: far light'. Install FakeTimer when the URL has `faketimer`. engine.js line 393 (farLight.encode call): pass the timer and slot. farlight.js FarLight.encode: only the beginComputePass descriptor line changes, to `timer ? timer.compute(i) : {label}`, plus a trailing optional parameter. Leave every other line of farlight.js alone.
3. engine.js constructor line 43 (this.parts): add `groves: true, farFolk: true`. Contract C7: vegetation and folk check `engine.parts.groves !== false` and `engine.parts.farFolk !== false` in their own draw code. Do not add these guards in engine.js.
4. engine.frame: insert-only performance.now() marks into engine.pageMarks at four points: frame start, before '---- the picture', just before getCurrentTexture, and after submit. The 'to the screen' block (lines 454-470) may receive only these mark lines.
5. main.js frame(): insert-only page-work marks around input/camera, folk.update, folk.fill, followWindow, hazeFloor, engine.frame and bench. The Quick check reports a page-work split with the window-move frames listed separately (their max and mean). Cache bench.gpuTimes' h.info() result and refresh it once a second, not every frame (phone-cpu-9, phone-gov-9). Count every timed pass in 'GPU at work'.
6. bench.js and benchscript.js: replace the cost block with ABBA blocks of 8-12 frames (part on, off, off, on) timed on the GPU stopwatch. Time only the slots the part touches: picture parts on 'pass: picture', clouds on clouds + cloud history. Normalise each block to full clock with a load-unit probe: engine.loadUnits = 8 during the cost blocks, and each block's 'load units' time is compared with calibration.unit. Use one yardstick and one clock cap for the whole report. Exclude 'sim: light' from the toggles, because it is the governor's clock. Show an opaque 'measuring…' overlay during the blocks.
7. fixQuality(true) only freezes the governor at its current levels; it no longer forces resolution 2, particles 0 or simulation 1. Add a resolution pair (levels 6 and 4, ABBA) and report 'picture = fixed + per-MP'.
8. benchscript.js flight(): add a 300 m HOVER cost segment, using FlightPilot's 'hover' step so no window move happens during it. Toggle groves, farFolk, folk, clouds and plants, and engine.farDetail 0 against 2 when `'farDetail' in engine`. The far light compute reads about 0 under a toggle, so report its slot's run mean including the frames after window moves, never a toggle. Also report engine.moveGpuMs (window-move's own copy timer) when present.
9. Report the per-run sim ms of each stage using timer.lastRan (a stage that did not run is skipped, not averaged as 0) (phone-sim-10, first half). Record the cloud knob level and every knob's level in the report (sky-8). Label triangle counts 'drawn' and add a 'far grove cards drawn' line from plants.groveCards. The count itself is fixed by vegetation.
10. bench-dry.cjs: add the `&faketimer` mode (the stubbed frame calls engine.timer.fakeFrame), so the cost code runs in this container. Add tools/tests/bench-cost.test.mjs (node), which checks the ABBA and load-unit maths against injected costs under the ±30% clock ramp. Add tools/tests/page-split.js (phys test), which prints the page-work split for 120 frames on the prairie.

**Files it owns.**

- src/core/bench.js
- src/game/benchscript.js
- src/gpu/timer.js
- tools/bench-dry.cjs
- tools/bench-test.cjs
- tools/tests/bench-cost.test.mjs (new)
- tools/tests/page-split.js (new)
- src/main.js: startBenchmark, finishBenchmark and the bench helpers after line 498; insert-only page-work mark lines inside frame()
- src/gpu/engine.js: constructor line 43 (this.parts); 'the GPU's own stopwatch' section except the clockSlot line; line 393 (farLight.encode call); insert-only mark lines in frame() (start, before the picture, before getCurrentTexture, after submit)
- src/gpu/farlight.js: FarLight.encode's beginComputePass descriptor line and its optional timer parameter only

**Must not touch.**

- src/main.js play() lines 186-240 (knobs, calibration and both timer.onResult callbacks: governor's)
- src/main.js followWindow (window-move's)
- src/gpu/engine.js clockSlot line (governor's), canvas section, setResolution and _skyUniforms (sky's)
- src/gpu/farlight.js everything except the encode descriptor line (ground-paint's)
- src/core/governor.js
- src/gpu/wgsl/*

**Acceptance.**

- node tools/build.mjs → completes without errors
- node tools/tests/bench-cost.test.mjs → every recovered part cost is within 0.1 ms of its injected value under the ±30% clock ramp; the old finish-time method fails the same test (printed for contrast)
- node tools/serve.mjs 8080 dist & then node tools/bench-dry.cjs check "&faketimer" → ends 'errors: none'; the costs table lists terrain, grass, flowers, plants, particles, clouds, cloud history, far light (run mean), far detail, far groves, folk, villages and to screen, plus the 'fixed + per-MP' line, with no negative entry, each within 0.15 ms of the injected cost
- node tools/bench-dry.cjs check "&faketimer&benchplace=snow" and "&faketimer&benchplace=desert" → both end 'errors: none'
- node tools/bench-dry.cjs check → still ends 'errors: none' without the fake timer (the cost block is skipped gracefully when there are no timestamps)
- node tools/phys.cjs tools/tests/page-split.js --url "?place=prairie&nogov" --out shots/measure/split.png --w 1204 --h 540 → prints the split; the parts sum to within 10% of the measured frame page time

## Package `governor` (size L; depends on: nothing)

**Goal.** Stop false ceiling cuts and slow reactions. Give the governor knobs that reach the new far costs, so it sheds the least visible things before sharpness and gives saved ms back to sharpness first. Warm up folk before play.

**Expected gain.** No more ceiling cut to 8.1 ms after the time power, and no wrong learned savings. A 2× overload is shed within about 1 s instead of about 11 s (start view, after the cost block, take-off). The first play frame drops from about 50-75 ms to under about 15 ms of page work on the phone. Far costs can be shed before sharpness. Saved ms go to resolution first.

**Findings.** phone-gov-1, phone-sim-3, phone-gov-3, phone-pic-10, integ-2, phone-gov-5, phone-gov-6, phone-cpu-4, phone-cpu-5, phone-gov-8

**Tasks.**

1. engine.js clockSlot line only: `this.clockSlot = names.indexOf('sim: light')`. The light stage runs every frame at every level and its work does not depend on the scene. Contract: no package may make the light stage's work depend on the scene. governor.js workSample: replace the 0.7/0.3 blend with the mean of the last 16 readings.
2. Cap guard (phone-gov-1): never lower the cap on a reading in which the clock appears to fall by more than 25% while busy stays within 10%. Keep the existing saturation and late-step-up rules. Make capCool and fill named constants. Keep CAP_COOL at 11 until the owner answers the warmth question, then set it to 12. Raise FILL from 0.8 to 0.85.
3. Step-down ranking: loss ÷ max(saving, 0.05), using each knob's measured saving. Step-up: restore by loss per ms of cost, with losses set so resolution levels 6→5→4 come back before simulation 2→1, and simulation 2→1 before resolution 4→3 and up. Big overload (work > cap + 4 ms or > 1.4 × cap): step down several knobs at once within one second instead of one step per second.
4. Per-pass trial judging (phone-gov-5): each knob declares the timer slots it is judged on. Resolution: picture + to screen + clouds + cloud history. Clouds: clouds + cloud history. Plants, groves, folkFar and farDetail: picture. Simulation: sim slots. Particles: picture + particles. The onResult callback in play() (lines 231-234, owned here) passes ms to governor.workSample, and the bench.gpuTimes call stays unchanged.
5. New src/core/knobs.js: every knob's levels and losses in one table, with a loss for EVERY level. Cloud levels = CLOUD_STEPS.length, imported from engine.js, so sky's 4th level appears automatically. Register new knobs only when present (C4/C7): groves (`engine.plants.setGroveScale`, levels 1/0.7/0.45/0), folkFar (`engine.folk.setFolkFar`, levels 1/0.6/0), farDetail (`'farDetail' in engine`, levels 0/1/2). The plants knob also reaches trees through plantReach. Default losses: groves [1.5, 3, 6], folkFar [1.5, 4], farDetail [2, 5]. Owner question 2 may reorder them.
6. Start levels (phone-cpu-4, phone-gov-6): seed resolution from the calibration frames' busy at the start view so that predicted work ≤ FILL × cap. Remember the last settled levels per place in localStorage (key per place, not per build; try/catch). Skip both under bench, nogov, res, sched and the test URLs.
7. Warm-up (phone-cpu-5): in play()'s calibration loop, run folk.update and folk.fill(engine.folk, camera) on each frame, so the home village and the nearest layouts are built and their pipelines compiled before the first play frame.
8. F.lod.w definition (C4), recorded in governor notes and NOTES.md. engine.farDetail ∈ {0,1,2} is written to u[67] by ground-far. Level 1: ground-far skips reliefSlope and the worldShape normal; ground-paint drops far grass lean waves and far shine/glass beyond 1 km. Level 2: additionally sky drops the high cloud layers and ground-far reads only material a.
9. governor.test.mjs scenarios (phone-gov-8): (a) the time power slows the clock stage by 40% while busy is flat → no cap cut; (b) fixed costs at the floor → groves, folkFar and farDetail are cut before resolution reaches the floor; (c) a 2× overload → several steps within 1 s; (d) step-up order as above; (e) a knob that saves nothing → marked useless and its retry time doubles; (f) a sim spike during a resolution trial does not fail that trial; (g) every knob has a loss for every level.
10. levels-test.cjs: keep the lab pass. Add a prairie pass with &present=canvas that steps every registered knob through every level (resolution 0-6 included) and checks for no errors and non-empty pictures.

**Files it owns.**

- src/core/governor.js
- src/core/knobs.js (new)
- tools/tests/governor.test.mjs
- tools/levels-test.cjs
- src/main.js play() lines 186-240: knob registration, params handling, start levels, calibration/warm-up loop and both timer.onResult callbacks
- src/gpu/engine.js: the single clockSlot line in the stopwatch section

**Must not touch.**

- src/core/bench.js, src/game/benchscript.js, src/gpu/timer.js (measure's)
- src/main.js frame(), followWindow, startBenchmark/finishBenchmark
- src/gpu/plants.js, src/gpu/folk.js, src/game/folk.js (call their setters only through optional checks)
- src/gpu/engine.js beyond the clockSlot line

**Acceptance.**

- node tools/tests/governor.test.mjs → all scenarios (a)-(g) pass, along with the existing ones
- node tools/build.mjs → no errors; node tools/levels-test.cjs → the lab and prairie (&present=canvas) passes step every knob through every level with no errors
- node tools/phys.cjs tools/tests/page-split.js --url "?place=prairie&nogov" (after measure merges; before that, a performance.now() print in a scratch copy of the test) → the first play frame's page work is under 5 ms here (it was about 25 ms)
- node tools/bench-dry.cjs check, plus "&benchplace=snow" and "&benchplace=desert" → 'errors: none'; with &faketimer the frozen cost block keeps the levels it found
- node tools/tests/flight.test.mjs and node tools/tests/powers.test.mjs → pass

## Package `window-move` (size L; depends on: nothing)

**Goal.** Spread the 57-104 ms window-move page work across the frames before the move, so that the move frame only issues GPU copies and swaps.

**Expected gain.** Window-move hitches of 57-104 ms drop to roughly 15-25 ms on the phone, with the work moved into earlier frames (each under about 3 ms). This removes 2-3 hitches per minute of flight. The prepare frame drops from 1-5 ms to under 1 ms.

**Findings.** phone-cpu-1, phone-cpu-2, phone-cpu-3, folk-7, veg-11

**Tasks.**

1. Before changing anything, run tools/tests/window-move.js (new; see acceptance) on HEAD and record the per-move page ms in notes/window-move.md.
2. Move makeRect's byte-building (per-cell half-float strip conversion) into a pure function in the new file src/gpu/rect.js and rewrite it for speed: typed-array views, precomputed float16 tables, no per-cell closures. Add tools/tests/makerect.test.mjs, which compares the old and new bytes on every KEEP field over random rects on all four places' maps. They must match byte for byte.
3. Build each incoming strip from the stream's incoming tiles over the frames between stream.ready and the move, one field per frame. Write each strip into a staging texture allocated once at Sim.load (size of one strip per KEEP field; budget ≤ 30 MB, noted). The move frame then only encodes GPU copies (staging → field) in the same submit as the shift. writeTexture into staging in earlier frames is queue-ordered before that copy.
4. Edits the player makes in leaving pieces between prepare and move are still caught by keepReady/_save. Revisited areas still get _restore after the strip copy, so saved edits overwrite the fresh tile data. Verify both with world-keep.js.
5. stream.js move/prepare and movePlants (veg-11): do the re-chunking in prepare, or spread it across the frames before the move. Only if stream.move still dominates after the above (phone-cpu-2): use back buffers for the CPU map arrays, allocated once and ping-ponged. Grep every cached reference to map arrays (map.paint, map.plants, heights) and refresh them at the swap.
6. Sim.load: create the shift scratch textures and the shift, particle-shift and fuel pipelines at load, with createComputePipelineAsync (phone-cpu-3, folk-7). sim.addFuel: cache its bind groups and keep its separate submit.
7. engine.shift(): replace the per-row paint copy loop with one strip upload prepared ahead the same way. Time the move's GPU copies with its own GpuTimer instance (a 2-entry query set, only when timestamp-query exists) exposed as engine.moveGpuMs. Do not edit timer.js.
8. Contract C5: at the end of Sim.shift and Sim._restore, call `this.onMoved?.(dx, dz)` and `this.onRestored?.(rect)`. sim-cost implements them. Add no other wake logic.
9. followWindow (main.js): keep its order and events.mark, and add the per-move ms to window.__moveTimes when the URL has `movetimes`.

**Files it owns.**

- src/gpu/rect.js (new)
- src/world/stream.js (move, prepare, _incoming, movePlants)
- src/gpu/sim.js: makeRect, writeRect, _zeros, _fieldCell, shift, _shiftParticles, keepReady, _save, _restore, addFuel, and in load() only the scratch-texture, staging and shift/particle/fuel pipeline creation (NOT the tile buffers or the declare block at lines 216-236)
- src/gpu/engine.js: shift() (lines 475-500)
- src/main.js: followWindow()
- tools/tests/makerect.test.mjs (new)
- tools/tests/window-move.js (new)

**Must not touch.**

- src/gpu/sim.js declare block, SCHEDULES, writeUniforms, step, reset, _census (sim-cost's)
- src/gpu/plants.js and src/gpu/flowers.js internals (call plants.reload only as today)
- src/gpu/timer.js
- src/main.js outside followWindow

**Acceptance.**

- node tools/tests/makerect.test.mjs → 'byte-exact' for every KEEP field on prairie, snow, desert and lab
- node tools/build.mjs; node tools/phys.cjs tools/tests/window-move.js --url "?place=prairie&nogov&movetimes" --out shots/wm/m.png --w 1204 --h 540 (300 m flight across ≥ 3 moves, under 250 steps) → each move frame's page work is ≤ 1/3 of HEAD's recorded value here, and no frame within ±3 frames of a move exceeds 2× the median frame
- node tools/phys.cjs tools/tests/world-keep.js --url "?place=prairie&nogov" --out shots/wm/keep.png --w 1204 --h 540 → power marks survive the moves; pictures after the move settles match HEAD's (attach both)
- node tools/phys.cjs tools/tests/world-walk.js --url "?place=snow&nogov" and folk-act.js → no errors, villages and fuel still in the right cells
- node tools/bench-dry.cjs check (+ snow, desert) → 'errors: none'

## Package `terrain-mesh` (size L; depends on: nothing)

**Goal.** Draw far fewer and better-filtered ground pieces from the air. Use 3D LOD distance with per-node height bounds, tie the range to sharpness, cut vertex fetches, and filter far vertex heights so canyon zippers and quilting go away.

**Expected gain.** Picture pass: -0.6 to -1.2 ms on the ground route, and -2 to -4 ms on frames flying at 300 m and above (about half the pieces, no sub-pixel slivers). Vertex work -0.1 to -0.3 ms. No zipper or quilt on far canyon walls.

**Findings.** phone-pic-6, phone-gov-4, ground-4, afar-4, integ-1, ground-8, merge-6, afar-3, ground-11

**Tasks.**

1. terrainlod.js: build a per-node min/max height pyramid at load and after window moves (terrain selection only). Keep the global box for _seen, which plants and flowers use. Cull with the node's own box.
2. _dist2: use 3D distance, with the eye's height above the node's [min,max] range (hEff). The vertex shader's two morph computations use the same formula, with the eye height above the reliefHeight cell estimate passed in u[66], so CPU and GPU agree and pieces still stitch.
3. range0 = 44 × clamp(renderH / 875, 0.6, 1), set each frame before lod.select (engine.frame lines 316 and 331; u[64] = range0, u[65] unchanged, u[66] new).
4. Vertex fetches (ground-8, merge-6): add sampler binding 22 (vertex-only, non-filtering) to lTerrain and the terrain bind group. In a vs-only helper landAtG, read tD once with textureGather (one gather per bilinear height instead of 4 loads), and drop the second tD bilinear and the far farWater re-read. LAND_WGSL's landAt keeps its signature, bindings and results, because plants and folk include it. Inside landAt, change only internals that need no sampler.
5. afar-3 and ground-11 (first half): beyond the window, filter far vertex heights over a footprint taken from the vertex's own xz distance to the eye, never from its piece level. The height is then a continuous function of position, so neighbouring pieces agree and there are no cracks. Use gathers on tWorld .h over a 2×2 to 4×4 footprint.
6. Write notes on the morph/selection contract and the before/after triangle counts at 300 m and 1000 m on prairie and snow.

**Files it owns.**

- src/gpu/terrainlod.js
- src/gpu/wgsl/painted.js: LAND_WGSL farHeight, landAt and reliefHeight internals (no signature change); TERRAIN_PAINTED vs (lines 288-311), new vs-only helpers, and the binding-22 declaration
- src/gpu/engine.js: 'terrain' section, only the lTerrain entry and bind-group entry for binding 22; frame() lines 316 (lod.select) and 331 (u[64], u[65], u[66])

**Must not touch.**

- painted.js fs (line 414 onward) and the helper functions it uses (ground-far's and ground-paint's)
- painted.js worldAt, worldShape and worldBlend* (ground-far's)
- lTerrain bindings 20 and 23 (ground-far's)
- engine.js anything beyond the lines named

**Acceptance.**

- node tools/build.mjs → no errors; pipelines compile on prairie, snow, desert and lab (each place's views test runs without a validation error)
- node tools/phys.cjs tools/tests/views-high.js --url "?place=snow&nogov" --out shots/tm/high.png --w 1204 --h 540 and views-far.js on prairie → no cracks or holes; terrain triangles from 300 m and 1000 m are ≥ 40% fewer than HEAD (printed counts)
- node tools/phys.cjs tools/tests/far-land.js --url "?place=desert&nogov" → canyon walls show no zipper or quilt pattern (before/after pictures attached)
- node tools/phys.cjs tools/tests/world-walk.js --url "?place=prairie&nogov" → near ground unchanged at eye height (pictures match HEAD within noise)
- node tools/levels-test.cjs → passes at every resolution level (range0 follows renderH)

## Package `ground-far` (size L; depends on: terrain-mesh)

**Goal.** Make far pixels cheap. Bake the static coarse world into one mipped texture array that the fragment shader samples instead of point-loading tWorld. Skip window reads beyond the window. Exit early where cloud or haze hides the ground. Keep the fragment stage at 16 textures.

**Expected gain.** Picture: about -0.4 to -1.0 ms on the ground route from the bake, and -2 to -4 ms on flight frames, where most pixels are far land. -0.3 to -0.8 ms from the early exits and window-read skips. A far-detail knob worth about 0.5-1.5 ms while flying.

**Findings.** phone-pic-2, ground-3, ground-2, integ-3, ground-1, sky-2, integ-9

**Tasks.**

1. Bake (phone-pic-2): at load, after tWorld is written (engine.js 'pictures that never change' and far-world lines 138-145), build an rgba8unorm 2d-array texture with mips from W.coarse. Layers: material a, material b, decoded water/shore/ice, and the shape normal/hollow (which replaces worldShape's 12 loads, ground-3). Build it with one compute or render pass per layer and render-pass mips (budget about 22 MB).
2. Replace every fragment-shader use of tWorld with bake samples: worldAt in the far-shape block, worldShape when near3, and crownCanopy's world tap (lines 348-362). Use textureSampleLevel with a lod from the prologue's px. tWorld becomes vertex-only (binding 20 visibility VERTEX). The bake is binding 23 (FRAGMENT). The fragment texture count stays 16/16. LAND_WGSL worldAt stays as it is for vertex, plants and folk.
3. util.js checkLayout (integ-9): also sum sampled textures, samplers and storage per stage across all bind-group layouts of a pipeline, and fail the build or load loudly above PHONE_LIMITS. Do not raise PHONE_LIMITS, and do not request higher device limits (deferred).
4. Uniformity contract C1: move line 1013's `pxAcross` computation into the prologue, next to wpx/px, and add `let dX = dpdx(xz); let dY = dpdy(xz);`. After that, the fragment shader has no derivative op or implicit-lod textureSample after the prologue (grep check in notes). Keep the HEAD names wpx, wpxD, wpxH, px, aa1, aa2, ph1, ph2, nFar, nMid, nNear and their meanings unchanged.
5. Early exit (ground-1, sky-2): at the end of the prologue, compute the air/cloud transmittance once (add airBetweenT in common.js next to airBetween, returning colour and transmittance). If max(T) × (1 - cloud cover alpha) < 0.004, return the air colour. The air section (lines 1141 onward) reuses the same result instead of recomputing it.
6. Window reads (ground-2, integ-3): in the fields block (lines 464-561), read the window textures only when wk < 1 (or the pixel is inside the window). Fully-far pixels take the far values and skip the 12-14 window reads and the 8 depth taps.
7. Far detail (C4): in engine.js add `this.farDetail = 0` and one new line after line 331: `u[67] = this.farDetail`. In the far-shape block, F.lod.w ≥ 1 skips reliefSlope and the worldShape normal; F.lod.w ≥ 2 reads only material a.
8. Pictures before and after, on prairie, snow and desert, ground, 300 m and 1000 m: far materials may become smoother (filtered), but shapes, coastlines and colours must stay in place.

**Files it owns.**

- src/gpu/wgsl/painted.js: TERRAIN_PAINTED binding-23 declaration, new bake-decode helpers placed after flWind, crownCanopy (lines 348-362), fs prologue and far-shape block (lines 414-463), the fields block (lines 464-561), line 1013 (moved into the prologue), and the air section (lines 1141 to the end of fs)
- src/gpu/wgsl/common.js: airBetween and fogBanks (lines 289-320) and the new airBetweenT
- src/gpu/util.js: checkLayout
- src/gpu/engine.js: bake creation next to the tWorld lines (138-145); in the 'terrain' section, lTerrain binding 20 visibility and the new binding 23 entry plus its bind-group entry; constructor this.farDetail; one new u[67] line after line 331

**Must not touch.**

- painted.js LAND_WGSL (terrain-mesh owns landAt/reliefHeight; worldAt stays unchanged)
- painted.js vs and binding 22 (terrain-mesh's)
- painted.js sections from bare ground (562) to holes (1140) except line 1013 (ground-paint's)
- src/gpu/farlight.js
- common.js skyBase, skyColor and the cloud functions (sky's)
- PHONE_LIMITS values and device.js

**Acceptance.**

- node tools/build.mjs → no errors; checkLayout prints the terrain fragment stage at ≤ 16 sampled textures
- grep -n "textureSample(\|dpdx\|dpdy\|fwidth" src/gpu/wgsl/painted.js → every hit lies in the prologue (before the early exit)
- node tools/phys.cjs tools/tests/views-far.js --url "?place=prairie&nogov" --out shots/gf/far.png --w 1204 --h 540, plus views-high.js on snow and views-desert.js → no validation errors; far land the same shape and colour as HEAD, materials smoother (pairs attached)
- node tools/phys.cjs tools/tests/views-clouds.js --url "?place=prairie&nogov" → the picture matches HEAD where cloud hides the ground (the early exit changes nothing visible)
- node tools/phys.cjs tools/tests/far-light.js --url "?place=snow&nogov" and views-water.js → no errors, far shadows and water unchanged
- node tools/levels-test.cjs → passes

## Package `ground-paint` (size L; depends on: ground-far)

**Goal.** Cut the per-pixel cost of painting grass, crowns and streaks, and gate light and water work that has zero weight. Fix the far defects most visible from height: hard inky far shadows, the world-edge light seam, even snow ripples and far grass shimmer.

**Expected gain.** Picture: -0.5 to -1.0 ms (grass 0.4-0.8, crowns 0.1-0.2, gates 0.1-0.3), which pays for the snow ripples. From height: soft far shadows with no kilometre-long bands, no edge seam, no even ripple stripes, and calm far grass.

**Findings.** phone-pic-4, ground-5, phone-pic-5, ground-6, ground-7, ground-9, afar-6, merge-1, afar-7, ground-10, veg-8, merge-9

**Tasks.**

1. Contract C1: add no textureSample(), dpdx, dpdy or fwidth anywhere in the fragment shader or its helpers. Use textureSampleLevel or textureSampleGrad with a lod from px, or analytic anti-aliasing (the frequency of a phase × px). Use only the HEAD prologue names (wpx, wpxD, wpxH, px, aa1, aa2, ph1, ph2, nFar, nMid, nNear). Do not edit line 1013.
2. Grass (phone-pic-4, ground-5): replace the about 36 PCG hashes per pixel with a cheaper hash (integer-free or one hash2i per cell plus texture noise). Gate gusts and patchwork by weight and distance.
3. Far grass (veg-8): fade the 2.1 m and 6.5 m lean waves by px before they alias, and drop them at F.lod.w ≥ 1 beyond 1 km. merge-9: the tall-grass blend at line 668 uses wk (`gk = mix(tGr, farTall, wk)`).
4. Crowns (ground-7): toneF fades each crown's tone into the mean by px, so the far average stays put. Cut the crown hashing where crowns are sub-pixel.
5. Gates (ground-6, phone-pic-5): compute shine/glass sky reflections (lines 1002-1005), foam, seethe, the rock streak and cloudMapSmooth only where their weight > 0. The view-direction skyBase is evaluated once and reused.
6. Far light (ground-9, afar-6, merge-1): in farlight.js, store a signed margin (distance to the shadow edge) instead of a thresholded bit, decoded and interpolated inside farLightAt, so shadow edges are soft and sub-cell. Mirror the world edge the way the painted world mirrors (fold), with a fade. Change clear() to 0x80ff0000 (lit, unknown margin). Contract C2: FAR_LIGHT_READ's farLightAt(xz) keeps its signature and meaning (.x sun-lit 0..1, .y sky open 0..1); nobody reads farL directly.
7. Snow ripples (afar-7, the snow-ripple half of ground-10): four fixed directions, with a snow-only phase computed in its own region, patchy amplitude from nMid/nFar, and a warped read of the snow edge. Anti-alias analytically with px. Fade to the mean by about 400 m. The net picture cost on snow must not rise (it is paid for by the grass and gate savings; note the instruction count before and after).
8. Record the before/after instruction and texture-read counts of the fragment shader (by section) in the notes.

**Files it owns.**

- src/gpu/wgsl/painted.js: farShade, farSlope, flWind (lines 245-287), cloudMapSmooth (316-327), hash2i (328-333), segDist (334-340), crownHash/crownAt (341-347, 363-396), grassPatch (397-413), and the fs sections from bare ground (562) through holes (1140) except line 1013
- src/gpu/farlight.js: everything except FarLight.encode's beginComputePass descriptor line

**Must not touch.**

- painted.js prologue, far-shape and fields blocks (414-561), crownCanopy, the air section and line 1013 (ground-far's)
- painted.js LAND_WGSL and vs (terrain-mesh's)
- src/gpu/engine.js
- common.js

**Acceptance.**

- node tools/build.mjs → no errors on all places (after rebasing onto ground-far, the fragment shader still passes WGSL uniformity validation)
- node tools/phys.cjs tools/tests/views-prairie.js --url "?place=prairie&nogov" --out shots/gp/p.png --w 1204 --h 540 and lab-grass.js → grass looks the same near (pairs attached); the far meadow does not shimmer between two frames 0.1 s apart
- node tools/phys.cjs tools/tests/far-light.js --url "?place=desert&nogov" and far-light-map.js → far shadows have soft edges and no inky straight bands; no seam at the world edge (views-high.js on snow at 1000 m)
- node tools/phys.cjs tools/tests/views-snow.js --url "?place=snow&nogov" → snow ripples irregular, no even stripes on walls 100-400 m away
- node tools/phys.cjs tools/tests/views-water.js and views-forest.js → water and crowns unchanged near, far crowns without leaking tones

## Package `sky` (size L; depends on: nothing)

**Goal.** Stop paying for 3 MP screens and full-size cloud marches when the picture is small. Fix the near-cloud slicing, the solid grey inside cloud, the sun showing through cloud, and the leaks on place change.

**Expected gain.** About -0.5 ms from the to-screen pass at the low resolution levels and -0.15 to -0.35 ms from the fixed cloud budget and march hoisting, about -0.65 to -0.85 ms in all. A cloud level that costs less. Near clouds are no longer sliced, the view inside cloud is not grey, no sun through cloud, and about 60 MB no longer leaks per place change.

**Findings.** sky-1, integ-4, phone-gov-7, sky-3, sky-4, sky-5, sky-6, sky-9, afar-1, afar-2, afar-9, integ-5

**Tasks.**

1. Canvas follows the picture (sky-1, integ-4, phone-gov-7): at resolution levels 5-6 held for 2 s, set canvas.width/height to renderW × renderH and reconfigure the context; restore when the level rises. Keep MAX_CANVAS_PIXELS at 3.0e6. Never resize the colour or depth textures. Skip all of this in readback mode. Test with &present=canvas.
2. Fixed cloud budget (sky-3): allocate the march and history targets once at their largest size and march at a fixed pixel budget (about 120k pixels) using viewports, whatever the resolution level. The resolve reads the march's own size from a uniform (r.pix). Create no resources per frame.
3. Near clouds (sky-4, afar-1): clamp the first step s1 and grow the steps geometrically from it. Use finer mips near the eye. Keep d121e83's near-band fix. Jitter (sky-9): change only the time term of the jitter (golden-ratio sequence); keep HEAD's jp.
4. sky-5: hoist the per-ray constants out of marchStep, and skip the power loops when no cloud-touching power is active (a uniform flag).
5. Inside cloud (afar-2): when the eye is inside a deck, thin the density near the eye with a smooth falloff over the first about 60-120 m, so the view at 1000-1400 m is not solid grey. Check views-sky a1000 and inside.
6. afar-9: dim the sun's disc by the cloud transmittance along the sun ray. sky-6 (the SKY_PASS half, wgsl/terrain.js): skip the sky pass where the ground covers the pixel, and compute the sky colour once. The per-ground-pixel repeats are fixed by ground-paint (ground-6).
7. Add a 4th cloud level to CLOUD_STEPS (for example [30, 22, 15, 10]); the governor picks it up automatically. At F.lod.w ≥ 2, drop the high cloud layers.
8. integ-5: Engine.destroy also destroys far light, both cloud histories, the march target and the cloud noise. Do not change the cloud base height until the owner answers.

**Files it owns.**

- src/gpu/wgsl/clouds.js
- src/gpu/cloudnoise.js
- src/gpu/wgsl/common.js: skyBase, skyColor and the cloud functions (not airBetween/fogBanks)
- src/gpu/wgsl/terrain.js: SKY_PASS
- src/gpu/wgsl/post.js (only if the final pass needs the picture's size)
- src/gpu/engine.js: CLOUD_STEPS (line 29), 'canvas and picture targets' section (52-81), the clouds constructor section (197-224), setResolution (300), the clouds block in frame() (396-417), _skyUniforms (501-547), destroy() (603 onward), and a new _fitCanvas() method called at the top of frame()

**Must not touch.**

- engine.js lines 454-470 (measure's insert-only marks; the final pass needs no edit because its viewport follows the canvas)
- MAX_CANVAS_PIXELS value
- common.js airBetween/fogBanks (ground-far's)
- painted.js
- the cloud base height in _skyUniforms (owner question)

**Acceptance.**

- node tools/build.mjs → no errors
- node tools/phys.cjs tools/tests/views-sky.js --url "?place=prairie&nogov&res=6&present=canvas" --out shots/sky/s.png --w 1204 --h 540 → after a 2 s hold the canvas size equals the picture size (printed); the picture looks the same as at HEAD
- node tools/phys.cjs tools/tests/views-sky.js --url "?place=prairie&nogov&views=a1000,inside,above,ground" → a1000 and inside are not solid grey; near clouds show no slices or combs (pairs attached)
- node tools/phys.cjs tools/tests/views-clouds.js --url "?place=snow&nogov" and views-air.js → no errors; no sun disc through thick cloud
- node tools/levels-test.cjs → the prairie pass covers all 4 cloud levels and resolution levels 5-6 with &present=canvas
- a script that switches place 3 times (prairie → snow → prairie) under phys.cjs → no errors and no growing allocation messages

## Package `folk` (size M; depends on: ground-paint)

**Goal.** Make villages cheaper and better looking from near and far: per-instance ground heights instead of per-vertex landAt, fields that are not cut by the land, culled people and animals. Publish an unculled list of village ground for vegetation.

**Expected gain.** GPU: -0.1 to -0.3 ms (vertex landAt and behind-the-eye drawing gone). Page work: about -0.1 to -0.2 ms and about half the per-frame garbage. Villages look right near and far: whole fields, soft smoke, no house popping, shaded by mountains.

**Findings.** folk-1, merge-5, near-10, near-2, near-4, afar-8, near-3, folk-3, folk-9, near-5, merge-4, near-8, integ-11, merge-3, phone-cpu-7

**Tasks.**

1. Per-instance ground (folk-1, merge-5, near-10): a small compute pass, run when the far-house, ground or fence rows change, evaluates landAt once per instance and writes height and normal into a storage buffer that the vertex shaders read, instead of calling landAt per vertex (about 80k calls per frame). Created at load (async).
2. Fields (near-2): indexed field and yard patches subdivided along the long side, with the subdivision count chosen by distance (near or far split), and a small depthBias, so the land no longer cuts them. Index the far houses as well.
3. near-4: light the ground patches with the ground's light (no figure rim or specular). Far light on villages (the villages half of merge-3): far houses and fields read farLightAt (C2) at their instance point.
4. Smoke (afar-8, near-3): width and height do not grow with distance. Near smoke is soft (no white beams). A burning house gives dark smoke.
5. folk-3: frustum-cull people and animals on the CPU before posing and uploading. Use a cheaper mesh for people beyond about 60 m. Prune road segments outside the view cone.
6. folk-9 and near-5: use the same buildable-spot test for far drawing and for village wake, so houses no longer pop. merge-4 and near-8 (b): village livestock home on their pasture and fade in and out instead of popping.
7. integ-11: Folk.shift also shifts fuelDue. phone-cpu-7 (folk half): remove the per-frame Math.hypot, _fillVillages closures and folkpose vector allocations. folk-4 (poser Float32Arrays) only if time allows.
8. Contract C3: in fill(), write engine.folk.nearGround (Float32Array 32 × 8: x0, z0, x1, z1 in window metres, kind (road, yard, field, pen), clear (0..1), 0, 0) and nNearGround, unculled, nearest village first, built from the layouts. Bump engine.folk.nearGroundVersion whenever a village wakes or sleeps or the window moves.
9. Contract C7: setFolkFar(s) (1, 0.6 or 0: how far and how many far houses and fields are drawn) for the governor, and honour engine.parts.farFolk !== false in the far draw.

**Files it owns.**

- src/game/folk.js
- src/game/villages.js
- src/gpu/folk.js
- src/gpu/folkpose.js
- src/gpu/wgsl/folk.js
- src/gpu/engine.js: the 'villagers, animals, houses' constructor section (239-242) and the folk draw lines in frame() (383, 429-451)

**Must not touch.**

- src/gpu/farlight.js (call FAR_LIGHT_READ only)
- painted.js
- src/main.js (folk.update/fill calls stay; the governor adds them to the warm-up)
- src/gpu/plants.js, src/gpu/flowers.js

**Acceptance.**

- node tools/build.mjs → no errors
- node tools/phys.cjs tools/tests/folk-scene.js --url "?place=prairie&nogov&views=calm,mist,fire,fight,storm,above" --out shots/folk/s.png --w 1204 --h 540 → fields are not cut by the land, smoke is soft, people and animals behave as at HEAD
- node tools/phys.cjs tools/tests/villages-view.js --url "?place=snow&nogov" and folk-far.js → no houses pop when a village wakes; far villages are shaded inside mountain shadow
- node tools/phys.cjs tools/tests/folk-act.js and beasts-look.js → no errors; livestock stay on their pastures
- engine.folk.nearGround is filled on prairie, snow and desert (printed by a test hook: count > 0 near the home village)
- node tools/tests/powers.test.mjs and flight.test.mjs → pass

## Package `vegetation` (size L; depends on: folk)

**Goal.** Cut plant and flower draw calls and vertex work. Give the governor reach over trees and far groves. Stand far groves on the land as drawn, shaded by far light. Clear vegetation off village roads, yards and fields.

**Expected gain.** Page work: -0.3 to -0.6 ms (about 640 pass calls down to about 250). GPU: -0.2 to -0.5 ms from the early cull, the tree distance and grove culling. Knobs that reach trees and groves (about 0.5-1.5 ms while flying). Groves no longer float, and villages are clear of plants.

**Findings.** veg-1, phone-cpu-6, veg-3, phone-pic-8, veg-2, veg-6, veg-4, veg-7, integ-7, merge-2, afar-10, integ-8, veg-10, folk-8, near-1

**Tasks.**

1. Runs (veg-1, phone-cpu-6): join contiguous visible tree chunks and flower tiles into runs, using one drawIndexed per run with firstInstance (283 plant draws to about 20, 160 flower draws to about 34). Also remove flowers._square's per-frame allocations (the flowers half of phone-cpu-7).
2. veg-3 and phone-pic-8: in the plant vertex shader, cull before the 12 field reads and the wind loops. Drop trees beyond the distance at which the shader would let them go (about 1.3-1.7 km) on the CPU, not at 3200 m.
3. veg-6 / tree cap: plantReach also scales the tree reach and the painted crowns' starting distance, so the plants knob reaches trees.
4. Far groves (veg-2 step 1, integ-7): frustum-cull and fade far grove chunks. Skip chunks off screen. Draw groves even when the window has no plants. setGroveScale(s) for the governor (C7). Honour engine.parts.groves !== false. veg-4: count only drawn grove cards in tris and plants.groveCards.
5. Grove ground (merge-2, afar-10, integ-8): a compute pass at load evaluates LAND_WGSL landAt once per grove card and writes the height into the instance buffer (STORAGE usage). Re-run it after window moves only for cards within the blend band of the window edge. Groves read farLightAt (C2) once per card (the groves half of merge-3).
6. veg-7: FLOWER_DRAW, grass and giants use a cheap nearAir (no cloud or haze march) within about 150 m of the eye, and the full airBetween only beyond.
7. Village clearing (near-1, veg-10, folk-8), from engine.folk.nearGround (C3), rebuilt when nearGroundVersion changes. Trees and shrubs: zero the scale of instances inside a rect when plants are (re)uploaded; this is a one-time CPU cost and per-instance, never per vertex. Grass and flowers: a new small compute in src/gpu/clearing.js (pipeline created at load) lowers the Gr grass field and the flower fields inside the rects using min() only (never raising), once per version change and every 2 s while a village is awake. No per-frame cost and no new fragment texture. Fall back to a no-op when nearGround is absent.

**Files it owns.**

- src/gpu/plants.js (and its shaders)
- src/gpu/flowers.js
- src/gpu/clearing.js (new)
- src/gpu/engine.js: the 'plants' constructor section (188-196) and the plants/flowers lines in frame() (319-320, 424)

**Must not touch.**

- src/world/stream.js movePlants (window-move's)
- src/gpu/sim.js and src/gpu/wgsl/sim.js (read the fields through Sim's public views only)
- src/gpu/farlight.js, painted.js
- src/game/folk.js, src/gpu/folk.js

**Acceptance.**

- node tools/build.mjs → no errors
- node tools/phys.cjs tools/tests/views-prairie.js --url "?place=prairie&nogov" --out shots/veg/p.png --w 1204 --h 540 → draws on the prairie view fall from about 469 to ≤ 120 (printed counts); the picture matches HEAD
- node tools/phys.cjs tools/tests/views-forest.js and views-far.js → far groves sit on the drawn land (no floating or sinking), are shaded in mountain shadow, and fade with no popping
- node tools/phys.cjs tools/tests/villages-view.js --url "?place=prairie&nogov" → no grass, flowers, shrubs or trees on village roads, yards and fields (after rebasing onto folk)
- node tools/levels-test.cjs → the plants and groves knobs at every level, no errors; node tools/bench-dry.cjs check → 'errors: none'

## Package `sim-cost` (size L; depends on: governor, window-move)

**Goal.** Skip simulation work on dry and quiet tiles without changing a single result, proved by a same-page A/B harness. The clock stage has already moved to the light stage, so skipping in water depth no longer fools the governor.

**Expected gain.** Simulation -0.5 to -0.9 ms of the about 4.2 ms on the phone (mostly water flux and depth over dry land, and ground state), with bit-identical results.

**Findings.** phone-sim-2, phone-sim-4, phone-sim-5, phone-sim-7, phone-sim-10

**Tasks.**

1. phone-sim-4: a runtime `rest` switch (sim.rest = true/false, ?rest=0 at load). Add tools/tests/sim-ab.js, which runs the same seeded scene twice in one page (rest on, then off, with the same inputs and &nofolk), reads every KEEP field and compares them with zero tolerance. Matrix: every case at sched=1 on prairie; a subset (calm, flood, fire) at sched 0 and 2 and on snow and desert. Each case ≤ 60 steps, so the rig stays under 250 steps per run.
2. Dry tiles (phone-sim-2): in Sim.load, just before the declare block, create one tile-word buffer with two halves chosen by a run-parity uniform (written in writeUniforms), so build() needs no change. Add it to the declare lines of water flux, water depth, sand and snow, and ground state. A 16×16 tile is DRY when it has no water and no flux; after two dry runs, skip its reads and writes.
3. Wake rules: wake every tile under the footprint of every live brush, portal, time bubble and black hole; the window's rim tiles; springs; K rain; and melt from heat or ice. Wake all tiles on reset, on setSchedule, when sim.off changes, and through the hooks onMoved(dx, dz) and onRestored(rect) that window-move calls (C5).
4. Extra A/B cases: rewind (time power) over a drained pond, a portal pair pouring water, the ice power on water, bloom, and the black hole.
5. phone-sim-5: the ground-state stage rewrites G/E only in tiles touched by mark-making powers in the last N runs (quiet runs counted by run number). phone-sim-7: the exactly-identical micro-skips (samples multiplied by zero, unused loops), each covered by the A/B harness.
6. phone-sim-10 (second half): update the SCHEDULES comment with today's per-stage costs (from measure's per-run ms once the phone reports, container census until then). The census prints the dry and quiet tile fractions.

**Files it owns.**

- src/gpu/wgsl/sim.js
- src/gpu/sim.js: SCHEDULES and its comment, ALWAYS, SLABS, the declare lines 220-223 plus the tile buffer created just before the declare block in load(), writeUniforms, step, reset, setSchedule, _census/_census1, and new onMoved/onRestored methods
- tools/tests/sim-ab.js (new)

**Must not touch.**

- sim.js makeRect, writeRect, shift, _shiftParticles, keepReady, _save, _restore, addFuel and load()'s scratch/staging/pipeline lines (window-move's)
- the light stage's work (it is the governor's clock)
- src/gpu/engine.js
- src/main.js

**Acceptance.**

- node tools/build.mjs → no errors
- node tools/phys.cjs tools/tests/sim-ab.js --url "?place=prairie&nogov&sched=1" --out shots/sim/ab.png --w 1204 --h 540 → every case prints 'identical' (max abs difference 0 on every KEEP field)
- the same at sched=0 and sched=2 (subset), and with ?place=snow and ?place=desert → 'identical'
- the census prints the dry fraction on the prairie at start (expected ≥ 60%)
- node tools/phys.cjs tools/tests/water.js, steam.js, world-keep.js and desert-ice.js → behaviour matches HEAD (pictures attached)
- node tools/bench-dry.cjs check (+ snow, desert) → 'errors: none'; node tools/tests/powers.test.mjs → pass

## Deferred (with reasons)

- **phone-sim-1**: FULL/LEAN/SLEEP classes for sand and snow are a large, risky change to the stage. Do it in the second wave, after sim-cost's A/B harness and dry tiles are proven and measure's per-run ms shows granular's real share.
- **phone-sim-9**: Running light at period 2 would break the governor's new clock (light must stay every frame, per the phone-sim-3 better_fix). Pausing fine detail while flying waits for measure's numbers.
- **phone-cpu-10**: The GPU side of the window move (fields copied twice, far light re-marched). window-move's own copy timer (engine.moveGpuMs) will show whether it matters. Second wave.
- **phone-cpu-8**: Per-frame JS of 0.6 ms (far-village refresh, people posing) is small next to the window-move and draw-call savings. Revisit with measure's page split.
- **folk-5**: Village rows re-uploaded every frame (about 28 KB). Low value; goes with phone-cpu-8.
- **folk-6**: Settlement planning at load: a load-time cost, not a play hitch.
- **folk-10**: The poser's clock ignoring slowed time is cosmetic; next folk round, with near-11.
- **near-11**: Goes with folk-10 and folk-4 (poser memory churn); folk-4 is optional in the folk package.
- **folk-2**: Double shading under village fields is fixed better once near-2's indexed fields land. Second wave, after measure attributes the villages' cost.
- **folk-11**: Animal feet on slopes: near quality, low; the folk package is already full.
- **near-12**: Same as folk-11.
- **folk-12**: Probe slot bookkeeping: low value.
- **near-6**: Roads across fields need a layout change in planning; next village round.
- **near-7**: Blob shadows against cast shadows is a look change that adds cost; needs a knob design first.
- **near-9**: Fences reacting to fire, flood and ice is new behaviour, not cost or a far defect.
- **near-8**: Parts (a) and (c) (herd spawning in view, clumping) are deferred; part (b), the fade and pasture homing, is in folk with merge-4.
- **veg-2**: Only step 1 (frustum cull, fade, off-screen skip) is in vegetation. Step 2 (occlusion behind land) is deferred until the counts after step 1 are known.
- **veg-5**: A per-plant compute pass for state is a large restructure. Second wave, once vegetation's culling has removed most vertex work.
- **veg-9**: Giant flower shadows add light-stage work, and light is now the governor's clock.
- **merge-7**: reliefAmp reaching 94% instead of 100% is a subtle far-look change. Batch it with the far-light bake layer in the second wave.
- **merge-8**: Dead animal code: harmless, cleanup only.
- **sky-7**: Re-marching the shadow map less often, or moving it to its own small texture, conflicts with sky's fixed budget work this round. Next sky round, with integ-10.
- **integ-10**: Goes with sky-7.
- **sky-10**: Storm sparkle appears only during storms, not from afar; next sky round.
- **sky-11**: A small sky table replacing skyBase calls is worthwhile only after ground-paint's gates; measure first.
- **afar-5**: Anisotropic filtering costs on a tiled phone GPU. Re-judge after the bake's mips.
- **afar-11**: Banding on rg11b10ufloat is unconfirmed on the phone; ask for a photo before adding dither.
- **ground-10**: Only the snow-ripple half is in ground-paint. The 3 m stairs near the eye need vertex normals or finer near meshes (cost); next round.
- **ground-11**: The point-sampled far heights are fixed in terrain-mesh. The 5-15 km silhouettes on 128-256 m cells would need more far triangles; deferred.
- **phone-gov-6**: Multi-step and per-place memory are in governor. Remembering levels per altitude band waits for the first phone report with the new knobs.
- **far-light bake layer**: Folding far light into ground-far's bake array (from phone-pic-2's better_fix) saves the farL reads but changes the far-light contract that ground-paint rewrites this round. Second wave.
- **device texture limit**: Requesting maxSampledTexturesPerShaderStage of 24 (the phone offers 48) is not needed while the bake keeps the fragment stage at 16, and it would hide the game's own phone limit.
- **REACH changes**: Changing plant reach tables changes the look; the governor's tree cap gives the same control without it.

## Refuted by the sceptics (not to be planned)

- **veg-11** Re-chunking all window plants (movePlants) runs on the main thread at every window move, inside the flight hitches: Wrongly located. followWindow (main.js 311-312) calls stream.prepare (which runs movePlants) on one frame and returns. The move happens on a later frame, and its logged time starts after prepare (main.js 313, 'const t = performance.now()' right before stream.move). The phone's 98/77/57 ms window-move hitches therefore do not include movePlants. Its 6-15 ms (phone estimate from the 1.8-4.3 ms deskt
- **sky-8** The Quick check cannot say what the clouds cost: their knob level is never recorded: The premise is false for the build-222 report. Every knob change goes through Governor._begin -> onChange (governor.js:333-339) and is logged (only 'kept' confirmations are filtered). The report's quality log shows 'clouds 0 > 1' at 00:01 and 'clouds 1 > 2' at 00:06, with no later clouds change among the 26 listed. fixQuality never forces clouds. So the clouds pass's 1.30 ms at full clock was at 1
- **sky-10** Storms sparkle: rain noise falls at 75 m/s, and lightning is lit inside a march each pixel sees only every 4th frame: The mechanism is wrong. (1) Rain: the march jitter moves each sample by up to a whole step every visit (box steps are ~270-2000 m with n=7; cloud-segment steps are hundreds of metres). The rain noise is detail.r (Worley at 4 cells per tile, so ~20 m cells at 90 m/75 m per tile), read at explicit lod 0 (clouds.js:252-253). Each sample therefore lands on an effectively random cell every visit, and n
- **integ-8** Grove cards stand on the coarse height while the land beyond the window is drawn with relief, so cards float or sink: The mechanism is real: beyond the window, cards stand on inst.z, which is coarseHeightAt, while the terrain adds reliefHeight. But the claimed visible effect is mostly prevented. The auditor misread the feet. They are not at -0.45 m: the vertex is at ground + y*tall*k with y = -0.45, so the feet are buried about 0.45 x 8-16 m, roughly 4-7 m. Relief there is about ±1.3-2.5 m swells (prairie, snow).
- **integ-9** checkLayout checks each bind group alone, while the terrain fragment stage is exactly at 16/16 sampled textures and people at 15/16 attributes: The counts are partly right. checkLayout checks each bind group layout alone. The terrain fragment stage uses 15 sampled textures in lTerrain plus 1 in lFrame = 16/16, and people use 3 + 12 = 15 vertex attributes. Samplers are 4 (5, 9, 14 plus the frame's 2), not 16/16. The claimed failure mode is wrong. device.js does not request maxSampledTexturesPerShaderStage or maxVertexAttributes, so the dev
- **merge-9** Tall grass in the 80-420 m material band reverts to coarse grass, undoing mowing and burning by powers: This is intended design, not a bug. NOTES.md (far-land session, 'No seam at the window's edge') says what the land is made of, '(rock, gravel, sand, snow, growth, canopy, tall grass)', blends over the 80-400 m wandering band (worldBlendMat), and only 'what has happened (char, glass, ash, marks, fire)' stays the window's own until the last 64 m. Tall grass is explicitly in the material set. Fuel S.
- **phone-pic-3** Split the 1149-line terrain uber-shader into three pipelines (inside the window, edge band, beyond) with an override constant: The single 1149-line shader and the piece classes are real. My read-only TerrainLOD.select run at 300 m gives about 433 pieces inside, 25 in the band and 151 beyond. But the claimed gain rests on register pressure lowering occupancy, and nothing in the code or the phone report can confirm that.

The window and world paths are already behind branches that are coherent per region (wk, wkM, beyond), 
- **phone-pic-7** Flower squares issue about 395 draws and vertex-shade every empty cell: The per-tile draws are real (flowers.js:451-469: one drawIndexed per tile and kind, from 100 small-flower, 64 giant and 121 grass tiles before culling). The GPU claim is weak. The early-out at flowers.js:188 is the vertex shader's first step and reads only instance attributes (i0.w, i3.z) and a2.x. There is no tKind load before it, so an empty cell costs one vertex fetch and a compare, and tall-gr
- **phone-pic-9** Per-vertex airBetween on vegetation, flowers and folk now reads clouds and haze even 20 m from the eye: Confirmed: airBetween now reads textures per vertex in plants (403, 540) and flowers (300). It calls cloudShadow (skyShadeDone is false there), cloudsBetween (1-2 tSkyPic reads) and hazeOver's skyBase; build 44's version read no textures.

The proposed near path breaks the look. It drops cloudShadow, which is the cloud shadow on plants and flowers, not haze. Near grass and flowers would stay sunli
- **phone-sim-6** Flowers stage: the 'nothing here' early-out never fires on the prairie because grass is everywhere; let resting grass tiles sleep: The cost (0.16 ms per frame) and the early-out that never fires on the prairie (line 1791) are real. The fix and the gain do not hold up:

1. The cheap path's 'u < 15' lets flower cells skip petal tearing, which starts at u > 8, 9 or 11 by kind (floraHold). Water and ice (v.w > 0.2 tears petals, v.z frosts them) are not in its list either, so it is not identical.
2. The 0.13 ms from tile sleep nee
- **phone-sim-8** Wind (256², every frame) reads 13 strided samples per cell from 1024² fields; give it a coarse copy: Wind's per-cell cost is real. The fix's 'near-identical' claim is wrong for H:
- heightAt (lines 1238-1242) fetches the nearest single 3 m cell of H.
- It is called at arbitrary offsets of 1.5, 4 and 9 wind cells along and across the wind (lines 1273-1283). It is not a bilinear centre sample.
- A 256² mean changes the land the wind sees by metres on dunes, cliffs and buttes, so lee, shade and stee

## Per-area summaries

- **afar** (11 findings): From the air the land holds up: the haze, the far-land shapes and the light all read well, and no seam showed at the window's edge in any of the 18 views. What the owner will notice most is the clouds near the flyer. Heaps within a few km look sliced, combed and blocky even after 40 frames, the decks are soft and featureless, and at 1000 m over the prairie start the whole screen is grey (the snow start shows a flat grey ceiling). On the ground, the coarse terrain levels point-sample the 3 m height field, which gives a zipper pattern on canyon walls, a quilt pattern on snowfields and stepped silhouettes, all of which crawl in flight. Terrain LOD and culling ignore altitude: in the snow, 63% of terrain triangles drawn from 1000 m looking out lie below the view. The other findings are cheap: anisotropic filtering, far-light one-cell shadow lines, snow-wall stripes, a sun disc showing through thick cloud, chimney plumes that grow taller far off, grove cards that ignore the far relief, and possible colour banding on the phone (not checked). All pictures are in /tmp/claude-0/-home-user-biomesss/22cbe42f-854d-5311-bf03-016206abf1db/scratchpad/audit/afar/.
- **ground** (11 findings): The cost of drawing the ground comes from the painted fragment shader. A window pixel does about 23-30 texture fetches. A far pixel (beyond the window) does about 46-55, and at 1000-1400 m far pixels are 55-67% of the screen. About 24 of each far pixel's fetches are either thrown away or can be replaced by cheaper fetches. Prairie grass pixels also spend about 900 instructions per pixel on integer hashing, which is expensive on the Adreno 740 because each 32-bit multiply takes 3 instructions. Nothing skips ground that a cloud or full haze hides. The level-of-detail system ignores altitude and culls pieces against one height range for the whole world, so from the air it draws 75-220k terrain triangles that are off-screen or smaller than a pixel. The quality fixes are cheap: interpolate the far-light shadow margin before thresholding it, stop the far forest crown tone from aliasing, and smooth the 3 m-cell stairs near the eye. My counting scripts are in /tmp/claude-0/-home-user-biomesss/22cbe42f-854d-5311-bf03-016206abf1db/scratchpad/audit/ground (lodsim.mjs, lodsim3d.mjs, cullsim.mjs, combo.mjs, pixsim.mjs, reachsim.mjs). The ms figures are full-clock estimates at 2 MP. They assume 0.04-0.1 ms per million fetches and about 1 T ALU instructions/s, a rough calibration from build 25's measured 2.0 ms/MP for about 15 fetches per pixel. Nothing here was measured.
- **vegetation** (11 findings): I didn't run any browser for this. All counts come from a node script that rebuilds each place's home window and coarse world and replays the CPU culling and the shaders' cheap tests at each start view; the results match the rehearsal's 820k. Vegetation is not the main GPU cost (the ground's painting is), but it is about 98% of the draw calls at the prairie start: about 461 of 469, with 283 of them for 645 thorn trees. The 656k -> 820k "triangle rise" is almost all counting: 18,196 far-grove cards x 9 = 164k are counted whether the shader keeps them or not, and about 87% of the kept ones sit behind the land from the ground. The far land adds only 16k (385 -> 417 ground pieces). On top of that, 131k particle slots and about 100k empty flower slots are counted in every frame. The real GPU waste is in the vertex shaders: plants read about 12 fields per vertex before deciding to cull, and flowers, grass, groves and plants all redo the full sky/haze maths per vertex. The governor's plants knob can't touch trees or the groves' let-go. Total win I'd expect: prairie at ground level about 0.3-0.55 ms GPU plus 1-2 ms CPU per frame; desert or snow another 0.3-0.6 ms.
- **sky** (11 findings): On the phone the sky and cloud path costs about 2.25 ms of the 17.4 ms of work at full clock (march 1.30, history and shadow 0.28, the last pass 0.67). Most of that grows with things that should not drive it: the march scales with picture size, the last pass draws the whole fixed 3 MP canvas, the shadow map is re-marched every frame, and ground behind opaque cloud is fully shaded and then painted over. Some suspected waste turned out not to exist: the high layers are skipped for downward rays and once a ray is opaque, and looking down from below the clouds the march only runs its 7 cheap air-box steps. Most of the reported cloud artefacts (blocky near clouds, the grey band at the base, flat grey inside a cloud, vertical stripes near the horizon, storm sparkle) come from the step schedule, the mip level, the jitter sequence and the 4-frame refresh, and all can be fixed at no frame cost.
- **folk** (12 findings): People, animals and villages are a small share of the phone's cost. I estimate about 0.7-0.9 ms of main-thread CPU per frame (0.2 ms measured in node, times 3-4) and roughly 0.2-0.5 ms of GPU at full clock. That makes them neither why GPU work is 17.4 ms against the 11 ms ceiling nor the cause of the window-move hitches. The waste that is there:
- about 80k per-vertex landAt calls a frame at altitude, with road pieces behind the eye still drawn;
- the ground under village fields shaded twice when hovering low;
- full-detail people (1133 triangles) posed and drawn behind the eye or at a few pixels tall;
- about 28 KB of unchanged village rows rewritten and uploaded every frame;
- one-off spikes at load (about 0.3 s of planning) and on the first frame (about 40-60 ms).

Cheap quality fixes: clear grass from paths and crops, make the far and woken house tests agree, give the poser slowed time, and plant animal feet on slopes.
- **integration** (11 findings): After the ten merges, the governor's five knobs only govern the far groves (through plantReach) and the cloud march. Far light, far land relief, the extra LOD level, crowns, high cloud layers, far villages and smoke, far animals and the poser have no knob, and page-bound frames have none either. Meanwhile the terrain LOD ignores eye height, so from altitude it draws 2-5x too many pieces. That is the biggest cheap win, and it leaves the look unchanged. Every pipeline stays within the core WebGPU limits on Adreno 740, but with no margin left in the terrain fragment stage. Shared uniforms, coarse water codes and the grey test place are consistent, but each place change leaks about 60 MB, and a few small integration bugs remain (groves gating, grove feet, fuel queue on window shift).
- **merge** (9 findings): The hand-resolved merges are consistent within each file: folk family indices, buffer sizes for 4 families, the shown map, row slots 10/11/14/15/22/23, imports and destroy all check out, and so do the worldAt struct order, the painted.js material weights, the tall-grass dry line and farlight waterOn. The real defects are interactions between sessions. Far light clamps while the world mirrors, which gives edge stripes. Far groves ignore the far relief and far light, and village pieces ignore far light. Livestock home on the village centre and walk out of their pens. Village pieces also redo full landAt per vertex, which costs about 0.3-0.5 ms in a picture pass that is already over budget.
- **near** (12 findings): Near the ground, villages read well from 60-300 m, but at eye level several defects stand out, all checked in 12 pictures and a read-only analysis script. The worst: grass, flowers, shrubs and trees grow on every road, yard and field. The field and yard ground patches have holes where the land pokes through, because their coarse grid is laid along the wrong side (in the desert the village yard shows as a grey ring). Chimney smoke near a village looks like white beams going up into the clouds, and a burning house gives off no smoke. Houses, people and animals cast only round blobs while the player and palms cast long sun shadows. The other problems are smaller: houses dropping out when a snow village wakes, roads between villages crossing fields, herds popping in and out in view, livestock clumping and leaving their pens, fences that ignore the powers, ground patches lit with the figure light (they look pale grey), repeated land-height reads in the village vertex shaders, the people poser's memory churn, and animals' feet on slopes. Most fixes are small and cost nothing or save time on the phone. None of this is measured: the container's software GPU gives no timings, so costs are estimates from the code. All scratch files are in /tmp/claude-0/-home-user-biomesss/22cbe42f-854d-5311-bf03-016206abf1db/scratchpad/audit/near.
- **phone-pic** (10 findings): The terrain draw dominates build 222's picture pass, which has 11 families of draws: plants and groves, about 395 flower-square draws, folk solid and far, terrain (360-540 pieces x 512 triangles), figure, fields and paths, shadows, sky, translucents, and smoke and marks. The terrain shader went from 424 to 1149 lines and from about 13 to 25-60 fetches per pixel, plus about 1000 ALU of grass hashes, and its vertex shader makes 24-38 fetches. The 11.18 ms route mean splits into three parts: ground legs at about 9.1-9.7 ms (+2.2 ms over build 44's 6.9: about 1-1.5 ms from ground per-pixel additions, 0.5-1 ms from far land, groves and folk, and 0.3-0.5 ms from per-vertex air on vegetation); a 48 s flight leg at about 17 ms (+1.6 ms to the mean, with land pixels at about 45-50 ms/MP against about 10 on the ground, from unmipped coarse-world point loads, up to 543 LOD pieces and sliver quads); and about +0.4 ms from the high-resolution start. On the flower leg, about 4.7 ms does not scale with pixels (plus about 8.4 ms/MP), so lowering the resolution cannot reach 7 ms, and the plants knob does not touch trees. The ranked cuts (far-land bake, terrain variants, grass-hash gating, unconditional light work, 3D LOD, flower and tree culling, near air path) are estimated to save 2-3.5 ms on the ground legs and 6-10 ms in flight, which would bring the route mean to about 6.5-7.5 ms at 0.8 MP. All of these are estimates from reading the code, so bench.js must first measure work rather than latency (phone-pic-1) before the phone can confirm them.
- **phone-cpu** (10 findings): The window move is the biggest page cost. In node with a mock GPU it costs about 31 ms warm and 54 ms cold (b134: 74 ms), which comes to about 57-104 ms on the phone. About 70% of it is the per-cell half-float strip conversion in sim.makeRect, with another 6.5-15 ms in stream.move's 50 MB of array memmove and the cover loop, plus 15.8 MB of writeTexture. Moving the conversion into the tile worker, building the arrays across frames and swapping them in keeps every move frame under about 4 ms. Mean page work grew from 1.27 to 4.01 ms, while JS logic only doubled (0.27 → 0.6 ms here, about 1.2 ms on the phone). The rest is most likely the roughly 640 encoder calls per frame (283 plant chunk draws join exactly into 20, 160 flower draws into about 34) and about 700 kB of garbage per frame (b134: 223 kB); that split is inferred, so the per-part instrumentation should be added first. The start-view hitches come from starting at 1.92 MP (about 29 ms of picture at full clock, 11 s to settle), three pipelines compiled synchronously during play ('house fuel' on frame 1 costs 45-120 ms on this phone), and a 25 ms first frame (about 50-75 ms on the phone) from folk layouts and the home village waking, which the warm-up skips. All of these can move behind the loading screen.
- **phone-sim** (10 findings): At full clock the simulation costs about 4.0-4.2 ms per frame on the phone. Most of it is three 1024² stages. Per run, sand and snow costs 5.14 ms, ground state 2.39 and water depth 1.50. As run on the phone that is 7.4, 3.5 and 2.2 ms. These stages cost 2.6-4.3x what they did in build 15 (NOTES.md:448). The only stage with a per-cell skip for empty cells, water flux, stayed flat at 0.32 ms per run (it was 0.35). Every other stage reads and writes every cell, even though on the prairie home window 97% of 8x8 tiles hold no water, and 96.5% hold no sand, snow or water. The desert and snow maps are also over 97% dry. At level 2 this gives frame phases of 5.9 / 2.8 / 3.2 / 3.4 ms, with the sand stage alone on phase 0. Tile classes could save about 1.7-2.5 ms per frame on the prairie and about 1.0-1.6 on the desert and snow, by skipping dry tiles in the two water stages, lean or sleeping tiles in sand and snow, quiet ground marks and resting grass. That flattens the phase-0 spike. The governor's clock reference has to move off water depth first, or this skipping will corrupt its clock estimate.
- **phone-gov** (9 findings): On the phone (build 222, prairie) the frame costs 17.4 ms of work at full clock. The picture pass is 11.18 ms (64 %), the simulation about 4.2 (24 %; sand and snow alone is about 5 ms on every 4th frame), clouds 1.30 plus 0.28 for their history, and the stretch to screen 0.67 (it always draws the full 3.0 MP canvas). Even at the 0.75 MP floor the picture pass still costs 11.2 ms. The governor's own resolution steps show only about 5 ms per MP (range 4.3 to 7.9) coming off, so roughly 6 to 7 ms of it (range 5 to 8) does not shrink with sharpness. That part is vertex, binning and sub-pixel triangles: 684k triangles, 438 ground pieces, and the ground's vertex code runs the land-height lookup 5 times per vertex. Flight adds another 6 to 8 ms (23.4 mean, busiest second 30.7). All five knobs sat at their cheapest 91 to 93 % of the time, and none of them reaches these costs. The drop of the work ceiling to 8.1 was not heat. The time power made the stage the clock is read from 2.3 times slower, so the clock read 30 % and the work 7.0, and the governor acted on that (reproduced in phone-gov/timepower2.mjs). The parts table cannot work as built: it times start-of-frame to GPU-finished on a phone that changes its clock, so it reads noise. A toy phone with 100 µs timestamps (phone-gov/abba.mjs) shows the proposed paired method recovering a 0.4 ms part as 0.40 ± 0.17 ms.

## The critic's review of the draft (addressed in the final rationale)

Verdict: Needs revision before the sessions start. The file split is mostly disjoint and the merge order is sound (measure first, sim-cost last after governor and window-move). The plan has five problems. (1) Its own numbers do not lift sharpness: work ends near 10.4-12.4 ms at the 0.75 MP floor, but the governor steps down above 9.9 ms and only steps up below about 7.6 ms. (2) The plan names window moves as the cause of the 43 hitches, but most come from the GPU during flight. That cost is only partly owned, and its main driver (phone-pic-2) is deferred. (3) The measure and governor acceptance checks cannot run in this container (stubbed frame, no timestamps, nogov). (4) Several hidden shared edits and interface contracts are missing from the packages: sim.load/declare, engine.frame marks, FarLight.encode, sim.step, fragment-shader uniformity, the farLightAt meaning, and folk's ground rows. (5) folk is too big for one session, and sim-cost's wake rules leave out several powers. Fix these, re-state the expected phone result honestly, and plan a second wave gated on measure's first phone report.

- SHARPNESS WILL NOT LIFT ON THE PLAN'S OWN NUMBERS. The plan's tally is: picture -3.2..-4.7 ms, sky -0.85..-1.05, sim -0.8..-1.0. That leaves work at about 10.4-12.4 ms at the 0.75 MP floor. governor.js:152 steps down whenever work > 0.9 x cap = 9.9 ms. governor.js:168 steps up only when work + 1.2 x gain <= fill x cap = 8.8 ms, so one resolution step (~1 ms) needs work near 7.6 ms. _stepUpWork also restores the knob with the highest loss first, and that is simulation (loss 10 at level 2) ahead of resolution (9). So the first freed ms go to the simulation, not to sharpness. The rationale's line 'the freed ms go back into sharpness' is therefore unsupported. Fixes: (a) have the governor package revisit the cap. The phone held 17.4 ms of full-clock work at 29.75 fps, 1.05 % late, with clock 66-85 % and GPU busy 73 %, for 3.7 min. The 11 ms figure comes from build 15's warm ladder, and capCool is never raised. (b) Decide the step-up order (owner question 2 only covers step-down). (c) Plan a second wave (phone-pic-2 step 3, phone-sim-1 LEAN, veg-5, folk-2) gated on measure's first phone report. (d) Tell the owner that this round mostly removes overload and hitches, and that sharpness may stay near the floor.
- FLIGHT GPU FRAMES ARE THE MAIN HITCH SOURCE AND ARE UNDER-OWNED. In phone-222.txt, about 35 of the 43 hitches are GPU-bound flight frames: 03:21 to the end, GPU 29-39 ms, picture 19-30 ms, 'no event near it'. Only 2 are window-move page-work frames (03:06 at 104 ms, 03:21 at 80 ms). window-move's expected_gain ('removes most of the 43 hitches in flight') misattributes them. phone-pic measured flight land pixels at 45-50 ms/MP against about 10 on the ground. The cause is unmipped per-pixel reads: worldAt does 4 x 16-byte loads and farLightAt 4 storage loads on every far pixel. Once phone-pic-2 is deferred, nobody owns that. exits' farOnly skip removes the window-field reads, which the sceptic says hit cached edge texels (modest). ground-3's gathers only cover worldShape where near3 > 0. Put phone-pic-2 step 3 into exits or terrain-mesh now. The coarse materials are static: tWorld is written once at engine.js:140-141, so a mipped rgba8 copy is a load-time CPU job. Note that the terrain fragment stage is already at the default limit of 16 sampled textures (lFrame 1 + lTerrain 15), and device.js does not request maxSampledTexturesPerShaderStage. As a minimum, add a cheap path for pixels spanning more than 2 coarse cells (1 nearest load instead of 4). Also add a 'far detail 2' toggle to measure's 300 m costing block so the next report isolates far-pixel cost.
- MEASURE'S ACCEPTANCE CANNOT RUN HERE. bench-dry.cjs:17 replaces engine.frame with a stub, and this container has no timestamp-query (engine.timer = null, timerNames = []). So the per-pass table, the A-B-B-A estimates and the engine.frame page-work split (prepare/encode/getCurrentTexture/submit) never execute. 'Prints the rows' passes even if the wiring is broken. Add a fake-timer mode to bench-dry that feeds onResult/bench.gpuTimes synthetic per-slot ms, including 'pass: far light' and a ramping 'sim: light', and assert the printed rows and estimates.
- MEASURE'S COSTING DESIGN. (1) With about 15 parts x A-B-B-A x 3 repeats x >= 1 s, each block takes about 3+ min. Two blocks add about 6-7 min to a 3.7 min Quick check. phone-gov-2's better_fix ('take the parts block out of the quick check; a separate Costs run') was dropped without a reason. Toggle only parts inside the picture pass; clouds, history, to-screen and far light already have their own timers. (2) Far light only encodes for about 12 frames after a window move or sun turn (farlight.js encode). A 'pass: far light' toggle at a fixed spot therefore reads about 0; its real cost (farLightAt per pixel) sits in the picture pass. (3) The 300 m segment must hover. A level flight crosses a window move every 384 m, which puts a re-march and shift inside the A/B blocks. (4) The full bench's parts list (main.js:511) toggles every sim stage, including 'sim: light', the new clock reference. Exclude it, or hold lastRef while it is off. (5) sim.shift's copies are submitted outside any timed pass. Time them, or phone-cpu-10's deferral condition ('once the move frame's GPU time is measured') can never be met.
- OWNERSHIP GAPS. (a) sim-cost must add tile-word buffers to its stages' declare lines (sim.js:220-223) and create them in Sim.load(). build() binds a buffer the same way at every step, so ping-pong also needs build() changes. Its must_not_touch says 'sim.js declare lines (vegetation)', and load() belongs to window-move. Assign lines 220-223 and that buffer creation to sim-cost. (b) measure's marks around getCurrentTexture and submit sit at engine.js 454-463, which belong to sky's post/final lines. Its 'ran flags' need GpuTimer.onResult (timer.js, unowned) and main.js 231-234 (governor's range). (c) window-move's 'encode the fuel dispatch into the frame's encoder' needs sim.step (sim-cost) or engine.frame. Keep the separate submit, or name the hook. (d) FarLight.encode is edited by both measure (timestampWrites) and ground-fs-paint's optional ground-8 re-march. (e) terrain-mesh's optional afar-3 mip chain needs mips on the sim.js Field textures and a pass after GRANULAR. It owns neither, so it is infeasible as written.
- FRAGMENT-SHADER UNIFORMITY CONTRACT. ground-fs-exits adds an early return. After it, everything in fs is non-uniform control flow. Today all derivatives sit at painted.js 425-462 and 1013, and exits hoists those. But ground-fs-paint's 'snow-only ripple aa' (region 562-965) becomes a WGSL uniformity compile error after the merge if it uses fwidth, dpdx or an implicit textureSample. Write into ground-fs-paint: no new derivative ops in your region; reuse px/wpx/aa1/aa2 from the prologue.
- FAR-LIGHT ENCODING CONTRACT. ground-fs-paint changes the PACK encoding (margin byte decoded after the bilinear mix; clear() fills 0x80ff0000). At the same time, vegetation (groves) and folk (villages, merge-3) add new FAR_LIGHT_READ consumers, developed in parallel against HEAD. Require the decode to live inside farLightAt, so it keeps returning lit in x and y. Forbid any consumer from unpacking farL directly.
- VEGETATION/FOLK GROUND-ROW CONTRACT. vegetation's village mask takes up to 32 rects from engine.folk's ground rows. folk will cone-cull road pieces with seen(), split rows near/far, and refresh sleeping and road rows only after 25 m or 5 degrees of camera change. Grass would then pop on and off culled road pieces as the view turns. Have folk expose an unculled near-rect list built from layouts, and have vegetation read that, not the draw rows.
- SKY CANVAS CAP CHANGES WHAT EVERY RESOLUTION LEVEL MEANS. sky lowers MAX_CANVAS_PIXELS from 3.0e6 to 2.0e6 while RES_STEPS stays unchanged. Every level's picture shrinks by a third: the floor becomes 0.5 MP (about 1121x446) instead of today's 0.75 MP. The governor's resolution loss table, in the governor's region, would silently mean something else. Canvas-follows-picture alone already gives the to-screen saving (3.0 MP to 0.75 MP at the floor). Keep 3.0e6, or have the governor re-map the levels. Also: (a) resizing the history textures on a level change breaks engine.js's 'a frame creates no resources' rule and drops the timer attachments on _resolvePass; allocate once and use viewports. (b) The canvas-follow path is skipped in readback mode, which is the rig's default on the software GPU. Its acceptance must use &present=canvas.
- LEVELS-TEST IS TOO WEAK FOR THIS ROUND. levels-test.cjs runs only ?place=lab: plain TERRAIN look, no world, no groves or villages, readback present. It never compiles TERRAIN_PAINTED. It never exercises the new knobs (far detail u[67]=1/2, groves, far folk, the 4th cloud level) or sky's canvas resizing. Yet it is listed as acceptance for terrain-mesh, exits, paint, sky and governor. Extend it with a prairie pass that uses present=canvas. Separately: governor's knobs.js takes levels = CLOUD_STEPS.length but fixed loss arrays. Once sky adds level 3, loss[2] is undefined and the ranking goes NaN, so derive losses for every level.
- SIM-COST WAKE RULES ARE INCOMPLETE. WATER_DEPTH also changes D, V and ice from: brushes (wgsl/sim.js about 609 and 641), the portal pair moving water between its holes (about 622-626), rewind restoring L0 (about 658), and the window rim (about 666). GROUND's E/G writers include the black hole, bloom/grow, rewind, the lift and shocks (about 1176-1222), not only the listed heavy/light/shock. A dry or quiet tile under any of these would skip a pour, a rewind or a mark. The dry rule must wake tiles in every active brush, portal and time-bubble footprint. Add A/B cases: rewind over a drained pond, water through portals, the ice power, bloom, and the black hole. Size: about 10 cases x 2 runs x 3 schedules x 3 places at about 1 step/s is several hours of rig time. Split the package into (harness + water dry tiles) and (GROUND quiet runs + micro-skips).
- WINDOW-MOVE IMPLEMENTATION RISKS. (a) Allocate the back buffers for layers, soil, ground and cover (about 40 MB on a 1024^2 map) once and ping-pong them. Allocating per move leaves about 40 MB of garbage per move, which just moves the hitch into GC. (b) The sceptic's condition 'grep cached map.layers/soil/ground references (powers.setMap, folk, stream) before swapping' is not in the tasks. (c) makeRect reads the post-move map arrays, so strips built ahead must come from the completed back buffers. Order the tasks that way. (d) The GPU shift and the strip upload must land in the same frame. A 'strip upload' stage a frame later leaves the simulation and the picture reading stale edge cells, which are visible from the air. (e) 'Pictures identical to HEAD' only holds if the move lands on the same frame; compare after the move settles. phone-cpu-2's sceptic also said to add back buffers only if stream.move still dominates after the makeRect rewrite.
- PACKAGE SIZE. folk is 2-3 sessions of work: 23 findings and 15 tasks over 5 files, covering indexed geometry plus depth bias, new ground lighting, smoke, house agreement on wake, pens and herd fades, slowed time in the PEOPLE/BEASTS shaders, a poser rewrite with a bit-exact check, split fill, lazy layouts, plane culling and a knob. Split it into folk-gpu (wgsl/folk.js, gpu/folk.js) and folk-cpu (game/folk.js, villages.js, folkpose.js); only the one-line BEASTS row-21 change crosses over. ground-fs-paint is L, not M: 13 findings, including a far-light re-encoding and a snow-ripple redesign whose 'Soften the 3 m snow-patch edges' names no method. vegetation is a full L.
- COST WITHOUT A KNOB OR PROOF IT PAYS FOR ITSELF. (a) vegetation's PLANTS vertex test runs up to 32 rects on every plant vertex (up to 326 per palm). Do it once per instance on the CPU when rows change or at reload. (b) Grove cards now run landAt + farLightAt on every vertex of 16-23k cards. That is a folk-1-sized landAt load (about 80k calls), and the groves knob thins cards but still runs their vertex shader. Compute the ground once per card, or cheaply beyond the ~6 km where crags have faded, and require landAt counts in notes/vegetation.md. (c) Snow ripples blended from two directions double the ripple ALU on snow faces.
- GOVERNOR ACCEPTANCE AND DETAILS. bench-dry runs with ?nogov and a stubbed frame, so 'no cap lowering during the time-power segment' passes even if the code is wrong; only governor.test.mjs can check it. The 'first play frame page work under 10 ms' threshold in this container equals about 20-30 ms on the phone (phone-cpu's ratio is 2-3x). Use about 4 ms. 'Judge resolution on the picture pass' leaves out the to-screen pass (once the canvas follows) and the cloud passes (until sky's fixed budget lands), which resolution also changes, so it under-learns resolution's savings. 'Every village layout is built' in the warm-up contradicts folk's lazy 6-8 layouts per frame; restate it as 'the home village and the nearest layouts'.
- QUALITY FROM HIGH UP IS THIN FOR WHAT THE OWNER ASKED. The owner flies to about 1400 m and looks far. afar-3 (zipper canyon walls, quilted snowfields, ridge silhouettes crawling in flight) is only an infeasible 'optional'. afar-2's inside-cloud solid grey is deferred to the base-height question, but it happens at any base under the 1400 m ceiling: +300 m gives a prairie base of about 1160 m. sky-4 already edits the same marchStep near-thinning line (clouds.js:227). Add inside-cloud thinning and a views-sky 'a1000 not solid grey' check to the sky package.
