# Cloud search 3: first shortlist (2026-12-04 03:15 UTC), as sent to the coordinator

Kept here so that the sessions building the new clouds can read it. The full report will be
tools/workflows/cloud-repos-3.md on branch ccr-b27f577a-uc4k9k-cloud-search-3 (and cloud search 2's:
tools/workflows/cloud-repos-2.md on ccr-b27f577a-uc4k9k-cloud-search-2). Read-only search: nothing was cloned,
saved, attached or run. Licences as the search read them: check again in the final report before porting a line.

A fact about our own engine that decides the design: the simulation ALREADY has a cloud body, the air box
(wgsl/sim.js CLOUDS: 96 x 96 x 24 cells of 64 x 64 x 80 m, vapour / cloud water / smoke / sunlight, moved by the wind
and the powers' winds, lifted by heat, condensing, raining out; 0.07 ms a frame on the phone). The picture hardly
shows it: the visible clouds come from the weather-map noise, and the box is only added on top. The owner's "actual
density and reactions" is that box made finer and made the picture.

## Three best so far
1. A voxel cloud volume with the light kept in the volume and a "depth into the body" value (ideas only, neither
   has a usable licence):
   - rubenaryo/Cumulus @fd97783d (README badge says MIT, no LICENSE file, metadata null; bundles Guerrilla's Nubis
     voxel pack: ideas only). RaymarchCache.cs.hlsl: a compute pass stores per voxel (optical depth to the sun,
     optical depth straight up); the view march reads light with one fetch, no light steps. UpdateNVDF.cs.hlsl:
     clouds are built in the volume from a few CPU seeds as smooth-min blobs; the signed distance is the solid core
     and noise only erodes a shell; a fourth channel holds what objects knocked out and heals by itself.
   - GarrettGunnell/CS2-Smoke-Grenades @17f55793 (no licence: ideas only). The smoke's voxel value is "cells from
     the edge" (flood fill), so density = solid inside, noise eats only the rim (a body without grain); bullets cut
     analytic holes with a noisy rim.
   - frostbone25/Unity-Baked-Volumetrics (MIT; README: works on Quest 2, no figures): light lives in a low-res 3D
     texture, one tap per march step.
2. Rules that grow, move and rain out the density (two MIT, portable with credit):
   - lukaciko/CloudRenderer @31d5edf8 (MIT, (c) 2013 Luka Cindro; LICENCE read). A clean Dobashi automaton
     (humidity / activation / cloud bits, growth from neighbours) where ELLIPSOID SEEDS set the chance to grow or
     die: cloud keeps forming inside a seed and evaporating outside it. Seeds are what the weather and the powers
     would move, grow, shrink and stack.
   - silvanm/weatherbox (MIT, LICENSE read; 2 days old, 3 stars): the moisture kernel in one small shader:
     condensation with latent heat, cloud to rain above a threshold, rain evaporating below the base. 2D only; the
     formulas port.
   - jkeywo/cloud-formation-test (NO licence, 6 days old: ideas only): the same thing as one solver-free WGSL
     compute pass on a 64 x 64 x 32 lattice (vapour, cloud, ice, rain + heat, pressure, wind), 0.087 ms a tick on a
     desktop GPU.
   - SamG-Coder/RealFireThreeJS (MIT, new, 1 star): a full WGSL 3D smoke solver with a phone profile (32 x 64 x 32).
3. Clouds as lit puffs: CesiumGS/cesium @73687a47, packages/engine/Source/Shaders/CloudCollectionFS.glsl
   (Apache-2.0, 16k stars). Each cloud is one billboard whose pixel shader meets an ellipsoid, shades it as a solid
   (Gardner 1985: normal light + a texture function) and makes only the rim see-through with Worley noise. No march
   at all, a real rounded body, runs in WebGL on phones (their claim, no figures read yet).

## The design the search leans to: "the air box becomes the clouds"
- One world-anchored cloud volume in the cloud layer only, finer than today's box: about 128 x 128 x 32 cells of
  48 x 48 x 20 m (6.1 km wide, 640 m deep, rgba8: cloud water, depth into the body, light from the sun, light from
  above), stepped a quarter a frame as the air box is now (about 131k cells a frame; today's box does 55k for
  0.07 ms).
- Rules: today's air box rules (wind, heat lift, condensation, rain-out, mountain lift) + seeds in the Dobashi way
  for the weather's own clouds + weatherbox's rain kernel. The light is swept through the volume by the same
  compute pass.
- Picture: the quarter-size march reads the volume once per step (density, body, light together) and a detail
  noise only near the rim: about 12-16 steps x 2 reads, no light steps, against today's 30 steps x 3-4 reads + 3
  light steps. Dark flat bases and lit tops come from the baked light; no grain inside because noise never touches
  the core.
- Far sky (beyond 3 km of the eye): a second coarse copy (128 x 128 x 16 at 192 m) or lit ellipsoids in Cesium's
  way from the same seeds; to be decided by cost.
- Powers: all write into the volume or move seeds: wind advects, heat evaporates and lifts, water feeds vapour,
  gravity drags cloud down as fog, ice makes it fall out, storm gathers seeds and stacks them into a tower that
  rains, mist rises into it, time scales the step, the black hole winds it in.
- Second choice: Cesium-style lit ellipsoid puffs driven by the particle simulation (each puff pushed, torn, burnt
  one by one), drawn into the quarter-size cloud picture.
- To measure first on the phone: the new march's cost with a stand-in volume (16 steps x 2 reads at 344 x 137),
  then the 131k-cell step.

# Update 2 (2026-12-04 03:26 UTC): better sources, the design refined

Rounds 1 and 2 of the sweep mostly in; round 3 and the adversarial checks running. Details are provisional until
the checks are in (the final report pins commits and licences). The design is unchanged and now has permissively
licensed WGSL sources, so formulas may be ported with credit, not only ideas.

## New sources
- pmndrs/clouds (MIT, WGSL/WebGPU; created 2026-11-25, 2 stars). A voxel cloud renderer whose "voxel light grid" is
  the light-in-the-volume proposed here: a half-resolution rgba16float 3D texture with (summed density toward the
  sun, summed density straight up), built by compute, amortised over 8-16 frames by z-slices into a back texture
  that is swapped when complete; a per-column pass gives the from-above term as a prefix sum for free; it stores
  optical depth, not transmittance, so it filters linearly. Risk: it redistributes Guerrilla's voxel cloud pack
  "treated as MIT" by the owner: code yes, assets never. Measured on a desktop GPU only.
- jonnyglessner-jpg/StormLab (MIT, WGSL/WebGPU; new account, 0 stars). For the Storm power: a storm's life cycle
  as a pure function (towering heap, anvil, rain shafts, decay) that a compute pass PAINTS into an RGBA8 3D texture
  (cloud, rain, material), plus a light pass (sun transmittance with a two-lobe fit, sky from above, a
  dark-underside term). This is how a made storm can live on and be lit by the same volume.
- mesochaser2425/weather3d (MIT, WGSL; author says the code is AI-written; fetches map data at run time: read
  only). Two cheap tricks for a coarse volume: each cell stores the FRACTION of it that is cloud, and the march
  concentrates the same water into heaps covering that fraction (separate heaps with gaps instead of thin even
  haze: the cure for "evenly white lens"); the lookup is warped by wind-carried noise by about half a cell so
  cells never show.
- devendrn/newb-x-mcbe (MIT, 219 stars, since 2023): the one find MADE FOR PHONES (a shader pack for the phone
  edition of a block game). Its "rounded clouds" turn a blocky coarse cell map into rounded pillows with an inset +
  smoothstep remap, marched in 5 steps with no texture read and no light steps, shaded by the height where the ray
  stopped. No timings stated, but it is what phones run. The remap goes straight onto our volume's reads.
- jgaston93/fovea (Apache-2.0; new, 0 stars, AI-assisted): "puffs are the gameplay objects, a small world-locked
  volume is what is drawn": puffs splatted into a 128^3 grid with atomics (mass conserved), a 64^3 sun
  optical-depth volume, a march of about one voxel per step. Its own measurements (desktop) say the volume beats
  drawn puffs by 3-25x once the eye is inside. This is the bridge if things are to be pushed "one by one" AND have
  a body.
- Data point: feibj/Cloud (no licence, uses a ripped texture: never touch): "mobile volumetric cloud, Snapdragon
  888 under 1 ms, a 64 x 64 x 16 texture with the shadow baked into a channel". The only phone figure found for
  light kept in the volume; unverified (README only).
- Ideas only (no licence or GPL), each confirming the same structure: JyveAFK/paintedclouds (lobes cut at a flat
  floor -> one signed-distance volume + baked sun and sky light, one fetch per step, baked slice by slice),
  X13-A/SDF-clouds (transmittance map 3D + erosion only near the surface), 888wing/huamo (a WGSL fog box that
  FOLLOWS THE PLAYER by whole-cell shifts, capsule emitters with divergence: an explosion thins, a pull gathers; a
  heal term), niels747/2D-Weather-Sandbox (GPL, 170 stars: the feedback chain that makes storms build and die:
  latent heat lifts, rain evaporating under the base cools and sinks), maajor/Mesh-Cloud-Rendering (opaque cloud
  meshes into a low-res target with per-vertex sun/sky transmittance, then blur: no march at all; the cheapest
  "body", cannot be flown through).

Correction from the first sceptic (the CS2 smoke): its fill value is distance from the seed, not depth into the
body, and its noise eats the whole body, not only the rim: so rim-only erosion must be our own rule (X13-A, Cumulus
and paintedclouds do have it).

## The design, refined
1. One cloud volume that follows the player, from the ground up to about 950 m (so mist, steam, smoke, fog and
   cloud are one body), about 128 x 128 x 32, stepped a quarter a frame by one compute stage that reads the powers
   from the simulation's own uniforms (as the air box does today). Rules: the air box's + latent heat and
   rain-evaporation cooling (weatherbox MIT; 2D Weather Sandbox as idea) + seeds for the weather's own heaps
   (lukaciko MIT) + whole-cell shift with refill at the rim (huamo, idea).
2. Light in the volume by compute, amortised: optical depth to the sun and from above (pmndrs/clouds MIT, StormLab
   MIT); the ground's shadow read from the same volume (no shadow march).
3. Picture: quarter-size march, about 12-16 steps, 1 volume read + 1 rim noise read a step; body from cloud
   fraction + inset remap (weather3d MIT, newb-x MIT); footprint-based mips so nothing sparkles (MobSky MIT).
4. Storm power: a storm cell painted into the same volume by a life-cycle function (StormLab MIT) on top of the
   rules.
5. Far sky: a coarse second volume (192-256 m cells) or a 2.5D column map (cloud base, top, water per column); to
   be decided by cost.
Second choice (cheaper, stylised, weaker when flown through): opaque lit puffs drawn into the quarter-size cloud
picture with sun/sky transmittance per vertex and a blur (the Sea-of-Thieves way via maajor, Cesium's ellipsoids
Apache-2.0, better-clouds MPL as idea), puffs moved one by one by the particle simulation.
