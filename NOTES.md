# Biomes: working notes

Short notes so a later session can carry on. Newest facts win; delete what stops being true.

## What this is
A living-world physics sandbox for one phone (Samsung Galaxy S23 Ultra, Chrome for Android, landscape, touch).
The owner's full brief is in `BRIEF.md`: read it first. The owner is not a programmer: write to them in short
plain messages, decide technical questions yourself, ask only about money, accounts, asset rights and taste.

## Where things stand (2026-11-30, first session)
- Step 1 (probe): done. **WebGPU is confirmed** (see "What the phone measured").
- Step 2 (simulation core on the grey test map, all four powers, benchmark): built, published, and **it runs on
  the phone**. Three rounds with the owner's phone so far: build 12 (held 30 fps but at the lowest quality: the
  first governor was fooled by the phone clocking its GPU down), build 14 (graphics error, fixed), build 15
  (the first run with the ladder: it gave the real budget, and showed a five-second stutter from stacked
  see-through particles and a governor that still wavered). **Build 16 answers build 15** (see "Benchmark,
  build 15" and "Build 16"). The owner is asked for the two-minute quick check of build 16, not another
  ten-minute run. Nothing has been made pretty yet, on purpose.
- **The budget is known now: about 11 ms of GPU work per frame, counted at full clock, is what the warm phone
  sustains.** Everything in step 3 is to be costed against that (table under "Benchmark, build 15").
- **The desert has been measured on the phone** (quick check, build 25, see "What the phone measured"): 30.00 fps,
  no late frame, no hitch, about 8 ms of work of the 11 ms ceiling, the picture at 1.55 to 1.92 MP.
- **Step 4 has begun: the snow mountain** (`src/world/places/snow.js`, first version in build 28; see "The snow
  mountain"). The start screen's quick check now runs there; `?bench=check&place=desert` is the desert's.
- **Build 54 (2026-12-02): fifteen powers (ten new), every power but the wind limited to 50 m, the prairie made
  cheaper, the governor no longer retries useless knobs.** See "Fifteen powers". Unmeasured on the phone.
- **Build 44 (2026-12-01): flowers live only on a new fifth place, the prairie** (tall dense grass, flower
  drifts, the giant fields); the desert and the snow mountain have none; a lift leaves trees standing. See "The
  prairie". The quick check runs on the prairie. Unmeasured on the phone.
- **Build 41 (2026-12-01): fields of giant dandelions, daisies and sunflowers on both places** (see "Giant
  flowers"). Unmeasured on the phone, like build 36.
- **Build 36 (2026-12-01): the cast pad is a strength meter, flower fields with flying petals on both places,
  four times the trees and four new kinds of plant.** See "Strength, flowers, more plants". Unmeasured on the
  phone: ask for the quick check (3 min now; it starts on the snow mountain, in the flowers).
- **Since build 20 the work has been the powers** (three rounds of the owner's feedback: controls, then how the
  powers act on the world and each other, then "physics pass 3"). See "The powers in the simulation". The
  first quick check came with build 25. Pass 4 and the snow mountain (build 28) are unmeasured: ask again.
- **Step 3 (first biome: the dune desert) is under way** (the owner was told it would be the desert unless they
  prefer another; no answer yet). In place: the map (`src/world/places/desert.js`), the painted look for the
  ground and water (`src/gpu/wgsl/painted.js`), the land's shadow carried across the map by a simulation stage
  (`light`), plants drawn as wind-bent meshes (`src/gpu/plants.js`), dust devils, a storm wall at the rim of
  every map, cliffs that cannot be walked up, and a quick check that runs on the desert. See "The desert".
  **None of the new look has been on the phone yet**: its cost per pixel is a guess until the quick check says.
- Sound (step 5) was started early while waiting; nobody has listened to it yet. Step 4 not started.
  Still wanted from the owner: their character GLB, and how the game looks, feels and sounds on the phone.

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
- **Four render passes and one compute pass per frame**: the clouds marched at a quarter of the size, settled into
  their history (with their shadow map), the main picture, the stretch to the screen. Dynamic resolution is a
  viewport inside fixed-size targets (nothing is reallocated).
- **The clouds** (`src/gpu/wgsl/clouds.js`, `src/gpu/cloudnoise.js`): one layer over the whole world, marched the
  Nubis/Horizon way from a weather map (where clouds stand, what kind) and two small tiling 3D noises made on the
  GPU while loading, plus the simulation's air box (steam, smoke, the cloud a lift or a storm makes). 30/22/15
  steps along each ray (the governor's `clouds` knob), 2 to 3 toward the sun, a different start along the ray
  every frame, settled into a history (reprojected by the cloud's mean distance, clamped to what the new march
  finds around the pixel). The picture holds where along the ray the cloud starts and how deep its mass lies, so
  every shader puts clouds in front of or behind what it draws itself (`cloudsBetween` in `common.js`), and a
  256-texel shadow map round the eye (90 m texels, in world metres) darkens the land under them. The powers act
  on it: a held thunderstorm grows a tower with an anvil and rain shafts, whirls turn and draw it in, the black
  hole winds it into a spiral, driven winds push it, bent time holds it back (`_skyPowers` in `engine.js`, F.sky
  slots listed at the top of `clouds.js`). Each place's clouds are set in `CLOUDS` in `main.js`.
- **Frame pacing**: draw on every second refresh; after a slow frame draw on the very next refresh.
- **The governor steers on work at full clock, not on time** (`src/core/governor.js`, third version, from the
  build 12 and build 15 benchmarks). The phone clocks its GPU down when the load is light, so "time until the
  GPU has finished" sits near 22 to 31 ms whatever is taken away. Work = (GPU busy time from the stopwatch) x
  (clock, read off the `water depth` stage (round 1: now `sim: light`, since water depth rests on dry tiles), whose work never changes: its time at full clock, learned in a burst
  of pure load while loading, over its time now), per frame. Work is kept under a ceiling `cap` of **11 ms: what
  the warm phone sustained on the ladder**. It never goes above that (the aim is what the warm phone can keep
  giving, not what the cool one can). It is lowered when the GPU is busy for more than 80 % of the frame for a
  second (the phone normally holds it at 70 to 75 % at *every* clock, so anything lower means nothing), held
  for three minutes, then creeps back. One late frame costs nothing; four in three seconds with room on the
  GPU start a trial that is judged by whether the late frames stop, and if nothing cures them they are taken
  as coming from outside the game. `tools/tests/governor.test.mjs` plays ten cases on a model of the phone
  built from the ladder. Without a stopwatch it falls back to finish time and learns the idle plateau.
- **See-through layers are counted and capped on the GPU** (after build 15's stutter). The particle stage adds
  up, per kind, how many particles are in view and how much of the picture their cards cover (`census`, read
  back each frame). Three caps: the big soft kinds (spray, flame, smoke, steam) can only live in the first 512
  slots of the pool and lifted water in the next 3072; each kind has a largest size on screen (`particleLook`
  in `src/gpu/wgsl/sim.js`, shared by the stage and the drawing); and new ones are born less freely as the
  cover grows (puffs: freely to 1 screen, none from 2.5; small kinds: freely to 3 screens, none from 5). Big
  puffs also fade out close to the camera.
- **The same load on every frame.** Build 12's run showed frames finishing 8 ms apart while the simulation's
  slow stages took turns unevenly. Now: every stage every frame at level 0; the coarser levels are arranged so
  each frame of the round carries about the same work; the air box does a quarter of itself each frame.
- (Since build 22 there are five powers: ice was added, as a fifth small button on the same arc.)
- **Power controls, second version** (2026-11-30, after the owner played build 18 and said: "I don't like the
  controls for the powers: make it so I can easily choose what ability I want to use, how much of an area I want
  it to cover from a small area to the whole map, and what direction I'm sending that power"). The first version
  (four buttons; tap, hold, hold-still as three forms; aim only by looking) is gone. Now three separate choices:
  **which** (four small buttons, the chosen one stays lit), **how big** (an upright slider, 4 m at the bottom,
  each step multiplying, the top of it the whole map), and **which way** (hold the big cast pad and slide the
  thumb: up is away from the eye; for gravity up is up). A ring on the ground shows the area and an arrow the
  way; faint always, bright while casting. Tap the pad for the quick form; holding grows it for 2.2 s.
  What each does is the table at the top of `src/game/powers.js`; `tools/tests/powers.test.mjs` checks the logic
  and `tools/touch-test.cjs` drives the real controls with touch events. This is a matter of taste: ask again.

## The desert (step 3)
- **Map** (`desert.js`, built by rule in the worker in about 3 s here): a basin 2.4 km across ringed by sandstone
  cliffs in three bands; a slot canyon in the north-west from which a dry riverbed winds down to a dead-flat
  playa in the south-east (the bed always falls, so water poured in runs to the playa); an oasis in the
  south-west (hollow, pool, palms, grass, rock outcrops; the player starts on the rock above it); a dune field
  with crests across the prevailing wind, slip faces just under the angle of repose, crescent bends and gaps;
  one great star dune; a mesa. `node tools/mapview.mjs desert out.png` draws any map from above.
  Besides ground, layers and soil a place may now return `paint` (rock, gravel, cracked mud, how green: for the
  picture only), `plants` (see below), `meta.sky` (sun, three sky colours, haze, exposure), `meta.weather`
  (cloudiness, humidity, gustiness, whether crowns shed leaves in a calm) and springs with a `level`.
- **A spring with a level** wells up only while the water over it stands below that level (a water table).
  The oasis pool therefore neither floods the basin nor stays empty after the player boils or lifts it away.
- **The land's shadow** (`LIGHT` stage, field `Sh` at half the map's fineness): each cell holds the height of
  the top of the shadow over it, handed on from its sunward neighbours (one near, one six cells off) and
  dropping as the sunlight does. Converges in under half a second, follows any change of the sand or the
  sun, costs about 10 reads a cell on a 512 grid. The picture compares it with the ground's height, plants
  with their own height (a palm's crown stands in the sun above a dune's shadow). A second height carries the
  shade of tree crowns, drawn dappled. The same field keeps a smoothed ground height: hollows are shaded
  darker and redder than crests.
- **The painted ground** (`painted.js`; the test grounds keep the plain shader, `?look=desert` forces the new
  one on any map): smooth normals from heights around each vertex; sand with two sizes of wind ripples (the
  fine ones only near, both fade out before they would shimmer), swept smooth on slip faces, where wet and
  where trodden; rock in level bands with dark seams and streaks; pebbly riverbed; cracked playa; sunlit
  sides warm, shade taking the sky's blue plus warm light thrown back by the sand; glints on dry sand, shine
  on wet ground and glass; water with the ground showing through, sky and sun glitter on it, foam where it
  runs; haze that thickens low down and glows toward the sun (`airBetween`, shared by everything drawn).
  Per pixel: 7 field reads + 3 of a 256 px tiling noise (with smaller copies), + 3 near the player.
  Exposure is per place (`meta.sky.exposure`), applied in the last pass.
- **Plants** (`plants.js`): palms (about 340 triangles), scrub and grass clumps (9 triangles), placed by rule
  (`src/world/scatter.js`) and sorted into 96 m chunks; only chunks in view and in reach are drawn (palms
  always, scrub to 430 m, grass to 125 m, shrinking away over the last quarter). All their behaviour is in the
  vertex shader from the fields at their foot: they ride the sand's height, lean and flutter with the wind
  there, burn down with the fuel or canopy and stay charred, glow while on fire, stand in the land's shadow.
  The fragment shader only hands the colour on. Reach is a governor knob (`plants`).
- **Dust devils** (`updateDevils` in `main.js`): up to two, born on open sand ahead of the player, wandering
  with the wind. Each is a push on the wind field (so it lifts sand and bends plants like any wind) and a thin
  see-through column drawn from the same numbers so it shows from afar.
- **The rim of every map is a wall of storm**: within 150 m of the edge the air closes in and the player is
  pushed back, harder the further out. Anything steeper than about 46 degrees gives no footing (rock faces;
  sand never lies that steep), so the cliffs are a wall for anyone on foot; a player lifted over them by
  the gravity power meets the storm instead.
- The map is settled for 48 steps behind the loading screen (sand left too steep comes to rest, shadows
  cross the map). Not in the software test browser (too slow there) unless `?settle`.
- Quick check on the desert: `checkScript('desert')` in `src/game/benchscript.js` (the start screen's quick
  check now runs there; `?bench=check&place=test` is the old one on the test ground).
- Looking at it: `tools/tests/views-desert.js` (standpoints; `&views=start,shore` picks some),
  `tools/tests/desert-powers.js` (fire, storm, steam), `tools/tests/desert.js` (sand at rest, the spring, a
  devil), all through `tools/phys.cjs ... --url "?place=desert&nogov&res=0"`. A step of the full map takes
  about half a second here, so these are kept short.
- A trap that the desert exposed: the simulation's read-back of "what is under the player" was first asked about
  the map's corner (cliff top here, sea on the test ground), so the player began 80 m up. `sim.jumpTo(x, z)`
  now points it at the right spot and lets the answers already on their way pass; the benchmark's jumps use it.
- Not done yet for the desert: sound has not been listened to; the figure does not take the land's shadow;
  no time of day; trunks cannot be bumped into.
- The desert's prevailing wind is 6.75 m/s on purpose: just under the 7 m/s that lifts sand on the flat, so sand
  streams only where the land speeds the air up (measured after 10 s: a quarter of the dune field over 7 m/s,
  crests at 9, about 700 m3 of sand in the air; at 5.8 m/s it was 2 % and next to nothing).

## The powers in the simulation (reworked with the second controls)
- A power's area has full strength over its inner half and eases to nothing at its rim (`areaOf`), so the ring
  on the ground is where it ends. A radius of 100 km stands for the whole map.
- Wind: inside the area the air is *driven toward* a speed and direction (12 to 45 m/s), not pushed by a force:
  the same storm whatever the size. Thumb still: a whirl, fastest a third of the way out. Fire sent one way adds
  a draft of 13 m/s that way, so the fire runs with it.
- Water: depth per second falls with the size of the area (a pour at 10 m, a cloudburst over the whole map: about
  2 mm a second). Sent one way, the water in the area is pushed that way hard (a surge).
- Gravity: a fourth form, pulled any way: up (lifts), down (crushes), or sideways. **Sand and snow slide under a
  sideways pull** as if the ground were tilted. Where gravity has been changed, each pair of cells reads it at the
  side they share, so both work out the same slide: without that, pulled sand lost 1.2 % of its volume.
- Each power shows itself wherever it acts, whatever the ground: dust streaks in a hard wind, flames, falling
  water and spray, motes lifting. Fire leaves a scorch on any ground. Plants float up, sag or are dragged over
  when gravity is changed (they read the gravity field at their foot).
- `tools/tests/powers-phys.js` measures all of this on the small map.

### Interactions, upgraded (2026-11-30, after the owner played build 20)
The owner: controls "perfect"; but "the gravity is still not strong enough when things gather, same for the crush:
things should crack and crush under gravity, even trees; the ground should also [dent] based on the strength I'm
using; sand should also pile up and move based on the power I used; same for the water I spawn in, it should react
to my powers; heat should interact with water to evaporate it; same for wind making fire stronger; and the whirl
doesn't whirl anything." What was done, each measured in `tools/tests/interact.js` (numbers from the small map):
- **Whirls are worked out directly, not on the wind's grid** (`whirlAt` in `SIM_COMMON`). A 15 m whirl turns
  fastest 5 m from its middle; the wind grid has 12 m cells and held none of it, which is why "the whirl did not
  whirl anything". Now every stage that feels wind adds the whirl's air itself: sand is picked up and carried
  round; the *loft* field rises in the core, so sand, snow, leaves and lifted water climb the column (40 m);
  water under it is drawn up (`spoutOf`, a waterspout) and what stands turns at 4 m/s; fire is fanned and
  turned; plants lean round it; the player is swept along and lifted. Dust devils are the same thing, small.
  The game hands the simulation up to four whirls (`world.whirls`), and the picture draws a column for each,
  tinted for dry ground, water or fire.
- **What hangs in the air is moved by the wind only, and by a whirl's turning only** (not by its indraft, not by
  a gravity point's pull). The way air-borne sand is moved cannot pile it up where a flow converges: a gather
  lost 3.8 % of the map's sand that way. What gravity gathers now travels on the ground (exactly kept).
- **Gather** (`GRAVITY`, mode 2): a hard pull along the ground all round (12 to 34 m/s2), gravity upside down
  only in the middle third. Sand streams in, towers up in the middle (+16 m while held) and is left as a mound
  (+6 m after letting go; sand kept to 0.02 %). Water does the same through its own flow.
- **Crush**: the ground can now change. `G` is the ground as it is now (the map's ground less what has been
  pressed out of it), written by the ground-state stage and read by the sand stage in place of the map's own;
  `E` holds the marks (cracked 0..1, pressed down in m, flattened 0..1). Heavy gravity presses soft ground
  into a hollow up to as deep as the strength used (5 m in sand, 1.5 m in hard ground), cracks hard ground
  (drawn as a web of cracks that widen), and flattens what grows: palms are thrown down, grass pressed flat,
  crowns broken. It is read from the power itself, not the coarse gravity field, so small craters are sharp.
  All of it stays until Reset. What the game reads back for the camera and aim includes the hollows.
- **Wind feeds fire** (ground-state stage): fanned, a fire catches faster, burns hotter (up to 1230 degrees
  instead of 950) and eats fuel sooner; only a small flame is blown out. Same fire, 10 s: still air 42 cells
  burning and 11 m reach; in a 16 m/s wind 130 cells and 62 m.
- **Heat on water**: it boils off over a few seconds (937 m3 in a hollow: half gone after 2 s, gone after 5),
  the surface seethes white, steam rises (and feeds the clouds as before). The oasis spring now wells up
  slowly (minutes), so the pool can be boiled or lifted away and seen to come back.
- **Wind on water**: the wind's drag on water is nearly five times stronger; a gale tears spray off it; over
  water the wind power lifts droplets, not dust.
- Stronger all round: lift 3 g, crush 5.5 g, sideways pull 26 m/s2; particles drift with a sideways pull; a
  strong pull takes the player's footing; a storm sweeps the player along.
- Sliding sand raises dust; the big soft particles are born a third as fast, so the count of what they cover
  keeps up (the cap had been overshot when a pool boiled).

### Physics pass 3 (2026-12-01, after the owner played build 21)
The owner: "Make the crush not work after 50 meters but make the physics of it even better. I want the wind to
overlap and interact when forced against each other, and the swirl isn't still correct, refine it. The gather as
well: after holding on the gather for a bit it should form a black hole, but only if the gather hole is smaller
than 5 meters, and the black hole should suck in everything, even the trees, for a bit before leaving a wide hole
where a bunch of stuff is gone, even sand and whatever other elements are around. The powers are not interacting
enough yet. The fire doesn't look right: give it a better look and make it more interactive with the other
elements. Also add ice abilities: the ice should melt from heat and shatter under gravity. Wind should also shape
out the sand and move water out of the way." Measured in `tools/tests/pass3.js` (small map):
- **Winds a power drives are worked out directly** (`powerWind` in `SIM_COMMON`, like the whirls): inside a
  stream's area the air is the stream's, at the fineness of whoever asks (sand cells, particles, plants). Before,
  a 15 m wind was one or two cells of the wind grid and a 4 m one often none. Streams that overlap count by how
  firmly each holds; what they cancel of each other goes up and churns (`clash`). **A wind let go blows on for
  five seconds**, dying away, so a second can be sent against it. Two 35 m/s winds head on: each scours its own
  ground (-0.6 m) and a ridge is thrown up where they meet (+1.1 m).
- **What hangs in the air is moved cell to cell by what crosses each side** (flux form, in the sand stage): what
  leaves one cell is exactly what the next receives, so nothing is made or lost however winds meet or part. It
  replaced "look back up wind and take what is there", which lost a fifth of what a wide storm lifted (where the
  air slowed down) and, once corrected for that, made sand out of nothing where two winds met head on. Both
  cells that share a side work out the wind at the same spot (grid wind + driven winds + whirls' turning).
  At most 0.45 of a cell crosses a side in one step, so air-borne sand travels at up to 40 m/s with the
  simulation every frame, 20 in turns of 2, 10 in turns of 4 (the particles that show it fly at the wind's own
  speed). Nothing leaves a cell that is under water (there the sand rides the water) but it may be blown in.
  Measured: a 90 m storm of 40 m/s for 6 s moves 10,000 m3 of sand 110 m down wind and keeps it to 0.003 %;
  two 35 m/s winds head on scour their own ground (-0.6 m) and throw up a ridge where they meet (+1.0 m),
  sand kept to 0.007 %. A heavy load is dumped close by: a wind leaves a trench where it blew (-1.6 m) and a
  bank just down wind (+0.9 m). How high things hang, and lifted water, still drift the old way.
- **Wind shoves water aside**: drag on water nearly three times stronger again. A 40 m/s wind over the pond:
  0.85 m of water down to 0.23 m on the windward side, 1.06 up to 1.72 m on the lee side.
- **The whirl is a funnel** for what it carries (`funnel` in the particle stage): particles are drawn to a wall
  that is narrow at the ground and widens with height, carried round it and up, instead of converging on the
  axis into a straight jet. The drawn column follows the same shape.
- **Crush reaches 50 m at most** (`CRUSH_REACH`), wherever the slider stands, and is always at the aim. It now
  pushes the ground up in a rim round the hollow (+1.4 m round a 3.3 m hollow in sand), squeezes water out from
  under it, snuffs fire, throws up dust (most at the rim), shatters ice, and shakes the view.
- **The black hole**: a gather held for 2.2 s on an area under 5.2 m collapses (`HOLE` in `powers.js`). For 7.5 s,
  whatever the thumbs do, it pulls from 46 m (65 m/s2 near it, gravity upside down close in): sand streams in and
  is swallowed near it (`swallowOf`: sand, snow, leaves, ash, water, ice, what hangs in the air), plants are torn
  out for good (the fourth mark in `E`; drawn stretching into it), fire goes out, particles spiral in and are
  gone, the player is dragged. The ground under it goes too, deeper the longer it lasts: an 8 m deep, 45 m wide
  hole and 14,000 m3 of sand gone on the small map's dunes. It ends in a flash. Sand and water are destroyed
  here on purpose: the one place the simulation does not keep what it has.
- **Ice, a fifth power** (brush kind 5). Thumb still: ice grows over the area up to a set height (it is solid: it
  is part of the surface everything stands on and flows round), and the ground is driven to -45 degrees, so water
  there freezes too and no fire lives. Slid: a wall thrown up from the aim, three times as long as the area is
  wide. Tap: a burst. Heat melts it into water (0.7 m in 3 s, with steam); warm air melts it slowly (minutes);
  heavy gravity shatters it (`shatterOf`) into rubble that lies as snow, with shards flying; a black hole
  swallows it. There is little grip on it. Rime shows where the ground is bitterly cold.
- What rises of itself (flame, smoke, steam) leaps up where a power makes things light and is pressed flat where it
  makes them heavy; flames and embers caught in a whirl live long enough to climb it (a whirl of fire); ice is a
  lid on the sand under it.
- **A trap worth remembering**: a number handed from the vertex to the fragment shader to say "which shape" must be
  marked `@interpolate(flat)`. Left to be blended across the card it arrived as 4.9999995 on most pixels, the
  test `== 5.0` failed, and the flames were drawn as plain white glow in a screen-door pattern. (Shapes 1 to 3
  had been going through the same lottery.)
- The cloud container restarts the session if it is starved: three test browsers at once did it. Tests now run
  two at a time from a script in the background, and unfinished work is committed to the branch first.
- **Fire's look**: flames are tongues cut out of noise that streams upward (wide at the foot, drawn to a point,
  white-yellow at the heart, red at the edge), standing the way they rise and leaning with the wind, some of
  them high where the fire is fierce; the glow on the ground flickers. Steam rises where heat meets ice.

### Physics pass 4 (2026-12-01, after the owner played build 25)
The owner: "the physics of it is still off. I want the wind to move the sand, the water and everything else
involved; it should also collide with each other and disrupt each other if they are going opposite directions; and
the fire should just be particles, not really animated, it doesn't look good animated; the fire should leave soot
behind as well, at least fully burn down the trees, and turn sand into glass at high temperature that can be
shattered by gravity back to sand; and the lift should lift everything off the floor, even tree roots and sand and
water, and it should distend the land, at least under 10 meters. Work on the next biome as well."
Measured in `tools/tests/pass4.js` (small map):
- **Gravity is worked out exactly at each spot while a power changes it** (`gravityAt` / `gravityWant` in
  `SIM_COMMON`; the flag is `U.sun.w`). The gravity field has 12 m cells: a lift, gather or pull a few metres wide
  fell between them and did nothing to sand or water (which is why "lift" lifted nothing on small areas). The
  field still carries the easing back to normal after release, and the clouds still read it.
- **Lift**: draws the land itself up into a dome (`lightAt`; up to 9 m where the area is under about 10 m wide:
  5.5 m at 8 m radius; lower over wider areas: 4 m at 50 m), cracks it, and pulls what grows there out by the
  roots (plants have roots now; they hang at their own heights while lifted and lie fallen afterwards). Sand,
  snow, leaves and water are lifted as before, now also on small areas. The dome stays; a crush flattens it.
- **Wind digs three times as fast in a storm** (2.4 m in 3 s at 45 m/s), and where winds clash the clash itself
  tears things up (sand, snow, leaves; water thrown into the air: 640 m3 from the pond in 3 s). Wind's drag on
  water is half as strong again. A wind let go lingers 8 s, a whirl 6 s. **A whirl with a wind blown through it
  is weakened by it** and, once let go, carried off (`powers.js`).
- **Fire is plain particles**: many small glows, yellow when new, orange, then red as they die (the tongues of
  pass 3 are gone: "it doesn't look good animated"). Flames rise into the crown where a tree burns.
- **Fire burns trees down**: a crown burns away in about 6 s, then the trunk is a charred stump (plants: `burnt`
  from char and what is left of the crown). **Soot**: ash falls out of the smoke down wind, a thin fall of it
  blackens the ground, thick ash is grey; char shows fully on sand too.
- **Glass**: heat above 1000 degrees fuses dry sand (as before); **heavy gravity breaks it back to sand**, with
  shards and cracks. Its look is darker and mirrors the sky.
- Flags (`U.extra[3].yzw`, `U.sun.w`, `U.rainAt.w`) tell the stages when there is no whirl, driven wind, lift,
  gravity power or heavy gravity anywhere, so that they do not loop over the powers on every cell.
- The benchmark's stopwatch table had counted frames without the reference stage at full clock (build 25's
  "as work at full clock" column is too high for every stage; the minute table and the governor were right).

## The snow mountain (step 4, first version)
- **Map** (`snow.js`): a glacial valley climbing from the south-west (18 m, below the snow line: turf, scree, a
  stream, pines) past a frozen lake behind a moraine (121 m; the start is on the moraine) to a cirque under the
  peak in the north-east; ridges to about 650 m. Freezing begins 70 m up (`airTemp` 5, `snowLine` 70). Snow lies
  deepest on gentle ground and on the lee of the ridges (ready to slide), none where it is too steep (rock).
  A place may now give `ice` (ice lying as it opens: the lake is a slab of ice), a `palette` for its bare land
  (rock, earth, sand, gravel, turf: the frame's `pal`; the desert's colours are the default), the colour of its
  storms (`sky.dust`: white here) and of its torn leaves.
- **Pines** (`plants.js`): parts 4 and 5 behave as a palm's trunk and fronds (burn down, are uprooted, are torn
  out by a black hole), with their own shape, stiffness and colour, and snow on the boughs where it is cold.
- The ground shader gives snow the big wind ripples, light past the edge, sparkle, and drifts on the lake ice.
- The prevailing wind is just under the 5 m/s that moves loose snow on the flat, so it smokes off the ridges.
- Not done yet: cornices as shapes, falling snow tuned, avalanche tracks, the stream checked over minutes,
  sound, a route for the full benchmark. Only looked at here; **not yet on the phone**.

## The simulation (src/gpu/wgsl/sim.js), one step = 1/30 s
Fields over the whole map (1024 x 1024, 3 m cells) unless noted; rgba16float unless marked r32:
`ground` r32 (static) | `H` r32 solid surface | `D` r32 water depth | `V` water velocity, ice, depth again |
`F` water outflows | `L` sand, snow, leaves, ash | `S` wetness, temperature, fuel, fire | `X` char, crown leaves,
glass, grip on sand | `A` in the air: sand, snow, leaves, embers | `M` sand sliding, snow sliding, loft height,
lifted water | `wind`, `grav` at 256 x 256 | `C` air box 96 x 96 x 24 (vapour, cloud, smoke, light), spans twice
the map | `K` sky map (rain, cloud shadow) | `Fi` fine window 512 x 512 at 0.25 m following the player
(footprints, ripples, brushed) | `cover` (what lies on the ground less how far it was pressed down, read back twice a second) | `G` r32 the ground as it
is now | `E` marks pressed into it (cracked, pressed down, flattened) | `Sh` light at half fineness (shadow top, its height
over the ground, smoothed ground, crown shade) | particles 65,536.
Stages: gravity, wind, water flux, water depth, sand and snow, ground state, clouds (every 4th frame),
rain and shadow (every 4th), fine detail, cover (every 4th), light, particles, probe (reads fields at the player and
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
  `?bench=quick` runs a short benchmark, `?bench=check` the two-minute quick check. `tools/bench-dry.cjs [full|check]`
  rehearses a whole benchmark script in fast motion without drawing (every segment reached, every power form
  cast, report written).
  `tools/levels-test.cjs` steps through every quality level at odd page sizes (see the build 14 error below).
- Physics tests passed on the lab map: water pools level and spills over the lowest lip into the channel; sand is
  conserved exactly at rest and to 0.05 % under a 50 m/s wind, and moves down wind; fire spreads about 1.1 m/s
  down a 5 m/s wind and hardly up wind, and does not cross soaked ground; a gravity slam starts a snow slide
  that stops again; reversed gravity lifts water and returns it (the test area touches the sea, so its 3 %
  "loss" is not a clean measure); a jet cuts a channel a metre deep in a dune and no sand is lost; a pool settles
  flat to 1 cm in 15 s. All of these were rerun after the move to 16-bit fields, and again for build 16 at
  schedule level 1 (the default now), with the same results; fire also at levels 0 and 2.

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
### Benchmark, build 15 (16-bit fields, governor on work, ladder), 2026-11-30, full screen 3086 x 1440 at 120.5 Hz
- Yardsticks learned while loading: reference stage (`water depth`; round 1: now `sim: light`) 0.52 ms at full clock; one load unit 0.098 ms.
- **The ladder, cool:** no late frames up to 24.8 ms of work per frame (work = ms at full clock); late from 27.7.
  **The ladder after nine minutes:** the phone had capped its top clock at about half; no late frames up to
  13.1 ms of work, late from 15.0. So: **ceiling 11 ms** (`cap`), aim to fill 80 % of it.
- The phone holds its GPU busy for 70 to 75 % of the frame at every clock and clocks up only above that.
  Seen clocks between about 30 % and 100 % of full. "GPU finished" later than 33 ms made the next frame late
  only 24.7 % of the time, and never below 33.2 ms: finish time is not the thing to steer on.
- **What the plain build costs, in ms of work at full clock** (2.84 MP picture, simulation every frame):
  about 7.9 in all. Simulation 4.2 (sand and snow 1.95, ground state 0.56, water depth 0.52, water flux 0.35,
  wind 0.16, the rest small); the picture pass 1.35 per megapixel; the stretch to the screen 0.89 (at 4.44 MP);
  clouds pass 0.24. With the simulation in turns of 2 (now the default): about 6.
- **Budget for step 3**, out of 11: simulation 3, picture 5 (at 2 to 2.4 MP: so the real look has about twice
  the plain look's cost per pixel to spend), clouds 0.5, to the screen 0.7, particles 0.8, in reserve 1.
- **Fault 1: 62 hitches of 100 to 533 ms in six seconds (03:07 to 03:13)**, where the route pours water on
  sand and then heats it. Steam puffs and wet-sand spray stacked dozens of see-through layers over the whole
  screen. Reproduced here (`tools/tests/steam.js`: drawing that frame took the software GPU over ten minutes).
- **Fault 2: the governor wavered (66 changes).** It took "busy for more than 62 % of the frame" to mean "no
  faster clock left"; the phone sits above that all the time. It lowered its ceiling to 6 to 7.7 ms at a third
  of the clock and stepped quality down and up in turns. Late frames outside the stutter were few.
- Also: the `cover` stage was far too slow for what it does (texture reads inside loops of unknown length).
### Quick check, build 44 (the prairie), 2026-12-01, page 2746 x 1093 at 59.9 Hz
- 163.7 s, 29.99 fps, 2 late frames (0.04 %), 1 hitch (83 ms, a particles trial). GPU at work 21.3 ms a frame
  (64 %) at a clock of 42 to 52 %: work at full clock 10.8 ms, at the 11 ms ceiling.
- **Only by giving up sharpness**: 0.75 MP (the lowest step) 95 % of the time; plants knob at 2, simulation in
  turns of 4. The picture pass: 13.6 ms as it ran, 6.9 ms at full clock, at 0.79 MP: about 9 ms per megapixel
  (the desert: about 2). The start view was worst: 16 ms of work on average, 25.8 in its busiest second.
- Simulation 4.0 ms as it ran (sand and snow 2.15, water depth 1.09); the new flower and grass stages cost little
  (0.18, 0.06, 0.03, 0.20 ms as they ran).
- The governor flapped on the particles knob (17 trials in a minute, each "saved nothing"): fixed in the next build.
- Triangles at the end 331k (plants at level 2).

### Quick check, build 25 (the desert, every power), 2026-12-01, page 2746 x 1093 at 59.9 Hz
- **155.8 s, 4674 frames, 30.00 fps; no late frame; no hitch over 50 ms.** Frame interval p99 33.4, max 33.5 ms.
  Page work 1.27 ms. Only 5 quality changes. See-through cover at most 3.2 screens (0.13 % of frames over 3).
- GPU busy 58 % of the frame at a clock of 41 %; **work about 8.0 ms at full clock** (ceiling 11; the governor
  fills to 8.8). Resolution 1.92 MP for 29 % of the time, 1.55 MP for 71 %.
- By part, in ms of work at full clock per frame (the table's own second column was wrong, see pass 4; these are
  its first column x 0.41): simulation 3.85 (sand and snow 1.93, i.e. **3.9 per run**, twice what it was in
  build 15; ground state 0.50; water depth 0.40; wind 0.25; particles 0.21; water flux 0.18; light 0.14), the
  picture 3.4 at 1.66 MP = **2.0 ms per megapixel** (the plain look was 1.35), to the screen 0.6, clouds 0.2.
- What it says: the stutter and the wavering are gone; the painted look costs half as much again per pixel as
  the plain one; the simulation is over its budget of 3 because of the sand stage. Candidates there: the loops
  over whirls and driven winds on every cell (now skipped when there are none), the five loads for what is in
  the air, the branch for it. Measure before cutting further.
### Build 16: what was changed in answer
- See-through layers counted and capped (see Decisions). The steam test now ends with 2.1 screens of puffs and
  1.5 of sand in view, and runs in under a minute here.
- Governor, third version (see Decisions). The simulation now starts in turns of 2 and its every-frame level
  is the last thing spare capacity is spent on.
- `cover` rewritten with 4 fixed reads per coarse cell; sand-and-snow stage's reads written out; the canvas is
  capped at 3.0 MP of backing store; the ground is drawn near pieces first with back faces culled.
- **Wind and gravity run every frame at every level.** With the wind taking turns (as it did in builds 12 to 15
  at the coarser levels) fire ran 40 % faster down wind at level 1 and crossed soaked ground; at level 2 the
  wind's pressure went unstable and temperatures ran away. Found by the fire test once level 1 became the
  default; the two stages cost under 0.2 ms together, so there was never anything to save. The wind's pressure
  speed is also limited to half a cell per step. Lesson: **run every physics test at every schedule level**
  (`--url "?place=lab&nogov&sched=N"`); `?schedx=stage:period:phase` moves one stage for bisecting.
- The benchmark has a **quick check** (start screen, or `?bench=check`): a little over two minutes, no ladder,
  only the places that went wrong. Reports now give the see-through cover per part of the route and say for
  each hitch whether the page, the GPU (and which part) or neither was busy.
### Quick check, build 222 (the prairie), 2026-12-03, page 2746 x 1093 at 59.9 Hz
The first phone measurement since build 44, after flight, the big world, villages, people, animals and the ten
sessions' far look and dense clouds.
- 221.7 s, 29.75 fps, 69 late frames (1.05 %), **43 hitches over 50 ms** (build 44: 1). GPU at work 24.4 ms a
  frame (73 %) at a clock of 66 to 85 % (build 44: 42 to 52 %): **work at full clock 17.4 ms** against a ceiling
  of 11, which the governor lowered to 8.1 by the end (build 44: 10.8).
- **Everything at its floor**: 0.75 MP 92 % of the time (mean 0.80), particles at a quarter 93 %, simulation in
  turns of 4 91 %. 30 fps held only because the phone clocked its GPU up.
- By part, ms per frame as it ran | at full clock: **the picture pass 15.43 | 11.18** (build 44: 13.6 | 6.9 at
  0.79 MP: +4.3 ms at full clock at the same size); clouds pass 1.85 | 1.30; cloud history 0.41 | 0.28; to the
  screen 0.97 | 0.67; simulation about 6.0 | 4.2 (sand and snow 2.02 | 1.40 on a prairie, water depth 1.12 |
  0.75, ground state 0.94 | 0.65).
- Hitches: three are page work when the window moves while flying (104, 80 and 57 ms); most of the rest are the
  far view while flying at 300 m across the map (03:29 to 03:43: GPU at work 33 to 39 ms, picture 25 to 30), and
  the start view (41 ms of GPU work in the first two seconds). The flight leg ran 4.3 % late.
- The "what each part of the picture costs" table is not usable: grass -44.4, plants -28.1, flowers -10.7,
  terrain +31.0 ms. It times start-of-frame to GPU-finished, which moves with the phone's clock when a part is
  switched off (see build 12 and 15: finish time is not the thing to steer on). It also leaves out clouds, far
  land, far light, far groves, people, animals and villages.
- At the end: 1 village awake, 9 houses, 14 people, 35 animals; draw calls 395, triangles 684k, ground pieces 438.
- What it says: the new look costs about 60 % more per frame than build 44's, and the phone pays for it with
  sharpness. Next: cut the picture pass back (the ground first), spread the window move's page work over
  frames, make every new cost governable, and measure parts by GPU work at full clock.

## Strength, flowers, more plants (2026-12-01, after the owner played build 28)
(Since build 44 the flowers described here grow only on the prairie: see "The prairie". The mechanism is unchanged.)
The owner: "Refine the physics even further, and trees as well: make more of them, more density, different plants
as well, like flower fields I can move with the wind, with petals flying in different directions; make sure the
flowers are biome specific, like dune ones and the snow ones for now; the flowers should reflect the environment and
should also be highly dense and interactive with the powers. I want the flowers moving in the wind to look like a
painting, with the thousands of petals flying with the wind when I control them too; otherwise they are natural
flowers unless moved by strong winds or other powers. And also make it so the controls for the powers all have
meters where the further I flick forward the more of the power is used, for the slower the less, and so things
barely move or just smoke, etcetera, for all powers."
- **Strength meter** (`touch.js`, `powers.js`): how far the thumb slides on the cast pad is how much of the power
  is used: nothing just past the still zone (the dashed ring, a third of the pad), all of it 1.35 pad radii from
  where the thumb landed (`FULL`). The ring round the pad and a percentage over it show it. Held without sliding
  (whirl, heat, pour, gather, freeze) it builds up over 2.2 s as before. A quick flick is as strong as it was long;
  a plain tap is all of it. Ranges: wind 3 to 45 m/s, whirl 6 to 50; heat 40 to 3500 degrees a second (under about
  a tenth nothing catches: the ground warms, what could burn smokes, flowers wilt); water 0.02 to 1.35 m/s; lift
  0 to 3 g, crush 0 to 5.5 g (under a tenth nothing is pressed), pull 0 to 26; gather 4 to 34; ice 0.01 to 1.5 m/s
  and its height in proportion (the brush's mode carries the strength: a touch is frost, about -4 degrees, all of
  it -45). Benchmark casts may say `str`. Keyboard: 6 to 9 set it while an arrow key gives the direction.
- **Flowers** are a field of their own, `B` (how thickly they grow, petals left, scorched, frosted), from the
  map's new `bloom` (Uint8, n x n), and three ways of showing them that agree with each other because each
  clump's place, size and colours follow from whole-number hashes of its cell (`FLORA` in `wgsl/sim.js`, shared
  by the simulation and the ground shader):
  1. `flowers` stage, every 4th frame: what tears petals off (wind over 9 m/s: a full storm strips a field in two or three seconds, a wind of 15 in 15; clashing winds, a whirl, lift,
     crush, sideways gravity, the black hole, fire, running water, frost), heat that wilts (to a half) and fire
     that chars, a power's cold that frosts (they are hardened to their own climate), regrowth (petals in about
     80 s of calm; wilted ones recover, faster when watered; charred ones only when watered). Cells without
     flowers return at once, so it costs next to nothing over most of the map.
  2. `flowers near` stage, every frame: a square of 192 x 192 cells of 0.36 m that follows the camera (its middle
     15 m ahead), one clump per cell, written to a buffer the picture draws from (`src/gpu/flowers.js`): foot,
     size, lean (the wind passes over a field in waves: `floraLean`), flattened, lit, petals, scorch, frost, on
     fire, colours, weightlessness. The drawing reads no fields at all. Three meshes by distance (three flowers
     with petals as kites, two plain ones, one head: 54, 15 and 3 triangles); tiles of 16 x 16 cells that grow
     nothing or are out of view are skipped; the governor's plants knob shrinks the square.
  3. Beyond the square (and faintly under it) the ground shader paints them (`painted.js`): each clump a dab,
     then strokes of one colour about a metre across, then a wash of the field's mixed colour, leaning with the
     wind like the flowers. Right at the feet a dab is the plant's leaves instead.
  **Petals are particle kind 11**: born where flowers still have petals and something tears at them (and one now
  and then on a breeze), each its own way at first, then with the wind; coloured as the flowers are there; they
  lie where they land and are picked up again; one that drifts into fire is gone. Slots under 20000 never become
  petals. A place gives `meta.flowers` (three petal colours, the middle, stems, how cupped, head size, height).
- **Desert**: desert gold, sand verbena magenta, cream primrose; carpets round the oasis and along the wadi,
  drifts over the thin sand between the dunes (130 ha). **Snow mountain**: gentian blue, rose, crocus violet,
  small cups; alpine meadows low down and flowers coming up through the snow on the valley floor and round the
  lake, the start among them (55 ha). The lab has a meadow of them for `tools/tests/lab-flowers.js` (all pass:
  a breeze keeps the petals, a storm strips them with over a thousand in the air in view, a touch of heat wilts
  without fire, water brings them back, frost, thaw, lift, crush, regrowth, fire).
- **More plants**: palms 265 to 1400 (a thick grove and a line down the wadi), new thorn trees (335), aloes,
  a belt of reeds round the pool (16,000), more scrub; pines 2,600 to 10,700 with young ones among them, juniper
  shrubs (5,700). Palms and pines beyond 90 m and 200 m are drawn with plainer meshes (`FAR` in `plants.js`).
  Parts 6 and 7 are a thorn tree's trunk and crown (behave as a pine's), 8 an aloe and 9 a shrub (behave as scrub).
- **Triangles went up**: about 650k to 900k in the heaviest views here (plants up to 400k, flowers about 200k),
  where build 28 was near 300k. **Not measured on the phone**: the quick check (now 3 min, with a flower scene
  on both places) is what says whether it fits; if not, the first cuts are the flower square (plants knob), then
  grass density.
- Smoke now rises from fuel that is hot but has not caught (the "just smoke" end of the heat power).

## Giant flowers (2026-12-01, asked for with build 36)
(Since build 44 the giant fields are on the prairie only, six of them: see "The prairie". The mechanism is unchanged.)
The owner: "Also add giant dandelion puffball fields that I can blow away, same for giant daisy and sunflower
fields, away from each other."
- **Kinds of flower**: the map may give `bloomKind` (Uint8, n x n) beside `bloom`: 0 the place's small flowers,
  1 giant dandelion, 2 giant daisy, 3 sunflower. It is a picture of its own that never changes (`sim.tKind`,
  r8, read cell by cell). `src/world/giants.js` makes round fields with ragged rims; a place lists them (`GIANTS`
  in `desert.js`, `snow.js`, `lab.js`): the ground in a field is cleared (hardly any sand or snow, green turf, no
  trees or scrub) and the small flowers keep a few metres off.
  Desert: dandelions south of the oasis (900, 2470), daisies west of the start rock (520, 2300), sunflowers
  beyond the palms to the north-east (1190, 2010). Snow mountain: dandelions just below the moraine (1329, 1883;
  180 m from the start), daisies further down (1060, 2099), sunflowers where the valley turns green (900, 2440).
  Each about 1 to 1.7 ha, 350 m or more from the next.
- **How each holds on** (`floraHold` in `FLORA`): a dandelion's down starts to go at 8 m/s and is gone in three or
  four seconds of a 13 m/s wind (at once in a storm), back in a minute; daisies as the small flowers (9 m/s,
  slowly); sunflowers from 11 m/s, slowest. Everything else (heat, fire, water, frost, lift, crush, black hole)
  acts on them as on the small flowers, through the same field `B`.
- **Drawn** from a second square of their own (`giants near` stage, `sim.giantBuf`): 128 x 128 cells of 1.3 m
  (166 m across, its middle 44 m ahead of the eye), one giant to a cell, so they stand tall out to about 100 m;
  beyond that the ground shader paints them (a dab each with its middle, then strokes, then a wash) and under them
  it paints leaves. Sizes in `GIANT_TALL` / `GIANT_HEAD` (dandelion 2.6 m with a ball of down 1 m across, daisy
  2.2 m, sunflower 4.2 m with a head 1.4 m across). Meshes in `flowers.js` (three levels of detail each; the
  mesh's kind is in its vertices and the shader drops entries of another kind, so one buffer serves all).
  A sunflower's head faces the sun, a daisy's leans toward it; a puffball thins and draws in as its down goes.
- **Seeds and petals** are particle kind 11 with their own number saying what they are (0 to 2 the place's flower
  colours, 3 a dandelion's seed: a white tuft on a stalk that hardly falls, 4 a daisy's petal, 5 a sunflower's).
- `tools/tests/lab-giants.js` (all pass): a breeze leaves the down on; a 13 m/s wind clears the dandelions and
  leaves daisies 70 % and sunflowers 90 % of their petals; a storm strips all three; the down grows back.
  Pictures: `tools/tests/giants-views.js` (`shots/giants-*.png`, `shots/snowgiants-*.png`).
- The quick check has a dandelion scene on both places (it is about 3.5 min now). Triangles in the giant fields'
  views here: 600k to 860k in all. **Not measured on the phone.**

## The prairie, and flowers nowhere else (2026-12-01, asked for with build 41)
The owner: "Never mind, actually make the flowers a map-only one: make it its own biome called prairie, with a bunch
of flowers and tall, very dense grass, but get rid of it for everything else: no more flowers for other biomes. And
also make the lift not pick up trees any more."
- **The prairie** (`src/world/places/prairie.js`, a fifth place; card on the start screen; the quick check runs
  there now, `checkScript('prairie')`): rolling grassland 31 to 72 m, a summer afternoon, a steady 5.5 m/s wind.
  Tall grass over the whole map; small flowers (bluebonnet blue, paintbrush red, coreopsis yellow) in broad
  drifts and a carpet round the start; six giant fields, two of each kind (`GIANTS`: sunflowers 150 m ahead in
  the opening view at 1642, 1454; dandelions at 1830, 1700; daisies at 1290, 1300; one more of each further
  out); three ponds held by springs, with reeds; six rocky knolls; thorn trees alone and in groves.
- **The desert and the snow mountain have no flowers any more** (no `bloom`, no `bloomKind`, no `meta.flowers`;
  their flower and dandelion scenes are out of the quick check). Their new trees and plants stay. The lab keeps
  flowers, giants and a belt of tall grass, for the tests.
- **Tall grass** is not scattered when the map is built (it covers nine square kilometres): the map gives `tall`
  (Uint8, n x n: how tall it grows; it is the second number of the kinds picture `sim.tKind`, now rg8 and read
  smoothly). Three things show it:
  1. `grass near` stage, every frame: a square of 256 x 256 cells of 0.3 m round the eye (77 m across, its middle
     22 m ahead), a clump to every cell, written in the flowers' form (`sim.grassBuf`), kind 4. Height from the
     map (0.2 to 1.65 m; shorter among flowers, short turf under the giants), what is left of it from the fuel
     on the ground (a fire burns it to black stubble: char), its lean from the same waves of wind the flowers
     lean in, and round the player's feet it is pushed aside and trodden.
  2. `flowers.js` draws it with the flowers' pipeline (a third square; meshes of eight bent blades, seven
     slivers, four broad ones by distance). Colours from `meta.grass` (green, dry) in swathes by `flNoise`.
  3. Beyond the square the ground shader paints it: the same swathes of colour, and the wind's waves as paler
     bands passing over. Under the clumps it paints their shade.
  Loose dry grass lies on the ground as the "leaves" layer, so a storm lifts chaff (`sky.leaf` is straw here).
  Everything burns: a fire with a wind behind it crosses the prairie. Ponds and knolls are the only breaks.
- **A lift no longer pulls trees out.** The third mark (`E.z`) now has two ranges: a lift raises it to 0.45 at
  most (small plants, flowers and grass come loose and hang), and only heavy gravity takes it past a half, where
  trees fall (`felled` in `plants.js`; crowns thin by the same measure). The lift still lifts sand, snow, water
  and the land's dome. `tools/tests/lab-grass.js` (all pass): grass drawn, burnt away by fire, a lift held 8 s
  leaves mark 0.45 and whole crowns, a crush fells them.
- Triangles in the prairie's views here: 550k (tall grass alone) to 890k (flowers, giants and grass together).
  **Not measured on the phone**: the quick check is what says. First cuts if it does not fit: the plants knob
  (it shrinks all three squares), then `near`/`mid` in `flowers.js`.

## Fifteen powers, 50 m, a cheaper prairie (2026-12-01, after the owner's quick check of build 44)
The owner: "Only allow wind for whole map, every other power gets 50 meters, and also add 10 other unique elemental
or non-technology based powers", with the quick check of build 44 on the prairie (below, "What the phone measured").
- **Sizes** (`radiusOf(area, power)` / `sizeLabel(area, power)` in `powers.js`): the wind's slider runs from 4 m to
  the whole map as before; every other power's runs from 4 m to 50 m over the whole slider (`LIMIT`). The water's
  "rain over a wide area" form is gone with it (the thunderstorm calls rain now).
- **Fifteen powers on three pages** (`touch.js`: the round button above the arc turns the page; keys Tab/P on a
  keyboard). Index = brush kind - 1: 0 wind, 1 fire, 2 water, 3 gravity, 4 ice, 5 lightning, 6 earth, 7 lava,
  8 growth, 9 snow, 10 sand, 11 geyser, 12 meteor, 13 mist, 14 shockwave. Taps, strikes, impacts and winds let go
  ring on in brush slots 1..7 (`pulses`; a pulse may have its mode grow: a ring's radius). Held still / slid / tap:
  - Lightning: thunderstorm (rain called over the area, bolts at a rate set by strength, each striking the highest
    thing near: a crown, a crest) / chain of strikes walking that way / one bolt. A strike is a 0.2 s brush of
    about 26,000 degrees a second over 2 to 5 m: it sets alight, fuses dry sand to glass, boils water. Drawn as a
    jagged ribbon from 140 m up with a wide glow (`wgsl/streaks.js`), a flash of the whole picture, light on the
    ground, thunder delayed by distance (`sound.thunder`).
  - Earth: quake (slopes give way: sand and snow hold about a third of their angle and slide faster, read at the
    side two cells share so nothing is made or lost; dust, leaves shaken off, cracks; at over 0.8 trees fall) /
    a ridge of rock rises along the slide (up to 12 m, rough) / a chasm opens across the aim (up to 12 m deep).
    Both stay (the pressed-down mark, `E.y`).
  - Lava: a field of its own `Lv` (molten m, set m, heat) and stage `lava` (every 2nd frame): runs downhill while
    hot (the cooler the thicker; a fifth of a cell's lava at most leaves toward one side per step; both cells work
    the flow out alike, so none is made or lost), cools to the air and fast under water, sets as rock below about
    820 degrees. Set rock is part of the ground (`G` adds `Lv.y`); molten lava is part of the surface (`H`). Its
    heat reaches the ground state: it sets alight, boils water off (the under-water clamp of the ground's heat is
    lifted where lava is), melts snow and ice, fuses sand. Painted with a cracked crust and glowing cracks.
  - Growth: fuel and crowns grow back to what the map had (`sim.tOrig`, rgba8: fuel, crowns, flowers as built),
    char and soot weather away, flattened plants stand up, trees the black hole tore out come back, flowers come
    back where they grew (only there: no flowers anywhere but the prairie). Green motes rise.
  - Snow / Sand: falls from the sky over the area (up to 5 cm a second) / blizzard or sandblast: carried in the air
    on a wind that way and dropped down wind in drifts (a stream is added for it) / a burst.
  - Geyser: boiling water from a vent (water lands round it, the vent is 112 degrees: steam, scalded plants),
    drops thrown up to the jet's height (up to 36 m) / the jet leans that way and the water lands there / a spout.
  - Meteor: seen falling for 1.25 s, then a crater (bowl up to about 10 m deep at 25 m, a raised rim, red-hot
    rubble, the rim burning) and a ring of force from it / held: a shower of small ones / slid: a grazing one
    that ploughs a trench toward the aim / tap: one.
  - Mist: fog banks (up to four, `powers.fogs`): in the picture they dim what is behind them (`fogBanks` in
    `common.js`, also over the sky); in the simulation they damp and cool the ground and gutter fires. Held: a
    bank that stays 25 s after; slid: it drifts that way; tap: a puff for 10 s.
  - Shockwave: a ring of force running out at 42 m/s (a band about 3 m wide, weakening as it goes): it throws sand,
    snow, leaves and water up and out, strips crowns, blows small fires out, shatters glass and ice, tears petals,
    fells trees when strong; a band of dust shows where it runs. Held: a ring every 1.3 s; slid: a cone.
  The stages read the powers through helpers in `SIM_COMMON` (`earthAt`, `quakeAt`, `strikeAt`, `craterAt`,
  `shockAt`, `splashOf`, `growAt`, `fallAt`, `geyserAt`, `lavaAt`, `fogAt`), each skipped at once when nothing of
  its sort is anywhere (`U.more`). New particle kinds: 12 spark (bolt) or mote (growth), 13 chunk of rock (cold or
  red hot), 14 a geyser's drop. `tools/tests/lab-powers2.js` measures each power in the fields.
- **The prairie was too dear** (see the quick check of build 44: the picture cost about 9 ms per megapixel at
  full clock, four times the desert's, and the governor held the lowest sharpness all along). Done: grass and
  flowers are drawn before the land, nearest tiles first, so the land's painting (the dearest per pixel) is
  skipped wherever grass covers it; grass cells 0.3 m to 0.44 m (half as many clumps) and small flowers 0.36 m to
  0.44 m (two thirds); full and plain detail nearer in; a fourth plants level (0.36 of the reach). The quick check
  now switches the grass, flowers, land, plants, particles and the two near stages off one at a time at the start
  (quality held) and reports what each saves: that table says what to cut next.
- **The governor** retried the particles every three seconds for a minute, saving nothing each time: when no knob is
  left that is known to help, it no longer forgets what it learned (it waits 8 s), and a knob that saved nothing is
  left alone for 30 s, then 60, 120... (`uselessFor`).

## Ten powers: time and space, and everything acting on everything (2026-12-02, asked for with build 54)
The owner: "Keep lightning, mist, bloom and add time and space, but different powers, and refine the physics of all
the powers: they should all be interactive with each other. The mist should get blown away, and bloom should
actually grow more flowers in an area, denser grass as well, that can be blown away into the wind or left."
- **Roster** (index = reticle kind - 1; `powers.js`, `touch.js`, two pages): 0 wind, 1 fire, 2 water, 3 gravity,
  4 ice, 5 lightning, 6 mist, 7 bloom, 8 time, 9 space. Earth, lava, snow, sand, geyser, meteor and shockwave are
  gone (the `lava` stage and field, `meteors`, `impacts`, the meteor streaks). Brush kinds the simulation reads:
  1 wind, 2 fire, 3 water, 4 gravity, 5 ice, 6 strike, 9 bloom, 15 ring of force (internal: every strike, a blink),
  16 time. The CPU side was written by a helper agent to a fixed interface; `tools/tests/powers.test.mjs` (109
  checks) covers it.
- **Time** (kind 16: x, z, R | -, -, how much, mode). Held still: slow (`how much` = 1 - share of speed); slid away
  or sideways: fast forward (up to 8 times); slid toward you: rewind; tap: time stops for 3 s. Every stage sets a
  local pace for its cell first (`timeAt` in `SIM_COMMON`, `TS`, `stepDt()`): what happens in a cell (burning,
  growing, melting, regrowth, rain) runs at that pace; what moves between two cells (water, sand, snow, air) runs
  at the slower of the two and never faster than normal, so nothing is made or lost and nothing grows unstable.
  Particles hang in slow time and fly backwards in rewind. Rewind draws a cell back toward the map as built: sand,
  snow, water and ice (`sim.tL0`, rgba16f, as built), fuel, crowns, flowers and grass (`sim.tOrig`, rgba8, now with
  grass in w), and clears char, glass, cracks, dents and fire. Painted: slowed cold and pale, stopped nearly grey,
  sped up warm, rewound sepia, each with a rim of twelve ticks like a clock face (`F.times`).
- **Space**: two linked holes (`powers.portals`: ax, az, r, open, bx, bz, life, linked). The exit is always a whole
  number of cells from the entrance, so a cell at the way in has exactly one cell at the way out
  (`portalFrom(p) = p - (di, dj)`; uniform `portal[2]`). Each step a share of the water, sand, snow, leaves, ash and
  dust at the way in leaves (`portalTake`) and the matching cell at the way out takes exactly that share (both
  read the same old values: nothing made or lost); heat and wet come through to the ground by the exit; particles
  near the ground at the way in come out of the way out, thrown up; bolts and mist that fall in come out; the
  player walking in comes out (1.2 s before it can take them again). Held: a hole grows at the aim (first the way
  in, then the way out); slid: a pair thrown that way (15 to 150 m apart); tap: blink (the player is carried to the
  aim, with a ring of force where they land). Drawn: a dark turning disc on the ground and a ring of light
  (`streaks.js` instances 8 to 11; violet the way in, teal the way out); glints rise at the rims.
- **Mist** (no brush): up to eight puffs (`powers.fogs`, `powers.fogRise`), moved on the CPU by the wind the
  simulation reports (the `cover` stage now also writes the wind; `sim.windAt(x, z)`, about half a second old) and
  by the winds and whirls the powers drive; a wind over 8 m/s thins and spreads it; fire burns it off; a lift
  carries it up (it then touches nothing and is drawn as a cloud with a floor), heavy gravity presses it down, a
  gather or the black hole pulls it in; ice freezes it out; bolts thin it; time slows, hurries or unmakes it; it
  goes through portals. On the ground it wets and cools what it lies on and puts fires down, and on frozen ground
  it falls as snow.
- **Bloom** grows anywhere now: flowers (the place's own colours; the desert and the snow mountain were given
  colours for it) and tall grass (`Gr`, a field of its own: how tall the grass stands 0..1). Grass a wind over
  15 m/s blows on is mowed (the blades fly: particle kind 15, the place's grass colour), fire burns it; a gale over
  30 m/s tears whole flowers out (before, only their petals). Flowers and grass grow back to what the map had over
  about two and a half minutes (grown by bloom where the map had none, they stay until mowed, burnt or rewound). `flowers.markGrown` keeps a coarse map of where
  bloom has worked so the near squares draw flowers and grass there too.
- **Lightning**: every strike sends a ring of force; bolts are drawn to a gather or the black hole; a strike in a
  portal comes out of the other; over water it throws sparks across the surface.
- `tools/tests/lab-powers3.js` measures the new interactions in the fields (bloom on bare ground, the wind mowing
  it, time stopped holding a fire back, rewind unburning ground and taking poured water away, fast-forward
  regrowing grass, water and sand through portals, mist wetting, lifted mist not, mist putting a fire down, mist
  snowing on frozen ground). `tools/tests/powers-views.js` takes the pictures.

## Glitch mountains (2026-12-02, owner on build 60: "certain powers cause glitch mountain-like scenes")
Found by `tools/tests/lab-spikes.js` (every power in every form at full strength on the lab's dunes, snow, meadow
and pond; checks for non-numbers, lone towers, cliffs steeper than before, loose volume) and a read-only audit of
the shaders. No non-numbers were seen in the test; the mountains were physical:
- **Slides were unstable** at coarser schedules: the slide rate per step (`rs`, `rn` in GRANULAR) reached 0.3 to
  0.9 of the height difference at PERIOD 2 and 4; an explicit update with four neighbours overshoots beyond 0.25,
  so heaps broke into checkerboards of towers. Now at most 0.2 a step.
- **Gather** made its middle nearly weightless on purpose (a spire): removed; what it heaps keeps its weight and
  stands at its angle of rest. The sideways **lean** gravity gives loose stuff is bounded (it can climb no slope
  much steeper than it stands).
- **Lift** raised the bedrock into a dome up to 9 m that stayed: now a swell under a metre.
- **Portal**: the exit stacked a tower (up to 15 % of a cell a step arriving) and the take from old values made
  sand; now a sixth a second, taken out before the slides (both cells of a pair know it: exact), thrown out into
  the air on the wind the holes blow (`portalWind`: in at the way in, out at the way out), let down at once in the
  exit's still middle; by the exit no side may carry more than 0.24 of a cell's air (four together never more
  than it holds). Nothing is copied where an end pokes past the map's rim.
- **Black hole**: the swallow had been lost from GRANULAR (sand lifted near it hung in the air without limit and
  came down as a ring mountain): restored; gravity is upside down only within about 7 m.
- **Air loads** over 20 m above a cell come down (A is 16-bit: over 65.5 m it would be infinite, then NaN);
  `finiteOr` guards sand, snow, leaves, ash, air, water, ice and the pressed-down mark.
- **Slams** tapped one on another add up to 5.5 g at most; the **pressed-down mark** may change by no more than
  1.2 cells' worth against its neighbours in a step (no one-cell shafts or spikes).
- **Ice** grows highest in the middle of its area (a mound or a ridge, not a box); the wall is at least 4.5 m
  thick and no taller than 1.5 times that. **Glass** stands steep but is no pillar. A **sideways pull** neither
  lifts nor crushes.

## Physics of the powers, refined (2026-12-02, same request: "refine the physics of the powers 10x")
A read-only review listed what was physically unconvincing; nearly all of it was done. In the shaders:
- **Water** coasts and sloshes (friction 0.12/s plus a depth-scaled drag; thin films still drag hard): a surge runs
  on past its area, a burst spreads as a sheet. Poured water lands with speed (a radial push under the pour).
- **Ice** freezes the water first, at its own level (a pond under Freeze is a sheet of ice, not water perched on
  a pillar); the "lid" that stopped water on ice from moving is gone. Bolts and rings shatter ice too; rubble takes
  1.4 times the slab's room.
- **Time**: slowed water keeps its way (the stored flow is no longer scaled down every step; each side's flow goes
  at the pace of the cell it leaves, both cells agreeing); rewound particles retrace their paths at their old speed
  (before, the speed flipped sign every frame and grew); particles' pace reaches 4 times in fast forward.
- **Gravity**: the black hole spirals (sand in arms, water a whirlpool, particles a disc); a crush or a slam
  spreads its air out along the ground and a lift draws air in at its foot (`gravAir`, felt by sand, dust,
  particles and fire); the lift holds things some 20 m up rather than flinging them away.
- **Fire**: a plume of its own over hot ground (smoke, embers, petals, leaves and grass blades drawn up it); fronts
  run ragged (fuel varies from spot to spot) and catch at corners beside a front; embers light the ground only
  where they come down (not under where they hang high).
- **Wind** feels the ground: up to 1.7 times faster climbing a windward face, down to a fifth in the lee of a crest
  or a wall (several times its height); so the windward side is scoured and the lee fills: dunes walk with slip
  faces, drifts build behind walls (GRANULAR reads last step's surface, `tHs`).
- **Bloom**: plants hold the sand (a bloomed patch stands while the bare dune round it blows away; burnt, it moves
  again) and roots let slopes stand steeper; growth thrives where damp and mild, not in fire, on scorched or
  frozen ground.
- **Lightning** sets a struck crown alight and tears it.
- **Space**: water runs through the holes from the deeper side to the shallower, either way (a pair from a lake
  to a dry floor fills it until both stand alike; one from dry to a lake no longer pumps); what comes out rushes
  out; heat and cold are felt both ways.
- The probe reports the water's flow and the push of rings of force where the player stands (pr[56..59]).
On the CPU (a helper agent, `powers.js`, `main.js`, `player.js`; 141 checks in `powers.test.mjs`):
- A **gust** travels through the area with a cone of dust ahead of it; a released **whirl** drifts with the wind
  and wanders.
- **Rings of force** from more pushes: the flame tap, the water burst (fans along a flick), the slam (from its rim
  out), a held crush once it passes a third of its strength.
- **Bolts seek the tallest thing** within reach (storm 14 + 22 x power m, tap up to 25 m: 40 samples on a spiral,
  scored height + 9 x crowns - d^2/70); a **thunderstorm** blows gusty wind.
- **Mist** drains downhill and pools in hollows; a light wind cannot push it uphill (a gale can); spreading thins
  it (amount x area kept); a whirl draws it up its column.
- **Time** reaches the CPU's things: pulse countdowns, ring growth, gusts and whirls, the black hole's age, the
  portals' life.
- **Space keeps momentum**: through a hole only near the ground; falling into one is a leap out of the other; a
  blink keeps the player's speed.
- The **lift** holds the player some 20 to 30 m up (no flinging into the sky); **currents** carry a wading or
  swimming player; a **ring of force** knocks the player back; a whirl on a fire tightens and spins up.

## The world's own physics, refined (2026-12-02, owner: "refine the physics 10x, the maps and how they react")
Two read-only reviews (the simulation's own processes; the maps' data against the rules) and a long-run test
(`tools/tests/soak-map.js`: a map left to itself; sand, snow (with what is in the air), water, ice, rim build-up,
towers, non-numbers, how far the land moves). The simulation's side:
- **Wind** goes round high steep ground and is led along valleys (the part of its way that runs up a steep rise is
  turned aside); faster up a hillside, but it stalls against a cliff (no racing up the face). The sand stage's own
  speed-up counts only slopes too small for the 12 m wind grid (it was counted twice: windward faces scoured about
  five times too fast; the desert's airborne sand halved).
- **Blown sand and snow** cannot climb a cliff or a butte's wall (they pile against it as a ramp; only what a whirl
  or a lift holds high goes over); at the map's rim nothing goes out (what reaches it stays under the storm wall).
- **Snow**: wind-packed snow needs about 6 m/s to lift (not 5); wet snow near melting sticks; a running avalanche
  throws a powder cloud (2 % of its snow); a footstep sets a loaded slope or a slip face going.
- **Water**: ice slows its own growth as it thickens and running water hardly freezes; springs run at about 4 C;
  water keeps its heat; soaked ground still drains slowly; damp sand dries far slower than bare ground; the ground
  stays at least as damp as the map's water table (`map.damp`, in the kinds picture's blue channel).
- **Heat**: the sun warms the ground it falls on (slopes facing it most; the land's shadow, cloud and snow keep it
  cool; up to about 11 degrees over the air on sunny sand).
- **Fire**: burnt ground greens again over some minutes (faster where damp), the char weathers away.
- **Clouds** cap the windward side of mountains (air pushed up a slope rises with it; the lee clears).
- **Water ripples** run as short crests across the wind over open water, none under ice.
- **Coherent waves**: grass, flowers, trees, gusts and clouds move with one pattern carried by how far the wind
  has travelled (`world.drift`, summed each frame), so they no longer drift apart into shimmer over minutes; water
  ripples use two copies that take turns.
- **Weather** turns over minutes (wind strength and direction, clouds) with a squall every five minutes (by the
  clock, not chance, so a benchmark sees the same weather); dust devils rise only in lulls.
- **The player**: deep snow is heavy going (about half speed at knee depth), soft sand gives going uphill; tall grass
  stays bent along the trail walked for a minute and a half.
  (Round 5, ground-grass: the trail also parts to both sides along the slope of the stored brushed value, an idea
  from Bonkahe/DetailEnviromentInteractions, MIT, (c) 2024 David House; and its fade is dithered so it really heals.)
The maps' side (a helper agent; `tools/tests/maps-stats.mjs [desert|snow|prairie]` checks each against the rules):
- **Settle** (`src/world/settle.js`, a work list): no loose layer stands steeper than the simulation lets it (desert
  sand 3,683 cells over tan 0.66 and four lone towers, snow 17,870 cells over 0.84: both now none), so nothing
  slumps or avalanches by itself at load.
- **Snow mountain**: wind 4.5, 1.0 gust 0.35 (was 5.02 m/s, over the snow's pick-up); snow scaled by its exposure to
  the wind (thinner on windward faces, deeper in shelter); thinned toward the down-wind rims; lake ice 0.4 to 1.5 m
  over a raised bed (was solid to 5 m); the stream is fed from a spring down the valley where it is above freezing
  (1 m3/s), in a carved bed that falls all the way off the map, frozen where it is cold; the start stands on its bank.
- **Desert**: wind 6.0, 1.7 gust 0.3 (sand on the flat over its pick-up 11 % of the time, was 39 %); the star dune's
  windward arms run out long and low (it gave a fifth of all the desert's blown sand, now 3 %); the wadi and the slot
  canyon fall all the way to the playa (every hollow on the bed filled toward it), so rain or a pour can run as a
  flash flood; the canyon floor climbs to the map edge.
- **Prairie**: a creek spills from the north-west pond, winds round the daisies and through the start's pond, and
  runs off the south edge (spring about 1 m3/s); litter under tall grass is sheltered (it no longer all blows away in
  the first gusts).
- **Water table** (`map.damp`): the ground by the oasis, the ponds, the creek, the swales and the snow stream stays
  damp (it governs catching fire, sand lifting, bloom).

## Flight, and the view from high up (2026-12-02, owner: "make things 10x better looking from high up in the sky and add a flight ability")
- **Flight** (a helper agent; `player.js`, `camera.js`, `touch.js`, `main.js`; `tools/tests/flight.test.mjs`, 59 checks):
  a round wing button left of jump (lit while flying); keyboard F (casting moved to E), Space up, Shift or C down.
  The stick flies where the camera looks (pitch included); jump held rises; let go, it eases to a hover. Speed 10 m/s
  near the ground, 25 at 100 m, 60 from 400 m (1.6 times at the stick's rim), changing by at most 28 m/s a second.
  Skims at least 0.6 m over the ground, slides along slopes, creeps up cliffs; ceiling 1400 m; into water it ends in
  a swim; a storm carries a flyer far more than a walker; gravity powers act on a flyer within 30 to 60 m of the
  ground. Through a portal and a blink it keeps its speed. Camera: 8 m back at a hover up to about 30 m fast and high,
  can look straight down (pitch to 1.55). No foot effects while flying or more than 2 m up. The figure lies out
  along the way it flies with its arms ahead (`player.flyBlend`, `airSpeed` to `figure.js`). The quick check has a
  48 s flight scene at its end (climb to 300 m across the map, look down, dive); the check is now about 5 minutes.
- **What looked wrong from high up** (`tools/tests/views-high.js`: pictures at 60, 250/300, 700/900 m): tiny trees,
  bushes, flowers and grass clumps drawn one by one aliased into crosshatching and long stripes; groves stored a
  crown to a cell showed the grid; the land beyond the map was its edge stretched out (a flat plain with straight
  seams); thin snow showed the 3 m cells as steps; giant flower fields were flat discs.
- **Done**: trees and small plants let go once a few pixels across (`plants.js`: size over distance including height),
  and the ground paints the forest as its crowns (blurred over a few cells; `F.crown` per place); near flowers and
  grass are not drawn one by one when the eye is more than 15 to 40 m above the ground (and their simulation stages
  rest: cheaper while flying); the land goes on to the horizon (`painted.js` `landAt`: hills of the place's kind from
  noise, `F.farLand`, rising out of the map's rim over 400 m; plain ground of the place's kind, `F.farMat`, borrowing
  the map's forests mirrored; dunes across the wind and broken ground given by the light; an 80 m band at the edge
  blends the map into it); thin snow is read over a few cells from afar and its edge mottled; giant fields show
  their dark middles and leaves from above; a rushing-air sound with flying speed.

## The prairie redone (2026-12-02, owner: "the grass maps look bad redo")
- **A bug on every map, from build 88**: thin snow was given a mottled edge (noise added to the snow depth before
  deciding how much shows), and on bare ground the noise alone made pale grey-white blotches, most visible
  between the grass near the eye. The mottling now applies only where there is some snow (`painted.js` snowCover).
- **Light**: a late summer afternoon, the sun low in the west (to the left of the opening view) and warm, so the
  swells and the waves in the grass are drawn by light and shade; deeper blue sky, warm haze at the horizon.
- **Land**: bolder rolls (tens of metres over a kilometre) and swells of a few metres between; it read as flat.
- **Grass**: a deep green in the swales and gold on the crests (`hollow` in both the painted ground and the clumps);
  clumps darker at the root, lit through when the sun is behind them; less sky light on them.
- **Flowers**: smaller heads (0.075), less bright colours, half as dense near the eye and a faint tint from afar
  (a meadow is grass with colour in it, not confetti). Giant fields from above: stems and leaves show between the
  heads, less of the field covered by heads the higher the eye.
- **From the air**: the small flowers painted from afar were solid one-colour blots a metre across at a third of
  cover, which from 30 m up read as blue-grey camouflage; now speckled, muted toward their mean colour, a fifth of
  cover. The knolls were one slab of bare rock over the whole top (a grey pad from afar, poured concrete from on
  it): now grassy steps with rock breaking through in patches and along the risers, warm limestone grey; level rock
  everywhere (desert mesa tops too) is mottled, jointed faintly and spotted with lichen.
- **Chaff**: what the wind tears loose where the place's litter is dry grass, needles or twigs (`sky.leaf` alpha
  under 0.5) flies as a thin blade, not a square flake.
- Pictures: `tools/tests/views-prairie.js` (start, feet, tallgrass, sunward, pond, sunflowers, dandelions, daisies,
  knoll; `nograss` drops the clumps) and `views-high.js` with `heights=30,150`.

## The big world (2026-12-02, owner: "make every map 50x bigger", with much better clouds that react to the powers)
Decided (technical, mine): each of the three places becomes a world 21,504 m across (7 old maps a side: 49 times the
area), its hand-made map at the middle. The simulation stays what the phone was measured with (1024 cells of 3 m,
3 km): a window that follows the player through the world; beyond it the world is drawn from a coarse map of the
whole (1024 cells of 21 m). This overrides the brief's "nothing streams in" (written for 3 km maps).
- **Coordinates.** World metres, 0..21504. A place's hand-made map lies with its corner at `meta.home` (9216, 9216
  for all three). `meta.start` stays relative to that corner. The window's corner is always a whole multiple of
  STEP = 384 m (so every grid of the game lines up after a move: 3 m cells, 12 m wind, 6 m light, 64 m air, 96 m
  plant chunks). Inside the game everything works in window coordinates (0..3072 from the window's corner), and the
  shaders add the window's corner wherever a pattern must stay put in the world (noise, flowers, grass).
- **Views** (`src/world/region.js`): `{ x0, z0, n, cell }`. `generate(view, seed, progress, info)` fills n x n cells
  with cell (i, j) at world x0 + (i + 0.5) cell, z0 + (j + 0.5) cell; positions it returns (plants, springs) are
  relative to the view's corner. The same spot must come out the same in every view: grids of the place's own
  (slow noise, distances to a line, plants, scattered features) are anchored to the world (`lattice`, `slowNoise`,
  `features`, `scatter(view, kinds)`). `build.js` builds a view with a margin (64 cells in the game) and cuts it
  off, so settling and draining do not see the view's edge. `info.coarse` asks for the whole world at 21 m: plants
  may be left out (`plants: null`) and slow passes skipped.
- **Budgets (node, this machine):** a window with its margin (1152 x 1152 cells) under 3 s; the whole world at 21 m
  under 3 s (the phone is about 2.5 times slower; both are built in a worker while loading, windows while playing).
- **Tests:** `node tools/tests/maps-stats.mjs <place>` measures the home window as before (its checks must keep
  passing: the home map is unchanged inside) and then windows elsewhere and the coarse whole; `node
  tools/mapview.mjs <place> out.png world` draws the whole world from above (`home`, or `x0,z0` for a window).
- **The game (engine side), as built** (`src/world/stream.js`, `Sim.shift`, `Engine.shift`, `followWindow` in
  `main.js`; try it on `?place=proto`, a plain test world):
  - Tiles of 128 cells (one STEP) are built ahead in a pool of workers (1 to 3, by core count; at most 72 kept),
    nearest first, for the strips the window would take in next. The window moves when the player is more than a
    STEP from its middle *and* those tiles are ready (a fast flyer is held 160 m inside the window's edge until
    then).
  - A move takes three frames: the change census (below) and its copies; then the slow CPU part (springs and the
    plants re-sorted into chunks: `prepare`, ~9 ms in node); then the move itself (~15 ms in node): the CPU arrays
    shift (`copyWithin`), every GPU field is copied into its other copy offset by the step and back, the incoming
    strips are written from the map, the static textures go through a scratch texture per format, particles are
    moved by a compute pass (those that leave die), the fine window (wraps) only moves its origin, and the player,
    camera, powers, whirls and devils shift by the same metres.
  - Patterns stay put in the world: every noise the picture and the simulation use is laid out in world metres
    (`wuv()` in the shaders adds `fract(world / scale)`; the flower and grass lattices hash world cells; their cell
    sizes divide 384). Tested: the same spot looked at before and after a move differs no more than two pictures
    taken with time passing and no move (`tools/tests/world-walk.js`).
  - The rim of the window holds the water as built there (rivers crossing it keep flowing in; what flows out is
    gone into the world beyond) and lets blown sand and snow out. Single maps keep their old rim.
  - What the player changed is kept: a census on the GPU (`CHANGES` in `wgsl/sim.js`: every other cell against the
    world as built: height, water, ice, fuel, fire, char, glass, crowns, ash, flowers, grass, cracks, dents) counts
    changed cells per tile; before a move the changed tiles about to leave are copied out of ten fields (L, D, H, V,
    S, X, G, E, B, Gr: 1.1 MB a tile, at most 48 kept, the oldest dropped) and written back over the rebuilt tile
    when the window takes it in again. Tiles that leave unchanged are forgotten. Reset forgets all. Tested: a burnt
    patch and a poured pond come back exactly (`tools/tests/world-keep.js`).
  - Beyond the window the land comes from the coarse world (`worldTex`, rgba32uint: height, water, and 8 bytes of
    what lies there and grows there), drawn by the same terrain shader with one more LOD level (to 32 km); over the
    window's last 64 m the window's own land runs into it, and everything that would smear the window's edge outward
    (sand, snow, crowns, grass, flowers, marks) is blended to the coarse world there too.
  - Places that are not worlds (lab, test) are one window that never moves.

## People, animals and villages (2026-12-03, owner: "add animals and people and little villages to hit with the powers; people react, fight back if armed, run, are confused by harmless powers; same for animals")
Decided (mine): the world size stays 21.5 km (the owner first wrote "make it 2 as big", then sent the request again
without it). Behaviour is `src/game/folk.js` (CPU, every frame); the drawing is `src/gpu/folk.js` (instanced meshes:
people, four-legged animals from one mesh with a proportion table per kind, birds, houses, thrown things, blob
shadows, the marks over heads).
- **Where things are.** Villages: one at most in each 1152 m square of a world, where the coarse world is dry and
  gentle (heights within 7 m over 120 m, no water, no rock), and always one on the home map 150-450 m from the start
  in the way the player first looks. A village is lived in within 1.1 km of the player and put away beyond 1.5 km;
  what befell it (houses broken or burnt, people swallowed) is kept for as long as the game runs. Houses by place:
  desert adobe, tents and a well; snow log cabins and yurts; prairie timber houses, a barn and a well. People: a
  spearman and an archer or two by the village's size, children, villagers (three in ten brave). Livestock by the
  village. Herds and packs (at most five) come and go 260-620 m from the player and leave beyond 950 m.
- **They feel the simulation** where they stand: `FOLK_PROBE` (wgsl/sim.js) looks at up to 384 points a frame
  (creatures 0-255, houses 256-351, thrown things 352-383; a house looks at five spots over its floor) and the
  answers come back a frame or two late (`sim.folkData`, five numbers of four per point: surface, water, ice, fire |
  temperature, wetness, wind | gravity, pulls | char, flattened, current | ring of force, snow, fuel). Fire or heat
  sets a creature alight (it runs about, takes harm, chars; water puts it out); a wind past its `knock` knocks it
  down, half as much again (or a ring of force, a lift, light gravity) throws it, and it tumbles and lands hard; a
  crush flattens it; ice and deep cold freeze it in place until it thaws; a current carries it; deep water it swims;
  slow time slows it and stopped time holds it; the black hole swallows it; a portal takes it through.
- **They see the powers used near them** (the brushes, strikes, the black hole as harmful; mist, bloom, bent time,
  portals, a blink, a breeze, rain, a person flying low as harmless): harmful ones frighten (people run and hide in
  a standing house of theirs; a herd bolts together) and anger (the armed, the brave, and the village's whole
  armed party once anything of the village is hurt); harmless ones puzzle (they stop, look about, scratch their
  heads: a "?" over them). The shy (deer, horses, rabbits...) move off from a player on foot; wolves and bears come at
  one who comes too close.
- **Fighting back.** Spearmen close in and thrust, or throw the spear at a flyer or one out of reach; archers keep
  16-40 m off and shoot (now and then a burning arrow), aiming where the player will be; the brave throw stones;
  wolves and bears bite and claw, circling between; goats and bison charge once and then run. Thrown things fly in
  the simulation's wind (a storm sweeps arrows away) and burn in its fire; a blow that reaches the player knocks them
  back, flushes the rim of the picture red and thuds. There is no dying for the player. Knocked out, a creature lies
  25-40 s with stars over its head and gets up.
- **Where villages stand:** the coarse world cannot tell a frozen lake from snow on land, so a village found on lake
  ice when it wakes moves once to firm ground within about 400 m (the same way every time), or is not there at all.
  Houses never stand on ice or water.
- **Houses** are fuel to the simulation (`sim.addFuel`, laid when a village wakes and again after a reset; it also
  clears the snow off a house's own cells and dries them, for snow on a cell keeps it from burning), so fire
  takes them like grass; burning hard, the roof sags and falls in over some ten seconds, and once the timber is spent
  the house falls. A crush or slam (flattened ground), heavy gravity, a storm over 42 m/s,
  a ring of force or a strike breaks them. Time turned back over a house mends it. Standing houses are solid to the
  player and to creatures.
- **Drawing** (`src/gpu/folk.js`, shaders in `src/gpu/wgsl/folk.js`): low-poly people (about 280-380 triangles:
  clothes, hats, spear, bow and quiver chosen per place by seed), animals (about 400-460; birds and rabbits about 70),
  houses in six styles with holes, sag, rubble, soot, flames in the windows, ice and snow on the roof, thrown things,
  soft shadows, and marks over heads ("?" puzzled, white "!" fleeing, red "!" angry, stars knocked out). At most 7
  draw calls, none when nothing is near. `folk.fill(engine.folk, camera)` writes the rows each frame (layout at the
  top of `src/game/folk.js`); `engine.folk.hold` stops it, for tests. The gait comes from `folkPhaseRate` so feet do
  not slide; blows land at the moment the drawn swing lets go (a bow at 0.68 of its draw, a throw or thrust at 0.52).
- **Tests:** `tools/tests/folk-act.js` (behaviour, no drawing), `tools/tests/folk-look.js` (the drawing, line-ups),
  `tools/tests/folk-scene.js` (both: the village near the start calm, in mist, on fire, the fight, a storm, above).

## The view from afar, dense clouds, villages, people and animals (2026-12-03, owner: "Spend 10 agents to refine how things look from further up in the sky and adding dense clouds and better village placement and characters and animations but mostly how much better things look from a distance")
Done by ten Claude cloud sessions in parallel, one area each, each on its own branch (`ccr-d59877e4-vnyh0i-<area>`), merged
here one by one. Merge notes that matter later:
- The coarse world's second number (`tWorld .y`, packWorld) is no longer the water's depth but a shore code (stream.js
  `shoreCode`): depth over water, 8192 + thickness over lake ice, minus distance to the shore / 64 m over land (to -1).
  Anything reading it must decode it (painted.js `farWaterMix`, farlight.js `waterOn`; folk/villages test `> 0.05`
  for wet, which counts ice as wet on purpose).
- Beyond the window the land drawn is the coarse world plus made-up relief (painted.js `reliefHeight`); anything
  standing on far land must use `landAt` (shared as `LAND_WGSL`, as the far villages do), not the coarse height.
- Terrain bindings: 21 is far light's storage buffer (the fragment stage then read 15 textures; the phone's
  limit is 16. Round 1: it reads 16 of 16, no slot is free).
What each session wrote follows, as written (their tests are in tools/tests and named in each part).

### World-scale features (2026-12-03, owner: "refine how things look from further up in the sky ... but mostly how much better things look from a distance")

My share: the coarse world of each place: what there is to see kilometres off and from the air. Files touched:
`src/world/places/prairie-world.js`, `desert-world.js`, `desert.js` (the oases' and wadis' cells), `snow.js` (the
per-cell look beyond the home map), `snow-world.js`, `snow-net.js` (one more number out of `lowest()`). No shader, no
change to `stream.js` / `packWorld` (the packed format is exactly as it was), nothing in the simulation.

#### What changed, and why
**Prairie** (it was the weakest: from the hill where the game opens the plain was level to the horizon, nothing broke
the skyline in any direction).
- Landmarks (`MOUNTS` in prairie-world.js, applied in `land()` so windows, the coarse whole, lake and creek levels all
  see the same ground): to the north-east, in the opening view, a broad mesa (1.3 km across, 185 m) with three buttes
  and a spire, and behind them, 10 degrees to the right, the Pine Hills (a dome 4.6 km across, 450 m, dark with pines,
  ravines down its flanks, rock on its crown); to the north a cuesta 3.3 km long (its face toward the start: a
  caprock cliff that stands high in stretches and dies out in others, over a talus slope under pines); a dome to the
  north-west; buttes to the south beyond the river and to the south-east. Ponds, knolls and flower fields keep off them.
- The river: its bluffs steeper (narrower, a lip under the top) and a belt of "breaks" along the valley (up to ~40 m
  of higher ground cut by ravines, rock and pines on the broken slopes): the valley now reads from the air as cut into
  the plain (walls 60-75 m), not as a soft dip.
- `o.hill` over 1 now means a thick pine forest (prairie.js grows pines in proportion to it).

**Desert** (it read well already; what was missing: anything over the home basin's rim, oases you could find from the
air, and the plateau round the home basin was a 10 km slab of bare rock).
- The jebel (north-east, 9.5 km) raised to about 850 m: from the start it now stands clearly over the basin's rim,
  the landmark of the opening view.
- A field of buttes on the plateau north-east of the home basin (a fifth `MESAS` region).
- Sand streaks: tongues of sand trailing kilometres down wind across the plateau's rock (the rock bared less there;
  the sheets of sand that already lie where rock is thin do the rest).
- Oases: each a grove some 1 km long (drawn out along a way of its own, palms in clumps), a green ring, thorn trees
  beyond; the ground is levelled only where it lies near the oasis's level, so cliffs and dunes beside it stand. Grass
  clumps (drawn one by one) only near the pool as before; further out green turf only (plant counts stay sane).
- Wadis: their lines of thorn trees and scrub now also in the coarse whole (before: only in windows), so beyond the
  window a dry riverbed is a pale line of gravel between dotted lines of trees.

**Snow** (beyond the home map only; the home map is as it was):
- A snow line: about 560 m, some 230 m lower on faces turned from the sun and higher on those turned to it, wandering
  with the country; below it bare scree, rock and alpine turf (colour only: no extra grass clumps), snow only in drifts.
- Rock bands: beds ~30 m thick every 90-130 m up across the steeper faces, no snow on them (thick enough for the coarse
  whole's 21 m cells).
- Wind-scoured crests: `lowest()` now also gives how far above it the next valley's side stands (snow-net.js
  `out[9]`, the lattice's `W_RIDGE`); near 0 on a ridge, where the windward side is bared.
- Glaciers: lateral moraines of dark scree where the ice thins at its edge.
- Horns (`HORNS` in snow-world.js): lone pyramid peaks with four arêtes, ~950 m over the range: one 6 km up the
  opening view, to the right of the home peak (~2000 m), one to the west. Raised only above the lowest valley floor
  round each (worked out once), so no valley is dammed and windows match the coarse whole.

#### Cost
- Phone GPU per frame: **none**. Nothing per pixel or per vertex was added; the coarse world's texture is the same
  size and format. (The land beyond the window has more relief, so a few more distant triangles are not culled; the
  terrain mesh is fixed, so no change in vertex count.)
- Building (node, this machine; budgets 3 s): prairie whole 1.7-1.8 s (as before), windows 1.3-2.5 s; desert whole
  1.2 s, windows 0.6-1.3 s; snow whole 1.3-1.7 s, windows 1.7-2.3 s.
- Plants per window: desert windows with an oasis ~110k (was ~62k; prairie windows run ~90-100k); prairie windows
  near the breaks or the Pine Hills 60-110k (pines, scrub); snow as before.

#### Tests that show it
- `node tools/horizon.mjs <place> out.png [x,z|start] [heights] [yaw] [pitch]`: the coarse world from a spot, in
  seconds, no browser (haze as the game's airAmt). E.g. `node tools/horizon.mjs prairie p.png start 2,300,1000`.
- `node tools/phys.cjs tools/tests/views-far.js --url "?place=prairie&nogov&heights=2,300,1000&yaws=0.785,3.9" --out s/far.png --w 1204 --h 540`
  (new: only outward views at chosen heights and ways; ~100 s alone).
- `node tools/home-hash.mjs [--from <checkout>]`: fingerprints of every array of each home map. Identical to the base
  commit 9e521b3 for all three places (the landmarks and breaks start 10 m outside the home square; the snow look
  fades in over 500 m outside it).
- `node tools/coarse-match.mjs <place> [x,z ...]`: windows built round the new features against the coarse whole:
  0.3-1.9 m mean, as over the home map (the jebel's sharp ridges 2.9 m).
- `node tools/tests/maps-stats.mjs prairie desert snow`: all well.
- `node tools/mapview.mjs <place> out.png world` shows the whole of each.

#### For others
- Village placement (`src/game/folk.js`) reads the coarse world; the format is unchanged. Butte and mesa tops are
  flat and dry and may get villages; the steep new ground will not.
- The far haze (another session's) decides how much of all this shows: on the prairie the river's breaks 3 km off are
  lost in it from 300 m up; the landmarks stand out.

#### Left to do
- Prairie "patchwork of grass and flower colour": what the far land shows of grass is the shader's own noise (`farTall`
  is only how tall); flower colour is not in the packed coarse world. Needs a shader change or a packed channel.
- Snow: frozen lakes and glaciers both pack into the far map's snow byte, so beyond the window they read as snow;
  tarns in the cirques were not added.
- The horns are plain pyramids: crags of their own would help close up.

### Far land (2026-12-03, owner: "refine how things look from further up in the sky ... but mostly how much better things look from a distance")

My share: the land seen far off, beyond the simulation window (from the coarse world, 21 m cells), from the ground
looking out and from the air: its shape, its materials, the mesh's level of detail, the camera's far distance.
Files: `src/gpu/wgsl/painted.js` (the far-land functions and the branch that shades land from the coarse world),
`src/gpu/terrainlod.js`, `src/gpu/wgsl/terrain.js`. Outside my files: one line in `src/main.js` (camera far 30 km ->
60 km for a world), and two small anti-aliasing fixes inside the shared rock code of `painted.js` (below).

#### What was wrong (baseline pictures, build 86)
- Distant land was smooth blobs: the coarse world is 21 m cells, bilinear, and the mesh far off is coarser still
  (a piece 10 km away is ~110 m across), so dunes, crags and ribs were simply not there. The desert's sand sea read
  as soft swells, the snow mountains as smooth grey walls, the prairie and the desert plateau as flat paint.
- Beyond the world's edge (10+ km from the middle) the coarse map's last cells were clamped and smeared outward into
  long straight stripes (a striped band along the prairie's horizon from the air).
- The land ended 16 km out (LOD root 32 km, far plane 30 km): from 300 m up a band of sky showed under the horizon.
- Distant steep rock faces shimmered: the sandstone bands (a dark seam every 13 m of height) and the fall-line streaks
  were read without regard for how much height a pixel spans, and became combs and moire. The streak noise also repeats
  exactly every 9 m across a slope, so the snow kept to it formed a perfectly even comb over a whole mountainside.

#### What changed
- **Shape, beyond the window** (`reliefAmp`, `duneAt`, `cragAt`, `reliefHeight`, `reliefSlope`):
  smaller shapes of the place's own kind, following the coarse world's lie, in world metres (stay put as the window
  moves), coming in over the first 400 m beyond the window's edge:
  - dunes where there is sand on gentle ground: a long back to the wind, a sharp brink, a steep slip face, 150 m
    crest to crest, up to 12 m high, crests bent by a slow noise and broken into lengths, flat floors between. The
    direction is fixed (west by a little north, the prevailing wind of all three places), since the wind veers in play;
  - crags and ribs (ridged noise, 375 m to 6 m) on steep and rocky ground, 2 + 26 x the place's sharpness m high
    (far more round the mountains), the finer ribs only where seen;
  - swells of 2.5 to 5 m everywhere.
  None on water. In the mesh (so ridgelines and dune crests show against the sky near by) they fade as they become
  finer than a piece of the mesh (dunes by 2.6 km, crags as their mip blurs, read at the piece's size); in the light
  they fade as they become finer than a pixel (dunes by the pixel's reach *across the crests*, not its length).
- **Per-pixel shape from the coarse world** (`worldShape`): where a pixel spans under ~3 cells, the light uses the
  coarse world's slope read over about a pixel's reach (three reads on a triangle: centred, no grid at the cells'
  edges), not the mesh's coarser one, and the crest/hollow measure (height against the mean round it) that the light
  field gives inside the window; further off the mesh's own smooth normal (no reads).
- **Materials that vary and follow the lie** (the block after "the world's land from afar"): patches from a few
  hundred metres to a few kilometres: dark gravel pavements and darker varnished patches on level hard ground; sand
  blown out in streaks along the wind (places with sand); broad greener and drier ground, thinner growth on steep and
  stony ground; the far tall grass thinning in patches, its green/gold varied broadly (`farDry`); snow blown off
  crests and sliding off the steepest faces, lying deeper in hollows; a broad tone variation over all of it. Crests
  and swales colour as they do near by (grass gold on crests, green in swales; sand paler on crests).
- **No seam at the window's edge**: what the land is made of (rock, gravel, sand, snow, growth, canopy, tall grass)
  blends to the coarse world's over a band that wanders between ~80 and ~400 m inside the edge (`worldBlendMat`), so
  where the two differ a little no straight line shows from the air. What has happened (char, glass, ash, marks,
  fire) stays the window's own but for the last 64 m, as before. Height still blends over 64 m.
- **Beyond the world's edge** the world is mirrored (`worldCell`): no stripes.
- **LOD** (`terrainlod.js`): a world is drawn out to 65 km (one more level), the far plane is 60 km, so the land runs
  into the haze; the levels beyond ~11 km hand over to coarser pieces sooner (`REACH`: 0.85, 0.7, 0.6, 0.5 of the
  plain doubling), shared with the vertex shader's morph through `LOD_WGSL` (`lodReach`), so pieces still slide
  smoothly onto the coarser grid (no cracks, no popping). Shapes added to the mesh depend only on the spot and the
  distance, continuously, so a vertex shared by two levels gets the same height from both.
- **Shimmer fixes in the shared rock code**: the sandstone bands fade to their average where a pixel spans more than a
  few of them in height (`bandSeen`, from `fwidth` of the height); the fall-line streaks take their mip level from
  the height a pixel spans as well as its width; the streaks wander slowly across the slope (`sW`, from the 331 m
  noise already read), breaking the 9 m repeat.

#### Cost (estimated for the phone; nothing measured here means anything)
- Per far pixel (beyond the window), on top of the 4 coarse-world loads it had: the crag noise 3 reads (6 near by),
  dunes 2 (sand, near by), material patches 2 (3 with sand), and where a pixel spans under ~3 cells (the nearer few
  km) 12 more coarse-world loads for the per-pixel shape. Typically 5 to 8 extra reads; at most ~23.
  Inside the window: 1 read within 420 m of its edge (the band), nothing elsewhere; a few ALU everywhere (fwidth).
- Per vertex beyond the window: the coarse world read as before (`worldAt` instead of `worldHeight`, same 4 loads)
  plus 1 to 4 noise reads, five times (the vertex and its four neighbours for the normal).
- Mesh: drawing to 65 km adds about 30 pieces (~15k triangles, ~10%) beyond 11 km, mostly covering what was sky.
  (Each level's ring costs ~30 pieces whatever its reach; making the far levels coarser saved ~10.)
- Altogether I estimate 0.3 to 0.45 ms of phone GPU time.

#### Tests
- `node tools/phys.cjs tools/tests/far-land.js --url "?place=<prairie|desert|snow>&nogov" --out shots/far.png --w 1204 --h 540`
  (views ground, 60, 300, 1000, 1000d; `?views=`, `?yaw=`, `?at=`; prints pieces and triangles per view and per level).
  Good ones: desert `&yaw=1.57` (the sand sea and the plateau), snow `&yaw=2.4` (over the mountains), prairie default.
- `tools/tests/world-above.js` (`?place=desert&nogov&move&H=1800&pitch=1.0`) for the window's edge after a move.
- `tools/tests/far-steady.js` takes shots a few metres apart in flight; in this container the camera is not exactly
  repeatable between shots, so the diff cannot single out shimmer here (left for a better harness).
- Unit tests and `node tools/bench-dry.cjs check` pass.

#### Left
- The silhouettes 5 to 15 km off are still drawn by pieces ~60 to 130 m across; doubling the density there would cost
  about twice the far triangles. Not done.
- The desert plateau is still plain from close above; washes and drainage (in the coarse data, thin) could be drawn
  darker. The prairie world is genuinely flat; its interest from afar must come from light, water and woods.
- Inside the window (not mine): near snow on slopes has jagged 3 m patch edges and wind ripples that run in even
  lines from a few hundred metres; the canyon rim in the desert shows 3 m steps.
- When the window moves (~1.2 km off), the land taken in changes from the coarse world with its made-up shapes to the
  fine map: a small change in shape a kilometre off. The shapes are kept a few metres high to keep it small.
- Anyone placing things on the far land (trees, villages beyond the window) by the coarse height alone will find the
  ground up to ~12 m (dunes) or ~28 m (crags round mountains) off it; `reliefHeight(xz, worldAt(xz), outsideBy(xz))`
  in `painted.js` gives the difference.

### Far light (light on distant land)

Owner's request: "how much better things look from a distance". This area: the sun's light and shade on land far off
and seen from the air, so relief reads instead of flat colour.

#### What was wrong
- The sun's shadow came only from the simulation's light field (`Sh`, LIGHT in `wgsl/sim.js`), which covers the 3 km
  window. Beyond it nothing cast a shadow, and inside it nothing beyond the window did.
- Valleys took the same sky light as crests at every scale beyond a few metres.
- Far off and from high up the land's slopes were lit only by the coarse mesh's normals, which haze flattened: snow
  ranges read as flat white-and-grey cut-outs, desert dunes and mesa flanks as one sand colour.

#### What was added
- `src/gpu/farlight.js` (new): compute passes over the coarse world (one cell = 21 m, 1024 a side) and their WGSL.
  - **Shadows of the whole world**: the height of the top of the shadow over each cell is gathered toward the sun in
    passes that look 1, 2, 4 ... cells along the sun's way (each pass sees what the last had gathered: ten passes
    reach the whole world), stopping once the sun's climb over the reach exceeds the world's relief (8 passes on the
    snow, fewer on the flat ones). Two at once: shadows of all the land, and shadows of only the land *outside* the
    window (its inner part counts as nothing), because inside the window the light field already draws the shadows
    of the window's own land at 6 m. Run again when the window moves or the sun turns, **one pass a frame**; the old
    result stays in use until the new one is whole (it is in world cells, so it stays put when the window moves).
  - **Sky shut out of valleys**: for each cell, the horizon in eight ways out to 64 cells (1.3 km), measured above the
    plane the land itself lies in (a plain slope is not a valley; its tilt already turns it from the sky). Once, at load.
  - **Ridges and gullies**: each cell against the mean of two rings round it (40 m and 170 m off), scaled by how much
    the land of that world typically stands above or below its surroundings (measured at load on the CPU), so the
    prairie's gentle rolls are shown as plainly as the snow's ridges. Once, at load.
  - Packed four bytes a cell into one storage buffer: sunlit (all), sunlit (outside casters only), open sky, ridge.
    A **storage buffer, not a texture**, on purpose: the ground's fragment shader already reads 15 sampled textures
    and the phone (and WebGPU's guaranteed minimum) allows 16; other sessions may need that last slot. (Round 1: that slot is taken; the terrain reads 16 of 16.)
- `src/gpu/engine.js` (hook-up, 6 lines): creates FarLight after the coarse world's texture, binds its buffer to the
  terrain layout as binding 21 (fragment, read-only storage), and encodes its next pass each frame after the
  simulation's step.
- `src/gpu/wgsl/painted.js`: binding 21, the include, two new functions (`farShade`, `farSlope`), and three lines in
  the light section:
  - `lit *= mix(farL4.y, farL4.x, wk)`: inside the window only the shadows of land beyond it, beyond the window all
    of them (`wk` is the existing 64 m blend to the coarse world, so the two meet without a seam);
  - `nl = dot(farSlope(n, v.nrm, dist), sunDir)`: the mesh's broad lie tilted further with distance (gain 0 below
    200 m, 1.2 by 2.5 km, 2.1 by 9 km), so sunward flanks stay brighter than the sides turned away through haze;
  - `col = c * (sunC * direct * farS.y + (skyL + bounce) * open * farS.x)`: sky light reduced by the valley's
    openness (squared), and both sun and sky scaled by the ridge term (up to about +-35 %, more far off), all fading
    in from 60 m to 600 m away so the near light is unchanged.
- Places that are not worlds (lab, test) get a one-cell buffer that reads as all lit, all open, no ridge.

#### Cost
- Per ground pixel: 4 storage-buffer loads (one u32 each, bilinear by hand), their unpacking, and about 40 ALU
  operations (two normalizes, four smoothsteps, mixes). Estimate on the phone well under 0.25 ms at full picture size.
- Per frame: nothing while the window stays put. After a window move (at most every 6 s at full flying speed): one
  pass over 1024 x 1024 cells a frame for about 8 to 12 frames (5 loads a cell for the reaches), roughly 0.1 to 0.3 ms
  each on the phone. At load: the static pass (about 60 loads a cell, once) and the whole shadow at once.
- Memory: two rg32float 1024^2 (16 MB, the gathering), one rgba8 1024^2 (4 MB), the buffer (4 MB).

#### Tests / pictures
- `node tools/phys.cjs tools/tests/far-light.js --url "?place=snow&nogov" --out shots/far.png --w 1204 --h 540`
  (views ground, 60/300/1000-out, 1000/1400-down; `?views=600-edge,300-far,...`, `?at=x,z`, `?yaw=`, `?nofar` clears
  the buffer: shadows, sky and ridges off; the slope tilt stays).
- `node tools/phys.cjs tools/tests/far-light-map.js --url "?place=desert&nogov" --out shots/farmap.png --w 1600 --h 420`:
  the four channels over the whole world with the window outlined (the second channel shows the window's own
  shadows left out).
- Before and after: build the parent commit into another folder, serve it on 8081 and pass `--port 8081`.
- Seen: snow from 1000 m looking out and down, far ranges now modelled (ridges, valleys, shaded flanks) instead of
  flat; desert far dunes and mesas take shape and shade; prairie gains broad light and shade in its rolls (its world
  is nearly flat, so less). Ground views near the player unchanged. No seam at the window's edge.
- Unit tests and `node tools/bench-dry.cjs check` pass ("errors: none").

#### Left / known
- Shadows are as sharp as 21 m cells allow (soft over one cell); small mesas under about 40 m across cast little.
- Inside the window, shadows of land beyond it fall on the coarse world's height, not the window's own (a pit the
  player digs is not shadowed by a far mountain; nothing raised blocks a far shadow).
- The prairie's coarse world has little relief at the kilometre scale; most of its far look is the materials'.
- The light does not see the clouds' shadows any differently; cloud shadow is another area's.

### The air (aerial perspective, haze, the horizon)

Owner's request (shared): "refine how things look from further up in the sky ... but mostly how much better things
look from a distance". This part: the air between the eye and what is far off.

#### What was wrong (build 86 pictures, `tools/tests/views-air.js` and `views-high.js`)
- From 300 m and 1000 m the land ran on, hardly hazed, to where it stops being drawn (about 30 km), and ended in a
  hard line with a flat grey strip of "sky" under the clouds above it: the haze thinned so fast with height
  (`exp(-(eye - floor) / 200 m)`) that from 1000 m the whole 30 km of air in front of the land took only a third of it.
- Ridge behind ridge kept the same contrast and colour: no layers stepping back.
- The haze was the horizon colour at every amount, so a thin veil made far hills beige, never bluer.
- The sky under the horizon was the place's fog colour from 4 degrees down, a darker, greyer colour than the horizon
  just above it: a grey band where land met sky seen from high up.
- The warm side toward the sun and the cool side away only showed with the sun under 18 degrees (all three places
  have it higher), so the haze was the same all round.
- In the mountain world the haze floor sat at 30 m over the sea, and its valleys lie hundreds of metres higher: no
  valley haze at all.
- Specks (smoke, dust, spray, leaves: `particles.js`) had no air: a fire's smoke kilometres off stood out dark and
  sharp against hazed land.

#### What changed
All in the SKY section of `src/gpu/wgsl/common.js` unless said.
- **Two kinds of air** (`airTau`, returning three parts): the low haze as before (thickest at the haze floor, thinning
  over `hazeHeight`, summed along the slant), plus the deep air of the whole sky: `0.35 r + r^3` with r the distance
  over the place's `farHaze` (new place setting, m; carried in `F.skyMid.w`), thinned a little for high stretches
  (scale 6 km). It takes little within a few kilometres, and by 25 to 30 km everything is gone into the sky's colour
  from any height: the land meets the sky in haze, not at an edge.
- **Clear air takes the blue first** (`hazeThrough`): the linear part (the clear air's scattering) dims red 0.55,
  green 1.0, blue 1.8 times, so a far ridge turns bluer before it turns pale; the rest is grey.
- **Thin haze is bluer than thick** (`airTint`): a thin veil has the hue of the sky a little above the horizon mixed
  with the place's haze (bluer in the snow, dustier in the desert), at the brightness of the horizon; a thick one is
  exactly the sky's colour along that line (`airColor` now returns `skyBase` itself, no fog mixed in), so the far land
  and the sky beyond it are one.
- **The horizon sinks with height** (`skyBase`): the sky's gradient is lowered by (eye height over the haze floor) /
  24 km, at most 0.06, so from high up the bright band of haze lies where the land is lost, not above it.
- **A thin veil toward the sun shines** (`airTint`): forward scattering adds the sun's colour, times
  `max(dot(toward eye's view, sun), 0)^6`, to the thin part only (the thick part is the sky's colour, which has that
  glow already), so hills against a low sun stand in a glow.
- **Warm toward the sun, cool away** at any sun height: the band low in the sky is tinted (1.10, 1.02, 0.90) toward the
  sun and (0.86, 0.93, 1.05) away, fading out over the first few degrees up. The sky under the horizon follows the
  same tint.
- **Under the horizon**: the haze over the land is a colour between the horizon's and the place's haze colour, eased
  in over 0.03 .. -0.10 (it was the fog colour, 0.06 .. -0.04: a grey line). It is laid down before the warm/cool
  tint and the low sun's glow, so those carry on below the horizon (with a low sun the land toward it was a dark
  strip under a glowing sky).
- **The haze lies on the low ground round the eye** (`src/game/air.js`, `HazeFloor`, called once a frame from
  `main.js`; `engine.js` writes `sky.hazeLow` into `F.air.z`): every half second, the height below which a fifth of
  the land within 4.5 km lies (49 heights from `map.solidAt`, the coarse world beyond the window), never lower than
  the place's own floor, followed slowly (a quarter of the way a second). Valleys fill, ridges stand out of it.
- **Specks get the air** (`particles.js`, per vertex): beyond 60 m a lit speck has the haze laid over it
  (`hazeOver`), a glow is only dimmed by it.
- **Places**: prairie a little more haze (density 0.00014 -> 0.00017, `farHaze` 14 km: late-summer haze); desert
  taller, warmer dust (height 200 -> 420 m, density 0.00017 -> 0.00015, colour a touch warmer, `farHaze` 13 km);
  snow crisp (`farHaze` 16.5 km, otherwise unchanged).

Who uses it: everything already went through `airBetween` (ground and far land `painted.js`, `terrain.js`, plants,
flowers, folk and houses, the figure, dust devils), and the clouds' march uses `airAmt` and `airColor` (they get the
deep air too, so far clouds fade into the same haze as the land under them). `airAmt` keeps its signature.

#### Cost
- Per ground pixel (in `airBetween`): over before, one more exp and a cube in `airTau`, three exps instead of one for
  the coloured transmittance, two normalizes in `skyBase` that before only ran with a low sun, three mixes and two
  dot products in `airTint`. No texture reads. About 30 more ALU operations a pixel: well under 0.1 ms a frame on the
  phone at its usual resolution.
- Specks: the same work per vertex (four vertices a speck), only beyond 60 m.
- CPU: 49 height reads and a sort of 49 numbers every half second.

#### Pictures
- `node tools/phys.cjs tools/tests/views-air.js --url "?place=prairie&nogov&views=ground,sun,away,h300,h1000,topaway" --out shots/air.png --w 1204 --h 540`
  (also desert, snow; `topsun` at 1400 m toward the sun; `&noclouds` leaves the clouds out to see the land's horizon).
- `views-high.js`, `views-clouds.js` (horizon, sunset, high2000). (The `fire` view, which would show smoke in
  the haze, takes longer than 15 minutes here and gave no picture; the speck change is not shown in a picture.)
- Merged `ccr-d59877e4-vnyh0i` (places, water, people) at 5c35a41: people go through `shadeLit` -> `airBetween`;
  the new water reflects `skyBase`. Unit tests and `bench-dry.cjs check` (errors: none) pass after the merge.

#### Left / known
- In the snow world at 1000 m over the start the eye is about level with the cloud layer's base, and the clouds'
  picture draws a grey streaked band along the horizon there (clouds' area; with `&noclouds` the mountains meet the
  sky cleanly).
- The haze floor follows the eye: flying across the world it rises and sinks with the land below, slowly. It is the
  same for the whole picture at any moment (no seams), but a valley far off is hazed by the floor where the eye is.

### Dense clouds (2026-12-03, owner: "adding dense clouds ... how much better things look from a distance")

Files: `src/gpu/wgsl/clouds.js` (all of it), `src/gpu/cloudnoise.js` (one line: the weather map may be copied
out, for the map test), `src/gpu/engine.js` (the cloud passes and `_skyUniforms`). Nothing in `common.js` changed:
`cloudsBetween`, `cloudsOver`, `cloudShadow` and `cloudSky` read the clouds' picture as before (its scale comes in
`F.sky[0]`, which now describes the half-size history). Tests: `tools/tests/views-sky.js` (new),
`tools/tests/cloud-map.js` (new).

#### What changed, and why

- **Weather that varies across the world** (`weatherAt` in `clouds.js`). The weather map's slow channel lays
  weather systems some kilometres across over the 21.5 km: fair (clear land), broken heaps, and overcast **decks**
  (stratocumulus a few hundred metres thick, with lumpy tops and holes) where it is cloudiest and the air is not
  building; **towers** (up to 2.6 km) where the kind channel is high. Heaped clouds stay apart however cloudy it
  is (their cover is capped; decks take over above it). It all drifts with the wind (a system passes in some
  minutes). Measured from the map test, share of the world: prairie 35 % clear, 34 % heaps, 21 % decks,
  10 % towers; desert 79 % clear, 20 % heaps; snow 20 % clear, 35 % heaps, 45 % decks.
- **Lower, so a flyer can reach them.** The flyer's ceiling is 1400 m over the sea in the prairie and the desert;
  the clouds' base was 1190 and 1800 m. It is now the land's mean height + 300 + 0.45 x the place's base
  (prairie about 860 m, desert 1140, snow 1110 over its window's mean; round 1: the base no longer follows the window: one
  figure per world in the prairie and desert, the snow's 0.4 of a 12 km mean eased over 40 s, the start figures unchanged), and fair heaps are a few hundred metres
  deep (taller where the air builds), so from the ceiling one flies over decks and fair heaps, beside towers.
- **Shapes**: a flat base (the cloud starts within a few metres of it); higher up it takes more of the billows to
  make cloud, so a heap narrows into a dome and a tower into turrets; denser through (x1.6 to 2.2, and the
  extinction x1.5), so heaps are opaque with crisp edges; the fine noise erodes mostly at its largest cells
  (cauliflower, not fur).
- **Light**: three steps toward the sun at the top two quality levels (was: the top one only); the later scattering
  orders kept weaker so that the sides of the billows away from the sun stay shaded (they were clipped white);
  a diffuse term for what passes through a whole thick cloud and a greyer light from below, so that the base of a
  deck is a dark grey (not blue-black) and the inside of a cloud is a pale grey mist; thinned within 90 m of the
  eye, so the figure still shows inside a cloud.
- **High layers** (`highLayers`): altocumulus flocks 3.2 km over the base and cirrus streaks along the wind at
  6.8 km, each a single sheet read once per ray (two texture reads each), thicker in cloudier systems, faded edge-on.
- **Shadows**: twice as dark (the extinction used for the shadow map x2, on top of the denser clouds); soft-edged
  from the 90 m texels; they move with the drift and read clearly from the air.
- **Sharper picture for the same march**: the history is now at half the main picture's size (was a quarter; round 1: march and history capped at RES_STEPS[2]'s size).
  The march stays at a quarter (same cost); each frame it takes one of the four half-size pixels under each of its
  own, in turn (`SUB_ORDER` in `engine.js`). The resolve gives that pixel the new march (weight 0.28; round 1: max(0.18, 1/(n+1)), n the marches the pixel holds) and lets the
  other three keep their reprojected history, drawn slowly (0.03) toward the march read smoothly between its
  pixels; with no history they take that smooth read. The history is clamped to the range of the four march
  samples nearest it (widened by a third), which changes smoothly from pixel to pixel (a range per march pixel
  showed the march's squares as a mosaic).
- **March grain**: the jitter along each ray is taken on the march's own pixels, shifted for each of the four
  half-size pixels (taken on the half-size pixels, two apart, the noise was a smooth ramp and drew bands round the
  eye on near clouds); rays of 1.2 to 6 km are stepped finer near the eye (curve 1.45; was even steps).

#### Cost (phone estimates; the software GPU here measures nothing)

- March (quarter size, unchanged step counts 30/22/15): about the same. Per step a few more arithmetic ops
  (`weatherAt`); one more light step at quality 1; per ray, looking up, 4 texture reads for the high layers. The
  denser clouds end more rays early (the march stops when 99 % is hidden), which pays some of it back.
- Resolve: now at half size, 4x the pixels of before (about 0.5 MP at a 2 MP picture): per pixel 5 loads of the
  march (the four nearest, which also give the smooth read and the clamp; was 9 round each pixel), 1 for the smooth
  depth, 2 of the history. Estimate +0.1 to 0.15 ms.
- Shadow map: unchanged (256 x 256, 8 steps).
- Ground pixels: nothing added (they read the same shadow map and picture as before).
- Total: about +0.15 to 0.25 ms per frame. The governor's clouds knob still steps the march down.

#### Tests that show it

- `node tools/phys.cjs tools/tests/views-sky.js --url "?place=prairie&nogov&views=ground,groundup,a300" --out
  shots/sky.png --w 1000 --h 450` (views: ground, groundup, sun, a60, a300, a1000, down1000, base, inside, top,
  above; `top=` sets the ceiling for top/above, 1395 by default; snow needs about `top=1900` to be over its decks).
- `node tools/phys.cjs tools/tests/cloud-map.js --url "?place=prairie&nogov" --out shots/map.png --w 700 --h 700`:
  the whole world's clouds from above (heaps grey by top height, decks blue-grey, towers warm), and the shares.
  Its rules copy `weatherAt` and the heights in `cloudAt`: keep the two alike.
- `views-clouds.js` (storm, fire, hole, whirl, lift) for the powers: unchanged behaviour.

#### Left to do

- A storm's rain shafts and lightning show some sparkle while the history settles (the half-size pixels are
  refreshed every fourth frame).
- The place's cloud settings (`CLOUDS` in `main.js`) were left alone; the base is reinterpreted in
  `engine.js` (`_skyUniforms`). If the owner wants heaps higher in the desert again, that is the line.
- Cloud edges close to the eye (a few hundred metres) are soft, and show a fine dither for the first second after
  the view changes (each half-size pixel gets a new march every fourth frame); far clouds settle at once.
- `views-clouds.js fire` showed no fire catching at its spot in this build; the same view on the original build did
  not finish within 900 s here, so it was not compared (the smoke's drawing was not changed).
- Prairie start: the player stands at the edge of a broken-cloud system beside a big deck to the west, under a
  heaped cloud; looking west from the start is the deck's dark underside.

### Water from a distance and from the air (2026-12-03)

Owner's request: "refine how things look from further up in the sky ... but mostly how much better things look from
a distance". This part: lakes, ponds, rivers and the coarse world's water beyond the window, seen far off and from
the air.

#### What was wrong (pictures before: `tools/tests/views-water.js`, all three places)
- Water reflected only the plain sky gradient: no clouds in it, so from the ground a pond under a cloudy sky was a
  flat grey-white sheet, and from the air a lake was one flat colour.
- The ripples are a 3.1 m and a 1.3 m noise read at the pixel's size: from afar they flatten to a perfect mirror,
  so the sun's glitter (a very tight highlight on the ripple normals) vanished beyond a few tens of metres. No path
  of light toward the sun on a far lake.
- Far water (the coarse world, 21 m cells) was the depth read bilinearly: the shore was wherever any depth reached,
  a blob round each wet cell; nothing marked the land at its edge; the small far ponds were dark blots of wet ground.
- The coarse world packed lake ice into the snow byte, so beyond the window every frozen lake and glacier was plain
  snow, while inside the window the same ice is drawn as ice: no frozen lake read as ice from afar, and they changed
  look at the window's edge.

#### What changed
- **The coarse world's water number** (`src/world/stream.js`, new `shoreCode`, one line in `packWorld`; outside my
  files, the smallest change that gives the far water a shore and its ice): over water the depth (as before); over
  lake ice and glaciers 8192 + the ice's thickness; over dry land minus the distance to the nearest water or ice over
  64 m (two chamfer sweeps over the 1024 x 1024 world at load, a few tens of ms). Nothing on the CPU reads that number
  (`coarseHeight` reads only the height). Read in the shader by `farCode` / `farWaterMix` (`painted.js`): each of
  the four cells round a spot decoded and mixed, so the shore is a smooth line where the signed number crosses
  nothing (moved a few metres outward so a stream one cell wide keeps its width), the ice is known, and the land
  just past the shore knows how near it is. A world packed without the code still reads right (its water, no ice,
  no shore). `worldAt` gives `ice` and `shore` besides; its other outputs are unchanged. The vertex shader takes the
  far water's depth from `farWater` (decoded) instead of `worldHeight(...).y` (same four reads).
- **Ice beyond the window**: `Vw.z` takes the far ice's thickness, so the far lake ice and glaciers go through the
  same ice painting as the window's (frost-white to blue with its thickness, drifts of snow on it). From afar the
  drifts' edges are softened with the pixel's size (a hard edge a few pixels across made scales on far ice).
- **The water section** (`painted.js` "---- water"):
  - the sky *and its clouds* in the water: where the reflected ray meets the clouds' floor, how clear the sky is
    there, from the clouds' shadow map (layer 2 of the clouds' picture, 90 m texels), read as a cubic B-spline over
    pairs of texels (`cloudMapSmooth`, 4 reads) and displaced by the ripples (so their rims break up as on a real
    lake). Under-lit clouds are grey in the middle and sunlit toward their rims and the sun. Just above the horizon
    the reflection is the far shore, dark under the haze, not the bright rim of the sky (calm water only).
  - Fresnel (Schlick) on the ripple normal, with the slope too fine to draw at that distance (`sig`, grows as the
    ripple noise is read at smaller mips): a ruffled far surface never shows a perfectly glancing mirror, and the sky
    it reflects is a little higher. From the ground: mirror-bright at a glancing angle. From the air: 2 to 5 %, so
    the water shows its own colour: green-blue for a pond's few metres, dark blue for a lake deeper than ~4 m.
  - the sun's glitter: near the eye the old per-ripple glints (unchanged); further off a Beckmann lobe with the
    unseen slope as its width: a broad path of light toward the sun on a far lake, wider the rougher the water. In
    it, sparkles: cells a pixel across (across the line of sight, so they do not stretch into bars at a glancing
    angle), fixed in the world, each lit for a moment (7 a second) with the mean kept.
  - the wind on open water from afar: two reads of the noise (a streaky one 170 m along the prevailing wind by 34 m
    across, and an 83 m one), carried by how far the wind has blown (`F.drift.zw`, so they stay put in the world and
    run with the wind), read at the pixel's size (no shimmer): rougher patches and calm slicks. They set the ripples'
    strength near the eye and the unseen slope far off (the glitter's width, a little more sky caught).
  - the shallows: the bed shows pale and warm through a hand's depth to a metre of water (a pale ring round ponds
    and lakes seen from the air); from far off, water a pixel wide is given at least the colour of 0.7 m of water, so
    a thin stream still reads as water and not as its gravel bed.
  - the shore: round the far world's water the land within ~10 m of the shore is dark with wet (from the shore
    distance). The window's own shores keep the simulation's wetness (the window's water is on 3 m cells and a band
    from its depth showed the cells as steps).
- Near water (the fine window's rings, flow, foam, boiling, the powers' effects) is the same code as before.
- No seam where the window's water meets the far water: both are drawn by the same code; the depth blends over the
  window's last 64 m as before (`views-water.js` with `?go=0,-3840`, `edge300` / `edge60` / `edgesun`: the lake
  4 km north lies across the window's edge).

#### Cost
- Per water pixel, added: 6 texture reads (2 for the wind patches, 4 for the clouds' reflection) and about 100
  arithmetic operations (the cloud colour and far-shore mixes, the Beckmann lobe, a hash). Per ground pixel
  (all): a derivative of the position and a few operations for the shore band; beyond the window the decoding of
  the four cells already read (about 30 operations). Per vertex: nothing more (the far water's depth is the same
  four reads as before).
- Estimate on the phone: water covers a small part of most frames; with a lake filling a third of the screen, about
  0.15 to 0.3 ms. At load: the shore distance over the coarse world, a few tens of ms once.

#### Tests that show it
- `node tools/phys.cjs tools/tests/views-water.js --url "?place=prairie&nogov" --out shots/water.png --w 1204 --h 540`
  (pond, pondwest, pond60, creek300, lake300, north1000, river1000, creekedge, lakesun), the same with
  `&go=0,-3840&views=edge300,edge60,edgesun` (a far lake across the window's edge, its glitter path);
  `?place=desert&nogov` (oasis, oasis300, lake1000, lake300); `?place=snow&nogov` (start, lake60, south1000: the
  far glaciers as ice), and `?place=snow&nogov&go=0,4224&views=frozen300,frozen800` (a frozen lake in the far world).
- Unit tests pass (flight, powers, governor); `node tools/bench-dry.cjs check` ends "errors: none".

#### Left
- The window's own shorelines still follow its 3 m cells (stairs at a pond's rim from the air); a smooth shore there
  would need a higher threshold on depth, which would hide the thin sheets of water the powers make.
- The far world's creeks narrower than a coarse cell are not in the coarse world at all (the home creek ends at the
  window's edge); that is the coarse world's data.
- Reflections show the sky, the clouds and a dark band for the far shore, not the land itself (no hills or trees
  mirrored).
- The clouds' shadow map is not the cloud straight overhead but along the sun's ray through the layer, so the clouds
  in the water are where their shadows are, shifted toward the sun by up to a few hundred metres; seen in rippled
  water this does not show.

### Forests and fields from a distance (2026-12-03)

Owner's request (shared): "refine how things look from further up in the sky ... but mostly how much better things
look from a distance". This part: forests, groves, tall grass and flower fields seen from afar and from the air, in
the window and on the coarse world beyond it.

#### What was wrong (baseline pictures, build 86)
- A forest past where its trees are let go was a flat wash of one dark green, with a lattice of blots in it (snow
  valley from 300 m: rows and columns of dark spots); seen aslant the snow showed through it grey.
- Palms round an oasis vanished from 1000 m: the oasis was a flat green disc.
- Nothing stood up: a wood's edge, seen from the air, was a line painted on the ground; beyond the window a forest
  was a smudge, and on the horizon the coarse world's thin canopy drew stripes running away from the eye.
- The prairie from the air was soft blotches of green and gold, the same at every height; the 7 m noise in it
  flickered far off.

#### What changed

##### The painted crowns (`src/gpu/wgsl/painted.js`, the "tree crowns seen from afar" section and new helpers
`crownHash`, `crownCanopy`, `crownAt` placed just before `fs`)
- **Crowns, one by one**: a jittered lattice of crowns in world metres (5 m apart for pines, 8.5 m broad-leaved,
  7 m palms), as many standing as the canopy is thick. Each is a cone (pines), a dome (broad-leaved) or a star of
  fronds (palms), and its surface's normal goes to the ground's light, so each is lit on its sunny side and shaded on
  the other; the ground shows between them, darker, and each crown casts its shadow on that ground away from the
  sun. Pines carry a little snow on their tops where it is cold (as the drawn pines do).
- **Further off**: before a crown is small enough to flicker its detail goes over into the forest's mean colour
  (crowns and gaps mixed as much as each covers); clumps of crowns three times as wide, each lit on its sunny side,
  keep a grain in the canopy out to some kilometres.
- **Seen aslant the gaps close**: the lower the eye, the more the gaps show the sides of the trees beyond instead of
  the ground (a forest seen across is solid, from above it is crowns on snow).
- **Standing up (parallax)**: the canopy is read where the line of sight meets the crowns' tops (80 % of the trees'
  height) and their middle, not under the pixel. So a forest's far side rises over the land behind it, its near side
  shows a dark wall of crowns' sides and trunks, and the crowns move against the ground as the eye moves. It stops
  where a pixel is as wide as a tree is tall (it would not show, and the reads cost).
- **Shadow on the open ground** beside a wood, on the side away from the sun.
- **Thin canopy** shows as scattered crowns over the ground, not a faint wash (the coarse world keeps a few
  hundredths of canopy over open prairie: under 0.05 nothing is painted, it drew stripes far off).
- **Beyond the window** the canopy is the coarse world's, read by nearest cell with the spot wobbled by noise (no
  squares); far off, where cells are smaller than a pixel along the line of sight, a second read thrown along it by
  a pixel's reach turns the stripes into grain.
- Starts at 0.6 m a pixel (it was 0.7), full at 1.6: the ground under the farthest drawn trees is already the
  canopy's colour, so there is no line where drawn trees give way to paint.
- The kind of tree is the crown colour's w (1 pines, 2 broad-leaved, 3 palms), set per place in `plants.js`
  (`CROWN_STYLE`: snow 1, prairie 2, desert 3), so no change was needed in the engine.

##### The far groves (`src/gpu/plants.js`, `buildGroves`, `GROVES` shader, `Plants.loadGroves` / `drawGroves`)
- Cards of three tree tops side by side (pointed for pines, rounded for broad-leaved trees, tufts on slender stems
  for palms), turned to face the eye, the colour of the painted crowns, lit on their sunny side, dark at the foot,
  snow on cold pines' tops.
- Placed once at load from the coarse world (21 m cells, canopy at least 0.3; palms 0.12, for they stand thin round
  their water and the coarse cells average them down): every cell on a wood's edge, every cell on a ridge, one in
  three inside (for the grain of its top). World metres, so they stay put as the window moves; snow ~23 000 cards,
  prairie ~13 000, desert ~2 000. Sorted into 3072 m chunks. Building them takes about 10 ms at load.
- Inside the window a card shows only where the trees themselves have been let go (it grows in over the same band
  of sizes on the screen as the trees shrink away) and only while the live canopy there stands (a burnt wood loses
  them); beyond the window always. They fade as the eye looks straight down (the paint is the forest then), are
  dropped under a pixel, and stand a little taller kilometres off (up to 1.5 times at 6 km) so a far wood keeps a
  line of a couple of pixels.

##### Tall grass from afar (`painted.js`, the tall grass section, and the helper `grassPatch`)
- **A patchwork of grasses**: stands about 64 m across, each its own tint (bronze, blue-green, pale straw, deep green,
  plain), running softly into one another, warped by noise; from afar only (from 0.15 m a pixel).
- **Gusts**: broad paler, silvery bands (55 m apart) across the prevailing wind, travelling with the waves
  (`F.drift`), in clusters that come and go, strongest when looked at along the wind; with the wind's speed.
  (They use the prevailing wind's direction: the local wind's direction times a position kilometres into the world
  wound them into whorls like wood grain.)
- The finest (7 m) of the dry/green noise fades out where a pixel is over 2-6 m (it flickered).
- **Flower fields from afar** (the flowers section): the gusts pass over them too (heads nod, leaves show); a field
  of giants has a ragged rim instead of a ring, and seen from the side its rim shows the stems and leaves.
- Beyond the window the grass leans with the prevailing wind (the window's wind field read there was its edge).

#### Cost (phone, estimated)
- **Ground pixels near or over a forest** (only where `farW` > 0, i.e. past ~400 m on the phone): 2 canopy reads
  (was 4) + 3 more (along the line of sight twice, toward the sun) where the trees stand up, + 4 hashes of the
  nearest crowns (one PCG each) and their shading; in the band between near and far 4 more hashes for the clumps.
  Over the coarse world: the reads are single loads of the world texture (1 each). Pixels far from any forest: 4
  reads as before (2 soft-edge + 2 along sight/sun) and no hashes.
- **Tall grass pixels**: 4 hashes (patchwork) + 4 value noises (16 hashes) for the gusts, all ALU, no reads.
- **Giant flower field pixels**: 2 value noises (8 hashes) for the ragged rim.
- **Far groves**: one vertex-only pipeline, about 15-19 draw calls (3072 m chunks in view), 12-14 thousand cards in
  view chunks in the snow world (13 vertices each, most let go at once on a few operations: too near, too small or
  looked down on), fragment shader passes a colour. Follows the governor's plants knob (draws less far when it cuts).
- Altogether well under the 0.5 ms asked for, I estimate 0.2-0.35 ms on the phone, most of it the grass and the
  crowns' hashes where they fill the screen from the air. Not measured on the phone.

#### Tests
- `node tools/phys.cjs tools/tests/views-forest.js --url "?place=snow&nogov" --out shots/forest.png --w 1204 --h 540`
  (new): finds the densest stand in the window and looks at it from the ground, 60, 300 and 1000 m, straight down,
  out to the horizon, and from 3-4.5 km (`far`, `farhigh`). `?views=` picks, `?atw=x,z` a forest anywhere in the
  world (e.g. snow `?atw=5800,15000` the lake valley beyond the window, prairie `?atw=7881,10008` a grove beyond the
  window), `?noplants`, `?nocrown` (no crowns painted). The result lists draws, plant triangles and the far groves'
  draws and cards.
- `views-high.js` with `heights=60,300,1000&yaw=0.8` in all three places (the prairie's patchwork and gusts).
- Unit tests pass (flight, powers, governor); `node tools/bench-dry.cjs check` ends "errors: none".

#### Left
- The cards' colour and the painted mean are matched by eye, not measured against the drawn trees on the phone.
- A wood far off seen right along the ground still has no texture of rows of crowns (the paint is averaged there);
  the cards give it its outline only.
- Flower fields seen from afar are still flat apart from their rim (a field of giants does not cast a shadow on the
  grass beside it); the coarse world has no flowers, so the far land has none.
- The test pictures here are at 1204 x 540; the phone draws about 1.5 times finer, so everything that depends on
  pixel size (crowns' detail, the cards' let-go, where paint starts) happens further off there.

### Villages: where they stand, how they are laid out, how they look from afar

Owner's request (shared): "refine how things look from further up in the sky and adding dense clouds and better
village placement and characters and animations but mostly how much better things look from a distance".
This part: villages, where they stand and how they look from afar.

#### What changed

**Where (`src/game/villages.js`, new; called from `_plan` in `src/game/folk.js`).** Each 1152 m square of a world is
looked over at 36 spots (a 6 x 6 grid, jittered, the same every time). A spot is thrown out if it is in water, on
rock, under trees, steeper than 7 m over 60 m, within 45 m of water, or (snow only) dead level for 60 m round: the
coarse world has no ice of its own, but a frozen lake is flat to the centimetre there and land never is. The rest
are scored: water within 80-330 m (much more in the desert: oases), the edge of a forest 110-230 m off (but not
trees all round), lower than the land 450 m round (shelter; most in the snow), gentle. The best spot of a square
holds a settlement if its score passes the place's bar; none nearer than 520 m to another. The score and a die give
its size: farmstead, hamlet or village. Counts with seed 7: prairie 125 (28 farmsteads), desert 14 (by water),
snow 53 (30 farmsteads). Planning the whole world takes about 0.1-0.2 s in node.

**Layouts (`layout()` in villages.js)**, all from the village's own number, in metres from its middle:
- *shore* (water within 220 m, not desert): a road along the shore, houses on the land side facing it, strip fields
  behind;
- *road*: a road along the way the land runs most level, houses on both sides facing it, a well, strip fields behind;
- *square*: houses in a ring facing a well (desert: courtyard houses and tents; snow: cabins and yurts), spokes from
  the square to each door, a road out both ways, fields round about off the road;
- *scatter* (prairie hamlets): farms (a house and a barn each, with fields) spread 55-125 m out, paths to the well;
- *farm*: one home (and a barn), a pasture and two fields, a track out.
Prairie: wheat, green crops, ploughed earth, a fenced pasture (the livestock spawn in it), fenced kitchen gardens
behind some houses. Desert: green irrigated gardens toward the water, only where there is water. Snow: a fenced
paddock. Every settlement has trodden ground round its houses. Neighbours within 2.6 km are joined by a road
(bending once) unless the way crosses water or rock or climbs over 22 %.

**Waking** (`_wake`) builds the houses from the layout (same indices, so what befell a house is still kept by
index), each kept only where it fits (`_fits`: corners within 3.5 m, no water or ice, not among trees nor giant
flowers). People are capped at 22 a village (big villages have up to 12 homes).

**The home village** (`_homeSpot`) is chosen among dry gentle spots 110-540 m from the start by: the way the player
looks, distance, trees round it, giant flowers within 75 m, whether it can be seen from the start (land or a wood
between), water near, and how many of its houses would fit. Prairie: a road village 150 m off, in view; desert: by
the oasis, 190 m, in view; snow: 240 m behind the start in the one open stretch of the wooded valley (the old spot
was also behind; the valley ahead is forest). It is planned first, so tests that take the first awake village get
it; the rest of the world, home map included, is planned round it (380 m clear of the start, 900 m of it).

**Drawing** (`src/gpu/folk.js` `_loadVillages`, `drawFar`, `drawGround`, `drawSmoke`; shaders `FAR_HOUSES`, `FIELDS`,
`FENCES`, `SMOKE` in `src/gpu/wgsl/folk.js`; rows written by `_fillVillages` in `src/game/folk.js`):
- *Far houses*: villages not awake are drawn from their layouts within 9 km: walls, a roof (pitched, flat, a cone as a
  pyramid) and a chimney, 24 triangles, colours as the near houses (adobe from afar a bit darker, whitewashed about
  half the time, near and far, so desert villages show on sand). Far off a house grows up to 3 times so it stays about
  3 px across: a village reads as a cluster of roofs. Broken houses are left out, burnt ones darkened.
- *Ground*: yards, paths, roads, fields, pastures, gardens, paddocks are rectangles laid on the land (2 x 8 cells
  following its heights), soft-edged, drawn after the land without depth writes (like the creature shadows). Rows and
  furrows fade out below a pixel; a field's dark edge and a road are kept about a pixel wide, so from the air the
  fields are a patchwork and the roads lines. Inside the window they give way to what the powers did (char, fire,
  flood, ice, snow, ash). Within 7 km; small paths and gardens within 2.5 km.
- *Fences*: a post and two rails per 5 m span, within 450 m.
- *Smoke*: a ribbon facing the eye per smoking chimney (60 % of chimneys; cabins, timber houses, tents' crowns, some
  adobe roofs), rising 30-60 m, straight first then down the wind, puffs drifting up it; far off it is widened to at
  least 2 px (and made fainter), so a village's smoke shows from kilometres. Within 14 km; at most 2 plumes for a
  village beyond 2.5 km. Awake villages smoke from their live houses (none from a burning, burnt or broken one).
Heights for all of these come from painted.js's own `landAt` (shared as `LAND_WGSL`, not copied): the window's heights
inside, the coarse world beyond with the relief the terrain makes up there (dunes, swells, crags), so a far village
stands on the land as drawn. This adds 2-3 noise reads and a coarse-world read per vertex beyond the window (vertices
only).
Everything is in world metres (positions from the village's world position less the window's corner every frame;
noise in the field shader from `world.xz + F.world.xy`), and heights come from the same blend the terrain uses
(window heights inside, the coarse world beyond, mixed over the last 64 m: `groundY`), so nothing seams or moves
when the window moves.

Outside my files: `src/gpu/engine.js`, three one-line calls (far houses and fences before the land, ground after
it, smoke after the sky). The villages' bind group (`vLayout`) is my own; it reads the folk uniforms, the land's
shadow and height, the coarse world texture and the simulation's V, L, S, X fields.

#### Cost

Per frame, phone GPU, estimated (not measured: this container's GPU is software):
- Far houses: about 250-500 instances x 72 vertices (prairie from 300 m: 253); each vertex reads the land's height
  (4 or 8 texel loads) and the land's shadow once; their pixels are few (a few pixels a house). ~0.05-0.1 ms.
- Ground: about 450-500 instances x 96 vertices (3 height reads each within 1.5 km, 1 beyond). Per covered pixel:
  4 sampled texture reads (V, L, S, X; inside the window only), ~40 ALU for the pattern, then the usual lighting and
  air (`shadeLit`, as houses). Only pixels under a field or path pay; from 60 m over a village that is up to a third
  of the screen, from 300 m+ a few percent. ~0.1-0.25 ms, worst when hovering low over fields.
- Smoke: 60-140 ribbons x 48 vertices; per pixel 4 hashes of value noise and the air; near plumes cover a few percent
  of the screen. ~0.05 ms.
- Fences: up to ~100 spans x 90 vertices, near only. Negligible.
Total roughly 0.2 ms typical, 0.4-0.5 ms worst case; 3-4 extra draw calls. No new full-screen pass. CPU: filling the
rows walks every planned village once a frame (~125 in the prairie; layouts are cached).

#### Tests that show it

- `node tools/phys.cjs tools/tests/villages-view.js --url "?place=prairie&nogov" --out shots/vil.png --w 1204 --h 540`
  (new): ground (start looking at the home village), home60, home300, air1000 (toward a far village), far (700 m off a
  sleeping one, 120 m up), near (28 m up), plans (one of each plan inside the window). Also desert and snow.
- `views-high.js` (prairie `heights=60,300,1000&yaw=0.8`): the land was empty from 300 m; now villages, smoke and roads
  dot it to the horizon.
- `folk-scene.js` and `folk-act.js` still work (fire, fight, storm, mist; the burnt house shows from above).
- Unit tests pass; `node tools/bench-dry.cjs check` ends "errors: none".

#### Known problems and what is left

- The snow home village is behind the start (the valley ahead is wooded); its smoke shows when the player turns.
- Village houses may be dropped where trees or slopes are when it wakes (the far layout keeps them if the coarse
  world says the spot is dry): a house can vanish when a village wakes at 1.1 km. Rare on the prairie, more in snow.
- Fields are rectangles on the land; on a slope crossing a crest they can float or sink a little far off (the land's
  coarse triangles there); the depth nudge (0.5 %) hides most of it.
- Grass and flowers drawn one by one near the eye still stand on paths and fields (another session's area).
- The villages on the desert are few (the desert world has little water); more oases in the coarse world would bring
  more.
- A layout's houses don't know about the window's finer streams: a field may lie across a brook too thin for the
  coarse world (the field shows the water through only where it is deep).

### People: their bodies, clothes and how they move (2026-12-03)

Owner's request (shared): "refine how things look from further up in the sky ... characters and animations but
mostly how much better things look from a distance". This part: the villagers, children, spearmen and archers.

#### What changed

**Poses are worked out on the CPU now** (`src/gpu/folkpose.js`, new). Before, every vertex of every person worked
out the whole pose again (dozens of sines per vertex) and could only swing limbs by fixed angles. Now `PeoplePoser`
works out one set of joint angles per person per frame, and the PEOPLE shader only bends the mesh to it. That made
possible:
- **Feet planted.** Walking and running place each foot on the ground and move it back under the body exactly as fast
  as the body goes while it bears weight (checked numerically: each twelfth of a cycle the stance foot moves L/12),
  then swing it forward lifted (the heel kicked up when running). Heel strike and toe-off pitch the foot; the hips
  bob, sway over the bearing foot, roll and turn; the shoulders turn against the hips; the arms swing against the
  legs (elbows bent more as it runs); the head steadies and looks where it goes. `folkPhaseRate` for people is now
  L = 0.8 + 0.45 v per cycle (closer to real step lengths); the poser uses the same.
- **Hands where they belong** (two-bone arm IK with an elbow hint, wrists that turn and bend so a held shaft points
  where it should): hands on a hoe's shaft, an axe, the spear in a thrust, the bow and the drawing hand at the cheek,
  scratching the head, on the hips, folded, behind the back, a jar steadied on the head, firewood on the shoulder.
- **Blends, no snapping.** Each person (by its slot) remembers what it was doing; a new action blends in over 0.15 to
  0.4 s while the old one goes on being worked out. Arms blend by where they point (even-paced turning; opposite
  directions pass in front of the body), never by raw angles, which could whirl an arm through the body.
  Checked numerically (`snapcheck`, see below): no joint moves more than about 0.5 m in a frame except in fast swings.
- **Standing about:** weight shifts from foot to foot (the free knee eases), breathing (faster after running),
  looking about; turning on the spot takes small steps; turning while walking leans into the turn, head first.
- **Actions:** panic run with arms up and glances back over the shoulder (hopping on the spot when not moving);
  flailing and beating at itself when burning; cowering (crouched, hands over the head, trembling); puzzled (looks
  about, scratches its head, shrugs, in a cycle of its own); spear thrust with a lunge; javelin throw; bow (turned
  side-on, arrow from the quiver, nocked, drawn to the cheek, held, loosed, the string and a drawn arrow follow the
  hand); overarm stone throw with a step; a flinch when struck; knocked over (topples like a body under gravity,
  knees buckling, arms flung) and sprawled (breathing when out cold); **getting up** (sits up, onto a knee, up);
  tumbling limp through the air (limbs trailing more the faster it spins); treading water in deep water.
- **Chores** (new, in the game): hoeing (prairie), chopping wood (snow), gathering from the ground (all), arms
  folded / hands on hips / behind the back, children hopping about; walking villagers often carry a bucket
  (prairie), a jar on the head (desert) or firewood on the shoulder (snow); people wave at a stranger walking up.

**A new body** (`buildPeople` in `src/gpu/folk.js`): sturdier, a slightly large head (reads at a distance), round
head with a narrower jaw, a nose, ears, fists, shoes along the ground, hips/waist/chest/shoulders shaped, build varied
by person (broad or slight, stout or lean). Hair down the back (long, bun, braid). Props: hoe, axe, jar/bucket,
firewood, arrow.

**Clothes and faces by place** (chosen on the CPU, `outfit()` in folkpose.js, packed for the shader):
- prairie: women in long dresses with aprons and bonnets or hair in a bun or braid; men in shirts and trousers,
  vests or braces, belts, straw or felt hats, some beards or moustaches; guards in helmets and hoods.
- desert: long robes with a coloured sash; men in head cloths with a dark cord or turbans (wound stripes), beards;
  women in coloured head scarves.
- snow: fur-trimmed coats to the knee (trim down the front and round the hem), tall fur hats with ear flaps down or
  up, or hoods with a fur rim, scarves, fur boots, rosy cheeks.
- faces (drawn in the fragment shader, near only): eyes, brows, a mouth, cheeks, beards.

**From a distance** (the main ask):
- people are drawn larger the smaller a pixel is there: 1x up close, about 1.5x at 150 m, 2x at about 300 m (by
  metres per pixel, so it follows the resolution the governor picks). Their shadows and the marks over their heads
  grow to match.
- every part is pushed out along its normal by about 0.4 of a pixel (each limb stays about a pixel wide, so figures
  do not break up or flicker); thin shafts (spears, bows, arrows) stay at least a pixel wide; colours are a little
  stronger far off; parts smaller than a pixel (nose, ears, bowstring) are left out.
- see `tools/tests/folk-anim.js` (sets far) and `tools/tests/folk-far.js` (the real village from 60, 150, 300 m up).

#### Files touched
- `src/gpu/folkpose.js` (new): the poser, outfits.
- `src/gpu/folk.js`: `buildPeople` (rewritten), `folkPhaseRate` (people's line), FolkDraw: a people-only instance
  buffer (`bPeople`, 12 vec4 a person) filled by the poser in `prepare()`, the people pipeline reads it; the people's
  shadow and mark sizes in `prepare()`; `shown[0]` (triangle count for the meter). Nothing of the animals or houses.
- `src/gpu/wgsl/folk.js`: PEOPLE rewritten (its own output struct `PVOut`; HEAD, CREATURE_OUT and the other shaders
  untouched).
- `src/game/folk.js`: people only: chores and carrying when calm (`CHORES`, `_chore`, also at spawn), waving at a
  stranger, cowering in `flee`, getting up as action 5 in `_still` (and knocked down again while rising), a person's
  fall rate in `_creature` (the line that eases `tilt`: people topple, animals as before), the people's two extra
  numbers in `fill()` (row 15: chore, throw or 20 swimming; row 23: slot + 1). The row layout is unchanged in size.
- tests: `tools/tests/folk-anim.js` (line-ups of every pose: idle, walk, run, acts, puzzle, chores, fight, down,
  faces, far), `tools/tests/folk-far.js` (the real village living a while, from the ground and 60/150/300 m up).

#### What it costs
- GPU, per person: the mesh is 699 vertices, 1133 triangles in all parts; a person shows about 620 (body) + 60-180
  (hat, skirt, hair, scarf, held things), so about 700 triangles drawn (the old one showed about 280-380). Each
  vertex now does much less work (no pose maths: about 10-16 sin/cos for its joints instead of the whole pose); the
  outfit is decoded from one packed number and hidden parts return before any hashing. Fragment: the head part
  checks a few distances for the face (near only), the torso a few bands for vest/braces/apron/sash; no extra
  texture reads. For a village of 10-40 people that is 7k-28k triangles; estimate well under 0.1 ms on the phone.
  No new passes, no new draw calls (still one draw for all people).
- CPU: the poser takes about 0.14 ms a frame for 64 people on this machine (perhaps 0.4-0.6 ms on the phone's
  CPU; a village of 10-16 people a quarter of that). It allocates small arrays; if the phone shows GC hitches, the
  first thing to do is reuse scratch vectors in folkpose.js.
- Upload: 192 bytes a person a frame (was 96 for the shared row, which is still sent too).

#### Tests that show it
- `node tools/phys.cjs tools/tests/folk-anim.js --url "?place=prairie&nogov&sets=idle,walk,run,acts,puzzle,chores,fight,down,faces,far" --out shots/anim.png --w 1204 --h 540`
  (also `?place=desert`, `?place=snow`)
- `node tools/phys.cjs tools/tests/folk-far.js --url "?place=prairie&nogov" --out shots/far.png --w 1204 --h 540`
- `tools/tests/folk-look.js`, `folk-scene.js`, `folk-act.js` still run (behaviour test: fire → flee/hide/fight, hits).
- Unit tests pass; `node tools/bench-dry.cjs check` ends "errors: none".
- Numerical checks I used (not kept in the repo): FK of the poser's angles against its IK targets (hands and feet
  within a millimetre), stance feet moving exactly at the body's speed, and the biggest per-frame joint move through
  a scripted sequence of every action.

#### Left to do / known
- Time bent by the powers slows the game's people but not their idle animation clock (they breathe at normal pace in
  slowed time); stopped time holds them only through the game's own speed. Frozen holds the pose exactly.
- Panic's arm-raise when the alarm comes is quick (0.2 s), by design, but at walking speed the change of gait (walk
  to run) can make a stance foot slip a little for a few frames.
- Villagers in the game never carry the pitchfork/club (weapon 3); the shader and poser still support it.
- The archer's turn side-on uses the pelvis and spine; the feet do not step round (they stay planted).
- Far-off growth is a trick: at 300 m a person is drawn about twice life size (still smaller than a house).

### Animals: their models, gaits and behaviour (2026-12-03)

Owner's request (shared): "refine how things look from further up in the sky ... characters and animations but
mostly how much better things look from a distance". This part: the four-legged animals, rabbits and birds.

Files: the animal parts of `src/gpu/folk.js` (ANIMALS table, `buildBeasts`, `folkPhaseRate`/`beastStride`, the far
mesh and the drawing distance in `FolkDraw`), `BEASTS` and the bird and rabbit parts of `SMALL` in
`src/gpu/wgsl/folk.js`, and the animal behaviour in `src/game/folk.js` (`BEAST` table, `_herd`, `_beast`, `_apart`,
`_blendAct`, `_bird`, the animal lines of `fill()`). New tests: `tools/tests/beasts-look.js`, `tools/tests/beasts-act.js`.

#### What changed

**Legs and gaits (BEASTS).** Legs were stiff sticks swung by a sine. Now each leg is a jointed column (upper leg,
cannon, pastern and hoof, or a paw, a bear's flat foot, a camel's pad) and the shader works out where its foot is,
then bends the leg to reach it with a two-bone solve (`joint2`): a knee that folds forward on the fore legs, a hock
that points back on the hind. A foot on the ground stays where it was put down while the body goes over it, so feet do
not slide: the stride is worked out the same way in the game (`beastStride`, feeding `folkPhaseRate`) and in the
shader (a horse's runs from 1.8 m a cycle walking to about 5 m galloping). Footfalls per gait, by kind:
- walk: lateral sequence (left hind, left fore, right hind, right fore), every kind;
- trot: diagonal pairs (horse, deer, goat, sheep, bison, wolf); a camel paces (the pairs on each side); a bear ambles;
- canter (three beats with a leading fore) for the hoofed; a wolf, bear and camel lope into a rotary gallop with the
  back flexing (the spine bends: `bodyPose`);
- gallop: transverse for horses, bison, goats and sheep; rotary for wolves, bears and camels; a deer bounds (the
  hinds together, then the fores).
The body bobs twice a cycle at a walk and trot, rocks once a cycle at a canter and gallop; the head nods at a walk and
a gallop and not at a trot; the neck reaches out at speed; a horse carries its tail high at a gallop and a deer raises
its white tail as it flees. Lifts, duty factors and offsets blend by speed for the animal's size.

**Shapes and coats.** The body barrel has more rings and each kind gets an outline (table row 14: a deeper chest, the
belly tucked up before the hind legs, withers, rump): deer and wolves are slim-waisted, bison humped at the shoulder
and sloping behind. Thighs and forearms are thick, cannons slim, hooves flared. Proportions were redone for wolves
(bigger, thicker neck and ruff, longer head, upright ears), goats (stockier, longer horns), bears (rounder head,
bigger round ears), horses (deeper body, stouter legs), and bison darker. Markings (row 15): a deer's pale rump and
white tail underside; a wolf's dark saddle, pale cheeks, muzzle and lower legs, dark tail tip; horses' socks and
blazes by seed (as well as the six coats); a bison's paler cape; goats black, brown, white or patched (patches from a
hash of the mesh, per facet); a bear's grizzled back and pale muzzle; coats by place as before (grey snow wolves,
golden jackals, white mountain goats).

**What they do.**
- Grazing really shows now: before, the game never advanced the action's time, so the head never went down. Animals
  graze for 8-24 s (a fore foot forward, chewing, lifting the head now and then), lie down to rest with the legs folded
  under (kinds that do: bison, sheep, camels, wolves...), or wander within the herd.
- Someone walking up (or flying low over): at 1.6-2.5 times its shyness an animal stops, lifts its head and stares,
  turning to face them; one by one the rest of the herd looks up too. Closer, it starts: a horse or a bear rears up
  where it stands, a deer springs up on all four legs with its tail raised, the others fling up their heads; then they
  run.
- A herd bolts together: each runs mostly the way the herd runs (away from the threat from the herd's middle), pulled
  back toward the others when it strays, the ones behind hurrying; they keep a little apart (`_apart`).
- Herds now travel: after grazing a while the herd sets off 60-170 m together, each member keeping its own place in a
  loose band (horses and deer sometimes at a trot), then spreads out to graze again.
- Knocked down: on its side, legs stiff (twitching as it struggles). Getting up: it rolls onto its chest with the legs
  folded, straightens the fore legs first, then the hind (`rise`, 1.6 s). Thrown hard or out cold it hangs limp in the
  air (`limp`), otherwise it kicks.
- Actions blend: what is drawn (`dAct`, `dAt`) eases the held pose out before the next begins, so a grazing head does
  not pop up when it looks round or bolts.
- Birds: the flock circles keeping a little apart and flying the way the others fly; a bird flaps to climb or catch
  up and glides when it can (vultures and hawks mostly soar); every half minute or so the flock glides down together to
  a dry spot, flares (wings forward and up, tail fanned, legs down), pecks and hops about, and goes up again together,
  at once if frightened (beating hard). The drawing takes its gliding and flare from the game (row 15 and 23).
  The wing's downstroke is quicker than its upstroke and the outer wing trails.
- Rabbits bound: the hind legs push off, it flies stretched out, lands on its fore feet, swings the hinds past them;
  the white tail flashes.

**From a distance.**
- Animals are drawn to 1.3 km (people still 600 m): a herd shows from 1000 m up when it is under the flyer.
- Far off an animal is drawn a little bigger (at least about 7 pixels long, at most 3.2 times its size), and its
  shadow with it, so herds read as animals at 150-500 m and as clusters of dark shapes from the air.
- Far off they are drawn a little darker (to 0.62 at 600 m), so they stand out of the hazed grass as dark shapes do.
- A coarse mesh is used beyond 70 m (about 250 vertices and under 250 triangles shown against 700 and about 750 near):
  far animals cost less than before, near ones more.

#### Cost
- GPU: no new passes, no texture reads, no per-pixel work added (fragment shader unchanged but for the eyes as before).
  One more draw call (the far animals). Vertex work: the fine mesh (699 vertices, 1224 triangles of which about 750
  show for one kind) only within 70 m, the coarse one (250 vertices) beyond; per vertex a two-bone solve for leg
  vertices and a few rotations. With 60 animals in view, mostly far, the vertex count is below what it was (391 for
  every animal before). Far animals cover a few more pixels (grown), a few thousand pixels at most. Estimate: well
  under 0.1 ms a frame on the phone, likely a saving when many animals are far.
- CPU: per herd an O(n^2) spacing check (at most 12 members), per flock the same (at most 8); negligible.

#### Tests
- `node tools/phys.cjs tools/tests/beasts-look.js --url "?place=prairie&nogov&sets=kinds,gaits,acts,small,herd,air" --out /tmp/b.png --w 1204 --h 540`
  (`&kind=11` for another kind's gaits and actions, `&phases=0.5,2.4`; `?place=desert` or `snow` for those animals).
  Pictures: every kind close from the side; one kind in stand, walk, trot, canter, gallop; grazing, alert, startled,
  attack, resting; lying, getting up (twice), thrown limp and kicking; birds and rabbits; herds from the ground, 60 m,
  300 m and 1000 m.
- `node tools/phys.cjs tools/tests/beasts-act.js --url "?place=prairie&nogov" --out /tmp/a.png --w 1204 --h 540`
  (about 9 minutes here): horses and bison near the player graze and rest; the player walks up (`near`: all staring,
  `calm:4`), closer (`startle`: all `flee:3`), they bolt (`together`: 1 means all run one way; it was 1.0); a storm
  over the bison (down, thrown), later getting up (`(rising)`).
- `tools/tests/folk-act.js` and `folk-look.js` still run as before; `node tools/bench-dry.cjs check` ends "errors: none";
  the three unit tests pass.

#### Left to do
- A leg's foot stands on level ground in the animal's own frame: on a slope the downhill feet do not reach down.
- Animals turn by yawing the whole body; a turning gallop does not lean into the turn.
- Swimming animals walk in the water rather than paddle.
- Rabbits and birds still use their old meshes (only their motion changed); birds' kinds (crow, hawk, raven,
  vulture) are told apart only by colour and size.
- Village livestock graze and rest but do not travel as herds.
- Fire: a burning animal runs about as before (no rolling).

## Round 1: performance first, then the worst-looking things (2026-12-03, after the phone's Quick check of build 222: 17.4 ms of work at full clock against a ceiling of 8-11, sharpness at its floor 92 % of the time)
Planned from an audit of build 222 (`AUDIT-227.md`, the plan and what was deferred in `PLAN-227.md`). Nine packages, each
built by its own Claude cloud session on its own branch (`ccr-b27f577a-uc4k9k-<package>`). A separate reviewer session
tried to break each one (`tools/workflows/reviewer-brief.md`), the package's session fixed what was confirmed, and the
packages were merged here one at a time: land-lod, measure, governor, ground-shader, villages-life, window-move,
plants-folk, sim-tiles, clouds. Merge notes that matter later:
- **No free texture slot on the ground.** The terrain's fragment stage reads 16 sampled textures, the phone's limit (and
  WebGPU's guaranteed minimum). util.js `checkPipeline` stops, while loading, any pipeline whose groups together pass the
  limit (`sampledLimit` lets only terrain have a 17th, and only where the device grants it; the phone does not). New
  data for the ground goes in a storage buffer (as far light's binding 21) or into a texture already bound.
- **The governor** (third version rebuilt: `src/core/governor.js`, knobs in `src/core/knobs.js`). It reads the clock
  off the `sim: light` stage (water depth now rests on dry tiles, so its work changes). Knobs: resolution, particles,
  simulation, clouds, plants (trees let go: `engine.treeLetGo`, u[87]), far (`landDetail`, `groveReach` u[83],
  `farFolk`). A new cost on the phone gets a knob there; levels are remembered per place.
- **Tiles at rest** (sim-tiles): the `Sim` uniform struct gained `rest` at its end (a new uniform after `world` goes
  after `rest`); `sim.tileCensus()` feeds the report; a step wakes on a window move by watching `coverGen` and
  `restored`; `destroy()` frees `this.scratch` and `this._moveRes` (window-move's load-time objects). The census object
  is `this._tiles` (`_census()` is window-move's method). `tools/tests/rest-ab.js` proves the fields bit-exact with rest
  on and off.
- **The moved window is built ahead** (window-move: `stream.ahead`, `sim.shiftAhead`). `tools/tests/move-harness.mjs
  --check` takes its field list from `sim._shiftList`.
- **People's slot C[o+23] is fractional** (slot + 1 + slow/16): read it with floor.
- **Clouds**: the base no longer follows the window (one figure per world in the prairie and desert; the snow's eased
  over 40 s), anchored at the old start figure: the height itself is unchanged (the owner's taste question, afar-1,
  is open). The cloud uniform block is 56 floats (`CLOUD_RU`); the march's group 1 holds the blue-noise tile
  (binding 6); cloud textures are capped at RES_STEPS[2]'s size; the menu's Reset calls `engine.resetSky()`.
- **Measuring**: the Quick check reports page work by part, per-stage simulation cost and a census; a new Costs run
  (`?bench=costs`, 'Costs (4 min)') times each part of the picture switched off in turn at the phone's own levels.
- **Tests added**: `still-ab.js` (identical stills from two builds), `rest-ab.js`, `move-harness.mjs`,
  `makerect.test.mjs`, `lod.test.mjs`, `bench-costs.test.mjs`, `plants-draws.js`, `plants-alloc.cjs`, `far-knobs.js`,
  `cloud-base.js`, `cloud-history.js`.
- Statements earlier in these notes that round 1 made untrue are corrected in place, marked "(round 1: ...)".
What each session wrote follows, as written (headings two levels down; pictures under `notes/<package>/`).

### Package land-lod (round 1, performance): the ground mesh at the detail the screen can show

Findings addressed: pic-6, gov-4, gov-7 (see `tools/workflows/phone-findings.md`). Branch
`ccr-b27f577a-uc4k9k-land-lod`.

#### What changed and why

1. **Height pyramid** (`terrainlod.js setHeights`, called from engine.load). Built once at load: min/max of the top of
   the land plus the water on it (what a vertex stands at), over the coarse world (1024 cells of 21 m) for a world, or
   over the map's own land for a place that is not one (test, lab). Level 0 is a plain array of the cells (4 MB for a
   world), levels 1-10 hold min and max (2.8 MB). No per-cell work after load: a window move only re-queries the
   window's box from the pyramid (`setWindow`, called from engine.shift, unchanged signature).
2. **Per-node height bounds for culling** (`_visibleNode`, used by select/_node/_emit). A node inside the world uses
   its own pyramid range with today's margins (-30, +60). Where it overlaps the window, 40 m more on top (the
   simulation piles sand, snow, ice and water) and the window's lowest underneath. Nodes beyond the world's edges
   (mirrored land), places without a pyramid, `?lod3d=0`, and an eye less than 40 m over the ground use today's
   global box (on the ground nearly every node is in view, so the query would only cost page time).
   `_visible` (plants and flowers, through engine._seen) is unchanged.
3. **3D distance with one height per frame.** `hc = max(0, camY - yRef)`, where yRef is the highest land in the
   pyramid within max(1 km, 3 x the eye's height over the ground) of the eye, plus 60 m. `_dist2` adds hc², and the
   vertex shaders use the same number (`u[66]` = `F.lod.z`, through `lodDist` in LOD_WGSL), so the CPU's choice and
   the vertex sliding agree. Beyond the radius a higher hill is drawn at most about 5 % coarser than true 3D distance
   would give. On the ground hc is 0: nothing changes there.
   - Deviation from the plan's text: the plan wrote `yRefCam = max(lod.yMax, ...)`. lod.yMax is the box of *all* the
     land (the world's highest + 60, 596 m on the prairie), which would make hc 0 at 300 m and give no gain; the
     sceptic's note it came from took lod.yMax to be the window's box. I use the pyramid's local maximum instead, and
     the test measures how far the window's own (finer) land and water stand over the pyramid: at most 9.2 m over
     and 23.6 m under it (desert; prairie 4.4/2.5, snow 6.3/4.9), against margins of 60 and 30.
4. **Crack-free edges, whatever range0** (new; needed for the resolution tie). The node test found that today's
   mesh already has crack mismatches: on every view, about 850 of 19000 neighbouring pairs, all at the far levels
   9-12 (11-60 km, where REACH < 1 makes each level reach only 1.65-1.7x the one before, so a coarse piece is still
   sliding where its finer neighbour has finished). With range0 under about 57 m the same happens near the eye
   (at range0 27.5: slides of up to 0.6 of a cell at levels 0-8). Fix: each piece carries 4 flags in the fraction
   of its level (`inst.w = level + edges / 16`): an edge whose neighbour square lies within the finer level's range
   (exactly the CPU's own rule for drawing that neighbour finer) is held on this level's grid (`lodMorph` in
   LOD_WGSL). The finer side always reaches k = 1 at that edge by the selection rule, so the vertices meet. Result:
   0 mismatches on every view, at both range0 44 and 27.5. Where today's slides were 0 (near levels at range0 44)
   nothing changes; at the far levels the slits are gone.
5. **Detail follows the picture and the far knob** (engine.frame, before select):
   `lod.setDetail(max(20, 44 * clamp(renderH / 875, 0.6, 1) * (landDetail ?? 1)))`. At the phone's level 2 and up
   range0 stays 44; at levels 5-6 (render height 612/546) it is 30.8/27.5.
6. **skipBeyond** (`select(viewProj, cx, cz, cy, skipBeyond)`): engine passes `parts.farLand === false` (measure's
   Costs run) and then nothing beyond the window is drawn.
7. **gov-7: the canvas follows the picture at levels 5-6** (`engine.setResolution` -> new `_fitCanvas`). The canvas
   backing store becomes renderW x renderH (CSS size unchanged, so the browser stretches it); below level 5 it goes
   back to cw x ch. Separate fields `canvasW/canvasH`; `cw/ch`, the targets and RES_STEPS are untouched. Only on a
   level change, never per frame, never with the read-back presenter. engine.load (line 60) records the full size
   and re-applies the fit (a place loaded while at level 5-6). The post shader already scales uv by w/cw, so the
   pass to the screen copies the picture 1:1 into the smaller canvas.
8. **Vertex shader, small exact saving** (painted.js vs): beyond the window of a world (worldBlend = 1) the window's
   water depth (a 4-texel bilinear read, twice) is no longer read and then thrown away; the world's water is used
   directly (mix(x, w, 1) = w).

`?lod3d=0` restores today's metric and box for A/B (the edge flags stay: they only remove cracks).

#### Before / after counts

`node tools/tests/lod.test.mjs` (node, no GPU; phone aspect 2746x1093, three spots x eight yaws per case, the
worlds built at their home windows). Pieces of 512 triangles each; "floor" is range0 27.5 (levels 5-6).

| world | view | pieces before | after (range0 44) | after at the floor |
|---|---|---|---|---|
| prairie | ground 2 m, pitch 0.08 | 402 | 402 | 215 |
| prairie | 300 m, pitch 0.35 | 593 | 274 | 139 |
| prairie | 300 m, level | 390 | 236 | 123 |
| prairie | 300 m, looking down | 430 | 186 | 98 |
| prairie | 1000 m, pitch 0.35 | 248 | 190 | 93 |
| desert | ground | 397 | 397 | 211 |
| desert | 300 m, pitch 0.35 | 586 | 280 | 144 |
| desert | 1000 m, pitch 0.35 | 333 | 191 | 94 |
| snow | ground | 429 | 429 | 234 |
| snow | 300 m, pitch 0.35 | 623 | 315 | 163 |
| snow | 300 m, looking down | 478 | 467 | 250 |
| snow | 1000 m, pitch 0.35 | 708 | 227 | 118 |

- Ground: within 0 % of today at range0 44, and no piece within 300 m coarser than today (checked piece by piece).
- Crack mismatches: before 845-1086 per case (300-360 looking down), after 0 at range0 44 and at 27.5.
- Snow looking down from 300 m barely changes: the peaks within a kilometre stand over the eye, so hc is 0 (correct:
  that land is near).
- The phone flies at levels 5-6: 300 m pitch 0.35 goes from about 590-620 to 140-165 pieces (about 300k -> 75k
  terrain triangles), each with the 5-landAt vertex shader in both the binning and the render pass.
- Page time of select (node, prairie, 4000 runs): ground 21 -> 21 µs; 300 m 30 -> 55 µs (the pyramid queries; fewer
  than half the pieces come out).
- In the game (software GPU, views-high.js on the prairie, all draws): 300 m out 648k -> 444k triangles, 300 m down
  688k -> 450k; 1000 m out 471k -> 410k.

#### Pictures

1204x540, before (build 230) and after, same scripts, software GPU. Note: this container's picture is 540 px tall, so
range0 here is already 27 (the floor's value), the hardest case for the look.

| views | mean / max difference (0-255), share of pixels over 8 | seen |
|---|---|---|
| views-high prairie 300 m out / down | 1.07 / 1.63; 1.0 % / 1.6 % | same; faint sub-pixel shading on the far hill and rocks |
| views-high prairie 1000 m out / down | 0.66 / 0.51; 0.1 % | same |
| views-prairie start, feet, knoll | 0.08, 1.97, 2.08 | same (differences are grass sway and timing) |
| views-desert start, dunes, mesa | 0.43, 0.15, 0.39 | same (the first dunes/mesa run differed: the rig's probe put the player at another height in one of the runs, not the drawing; rerun matched) |
| views-snow start, ridge, down | 0.49, 1.41, 0.52 | same |
| ?place=test, 2 m and 300 m | 0.17-0.99 | same |

Maximum differences of ~100-140 are single pixels at cloud edges and grass blades (temporal noise). No cracks, no
holes, no pops in any. Committed: `notes/land-lod/prairie-300m-before-after.jpg`,
`notes/land-lod/desert-mesa-before-after.jpg` (top before, bottom after).

Other checks: world-walk.js on the prairie (two window moves, pictures after: no cracks), world-keep.js (ok: true).
`?lod3d=0` runs (300 m: 526k triangles against 444k with it on, 648k before). `?present=canvas` does not start on
this container's software GPU for the old build either ("device destroyed"), so `_fitCanvas` was checked with the
read-back presenter set aside for the call: levels 4 and 3 keep the canvas 1204x540; 5 gives 674x302, 6 gives 602x270
(the render size), the targets and cw/ch stay 1204x540; with the read-back presenter nothing changes.

#### What the next Quick check should show

- Flying at 300 m: fewer ground triangles (the census line's tris), the picture pass in flight down by about 1.5-3 ms
  at full clock if the terrain vertex work is what the critic thinks; fewer hitches over the far view.
- On the ground at the floor: range0 27.5 instead of 44 (about half the near pieces), a few tenths of a ms.
- 'pass: to screen' at levels 5-6: about 0.67 -> 0.3 ms at full clock (the canvas is 0.6-0.75 MP instead of 3).
  A short hitch when the governor crosses between level 4 and 5 (the swap chain is resized).
- No slits in the far land (they were rare and hazy before; now none).

#### Review fixes (coordinator's adversarial review of 6f05801)

- [major, fixed] `_fitCanvas` ran inside `setResolution`, which the governor calls after `engine.frame` has
  submitted (main.js:475 frame, :480 governor.update): resizing the canvas in that task drops the frame being
  presented (one black frame per level 4<->5 change). Now `setResolution` only marks `_canvasDirty`, and
  `engine.frame` applies the fit at its start, before `getCurrentTexture`. The load-time call stays.
- [remark] Window nodes are culled with their pyramid range + 100 m on top and the window's lowest - 30 m underneath.
  What the simulation can do to the land is far inside that: the tallest thing a power raises is an ice wall of at
  most 12 m (powers.js ICE: min(clamp(R x 0.6, 2.5, 12), ...)); the black hole leaves a hole 7 m deep (HOLE.deep);
  heavy gravity presses soft ground in by about press x soft (metres); the lift heaves it by a fraction of a metre; every
  power but the wind reaches 50 m at most. Sand and snow drift by metres. So no margin change.
- [remark] The held-edge snap of up to about 0.7 of a cell at levels 5-6: see the risks below.

#### Risks

- Culling trusts the pyramid: a node inside the world whose land rose more than 60 m over the coarse cells (100 m in
  the window) could be culled while in view. Measured static difference is under 10 m; powers pile metres, not tens.
- hc trusts the pyramid within the radius; a spire finer than 21 m cells standing more than 60 m over its cells would
  be drawn a level coarser from above. None found on the three worlds.
- Edge flags pack 4 bits into the instance's level (exact in f32 for levels <= 12); anything else that reads
  `lod.inst[...+3]` as an integer must floor it (nothing does today besides terrainlod's own sort).
- At range0 27.5 a held edge stays on its level's grid while the piece's middle slides: where the neighbour switches
  finer, its odd vertices on that edge snap back by up to about 0.7 of a cell. Sub-pixel on gentle land; maybe a
  pixel or two on steep slopes, only at levels 5-6. (Before, this would have been a crack.)
- Two-level jumps between neighbours (not fixed by the flags) need range0 x (2 R(l-1) - R(l-2)) >= 22.6 m; with the
  far REACH values that holds down to range0 about 32 for levels 9-10 and not for 11-12 below range0 45-56. The test
  finds none in any case (they would show as mismatches); they are 30-60 km off in the haze.
- `_fitCanvas` resizes the canvas on a level 4<->5 change: one swap-chain rebuild, possibly a one-frame hitch on
  Chrome Android. The browser's stretch is bilinear like the post pass's.

#### For the coordinator when merging

- engine.js: my lines are 52-60 (line 60: canvasW/H and `_fitCanvas()` at load), 134-140 (pyramid, `use3d`,
  `setHeights`), 304-313 (`setResolution` + `_fitCanvas`), the `setDetail` line before select (~329), select (~330)
  and u[64..67] (~345). Nothing in 138-146 (ground-shader's bake goes after my block; the line numbers shifted by
  +4 below my block).
- painted.js: only `vs` (lodMorph, and the depth block). terrain.js: only its vs. LOD_WGSL (terrainlod.js) gains
  `lodDist` and `lodMorph`; `lodReach` is unchanged.
- Interfaces kept: `F.lod` = (range0, 0.7, hc, 0); `select(viewProj, cx, cz, cy, skipBeyond)`; `_visible`
  unchanged; `setResolution(level)` same signature; RES_STEPS untouched; reads `engine.landDetail ?? 1` and
  `engine.parts.farLand !== false`.
- governor: nothing to do; `landDetail` (if the 'far' knob sets it) scales range0 down to 20.
- ground-shader: `reliefHeight` (LAND_WGSL, theirs) still takes `distance(xz, F.cam.xz) / 66` as the mesh's cell
  size; with the 3D metric pieces under a high eye are coarser than that guess, so the dunes there fade a little
  later than the mesh can hold. Harmless (they are beyond the window, a few hundred m below), but `lodDist(xz)`
  would be the matching number if they touch it.

#### The terrain vertex shader's five landAt calls (asked for; one small exact part shipped)

Each vertex reads landAt at its own spot and at xz +- e on both axes for the normal (e = max(3 m, cell x (1 + k))).

- **Shipped (exact):** beyond a world's window the vertex read the window's water depth (bilinear, 4 texels; written
  twice) and then threw it away (mix(.., farWater, 1)). Now skipped there. About 4-8 of roughly 45 reads per far
  vertex.
- **Inside the window, near pieces (levels 0-2, e = the map's 3 m cell):** the five bilinear reads land one texel
  apart and share texels: 12 distinct texels instead of 20. A helper that loads the plus-shaped 4x4 block once and
  does the same mixes gives the same heights up to the last bit of (xz +- 3) / 3 against xz / 3 +- 1. Saves 8 of
  ~24 loads per near vertex: about 10 % of the terrain vertex reads on the ground, about 0 in flight (hc removes
  those levels from 300 m up). Not shipped: it needs a helper next to fieldBilinear/landAt (ground-shader's
  LAND_WGSL / FIELD_READ), and the branch (only where e == 3 m and the 4x4 block is inside the map) has to be
  measured on Adreno before it is worth it.
- **Beyond the window (the bulk in flight):** landAt = worldAt (4 loads, unpacking, the water code) plus
  reliefHeight (2-4 noise reads, dunes and crags), five times. No exact saving: the normal needs the relief at the
  four neighbours. But note: the fragment shader adds the relief's slope again per pixel beyond the window
  (painted.js fs: `rs = reliefSlope(...)`, `wn = normalize(wn - rs * wn.y)`, `n = mix(n, wn, wk)` with wk = 1 there)
  on top of `v.nrm`, which already holds the relief at the mesh's scale. So where the mesh resolves a crag or a dune
  its slope is counted about twice. If that emphasis is not intended, the vertex normal beyond the window could come
  from worldHeight alone (4 loads, no relief, no unpacking: roughly half the far vertex work), leaving the small
  shapes to the fragment once. That changes the look (crags and dunes a little softer from afar), so it is a
  decision for the quality round or ground-shader, not this package.
- Forward differences (3 reads instead of 5) would cut 40 % everywhere but shift every normal by half a step: a look
  change, not taken.

### Package `measure` (round 1, performance): a truthful Quick check and a Costs run

Findings addressed: gov-2, gov-9 (bench side), cpu-9, sim-10, cpu-4 (bench side), pic-1 (bench side).
Expected gain: 0 ms of work in play. The Quick check loses its parts block (4 hitches and about 8 s of overload on
the phone); the new Costs run gives each part's ms of work at full clock.

#### What changed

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

#### Not done / limits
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

#### What the owner's next Quick check should show
- No 'what each part of the picture costs' block; no hitches or quality changes at 00:24-00:32.
- A `page work by part` line, the simulation's per-run ms, and a `census:` line.
And a new Costs report (if asked for): two tables of 12 parts (ground, 300 m), a sharpness line with
'picture pass = A ms + B ms per MP', 'errors: none'.

#### For the coordinator (merge last, as planned)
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

### Package `governor` (round 1, performance) — notes

Branch `ccr-b27f577a-uc4k9k-governor`, from `ccr-b27f577a-uc4k9k` at 08a1da8. Findings: gov-1, gov-3, gov-5, gov-6
(part c and per-place memory), gov-8, cpu-4, pic-10 (the knobs), sim-3 (the governor's half: the 16-reading mean;
moving `clockSlot` off water depth is sim-tiles' line 295).

#### What changed

**src/core/governor.js**
- **Clock (gov-1, sim-3).** `lastRef` is the mean of the last 16 accepted readings of the reference stage (was a 0.7/0.3
  average); `ref = min(ref, lastRef)` once 16 are in (was a 0.02 creep on every dip). `clock` is now a getter
  (`min(1, ref/lastRef)`); `ref` stays a field. Both are what `measure` reads.
- **Held readings (gov-1 d).** A reading is held (not accepted) while the newest 4 readings are more than 25 % slower
  than the 4 before them *and* the rest of the GPU's work (busy minus the reference stage) grew by less than 0.4 of
  that. The time power and portals slow only that stage; a real clock drop slows every stage alike. The 1-3
  readings that began a hold are taken back. Not judged in the 8 frames after a knob changes. A hold longer than
  240 readings (8 s) is taken as a real change and the readings are accepted.
  - **Deviation from the plan** (which said "3 s medians of lastRef and busy"): with medians, the clock drop that
    follows a big saving (the phone clocks down once the load falls, and the rest of the work grows back to where
    it was) looked exactly like the time power. The test "start at 2.2 x the ceiling" read work 26-70 % too high for
    8 s and stepped the simulation down for nothing. The short before/after comparison tells the two apart.
  - Busy minus the stage is used rather than busy itself, so the rule does not depend on whether the stage's extra
    time counts as "busy unchanged" (the test runs both ways).
- **Cap guard (gov-1 d, DVFS lag).** A step-up trial never lowers the cap if a reading was held during it, or if the
  clock is under 0.85 of its highest in the last minute (`clockMax`, from 30-frame maxima). While the clock lags
  like that, a step-up that looks saturated is extended by 30 frames, at most twice. (Saturation outside a trial
  still lowers the cap: that is how heat is learned; the guard there broke the "hotter still" test.)
- **Review fixes (round 1).**
  1. Hold check blind spot: the check used to be off for 8 frames after every change, so a slowdown that began
     inside that window was accepted for good. Now, after a step down, the newest 4 readings are compared with the
     moment of the change. A clock drop keeps the ratio of the stage to the rest of the work (less the step's
     saving); a power slows only the stage, so it is held when the stage is 25 % slower and the rest/stage ratio fell
     below 0.75 of what it was. After a step up there is no window (the normal test is safe there). Only jumps keep a
     short window. Test 11b: the power starts 3 frames into a step-down trial. Pushed code: 5 false step-ups and a
     5.3 ms learned saving. Now: 0 step-ups, largest learned saving 0.86.
  2. Unsteady step-downs are no longer simply kept. One is kept only if work clearly fell; otherwise it is put back,
     nothing is learned, `uselessFor` is untouched, and that knob rests 3 s (doubling while this repeats, at most a
     minute) so the next step tries another knob instead of pumping this one. Test 13b (the -0.5 ms knob while
     looking about every 60/120 frames): the knob was down 2990 frames, now 160/64. Swinging round: 10 changes, work
     9.6, nothing learned.
  3. `saveLevels` saves a knob under trial at the level it came from. Loaded levels are clamped to [default,
     default+3]: a remembered level never makes the start more expensive.
  4. `window.__game.play` pauses the frame loop before loading (play() unpauses at the end).
- **Review fix (round 2, behaviour lens).** After an overload jump the jumped knob was blocked for the usual
  back-off (150+ frames). Its step costs were never learned, and the 0.5 ms first guess is pessimistic for
  resolution's low steps. So when a short overload ended, the spare capacity went to other knobs and resolution
  stayed at its floor. Now the jumped knob is blocked only for the judging window (4 + 12 + 30 frames). Until it is
  back at its level from before the jump, its step up may come once it fits under the step-down line (0.9 x
  ceiling), in its normal turn by look per ms. Test 15b (2 s of +12 ms after settling): pushed code: resolution
  stayed at 6 for the rest of the run. Now: back at 3 about 10 s after the overload ends; clouds' cheap step comes
  first by look per ms, and the simulation steps up only after resolution is back.
- **Context (gov-5).** `setContextSource(fn)`: once per update `fn(ctx)` fills one reused object `{above, x, z, yaw,
  casting, place}`; knobs may have a `context(ctx, knob)` hook. A work-judged trial is *unsteady* when, during it, the eye
  moved more than max(40 m, 0.5 x above), turned more than 30 degrees, or casting changed. Then nothing is learned and
  `uselessFor` is untouched.
  - Unsteady step-downs: see review fix 2 (put back unless work clearly fell, with a per-knob rest against pumping).
    The flight test shows that at 300 m and 30-77 m/s trials still conclude (8 conclusive, 0 unsteady).
- **Ranking (gov-3, gov-5).** Step-down picks the lowest `loss / max(gain, 0.05)`; step-up picks the highest among knobs
  whose learned cost fits. `gain` is the learned saving, or until measured the knob's `rankGain` (1 by default). So
  the designed order (by loss) holds until savings are known, and a knob found to save nothing sinks. A conclusive
  "saved nothing" now records the measured saving (clamped at 0). Its wait doubles, or quadruples if the step made
  things worse. Every knob's look losses are unchanged.
- **Overload jump (gov-6 c, cpu-4).** When work > 1.4 x cap and no trial runs, one knob jumps: the one whose whole jump
  loses least look per ms it should save. Resolution jumps straight to the level whose pixels fit (MP x cap x fill /
  work, using the knob's `pixels` table). Work is taken as all per pixel, so this under-cuts and never over-cuts.
  Other knobs jump up to 3 levels, as many as their savings say. It is judged after 4 + 12 frames. Overload steps
  are kept without learning, except that a single step that clearly saved nothing in a steady scene is put back.
  After a jump the governor waits 30 frames, so the phone can clock down before the next trial is judged.
  `work` is now averaged only over readings taken since the last change settled (4-24 of them), so no decision
  still sees the frames before a jump.
- **Remembered levels (cpu-4, gov-6 per place).** When `ctx.place` changes, the governor saves the current levels to
  `localStorage['biomesss.levels.<place>.<KNOBS_VERSION>']` (try/catch), goes back to the defaults, and loads the new
  place's levels. Each loaded level is clamped to between the knob's default and 3 steps below it. Levels
  are also saved at most every 10 s while they change, and by main.js just before a new Governor replaces the old
  one (play() makes a new one per place). Nothing is loaded or saved when `memory` is off, while `benching`, while
  disabled (`?nogov`, `fixQuality`), or before the place is known. `resetLevels()` puts every knob back to its
  default and forgets this place's entry. `benching` is a plain flag.
  - **Interpretation:** the plan says "benching (no trials, no saving)". I made it "no remembered levels loaded or
    saved". Stopping trials would freeze the Quick check at the default levels, and the Quick check exists to show
    the governor working. Freezing for the Costs run is `enabled = false` (measure's freezeQuality).

**src/core/knobs.js (new)**: `KNOBS_VERSION = 1`, `addKnobs(governor, engine, {params, resSteps})`, and
`memoryAllowed(params, software)` (the skip list, shared with the test). The table keeps the same levels, losses,
kinds and first-guess gains as main.js had. New:
- `resolution` gets `pixels = resSteps²`.
- `plants` also sets `engine.treeLetGo = [1, 1.25, 1.6, 2]`.
- New `far` knob (kind work, levels 0-2): `engine.landDetail = [1, 0.8, 0.65]`, `engine.groveReach = [1, 0.6,
  0.35]`, `engine.farFolk = [0, 1, 2]`. Its loss is [3, 6] on the ground and [0.8, 2] above 150 m. Until its
  saving is measured it ranks as 0.32 ms a step on the ground and 1 ms above 150 m. So on the ground it comes after
  resolution's last step (9) and before the simulation's coarsening (10). High up it comes first.
- `?sched` is applied here.

**src/main.js**
- Lines 189-204 (now 190-207): `governor.saveLevels()` on the old governor, then the new Governor with
  `version: KNOBS_VERSION, memory: memoryAllowed(params, gpu.software)`, then `addKnobs(...)`. The context closure
  fills ctx in place: world x/z (camera + window corner), yaw, height over the land, casting (`powers.active >= 0`,
  or a new cast since the last frame) and `map.meta.id`. It also sets `governor.benching = true` whenever a bench
  exists. The `?nogov` line is unchanged.
- Line 563 (now 565): `window.__game.play`.
- **Outside my lines:** one import line at the top (`import { addKnobs, memoryAllowed, KNOBS_VERSION } from
  './core/knobs.js'`). There was nowhere else to put it.

**tools/tests/governor.test.mjs** imports the real table (knobs.js) on a stub engine. RES_STEPS comes from engine.js.
`GOVERNOR=<path>` runs it against another governor module (that is how the "old" column below was made). All 11 old
cases kept, 17 new ones (28 lines of output, all PASS).
**tools/levels-test.cjs** takes a place argument (`lab` default; other places use two sizes, since they are slow on
the software GPU) and honours `PORT`. **tools/tests/place-change.js** is new.

#### Numbers (simulated phone, node; same seeds; old = governor at 08a1da8 with the same knob table)

| scenario | old | new |
|---|---|---|
| start at 2.2 x the ceiling (work 24.4, resolution 2): frames until work is under 11 | 357 (11.9 s) | 45 (the governor's first frame: one jump 2 -> 6) |
| time power, ref x2.3 for 6 s, busy unchanged: step-ups / learned / cap | 5 step-ups, gains learned | 0 / nothing / 11 unchanged |
| same with the stage's time in busy | 5 step-ups | 0 step-ups (some steps down: the frame really is heavier), cap 11 |
| DVFS lag 60 frames, a heavy picture: lowest cap | 9.2 | 11 |
| knob saving -0.5 ms, at the floor: tries in 3 min | 3 | 2, never kept |
| walking, far knob stepped while resolution had room | 273 frames | 0 |
| swinging round during trials: savings learned from moving scenes | 10 | 0 (9 marked unsteady) |
| flight at 300 m: far stepped first | frame 239 | frame 44 (first step), 8 conclusive trials |

Governor CPU in node: 0.30 µs a frame (old 0.18). Allocation over 100k frames on the same input: 5.1 B/frame (old
6.5); it comes from the trial objects, made once per change. The context closure allocates nothing.

#### Browser checks (this container, software GPU)
- `node tools/tests/governor.test.mjs`: all 23 PASS. `flight.test.mjs` and `powers.test.mjs`: all passed.
- `node tools/levels-test.cjs` (lab, 4 sizes): ok, 20 settings each. `node tools/levels-test.cjs prairie`: ok, 24
  settings each (all six knobs, all levels, no graphics errors).
- `place-change.js` (`?place=prairie&govmem=1`): prairie -> desert -> test -> snow in one page. No errors, and the old
  engine is destroyed each time with no validation errors. Exactly one key per place
  (`biomesss.levels.{desert,prairie,snow,test}.1`). The test place arrives at the default levels (it has no plants
  knob, so 5 knobs).
- Pictures at 1204x540, `?place=prairie&nogov`, start view and views-high at 60 m: before and after are the same within
  run-to-run noise. Pixels differing by more than 15/255: start 508 of 650k; 60 m out 1426, before vs before 984;
  60 m down 5006, before vs before 3974. Level 0 is unchanged, and the new engine properties are not read yet.
  Triangles: start 829k (826k before, folk moving), draws 455 (456).
- Rehearsals: `bench-dry.cjs check`, `&benchplace=snow` and `&benchplace=desert` each end `errors: none`.

#### What the owner's next Quick check should show
- The start: one quality change in the first 2 s ("resolution 2 > 6: far over the work ceiling") instead of ten
  changes over 11 s, and no start hitches from overload. Remembered levels are not used in benchmarks, so every
  Quick check starts from the defaults.
- Under the time power (the pond part): no "spare capacity" step-up, and the ceiling stays at 11 (not cut to 8.1).
- Fewer "saved nothing, put back" lines that repeat, and "far 0 > 1" lines in flight once land-lod and plants-folk
  read the far properties. Until then the far knob saves nothing measurable and sinks after one try.
- In play (not benchmarks), a second visit to a place starts from the levels it settled on last time.

#### Risks
- The hold rule is a guess about the phone: it holds when the reference stage slows by more than 25 % within 4
  readings while the rest of the work grows less than 0.4 of that. A real clock drop at the same moment as a
  load drop of 30 % or more could be held for a while. The error is safe (work reads too high, so quality is cut
  needlessly), lasts at most 8 s, and is not judged in the 8 frames after a knob change.
- An unsteady step-down that happened to coincide with a lighter scene is kept, and is undone only when there is
  room for a step-up.
- Remembered levels from a hot session start the next visit lower, by at most 3 steps per knob. Step-ups restore
  them within seconds once there is room.
- The far knob's `rankGain` (0.32 ground, 1 high) is a first guess, chosen to keep the plan's order. Learned savings
  replace it within a session.

#### For the coordinator when merging
- **main.js**: my edits are the import line (top), the block at 190-207 (governor creation, addKnobs, context source),
  and `play:` at the start of the `window.__game` line. plants-folk adds one line before 225, measure edits 231-234
  and startBenchmark, and window-move edits followWindow. None of these overlap, but the line numbers shift by +3
  after my block.
- **Interfaces as written in the plan:** `governor.ref` (field), `governor.clock` (getter), `setContextSource`,
  `resetLevels()`, `benching`, `enabled`; `KNOBS_VERSION` and `addKnobs` from core/knobs.js; engine.treeLetGo,
  landDetail, groveReach and farFolk (set by the knobs, read with `??` by land-lod and plants-folk); `?govmem=1`;
  `window.__game.play`.
- measure should keep calling `governor.force(...)` / `enabled = false` as now. `benching` only stops the
  remembered levels.
- sim-tiles moves `clockSlot` (engine.js 295). Nothing in the governor depends on which stage it is.

### Package ground-shader (round 1, performance): notes

Branch `ccr-b27f577a-uc4k9k-ground-shader`, from `ccr-b27f577a-uc4k9k` at 08a1da8 (development branch merged in
before reporting). Findings: phone-pic-4, pic-5, pic-2 (bake: **deferred**, see below), gov-9; plus the audit's
merge-1 / afar-4 (far light mirrored at the world's rim), which the coordinator added, in its own commit.

#### What changed and why

**painted.js (ground's fragment shader): exact gates.** Each gate skips work whose result is multiplied by exactly 0
(or added as exactly 0) where it is skipped, so the picture is bit-identical (proved below, not just "within 2/255").
- Tall grass from afar (pic-4):
  - the 7 m dry octave (1 flNoise = 4 hashes) only while `px < 6` (its weight `1 - smoothstep(2, 6, px)`);
  - the patchwork `grassPatch` (4 crownHash, 4 exp) only while `px > 0.15` (its weight `smoothstep(0.15, 0.8, px)`);
  - the gust block (4 flNoise = 16 hashes) only while `wl > 1 && 0.3 < px < 60`. Its two outputs are sheen (weighted
    by `smoothstep(1, 7, wl)`, `1 - smoothstep(25, 60, px)`, `smoothstep(0.3, 1.5, px)`) and gustK, whose one other use
    (the flowers, about line 856) is weighted by `smoothstep(0.3, 1.2, px)`. The test is on these factors, not on
    `sheen > 0` (which needs the noise), as the sceptic said.
  - floraLean's 2 flNoise stay: no factor of it is ever exactly 0, so it cannot be gated exactly.
- pic-5:
  - the rock streak (2 noise samples) only where `rockAmt > 0.01 || (L.y > 0 && slope > 0.6)`: its uses are the rock
    branch and the snow on steep faces (`faceS > 0` iff `slope > 0.6`, times `smoothstep(0, 0.03, L.y)`);
  - the sky in wet ground's shine (`skyColor` = skyBase + the disc) only where `shine > 0`, the sky in glass (skyBase)
    only where `glass > 0`. skyBase evaluations per ground pixel go from 3 to about 1.0-1.9 (the one left is the air's,
    in airBetween; "evaluate it once and reuse" is impossible, the three look along three different directions);
  - (a near-eye far-light skip, exact but almost never firing at the places' suns and costing 4 loads for its box,
    was dropped after review: the ground reads farLightAt on every pixel as before)
- Crown wash (`farW`) and the palms' leafy shade: `dist * F.misc.w * max(F.fine.w, 1.0)`, so they follow the tree
  let-go that plants-folk will write to u[87]. Today u[87] is 0, which reads as 1: no change (exact).

**device.js / util.js (texture limit).** device.js requests `maxSampledTexturesPerShaderStage = min(24, adapter)` (16
with `?tex16`), logs `sampled textures per shader: adapter A, device D, used U`, and gives `gpu.texLimit`; engine.js
sets `engine.texLimit` from it (for measure's census line). util.js: `setTexLimit`, `sampledLimit(label)` (17 only
for the pipeline labelled `terrain` and only when texLimit >= 17; 16 for everything else) and `checkPipeline`, which
sums every bind group layout of a pipeline (a stage sees all groups at once) and is now called by `renderPipeline`
and `computePipeline`. Every pipeline passes it today (terrain: 16 fragment textures, 15 in group 1 + tSkyPic).
BRIEF.md has the one line about the 17th texture.

**The bake (pic-2): deferred, not shipped.** This container's adapter (SwiftShader) offers 16 sampled textures and
the device grants 16 (checked with `requestDevice({ requiredLimits: { maxSampledTexturesPerShaderStage: 24 } })` →
16), so a 17-texture terrain path cannot be tested here, and the plan says not to ship it untested. The plumbing it
needs (the limit request, engine.texLimit, the per-pipeline check that allows 17 for terrain only when granted, the
BRIEF line) is in. No landbake.js, no binding 22.

**Far light (gov-9, destroy, merge-1).**
- engine.js: 'pass: far light' is appended to the timer names (after 'pass: cloud history'), `this._tFarLight = nS +
  5`, and the frame calls `farLight.encode(enc, sky.sunDir, false, this.timer, this._tFarLight)`. encode takes
  `(enc, sunDir, now = false, timer = null, slot = -1)` and passes `timer.compute(slot)` as the pass descriptor only
  when it really encodes a pass; on idle frames it returns before that, so the slot's ran flag stays false and its ms
  0, and busy (the sum of ran slots) now includes far light whenever it runs. timer.js is unchanged.
- `FarLight.destroy()` (buffer, uniforms, the three textures) and `this.farLight?.destroy()` in engine.destroy.
- merge-1 / afar-4 (separate commit 21844e5): `farLightCell` mirrors its index beyond the world's edge exactly as
  worldCell does, and only for cells outside the world (a branch, so no integer division on the common path).

**tools/tests/ground-gates.js (new).** Imports the ground shader's own source (serve the repository root), counts per
pixel by instrumenting it (texture reads, flHash, crownHash, skyBase, far-light cell loads; fieldBilinear counted as
its 4 loads), draws it over the view just shown into a float picture with the engine's own buffers and bind groups,
and reports means per path (window, edge band, beyond), within/beyond 60 m, and for grass pixels by pixel size.
`&ab=/src0` also draws another checkout's shader and this one, uninstrumented, with the very same inputs, and compares
them pixel by pixel (the game's own picture differs between runs: clouds move with the clock, the player's footing
wobbles). `&gatesrc=` picks the source counted. tools/tests/far-edge.js (new): prairie, 1400 m, clouds off, over the rim.

#### Numbers (this container; counts are true on any device)

Exact A/B, old shader (08a1da8) vs new, same frame, same inputs, every ground pixel of 1204x540:
| place | ground | 300 m | 1000 m |
|---|---|---|---|
| prairie | 409641 px, 100 % identical | 414325 px, 100 % identical | 398543 px, 100 % identical |
| desert | 414162 px, 100 % identical | 423718 px, 100 % identical | 404899 px, 100 % identical |
| snow | 617234 px, 100 % identical | 544654 px, 100 % identical | - |
(maxAbs 0 everywhere: bit-identical, including with the far-light skip.) With the rim mirror added, prairie 1400 m:
91.4 % identical; the rest, the mirrored land past the rim, changes by up to 20/255 (the stripes going).

Per ground pixel, prairie, old -> new (mean over the ground of each view):
| view | tex reads | flHash | crownHash | skyBase | far-light loads |
|---|---|---|---|---|---|
| ground (2 m), all | 22.5 -> 20.5 | 72.1 -> 59.2 | 4.1 -> 1.4 | 3.0 -> 1.9 | 4 -> 4 |
| 300 m, all | 27.9 -> 26.1 | 35.1 -> 30.8 | 4.9 -> 4.9 | 3.0 -> 1.2 | 4 -> 4 |
| 1000 m, all | 41.0 -> 39.2 | 34.4 -> 26.2 | 6.1 -> 6.1 | 3.0 -> 1.5 | 4 -> 4 |
| far grass (px > 60), 300 m | 36.1 -> 34.5 | 36 -> 16 | 7.6 -> 7.6 | 3.0 -> 1.5 | |
| grass px 6-60, 300 m | 29.8 -> 27.9 | 36.1 -> 32.1 | 5.0 -> 5.0 | 3.0 -> 1.2 | |
| grass px < 0.3, ground | 22 -> 20 | 75.5 -> 59.5 | 4 -> 0.6 | 3.0 -> 2.0 | |
(flHash near the eye includes the flowers' dabs. Far grass: 36 -> 16, not the plan's "at most 12": the remaining 16 are
the 173 m and 31 m dry octaves and floraLean, none of which has an exactly-zero factor; making them cheaper changes the
look.) Snow: no grass hashes; skyBase 3 -> 1.5 (ground), 1.1 (300 m).

Pictures (1204x540, before = 08a1da8 on its own server, after = this branch): views-prairie (start, tallgrass, pond,
knoll), views-far at 2/300/1000 m in prairie, desert and snow, views-high 300/1000 m (prairie), views-desert, views-snow,
?place=test at 2/60/300 m. Differences match the run-to-run noise of a second "before" run (build-number label ~0.1 %
of pixels, moving clouds, one bad desert placement in the first before run); the exact A/B above is the proof.
Far edge before/after/difference: `notes/ground-shader/edge-1400m-before-after-diff.jpg`.

Expected phone gain (unchanged from the plan's sceptic-sized range): about 0.3-0.5 ms of ground fragment work at full
clock (grass gates mostly from the air; the sky gates everywhere on dry ground, 2 skyBase per pixel fewer; the streak
2 samples fewer off rock). Flight: no bake, so not the 1-3 ms. gov-9: 0 ms, but 'GPU at work' is complete after moves.

Checks run after merging the development branch (8add967): flight, powers and governor unit tests pass; bench-dry
check, &benchplace=desert and &benchplace=snow all end 'errors: none' (0 hitches over 50 ms). This container's GPU has
no timestamp-query, so no timer slots are listed in its rehearsal at all: 'pass: far light' in the slot list and in
busy can only be seen on a device with timestamps (the phone). ?tex16 loads and draws the same picture.

#### What the owner's next Quick check should show
Nothing different to the eye (except: no light streaks over the land past the world's edge from high up). The timer
list gains 'pass: far light', non-zero only for a few frames after each window move or sun change, and it is now part
of 'GPU at work'. The census line can print engine.texLimit (measure's): on the S23 expect `device 24` (the phone
offers 48) while every shader still uses at most 16.

#### Known limit (review finding, left for later)
Past the world's rim the far light is mirrored as the land is, but the sun is not: the r channel (sunlit, all land
casting) puts a mirrored hill's shadow on its sunward side along one axis. b (sky openness) and a (ridge/gully) are
symmetric and correct. It lies 10 km and more out in the haze and is far better than the old stripes. Fix later: mirror
b and a only and read r (and g) as 1 past the rim.

#### Risks
- The gates are exact by construction and the A/B says bit-identical on this GPU; a driver that reorders float maths
  differently could differ by an ulp, nowhere near 1/255.
- Requesting 24 sampled textures: legal wherever the adapter offers it; nothing uses more than 16 yet. ?tex16 forces 16.
- The far-light buffer grew by 16 bytes; anything copying it should copy n*n*4 bytes of cells (far-light-map.js does).

#### For the coordinator when merging
- engine.js lines touched: the far-light load line (+1 line: texLimit, ~146), the timer names (288) and a new line after
  289 (`_tFarLight`), the farLight.encode call (393), destroy (+1 line). measure owns timer.js and the bench: it should
  read 'pass: far light' by name (the slot index is nS + 5).
- painted.js: vs untouched (land-lod's). Gate edits at the rock streak (~590), grass (~677-700), crown wash farW (~881),
  far light / leafy (~987-990), shine/glass (~1016-1024). The crown wash reads `max(F.fine.w, 1.0)` as the plan says.
- farlight.js FAR_LIGHT_READ has a mirrored farLightCell; the bake, if a later round does it, must
  mirror too (or use a mirror-repeat sampler).
- util.js renderPipeline/computePipeline now call checkPipeline; a package adding a pipeline whose groups together
  exceed 16 fragment textures will now be stopped while loading (that would draw nothing on the phone).
- The adapter's limit is 16 here, so the 17-texture path stays deferred: say so in the round's notes.

### villages-life (round 1, quality package)

Findings: near-4, near-6, near-10, afar-8, integ-8 (AUDIT-227.md; the sceptics' better fixes were used).
Branch `ccr-b27f577a-uc4k9k-villages-life`, from c514b3d.

#### What changed and why

**near-4: one rule for a house, far and at wake** (src/game/villages.js, src/game/folk.js `_fits`).
- New `houseFits(r, L, hx, hz)` in villages.js: the middle and four corners of the footprint, rise of 3.5 m or
  less, no water or lake ice (> 0.05), canopy 0.45 or less; middle off rock (< 0.6) and clear of the giant flowers.
  `r` is either reader (the coarse world far off, the map as built in the window).
- `checkLayout` marks houses with it (it used to test the middle only, for water, rock and giants), and
  `folk._fits` is now `map.inside(hx, hz, 8)` plus `houseFits(this._reader(), ...)`. So the houses drawn from afar
  are the houses built when the village wakes. (The one new thing at wake is the rock test, which the far test
  always had; layouts sit on land with little rock, so no probe village lost a house to it.)
- `layout()` records which house a spoke path (square, road/shore, scatter) or kitchen garden belongs to
  (`p.house`, `f.house`). checkLayout marks them not-ok when their house is not ok, so no path runs to nothing.
- Fences are kept per field: `lay.fenceAll` holds every fence segment with its field (`e.f`), and checkLayout puts
  the segments of the fields that can lie in `lay.fences` (`lay.fenceOk` = any left). Before, one bad fenced field
  hid every fence of the village. `_fillVillages` is unchanged: it still reads `lay.fenceOk` and `lay.fences`.
- No nudging and no canopy clearing (the sceptic's advice).

**near-6: livestock stay in their pasture** (folk.js `_beast` calm-goal branch, new `_stockApart`).
- Stock of a village whose layout has a pasture or paddock (`lay.pasture`, unless checkLayout marked it not-ok)
  pick a goal uniformly in its rotated rectangle, 2 m in from the fence. The 0.6 pull toward the village middle is
  gone. Villages with no pasture (the desert) keep the old goal round the middle, without the pull.
- `_stockApart(c)`: a pairwise push among one village's stock (gap 1.4 x body length, as herds use), used while
  grazing/resting and walking calm. It returns a shared pair, so no garbage. No hard clamp: an animal that fled
  just walks back to a goal inside.
- The people branch of `_think` still has an unreachable stock clause (animals return earlier to `_beast`); left
  alone.

**near-10: people's idle poses follow bent time** (folk.js C[o+23] line for people, src/gpu/folkpose.js).
- People's row 23 = `slot + 1 + min(slow, 7.99) / 16`. The poser reads `slot = Math.floor(row[r+23])` (it used
  Math.round, which a fraction would have broken) and `slow = fract * 16`.
- The poser's `dt` is multiplied by `slow` right where it is measured, so the clock (`m.time`: idle sway,
  breathing, chores, turning steps) and every smoothing (spd, puff, turn, spin, blend) run at the time where the
  person stands. The turn and spin rates are divided by the same scaled dt, so they are rates in that time. With
  time stopped, dt is 0: the pose holds. The GPU never reads row 23 for people.

**afar-8: a ragged forest edge in the snow world** (src/world/places/snow.js, pines). Stronger than the sceptic's
numbers, on purpose (see below).
- `edgeN = clamp(2.6 (0.6 gn(x/130) + 0.4 gn(x/62)), -1, 1)`: a 60-150 m noise from M's gradient noise, computed for
  coarse and fine views alike. The x2.6 matters: the two-octave sum alone spans only +-0.36 (5th-95th percentile),
  so the thresholds barely moved.
- Wall side: `pines = ... slope < 0.95 ... smooth(0.75 + 0.20 edgeN, 0.35 + 0.25 edgeN, slope) ...` (was
  `slope < 0.66`, `smooth(0.66, 0.36, slope)`). For n = +1, density at slope 0.65 / 0.75 / 0.85 is 0.97 / 0.65 /
  0.26: tongues of trees up the wall. For n = 0 it is about 0.16 at slope 0.65; for n = -1 it is 0. The floor
  (slope ~0.02) is unaffected for any n.
- Floor side: where edgeN < 0, `bay = 1 + edgeN * smooth(0.05, 0.22, wide)`, with `wide` the slope over 36 m
  each way (`Math.max(1, round(36 / cell))` cells, so one cell in the coarse whole, whose own cells are 21 m). It
  climbs over the last ~30 m of floor before a wall, so bays of open snow reach in from the foot.
- Why not the sceptic's exact numbers: transects across the trough at the start show the floor flat
  (slope 0.01-0.05) right to the foot, then 0.6-0.7 at once, rising to 0.9 over ~100 m. With smooth(0.72+0.18n,
  0.30+0.10n) and gate 0.90 (and even with n spread to +-1) the wall got 0.2-0.37 density at best and no bays.
  Canopy cells > 0.45 rose by only 0.4 % (1 % with the spread), and the 300 m picture and the canopy map were
  unchanged: still a straight-sided strip. No treeBand jitter (it does nothing on the floor).

**integ-8: tools/horizon.mjs decodes the shore code** (depth = code > 4096 ? 0 : max(code, 0), as farlight.js
waterOn; lake ice drawn in an ice colour). villages.js's raw > 0.02 test is left as it is (intentional).

#### Numbers, before -> after

- Houses drawn far (checkLayout ok, map reader) vs built at wake, every village within 3 km of the start whose
  layout is checked on the map (probe: wakes each one, counts, puts it back to sleep):
  - snow: home village 7 far / 5 built / 2 spokes to nothing -> 5 / 5 / 0.
  - prairie: 11 / 11 / 0 -> 11 / 11 / 0 (home and the farm at 1 km).
  - desert: 8 / 8 / 0 -> 8 / 8 / 0.
  Only these villages lie inside the window within 3 km of the starts; the others within 3 km are off the map
  and drawn from the coarse world, which now uses the same rule (they cannot be woken in a probe).
- Whole worlds by the coarse reader (seed 7, node): houses drawn far prairie 684 -> 661, desert 121 -> 120, snow
  153 -> 153; paths prairie 624 -> 602, desert 131 -> 130. These are houses that used to be drawn from afar and
  vanish at wake (mostly canopy).
- Livestock, prairie home village, 7 animals, pasture 23 x 53 m, 240 s of calm (CPU updates) then 200 simulated
  steps: outside the pasture at 0/60/120/180/240 s: 0/1/3/4/6 -> 0/0/0/0/0; mean distance from the pasture's
  middle 5.9/12.4/20.5/28.1/36.9 m -> 5.9/7.2/8.8/5.3/4.3 m; after the 200 steps 6 outside (37.2 m) -> 0 (4.1 m).
  Closest pair later on: 0.5-6 m -> 1.2-1.8 m.
- Time bubble (node, folkpose.js directly, 10 s of real time, idle): m.time at slow 1 / 0.25 / 0 / 3:
  10 / 10 / 10 / 10 s -> 10 / 2.5 / 0 / 30 s.
- Snow home map: pines 10189 -> 11077 (+888, +8.7 %); shrubs 7787 and grass 53653 unchanged; cells with canopy
  > 0.45: 33515 -> 36932 (+10 %). (The sceptic's numbers alone: +377 pines, +126 canopy cells, no visible change.)
- home-hash (snow): soil d870f17c14 -> 8f650749ba, plants 4c6f7c9419 -> affe38f960; damp, ground, ice, layers,
  paint, sources unchanged. Prairie and desert identical. (No expected values are stored in home-hash.mjs or
  coarse-match.mjs, and NOTES.md records none for snow after the world work, so there was nothing to update there.)
- coarse-match snow: the same output before and after (it does not test canopy). A scratch check of canopy (mean
  of 7 x 7 fine cells against each 21 m coarse cell, four windows plus the start): mean |fine - coarse| 0.022 /
  0 / 0.019 / 0 / 0.039 -> 0.021 / 0 / 0.020 / 0 / 0.036. The new terms agree in both views.
- Snow world villages: siting reads canopy, so a few spots in the snow world shift (still 40 villages; houses by
  the coarse reader 153 -> 159). Far houses in the snow village pictures 88 -> 94 for the same reason.
- Village pictures' counts (villages-view): prairie far houses 181 -> 175 (ground 395, fences 78, smoke 59,
  awake houses 11: unchanged). Snow home village: fences 0 -> 17 (before, one paddock that cannot lie hid every
  fence of the village; now only its own fence goes), ground rows 110 -> 109, awake houses 5 -> 5.
- maps-stats snow: all well.
- Phone cost: in the snow world, the pines up the walls fill plant chunks that used to be empty: the reviewer counted
  +1-5 % plant instances, +10-18 % plant draw calls (66->73 at the start, 156->184 at the mouth) and +1-3 % triangles
  at the views-snow standpoints. The plants knob (reach) turns this down; if draws matter on the phone, tighten the
  edgeN > 0 tongue (the 0.20/0.25 dial). Elsewhere none per frame. CPU only at wake (a reader object per `_fits` call) and one 2-octave noise per cell
  in the snow map build. The stock push is 3-7 animals x 3-7 per calm animal per frame.

#### Pictures

Committed (small, before above, after below), in notes/villages-life/:
- `notes/villages-life/snow-canopy.jpg`: the snow home map's canopy round the start (1.2 km square, top down; left before, right
  after; red dot the start). Before: a straight-sided green strip. After: tongues of trees up the left wall and
  bays of open snow along the right edge.
- `notes/villages-life/snow-300m.jpg`: views-air h300 in the snow world. Before: the valley forest is a dark rectangle with straight
  sides. After: its edge is ragged (bays on the right, tongues reaching out at the lower left).
- `notes/villages-life/pasture.jpg`: the prairie home village after 240 s of calm plus 200 steps, from above the pasture. Before: the
  sheep stand among the houses by the square. After: they graze inside the fenced pasture.
- `notes/villages-life/snow-village.jpg`: villages-view near, snow home village. The spoke that ran from the square into the pines
  to the right is gone. Pines also now climb the valley wall behind it.
Not committed (scratch): villages-view ground/home60/near in prairie (the same look before and after; only the
clouds differ) and snow (home60 shows the fringe of pines up the left wall foot).

#### What the owner's next Quick check should show

Nothing in the numbers (no cost change). In play: in the snow start village no paths into the trees; sheep and
horses grazing inside their fenced pastures; people in a slowed-time bubble moving their arms and heads slowly too;
the snow start's valley forest with a ragged edge from the air and a few pines up the wall foot. In the snow
home village the good paddock now has its fence.

#### Risks

- Fewer far houses in wooded villages (they now agree with what wakes): about 3 % of prairie houses.
- The snow home map changes on purpose: +888 pines (+8.7 %) in the home map, some of them on the wall foot near the
  start. Plants are a measured cost, so the plants knob covers them. If the owner finds the tongues too bold,
  0.20/0.25 in the smooth() are the dial.
- Snow world village spots shift a little (siting reads canopy).
- A village whose pasture is marked not-ok keeps the old goal round its middle (no pull): its stock may stand among
  houses as before.
- Houses on rock (>= 0.6 at the middle) are now not built at wake either; none found in the probes.

#### For the coordinator when merging

- src/game/folk.js: my hunks are `_fits` (205-215 before), the import line (26), the calm-goal branch of `_beast`
  (about 915-935) plus the new `_stockApart` just before `_chore`, and the one people line that writes C[o+23]
  (about 1130). plants-folk also edits folk.js (warm(), far reaches, posing rate, Math.hypot replacements): if it
  replaced the `Math.hypot` in my calm branch's `dd` line, keep its form.
- Interface: C[o+23] for people is now fractional (slot + 1 + slow/16). folkpose reads it with floor. plants-folk's
  half-rate posing is fine: pose() measures its own real dt per mind (now - m.t0, clamped to 0.2 s) and scales it.
  If plants-folk raises that 0.2 s clamp or skips pose() for longer, the clamp is what to check.
- villages.js `checkLayout` now reads `lay.fenceAll` (set by `layout()`); any other code building layouts by hand
  must set it.
- The snow home map hashes change (soil, plants): expected.

### Package `window-move` (round 1, performance): notes

Branch `ccr-b27f577a-uc4k9k-window-move`, from `ccr-b27f577a-uc4k9k` at 08a1da8. Findings cpu-1, cpu-2, cpu-3
(`tools/workflows/phone-findings.md`, phone-cpu-1..3).

#### What changed, and why

The phone's report showed window moves of 57-104 ms of page work on one frame. In node with a mock GPU the move
frame cost 45-57 ms warm and 65-110 ms cold here, with makeRect's per-cell closures about 70% of it and
stream.move's 50 MB of memmove most of the rest. All of that work is now either faster or done ahead of the move,
a couple of ms per frame. The move frame itself only swaps array references and uploads bytes that are already
built.

1. **`sim.makeRect`: one plain loop per field** (`src/gpu/sim.js`, `_rect`). There are no closures, the arrays are
   hoisted, and the 32-bit floats are read as their bits through a cached `Uint32Array` view. They are turned into
   16-bit floats by `h16`, the same integer code as `toHalf`. `b / 255` comes from a 256-entry table, and
   `Math.round(255 * Math.min(1, x))` becomes `x >= 1 ? 255 : x > 0 ? (x * 255 + 0.5) | 0 : Math.round(255 * x)`
   (it is exact, see the test). The `makeRect(name, fn, depth, r)` and `writeRect` signatures are unchanged.
   `makeRect` calls `_rect(this.map, ...)`, and `_rect` can also read another map of the window's size.
   `tools/tests/makerect.test.mjs` compares it byte for byte against the old code (embedded verbatim) and passes:
   756 cases, 239 MB. It covers every field and picture, whole-window and strip rectangles in both directions on
   both axes, odd rectangles, the prairie and snow home windows, and made-up data with NaN, -0, negatives, values
   above 1, tiny values, huge values and missing optional arrays. A deliberately wrong rounding makes it fail.
2. **Everything a move needs is made at load** (`sim._loadMove()`, called from one new line right after
   `this.reset()` in `load`). This covers the 'particles move', 'changes' and 'house fuel' pipelines, made with
   `createComputePipelineAsync` in parallel and awaited before load returns ('house fuel' keeps layout 'auto' and
   still uses `getBindGroupLayout(0)` when its bind group is made). It also makes the three scratch pictures, one per
   format of the stills, in `this.scratch` (so `engine.shift`'s `sim.scratch['rgba8unorm']` still works), and
   shiftUBO plus the census and fuel buffers and atlases in `this._moveRes`. The same objects keep their old names on
   the Sim, so today's `destroy()` still frees the fuel and census ones. `grep -n 'createComputePipeline(' src/gpu/sim.js`
   finds nothing. In a browser run on the prairie, `sim.scratch` = [r32float, rgba8unorm, rgba16float] and
   `sim._moveRes` = [shiftUBO, cBuf, cRead, cUBO, fuelTex, fuelTexL, fuelBuf, fuelBufL], with all three pipelines
   present, at 0 moves.
3. **The work is spread over the frames before the move** (cpu-2 and the plan's task 7). The harness showed that the
   plain loops alone still leave about 26-29 ms on the move frame, far above "a few ms". So after `stream.prepare`,
   `followWindow` now spends up to `AHEAD_MS = 2` ms of page work per frame on two jobs before it moves. The order is
   ready, prepare, the jobs, then one frame that does nothing more, then keepReady (the census and the copy of the
   changed pieces about to leave), then the move. So the snapshot of what the player changed is still taken a
   frame or two before the move, as before, and the move never shares a frame with ahead work:
   - `stream.ahead(map, x0, z0, until)` builds the window's arrays as they will be after the move, in back buffers
     (`stream.next`): ground, layers, soil, paint, ice, bloom, bloomKind, tall, damp, then cover. Each band of rows
     is about 0.5 MB: the rows that stay are copied shifted from the map, and the incoming cells are copied from the
     tiles. Cover comes last, worked out from the new layers and ice where the tiles come in, exactly as move() did.
     On the move frame, `stream.move` swaps the references in `map`, and the old arrays become the spares for the
     next move. If no finished job matches, it moves the arrays the old way. Every reader fetches `map.X` afresh
     (I grepped `src/`: folk, flowers, engine, main and sim only keep local copies inside a call), so swapping is
     safe.
   - `sim.shiftAhead(stream.next, dx, dz, until)` works out the bytes of every strip the move brings in, in pieces
     of at most 32k cells, from `stream.next`. `sim.shift` uses them only if the map then holds exactly those arrays
     (identity check), the move is the same, and the world was not reset since. Otherwise it calls makeRect as
     before. Writes go in the same order as before, and `_restore` (KEEP) still writes after the strips.
   `tools/tests/move-harness.mjs --check` compares every move with the old way, all at once, byte for byte: every
   map array, every strip written to the GPU, and flowers' grown blocks. Every other move also abandons a job first
   and reuses its half-built arrays. Result: identical.
4. **`this.wake?.()`** at the end of `shift`, `_restore`, `writeRect` and `addFuel`.
5. **`flowers.shift` moves the blocks in place**: rows with `copyWithin`, in the order that never reads a row already
   written, and no new array. It goes from 0.47 to 0.05 ms, checked identical by the harness.

`engine.shift` is unchanged. The ground-kinds strips are 0.5 MB and cost little.

#### Review round 1 (code lens), fixed

1. The kept-piece snapshot was taken 15-40 frames before the move, because keepReady came before the jobs. Changes
   made in that gap to leaving pieces would have been lost. keepReady now comes last (see 3 above).
2. The last ahead slice could run on the move frame. The frame that finishes the jobs now returns
   (`followWindow.ahead` holds the finished move's key), so the move is always on a later frame.
3. The scratch pictures (16 MB) are now made at load only for a world. Elsewhere the window never moves, and
   `shift()` still makes any missing one itself. On `?place=test`, `sim.scratch` is empty after load. I chose
   **not** to free them in my own code: freeing needs `destroy()`, which sim-tiles owns. sim-tiles' sweep must cover
   `this.scratch`, `this._moveRes` and `shiftUBO` (16 bytes, still made everywhere: it is tiny, and the census and
   fuel objects are needed on any place with folk).
4. Nothing of mine is at module scope any more in sim.js or main.js. The helpers are statics next to `_rect`
   (`Sim._bitsOf`, `Sim._h16`, `Sim._byteHalves`, with their caches `Sim._bits` and `Sim._b255`). The array list is
   inside `_isMap`. `AHEAD_MS` is a local of `followWindow`. Speed is unchanged: best-of-40 per strip, the sum over
   L, H, S, orig, L0 and V was 8.4-8.6 ms both ways.

The container was restarted between the rounds and the new one is slower and noisier. On it, the base build
measured 55-57 ms on a warm move frame (max 84-86) and 66-71 ms on the first move. This branch measured 4.3-5.1 ms
warm (max 8.6-10.9) and 8-14 ms cold. Frames ahead: median 2.1 ms, 99th percentile 4.2-5.5. The table below is from
the first container.

#### Numbers (node, mock GPU, prairie, 12 moves E/W/S/N, `node tools/tests/move-harness.mjs`)

The mock's writeTexture copies the bytes, as Chrome's page does into shared memory. This container's CPU is about
2-4x faster than the phone's page thread.

| | before (08a1da8) | after |
|---|---|---|
| move frame, warm mean (max) | 45-57 ms (71-87) | **3.4-3.5 ms (5.3)** |
| move frame, cold first move | 65-110 ms | **6.5-10 ms** |
| makeRect on the move frame | 31-40 ms | 0 (done ahead) |
| makeRect for one move, all of it (`--noahead`) | 31-40 ms | 13-15 ms |
| stream.move | 11-15 ms | 0.05 ms (swap) |
| flowers.shift | 0.47 ms | 0.05 ms |
| writeRect (the 15.78 MB copy) | 1-1.6 ms | 1.5 ms (unchanged) |
| frames ahead of the move | none | about 14 frames: median 2.1 ms, 90% 2.6, 99% 4.0, max 4.5 |
| prepare frame (movePlants, not touched) | mean 3.1, max 6-8 ms | mean 2.6-2.9, max 7-8 ms |
| textures made / sync pipelines on the first move | 3 scratch, 'particles move' | none, none |
| sync pipelines in play | 'particles move', 'changes', 'house fuel' | none |
| move frame GPU calls | 24 writeTexture, 15.78 MB, 48 copies, 4 submits | 75 writeTexture (pieces), 15.78 MB, 48 copies, 4 submits |

With `--noahead` (nothing worked out ahead: the fallback) the move frame is 26-29 ms warm.

#### Pictures

`world-walk.js` and `world-keep.js` on the prairie, at 1204x540, were run with the commit before and with this branch.
- world-keep: the same result before and after. The burnt patch and the pond are kept and restored (char 230.32,
  water 427.9 both times, restored 2, ok).
- world-walk: the fields agree with the map exactly after the move (`most: 0`) before and after. The picture before
  the move matches a second run of the old build pixel for pixel. The pictures after the moves differ from the old
  build by less than two runs of the old build differ from each other (the clouds and the moment of the move depend
  on wall-clock time). Ground area, mean per-pixel difference: old vs old 1.02 / 2.73, old vs new 0.18 / 1.23.
  `notes/window-move/walk-after2-before-vs-after.jpg` (top: old build, bottom: this branch) shows the same view.

#### What the owner's next Quick check should show

The "window moved to ... (N ms)" events (main.js times stream.move + engine.shift and the rest of the move frame)
should fall from 57-104 ms to roughly 7-15 ms. There should be no page-work hitch near a move over about 15 ms
beyond the GPU's own. A move happens about 1 s later than before (20-40 frames of about 2-4 ms each on the phone),
which a player cannot see: the window moves when the player is a step (384 m) from its middle, 1.1 km from its edge.

#### Not done, and why

- **The prepare frame** (2.6-2.9 ms mean, up to 8 ms here, perhaps 5-25 ms on the phone) is `movePlants`, which
  the plan says not to touch. It is now the largest single frame of a move. Slicing movePlants by kind across
  frames would be the next step (the plants owner's call).
- **Staging the strips on the GPU ahead of the move** (cpu-1's full fix) would remove the last 1.5 ms (15.78 MB
  writeTexture copy, of which about 4 MB is zeros for A, F, E, M, cover) from the move frame. It costs about 16 MB of
  GPU memory for staging. I left it out: the copy is small next to what is left.
- **makeRect's total** is 13-15 ms per move in node, not the plan's "at most 7". It no longer lands on the move frame
  (0 ms there), and each piece is about 0.3-0.7 ms. The remaining cost is the float to half conversion itself
  (S, with its temperature per cell, and L0 are the largest).
- **rest-ab.js** (the plan's window-shift scenario) does not exist on this branch: sim-tiles adds it. Run it after
  merging.

#### Risks

- **Memory:** the spare set of map arrays holds about 48 MB more CPU memory for good on the prairie, from the first
  move. The strip bytes (about 16 MB) are held for the frames between the jobs and the move. The scratch pictures
  (16 MB GPU) now exist from load instead of from the first move.
- **Latency:** a move waits for the jobs (about 14 frames in node, perhaps 20-40 on the phone). A change of target
  mid-job restarts it, and the half-built arrays are reused. `keepReady`, `ready` and `prepare` still gate first,
  as before.
- **Byte-exactness** is proven by the two tests above. One deliberate difference: if a tile ever lacked an array
  the window has, the ahead path writes zeros where the old path left whatever was there. That never happens
  today: all views of a place have the same arrays.
- `AHEAD_MS` is a fixed constant (2 ms), not a governor knob. It adds no cost: it is the move frame's own work,
  spread out and reduced.

#### For the coordinator when merging

- **sim.js, conflict-prone with sim-tiles:** the one new line `await this._loadMove();` right after `this.reset();`
  at the end of `load`. The new `_loadMove()` sits just before `shift()`. Inside my ranges are makeRect/_rect,
  writeRect (wake), shift, `_strips`, `_shiftList`, `_aheadKey`, `_isMap`, `shiftAhead`, `_shiftParticles`,
  `_census1`, `_restore` (wake) and `addFuel`, plus the statics `_bitsOf`, `_h16` and `_byteHalves` next to `_rect`.
  Nothing is added at module scope. sim-tiles' new `destroy()` should sweep `this.scratch`,
  `this._moveRes` and `shiftUBO` as the plan says. Until then today's destroy frees the census and fuel objects (old
  names kept) but, as before, not the scratch pictures or shiftUBO.
- **wake:** called as `this.wake?.()`, so it works with or without sim-tiles.
- **main.js:** only `followWindow` (its comment above it changed too).
- **stream.js:** `move` (swap or old path), new `ahead`, `_jobKey`, `_newJob` and `_aheadBand`. `prepare` and
  `movePlants` are untouched.
- **flowers.js:** only `shift()`. engine.js: untouched.
- After merging, run `node tools/tests/makerect.test.mjs`, `node tools/tests/move-harness.mjs --check` and
  world-walk / world-keep on the prairie. If sim-tiles changes which fields exist, `--check` still covers them: it
  takes the list from `sim._shiftList`.

### Package plants-folk (round 1, performance)

Branch `ccr-b27f577a-uc4k9k-plants-folk`. Findings: pic-8, cpu-5, cpu-6, cpu-7 (cheap part), cpu-8 (posing part),
gov-3 / pic-10 (the knobs' far costs: trees, groves, far folk).

#### What changed and why

**Trees (pic-8), src/gpu/plants.js.**
- The plants' vertex shader now reads the ground height first, works out the distance, the size on the screen and
  whether the plant is let go, and returns before the other 8 reads (S, X, Sh, wind, E, paint, the stream and whirl
  loops). The test and its result are the same as before, only earlier, so the picture cannot change.
- The let-go size for trees (kinds 0-1 in the shader: palms, pines, thorn trees) is scaled by `max(F.fine.w, 1)`,
  which is u[87] = the trees' let-go scale. The ground's crown wash (ground-shader, painted.js) reads the same lane the
  same way, so drawn trees and painted crowns move together. The grove cards' let-go (`7 / (dist0 * misc.w)`) is
  scaled the same way.
- CPU cull in `Plants.draw`: for each tree chunk, the biggest tree in it is known (`_chunkSizes`, worked out at load
  and on every window move). A chunk is not drawn when even its biggest tree is let go at the chunk's nearest corner:
  `dist(centre) > 7 * biggest / (2.5 * misc.w * letGo) + half * 1.42`. This is exact, because the shader lets go at
  `toCam >= 7 * size / (2.5 * misc.w * letGo)`, and toCam (3D) is at least the horizontal distance. There is no
  `above` term for trees (the sceptic's warning about trees on a hill).

**Joined draws (cpu-6).**
- `Plants.draw`: consecutive visible chunks of one kind with the same mesh (near or far mesh) whose instances follow
  on are drawn as one `drawIndexed`. The order and the state are the same, so the picture is the same.
- `Plants.drawGroves`: the same for the grove chunks.
- `Flowers._square`: the tiles are now ordered by detail band (near, mid, far: the bands are distance rings), then kind,
  then instance offset, instead of by exact distance. `Flowers.draw` then joins neighbouring tiles of one mesh. The
  sort is now an insertion sort into the preallocated arrays (no comparator closure, no garbage). The pixel A/B below
  shows the same picture; the sceptic's overdraw worry (losing front-to-back order inside a band) is not measurable
  here: check the picture pass on the phone's Costs run.

**Grove reach (gov-3), plants.js and the engine line.**
- `drawGroves` draws chunks out to `groveR + half * 1.42`. groveR = 16000 * min(1, plantReach * groveReach * 1.2),
  eased (`Plants.glide`, about 0.3 s time constant), so a knob step is never a pop.
- The grove vertex shader shrinks cards into the ground over the last 15 % of the reach, using u[83] (camUp.w) = groveR.
  This is a geometry fade, not alpha. At the default levels the reach is 16000 m, where the cards are already under a
  pixel, so nothing changes.
- The tree let-go scale is eased the same way (u[87] = the eased `treeLetGo`), so the painted crown wash also moves smoothly.

**Part switches.** (Costs run: 'villages afar', parts.folkFar, now also switches off the village ground (fields, paths,
roads) and the chimney smoke, near villages' as well as far ones, as these have no Costs part of their own; folkGround
and smoke still switch them alone.) `parts.trees` (kinds with reach > 1000) and `parts.groves` in plants.js. Inside FolkDraw:
`folkNear` (drawSolid, drawShadows, drawMarks), `folkFar` (drawFar: far houses and fences), `folkGround`
(drawGround), `smoke` (drawSmoke). All are read with `!== false`, so they are on unless measure sets them false.

**Far folk (gov-3), src/gpu/folk.js, src/game/folk.js, src/gpu/wgsl/folk.js.** engine.farFolk 0/1/2 sets these reaches:

| reach | farFolk 0 | 1 | 2 |
|---|---|---|---|
| people | 600 | 450 | 300 |
| animals | 1300 | 900 | 600 |
| far houses | 9000 | 5000 | 3000 |
| fields, paths, roads | 7000 | 4500 | 3000 |
| villages (and their smoke) | 14000 | 8000 | 5000 |

- `FolkDraw._glide` eases each reach toward its step by a tenth per frame (about 1 s).
- Over the last 15 % of each reach, things go away gradually:
  - People shrink: the pose's scale is multiplied after posing, so the gait is unchanged.
  - Animals shrink through their size.
  - Far houses shrink into the ground: the free lane h2.w = Fa[11] multiplies `grow` in FAR_HOUSES.
  - Smoke shrinks.
  - Fields and roads thin through their strength. They are blended decals already, so this costs nothing. It is not an
    alpha fade on an opaque object.
- Birds (the one creature whose shader grows it to a constant size on screen far off) cannot shrink through their size
  and still drop out at the reach edge, as before. They are a pixel or two there.

**Folk warm-up (cpu-5).** `Folk.warm(draw, ctx)` runs `update` and `fill` twice. It is called from one new line in
main.js, just before the calibration frames, so `engine.frame` in those frames also prepares and draws the folk rows.
What it does stays: every village's layout and check, the woken home village with its people, animals and fuel, the
first herds, and the JIT. Only that frame's toasts and blows are dropped. There is no RNG state to restore: the village
life's chance is `Math.random`, and village waking uses its own seeded rngOf(v.seed). The world clock is not touched.

**Garbage and JS (cpu-7 cheap part, cpu-8).**
- `Math.hypot` is replaced by module helpers `hyp(a, b)` / `hyp3(a, b, c)` (`Math.sqrt` of the sum of squares, fixed
  arity, so no arguments list) in game/folk.js (48 calls), game/powers.js (19) and gpu/folk.js (3). Flowers' per-frame
  ones are written out with sqrt or squared compares. One load-time spread call is left.
- The literal arrays in `flowers._square` are now module constants.
- The roads loop in `_fillVillages` no longer builds 5 arrays per road per frame.
- (After review: a kept pose also takes frozen, wet and hurt from this frame's row, and a slot's cache is used only
  if it was posed in the last 2 frames, so a person who left the reach and came back is posed afresh.)
- People beyond 150 m are posed every other frame, half of them each frame by their slot's parity. In between, they
  keep their cached pose (by slot) at their current position, yaw, heat and char. They are posed afresh whenever their
  seed, action, chore/throw or weapon changes. The poser's clock integrates over the skipped frame (dt = 2 frames).

#### Numbers (container, prairie start view, 1204x540, ?nogov)

`node tools/phys.cjs tools/tests/plants-draws.js --url "?place=prairie&nogov" --w 1204 --h 540`. Before = development
branch at 08a1da8; after = this branch (before the dev merge; the merged run gives the same counts).

| | before 0 m | after 0 m | before 300 m | after 300 m |
|---|---|---|---|---|
| pass/encoder calls per frame | 604 | 227 | 442 | 176 |
| draw calls | 454 | 77 | 313 | 47 |
| plant chunk draws | 270 | 26 | 279 | 26 |
| grove draws | 18 | 5 | 18 | 5 |
| flower draws | 150 | 30 | 0 | 0 |
| tree instances sent | 616 | 299 | 636 | 305 |
| of which let go where they stand | 410 | 93 | 444 | 113 |
| tree instances shown | 206 | 206 | 192 | 192 |

On the shown trees: no chunk is drawn whose every tree is let go. The 93-113 let-go instances left are in boundary
chunks, and they now exit after one field read instead of about 10.

Bytes allocated per frame: `node tools/tests/plants-alloc.cjs --frames 40 --warm 100` (CDP sampling heap profiler,
standing at the start, JIT warmed by 100 frames):
- before: 472 kB/frame. Top: _fillVillages 62, subarray 33, _creature 29, _square 29, gait 25, pose 22, Math.hypot
  20, path 19.
- after: 306 kB/frame. Top: subarray 35 (not ours), _fillVillages 29, _creature 24, mapAsync callback 20 (sim
  readback, not ours), _square 15, _keepOut 10, folkpose helpers.
- Without the JIT warm-up (40 frames): 548 to 415 kB/frame.

First play frame, JS as the page timed it (`firstFramesJs`), three runs each:
- before: 58, 62 and 94 ms.
- after: 8, 16 and 27 ms.

The plan's "at most 10 ms" is met in one run of three. The rest is noisy in this container (first use of the main
loop's other paths, GC).

Pictures (repeated after the dev merge against the dev head c020d1b, with the same result): `tools/tests/still-ab.js` (new) holds the game, resets the simulation and draws a fixed number of frames by
hand, so two builds draw exactly alike. Two runs of the same build are identical to the pixel.

Before/after at default levels, `&nofolk`, 13 views:
- prairie: start, daisies, dandelions, sunward, 60 m, 300 m out and down.
- snow: start (a dense pine wood), 60 m, two views at 300 m.
- desert: start, 300 m.

All are identical, apart from the build-number label in the corner (about 500 px). The game-loop pictures
(views-prairie, -forest, -high, -desert, folk-scene, villages-view) cannot be compared to the pixel: the weather,
herds and village life differ between runs. Looked at side by side, they show the same villages, houses, people,
woods and flowers.

Forced cheap levels while flying at 300 m (`tools/tests/far-knobs.js`: plantReach 0.36, treeLetGo 2, groveReach 0.35,
farFolk 2, then back):
- The grove reach eases 16000 → 8265 → 5871 → … → 2566 m over about 40 frames.
- The far-house reach eases 9000 → 5583 → … → 3065 m.
- Grove cards drawn: 18196 → 2764.
- Far houses drawn: 168 → 19.
- Village ground pieces drawn: 389 → 103.
- Draw calls: 49 → 26.
- Back at full, everything returns to the same counts.

Tests passed: folk-act.js, folk-anim.js, beasts-act.js, flight / powers / governor / bench-costs / lod / makerect unit
tests, and the bench-dry check plus the snow and desert rehearsals (`errors: none`).

#### Unowned costs the critic named

- **Flowers' fixed vertex cost (about 395 draws: 100 small + 64 x 3 giant + 121 grass tiles at most).** Joining takes
  the draws from 150 to 30 here. The vertex work remains: every tile draws all tile x tile instance slots, and in the
  giants' square each of the 3 kinds draws them all again, with the shader dropping slots of other kinds. The only
  exact saving left is compacting each kind's flowers on the GPU (the sim's 'flowers near' stage would write an
  indirect count). That is sim work, outside this package. Not done.
- **Grove cards (12-14k cards x 13 vertices).** Now joined into 5 draws and owned by groveReach (2764 cards at the
  cheapest step). No further exact CPU cull pays: the size cull (`px < 0.6`) only bites beyond about 15 km at the
  phone's sharpness floor, inside the 16 km reach.

#### What the owner's next Quick check should show

- Page work a little lower. The phone's page-work split (measure) should show fewer encoder calls in the picture pass:
  about 600 → 230 per frame on the ground.
- No hitch on the first frame of play.
- In flight, the governor's plants and far knobs now save GPU time: trees, groves, far houses, fields, far
  people/animals.

#### Risks

- The flower band order loses exact front-to-back order inside a band. It is identical in the pictures, but early-z
  could lose a little on the phone. Check the flowers' part in Costs.
- The half-rate posing of far people: a cached pose is reused for one frame at the new position. It is posed afresh on
  any change of action, chore, weapon or seed.
- Far houses now read FAR_HOUSES' h2.w as a size factor. Any other writer of far rows must write Fa[11] = 1 (only
  game/folk.js writes them).
- `Folk.warm` runs two village-life frames behind the loading screen (the home village wakes there). A
  test that counts village life from frame 0 sees it two frames older.

#### For the coordinator when merging

- engine.js:
  - One line after the camera rows (the `u[76] = cam.view…` line): `plants.glide(...)` and the u[83] / u[87] writes.
  - The plants draw call site passes `this.parts`.
  - Nothing else.
- main.js: one line before the calibration loop (`folk.warm(...)`).
- painted.js is not touched. It already reads `max(F.fine.w, 1.0)` (ground-shader), which now receives the eased
  treeLetGo.
- knobs.js (governor) sets engine.treeLetGo, groveReach and farFolk. They are read here with `??` defaults.
- flowers.js shift() (window-move) is not touched. The merge of window-move's flowers.js changes was clean.
- game/folk.js: the dev merge had one conflict, in `_herd`'s step (`_stockApart` from villages-life against hyp). It
  is resolved as `hyp(...)` with the new `c.herd ? _apart : _stockApart`.
- The C[o+23] slot now carries a fraction (villages-life's slow time). The pose cache uses `Math.floor` like folkpose.
- New tools:
  - tools/tests/plants-draws.js: counts.
  - tools/tests/plants-alloc.cjs: bytes per frame.
  - tools/tests/far-knobs.js: forced reaches.
  - tools/tests/still-ab.js: deterministic pixel A/B.

#### Add-on: near-3 (awake villages' houses vanished from high up)

The HOUSES vertex stage (wgsl/folk.js) hid an awake village's house when the eye was more than 1500 m from it in 3D.
But villages wake and sleep by distance across the land (1100 / 1500 m from the player to the village middle), and an
awake village is never drawn as far houses. So flying high over a ring of villages left a hole where the awake ones
stood. The cut is now across the land (`length(h0.xz - F.cam.xz) > 1800`). The extra 300 m allows for a house standing
off its village's middle and for the eye behind the player. Awake houses are not swapped to FAR_HOUSES, as the
sceptic advised. This is consistent with the farFolk fades: those act only on far (asleep) houses and on creatures.

Picture: `notes/plants-folk/near3-before-after.png` (top before, bottom after). It is a crop of the home village seen
from 1000 m up and 1300 m off (3D distance about 1640 m, the village awake). Before, only its smoke shows; after, its
houses are there.

### Package sim-tiles: tiles at rest (round 1, performance)

Findings: phone-sim-2 (water depth/flux DRY class), sim-3 (clock reference), sim-4 (A/B harness), sim-5 (ground
marks quiet), sim-7 (micro-skips), sim-10 (schedule comment, census). Branch `ccr-b27f577a-uc4k9k-sim-tiles`.

#### What changed

1. **Clock reference** (sim-3): `engine.js:295` `clockSlot = names.indexOf('sim: light')`. Light runs every frame at
   every level, with a fixed sun and no power loops, so its cost does not depend on what the world holds. Water depth
   now does (it rests on dry tiles), so it can no longer be the yardstick. `rest-ab.js` prints `clockStage` (it reads
   `engine.timer.names[engine.clockSlot]`; the software GPU has no timer, so the phone's report is where it shows).
   Light must stay every frame (the light half of sim-9 stays deferred).
2. **`sim.rest`** (runtime boolean, default on; `?rest=0` turns it off). Flipping it calls `wake()` and applies at the
   next step. Everything is allocated the same way on or off; with it off every tile is worked in full and the tile
   words are still written.
3. **Tile words** (`Words` class in sim.js, `REST` block in wgsl/sim.js): a u32 per 8x8 tile (one workgroup), two
   storage buffers flipped on the writing stage's schedule like a field's copies, bound per step of the cycle by
   `build()` (new `words` option of `declare`). Four of them:
   - water depth: bit 1 every cell stored D=+0, V=(+0,+0,+0,+0) (tested on the bits, so -0 or a tiny flow is "wet");
     bits 2-3 how many runs in a row (0..3); bit 8 the tile was skipped (DRY) this run (the census counts it);
   - water flux: bits 1-2 runs in a row the tile sent nothing;
   - sand and snow: 1 some cell stores snow > 0, 2 some cell has lifted water (M.w) > 0;
   - ground state: 1 some cell stores T > 0 degrees.
   Sand and snow and ground state reduce their bits with a workgroup atomic and one barrier (their bodies moved into
   `granCell`/`groundCell` so the early return for cells outside the map no longer skips the barrier).
4. **Water depth DRY class** (sim-2). Lane 0 judges the tile, broadcast with `workgroupUniformLoad`. A tile is DRY
   when the step's `U.rest.x` is 1 and: it is not a rim tile; it and its four edge neighbours are dry (so no inflow);
   no lifted water (M.w) over it; not (snow AND warm) (melt: the sand-and-snow word in step with L, the ground word in
   step with S); no spring within its radius (+1 cell); no water (3) or ice (5) brush whose stroke box reaches it;
   and either the ground is not warm or the rain is zero at every K texel its cells' bilinear samples can touch
   (lanes 0-15 load up to 4x4 texels; a footprint wider than that counts as rain) with `U.wind.w` = 0.
   `U.rest.x` is 0 (every tile in full) while time is bent, a portal is open, a bolt or ring or a lift acts, a stage
   of theirs is off, or for 2 runs after `wake()`. Whirls, streams (dust devils, the wind power) are not in that list:
   spout, clash, lift and splash only ever multiply the old depth (0 on a dry tile); what they lift comes back through
   M.w, which is in the tile test.
   A DRY tile stores +0 with no reads; from the 3rd DRY run in a row (both copies hold it) it stores nothing.
   Full tiles run the old body unchanged (`depthCell`), which now returns whether its result is all +0.
5. **Water flux**: a tile whose water word says "dry" sends nothing (each cell would stop at its first test); it skips
   the read, and the write once both copies hold zeros. Reuses water depth's words (same schedule, runs just before).
6. **Ground marks quiet** (sim-5). `writeUniforms` sets `U.rest.z` when `marksQuiet >= 2` (GROUND runs, not frames,
   without heavy gravity, lift, bolt/ring, black hole, bloom or time) and no such power now. Then GROUND skips the E
   read, the canopy-vs-flat line and the G/E stores (ground0 read with them). Why it is exact: with those powers off,
   crack/down/flat/taken are identities of E and G = ground0 - E.y; after the first quiet run both copies hold the
   same. The canopy line: crowns only fall without bloom/rewind, and a crown that rounded above the bound on its way
   into f16 rounds to the same f16 again, so skipping the min stores the same bits (proved by the A/B runs).
7. **`wake()`**: counter-only (`wakeRuns` for flux and depth = 2, `marksQuiet` = 0), safe before load, idempotent.
   Called by `reset()`, a schedule change when it takes effect in `step()` (not in `setSchedule`, which only asks),
   a flip of `rest`, and by `step()` itself when it sees the set of rest-related stages switched off change, the
   window move (`coverGen`) or a restore (`restored`). So it works whether or not window-move's `this.wake?.()`
   calls have landed. `addFuel` needs no wake: it only lowers snow (the snow word stays conservative) and adds fuel.
   A stage switched off now also hands its tile words on (`copyBufferToBuffer`), like its fields.
8. **`tileCensus()`** returns one reused `{ waterDry, waterTiles, marksQuiet }`; water counts come from an async copy
   of the water words (staging buffer made in load, `mapAsync` only) every 2 s at most, from step 8 after a reset.
   Zeros until then. Also, since loading: `looks`, `dryShare` (mean share of water tiles DRY over the looks),
   `waterRuns`/`waterFull` (water-depth runs, and those that worked every tile), `groundRuns`/`marksRested`.
   (The object is `this._tiles`: window-move has a `_census()` method.) The report's `census:` line in main.js
   uses those shares (it falls back to the old wording without them).
9. **`Sim.destroy`**: a generic sweep of every GPU texture/buffer among the Sim's fields, inside `this.scratch` and
   `this._moveRes`, the fields' and words' copies, the read-back buffers and `shiftUBO`, each destroyed once.
10. **sim-7** (exact in logic): the K sample in sand and snow only when `s0.y <= 0.5` (the snowfall line, kept as it
   was inside the branch); `dither16c` makes the random number only when the value is not already a whole f16 step
   (then the result is the same whatever the number); the water and ice brush loops in water depth only while such a
   brush exists (`U.rest.w`). Not done: the aWater gate (`mix(a, b, 0)` is not bit-exact for a = -0 when b's sign
   changes), the spring flags (the prairie always has springs).
11. Schedule comment rewritten with build 222's per-run costs and the rest classes (sim-10).
12. New uniform `rest : vec4f` at the end of the `Sim` struct (`SIM_REST`, `SIM_FLOATS` + 4).

#### Proof: tools/tests/rest-ab.js (sim-4)

Each scenario runs twice in one page from `sim.reset()`, rest off then on, with `&nofolk`; every flat field (L, A, M,
H, D, V, F, S, X, G, E, B, Gr, wind, grav, K, Sh, Fi, cover), **both copies**, is hashed as raw bytes and compared.
Scenarios: dry, water poured on dry ground, a pond topped up, ice brush, fire on snow, burn in 6 m/s wind (ash),
warm rain (`world.rain`), pour then rewind, slowed time, a portal, lift then drop, crush, weightless gravity then
release, pour at the rim, a bench `off` toggle of water depth and ground state, a window shift (`sim.shift(384, 0)`,
places with a stream). `&ab=` picks scenarios, `&abn=` scales the steps.

Every scenario starts with 12 steps of nothing (so tiles are at rest when it acts: a reset works every tile in full
for two runs, and the marks need two quiet runs). `&ab=sched` (a change of level mid-pour) also exists.

**Results on the merged build (build 287, after the dev merge): 16 runs, 85 scenario comparisons, all bit-identical.**

| place | level 0 | level 1 | level 2 |
|---|---|---|---|
| lab (256²) | all 15 | all 15 | all 15 |
| prairie | - | - | all 16 |
| desert | - | - | 12 (dry, water, fireSnow, rain, rewind, ice, crush, off, portal, lift, rim, shift) |
| snow | - | - | the same 12 |

(lab has no stream, so no shift scenario there.) Levels 0 and 1 on the big maps were run before the dev merge and
before the settle step was added (26 runs, all identical incl. prairie/desert/snow at levels 0 and 1); the
coordinator asked to keep the rest short once the independent review (which ran 14 more scenarios of its own) passed.

**Negative control:** a build with the rain test removed from the DRY class makes the `rain` scenario differ (D, V, F
and cover, both copies), so the harness does catch a missed source. (Light rain, 0.4 mm/s, soaks away whole in the
full path too, so it cannot tell: the scenario uses 4 mm/s. Without the settle step every source arrived during the
post-reset full runs and nothing was tested; both found by the control and fixed.)

**Census on dry ground after 3+ runs (level 2):** prairie 15376 of 16384 water tiles DRY (93.8 %), desert 15808
(96.5 %), snow 15045 (91.8 %); ground marks quiet 22-25 runs. Acceptance: >= 80 % and marksQuiet >= 2.

#### Numbers

Counted per cell (texture reads / stores), for one run of the stage:

| stage | full cell | DRY or quiet cell | per tile (64 cells) extra |
|---|---|---|---|
| water depth | 12 reads (D, V, F x5, L, S, M, grav, K) + 2 stores, about 104 bytes | 0 reads; 2 stores for the first two DRY runs, then 0 | 7 word reads, <= 16 K texels, 1 word store (both paths) |
| water flux (dry cell) | 1 read + 1 store | 0 + 0 (after 2 runs) | 2 word reads, 1 word store |
| ground state | ~14 reads + 4 stores | 12 reads + 2 stores (E and ground0 reads, G and E stores gone) | 1 barrier, 1 word store |
| sand and snow | as before | K sample skipped on warm cells, the pcg hash skipped for unchanged values | 1 barrier, 1 word store |

On dry prairie (93.8 % DRY) the water depth's memory traffic falls from about 109 MB to about 7 MB a run, and the
flux's from about 12 MB to under 1 MB: the source of the expected 0.6-0.85 ms per frame at full clock. No new
passes, draw calls or textures; one more uniform vec4; 4 pairs of 64 KB storage buffers and a 64 KB read-back buffer.
No allocation per frame (the census reuses its object and buffer). On the software GPU (CPU) the whole step runs
about 8-13 % faster with rest on (it is not the phone's cost profile; the phone report will tell).

#### Pictures

After pictures at 1204 x 540 (merged build, rest on): `notes/sim-tiles/{prairie,desert,snow}.jpg`.
The same build with `?rest=0` against rest on: snow 1 pixel off by 1; desert 47 pixels (the wind button's highlight
animation and 3 sky pixels off by 1); prairie 879 pixels, less than the same build against itself run twice (1730:
particles and timing). Fields are bit-identical (above), so the picture cannot change; the look is kept.

Rehearsals on the merged build: `bench-dry.cjs check`, `&benchplace=snow`, `&benchplace=desert`: all `errors: none`.
The rehearsal cannot measure the census: `bench-dry.cjs` replaces `engine.frame` with a stub, so the simulation
makes no steps at all (2 water runs in a whole rehearsal, both in full right after loading).

#### What the owner's next Quick check should show

- GPU time per frame: water depth about 0.75 -> 0.05-0.15 ms, flux 0.16 -> 0.02-0.08, ground state 0.65 -> about
  0.5 ms in dry weather on prairie, desert and snow (0.7-1.0 ms of work at full clock in all). Near no change under
  warm rain or while pouring water everywhere.
- The `census:` line now gives, since loading: the mean share of water tiles at rest over every look (one every
  2 s), the share of water-depth runs that worked every tile, and the share of ground runs that left the marks
  alone. It used to be one look taken when the report was written, right after the flight, whose window moves wake
  every tile (the "0 of 16384" of build 301's snow rehearsal; there it was even the read of step 0, since the
  rehearsal never steps the simulation). Expected in the Quick check: water tiles at rest about 70-90 % on average
  (the scenes pour and burn on their own tiles only, and the window moves only in the flight), water worked in full
  on roughly 10-25 % of runs (lift, bolt, time and portal switch rest off everywhere while they act; each window
  move wakes for 2 runs), ground marks rested well under half the time (a slam or a crush in most scenes). So the
  ms saving shows in the 'sim: water depth' and 'sim: water flux' rows, less in scenes with those four powers.
- The full-clock reference is now light's (about 0.16-0.25 ms instead of 1.5), so the "reference" figure in the
  report drops; the clock percentages should read as before (the governor's mean of readings smooths the noise).

#### Risks

- A missed source of water would leave a tile dry: the A/B harness is the gate, run at every level on lab, prairie,
  desert and snow (see above for what was run). A new power that brings water must either set a global flag that
  zeroes `U.rest.x` (writeUniforms) or be added to `tileQuiet`.
- The light stage is a short reference (0.16-0.25 ms) and so noisier; governor package's mean of 16 readings covers it.
- Moving the stage bodies into functions and the added barrier could in principle change FMA contraction on the
  phone's compiler; the arithmetic of the full path is unchanged text.
- `U.rest.x` is 0 under the time power, portals, bolts and lifts: no gain while those act.
- Not done: a governor.test case for a content-dependent reference (governor.test.mjs belongs to the governor
  package; light does the same work every frame, so there is nothing new to test on this side).

#### For the coordinator (merging)

- engine.js: only line 295.
- sim.js: `step()` now decides the schedule switch before `writeUniforms` (unchanged effect), wakes on the window
  move by watching `this.coverGen` and `this.restored` (window-move's counters; keep them incremented in shift and
  _restore). window-move's `this.wake?.()` calls are harmless extra wakes.
- `destroy()` sweeps `this.scratch` and `this._moveRes`: window-move should put its load-time objects there.
- wgsl/sim.js: the `Sim` struct gained `rest` at the end; SIM_FLOATS + 4. Any package adding a uniform after `world`
  must go after `rest` (or move SIM_REST).
- measure: `sim.rest` toggles the 'rest' part; `sim.tileCensus()` for the report.

### Package `clouds` (round 1, quality): notes

Branch `ccr-b27f577a-uc4k9k-clouds-r1`. Findings from `AUDIT-227.md`; the sceptics' better fixes are used where given.
The cloud height is not changed (afar-1, the owner's taste question, is still open). No texture or binding was added
to the frame bind group (lFrame).

#### What changed, and why

| finding | what was done | where |
|---|---|---|
| afar-3 | The clouds' base no longer follows the window's mean ground. Prairie and desert: one fixed figure for the whole world. Snow (its 3 km window means spread by 660 m): 0.4 of a very wide mean (a tent 12 km in radius round the window's middle), eased over 40 s. Both are anchored at the home window's old figure, so the base at the start is exactly what it was. The choice is made from the data (the spread of the window means), not from the place's name. | new `src/gpu/cloudground.js`; engine.js `_cloudGroundAt`, the load line, `_skyUniforms` |
| afar-2 | The march's start along each ray (the jitter) = the march pixel's value in a 64x64 blue-noise tile, + 0, 1/4, 3/4 or 1/2 for its four half-size pixels (so the four take evenly spread starts), stepped on by the golden ratio each time the same half-size pixel is marched again (every 4th frame, in integer arithmetic). Before: interleaved gradient noise plus a per-frame value offset, which drew a fixed comb of stripes 8-13 px apart. Two simpler versions were tried and dropped: a PCG hash per half-size pixel, and blue noise read per half-size pixel. Both had no comb, but they were 2x grainier in still views and flickered 3-4x more. Their four march samples round each history pixel clumped (white-noise-like at stride 2), and the history's clamp to those four samples kept yanking the history. The tile was made once by void-and-cluster and is kept as base64 in cloudnoise.js (4 KB, uploaded while loading). It is bound in the march's own group 1 (binding 6), not the frame group: the march's fragment stage now has 6 sampled textures. | clouds.js `fs`; cloudnoise.js; engine.js `lCloud` |
| sky-2, afar-5 | The march stops at `maxd = min(46000, 1.9 * max(farHaze, 8000))`: prairie 26.6 km, desert 24.7 km, snow 31.4 km. Beyond that a sample only paints the sky's own colour. The power curve is kept. Where the eye is inside the cloud layer and the ray runs long and level (stretch over 6-15 km, blended in), the steps grow by a constant factor from about 100 m (k = 0.7 ln(len/40)). This blend is faded out for rays that end at the layer's floor within the cap, so rays looking down onto decks keep the power curve (the sceptic's objection). `?clouds=N` forces the clouds knob (0-2) for pictures. | clouds.js `fs`; main.js one line |
| sky-6 | (a) Each history pixel counts the marches it holds (layer 1 .w, up to 8), and its own update takes `max(k, 1/(n+1))` with k = 0.18 (was a flat 0.28). The count is reset where reprojection fails or the history is fresh. A fresh block is sharp after 4 frames, and a settled one averages more marches. A reset when the clamp moves the history far was tried and dropped: it kept edges noisy. (b) The march writes the share of what it found that is cloud lit by lightning (layer 1 .z). The resolve uses `k_nonown = mix(0.03, 0.35, dyn)` and `k_own = max(k, 0.35 dyn)`, so a flash lights all four pixels of a block together. Rain is left out, and the cap is 0.35, not 0.5: with rain in and 0.5 the history followed the noisy march under the whole storm and flickered 4.5x more (measured). (c) dropped, as the plan says. (d) The rain noise's mip comes from the footprint across the picture: `log2(max(t*pix, 2.8)/2.8)`. | clouds.js `marchStep`, `CLOUD_RESOLVE`; engine.js r[22] |
| sky-7 | The base ramp is widened by how far the sample reaches up and down: `soft = t*pix + ds*abs(rd.y)`, width = `clamp(soft/thick, old, 0.3)`. It is spread about the old ramp's middle, so it dips below the base as much as it rises above it and the cloud keeps its mass. Widening only upward, the sceptic's literal version, thinned cloud bottoms seen from below and showed sky through them. The same rule applies to the storm's base. Light and shadow samples pass 0. | clouds.js `cloudAtW` |
| sky-12 | The drift is kept whole in JS doubles. Each noise gets it reduced by its own tile: weather and shape mod 32768 (F.sky[2] as before), detail mod 640, the altocumulus' weather mod 42598.4 and shape mod 2600, the cirrus' weather mod 42598.4, and its streaks along and across the wind mod 16000 and 1500. | engine.js `_skyPowers`, `_skyUniforms`; clouds.js `cloudAtW`, `highLayers`; RU drA..drC |
| sky-3 | The layer's floor and top, "any power moves the clouds" and "any bolt in flight" are worked out once a frame on the CPU (RU.slab). `cloudMove` returns at once when no power acts on the clouds, and the bolt loop is skipped when no bolt flies. The 3 orders of sun phase, the smoke phase, the powder factor, ambTop and ambLow are worked out once per ray (in Ray). In the resolve, the two duplicate loads for the pixel's own march sample are gone (the smooth read is exact there), and the line of sight is interpolated from the vertex stage (two mat4 x vec4 fewer per pixel). Not done: airAmt's per-frame exp, which is in common.js's air functions (not this package's). | clouds.js, engine.js |
| sky-4 | Only the sceptic's safe part: the nearest light sample (22 m toward the sun) reuses the primary sample's weather read. Light samples read the noise a mip coarser (+1.0 instead of +0.5). The detail fetch is skipped once 70 % of the ray is hidden (T < 0.3). The od reuse was dropped. | clouds.js `marchStep` |
| sky-11 | Particles: `cloudsBetween` in the vertex stage. A lit particle's see-through is scaled (the pixel stage premultiplies), a glow's light is scaled. A lit particle wholly hidden is dropped (at alpha 0 it would read as a glow). Bolts and portal rims: scaled per corner. | particles.js, streaks.js (adds SKY) |
| sky-8 | The sceptic's version, with no new bindings. Each frame the shadow pass marches a 64-row band of the 256x256 map afresh (all of it every 4 frames), plus the rows and columns brought in by a move of the map. The rest is last frame's map (tSkyPic layer 2 of the history being read), moved by whole texels. All of it is marched afresh when a power moves the clouds, a storm is up, the base moves 15 m, cover or kind moves 0.01, or there was no map last frame (clouds switched off). | clouds.js `CLOUD_SHADOW`; engine.js RU.shd |
| sky-5 | The cloud picture is capped at RES_STEPS[2]'s size. The textures are allocated at the cap (march and history 0.64x the pixels of before), and above the cap `r.pix` is corrected (RU.drC.z = renderH/(2 hhv)). | engine.js load, `frame()` |

The cloud UBO (RU) grew from 36 to 56 floats: slab, drA, drB, drC, shd. Its WGSL struct is now one shared string
(`CLOUD_RU`). SHADOW_N/SHADOW_TEXEL moved into clouds.js (the shader needs SHADOW_N).

#### Counts (true on any device)

- Passes, draw calls, triangles: unchanged (the cloud passes are the same three draws).
- Bindings: frame group unchanged (3). The march/shadow group has 7 (+1 blue-noise texture). The march's fragment stage reads 6 sampled textures; terrain is unchanged at 16.
- Cloud textures (2746x1093 phone canvas): march 687x274x2 -> 550x219x2; histories 2 x 1373x547x3 -> 2 x 1099x438x3, all rgba16float. Cleared and stored each frame (the passes clear whole attachments: the march and one history): about 21 MB -> 13.5 MB. Allocated: 39 MB -> 25 MB. At the phone's floor (0.75 MP) the drawn area is unchanged (343x137 march, 686x273 history).
- Shadow map: `cloudAt` calls per frame 524k -> about 135k when nothing forces a full refresh (64 of 256 rows marched, plus new rows/columns after a snap; the rest is one textureLoad each). Full refreshes while a power moves the clouds or a storm is up.
- March per lit step (level 2): the 6 hg4 (pow 1.5) + 1 smoke hg4 + ambTop/ambLow per step are gone (about 20 transcendentals per lit step). One weather fetch fewer per lit step (the nearest light sample). No detail fetch behind T < 0.3. cloudMove's 4+4 loops and the hole branch are gone without powers. Per primary step: +2 ALU for the soft ramp.
- Steps within 2 km of the eye, flying inside the layer, level ray (15 steps, what the phone runs): prairie 2 -> 6 (bounds 101, 237, 422, 672, 1011, 1469 m; before 351, 1224, 2539), snow 2 -> 6, desert 2 -> 7. At 30 steps 5 -> 13-14.
- Resolve per pixel: 9 -> 7 fetches, 3 -> 1 mat4 x vec4.
- Garbage per frame: none added (`mod`/`ss` are module-level; `_shadowRef` is made once).
- Load: makeCloudGround about 10-50 ms in node (one pass over every other coarse cell); blue noise 4 KB uploaded once.
- Estimated phone gain (not measured: the software GPU here times nothing): march 0.05-0.15 ms (sky-3) + 0.03-0.1 ms (sky-4) at the floor; shadow map about 0.05-0.1 ms (sky-8); attachment clear/store 0.05-0.2 ms (sky-5, depends on the driver's fast clear); resolve 0.02-0.04 ms. Total maybe 0.2-0.5 ms at full clock. **For the governor:** the clouds knob's per-level gain prior (0.25) can stay; the march at level 2 is perhaps 10-15 % cheaper than before.

#### Pictures and measurements (1204 x 540, ?nogov&clouds=2, software GPU)

Tools: `views-sky.js` (+`settle`: a fresh history at frames 4, 12, 28), `views-clouds.js` (+`stormflick`: five
pictures a few frames apart under a storm), `cloud-base.js` (new: the base along 8 flights from the start),
`cloud-history.js` (new: reads back the history's sample count). The stripe measure: a 2D spectrum of a crop
(detail = picture minus a 31 px box blur), strongest peak with a 6-16 px period over the median of that ring.
Grain: rms of the detail; its frame-to-frame part: rms of the difference of two pictures of the same still view
(f12 and f28), divided by sqrt 2.

| measure | before | after |
|---|---|---|
| comb peak, prairie settle (deck interior), f4 / f12 / f28 | 7170 / 1177 / 1744 at 7.7-13 px | 27 / 24 / 17 (no peak) |
| comb peak, snow settle (deck underside), f4 / f12 / f28 | 13451 / 4951 / 2460 at 7.7-9 px | 23 / 28 / 46 (no peak) |
| comb peak, prairie a300 (heap top-centre) | 283 at 12.3 px | 44 (no peak) |
| grain rms, prairie settle f28 / snow settle f28 | 0.39 / 1.40 | 0.35 / 1.35 |
| grain's frame-to-frame part, prairie cloud edges / snow deck | 5.53 / 1.31 | 4.81 / 1.33 |
| storm from below, five pictures: mean change per pixel / pixels changing by > 12 of 255 | 0.88 / 0.6 % | 1.49 / 0.6 % |
| history sample count after 40 still frames (prairie 300 m) | (none kept) | 100 % of pixels at 8 |
| cloud base along 8 flights from the start, snow: worst change | up to ~950 m (it followed the 3 km window mean: 962-2120 m) | 143 m (1185-1330 m) |
| cloud base, prairie / desert | followed the window: 836-988 / 1104-1362 m | 860 / 1139 m everywhere |
| cloud base at the start, prairie / snow | 860.26 / 1186.41 m | 860.26 / 1186.41 m (unchanged) |

Pictures (in `notes/clouds-r1/`, before above, after below):
- `notes/clouds-r1/prairie-settle-f4-before-after.jpg`, `notes/clouds-r1/prairie-settle-f28-before-after.jpg`: flying just under the base, sideways
  to the sun, 4 and 28 frames after a fresh history. Before: a diagonal comb over every cloud, still there at f28.
  After: no comb; fine grain at the edges at f4, smooth interiors by f28. The near heaps also look different (finer
  near steps from inside the layer, the soft base).
- `notes/clouds-r1/prairie-a300-before-after.jpg`: 300 m over the start. The checker on the big heap is gone, and the heap shows
  its billows.
- `notes/clouds-r1/snow-above-before-after.jpg`: over the snow decks at 1900 m. The diagonal stripes on the deck tops are gone, and
  the far decks read fluffier.
- `notes/clouds-r1/storm-up-before-after.jpg`: under a held storm, looking up. Before: smooth with a fine comb, and a bolt in
  flight. After: no comb; the storm's thin edge shows some speckle (sky through it, see Risks); a little darker
  underneath (the soft base puts the base's mass a little lower).
- Also looked at, not committed: prairie a1000, top and above; snow a300, a1000 and top; the grey test place
  (`?place=test`, groundup: its sky and clouds draw). Snow a1000, just under a deck: the same picture, and the
  bright streaky band where the deck meets the far mountains is softer. Prairie top (looking down at a deck from
  1395 m): the petals that showed through the deck before are hidden now (sky-11).

Checks: `node tools/build.mjs`; `flight`, `powers`, `governor` unit tests pass (after merging the development
branch); rehearsals `node tools/bench-dry.cjs check` (prairie, snow, desert) end `errors: none`
(all three: errors: none, on build 275 after merging the development branch at ce0b9de, and again on build 290 after merging it at 5f34dea). No new bindings in the frame group; the march's fragment stage reads 6 sampled
textures.

#### What the owner's next Quick check should show

- Flying in the snow world: the clouds stay where they are. They no longer rise and sink by hundreds of metres as you fly toward the high range.
- No comb of fine stripes on the clouds' sides while flying or turning. What grain is left is fine and even, and it settles within a few frames after a turn (not a second).
- Flying inside the cloud layer (600-1400 m over the prairie): near clouds have crisper edges.
- Smoke, sparks and bolts below a deck or inside a cloud are hidden by it.
- Clouds' cost: the Costs table (measure package) should show the clouds' passes a little cheaper.

#### Risks

- **Grain instead of stripes.** The jitter now gives a fine random grain instead of a fixed comb. In still views its size is the old comb's or a little less (table above). Under a storm the mean frame-to-frame change is 1.7x the old (1.49 vs 0.88), but the share of large changes is the same (0.6 % of pixels). The thin edge of a storm seen from below shows some sky-coloured speckle. Watch it on the phone in a storm.
- **History 0.18 instead of 0.28** once a pixel holds 5+ marches: a cloud that changes takes about 1.6x as long to follow. Moving across the picture still raises the weight (`moved*0.02`), the clamp to the 4 march samples bounds ghosting, and lightning raises it (dyn). The clouds' own drift is 0.3 m a frame, which is invisible.
- **The soft base** spreads the base's ramp over the sample's vertical reach (up to 30 % of the cloud's thickness far off or seen steeply through long steps). The mass is kept, but bases seen from below are a little softer and darker, and a storm's underside a little darker.
- **Fine near steps** apply only with the eye inside the layer and level rays. Far heaps at 15-26 km get coarser last steps (they are 80-95 % haze there).
- **Snow world on the high range:** the base there is now up to ~140 m higher than at the start instead of up to ~950 m, so decks lie lower against the high ground. A player walking high in a deck system is in fog.
- **Shadow band refresh:** a missed full-refresh trigger would make the shadows of a power's clouds lag by up to 4 frames. The triggers are derived from the same arrays as cloudMove (whirl size, hole, push, lag) plus the storm and jumps in base, cover and kind.
- **sky-5 cap with land-lod's canvas fit (gov-7):** the cap is computed from `this.cw/ch` at load. If land-lod changes `cw/ch` at run time, hwv/hhv are still clamped to the allocated size, which is safe, but the cap then sits at a different share of the canvas.

#### Not done

- Pictures at the default clouds level (`?nogov` without `clouds=2`: 30 steps), `views-high.js`, and the other
  power views in `views-clouds.js` (fire, hole, whirl, lift): not re-run, for lack of browser time (about 5 min a
  view here). The changes that touch them are the same as at level 2. The whirl/hole/push/lag paths go through
  `anyMove`, which is derived from the same arrays as before.
- sky-3: airAmt's per-frame exp is still worked out per call (it is in common.js's air functions, not this
  package's). The march still un-projects its two points per pixel (cheap next to its 15 steps); only the resolve's
  were moved to the vertex stage.
- sky-4: the od reuse (dropped, as the sceptic advised).
- `?clouds=N` is not added to knobs.js's "do not remember levels" list (governor's file). With `?nogov`, which the
  picture tests use, nothing is remembered anyway.

#### After the review (round 1)

- **The home cloud ground is kept per world** (`W.cloudG0`, cloudground.js). The review said `meta.home` is never
  set. In fact every world sets it (prairie, desert, snow and proto metas; map.js passes it on). But an engine made
  after the window had moved away from home fell back to the coarse world's figure for the home window, a few
  metres off (23 m in the snow). Now the figure is worked out once per world, when it loads at home, and every
  later engine for the same world reuses it.
- **Engine.destroy** frees the cloud histories (an array) and the cloud noise (shape, detail, weather, blue noise):
  about 25 MB at phone size that leaked per place change, Quick check or benchmark start.
- **The menu's Reset** calls `engine.resetSky()`: the storm, the whirls' turn, the winds' push and bent time's lag
  are cleared, and the shadow map and history are made afresh. Before, a storm built to 1 kept its tower and shadow
  for up to 40 s. It is one call in main.js's reset branch.
- **Storm-edge speckle:** left as it is. The tried variant (the pixel the march took keeps at least 0.28 while a
  storm is up) measured worse on the same merged build. Mean change per pixel over stormflick: 1.48 now, 1.72 with
  the variant. Pixels changing by > 12: 0.65 % now, 0.75 % with it. Frame-to-frame rms at the storm's edge: 2.94
  now, 3.27 with it. A wider clamp would let more ghosting through, so it was not tried. Rehearsals after the merge
  at 899b975: prairie, snow and desert end errors: none.

#### For the coordinator: merging

- `src/main.js`: my only line, `if (params.has('clouds')) governor.force('clouds', ...)`, is now right after `addKnobs(...)` (merged with the governor package's move of the table into knobs.js; the conflict there is resolved in my merge commit). It needs the 'clouds' knob to exist.
- `src/gpu/engine.js`:
  - My lines: the imports (clouds.js, cloudground.js), `SHADOW_N/SHADOW_TEXEL` removed from engine.js (now imported), module-level `mod`/`ss`, the cloud texture block (load: `halfW/halfH` from RES_STEPS[2]), the cloud-ground line where `groundMean` was set, `lCloud` (+binding 6) and `bgCloud` (+blue view), `cloudUBO` size, `this._cloudPix` after hwv/hhv in `frame()`, `_skyUniforms`, the new `_cloudGroundAt`, and `_skyPowers`'s drift line.
  - Conflict-prone spots: line 27 RES_STEPS (I only read it), the `frame()` lines near hwv/hhv (371-373), and the import list.
  - `destroy()` is not touched. The blue-noise texture lives in `cloudNoise` like the other noise textures (integ-1, leaks on place change, is round 2).
- `src/gpu/wgsl/common.js`: not changed (cloudShadow still computes its own floor, matching RU.slab.x).
- New files: `src/gpu/cloudground.js`, `tools/tests/cloud-base.js`. Tests changed: `views-sky.js` (+`settle` view), `views-clouds.js` (+`stormflick` view).
- Interfaces: `?clouds=N`; `engine.cloudGround` / `_cloudGroundAt()`; the clouds knob is unchanged (levels and losses).

## Sand and snow back to 5 ms, the powers mark the clouds, full screen by itself (2026-12-04, after the phone's Quick check of build 426)

**What the phone said** (tools/workflows/phone-426.txt against phone-222.txt): 'sim: sand and snow' cost 30 ms a
run at build 426 and 5.1 at build 222. Nothing else in the simulation moved like that.

**Sand and snow.** The only change to that stage between the two builds was the sim-tiles package (round 1): the
sand shader's `main` became a wrapper (the cell's work moved into a function, plus a workgroup `atomicOr`, a
`workgroupBarrier` and a tile word written per tile), its dither took another form, and the rain sample moved into
a branch. The software GPU here shows 1.28x at most for that change; the phone's compiler shows about 6x. So the
record for later: **on the phone a change in the shape of a shader can cost several times more than the work it
adds, and nothing in this container shows it.** The fix is not clever: GRANULAR is build 222's text again, to the
letter, and the sand's tile words are gone (`words.gran`, its binding in water depth). Water depth used those words
to know that no snow lies and no water is lifted on a tile; it now looks at each cell itself on dry tiles (the
cover's snow where the ground is warm, the moved water's lifted part), which reads the same texels the full step
would read, so a tile is skipped in exactly the cases it was before, or fewer. The ground state stage kept its
wrapper: its cost did not move on the phone. The sand-rest package (d9b6afb) builds on the same wrapper form and
must not be merged as it is.

**The powers mark the clouds** (the owner asked for the best public repository for the clouds; the search is in
tools/workflows/cloud-repos.md). The pick was Bonkahe/SunshineClouds2 (MIT, (c) 2025 David House). Two of its ideas
are used, rewritten by hand in our WGSL; no code, binary or art was taken: things in the world act on the cloud
field where they are, and what they did stays in a map of its own that the clouds read.
- **The map** (`CLOUD_EDIT` in wgsl/clouds.js, `Engine._cloudEdits`): 512 x 512, rg16float, 64 m a texel, so one
  tile of the weather map across; it repeats with it and fades out beyond 15 km of the eye, where its copy would
  show. x is how much cloud is burnt or cleared away, y how much is gathered. It is kept where the world is less
  the clouds' drift, so a mark drifts with the wind like the cloud it was made in.
- **Who paints** (up to 12 stamps a painting, strengths per second at a stamp's middle, 300 m to 1.6 km across):
  heat and flame burn, a wide fire faster than an ember; gravity's crush and slam clear, its lift and gather make
  cloud; a gale (wind over 25 m/s) tears the cloud thin, over the eye when it is the whole map's; a great whirl
  gathers cloud at its middle; wide rain (the held power, not a splash) and a called storm gather; a wide freeze
  opens a hole slowly (ice seeded into cloud falls out of it); a black hole clears the sky within 1.6 km of it; time
  turned back heals what is under it, and time run fast ages it. Burning eats gathered cloud first and gathering
  fills burnt sky first. The menu's Reset clears the map.
- **How long a mark lasts:** a full one is at 0.77 after a minute, 0.42 after three, 0.19 after five, gone in seven
  and a half (`EDIT_TAU`, `EDIT_LIN` in engine.js). The first version healed in two minutes; the review showed that a
  hole burnt from the ground stands 50 to 70 degrees up, over the top of the picture, and had healed before the wind
  carried it out to where a walker sees it (10 m/s in the prairie: 3 km in five minutes). From flight it reads at
  once.
- **Painting, and the bound.** The stamps are painted every other frame while a power is at it; fading is taken on
  a tick of its own, every 2 s (`EDIT_TICK`). Every texel is stored rounded down to a 2048th, which a 16-bit float
  holds exactly, so the engine's bound on the largest value in the map (`editBound`, the painting's own steps) is
  never under it and is 0 only when the map is. The two must stay apart: the version that faded on every painting
  and rounded down lost a step a painting, so any power held anywhere healed every other mark four times too fast.
- **Who reads:** the cloud field (how much cloud stands and how deep, and the storm's tower and anvil with it; never
  where the cloud base is), the rain curtains
  under a storm, and the cloud shadow on the ground, since it marches the same field. The map is read where the
  world is, not where cloudMove has moved the clouds from: a whirl turns cloud round a mark that stays over the
  power, and the black hole winds cloud into the ring it has cleared.
- **Cost, and the phone's compiler.** The march and the shadow are built twice while loading: as they have always
  been (their text is build 426's to the letter, compared when this was written; tools/tests/cloud-forms.test.mjs
  holds that the plain pair never mentions the marks and differs from the marked pair in nothing else), and with the
  marks (`CLOUD_MARCH_MARKS`, `CLOUD_SHADOW_MARKS`, one more texture in their own group). The engine draws with the
  second pair only while the map holds anything (`cloudEdit.live`: nothing is read back). So a sky no power has
  touched costs what it cost at build 426 and runs the same shaders; nothing is compiled when a power first touches
  it. While marks live: one more texture read per cloud sample (the march's first two steps toward the sun reuse
  their sample's), a painting of the 512 map and a copy of it every other frame a power is at it, every 2 s
  otherwise. With marks lasting minutes, that is the usual state in play with the powers; the reviewer's estimate
  is +0.1 to 0.35 ms a frame on the phone. Not yet done, if the phone says it matters: paint and copy only the
  stamps' rectangle; skip the read outside the box of everything stamped.
- **Not done, from the review's ideas:** a big fire building a tower of cloud inside the ring it clears
  (pyrocumulus: a matter of taste, it would shade the player's own fire); the simulation's own steam and smoke
  feeding the map; rising mist joining the layer.
- **Test:** tools/tests/cloud-edits.js (heat burns, a lift gathers and the hole does not fade the faster for it,
  rewinding heals, Reset clears, a gale tears; pictures looking up at the clouds over the heat: before, burnt,
  after Reset). Passed on the published code (f36d6f3, software GPU, 860 s): the hole 0.696 after 2 s of
  heat with the bound at 0.696 exactly, still 0.696 after a lift was held 1 s beside it (gather 0.318), 0.246 after
  1.7 s of time turned back, everything 0 and the plain shaders back after Reset, 0.10 after half a second of gale.

**The clouds brought down** (the owner, an hour after build 434, with a picture of the desert,
tools/workflows/owner-434-desert-clouds.jpg: "The clouds are way too high bring them down relative to the ground".
That answers afar-1, the taste question kept open since round 1.) The base was the clouds' ground + 300 + 0.45 x the
place's figure: 1090 m over the desert, 820 the prairie, 770 the snow, 730 a plain map. It is now + 230 + 0.15 x
(`CLOUD_LIFT`, `CLOUD_BASE_K` in wgsl/common.js): 490, 400, 390, 370. What hangs under the base came down in
proportion, or a deck, a storm's middle or a black hole's would have lain on the ground: the regions' own rise and
fall 260 -> 160 m, a deck's 120 -> 80, a storm's middle 450 -> 260 (`CLOUD_STORM_DIP`), a black hole's 260 -> 160
(`CLOUD_HOLE_DIP`); the layer's floor is the base less `CLOUD_DIP` (190) and those two, one set of figures for the
engine, the march and the ground's cloud shadow (common.js). How deep the clouds grow is unchanged. These are
numbers in the shaders' text, nothing else: the plain cloud shaders are no longer build 426's to the letter, but
their shape is. What follows from it: a cloud overhead is about twice as wide in the picture; a flyer meets the
clouds at 300 to 500 m; in the snow world more of the ranges stand in and over them; a mark burnt 600 m ahead stands
35 degrees up, not 54.

**Full screen by itself.** The page goes full screen and landscape at the first touch (a browser lets a page ask
only from a touch), and again at the next touch after anything drops it out. The menu's button turns it off and on
and the choice is remembered (`biomes.fs`); `?fs=0` and `?fs=1` override. Test rigs start with it off. A web app
manifest (site/manifest.webmanifest, `display: fullscreen`, our own icon from tools/make-icons.mjs) makes "Add to
Home screen" open it full screen with no browser bars at all.

**To confirm on the phone's next Quick check:** 'sim: sand and snow' near 5 ms a run again; 'sim: water depth' a run
(1.06 at build 426; it now reads one or two more texels per cell on dry tiles); 'pass: clouds' not above 426's 2.34
ms with no marks.

## Ground and grass ports (round 5, ground-grass; see notes/ground-grass.md)
Ideas from other projects (ground-grass). Nothing was copied, so no licence notice is required; the credits in the
code comments are a courtesy. Bonkahe/DetailEnviromentInteractions (MIT, (c) 2024 David House): grass parts along the
slope of the stored trodden value (ours: central differences on the 0.25 m fine window, faded by the slope's size,
per clump in compute). 2Retr0/GodotGrass (MIT, (c) 2024 Ethan Truong): the remap-then-square of the wind's waves, a
generic curve. Noniv/snowflow_demo (MIT, (c) 2026 Maksymilian Dendura) and kirbycope/snow-deformation (MIT, (c) 2026
Timothy Cope): the observation that slow fades below a half float's step stick or race (the fix uses our own
dither16). Clocktown/CUDA-3D-Hydraulic-Erosion-Simulation-with-Layered-Stacks (MIT, (c) 2023 Max Nilles; Nilles,
Guenther, Wagner, Mueller, VMV 2024, DOI 10.2312/vmv.20241211): rock cut under running water, gated by its sand cover.
joshbrew/webgpu_hydraulic_thermal_erosion_Jako2011 (MIT, (c) 2026 Joshua Brewster): the cut limited to half the drop
to the lowest neighbour and to the water's depth. Smooth shores are our own logic. The licences were read (not the
code run) from raw.githubusercontent.com/<owner>/<repo>/HEAD/LICENSE by the planners.

## Water look ports (round 5, water-look; see notes/water-look.md)

Ideas from other projects (water-look). Nothing was copied, so no licence notice is required; the credits in the code
comments are a courtesy, except that Frans van Hoesel asks for his. Arnklit/Waterways (MIT, (c) 2021 Kasper Arnklit
Frandsen): two-phase flow with centred offsets, a fresh start each cycle, foam from a spare channel (the idea).
Scrawk/Tiled-Directional-Flow (MIT, (c) 2017 Justin), with Frans van Hoesel's "Creditware" block ((c) 2010), which asks
for credit: the blend scaled back to full strength ("van Hoesel's normalisation" in the comment). wave-harmonic/crest
(MIT, (c) 2019 Wave Harmonic and contributors): centred offsets; foam carried with the flow, faded and fed each step.
Other foam sources read: Noniv/web-ocean (MIT, (c) 2026 Maksymilian Dendura), plynett/plynett.github.io (MIT, (c) 2023
plynett), kanaworksai-hue/beach-sandbox (MIT, (c) 2026 kanaworksai-hue), fstrugar/riversim (MIT, (c) 2010 Filip
Strugar). Lagarde's published wet-surface method (blog, 2012-13): standing water where a flood level passes a height;
the gist the research read it through (eviltak) has no licence and nothing from it is used: the port uses our own depth
against our own noise. Caustics: the shadowgraph law (textbook); evanw/webgl-water's area-ratio light mesh (no LICENSE
file; its sources' headers say "Released under the MIT license", (c) 2011 Evan Wallace; the idea only, nothing copied);
willeastcott/webgpu-water-playcanvas (MIT): the cap at 3; martinRenou/threejs-caustics (BSD-3, (c) 2020 Martin Renou):
1/|1+x| rather than 1-x. The licences were read from raw.githubusercontent.com/<owner>/<repo>/HEAD/LICENSE (the
default branch, no commit pinned); no third-party code was cloned, installed, built or run.

## Known gaps (step 2 as published)
- Not yet done from the brief's physics: waves and surf at the shore (the sea is level; a swell forced at the
  map edge dies out before the beach because the water's damping is tuned to calm ponds), leaves and crowns as
  drawn objects (crowns are only a field), grass, trees, tracks as geometry.
- The benchmark report has two measures of what each part costs: the GPU's own stopwatch for every stage and
  pass on every frame, and the older way (each part switched off alone). Because the phone changes its GPU's
  clock with the load, both are "ms at whatever clock the GPU was on": compare parts within one report, and use
  "GPU at work" as a share of the frame to see how near the limit it is.
- The governor has three knobs: resolution (pixels), particle count, and the simulation's schedule
  (`SCHEDULES` in `src/gpu/sim.js`: level 0 everything every frame; level 1, the starting level, sand and snow
  on one frame and water and ground state on the next; level 2 is a round of four frames. A stage
  that runs every 2nd or 4th frame advances 2 or 4 steps at once, so nothing ever stops). Cloud quality is
  not a knob yet. There is no knob for page work (it is about 1 ms a frame).
- The camera and the aim use the ground as built plus what lies on it as read back twice a second on a 12 m
  grid, so they lag big changes by half a second and smooth small ones. The player stands on the true surface.
- Heights for drawing are faceted (normals from triangle shape). Fine for the plain look; not for the real one.

## Two phones: the iPhone 18 Pro beside the Samsung, and full screen always (2026-12-06, owner: "Optimize it also for the iPhone 18 pro as well and the Samsung don't ignore it and make it full screen always")
- The rule: whatever is done for the iPhone must leave the Samsung exactly as it was unless it is a plain gain for both.
  So the safe area applies only under `html.ios`, the pacer's coarse-clock path only when every animation-frame time is
  a whole millisecond, and the touchstart guard only under `html.ios`.
- Facts used (looked up, not measured): iPhone 18 Pro 6.3 in, 2622 x 1206, page about 874 x 402 at dpr 3 (3.16 MP; the
  canvas cap of 3.0 MP gives about 2554 x 1175), A20 Pro. Safari has WebGPU from iOS 26. Safari gives animation frames
  at 60 a second by default even on the 120 Hz screen (30 in Low Power Mode), with a 1 ms clock. A page on an iPhone
  cannot ask for full screen (only a video can): the home-screen app is the way. Held sideways the safe area is about
  59-62 px at both sides (the island's side and its mirror) and about 21 px at the bottom. 'float32-filterable' is
  missing on roughly half of the iPhones surveyed; the stopwatch ('timestamp-query') may be missing too.
- What the game needs of a device: nothing optional. ?bare proves it (no features, guaranteed limits): the simulation
  reads its 32-bit fields with textureLoad (unfilterable), the picture falls back to rgba16float, the governor steers
  on the finish time without the stopwatch. Keep it so: a new shader that samples a 32-bit float texture with a
  filtering sampler would pass on the Samsung and fail on such an iPhone; run the ?bare checks before publishing.
- Not known until an iPhone runs it: whether Safari's shader compiler takes every shader (Chrome's and Safari's
  compilers are different programs; the Samsung's own driver already refused some of the Sword's shaders once), the
  memory an iPhone tab may hold, how the governor settles there.
- Full screen on the iPhone, as far as Apple lets a page go: no page there can ask for the whole screen, and the owner
  does not want the home-screen (Share) route. What is left is Safari's own habit of putting its bars away when the
  page scrolls: `html.swipe` leaves the page free to scroll under the fixed game layers, and one swipe up does it.
  A page pinned in place (position: fixed, as the Samsung's is) never loses Safari's bars.
- Sound on the iPhone follows the ring/silent switch (a page's sound is "ambient" there): silent mode = no game sound.
  Left so on purpose; `navigator.audioSession.type = 'playback'` would override it if the owner asks.

## The grass out to 200 m (2026-12-06, owner: "there's a tuft of grass that follows you around instead of being on the whole map the grass should be visible from the whole map or whatever can render in your visual field up to 200 meters if you can manage")
Details, numbers and pictures: notes/grass-far.md, notes/grass-far/.
- **Why it was a tuft.** Blades were drawn only in one round field round the eye, 14 to 39 m by the plants knob (the
  phone often sits low) and none from 22 m up; beyond, the painted ground was lit as level ground while blades catch
  the low sun, so the field was a pale island on a darker lawn. And its middle moved a tile (7 m) at a time.
- **Two rings beyond the near clumps** (flowers.js `RINGS`, wgsl/sim.js `GRASS_FAR`, `grassStage`): a tuft every
  1.2 m to 46 m, then every 3.84 m to about 200 m ahead (185 m sideways). A tuft is a few broad blades standing for
  all the clumps of its cell (far off, breadth stands in for number: a blade under a pixel wide only flickers);
  where it stands is a hash of its world cell. Rings cross-fade into each other by height (no line), and ring 1
  shrinks away over its last 50 m into the painted ground.
- **Same stage, same form, same pipeline.** The rings are the near stage's own text with bigger cells, so a tuft
  is gone where fire burnt or wind mowed (Gr), under water and ice, bends in a gale, takes the land's and clouds'
  shadows and the haze, and keeps off village yards and fields. No new render pipeline; two more compute stages.
- **The plants knob never shortens the rings** (the complaint was exactly its low levels): it picks tufts of fewer,
  broader blades. Only the eye's height takes them away (ring 0 from 30 to 70 m up, ring 1 from 70 to 150 m).
- **The painted ground agrees** (painted.js `canopy`): where it is tall grass it takes the blades' light (more sun
  when the sun is low, the glow against the sun, less sky), fading out 300 to 900 m off. The prairie is warmer and
  lighter near by in a low sun: a change of look, done so that the join cannot show.
- **Nothing jumps**: every grass field's middle goes smoothly with the eye; the tiles under it step unseen
  (tools/tests/grass-far-steady.js: no clump or tuft changes by more than 0.29 m of height per metre walked).
- **Cost**: 30,000 to 47,000 triangles more (the picture is about 400,000), 4 to 14 draw calls, and compute about
  three quarters of the near grass's. The picture pass could not be timed on the test GPU: the phone's Quick check
  must say ('pass: picture'; the Costs benchmark's 'flowers and grass squares').
- Rules for whoever changes it: a ring's cell must divide 384 m; its radius must stay half a tile under its square's
  half width (the middle floats within the middle tile); thinning by leaving instances out saves nothing (they are
  still handed to the GPU): give up blades instead; the Sim uniforms now end with `flora4` (storm.test.mjs).

## The Gather, the strongest pull in the game (2026-12-06, owner: "work on the gather it should gather more things it doesn't feel powerful enough it should pull down and gather clouds as well and a bunch more for everything else")
Details, tables and what the cloud code is handed: `notes/gather.md`; pictures in `notes/gather/`. The clouds are the
coordinator's part and are not in this.
- **What was weak** (measured first, `tools/tests/gather.js`): not the sand (a 50 m gather already heaped an 11 m
  dune in 9 s) but everything else. It reached 65 m and no further however long it was held; the air stood still, so
  nothing in the air came with it; water only mounded; flowers kept their roots; trees and houses stood.
- **It builds for as long as it is held.** After the couple of seconds every power takes to come to its strength,
  `powers.might` (0..1) grows for 7 s more: 2.2 times the pull (75 m/s2), twice the reach (50 m on the slider: 65 m,
  then 130 m). The mark on the ground grows with the reach, the meter counts on to 220 %, the hint says "Great
  gather", the hum deepens, the ground trembles. The brush carries `might` as its last number, and
  `gatherReach` is one rule in `powers.js` and in the shader.
- **What it takes now**, all through stages that already ran (no stage added, none widened): an inward, turning wind
  (`gravAir`; 12 m/s at the most) that raises and carries dust, snow, leaves and embers and bends fire in; a middle
  that bears up what is in its air and draws water up into it (`gatherCore`); flowers and grass laid flat and, past
  45 m/s2, torn out; trees worked loose and, past 55 m/s2, felled; houses dragged apart; people and animals dragged
  and fleeing from as far as it reaches; the Sword's cut pieces dragged (`Powers.pullAt`); mist and bolts from the
  whole reach. Let go: what hung falls, the heap slumps, a ring of force runs out.
- **The black hole is the far end of it**: 140 m of reach (was 46) and 150 m/s2 at its heart, more than the hardest
  gather at every distance; the pit it leaves is the size it was.
- **Guards kept** (NOTES "Glitch mountains"): no weightless middle (that built a spire once); the pull on sand is at
  the old bounds, more comes because it comes from further; in the dry desert a great gather moved 35 000 m3 into
  50 m and the window's sand was the same to the cubic metre before and after, no towers, the steepest step 1.9 m
  after against 1.7 before. Near water the heap is wet and stands steeper (the lab's sea, 4.1 m a cell): wet sand
  does; noted, not changed.
- **Lessons**: (1) dust. The first version blew 16 m/s and bore dust thickly; the pictures showed a pale square
  sheet laid on the dunes (the particles' birth square, edges and all). A mote lives seconds, so any birth chance
  near a tenth a step fills every place there is: inside a gather's reach a mote of dust is now born at most once in
  some eighty steps, and the wind is 12 m/s. (2) `tools/tests/lab-spikes.js` never handed the black hole to the
  simulation (the game's loop does that, and the test pauses it): it does now. (3) On this rig a step of the real
  places takes two seconds and a run twenty to thirty minutes: tune in the lab (`?place=lab`), prove in the places.
- **Not proven on the phone**: the cost while a great gather is held (see the note's table: on the rig it is in line
  with a lift), how the streams of petals and dust read at the phone's sharpness, the hum on its speaker.

## Clouds: the look after the owner's verdict on build 872 (2026-12-06)

The owner on build 872, for the third time: "The clouds still look horrible make them denser and closer to the ground
... change up the clouds if you have too these clouds are not it rn". Their screenshot: flying some tens of metres
up, the top half of the screen empty blue, a row of speckled heaps on the horizon, crumbs round their outlines, flecks
high up. So this was not a step of the old figures but another sky. Three parts, in the order they were built.

- **The grain (commit 1968825).** Its cause was not too few steps as such. A step through a solid body took ONE
  sample at a random depth and the light stored there; that light falls to nothing within one 48 m cell of the
  surface, so each pixel showed the light of a random depth: sand. Now a step that lands in a solid body looks for
  the body's SKIN (the place where the carved field crosses 0.36: up to three halvings between the last sample
  outside and this one, then a straight line), and lights the body there with the depths interpolated to that place;
  the rest of the ray inside the same body keeps that skin's light. A thin rim is never lit as longer than 90 m
  (`RIM_LEN`), so a lone sample in a wisp is not a bright crumb. The march's picture gets a 3 x 3 soft blur before
  the history takes it (CLOUD_RESOLVE; the picture is laid over the scene with each point's own depth, so a
  mountain's outline stays sharp), and the history is a plain running mean. The altocumulus flecks are gone and the
  cirrus is soft streaks. Smooth at the phone's lowest level (`&clouds=3`), still and with the camera turning
  (the sweep tool's `mNNN` shot).
- **Where the clouds stand (`gpu/cloudseeds.js`).** Nearly every cell of the seeds' grid holds a cloud now (it was
  5 to 76 % of the near sky by the hour in the prairie, 4 % in the desert). What keeps that from being an overcast:
  - *Streets and lanes* (`breaks`, `setSun`): the cloud stands in streets some 2.7 km apart with lanes between
    them, bent by a slow noise, laid along the sun's bearing. In a lane only 40 % of the cells hold a (small) heap
    (12 % since the finish round, which also keeps the lanes open to the sun: see the end of this section).
    Laid out by chance alone, one stretch of sky was half empty and the next shut.
  - *Two levels*: half the heaps stand low, bases 25 to 50 m over their land (`CLOUD_BASE` 40, was 70); the other
    half and the few thin patches of deck ride 80 to 140 m higher. At one height the sky from under it was a flat
    lid, and a flyer 60 m up sat in fog most of the time; now about a quarter of the air at a flyer's height is
    cloud and the rest is clear air under and between bodies.
  - *Each cloud's base follows its own land* (`cloudground.js landAt`: the world's land in blocks, softened;
    `follow` per place in main.js CLOUDS: how far below and above the start's ground a base may go). A quarter of the
    prairie's world lies over 60 m higher than its start, and the snow place's start valley lies 300 m under its
    mean ground: one base for the world put the first in cloud and left the second with clouds 350 m up. Over land
    higher than a base may follow (a mountain) no cloud stands: in the snow place the valleys hold a sea of cloud and
    the peaks stand out of it. The snow place's volume starts 340 m under its mean ground (`under`).
  - Mostly heaps (wide ones that merge: radius 0.34 to 1.24 cells; to 1.5 since the finish round), few decks (`deckShare`): a picture of mostly
    deck was a bright fog from under it, however it was lit; heaps read as bodies.
  - `tools/tests/cloud-sweep.js` takes the seeds' fields from the address and has the shots that judge this: `oNNN`
    (flying in clear air), `iNNN` (inside a cloud), `mNNN` (camera turning), `gNNN` (sun behind).
- **The light (`wgsl/cloudbody.js LIGHT_THIN`, `wgsl/clouds.js shade`).** The stored depths (toward the sun, from
  above) are counted with 0.15 of the extinction the eye sees: light is scattered forward and goes deeper than
  sight. Counted in full, every body was one grey from its skin inward and every underside as dark as the next. Now
  a body shades from its sun side to its far side, a thin patch's underside is light and a thick heap's base dark.
  At the skin the cell's own share of the depth is taken off and the fine lumps of the surface are read once from
  the noise (their hollows deeper in shade). The sun's light that comes DOWN through a cloud goes by how much cloud
  stands above, not by the long slant toward a low sun. Light scattered many times is half white (it was beige in a
  warm sun). Far columns are lit by where one looks (sun behind: lit sides). How deep in cloud the eye is comes from
  the picture's corners (the vertex stage: the body at the eye and on a ring 90 m off), and round an eye in cloud
  the cloud is thinned to a white mist some hundreds of metres deep. The ground's shade: `SHADE_FLOOR` 0.34 of the
  sun's light is left under the thickest cloud, and thin cloud and edges pass more (`exp(-1.4 od)`).
- **The air aim** follows: its picture of a seed has the deck's holes and each seed's own base.
- **Numbers** (rig, the phone's lowest cloud level `&clouds=3`; "covered": the share of the near box's columns, 6 km
  square, that hold cloud; "sun": the mean share of the sun's direct light left at the floor of the clouds' band).
  Prairie, at the sky's clock 0 / 900 / 2700 / 4500 s: covered 68 / 79 / 67 / 84 %, sun 0.17 / 0.03 / 0.09 / 0.03
  (build 872 at clock 0: 23 % and 0.50; by the hour 5 to 76 %). Desert at clock 0: 56 %, sun 0.30 (was 4 %). Snow
  at clock 0: 44 %, sun 0.50, with its cover figure at 0.30 (was 25 %; no cloud stands over its mountains, which
  are a good part of the box); the figure is 0.42 now, by the estimate four to six points more, not measured in the
  game. An estimate from the seeds alone over seven hours of the clock and three cloudinesses of the day (it leaves
  the land out, so it is too high for the snow place): prairie least 53, median 66, most 85 %; snow 57 / 72 / 86;
  desert 40 / 57 / 76; cloud at a flyer's height (50 to 95 m) over a quarter of the land.
- **What is not right yet.** (1) [DONE in the finish round, see the end of this section: 19 to 30 % now.] The sun
  on the land: at the cloudier hours 3 % of the prairie's land has direct sun.
  The sun stands 23 degrees up there, a heap 250 m tall shades 600 m beside it, and the lanes are about one seed
  cell wide, so the heaps at their edges nearly close them. The shade is soft and the land is not grey in the
  pictures, but "moving patches of sun" are few. Wider lanes (`streetN` lower: streets further apart), lower heaps
  (`thick` in main.js CLOUDS) or a higher sun would give more; each costs cover or height, so it is a choice for
  the owner's eye, not a bug to fix blind. (2) A flyer INSIDE a body sees a white mist with the land faint below
  (about a quarter of the air at 40 to 100 m): smooth, but not shapes. (3) The lit faces are white with soft grey
  lumps; at some angles the lumps read as smudges, and a few small dark specks can stand on an outline against the
  sky. The last picture with the camera turning (lowest level, 8 steps) showed a faint stipple on one near body:
  the surface's lumps were then held to the noise's third level (the skin's place shifts a few metres from frame to
  frame, and finer lumps shifted with it); that last change was pictured only with a still camera. (4) Seen from
  far above, the streets are regular. (5) Measured in the game at three hours of the clock in the prairie only.
- **Steps and the opening hour.** `VOL_STEPS` went 18/14/12/10 -> 15/12/10/8 (the skin is found whatever the steps;
  `tools/tests/governor.test.mjs` knows the table). The prairie's sky opens at the sky's clock 1050 (`clock0` in
  main.js CLOUDS): at 0 the start stood under a heap, a grey lid from the ground and mist on the first climb; at 1050
  it stands in a lane with bodies round it and ahead, for some twenty minutes (worked out from the seeds alone and
  then pictured).
- **Cost: DEARER, not brought back to what it was** (looked into again in the finish round, see the end of this
  section: still dearer, and why is not found). Rig (a software GPU shared with another builder's runs: the
  body's stage, which did not change, read 43 to 108 ms a frame in the same hour, so the march and the history are
  given here as a share of the body's stage in the same frames; 8 frames a figure; levels 0..3):
  - before (8094457), two runs: from the ground 0.92/0.94, 0.75/0.85, 0.78/0.81, 0.87/0.71; flying 60 m up
    1.06/1.08, 0.96/0.97, 0.94/0.88, 0.85/0.94;
  - after with the old steps (the sky at clock 0, the start under a heap): ground 1.24, 1.30, 1.07, 0.97; flying
    1.38, 1.10, 1.04, 0.98;
  - after with 15/12/10/8 (the sky at clock 1050, big bodies filling the view): ground 1.54, 1.28, 1.11, 1.13;
    flying 1.33, 1.24, 1.20, 1.16; flying in clear air with the camera turning 1.30, 1.14, 0.98, 1.00.
  In milliseconds at level 3: the march 40 to 53 before, 45 to 69 after; the history 25 to 29 before and after (its
  nine reads cost nothing that shows here). A step through the band is about 3 ms of that, so fewer steps bought
  little: the cost is in every ray that meets cloud (each sample in cloud is shaded, the skin is searched for, the
  far columns are lit), and three times as many rays meet cloud now. So at the same level the clouds' passes cost
  a fifth to a half more on this rig. Not measured on a phone, where reads and arithmetic weigh differently. What
  would bring it down, untried: fewer far steps (`FAR_STEPS`), two halvings for the skin instead of three, a plain
  shade for samples deep inside a body, and letting the lowest level skip the surface's lumps.
- **Checked / not checked.** Checked on the last build: every unit test; the benchmark's rehearsal in the three
  places ("errors: none"); the bare device (errors 0); flying into, inside and above the clouds, the far sky joining
  the near, the shadow on the land (pictures). NOT checked for want of time: the storm (`tools/tests/storm.js`),
  the powers' marks in the game (`cloud-marks-powers.js`; `cloud-react.js` with `powers=cut,heat` was stopped after
  14 minutes without an answer: whether it is only slow on the loaded rig or stuck on this sky is not known), the
  Sword's slit in a picture (its code was not touched; its cloud height is now the base over the land where the
  player stands, `engine.cloudBaseHere`), the water's reflection in a picture. Run these before publishing.

- **Finish round (2026-12-06, on build 881 = 375ac43): the sun on the land, and the cost looked into.**
  - *Sun on the land (`gpu/cloudseeds.js`: `edgeAt`, `laneVar`, `laneOver`, `laneLow`, `slowL` new; `wide`,
    `openShare`, `bend`, `breakAt`, `breakCov` changed).* With 68 to 84 % of the prairie's near sky cloud, 2 to 16 %
    of its land had direct sun. The lanes already lay along the sun's bearing; what shut them: they bent across the
    light (3.5 radians of their phase over 2.7 km), 40 % of their cells held a heap, and the heaps at their edges
    (up to 1.2 cells wide, a cell 672 m) reached across. A lane lets the sun down only as far as nothing stands in
    its light, which is its narrowest place over the kilometre toward the sun, not its mean width. Now: the lanes
    bend gently (`bend` 1.8 over noise cells 5.4 km wide); 12 % of a lane's cells hold a heap (`openShare`); each
    seed knows how far it stands from the nearest lane's edge (`edgeAt`, metres: the field of `breaks()` read as a
    distance), and a heap beside a lane is pushed back across its street, as far as its cell lets it, and then made
    no wider than reaches 130 m into the lane (`laneOver`); heaps within 600 m of a lane are lower, down to 0.3 of
    their height at its edge (`laneLow`: a low heap's shadow is short), so the tall bodies stand in the streets'
    middles and shade their own street; the streets' heaps are wider (`wide` 1.1, 0.1; none wider than the seed map
    can draw whole), which keeps the cover. A second slow noise widens and pinches the lanes (`laneVar` 0.6): pools
    of blue and necks that shut, so the sunlit land is patches some kilometres long, not rulers' lines from horizon
    to horizon. (That also answers "the streets are regular from far above" a little: they still lie 2.7 km apart
    and one way, but their edges swell and close.)
  - *Numbers.* Prairie, the phone's lowest cloud level, the game's own measure over the near box (6 km square), at
    the sky's clock 1050 (the opening hour) / 0 / 4500: covered 69 / 56 / 70 % (the floor asked for is 55), land in
    direct sun (over half the sun's light left) 23 / 30 / 19 %, mean sun 0.24 / 0.30 / 0.20. Before the round, at
    0 / 900 / 2700 / 4500: covered 68 / 79 / 67 / 84 %, in direct sun 16 / 2 / 8 / 2 %. With the lanes a little
    wider (`breakAt` 0.14, `laneOver` 120, measured first): covered 66 / 53 / 66 %, in sun 27 / 34 / 24 %: more
    sun, but the clearest hour under the floor, so the lanes were narrowed to what stands. An estimate from the
    seeds alone (the scratch tool `sun4.mjs`, set against these measures: within 2 points of cover and 5 of sun),
    over eight hours of the clock, three cloudinesses of the day and three boxes: prairie cover least 56, median
    70, most 78 %, in sun least 16, median 22, most 35 %; snow 56 / 71 / 78 % and 21 / 26 / 43 %; desert 48 / 63 /
    74 % and 23 / 30 / 48 %. The estimate leaves the land out (no cloud stands over the snow place's mountains, so
    its true cover is lower and its sun higher), and NEITHER the snow nor the desert was measured in the game this
    round. The prairie still opens at clock 1050 with the start in a lane, bodies round it and ahead (pictured).
  - *Cost: looked into, one cause found, NOT brought back to what it was.* Rig; the march and the history together
    as a share of the cloud body's stage in the same frames (the body's stage did not change; on this shared
    machine a figure moves by a tenth either way from run to run, so only more than that counts); levels 0..3:
    - before the fuller sky (8094457), measured again this round: from the ground 0.94, 0.86, 0.98, 0.80; flying
      60 m up 1.23, 0.95, 1.15, 0.90 (the march alone at level 3: 0.53 and 0.60; the history 0.27 and 0.30);
    - build 881 at level 3 (four figures, ground and flying): 1.06 to 1.18 (the march 0.72 to 0.79, the history
      0.31 to 0.41);
    - after this round: from the ground 1.20, 1.01, 1.11, 1.14; flying 80 m up with the camera turning 1.31, 1.10,
      1.37, 1.06 (the march alone at level 3: 0.75 and 0.75; the history 0.38 and 0.32). Nine more figures at
      level 3 at three hours of the clock, before the last change: 1.09 to 1.30.
    So at the phone's level the two stages still cost about a quarter to a third more than before the fuller sky,
    and this round changed that by nothing the measure can show. In milliseconds at level 3 (the rig's load moved
    the body's stage between 45 and 96 ms meanwhile): before, the march 48 to 50 and the history 24 to 26 with the
    body at 81 to 96; after, the march 35 to 80 and the history 16 to 34 with the body at 45 to 94.
    What was tried and what each bought:
    - *A switch* in the frame's uniforms turned parts of the march off one at a time at level 3 (taken out again):
      the skin's search, the surface lumps' read, the far steps, the rims' noise read, the cirrus, the murk. Each
      moved the march by 0.00 to 0.05 of the body's stage, inside the measure's noise; all six together took it
      from 0.76 to 0.66, and the old march is 0.53 with two steps more. So the extra cost is not in what the fuller
      sky added to a step.
    - *The band's floor* (the one cause found). It is the lowest base in the near box less 40 m, and since each
      base follows its own land that is 45 m UNDER an eye on the prairie's start (the band 1 to 1212 m, the eye at
      47; before, 53 to 1214 with the eye under it). So every ray starts inside the band, and the rays going down,
      half the picture from the ground, took all N steps in clear air and under the land, where they took none
      before. Now a stretch gets a step for every 60 m of it and three more, and a ray going down from under the
      base over the eye's own land gets a third of N, at least 4 (`F.sky[3].z` carries that base; the 4 are what
      the murk's steps gave the ground's steam before). From the ground the march went from 1.30 and 1.03 of the
      body's stage to 0.93 and 0.69 at levels 0 and 1 (15 and 12 steps); at levels 2 and 3 (10 and 8 steps) from
      0.82 and 0.72..0.96 to 0.79 and 0.75: nothing sure. Flying, nothing changes (the eye is over its base).
    - *Far steps* 8/6/5/4 -> 6/5/4/3, and the surface lumps' noise read ONCE a ray after its steps (a factor on the
      light the skin gave the ray: `skinP`, `skinF`, `skinAcc`) instead of inside the step: neither showed in the
      measure; both kept (less work on any GPU, and the pictures the same).
    - *Two halvings* for the skin instead of three: nothing measurable, and the lumps crawled more on a near body
      while the camera turned: three again. The lumps' factor is 0.84 to 1.20 (a wider one speckled a near body in
      a moving picture).
    - *The history's depth blur* from nine plain reads instead of four smooth ones: dearer (the history 0.39 of the
      body's stage against 0.34): taken back.
    Not tried: stopping a ray at the land (the march does not know the scene's depth: every land pixel's ray is
    marched to the band's end; reading the depth would need one more texture in the march and the scene drawn
    first); a plainer shade for the far columns; and a phone, where a branch not taken costs nothing: whether the
    rig's software GPU skips them is not known, and if it does not, only the count of steps matters there.
  - *Checked / not checked in the finish round.* Checked on the last state: every unit test; the benchmark's
    rehearsal in the three places ("errors: none"); the bare device (errors 0); pictures in the prairie at the
    lowest level: from the ground and from 150 m up at three hours of the clock, flying 80 m up in clear air with
    the camera turning against a near body (smooth: a faint fine texture on the body's shaded side, no sand; with a
    wider lumps' factor and two halvings it was speckled), inside a cloud (white mist, the land faint below, as
    before). Still seen: small dark specks on some outlines against the sky; a row of small teeth where a tall
    near body met the picture's top edge in one view from 150 m; the streets are still rows from far above. NOT
    checked: the snow and the desert, in pictures or by measure; the storm and the powers' marks (they ran to their
    ends on build 881, not since); the water's reflection; a phone. The commits: the march (bd4cef3), the seeds
    (5280dba), these records.

## The Sword's cuts: a blade's cut, and the cut place reacts (2026-12-06, owner: "the sword cuts are a square make it realistic to a cut and also make the area being cut react better to the environment look wise and physics wise")
The record, the costs and what is left: `notes/sword-cut.md`; pictures in `notes/sword-cut/`; the test that takes
them, `tools/tests/sword-cut-look.js` (a real cast through the touch pad, pictured from the ground and from 30 m up).
- **What was square**: the Heaven Splitter (the one ability left that cuts the ground) drew a box, 15 m wide, 60 m
  deep, with upright walls, a flat floor and a blunt wall across each end; and the marks beside it were bands with a
  hard edge on the 3 m grid, which the picture reads smoothly: toothed grey patches along every cut at an angle.
- **The shape**: one sum, `taperAt`, in `game/sword.js`, the carve and the faces (`gpu/wgsl/cuts.js`). In plan a lens:
  full width along the middle, a point at each closed end (joined and open ends keep their width). In section a V:
  each face leans from its rim to a bottom line under the middle, which rises to the surface at the points; no end
  walls, no floor (the third quad is the surface of what stands in the V). The ground is carved only where the lens is
  13 m wide; a body slides to the bottom line and walks out at a point. The verge (grass laid, taken, mown, nothing
  to burn) is written as slopes of the distance, so it runs clean across the grid.
- **The place answers**, through what already ran (no stage added): the blade's wake (`Sword._wake`, a travelling
  gust of the Wind's kind along the cut: grass bows, petals, sand and snow fly, fire and mist lean); loose ground is
  cut at the strike and its lips bevelled a second later (the release was 3 s and 20 s; it is 1 s), so a dune's
  shoulders run in while one looks; water closes over the thin ends in 1 to 1.5 s; a fresh cut glows for 1.5 s.
- **Lessons**: (1) faces that fade where the ground is loose leave the carved cells to show, and a carved cell is a
  3 m square: in the dunes the old release (and my first version of a quicker one) ended as a toothed pit and a flat
  slab. Faces now stand in any ground and follow the lips down. (2) A depth-only lid closes its pixels to the sky as
  well as to the land: wherever a line of sight leaves the opening again (the brow of a hill) something must be drawn
  there, or it is black; it was so before this work too. (3) Read a floor from the nearest cell under the middle line,
  never smoothly: beside a carved cell stand whole ones 60 m higher. And where the cut has only just grown wide
  enough to carve, that cell may still be whole: test that it is cut before drawing what stands in it. (4) A wake's
  dust is the particles' birth square again (see the Gather): a gust of the Wind's kind bears dust at a chance of one
  in two a step (its brush's last value, 1), and under a wake that was one flat pale sheet over the dunes, wider
  than the cut and hiding it from the ground. The wake's gust is 25 m wide (42 at first) and passes 0.12: as much
  wind, an eighth of the dust. (Taking its fan of force out changed nothing: look at which brush bears the dust
  before blaming one.) A pale patch is still there over deep sand, from the sand a 40 m/s wind lifts by itself.
- **Not done**: see the end of `notes/sword-cut.md` (the wake's pale patch over deep sand, the weakest part; a
  dune's crest showing through a cut in its first second; the Iaido Dash leaves no mark on the ground; cut trees,
  houses and people's pieces are not changed and their look is not checked; the phone).

## The city, step 1: it stands (2026-12-06, owner: "add a city with a lot more people in it deeper in the map make sure you plan out the city and the interactive nature of it make it seem alive")
The plan (four steps) is `notes/city-plan.md`; the record of what stands, with the numbers and what differed from the
plan, is `notes/city.md`; pictures in `notes/city/`. This is step 1 only: the town stands and its streets are full of
walking people. Steps 2 (it lives), 3 (it answers the powers as a town) and 4 (its own buildings) are to do.
- **Where and what**: a river market town on the prairie, 4.1 km south of the start where the start's creek meets
  the river, below the bluffs (it cannot be seen from the start). 126 building pieces in today's village shapes (a
  row of shops is one stretched timber house) along a High Street and a Cross Street that cross on a market square,
  back lanes with 45 homes and their gardens, a quay, stores, a mill, a smithy, a windmill's tower, about 40 fields,
  a common with a flock, and a 3.5 km road from the home village. No new shader, pipeline, texture or binding.
  `?place=prairie&at=city` opens the game on the bluff above it, `&at=square` on its square; play in the prairie
  says once where it is.
- **Each quarter is a village to the code** (seven of them, in the folk's list of villages with `quarter` set and
  their layout given, `src/game/city.js` `planCity`): so they wake, sleep, are drawn from afar, burn, break, flood
  and keep their damage exactly as villages do, and the Sword cuts their houses. The site is `CITY` and `cityAt` in
  `prairie-world.js`; `prairie.js` clears the built ground and the belt of fields in both the fine window and the
  coarse world. No height is changed, and the home map is byte for byte what it was.
- **The people**: up to about 200. One record each (a creature of the folk's), stepped one of two ways: within 70 m
  of the player a full villager (64 at most), further off one of the streets' crowd, which only walks the net of
  streets (`CityLife.walk`: a few sums). A crowd walker reads the simulation's answer at its own spot, which is asked
  for every creature anyway: burnt, flooded, blown, pulled, struck or frozen it becomes a villager on the spot. In
  the real game a fire on a row of shops 120 m up the High Street set the row alight and turned the 5 crowd walkers
  by it into 8 alarmed villagers (`tools/tests/city-powers.js`).
- **The valve** is the crowd's size: the folk's step is timed, and over 1.6 ms it steps down (crowd 136, 86, 56, 16;
  then poses a frame 48, 32, 24; then the awake 64, 48, 32), under 0.9 ms back up; the governor's far knob takes it
  down one and two rungs as well. Its streets fill within 1000 m of the square and empty beyond 1350 m; its
  quarters sleep beyond 1500 m as villages do. Further off it costs a frame what any sleeping village does: its
  houses in the far stand-in, its smoke, nothing stepped.
- **Drawing**: city people beyond 45 m are a coarse figure (about 200 triangles for 720), one more draw call while
  any are in view; with more people in view than the cap, those beyond 25 m are posed in turns.
- **Pools**: houses 96 to 160; the simulation's probe 384 to 448 points (`FOLK_POINTS` in `wgsl/sim.js`: it had
  held 384 for 416 slots, so the last 32 shots were never answered).
- **Lessons**: (1) a town cannot stand on grass the way a village does: the grass stage reads only the 64 ground
  rows nearest the eye, so under a town the grass has to be gone from the map. (2) A house's timber is fuel in the
  soil in a square about it, and the ground draws fuel as green turf: a village's yard hides it, a town's rows had
  a green skirt until the built ground's "how green" paint was set to nought. (3) A round keep-out for a 22 m row
  closes half the street: long houses keep people out by their rectangle. (4) Bare ground laid as one oval read
  from the air as a grey disc with a town drawn on it: the built ground is blocks along the streets and the fields
  come up into the angles. (5) A village's rule for smoke (most houses) made a town a fog bank: one house in four.
  (6) `_villages` moves or drops a village that is not on flat dry ground when it first wakes: quarters are
  `firm`. (7) One quarter is woken a frame, not seven at once. (8) The clouds' base is now about 70 m over the
  land: from 150 m up over the high prairie the eye is in them, and the town is found from under them.
- **Numbers** (the rig; see `notes/city.md`): on the square a frame is 55 draw calls and 464 k triangles with 95
  people in view (21 fine, 74 coarse; 45 posed that frame); in the High Street 47 and 425 k with 136 in view; the
  open prairie is 52 and 600 k (no grass stands in a street). The folk's step in node: the city awake 0.31 ms, a
  calm village 0.06 ms, a village under the powers 0.26 ms. In the game on the square the folk's step, their rows
  and the drawing's preparing came to 2.5 ms on the shared rig, a village's to 3.1 ms at a busier moment: of one
  size. No pipeline, shader module or layout is made after loading with the city in view
  (`tools/tests/city-no-compile.js`); `?bare` at the city: 0 errors; the home map's hash is unchanged.
- **Not proven on the phone**: all of it. Above all the page's time with the streets full (the valve is there for
  it, and has only run in the node test), the hitch as the quarters wake on the way in, and whether the coarse
  figures at 45 m read as people at the phone's sharpness.

## Clouds: small, separate, dense, 60 to 80 m up, slow (2026-12-06, the owner on build 885: "The clouds are too large and massive now just make them fly 80 meters to 60 meters off the ground make them slow down and make them denser")
The record with the table of every figure, the pictures and what is left: `notes/clouds-small.md`, `notes/clouds-small/`.
This is step A of three (B: the clouds as bodies the powers push, the Gather's thunderhead; C: one thing of its own
for every other power): the look only.
- **What was wrong.** The owner's screenshot (the desert, flying low): the whole sky one flat beige-grey sheet. The
  play camera shows only the lowest 18 degrees of the sky, so what is seen is the clouds 200 m to 3 km off, from the
  side; bodies kilometres wide and hundreds of metres tall on two levels hid every gap behind them. Reproduced on
  build 885 before anything was changed (`notes/clouds-small/desert-fly-before-after.jpg`).
- **What it is now.** One level of small clouds: 9216 seeds in cells of 224 m (were 1024 in cells of 672 m), about
  seven cells in ten holding a cloud in every place, of two sorts mixed (puffs 160 to 200 m across on the map, heaps 220 to 340 m,
  the solid body the middle two thirds), 60 to 130 m thick, each anywhere in its cell so that they stand in loose
  twos and threes with blue between. Bases 60 to 80 m over each cloud's own land in every place (the layer's base
  70 m; the places' own offsets, the desert's +10 m and the snow's -8 m, are gone). Denser and firmer: extinction
  0.16 a metre (0.10), base and top fading over 20 and 30 m (34 and 50), the veil outside the skin cut (density from
  a fill of 0.22, was 0.12), the lumps' reach 80 m (260 m joined small clouds into banks), and light from above
  falling off faster inside a body so that a cloud 100 m thick has a grey base (`up` in shadeR: exp(-1.2 depth), was
  0.35). Slower: the drift is three tenths of what it was (`CLOUD_DRIFT`): in the desert's wind of 6.7 m/s the
  clouds went 12.2 m/s and go 3.7.
- **Figures** (one run each on the shared rig at `&clouds=3`): the desert's near sky 48.4 % covered on build 885,
  33.1 % now (prairie 41.3 %, snow 20.7 %: no cloud stands over its mountains); the mean sun on the desert's
  ground 0.46 and 0.44. Cost, the desert, march / seed map / body / history in ms on the software GPU: the play
  camera 45.5 / 6.0 / 80.7 / 26.6 on build 885 and 48.0 / 5.3 / 84.1 / 32.6 now; flying at 60 m 68.6 / 8.2 / 118.7 /
  40.2 and 34.5 / 3.1 / 44.0 / 14.9 (inside build 885's lid a flyer's rays marched cloud all the way). Nothing was
  added to a frame. Every unit test passes; the bare device reports 0 errors. `storm.js` and the benchmark's
  rehearsals were not run by this step's builder (the coordinator runs them on the merged build).
- **What it is not.** Each cloud stands 60 to 80 m over ITS OWN land, so from a high standpoint (the plateau the
  desert opens on) the clouds over the lower ground ahead are at eye level and stand behind one another as a bank
  with blue above; a flyer at 60 to 100 m is among them and sees them edge on. From flat ground (the prairie) they
  are overhead and apart.
- **Kept**: the seed map's column formula (the air aim's mirror reads the grid's size from `cloudseeds.js`; its test
  now places its seeds by cell size, not by 672 m), `LIGHT_THIN`, the skin search, the blur and the running mean,
  the steps per level. The work a step is the same: 128 seeds a step (a round of all of them takes 72 steps, was 8),
  9 cells a texel of the seed map.
- **Lessons.** (1) Cover is not the figure that decides: at 22 % near-sky cover the desert read "an empty sky and a
  row of heaps on the horizon" from every low view, at 30 % it is a sky of clouds; the horizon is a band either
  way, because bases at 70 m put every cloud beyond a kilometre within three degrees of it; and the share of cells
  that hold a cloud must not follow the place's cover far (at nine cells in ten the prairie's clouds joined into
  masses again). (2) A cloud under
  about 150 m across is a faint blot at this volume's 48 m cells and the seed map's 84 m texels: "small" stops
  there. (3) On this rig one picture run of five views takes 3 to 16 minutes by what else runs: a background
  command that waits on another run must be given a time limit long enough for both, or it is stopped mid-run.

## The Gather no longer pulls the clouds all over the sky (2026-12-06, the owner: "the clouds get pulled all over the sky by the gravity one rn fix that")
Record: `notes/clouds-small.md`, "Step A2"; test `tools/tests/cloud-gather.js`.
- **What it was.** Not a wind: the engine's MARK for a gather (`engine._cloudEdits`, "a gather lifts the air too")
  stamped cloud gathered over 350 + 9 r metres round the point (up to 800 m) at up to a fifth a second, and a full
  mark is cloud from the base to 840 m over it that stands five minutes. Under small clouds that is a wall of
  towers 1.5 km wide over the player a second after the Gather is pressed. The black hole wound every cloud within
  2400 m round it (cells carried at 26 m/s smear) and emptied the sky within 1600 m for five minutes.
- **What it is now** (the same marks, no new mechanism). The cloud within the Gather's reach on the clouds (300 to
  800 m, by its area and might) goes from where it stands and ONE clump stands over the point, some 350 m across
  and 500 m tall; beyond the reach nothing is touched; the clump follows the point; let go, it stays 8 s and the
  place then heals: half way back to the ordinary clouds half a minute after, all but gone after a minute and a
  half. The black hole's reach on the clouds is 900 m (the winding and the mark alike) and its sky heals the same
  way. The Mist aimed at the sky keeps the wide mark (it breeds cloud): `world.skyMist`, one line in `main.js`.
- **Not done here**: the clouds within the reach thin away where they stand, they do not travel to the point (that
  needs the bodies of step B); a Lift's, a Crush's and a Slam's marks are as wide as they were.
- **Lesson for tests of the marks.** The engine counts a thirtieth of a second for the marks per DRAWN frame
  (`world.dt`), and a test that draws one frame in six steps stamps and heals at a sixth of the game's pace:
  `cloud-gather.js` makes each drawn frame count for the steps since the last.

## The owner's batch after build 933 (2026-12-07)

The owner, on build 933: the storm's cloud "blotchy and the top of them are weak not enough high storm cloud", and a
batch: the body pushing people and animals by speed, those close enough carried through the Bend, time "more over
powered" (held on ever faster, the future and the past shown and kept where the circle was, the future "more doom and
bombs less tech"), Iaido to 500 m, natural branching lightning, ball lightning, a giant strike under 5 m, a dense
volley at 100 m, snow easier to see and a gradual freeze, the glass of heated sand its own colour, and "3 performance
and quality upgrades".

Where each is written up:
- the storm's cumulonimbus: `notes/storm-cloud.md`;
- lightning and time: `notes/lightning-time-more.md`;
- the Bend carrying people and animals, the body's push, Iaido, snow, the freeze and the glass: the comments by
  `BEND` (powers.js), `TOUCH` (folk.js), `IAIDO_REACH` (sword.js), `FREEZE_SPREAD` (powers.js) and `GLASS_GRIT`
  (wgsl/sim.js), and their tests;
- the three upgrades (built on their own branches, reviewed, merged): `notes/particles-look.md` (each particle's look
  worked out once, not at every corner; soft rims on leaves and petals), `notes/lean-passes.md` (the clouds' marks
  painted half as often for the same effect; the sharpen worked on brightness alone), `notes/picture-clean.md` (dither
  against banding; smooth cloud shadows; clouds kept sharp while turning).

## The owner's batch after build 946 (2026-12-07)

The owner, on build 946, with two pictures from the phone: "The clouds still look patchy and aren't reacting as well
as I like to the powers while also reacting where they only need to be", and Time "just speeding it up ... get rid of
the future and past look ... just make it speed or reverse things".
- Time: speed and reverse alone (no future or past look, no bombs, nothing kept); a rewind held on goes back faster
  and faster too (to x16). `notes/lightning-time-more.md`, `RUSH` in powers.js.
- The clouds react only over the power's own circle and a margin, and harder there; heat boils a cloud up, flying
  through one shoves or splits it; and three causes of the patchy edges are taken out (time ran the cloud volume up to
  x512; the crisp outline curve punched holes in unsettled cloud; the wide reaches). The Costs run now checks the
  clouds' history on the phone itself. `notes/clouds-local.md`.
- Then: "make the regular chain lightning the old lightning it was before but the volley into the new one and make the
  big strike into the old one as well but make it more powerful like 3x". Build 950: a tap, the Chain and the storms
  strike in the old look again (a jagged line, at once, no leader, no branches); the volley alone keeps the new one
  (leaders that fork, branches onto the tallest things); the giant bolt is in the old look at about three times its
  power (heat, blast 144 m out, shaking 420 m round, a 12 s roll). `notes/lightning-time-more.md`, "Two looks".

## The sound stopped the game (2026-12-08, the owner on build 950, S23: "Failed to execute 'setTargetAtTime' on 'AudioParam': The provided float value is non-finite")
- The crash: the sound's rain voice (`Sound._g('rain', ...)`) was handed "not a number" from the rain near the player
  (the probe's `pr[52]`: the sky map K's rain plus the whole-map rain), and the browser's audio throws on one; the
  throw was uncaught and stopped the game. Where the not-a-number came from is not known (no repro on the rig); the
  sky map is fed by the air box, which feeds on itself, so one bad cell would have stayed there for good.
- Fixed at every layer: `sound.js` skips a value that is not a number (every gain and pitch, thunder, footsteps, the
  Sword, the whoosh); `main.js` catches any error from the sound (written to the console once; the frame goes on);
  the air box, the sky map K and the ground's wetness keep no not-a-number (`finiteOr`, in `wgsl/sim.js`); the probe's
  sums for the sound are guarded; `sim.js` leaves a storm slot off whose place, size or rain is not a number (one such
  uniform made every cell of the sky not a number, through `areaOf`) and the sky's rain call likewise.
- `tools/tests/sound.test.mjs`: a stand-in for the browser's audio that throws as it does; build 950's sound.js
  fails it (the owner's exact error), this passes.
  (2026-12-13: all 27 `*.test.mjs` run in this container: `sound.test.mjs` fails here, on `colab-worlds` too
  (`ctx.createConvolver is not a function`: the stand-in has no convolver, which the sound has since used), and
  `powers2.test.mjs` fails about one run in 40 on "then slid, the whirl walks off as a tornado and takes its fire
  along" (`powers.js` draws on `Math.random`; neither file was changed by the cloud work). Neither is among the 9
  suites a deploy needs.)
- The banner "This phone refused some Sword graphics: lines faces: L0- L1+ | lids: L0- L1+" on the S23: the phone
  refuses the first form of the Sword's cut lines and builds the second (`cuts.js`, the chain of plainer forms), which
  draws the same lines. A form that builds is no longer shown to the player (`engine.gpuQuiet`, the console only); a
  part left out still is.

## Round 1 of 5: clouds steady and natural, storms dark and raining (2026-12-08, the owner on build 950; build 952)
The owner's whole message is quoted in notes/clouds-natural.md; three teams worked it, each wrote its own note:
- notes/clouds-steady.md: the clouds changed shape as he flew round them because his own body's push (F_BODY, build
  949) took every cloud within 30 m and half its radius of his track at any height, shoved it at 0.6 x his speed with
  no limit, split it and shed puffs, and set the whole 6 km box relaxing to its seeds for the flight plus 3 s. Now only
  a cloud he is really in, gently (capped at 40 m/s), once split at most, no puffs, gliding home over 15 s; the fast
  follow only round the clouds that move (CP.qk, two circles). The carve no longer depends on the march's step length
  (one cloud was carved 0.43 deep at one heading and 0.15 at another), and thin cloud is no longer holed (CARVE_CAP).
- notes/clouds-natural.md: bases 100 m over the land counted half way to its crests, and no cloud under 80 m over the
  ground right under it unless a power pulls it down (530 of 1117 cloudy columns were under 80 m, the lowest 12 m;
  now none, the lowest 86 m); heat boils a heap up and out on its own base (was a spire lifted 110 m); whole-map rain
  soaks the seeds into heavier, taller heaps and no longer fills the box with one slab up to 1.4 km (CLOUD_BODY took
  ALL the box's cloud above the base since it was written: the square slab); storms dark slate with sunlit flanks,
  and a grey-teal green deep in a big storm the rain has fed (engine fx.green, R.look).
- notes/storms-rain-gather.md: storms and rain clouds (clouds the Water soaked) rain out of their bases and strike out
  of the cloud, with flashes inside it between strikes; the Gather makes a dark raining, striking storm first and only
  holding on makes the ball (brew 5 s, squeeze after); its pull reaches the ring plus at most 200 m; the Water draws
  clouds together only where it falls; far land under whole-map rain darkens naturally instead of turning to a mirror
  with stripes (painted.js farK); far bolts keep a pixel floor so they show from afar.
- Reviews fixed: the floor came down round any cloud a power touched (now only one pulled down); a rewound cloud's
  home did not follow fast; the new timers ran away under rewound time; a null cloud base read as 0 (flashes on the
  ground); flashes outside the storm; plants shoved by flashes; the giant bolt's far core drawn as glow.
- Left for later rounds (SCRATCH r2/round1.md lists them): close-up shapes still rather flat-sided; dark specks at
  some edges; the Gather's young thunderhead drawn pale at clouds=3; the rain call's own cloud from 350 m (sim.js) can
  float over a young thunderhead; a little box cloud under 80 m after whole-map rain; the older body relaxations under
  a wide rewind; flashes make no rumble.

## Round 2 of 5: storms dark overhead, and the elements on the land and on each other (2026-12-09, build 1016)
Run while the owner slept (they asked for round 2 straight after round 1). Two teams, each wrote its own note:
- notes/clouds-close.md (team A, the clouds): no more square blocks or white-out when a bolt lights a cloud (the
  history takes the new march outright where a flash has made the light jump; the bolt's light dies away smoothly, 4x
  falling to a third at 160 m, not a six-step strobe); heavy cloud (storms, soaked and charged clouds, the Gather's
  thunderhead) read as its own column in the march, gated by RU.hv so fair weather pays nothing; the rain call's
  white spire capped (cloudbody.js lumpAt: a box cloud no more than 15 m over a heap); under a storm the land in its
  shadow and a grey-blue gloom (STORM_FLOOR, engine _stormGloom into u[47], painted.js, common.js airBetween);
  far outlines capped at 0.16.
- notes/elements.md (team B, Wind, Fire, Water, Ice, Storm, Mist): the spring rule in the ground step kept every map
  from going below 0 degrees (now only inside a spring's own ring): snow blows, the Ice's cold lasts, boughs carry
  snow; the Tornado hangs from the cloud base under cloud and takes the ground's colour; Fire orange-red with grey-white
  smoke, runs downwind (x6) and up slopes; steam off the Fire held on water rises as a plume; a bolt into water hurts
  swimmers within 25 m and waders within 12 m (folk.js WET_BOLT); Mist checks a fire; wind blows powder off snow.
- Integration (the coordinator, after the merge): steam banks drawn white-grey, not in the place's dust colour (the
  fog banks' floor carries a STEAM_TAG, common.js fogBanks); blown sand and dust in a cloud's shadow or a storm's gloom
  no longer lit by full sun (wgsl/particles.js PARTICLE_LOOK, one shadow read per lit particle).
- Checked on the merged build: all unit tests; bare device errors 0; bench-dry check no errors; steam on the oasis
  pond white and rising, the bolt into it marked wet; under a storm rain, bolts, gloom.
  (Rig note: rv.js's `stand` sometimes leaves the player where they were; the aim is then clamped to the reach and a bolt
  meant for the pond lands 360 m off. A rig flake, not the game: check the camera's place in the strike before
  blaming a build.)
- Left for round 3 on (SCRATCH r2/final.json): the Gather's storm white at 3 s and light grey from 800 m; the heavy
  belly's edge shows the march's pixel steps (a jagged edge where a low white cloud stands before a dark storm);
  close-up shapes unchanged; the rain call's cloud over open sky can still spire.

## Round 3 of 5: smooth clouds while turning, the Gravity power, Bloom's abilities, Time, the Bend, the Sword (2026-12-09, build 1043)
The owner on build 1016 (SCRATCH r3/owner/owner-1016.md: four recordings and the Costs report): "the clouds are still
patchy abd static like and glitches make them smoother and better looking". The recordings showed it only while the
view turns or flies (the rig and the Costs check look at a still view): a dot pattern over lit faces, square blocks at
rims, flat cut walls, a straight-sided hole in a storm deck. Two teams, each wrote its own note:
- notes/gravity-r3.md (team A, clouds and Gravity): the history no longer throws its averaging away while the view
  moves (CLOUD_RESOLVE's motion share 0.004 a pixel, 0.08 at most; was 0.02, 0.4); a rim's fringe lit by the skin's
  own rule (the dots); cloudCrisp off while the view moves (the view's motion in F.lod.w, u[67]: keep that lane free);
  heaps and decks come down to nothing at their rim (no cut walls, no star holes); the Gather's storm dark from 3 s at
  400 m and the ball at about 12 s of holding (HEAD brew 8 s, squeeze 4 s); the Gather holds a round ball of dust, not
  a box; the black hole swallows loose sand; the Throw lands as a blow; the held ball of water hangs 3 s when another
  power is chosen, Ice freezes it, Fire boils it, Wind pushes it. Rig: snow, under a heap, turning: dots 1.4% to 0.7%,
  grain 2.78 to 2.07. A smooth history box was tried (?cl_vbox=1) and left off: it made still heaps grainier.
- notes/bloom-time-space-sword.md (team B): Bloom's three pad abilities: Overgrowth (hold, then slide: a front of tall
  dark grass up to +2.6 m that runs 7 s), Revive (double tap: the knocked out, the black hole's lost, cut people, burnt
  houses, felled trees), Giant trees (smallest size, held on trees: toward 3 times their size); plain Bloom spreads over
  seconds. Time: a rewound fire stays out; a hard rewind revives; people run at the land's pace. The Bend moves bodies
  whole (toClipWhole). The Sword: Side Slash (the third button, a 200-degree fan, reach to 150 m); wide cuts fill with
  water within 20 m of their lips; no black V by a pond; deep cuts darker.
- Integration (the coordinator): fast forward's number climbs to x512 again (team B had capped it at x24; the owner
  asked that holding forward "keeps speeding up"; the world itself runs at most x12 on the land and x24 in the sky).
- Checked on the merged build: all unit tests; bare device errors 0; bench-dry errors none, no hitches; the clouds
  turning under a heap and from 250 m, build 1016 against this one.
- Left (r3/final.json): the +3 ms from 300 m not taken back (the larger cloud share and the band's top over a 300 m
  flyer); small square steps on dark rims against the sky while turning, and where a growing storm's dark meets lit
  cloud (fewer than at 1016); the Gather's storm pale from 800 m (haze); a tower crown's still grain; gravity fields
  leave no mark; the rain call's spire; close-up shapes; a cut run head-on into a pond still black on its land side; a
  circle seam where the canes end seen from the air; cut halves still sheared in a fold; giant trees not in the far
  groves.

## Fix after round 3: the giant trees kept growing (2026-12-09)
The owner on build 1043: "the tree keeps on growing fix that". Held still, Giant trees stop at 3x and stay there (rig:
held 24 s, let go 16 s, held again: 2.99x at most throughout). The cause was the window's moves: movePlants carries
the plants' sizes as they stand into the new places, _shadow took them for the map's own, and the giants' sizes,
written afresh after a move, were 3x that: on build 1043 a palm went 3x, 9x, 27x, 81x, 242x, 726x, 2179x over six
moves (SCRATCH r3/fix-tree/m.log; its picture is a brown wall). Now gpu/plants.js keeps the map's size of each tree
standing at other than it (grown giant, or growing back: _keep, by its place in the world) and puts it back after a
move; a cut giant's stump keeps the map's size too (_stumpSize0), so one grown back is not grown 3x again. Rig on the
fix: 2.99x at most after all six moves (SCRATCH r3/fix-tree/g3.js, f.log).

## The game as a Claude artifact (2026-12-09, build 1047)
The owner: "Turn this into an app now with the new claude feature". The game is published as a private Claude artifact,
https://claude.ai/artifact/QTpxpdoUxsY5BbyiU3JmKe ("Biomes Physics Sandbox"), beside the web site (which stays as it
is). `node tools/build.mjs && node tools/artifact.mjs OUT` makes its files (OUT/files.json lists the bundle and the
map builder's worker to publish beside OUT/index.html); to update it, publish OUT/index.html again to that URL with
those files. The page drops what only a web site uses (the manifest, the newer-build reload, the probe's link); the
governor no longer throws where a sandbox refuses localStorage. Checked in the artifact viewer: the start screen and
its seven places with no errors; the 3D world itself could not be checked there (no graphics chip in that browser; the
game's own "graphics chip was not offered" message showed). The viewer refuses the screen wake lock (logged, harmless).

## Smoother powers: the feel pass (2026-12-10, build 1049)
The owner: "make the physics of the game better for everything especially the main elements ... make sure every power
runs smoother and looks better and the physics side especially". This pass is the part that runs in the game's own
code (no shader changed, so nothing new for the phone's graphics chip to compile and no frame cost):
- The view's shake is a rumble (camera.js QUAKE): a level that rises to what the game asks and dies away at 3.2 a
  second, turning the view by a smooth 4-18 Hz noise. Before it was a new random turn each frame, and a slam, a giant
  bolt or a thrown gather landing shook for one frame only.
- The held Fire and Water lay strokes (powers.js FOLLOW, _stroke): each frame's brush runs from where the aim was a
  frame ago to where it is, each spot taking its share, so a flame or a pour swept across the land burns or wets a lane
  instead of a string of round marks, with the same heat and water in all. A jump of more than 60 m is not a stroke.
  (An easing of the aim and of the thumb's way was tried first and taken out: the tests hold that the power is where it
  is aimed and that a flick goes the way it was flicked.)
- What the thumb steers once it has left the hand eases to the speed asked (STEER): the walking Tornado (0.12 s), the
  Throw (0.15 s, its wind turning with it) and the Overgrowth front (0.2 s), so a trembling thumb no longer zigzags them.
  (0.12 s for the Tornado: powers2's "steered north" check allows it 4 m sideways in a second.)
- A fireball in the air meets the other powers' weather (FIREBALL.drift, wet, fizzle): the player's own wind (a held
  stream, a gust, a wind let go; not a whirl, which takes it in as before) blows it downwind; rain or a pour it flies
  through shrinks it, and heavy rain puts it out in a puff of steam.
- tools/tests/feel.test.mjs checks all of it; every other unit test passes unchanged.
- Not checked here: no browser or graphics chip in this session, so the build was not run; the look of the rumble and
  of the lanes on the S23 is for the owner to judge.

## Smoother powers, round 1 of 3: fast things drawn as motion (2026-12-10, build 1050)
The owner, after build 1049: "Keep improving after 3 rounds of improvement then come back". The choice of what was his
to leave to me. Round 1 is how fast things look at 30 frames a second:
- Fast sparks, embers and drops are streaks along their path (gpu/wgsl/particles.js, PARTICLE_LOOK): a bolt's spark
  (4-11 m/s), an ember, a splash or a geyser's drop. Each card turns along its speed across the view and grows to half
  a frame's travel each way (F.misc.y, the frame's step), at most a twentieth of the picture and 2.5 m each way; its
  light (a glow) or its cover (a drop) is shared over the longer card by the square root. Slow ones are round as before,
  and the turn eases in as the card starts to stretch, so there is no jump from dot to streak; a drop keeps its glint
  on its upper side. In the Time power's slowed or stopped bubbles the streak shrinks with the time there (paceAt),
  since a particle keeps its speed while it hangs. Before, every one was a round dot that jumped up to sixteen times its
  own size from frame to frame.
- A fireball's tail is one stream of fire (powers.js _balls, gpu/wgsl/sim.js PARTICLES): its brush is a stroke from
  where it was a frame ago, and its flames and sparks are born anywhere along it, as many as before. A ball at 50 m/s
  crosses 1.7 m a frame, and its tail was a row of clumps that far apart. Its heat on ground it skims follows the
  stroke too. A jump of more than 60 m (a doorway, a bend) starts afresh. (The births take the ball's height now; on a
  steep fall a frame's drop is within the ball's own size.)
- Checked: naga 31 validates every sim module (31) and the particle look and drawing; all 22 unit tests pass,
  feel.test.mjs has the stroke. Not checked here: no browser or graphics chip, so not seen; the cost is a few
  operations a particle in the look pass and none in the sim.

## Smoother powers, round 2 of 3: the elements meet, and what the aim leads follows it (2026-12-10, build 1051)
- The Ice quenches fire with steam (gpu/wgsl/sim.js PARTICLES; powers.js QUENCH, _quench). Fire on ice and water on hot
  ground already made steam; the Ice laid on a fire or on hot ground put it out in silence. Now the simulation adds big
  steam puffs wherever any cold brush lies over fire or ground hotter than about 90 to 300 degrees (frosty times heat
  and fire), and the Freeze held, or the Ice tapped, on fire or on ground hotter than QUENCH.hot (120) throws up a
  plume of steam as heat held on water does (STEAM: one every 0.7 s, as thick as the fire and heat under the aim), for
  as long as there is any left. The Ice's own brush thins that steam at a quarter of the rate it freezes a mist out.
- The Freeze and the Bloom held lay lanes when swept, as the held fire and water have since build 1049 (_stroke): a
  frost or a strip of growth from where the aim was a frame ago, as much in all. Their walls and strips sent one way are
  as they were.
- Ball lightning led by the aim gathers speed and slows (ORB.ease 0.15 s, ORB.settle 0.3 s): until now it left at
  9 m/s in one frame and stopped dead at the aim. Same top speed; it comes to rest at the aim without passing it, and
  let go it keeps the speed it had for its first moment of drifting.
- Checked: naga validates every sim module; all 22 unit tests pass, feel.test.mjs has the lanes, the quench (none on
  cool ground) and the orb's start and stop. Not checked here: no browser or graphics chip, so not seen.

## Smoother powers, round 3 of 3: water quenches fire with steam (2026-12-10, build 1052)
- The Water does what the Ice does since build 1051 (QUENCH, _quench; gpu/wgsl/sim.js PARTICLES): a pour or a surge
  held, or a burst tapped, on fire or on ground hotter than QUENCH.hot hisses up a plume of steam as it puts it out,
  and the simulation's steam births count a pour over fire or hot ground as they count frost (until now a pour only
  steamed once the water stood a centimetre deep on ground over 60 degrees). A wide rain throws up none of its own.
- Checked: naga validates all 31 sim modules; all 22 unit tests pass, feel.test.mjs has the pour on cool ground (no
  steam), on fire (puffs) and the burst. Not checked here: no browser or graphics chip, so not seen.
- The three rounds together (builds 1050 to 1052): fast sparks, embers and drops drawn as streaks; one stream of fire
  behind a fireball; the Ice and the Water quench fire and hot ground with steam; the Freeze and the Bloom follow a
  moving aim in lanes; ball lightning gathers speed and comes to rest.

## Trees, houses and people from high up, round 1 (2026-12-10)
- Asked for: trees, houses and people that look clearly better seen from high up, toward the clouds (and, widened the
  same evening, trees with leaves and barked trunks, better plants, all drawn well far up and up close).
- Trees cast their own shadows (plants.js TREE_SHADOWS, Plants.drawShadows): every tree drawn one by one lays a soft
  patch on the ground after the land is drawn, as the villagers' shadows are laid (wgsl/folk.js SHADOWS): its crown's
  shadow thrown away from the sun by its height (a tapered capsule: a cone for a pine, a flattened ball for the
  others, a star of fronds for palms, ferns and bananas, blurring round where a pixel is wider than a frond), and a
  thin line for its trunk (gone where thinner than a pixel). One quad (six corners) per tree, the kind picked by the
  draw's first vertex (6 x its row in SP); the trees drawn are noted as Plants.draw draws them, so the shadows cost no
  culling of their own. None where the land or a cloud already shades that ground, nor under a closed wood near by
  (none where the crowns' dappled shade lies: painted.js leafy), less as a crown burns, none once felled or torn out; they
  fade with the tree as it is let go. Until now a wood seen from above stood on the land with no shade under it, and a
  lone thorn tree on the prairie was a green dot.
- Crowns lit as one round shape from a way off (crownForm): past about 25 to 120 m (by pixel size, toCam x misc.w
  0.025 to 0.14) a crown's light comes from the whole crown's shape (a flattened ball, an umbrella for a thorn tree,
  a wide layer for the emergent, a cone for a pine, a dome over a palm's fronds), its sunward side bright, the side
  away in shade, low down and deep inside darker; near, each clump is lit as before (abs: both sides alike). And no two
  crowns quite the same green (own: yellower or bluer). Until now every crown at every distance was lit alike on both
  sides, and a wood from high up was one flat green.
- Houses: the shingles, logs, boards, thatch and felt stripes, the window frames, the barn doors' braces and the stone
  blocks are drawn as their average shade where they are finer than about two pixels (pwG: metres a pixel spans,
  fwidth of the house's own coordinates); from high up they crawled in moire bands over every roof as the eye moved.
  Each roof weathers its own way (darker or paler, broad mossy patches), near and far alike; walls darken toward
  their foot.

## The Wind's whirl redone (2026-12-10, build 1054)
The owner: "the whirl looks horrible especially when alot of stuff is happening it doesnt whirl anything".
- Its column (gpu/wgsl/devils.js) is a tube now, DEVIL_SEG (14) faces round by 13 levels, near and far walls both
  drawn (triangle-list, DEVIL_VERTS a column), where it was one upright strip turned to the eye: flat from above or at a
  slant, its pattern sliding sideways as on a screen. The dust on the near wall crosses one way and on the far wall the
  other; it turns at the air's speed over the funnel's girth there (eased, 0.05 to 0.6 turns a second), so faster where
  it is narrow; bands wind up it; its wall wobbles in and out a little; the side toward the sun is lit and the far wall
  is in shade; from above it shows as a ring round its eye. Each wall takes 0.55 of what the strip drew, faded toward
  its outline when seen from the side. Same funnel shape, heights, tornado and fire-whirl looks as before.
- It lifts things again (gpu/wgsl/sim.js PARTICLES): a quarter of the dead small particles (r6 0.32 to 0.57; not
  while a gather or the black hole draws them) look for their place under one of the wind power's whirls (slots 0 and
  3) within sight, all over its reach, as they do round a gather. Until now they were born only round the eye, so a
  whirl 15 m wide got about a twentieth of them, and next to none when much else was going on. There they are born
  thickly along two arms that wind in and turn with it: dust off dry ground, powder off snow, leaves under trees,
  blades off grass, water off water (a waterspout), flames off a fire, the more the faster it turns (from 6 m/s), held
  back by the square root of the gate that holds back everything else. Some are born up the column already, and they
  live long enough to climb it.
- Checked: naga validates every sim module and the column; all unit tests pass. Not checked here: no browser or
  graphics chip, so not seen.

## Trees up close: leaves, needles, fronds and bark, round 2 (2026-12-10)

Near enough to see them (a crown within about 140 m, a palm's or banana's within 70 m, a trunk within 55 m), every tree
is drawn leaf by leaf and its trunk with its bark, in the fragment stage (src/gpu/plants.js leafC, broadLeaves, frondC,
barkC). Each pattern is drawn only where its detail is more than about two pixels across and fades into the shade it
averages to, so nothing shimmers as the eye draws back.

- Crowns: the jungle's canopy and emergent trees, the tree fern and the thorn tree show single overlapping leaves (each
  pointed at both ends, turned its own way, a side folded to the light, a pale midrib, dark gaps between), laid on the
  face of the crown they sit on; pines show fine needle streaks running out along the boughs in tufts; palms show their
  fronds as rows of slanting leaflets each side of a pale rib with gaps and ragged ends; bananas a broad blade with
  slanting veins, a pale midrib and tears. Under the leaves stays the older two-scale cluster pattern.
- The crown patterns are laid in the mesh's own metres (size included), not the world's, so they sway with the crown;
  until now they were laid in the world's metres and slid over a crown moving in the wind.
- Bark: palms ringed where old fronds fell, with fibres; pines deeply furrowed into long plates, orange higher up; thorn
  trees fissured close; the canopy tree smooth grey with lichen and moss low down; the emergent pale and streaked; a tree
  fern's stem a lattice of old frond scars; a banana's stem green sheaths with dry brown patches. The pattern repeats a
  whole number of times round the trunk, and the noise closes on itself where the angle wraps, so there is no seam.
- Trunks now vary tree to tree in shade and warmth, as crowns did in round 1.
- Cost: none past 140 m (the work is skipped); near, a crown pixel does four leaf tests (no sines past the hash), a
  trunk pixel two or three noises. Not measured on a phone.

## Performance and physics, round 1: cheaper births, rain that splashes, sparks that skip, whirls that carry (2026-12-10, build 1058)
The owner: "keep on working on the performance of the game and the physics those last 2 are the most important
specially the physics". Not measured on the phone (no browser or GPU in the container): the cost below is reckoned.
- **Births at half the cost** (PARTICLES, the dead branch). Every dead particle looked at a random spot every frame:
  a dozen texture reads, the powers' loops (brushes, whirls, streams, gravity) and the fifteen kinds' weights, and
  then most of them were not born. Now half of them look on a frame, a whole group of 64 together (so a GPU wave
  skips the work as one; lanes skipping one by one would save nothing), and each that looks has twice the chance
  (`r3` is half its draw, which keeps `r3 < total` and the petals' colour pick, `r3 / total`, as they were). As many
  are born a second; where everything is born at once (a downpour) one waits at most a frame longer. The phone's
  stopwatch put the whole particles stage at 0.28-0.32 ms (build 426), most of it this branch in a calm scene.
- **Two weights that were written over** (bug fixes): the gather's grass blades (`w[15] +=` in the gather's block)
  were replaced by the wind's mowing a few lines on, since the gather landed (2026-12-06); and the fire whirl's
  flames (`w[8]`, build 1054) by the plain fire's. Both now add.
- **Rain splashes.** A raindrop that reaches water (about half) or the ground (a third) becomes a splash droplet,
  kind 14 (a geyser's drop until now, which nothing made since the geysers went): it leaps 1.2-2.9 m/s, about a
  hand's breadth or two, and is gone when it falls back (or after 0.6 s). Small (1.6 cm, `particleLook`), pale, drawn
  as a streak when fast like the other drops. No particle slots are used: the drop itself becomes the splash. Not
  while time runs back.
- **Bolt sparks skip.** A bolt's spark (kind 12, own under a third) that comes down faster than 1 m/s bounces at
  0.4 of its fall and 0.55 of its sideways speed; until now it slid along the ground at whatever speed it struck.
- **What a whirl throws, it whirls** (folk.js `funnelAir`, `WHIRL_HOLD`; test `whirl-carry.test.mjs`). A person or an
  animal thrown by a whirl felt only the whirl's air at its foot (the folk probe), taken on at an eighth a second,
  with the foot's lift: it went straight up to the 45 m ceiling and round nothing (0.46 turns in 4 s). Now, in the air
  inside a funnel, it takes on the funnel's own air as the particles do (round the wall, drawn to it, up; the same
  numbers as `funnel` in sim.js), the funnel bears up a share of its weight in place of the foot's lift, and it tumbles
  faster: a villager circles about once in 4 s while it rises to some 28 m, a rabbit higher, a bison (knocked over only
  by a 40 m/s wind) stays low. How readily: `WHIRL_HOLD.man / knock` (a grown villager 1).
- Not done, looked at: the sand and snow stage is still the simulation's largest cost on the phone (5 ms a run at
  build 222, 30 at 426 before it was put back); a change of shape there cost six times on the phone's compiler and
  nothing here shows it, so it is left until a Quick check can be run on the phone.

## Performance and physics, round 2: bodies that bounce and skid, strikes that throw clods (2026-12-10, build 1062)
The owner: "keep on working on the performance of the game and the physics those last 2 are the most important
specially the physics".
- **Landing** (folk.js LAND, skid): one thrown by a whirl, a storm, a burst or a gravity slam stopped dead where it
  came down (it kept a third of its speed for a moment, then the feet's grip took the rest in a step or two). Now the
  hit's friction takes off at most `grab` (0.55) times the hit's own speed (the impulse law, bounce included), a hard
  hit bounces it up a fifth of the speed it struck with, and once down it skids to a stop on friction alone (0.7 g on
  earth, a fifth of that on ice, more in snow and water). A villager flung at 20 m/s from 8 m bounces once and comes
  to rest some 8 m on (about 1 m before); on ice some 24 m. A gentle drop still lands on its feet; one that comes in
  low but too fast to run it off goes over and skids. A body skidding on its side does not run (its walk is still).
  tools/tests/land-skid.test.mjs.
- **Strikes throw clods** (sim.js births, kind 13): a bolt's strike and a fireball's burst on bare ground threw up
  only sparks. A fifth of the strike's sparks there are now clods and stones, one in five still glowing, flung up 4 to
  9 m/s and out; they sink in water, bounce lower and drag more than a spark on land, then lie a moment and go. Kind 13
  (the meteors' rubble once) had its look and its fall all along and was never born.
- **Fix**: the petal colours over thick flowers. Since build 1058 the birth draw r3 is half its old range, and the
  petal's colour pick divided it by the total weight: where that weight was over a half the first colour took more
  than its share. It divides by the weight capped at a half now, which is the draw's own range.
- Performance: nothing new this round. The page's own work (folk 0.11 ms, powers under 0.03 ms a frame in node) is
  far under the picture's cost; the GPU passes are where the phone's time goes, and the ones that are this task's
  (the simulation's stages) give no saving that can be shown without the phone's own stopwatch (see round 1).
- Checked: naga on all 31 simulation modules and both particle shaders; every tools/tests/*.test.mjs; city-life;
  folk-cost 0.114 / 0.142 ms. Not seen on a screen: there is no browser or GPU here.

## Trees from afar: one lit shape a tree, round 3 (2026-12-10)

Until now a tree a few pixels tall was shrunk away between 5 and 2.5 pixels (its height on the screen) and let go,
the ground's painting taking the wood over; flying high, near the clouds (1400 m over the sea at most), pines, palms and
thorn trees, 7 m tall, were already half their size or gone, and the far mesh each kept until then cost 24 (pine) to 112
(palm) vertices, each running the whole plant vertex shader.

- Now each tree hands its mesh over to TREE_FAR (src/gpu/plants.js) at a height of its own between 5.5 and 8.5 pixels
  (FAR_PX; so a wood does not change all at once), and is drawn as one lit shape on a card facing the eye: the crown's
  outline as the eye sees it (a ball flattened or drawn out as the kind's crown is, from the side or from above; a
  pine's a cone with its tip), lit per pixel as PLANTS lights a crown from a way off (the sunward side bright, the side
  away and the underside darker: the same sums as crownForm), and its trunk below where it is a good part of a pixel
  wide. Its size, lean, height and width, and colour (treeAlbedo, now shared with PLANTS) are the mesh's own. It is let
  go at 1.4 pixels (shrinking a little over its last pixel), so from the highest a flyer goes the trees still stand one by
  one over the painted wood.
- The trees' shadows (TREE_SHADOWS) are drawn for them too, down to the same 1.4 pixels; the far groves' cards inside the
  window come in where the far trees are let go (1.2 to 2.4 pixels for a 7 m tree), no longer at 3 to 6.
- Cost: 6 vertices a tree where its far mesh had 24 to 112. The governor's let-go scale (F.fine.w) scales both hand-overs
  as it did the old one. Chunks are let go on the CPU at the far shapes' reach, and drawn as shapes only where some tree in
  them can be under 8.5 pixels (each chunk's smallest tree is now kept as its biggest was). Not measured on a phone.
- A cut tree's pieces (PLANTS_CUT) keep the old shrinking let-go: they have no far shape. ?treefar=0 turns the far shapes
  off and brings the old let-go back, to compare.
- Not seen on a screen here: the outlines were checked on the CPU with a copy of the card's sums (a palm, a pine and a
  canopy tree, from the side and from above), and the shaders with naga.

## Performance and physics, round 3: what comes down into water splashes (2026-12-10, build 1064)
- **Splashes** (new game/splash.js; U.splash, two slots at the end of the simulation's uniforms, SIM_SPLASH): a
  villager or an animal the powers threw into a pond, or the player plunging in from a jump, a fall or a dive in
  flight, went in without a drop thrown up or a ring on the water. Now each makes a splash where it struck, sized by
  what struck (a grown villager 1, by the wind it takes to throw it: K.knock / WHIRL_HOLD.man) and how fast (12 m/s
  makes a full one, under 3 none), dying away over a third of a second. While it lasts:
  - PARTICLES: three in a hundred of the dead small particles (r6 0.57..0.6, a range nothing else took) look at the
    two slots and may be born as drops of spray in a crown round the spot, up 2.5 to 7 m/s and out 1 to 3, falling
    back into the water (kind 14, the raindrop splash's drop): some three hundred for a full one, fewer while the
    governor holds the small particles back (U.rainAt.z).
  - FINE: the ripples near the player are pushed down there, so a ring runs out over the water.
  - The player's plunge is seen in main.js (the depth at the feet crossing 5 cm while falling faster than 3 m/s a
    frame before); the folk's in folk.js _fly (the deep-water landing). main.js shifts the slots with the window.
- tools/tests/splash.test.mjs: the slots; a villager thrown into a pond splashes; and the uniforms laid out from the
  shader's own struct text as WGSL lays them out, against SIM_HEAD, SIM_FAR, SIM_SPLASH and SIM_FLOATS (the storm test's
  check of the tail updated to match).
- Checked: naga on all 31 simulation modules and both particle shaders; every tools/tests/*.test.mjs; city-life.
  Not seen on a screen: there is no browser or GPU here.

## Clouds from far up and from below, round 1 of 3: sides that face the sun and shadows with outlines (2026-12-10, build 1066)
- Asked for: the clouds looking clearly better from far up (flying, 500 m to 2 km) and from below.
- Pictured on a software GPU (Deno's WebGPU on Mesa's lavapipe, the game's readback path, views-clouds.js views
  horizon, up, high500, high2000): before this round, from 500 m and 2 km every heap was a flat white cut-out laid on
  the land, and from below its belly was nearly as light as its flanks. Not measured on the phone (no fps here).
- The slope of the body turns the band's light (clouds.js, the march's fs after the skin bump): bandStep's shade
  keeps the band cloud's sun light (relDir) and sky light (relAmb) apart, with their opacity-weighted place along the
  ray (relT / relW); the body's slope there from 6 volume reads (64 m across, 40 m up) and the lumps' from 4 reads of
  the fine noise (as coarse as the skin's bump) turn the sun's part by how the face meets the sun (0.42 turned away to
  1.22 full on) and the sky's by how it faces up (+-22 %). Every band ray alike: turned only where a skin was found, the
  rays without one were light dots in a shaded belly. Knobs: cl_relsh, cl_rellit, cl_relsky, cl_relief (28),
  cl_rellv (2), cl_relev, cl_reley. Storm towers (cbMarch) are not turned (no volume round them here); none for an eye
  inside a cloud.
- The shadow on the land (volShadow) reads the cloud straight along the sun's ray from the band's floor, SHADOW_STEPS
  (10, cl_shsteps) reads through the band with the march's own outline (EDGE0, EDGE1) and the murk, each faded out
  where the ray leaves the near box. It was one read of the volume's carried depth toward the sun, which spreads 72 m
  a step from cell to cell: a smudge with no outline. The map stays 256 texels of 90 m (512 of 45 m was tried: as
  soft on the land, from the band's height along a sloping sun, for four times the texels).
- The ground's side (painted.js, the graphics work, build 1065, ec6009e): a fair heap's shade had left the land
  0.25 + 0.75 x 0.34 of the sun, a shadow 15 to 18 % darker on screen than the sunlit land, hard to see from 2 km; it
  now leaves a tenth of the sun. SHADE_FLOOR stays 0.34: painted.js tells a storm's shade from a fair heap's by it.

## The small plants up close: blades, aloe leaves, scrub and juniper, round 4 (2026-12-10)

The owner (2026-12-10): "i want leaves on the trees snd trunks with lines and differences everywhere specially the
plants I want them to look good from far up and up close". Round 2 gave the trees their leaves and bark; the small
plants (src/gpu/plants.js: scrub, grass tufts, reeds, aloes, junipers) were still each one flat colour, every tuft of a
kind the same shade.

- Each small plant is now its own (from its own number): a little greener or drier, bluer or yellower than the next.
  Grass and reed tips are paler and drier, more where the land is dry; a reed's seed head is brown; scrub has woody brown
  stems under its leafy tips; some aloes are flushed red-brown, the outer leaves most; some junipers are bluer.
  These show from as far as the plants are drawn.
- Near the eye (leafC hands small plants to smallC; leaf.w: 14 scrub, 16 grass and reed blades, 18 aloe, 20 juniper,
  plus how much to show x 0.98): a blade has a pale keel down its middle, darker edges, faint veins along it and a dry
  tip (within 5 to 16 m); an aloe leaf pale flecks in broken bands across it, pale teeth along its edges and a dry brown
  tip (7 to 24 m); scrub twigs small leaves with shade between them (broadLeaves at 6 cm, as on a crown) and a juniper
  fine scales with here and there a dusty blue berry (9 to 32 m). Detail finer than about two pixels fades into its
  average.
- How: a blade's or an aloe leaf's way round its plant is now kept in its tone (turn(az)), and its edges' normals are
  tilted out across it (EDGE 0.35): the vertex shader works out from the two how far across the blade a point is. The
  tilt also lights a blade as a little rounded. Their colour shades come from a hash of the tone (th). No vertices added.
- leafC now returns at once where the pattern is faded out (s 0): far trees and plants no longer work out noise they
  then throw away.
- Not seen on a screen here; shaders checked with naga.

## Dust and smoke under a fair cloud as dark as the land (2026-12-10)

Build 1065 made a fair heap's shade on the land, plants, folk and the figure 0.38 of the light (it was 0.48). Lit
particles (dust, sand, smoke, spray) took 0.48 still, so a cloud of dust under a cloud stood out brighter than the
ground it blew over. particles.js now uses 0.38 too. A storm's gloom (0.18) is as it was.

## Plants and trees take the land's hot spot (2026-12-11)
- The land's hot spot (painted.js, build 1060: with the sun at the eye's back the ground round the eye's own shadow
  stands up to 30 % brighter, a 7 % skirt round it) now lights the plants drawn one by one, the trees from afar
  (TREE_FAR) and the far groves too, on their sunlit share (hotSpot, plants.js HOT_WGSL; the same sums). Until now,
  near the eye's shadow, tufts and crowns stood darker than the ground between them. ?hot=0 turns both off.

## Clouds from far up and from below, round 2 of 3: a crown brighter than its foot, crisper heaps far off (2026-12-11, build 1070)
- Pictured on the software GPU rig (see round 1). A new view, high1000 (views-clouds.js): flying at 1 km, looking
  down with the sun at the eye's back, then into it, and the sun's height in the output (sunElev: 23 degrees on the
  prairie's start). With the sun behind, every heap was one even white sheet in a soft fringe: a fog patch on the land.
- How high in its heap the light falls, and how deep in a hollow (clouds.js, after the slope's turn from round 1): the
  seed map's base and thickness at the ray's weighted place give its height in the heap (0 at the base, 1 at 0.85 of
  the thickness, cl_aotop), and the fine noise there how deep in a hollow (low where the carve bites). The sky's light
  there goes down to 0.55 at the foot (cl_aolo) and 0.75 in a hollow (cl_cavlo), the sun's by 0.7 of that (cl_aod);
  not on a face turned down (the belly has its own grey, kM), half as much past 2 km (cl_aofar). One more read of the
  seed map a march pixel. From the ground the big heaps stand on a grey foot under a white crown.
- Outlines far off: the outline's softness by the distance stops at 0.08 (from 256 m), not 0.16 (from 512 m;
  cl_softmax). Flying at 1 to 2 km every heap is that far off, and each stood in a fuzzy fringe.

## Clouds from far up and from below, round 3 of 3: billows on the tops and bellies, the far sky shaded too (2026-12-11, build 1071)
- Pictured on the software GPU rig (see round 1). A new view, layer (views-clouds.js): flying at 160 m and at 300 m
  over the low heaps. From 300 m a low heap's top was one flat white sheet and from the ground its belly one flat grey:
  the lumps of round 1 are read from the fine noise (tDetail, 32 cells over 384 m), whose smaller copies at the sizes
  the picture holds there are all but even.
- Billows (clouds.js relief()): 4 reads of the coarse noise (tShape, 64 cells over 560 m, cl_relbs) at the ray's
  weighted place, as coarse as the picture holds (cl_rellb, from its first smaller copy), turn the slope by 220 times
  their slope (cl_relbig; half past 2 to 3.5 km). Billows 60 to 150 m across, each lit on the sun's side and grey on
  the other, on the tops from above and mottling the bellies from below. Their low spots join the fine noise's for the
  hollows' grey of round 2 (cl_cavb 0.5). A face turned from the sun keeps 0.28 of the sun's part, not 0.42 (cl_relsh):
  a sunlit top sits at the picture's bright end, where 0.42 of it still read as white.
- The far sky (past about 2.8 km, farStep) is turned by its slope too. Until now it had none: from 1 or 2 km up the
  heaps past 3 km were flat white again. The turn is now a function, relief(), done after the near volume and again
  after the far sky, each from its own sums (done once, before the far sky is marched, the far sums came too late). The far heaps' slope comes from the
  seed map (a dome on an upright side: out from the heap's middle low down, up at its crown; 2 more reads of it).
  cl_relfar=0 turns the far turn off.
- Cost: 4 reads of a small texture more on each march pixel that met cloud, and the turn's reads again on those that
  met far cloud; the march runs on a quarter of the half-size pixels each frame. Not timed on a phone.
- Seen on the rig: from the ground the heaps stand rounder, in billows; toward the sun they are darker grey with bright
  rims; from 300 m, 1 km and 2 km the heaps are no longer flat white cut-outs. The storm and sunset views are as before.

## Chrome wants a return after a discard (2026-12-11)
- Builds 1063 to 1071 did not start on the owner's phone (Chrome 158, Android): "shader "trees from afar": missing return at end of function". Chrome's shader compiler (Tint) does not count `discard;` as the end of a function, so a fragment shader that ends in `discard;` still needs a `return` after it. naga lets it pass, so the naga check alone does not catch this. Fixed in build 1072.
- To check a shader the way Chrome does without a browser: Dawn for Node (npm `webgpu`, `create(['backend=null'])`) compiles WGSL with Tint and validates pipelines; createShaderModule + getCompilationInfo gives Chrome's messages. All 70 exported shaders of src/gpu passed this at build 1072.

## The sand and snow stage, two forms, the phone keeps the faster (2026-12-11, after the owner's benchmark of build 1076)
The owner's benchmark (Adreno 7xx, 30 fps held, the GPU over 33.2 ms on 62 % of frames, the governor at its lowest
sharpness, 0.75 MP, all the time and the simulation in turns of 4 on 98 % of frames) puts 'sim: sand and snow' at
8.63 ms of work at full clock **a run** (2.19 a frame), more than the rest of the simulation together; ground state
2.59 a run; water depth 1.40.
- **Why, most likely:** the slides run over the four neighbours in a loop that indexes small arrays (`gnd`, `lay`,
  `mob`, `hold`, `gF`, `keep`, `P`, `E`) by its counter. A compiler that does not unroll it (the note in GRANULAR,
  "reads inside a loop cost far more on the phone", says the phone's does not) must keep those arrays in scratch
  memory, not registers. Written out with fixed indices (`src/gpu/unroll.js`, made from GRANULAR's own text at load,
  so later edits to the loop carry over) the arithmetic is the same, in the same order.
- **Not trusted blind:** a change of shape cost six times on the phone once (build 426) and nothing here shows it. So
  the stage keeps both forms; while the game loads (the calibration's burst holds the clock at full) they take turns
  run by run on the GPU's own stopwatch (`GpuTimer.note` says which form a frame ran), and after 8 runs each the one
  with the smaller middle time is kept, the written-out one only if it saves a tenth (`Sim._altRead`). The ground
  state's fire loop has a written-out form too, on the same terms. Without a stopwatch, or if the GPU refuses the
  written-out form, the loop runs as before.
- **To read on the next benchmark:** the census line ends with `shader forms: ...`: which form each stage kept and
  both times from the trial. `?unroll=0` keeps the loops without a trial, `?unroll=1` the written-out forms.
- Test: `tools/tests/unroll.test.mjs` (each copy is the loop's body with its counter fixed; nothing outside the loops
  changes; what the writer cannot be sure of is refused) and `tools/tests/shader-forms.test.mjs` (against a mock
  GPU: the forms take turns, each time goes to the form that ran, the faster is kept, a 5 % gain is not taken).

## The ground near and from the air: dried mud, rock, the lie of the land, bounce light (2026-12-11, build 1080, after the owner's pictures of build 1076)
The owner's pictures: cracked ground that looked "horrible", and from high up one flat red-brown plain. All in
`src/gpu/wgsl/painted.js`, no new textures (the ground shader is at the phone's 24 sampled textures) and no new passes.
- **Why it looked bad:** the playa's cracks were the contour lines of the tiling noise at 1.9 m and 7.3 m, and level
  rock's joints the same at 6 m: an even lattice of worms that read as paving or cloth, everywhere alike. The start
  area is a shelf of level rock (paint r), so its "cracked earth" was the rock lattice. And from the air most of what
  shows is outside the window or in its outer band (wkM = 1), where the only variation was weak.
- **`crazed()`:** a small Voronoi over 3x3 cells hashed with `crownHash`, in world-anchored cells (`wuv` plus the
  window's cell offset, so nothing slides when the window moves): distance to the nearest border in cells, a value
  per plate, the direction across the border. Width of a line eased by the pixel's size, so thin cracks fade to
  their share of the pixel, not a pixel-wide line.
- **Playa (paint b):** plates 0.55 m (px < 0.1, curled pale rims), slabs 3.1 m (px < 0.7), great polygons 23 m with
  low ridges that show from the air (px < 7). Salt (pale) and damp (dark, hardly cracked) patches from the noise. The
  plates and polygons only where the mud is deep (P.b over 0.3 to 0.6): two of the three searches are most of the cost.
  Cracks darken the sky's and the land's light in them (`cav`) and tilt the normal at the rims.
- **Rock:** joints from `crazed` in 4.4 x 2.6 m cells, only in stretches, faint; each block its own shade. Level rock
  also takes desert varnish (dark, where `pave`) and skims of blown sand, both ragged at every size.
- **Desert pavement:** level, bare, hard ground darkened to gravel in patches tens to hundreds of metres across
  (`pave`, from m1 plus the three near noises), inside the window too.
- **The lie of the land:** m1 (the 2600 m tile) is now read everywhere, not only where wkM > 0. A broad tone (mT) and
  warm/cool (mH) patchwork over all bare ground, and relief normals from nFar, m1 and nMid on bare ground, so that from
  600 to 2000 m up the land has light and shade at every size.
- **Light:** the bounce from the ground takes the ground's own colour (normalised, so dark ground does not darken it
  to nothing), cracks and joints shade (`cav`), damp-free mud and salt take a little of the sand's sheen.
- **Cost, lavapipe, picture pass, old/new, two runs each (noise about 10 %):** start-near 82-96/87-98,
  start-150 95-100/95-97, start-600 110-114/110-112, rock-near 89-95/92, rock-60 101-104/108, playa-near 94-100/96-101,
  playa-40 91-111/97-119, playa-250 95-105/100-111. Same within the noise away from the playa; on the playa up to
  about 7 % of the picture pass here, where lavapipe overstates arithmetic. On the owner's phone the picture pass was
  2.6 ms of 24.6, so at most a few tenths of a millisecond, and only over a playa. Not timed on the phone.
- Checks: naga and Dawn (Chrome's compiler) pass; pictures from the rig (Dawn + lavapipe), not seen on a phone.

## Clouds seen from above hide what stands under them (2026-12-13, builds 1117-1123, after the owner's report on build 1115)
The owner: "houses & trees below a cloud remain visible through the cloud", flying over the clouds and looking down.
All in `src/gpu/wgsl/clouds.js` (VOL_MARCH, CLOUD_RESOLVE) and the band set-up in `src/gpu/engine.js`; the readers in
`common.js` are unchanged. Every change is gated to rays going down from an eye over the clouds' base (`fromAbove`,
`farW`, `overOn`): views from the ground and from inside a cloud run the old code.
- **Why (measured, not guessed):** of the four causes in COLAB_HANDOFF.md, two were real. (1) The march's 8 steps from
  above grew along the ray (kg 0.7), so a ray stepped over heaps 60-130 m thick, and the history averaged the frames
  that hit with those that missed: 50-75 % opaque. (2) The history kept the cloud's distance premultiplied by a share
  it did not keep with it, and lagged up to 14 km after a change. The readers' `span` (cause 3) was not a cause: the
  land and the trees showed by exactly the same share in every run, so it is the cloud's opacity, not the ramp.
  The `eyeIn` threshold (cause 4) only mattered for an eye skimming a top.
- **The march from above:** steps nearly even (`KG_DOWN` 0.22); a "stepped-over" search: where the depth of cloud
  straight above a sample (the volume's `.a`) grew since the last sample, a heap was stepped over and two probes find
  it (twice a ray at most); a slanted step over 120 m of land reads that depth once more under its middle (3 a ray,
  last steps only); not in smoke. Worst case 7 more volume reads a ray on 8 steps.
- **The far sky from above:** a far column is held against every height the step drops through, not the sample's
  own, and lit where the ray comes into it; a second column half a step on where the first misses (one seed-map read
  more a far step), faded in by what it hides; far steps nearly even too (`FAR_KG`).
- **A storm far away:** while any storm or rain call is alive, the band is the whole 1600 m volume, so the 8 steps were
  160 m+ of height. Rays from above now start at the top of the cloud that can stand near the eye
  (`engine.js cloudTopDown`, `R.hv.y`), unless something gathers cloud within reach of the near box.
- **Hilly land (snow): a column map.** Where the clouds follow the land up and down, the band is 700 m+ tall and a ray
  slanting down runs 1.5-3 km through it: 8 steps of 200-450 m stepped over the far and sideways heaps. Two small
  compute stages after the cloud body (`cloudbody.js CLOUD_COLS`, `CLOUD_BLOCKS`; sim fields CC 128x128 and CK
  32x32, once in 4 frames, about 0.7 million 4-byte loads) write each column's and each 192 m block's lowest and
  highest cloud, from the very copy of the volume the march reads. A ray from over the clouds cuts its stretch into
  at most 12 segments, keeps only the heights its block's cloud reaches, and lays its 8 steps there (in the band's
  one loop in `fs`). No volume read more; at most 12 loads of the 4 KB map. `?cl_colmap=0`: as before. Chosen from
  four designs modelled offline (a seed-map prescan, ending the band at the land, this map, and re-laying the same
  reads); on the rig the map gave snow 0.90 hidden, re-laying the same reads 0.81.
- **After a review of the column map (builds 1122-1123):** (1) a bug: the storms' towers are not in the map, and a ray
  that met no cloud of the body, or none past a tower, drew the murk and the rain in front of the tower; the towers
  that begin before the band's end are now drawn there. (2) The band had two loops, each with its own copy of the step
  and of the towers' march (the shader a quarter larger): one loop again, either layout. (3) A ray running more than
  2.3 km through the band has segments longer than a block: those take a second, wider range (the cloud within 240 m
  of the block) from the same load (CK .zw). (4) After skipped air the skin's bisection and the stepped-over search
  start from where the kept part begins. (5) An eye in the first wisps of a cloud keeps the map until half deep in it
  (`COL_EYE`; before, the whole picture changed layout at the first wisp, with nothing yet hiding it). (6) The test's
  reference is marched without the map (`engine.cloudRefNoCol`, `R.hv.z`): before, both sides shared the map.
- **A faint mist under the eye (build 1121, `OVER_CAP`):** the search moved a sample into a thin low cloud and let it
  stand for the whole step: a solid grey patch where the reference has mist (snow, 350 m, steep). The sample now
  stands for no more than the body's own depth over the ray. Partly fixed: a see-through veil, still denser than the
  reference (a helper's pictures: 15.5 against 18.5 mean difference from the reference at the spot).
- **The far sky's heaps, a scan (build 1123, OFF: `?cl_farscan=1`):** past the near box a ray from above gets 3 far
  steps of 1-5 km, and far heaps settle into veils (jungle and snow at 700 m, the picture's top third: fewer and
  thinner heaps than the reference). Two designs were modelled; the better (`cloudfar.js`, a 32x32 map of the seed
  map's lowest base and highest top a block, walked along the ray, the seed map read every 90 m only where the ray's
  heights meet cloud, up to 24 reads) gave 0.24 -> 0.64-0.84 in its model. On the rig (700 m, pitch 0.35; the
  picture's horizon strip against the reference's, mean difference): prairie 3.7 -> 2.6 and jungle 5.8 -> 4.1, the
  far heaps lumpy up to the haze line as the reference's where the far steps leave a pale smooth veil; desert 5.9 ->
  6.1, the far heaps a little over the mesas' ridges; snow: a few far heaps back but with hard, holey outlines, and a
  tree showing by half on 1.2 % -> 2.4 % of the dense pixels. No seam, blocks or speckle in any. Its cost on the
  phone is not measured (up to 18 more reads of the seed map a far ray from above). So it ships switched off; the
  small map's stage runs either way (0.1 million loads once in 4 frames). Open: softer runs (the density's own ramp
  instead of in/out) for the snow's outlines; the mid-far strip (rows 110-160 of 360), unchanged by the scan, is
  where the pictures still differ most from the reference.
- **The history (CLOUD_RESOLVE):** the march writes its share in layer 1 .w; the resolve divides it out, blends the
  distances by the share each frame keeps, clamps the history's distance to this frame's neighbourhood, and reads it
  with the same filter as the share (`DFIX`). The eye-skim thresholds (`EYE0/EYE1`) apply only over a top.
- **Rig numbers** (`tools/tests/cloud-occlusion.js`, 8 steps against a 48-96 step reference; share of land hidden where
  the reference is solid, and the dense pixels where a tree shows by a tenth or more), old -> new:
  - prairie, 350 m, steep (pitch 1.1): 0.65 / 43 % -> 0.93 / 4 %
  - prairie, 500 m, pitch 0.6: 0.50 / 59 % -> 0.88 / 7 % (moving and turning: 0.47 / 67 % -> 0.87 / 10 %)
  - prairie, 1000 m, pitch 0.9, a storm 9 km behind: 0.73 / 26 % -> 0.86 / 10 %
  - snow, 700 m, pitch 0.6: 0.34 / 82 % -> 0.68 / 33 % before the column map -> 0.90 / 4.6 % with it (moving:
    0.90 / 5.9 %). Against the reference without the map (build 1122 on): the map off 0.68 / 33 %, on 0.88 / 7.7 %.
  - with the column map (build 1120, the reference with the map too): prairie 350 m steep 0.99 / 0 %, jungle 700 m
    0.89 / 6.7 % -> 0.97 / 0.4 %, desert 700 m 0.82 / 15 % -> 0.96 / 0.3 %.
  - build 1123 against the reference without the map: prairie 500 m pitch 0.6, the map off 0.88 / 7.0 % (moving
    0.86 / 10.3 %), on 0.97 / 0.6 % (moving 0.96 / 0.5 %); at 700 m, pitch 0.35 (more of the picture far off): prairie
    0.96 / 0.2 %, jungle 0.95 / 0.7 %, desert 0.95 / 0.8 %, snow 0.94 / 4.2 %.
  - build 1123, an eye near the clouds' tops (prairie, 620-730 m with the tops at 777 m, pitch 0.6): 0.97 / 0.2 %
    against the reference's 0.99; with the map off (`cl_coleye=0`, which switches it off for every eye) 0.85 / 11 %.
    Nothing odd round the eye in the pictures.
  - build 1123, a storm 3.5 km AHEAD in view (prairie, 1000 m, pitch 0.45, `storm=-3500`): 0.97 / 0.1 %, the map off
    0.68 / 31 %. The tower, its dark foot and the heaps before it stand as in the reference.
  - snow, 350 m, steep: already hidden before (0.99); the cloud now starts at the right distance (2 m off, was 20 m).
  - cost on the rig's software GPU (build 1120, 1204x540, from 700 m, 8 steps): the march 5-7 % dearer with the column
    map than without (noise 3-6 %); the two map stages 4 ms on the frames they run against the cloud body's 83 ms.
    From the ground the pictures of builds 1120 and 1122 are the same (horizon, sunward, up).
  - cost on the rig's software GPU, build 1123, the default against the old-knobs string below, two runs each
    (the untouched stages spread 20 % between runs of one variant, so only the far scan's figure is certain):
    the march from the ground 100.0 / 115.6 ms against 100.9 / 102.5 (+6 %), looking up 142.9 / 154.2 against
    129.9 / 142.2 (+9 %, and above the old in every pair on two commits), from 700 m +3 to +5 %; the history the
    same. The old string switches the gates off when the shader is built, the default tests them for every ray: on a
    software GPU that may be the difference, **the phone has to say** (the same two addresses there). With
    `cl_farscan=1` the march from 700 m is +34 % (about 40 ms of 120): it stays off. The three map stages (columns
    3.5-4, blocks 1.1-1.2, far map 0.7 ms) run once in 4 frames: 1.4 ms a frame against the cloud body's 88.
- **Knobs:** `?cl_kgdown=0.7&cl_over=0&cl_farpre=0&cl_dfix=0&cl_eye0=0.1&cl_eye1=0.6&cl_topdown=0&cl_colmap=0&cl_overcap=0`
  is the old march and history in the same build. Cheapest cuts if the phone pays too much: `?cl_colmap=0`,
  `?cl_overcol=1`, `?cl_far2=0`.
- **Checks:** the 9 unit suites and `vs-count.mjs` pass; naga and Dawn compile the march, resolve and shadow; the rig
  draws with no shader or pipeline errors. Ground views: unchanged by construction (gates), checked on the rig.
- **Not measured: the cost on the phone.** Wanted: BIOMES COSTS reports with the plain address and with the old-knobs
  string added, each standing on the ground looking at the sky, and flying over the clouds looking ahead and down
  (5-15 degrees); and one with a storm on.

## The clouds' baked pack: v4.2 replaces v3 (2026-12-13, build 1126)
`site/assets/clouds/cloudpack_v4.bin.gz` (BMCL v4, flags 31, 12.0 MB; v3 was 7.9 MB and is removed, with its name in
`cloudnoise.js PACK_URLS`). 16 hero clouds in a 256x64x256 atlas (v3: 8 in 256x64x128; the atlas is read by the cloud
body's compute stage only, `cloudbody.js` `isV4`), shape 128^3, detail 64^3, weather 256^2, LUTs 64x64x32 and
64x64x16 half floats. Baked on Colab on a T4 (120 million photons, not the A100's 400), seed 42.
- **How it got here:** the owner's Drive through the Google Drive connector. The connector downloads at most 10 MB a
  file and the pack is 12.0 MB, so the pack was rebuilt from the bake's checkpoints (`ckpts_v42/`: 16 `hero_NN.npy`
  of 1 MB, `stage2_vols.npz` 9.7 MB, `stage3_luts.npz` 1.6 MB) with the notebook's own packing code (cell 6): the
  result is 12,046,331 bytes, the very size of the file on Drive. A later bake over the limit: the same way, or make
  the notebook write its pack in two files.
- **Checked:** the bake's `status.txt` ends in ALL DONE (v4.2, `ckpts_v42`); `preview_cloud_v4.png` looked at (16
  clouds of the four kinds, lit sensibly in the four scenes; the two storm anvils reach the box's top and side, see
  the pictures below); header in Node (magic, version 4, flags 31, sizes, length 28,049,472); the 9 unit suites and
  `vs-count.mjs`.
- **In the game (the rig, build 1126, 802 x 360):** from the ground (prairie, looking along the land, toward the sun
  and from 500 m) the heaps are bigger, rounder and whiter than v3's and the sky fuller at the same `cloudcover`; no
  boxes, flat cuts, stripes or speckle, and the console has no 404 for the pack any more. From over the clouds
  (`cloud-occlusion.js`, 8 steps, still, against the reference of 48 without the column map): prairie H=500 pitch 0.6
  meanA 0.992, a tree shows by a tenth in 0.01 % of the dense pixels (reference 0.995); snow H=700 pitch 0.6 0.973 and
  1.46 % (0.995); a storm 3.5 km ahead (H=1000, pitch 0.45, storm=-3500) 0.991 and 0.01 % (0.994; the column map off:
  0.842 and 11.6 %). The dense pixels are about twice v3's (fuller heaps), so these are not like for like with the
  rows above. Jungle `high1000` and `layer`: a soft deck with lobed gaps; in `layer160` faint upright streaks low on
  the nearest wall of cloud at the picture's left edge, in `layer300` a few pixels of frayed fringe on heap edges
  against the land (small; not looked into).
- **A storm seen from over the clouds: the heaps under it are storm-dark, and the test's reference is not.** In the
  storm-ahead view the heaps round the tower's foot (some 900 m across, the storm's heavy columns) are dark slate with
  a lumpy edge against the white field, and the reference picture has them white. Not the march, the rain or the
  tower: with the rain off or the tower off the dark patch is the same; with `heavyCol`, the volume's own heaviness
  and the far steps' all 0 it is gone and the view is the reference's (three scratch builds, the rig). The reference
  is drawn first, before `R.hv.x` is raised (see the test's header), so it shows the field without a storm's shade.
  The dark patch is the game's storm shading (builds 950 to 1016: a heavy column's belly dark, and an ordinary heap
  under a storm is all belly: `hk.y` is counted over the storm column's own height), seen from above for the first
  time now that the heaps are drawn from there at all (the old knobs with the v4 pack: meanA 0.276, most of the field
  missing). The same with the v3 pack, smaller. Whether heaps under a storm should be lighter seen from above is the
  owner's taste (asked 2026-12-13); if so: fade the two floors (`OD_MAX * hk.y`, `HSUN * hk.y`) and the far steps'
  `hLow` by `fromAbove` / `farW`, which leaves every view from the ground as it is.
  Also ruled out on the way: more far steps (`far=24`) and `cl_farpre=0` leave the patch as it is.

## Water v2 pack: the Colab notebook, part 1 (2026-12-13)
`tools/colab/bake_water_v2.ipynb` bakes `waterpack_v2.bin.gz` (magic BMWT, version 2): three textures to replace the
v1 storage buffer (wave 256x256x32 rgba8: slopes, height, foam; caustics 256x256x32; optics LUTs 256x256). Cells 1-3
are written and tested here (a CPU smoke test, `DRY_RUN`, and a full 512 -> 256 x 32 run on the CPU, 67 s); cells 4-6
(caustics, optics, contact sheet + packing) are marked placeholders for the owner's other tool (Antigravity). **No
game code reads the pack yet**: `painted.js`, `aaapacks.js` and `engine.js` are untouched until a baked pack exists
and its preview has been looked at.
- **The header is 64 bytes: `"<4sIIIIIIIIIIIfffI"`** (eleven u32 after the magic). The brief's string had twelve,
  which is 68 bytes; every other pack keeps its data at byte 64. Offsets: version 4, flags 8, wave_n 12, wave_frames
  16, caust_n 20, caust_frames 24, optics_w 28, optics_h 32, seed 36, loop_sec f32 48, max_slope f32 52, max_height_m
  f32 56. Payload: delta-coded wave (as v1's `undeltaRGBA`), delta-coded caustics, optics as it is. The loader to
  write must follow these; `write_waterpack_v2()` in cell 2 writes and re-reads the file.
- **Decode:** slope = (byte / 255 * 2 - 1) * max_slope (R = dH/dx, G = dH/dz), height = (B / 255 * 2 - 1) *
  max_height_m about the mean water level, A = foam. Arrays are [frame, row = z, column = x, RGBA]. The tile is 24 m.
- **The flipbook's clock (decided here, not in the brief):** 32 frames in 8 s cannot carry the exact dispersion of
  waves under ~1.5 m (they turn 9-33 times a loop): neighbouring frames' slopes correlated 0.09 and the GPU's linear
  blend between frames lost 26 % of the RMS slope four times a second (the ripples, and caustics traced through them,
  would boil). Waves up to 4 turns a loop (the swell, the wind sea's peak) keep the exact dispersion; shorter ones are
  eased to about 5.4 turns with a random spread, so they still travel. Now 0.36 and 17 %; the rest is the long waves
  carrying the ripples about. The shader can level it with slope gain = 1 / sqrt(1 - 2 f (1 - f) (1 - FRAME_CORR)),
  f the fraction between two frames (FRAME_CORR is logged by the bake; 0.36 in the test run).
- **Test run's numbers (seed 42):** RMS slope 0.343 at frame 0, choppiness 1.10, foam cover 8-9 %, max_slope 1.10,
  max_height 0.71 m, the loop's last step 1.03 x a usual one, foam one loop on differs by 0.00 %.

## The Jungle's frame: what it sends, and the first exact savings (2026-12-13, build 1131)
The owner asked for 30 fps held in the hardest place, the Jungle, **with the same picture or a better one**. No phone
report for the Jungle exists (the last by-part report is the prairie's, build 426), so this round starts with counts
from the rig (device-independent) and with savings that leave the picture the same to the pixel; what the phone pays
for each part comes from the owner's next Costs run, which now weighs the Jungle under its roof.
- **Two tools.** `tools/tests/frame-census.js`: one frame's draws by pipeline (draw calls, instances, triangles,
  vertices of unindexed draws, compute work groups) at five standpoints. `tools/tests/stills-exact.js`: stills that
  repeat exactly (the game's Reset, clocks set, 6 simulation steps and 12 frames counted at each standpoint), to hold
  two builds against each other pixel by pixel; the build's number in the corner is hidden. Two builds with the same
  picture gave 0 differing pixels of 650,160 in all five views, so the rig repeats itself. A run takes 26 minutes
  alone (5 minutes a view on the software GPU); three rig programs at once time out at the start.
- **What a Jungle frame sent, build 1127, 1204 x 540** (triangles; then corners of unindexed draws):
  start glade 2.33 M + 0.90 M; under the roof (canopy 0.9, window [1717, 2002]) 2.82 M; looking up there 3.30 M;
  60 m up 2.05 M; 300 m up 1.74 M. By part at the start: far groves 134,188 cards = 1,207,692 triangles in 4 draws;
  solid plants 741,321 (11,146 instances, 28 draws); flowers and grass squares 254,144; the land 98,816 (193 pieces);
  tree shadows 52,586 quads in 103 draws; trees from afar 52,572 cards in 76 draws; particles 65,536 cards (262,144
  corners) alive or not. Under the roof: solid plants 1,043,992; leaf cards (cutout) 231,260; far groves 1,267,191.
  The prairie frame the phone last timed by part held 355 thousand triangles.
- **Saved, each the same picture** (five views, old build against new: 0 pixels differ in four, 1 pixel by 1/255 in
  the fifth):
  1. *Far groves in squares of 768 m, not 3072* (`GROVE_CHUNK`): the eye's own square was always "in view", so a
     fifth to a quarter of the cards sent stood behind or beside the eye. 134,188 -> 106,935 cards at the start
     (1.21 M -> 0.96 M triangles), 140,799 -> 109,312 under the roof; 15 to 26 draws for 4 to 7.
     **The 105 thousand left are all in the view's wedge**, out to the groves' reach: 0.95 M triangles of cards a few
     pixels tall, the largest block of every Jungle frame. Fewer triangles for a card under some pixels tall would
     change pixels (slightly), so it waits for the phone's 'far groves' row and the owner.
  2. *Tree shadows and the trees from afar as four-corner strips*, not six corners: the same two triangles and
     diagonal; 315 thousand corners each -> 210 thousand, of shaders that read 20 to 27 textures a corner.
  3. *The clouds read once a corner where they were read twice*: the plants' vertex shader called `cloudsBetween`
     and then `airBetween`, which calls it again with the same arguments (4 to 8 smooth reads each time):
     `airBetweenWith` takes the value already read. The trees from afar called `airBetween` twice a corner (for
     black and for white): `airBetweenPair` gives both from one set of reads. Same arithmetic, same order.
  Not measured on the phone: whether its compiler already folded the double reads.
- **The Costs run in the Jungle** (`?bench=costs&place=jungle`) stood in the start glade (the test spot's
  coordinates), where no leaf card is in view. Now `COST_SPOTS.jungle`: under the roof at window [1717, 2002], yaw
  1.8 (the stills' 'forest'), then 300 m up toward the glade, and three more rows in the two calm legs
  (`FOREST_PARTS`): `leafCards` (the cutout draws; the land behind them is shaded instead, read it beside the land's
  row), `farTrees` (the one-card trees), `treeShadows`. Draw skips only, no pipeline is made. 15 parts a leg (16 is
  the most), 6.2 minutes (rehearsed with `tools/bench-dry.cjs costs "&benchplace=jungle"`, whose check now knows the
  Jungle's rows). The other places' runs are as they were.
- **Found by reading, not done yet** (a team of readers, each checked by a second; `tools/workflows/` has the way):
  all claimed the same picture unless said.
  - *The land under leaf litter*: under the closed forest the litter line replaces the ground's colour whole
    (`mix(c, litter, 1.0)` where `L.z >= 0.04`), yet the grass-colour block before it runs its 20 to 44 hashes on
    every forest-floor pixel (`painted.js`, the block from "tall grass" to the litter line). A gate on
    `smoothstep(0.0, 0.04, L.z) < 1.0` round what only feeds the colour; `gustK`, `grown` and `canopy` are used
    later and must stay. A change of the land shader's shape: the phone must A/B it (the build 426 lesson).
  - *Leaf cards are shaded several times over*: a card's fragment has `discard` and writes depth, so it gets no
    early depth test against other cards; by a reader's own raster 1.2 to 3.0 screens are shaded in full for 0.3 to
    0.6 screens of visible foliage. A depth-only pass of the cards first, then colour at depth `equal` with no
    discard, would shade each visible pixel once (two more pipelines, the cards' corners twice; a driver risk).
  - *Solid plants nearer first*: the chunks are drawn in stored order, which at the Jungle's start bearing is back
    to front. No discard there, so nearer-first lets the depth test drop what is hidden.
  - *A plant wholly out of view runs its whole vertex shader*: 30 to 56 % of the solid plants' corners belong to
    instances outside the view (chunks of 96 m that straddle its edge). A per-instance test before the texture reads
    needs a safe bound on how far wind, gravity, a ring's shove and felling can move a corner; not while the hole
    pulls (`F.hole.w`) or the plant is flattened (`tE.z`).
  - *Sand and snow in a place with neither*: 8.63 ms a run on the phone at build 1076 (2.19 a frame, all of it on
    one frame in four); in the Jungle every neighbour pair's slide is exactly nought. As a third form under the
    load-time trial (`shader forms`), which keeps a form only if the phone runs it a tenth faster.
  - *The clouds' picture is read for points no cloud can stand before*: **dropped, its premise was wrong.** The
    reader took the base as 1100 m (`CLOUDS.jungle.base`); the code never reads that for the base and puts it at the
    ground's mean + 100 m in every place (`engine.js`, `cloudbody.js`), so the least distance to a cloud is near
    nought for an eye on the ground, and murk, rain shafts and smoke break any bound in the very frames that are
    heavy. What is left of it is a measurement: nobody knows what all the reads of the clouds' picture cost the phone.
  - Small: three reads on far land whose results are overwritten (`tWind`, `tB`, the two `tX` taps); the land's
    vertices read 28 texels of which 16 are distinct; the particles' 65,536 cards when none is alive (needs an
    indirect draw, none is used yet).
  - Changes the picture, so the owner's: trees handed to their one-card form at twice the size on screen (far
    broadleaf meshes about 600 thousand triangles -> 130 thousand); ASTC packs.

## The Jungle's speed, round 2: work that was multiplied by nought (2026-12-13, build 1132)

All of it is work whose result the shader itself threw away; none changes what a pixel is worked out from.

- **Proof of the picture.** `tools/tests/stills-exact.js`, build 1131 against this one, 1204 x 540: the Jungle's five
  views (start, forest, forest-up, 60 m, 300 m) **0 of 650,160 pixels differ in each**; snow, prairie and desert,
  the start and 60 m up: 0 pixels differ in all six. (Round 1 against build 1127 in those three places: 0 pixels
  in five views, one pixel by 1/255 in the desert from 60 m.)
  The land's shader alone, old source against new with the same inputs (`tools/tests/ground-gates.js ?ab=/src0`,
  now with `?at=x,z,yaw` for a standpoint of one's own, the engine's own form of the shader, and the dithered end
  of fs it had not known since build 1080): under the roof at [1717, 2002] 92 to 93 % of the land's pixels are
  the same to the last bit and the rest differ by 3e-8 to 2.4e-7 of the picture's HDR value, which is one step of
  a 32-bit float; no pixel differs at 8 bits. (Why not bit for bit: `mix(c, litter, 1.0)` is worked as
  `c + (litter - c)`, so the old litter colour carried the last bit of the grass colour it replaced.)
- **The frame's triangles** (same views, `?nogov`): start 2,405,279 -> 2,024,642; forest 2,838,635 -> 2,447,819;
  forest-up 3,323,912 -> 2,951,852; 60 m 2,184,030 -> 1,807,344; 300 m 1,901,895 -> 1,525,209.
- **What was done.**
  1. *The land under fallen leaves* (`painted.js`, "tall grass"): where the litter replaces the ground's colour
     whole (`litterK` = 1), the grass's colour is not worked out: its patchwork, mottle, lean, gust sheen and rim.
     One branch (`bare`), as the reader's sceptic asked; `gustK`, `grown` and `canopy`, used later, still are. The
     gust's band is worked out where the grass shows or flowers stand (`bare || B.x > 0.004`), and the flowers'
     field `tB` is read once, not twice. On the forest floor at the Costs spot (counted from the shader's own
     text, old source and new) the grass and flower hashes fall from 30.8 to 0.09 a pixel of land and the
     patchwork's from 1.94 to 0.16; the texture reads stay 28.3.
  2. *Three small ones in the same shader*: the sand's sheen and grain glints only where sand, snow or playa mud
     give them a weight (`sheenW != 0.0`; four `pow` and two `smoothstep` a pixel elsewhere); the broken glass's
     sparkle only where there is glass; the two values the rock's streaks are read with, inside the streaks' own
     branch.
     **`?litter=0` builds the shader without all four gates** (the tests are written `true`), for the phone to
     weigh them: build 426's lesson is that a change of the land shader's shape can cost this phone's compiler
     several times what it saves, and nothing but the phone shows it. If a Costs run of this build shows the
     land's row dearer than build 1131's, run it again with `&litter=0`.
  3. *The trees' shadows* (`TREE_SHADOWS` vs): the shadow's darkness was a product of cheap factors and two reads
     of the clouds, worked at each of the four corners and then tested against 0.01. Now the cheap factors alone
     are tested first (under 0.005: both cloud factors are 1 at most, so the old test would have failed too):
     under a closed roof (`leafy` 1), at night and for a tree not shown, no cloud is read.
  4. *The plants' leaf cards* (`PLANTS` vs, cutout form): a card's corner leaves with its own colour and is lit
     in the fragment shader, yet the corner's light (`nl`, `through`, `skyL`, `hotSpot` with its `pow(.., 48)`)
     was worked out before it left. That block now stands after the cards' return; the same lines, the same
     order, for everything that is not a card.
  5. *Far groves no further than a card can be seen* (`drawGroves`): the cards' own shader lets a card go under
     0.6 of a pixel tall (`px`). The tallest card of a place stands 1.2 x 1.5 times its kind's height (11 m
     pines, 8 m broad-leaved, 10 m palms), so beyond `tallMax / (0.6 x F.misc.w)` no card of a square can be
     drawn, and the squares are not sent. On the rig's picture: 105 to 109 thousand cards -> 64 to 66 thousand
     in all five views. On the phone at 0.75 MP the limit is 11.8 km of the Jungle's 16 km reach, so less; and
     nothing once the governor's far knob has pulled the reach under it (see below).
- **The Costs report says more** (`core/bench.js`): after each leg's parts, a line *stage by stage, everything
  on*: every stopwatch slot's ms a frame at the fastest clock, and for a stage of the simulation what one run
  costs and in what share of frames it runs. Summed over the leg's blocks with everything on; no more work on
  the GPU and no longer a run. It is what prices the sand stage in the Jungle, the clouds' march against their
  history, glow and beams, each of which the parts' table cannot show. And a leg with more than 16 parts now
  says which were left out (they were dropped without a word; the Jungle has 15).
- **What the readers' final ranking says** (thirteen agents; every claim checked by a second; full text in the
  session, the gist here):
  - **No number in round 1 or 2 is the phone's.** All counts were taken with `?nogov`, level 0. On the prairie at
    build 426 the phone ended at sharpness 6, plants 3, far 3, the simulation in turns of 4. At those levels the
    Jungle's frame is another frame: the groves reach 16000 x 0.36 x 0.35 x 1.2 = 2.4 km (a few per cent of the
    cards counted here), far meshes hand over to their card at 180 to 255 m (about 130 thousand triangles, not
    600 thousand), grass ends at 31 m. **The phone's Jungle report decides everything below**; the levels it
    holds are in its two lines 'quality held still' and 'those levels'.
  - *Next, if the report's `shader forms:` line shows the load-time trial works on the phone and the sand stage
    costs about 4 ms a run or more in the Jungle*: a third form of 'sand and snow' with one guard a neighbour
    pair, `if (any(vec4f(lay[0].xy, lay[i].xy) != vec4f(0.0)))` round the slides (both cells without sand and
    snow: all four slips are exactly nought), made by an exact-text transform as `unroll.js` makes the written-out
    form, and kept only if the trial finds it a tenth faster. Not a place-level switch: snowfall and powers add
    sand or snow at run time. This stage lands whole on one frame in four: it is the late frame.
  - *Then the trees' solid side*: the closed clumps of the far crowns drawn with their hidden half culled
    (`cullMode: 'front'`: clumps wind clockwise, tubes the other way; trunks and limbs are open and stay
    two-sided), 225 to 245 thousand triangles in the forest at level 0. To be looked at before it is trusted: a
    crown wilting in heat, the eye inside a crown, a mirrored view.
  - *Then the one-card trees*: the quad fitted to the baked tree's own outline in its cell.
  - *Only if 'trees from afar' + 'the trees' shadows' stay over about 1.5 ms*: per-tree values worked once a
    tree in a compute pass, not at each corner. *Only if the cards prove to get no early depth test among
    themselves and cost 1.5 ms or more*: a depth-only pass of the leaf cards first.
  - Dropped after the second look: smaller targets at the low sharpness steps (the phone's own figures say
    undrawn area is not paid for), ASTC packs (lossy), a rest gate for the sand stage (it would never hold on
    the Jungle's floor), ending the clouds' rays at the land (halos), sorting tree instances, finer chunks.
  - **A fault found on the way, measured, and mended only behind a switch (build 1133, `?edge=1`)**: the plants'
    chunk test has no room sideways (`seen(centre - half, .., 96)`), so the crown of a tree in the corner of a
    chunk that is itself just out of view is missing at the picture's edge and comes in whole as the view turns
    on: a hole of sky in the forest's wall, then leaves. `tools/tests/edge-crowns.js` scans a whole turn with the
    engine's own planes and test: in the Jungle's thickest forest 31 of the 3,101 trees within 200 m are left out
    at some heading while a point of their crown is in the picture (30 broadleaves, one kapok; the worst reaches
    7 % of the picture's width in), each for a few degrees; on the prairie's start, none. Stills of the five worst
    headings, old against mended: **one shows at all**, 372 pixels of 650,160 at the right rim; in the other four
    nearer crowns hide it. The mend (`Plants._rim`: a chunk of trees within 200 m that fails the square's test is
    asked again with the box its crowns really fill, and one still out hands over its shadows alone) takes 30 of
    the 31. Its price is why it is off: a chunk of that forest holds a hundred broadleaves, so the crowns' box is
    the square and 11.6 m on every side, three or four more chunks are let in at a heading, 350 trees for the one
    that shows: **6.4 % more triangles in the frame** (2,137,309 -> 2,275,032 at the heading that shows; a flat
    margin costs the same). It becomes worth it when a tree out of view no longer costs its corners: the per-tree
    pass above, or trees sorted within their chunk. The phone can weigh it meanwhile: a Costs run with `&edge=1`.
  - For the owner's eye, not same-picture: trees handed to their baked card at twice the size on screen (the
    card is baked from the leafy near tree, the far mesh is six blobs: it may look better, and frees most of the
    far meshes' triangles); near or far mesh chosen per tree, not per 96 m chunk; a little of what the litter
    gate frees spent on the forest floor itself, which is one two-tone mix today.

## The ground's materials: nine real scans in place of the AI pictures (2026-12-13, build 1134)

The owner: "ground textures still don't look up to par and the lighting/colors feel a bit bright and cartoony"
(handoff, section 6, item 1). This is the ground half. **No line of any shader changed, and the GPU holds exactly
what it held** (two arrays of eight 512 x 512 tiles with all their mips on the phone); what changed is the file
the tiles are read from, and which of its layers the Prairie is handed.

- **What was wrong with `pbrpack_v3.bin`.** Its eight layers were AI pictures: round cartoon cobbles for the
  Jungle's rock, one maple leaf stamped in rows for the forest floor, a cliff photographed from the side with its
  own shadows in it for the sandstone. Their height, roughness and AO maps do not meet themselves across the
  tile's edges (`pack_ground.py check`: 51 seams flagged, steps of 45 to 160 of 255 across the wrap in the height
  and AO of every layer; the snow's showed as a grid of straight lines). And **the Prairie was drawn with the
  Jungle's two materials**: the land's shader tells the Jungle by its trees' style (`isJungle = F.crown.w > 1.5 &&
  F.crown.w < 2.5`), and `CROWN_STYLE` in `plants.js` gives the Prairie's trees the Jungle's style (2). So the
  Prairie's open ground was the forest's leaf litter and its rock the Jungle's mossy cobbles, dark against the
  pale rock beyond the pack's reach.
- **What ships: `site/assets/aaa/pbrpack_v4.bin`**, 9,594,340 bytes (v3: 6,302,358), the layout of v3 (`BMPB`
  version 3) with nine layers of 1024 x 1024. Every source is CC0 (public domain), from two libraries only:

  | layer | material | scan | laid |
  |---|---|---|---|
  | 0 | sand | ambientCG Ground055S | 1.5 m of ripples on 2.5 m, turned so the ripples lie across the wind |
  | 1 | sandstone | Poly Haven sandstone_cracks | 2 x 2 on 4.2 m, the photograph's light taken out, eight drawn beds |
  | 2 | dried mud | Poly Haven mud_cracked_dry_03 | 2 x 2 on 2.6 m |
  | 3 | dry earth | ambientCG Ground109 | 2.8 m on 2.8 m |
  | 4 | grey rock | ambientCG Rock023 | once on 4.2 m |
  | 5 | snow | Poly Haven snow_02, wind ridges from ambientCG Snow008A | 2 x 2 on 3.8 m, twigs and dents covered |
  | 6 | jungle rock | ambientCG Rock050, a moss film | once on 4.2 m |
  | 7 | forest floor | Poly Haven dry_decay_leaves | 2.0 m on 3.6 m |
  | 8 | prairie ground | ambientCG Ground072 (soil strewn with straw) | 1.75 m on 3.6 m |

- **The loader** (`src/gpu/aaapacks.js`). `groundLayersFor(place, layers in the file)` says which layer fills
  each of the shader's eight materials: a file of eight is taken as it is; from a file of nine the Prairie takes
  the ninth as its slot 7 and the grey rock (4) as its slot 6, every other place the first eight. A layer that
  fills no slot of the place is not decoded (the Prairie decodes 21 images, the others 24). **One ground file is
  asked for, never two**: `pbrpack_v4.bin`, or with **`?ground=3`** the old `pbrpack_v3.bin`, for the owner to
  compare the two on the phone. (v3 stays in `site/` for that alone: an exception to the handoff's "remove the
  superseded pack", to be ended, with the `?ground=3` branch, once the owner has accepted v4.) If the file does
  not come the ground is drawn without materials; there is no silent second choice. The loader's answer carries
  `groundPack` ('pbrpack_v4.bin, 9 layers, 9594340 bytes' | '... v3 ...' | 'none'), **printed in the Costs
  report's head** ('; ground ...') and in `ground-look.js`'s log, so a phone report says which ground it weighed.
- **Why a real scan looked flat at first, and `cavity`.** The shader does not show the pack's colour; it carries
  the pack's detail onto the land's own painted colour (`pbrMatch`, `painted.js`). Worked through: a texel shows
  its own darkness only where it is darker than 0.526 of the land's painted luminance (the clamp's upper end);
  brighter texels come out as 0.82 of the land's and 0.24 of their own, a quarter of their contrast. The AI
  pictures had near-black cracks (stored 1st percentile 0.03) and dark AO (snow's mean 0.55); a scan with its
  shade properly taken out has neither, and the first candidates showed a third to a half of v3's detail (model:
  sd / mean of the displayed value 0.05 to 0.10 against 0.18 to 0.24). Mended in the pack, not the shader: the
  pack tool's new `cavity` (the albedo times the scan's own AO to a power) with `contrast` and `ao_gain`, layer
  by layer, and `albedo_gain` set so that the ground near the eye is as bright as it was (table below).
- **The phone does no more work.** Same shader, same textures, same reads. The one branch the pack's values
  switch is the specular one (`pbrSpec > 0.005`: roughness under 0.833, or 0.891 for slots 5 and 6); the share
  of each material that takes it, at the 512 the phone reads, old pack against new: forest floor 9.7 % -> 7.1 %,
  jungle rock 100 -> 100 (the Jungle, the dearest place, takes it less); prairie ground 9.7 -> 8.2; dry earth
  0 -> 0; sandstone 31.7 -> 0; dried mud 0.6 -> 1.2; sand 83.7 -> 98.5 and the Snow's grey rock 75.6 -> 98.6
  (one `pow` on a few more pixels of two places with room to spare; mean weight 0.0078 -> 0.0088 and 0.0060 ->
  0.0058). Dry earth and grey rock carry one roughness, the old picture's mean, for this. **At load**: 3,291,982
  bytes more are fetched on a first visit (the packs of a first load go from 33.5-35.2 MB to 36.8-38.5 MB); of the
  9.59 MB, 1.57 MB (layer 8) is fetched and not decoded in the Desert, the Snow and the Jungle, and 2.30 MB (layers
  6 and 7) in the Prairie; the file stays in memory for the session as v3's did (3.3 MB more); decoding takes
  about a sixth longer (a reviewer's libwebp, one thread: 440 ms for v3's 24 images, 510 ms for v4's). Decoded
  memory on the GPU is unchanged. **Unmeasured until the owner's Costs run**: the phone itself.
- **Brightness of the near ground, old pack against new** (the same views with both on the rig, build 1133
  against 1134 with the shipped file; mean 8-bit luma of the picture's lower half, new over old, `walk` then
  `feet`):

  | material | view | new / old | |
  |---|---|---|---|
  | sand | desert dune | 1.005, 1.008 | |
  | sandstone, the level shelf in the sun | desert start | 0.956, 0.976 | the outlier among like for like |
  | sandstone, a cliff in shade | desert cliff | 1.005, 0.986 | |
  | sandstone, a cliff in the sun | desert cliff2 | 0.957, 0.951 | |
  | dried mud | desert playa | 0.979, 0.976 | |
  | dry earth | desert hard; snow bare | 1.019, 1.016; 1.015, 1.012 | |
  | grey rock | snow rock (a face) | 1.000, 1.007 | |
  | snow | snow start; snow snow | 1.019, 1.020; 1.021, 1.020 | |
  | forest floor | jungle floor; bare; start | 1.023, 1.031; 1.030, 1.038; 0.998, 0.994 | |
  | prairie ground | prairie bare; start | 1.017, 1.020; 1.009, 1.012 (`game` 1.002) | |
  | **the Prairie's rock** | prairie rock | **1.285, 1.297** (`game` 1.229) | another material, see below |

  So like for like the near ground is within 4 % of what it was (5 % on the sandstone in the sun; in linear light
  that is 10 to 12 %). **The Prairie's rock is the exception and is meant**: it was the Jungle's dark wet rock and
  is the grey rock now, a quarter to three tenths brighter, which brings it level with the land around it (a
  verifier: the near rock was 0.27 to 0.32 against 0.38 for the land past the pack's reach, now 0.36 to 0.39; the
  dark disc round the player is gone). The same outcrop drawn with layer 6 by a scratch build (`take[6] = 4` left
  out): 1.026, 1.035, a dark mossy rock without a grid; kept for the Jungle, not for the Prairie. (Its `game`
  still was not taken: the run met its time limit.) The Jungle's own rock views (under water) are 1.001.
  The pictures are also **calmer**: the spread of L* over the ground fell on the sandstone (8.9 -> 5.3 on the
  shelf, 10.3 -> 5.2 on the sunlit cliff, 9.2 -> 7.1 in shade), the sand (4.6 -> 3.6), the mud (12.8 -> 10.5), the
  Prairie's ground (3.2 -> 2.0) and the Snow's rock (6.1 -> 4.9), and is as it was elsewhere: the old pictures'
  fat dark lines and inked shadows are what went.
- **What the stills show and what they do not.** By eye, old over new at every view (`walk`, `feet`): clearly
  more real are the Desert's shelf (smooth pink slabs with fat shadows became cracked sandstone), both cliffs
  (the inked smears of a photographed cliff's own shadows became a rock face with thin partings), the dune, the
  playa (the doubled dark lines went), the hard ground and the Snow's bare ground (dark blots and straight seam
  lines went), the snow (the grid of lines went), the Snow's rock (cracked clay became fractured rock) and the
  Prairie (no leaf stamps, no cobbles). **Different rather than better at the rig's levels**: the forest floor
  (the repeating leaf is gone; what shows is irregular two-tone patches, not litter one could name) and the
  Prairie's ground (plain). And the rig cannot show the phone's near ground: see `ground-look.js`'s head. With
  `?nogov` a still is drawn at 962 x 432 and stretched, on the pack's levels 2 to 4; the phone draws 546 to 1093
  rows, 0.9 to 1.9 levels finer near the player, trilinear, and v4 differs from v3 most in exactly those levels
  (relief of the normals at level 0, a reviewer's measure at a 35 degree sun: sand 15.9 % against v3's 4.5,
  sandstone 17.5 against 1.7, mud 14.7 against 6.7). So close-ups were taken too (`near` with `&res=0`: level 0
  on the rig's screen, the old pack beside for the Desert, the Prairie's ground and the Snow's bare ground). In
  them: the sandstone is a gritty cracked surface where the old was smooth slabs with shadow gullies; the sand's
  ripples are finer and sharper (the old showed a cross-hatch of blots and a straight seam); the hard ground and
  the Snow's bare ground lost straight seam lines and painted tufts; the Prairie's ground is straw and twigs on
  soil where the old was maple leaves; the Prairie's rock is a crisp jointed slab. Less sure: on the playa the
  scan's dense fine cracks lie under the land's own drawn cracks (the shader's, the same with both packs), busier
  than the old; the forest floor at level 0 is overlapping leaves one can recognise, but flat, in two tones (the
  transfer keeps the land's green); the jungle rock at four to five times magnification shows its single-texel
  lichen specks as blocks, nearer than any game camera comes. Nothing in them is broken: no seam, no grid, no
  relief the wrong way up. (The angular pale patches on the Snow's bare ground are the land's own paint, there
  with both packs.)
  **So the first few metres on the phone are the owner's to judge**, against `?ground=3` at the same spot: sand,
  sandstone, playa and the Prairie's ground first.
- **Colour** (CIELAB on the same stills). The sandstone scan is more orange than the picture it replaces, as the
  far mesas are (which have no pack); with its saturation taken down (`albedo_sat` 0.80) the rock near the eye is
  still **10 to 16 % stronger in colour and 6 degrees more orange** than it was (chroma 17.4 -> 19.8 on the cliff
  in shade, 18.9 -> 22.0 on the shelf, 27.0 -> 29.7 on the sunlit cliff, where the hue moved 1.5 degrees). Left
  there for the owner's eye in the colour round, not matched further. Elsewhere chroma moved by 1.6 or less
  (sand +1.1, mud +0.9, forest floor +1.0 to +1.6, snow and grey rock down by under 1). The Prairie's ground
  turned 4 to 9 degrees from brown toward olive (hue 94 -> 103 without the grass), the leaf litter is tinted
  toward the old brown; under the forest's roof the land's own green still leads (the shader's transfer), so the
  floor reads olive, as before.
- **Known limits, left as they are** (each would need the shader, which this round did not touch):
  - *Sandstone lies flat and stands as cliffs with the same tile.* Beds give a cliff its layers and a rock shelf
    stripes. The beds are now mostly relief and thin partings with a little tone (`bedding ... 1.6 ... tone 0.6`):
    on the Desert's opening shelf they read as long cracks all running one way, and a cliff has less layer
    contrast than the old photograph of a cliff had. The mend is a slot of its own for walls (`wallMode`), not a
    better picture.
  - *The Prairie's open ground is plain beyond a couple of metres* (its straw is fine detail; the mips average
    it away). Right material, little to look at; the grass covers most of it in play.
  - *The Jungle's rock is hardly ever seen dry*: in its home only the rims of the lakes' bowls are rock (0.06 %
    of the cells), under water. It was looked at on the Prairie's outcrop with a scratch build that leaves the
    Prairie on layer 6. Laid 2 x 2 (life size) its cracks came back every 2.1 m as a grid; it is laid once now.
  - *The grey rock has straight joints* (the scan's own): on the Prairie's level outcrop they can read as laid
    slabs. On the Snow's valley sides, upright, they read as beds.
  - The Prairie's ground and the forest floor are laid at about twice life size (1.75 m and 2.0 m of scan on a
    3.6 m tile), for something to show at the distances the game's camera keeps; from 0.7 m the straw reads as
    chips.
  - Only the Prairie has `game` camera stills; the other places were judged from `walk`, `feet` and `near`.
  - Layers 1, 2 and 5 are laid 2 x 2 and so repeat every half tile; no still shows a grid (the shader's warp).
  - The seams between a cliff's facets in `wallMode` are the shader's, as before.
- **The tools** (`tools/aaa/`, Python with numpy and Pillow; nothing of them ships):
  `python3 -I tools/aaa/ground_build.py tools/aaa/ground_v4.json <empty work folder> <out.bin>` fetches the scans
  (`ground_fetch.py`: Poly Haven and ambientCG only, https only, **every file held to the sha256 pinned in the
  recipe**, a zip's pictures alone written out), prepares four of them (`ground_v4_prep.py`: sandstone de-lit and
  bedded, snow cleaned and ridged, jungle rock healed and mossed), builds (`pack_ground.py build`: resample with
  wrap-around taps, `cavity`, de-lighting, the WebP's colour loss undone ahead of the encoder for the normals;
  fails on a seam or a normal of the wrong sign) and checks the file read back. Run from an empty folder with
  fresh downloads it gives the shipped file byte for byte (`_pack_sha256`; with the versions in `_built_with`),
  and run a second time over the same folder it gives it again; a reviewer's own rebuild, in another folder, of
  the candidate before the last was byte for byte mine too. (On this one machine: other versions of Pillow or
  libwebp may encode differently, hence `_built_with`.) `pack_ground.py` also has `sheet` (every map, lit, tiled
  3 x 3), `check`, `extract` and `selftest`.
  `tools/tests/ground-pack.test.mjs` (127 checks, no GPU): the layer table; the two facts that make the Prairie
  need it (pinned: `CROWN_STYLE`, and the shader's whole choice of material as one hashed text); the shipped
  files; the recipe and the pack held to each other by two hashes (`_pack_sha256`, `_recipe_sha256`: a recipe
  edited without a rebuild fails); and **the real `loadAAAPacks` on a stub device**, both ways of handing the
  pack to the GPU, four places, both packs: which layer lands in which tile, one file asked for, what is
  decoded, what is reported. Twelve deliberate breakages of loader, shader, style table and file all fail it.
  `tools/tests/ground-look.js` (rig): the same views of each material before and after; cameras `walk`, `feet`,
  `game`, and `near` (0.7 m over the ground; with `&res=0` the pack's level 0 fills the rig's screen).
- **What the four reviewers and their verifiers changed** (loader, tools, picture, phone; each finding checked by
  a second agent): the loader's silent fall-back to v3 taken out and the loaded file reported; the unit test
  rebuilt round the real loader (11 of 12 breakages had passed the first one); sha256 pins on every download
  (ambientCG serves its zips through a redirect to a storage host); the build made able to fail; the jungle
  rock's grid; the sandstone's saturation and stripes; the leaf litter's lost brown; roughness held to the old
  pack's so that no place takes the specular branch more than a few points oftener; and the sentences above about
  brightness, load cost and what the rig's stills can show, each first written more favourably than the
  measurements allow.
- **Left for the next part** (the lighting and colour half; it needs the owner's eye, so nothing was changed):
  the rig's stills are not over-bright by the numbers (mean about 100 of 255, 99th percentile 222 or under), so
  the tone curve was left alone; what reads as "cartoony" is more likely saturation and the painted land colour
  than exposure. For speed, noted in passing: the far trees' impostor cards are 13.1 % opaque, the rest of each
  card is drawn for nothing.

## The Jungle's speed, round 3: leaves lit once, plants read once (2026-12-14, build 1135, after the owner's report on build 1133)

The owner's Costs report of build 1133 in the Jungle is kept whole in `tools/workflows/phone-1133-jungle.txt`. The
phone held resolution 6, plants 3, far 3, clouds 3, simulation 2, particles 0; on the ground the frame took
46.62 ms against a budget of 33.4. The parts by what leaving each out saves: land 32.75 ms (the land's own pixels
and what it hides: it is the floor every other part's pixels are tested against), trees 24.19, plants of all kinds
22.76, clouds 12.74, leaf cards 7.72 +- 0.19, trees from afar 5.39 +- 0.42, tree shadows 4.91 +- 0.98, flowers 1.29,
sky 0.86, far groves 0.63. Hovering 300 m: 45.59 ms, trees from afar 6.64, shadows nothing measurable, leaf cards
0.41. The sharpness sweep gives the picture's pass as 21.8 ms + 14.2 ms a megapixel: two thirds of it does not
shrink with the picture, so it is work a plant or a corner, or pixels hidden behind others.

- **What the phone does with a shader that may discard** (from the open driver's source, Mesa's freedreno/turnip,
  which documents the chip's depth modes: [lrz.html](https://docs.mesa3d.org/drivers/freedreno/hw/lrz.html),
  [MR 5298](https://gitlab.freedesktop.org/mesa/mesa/-/merge_requests/5298),
  [MR 25345](https://gitlab.freedesktop.org/mesa/mesa/-/merge_requests/25345),
  [Igalia on LRZ](https://blogs.igalia.com/dpiliaiev/adreno-lrz/)): a fragment shader that can `discard` and writes
  depth runs before its pixel's depth test (early coarse test only, then the shader, then the fine test), and
  writes nothing into the coarse depth. So leaf cards hide nothing from each other: each card's pixels in front of
  the land and the trunks are lit in full, then most are thrown away. The phone runs Qualcomm's own driver, not
  Mesa, and Qualcomm's Snapdragon game developer guide (as a reviewer quoted it) is blunter: early depth rejection
  is off for any shader that uses discard. Mesa's turnip also notes that Qualcomm's driver turns the coarse test
  off for a depth test of 'equal'. Only a shader without discard is sure to be tested before it runs.
- **Counting it** (`tools/tests/frag-census.js`, new, with `tools/tests/keep-pipelines.init.js` and
  `tools/phys.cjs --init`): one frame of the game replayed with each pipeline of the picture's pass swapped for a
  stand-in that counts the pixels its fragment shader runs on, in the phone's way (a part that discards and writes
  depth counted against the depth of the parts that do not) and the ideal way (every pixel against all drawn before
  it). At the Costs spot, the phone's picture (1162 x 644, 748,328 pixels), its levels, the let-go settled:
  | part (build 1134) | pixels shaded | of which a pixel's nearest | draws |
  |---|---|---|---|
  | leaf cards | 2,073,721 (2.77 pictures) | 254,299 pixels touched; ideal order 1,346,691 | 8 |
  | solid plants | 693,484 | 307,695 | 25 |
  | flowers | 208,151 | 180,701 | 22 |
  | land | 153,567 | 153,566 | 1 |
  | trees from afar | 87,782 | 16,840; ideal 30,720 | 92 |
  | tree shadows | 1,470 | 305 | 117 |
  From 300 m up the far cards are the pixels: 3,637,224 shaded (4.86 pictures) on 278,973, ideal 1,538,493; the
  shadows 818,421 on 150,498.
- **A flaw in this round's first counts.** The plants' level sets how far trees are let go (`treeLetGo` 2 at plants
  3), but the engine eases toward it over about a second (`Plants.glide`), and the census tools counted two to five
  frames after setting the levels: let-go about 1.35, too many groves, too few far cards. `frame-census.js`,
  `frag-census.js`, `quad-fill.js` and `view-share.js` now wait for the settled value (`settle()`) and print it. Settled,
  at the Costs spot: 3,887 trees as meshes, 34,407 far cards, 34,546 shadow quads.
- **What was done** (each has a switch that gives the old way, for the phone to weigh it):
  1. *Plant facts* (`?facts=0`). Every plant's vertex shader read the fields at its foot (height, soil, burn, shade,
     wind, marks, paint, gravel, moisture: 12 texel loads, the height bilinear) at every corner of its mesh: a
     broadleaf's 184 triangles read them 552 times. Now a compute pass (`PLANT_FACTS`, run before the picture's
     pass) reads them once for each plant about to be drawn and writes a row of 96 bytes; the solid and cutout
     pipelines take the rows as their instance buffer. The trees cut by the Sword keep the old form (few, and their
     rows are their own). The values are the same texels read the same way, so the picture is the same to the bit.
     The pass has its own stopwatch, `pass: plant facts`, in the Costs report.
  2. *Nearest first* (`?nearfirst=0`). The solid plants (trunks, limbs, solid crowns: nothing that discards) within
     250 m are drawn a chunk at a time, nearest chunk first, so the depth test takes what a nearer trunk covers
     before it is lit. Farther chunks are joined into one draw as before (each chunk on its own cost 98 draw calls
     more from 300 m up).
  3. *Far trees, the fourth corner* (`?farflat=0`). A far tree's card is a strip of four corners; its two triangles
     take their flat values (colour, light, the air between it and the eye, the view cell) from their first
     corner. Corner 3 is first in no triangle, whichever way the first corner is read (Vulkan's, the phone's: 0 and
     1; the WebGPU spec's text: 0 and 2), so it now stops once its place is known: the sky's picture and the clouds
     are read a quarter less. (Stopping corner 2 too would halve them on the phone, but could draw wrong trees on a
     browser that takes the spec's reading: a reviewer's catch.)
  4. *Leaf cards lit once* (`?cover=0`). The leaf cards are drawn twice. First with a shader that only decides
     whether the pixel is leaf (the same texture read and cut-off as before) and writes the nearest leaf's depth,
     no colour; its vertex shader stops at the place (a pipeline constant, `COVER_ONLY`: no colour, air or clouds).
     Then with the full shader, depth tested for equal and not written, and no discard: the first pass has already
     decided, and a shader without discard is tested before it runs on any driver. The place is `@invariant` in
     both, so their depths agree to the bit. A leaf at exactly the depth of something drawn before it (the land, a
     trunk, another leaf) now wins that pixel; before, the first drawn did.
     The leaf cards' runs that near-first leaves apart are joined again where their rows follow on (they are not
     sorted, so splitting them gained nothing).
- **Proof of the picture** (`tools/tests/stills-exact.js`, build 1134 against this one, 1204 x 540): changes 1 to 3
  in their first form (corners 2 and 3 stopped, every chunk within reach on its own, both more than now): the
  Jungle's forest and 300 m views 0 of 650,160 pixels differ. The build as shipped, with 4: Jungle 300 m 0; Jungle
  forest 25 pixels (20 by 1/255, the largest 7/255; likely the invariant place rounding a few leaf edges otherwise,
  and ties at one depth now going to the last drawn; a lost leaf would differ by far more). Snow and desert at the
  start and 60 m up: 0. Prairie: start 0, 60 m up 3 pixels by 1/255. With all four switches off
  (`?facts=0&nearfirst=0&farflat=0&cover=0`): the Jungle's forest and 300 m views 0 pixels differ.
- **The census again, this build** (same spot, same levels): leaf cards' first pass 2,073,945 pixels, with a
  shader that reads one texel and decides; their **full shader 201,544 pixels** (was 2,073,721: ten times fewer,
  each pixel once but 2). Solid plants 601,494 (was 693,484: 13 % fewer, nearest first). Everything else the same
  to within a few pixels. From 300 m up nothing changes (there are no leaf cards). Draw calls in the picture's
  pass: 311 on the ground (was 280: the leaf cards' 6 twice, and solid chunks within 250 m on their own), 283 from
  300 m up (283). The forest still from stills-exact: 2,447,819 triangles sent, 374 draws -> 2,679,079 and 408
  (the leaf cards' triangles are sent twice; the first time their vertex shader stops at the place).
- **Not done, and why.**
  - *The shadows* (4.91 ms on the ground, nothing from 300 m up). On the ground almost no shadow pixel is drawn
    (349 in the whole picture: under the roof within 190 m the shader drops them, and beyond, the trees in front
    hide them), and 300 m up 45 thousand quads with 849 thousand pixels cost nothing measurable. So the cost is
    neither pixels nor the vertex shader as such; it is per quad that leaves the vertex shader and lands behind the
    forest (about 175 ns each: likely the chip running the corners again for every tile the quad touches). Doing
    each tree's shadow once in a compute pass (as the facts) would cut that; it moves arithmetic, not only reads,
    so it may not be exact to the bit. Next round, with this report's answer to whether the facts helped.
  - *The far cards' squares fitted to the tree* (a reader's design: each impostor cell's safe box made at load
    from the uploaded pack; a third fewer card pixels). Not exact to the bit (the rasteriser rounds moved corners
    differently); waits for the phone to show the cards are pixel-bound.
  - The readers of the leaf cards, the solid plants' view cull and the simulation and clouds did not finish (their
    budget ran out); the census above covers the leaf cards; the other two are open.
- **In the Costs report** the facts pass has its own line, `pass: plant facts`, counted in the picture's group
  (the reads it does were the picture pass's before). With the leaf cards left out by the Costs run, plants that
  have nothing but leaf cards get no rows either, so the leaf cards' line weighs their facts too.
- **Reviewed** by two agents, one for the logic and one for the WebGPU spec and the phone's driver; what they
  changed is in 3 and 4 above, and `destroy()` frees the two new buffers.
- **Phone switches added**: `?facts=0`, `?nearfirst=0` (not `?near=0`: that is the land's fine grains, build 1053; the
  first form of this round used it and the all-off check caught it), `?farflat=0`, `?cover=0`. New tools: `frag-census.js`,
  `keep-pipelines.init.js`, `quad-fill.js`, `view-share.js`; `phys.cjs --init <file>`.

## Sand runs down the face and skips off the crest (2026-12-13, physics-gpt, build 1124)
A slide used to put motes up to a metre above the face, already at wind speed. In a crosswind they covered the dune
in a pale sheet. The sand in the fields could move downhill while the grains all went the other way.
- **The bed** (`src/gpu/wgsl/sim.js`): the slope at rest stays 0.66. Once running, 0.51 from 0.57, with the old grip, paired
  transfers and limits. A slide and a runner kick fines out of the bed into the air. The five heights the wind already
  reads pick out a sharp lip. More sand lifts there and in moderate gusts, same threshold on the flat and same storm rate.
- **The grains**: the four heights read for contact give the slope too. A low start down the face, a kick away from the
  foot, shorter hops as speed is lost unless the wind feeds them. Smaller streaks, flecks of light and shade, fewer
  births far off, leaving room for other kinds. Same passes, schedules, buffers and texture reads in the code.
- **Rig** (`tools/tests/sand-motion.js`, SwiftShader, 816 x 384, turns of 4, `&nogov&nofolk&nostream&unroll=0`,
  old -> new): on the desert ridge at step 12, 55 -> 600 grains in view without a power (1.11 -> 8.04 m3 airborne
  over the window). In the lab's 10 m/s crosswind, grains within 35 cm of the surface 2839 -> 16386 with 57720 -> 23819
  in all. After a 38 m/s gust and 1.2 s to settle, bed plus air changed -0.0177% -> -0.0176%.
- **Timing**: lab medians in ms/run, sand and snow 320 -> 193, particles 172 -> 139, particles air 64 -> 52,
  picture 1172 -> 1145. On the ridge, respectively 3341 -> 3221, 141 -> 172, 28 -> 46 and 2598 -> 3146.
  Desert draws and particles came out dearer. Only three pictures each, the old desert run overlapped unit tests,
  and even the lab's times varied widely. No phone speed inferred.
- **Checks**: looked at both sets of pictures, no GPU errors. Nine suites and unroll pass, `vs-count` unchanged
  (32/52/28 against af06ecd). `?place=desert&at=dune` starts on the test crest, add `&sand=0` for the old shaders.
  Still wanted: S23 Ultra BIOMES COSTS for both settings, including the sand and snow form kept. Not measured on the
  phone, no long-run dune migration or all-powers check.

## The powers' rings carry spray, powder and leaves (2026-12-13, physics-gpt, build 1125)
A ring passed before new grains could pick up speed. It raised tan dust on snow and left round blue clumps on water.
- **The push** (`src/gpu/wgsl/sim.js`): the rings already sent by Slam, Gust, strikes, bursts and releases launch
  what they hit out and up. Low lifted water breaks into falling drops. Cold ground throws powder, damp roots hold
  dust, grass loses some height, crowns and flowers shed leaves and petals. Thinned dense leaf births after the
  first pictures hid the player. Water flows out under the old stability cap. The strongest ring drives a short gust
  on the coarse wind field (one spare uniform lane, `gpu/sim.js`). No extra passes, loops or texture reads.
- **Rig** (`tools/tests/power-impact.js`, lab, 816 x 384, turns of four, 10 m Gravity Slam, old -> new, within 30 m):
  pond at 1/3 s, small splash drops 0 -> 3666, fastest wind 3.21 -> 6.99 m/s. Another 1.4 s on, 0 drops and 3.22 m/s.
  No lone half-metre water spikes at either sample. Tan dust on snow 1385 -> 0. After the meadow hit, leaves
  25019 -> 8608. SwiftShader medians ms/run: wind 2.00 -> 1.83, water flux 31.71 -> 29.26, flowers 55.69 -> 44.80,
  particles 225 -> 172, picture 1367 -> 1288. Even unchanged stages varied widely. No speed claim.
- **Checks**: inspected six picture pairs, no GPU errors. `?impact=0` matches 1124's shaders. Nine suites, unroll,
  powers and powers2, vertex counts 32/52/28 unchanged. No phone timing, repeated-cast stress or all-powers pass yet.

## The surge carries its ripples and breaks over the bed (2026-12-13, physics-gpt, build 1126)
A fast shallow surge looked much like a still pond. The pack's waves and caustics also slid by local velocity
times the whole time played, stretching across neighbouring currents.
- **Water** (`sim.js` and `painted.js` in gpu/wgsl): carry ripple height and vertical speed from upstream out of
  the four neighbours in hand, a quarter cell at most, less on longer steps. A current outrunning shallow waves
  raises broken crests and foam. Nearby spray skips out of fast shallows. Running water wets even thin margins,
  colours with stirred sand and leaves a blue-grey slush line on snow. Pack waves travel by accumulated wind.
  Same solver for depth, steps and buffers. Cut the first trial's stripes and wave strength. Sharing the ripple
  reads with foam saves two texture samples per water pixel.
- **Rig** (`tools/tests/liquid-motion.js`, lab with prairie paint, 816 x 384, turns of four, before -> after):
  10 m surge on the dune at 0.6 s, ripple cells over 1 cm 0 -> 1912, water in the test square 145.66 -> 145.70 m3.
  Another 0.87 s on, peak flow 5.82 -> 5.76 m/s. On snow, two cells over half wet left with less than 12 mm
  of water, up from none. No ripple hit the 25 cm stop in the six samples.
- **Times** (SwiftShader medians, ms/run): fine detail 47.37 -> 36.66, ground 165.72 -> 115, particles
  176.79 -> 101.16, picture 3290 -> 2329. The previous trial drew in 3985 and even unchanged water flux varied
  30.48 -> 20.74. Six pictures each, large machine variation, no speed claim.
- **Checks**: looked at all six pairs, zero GPU errors. Nine suites, shore, waterball and unroll pass, vertex
  reads 32/52/28 unchanged. `?liquid=0` matches 1125. S23 Ultra BIOMES COSTS, prolonged floods and long sessions
  unmeasured. The sand tint represents local stirring only.

## The air keeps some of the whirl (2026-12-13, physics-gpt, build 1127)
The funnel carried nearly the whole pool up in one bunch, much of it dust even on the meadow. Let go and
there was hardly any turn in the air below. A small puff of mist kept its launch speed its whole life.
- **Wind** (`gpu/wgsl/sim.js`): push the surrounding air towards a limited turning speed. Converging air and
  uphill slopes lift, the back of the gust comes down. Neighbouring particles ride the same rolls, with some
  flutter. A gust lifts powder and fines, roots and wet ground hold back dust. Limit petals and brush dust in
  the funnel. Small mist puffs yield to the weather after their throw (`game/powers.js`). No extra steps,
  buffers or texture reads.
- **Rig** (`tools/tests/air-motion.js`, lab, 816 x 384, turns of four, within 30 m, old -> new): meadow whirl
  at 28 steps, dust 33713 -> 629, leaves 2147 -> 9158. 13 steps after release, peak tangential air speed
  2.96 -> 7.37 m/s and particles circling above 6 m/s 2228 -> 16216. After the dune gust, grains over 3 m
  above the initial bed 354 -> 914. Little change to see in powder against snow. Mist unit test against a
  headwind, after 8 s 24.8 m forward -> 5.0 m back.
- **Checks**: looked at six pairs, no GPU errors. SwiftShader medians ms/run wind 2.65 -> 2.67, particles
  171.52 -> 177.45, picture 1995 -> 1965. Nine suites, unroll, powers, powers2, whirl and mist carry pass.
  Vertex reads 32/52/28 unchanged. `?air=0` for 1126. No phone timings or smoke plume picture yet.

## A gust through the crowns (2026-12-13, physics-gpt, build 1128)
Wind put all the tree litter into a layer a few metres off the ground. Twigs did not fly at all.
- **Foliage** (`gpu/wgsl/sim.js`, `particles.js`): distinguish leaves torn from the canopy from those on
  the ground. The last two hundredths of a leaf's own number give a broken twig under a sharp shock or
  high wind. It spins, falls faster, skips on landing and floats with the current. Leaves slip from side
  to side as they fall. Smaller leaves and petals turn dark and light. Forks and pointed leaves use the
  existing cards, with sizes counted by the governor too. No new slots, passes or texture reads.
- **Rig** (`tools/tests/plant-motion.js`, 816 x 384, turns of four, before -> after): 34 m/s for 11 steps
  over the lab canopy, 1226 leaf slots used both ways, 0 -> 25 of them twigs. Foliage over 4 m above the
  original surface 0 -> 828. The 18 m/s gust in the daisies snapped none. In the desert grove
  (`?place=desert&at=palms`), 904 slots both ways, 0 -> 20 twigs and 0 -> 647 pieces over 4 m.
- **Times**: SwiftShader lab medians ms/run particles 184.86 -> 193.48, flowers 54.68 -> 52.84,
  particles air 52.63 -> 77.93, picture 2317 -> 2259. Four draws. In the grove particles 112.1 -> 99.35,
  particles air 34.39 -> 41.19 and picture 5031 -> 4698 for just one draw. Check particles air on the phone.
- **Checks**: inspected paired shots, no GPU errors. Nine suites and unroll pass. Vertex reads unchanged
  32/52/28, `?plants=0` matches 1127. No S23 Ultra numbers yet. Crown positions are estimates from the canopy field.

## The white-robed swordsman (2026-12-14, physics-gpt, build 1145)
The owner supplied Chinese_Swordsman_AllAnims.glb and asked for a different flight animation.
- Packed the 24 joints and just Idle, Walk, Run, Sprint, Jump and Landing. Takeoff, hover, glide,
  bank and fast flight come from the rest pose, airspeed, climb and turning. The robe spring moves
  the hem, long sleeves and hair. The ten casting gestures light the hands, then fade on release.
- The asset is 10,637,525 bytes compressed. One skinned draw per view, 28,494 / 14,000 / 3,959
  triangles by screen height. Keep texture seams close up. At distance use baked vertex colours
  to avoid purple streaks where the islands joined. One extra draw during a cast or fast glide,
  in the same pass. Equipment follows the palm. No extra simulation stages. `?hero=0` skips the pack.
- Compared build 1144 and this one with `tools/tests/wardrobe.js` at 1080 × 720. Six paired views,
  SwiftShader median ms per run for picture 3399.24 -> 3372.32, clouds draw 168.93 -> 164.39,
  clouds step 4.78 -> 4.14. Inspected all three meshes, movement, casting and a prairie pose film.
  No GPU errors. Nine suites plus unroll, ground-pack, traveller, powers and powers2 passed.
  Terrain vertex reads unchanged at 32/52/28. Phone frame time and memory headroom still unknown.

## Mobile movement (2026-12-15, physics-gpt, build 1146)
- Ground contact follows the destination with the nearby GPU probe correction. Firmer stops and reversals,
  softer sprint starts. Keep the original ice, bend, swimming and flight controller. The camera checks
  ridges and eases out of obstructions. Fast flight sweeps across intervening cells.
- Three geometry and three-mesh-bvh on a 3 × 3 set of 32-cell chunks. One worker builds, the game checks
  candidates against live height and cuts. Old data expires when the window moves. No new pass or draw.
  Mobile DPR capped at 1.5 beneath the pixel cap. `?physics=0` restores motion, `?bvh=0` skips the worker,
  `?collisionDebug=1` times tree traversal in around.collision.report(), also timed in Costs.
- Lab 640 × 320, two views, 9 tiles loaded. Draws 8/10 both ways, observed no image change while still.
  SwiftShader mean picture 1709.94 -> 2118.89 ms, to screen 20.75 -> 24.94. Variable software load.
  Nine suites, flight across maps, ground pack, collision, unroll passed. Vertex reads unchanged 32/52/28.
  No GPU errors. The S23 CPU and GPU costs remain to be measured.

## Terrain and biome transitions (2026-12-15, physics-gpt, build 1147)
- Blend exposed rock by steepness, elevation and local breakup. Dry the upland grass, show bands and
  steer the existing normal map along cliff faces. Thin snow clings less to steep low slopes.
  Fade detail normals and the near noise tap from 82 to 157 m. No new textures, passes or draws.
- `?terrain=0` or `?phase=1` for the prior terrain, `?lod=low` limits the whole quadtree to a
  27.5 m first reach and fades normals at 44 to 88 m. A first attempt at per-level reach changes
  opened seams at low resolution and was removed. The tested reach ratios stay intact.
- Two lab views at 640 × 320. Seen the exposed slope beneath the snow. Draws 8/10 as before,
  SwiftShader picture mean 2118.89 -> 1809.73 ms, not a phone estimate. Nine tests plus collision,
  ground pack, unroll pass, no WebGPU errors. Terrain loads unchanged 32/52/28.

## Phase 3 · foliage and compatibility (2026-12-15, physics-gpt, build 1148)

- WebGPU retains its interactive biome species, field sampling, grouped instanced draws and impostors. Added a conservative projected bound per plant in the existing facts step, earlier retirement of tiny tree shadows, and denser small plants. Skip the new bound for bent space. Compare ?foliage=0 or ?phase=2.
- ?webgl=1 or missing WebGPU starts a reduced exploration mode. Shared movement, terrain worker, touch controls and rig. No simulation powers, dynamic world streaming or GPU benchmark in this mode. InstancedMesh2 handles trees with BVH, three render levels, two shadow levels, and a single far card. tools/tree-lods.mjs adds generateLODs around ez-tree's generator at build time. ?lod=low reduces reach and terrain resolution and skips shadow rendering. Base MSAA off, DPR capped at 1.5. Larger shared JS chunk, no second renderer running on WebGPU.
- npm run models:mobile scans site/assets for GLBs and writes to site/assets/mobile with Meshopt and 1024px WebP. MODEL_TEXTURE=ktx2 requires KTX-Software. No source GLBs currently in the game. Verified the CLI on a synthetic GLB. The packed rig is unchanged.
- 9 suites + 3 checks passed, vertex reads unchanged at 32/52/28. Prairie, 640x320 SwiftShader, same 160/148 draws and triangle counts in ground and hill pairs. Picture mean 3643 to 4016 ms, particle sim 140 to 149 ms, cloud draw 67 to 74 ms, screen 15 to 20 ms with other checks running. These software timings cannot predict phone cost. GL screenshot inspected at 960x480 on a 640x320 viewport. Check S23 costs on device.

## Phase 4 · airborne detail (2026-12-15, physics-gpt, build 1149)

- ?fx=0 disables the new layer. ?weather=storm forces local precipitation for comparisons, including WebGL2. Use snow for flakes, prairie for rain. The WebGPU game also samples local precipitation from the simulation. The exploration mode has no dynamic storm simulation.
- Quarks WebGPU mobile BatchedRenderer seeds one deterministic 4 KiB instance buffer at build time. Native WGSL animates the volume with wind, settling, motion and speed at runtime in the existing pass. No second renderer, no extra texture samples. WebGL2 uses Quarks GLSL batches live. Only the WebGPU library accepts the mobile profile, so GL emission is bounded explicitly.
- The budget uses work time under the game's 30 Hz cap and counts missed deadlines. Above 22.2 ms of sustained work, density drops down to 25%. It recovers slowly with headroom. Only cosmetic emissions change. Movement and simulation are independent.
- 9 suites plus 4 checks passed including adaptive budget, deterministic seeds and 32/52/28 unchanged terrain reads. Ground/hill test flight in storm 640x320 from build 1148 added one draw (9/11 to 10/12), 1188 triangles. SwiftShader picture mean 1873 to 2028 ms, particle simulation 124 to 112, clouds 45 to 46, screen 27 to 33. No GPU errors. Also checked GL rain at 960x480. Phone timings pending.

## Phase 5 · phone clarity and filmic output (2026-12-15, physics-gpt, build 1150)

- The phone recording on 1148 showed coarse silhouettes and scattered pixel-sized tufts. The 1.5 DPR cap was compounded with the old 80% starting scale and 50% minimum. Start at 100% of the capped canvas, prefer resolution over distant detail, keep a stable output canvas and reset old quality memory. The adaptive floor is 68% on touch devices. Cloud marching retains its prior budget. ?crisp=0 restores the old scale table, grass and smoothing. The correction ships on all phone links.
- Taper blade highlights as their projected width falls below a pixel, shorten the outer tuft ring from altitude and suppress high contrast isolated pixels using the existing four neighbours in the output shader. No extra pass. ?sharpen=0 disables this reconstruction. ?pp=0 bypasses bloom, grading, sharpening and filmic mapping, retaining display transfer and visual gameplay cues.
- WebGPU reuses the existing AgX path. Apply the 1.65 luminance threshold at half resolution within the existing downsample. No extra target. Screen shafts and flare are off in this profile. WebGL2 uses one postprocessing EffectPass for mip bloom and AgX with multisampling off when floating point colour targets are supported. Checked GL both ways. ?phase=4 retains the previous film treatment.
- 9 suites and 5 more checks passed, terrain reads unchanged at 32/52/28. Software GPU prairie at 858 × 400 CSS pixels, 1287 × 600 canvas, starting scene 1028 × 480 to 1286 × 600. 56% more pixels initially. Air/field draws 198/142 to 219/149 with finer projected detail. SwiftShader means during overlapping checks, picture 10524 to 5799 ms, cloud draw 398 to 223 ms, screen 178 to 113 ms. These timings are unsuitable for estimating hardware performance. Confirm Costs on the phone.
- tools/colab/biomesss-particle-wind.ipynb runs offline reference and validation for pollen, precipitation and canopy shielding over the four checked-in maps. Reduced NumPy smoke test ran 12 cases. GPU and Colab billing untested. No runtime data imported.

## Prairie flyover · 2026-12-15 · physics-gpt · build 1151

- The 1150 S23 Ultra report settled at resolution 6 (0.23 MP), plants and far 3, simulation 2, clouds 3. All-on work normalized to the fastest clock was 18.46 ms on the ground, 21.22 ms at 300 m and 20.13 ms in the storm. The earlier report counted four intervals above 50 ms in 10,178 frames. It could not establish a 30 FPS lock. Costs now also summarizes measured game cadence, p95 frame interval and late frames in all-on blocks at each location, excluding block transitions and resolution sweeps.
- ?aerial=0 restores build 1150 vegetation and reconstruction. Same 1.5 DPR cap, governor, cloud budget and passes. Vary grass blade length and bend, narrow distant tufts and hand over to mip-filtered ground grain by altitude and screen footprint. Reuse sampled noise for swales in place of the four exponential patch weights. The final pass uses its existing four neighbours for leaf edges when upscaling.
- Oak boughs use a deterministic leaf, normal and coverage layer in the existing v3 atlas, made at load. Inner shoots fill the fork and the middle distance oak splits its spherical lobes. Near mesh 473 triangles either way, mid 170 to 165. Fuller coverage may shade more pixels. No extra texture slots or per-frame buffers.
- 9 suites and 6 additional checks, terrain vertex loads unchanged at 32/52/28. Prairie rig at the reported governor levels with camera and weather held matched, without folk or streaming. 762 × 302 scene, 1122 × 447 canvas. Triangles for the 18 m view 414977 to 392721, at the oak 474610 to 458283, 36 m 293580 to 260305, 300 m 197965 to 197910, at ground level 478677 to 475601. Draws 166/141/131/113/139 to 165/142/124/113/138. Mean software GPU stage ms, sim clouds 22.82 to 17.76, sim particles 109.26 to 106.68, clouds 66.67 to 70.98, picture 2044.25 to 2580.08, to screen 57.74 to 71.84, glow and sun beams 1.69 to 2.64. SwiftShader is a software check. The phone determines the 30 FPS result.

## Restore the prairie view · 2026-12-15 · physics-gpt · build 1152

- Reverted WebGPU terrain, trees, grass, texture loading and terrain LOD to d2e79ef (1145). Removed the replacement oak atlas, early airborne tuft fade and isolated-pixel filter. Restored the original default AgX, glow and sun treatment. Kept the pp=0 bypass, movement, weather, WebGL2 compatibility and Costs cadence report.
- The 1150 phone report showed the 1.5× capped 1124 × 447 canvas reduced again to about 764 × 302. On a capped touch canvas up to 0.75 MP (the old 3 MP render budget at half scale), use optional detail cuts for the normalized work ceiling, and reserve resolution reductions for sustained saturation or repeated late frames. The untimed fallback still reacts to finish time. New memory version. ?restore=0 compares the former resolution policy only. Removed visual changes are in git history.
- 9 suites plus 6 checks passed. Vertex texture loads still 32/52/28. Paired software prairie views at the reported detail levels without streaming or villagers, comparing 1151 at 762 × 302 to the restored start at 1122 × 446. Air, oak, 36 m, 300 m, ground draws 165/142/124/113/138 to 173/149/113/119/140. Mean stage ms on SwiftShader, picture 2580 to 3621, cloud draw 71 to 111, screen 72 to 48, particles sim 107 to 118. Zero GPU errors. Higher resolution costs more and grass can still alias. Sustained frame rate and heat on the S23 require on-device measurement.

## Restore the earlier phone presentation and inspect the surface · 2026-12-15 · physics-gpt · build 1153

- Bringing the page into fullscreen after loading could stretch a stale target. Restored the browser scaling approach used before the mobile stages, now at each phone quality step, and the ACES response from 32b0ed9, before the AgX change. Preserved the 1.5 DPR cap. On a settled viewport change the main color, depth and glow targets and their bindings are replaced once. Cloud allocations stay fixed. No extra pass. ?direct=0 returns to 1152. ?aces=0 isolates tone. New quality memory version.
- WebGPU Inspector 8217806, local development only. Old test at step 2, 748 × 298 extended to 370 CSS pixels high, recorded 1032 × 410 inside 1122 × 447, 434 commands and no validation errors. Costs now logs the actual scene, output and CSS sizes per location. ?trace=1 adds Chrome user timing markers for Perfetto. tools/phys.cjs supports the direct canvas and --trace. tools/tests/picture-capture.js uses the Inspector standalone API after local initialization.
- 9 suites and 6 checks passed serially. The idle CPU timing check was above budget during concurrent software rendering. Vertex reads unchanged 32/52/28. Prairie at 18 m, oak, 36 m, 300 m and ground on SwiftShader, no GPU errors. 1152 readback baseline stretched from 1122 × 446 to a 1122 × 555 view. Direct canvas 1122 × 554 with the same viewport change. Draws 165/149/107/111/139 to 162/129/115/106/116. Mean stage ms for picture 3501 to 4422, clouds 88 to 95, particles sim 92 to 102 and screen 60 to 87. Different presenters, software timings only. Some grass aliasing remains. Check warm phone Costs for actual cadence and thermal effects.

## Restore the earlier wildlife · 2026-12-15 · physics-gpt · build 1154

- Restored the animal geometry, lighter coats and simpler animal fragment shading from c5ed818. Direct comparisons of the generated vertex arrays, indices and animal tables match that revision. ?wild=0 matches 1153 for those arrays and uses its flowers. Retained current lighting, culling and simulation. No experimental replacement antlers. The near four-legged mesh drops from 1627 to 1224 submitted triangles, birds and rabbits from 376 to 139. Far quadrupeds stay at 375. Each close flower clump has one cupped Kenney bloom for the same 12 petal triangles, source in notes/wildlife.md.
- WebGPU Inspector confirmed the preceding direct presentation fix at step 2 after the size change. The 1032 × 510 viewport and 1032 × 510 canvas match, with 418 commands and zero validation errors. The local Chrome trace contained both Perfetto user timing markers.
- Compared three 960 × 480 staged prairie deer views on SwiftShader. Identical draws 15/15/188. Mean software stage ms, picture 3092 to 3488, cloud draw 116 to 99, particle sim 102 to 85 and screen 137 to 186. Background work overlapped, no inference for phone speed. No GPU errors. 9 suites plus 7 checks passed. Terrain reads 32/52/28 unchanged. Still need warm phone Costs and the owner's impression of the older look.

## Wildlife study · 2026-12-15 · physics-gpt · build 1155

- Added /wildlife/ as an independent mobile viewer for the CC0 Quaternius stag, deer, wolf and horse. Removed unused clips and resampled the four retained actions. Models load on selection only, about 0.51 to 0.55 MB each. The separate WebGPU and WebGL2 viewer caps DPR at 1.5. None of its assets or code are required for the game. /wildlife/?webgl=1 selects WebGL2 for comparison.
- Checked all four models and four poses in local Chromium on both backends, landscape 748 × 298 and portrait 390 × 805, including pause, resume, rotation and reset. The game main chunk remains main.JA4Z4HRR.js as in 1154. Use the same 1154 prairie frames, checks and timings above. The viewer measures no in-game cost and the phone FPS remains unverified.

## Flight camera and traveller · 2026-12-15 · physics-gpt · build 1156

- ?pilot=0 restores the old camera, texture filtering, distance thresholds and poses. Eased in the chase view, retained the textured middle mesh for smaller silhouettes and adjusted the albedo mip bias. Relaxed the elbows, smoothed the bank response and kept sleeve motion off the wrists. Corrected the casting pitch and palm position. No extra passes or texture reads. The staged chase now uses 14000 triangles instead of 3959 for the player, close view remains 28494.
- Checked nine paired flight and ground poses at 960 × 492. Zero GPU errors. Median SwiftShader ms for picture 2905 to 2547, clouds 89 to 86, cloud sim 4.06 to 4.05. Software timing noise exceeds any expected gain. All 9 suites plus 9 checks passed, terrain reads unchanged at 32/52/28. Still need actual phone Costs during play.

## Village art and picture stability · 2026-12-15 · physics-gpt · build 1157

- The 1155 full-screen S23 Costs report held resolution step 0 at 1234 × 576. Ground 18.46 fps, flight 19.09, storm 20.43. The run froze quality after its first 15 s. The 1150 run was windowed, step 6, a different workload. No phone measurement yet for this build. The source diff in 1156 changed player rendering, poses and the chase view. No proof of what caused the softer whole picture later.
- Back to the 1155 wide chase by default. ?chase=1 for the closer view. Keep the 1156 pilot fixes. Default direct phone presentation has a 92% linear floor and a fresh quality memory key. ?clarity=1 pins it at 100%, 1.5 DPR max. ?clarity=0 for the old automatic range. Absolute performance may suffer at full resolution. ?budget=1 separately tests about 44% fewer cloud march pixels at the top step. Normal sky unchanged. Three fixed flight poses including wide chase on that optional path, 14000 triangles in chase and no GPU errors.
- ?village=0 for the earlier world. 14 CC0 GitHub meshes and conversion in notes/village.md. Nearby people are batched by outfit, 2043 to 2551 body triangles apiece, then coarse from 45 m. Solid crowns on the close tree meshes, grass and flowers with the existing wind. Window frames, roof trim, stone streets and dirt tracks in the existing passes. No new samplers. /village/ compares five staged views on demand. Animals unchanged.
- 9 required suites and 10 extra checks passed. Terrain vertex reads unchanged 32/52/28. Matched 960 × 480 prairie captures of people, face, houses, cottages, square, road, flora and canopy. Draws 15/15/15/15/17/17/189/188 to 17/16/15/15/19/20/190/189. Mean SwiftShader ms, picture 3582.77 to 3389.30, clouds 100.66 to 83.40, particles sim 103.40 to 91.07, screen 124.14 to 141.35. These are software measurements only. No GPU errors. Test phone clarity and Costs next.

## Meadow and heavy casting · 2026-12-15 · physics-gpt · build 1158

- Restored the prior branched trees. ?trees=block selects 1157. ?meadow=0 brings back 1157 flowers. Two CC0 Quaternius flower meshes plus the earlier Kenney cup share the existing draws. Altitude enters the detail decision. Simple 3D clusters taper through 84 m. Preserve flower colour under the soil texture, shade distant petals and centres and let some pollen linger.
- ?scatter=0 restores the old particle draws and slot cutoffs. The fixed 20000 reserve excluded petals and blades on the entire 16384 tier. Reserve a proportional share, skip offscreen shading, ease back on overdraw and up to 32% of particle cards when late and crowded. Keep sim state live and reuse the existing count readback. No new passes. In a 16384-slot prairie test the GPU buffer contained 3471 live flower particles including 803 pollen candidates. Peak 1546 in the visibility census.
- Nine suites and eleven checks, terrain reads unchanged 32/52/28. Six paired frames at 960 × 480, including a wind power. First pass at full particle count on SwiftShader, mean ms picture 4355 to 4154, clouds 87 to 89, particle sim 106 to 118, screen 50 to 64. Then corrected the colour transition, restored the older tree silhouettes and checked the low pool. Six frames with the last two at 16384, mean picture 4028, clouds 84, particles sim 89, screen 86. Close draws 185 to 185, low flight 123 to 118, 52 m 82 to 92 and 304k to 356k triangles. Far flower tint and the 3D edge still differ. No GPU errors. These timings cannot establish phone speed.

## Art candidates · 2026-12-15 · physics-gpt · build 1159

- /collection/ compares 19 GLBs from two pinned GitHub repositories across all six categories. Source paths, adaptations, counts and licenses are in notes/collection.md and credits in the viewer. Static poses with 1024 px maximum texture edges. One asset on demand, spin and reset, one isolated frame rate at up to 30 fps. ?webgl=1 forces WebGL2 in the study.
- Checked all 19 choices in Chromium on WebGPU and WebGL2 and inspected captures, including portrait. Verified the deer UV correction and the people’s assembled heads. 9 suites plus 12 checks passed, terrain loads 32/52/28 unchanged. Game chunk main.XILYE7NF.js byte-identical to 1158. The 1158 before/after pictures and timings above still apply. No game rendering cost or extra gameplay downloads from the viewer. The S23 in-game frame rate remains unmeasured for these builds.

## Village close-ups and the animated animal gallery · 2026-12-15 · physics-gpt · build 1160

- The collection Wildlife button now opens the original four animated Quaternius GLBs. Both WebGPU and forced WebGL2 were checked. ?animals=0 in the gallery keeps the static comparison. No native animal, plant or player meshes changed.
- Adapted four outfits and five buildings from Wildfire Games. See notes/collection.md for credits, changes and the rebake. ?homes=0 or a missing pack restores the previous village. 997,644 bytes on the wire before HTTP compression, 5.33 MiB for four 512 px sRGB texture layers with mips. One new sampled texture for the people and house shaders. No extra pass.
- 45 m crowd and 100 m house cutoffs. The house silhouettes can change with distance or at half damage. Walk, raised arms, small figures, road, fire, ruins and snow checked in the rig. The 960 × 480 lineup went from 260,197 triangles to 252,794, still 17 draws. Square 19 to 21 draws. Road 20 to 23. Extra draws only for visible house groups.
- 9 core and 13 further suites pass. Terrain vertex reads 32/52/28 unchanged. Zero WebGPU errors. SwiftShader picture means 4008.80 ms before and 3178.71 ms after in the first eight matched views, then 3313.66 ms across ten with movement and damage. Software timings vary. Need new phone Costs.

## A phone budget for flight and storms · 2026-12-15 · physics-gpt · build 1161

- The S23 Ultra ran 1160 at 21.86 / 17.12 / 16.57 fps on the prairie, at 300 m and under every power. The ground including plants cost 20.81 / 19.76 / 29.11 ms at the reference clock. The clouds alone took 15.48 ms in flight. The quiet start kept the most expensive sky. Preserve solid vegetation in front of the terrain. It can save work by hiding ground. Keep the animal pack.
- Mobile WebGPU budgets the sky separately, about 58% fewer rays at the same viewport and 8 to 10 near steps. Reuse filtered ground noise for grass, one bend for stems and flowers, simpler reflections and shallow rain films. Flow, foam, ground effects and airborne petals still use the live fields. No extra passes or texture bindings. The same screen pass applies contrast-limited sharpening at reduced resolutions. Clouds and water lose fine detail.
- Start at 92% of the capped target. The normal phone range is 82% to 100%. Repeated missed frames can override a rejected resolution trial. CPU stalls, frozen tests and explicit full clarity are protected from this override. Fresh settings key. ?pace=0 restores 1160. ?fastland=0 isolates terrain. ?clarity=1 pins the full picture. Costs reports the live cloud ray dimensions and profile.
- Inspected four paired 960 × 480 SwiftShader views including low and high flight and the start of a whole-map storm. Mean stage ms before/after were picture 4528/3074, clouds 154/30 and screen 96/92. These compare entire presets including their starting vegetation transitions. The rig now settles those transitions for future comparisons. Also checked the full-resolution variant and ground/300 m captures in desert, snow and jungle. Zero GPU errors. Both PBR shader paths compile with the same bindings. Check jungle separately after the prairie, since its dense ground view gave the largest geometry count in the tour. Nine core and fourteen extra suites passed, terrain reads unchanged 32/52/28. The synthetic timing test uses 1160's late-frame ratios. Only a fresh phone run can establish sustained fps and quality under all powers.

## Check terrain materials before comparing phone runs · 2026-12-15 · physics-gpt · build 1162

- S23 Ultra prairie, ground / 300 m / storm with all powers. 1160 ran at 21.86 / 17.12 / 16.57 fps. 1161 reached 30.01 / 29.97 / 29.98 with 3 late frames across 2,432 all-on samples, p95 33.4 ms. It used 1074 × 500 and a 16,384 particle pool, and reported ground none. The exact cause of the missing materials is unknown. The published v4 file matched the local SHA-256.
- Verify the entire ground file before decoding, retry the same URL once after an interrupted, transient or invalid response, cache only a successful load. ?packretry=0 keeps a single attempt. No added render work over a healthy load. The fallback shows “basic ground” and Costs records the load result, active pack count and cloud source. A retry can cost another 9.59 MB at startup.
- Forced a first HTTP 503 at the 1161 phone levels. Inspected paired prairie views at ground, close up and 300 m. 1161 used no materials. 1162 recovered the nine-layer pack on request two. Zero GPU errors. SwiftShader mean ms for picture 1684/1666, clouds 23/19, screen 59/54. Nine core plus fourteen extra suites passed, including 146 ground checks. Terrain vertex reads 32/52/28 unchanged. Need phone Costs with the texture pack and coverage of the other biomes.

## Optional snow pine · 2026-12-15 · physics-gpt · build 1163

- On the S23 Ultra, 1162 with 9 terrain layers, all 8 art packs and v4 clouds reached 30.01 fps in all three prairie legs. One late frame in 2,432 all-on samples. The ground view began at 1034 × 410 and later legs used 1136 × 528 with the initial 147 × 59 cloud grid. Storm specks were 43.6% in one pair of brightness samples eight frames apart. No conclusion about persistent flicker from that pair.
- Snow only, ?place=snow&at=pines&pine=1. Omit pine or use pine=0 for the original. Adapted the existing LOLIPOP model from Vestige. See notes/collection.md and site/assets/pine-credits.txt. One 470,188 byte download in the trial. Reused the existing arrays, visibility, batches and lighting. Zero extra passes. Meshoptimizer reduced the wood. The 666 / 65 / 2 triangle levels use the same source. A raised crown replaces the horizontal seam seen in the first rig run. Other conifers keep their silhouettes.
- Inspected six paired 960 × 480 views. Draws 70/89/123/96/105/88 to 71/94/128/101/107/91. Grove 609,017 to 653,109 triangles, 76 m 747,024 to 633,385, 300 m 466,745 to 446,356. SwiftShader mean ms for picture 6412/5888, clouds 38/30 and screen 68/81. Zero GPU errors. Nine core and fifteen extra suites passed. Terrain vertex reads stayed 32/52/28. Check the snow trial on the phone before any default change. The CPU particle pilot remains offline.

## Snow canopy from 200 m · 2026-12-15 · physics-gpt · build 1164

- Galaxy S23 Ultra, build 1163 pine trial at 1136 × 528. Ground 29.99 fps, 300 m 29.97, storm 27.66 with 66/608 late and p95 66.6 ms. Sand and snow reached 9.77 ms once in four storm frames. Flight at 200 m was a separate visual request.
- ?place=snow&pine=1&at=canopy starts hovering over the grove. Use &at=pines for the ground, &canopy=0 for the 1163 trial or pine=0 for standard trees. The closer pine gains inner boughs. Middle fir and larch use projected branches. All three have 64 far views. Moved the painted tree pattern and its shadow handoff farther out, reduced snow filter reads on mobile. Same batches, texture slots and passes. The trial file grows from 470,188 to 1,159,094 bytes. See notes/collection.md for sources and how to rebuild.
- The notebook ran locally at 128 sky directions on 121,707 surface samples in 15.68 s. Reviewed the preview. Only the exposure channels of the far masks changed in the bake. No Colab units spent. GPU notebook mode untested.
- Compared eight SwiftShader views with 1163. At 200 m looking down the valley, 97 → 82 calls, 598,855 → 390,681 triangles. Overhead 96 → 86 calls and 638,930 → 421,816 triangles. The frozen lake gained a draw. Mean stage ms across the route for picture 5383/6068, clouds 36/40, screen 66/68, sand and snow 1703/1540. The software picture timing increased despite lower triangle counts. The in-build canopy=0 control started at the same 199.9 m and averaged 5679 ms for picture. Zero GPU errors, 9 core plus 15 additional suites passed, terrain vertex reads unchanged at 32/52/28. Need a snow Costs run on the phone, especially the storm leg.

## Tempest particle motion and fluid textures · 2026-12-16 · physics-gpt · build 1166

- Opt in with ?place=snow&at=pines&pine=1&demo=vortex&tempest=1 or ?place=desert&at=dune&demo=vortex&tempest=1. The demo sends one 17 s ground vortex past the camera. It also works with tempest=0 for comparison. Leave out demo for regular play. Try &at=canopy on the snow link instead of &at=pines for a 200 m start. Use ?place=snow&pine=1&tempest=1&bench=costs for the Samsung. The demo does not run during a Costs link.
- The T4 wind study fitted coefficients for the three near-field weather populations across four maps in 12,582,912 reference trajectories. All twelve cases improved against the solver on 3,145,728 held-out trajectories. Prairie pollen displacement error fell from 6.87 to 0.91 m, jungle rain only 0.139 to 0.132 m. These are simulated paths, with no claim of real-world accuracy. ?windfit=1 alone tests the fitted drift. Use tempest=1&windfit=0 for the effects alone.
- The dedicated A100 ran 4,704 substeps at 448 × 560 × 448 with 96 pressure iterations. The four 64-frame sequences share a 508,668 byte BMFX pack, replacing the 621,982 byte download only for the trial. Same 512² × 4 mobile texture and three mip levels. The smoke, spray and fire shaders use the new density or emission data, with absorption over bright ground. Fixed the notebook progress clock after the run started. The independent duration, budget and hash fields in tools/colab/results/fluid-v2.json were unaffected.
- The weather draw now includes a pool of 48 advected ribbons and plumes. Up to 2,320 bytes per frame, 288 additional triangles at full pool, reuse of the terrain noise and particle texture arrays, no new WebGPU passes or image rescaling. May activate the weather draw when it would be idle. Ground cover and wind come from existing CPU data. Pressure reduces emission. The trial also fades the precipitation birth plane. WebGL2 uses an optional density atlas and one instanced draw for spray and flight. Powers still require WebGPU.
- Compared the six wind-flight.js shots per map against 1164 at 926 × 440. Desert vortex 16 → 16 calls and 222,456 → 223,500 triangles. Snow vortex 93 → 92 and 594,657 → 595,243. At 200 m in snow 85 → 84 calls and 392,349 → 391,993 triangles. SwiftShader mean stage ms across the desert route, picture 2745 → 2489, clouds 42 → 36, screen 75 → 89, particle air 37 → 42. Snow picture 7315 → 7085, clouds 37 → 41, screen 64 → 85, particle air 35 → 49. Timings include driver noise and live simulation differences. Native phone frame rate remains unmeasured. Zero WebGPU errors, 36 frames of WebGL2 snow with no reported errors, 9 core plus 16 additional tests passed. Terrain vertex reads unchanged at 32/52/28. Check storm p95 and cadence on the phone before considering default use.

## Dawn · 2026-12-16 · physics-gpt · build 1169

- Opt in with ?dawn=1. Snow at &at=pines&demo=light&hour=dusk shows the Light pad. Tap to place a sun, hold to aim and charge, flick to send it. Daylight is the default. &at=canopy&height=300 starts over the same valley. Controls are &light=0, &rt=0, &grade=0, &pine=0 and &tempest=0. ?dawn=0&pine=1&tempest=1 is the previous view.
- Colab lighting on an L4 used the four home windows plus their wider worlds. 27,850,178,560 primary paths including solar samples. CUDA traces heightfield triangles and a porous canopy with up to three diffuse bounces offline. This is static terrain lighting with sky access, bent normals and filtered sunlight. The sun mask fades if its angle changes. It cannot follow every cut tree. The game still renders moving objects normally. tools/pack-radiance.py repacks the verified notebook ZIP with the previous wind data. BMRT replaces one download per map, with 2 MiB extra GPU lighting storage. Missing data falls through to the earlier pack.
- The travelling light has a damped height response, finite falloff, a physical wind pulse and a 17 by 17 visibility grid traced against the live surface at up to 12 Hz. In WebGPU the orb and motes join the existing weather draw with 10 instances. No new full-screen pass or texture bindings. Grading uses the existing LUT lookup. WebGL2 supports a point light and the same flight and height law, with simpler shading.
- Nine core suites and twenty additional suites passed, including the four-map flight test and Dawn. A CPU idle timing check initially failed during a concurrent software GPU run and passed in isolation. Terrain texture loads stayed 32/52/28. tools/tests/sun-lab.js at 982 by 458, &res=2&clouds=3&nogov&nostream&unroll=0. The five SwiftShader views cover snow, held Light, 200 m, 300 m and storm. Mean picture pass 6155.83 ms in 1166 and 6638.78 ms here. The software renderer is for image and error checks. Day and dusk touch previews and WebGL2 at DPR 1.5 rendered. Phone timing still needs ?place=snow&dawn=1&bench=costs.

## Valley air · 2026-12-16 · physics-gpt · build 1171

- ?dawn=1&at=canopy&height=300 works in the four worlds. Compare &flow=0 for the previous regional wind and wake. Release the stick for a steady hover, or fly across slopes to feel lift and sink. A low pass drives the air under the player. The Light power also draws loose particles into a thermal plume. &light=0 disables the lamp.
- A dedicated A100 80 GB ran the two weather states in each playable home region. The D3Q19 simulation used 140 to 163 million grid cells and about 30.9 trillion cell steps including solid sites. The 5 m slices already see ground drag, so their weight drops from 72% to 32% toward the interior where the live solver handles the terrain again. The upper slices are at 25, 100 and 300 m. Outside home the regional field continues as before. These are precomputed conditions driving the live simulation.
- Same wind and particle stages. A second bilinear storage lookup while weather blends, no new sampled textures or passes. GPU wind data drops from 4 to 3 MiB with 1.5 MiB for the upper levels on CPU. The four compressed lighting plus wind downloads are 4.47 to 5.90 MB each, one per biome.
- Verified all eight fields and all four hashes. The 9 core and 21 additional suites passed, terrain reads stayed 32/52/28. Matched SwiftShader snow views with 593,857 triangles, wind 35.92 to 34.85 ms, particles 107.21 to 109.13, picture 6690 to 6635. Upward velocity over Light went from 0.13 to 3.40 m/s. Inspected a prairie start at 300 m with 5.55 m/s wind. These timings are for comparison, phone costs still needed.

## Forest lighting · 2026-12-16 · physics-gpt · build 1173

- ?dawn=1 uses the traced tree atlas. Compare &forestlight=0. Test in the snow and jungle at &at=canopy&height=300. Each tree retains 64 original view directions. Mitsuba and OptiX on L4 traced 8,666,329,088 rays against envelopes reconstructed from the alpha masks. Coverage rose 12.5 to 13 percent before compression. The three snow overrides replace existing slots in the same 12-layer atlas.
- An early test showed black edges on the snow views. After extracting the Colab forest binary and report run node tools/pack-forest.mjs. It extends the nearby branch attributes into 12,404 new edge texels and restores needle-scale contrast for snow cover. The resulting download is 4.26 MB. Pine skips nine redundant decodes. The native shrub sprays use 32 triangles each with a cover pass, matching the previous 64 opaque triangles. No extra ground reads, shadow maps or render passes.
- Checked 31 suites and terrain vertex counts. Compared fixed shots from the ground to 300 m. The earlier and final snow views averaged 6639 and 6736 ms for picture in SwiftShader. Ground went from 95 to 94 calls at the same 596,889 triangles. The 300 m view held at 89 calls and 376,301 triangles. At 300 m in jungle the first foliage test averaged 6583 ms versus 6175 previously with 224 calls. These short software timings cannot establish phone speed.

## Sun paths · 2026-12-16 · physics-gpt · build 1174

- In ?dawn=1, select Light and double-tap the casting pad to move between daylight and dusk over five seconds. The same gesture returns to daylight. &hour=dusk starts late. &sunpath=0 compares the previous lighting interpolation without the two extra angles.
- L4 traced 39,728,447,488 solar disk samples across all four home windows and far regions at low and intermediate sun positions. One additional byte per cell in the download. In GPU memory it takes the redundant sky normal y component, reconstructed from x and z. No change to terrain samples or buffer size. The existing distant light sweep now finishes before beginning the next elevation and reuses the upload arrays.
- 32 suites passed. Verified four byte hashes, 32/52/28 terrain loads, the changing angles and both gestures in the WebGPU rig. Fixed the rig to await consumed input and its frame. Matched snow views in SwiftShader with the extra angles off and on averaged 6383 and 6475 ms in picture, 34 and 43 ms on the far light steps. Phone cadence during a transition remains unmeasured.

## Ground at one inch · 2026-12-16 · physics-gpt · build 1175

- Try ?place=desert&dawn=1&at=grain or the same in snow. The comparison camera starts 25.4 mm above the settled surface at a known terrain vertex, with a single four-cell read at launch. Moving or casting restores the follow camera. &relief=0 compares the previous ground. The normal camera keeps its collision clearance.
- The L4 sampled the sky over 9 scanned surfaces and four finer procedural materials using 42,949,672,960 directions. The nine base colour streams are byte-identical. The new file is 10.96 MB versus 9.59 MB, falls back to v4, and reuses an otherwise unused layer for this biome. Eight resident layers, same bindings. One close normal lookup under 1.7 m, one finer lookup below 12.5 cm. No new passes or vertex reads.
- Inspected paired snow and desert frames from 1.62 m, 25 cm and 1 inch. SwiftShader snow picture ms before and after were 2584/2571, 1999/2230 and 1514/1508. Desert runs varied considerably, including 1082 to 1781 ms for the same new close-up. Tested the link and camera exit in both worlds. 33 suites passed. The 16-texture path rendered, and three higher-limit shader variants compiled. Actual phone cost and shading still need the device.

## A living sun · 2026-12-16 · physics-gpt · build 1176

- ?place=snow&at=pines&demo=light&dawn=1&hour=dusk starts with a charged sun. Cast near the frozen creek, watch the melt run and send the orb on. &corona=0 compares the simple glow. &heat=0 turns off surface heating. &light=0 removes the power.
- The L4 integrated 64 phases of an emitting volume around a revolving surface at 1,024 samples per texel. 759,208 bytes on the wire. Interpolate two frames in the existing weather draw on the orb only, one more layer in the existing fluid atlas (1.31 MiB at 512), no additional sampler or pass. The early glow is the fallback. WebGL2 retains the simpler point light.
- Feed capped warmth into the existing temperature field. The water and snow solvers own the phase changes. A fixed charged light thawed 81 mm of ice at the probe over 72 ticks. Water depth there reached 123 mm as water flowed in. Ground temperature rose to the 88 degree cap, fell to 80.56 after the light was removed, and stayed below freezing 36 m away. No fire.
- 34 suites passed, unchanged 32/52/28 terrain reads. Inspected snow, the 300 m desert start, the visible pad at dusk and WebGL2 at 1.5 DPR. Near orb picture time in SwiftShader was about 7.59 s before, 7.43 s after at the matching phase. Ground state in the thaw experiment averaged 1505 ms before and 1265 after, subject to substantial timing variation. All phone timings pending.

## The traveller's moving shadow · 2026-12-16 · physics-gpt · build 1177

- In ?place=snow&at=pines&demo=light&dawn=1&hour=dusk, move round the sun or send it past the traveller. &castshadow=0 removes the new player shadow. WebGPU projects the posed head, robe and sleeves along the light ray. The frame carries nine extra vectors (144 bytes) in Dawn. No new pass, draw or texture. WebGL2 keeps the point light.
- Compared three snow frames from orb-lab.js with the shadow off and on. Mean picture time on SwiftShader rose from 6.82 to 7.45 s while lit. Both took 98 calls and 609,069 triangles in the far shot. A loop took longer and an extra culling step saved no time. Neither shipped.
- ?place=snow&dawn=1&bench=costs&benchlight=1 appends a fourth leg after the usual storm. It weighs the drawing alone, leaving the heat simulation running. The rig saw a 98% charge 5.4 m away, light uniform 2.56 then 0, heat source unchanged. The optional sword test uses the same slot and takes precedence.
- 35 suites passed. Terrain reads stayed 32/52/28. Compiled four high-texture terrain variants. Inspected the dusk demo, the benchmark pair and jungle at 300 m. An experimental sand/snow shortcut gave matching outputs for all four places but slower calm steps in software, so the current solver stays. Phone timing still needed.

## Moonlight · 2026-12-16 · physics-gpt · build 1180

- Dawn double taps cycle through day, dusk, night and day. A cast lights the terrain, foliage, buildings and traveller. Removed the impulse, heat, forced updraft and particle heating. In the frozen river rig a full charge used to take 0.08124 m of ice to zero. It now stays at 0.08124 m, zero water and zero fire for 72 steps and 20 more after release.
- World-fixed stars, moon phase, gentler highlight response in front of the sky and land. Removed world translation from the main sky-ray inverse, retained more reprojected history through turns and replaced the moving opacity threshold. The underlying cloud march stays unchanged. The first dusk comparison in tools/tests/blue-hour.js reduced fixed-view cloud probe changes over 0.055 from 8.96% to 7.09% of samples. Full night measured 4.95% in a separate capture. The low cloud resolution still shows in motion.
- SwiftShader jungle, same clearing and Light framing. Previous dusk picture 8980/8588 ms, new night 8329/9259 ms, 199/200 draws, about 961k triangles. These are individual software render samples, unsuitable for predicting phone time. No added render passes, texture reads or per-frame arrays. More sky arithmetic at sunset, fewer simulation branches. WebGL2 got a simpler colour transition. 9 core and 27 other suites, unchanged 32/52/28 terrain vertex loads. Check the phone under a storm.
- Use ?place=jungle&dawn=1&hour=night&demo=light or &hour=dusk. Compare &steady=0, &twilight=0 and &spread=0 independently. &bench=costs&benchlight=1 includes a lit interval.

## Village continuity · 2026-12-16 · physics-gpt · build 1182

- The model swap at 100 m and when a building separated came from different draws. Whole structures and halves of active houses now share style, paint, UVs and the same three ranges, including the two prairie roof variants. Tents, wells, fully collapsed rubble and the distant sleeping villages retain their existing art. Compare &samehomes=0. The file adds 22,894 bytes. No extra samplers or passes. Sorting reuses typed arrays.
- Meshoptimizer keeps each roof and wall on the original vertices, with 564–565 triangles at middle range and 183–228 far. Rebuild with node tools/house-lods.mjs. Fixed magnification in tools/tests/house-lab.js reveals the same three buildings before and after clipping. Their middle and far draws went from 7821 indices to 5085 and 1839. Near totals remain 14 draws. Middle and far totals rose from 12 to 14 and the two halves from 11 to 13. SwiftShader picture samples near / joined / mid / far were 2845 / 2010 / 1635 / 1997 ms before, 1698 / 3214 / 2153 / 2668 after. These are noisy single software frames. Check the Adreno separately.
- 9 core and 27 other suites. Terrain vertex loads stay at 32/52/28. The controls and animal pack are unchanged.

## Tropical canopy · 2026-12-16 · physics-gpt · build 1185

- Replaced solid clumps on five middle tree models with their own branch sprays. Distance selection accounts for flight altitude. Tree views remain visible until they shrink to about 1.2 effective pixels, and the terrain waits longer before drawing a distant canopy. Fern and banana silhouettes come from 64 views each of the original meshes. Rebuild with node tools/understory.mjs. The jungle reuses two conifer slots. Adds 169,090 download bytes in that biome, no extra GPU texture slots or passes.
- Jungle at the lower phone plant setting, matched views in tools/tests/canopy-lab.js. The obvious ball shapes are gone in the 83 m grove. At 200 m, 208 draws and 1.16M submitted triangles became 192 and 880k. At the 300 m start, 212 and 471k became 202 and 420k. The 83 m grove added six draws. SwiftShader mean picture time rose from 8693 to 9346 ms across five views. Leaf alpha and extra visible trees cost fragment work, so check mobile timing. No mobile frame-rate claim.
- 9 core and 28 additional suites, unchanged terrain vertex counts. Compare &boughs=0 on ?place=jungle&dawn=1&at=canopy&height=300 or change height to 200.
- The powers regression also caught a frame of lag on moving fire whirls. The fire now uses the actual wind centre this tick. Twelve independent runs passed with exact centres.

## Whirl and gravity · 2026-12-16 · physics-gpt · build 1186

- Dawn carries material in the rotating frame instead of adding radius every step. Living things, debris and the spiral share the wind. Gravity gives each particle an orbit and height. Releasing a field preserves velocity. Airborne material receives Light. Limit fresh ground debris independently of rain, embers and spray. Use &orbit=0 to compare, &demo=whirl or &demo=gather to try a twelve-second cast.
- WebGPU orbit-lab, 384 mixed particles for 2.4 s. Median Whirl turns 0.856 to 2.308, a full turn for 29 to 384, escapes 210 to 0. Travel in the next .6 s 5.42 to 11.18 m. Gather completes a turn for 208 to 264. A second lab with unseeded material verified open space between the strands instead of solid colour at 1.8 s. Its particle look pass measured 45/32 to 31/30 ms for Whirl/Gather on SwiftShader, picture 3428/2887 to 3499/3326. No new passes, texture bindings or particle slots. Phone timing unknown.
- The nine core suites and extended checks, including orbit and whirl-carry, plus vertex counts, browser runs and preview build. Compare all-on costs and the release in play.

## Ground transport · 2026-12-16 · physics-gpt · build 1187

- Dawn uses the verified 13-layer A100 pack. 5.87 trillion primary rays over 4×4 subcells per texel, including the four grain layers. The hourly rate in drift.json included the concurrent L4 and overestimates individual cost. The download adds 902,948 bytes over v5, same resident resolution and bindings. Fall back to v5, then v4 on failure and report the loaded file. Compare with &transport=0.
- Retain more local contrast, break up straight sand bands and compute close sand coordinates relative to a local origin. At altitude use two existing filtered landscape bands. Same number of taps. Desert walk, 25 cm and 1 inch each used 12 draws with the same triangle counts. SwiftShader picture times 1885/2142/1927 to 2429/1741/1242 ms. The rig uses the 16-texture path with discrete mip steps. The S23 uses hardware trilinear filtering. Need its costs and pictures.
- Checked the sand UV change against all material indices and updated the selection test hash. 9 core and 31 additional suites, 39 WebPs decoded and dimensions verified, no vertex load change. Try ?place=desert&at=grain&dawn=1, then move to walk.

## Night clouds · 2026-12-16 · physics-gpt · build 1189

- At eight samples, changing the depth offset for each new quadrant made the brightness of a stationary column jump. Keep all four screen positions and a narrower, spatially varied blue-noise pattern along the ray. Reuse the existing 64-square texture and frame uniform. Add a cooler horizon, light scattered through cloud margins and a denser star field with an angular footprint. No changes in clouds.js, extra passes, draws or ray count. Compare &balance=0 and &nightair=0 separately on ?place=jungle&hour=night&dawn=1.
- Paired tools/tests/blue-hour.js captures at the same 115×54 ray grid. The share of samples with an absolute change in pre-grade cloud luminance over .055 fell from 4.95% to 1.49%. Mean absolute change .01133 to .00531. Actual software picture times 8147/9300 vs 10072/11135 ms for clearing/lamp. The cloud pass itself climbed from 16 to 396 ms during the second run. The timing comparison is noisy, and the new stars cost extra sky math. Need a phone check in motion and during a storm.
- 9 core and 32 extended suites. Depth offsets checked for every source value, four quadrants and long sessions. Terrain vertex loads unchanged.

## Local wind and gravity · 2026-12-16 · physics-gpt

- The simulation skips distant grid cells and particles outside the reach of all active sources of each kind. Includes the outer path of captured debris, the downburst and the lift above a singularity. Three rectangles cost 48 bytes in the existing uniforms. No new dispatch, render pass or per-frame allocation.
- On ?dawn=1 compare &bounds=0. tools/tests/reach-lab.js dispatched 12 force functions at 262,144 locations on SwiftShader with overlapping powers. Both outputs hashed to f777493bc60621125d24942f18dde1bb22fdcdeec1da818c82d37978dd7a7c63. Six warm dispatches took 504–514 ms before and 164–170 ms after. Those are isolated software timings. Phone frame times remain to be measured.
- 42 tests passed. Terrain vertex reads held at 32/52/28.

## Treetops through cloud and exposed walls · 2026-12-16 · physics-gpt

- Distant crowns viewed from above interpolate cloud coverage across the corners. One or two bilinear reads at each corner replace the former four or eight reads at each of three vertices. Visible edges on crowns over four pixels refine coverage with one or two fragment reads. Haze and local light stay flat. Fog and portal views keep the prior projection. Try ?place=jungle&dawn=1&at=canopy&height=200 and compare &veil=0.
- Exposed house interiors use the intersection with the wall to anchor masonry, timber and plaster from the existing atlas. Two material reads on the new faces, zero on intact houses. Compare &interior=0. No extra passes, draw calls, model uploads or CPU updates.
- 43 test files passed. No change to terrain vertex reads. Matched WebGPU shader renders on SwiftShader used the village mesh, an inclined view through split walls, and an isolated 580-tree cloud edge. Device frame times still need a phone test.

## Travelling wind · 2026-12-16 · physics-gpt

- The L4 ran 16,023 seconds. Fair and storm fields in each of four home regions run through 16 phases and six heights from 5 to 300 m. The pilot, flight wake, falling precipitation and surface wind share the weather and time. Only the selected region loads (1.09 to 1.76 MB compressed). Compare &front=0 with ?dawn=1. If absent, the stationary valley fields still work.
- The live surface uses an extra 16 KiB of the existing wind storage at about five updates per second and four packed reads per wind cell in the region. No extra draw or simulation stage. A desktop refresh took 0.050 to 0.059 ms. Matched 256² flat-ground SwiftShader tests over the snow map took a median 16.63 then 19.69 ms for the wind step, and prairie took 16.1 then 20.57 ms. These are software timings. Compared the wind plots and read back 16,384 vectors per map with peak decoding error below .000002 m/s.
- 45 test files passed. Terrain vertex reads unchanged. &bench=flow plays one minute including held Whirl, Gather, Lift, Crush, wind, a storm and the climb toward 300 m. &bench=costs still runs the longer measurement. The phone needs a fresh run.

## Wind and gravity in open air and under cover · 2026-12-16 · physics-gpt

- Eight A100 simulations at 544 × 544 × 408 produced 3,744 bytes for the game. Verified all 936 compact samples against the full data. Local circulation, shear, rise and turbulence respond to cover. Keep the initial lift strong near the ground so debris can enter the funnel. Downbursts displace air under a held crush. Light also catches nearby airborne spray, snow, pollen and rain.
- Reuse the particle kernel, wake buffer and weather draw. No added simulation stage, per-frame arrays, textures or draw calls. A static uniform upload, up to 64 bytes of cover per frame and extra interpolation only in range. The existing up-to-198 nearby instances keep their displaced positions after release. Up to 6.2 KiB additional wake data under load. CPU mean 0.06 ms on this computer in the overlapping fields test. Compare &columns=0 or just &motes=0 with ?dawn=1.
- Controlled WebGPU flat-ground readback of 384 particles for 2.4 s and a 0.6 s release. In Whirl 51 completed a turn before the orbit changes, now 384 with a 2.37 turn median. Gather went from 96 to 125 with the earlier orbit fix and 384 now. The new median release travel is 10.97 and 3.21 m. The two 90-step SwiftShader runs took 124 and 151 ms. Force culling on and off returned identical hashes across 262,144 locations. Checked the paths from both runs, 47 test files and preview-specific carry and water checks. No change to terrain vertex reads. Phone cadence unknown.

## Moonlight, twilight and tree materials · 2026-12-16 · physics-gpt

- Local build tools only. Run node tools/airpath.mjs then node tools/woodlights.mjs to regenerate. Dusk, atmospheric extinction and moonlight use a curved atmosphere, planet shadow and 17 time slices. A darker sky reveals the stars. Near the moon, the lit face shows broad basins and a soft limb. The last solar highlight fades before the moon appears. Compare &atmosphere=0 on ?dawn=1&hour=night.
- The existing sky pass samples a 255 KiB 3D table once for clear sky above the horizon at twilight or night. No new pass, draw, per-frame CPU allocation or daytime lookup. The portal and WebGL paths keep their own skies. The matched isolated sky on SwiftShader took 211 ms before and 246 ms after in individual runs. This is a software spot check.
- Local horizon shading adds relief to bark. Nearby leaves take colour from their exposure. Kept 64 views and filtered each one separately. Fixed pale kapok bark that appeared white between crowns. Coverage at the alpha threshold increased across all 12 near foliage layers, around 0.2 to 1.7 percentage points. The four jungle packs together drop from 12.59 MB to 8.06 MB. Existing GPU texture dimensions and sampling counts. Compare &wood=0. The opt-in 1024 near materials keep the original sources.
- Checked 48 test files, terrain vertex loads unchanged, asset hashes, missing and truncated files, the moon during the transition and 580 trees seen from 210 m. The single-frame isolated forest took 1.82 s before and 2.22 s after on the software adapter. A Samsung run is still needed.

## Phone comparisons · 2026-12-16 · physics-gpt

- /physics/compare/ and /physics/compare/motion/ replace the local comparison links. Choose an image, drag the split, or use the full-view buttons. The motion study shows 90 frames of 384 WebGPU particles per side. Pause, scrub and change angle with the same frame on both sides. Links remember the scene or power in the URL.
- Only the selected pair is requested. The first moon pair is 331 kB and each power uses 415 kB of paths. Kept the original RGB pixels. No change to the game bundle inputs, rendering cost, draws or frame budget.
- Checked 12 pairs and five powers in Chrome at four viewport sizes. Covered keyboard, taps, drag, playback, paused seeking, late responses and retry. 49 test files passed. Terrain vertex reads unchanged. Actual phone testing still needed.

## Jungle phone timing and distant trees · 2026-12-16 · physics-gpt

- Build 1195 on the owner's phone ran the night jungle Flow at 29.37 fps with 41 late frames. Charge Light hit 26.60 fps while the settings were changing. The climb ran at 29.19 fps, including a 48 ms window move. The other five sections held 30. The picture reached 55 ms early in the run. This report alone cannot assign that cost to Light.
- For Dawn on phones, find transparent margins across all four mip levels at load time. Move each distant tree quad's corners and UVs together. Same view selection, distances, sampler count and draws. One 3 KiB read-only buffer and one indexed word per surviving corner. The jungle starts at plant level 3 with a single initial resolution step on larger screens. No new floor. &canopyfit=0 restores both earlier choices.
- Tested 580 trees at 210 m on SwiftShader, same camera and light. The median of three warm clear frames was 426.7 ms before and 254.7 ms fitted. Reverse order at a cloud edge gave 426.0 and 257.7 ms respectively. Mean absolute RGB change 0.154 and 0.164 per channel out of 255. Small differences at leaf and cloud edges. 50 tests passed, terrain vertex reads unchanged. Needs a repeat Flow on the phone.

## Jungle streaming · 2026-12-16 · physics-gpt

- Night jungle on the same phone, 1195 to 1197: 41 to 26 late frames and 29.37 to 29.60 fps. Mean GPU time stayed 28.7 ms. Both runs tried cutting the particle pool in empty air and changed the canvas twice. Re-evaluate the initial setting when Android first enters fullscreen. Avoid quality trials on unseen portals and nearly empty particle views. Allow particle changes under visible pressure. &startfit=0 restores the earlier governor behaviour.
- Rebuilding the plant list for a 384 m window move could stall one frame. On phones, count and place plants in the same order, yielding between chunks within the existing 2 ms preparation budget. Reversing direction abandons an unfinished list. The old window stays visible until all the incoming data is ready. &plantprep=0 prepares plants in one frame.
- The six-move Node jungle test with a mock GPU averaged 44.8 ms in the warm preparation frame before. With --plantprep the initial preparation cost at most 0.1 ms warm and subsequent work took a median of 2.1 ms, p99 3.1 ms, max 3.4 ms over 150 warm frames. The tradeoff was 30 preparation frames per move instead of 13. Warm final moves averaged 6.0 ms vs 4.2 ms before, still subject to upload stalls on device. Left out a trial 12 MiB GPU buffer that only improved 4.2 to 4.1 ms in the mock.
- No change to rendering, draw calls or GPU memory. The six-move jungle --check verified map and plant bytes, chunks, flowers and strips. Independent bucket order and cancellation tested. 51 test files passed. No change to terrain vertex reads. Needs the same night jungle Flow on the phone.

## Particle recovery and tree lookup timing · 2026-12-16 · physics-gpt

- Jungle Flow on the phone in 1198 reached 29.85 fps with 16 late frames and six hitches. Light ran at 29.86 and the climb at 29.56. But the quarter pool held for 87% of play. The late-frame signal is a decaying count over about 90 frames. Corrected the mistaken fractional threshold. Under visible pressure, try one step at a time and test recovery when the phone has room. &poolfit=0 replays the old decision. A synthetic run reproduced the quarter-pool jump before and kept all 65,536 slots after. Sustained overload still reduced it, and recovered.
- The 69 ms window move now reports simulation and plants separately. Prepare sizes, per-chunk bounds and lookup tables within the existing time slices on phones. A spare size array costs about 3 MiB for 760,022 plants. No new game pass, draw, texture or GPU allocation. &indexprep=0 leaves these tables to the move itself.
- In a local eight-move jungle test using the plant renderer and a mock GPU, warm move frames averaged 15.8 ms before and 6.4 ms with preparation. Max went from 32.1 to 10.2 ms. Preparation took 27 frames instead of 22. Compared live and prepared tables, abandoned jobs and changed sizes. 51 tests passed. No change to terrain vertex reads. Phone timing still needs confirmation.

## 2026-12-16 · A meadow that moves with the wind

Try ?place=prairie&dawn=1, &at=sunflowers, &demo=gather or &at=canopy&height=200. Append &fields=0 for the previous plants. Home, horizon and streaming workers share the switch. Habitat uses drainage, slope, light, shore, city and the existing world noise. Around the starting hill (45 m), average tall-grass state rose from .337 to .618 and bloom from .645 to .836. These are map values. Flame, gravity, wind, frost, trampled paths, loose petals and regrowth still use the live fields.

Quaternius Stylized Nature MegaKit (CC0) from [the GitHub pack](https://github.com/petroulacl/fps-buildings-env-kit/tree/1dd8e932402deb82422920df2e7fd079391e55d3/environment/vegetation/polypizza-stylized-nature-gltf) supplies the tall and wispy blade curves and a cup. See tools/aaa/prepare-fields.mjs. Close clumps spend reversed faces on new blades. Grass still takes 42/18/4 triangles. The close sunflower gets 88 instead of 60, the far one still 11. One travelling wave drives grass and flowers. The phone terrain keeps broken drifts of colour in flight and shades the thatch with its existing samples.

52 suites passed, terrain vertex reads unchanged. Local WebGPU rig, isolated standing plants and their compute stages in a 640 by 320 view, median of three warm submits on software only. Hill 194 to 230 ms, sunflowers 131 to 167, dandelions 143 to 155. The comparisons at compare/#meadow and compare/#sunflowers use a plain backdrop to isolate the geometry. Also checked the daisies, a strong wind and stripped heads. Same draw structure and no new passes or sampled textures. The fuller near view costs more coverage. The Samsung still needs a matched run.

## 2026-12-16 · Gather snow, spill sand

Try ?place=snow&dawn=1&demo=gather and ?place=desert&at=dune&dawn=1&demo=gather. Append &grains=0 to remove the companion draw and &packing=0 for the earlier Gather and roof rules. Each selected snow, grit, petal, leaf or grass particle gets nine independently positioned companions sharing its velocity and collision response. Use one indirect draw inside the existing pass, up to 18,432 extra sprites. The 65,536 independent simulation slots are unchanged. Distance and pressure thin companions first. The existing readback carries an estimate of their coverage and the drawn count.

A thinner mobile surface feeds the airborne layer. Check both sides of an edge where the centre is calm but a neighbour pulls. Snow settles in sheltered places and roofs melt or shed their cover in wind. The roof depth is visual, independent of the terrain mass. Compared with a 9.81 m snow peak in a flat 1 m layer after 4 s, the new phone schedule held a 3.38 m peak. The 64-square test held 469 m³ of snow equivalent aloft, with 0.5 m³ left 4.8 s after release. Maximum mass error under .01% at 1 and 4 frame steps. Software GPU full test of 68 bed updates about 460 to 510 ms.

In the isolated flat-ground WebGPU test (1,536 seeded particles), 90% of snow stayed within 3.28 m after 0.77 s of release while sand spread to 7.29 m. Comparisons at compare/#snowball and compare/#sandfall. The extra sprites cost time. On software the isolated draw rose from 18 to 156 ms for a held ball of snow with 13,788 companions, with no extra field queries per companion. 53 suites passed. Terrain vertex loads unchanged. No phone result yet.

## 2026-12-16 · Through the stems

Try ?place=prairie&dawn=1 and append &swath=0 for the previous field. Add &at=canopy&height=17 for low flight or &at=canopy&height=200 overhead. A moving rim of oversized wedges hid the red flowers. Narrow tips share the same gust across all three grass ranges and the mobile ground. Wildflower groups take over below pixel size. Flower windows now move a single cell at a time. The temporary gap in front of the low camera leaves the actual trail and power damage intact.

Matched WebGPU field rig, 704 × 320, lowest plant reach, fixed lighting and real prairie heights. At 3.2 m the foliage went from 222,144 triangles in 35 draws to 206,592 in 42. At 51 m it went from 43,840 in 20 to 23,488 in 14. Best of three warm software frames for plants plus the field material, earlier to new, in ms was 329 to 358 walking, 310 to 355 at 17 m, 222 to 151 at 51 m and 124 to 129 at 200 m. Low flight costs more. No extra texture or pass. Inspected six angles. See compare/#breeze, #lift, #trail and #aloft. 54 checks passed, terrain vertex reads unchanged. Need a new phone run.

## 2026-12-16 · Clouds in motion

Try ?place=prairie&dawn=1 with &hour=dusk or &hour=night and turn across the sky. &skyfix=0 returns to the previous rendering. Keep air parcels aligned by subtracting wind travel from the window shift. Reduce the depth jitter, favour fresh samples on turns and keep the ray grid proportional after rotation and fullscreen changes. The same sky pass uses one filtered lookup of the loaded v4 billows and gradients for lit folds at the edges when the atmosphere is present. No change to the cloud simulation, ray count setting or clouds.js. The current cloud branch tip was already an ancestor.

Matched 896 × 416 software WebGPU views of fixed test volumes through the game march, history, atmosphere and tone curve. Starting at 1124 × 447 then changing aspect ratio used 136 × 63 rays instead of 147 × 59. After a turn, pixels more than four levels away from the settled frame at the same angle fell from 15.53% to 12.74%. In a still view the mean green change between the last two frames fell from 0.148 to 0.125 out of 255. Warm median ms for the isolated cloud and sky test varied widely (day still 151 to 159, dusk turn 268 to 162, moonlight turn 155 to 277). No phone speed claim. See compare/#fairsky, #evening and #moonair. 55 checks passed and terrain vertex reads unchanged.

## 2026-12-16 · A low pass over the prairie

Try ?place=prairie&dawn=1&at=canopy&height=5. Fly forward across flowers and then hover. &skim=0 takes out the passing wake. The grass now follows the player probe even when flying disables footprints. Below 14 m, speed and height drive a short fan through grass, flowers and airborne petals. Stiff heads yield less. Existing wind, gravity, frost and the particle budget stay in charge. No new texture read, draw, simulation stage or particle pool. Extra work is arithmetic near the player and drawing any petals set loose.

The isolated WebGPU test flew at 24 m/s for 45 frames over a dense calm bed, 16,384 particle slots. It lifted 41 petals with a mean initial upward speed of 3.38 m/s. Zero in the earlier build, above the wake, hovering or with frozen heads. In the matched foliage test both passes drew 222,912 triangles in 40 draws. Best of three warm software frames 386 to 382 ms, the closer view 336 to 354 ms. Hover pictures matched exactly. See compare/#skimming. 56 checks passed and terrain vertex reads unchanged. Awaiting Galaxy results.

## 2026-12-16 · Wind in a rooted meadow and a softer sky

Fly low with ?place=prairie&dawn=1&at=canopy&height=10, then try Gust, Whirl, Lift and Gather. Wind strips petals. Grass and flower stems keep their roots and bend in the gust direction, easing upright over a longer time for a deep press. Lift and Gather can still tear them free. The leading edge of Gust still raises dust and spray but no longer leaves permanent damage. The bend lives in spare channels of Gr. &rooted=0 restores the old behaviour.

&wild=0 restores the denser flower placement. One Quaternius flower now keeps its identity across all three models. A 1.2 m lattice follows the world through each 384 m shift. The existing grid reaches 51 m at the shortest plant setting near the ground, previously 19 m. A staggered handoff and quieter flecks take over as the field shrinks in flight. Placement follows the existing prairie and jungle masks and Bloom. The old colour wash has been reduced. Grass has thinner distant blades and softer bands overhead.

The cloud appearance goes back two sampling changes. Use &balance=1 for the intermediate setting or &skyfix=1 for 1204. The default skips the repeating billow layer, returns to the wide depth sequence and keeps sky colours and the phone viewport fix (&skyfit=0). No edits to the shared cloud march. Compare /physics/compare/#wild, #hills, #recovery, #softsky, #softdusk and #softnight.

No new pass, texture binding, mesh buffer or per-frame allocation. The trade is bend arithmetic, a grass read for retained wildflowers and a filtered noise read in grass below .52 m per pixel. Fully modelled regions skip the four-cell projected head search. No new far texture read. On the isolated WebGPU rig, weakest plant setting, the 11.8 m camera drew 168,000 triangles and 32 draws after 177,216 and 34. Best of three warm SwiftShader frames 358 to 309 ms. At 2.5 m, 193,472 to 153,792 triangles, 40 to 39 draws and 347 to 289 ms. Above 200 m no foliage draws in either run, 129 to 137 ms at 200 m. Cloud test, 26-frame pan over a fixed volume with matched ray counts, median after warm-up 150 to 146 ms by day, 156 to 154 at dusk, 248 to 141 at night. Local timings vary and the phone has yet to be measured.

To isolate changes as the field recentres, the rig froze the projection, lighting and time at 11.8 m and turned only the plant selection by .03, .12 and .45 radians. Pixels changing more than 24 levels in any RGB channel dropped from 2.62 / 5.25 / 14.70% to .55 / 1.59 / 3.83%. A separate 32 × 32 WebGPU test ran the actual flower simulation at four-frame intervals. A 55 m/s gust for 1.07 s used to cut .85 grass to .543 and .80 growth to .586. Now both hold, petals drop to .411. Two seconds after release bend was .003 / .131 / .606 at 16 / 28 / 55 m/s. All were upright seven seconds later. The gust fan stripped petals only, a separate impact damaged roots, and both Gather and Lift stripped plants. 57 tests passed. Terrain vertex sample counts are unchanged.

## 2026-12-16 · Woodland materials and dusk

Use ?place=jungle&dawn=1&at=canopy&height=200 or ?place=prairie&dawn=1&hour=dusk. Add &penumbra=0 for the previous lighting. The clock, soft cloud sampling and plant simulation stay the same. Compare #crownlight, #leaflight and #twilightlight on the physics comparison page. Costs reports the new files it actually used. Each missing or truncated pack falls back independently.

The L4 completed six bark and twelve leaf materials. It stopped making visible progress on its first tree. Recovered and decoded all three completed texture packs and terminated the session. No complete notebook archive was produced. The notebook now checkpoints surfaces and individual crowns and offers mesh tracing as an option. Checked the new notebook syntax locally, no GPU rerun.

The other lighting was computed locally. Node rebuilds it from the three shipped surface packs and existing models with `node tools/colab/prepare-penumbra.mjs`. It projects 64 views of each of 15 trees and two fronds into a 112³ density volume, traces open sky and one diffuse bounce, then pads edges within each tile. 90,848,697 ray segments across all models. The sky integrates two scattering orders and ground reflection for each biome, 17 slices from dusk to moonlight. The shaders read these bakes using the existing bindings. All ten files reproduced with identical SHA-256 values. 159 WebP planes decoded. No empty angle among 1,088 canopy views.

The five mobile files including fronds and one sky total 9,534,988 bytes versus 8,323,782. Unchanged 512 px mobile textures, mip counts and draw structure, no added per-frame CPU code. The isolated overhead rig measured 256 to 278 ms for the best of three warm software frames. Dusk and moonlit test renders were 216 to 201 and 229 to 219 ms. Daylight clouds matched 1205 pixel for pixel on a test turn. These timings are local comparisons, pending a phone report. 58 tests, unchanged terrain vertex reads.

## 2026-12-16 · Recover from particle startup failures

Android Chrome reported VK_ERROR_UNKNOWN creating particles x1 in 1206. This happened during pipeline creation, before any particles were simulated. The exact driver limit is unknown. Phones now compile motion and birth separately. The two dispatches run in one timed compute pass, with one set of bindings and one census. An expired slot waits one frame before reuse. Desktop starts with the combined shader. Particle creation shares the gravity lift lookup for blades and petals.

The split adds a dispatch, a storage dependency and one extra check of each slot. No extra render pass, drawing calls, storage allocation, per-frame JS objects or change to display resolution. If a driver rejects either shader, try a smaller field-driven effect with reduced particle variety and motion. If even that fails, leave the sprite buffer empty and let the world run. Ordinary source and layout errors still surface. Costs and Flow report the selected route. Use ?place=prairie&dawn=1 and append &particlepath=basic for the lowest shader complexity or &particlepath=single to try the combined shader first.

59 automated tests passed. Terrain vertex texture reads unchanged. Ran all three routes in WebGPU on SwiftShader. No differences between combined and split in 110,592 slot samples across three configurations, including mixed live and dead slots, gather, whirl, stream and lift. The full game rendered at 823×384 CSS with DPR 3.75 on the split path and in a second, smaller run with VK_ERROR_UNKNOWN injected on both combined and split creation. The latter fell back to basic. Phone startup and 30 fps still need a device check.

## 2026-12-16 · Checkpoint 1 · L4 lighting and natural color

Try ?place=jungle&dawn=1&at=canopy&height=200, ?place=prairie&dawn=1&hour=dusk or ?place=jungle&dawn=1&hour=night. Append &gpulight=0 to return to build 1207 lighting and color, or &natural=0 to isolate the new light with the old grade. &gpulight=0&natural=1 isolates the grade. On /physics/compare/ try #canopygrade, #duskgrade, #nightgrade and #sunlitcrowns. Costs and Flow list the selected files, grade and particle pipeline.

The previous L4 job stalled on the first tree. The recovery uses a separate CUDA process with a 150 s progress timeout, bounded batches and a complete first pass before refinement. Its first attempt caught a host direction table passed to a device-only operation. Notebook faa7c8f explicitly transfers the table, checks its kernel inputs and reuses the 18 verified surface materials from 83bdca0. Final run on NVIDIA L4, 1,747 s of work, 1.325 estimated compute units for the worker. Every one of 17 canopies reached 131,072 samples per probe (289,353,891,840 paths). All four skies reached 8,388,608 samples per direction across 17 sunset-to-moonlight slices (2,190,433,320,960 paths). Checked the final archive, all nine hashes, WebP decoding and coverage in 1,088 views. Reject incomplete exports. Repack the extracted final archive with `node tools/colab/prepare-penumbra.mjs <folder>`. The six GPU lighting packs fall back independently to the earlier ones.

The far tree shader squares the albedo and applies ambient visibility. The unadjusted bake made the jungle too dark. Restore exposed tips at pack time using the mapped normal and visibility. The mobile jungle files including bark and foliage total 9,406,008 bytes, down from 9,534,988. Keep the same texture dimensions, samplers, draw calls, shader passes and particle code. At world load, integrate the sky over horizontal and vertical surfaces and rebalance the 32³ color table. Clock transitions interpolate ambient light through existing uniforms. Daytime still uses the original sun.

Matched game captures at 960 × 450 in all four maps. Prairie dusk mean display luma rose from 46.2 to 52.8 of 255. Jungle night rose from 24.2 to 28.3. For the same sunflower view, mean maximum minus minimum color channel fell from 105.3 to 80.3. The 200 m jungle camera uses the new crowns, fronds and sky. Seven new pairs on the comparison page. A scrollable selector keeps the picture in reach.

60 automated tests passed. Terrain vertex reads unchanged. The isolated overhead tree rig measured 287.2 to 253.1 ms median for three warm SwiftShader frames. Single isolated sky draws at dusk were 213.9 to 195.7 ms and at moonlight 192.7 to 183.7 ms. These are comparisons on a software GPU, with no phone performance conclusion. WebGL2 exploration opened at the 1.5 cap. Check the Galaxy with the normal preview and a Costs run, then compare a Flow run in the jungle.

Next after the phone review, include natural branch and leaf placement in the vegetation checkpoint. Anchor leaf stems at the twigs, vary the spacing and orientation by species, keep them attached in wind and check for floating or oversized clusters in the close, middle and distant views. Historical cloud restoration and Whirl and Gather remain later checkpoints.

## 2026-12-16 · Light on water and local skies

Try ?place=prairie&dawn=1&hour=night&demo=reflection or &demo=light. Append &lantern=0 for the previous Light. Tap the small sun to select Light, then tap its label or press L to cycle Orb, Day, Night and Clear. Use the large pad to cast. Holding 2.44 s gives 10× source strength and 12× the selected radius (50 → 600 m) with a soft edge. Steering preserves charge. One local sky stays put until replaced or cleared. It coexists with the orb. Double-tapping the Orb pad still changes the whole sky. Light makes no simulation brushes.

The old source followed the bed of a lake. Use mapped water depth for hover and reflect the orb along the existing ripple ray. The reflection follows the live normals, but hover height does not read back new floodwater. Keep the near visibility grid fixed at 24 m and fade to broad fill farther out. Grass and ground share filtered terrain visibility. One soft silhouette per clump avoids hard moving limb edges on the grass. Reuse two spare half-floats per clump and add one frame vector for the local sky. No new drawing pass or water texture lookup.

Matched WebGPU views of the prairie and lake at 960 × 450. Local day, night and reset kept dusk at 0.65 with 167 draws. In the isolated SwiftShader flower air stage with 32,768 instances and a charged orb, median times were 5.0–5.3 ms before and 6.6–6.7 ms after. The first version with full limb tests took 7.5–7.9 ms. These are software timings. 64 automated checks passed. Terrain vertex texture reads were unchanged. Tested WebGL2 touch controls and compiled 13 shader variants under six flag combinations. On the Galaxy run ?place=prairie&dawn=1&hour=night&bench=costs&benchlight=1 for the extra Light leg.

## 2026-12-17 · Checkpoint 2 · Meadow and branch attachments

In the physics preview, use ?place=prairie&dawn=1 and try &at=oak, &at=sunflowers or &at=canopy&height=62. Use &sward=0 for the previous fields and &shoots=0 for the earlier crowns. The Galaxy on 1211 held 29.97 / 30.01 / 29.91 / 30.01 fps on the ground, at 300 m, in a storm and with Light. It chose plants 3 and the basic particle path. Repeat with &hour=night&bench=costs&benchlight=1 on 1212.

Centre the planting window on the eye. The outer edge follows continuously while seeds remain fixed as the map moves. At plants 3, small flowers reach 73 m horizontally on the ground (was 51), large ones 76 m. Fade to the wind and flower colours on the land as they become subpixel. Above 155 m no meadow meshes remain. Fold the sunflower and daisy leaves at points on their bending stalks. Reuse the existing crop petals, blade layouts and power response. WebGL2 bakes the meadow colours into its simpler landscape.

Pin the new leaf sprays to the moving wood on oak, birch, thorn, broadleaf and kapok at both mesh levels. Build four layers with node tools/aaa/shoots.mjs from the existing foliage. Adds 596 kB on download and uses the same GPU slots and passes. Near oak goes from 473 to 503 triangles, the intermediate oak stays at 140. Other affected trees stay level or go down.

At 704 × 320 on SwiftShader, a fixed view with just the selection direction rotated 0.45 radians changed 7,865 pixels by over 24 in a channel before and 0 after. Isolated prairie stage, plants 3, median of three warm submissions. Ground 305 → 301 ms, 156,160 → 133,376 triangles, 40 → 51 draws. Sunflowers 385 → 285 ms, 232,896 → 177,984 triangles, 40 → 48 draws. At 51 m the longer overlap costs more, 172 → 222 ms, 27,200 → 36,992 triangles, 13 → 27 draws. These are software comparisons only. Short-circuiting the layer search gave identical tile lists at 50 camera locations. The power probe kept rooted grass through gusts and pulled it out with Lift and Gather. 71 checks passed. Compiled 18 shader modules in six configurations. No additional terrain vertex texture reads. Checked WebGL2 at 1.5 DPR and all five new pairs in the scene comparison.

## 2026-12-17 · Meadow motion

Try ?place=prairie&dawn=1, then &at=canopy&height=7&hour=dusk. Append &breeze=0 for 1212's meadow with the same lighting, trees and powers. The grass, flowers and painted hills follow the same travelling gust. Local wind and stored flattening take over at high pressure. Shorter height variation keeps the tips together. The two longest blades now curve through an extra joint. Redistribute seed and stem triangles to keep the grass counts at 35 / 16 / 6 and fold the small flowers more closely around their centres. Fade the rib of a blade as it gets narrower than a pixel. No extra drawing pass, sampler or full-screen filter.

Fixed camera, simulated 30 Hz, 704 × 320 prairie stage on SwiftShader at plants 3. Count a flash when luma changes by more than 13 of 255 then returns within a third of that change in one frame. Exclude the top 60 rows. Mean share at 3.2 m over 61 frames fell from 1.345% to 0.688%, at 10 m over 46 frames from 0.359% to 0.318%. This measures abrupt changes in the isolated wind test, including some legitimate motion. Draws held at 51. Triangles went from 133,376 to 132,288 and 150,912 to 146,752. Mean software stage times went from 434 to 443 ms and 457 to 497 ms during concurrent local checks. Retest on the phone with &bench=costs.

Verified Wind, Lift and Gather, 18 shader modules under seven configurations and four matched scene pairs. 74 checks passed on rerun. The randomized lightning distance test missed once, then passed five standalone runs unchanged. Terrain vertex reads stayed level.

## 2026-12-17 · Checkpoint 3 · Pre-Dawn clouds

Open ?place=prairie&dawn=1&at=sky with daylight, &hour=dusk or &hour=night. Add &height=300 for the high view. In the comparison, choosing a full image also selects the matching play link. &classicclouds=0 restores the sky from build 1213 (e24e9c0). Links with &v=1213 keep that choice unless explicitly overridden. Keep the other experiments available through &balance=1 and &skyfix=1.

Compared 089fea7 (wildlife) and 5db2b4f (before Dawn). The cloud march and v4 pack were unchanged. Restored the original separate near and far relief, sun and shade, opaque core, settled edge response and movement weighting. Use 0.10 for new samples instead of 0.06. Keep camera precision, the phone viewport fix, the L4 light on the world, moonlight and local Light. No changes to cloud physics or shared clouds.js. No new passes, texture reads or ray steps.

At 161 × 75 rays over fixed volumes, both choices matched their respective reference captures pixel for pixel at all three times. With 24 frames on SwiftShader, the share of pixels changing by more than five green levels between the final two frames went from 0.57% to 0.93% at noon, 0.16% to 0.44% at dusk and held at 0.01% under moonlight. Warm median ms for the isolated sky varied across runs, 1213 → classic over two runs, day 168–302 → 183–235 ms, dusk 171–180 → 176–195 ms, night 184–305 → 193–312 ms. These are software timings. On the Galaxy, 1213 held 30.01 / 30.01 / 29.94 fps on the ground, at 300 m and in the storm. Repeat &bench=costs on 1214.

77 checks passed. Terrain vertex reads unchanged. Checked still and turning cameras, and four settled in-game pairs over the prairie. Some hard edges remain in bright banks at 300 m. 56 comparison pairs and five replays checked on four viewport sizes.

## 2026-12-17 · Cloud edges through turns

Try ?place=prairie&dawn=1&at=sky and &hour=night. Turn, stop, then climb through the banks. Switch to &smoothclouds=0 for 1214 or &classicclouds=0 for 1213. The older numbered links keep those choices. See compare/#sky15day, #sky15night, #sky15dusk and #sky15high.

Keep pre-Dawn cloud relief, use the wind displacement when reading history and keep six percent new light at rest. The existing blue noise tile now pairs neighbouring rays near ⅓ and ⅔ of a step. Cancel the extra depth rotation as the four subpixels cycle. Apply a continuous coverage curve even through turns and let more sky through thin moonlit rims. A sliding mean over three history texels on each axis reduces the repeating fringe with the same four bilinear reads. No extra steps or passes. Cloud physics and the shared march are unchanged.

48-frame fixed-volume WebGPU test at 161 × 75 rays. Reproject the previous view by camera rotation and count pixels changing by over 10/255 in opacity on a 0.021 rad/frame pan. In 1214 → 1215 the share fell from 2.98% to 0.92% by day, 2.98% to 1.06% at night and 2.14% to 0.70% in the high view. From the last turning frame to 18 frames later, 10.75% → 6.15% by day and 10.75% → 6.51% at night. Warm medians for the isolated sky on SwiftShader in ms were 228 → 252, 242 → 257, 228 → 249. Timing varies with machine load. Check &bench=costs on the Galaxy. Some bright folds still look angular in the 300 m prairie view.

All 93 checks passed on rerun, including a missing ConvolverNode mock added to the audio test. No change to terrain vertex reads. Verified 60 comparison pairs, five replays and both flight links on the mobile layouts.

## 2026-12-17 · Whirl and Gather

Try ?place=prairie&dawn=1 with &demo=whirl, &demo=gather or &demo=throw. The last two release after five seconds. In play, hold Gravity over land and lift your thumb gently to let the ball drift, or slide to aim and throw. Switch back with &carry=0. Still pairs at compare/#carrywhirl and #carrygather.

The basic particle path used on the Galaxy followed field textures but missed the tight turn and the moving centre. Integrate captured slots once on all three WebGPU paths, in the same compute pass, with one extra dispatch only during the effect. Thin the nearby funnel, stagger new debris through at most 1,152 existing slots, keep the overdraw gate and let ordinary particles age out. Packed particles keep their remaining life in the same buffer. Only those already packed can follow the 3.6 s drift. Use the ordinary release if the driver rejects the extra pipeline.

In the flat-field test all 384 long-lived tracers made a circuit in 2.4 s (median 2.66 turns), with all 384 still packed 0.6 s after release on basic, split and single. Centre travel was 0.74 m drifting or 16.2 m thrown. Matched prairie captures, 65,536 slots, basic path, 90 particle steps over frozen fields at 30 Hz. Whirl within 15 m went from 206 to 2,038 particles, peak height above the aim from 1.4 m to 30.2 m. Gather within 3.65 m of the target centre went from zero to 4,258. The isolated 90 steps took 1,124 → 1,476 ms for Whirl and 1,067 → 1,624 ms for Gather on SwiftShader. Those timings include software dispatch and queue waits, and vary with machine load. A separate 12 s hold left 7,054 packed records, falling to zero four seconds after release.

All 100 tests passed, terrain vertex reads unchanged. Checked WebGL2 exploration startup, both play links, 62 scene pairs and five replays. Check &bench=flow on the Galaxy for frame pacing under load.

## 2026-12-17 · Denser Gather and caster movement

Try ?place=prairie&dawn=1&demo=gather or &demo=throw. Compare stills at compare/#densegather, #densegathernear and #densewhirl. Use &dense=0 for the previous density and &selfgravity=1 for the previous response. The 1216 link preserves both. Use &bench=flow&throws=1 to replace Lift and Crosswind with two charged throws. Ordinary Flow stays the same.

Read settled depths as well as airborne material, living grass, petals, water and ice at pickup. Keep the 65,536-slot pool. Feed it over two seconds, rotate incoming streams, and fade most fine debris soon after impact to free the next cast. Only draw a representative set where particles overlap. The existing lighting pass compacts visible indices for the existing draw, using about 256 KiB more storage without another render pass. Keep the caster out of gravity, its shock and throw wind, including the grid wake and camera shake. The other probes and ordinary weather still respond.

In the matched prairie test on the basic path, 3 s in, within 3.65 m of the same target, 4,258 → 51,224 simulated particles. Whirl within 15 m rose from 2,038 to 4,949. Gather submitted 5,414 primary cards plus 3,591 fine flecks. SwiftShader ms for 90 particle steps, Whirl 3,205 → 3,540 and Gather 3,364 → 3,229. Isolated particle draws into a clear target, ms per draw pair, Gather 1,159 → 190 and the close throw 936 → 164. Software timings include queue waits and vary with load. The phone's 29.99 fps was on 1216. Test 1217 on the device.

102 tests passed and terrain vertex reads were unchanged. WebGPU checks covered nine surface states, caster and aim at the same point, the three motion paths and a second capture after a throw. In the two-cast test the second ball rose from 2,104 to 46,901 after shortening the settling tail. Checked 65 comparison pairs and five replays on four viewport sizes.

## 2026-12-18 · Gather, drift and traveling Whirl

Try ?place=prairie&dawn=1&demo=drift or &demo=tornado. Compare at compare/#swarmhold, #swarmdrift and #swarmsent. Use &swarm=0 or &v=1217 for the previous settings. Repeat &bench=flow&throws=1 on the phone. Build 1217 measured 25.97 fps with 158 intervals over 50 ms. GPU work averaged 31.7 ms at 67% clock, with the worst cadence on the climb.

Gather rolls on a tilt, then peels apart in the local wind. Grit and spray fall sooner. A walking Whirl rotates debris about its moving centre, including the handoff when a second cast begins. Full-pool tests covered nine surface states and a repeated throw. All 384 tracers followed a moving Whirl through a slot change on basic, split and single.

Matched 960×450 prairie captures, basic path, 16,384 slots, fixed fields. The held ball used 4,975 draw instances, down from 8,700. Of those, 2,665 used textures of 192 flecks apiece. They share a trajectory per group and merge at distance. A gentle release left 7,956 packed at 1.6 s and zero at 3.1 s, versus 12,251 and 12,023. Two seconds after launch the middle 80% of debris above 4 m spanned 4.68 m across the view, up from 0.81 m.

Isolated paired draws on SwiftShader in ms, including queue waits. Held 188 → 132, separating 151 → 138, scattered 157 → 149, traveling Whirl 61 → 82. The fuller core covers more pixels and the moving funnel carries more particles. One 512 KiB texture array at load, no new pass or draw. Dry empty cells skip slide work. Under sustained phone misses the sky can use fewer rays and recover in quiet windows. &skyrelief=0 disables this separately. Terrain vertex reads unchanged. Phone frame cadence still needs a device run.

Full pool at 25 m and 3 s, 51,202 pieces within 3.65 m and 2,585 visible groups. The throw retained 50,787 live particles as it crossed the camera and submitted 2,071 instances. All 106 tests passed. Checked the WebGL2 exploration fallback, 68 comparison pairs and five replays at four viewport sizes.

## 2026-12-18 · Dune pickup and hold duration

With &dawn=1, Gather charges in about four seconds. Strong charges drift for up to six seconds or travel for up to 3.4 seconds. Holding and steering adds up to 18 seconds to Tornado's 12 seconds. Stationary Whirl lasts up to 24 seconds. Flying loses the ribbons and vapour, retaining surface spray. Oak and thorn shoots follow the parent branch with the same geometry budget. Compare with &surge=0, &fastcast=0, &flighttrails=1 and &sprigs=0 or use &v=1218 for all four.

The new sand layers carry 1,920 flecks per group with shared motion. Two extra layers cost 171 KiB, with no new draw or pass. On an 8 m sand bed after one four-frame update, Gather lifted 87.5 → 875 mm at the centre, 6.68 → 60.80 m³ overall. Whirl lifted 32.21 → 337.70 m³. The thin bed gave 30 mm at the centre, the empty one zero. The solver subtracts each transfer from the bed. In the 16,384-slot basic dune scene, 3,157 → 5,232 grains were packed at 0.8 s and 4,885 → 11,007 still held together 1.6 s after release.

Isolated SwiftShader draw times in ms including queue waits, 1218 → 1219. Held 159 → 122, drifting 142 → 125, launched Whirl 82 → 91, breakup at 3.1 s 41 → 155 with debris still aloft. The first 24 simulation steps took 267 → 315 ms. Kept the old counters after a slower workgroup trial. Skip guaranteed invisible ranks, redundant sand transforms, dry empty exchanges and snow slides on snowless faces. Terrain vertex reads unchanged. Checked all three particle paths, caster immunity, WebGL2 startup, 72 capture pairs and five replays. FLOW now separates GPU costs for each cast. Sustained phone performance still needs the dune run with &bench=flow&throws=1.

## 2026-12-18 · Stable crowns, amber Light and individual grains

The 96 m chunk centre used to switch a grove's meshes together. Nearby trees now switch at their own distance with a 6 m dead band. Batched copies leave cut and shadow indices intact. On a 6 m move toward the densely planted dune pool, plant triangle counts changed by 95,709 in 1219 and 2,861 here. End draw count 23 → 19. The palette maps bright midtones down once at load. Orb light has an amber halo, softer spill and a matching water glint.

The 65,536-slot particle pool keeps its existing tiers. Gather and Whirl also use 102,400 independent 32-byte states for 3.125 MiB, with one dispatch and one point draw in existing passes. Wind, terrain, gravity and the cast fields act on these grains. No card or shared texture fleck enters the new counter. The GPU readback test moved 102,400 grains through a mixed sand and snow Gather, a 9 m throw and a Whirl. In the dune view with the ordinary pool at 16,384, 102,079 extra grains were live while holding and 102,400 in the moving funnel. Held card coverage fell from .386 to .182 screens before point rendering.

Software GPU times include queue waits. Held particle draw 122 → 161 ms, moving Whirl 91 → 134 ms. The isolated 75-step held simulation took 1.01 → 9.88 s. Phone frame times need measurement. Terrain vertex reads unchanged. Try &at=palms on desert or &hour=night&demo=light on prairie. Compare via &steadytrees=0, &softgrade=0, &firefly=0 or &points=0 with &dawn=1. &v=1219 restores all four. Run &bench=flow&throws=1 to check frame cadence and live counts.

## 2026-12-18 · Great Gather, meadows and prairie herds

Wide casts tied source angle to final latitude, leaving a gap in the ball while it formed. The 3.2 s cleanup also ended motion abruptly. The WebGPU point path now keeps 500,000 independent 32-byte states (15.26 MiB) and advances one of four banks per step, summing elapsed time and power travel. A moving sample draws up to 102,400 at once with velocity prediction. At 30 fps each grain updates at 7.5 Hz. Loose material drifts and settles for 7–30 s, subject to time powers, map boundaries and reuse. After cleanup only 512 ambient slots remain. This is local debris motion, without grain-to-grain collision or mass transfer back to the terrain.

In a mixed-material GPU readback 500,000 grains moved over four steps, 105,239 in the inner half-radius. The 2,048-slot duration check found 572 live at 29 s and 512 after 30 s. In the prairie 50 m rig, held draw 163 → 178 ms and traveling Whirl 135 → 133 ms. The 75-step hold simulation took 12.25 → 13.94 s. These are software GPU timings with waits. Check the Adreno with &bench=flow&throws=1 before inferring phone fps.

Grass and ground share lighting across distances. Folded flowers use the existing mesh budget. House surfaces use the existing normal atlas close up, with matching distant colors and approximate roof profiles when cut. Deer, horses and wolves take three of five prairie herd slots when suitable ground is available. Revised the goat, sheep and monkey meshes. Terrain vertex loads unchanged at 32/52/28. Use ?place=prairie&dawn=1&demo=great for the wide cast, &longdrift=0, &meadowlight=0, &villagedetail=0 and &wildherd=0 individually, or &v=1220 for all previous settings.

## 2026-12-18 · Prairie courtyard windows

Sculta 0.4.7 made eight solid oak pieces. Blender 5.2.2 evaluated the instances and fitted them to the two narrow openings of the courtyard. The packed village texture has different timber and lattice coordinates from the gallery model. Use the packed coordinates for both the intact and cut house. The frame, sill and inset panels add 328 triangles per close courtyard. The middle range adds eight triangles, the distant range adds none. No extra material, texture, frame allocation or draw call. Run tools/joinery/bake.py as described in its header to rebuild the geometry.

Matched prairie rig captures used 14 calls for the intact row and 13 for the split row in both versions. Close picture timing 5487 → 5223 and split 10468 → 9645 in the rig's raw timer units on software WebGPU. These single samples do not establish a speedup or phone FPS. Terrain vertex fetches unchanged. Check ?place=prairie&dawn=1&v=1222 against &joinery=0 or &v=1221. The comparison page shows both the intact front and the cut.

## 2026-12-18 · Guardians, spells and the falling keep

Open guardians/ for the roster or use ?place=prairie&dawn=1&boss=3. Spells and Bosses open from the HUD, Q and B on a keyboard. Guard (R) works during a cast. Bosses is also the fight pause and timing screen. &arcana=0 hides the combat controls and skips combat pipelines. WebGL2 remains exploration only. See ARCANA.md for controls, scope and phone checks.

12 articulated guardians across four maps. One visible boss uses 1,898 to 3,400 triangles and the existing contact shadow pipeline. The practice tower breaks into 155 independently moving blocks, batched into one draw. Nine spells use the existing pad, linked portal view, powers, building cuts and two batched effects pipelines. The 749 × 298 Prairie rig showed 121 calls and 355,647 triangles before and after in the same idle view. A standing or breaking tower added one call. Software picture samples across the tower and combat ranged from 5,108 to 5,737 in raw rig timer units. These are functional checks, not a phone FPS measurement. Terrain vertex reads still 32/52/28. Check sustained combat and charged Skystrike on the phone.

Direct links now start audio on the first gesture. Rebuilt the missing 587,904-byte effects bank with tools/audio/bake.mjs. Four short stereo terrain responses, noise-based wind, rolling thunder and bubble water. Chrome loaded all four at 48 kHz. Spells, creatures and ambience have separate levels. No music or third-party generated audio added.

## 2026-12-18 · Fine grain motion

Each bank updates every fourth step. Extending its last velocity past a tight turn sent grains too far outward. Whirl and held Gather now interpolate the last interval, trading up to three frames of visual delay for smooth turns. Straight throws keep prediction. A moving vortex carries its accumulated displacement between slots and jumping the aim clears stale throw travel. One packed workgroup counter replaces two local atomic adds for a captured grain. No new render pass, draw, texture fetch or runtime buffer. Compare /physics/compare/motion/#vortex and #centre, or switch &grainmotion=0. The 384-grain replays use matched GPU states on flat terrain. Mean absolute change in frame displacement per axis during a cast fell from .316 to .046 m for Whirl and .056 to .009 m for Gather.

Prairie and dune GPU readback at 50 m showed 500,000 live and captured, 499,997 moving over the last four steps of the hold, all 500,000 moving on both throws, both recaptures and the travelling Whirl. The renderer samples 102,400 fine points per active frame plus the separate material cards. At 3.47 seconds into release, 116,306 prairie grains and 2,279 sand grains were still held. A 2,048-slot duration check found 572 live at 29 seconds and 512 ambient motes after expiry. Matched ground and 200 m views checked. Terrain vertex reads unchanged at 32/52/28.

Software WebGPU, with queue waits. Particle draw samples in ms for hold / first throw / Whirl went from 184/179/156 to 172/164/147 on prairie and 173/172/154 to 162/154/145 on dunes. Compute results were mixed. The 95th percentile of four-step block means for the same stages went from 206/197/169 to 208/182/174 and 193/181/172 to 199/182/177. These are isolated stages. Check sustained flight, storms and throws on the phone with ?place=prairie&dawn=1&bench=flow&throws=1&v=1224. No phone frame rate inferred.

## 2026-12-18 · Grass and flowers in flight

The mobile terrain shader now keeps the filtered 1.3 m grass clumps as the 10 m patches come in. The stems and ground share a single wind calculation. Flower patches still follow the live field after a cast. No new texture, pass, geometry or fetch. Compare /physics/compare/#meadowair and #skyfields at 150 and 300 m. The links switch &meadowair=0 or 1 on build 1225. Earlier numbered links retain the old ground.

Nine matched 960 × 450 software WebGPU pictures included ground, low flight, a half-metre camera move, high flight, dusk, night and the amber orb. Draw calls and triangles matched in every pair. Terrain vertex loads remained 32/52/28. Single picture pass samples in ms at ground / 150 m / 300 m were 6256 / 5185 / 4257 before and 6129 / 4651 / 4062 after. These software timings cannot establish a phone speedup. Check the moving detail with &bench=flow&throws=1 on the phone. No new texture masters used.

Retested a 50 m Gather on prairie and dunes. Both showed 500,000 live and captured, 499,998 moving over the hold cycle, all 500,000 moving on two throws, two catches and a travelling Whirl. At 3.47 s after release, 116,324 remained bound on prairie and 2,256 on dunes. The point draw samples 102,400 per active frame. Storm flight pictures at 183, 256 and 300 m were sampled separately from the timing route.

## 2026-12-18 · Phone comparison for particle work

Build 1226 keeps the previous shaders by default. Try Standard and Trial at /physics/compare/motion/#flow for the same one-minute route in prairie or dunes. With &grainwork=1 each workgroup shares the height of each active Whirl centre. Each grain still checks its own landing. The draw skips lighting for points that have already faded to zero. If a driver rejects either pipeline, that stage retries the earlier shader. FLOW reports which stages actually ran.

Both settings reproduced the counts above over all four banks. The mixed-height GPU test in tools/tests/grain-work.js compared every word of the half-million records and their counters after Gather, single and twin Whirls, Time and release. All matched. The drift test ended at 512 ambient motes. The full route used 102,400 point submissions per active draw plus the primary cards. Across 16 paired 960 × 450 pictures, mean absolute channel differences stayed below 0.06 on a 0–255 scale. Terrain vertex loads stayed at 32/52/28.

SwiftShader with queue waits gave mixed results. Compute p95 in ms per step from four-step averages for hold / first throw / Whirl went from 211/202/173 to 196/189/194 on prairie and 208/200/182 to 198/187/201 on dunes. Particle draw samples at 300 m in a storm fell from 107 to 98 ms and 146 to 122 ms. A clear flight sample rose from 28 to 41 ms and 27 to 42 ms. Leave the trial optional pending phone frame intervals and hitches.

## 2026-12-18 · Prairie courtyard roof and oak beams

Build 1227 fits the courtyard with stepped tile edges, rafters, brackets and a timber surround. Sculta 0.4.7 and Blender 5.2.2 baked the parts against layer 2 of the existing 512 px village atlas. The close model adds 316 triangles, the middle adds 18 and the far model is unchanged. Snow fills the tile edges. When the roof buckles, the painted roof takes over. The two cut planes use the same mesh. No collision, texture or material changes.

Try /physics/compare/#eaves or #lamplit and switch between &eaves=0 and 1. The play links start on the path facing a real prairie courtyard. The amber pair uses a staged row of homes. The night link leaves casting Light to the player.

Matched 960 × 450 software WebGPU views kept 232 calls on the playable path, 14 in the isolated row and 13 after cutting it. The 150 m, 300 m, far and collapsed views matched pixel for pixel. Raw picture timer samples for close / split / 150 m / 300 m were 5995/10499/3927/3545 before and 6058/10961/3980/3663 after. Terrain vertex loads stayed at 32/52/28. Phone frame times still need FLOW.

## 2026-12-18 · Throw and release

Build 1228 keeps all four grain banks aligned with the moving ball between physics updates. The draw uses each grain's last integration time and contact state. A throw that expires in flight transfers its remaining travel once. The existing frame uniform grows by 64 bytes. No extra particle buffer, render pass or draw. Compare &grainflow=0 and 1 or open /physics/compare/motion/#toss. Earlier numbered builds keep the previous motion.

The paired WebGPU capture follows the same 384 grains across a catch and a second throw that breaks up. Peak horizontal centre error fell from 1.22 to 0.20 m. Frame steps over 2 m fell from 1,336 to 11. The largest step during breakup fell from 2.65 to 0.73 m. Regenerate with node tools/tests/grain-replay.mjs --toss.

In both prairie and dunes the 50 m hold had 500,000 live and captured, 499,998 moving over four steps. All 500,000 moved through two throws, both catches and travelling Whirl. After 3.47 s of gentle release 116,324 were still bound on prairie and 2,256 on dunes. The draw samples up to 102,400 fine points. Terrain vertex loads stayed at 32/52/28.

SwiftShader compute p95 in ms per step from four-step batches including queue waits for hold / first throw / Whirl went from 192/205/174 to 174/198/184 on prairie and 196/203/180 to 170/188/180 on dunes. Prairie Whirl was slower in this run. Test frame intervals and hitches on hardware with &bench=flow&throws=1. The separate build 1226 workgroup trial remains opt-in.

## 2026-12-18 · Prairie blades in sunlight

Build 1229 stores the direction of each grass blade in two unused vertex fields when the mesh is built. Light follows the twist and wind bend, fading to the mean before the edges become too small to resolve. A cooler green and warm straw palette carries through to the hillside and torn blades. The mobile WebGPU comparison is at /physics/compare/#sunward and #fieldtone. Use &meadowtone=0 to restore 1228 lighting. No new texture, vertex, draw call or pass.

All 17 paired 960 × 450 views matched in draw and triangle counts. These cover walking, backlight, the courtyard, flight to 300 m, dusk, night and the warm orb. In the foreground patch at the starting hill, average saturation fell from 70% to 61%. Single SwiftShader picture samples in raw timer units went from 6391 to 6256 at ground level, 5731 to 6048 facing the sun, 5047 to 4819 at 150 m and 4421 to 4137 at 300 m. Terrain vertex reads stayed at 32/52/28.

The prairie and dune stress runs reproduced all four banks' live, moving, bound and material counts from 1228 through both throws and catches, release and moving Whirl. Compute p95 in ms per step from four-step batches including queue waits was 174/184/184 on prairie and 177/201/183 on dunes for hold / first throw / Whirl. These software samples don't establish phone cadence. Use &bench=flow&throws=1 to check on the phone.

## 2026-12-23 · Solid things, softer skies, better models

Builds 1239 to 1248, on 1238 (atlas-station). On by default from 1240; a link with &v= below that keeps the old pictures. Each part has a switch.

**Physics.**
- Rubble (game/keep.js, game/quarry.js) is rigid bodies with corners: it turns about its own centre, tips off a ledge, slides on a steep face and settles. Before, 123 of 155 bricks of a felled tower came to rest tilted more than 15°; now 20 do, on the slope of the heap. A brick whose support is taken away falls (it hung 0.88 m up for good). A loose stone no longer passes through a standing wall. A 50° face lets a stone go, a 25° one holds it. Tower heaps come to rest in 4.5 to 5.2 s; a chip rolling down 14° takes up to 10.9 s, so two deadlines in quarry.test.mjs went from 200 and 220 steps to 330. No assertion changed.
- Trunks and house walls are solid to the player, the eye stops at buildings, and a jump pressed a moment early or just past an edge counts (game/solids.js, game/camera.js, game/player.js).
- Thrown people and animals bounce off walls and slide off roofs; arrows and spears stick in houses, stones drop (game/folk.js).
- Somebody new to a scene no longer reads a ground height asked for before they came. Some stood up to 24 m in the air.

**Picture.** &softcloud=0 (grey, billowing clouds in place of navy patches), &crisp=0 (textured village ground, dressed tower stone, ears on the grass, sharper slanting ground), &leaves=0 (the leaf sprays below and the gaps kept in far crowns), &fur=0, &carved=0. The traveller's speckles are gone: a triangle's own facing now settles which way its light falls. Snow firs near by grow on their own trunks, and less snow shows on a bough from beneath. The distant banana was baked emerald, three times as bright as the plant, on a tan trunk; it and the tree fern now take the near plants' colours.

Shadows cast on the ground by houses, animals, guardians and towers (SHADOWS in gpu/wgsl/folk.js) pale with thin cloud instead of nearly vanishing beside the traveller's own, and a long one is lifted a little so it does not dip under a rounded hill. Hot stone (gpu/arcana.js) glows inward from its broken edges; it used to wear an orange frame.

**Models.**
- Leaves: tools/aaa/shoots2.mjs draws site/assets/aaa/shoots_v2.bin (6 sprays of 512², 1.06 MB in place of shoots_v1's 0.60) in about 13 s. Nothing licensed goes in. Side twigs and needle boughs raise the triangles of a near / middle tree: birch 465/146 to 765/196, oak 503/140 to 703/190, ponderosa 431/88 to 547/136, broadleaf 523/134 to 683/184, kapok 678/172 to 846/232, thorn 423/192 to 551/272.
- Animals keep the shapes, proportions and coats restored in build 1154. New on them: hair, wool or horn worked out in the fragment, markings that feather, one bend of light across the joins of body, chest, hump and haunch, and a rounded hump.
- Guardians: soften() in gpu/boss-shapes.js shares normals across facets that turn less than 52°, so orbs are round and blades keep their ridge. Stone, shell and hide get grain, pits and cracks, warm bright inks reflect as metal. No texture is read.

**Testing here.** Chromium with --disable-dawn-features=tiered_adapter_limits lets SwiftShader give 48 textures to a shader, which opens the phone's own texture path (24). Without it a software picture shows the fallback. Clouds need about 16 frames to settle before a picture; earlier there are dot grids beside them. The five GPU suites find Chromium through tools/tests/gpu-browser.mjs.

**Not measured.** All of this was seen in software rendering. The phone's frame rate with the fuller trees, fur and guardians is unknown: run Costs in the jungle first (most leaves). If it falls short, try &leaves=0 first (a guess from the triangle counts).
