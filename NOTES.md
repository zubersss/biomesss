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
