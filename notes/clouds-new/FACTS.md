# Facts for the cloud design panel (biomesss, round 5, package clouds-new; written 03:25 for clouds-volume, brought up to date 2026-12-04 for clouds-new)

Repository: /home/user/biomesss (branch ccr-b27f577a-uc4k9k-clouds-new). READ-ONLY for the panel: do not edit, build,
run browsers or servers. Read the files named here as needed. Do not fetch, clone or run anything from the internet.

## The owner's words (the only brief that matters)
"get rid of these clouds as a whole keep looking through github till you find a better match closer to the ground
with actual density and reactions I also do want it to react to the powers as well". The picture of what they dislike
(tools/workflows/owner-434-desert-clouds.jpg): flat lens shapes, grainy rims, evenly white, high up.
The game: a WebGPU physics sandbox for ONE phone (Samsung S23 Ultra, Adreno 740, Chrome, landscape, 30 fps; the
quality governor's ceiling is about 11 ms of GPU work a frame at full clock). The owner is not a programmer.
First the steady 30 fps, then the physics, then picture quality. "Gorgeous at 30 fps beats photoreal at 20":
stylised painterly naturalism, bold readable shapes.

## The brief (tools/workflows/r5-prompts/clouds-volume.txt, read it whole) in one paragraph
"The air box becomes the clouds": the visible clouds must BE a simulated body in a low, world-anchored volume
(starting figures: 128 x 128 x 32 cells of 48 x 48 x 20 m, rgba8: cloud water, depth into the body, light from the sun,
light from above; stepped in parts a frame). Rules: carried by wind, lifted by heat, condensing, raining out,
lifted by mountains + seeds for the weather's own clouds (Dobashi: cloud keeps forming inside a seed, evaporating
outside) + a proper rain kernel; light swept through the volume by the compute pass (the march takes NO light steps).
March at quarter size: one read a step (density, body, light), detail noise only near the rim (solid inside, no
grain), dark flat bases, lit tops, soft full shapes; fewer steps and reads than today; must not cost more than today,
should cost less. Bases low: think 120-250 m over the ground, cloud touching high hills, fog possible in valleys;
ONE figure raises/lowers the whole layer. Far sky beyond the volume: a coarse second copy, or lit ellipsoid puffs
from the same seeds (a sister package builds puffs). Reactions as physics in the volume for the world and EVERY power:
wind carries and tears, heat evaporates and lifts, water/rain feed, gravity drags down as fog or lifts into towers,
ice makes it fall out as snow, the storm power gathers seeds and stacks a dark raining tower, mist rises into it,
time slows/speeds/stops/rewinds it, the black hole winds it in, a bolt lights it from inside, the flying player
parts it, the Sword (a coming power) cuts it along a line. The menu's Reset restores the sky. Then the old clouds
(weather-noise march, its textures, uniforms, tests) are removed whole. Governor knobs: steps, the volume's update
share, the far sky. Seeds are published as a small array (place, size, strength, kind) for the puffs package.
Shortlist of ideas and their licences: tools/workflows/cloud-shortlist-3.md (read it).

## What changed since this sheet was first written (READ THIS: it overrides the rest where they differ)
- ONE cloud package now (clouds-new) owns the near sky AND the far sky. Brief: tools/workflows/r5-prompts/clouds-new.txt
  (read it whole, then clouds-volume.txt which it amends).
- The owner's latest complaint (notes/regression-439.md): with today's base 370-490 m over the ground, flying at 600 m
  over the prairie the eye is INSIDE a flat grey cloud and sees nothing; over the snow a flat grey ceiling; flying just
  under the base the march costs 2x. The new clouds must look right from inside (a body you fly through: soft, lit,
  not a grey screen) and from above, and must NOT cost more under the base than elsewhere.
- tools/workflows/cloud-shortlist-3.md "Update 2" (read it): the search's refined design: one volume that follows the
  player from the ground up to ~950 m (mist, steam, smoke, fog and cloud one body); light as optical depth (sun and
  from above) built by compute and amortised by slices into a back texture swapped when complete, from-above as a
  prefix sum per column (pmndrs/clouds, MIT); the ground's shadow read from the same volume; a coarse cell stores the
  cloud FRACTION and the march concentrates it into heaps with an inset + smoothstep remap (weather3d MIT,
  newb-x-mcbe MIT, made for phones), lookup warped by wind-carried noise by ~half a cell; a made storm as a
  life-cycle function painted into the volume (StormLab MIT); whole-cell shift with refill at the rim (huamo, idea).
  Licences are provisional: check before porting a line; ideas may be used freely, code only from MIT/Apache/BSD.
- Seeds written by the stopped session (src/gpu/cloudseeds.js, wired to nothing; read it): 32 x 32 seeds of 672 m
  cells over the 21.5 km world in a frame drifting with the wind aloft, 8 floats each (x, z, r, h, s, base, flat,
  lump), lives of 7-15 min, slow weather systems, 128 re-worked a step, powers' lasting marks (burn/gather) per seed,
  reset(). Its own "4 storms x 8 floats" must be replaced by the storm package's list (below).
- The STORM package (restarted at the same time) owns storms. Its interface (tools/workflows/salvage/storm/NOTES.md,
  provisional): powers.storms = world.sky.storms: Float32Array 3 x 8, window metres: x, z, radius m (1e5 = whole
  map), strength 0..1 (0 none) | age s, life left 0..1, held 0/1, whole 0/1. engine.skyFx.storms: same in world
  metres. engine.skyFx.storm (frame uniforms 400..403): one tower x, z, radius (1000 + 1.6 r), grown 0..1 (for today's
  clouds). Sim uniform `storms: array<vec4f,3>` (x, z, rain radius, call) and WGSL rainCalled(q) used by the air
  stages for rain. Storms live 45-120 s after release, drift with the wind, several at once (3).
- The MARKS MAP is merged (notes/cloud-marks.md "Interface for the new clouds"): engine.editTex rg16float 512^2 texels
  of 64 m (32768 m, repeats), x = burnt 0..1, y = gathered 0..1, addressed (window p + F.world.xy - drift) / 32768,
  fade ~5 min, live flag (two compiled shader forms: with/without the map), stamp table by power in _cloudEdits
  (gale burn, great whirl gather, heat burn, crush burn, lift gather, gravity gather, slam burn, wide rain gather,
  wide freeze burn, time rewind/fast heal, black hole burn, called storm gather). The new clouds may use it as source
  and sink in the volume, or replace it with direct brushes: either way the powers' reactions must not get worse
  than build 479's (a heat hole that heals in ~5 min, a lift heaps cloud, the black hole swallows it, time heals).
- clouds-puffs' recovered work (tools/workflows/salvage/clouds-puffs/NOTES.md and its patch: src/gpu/wgsl/puffs.js,
  src/gpu/puffs.js: Cesium-style lit ellipsoid puffs on instanced cards drawn into the quarter-size cloud target with
  under-blending, a 48^3 Worley lump texture, shadow quads into the shadow map; never compiled) MAY be used for the far
  sky or the horizon if it looks and runs better than a coarse copy of the volume.
- Wide powers: Water, Ice, Mist, Time, Bloom, Storm reach 1500 m and "whole map" (radius 1e5, strengths scaled);
  Gravity, Fire, Space stay 4-50 m; the Wind is already wide. A whole-map power acts on the whole window.
- Today's cloud base: groundMean (cloudground.js) + CLOUD_LIFT 230 + CLOUD_BASE_K 0.15 x place figure (desert 1750,
  prairie 1150, snow 1050) = 370-490 m over the ground (common.js). The march (clouds.js) also has high layers
  (altocumulus ~3.2 km, cirrus ~6.8 km over the base) as two reads per ray.
- Cost of the march today on the phone's floor at build 426: pass clouds 2.34 ms, history 0.24 ms, air box 0.06 ms.
  The governor's 'clouds' knob: steps 30/22/15/10.

## What exists today (read the code where your design depends on it)
- src/gpu/wgsl/clouds.js: today's visible clouds. A march through weather-map noise (2D weather 256^2, 3D shape 64^3,
  3D detail 32^3, all rgba8 with mips, made at load by src/gpu/cloudnoise.js; a 64^2 blue-noise tile) with the air
  box only added on top. Per march step: weather read + shape read + (near, front of cloud) detail read + air-box read;
  per lit step 2-3 light steps toward the sun (each weather + shape). Steps per ray 30/22/15/10 (governor knob
  'clouds', CLOUD_STEPS in engine.js). To be DELETED at the end; its noise textures may be reused for rim detail.
- Passes (src/gpu/engine.js frame()): 'clouds' = the march into a quarter-size target (cloudW x cloudH, 2 layers
  rgba16float: light rgb + transmittance a; distance where it starts, mean distance, lightning share). Each frame the
  march takes ONE of the four half-size pixels under each of its own (SUB_ORDER) with a blue-noise jittered start.
  'cloud history' = CLOUD_RESOLVE: reprojects last frame's half-size history, clamps it to the 4 nearest march samples,
  blends (counts marches per pixel), and in the same pass draws the cloud SHADOW MAP into layer 2 of the history
  (256 x 256 texels of 90 m round the eye: 8 cloudAt samples toward the sun per texel, a 64-row band a frame).
  Everything drawn later reads the history through the frame bind group (tSkyPic, common.js: cloudsBetween,
  cloudsOver, cloudShadow, cloudSky, skyPicSmooth). That reading side should stay as it is (terrain shader is at
  16 of 16 textures and must not change shape).
- Phone cost at build 426 (ms at full clock): pass clouds 2.34, pass cloud history 0.24, sim clouds 0.06 a frame,
  sim rain and shadow 0.02. Phone picture at its floor: about 1376 x 548 main, march 344 x 137 (47k pixels), history
  688 x 274. (Sharper when the governor has room; march capped at 550 x 219.)
- The air box (src/gpu/wgsl/sim.js CLOUD_COMMON, CLOUDS, SKY2D; src/gpu/sim.js field C and K, SLABS, ALWAYS):
  C = rgba16float 3D 96 x 96 x 24: vapour, cloud water, smoke, sunlight. It spans TWICE the simulation window
  (6144 m; the window is 3072 m of 1024 cells of 3 m) and y = 0..1920 m ABSOLUTE in layers of 80 m. Stepped a quarter
  of the box a frame (4 steps at once), semi-Lagrangian advection with the wind field (2D 256^2, ground wind; the
  prevailing wind aloft), rising over heat (S.y temperature), in cloud, in smoke, up whirls, by the gravity lift;
  mountain lift from the ground height; vapour from open water / wet ground / boiling; smoke from fire (S.w);
  rain call (U.sky.z at U.rainAt.xy radius U.sky.w); condensation above holds(y) = exp(-y/520); rain-out above 0.55;
  sunlight = 4 samples toward the sun. K = rgba16float 2D 96^2 (stage 'rain and shadow', SKY2D): rain rate reaching
  the ground, sunlight reaching the ground, column cloud, column smoke. K IS READ BY: water depth (rain fills),
  sand and snow (snowfall), ground state (wetness, drying in shade), fine detail (rain rings), particles (rain drops
  and snow flakes fall where K.x says), probe (the game reads rain at the player: sound, folk), the terrain's shader
  (cloudSky: K.y is the box clouds' shadow, times the cloud layer's shadow map). These readers must keep working and
  their shaders must not change shape (keep skyUV(q) and K's meaning: K may be made by a new stage).
- The simulation's uniform U (struct Sim in SIM_COMMON, wgsl/sim.js lines 33-80) already carries everything about
  the powers: 8 brushes (x, z, radius, kind | dir x, z, strength, mode | prev x, z, aim height, spare), whirls,
  driven winds (streams), the black hole (extra[0], extra[1]), mist puffs (fogs: x, z, radius, thickness), time
  bubbles (timeAt), bolts (kind 6 brushes, strikeAt), rings of force (kind 15), portals, sun direction, wind,
  sky (cloudiness, humidity, rain call, radius), rainAt, cam, world (window corner in the world). Helper functions
  there: whirlAt, powerWind, gravityWant/lightAt/heavyAt/gravAir, timeAt, strikeAt, shockAt, fogAt, falloff, areaOf.
  Brush kinds: 1 wind (mode 0 driven/gale, 1 whirl), 2 fire/heat (strength > 200: strong heat), 3 water (jet, spring,
  rain), 4 gravity (mode 0 lighter, 1 heavier/slam, 2 gather, 3 directional: lift when e.w < 0, crush when > 0),
  5 ice, 6 lightning bolt, 7.. mist (CPU puffs -> fogs), 9 bloom, 15 ring of force, 16 time (mode 0 slow, 1 fast,
  2 rewind, 3 stop). Wide powers (round 5): radius up to 1500 m, and "whole map" = radius 1e5.
  A new compute stage is declared in sim.js `load()` with this.declare(name, code, inputs, outputs, {samplers}); a
  stage may be spread over frames (SLABS) and scheduled (ALWAYS / SCHEDULES); every stage gets U.
- The window moves through a 21.5 km world in steps of 384 m (Sim.shift: every field is copied shifted by whole
  cells and the incoming strips refilled from the map; 384 m = 6 air-box cells of 64 m = 8 cells of 48 m). F.world.xy
  (frame uniform) / U.world.xy = the window's corner in the world. Places: prairie (flat, ground roughly constant),
  desert (dunes, a plateau), snow (valleys ~300 m, ranges to ~1600 m: window means differ by 660 m). The flyer's
  ceiling is 1400 m over the sea; the player walks, sprints (8 m/s) and flies (fast).
- Cloud height today: base = cloudGround + CLOUD_LIFT (230) + CLOUD_BASE_K (0.15) x place figure (src/main.js
  CLOUDS: desert 1750, prairie 1150, snow 1050) = 370-490 m over the ground; src/gpu/cloudground.js gives the
  ground the clouds stand over (fixed per world in prairie/desert; in snow 0.4 of a 12 km-wide mean, eased 40 s).
- The weather (src/main.js turnWeather): world.sky.cloudiness 0..1 (place's own + slow sine + squalls every 5 min),
  squall 0..1, humidity, wind that veers and gusts; per place CLOUDS = { cover, coverK, type (0 flat .. 0.5 heaped ..
  1 towers), base, thick, sigma }. Desert: mostly clear, a few heaps. Prairie: heaps, some decks, towers. Snow:
  decks and heaps, low over valleys.
- Storm today: world.sky.rainCall 0..1 at (rainX, rainZ) radius rainRadius -> engine.skyFx.storm (x, z, 2600 m,
  grown 0..1): a tower over the area with an anvil, a dark base that dips, rain curtains (in the march), and in the
  air box: cloud water loaded there -> K.x rain. The Storm package (another session) will make storms of any size up
  to the whole map that live on after release; its interface is not yet published; plan for: a list of storms
  (x, z, radius, strength, age) from the CPU.
- Powers' marks on the clouds today (to be replaced): a 512^2 rg16f "burn/gather" map painted by CPU stamps
  (engine._cloudEdits) for heat, crush, slam, lift, gather, gale, great whirl, wide rain, wide freeze, black hole,
  called storm, time rewind/fast. Marks last minutes. Also engine.skyFx whirl turn / wind push / time lag, applied by
  cloudMove() as coordinate warps in the march. Mist is drawn as analytic fog banks (common.js fogBanks, F.fogs).
- Lightning in the march: F.bolts[4] (x, y, z, phase): a column of light inside the cloud. Rain shafts under a storm
  are drawn by the march too (a detail-noise read under the storm base).
- Hard phone rules (BRIEF.md): at most 16 sampled textures per shader stage; no shader compile, texture creation
  or upload, or mip generation during play (uniform/storage buffer writes each frame are fine); no garbage per
  frame; a change of SHAPE in a hot shader can cost several times more on the phone's compiler than it shows on a
  desktop (a wrapper function + atomics + barrier made the sand stage 6x slower): keep shaders flat, few branches,
  no loops with texture reads inside that could be unrolled by hand cheaply, no barriers/atomics. rgba8unorm
  storage textures are written with textureStore; 3D rgba8 with linear filtering is fine; half-floats lose
  precision under 6e-5. Tile-based GPU: every render pass clears and stores; do not add render passes lightly.
- Software-GPU testing only in this container (no phone): pictures at 1204 x 540, per-pass GPU timestamps that do
  show a shader getting heavier, counts (steps, reads, cells, passes).

## What the panel must decide (a design must answer ALL of these, concretely, with figures)
1. The volume: dimensions, cell sizes (uniform or not vertically), format(s) and exactly what each channel holds
   and its encoding; where it sits vertically (relative to what; how the ONE height figure moves it; snow's
   1300 m of relief; fog in valleys; a storm tower's height); how it is anchored to the world as the window moves in
   384 m steps (copy-shift like other fields, or toroidal/wrapped addressing with only incoming slabs re-seeded).
2. Its relation to the air box C and to K: replace C, refine part of it, or sit beside it and exchange. Where smoke
   and steam live and how they are drawn. How K (rain, shadow, column cloud, smoke) is made so every reader works.
3. The update: stage(s), cells per frame, how it is spread over frames (and what that does to advection and to
   reactions' latency: a power should visibly bite within about a second), the exact rules in order (advection
   scheme and its diffusion: thin 20 m layers and semi-Lagrangian smearing; condensation; seeds; rain kernel;
   evaporation; orographic lift), precision in 8 bits, stability.
4. The seeds (start from src/gpu/cloudseeds.js; storms from the storm package's list): what a seed is (fields), where they come from (the place's CLOUDS figures, cloudiness, squalls,
   weather systems across the 21.5 km world), how many, how they are stored and reach the GPU, how they move, are
   born and die, how deterministic (a benchmark sees the same weather every time), how the far sky and the puffs
   package read the same ones. How a cloud TYPE is expressed (fair heaps, decks, towers, valley fog).
5. The light: how sun light and sky light are swept in the compute pass (direction of the sun is fixed per place but
   tilted; cost in reads; convergence when only part of the volume updates a frame), what the two light channels
   mean, and the shading formula in the march (dark flat bases, lit tops, silver rims, no grain; storm darkness;
   lightning from inside).
6. The march (including the eye INSIDE the cloud and just under the base, at no extra cost; and the view from above): segments, step count and distribution, reads per step, how the rim detail is applied and where the
   "depth into the body" comes from (computed how, in which pass), early exit, how it stays cheaper than today
   (count reads per pixel for sky rays, horizon rays, rays from above), how it feeds the existing history/resolve,
   rain shafts, the eye inside a cloud, and grazing rays near the horizon (the slab is thin and wide).
7. The far sky beyond the fine volume (puffs from the salvage, a coarse copy, or a 2.5D column map) (from the ground, anything under ~4-8 degrees of elevation is beyond 3 km):
   coarse second volume vs analytic lit puffs from the seeds vs both; consistency with the near volume (no visible
   seam at 3 km, a cloud that drifts in must become the simulated one); cost.
8. The shadow on the ground and the light under the clouds (today: shadow map in history layer 2 + K.y).
9. Every power's reaction (and whether the marks map stays as source/sink or is replaced by direct brushes) as physics in the volume (list each power from the brief and the rule that produces
   it), which act on cells, which on seeds (lasting), and what Reset does. The cheapest robust way for the storm.
10. Cost on the phone: cells/frame, texture reads per cell, march reads per pixel, passes added/removed, memory;
    governor knobs; risks for the phone's shader compiler; what to measure first.
11. Build order in steps that each show something (step 1 must be: the march of a stand-in volume with baked light).
