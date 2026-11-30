# Biomes: working notes

Short notes so a later session can carry on. Newest facts win; delete what stops being true.

## What this is
A living-world physics sandbox for one phone (Samsung Galaxy S23 Ultra, Chrome for Android, landscape, touch).
The owner's full brief is in `BRIEF.md`: read it first. The owner is not a programmer: write to them in short
plain messages, decide technical questions yourself, ask only about money, accounts, asset rights and taste.

## Where things stand (2026-11-30, first session)
- Step 1 (probe): published. **The owner has not yet pasted the probe's results.**
- Step 2 (simulation core on the grey test map, all four powers, benchmark): built on WebGPU *provisionally*
  (see Decisions), published as build 11 for the owner to benchmark. No phone numbers yet: every budget is
  still a guess, and nothing has been made pretty on purpose. Sound (step 5) was started early while waiting.
- Next, once the owner pastes the probe and the benchmark: confirm or reverse WebGPU; set the budgets from the
  benchmark's parts table; then step 3 (ask the owner which biome first; the desert is the furthest along).
- Steps 3 to 5 (biomes, sound, polish): not started. The owner was asked for their character GLB; not received.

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
- **WebGPU, provisionally.** The brief prefers it if offered and stable, and an S23 Ultra with current Chrome
  should offer it. The engine was started on it before the probe came back, to use the waiting time. If the
  probe says WebGPU is missing or unstable, the simulation maths ports to WebGL 2 fragment passes (the stage
  structure in `src/gpu/sim.js` maps one to one onto render passes). Confirm or reverse this from the probe.
- **Mass lives in fields, particles are only what you see of it.** Wind-blown sand, snow and leaves are carried
  as "in the air" amounts per cell, advected by the wind field; particles are born where the fields say something
  is in the air. No scatter-adds, exact conservation where it matters, fixed cost.
- **Pairs of textures, read old / write new.** Each stage reads the old copy and writes the new; which copy is
  current is a fixed function of the step number, so stages can run every frame or every 2nd/4th frame (slow
  fields in turns) with bind groups for the whole 8-step cycle made at load. Amounts two stages must agree on
  (melt, soak, lift) are computed by the same shared WGSL function from the same old values in both.
- **32-bit floats for depths** (sand, snow, water, flux): half floats cannot hold a lake level or slow rain.
  They are not assumed filterable: drawing reads them with `textureLoad` and blends by hand.
- **Land and water are one surface** drawn by one shader from the fields (no transparent water pass, no reading
  of the depth buffer): the tile-based GPU never has to leave the main picture and come back.
- **Three render passes and one compute pass per frame**: clouds at a third of the size, the main picture,
  the stretch to the screen. Dynamic resolution is a viewport inside fixed-size targets (nothing is reallocated).
- **Frame pacing**: draw on every second refresh; after a slow frame draw on the very next refresh.
- **"Late" is judged from the start of the frame to the GPU having finished it** (`onSubmittedWorkDone`), as
  well as from frame intervals. The governor steers on that number: budget 25 ms, limit 28.5 ms.
- **Powers as stages of growth**, so three forms need no extra buttons: tap = quick form, hold = growing form,
  hold on one spot = third form. (Wind: gust, stream, whirl. Fire: flame, line, heat. Water: burst, jet, spring;
  at the sky: rain. Gravity: slam (heavy), lighter, gather to a point.) This is a matter of taste: ask the owner.

## The simulation (src/gpu/wgsl/sim.js), one step = 1/30 s
Fields over the whole map (1024 x 1024, 3 m cells) unless noted:
`ground` r32 (static) | `L` sand, snow, leaves, ash | `W` water depth, velocity, ice | `F` water outflows |
`S` wetness, temperature, fuel, fire | `X` char, crown leaves, glass, grip on sand | `A` in the air: sand, snow,
leaves, embers | `M` sand sliding, snow sliding, loft height, lifted water | `wind`, `grav` at 256 x 256 |
`C` air box 96 x 96 x 24 (vapour, cloud, smoke, light), spans twice the map | `K` sky map (rain, cloud shadow) |
`Fi` fine window 512 x 512 at 0.25 m following the player (footprints, ripples, brushed) | particles 65,536.
Stages: gravity, wind, water flux, water depth, sand and snow, ground state, clouds (every 4th frame),
rain and shadow (every 4th), fine detail, particles, probe (reads fields at the player and aim point back).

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
- Physics tests passed on the lab map: water pools level and spills over the lowest lip into the channel; sand is
  conserved exactly at rest and to 0.05 % under a 50 m/s wind, and moves down wind; fire spreads about 1.1 m/s
  down a 5 m/s wind and hardly up wind, and does not cross soaked ground; a gravity slam starts a snow slide
  that stops again; reversed gravity lifts water and returns it (about 3 % is lost per lift: not yet exact).

## What the phone measured
Nothing yet from this project. Figures from the owner's earlier WebGL 2 game are in the brief.

## Known gaps (step 2 as published)
- Not yet done from the brief's physics: waves and surf at the shore (the sea is level; a swell forced at the
  map edge dies out before the beach because the water's damping is tuned to calm ponds), leaves and crowns as
  drawn objects (crowns are only a field), grass, trees, tracks as geometry.
- The governor has three knobs: resolution (pixels), particle count, and the simulation's schedule
  (`SCHEDULES` in `src/gpu/sim.js`: level 1 lets sand/snow and the ground state take turns, level 2 also wind,
  gravity and the fine window; a stage that runs half as often advances twice as far, so nothing ever stops).
  Physics tests give the same results under level 0 and level 2. Cloud quality is not a knob yet.
- The camera and the aim use the ground as built plus what lies on it as read back twice a second on a 12 m
  grid, so they lag big changes by half a second and smooth small ones. The player stands on the true surface.
- Heights for drawing are faceted (normals from triangle shape). Fine for the plain look; not for the real one.
