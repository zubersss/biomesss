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
