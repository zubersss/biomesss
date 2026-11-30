# Biomes: working notes

Short notes so a later session can carry on. Newest facts win; delete what stops being true.

## What this is
A living-world physics sandbox for one phone (Samsung Galaxy S23 Ultra, Chrome for Android, landscape, touch).
The owner's full brief is in `BRIEF.md`: read it first. The owner is not a programmer: write to them in short
plain messages, decide technical questions yourself, ask only about money, accounts, asset rights and taste.

## Where things stand (2026-11-30, first session)
- Step 1 (probe): done. **WebGPU is confirmed** (see "What the phone measured").
- Step 2 (simulation core on the grey test map, all four powers, benchmark): built, published, and **it runs on
  the phone**: the owner's first benchmark (build 12) held 30.00 fps for ten minutes with one late frame.
  But that run sat at the lowest quality because the first governor was fooled by the phone clocking its GPU
  down (see "Benchmark, build 12"). Build 14 has a new governor that steers on work at full clock, a benchmark
  with a load ladder, and the same load on every frame. Build 14 failed on the phone with a graphics error (one pixel too wide at full sharpness, fixed in build 15).
  **Waiting for the owner's benchmark of build 15**: its
  ladders give the real ceiling (cool and warm), which sets `cap` in `src/core/governor.js` and every budget
  for the picture. Nothing has been made pretty yet, on purpose.
- Sound (step 5) was started early while waiting; nobody has listened to it yet. Steps 3 and 4 not started.
  The owner was asked which biome to finish first (suggested: the dune desert), for their character GLB, and
  how the game looked, felt and sounded on the phone; no answers yet.

## Publishing
- One link: https://zubersss.github.io/biomesss/ (probe at `/probe/`). GitHub Pages serves the `gh-pages` branch.
- `tools/publish.sh` builds `dist/` and commits it to `gh-pages` (the owner approved pushing to that branch for
  publishing on 2026-11-30). Commit first: the build number is the commit count and is shown on screen.
- The page checks `version.json` on load and reloads itself if a newer build was published (Pages caches 10 min).

## Layout
- `site/`: static files copied as they are (`index.html` shell with all CSS, `probe/index.html`).
- `src/main.js`: start-up and the frame loop. `src/ui/` shell and touch controls. `src/core/` maths, pacer,
  stats, governor, benchmark. `src/game/` player, camera, powers, benchmark route. `src/world/` map building
  (in a worker). `src/gpu/` the WebGPU engine; shaders are WGSL strings in `src/gpu/wgsl/`.
- `tools/build.mjs` (esbuild bundle with hashed names), `tools/serve.mjs`, `tools/shot.cjs` (screenshot at phone
  shape), `tools/phys.cjs` + `tools/tests/*.js` (physics tests run inside the page), `tools/bench-test.cjs`,
  `tools/touch-test.cjs`, `tools/tests/governor.test.mjs` (node).

## Decisions and why
- **WebGPU** (decided 2026-11-30 from the probe). It is offered on the real Adreno 740, and compute, float
  storage textures and drawing to the screen all ran clean with frames exactly two refreshes apart. Raw speed is
  the same as WebGL 2 within noise (a 1024 x 1024 step: 0.55 ms compute against 0.60 ms as a WebGL 2 pass), so
  the choice rests on what compute allows: every stage without a render pass, storage buffers for particles,
  a 3D air box written directly, and the GPU's own per-stage stopwatch. Its finished-signal arrives about 3 ms
  later than WebGL's, which only shifts the governor's thresholds.
- **Mass lives in fields, particles are only what you see of it.** Wind-blown sand, snow and leaves are carried
  as "in the air" amounts per cell, advected by the wind field; particles are born where the fields say something
  is in the air. No scatter-adds, exact conservation where it matters, fixed cost.
- **Pairs of textures, read old / write new.** Each stage reads the old copy and writes the new; which copy is
  current is a fixed function of the step number, so stages can run every frame or every 2nd/4th frame (slow
  fields in turns) with bind groups for the whole 8-step cycle made at load. Amounts two stages must agree on
  (melt, soak, lift) are computed by the same shared WGSL function from the same old values in both.
- **16-bit floats everywhere, except two exact 32-bit single-number fields** (water depth `D`, solid surface
  height `H`). The probe showed four-float 32-bit textures cost 3 times four-float 16-bit ones (1.62 against
  0.55 ms a step), and 32-bit floats cannot be filtered in WebGPU on this phone. A lake only lies flat if its
  depth is exact, hence `D`; sand and snow are 16-bit and are stored with random rounding (`dither16`) so that
  additions far smaller than the rounding step (rain, drifting sand) still add up on average. `H` is written
  by the sand-and-snow stage so that water, wind, particles and drawing need one read for the land.
- **Each simulation stage is its own compute pass**, timed every frame by the GPU's own stopwatch (timestamp
  queries, `src/gpu/timer.js`). A compute pass costs nothing by itself on this kind of GPU.
- **Land and water are one surface** drawn by one shader from the fields (no transparent water pass, no reading
  of the depth buffer): the tile-based GPU never has to leave the main picture and come back.
- **Three render passes and one compute pass per frame**: clouds at a third of the size, the main picture,
  the stretch to the screen. Dynamic resolution is a viewport inside fixed-size targets (nothing is reallocated).
- **Frame pacing**: draw on every second refresh; after a slow frame draw on the very next refresh.
- **The governor steers on work at full clock, not on time** (`src/core/governor.js`, decided from the build 12
  benchmark). The phone clocks its GPU down when the load is light, so "time until the GPU has finished" sits
  near 22 ms whatever is taken away. Work = (GPU busy time from the stopwatch) x (clock, read off the
  `water depth` stage, whose work never changes: its time at full clock, learned in a burst of pure load while
  loading, over its time now). Work is kept under a ceiling `cap` (first guess 14 ms; to be set from the ladder).
  The ceiling is learned downward when the GPU is busy for more than 62 % of the frame (no faster clock left)
  and creeps back up by about 1 ms a minute. Without a stopwatch it falls back to finish time and learns the
  idle plateau from savings that saved nothing.
- **The same load on every frame.** Build 12's run showed frames finishing 8 ms apart while the simulation's
  slow stages took turns unevenly. Now: every stage every frame at level 0; the coarser levels are arranged so
  each frame of the round carries about the same work; the air box does a quarter of itself each frame.
- **Powers as stages of growth**, so three forms need no extra buttons: tap = quick form, hold = growing form,
  hold on one spot = third form. (Wind: gust, stream, whirl. Fire: flame, line, heat. Water: burst, jet, spring;
  at the sky: rain. Gravity: slam (heavy), lighter, gather to a point.) This is a matter of taste: ask the owner.

## The simulation (src/gpu/wgsl/sim.js), one step = 1/30 s
Fields over the whole map (1024 x 1024, 3 m cells) unless noted; rgba16float unless marked r32:
`ground` r32 (static) | `H` r32 solid surface | `D` r32 water depth | `V` water velocity, ice, depth again |
`F` water outflows | `L` sand, snow, leaves, ash | `S` wetness, temperature, fuel, fire | `X` char, crown leaves,
glass, grip on sand | `A` in the air: sand, snow, leaves, embers | `M` sand sliding, snow sliding, loft height,
lifted water | `wind`, `grav` at 256 x 256 | `C` air box 96 x 96 x 24 (vapour, cloud, smoke, light), spans twice
the map | `K` sky map (rain, cloud shadow) | `Fi` fine window 512 x 512 at 0.25 m following the player
(footprints, ripples, brushed) | `cover` (what lies on the ground, read back twice a second) | particles 65,536.
Stages: gravity, wind, water flux, water depth, sand and snow, ground state, clouds (every 4th frame),
rain and shadow (every 4th), fine detail, cover (every 4th), particles, probe (reads fields at the player and
the aim point back, and adds up the surroundings for the sound).

## Sound (src/audio/sound.js)
All synthesised (filtered noise and a few tones), no recordings. Voices are built once on the first tap; a sound
is only a change of gain or filter. Loudness follows the probe: wind at the player, and fire, running water,
slides, sand and snow in the air, rain and boiling added up over 8 x 8 points around the player by the probe
stage. Footsteps by material under the feet. Levels were set by measuring, not by ear: nobody has listened yet.

## Local testing facts (this cloud container, not the phone)
- Headless Chromium runs WebGL 2 and WebGPU on a software GPU with the flags in the tools. Frame rates here
  mean nothing; a frame of the full test map takes over a second.
- WebGPU cannot draw to a canvas here (the device is destroyed on the first presented frame), so in a software
  browser the engine reads the final picture back and paints it on a 2D canvas (`gpu.readback`). **The real
  canvas path has therefore never run in testing**: the first run on the phone is its first run anywhere.
- `?place=lab` opens a small 768 m map (same 3 m cells) on which the physics tests run in 20 to 60 s each.
  `?nogov` freezes the governor, `?res=N` sets the resolution step, `?sched=N` the simulation schedule,
  `?bench=quick` runs a short benchmark. `tools/bench-dry.cjs` rehearses the whole ten-minute benchmark script
  in fast motion without drawing (it passed: every segment reached, every power form cast, report written).
  `tools/levels-test.cjs` steps through every quality level at odd page sizes (see the build 14 error below).
- Physics tests passed on the lab map: water pools level and spills over the lowest lip into the channel; sand is
  conserved exactly at rest and to 0.05 % under a 50 m/s wind, and moves down wind; fire spreads about 1.1 m/s
  down a 5 m/s wind and hardly up wind, and does not cross soaked ground; a gravity slam starts a snow slide
  that stops again; reversed gravity lifts water and returns it (the test area touches the sea, so its 3 %
  "loss" is not a clean measure); a jet cuts a channel a metre deep in a dune and no sand is lost; a pool settles
  flat to 1 cm in 15 s. All of these were rerun after the move to 16-bit fields, with the same results.

## What the phone measured
### Probe, 2026-11-30 (Chrome 158, page 2805 x 1118 px at dpr 3.75, 59.9 Hz)
- WebGPU: adapter qualcomm adreno-7xx, not a fallback. Features include timestamp-query, rg11b10ufloat-renderable,
  float32-blendable, shader-f16, texture-formats-tier1/2 (read-write storage for rgba16float and rgba32float).
  **Not offered: float32-filterable.** Limits per stage: 48 sampled textures, 8 storage textures, 16 storage
  buffers. Canvas format rgba8unorm. WebGL 2 for comparison: 16 textures per fragment shader, float linear present.
- Grid step 1024 x 1024 (10 reads + 2 writes a cell), ms: compute rgba16float 0.55 | compute rgba32float 1.62 |
  compute on storage buffers 1.80 | WebGPU render pass 0.72 | WebGL 2 pass 16F 0.60, 32F 1.85. Leaving out
  `invalidateFramebuffer` made no difference in WebGL 2. First use of a pipeline: 45 to 120 ms.
- Fill, off screen, one pass at 2.0 MP: rgba8 0.53 ms | rgba16float 0.64 | **rg11b10ufloat 0.44** | a light
  shader costs the same as one with 8 texture reads (the pass, not the shading, is the cost at this size) |
  each extra blended full-screen layer about 0.12 ms. Full page (3.14 MP): 0.73 ms. WebGL 2 is the same within 20 %.
- On screen, drawing every refresh: 60 a second held at every size up to the full 3.14 MP.
- Paced to every second refresh with about 6 ms of GPU work: every interval 33.3 ms (0 of 67 off). The GPU
  reported finished 19.4 ms (p95 21.8) after the start of the frame in WebGPU, 14.4 (15.3) in WebGL 2: the
  phone runs its GPU slowly when little is asked of it. An empty WebGPU submit reports finished after 4.3 ms.
- What this set: WebGPU; 16-bit fields; rg11b10ufloat for the picture; pixels are cheap, so resolution is the
  last thing to give up, not the first; the governor's thresholds above the 20 ms plateau.
### Benchmark, build 12 (32-bit fields, first governor), 2026-11-30
- The route: 531 s, 15,940 frames, 30.00 fps; **1 late frame (0.01 %), no hitch over 50 ms**; frame interval p99
  33.4 ms. Page work mean 0.89 ms, max 5.2. Flat for all eleven minutes: no sign of heat.
- Start of frame to GPU finished: p50 22.3, p95 30.7, p99 33.1 ms; 0.91 % of frames over 33.4 ms, yet only
  one of them made the next frame late. So that time crossing 33 ms is not, by itself, a late frame.
- **The run sat at the lowest quality** (0.79 MP for 97 % of the time, a quarter of the particles, coarsest
  schedule): within 48 s the governor had given everything up, with "saved nothing, put back" after most steps.
  The finish time did not move because the phone clocked the GPU down as the load fell. At full quality and
  2.0 MP the finish time had been 24.6 ms; at the floor 22.
- Parts switched off alone at full quality, 2.0 MP (ms of finish time, at whatever clock): drawing the ground 4.7,
  sand and snow 2.9, water depth 1.3, drawing clouds 1.2, fine window 0.9, wind 0.8, ground state 0.7,
  particles 0.4 + 0.5; all together about 15 of the 24.6 ms, the other 9 to 10 being queueing and the late
  finished-signal. Noise of this method: about half a millisecond.
- What it changed: the governor (above), the ladder in the benchmark, even load per frame. The 32-bit ground
  drawing and sand stage that led the table are already replaced by 16-bit ones in build 13.
### Build 14 on the phone: a graphics error, no benchmark
- The owner got "[Invalid CommandBuffer] is invalid due to a previous error" (the echo; the cause had been
  overwritten on screen). Cause: the phone's canvas is 2809 px wide, and the picture size at full sharpness was
  rounded to an even number *upward*: 2810. The scissor rectangle was then outside the target and the GPU
  refused every frame. Build 12 never reached full sharpness, so it never showed; the new governor went there
  within seconds. Fixed in build 15 (sizes round down and are capped); the error screen now keeps the first
  error on top and adds the build, picture size and quality levels.
- Lesson: the test browser's page (802 x 319) is even-sized. `tools/levels-test.cjs` now runs every level of
  every quality knob at odd page sizes and fails on any graphics warning. Run it after touching sizes or knobs.
### Benchmark, build 15
Not run yet.

## Known gaps (step 2 as published)
- Not yet done from the brief's physics: waves and surf at the shore (the sea is level; a swell forced at the
  map edge dies out before the beach because the water's damping is tuned to calm ponds), leaves and crowns as
  drawn objects (crowns are only a field), grass, trees, tracks as geometry.
- The benchmark report has two measures of what each part costs: the GPU's own stopwatch for every stage and
  pass on every frame, and the older way (each part switched off alone). Because the phone changes its GPU's
  clock with the load, both are "ms at whatever clock the GPU was on": compare parts within one report, and use
  "GPU at work" as a share of the frame to see how near the limit it is.
- The governor has three knobs: resolution (pixels), particle count, and the simulation's schedule
  (`SCHEDULES` in `src/gpu/sim.js`: level 1 is sand/snow on one frame and ground state, wind, gravity on the
  next; level 2 is a round of four frames with water every second one; a stage that runs every 2nd or 4th frame
  advances 2 or 4 steps at once, so nothing ever stops). Physics tests give the same results at all three
  levels. Cloud quality is not a knob yet.
- The camera and the aim use the ground as built plus what lies on it as read back twice a second on a 12 m
  grid, so they lag big changes by half a second and smooth small ones. The player stands on the true surface.
- Heights for drawing are faceted (normals from triangle shape). Fine for the plain look; not for the real one.
