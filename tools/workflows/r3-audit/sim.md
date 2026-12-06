AUDIT sim of ccr-b27f577a-uc4k9k-preview-r3 at d8a0992 (build 386: e0e2d88 plus the round-3 prompts)

Overall picture. Most of the simulation's every-cell work now sits in three places:
- sand and snow: still every cell on snow, and on about 70 % of prairie tiles;
- ground state: every cell, every run, in every place (only its marks rest);
- wind, light and flowers, every frame (light is the governor's clock, so it stays as it is).
sand-rest was merged here as a commit its own session calls "work in progress, not yet verified". I tested it: it is bit-exact in the 8 prairie scenarios I ran (the 4 new ones included). It skips 21-29 % of prairie tiles in dry weather, but only 1.5 % on snow.
The biggest exact cut left is a calm class for snow. In calm weather 89 % of snow tiles are bit-static in sand and snow. 84 % pass every exactness condition except the wind check, and 32-36 % pass a safe wind check too.
The ground state's own outputs are bit-static on 93.6 % of snow tiles but only 0.1 % of prairie tiles (temperature changes every run there). An exact skip there is not possible by construction.
The governor settles and does not swing back and forth. In 30-minute sessions with the real Governor it makes 0 changes in the last minute, and the clock reads 0.98-1.00 of true.
But in the project's own simulated phone, about a quarter of its trials of steps worth 0.15-0.35 ms are judged "saved nothing". The main cause: when the phone changes clock speed during a trial, the governor's clock reading takes 16 readings to catch up. The cheap look knobs then sink in the order, and simulation level 2 (turns of 4) becomes the normal state, as the phone showed (91 %).
- sim-3 (the flip) still waits for the phone's own 'move copies' figure.
- sim-4 (slicing the prepare frame) should now be done: that frame is the largest page-work job of a move.
- sim-5 (a 4th level) should stay deferred.

Phone figures used: tools/workflows/phone-222.txt (ms per frame at full clock, level 2, prairie) and the round-2 notes.
Container figures come from node (the real Governor and knobs.js, move-harness) or SwiftShader Chrome (tools/phys.cjs).
Scratch scripts are in /tmp/claude-0/s/841400242859/scratchpad/ (in my container):
- t/snow-calm.js
- t/rest-ab-log.js (rest-ab printing each scenario as it finishes)
- t/stage-times.js
- gov/long.mjs, gov/misjudge.mjs, gov/run.mjs, gov/govD.js, gov/govE.js
No pictures: nothing in this lens changes the look. Each finding is backed by counts and test output instead.

## sim-1 [robustness] sand-rest is in the preview as an unverified commit; my checks pass, but its gates and notes are missing
- severity: medium (process); effort: S
- files: src/gpu/wgsl/sim.js GRANULAR main/sandQuiet (about 835-913), granCell's end (bit 4), groundCell's return (bits 2/4/8); src/gpu/sim.js writeUniforms (sandCalm, SIM_REST2), step (wakeRuns), census read-back; branch tip 5c28b36 (bdab2c7 "work in progress, not yet verified" plus a census-parameter commit). There is no notes/sand-rest.md, and none of the plan's numbers (census, overhead count, still-ab, the rest-ab matrix) are written down.
- evidence:
  - rest-ab on this tree, prairie, sched=2, &nofolk, 400x200, run as two halves with each scenario printed as it finished. Every field, both copies, bit-identical. Sand tiles skipped per scenario:
    - dry: 33621 in 10 runs (20.5 % of 16384 a run)
    - diagWind: 9606 in 10 runs
    - liftDrop: 67242 in 26 runs
    - lift: 9606 in 10 runs
    - gravRelease: 0 in 8 runs
    - shed: 0 in 10 runs
    - burn: 33621 in 10 runs
    - crush: 4803 in 9 runs
    allSame true in both halves.
  - Census after the dry scenario plus 60 steps: sandSkipped 4783, sandEmpty 6086 of 16384, i.e. 29.2 % skipped and 37 % EMPTY. A second run (after 80 steps) gave 4730 skipped. So prairie meets the plan's 25-29 %.
  - Snow (gran-census, 300 steps at sched 2, storm from step 120 to 180): skipped 1.5-1.6 % before the storm, 0 % during it and up to 120 steps after it.
  - I read the skip end to end against every term of granCell:
    - neighbour cells and the upwind M sample: the 8-neighbour words, plus a step limit of < 7 cells;
    - torn crowns: crown bit and footprint wind < 7.9, or shed;
    - snowfall: cold bit, plus rain or K in the footprint;
    - loft under negative gravity: gravity >= 0 at every footprint texel;
    - fire: ground bit 2; water and ice: the water word;
    - powers: sandCalm, i.e. time, strike, lift, portal, streams, whirls, fog, heavy, gravOn and shed; bloom through rest.z;
    - G: rest.z; the foot's kick and slide trigger only scale material that is not there;
    - window moves and schedule changes: wake().
    I found no gap. Overhead on snow, where almost nothing rests: lanes 0-15 each load the tile's own word and stop (16 loads of one address a workgroup), against about 40 texture loads per cell times 64 cells. That is negligible, so no gate is needed.
- fix: before the final merge, have the sand-rest session finish what its plan asks: notes/sand-rest.md, the rest-ab matrix on desert, snow and test, still-ab, and the bit-static census on snow (my numbers in sim-2 can stand in for that census). The code itself needs no change from me.
- gain: as planned, about 0.36 ms a frame at full clock on prairie at level 2 (29 % x 0.9 x 1.40 ms, the phone's per-frame sand-and-snow cost in build 222), about 0.7 at level 1. Desert is likely similar (plan census 29 %); snow gets about 0.02.
- phone cost / risk: low. The risk is process: an unverified commit has become part of what round 3 is planned on.

## sim-2 [perf] Snow: a calm class for sand and snow (bit-exact), sized at 32-36 % of tiles now and up to about 84 % with a per-tile wind factor
- severity: high (on snow, the place with no sand rest); effort: M (tier 1), M-L (tier 2)
- files: src/gpu/wgsl/sim.js GRANULAR (main, sandQuiet, granCell's end), groundCell's return; src/gpu/sim.js writeUniforms (rest2.y spare lane), Words 'tiles: sand rest' (spare bits)
- evidence:
  - Bit-static census in the snow world (gran-census, sched 2, wind 4.7 m/s, gust 0.35; "bit-static" = L, A, M and H the same bit for bit in both copies, i.e. the last two runs stored nothing new). Share of tiles bit-static / bit-static with something lying:
    - 60 and 120 steps after load: 97.0 % and 96.7 % / 89.1 % and 88.9 %
    - during the storm (9 m/s, rain 0.004): 2.2 % / 0 %
    - 60 steps after the storm: 58.2 % / 56.0 %
    - 120 steps after the storm: 54.7 % / 52.7 %
  - Which bit-static tiles also pass each condition an exact skip needs (my snow-calm.js, same world). Conditions applied in order; share of all 16384 tiles at steps 60 / 120 / 180:
    - static with material: 89.1 / 88.9 / 88.5
    - + all 8 neighbours static: 85.5 / 84.7 / 84.2
    - + A and M exactly 0 in tile and halo: 85.5 / 84.7 / 84.2
    - + gravity exactly 1 with no side pull over the footprint: 85.5 / 84.7 / 84.2
    - + water dry, no fire: 84.7 / 83.9 / 83.3
    - + no cell above 0 degrees (nothing melts): 84.4 / 83.7 / 83.1
    - + footprint wind max x 1.35 < 6 m/s: 32.3 / 35.3 / 36.5
    - + (sand present: x 1.35 < 7) and no snowfall (rain 0): unchanged, 32.3 / 35.3 / 36.5
    Wind over the 256² map: mean 3.8-4.1 m/s, max 7.7-9.4.
  - On prairie the same census finds 45-51 % of tiles static with something lying. Almost none of them pass the wind checks: the mean wind is 5.6 m/s, and leaves lift above 6.5, ash above 6 (u itself) and sand above 7. So this class is for snow, and for calm spots elsewhere.
- What a resting snow tile must meet, term by term from granCell, to be bit-exact:
  1. Its own L, A, M and H are bit-static: a streak of 2 or more runs, so both copies hold it. Its 8 neighbours were static in their last run, so every value it reads, including mAdv's upwind sample (< 7 cells) and tHs at ±1 and ±3 cells, is what it read last time.
  2. A and M are exactly +0 in the tile and its halo: no slide memory (slideS and slideN decay as exp(-dt·2.2) and exp(-dt·1.2) and reach 0 in f16 after about 70-100 runs), no loft, no lifted water, nothing in the air. This also takes out the wind-carried flux branch (sum > 0.02), deposition, embers and powder.
  3. Slides are zero: implied by 1 and 2 while G, gravity and hold do not change. That needs:
     - rest.z (G unchanged);
     - gravity bit-identical at every footprint texel, which in practice means exactly 1 with yw = 0 (tanSnow and tanSand depend on g, so EMPTY's "g >= 0" is not enough here), and gravOn = 0;
     - if sand lies in the tile or halo, X.w (hold) unchanged. X is written by the ground state, so this needs a new ground word bit "X unchanged this run", or the class restricted to tiles with no sand in the halo.
  4. Wind cannot lift anything:
     - snow: uLift = max(uS, 0.9·clash) <= 6, where uS <= 1.35 u;
     - sand: <= 7;
     - leaves: <= 6.5 when dry and bare;
     - ash: u <= 6;
     - torn crowns: u < 8 and shed = 0.
     Tier 1 uses the bound footprint max u x 1.35 < 6 (and < 7 with sand).
  5. Nothing melts: no cell with T > 0 (ground word bit 1, which already exists).
  6. No snowfall: if any cell is cold enough for snow (bit 8, T <= 0.75), then rain = 0 and K = 0 over the K footprint (as EMPTY already checks).
  7. No fire in the tile (bit 2) and the water word dry (no water, ice or flow).
  8. No power: sandCalm as it is, plus fog, which EMPTY already excludes globally.
  9. The player's foot is more than about 5.5 m from the tile (trig 2.5 m plus kick 2.6 m plus a cell), or the player is not on the ground (U.c1.x). EMPTY did not need this; a calm tile does. Lane 0 can test it from U.foot.
  10. No wake pending (wakeRuns), and the schedule unchanged (the period enters rs and every dt term).
  dither16c keeps an unchanged value exactly (it returns x when x is already a 16-bit value), so a static tile stays bit-identical.
- fix:
  - Reuse sand-rest's word pair. Bit 4 already says "stored something". Add bit 16 "every cell stored exactly what it read": compare stored, aOut, mOut and hOut with lay[0], aC, mob[0] and the old H, all of which granCell already holds in registers. Add a 2-bit static streak.
  - Lane 0 adds conditions 1-10 to sandQuiet as a second class. The wind, gravity and K loads are already in main.
  - Tier 2: on the run that first finds a tile static, also store the tile's maximum terrain speed-up (the uS/u factor, needing 5 tHs loads a cell, once) quantised into 8 spare bits of the word. Then test wind max x factor < 6 instead of x 1.35. That would take the share from the tier-1 32-36 % toward the 84 % that pass everything else. I did not measure tier 2 directly: the 84 % is its upper bound.
- gain: sand and snow on the phone costs about 1.40 ms a frame at full clock at level 2 (5.1 ms a run; the snow figure is assumed equal to prairie's). With a skipped tile at about a tenth of a full one:
  - tier 1: 0.40-0.45 ms a frame at level 2 (0.8-0.9 at level 1) in the snow world in calm weather;
  - tier 2: up to about 1.0 ms a frame at level 2.
  Both are less in and for about 2 minutes after a storm (55 % static two minutes on).
- phone cost / risk: exact by construction, if every condition above is carried. rest-ab needs new snow scenarios:
  - a gust raising the footprint wind over the bound;
  - the player walking onto a calm drift;
  - the sun warming a slope through 0 degrees;
  - snowfall starting;
  - a slide stopping (the slide memory decaying to 0);
  - gravity easing back after a lift (texels not exactly 1).
  The worst failure is the same as EMPTY's: snow moving a run late. Never a freeze, as long as wake() and the conditions hold.

## sim-3 [robustness] Governor: trials of small steps are judged "saved nothing" about 25 % of the time, so the cheap look knobs sink and simulation level 2 becomes the normal state
- severity: medium-high (it decides how the physics feels most of the time); effort: M
- files: src/core/governor.js workSample / _work (work = busy x clock, clock = ref / lastRef, lastRef = mean of the last 16 readings), _trialWork (the saved-nothing rule: gain < max(0.08, 0.15 x guess), then gainMs learned about 0 and uselessFor doubling), _pick / _rank
- evidence: node, the real Governor and knobs.js, in tools/tests/governor.test.mjs's own phone model (DVFS levels, hold 6) with:
  - the phone's part costs: picture 6.5 + 6.2 ms per MP (11.18 at 0.75 MP), clouds 1.3 / 0.95 / 0.65 / 0.43, simulation 6.0 / 4.0 / 2.7;
  - the light reference: 0.16 ms with Gaussian jitter; frame noise 2-5 %;
  - a scene that fits under the ceiling only at the floor (extra -7 ms).
  Results, 24 seeds of 5-minute sessions per row (gov/misjudge.mjs). Steps truly worth >= 0.15 ms judged "saved nothing" / sessions ending at simulation level 2:
    - reference jitter 0, frame noise 2 %: 29 of 114 (25 %) / 13 of 24
    - jitter 7 %, noise 2 %: 33 of 130 (25 %) / 22 of 24
    - jitter 7 %, noise 5 %: 39 of 139 (28 %) / 24 of 24
    - jitter 10 %, noise 5 %: 36 of 144 (25 %) / 24 of 24
  - Breakdown at 7 % / 2 %: clouds 0>1 (truly 0.35 ms) "saved nothing" in 9 of 27 trials; plants 0>1 (0.15 ms) 8 of 26; particles 0>1 (0.2 ms) 8 of 24; far 0>1 11 of 23.
  - A traced case (seed 2): during clouds 0>1 the model's true work fell from 11.04 to 10.73 ms. The phone stepped its clock down (level 5 to 4) mid-trial, and the governor's work rose from 11.06 to 11.20. Busy jumps at once, but lastRef, a 16-reading mean, lags the clock step, so the clock reads high for about 16 frames of the 24-frame window. Savings make the phone clock down, so this bias is systematic, against the very steps being measured.
  - Shown by an A/B: in gov/govE.js, work over the trial window = ref x (sum busy / sum reference readings), i.e. clock and busy from the same frames. At 0 jitter / 2 % noise, misjudged trials fall from 25 % to 6 % and sessions at simulation 2 from 13 to 4 of 24. With 7 % reference jitter the noise of a 24-frame mean (about ±0.15 ms) still keeps it at about 24 %, so small steps also need longer or repeated trials.
  - 30-minute sessions (gov/run.mjs) at extra -3 / -5 / -7: 48 / 34 / 24 changes; 0 in the last minute; the clock read 0.976-1.001 of true; at most 7 resolution 6<>5 flips in 30 minutes. So it settles and does not swing. But at -7 it ends at "resolution 6, simulation 2, clouds 2, plants 0, far 0", with plants (0.15 ms), particles (0.2) and clouds 2>3 (0.22) all put back as "saved nothing" just before simulation 1>2 was taken. Those three alone (about 0.57 ms) would have kept the frame under 0.9 x ceiling without the simulation's step.
  - The phone held simulation level 2 91 % of the time in build 222. It was far over its ceiling then, so this does not prove the mechanism on the phone; the model shows it happens even when the scene nearly fits.
- fix:
  1. Work for a trial as a ratio of means over the same frames: ref x mean(busy) / mean(reference reading), with held readings left out of both. This is unbiased under clock steps.
  2. A "saved nothing" verdict for a step whose guess is under 0.4 ms should need two trials in a row (or one of 72 frames) before gainMs is set to the measured value and uselessFor starts.
  3. Optionally hold a trial's measurement while the phone's clock is still moving (lastRef's 4-mean differs from its 16-mean by more than 5 %).
  The knob affected most is 'simulation': with 1-2 in place it should move to level 2 only after the cheap look steps are really spent.
- gain: no GPU ms. Under a tight budget the phone would keep the simulation at turns of 2 (wind carry capped at about 20 m/s instead of 10, slides twice as often, fire stepped at 15 Hz instead of 7.5) where 0.3-0.6 ms of clouds, plants and particles can pay instead. Learned savings (the order the governor ranks by) also become about right.
- phone cost / risk: governor.test cases must stay green. My hacked govE fails the time-power cases only because it reads held readings into the mean, which a proper fix leaves out. The Quick check's "work at full clock" figures move slightly.

## sim-4 [robustness] Governor: a trial that starts right after a put-back measures its "before" over frames of the old level
- severity: low-medium; effort: S
- files: src/core/governor.js _trialWork (put-back paths call _changed('up'), so _freshFrom = frame + 8, then wait = 6), _work (`since > 0 ? ... : 24`)
- evidence: after a put-back the next decision comes 7 frames later. There since = -1, so work falls back to the last 24 frames, 18 of them at the level just undone. Trace (seed 1): plants put back at frame 163 (true work up 0.15), particles started at 170 with 'before' = mean of frames 146-169, i.e. 18 frames at plants 1 and 6 at plants 0. Its true saving of 0.2 ms read as 0.005 ("saved nothing"). The same path follows "scene changed, put back" and "late frames kept coming, put back". In A/B (gov/govD.js: no decision until 8 fresh frames) misjudged trials fall from 25 % to 21 % at 0 jitter and from 25 % to 22 % at 7 % jitter / 2 % noise.
- fix: in _updateWork, after the trial and wait checks: `if (this.frame < this._freshFrom + 8 && !saturated) return;` (or wait = SETTLE + 8 after a put-back).
- gain: removes a systematic bias against the step after every put-back. With sim-3 it matters more, since fix 2 adds re-trials.
- risk: decisions come 2-10 frames later after a put-back. governor.test passes in full with govD (38 of 38 PASS lines).

## sim-5 [perf] Ground state: the remaining every-cell stage. It is bit-static on 93.6 % of snow tiles but 0.1 % of prairie tiles, and an exact skip is not possible by construction
- severity: medium; effort: M (snow only)
- files: src/gpu/wgsl/sim.js GROUND / groundCell (the T update near 1330-1340; marks rest at 1460)
- evidence:
  - Census of S and X the same bit for bit in both copies (snow-calm.js): snow 93.6-93.7 % of tiles; prairie 0.1 %. Prairie with only T ignored: 99.2-99.6 %. So on prairie T alone moves, every run, nearly everywhere.
  - Cause, from the code: `T += (Tsun - T) * (1 - exp(-dt * (0.25 + 0.01 u) * ...))`. u is the wind, which changes every frame through gust noise. Tsun follows the cloud shadow K.y, which moves every 4 frames. On snow, Tsun's sun term is scaled by 0.15 and T sits below 0 near its target, so the f16 store absorbs the changes. On sunlit prairie it does not.
  - Phone (build 222): ground state 0.65 ms a frame at full clock at level 2 (2.6 a run); about 0.5 after the marks rest.
- fix: a bit-exact skip would need the wind and K footprints bit-identical to the last run, which never holds (gust noise). Two options:
  - Leave it. Recommended unless snow sessions show it on the phone.
  - A coarse class for snow only: a tile whose S and X were static for 2 runs, with no fire, water, power or marks in its halo (the existing words), is worked every 2nd run. Cost: on resting snow tiles temperature follows wind and cloud shadow one run late (8 frames at level 2). Fire, water and powers still wake it at once through the words.
- gain: coarse snow option about 0.2 ms a frame at level 2 (93 % x 0.5 x 0.5 ms, less the overhead); nothing on prairie or desert.
- phone cost / risk: it is not bit-exact, so rest-ab cannot gate it. It needs a look at snow melt and fire on snow, and an owner-visible check that nothing seems frozen.

## sim-6 [perf, hitch] sim-4 re-checked: the prepare frame is now the largest page-work job of a move. Promote the slicing
- severity: medium (in flight a move comes every 5 s); effort: M
- files: src/world/stream.js prepare 245-262 and movePlants 266+; src/main.js followWindow 318-352 (`stream.prepare(map, wx, wz); return;`, one job on one frame)
- evidence (move-harness.mjs, 12 moves, quiet container):
  - --nowarm (as the game runs, since lifecycle took the warm-up out of loading): move frame mean 3.8 ms, max 6.7; prepare frame mean 3.9, max 6.3; first three moves: prepare 9.1 / 5.4 / 5.9 ms, move 8.6 / 6.7 / 5.7 ms; frames ahead median 2.1, max 4.7.
  - With the harness warm-up: move frame mean 3.5; prepare mean 3.5, max 6.4.
  Round 2's audit had the warm prepare frame at 2.9 ms mean. lifecycle found its cost comes back on every move with new tiles (V8 recompiles movePlants' per-call closures), so no warm-up can remove it.
  On the phone (2-4x node): about 8-16 ms of page work on one frame per move, on top of about 4 ms of normal page work, while the GPU is at work 24 of 33 ms (phone-222). The game's own rule for a late frame (page + GPU > about 31.5 ms) is then likely met on the prepare frame of most moves in flight.
- fix: as round 2 proposed: a cursor per kind and source in movePlants, `until = now + AHEAD_MS`, output arrays made once, followWindow calling it like stream.ahead. Output byte-identical (move-harness --check).
- gain: takes the 8-16 ms page-work spike out of every move, which is a likely late frame every 5 s in flight. No GPU ms.
- phone cost / risk: the move happens a few frames later. --check guards the bytes.

## sim-7 [perf, hitch] sim-3 (the flip) re-checked: unchanged, still waiting for the phone's own copy time
- severity: medium (in flight); effort: M-L
- files: src/gpu/sim.js shift 494-560
- evidence:
  - The fields are unchanged: 13 at 1024², 92 B a cell (L, D, H, V, F, S, X, A, M, G, E, B, Gr), plus wind, grav, cover, K, Sh, C and the stills through scratch. About 230-240 MB copied a move.
  - move-harness, last move frame: 75 writeTexture (15.78 MB), 49 copies, 4 submits, 4 timestamp writes and 1 resolve. lifecycle's stamps are in.
  - The game marks `move copies: X ms shifted, Y ms back` a few frames after each move. No phone report has carried it yet. SwiftShader's numbers mean nothing for the phone.
- fix: decide from the owner's next Quick check:
  - if Y (the copy back) is 3 ms or more on a move frame, do the flip: mirrored per-cycle bind groups through one sim.groupIndex getter, C (the cloud slabs) kept on copy back, and the stills given second copies;
  - if X + Y is under about 2 ms, drop it.
- gain: about half the bytes of every move frame (about 240 to 120 MB). Phone ms unknown until then.
- risk: as in round 2: every per-cycle bind-group user (engine, plants, folk, sim, keepReady, _restore).

## sim-8 [perf] sim-5 (a 4th simulation level) re-checked: keep it deferred
- severity: low now; effort: M
- evidence:
  - With sand-rest, period 8 for sand and snow saves about 0.5 ms a frame on prairie (1.03 a frame at period 4 halved) and about 0.7 on snow. Ground state at 8 saves about 0.25.
  - The physics costs found by round 2's sceptic stand on the merged code: settleOf at period 8 returns 1.6 times the lifted water; fire at 3.75 Hz; wind carry capped at 5 m/s.
  - sim-3 above shows the governor already takes simulation steps before cheaper look steps under a tight budget. A level 3 with loss 10-15 would very likely become the phone's normal physics.
- fix: none now. Revisit after sim-2, sim-3 and the next Quick check. If built, period 8 for sand and snow only, with water's settle share made period-aware.

## sim-9 [perf] Where the simulation's time goes now (per-stage estimate, phone ms a frame at full clock, level 2)
- severity: info (for planning); effort: none
- evidence: build 222's phone figures, minus each round's measured or estimated saving. Per stage: build 222 / now on prairie / now on snow / does it still work every cell every run?
  - sand and snow: 1.40 / about 1.03 (sand-rest 29 %) / about 1.38 (1.5 % rest) / yes, except EMPTY tiles
  - ground state: 0.65 / about 0.5 (marks rest) / about 0.5 / yes (sim-5)
  - water depth: 0.75 / about 0.05 (dry tiles 93-97 % at rest) / about 0.1 (dryShare 89 % in the snow census) / no
  - water flux: 0.16 / about 0.05 / about 0.05 / no
  - wind (256², every frame): 0.25 / 0.25 / 0.25 / yes
  - light (512², every frame, the clock): 0.16 / 0.16 / 0.16 / yes (must stay)
  - flowers (period 4): 0.16 / 0.16 / about 0.16 (not checked) / yes
  - the rest (fine 0.08, particles 0.09, clouds 0.06, grass/flowers/giants near 0.08, cover 0.04, gravity 0.03, probes 0.07, rain 0.01): 0.46 / 0.46 / about 0.4 / mixed
  - total: about 4.0 / about 2.7 / about 3.0
  At level 1 (turns of 2), add about 1.5 on prairie and 1.9 on snow. So most of the simulation's remaining ms is sand and snow on snow (sim-2) and the ground state (sim-5), then the every-frame trio.
  I tried to time each stage in SwiftShader (stage-times.js). GpuTimer drops any pass over 1000 ms (`d < 1000`), which takes out exactly the big stages there, so those numbers are not used.
- fix: none. For measurement: the Quick check's census line could also print the snow calm share once sim-2 lands.

## Checked and left out
- The governor's hold rule against a power slowing the reference stage (HOLD_MAX 240, then it accepts): with light as the reference it is moot. LIGHT reads only H, Sh and X at fixed offsets and no power term, so the time power cannot slow it. A 20 s time power in my model fooled the governor only because the model slowed the reference by hand. (A cleanup only: the hold may now be dropped, which would remove its rare false holds.)
- Place changes: lifecycle builds a new Governor with a fresh calibration per place; the "remembered levels" checks pass.
- Clock steps (slow drift 1 > 0.55 > 1): governor.test reads 0.991-1.009. The steps matter only for trials (sim-3).
- sand-rest's overhead on snow: 16 loads of one word a workgroup. No gate needed.
- A prairie calm class for sand, leaves and ash: 45-51 % of tiles are static with something lying, but the mean wind of 5.6 m/s (x 1.35 = 7.5) is over every pickup threshold. About 0.
- Bit 4 in sand-rest makes every non-empty cell do a workgroup atomicOr where before only snow cells did. It is small against granCell. I did not measure it on the phone; a subgroupOr could replace it if a phone trace ever shows it.
- governor.test.mjs on this tree: 38 of 38 PASS lines.
