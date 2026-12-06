AUDIT integration of ccr-b27f577a-uc4k9k-preview-r3 at d8a0992 (build 386; e0e2d88 plus the round-3 auditor prompts)

Overall: the nine round-2 packages fit together cleanly where they meet in code. I checked every shared seam by reading it and running it, and found no broken interface. The checks:
- uniform slots: Frame (432 floats; u[416] farShape set by the far knob, read in the shader), Sim (rest2 at SIM_REST+4, SIM_FLOATS +4), cloud RU (56) and post UBO;
- per-stage binding limits (a probe that counts every pipeline layout from page start): terrain fs 16/16 sampled textures as before; sand and snow 5/10 storage buffers and 4/4 storage textures; flowers vertex buffer slot 2 is bound at the only draw site;
- timer slots ('pass: flowers air' = index 24 = nS+6, marked ran, in the 'other' group);
- tests: no-compile (PASS, 28 steps, 0 creations); place-change (ok, 0 leaked over 4 changes; ?selftest catches the old leak); unit tests; move-harness --check; three bench-dry rehearsals and the costs rehearsal; village-grass.js on the merged tree; reset-storm.js.
The defects are where packages interact in behaviour, not in interfaces, plus process and documentation gaps:
(1) Grass and flower instances that village-grass now culls are still drawn, so the dead share of the flowers' vertex work near a village rises to 75-91 %. That is well past the 50 % bar air-flowers set for compaction, so compaction should come back into round 3.
(2) sand-rest went into the preview as a commit marked "work in progress, not yet verified". It has no notes file, no review, and its acceptance test does not fit a 45-minute run. I re-ran 8 of its scenarios and they are bit-identical; the other 14 are unknown.
(3) snow-valley moved the snow home village into the pine forest. Paths and yards don't clear trees, so pines stand on the village's road and square.
(4) A few documents and tests now say untrue things. No GPU memory or object leaks, no compiles in play, no layout overflows.

## integration-1 [perf] Village-grass culls grass and small flowers as scale 0, but the draw still runs every instance: 75-91 % of the flowers' vertex work near a village is dead (air-flowers' compaction bar was 50 %)
- severity: medium; effort: M
- files: src/gpu/wgsl/sim.js flowersNear / GRASS_NEAR (village-grass: culled clump written as scale 0); src/gpu/flowers.js draw() 564-585 (fixed instance count per tile), FLOWER_DRAW vs line 192 (dead instance: early return, but every mesh vertex of it still runs); encodeAir 538 (already visits every instance and knows live/dead)
- evidence: flowers-live.js on the merged tree, with folk on and the village rows active. The variant is $S/probe/flowers-live-yard.js: the views of tools/tests/flowers-live.js plus two at village-grass's yard (1681, 1599). 1204x540.
  | view | village rows | instances | live | dead vertex inv. | live vertex inv. | dead share |
  | yard, yaw 0 | 21 | 43,520 | 12,582 | 640,467 | 215,853 | 74.8 % |
  | yard, yaw 270 | 20 | 38,912 | 4,570 | 631,554 | 62,718 | 91.0 % |
  | start (6 rows near) | 6 | 38,400 | 25,697 | 281,223 | 452,217 | 38.3 % |
  In the yard, the near small-flower tiles are wholly dead (768 instances x 180 indices = 138k invocations; 0 live). Grass near is 479 of 512 dead and grass far 12-16k of 20-21k dead. Before village-grass merged, air-flowers measured grass "nearly all live (95-100 %)" and the overall dead share at 21-38 %. That was under its 50 % bar, so "Stretch (compaction) not done".
- fix: compact in the pass that already looks at every instance. FLOWER_AIR (encodeAir) reads each instance's scale and kind anyway. It could atomically append live instance indices per (set, mesh detail, kind) to an index buffer and write drawIndexedIndirect args. The draw then reads the instance through that index (one more storage read per vertex). No compile at run time; the knob that owns it is plants (fewer tiles). A cheaper first step for the wholly dead near/mid tiles: the CPU knows the village rows it uploaded (Sim._vr) and the tiles' squares, so it can skip a tile whose square lies wholly inside a bare row. This was the round-2 deferred gpu-5(b); village-grass makes it pay.
- gain: from 0.63-0.64 M down to roughly 0.05 M dead vertex invocations a frame when standing in a village. Dead invocations exit after their 64 B instance fetch, but on Adreno each runs in both the binning and the render pass. My order-of-magnitude estimate is 0.1-0.3 ms at full clock in a village. I got there from the flower leg's ~4.7 ms of pixel-independent cost at ~0.8 M index-verts in build 222, scaled down for the early return. It needs the Costs 'flowers' part measured at a village to confirm.
- phone cost / risk: one atomic per live instance in the air pass, plus indirect draws. Instance order changes overdraw slightly. Keep it exact: an A/B against the current draw must be pixel-identical.

## integration-2 [robustness] sand-rest is in the preview as an unverified work-in-progress commit with no notes, no review and an acceptance test too long to run
- severity: medium; effort: S (process) to M (finish the package)
- files: merge 2deac73 of bdab2c7 ("sand-rest: EMPTY sand-and-snow tiles rest bit for bit (work in progress, not yet verified)"). It touches src/gpu/sim.js (wakeRuns, sandRest words, sandRead, SIM_REST2), src/gpu/wgsl/sim.js (GRANULAR skip; ground state's tile word now carries bits 2/4/8), main.js (census line), tools/tests/rest-ab.js and gran-census.js. There is no notes/sand-rest.md; the HANDOVER table lists no reviewer; origin/ccr-b27f577a-uc4k9k-sand-rest is still at bdab2c7.
- evidence:
  - rest-ab.js with all scenarios (?place=prairie&nogov&nofolk&sched=2, 602x270) did not finish in 2700 s. Each scenario takes 2 x 60-140 s on the software GPU. It printed nothing: "TEST THREW: Target page ... closed" after 20 of 44 half-runs.
  - A subset, &ab=dry,shift,liftDrop,diagWind,shed,gravRelease,burn,rain, in 2172 s: allSame true, every scenario "same". Skips: dry 33,621 tile-runs in 10 runs, liftDrop 67,242 in 26, shed 0, gravRelease 0, rain 4,803. Census: sandEmpty 6,086 of 16,384 tiles; mean skipped share 21 %; sandFull 14 of 37 runs.
  - Not run on the merged tree: water, pond, ice, fireSnow, rewind, slow, portal, lift, crush, weightless, rim, off, sched. The full run had stepped through the first 10 of them, but its results were lost at the timeout.
  - I checked the seams: water depth reads the ground word with & 1u only (wgsl/sim.js 631, 661), so the new bits 2/4/8 don't change the water's rest. wOut is masked & 3u for the water. Words and sandRead are swept by Sim.destroy (place-change: 0 leaked). Window moves, restores, schedule changes and reset all reach wake(), which now includes 'sand and snow'.
- fix: before round 3 builds on it, finish the package as its brief asks: notes/sand-rest.md, a reviewer, and rest-ab over every scenario on desert, snow and prairie (split into two or three &ab= runs of ~20 min each, and say so in rest-ab's header). Until then, treat it as unreviewed physics code.
- gain: the census says EMPTY tiles are 37 % of the prairie's 16,384 and 21 % are skipped on average. The saving in the sand and snow stage should be read from the phone's 'sim: sand and snow' slot.
- phone cost / risk: if any scenario differs, a tile skipped while something reached it freezes a value (sand or snow that does not arrive or move), on the very places that are mostly empty (prairie).

## integration-3 [quality] snow-valley put the snow home village in the pines: trees stand on its road and in its square (paths and yards never clear trees)
- severity: low-medium (seen at the snow start); effort: S-M
- files: src/world/places/snow-home.js (snow-valley: home village moved (1298,1931) -> (1696,1277)); src/game/villages.js houseFits/checkLayout 346-372 (houses refuse canopy > 0.45; fields and paths check only water, rock and giants; nothing removes map.plants under a layout)
- evidence: villages-view.js ?place=snow&nogov&views=ground,home60 on the merged tree. home60 ($S/vv-snow-home60.png, crop $S/vv-snow-home60-crop.png, 3x): the village (2 houses, a fenced paddock with sheep, a straight road) sits in a dense pine stand. A dozen pines grow on the road where it crosses the forest and in the trodden square round the two houses. The paddock itself is clear. Counts: 45 ground rows, 3 near fields on the fine grid, 18 path pieces, 13 shadows, 0 pipelines made. villages-look's whole fields and village-grass's cleared yards make the trees on them stand out more than before.
- fix: either (a) clear trees under a woken village's yards, paths and fields: drop plant instances whose foot lies in a row, in the same pass that reads engine.folk.ground for the grass, or once when the village wakes. Or (b) add the canopy test the houses use to paths and fields in checkLayout, so a layout avoids woods, and pick a snow start village spot out of the trees. (a) matches what the grass now does.
- gain: the snow start's village reads as a clearing, not a camp in a forest.
- phone cost / risk: (a) is a CPU pass over the near plant chunks when villages wake (not per frame). (b) can push villages out of forested places entirely.

## integration-4 [quality, docs] notes and NOTES.md statements the merges made untrue
- severity: low; effort: S
- evidence:
  - notes/air-flowers.md:112 "Lab pictures (lab-flowers, lab-giants, lab-grass; ...): LAB_RESULTS": a template placeholder never filled. The lab pictures it claims were compared are not reported.
  - NOTES.md "Decisions and why" (current-state text, not round history): "30/22/15 steps along each ray (the governor's clouds knob)". Now 30/22/15/10, 4 levels (gov-knobs).
  - Same section: "Four render passes and one compute pass per frame". Now there is also the 'flowers air' compute pass on every frame with flowers or grass, 'far light' on some frames, and two stamped empty compute passes per encoder on a window move (lifecycle).
  - NOTES.md 1463 and 2149 describe farWater, which far-flight removed (replaced by landAtW(..).y).
  - NOTES.md 3276 "?clouds=N forces the clouds knob (0-2)". Now 0-3.
  - notes/sand-rest.md does not exist (see integration-2).
  - tools/tests/bench-costs.test.mjs:73 lists slot names without 'pass: far light' and 'pass: flowers air'. Harmless, but the test no longer mirrors the engine's list.
- fix: fill or delete the placeholder; correct the three NOTES lines when notes/*.md are folded in.

## integration-5 [robustness, tests] tests that no longer test what they say after the merges
- severity: low; effort: S
- evidence:
  - tools/tests/vs-count.mjs compares this checkout against --from origin/ccr-b27f577a-uc4k9k by default. Today it prints far-flight's change (band -4 tWorld -4 tD, far -4 tWorld). Once far-flight is on dev it prints 0 change forever, and nothing pins the counts (no expected numbers, no failure).
  - tools/tests/rest-ab.js: see integration-2. With every scenario it exceeds a 45-minute timeout at 602x270 and prints nothing. Its header gives no subset advice.
  - tools/tests/place-change.js reports ok:false when run without govmem=1 even with 0 leaks: the memory check is folded into the same ok. Its header example does say govmem=1, but the lifecycle notes and HANDOVER say just "run place-change.js". With ?place=prairie&govmem=1 it is ok:true. I ran it both ways.
- fix: give vs-count fixed expected counts (near 0/20/4, band 20/20/4, far 20/0/0) and fail on a rise. Split rest-ab's default into groups, or print each scenario's verdict as it finishes. Name govmem=1 wherever place-change.js is listed as a regression step.

## integration-6 [robustness] the flowers-air timer slot can be marked as run on a frame with no air pass
- severity: low; effort: S
- files: src/gpu/engine.js:453 (timer.compute(this._tAir) is evaluated as an argument, which sets ran[24] = 1, before encodeAir decides); src/gpu/flowers.js:551 (if (!any) return; when every set with tiles is hidden by show)
- evidence: by reading. It happens in the Costs run: with parts.flowers = false, a view with small or giant flower tiles and no grass tiles reaches encodeAir with any = false. The slot is then resolved unwritten: Dawn resolves unavailable queries to 0, so it reads 0 ms but counts as a run (bench counts runs from ranDone). Not seen in the prairie legs (grass is always in view there), so the effect today is nil.
- fix: pass the timer to encodeAir and call timer.compute only just before beginComputePass (as farLight.encode does with its slot).
- gain: correct run counts in the Costs report; no frame-time change.

## integration-7 [quality] dead code left by the merges
- severity: low; effort: S
- evidence: eslint no-unused-vars over src:
  - src/gpu/folk.js:917 ox (villages-look, b69e50f);
  - src/gpu/sim.js:10 FLORA_CELL import and 96 REST_STAGES (unused; REST_STAGES predates round 2 but its list now misses nothing new);
  - src/gpu/farlight.js:22 bindGroup import;
  - src/world/places/snow-home.js:7 noise2 import.
  - WorldStream.warm (src/world/stream.js:51) and Sim.warmMove are shipped in the game bundle but called only by tools/tests/move-harness.mjs (lifecycle took them out of the load path, by decision).
- fix: drop the unused names. Optionally move warm/warmMove behind a harness-only import.

## Checked and fine (one line each, so the planner need not re-check)
- Frame UBO layout: struct sums to 432 floats; world at 380, sky 384-415, worldx 416 (far knob level 3 -> engine.farShape 0 -> u[416] 0, back to 1 at level 0: probe on the merged tree).
- Sim UBO: rest2 at SIM_REST+4 matches the struct order; SIM_FLOATS +4; y, z, w zeroed each step.
- Binding limits (probe of every pipeline layout): terrain fs 16/16 textures (unchanged); sand and snow 12 textures, 5 storage buffers, 4/4 storage textures (at WebGPU's minimum: the next addition to this stage must be a buffer, not a storage texture); ground state 14 textures and 4/4 storage textures; flowers vs 3 vertex buffers; flowers air compute 3 storage buffers; folk shadows vs 3 textures.
- Flowers vertex slot 2: flowers.draw is the only draw of that pipeline and binds slot 2 for every set.
- Timer: 'pass: flowers air' at index 24 = nS+6, ran on the prairie start (software timer 8.7 ms, meaningless as phone time). The governor sums busy over all slots, so the air pass is in work. bench groups it under 'other'.
- Governor reach: flowers air shrinks with the plants knob (tiles 55/17/82 -> 15/9/25 at plants 3); village rows 6 -> 0 at plants 3 (by design: grass grows through villages again at the floor); far 3 farShape; clouds 3 CLOUD_STEPS[3] = 10; sharpen is gated on resolution 5-6; folk shadows cost no knob but are small (108 verts x 13-31 casters).
- no-compile.js on the merged tree: PASS, 0 creations at all 28 steps (1038 s).
- place-change.js govmem=1: ok, 0 leaked over prairie > desert > test > snow > prairie; GPU 318.6 MB (prairie, snow) and 254.5 MB (test). ?selftest: ok (6 objects caught). One window move makes only 'plants places' (0.35 MB).
- village-grass.js on the merged tree (after villages-look): every view onCore 0 and culledOffRow 0; uploads while still 0; 0 pipelines and modules; counts as in its notes.
- Unit tests (flight, powers, governor, lod, makerect, bench-costs) pass. move-harness --check: byte-identical, 12/12 move copy timings.
- bench-dry check (prairie, snow, desert): errors none. bench-dry costs: ok (12/12 parts, sweep).
- reset-storm.js: ok (storm 0.988 -> 0 at Reset).
- Pacer across a place change: play() sets playing=false without pacer.stop(); start() is guarded, so there is no second loop.
- Long sessions: new counters (sandLooks, villageRowsWrites, moveCopySeq, longRefs window) are bounded or doubles. Nothing new grows without bound.
- villages-view ground picture on snow shows a dark rectangle with nothing casting it: it is the player's shadow (painted.js 1029), drawn while the test hides the figure (parts.figure = false). A test artefact, not a defect.

Pictures and logs: $S = /tmp/claude-0/s/456699201691/scratchpad (vv-snow-home60.png, vv-snow-home60-crop.png, fly.log, restab2.log, nocompile.log, pc2.log, pcself.log, vg.log, probe/limits-prairie.txt, probe/flowers-live-yard.js, probe/limits.cjs). Full report file: $S/AUDIT-integration.md (in the auditor's container).
