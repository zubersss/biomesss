# Package `measure` (round 1, performance): a truthful Quick check and a Costs run

Findings addressed: gov-2, gov-9 (bench side), cpu-9, sim-10, cpu-4 (bench side), pic-1 (bench side).
Expected gain: 0 ms of work in play. The Quick check loses its parts block (4 hitches and about 8 s of overload on
the phone); the new Costs run gives each part's ms of work at full clock.

## What changed

**Quick check (benchscript.js, bench.js)**
- The prairie check's parts block ('what each part of the picture costs, in the flowers') is gone. It forced
  quality up to 1.92 MP (fixQuality) and timed the finish (which follows the phone's clock, hence the negative
  numbers). Rehearsal: 6997 -> 6667 frames (11 s shorter); the button now says 4 min.
- New report lines:
  - `page work by part (the governor after it), ms mean/p95:` window | folk | folk fill | engine prepare |
    engine encode | engine to screen | submit | rest | governor. Marks are `performance.now()` into a reused
    Float32Array (main.js `pageW`) and `engine.pageMarks` (a Float64Array(5) made on the first frame). 'submit'
    includes the bookkeeping right after it (sim/timer afterSubmit, onSubmittedWorkDone). 'rest' is the page work
    left over (player, camera, powers, sound...). The governor runs after `js` is measured, so it is shown beside
    the rest and is not in the mean page work.
  - The GPU-time block prints, for each simulation stage, ms of work each time it runs and in what share of
    frames (format: `sim: water depth <ms per frame as run> | <at full clock> | <ms per run at full clock> in <share of frames>%`). Runs are counted from the timer's ran flags, not from
    ms > 0 (sim-10's caveat).
  - `census:` sim.tileCensus?.() (water tiles dry, ground marks quiet; 'no resting tiles in this build' until
    sim-tiles merges), ground pieces, draw calls, triangles, textures per shader allowed (engine.texLimit, or
    device.limits.maxSampledTexturesPerShaderStage until ground-shader merges).
- One reference and one clock cap: bench.gpuTimes reads `hooks.ref()` = `governor.ref ?? calibration.ref`, the
  report's clockOf uses the same reference, both cap the clock at 1 (it was 1.0 per frame, 1.2 per minute).
- No info() per frame: target, refresh and the probe's full-clock unit time are read once at start; the ladder no
  longer calls info() per frame either. Node, the bench path (frame + record + gpuTimes) with an info() as light
  as main's: **729 -> 27 bytes per frame** (scratch measure, `--expose-gc --max-semi-space-size=64`, 20000 frames
  warm). Also BenchDriver no longer makes two empty arrays per frame (`seg.go || []`).

**timer.js**: `onResult(frame, ms, busy, ran)`; ran is a reused Uint8Array (`timer.ranDone`). main.js passes it on to
bench.gpuTimes.

**Costs run** (new 'Costs (4 min)' button on the start screen, `startBenchmark('costs')`, `?bench=costs`)
- Quality: the phone's own levels (review fix). Before the benchmark flag stops it, main loads the place's
  remembered levels with governor.loadLevels?.() (governor branch API: place set, benching false, enabled true),
  then applies the stored values exactly (loadLevels clamps to 3 steps below default, which would turn the phone's
  resolution 6 into 5). With none remembered (or before the governor branch merges), the run starts with 15 s at the
  ground spot with the governor at work, then freezes. Frozen from the first block on (freezeQuality:
  governor.enabled = false, levels kept, nothing forced). The report says where the levels came from ('those
  levels: remembered from the last visit to prairie' / 'found by the governor in the first 15 s' / 'fixed by ?nogov').
- Two legs (benchscript.js costsScript): on the ground where the place's quick check starts (no casts, player and
  camera still), then a 300 m hover looking across (FlightPilot `fly: { to, hold: { height: 300 } }`: take off,
  climb toward `to`, then 'hold': let go, keep the height, fixed yaw, pitch 0.1; `pilot.holding` after 2 s there).
- Parts (both legs): terrain, farLand, trees, groves, plants, flowers, folkNear, folkFar, sky, clouds, particles,
  rest (sim.rest). Each part: two quads of 1 s blocks, on, off, off, on (x2), the first 10 frames of each block left
  out; 1.5 s settle first. Work = sum of slot ms (the probe's slot excluded) / (probe ms / 8), from a setUnits(8)
  probe carried by every Costs frame, times one reference for the whole run: the probe's 2nd-percentile (fastest)
  ms per unit over the run's Costs frames. No cap, so the scale is linear and on and off blocks compare like for
  like (review fix: the load burst's 160-unit reference and min(1) bent it). The numbers are ms at the fastest
  clock seen in the run; the report says so, and that the probe follows the core clock, not the memory clock.
- A pause from the menu or a hidden page during a part (or the sweep) re-measures it from its first block after a
  settle, ignores results still in flight from before, and adds a 'note:' line (review fix). Per quad d = (A1 + A2 - B1 - B2) / 2; the
  table shows the mean of the two quads, ± half their gap, and the pass most of it was in.
- Sharpness sweep on the ground leg: each RES_STEPS level held 2 s (first 20 frames dropped), picture-pass and
  all work at full clock, and a fit `picture pass = A ms + B ms per MP`.
- Rehearsal: 6749 frames = **3 min 45 s** of virtual time (ground leg 112 s, climb ~15 s, hold leg ~96 s); 4 min
  with the 15 s settle when no levels are remembered.
- The full benchmark keeps its ladder, fixQuality and one-off switch-off table, but that table now pushes work at
  full clock (busy x clock, probe excluded) instead of the time to the GPU's finish (pic-1 sceptic's fix); its label
  says so. Every run sets governor.benching = true; 'full' calls governor.resetLevels?.().

**Tests**: `tools/tests/bench-costs.test.mjs`: abba() (sign, mean, steady drift cancels exactly, spread, a missing
block), fitLine, the scripts (both legs, every part, no casts; the check has no parts block), the 300 m hold flown
by the real Player and pilot (reaches it in ~13 s, stays 280-320 m, drifts 10 m calm / 82 m in a 6 m/s wind over
2 min), a whole synthetic Costs run through Benchmark (clock wandering 55-100 %, results two frames late: a 2.0 ms
part reads 2.00, 0.25 reads 0.25, a -0.5 ms 'rest' reads -0.50 in sim, a dead switch reads 0.00; the sweep fit
recovers 8 ms/MP), zero info() calls per frame, and bench-path garbage under 64 B/frame (with --expose-gc).

## Not done / limits
- The page-work marks are `performance.now()`, coarse on Android (~0.1 ms): read the means, not single frames.
  In the dry rehearsal engine.frame is stubbed, so the engine parts read 0 there.
- No encoder-call counter (optional in cpu-9). No shader-section flags, no split passes, no 1000 m leg (deferred
  by the plan).
- The parts are the engine's switches as they are: 'terrain' off also hides plants and flowers (engine.js draws them
  only when land pieces are in view), so the land's line includes what stands on it; the report says so.
- Before plants-folk, land-lod and sim-tiles merge, farLand, trees, groves, folkNear, folkFar and rest have no
  switch behind them and read about 0 ms (folkNear/folkFar are read with `!== false` by plants-folk; rest only
  where `'rest' in sim`).
- Flicker: parts toggle once a second during the Costs run only (the hint says 'measuring').

## What the owner's next Quick check should show
- No 'what each part of the picture costs' block; no hitches or quality changes at 00:24-00:32.
- A `page work by part` line, the simulation's per-run ms, and a `census:` line.
And a new Costs report (if asked for): two tables of 12 parts (ground, 300 m), a sharpness line with
'picture pass = A ms + B ms per MP', 'errors: none'.

## For the coordinator (merge last, as planned)
- main.js, conflict-prone: the import line (costsScript), `pageW` after `benchLevels`, onResult (231-234), the five
  mark lines in frame() (followWindow, folk.update, folk.fill, engine.frame, governor.update), bench.record's
  last argument, startBenchmark (PART_NAMES above it; hooks ref, freezeQuality, setCostPart, ready, setRes,
  census, quality, partNames). After the governor package: `governor.ref`, `governor.benching`,
  `governor.resetLevels` are read with fallbacks; if knobs move to knobs.js, `governor.knob('resolution')` must
  still exist (setRes falls back to engine.setResolution otherwise).
- engine.js: 5 single lines (frame top, after folk.prepare, before the final pass's view, around submit). If
  ground-shader changes line 393 or plants-folk adds lines near 383, the marks keep their meaning as long as
  `pm[1]` stays after folk.prepare and `pm[2]` before getCurrentTexture.
- timer.js: ground-shader uses timer.compute unchanged; its 'pass: far light' slot falls in the 'other' group in
  the Costs table and counts in busy; ran flags keep idle frames out of per-run averages.
- sim-tiles: tileCensus() must return {waterDry, waterTiles, marksQuiet}; sim.rest must be writable.
- After the merges, run `node tools/bench-dry.cjs costs` and check every part line is there; then the three check
  rehearsals.
