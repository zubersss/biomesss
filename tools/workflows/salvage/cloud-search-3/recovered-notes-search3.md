<!--
Recovered by the salvage on 2026-12-04, verbatim, from the transcript of session cloud-search-3: the session's own working
notes file (scratchpad/NOTES-search3.md on the stopped container), written at 03:33:13 UTC and appended at 03:39:04 UTC (the
append was the last thing it did before its usage limit; the append's command ran, its result was never seen). The two
parts are joined as the file would have stood. Nothing below this comment was changed by the salvage. Paths and workflow
ids refer to the stopped container and no longer exist.
-->
# cloud search 3: working notes (my own; survives context loss)

Branch ccr-b27f577a-uc4k9k-cloud-search-3. Report to write: tools/workflows/cloud-repos-3.md. Coordinator session_01R5Bri2bX21ZErPTnAC9z8G.
Sent: first shortlist (~03:14), update 2 (~03:25). Still owed: report, push, final summary.

Read routes that work: gh api search/repositories, search/code, search/commits (needs a word); raw.githubusercontent.com by curl to stdout.
NOT: gh api repos/..., github.com HTML by curl. Nothing cloned/saved/run. Tools of mine: scratchpad/tools/dump.py (journal reader),
verify-args.js, sweep-args.js (workflow scripts taking args).
Workflow journals: /root/.claude/projects/-home-user-biomesss/7106a5af-cc25-50ed-a621-2ea143df4268/subagents/workflows/<id>/journal.jsonl
 sweep1 wf_129e0f78-b52 (done) | sweep2 wf_ced62a58-1c5 (done) | sweep3 wf_fea97051-549 | verify1 wf_c0f81109-70b | verify2 wf_7728deb0-a04
 verify3 wf_2ba0bf6f-945 | verify4 wf_0d6040c5-86b | design panel wf_d05dbb87-52f
Summaries saved: scratchpad/s1b.txt s1c.txt s2a.txt s2b.txt s2c.txt s3a.txt v1a.txt v1b.txt v2a.txt

## Engine facts (ours)
- Air box: sim.js CLOUDS/SKY2D ~line 2253: 96x96x24, 64x64x80 m, rgba16f (vapour, cloud, smoke, sunlight), a quarter a frame, 0.07 ms on phone.
  Diagnosed wind (ground wind low, 1.6x prevailing aloft), rise from heat/cloud/smoke/whirl/lift, capacity holds(y)=exp(-y/520), rain-out, 4 light taps.
- Window 1024 cells x 3 m = 3072 m; box spans 2x = 6144 m. March 344x137 at the phone floor, 30 steps + 3 light steps, 2.34 ms; history 0.24 ms.
- March outputs MOut light(rgb,T) + depth(d0*A, dm*A, dyn); frame group reads tSkyPic layers 0,1 and shadow layer 2 (cloudShadow).
- Powers reach sim stages through U (brushes[8], whirls[4], extra[0] black hole, rainAt/sky rain call, timeAt, lightAt, tGrav, tWind).
- Marks map CLOUD_EDIT 512^2 rg16f, 12 stamps, EDIT_TAU 300 s; two shader sets (plain/marked).
- Cloud base 370-490 m over ground (CLOUD_LIFT 230 + 0.15 x place base). Towers today up to 2.6 km; highLayers alto 3.2 km, cirrus 6.8 km.

## Verified (sceptic agents)
- GarrettGunnell/CS2-Smoke-Grenades @17f55793: NO licence -> ideas only. Fill value = distance from SEED (not depth into body); noise eats
  whole body; holes = analytic round cones looped per sample, not in light march; 500 coarse + 150 fine steps + 16 light; quarter res.
- rubenaryo/Cumulus @fd97783d: README MIT badge, no LICENSE, metadata null, bundles Guerrilla Nubis pack -> ideas only (credit Nubis talk).
  Light cache 256x256x32 RGBA32F (tauSun, tauVert), every frame, 1.5-2.2 ms on laptop RTX 4070; view march one fetch; procedural volume
  not wired in (#define GPU_CLOUD 0); collision alpha heals 0.01/s; march 2.1 far / 20 ms close.
- lukaciko/CloudRenderer @31d5edf8: MIT (file LICENCE, (C) 2013 Luka Cindro) -> may port with credit. Dobashi rules confirmed; spheres not
  ellipsoids; no wind; blur 5^3/216; CPU, 2 steps/s. Take: control field w ("cloud wants to exist here": form ~ w, die ~ 1-w, 22^(-d/size)),
  activation wave as growth trigger.
- silvanm/weatherbox @7d6b2d1e: MIT (c) 2026 Silvan Muhlemann -> may port with credit (leave out hash12 = Dave Hoskins, viridis fit).
  Constants: condRate 0.5/s, cloudEvapRate 0.15/s (asymmetric: "so cumulus puffs survive mixing"), autoThresh 6e-4, autoRate 0.01/s,
  accrRate 3, rainEvapRate 0.03/s, lcp 2500 K per kg/kg, rain fall 6 m/s. 2D, 40 Jacobi, desktop only, not conservative. Scale must be remapped.
- JyveAFK/paintedclouds @d0679542: NO licence, 18 days old, single upload, never run on a real GPU -> ideas only. Static bake (blocking,
  readback), 200 m voxels, 8 reads per shaded step (4 normal taps), light steps quadratic spacing; no effectors.
- X13-A/SDF-clouds @bcc3d9cb: NO licence -> ideas. Static offline SDF (brute force r=15), light map R8 512x64x512 baked once
  (sun T x AO), density = depth inside/500 with erosion band pow(1-d/band,16); one-read ground shadow; "2 ms" unsupported.

## Unverified yet (sweep agents' words; checks running)
- pmndrs/clouds @ace2838b MIT (c) 2026 pmndrs contributors; WGSL Nubis-cubed: profile (depth into body), SDF by separable EDT in compute
  (range per turn), voxel light grid (sum density to sun, straight up; half res rgba16f; amortised 8-16 frames; back texture swap),
  reduceColumn prefix sum, lgMarch step grows 12%; storm-cell generator; M-series only: cloud passes 0.09-0.64 ms at 720p. Ships Guerrilla
  pack "treated as MIT" (never take assets).
- jonnyglessner-jpg/StormLab MIT: storm plan (design.ts planStorm/stormAt) painted by BUILD compute into RGBA8 3D; LIGHT pass 1/3 res
  (sun two-lobe 0.72e^-0.38t+0.28e^-0.07t, sky from above, underside term).
- mesochaser2425/weather3d @838ae228 MIT (AI-written, fetches data): cloud FRACTION per cell + blobMask; warpTC +-0.6 cell; note
  "if/continue cost +30%".
- devendrn/newb-x-mcbe @13e9c877 MIT (c) 2024 devendrn, 219 stars: phone shader pack; cloudDf boxiness inset+smoothstep, 5 steps, no
  texture reads, height-of-hit shading (I read clouds.h myself: confirmed).
- jgaston93/fovea Apache-2.0: puffs -> 128^3 grid by atomics, 64^3 sun depth volume; volume beats puffs 3-25x eye-inside (desktop).
- Rolandjg/fableflight @0b273aff MIT (394 stars in 3 weeks; AI-made; ships installers): vol.wgsl splat 40x40x48 + blur + light
  (sun depth, glow, up depth, density).
- 888wing/huamo no licence: fog box follows player by whole-cell shifts, capsule emitters with divergence, heal; M4: 786k cells 3.9 ms.
- cmillsap/Storm @b6ddf0b2 no licence: sim condensate IS the cloud; coarse max volume; light rebuilt only when sim stepped.
- niels747/2D-Weather-Sandbox @0fe98cf1 GPL-3 (170 stars): feedback chain (latent heat lifts; rain evaporation cools -> downdraft).
- wouterraateland/dcgrid @cf3a689d GPL-3: weather.wgsl formulas; light_density + light_volume passes.
- jkeywo/cloud-formation-test no licence: one-pass lattice (I read weather.wgsl: pressure relaxed from divergence, upwind fluxes,
  inversion cap, cloud-top cooling); 0.087 ms/tick desktop.
- Bercon/incendium @16c14f83 (licence NOASSERTION; agent says MIT?? check): light baked by ONE sweep per column along a primary axis.
- nixolas1/ekko @51bd5481 no licence: lightColumns() per column top-down, stores density + exp(-d) + exp(-0.25 d), 24 samples.
- cprai/flight-sim-experiment @f53422e6 no licence: light volume read pins sunlit skin to slices (bands); fix: near taps + volume beyond,
  average DEPTHS; measured light pass costs (desktop).
- Gavin-Sears/Webnado @2b035dd0 no licence: Kessler microphysics WGSL (Cyclogenesis paper), sedimentRain as separate donor-cell pass.
- WeebLabs/Nightscape MIT (107 stars): SDF + depth to light + depth up baked into 256x96x256; single index.html.
- RudAns/GTL-Render-VoxelClouds MIT: UE5.8 Nubis-cubed; light grid 256x256x32 over 8 frames; BC1 SDF pitfall.
- jaafersheriff/Cloud-Renderer @00de0a33 MIT: billboards voxelised, cone tracing through mips toward light.
- CesiumGS/cesium @73687a47 Apache-2.0: CloudCollectionFS.glsl ellipsoid billboards, Gardner 1985 shading (I read it).
- maajor/Mesh-Cloud-Rendering @27ebf849 no licence: Sea of Thieves mesh clouds; per-vertex occlusion lobe -> sun/sky T; blur passes.
- RafaelBroseghini/cloudy MIT: blob lists per tile in RGBA8 texture; Box2D springs: clouds dent/split/merge; GTX1660Ti 4-13 ms.
- jpcpais01/city-views no licence: Godot Mobile/Android: 30 boxes x 14 steps, "body then rim" density.
- DroDigital/Fog-Roguelite no licence: displacement channel (holes close by themselves), recenter by whole cells.
- Vaei/MobSky @22398cdb MIT: footprint mip (MobCloudLod), 4-tap doubling shadow; no measurements.
- feibj/Cloud no licence + ripped texture: "Snapdragon 888 < 1 ms, 64x64x16, shadow baked in b channel" (README only).
- bearworks/URPSeaCloud @79facd02 MIT: "30 FPS Android 1080p Adreno 618" whole frame. ramalingamthangamani/URP-Volumetric-Fog (MIT text):
  "Half res x 16 steps ~0.6-0.9 ms on Quest 3" unsourced.
- zuanyang0809-droid/smoke-studies MIT: "why it reads as liquid" (hard iso-surface = goo; need see-through fringe, absorption, expansion).
- Others: Qendolin/better-clouds MPL-2 (instanced puffs + light ramp), javiergcim/MakeUpUltraFast LGPL (two heightfields from one 2D read),
  veloren GPL (two-tap sun access; mist by terrain altitude), zentixua/incoming GPL (two-stream slab light), AshenOneArt/HPVolumeCloud
  (phi_fwd diffusion term; MIT+attribution over HDRP-derived), huwb/volsample MIT (world-fixed sample planes), goldflag/blue-water-sea-and-sky
  MIT (BSM cascades, ground shadow in slices), jacobjohnston/pyreal (puffs.wgsl one card per body, 20->8 steps, 32 balls),
  dli/flow MIT (half-angle slicing, incremental sort), tokoik/flowmetaball MIT, AlexStrook/UnlitClouds CC0, peeweek smoke lighting MIT,
  Exos45xyz/pure-art MIT (opacity shadow maps 16x64x64), pmndrs/drei MIT (layout+fade), Unity-Technologies/VolumetricLighting MIT (fog
  ellipsoids add/multiply), diharaw/volumetric-fog MIT, frostbone25/Unity-Baked-Volumetrics MIT (Quest 2 "works"), SamG-Coder/RealFireThreeJS
  MIT (phone profile unmeasured), AndrewVoirol/indicatrix (orographic source term), HeinrichZ/CloudField (all rights reserved; Kessler),
  tonytgrt/TyphoonMaster (2.5D cloud-top field, two-phase flow detail), Eymeric65/volumetrics-lab, nonamecrackers2/simple-clouds (PolyForm).
- Injection attempts: none that addressed tools. Noted: CK42BB/procedural-clouds-threejs (README: run 'claude install-skill ...'),
  RudAns/GTL (README: hand source to an AI assistant), StormLab HANDOFF (addressed to "any AI assistant", informational), StormLab-2.0 CLAUDE.md
  (not read), goldflag (published "for AI coding agents"), install/build commands in many READMEs: none followed.

## Design (as sent to the panel)
Cloud volume following the player ~128x128x32 (48x48x30 m, ground..960 m); S state rgba16f + D draw (density, fraction/body, tauSun, tauUp);
seeds (lobes) for the weather's heaps + sim water + heal; grid rides the prevailing wind (no smear); compute a quarter a frame; light by
recurrence/sweep; far sky coarse volume or column map; quarter-res march ~16 iterations, 1 volume read + rim noise; powers write into it;
storm cell painted by life cycle. Second choice: opaque lit lobes into the quarter-res picture + blur.
My own risk notes: numerical smear at low CFL (~180 m/min) -> ride the wind; vertical growth by rule not advection; light lag 1-2 s ok;
tower height > 960 m?; high clouds (cirrus) not covered; seam at 3 km (elevation ~8 deg).

## Later (03:37): round 3 done except splat-clipmap; round 4 launched wf_4558fa70-e40 (standalone-vr, small-engines, flight-space-mods,
newest-wgsl, newest-others). Report draft started in repo: tools/workflows/cloud-repos-3.md (head + candidates A-E; design sections to add).
Verified since: pmndrs/clouds @ace2838b MIT (own code light-grid.ts/.wgsl.ts ok; density.wgsl.ts = port of Guerrilla pseudocode: never);
StormLab @f5bd6873 MIT (all commits by AI agents; new Function on in-repo strings); fovea Apache-2.0 (main, no SHA; ideas: warm-started
diffusion light, depth into body = 1-exp(-2 dens/mean dens), brush weights normalised); lattice @579588aa no licence; cesium @73687a47
Apache-2.0 (screen-space impostor, light constant, rim formula alpha = 1.3 (N.V^3 - W)); meshcloud @27ebf849 no licence (blur chain ~0.5-0.6 ms
by count; no scene depth test). Bercon/incendium @16c14f83 MIT (c) 2025 Jerry Ylilammi & Veikko Sariola: light sweep per column (I read it).
Round 3 extras: NoAtmoFX GPL (blast warp with piled rim), bevy-coven/bevy_elements MIT/Apache (photon-diffusion slab light formula:
S = E[P e^-tl p + a sqrt(mu)/pi (tb+z)/(tl+tb+2z)], z = 2/(3(1-g))), Iwillbewarlock/GroundFog GPL (continuity: pushed fog piles up beside
the hole; Skyrim mod), rsteth/three-planet-clouds MIT (puff banks with a shared flat base), lejrimostfa/force-field-vfx-threejs MIT (two grids,
light by diffusion passes), AoralsFout/interactive-fog (advect noise coordinates), VagabondTech/smokescreen Apache (carved tunnels refill).
My light plan: two column sweeps, each 1 read a cell: vertical (tauUp + draw copy), and sun in SHEARED coordinates (tauSun exact, no lag).
Sceptic's independent estimate of cheapest faithful form: fixed 12-16 step loop, 1 packed read + 1 noise: 0.3-0.8 ms; light folded into the
air step ~0.2 ms; total 0.5-1.0 ms (estimate, not measured).
