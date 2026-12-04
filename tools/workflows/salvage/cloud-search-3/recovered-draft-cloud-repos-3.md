<!--
Recovered by the salvage on 2026-12-04, verbatim, from the transcript of session cloud-search-3
(session_01R5BrhzA5WfGLyiiLpCGCRG). This is the draft of tools/workflows/cloud-repos-3.md as the session wrote it in its
own working tree at 03:34-03:36 UTC (a Write of the head, then an append of "The candidates worth a line"). It was never
committed or pushed and the file is gone with the stopped container. The session meant to add the design, the ranking, the
per-power table, "State of this report" and the ruled-out list; it never did. REPORT.md in this folder completes it from
the rest of the transcript. Nothing below this comment was changed by the salvage.
-->
# Cloud search 3: clouds as a simulated, reacting body near the ground (2026-12-04)

The owner, after build 439: "get rid of these clouds as a whole keep looking through github till you find a better
match closer to the ground with actual density and reactions I also do want it to react to the powers". Cloud
search 2 looks for clouds that look better; this search looked for what it is least likely to cover: clouds as a
real body that the world and the powers act on. DRAFT while the last checks run: see "State of this report".

## How it was done (and what was never done)
- Read-only. Nothing from any repository found was cloned, downloaded to disk, attached, installed, built or run,
  and no code, binary or asset of theirs is in this repository. Reading went through GitHub's search endpoints
  (`gh api search/repositories`, `search/code`, `search/commits`) and through single source files printed to the
  terminal from raw.githubusercontent.com and cut short (never saved, never piped into anything). The API for other
  repositories (`gh api repos/...`) and github.com pages are refused in this container and were not worked round.
- Three sweeps of GitHub, 22 search angles in all, each by its own read-only agent (run 2 wf_129e0f78-b52,
  wf_ced62a58-1c5, wf_fea97051-549), then adversarial checks of 23 repositories by sceptic agents told to refute
  the licence, the claims about the code and the fit to the phone (wf_c0f81109-70b, wf_7728deb0-a04,
  wf_2ba0bf6f-945, wf_0d6040c5-86b), then a panel of four sceptics on the recommended design, read against this
  engine's own code (wf_d05dbb87-52f).
- "checked" below: a sceptic read the licence file and the source at the pinned commit. "seen": a sweep agent read
  the README or part of the source; treat those facts as leads.
- Licence words: "port" = MIT, Apache-2.0, BSD, CC0, Unlicense or zlib, uncontradicted: formulas and structure may be
  re-written by hand with credit in NOTES.md. "ideas" = no licence, GPL/LGPL/AGPL/MPL, source-available, or
  contradicted: the idea only, never a line of code. Nothing is taken as a file in either case.

## What changes the question: the engine already has a cloud body
The simulation's air box (src/gpu/wgsl/sim.js, CLOUDS and SKY2D) is 96 x 96 x 24 cells of 64 x 64 x 80 m holding
vapour, cloud water, smoke and sunlight, moved by the wind and the powers' winds, lifted by heat, condensing where
the air cannot hold the vapour, raining out; it costs 0.07 ms a frame on the phone. The picture hardly shows it:
the visible clouds are the weather-map noise (2.34 ms), and the box is added on top. "Actual density and reactions"
is that box made finer, lit, and made the picture. Every find below is judged by what it adds to that.


## The candidates worth a line
Each line: repository @ commit read, licence and what it allows, risk signs, what would be taken. Costs are quoted
as the repository states them; none but two were measured on a phone, and those two are unverified claims.

### A. Light and body kept in a volume (the picture's side)
- **pmndrs/clouds** @ace2838b (checked). MIT, (c) 2026 pmndrs contributors; the organisation behind drei and
  react-three-fiber; 9 days old, 2 stars, written with AI agents (its own work/README says so). WGSL. Risk: it
  redistributes Guerrilla's voxel cloud pack "treated as MIT" by the owner (the pack has no licence) and Disney data
  (CC BY-SA); `density.wgsl.ts` and the remap/erosion helpers are line-for-line ports of the studio's pseudocode:
  never take those or any asset; 988 MB repository. **Take (port, from light-grid.ts and
  shaders/light-grid.wgsl.ts only):** the voxel light grid: optical depth toward the sun and straight up per cell
  in rgba16float; the upward one as a per-column prefix sum (one thread per column, one read per cell); the sun one
  by a march whose step grows 12 % of the distance (15-20 reads a cell at 64 x 64 x 16); stored as optical depth,
  not transmittance; rebuilt by z-slices into a back texture swapped when whole. Sober facts from the check: the
  grid alone gives only soft, cell-sized light (they still take two real density samples toward the sun per lit
  step for the surface, the grid beyond 48 m); a filtered sun sum has creases at cell planes; their density is a
  static asset, nothing is simulated; no light-grid timing and no phone timing exist (Apple M-series only).
- **Bercon/incendium** @16c14f83 (I read LICENSE, lighting.wgsl, render.wgsl). MIT, (c) 2025 Jerry Ylilammi and
  Veikko Sariola (metadata says "other" because the file lists three MIT notices). A 4 kB WebGPU smoke intro.
  **Take (port):** light baked by ONE sweep: a thread per column of the face the light enters walks the column,
  multiplies the light by exp(-density) and writes the lit value: one read and one write per cell, then the march
  is "a single vec4 lookup each step". Limited there to lights along a grid axis; for a slanted sun the same sweep
  works on a light texture kept in sun-sheared coordinates (my addition, not theirs).
- **jonnyglessner-jpg/StormLab** @f5bd6873 (checked). MIT, (c) 2026 Jonny Glessner; 0 stars; every commit authored by
  AI agents; `new Function` on in-repo strings in one CPU file; a remote font stylesheet. **Take (port):** the light
  texel: sun transmittance already passed through a two-lobe fit 0.72 exp(-0.38 tau) + 0.28 exp(-0.07 tau), sky from
  above exp(-0.1 tau up), an underside term from one density tap just above the cell; baked at a third of the
  density's resolution in rgba8unorm; the storm as a life-cycle function (see C). Not: its 700-step march, its
  repaint of 1.3-6.2 M cells a frame, its solver (about 380 M reads a step).
- **rubenaryo/Cumulus** @fd97783d (checked). README shows an MIT badge, there is no LICENSE file, metadata null,
  other authors named in a shader header, Guerrilla's pack bundled: ideas. A light cache (optical depth to the sun
  and up) of 256 x 256 x 32 rebuilt every frame: 1.5-2.2 ms on a laptop RTX 4070; the view march makes one light
  fetch a sample. The three-term light that uses the two depths and the depth into the body (direct, ambient from
  above, a multiple-scattering term whose falloff eases with depth) is Nubis' (credit Guerrilla's talk).
- **X13-A/SDF-clouds** @bcc3d9cb (checked). No licence: ideas. Density from the depth inside the surface as a soft
  ramp, with erosion noise only in a thin band at the surface weighted by (1 - depth/band)^16, and the erosion read
  skipped elsewhere; one light read a step from a baked 3D map (sun x ambient occlusion); ground shadow with one
  read of the same map along the sun. Refuted: its distance field is an offline brute force, and its "2 ms" has no
  hardware or resolution behind it.
- **JyveAFK/paintedclouds** @d0679542 (checked). No licence, one upload, never run on a real GPU by its own account:
  ideas. Lobes (squashed capsules cut at a flat floor, smooth union) baked into one volume with sun and sky
  transmittance beside the distance; light steps spaced quadratically; density = saturate(0.5 - d / 2 softness).
  Static; 8 reads per shaded step as written.
- **WeebLabs/Nightscape** (seen; check pending), MIT, 107 stars in a month: shape + depth to the light + depth
  straight up baked into one 256 x 96 x 256 texture, WebGL 2. **RudAns/GTL-Render-VoxelClouds** (seen; check
  pending), MIT: an Unreal remake of Nubis' voxel clouds with a 256 x 256 x 32 light grid refreshed a few slices a
  frame and the warning that a block-compressed distance decodes differently per GPU vendor.
  **YueZhang1027/CIS5650-Final-Project-Frostnova** (seen), no licence: the same grid "reduced the render time by
  about 30-40 %". **cmillsap/Storm** @b6ddf0b2 (seen), no licence: the simulated condensate IS the cloud; a coarse
  max copy for skipping; light rebuilt only when the simulation stepped. **nixolas1/ekko** @51bd5481 (seen), no
  licence: one compute thread per column top-down stores density, exp(-d) and exp(-0.25 d); a fixed 24-sample march.
  **cprai/flight-sim-experiment** @f53422e6 (seen), no licence: a light volume read with filtering pins the sunlit
  skin to slice heights (bands); cure: two or three real samples toward the sun, the volume beyond, and average
  DEPTHS not transmittances. **frostbone25/Unity-Baked-Volumetrics** (seen; check pending), MIT: light in a 3D
  texture, one tap a step, "tested and works on Quest 2" with no figure.
- **GarrettGunnell/CS2-Smoke-Grenades** @17f55793 (checked). No licence: ideas. Corrected by the check: its voxel
  value is the distance from the SEED, not the depth into the body, and its noise eats the whole body; what is
  worth carrying is the order of shaping and holes as analytic shapes with a noisy rim that multiply the density.

### B. Rules that grow, move and rain out the density (the simulation's side)
- **silvanm/weatherbox** @7d6b2d1e (checked). MIT, (c) 2026 Silvan Mühlemann; no network calls, no eval, no
  dependencies; 2D only, desktop only. Leave out two uncredited third-party snippets in it (a hash by Dave Hoskins,
  a colour-map fit). **Take (port):** the moisture kernel as arithmetic: condense fast and evaporate cloud slowly
  (0.5 and 0.15 per second there: "so cumulus puffs survive mixing"); latent heat lifts, condensed water weighs the
  air down; rain only above a cloud-water threshold, growing by collecting cloud, evaporating below the base in
  proportion to how dry the air is (cooling it). Rates must be re-derived for our step and heights re-mapped; its
  solver (47 passes, about 16 M reads a sub-step) is not for us.
- **lukaciko/CloudRenderer** @31d5edf8 (checked). MIT, (c) 2013 Luka Cindro (file LICENCE). Dobashi's automaton on
  the CPU. **Take (port):** one control value per cell, "cloud wants to exist here": cloud forms at a rate times it
  and dies at a rate times (1 - it), with a steep falloff from a seed; and the activation wave as a growth trigger
  (a front that spreads to neighbours where there is humidity and eats it: billowing growth, not a fade-in).
  Refuted: it has no wind, its seeds are spheres that never move.
- **jkeywo/cloud-formation-test** @579588aa (checked). No licence, 6 days old: ideas. The whole water cycle in one
  compute pass with no pressure iterations: each cell recomputes its six face fluxes from the same snapshot so
  neighbours agree and water is kept; saturation falling with height; latent heat; rain; cooling of cloud tops
  that see dry air; lift computed each step from heat, rain load and an inversion cap instead of stored. Its
  "0.087 ms a tick" cannot be a real full tick at its largest grid; it has no prevailing wind.
- **niels747/2D-Weather-Sandbox** @0fe98cf1 (seen), GPL-3.0, 170 stars, active since 2022: ideas. The feedback chain
  that makes storms build and die: condensation warms and lifts; rain evaporating under the base cools, sinks and
  spreads along the ground, lifting new warm air. **wouterraateland/dcgrid** @cf3a689d (seen), GPL-3.0: the same
  rules as formulas in WGSL, and a light volume written once per simulation step. **Gavin-Sears/Webnado** @2b035dd0
  (seen), no licence: rain falling as its own donor-cell pass. **axoloto/RealTimeParticles** (seen), MIT: the same
  thermodynamics per moving parcel (heat from the ground, buoyancy, cooling with height, condensation), for puffs.
- **888wing/huamo** (seen; check pending), no licence, days old: ideas. A WGSL fog box that follows the player by
  whole-cell shifts (cells that enter are filled with resting fog), emitters as a small uniform array of capsules
  with a divergence (an explosion thins, a pull gathers), a heal term toward a resting profile. Measured on an
  Apple M4 only. **DroDigital/Fog-Roguelite** (seen), no licence: holes kept in their own "displacement" channel
  that closes by itself. **Unity-Technologies/VolumetricLighting** (seen), MIT: each injector either adds fog or
  multiplies it. **AndrewVoirol/indicatrix** @5f847c8d (seen), licence unclear: cloud forming in proportion to the
  wind blowing uphill. **Yamp/acid-rain** @1a542c21 (seen): a brush whose weights are normalised so the mass put
  in is exact.
- **mesochaser2425/weather3d** @838ae228 (seen; check pending). MIT; the author says the code is AI-written; it
  fetches map data at run time. Two tricks for a coarse volume: each cell stores the FRACTION of it that is cloud,
  and the picture concentrates the same water into heaps covering that fraction (separate heaps with gaps, not
  thin even haze); the lookup is warped by wind-carried noise by about half a cell so cells never show.

### C. Storms
- **jonnyglessner-jpg/StormLab** (as above; port): `planStorm` / `stormAt`: a storm's features (towering heap,
  anvil, rain and hail shafts, wall cloud, decay) as a pure function of its age. For the Storm power this is the
  shape of a made storm that lives on: a few numbers per storm, a life cycle, painted into the volume as sources.
  **tonytgrt/TyphoonMaster** (seen), no licence: a whole storm as a 2.5D map (cloud-top height, convective
  activity, age) moved on a slow fixed tick, fine detail carried by two-phase flow maps: a candidate for the far sky.

### D. Clouds made of lit puffs, and puffs fed into a volume
- **jgaston93/fovea** (checked at main, no commit could be pinned). Apache-2.0, (c) 2026 The Fovea Authors; a month
  old, 0 stars, AI-assisted; its build fetches a prebuilt compiler and 17 GB of data (nothing fetched here).
  **Take (port):** warm-started diffusion for the multiply scattered light kept in the volume (one sweep a frame
  settles within 60 frames); "depth into the body" with no stored field (1 - exp(-2 density / mean density)),
  eroded by coarse noise faded to its mean where a feature is under 4 pixels; a brush's weights normalised by
  their sum; boxes snapped to whole cells. Its own measurements (desktop RTX 5070 Ti): drawn puffs 1.6 / 5.4 /
  20 ms at 1000 / 5000 / 20000 puffs with the eye inside, the volume 0.3-0.6 ms. Not: atomics, its 512-step sun
  march, half-angle slicing (65 passes).
- **Rolandjg/fableflight** @0b273aff (seen; check pending). MIT; 394 stars and 92 forks in three weeks, AI-made,
  ships installers (stars out of proportion: record, do not trust). Gas puffs splatted into a 40 x 40 x 48 grid,
  blurred, lit per cell (depth to the sun, depth straight up, glow from fire seen through the smoke).
- **maajor/Mesh-Cloud-Rendering** @27ebf849 (checked). No licence: ideas (the method is a studio's public talk).
  Opaque cloud shapes drawn into a small target as (sun transmittance, sky transmittance, coverage, depth), lit
  per vertex from an occlusion lobe with no texture read, then blurred and composited with the colour worked out
  last. By count it fits the phone with room (about 0.5-0.6 ms for the blur chain at 344 x 137). As written it
  never tests clouds against the scene's depth and has nothing for the eye inside a cloud.
- **CesiumGS/cesium** @73687a47, CloudCollectionFS.glsl (I read it; check pending). Apache-2.0, 16 k stars. Each
  cloud is one billboard whose pixel shader meets an ellipsoid, shades it as a solid (Gardner 1985) and makes only
  the rim see-through with Worley noise. No march, no shadow between clouds, a constant light direction.
- **RafaelBroseghini/cloudy** (seen), MIT: clouds as lists of ellipsoid blobs on springs that dent, split and merge
  when pushed; blob lists per tile in one small texture; 4-13 ms on a GTX 1660 Ti, "phone GPUs are unmeasured".
  **jacobjohnston/pyreal** @d79ef03b (seen): one card per cloud, the union of its soft balls marched once (20 steps
  falling to 8). **jpcpais01/city-views** (seen), no licence, a Godot game for Android: 30 boxes of 14 steps each;
  the fine noise is multiplied by (1 - smoothstep(0, 0.5, shape)) so it only eats near the surface. **Qendolin/
  better-clouds** @64aefe7a (seen), MPL-2.0: ideas: instanced solid puffs, a light ramp, a height tint.
  **dli/flow** @02884f02 (seen; check pending), MIT, 935 stars: self-shadowed particles by half-angle slicing
  (128 slices: 256 target switches a frame, not for a tile-based GPU). **jaafersheriff/Cloud-Renderer** @00de0a33
  (seen; check pending), MIT: puffs voxelised, lit by a cone through the volume's mips. **Exos45xyz/pure-art**
  (seen), MIT: opacity shadow maps (16 slices of 64 x 64). **peeweek/Unity-URP-SmokeLighting** @0417387b (seen),
  MIT: six-way lit sprites. **AlexStrook/UnlitClouds** @b3cea3b1 (seen), CC0: an opaque shell displaced by three
  moving noises, a painted dark base, a rim tint. **zuanyang0809-droid/smoke-studies** (seen), MIT: why a blob
  cloud "reads as liquid" (one hard surface, round blends, even opacity) and the cure (a see-through fringe
  round a denser body, light absorbed on the way in, growth with age).

### E. Made for phones, or measured on them
- **devendrn/newb-x-mcbe** @13e9c877 (I read clouds.h; check pending). MIT, (c) 2024 devendrn, 219 stars, active
  since 2023: a shader pack for the phone edition of a block game. **Take (port):** "rounded clouds": a blocky
  coarse cell map read with an inset and a smoothstep (`u = max((frac - b) / (1 - b), 0)`), rounded top and
  bottom, marched in 5 steps with no texture read and no light steps, shaded by the height where the ray stopped.
  No timing is stated; it is what phones run.
- **feibj/Cloud** (seen, README only). No licence, and it says it uses a texture from a commercial game: never
  touch. Its one line is the only phone figure found for light kept in the volume: "mobile volumetric cloud,
  Snapdragon 888 under 1 ms, a 64 x 64 x 16 texture, shadow baked into a channel". Unverified.
- **Vaei/MobSky** @22398cdb (seen; check pending), MIT, for a mobile forward renderer, no measurement: the noise mip
  chosen from the pixel's footprint ("a distant cloud read too fine sparkles the same way every frame, so no
  temporal filter removes it"); a 4-tap sun shadow with doubling steps. **bearworks/URPSeaCloud** @79facd02 (seen),
  MIT: "30 FPS on Android 1080p, Adreno 618" for sea and clouds together. **ramalingamthangamani/
  URP-Volumetric-Fog** (seen), MIT text: "half res x 16 steps about 0.6-0.9 ms on Quest 3", no method given.
  **javiergcim/MakeUpUltraFast** @dba83920 (seen), LGPL-3.0: ideas: a cloud body between two surfaces made from
  one 2D read, shaded by the depth below its top. **veloren/veloren** (seen), GPL-3.0: ideas: sun access from two
  reads (one toward, one away from the sun); mist tied to the land's height; 6 and 2 step quality levels.
