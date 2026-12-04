# water-look (physics ports after round 5)

Branch ccr-b27f577a-uc4k9k-water-look, from the development branch at 78de92f (build 509). Plan:
tools/workflows/r5-prompts/water-look.txt.

## Port 1. Moving water: ripples that do not breathe or loop, foam that does not turn to static

Built as written in the plan (painted.js, inside `if (depth > 0.002) {`):
- (a) the ripples' two copies: centred offsets, a fresh start in the noise each turn (jA, jB), copy B reads the
  channels the other way round, the mix normalised (nrmW).
- (b) the foam's flecks: two dedicated reads (3.1 m tile, 0.6 x flow), taking turns as the ripples do.
- (c) the seethe read behind `if (S.y > 92.0)`: bit-identical output.

Test: tools/tests/water-time.js (new). The clock is held by redefining engine.time (and engine.shown, for after
wide-mist-time) and world.time as constant getters, and every simulation stage is switched off while pictures are
taken, so two pictures differ only by the water's clock. The water's pixels are found as those that change when only
the clock moves. Part (c) compares t = 6 and t = 600 (both at phase 0 of the 3 s turn, so the ripples' state is
alike) instead of the plan's 5 and 600.

### water-time.js results (software GPU, prairie, old build 509 against new)
The first two versions of the test measured nothing useful and were redone (whole-area SD is the sky's broad
reflection; the sun's far sparkle flips cell by cell with the clock; the wind's travel and the clouds' drift go on by
the frame, not by engine.time, so they are put back before each picture; the first slope found was a 20 m/s torrent).
Final form: the eye 4 m over the pond's deepest cell (and 8 m over the fast water) looking down, the plants, grass,
figure and particles left out, the fine detail measured as the mean |4-neighbour Laplacian| of luminance.

| part | old (509) | new | pass |
|---|---|---|---|
| (a) pulse, mid / ends | 0.971 | 0.996 | both pass (>= 0.92) |
| (b) loop, 3 s diff / half-turn diff | 2.02 / 8.44 (fails) | 5.49 / 7.83 | new passes |
| (c) foam, fine detail at 600 s / at 6 s | 40.5 / 38.5 | 8.2 / 9.6 | new passes |
| (c) foam, change per frame 600 s / 6 s | 22.4 / 21.2 | 19.5 / 21.3 | |

- (a) The breathing the plan predicts (0.71 of the strength at mid-blend) is in the ripples' normals; in the picture
  it hardly shows (old 0.971), because the luminance is a nonlinear mix of the sky's reflection, the bed and the
  Fresnel term, and from 4 m up most of the detail is the bed and the sky. The part stays as a check that nothing
  pulses; it does not tell old from new here. The normalisation's effect on the normals is exact arithmetic: two
  unrelated copies of unit SD mixed half and half have SD 0.707, and nrmW = 1/sqrt(wA^2 + (1-wA)^2) = 1.414 there.
- (c) In water at 2.5-11 m/s the old build's foam is static already at t = 6 (the squeeze grows as flow
  gradient x t, and the poured stream is strongly sheared): its fine detail is 4-5x the new build's at both times.
  Picture: notes/water-look/p1-foam-600s-old-left-new-right.jpg (old: fine dust; new: flecks).

### Other port 1 checks
- no-compile.js (prairie): PASS, 0 creations at every level.
- ground-gates.js against the old source (?ab=/src0, and the old source's own counts with gatesrc=/src0): texture
  reads per ground pixel on the window path 19.96 before and after in all three views; the dry ground view is 100 %
  identical inside the window and beyond; at 300 m and 1000 m only water pixels differ (window 99.7 %, beyond 98-99 %
  identical: the far world's lakes run the same branch). The seethe guard takes the boiling read off non-boiling
  water: the "all" averages drop by 0.07-0.08 reads (23.67 -> 23.60 at 300 m, 32.10 -> 32.02 at 1000 m).
- views-water.js (prairie pond, pondwest, lakesun, creek300), old against new: the same look; pixels differing by
  more than 8 of 255: 1.1 %, 8.1 % (pondwest: the glitter path toward the sun), 2.3 %, 2.1 %, all on water.
- rest-ab.js and water.js were not run for this port: the change is in the picture's shader only (painted.js), which
  the simulation never runs, so they cannot change.
- Timing (tools/tests/water-cost.js, 'pass: picture' on the software GPU's timer, 602 x 270, plants, grass, figure,
  folk and particles off, simulation stages off; old, new, old, new run one after the other; median ms of 40
  frames): pond 460 / 485 / 463 / 475, dry start view 465 / 491 / 448 / 433. The same shader varies by 5-10 % from
  run to run here, so this says only: no change beyond that noise. The phone's Quick check (picture pass at a lake
  view and in a dry view) is the real measure; expected: no change.
- Counts: texture reads per water pixel 12 before, 12 after when not boiling (13 when boiling); about +30 ALU on
  water pixels; no new uniform, binding, texture, pipeline or JS.

What the coordinator should check at the merge: painted.js's water block only (inside `if (depth > 0.002) {`), no
overlap with bloom (743-905). Once wide-mist-time lands F.cam.w is engine.shown: water-time.js already sets both.

## Port 4. Caustics: light on the bed of sunny shallows

Built as written in the plan (painted.js): STEP 1, two more fine-window reads over water (waveLap); STEP 2, the
caustic factor on the bed between `let shoal` and `var wc`, and `var wc = bed * ...`. Gains as given (noise 8,
fine window 1.5): on the prairie pond in its breeze the net reads as light on the bed and the mean is kept, so they
were not changed.

Test: tools/tests/caustics.js (new) takes still pictures (clock held, drift put back, stages off) that are compared
afterwards. Standing knee-deep (0.6 m) in the prairie pond, sun behind the eye, 3 s of simulation:
- over the bottom of the picture (the bed near the player, 900 x 210 px): mean luminance 99.99 -> 99.86 (-0.1 %),
  SD 11.9 -> 17.1 (+43 %). Picture: notes/water-look/p4-knee-deep-old-top-new-bottom.jpg.
- Two separate browser runs do not draw identical pictures at 300 m or under the clouds (the clouds, their history
  pass and shadows differ run to run), so the "pixel-identical" checks were made in one page with ground-gates.js's
  A/B (?ab=/src1, the port-1 source, against this one), which draws both shaders over the same inputs.
- The rain-flicker check waits for wide-water-ice (the Water's rain).
- ground-gates.js in one page, this source against port 1's (?ab=/src1): prairie and desert, ground view, 300 m and
  1000 m: 100 % identical inside the window, at the edge and beyond; reads on the window path unchanged (19.96
  prairie, 20.8-22.6 desert). So nothing new appears from 300 m or 1000 m, nor on dry ground.
- Under a cloud's full shadow (lit 0.25) and in the player's own shadow (lit <= 0.15) the light gate
  smoothstep(0.3, 0.9, lit) is exactly 0, so cK = 0, the branch is skipped and bed = col: identical by construction.
- no-compile.js (prairie): PASS, 0 creations.
- Timing (water-cost.js, as for port 1; port 1 build against port 4, alternating): pond 384 / 375 / 374 / 377 ms,
  dry 367 / 365 / 367 / 363 ms: no change beyond noise. The plan expects about 0.04 ms on the phone at a pond.
- Counts: +2 fine-window reads per water pixel inside the fine window, +2 noise reads where the caustics show within
  about 3-6 m of the eye (pxK > 0), all inside branches that dry ground and far water skip. No new binding.
- Left: the rain flicker check and re-tuning after port 3 (the Water's rain needs wide-water-ice).

## Port 2. Puddles in the ground's small dips

Built as written in the plan (painted.js): the weight wAmt worked out once at the start of the water branch, and the
veil line `col = mix(col, wc, wAmt * (1.0 - ice));`. Written before storm and wide-water-ice landed (their code is
not needed, only their tests): the storm ship gate is still to run.
- ground-gates.js in one page against port 4's source (?ab=/src4): prairie and desert, ground view, 300 m and
  1000 m: 100 % identical (window, edge and beyond); reads on the window path unchanged.
- Timing (water-cost.js, port 4 build against port 2, alternating): pond 429 / 408 / 412 / 407 ms, dry 428 / 395 /
  422 / 382 ms. No rise in the dry view (if anything lower: the software GPU's compiler, not a real saving to count on).

## Port 3. Rain rings on ponds: drops that do not press the pond down

**Changed from the plan's recipe.** The recipe `vel -= (drop - pDrop) * 0.5` is zero-mean only if the hash passes
the threshold exactly pDrop of the time. fine-rain.js showed it does not: with it the pond went to the *other* stop
(+0.2499 m, 99.7 % of cells, against the old -0.2498 m, 99.6 %). A float32 emulation of hashf over the pond's cells
gives P(h > 0.95) = 0.048-0.049 instead of 0.05 (a GPU's sin may be further off), and a pond's mean level has almost
no restoring force (the slowest mode of a 50 m pond pinned at its rim: omega^2 about 0.015 /s^2), so a 3 % bias
integrates onto a stop within seconds. Built instead: each drop pushes its cell down by 0.5 and lifts its four
neighbours by 0.125 each, gathered per cell as `vel -= (drop - 0.25 * around) * 0.5` with four more hashes of the
neighbours' positions (no loads). That sums to zero cell by cell whatever the hash's rate, and a drop makes a crater
with a raised ring. Cap 0.05 and kick 0.5 as the plan's start values. With no rain (pDrop = 0) the branch is skipped:
identical to before.
- tools/tests/fine-rain.js (new): rain 1e-4 m/s, 600 steps, only the fine window running: mean ripple height 0.0000 m,
  0 % on the stops, PASS (before: -0.2498 m, 99.6 %). At the storm's 7e-4: the same (both are over the cap).
  Median ripple curvature 0.72 /m (the plan's churn warning: 1.3 /m and 3.4 /m with the old cap and kick).
- Pictures (notes/water-look/p3-pond-rain-old7e-4-new2e-6-new7e-4.jpg, top to bottom): old build in 7e-4 rain, the
  pond pressed flat; new in light rain 2e-6 and in 7e-4: the wind's crests stay and the drops add a fine texture, no
  boiling. Still to judge under the Storm and the Water's wide rain once those packages land.
- Cost: FINE gains four hashes (a sin each) per open-water cell in rain only; no new loads. FINE was 0.09 ms on the
  phone.

## Where I stopped (paused 2026-12-04 ~13:20 UTC: the owner cut cloud sessions to two)

The development branch is merged (3bcc89e, with storm, wide-water-ice, folk-weather, storm-snow), build 569. Unit
tests pass; the three rehearsals (prairie, snow, desert) ended "errors: none" on the head before that merge (e9fc7c3).

- Port 1 (moving water): done and tested (water-time.js, ground-gates A/B, views-water, no-compile, timing).
- Port 4 (caustics): done and tested, except two things: (1) the rain-flicker check under the Water's sunlit wide
  rain (now possible: wide-water-ice is merged), and (2) the retune after port 3. Next step: run
  tools/tests/caustics.js with the Water's wide rain cast (or the Storm) and compare 'knee' and 'knee2'; skyMap.x is
  K.x, which after wide-water-ice includes the Water's rain, so the fine-window part should fade. If it flickers,
  check that fade first; then the noise part (it does not fade in rain).
- Port 3 (rain on ponds): built and tested with world.rain (fine-rain.js passes: mean 0.000 m, 0 % on stops at 1e-4
  and 7e-4). Changed from the recipe (drops balanced by their four neighbours; reasons above). Next step: pictures of
  the prairie pond under the real Storm (tools/tests/storm.js at the pond) and under the Water's wide rain, before
  (build 509 / port 2) and after; lower the kick (0.5) or cap (0.05) if heavy rain looks like boiling.
- Port 2 (puddles): code built and checked (dry views, 300 m and 1000 m pixel-identical; no dry-view rise). The
  ship gate is NOT run: tools/tests/puddle-gate.js (new) was running when paused and was stopped without a result
  (a 300 m Storm over the desert start, 12 simulated minutes with only the water's stages). Next step: run
  `node tools/phys.cjs tools/tests/puddle-gate.js --url "?place=desert&nogov&nofolk" --out shots/pg.png --w 1204 --h 540`
  (timeout ~2 h; untried: check it reaches its first sample, e.g. with ?after=60&shots=0 first). Ship port 2 only
  if bandPct (share of cells within 60 m at 3-22 mm) is well above 0 for tens of seconds; otherwise revert the two
  painted.js hunks of port 2 (the `microH ... wAmt` block and the veil line) and report it.
- rest-ab.js (prairie, sched=2) was also stopped without a result after a long run; port 3 changes FINE, which does
  not rest, so it should stay identical. Rerun it on the final head.
- Port 5 (lasting foam): not started; waits for bloom.
- Not done: the adversarial review of my own diff; the NOTES.md paragraph "Ideas from other projects (water-look)"
  (text is in the plan, water-look.txt, "Licence notices for NOTES.md"); the final merge, rehearsals and report.

## Where I stopped, second time (2026-12-04 ~22:40 UTC: the owner's new priority, air-aim)

Dev a515dad is merged (5ee0b7e). Since then:
- Port 2's ship gate: still NOT decided. `puddle-gate.js ?after=60&shots=0` (desert, 300 m Storm) ran about 2.5 h on
  the software GPU without reaching its first sample, and was stopped. The test steps the simulation 30 times a
  simulated second with h.run(1); here that is far too slow for 2 simulated minutes. To decide port 2, either run it
  on a faster machine, or make the gate cheaper (sample at 10 s and 30 s only, or rain the area with world.rain
  directly instead of the Storm's clouds). Until then port 2 is unproven: if it must ship now, revert its two
  painted.js hunks (the `microH ... wAmt` block and the veil line).
- Port 3 pictures under the real Storm and the Water's wide rain (storm.js `at=1480,1838,3.14 ahead=25 up=0.14
  after=300` and wide-water-ice.js `power=water views=held300 at=... after=300`), the head with port 3 reverted (served
  on another port) against the head: notes/water-look/p3-pond-storm-water-before-after.jpg (top: the Storm, before |
  after; bottom: the Water's rain, before | after). No boiling and no difference to see, but from the bank the grass
  hides most of the pond: a lower or nearer view (the pond60 view, or standing in it) is still wanted to judge it.
  storm.js has a new `at=x,z,yaw` option for this.
- Port 4's rain-flicker check: not run.
- Port 5 (lasting foam): not started (planned at about 5 h; the coordinator asked for it only if quick).
- NOTES.md: the "Ideas from other projects (water-look)" paragraph is in (ea300b4).
- Not run on this head: no-compile, the three rehearsals, rest-ab.
