# Public repositories for the game's water, wind, air and weather: salvaged report

**What this file is.** Session `physics-water-wind` (session_01R5Bri4Sw8iG13TGFRxdYsR) was session 1 of the 2 GitHub physics
searches. Its half was WATER and WIND / AIR / WEATHER. It started at 01:38 UTC on 2026-12-04 on branch
`ccr-b27f577a-uc4k9k-physics-water-wind` at commit 8632f93, and stopped at 03:39 UTC on its usage limit. It never wrote its
report (`tools/workflows/physics-repos-water-wind.md`), committed nothing, pushed nothing and sent no message to the parent.

The salvage assembled this file on 2026-12-04, from the session's transcript only, in the form the session's brief asked for.
Two kinds of text appear:

- **The session's findings.** These are the read-only reviewers' notes, as the session printed them. Numbers, formulas,
  commits, licence statements and verdicts are kept in their words. The verbatim text is in `transcript-extracts.md`.
- **Salvage text,** marked "(salvage)". The plain-words owner section, the ordering of the picks, and every judgement about
  what is missing.

**How sure each part is.**

| Part | Status |
|---|---|
| Searches | Done in full: about 130 queries, about 450 repositories seen. |
| Close reads | Done in full: 55 repositories by read-only reviewer agents, in two workflow runs of 7 groups each. |
| Verdicts and licence notes | Certain as the reviewers wrote them. Nobody re-checked them: no sceptic and not the salvage. |
| Sceptical second look | Only 1 of 8 checks finished: foam, "holds with changes", and its details are lost. 2 were cut off mid-way (caustics, ripples). 5 never started (momentum, weather, wind, shore, fine window). |
| Final ranking | The session never wrote one. Section 3 uses the order of its eight-pick shortlist. |
| Costs | Estimates from the phone rules of thumb. Nothing was measured on the phone. |
| Code line numbers | They refer to commit 8632f93. The salvage checked with `git diff 8632f93 dc94011` and again against bd1fb88: `src/gpu/wgsl/sim.js`, `src/gpu/wgsl/painted.js`, `src/gpu/flowers.js` and `src/gpu/wgsl/devils.js` are unchanged at both, and `src/gpu/sim.js` changed only in comments. So the line numbers still hold. |

Phone rules of thumb the reviewers worked from (stated in the session's briefs):

- A 1024 x 1024 compute pass with about 10 reads costs about 0.3 ms (0.3-0.55 ms).
- rgba32float costs 3 times rgba16float.
- A 256 x 256 pass costs 0.02-0.05 ms; a 512 x 512 pass about 0.1 ms.
- Water flux costs 0.3 ms and water depth 1.5 ms a run when wet.
- The frame has about 11 ms of GPU time. A new effect must cost well under 1 ms.
- The ground fragment stage is AT its limit of 16 sampled textures (NOTES.md 1948-1953).

---

## 1. For the owner (salvage, in plain words)

The session found no ready-made water or wind system that would run on your phone better than the game's own. But it found
about a dozen small ideas in other people's public projects. Each can be rewritten by hand, and each costs a tiny fraction
of the frame. Nothing would be copied, nothing installed, and nothing needs money or an account. The ideas it meant to put
first, in its own order:

1. **Foam that lasts.** Foam would trail behind rapids, waterfalls and breaking surges, drift into calm pools and break into
   patches as it fades. Today foam appears only where water is fast at that very moment. This is the only idea whose second
   check finished: "holds, with changes".
2. **Light patterns on the bottom of shallow water** (the moving net of bright lines you see in a pool), from rain, wading
   and wind ripples.
3. **Free fixes to flowing water.** Today rivers and lakes "breathe" all together every 1.5 seconds and repeat every 3
   seconds, and foam in rapids may smear into streaks after a few minutes of play.
4. **Water that keeps its push.** Jets that carry on, eddies behind rocks, waves at the right speed. This one is an
   experiment, behind a switch.
5. **Storm air.** Clouds that tower, rain that cools the air and sends a gust along the ground ahead of a storm, fog in cold
   valleys at night, and a warm dry wind down the far side of hills.
6. **Wind details.** Smoke, snow, leaves and embers swirl together, hilltops get windier, and grass tips whip.
7. **Shores.** The sea at the map's edge would stop bouncing waves back, and lake shores would get a lapping waterline.
8. **Near the player.** A rounding fault that can stop footprints filling in and leave brushed grass stuck. Also a bow wave
   when wading, and ripples stirred by the rapids themselves.

One question about taste waits for you (section 7): how high the cloud base should sit. Idea 5 must not move it.

---

## 2. Table of every serious candidate (all 55 close-read repositories)

Notes on the table:

- **Stars** are as the reviewers gave them at review time.
- **Licence:** "(file)" means the reviewer read the LICENSE file.
- **Verdicts** are the reviewers' own. They used "reference only" where the brief said "avoid", and wrote "avoid" for none.
- **Pick** is the number of the session's shortlisted idea (section 3) that the repository feeds.

| # | Repository | Stars, last commit | Licence | What it does | Our stage it would improve | Cost on the phone (est.) | Risk notes | Verdict | Pick |
|---|---|---|---|---|---|---|---|---|---|
| 1 | [lisyarus/webgpu-shallow-water](https://github.com/lisyarus/webgpu-shallow-water) | 107, 2025-02-04 | MIT (file) | Virtual-pipes water, native WebGPU | WATER_FLUX | +0.05-0.1 ms when wet | Low; dormant; media binaries only | later | 4A |
| 2 | [plynett/plynett.github.io](https://github.com/plynett/plynett.github.io) (Celeris-WebGPU) | 14, 2026-07-20 | MIT (file) | Browser coastal wave model (NLSW / Boussinesq) | WATER_DEPTH, sea rim, seaAt, foam drawing | Pieces 0-0.1 ms; whole solver 15-20 ms | Analytics, unpinned CDN scripts, URL-driven fetch, AI-agent instruction files | port the idea now | 1, 7 |
| 3 | [plynett/CelerisRiver](https://github.com/plynett/CelerisRiver) | 1, 2025-03-04 | MIT (file) | Frozen older copy of #2 | none | none | Analytics, unpinned CDNs | reference only | none |
| 4 | [uihilab/fluxcell](https://github.com/uihilab/fluxcell) | 10, 2026-10-23 | MIT (file; data carved out) | MUSCL-HLLC shallow water in WGSL | Sea rim now; water core maybe later | Rim about 0; solver 1.5-3 ms (guess) | 6 weeks old, analytics, AI co-authored, paper not yet reviewed | later | 7 |
| 5 | [aeplay/WebFlood](https://github.com/aeplay/WebFlood) | 60, 2018-09-04 | MIT (file) | WebGL1 city flood, not conservative | WATER_FLUX (idea only) | +0.02-0.05 ms | Abandoned; minified libraries | reference only | none |
| 6 | [fstrugar/riversim](https://github.com/fstrugar/riversim) | 14, 2018-03-11 | MIT (file) plus zlib headers | DX9 river flow plus ripple cascade | FINE, foam drawing | +0.05-0.1 ms | Five .rar archives (binaries) committed | port the idea now | 8, 1 |
| 7 | [LanLou123/Webgl-Erosion](https://github.com/LanLou123/Webgl-Erosion) | 318, 2021-12-09 | MIT (file) | WebGL erosion (Mei 2007 pipes) | WATER_FLUX depth cap | free | Committed bundle; whole-map read-back | reference only | (ground) |
| 8 | [Scrawk/Interactive-Erosion](https://github.com/Scrawk/Interactive-Erosion) | 182, 2020-10-22 | MIT (file); book-code caveat | Unity erosion (Stava 2008) | none | none | Terms of the ShaderX7 code unstated | reference only | (ground) |
| 9 | [bshishov/UnityTerrainErosionGPU](https://github.com/bshishov/UnityTerrainErosionGPU) | 156, 2020-03-18 | MIT (file) | Unity pipes plus thermal erosion | none | none | In-place read-write races; likely bugs | reference only | (ground) |
| 10 | [kanaworksai-hue/beach-sandbox](https://github.com/kanaworksai-hue/beach-sandbox) | 15, 2026-10-19 | MIT (file); upstream MIT notice | Godot KP07 water coupled to sand | WATER_DEPTH foam, seaAt wavemaker | 0-0.1 ms | One squashed AI-assisted commit; young account | port the idea now | 1, 7 |
| 11 | [opengenius/godot_swe_ocean2d](https://github.com/opengenius/godot_swe_ocean2d) | 10, 2025-06-21 | MIT (file) | Godot Chentanez-Mueller shallow water | WATER_FLUX | +0.03-0.05 ms | Small project; unattributed textures | port the idea now | 4B |
| 12 | [kircher1/LBM-SWE-Unity](https://github.com/kircher1/LBM-SWE-Unity) | 38, 2022-06-05 | MIT (file) | CPU lattice-Boltzmann shallow water | none | 1.5-2.5 ms | Stale | reference only | none |
| 13 | [ShunqH/ShallowWaterUnity](https://github.com/ShunqH/ShallowWaterUnity) | 3, 2026-02-04 | None (README claim only) | Unity first-order HLLC | none | 0.4-0.6 ms | No licence | reference only | none |
| 14 | [tsupinie/fluid-gl](https://github.com/tsupinie/fluid-gl) | 3, 2024-12-04 | GPL-3.0 (file) | Flat-bottom teaching solver | none (WIND at most) | 0.1 ms (wind) | GPL: ideas only | reference only | none |
| 15 | [evanw/webgl-water](https://github.com/evanw/webgl-water) | about 1.3k, 2016-01-07 | MIT by file headers; no LICENSE file | WebGL pool water with caustics | painted.js water block; FINE wading | 0.03-0.1 ms | Very old; "remove tracker" commit; photo textures | port the idea now | 2, 8 |
| 16 | [martinRenou/threejs-caustics](https://github.com/martinRenou/threejs-caustics) | 373, 2020-08-27 | BSD-3-Clause (file) | Caustics on any receiver | none | several ms | Upstream MIT code reused without notice; CDN without hashes | reference only | (2) |
| 17 | [martinRenou/threejs-water](https://github.com/martinRenou/threejs-water) | 297, 2021-10-22 | BSD-3-Clause (file) | Port of #15 | none | 0.2-0.4 ms | Same | reference only | none |
| 18 | [willeastcott/webgpu-water-playcanvas](https://github.com/willeastcott/webgpu-water-playcanvas) | 20, 2026-06-26 | MIT (file) | WGSL port of #15 | caustic cap; FINE swept source | 0 | One day old; AI co-authored | reference only | (2), (8) |
| 19 | [shanecelis/water-demo](https://github.com/shanecelis/water-demo) | 336, 2019-06-06 | MIT (file) | Unity port of #15 | none | none | CC-BY texture | reference only | none |
| 20 | [wave-harmonic/crest](https://github.com/wave-harmonic/crest) | about 4.0k, 2026-11-17 | MIT (file) | Unity ocean system | WATER_DEPTH foam; FINE; ripple drawing | 0.03-0.1 ms | Art without attribution; maintainer change not verified | port the idea now | 1, 3, 8 |
| 21 | [2Retr0/GodotOceanWaves](https://github.com/2Retr0/GodotOceanWaves) | about 3.4k, 2024-09-27 | MIT (file) | Godot FFT ocean | painted.js Fresnel | free | Native binaries in a bundled add-on | reference only | none |
| 22 | [GarrettGunnell/Water](https://github.com/GarrettGunnell/Water) | 591, 2023-12-30 | MIT (file) | Sum of sines plus FFT | ripple normals (baked tile) | 0.05-0.15 ms | Shadertoy origin | reference only | none |
| 23 | [Arnklit/Waterways](https://github.com/Arnklit/Waterways) | about 1.4k, 2022-08-22 | MIT (file) | Godot river meshes, flow and foam maps | painted.js 1070-1078, 1091, 1148-1152 | 0 (saves 1 read) | Low | port the idea now | 3 |
| 24 | [ACskyline/Wave-Particles-with-Interactive-Vortices](https://github.com/ACskyline/Wave-Particles-with-Interactive-Vortices) | 293, 2019-09-23 | MIT (file) | DX12 wave particles and vortices | foam drawing; FINE | +2 reads per pixel; at most 0.05 ms | Committed .exe and .pdb | later | (1) |
| 25 | [Scrawk/Tiled-Directional-Flow](https://github.com/Scrawk/Tiled-Directional-Flow) | 133, 2022-01-30 | MIT plus creditware (file) | Tiled flow-map shader | painted.js 1075-1078 (blend only) | 0 | Hybrid licence; assets of unclear rights | reference only | 3 |
| 26 | [silvanm/weatherbox](https://github.com/silvanm/weatherbox) | 3, 2026-08-06 | MIT (file) | 2D WebGL2 weather toy | CLOUDS, SKY2D, WIND | 0.01-0.05 ms | 5 days old; AI-assisted; not validated | port the idea now | 5 |
| 27 | [niels747/2D-Weather-Sandbox](https://github.com/niels747/2D-Weather-Sandbox) | 170, 2026-05-25 | GPL-3.0 (file) | 2D troposphere simulation | CLOUDS, SKY2D rules | about 0 | GPL; calls the network through a proxy | later | 5 |
| 28 | [Chiaki-meow/cloudSimulation](https://github.com/Chiaki-meow/cloudSimulation) | 3, 2026-09-21 | None | Stormscapes in Taichi, unfinished | none | none | No licence; paper PDF committed | reference only | none |
| 29 | [SaberZG/GodOfWarWindSimulation](https://github.com/SaberZG/GodOfWarWindSimulation) | 86, 2023-06-16 | MIT (file), but a paid package inside | Unity "God of War" style wind volume | analytic wind streams; fine wind window | 0 / 0.02-0.04 ms | Paid asset committed; per-frame read-back | later | none |
| 30 | [Marko534/godot-fluidsim-lbm](https://github.com/Marko534/godot-fluidsim-lbm) | 5, 2026-09-30 | MIT (file) | 3D lattice-Boltzmann wind | none | 1-3 ms a step | Paper PDF committed; data race | reference only | none |
| 31 | [Bijaykars/Windflow](https://github.com/Bijaykars/Windflow) | 26, 2026-11-06 | MIT (file) | Desktop 3D airflow for architects | WIND gusts (idea) | under 0.02 ms | AI-agent instructions in README; unsigned installer; self-updating | reference only | none |
| 32 | [LennartPaduch/WebLBM](https://github.com/LennartPaduch/WebLBM) | 3, 2026-02-13 | MIT (file, added last) | 2D lattice Boltzmann in WebGPU | fine wind window | 0.1-0.2 ms | Needs shader-f16; licence added late | later | none |
| 33 | [aparis69/Desertscapes-Simulation](https://github.com/aparis69/Desertscapes-Simulation) | 30, 2022-08-11 | MIT (file) | Dune paper code (partial) | WIND | +0.01 ms | Code is a partial re-coding | later | (6) |
| 34 | [firelab/windninja](https://github.com/firelab/windninja) | 198, 2026-11-30 | Public domain plus BSD-2 (file) | Mass-consistent wind over terrain | WIND | +0.01 ms | Huge; data-download code paths | later | none |
| 35 | [igarciad/weather_simulation](https://github.com/igarciad/weather_simulation) | 38, 2018-02-25 | MIT (file) | Kilometre-scale cloud model | none | several ms | Data under other terms | reference only | none |
| 36 | [directed-games/directed-desert](https://github.com/directed-games/directed-desert) | 3, 2026-12-03 | MIT (file); holder unclear | WebGPU dunes baked from wind physics | WIND 1425-1437 | under 0.01 ms | 2 days old; AI-agent instructions in README | port the idea now | 6 |
| 37 | [weigert/SimpleWindErosion](https://github.com/weigert/SimpleWindErosion) | 86, 2023-05-03 | No file (README says MIT) | CPU wind erosion toy | none | none | No licence file | reference only | (ground) |
| 38 | [PavelDoGreat/WebGL-Fluid-Simulation](https://github.com/PavelDoGreat/WebGL-Fluid-Simulation) | about 17.0k, 2024-11-12 | MIT (file) | Stable-fluids toy | WIND (vorticity) | +0.01-0.02 ms | Analytics; promotional pop-up on phones | later | (6) |
| 39 | [cabbibo/glsl-curl-noise](https://github.com/cabbibo/glsl-curl-noise) | 156, 2014-09-07 | None usable ("BSD" in package.json only) | Curl noise in GLSL | none | none | No licence | reference only | none |
| 40 | [kbladin/Curl_Noise](https://github.com/kbladin/Curl_Noise) | 46, 2019-02-25 | MIT (file) | Curl-noise GPU particles | PARTICLES | under 0.01 ms | None serious | port the idea now | 6 |
| 41 | [mapbox/webgl-wind](https://github.com/mapbox/webgl-wind) | about 1.1k, 2026-06-18 | ISC (file) | Wind-map particle trails | none | 0.1-0.3 ms | Committed build output | reference only | none |
| 42 | [MirzaBeig/GPU-Fog-Particles](https://github.com/MirzaBeig/GPU-Fog-Particles) | 551, 2023-06-06 | Unlicense (file); third-party noise inside | Fog particle shader | particle (puff) drawing | 0.1-0.2 ms | Machine-generated shader | later | none |
| 43 | [Habrador/Unity-Tornado-Simulator](https://github.com/Habrador/Unity-Tornado-Simulator) | 41, 2021-11-29 | MIT (file); Unity assets inside | Unity tornado | whirls: funnel(), air box, devils.js | 0 GPU | Unity Standard Assets committed | later | none |
| 44 | [fettstorch/UnityTornadoSimulation](https://github.com/fettstorch/UnityTornadoSimulation) | 22, 2019-05-15 | None | Unity tornado forces | none | none | No licence; store pack committed | reference only | none |
| 45 | [patrickrb/threejsTornado](https://github.com/patrickrb/threejsTornado) | 9, 2017-09-01 | None | three.js tornado | none | none | Live analytics id; unpinned dependencies | reference only | none |
| 46 | [skeelogy/skunami.js](https://github.com/skeelogy/skunami.js) | 68, 2013-10-26 | MIT (file) | three.js height-field waters side by side | FINE | 0 (displaced volume); 0.2-0.3 ms (iWave) | Minified build; bundled physics library | later | 8 |
| 47 | [2Retr0/GodotGrass](https://github.com/2Retr0/GodotGrass) | 710, 2024-08-16 | MIT (file) | Godot per-blade grass | GRASS_NEAR, flowers.js | under 0.02 ms | Native add-on binaries; fan-art model | port the idea now | 6 |
| 48 | [GarrettGunnell/Grass](https://github.com/GarrettGunnell/Grass) | 325, 2022-07-28 | MIT (file, added late) | Unity grass techniques | floraLean (our own change) | 0 | README discourages reuse | reference only | none |
| 49 | [spacejack/terra](https://github.com/spacejack/terra) | 524, 2020-04-04 | CC BY-NC 4.0 overall; some files MIT | WebGL grass on terrain | none | 0 | Non-commercial licence | reference only | none |
| 50 | [siliconjungle/inkwell-webgpu-grass](https://github.com/siliconjungle/inkwell-webgpu-grass) | 26, 2026-08-10 | MIT (file) | WebGPU grass renderer | none | none | Young; machine-assisted | reference only | none |
| 51 | [Token-Gremlin/natural-disasters](https://github.com/Token-Gremlin/natural-disasters) | 313, 2026-09-01 | MIT (file) | Browser ocean and extreme weather | CLOUDS funnel; lightning; rain | 0-0.2 ms | Memecoin promotion | later | none |
| 52 | [Noniv/web-ocean](https://github.com/Noniv/web-ocean) | 1.2k, 2026-10-17 | MIT (file) | WebGPU FFT ocean | foam field; painted.js | about 0.05 ms | One code drop; very fast stars; minified build | port the idea now | 1 |
| 53 | [Noniv/snowflow_demo](https://github.com/Noniv/snowflow_demo) | 633, 2026-07-28 | MIT (file) | WebGPU snow trails | FINE (sim.js 2449, 2466) | 0 | Single commit | port the idea now | 8 |
| 54 | [2600th/web-ocean-3d](https://github.com/2600th/web-ocean-3d) | 70, 2026-11-20 | MIT for code (file); assets under their own terms | Three.js ocean and island | painted.js shore band | under 0.05 ms | 35.7 MiB of assets; analytics on its host; huge AI-written files | port the idea now | 7 |
| 55 | [iodiot/webgpu-ocean](https://github.com/iodiot/webgpu-ocean) | 9, 2026-10-20 | MIT (file) | FFT ocean | none | none | Small | reference only | none |

**Counts:** 14 "port the idea now", 13 "later", 28 "reference only". The water groups had 25 repositories and the wind,
weather, tornado, grass and new-project groups had 30.

---

## 3. The top picks

**Where these come from (salvage).** The session wrote no final ranking. Before it stopped, it chose eight picks for a
sceptical second look, in this order: lasting foam, caustics, ripple fixes, momentum in the pipes, storm physics, wind
details, shores, the fine window. Its last message named them in the same order. They are given here in that order. Read
it as the session's working priority, not as a ranking it signed off.

### Status of the second look

The sceptic workflow was task w4s9fpofq, launched at 03:29 UTC. Each checker was told to try to refute its pick, re-read
the main repository's LICENSE itself, and return a recipe, cost, tests, amount of work and phone risks.

| Pick | What happened |
|---|---|
| foam | **Finished: "holds with changes"** (449 s, 43 tool calls). Only its opening line survives; the full answer was in an output file on the stopped container. |
| caustics | Ran 602 s (38 tool calls), with numerical checks of its own. Cut off at 03:39. Result lost. |
| ripples | Ran 153 s (12 tool calls), reading the tests. Cut off. Result lost. |
| momentum, weather, wind, shore, fine | Never started: each failed within a quarter of a second at 03:39, when the usage limit hit. |

The rest of this section therefore rests on the first reviewers' notes, plus the questions the session itself wanted the
sceptics to settle. Those questions are listed under "Open checks". No pick has an estimate of the work involved; that was
the sceptics' job.

**Tests named by the session.** The briefs name these, in `tools/tests`, run with `node tools/phys.cjs`: water.js,
views-water.js, rest-ab.js, still-ab.js, no-compile.js, lab-storm.js, desert-wind.js, steam.js.

- rest-ab.js checks that "tiles at rest" stay bit for bit the same physics.
- still-ab.js is pixel-identical, so any drawing change makes it fail on purpose.

### Pick 1. Lasting foam (foam with a memory)

- **Sources:**
  - wave-harmonic/crest (#20): the recipe.
  - Noniv/web-ocean (#52): two time constants, threshold drawing and wind streaks.
  - plynett/plynett.github.io (#2): a breaking source from the surface rise rate (Kennedy et al. 2000).
  - kanaworksai-hue/beach-sandbox (#10): Froude number, dry-to-wet fronts and stranded foam.
  - fstrugar/riversim (#6): foam fed by "perturbance", decay 0.96 per tick.
  - Later, ACskyline (#24): foam placed where the flow converges.
- **What changes.** Today foam is "instant, from speed": painted.js 1147-1152 computes it each frame from fast water (2.5
  to 7 m/s) plus a line where depth is under 6 cm and the water moves. Nothing remembers it. The proposal keeps one foam
  value per cell, updated as follows:
  - **Inject.** Rise rate of the surface against sqrt(g h) (d - d0 is already the rise rate at sim.js 712). Froude number
    above about 1.2. A dry-to-wet front. Fast shallow flow, as now. Crest's shallow term is 2·dt·saturate(1 - depth/0.65 m).
  - **Carry.** Read last step's foam at (position - velocity·dt).
  - **Fade.** Crest uses foam *= max(0, 1 - 0.8·dt). Celeris decays 0.02 per second. web-ocean uses two time constants.
  - **Clamp** to 0..1.
  - **Draw** as a threshold on the existing foam noise, smoothstep(1 - foam, 1 - foam + 0.4, tex), so fading foam breaks
    into patches.
- **Where it lives.** This was the hard part, because V is full and the ground shader cannot bind another texture.
  - The coordinator proposed a home and asked the sceptic to test it hard: the grass texture Gr is already bound in the
    ground shader (painted.js binding 19, read at line 705) and stores vec4f(grass, 0, 0, 0) (sim.js 2002). It is written
    by FLOWERS, which runs every 4th frame, reads tV and tH, and has a linear sampler. So foam would go in Gr.y, stepped in
    FLOWERS, and be drawn from the read painted.js already makes.
  - The sceptic's surviving title says that home holds, with changes: "one foam value per 3 m cell kept in Gr.y, stepped
    in the FLOWERS stage (7.5 runs a second), drawn in painted.js from the read that already exists; plus a fix for the
    foam noise that slides by absolute time." Its first test, "We do not already have it", came back confirmed ("grep
    'foam': only painted.js 1147-1152 (instant, from speed ..."). The changes it asked for are lost.
  - The reviewers' alternatives, all needing a texture slot the ground stage does not have:
    - its own 1024 x 1024 field, +0.05-0.1 ms;
    - inside WATER_DEPTH, +1 read of V;
    - a 512 x 512 rgba16float map stepped every 2nd frame, about 0.05 ms a run;
    - inside FINE only.
- **Cost:** 0-0.1 ms.
- **Open checks** (the session's questions to the sceptic; the answers are lost):
  - Every reader and writer of Gr: sim.js, painted.js, flowers.js, plants.js, engine.js, the CHANGES stage near sim.js
    2541-2583, the KEEP list at gpu/sim.js 17, any CPU read-back, particles, grass near.
  - The FLOWERS early exit at sim.js 1939, and what lifting it costs.
  - Whether 7.5 runs a second with dt = 4/30 s is good enough.
  - Half-float precision of a slow fade (dither16, sim.js 392-396).
  - Whether painted.js reads tGr only inside the winRead branch.
  - Alternative homes: foam as negative ice thickness in V; a storage buffer; the fine window only.
- **Phone risks** (from the reviewers):
  - Smearing from repeated bilinear back-traces.
  - The half-float decay trap (pick 8).
  - 3 m cell "diamonds" close to the eye. A 4-tap bicubic lookup (Sigg and Hadwiger) is the remedy if needed.
- **Related defect claim.** Waterways' reviewer says painted.js line 1148 slides the foam noise by flow × absolute time, so
  after a minute or so the pattern in rapids should shear into streaks and then flicker. This is "derived from reading the
  code, not seen on the phone". The foam sceptic's title includes "a fix for the foam noise that slides by absolute time",
  which suggests it confirmed the claim; its detail is lost.

### Pick 2. Caustics without a light mesh

- **Source:** evanw/webgl-water (#15), with two details from #16 and #18. The physics is the shadowgraph law (Settles 2001;
  Moisy, Rabaud and Salsac 2009).
- **The law.** Brightness = undisturbed area / refracted area = 1/|det J|. To first order:
  - **B = 1 / |1 + g·d·laplacian(h)|**, with g = 1 - 1/1.333 = 0.25 for an overhead sun, about 0.5 at 30° elevation and 0.7
    at 15°.
  - Crests are bright. A crest of radius R focuses at depth R/g, about 4R.
  - The reviewer found no source that writes this game-shader form explicitly ("derived here ... tune it by eye").
- **What changes.** In the ground fragment shader, inside the water block (painted.js 1066-1153):
  - **Resolved part.** lapF = (h(+x) + h(-x) + h(+z) + h(-z) - 4·h0) / 0.0625 from the fine window. Lines 585-587 already
    read h0, h(+x) and h(+z), so this costs 2 more reads.
  - **Unresolved part.** Two reads of the tiling noise at a 0.6-0.9 m tile, scrolled like the ripples, at a gain of 1-3 per
    m scaled by "rough".
  - x = g·(depth/cos t)·(lapF·nearWin + lapN); B = clamp(1/max(|1+x|, 0.33), 0.3, 3). The cap of 3 is the PlayCanvas port's
    remedy against flashing.
  - col *= mix(1, B, w), with w = lit × direct share × exp(-depth/3 m) × (1 - unres) × (1 - ice) × (1 - foam). Applied
    before the absorption at line 1105.
  - Blue and red gains 3 % apart give a free colour fringe.
  - The zero-read derivative variant was rejected. WGSL forbids derivatives in non-uniform control flow (the block sits
    inside `if (depth > 0.002)`), and it shows facets.
- **Cost.** No new pass, texture or binding. 4 reads (6 for the faithful variant) on shallow, sunlit, near water pixels:
  0.03-0.1 ms.
- **What it will look like.**
  - A wading ring (2 cm high, 1.2 m wavelength) gives g·d·lap of about 0.07 at 0.5 m depth and 0.25 at 2 m: soft.
  - A raindrop (one cell kicked 3 cm) gives about 0.5·d: clear rings.
  - The fine bright network needs ripples of 2-20 cm, which we have only as procedural noise.
  - The coarse 3 m surface contributes nothing.
- **Open checks:** re-derive the formula and its sign; which variables exist at that point (lit, shoal, col, through, depth,
  unres, nearWin); the real magnitudes from FINE (heights clamped to ±0.25, wave constant 60, cell 0.25 m); flicker; the
  evanw licence headers.
- **Phone risks:** cost when a lake fills the screen; precision; derivative rules.
- **Sceptic:** started. It ran its own checks: "Check the refraction law numerically and compare the formula against traced
  rays", "Run my FINE simulation: steady rain on a pond and wind crests", and "Compare the per-pixel formula with traced
  rays on the simulated wind fields". It was cut off. Result lost.

### Pick 3. Free fixes to how moving water is drawn

- **Sources:** Arnklit/Waterways (#23), Scrawk/Tiled-Directional-Flow (#25), wave-harmonic/crest (#20).
- **Today** (painted.js 1059-1160, as the reviewer read it in full):
  - Two noise layers (tiles of 3.1 m and 1.3 m), each read twice, slid by drift = 0.35 × wind + 0.6 × water velocity.
  - Two copies half a cycle apart, with a triangle weight over a 3 s cycle: the Portal 2 two-phase scheme (Vlachos 2010).
- **The fixes:**
  1. **Centre the phase offsets.** Ours run 0..3 s. Centring halves the worst stretch: 1.45x against 1.9x at a bank shear of
     0.5 per second.
  2. **A jump per completed cycle,** so the same ripples do not come back every 3 s.
  3. **A per-pixel phase offset from low-frequency noise** (features of 10 m or more). Today every pixel and both layers
     reset together, and the equal-weight blend drops the slope amplitude to 71 % twice per cycle. The result is a 1.5 s
     "breathing" of ripples and sun glitter over every lake at once.
  4. **Divide the blend by sqrt(wA² + (1 - wA)²)** to remove the amplitude dip (van Hoesel's normalisation, via #25).
  5. **Take foam from a spare channel** of the same flowed taps, with erosion thresholding. This replaces the read at
     line 1148 and its absolute-time slide.
  - Also noted: layer 2 slides across the current (drift.yx × (-0.6, 0.6)). And the "seethe" read is taken on every water
    pixel even when cold; it could sit behind the temperature test.
- **Cost:** zero or negative (minus 1 read per water pixel). Phase noise can reuse nFar.a or the gust noise.
- **Open checks:** compute the weights and the 71 % figure for our triangle weight; confirm the shared ph and wA, the
  uncentred offset and the missing jump; WGSL sampling rules in branches (we use textureSampleLevel); re-read Waterways'
  FlowUVW and its LICENSE.
- **Tests and risks.** still-ab.js will change on purpose. Phase noise could show as a pattern of its own.
- **Sceptic:** started (it was reading tools/tests and still-ab.js), then cut off. Result lost.

### Pick 4. Momentum in the water pipes (an experiment behind a switch)

**(A) Net each pair of opposing outflows.** Source: lisyarus/webgpu-shallow-water (#1).

- **The claim.** In our four-outflow form (Mei 2007), the two opposing outflows of an edge are often both positive, so the
  net flow changes at twice the rate. The reviewer showed it only in a 1D toy model of his own: 5 m deep, 3 m cells,
  dt 1/30.

  | Test | Signed / netted | Ours |
  |---|---|---|
  | Standing-wave period | 85.7 s (theory) | 60.6 s, so waves run 1.41x too fast |
  | Hump height after 20 s, no friction | 0.100 | 0.022 |
  | Hump height after 20 s, drag 0.12/s | 0.037 | 0.018 |
  | 1D stability limit | about 1 | about 0.5 |

  So the stable depth halves: about 52 m at dt 1/15 and 206 m at 1/30, extrapolated, not measured.
- **The fix.** In WATER_FLUX line 583, start each direction from (own outflow - the neighbour's opposing outflow), each
  taken at its sender's pace, then friction, acceleration and max(0) as now. In the toy this matched the signed form to
  four decimals.
- **Cost:** +4 loads of F per wet cell, +0.05-0.1 ms.
- **Caveats.** With our 0.12/s drag the visible gain is modest (a hump 1.5 times taller after 10 s). Ponds would slosh
  longer, which may need a friction retune.

**(B) Carry momentum with the flow.** Source: opengenius/godot_swe_ocean2d (#11), after Chentanez and Mueller 2010.

- **The fix.** In WATER_FLUX:
  - read V once more at the point traced back by dt·v;
  - take the difference to the cell's own velocity as an acceleration;
  - add (depth above the lip) × cell × that difference to the four outflows along each face, like the wind push;
  - scale it down in films thinner than a few cm.
- **Expected:** jets that keep going, eddies behind islands at least 5-8 cells wide, more run-up. This is the look of a
  hydraulic jump, not its physics. Unproven.
- **Cost:** +1 linear sample, +0.03-0.05 ms.

**Also free:** the depth cap for the wave speed (Chentanez and Mueller 2010). Cap dflow at about 0.25·cell²/(g·dt²) at line
555. Nothing changes at dt 1/30, and deep water stays stable at longer steps.

- **Open checks** (the sceptic was to run an experiment). Build a 2D CPU model of our two passes as they really are (lip,
  friction, max(0), 0.98 limiter, velocity floor and clamp), at 3 m cells and dt 1/30 and 1/15. Then:
  - a standing wave against 2L/sqrt(g d);
  - still water, dam breaks, thin films on a slope, mass conservation and the dry front under (A);
  - whether (A) holds when the lip makes the two directions use different depths;
  - a channel past a square island for (B), with the push scaled 0.5, 1 and 2;
  - rest-ab.js. A tile rests only when DRY, so nothing should change there; this was to be confirmed.
- **Sceptic:** never started.

### Pick 5. Storm air: heat and rain in the air box

- **Sources:** silvanm/weatherbox (#26) for the thermodynamics; niels747/2D-Weather-Sandbox (#27, GPL: ideas only) for four
  free rules; the Stormscapes paper.
- **The proposal:**
  - **New state.** One new rgba16float 3D texture A (96 x 96 x 24, two copies, 3.5 MB), written by the CLOUDS pass:
    - x = theta', the potential-temperature deviation from a fixed reference profile, which survives half floats;
    - y = rain water; z and w spare.
  - **Rising air:**
    - theta' -= rise·Gamma·dt;
    - capacity = holds(y)·exp(a·theta'), with a about 0.06 per kelvin;
    - condensing dq adds Lc·dq (roughly 10-25 K per vapour unit, to tune). Relax at 0.5/s, or divide by
      (1 + a·Lc·cap); never snap in one step;
    - rise = beta·theta' - load·(cloud + rain), replacing the fixed old.y·2.2;
    - plumes seeded by noise (700 m, re-seeded every 240 s).
  - **Rain:**
    - accretion k·cloud·rain;
    - falls through a back-trace raised by Vt·dt (Vt 6-10 m/s);
    - evaporates below cloud at rain·rate·(1 - RH), cooling theta'.
  - **Gust front.** SKY2D gains an output K2.x, a signed cold-air "head" over the lowest 4 layers (4 loads per column).
    WIND subtracts dt × its gradient (4-5 samples of a 96 x 96 map). Front speed is about sqrt(head): -4 K over 320 m gives
    about 6.5 m/s.
  - **Fog.**
    - The lowest layer relaxes to ground temperature S.y.
    - Night cooling of the lowest two layers (the second at 0.6), × (1 - cloud overhead, K.z).
    - Cold air drains downslope ∝ max(-theta', 0) × terrain gradient (2-4 height loads).
    - Only valleys wider than about 130 m resolve. K2.z feeds the existing ground-fog path.
  - **Foehn** falls out. Exaggerate Lc, since real warming is only 1-2 K.
  - **From niels747, once theta' exists:**
    - fire feeds vapour as well as smoke;
    - rain scrubs smoke;
    - lightning chance ∝ (cloud + rain above a threshold) where the air is below freezing, with a refractory time;
    - cloud-gated night cooling.
- **Cost:** +3 reads on about 10, over the 55,296 cells stepped per frame, so 0.01-0.05 ms (not measured). SKY2D and WIND
  additions nearly free. Do NOT take the projection: 40 Jacobi iterations in 3D would be about 1.5-2 ms.
- **Open checks:**
  - Texture counts per stage.
  - SLABS (a quarter of the box per frame).
  - Whether one stage can write two 3D fields.
  - Creation, Reset and window moves (shiftArray).
  - Who reads C: clouds.js, painted.js binding 7, particles.
  - **Whether temperature-dependent capacity moves the cloud base.** It must not (section 7).
  - Whether a uniformly warm layer rises as a slab without a pressure solve. The proposed remedy is the existing 240 s
    relaxation, else subtract a 4-sample mean (+4 reads).
  - The real cost of 3D trilinear reads.
  - Whether a gust front from a 96 x 96 map updated every 4th frame shows on grass, dust and water.
  - Which of the four effects to do first.
- **Phone risks** (from the reviewer). weatherbox is a five-day-old 2D toy tuned "plausibility > correctness". Its
  emergent effects lean on a pressure solve we will not have, so results will differ.
- **Sceptic:** never started.

### Pick 6. Three small wind changes

1. **Shared swirls for particles from curl noise.** kbladin/Curl_Noise (#40); Bridson, Hourihan and Nordenstam 2007.
   - Bake at load a tiling 32³ texture (rgba8snorm 131 KB, or rgba16float 262 KB) of the curl of a three-part tiling noise.
   - Each live particle makes 2 trilinear reads at two scales sliding with the wind, replacing the sine wobble at sim.js
     1828.
   - Remove the into-the-ground part near the ground: ramp(height/d0).
   - Cost under 0.01 ms for 65,536 particles. PARTICLES uses 13 of 16 texture slots.
2. **Speed over hills by Jackson and Hunt 1975** (as in the Kroy-Sauermann-Herrmann dune model). directed-games/directed-desert
   (#36).
   - Today: the speed-up at sim.js 1425-1437 uses a centred slope, so a crest gets exactly 1.0, and the maximum sits halfway
     up the windward side.
   - The real-space form adds a curvature-like term that peaks at the crest and goes below 1 at the upwind foot and in
     hollows.
   - +2 height reads in the 256 x 256 WIND pass, under 0.01 ms. "Try it on a test ridge before keeping it."
3. **Grass.** 2Retr0/GodotGrass (#47).
   - Tip lag: one more floraLean per clump in GRASS_NEAR (176 x 176), using two spare floats in the record (c.x and c.z are
     unused for grass) and one mix in flowers.js 213-218.
   - A remap-then-square contrast curve on the gust wave (ours is linear, 0.22 + 0.95·wave).
   - Under 0.02 ms.

- **Open checks:**
  - (1) PARTICLES' sampler (one linear clamp sampler: a repeat sampler, or manual wrap?); how to bake the texture without
    compiling during play (as noisetex.js or cloudnoise.js do); visibility given particles.js; whether a procedural curl of
    the existing vnoise would do with no texture.
  - (2) Numbers for a Gaussian ridge 30 m high, 150 m half-width, wind 8 m/s; the crest result (about 2·height/half-width
    for 2D ridges, 1.6 for 3D hills); interference with the lee shelter and cliff stall; WIND binds only Wind, H, S and X,
    so is Sh.z available?
  - (3) Is the lean one value per clump?
- **Second steps** (verdict "later"): vorticity confinement in WIND (#38); a large-scale deflection (#33); a diurnal slope
  wind (#34); motor shapes (#29).
- **Sceptic:** never started.

### Pick 7. The sea rim and the shores

1. **An absorbing, wave-making strip at the rim**, instead of one rim cell held at sea level. Celeris-WebGPU (#2) and
   fluxcell (#4).
   - In a strip 16-20 cells wide, d <- target + (d - target)·gamma and F *= gamma, with target = seaAt(q) - ground. Celeris'
     factor is (0.5·(0.5 + 0.5cos(pi s)))^0.005 per step, scaled to our dt. No reads.
   - Optionally the Flather 1976 condition: rim level = sea level + outward normal speed × sqrt(d/g).
   - A swell wavenumber tied to depth, k = omega / sqrt(g d), instead of the fixed 95 m in seaAt (sim.js 404-408).
2. **A moving lap line and swash at lake and pond shores**, from depth alone. 2600th/web-ocean-3d (#54).
   - Crests follow the depth contours and arrive in sets.
   - A foam line where depth = height / 0.78.
   - A wet band that breathes and dries on two time scales.
   - 0 reads, 40-60 operations on pixels shallower than about 0.5 m.
   - Wave height and period from wind and fetch (about 0.1 m and 1 s for 8 m/s over 500 m), only on shores the wind blows
     toward.

- **Open checks:**
  - **Does a sea reach the window rim at all?** If U.world.z > 0, the rim is pinned to the built world. "If the game's places
    rarely have a sea at the window rim, say so plainly and refute."
  - Whether a 95 m swell even propagates inland in a pipe model on 3 m cells.
  - Interference with tiles at rest (rim tiles never rest: sim.js 618-621) and with window moves.
  - Whether depth at a shore is smooth enough for a line narrower than one 3 m cell (NOTES.md says the shorelines follow the
    3 m cells as stairs).
  - A clash with the simulation's own wetness S.x.
- **Sceptic:** never started.

### Pick 8. The fine window near the player (FINE, sim.js 2419-2469, 512 x 512 at 0.25 m)

1. **A numerical defect** (pointed at by Noniv/snowflow_demo, #53). Two values are written to rgba16float without dither16:
   - tread is multiplied by (1 - dt·0.004) each step (about 1.3e-4);
   - "brushed" is multiplied by exp(-dt/90) (about 3.7e-4) (sim.js 2449, 2466).

   A half float near 1 has steps of 4.9e-4 to 9.8e-4. With round-to-nearest, the footprint never fills by time alone, and
   brushed falls from 1.0 to about 0.66 and stays there. With truncation, both fade several times too fast. Which happens on
   the Adreno is unknown. Fix, at zero cost: pass both through the existing dither16 with a per-cell random number.
2. **Stability.** FINE's ripple equation is stable only for 60·dt² ≤ 0.5 (dt ≤ 0.091 s). It must keep running every frame.
   At every 4th frame (dt 0.133 s) it would go unstable, and the clamp at line 2462 would hide it.
3. **A zero-sum, directional wading source.** evanw (#15), Crest (#20), skunami.js (#46). A dip where the body arrives and a
   hump where it left (a band-limited dipole in Crest), instead of our one-signed kick at line 2456. Free. A capsule formula
   can give the submerged thickness.
4. **Ripples stirred by the flow** (riversim #6): a "perturbance" from speed and speed differences, 2-4 more reads of V,
   +0.02-0.03 ms. Plus smooth shallow attenuation (Crest) instead of the cut at 2 cm (line 2453).
5. **Ripples carried by the current** (back-trace the 5 loads as bilinear samples). The reviewer warns of smearing, about
   0.18 m²/s of numerical diffusion. Undecided.

- **Open checks:** emulate IEEE half rounding for 5 minutes of steps from 1.0 and from 0.5, and also under truncation;
  confirm from the schedules that FINE always runs every frame; is the player's direction of travel in the uniforms
  (U.foot.xy, U.foot.w, U.c1.y)?; nothing may need new state (Fi is full).
- **Sceptic:** never started.

---

## 4. Every repository in detail

The facts below are the first reviewers'. "LICENSE read" means the reviewer read and quoted or described the file. Nobody
re-checked any of it afterwards. Stars are at review time; in a few cases the search listing showed a slightly different
figure.

### Water: virtual pipes

**1. lisyarus/webgpu-shallow-water: later (pick 4A).**

- **Read:** d73d987, 2025-02-04 (trunk; newest of 31 commits, all by the owner, 2025-01-30 to 2025-02-04). Stars 107
  (7 forks).
- **Licence:** MIT. LICENSE.txt read: the MIT text, "Copyright (c) 2024 Nikita Lisitsa", no title line. readme.md says MIT.
  Copyright year 2024 against 2025 commits (cosmetic). imgui is a submodule, not vendored.
- **Risk signs:** low.
  - No install scripts, npm, wasm or minified blobs. No network code in the files read.
  - Media binaries only (video.gif, video.mp4, cover.png).
  - Established author (576 followers, 32 public repositories). Written in six days, dormant since. No takeover sign. No
    instructions to agents. No patent known on virtual pipes.
  - Traps if anyone rewrites from it:
    - read_write rg32float storage textures are not valid in browser core WebGPU;
    - a clearBuffers bug (simulator.cpp 135-137);
    - depth not clamped; velocity divided by depth with no floor;
    - X/Y typos in the article's listing;
    - default friction 0; dt hand-tuned to the stability limit.
- **Take:**
  - the signed net flow per edge (section 3, pick 4A);
  - a free depth cap at line 555;
  - flecks carried by the water, reusing particles (2 reads each).
  - The article's implicit viscosity factor (Dagenais et al. 2018) goes to the ground session.
  - "Their solver is a strict subset of ours and their drawing is a debug view."
- **Fit:** WATER_FLUX (sim.js 539-592), +4 loads of F, +0.05-0.1 ms when wet, nothing on dry tiles.
- **Serves:** all water (swell, wakes, dam-break surges, ponds) and stability under the heavy-gravity power.
- **Verdict:** "an A/B experiment behind a switch, not an urgent port."

### Water: shallow-water solvers

**2. plynett/plynett.github.io (Celeris-WebGPU): port the idea now (picks 1, 7).**

- **Read:** ebca435 (2026-07-20, main, "fixed time series write bug"). Stars 14 (14 forks).
- **Licence:** MIT. Root LICENSE read ("Copyright (c) 2023 plynett"); README and an agent instruction file agree. Bundled
  externals/geotiff.js (with source map) and gif.worker.js carry their own licences (not verified). An assets/Duck model.
- **Risk signs:**
  - The page loads Google Analytics (gtag) and unpinned CDN scripts: babylon.js, chart.js, geotiff@latest, gl-matrix with
    no version, bootstrap, gif.js, and ffmpeg.min.js with SRI, which pulls wasm.
  - js/main.js 125-170: an "agent_case" URL parameter makes the page fetch a manifest and data from any URL (CORS),
    autostart, and post status to a parent window with target "*".
  - CelerisAgent/, automation*/ (browser automation) and agent.html were not inspected.
  - Instruction files for AI coding agents at the root (how to serve, "a push to main deploys"). Not followed.
  - Comments mark AI-written parts.
  - A committed .docx; images and the duck model without attribution. CreateGoogleMapImage not inspected.
  - Academic account (USC), since 2023, 11 followers, no anomaly. No patent known.
- **What it is:** NLSW, Madsen-Sorensen Boussinesq or COULWAVE; generalised minmod plus Kurganov-Petrova flux; Adams-Bashforth
  predictor with Adams-Moulton corrector.
- **Take:**
  - The rise-rate breaking indicator (Kennedy et al. 2000):
    - starts at eta_t > 0.50·c (paper 0.65) and continues down to 0.15·c;
    - the threshold relaxes over T* = 5·sqrt(h/g);
    - B = clamp(eta_t/threshold - 1, 0, 1).
  - It feeds a persistent foam value: advected, diffused 0.1 m²/s, decaying 0.02/s, source max(foam, B).
  - The 20-cell sponge strip.
  - k = omega/sqrt(g d) for the swell.
  - A Froude cap on thin films, |v| ≤ 3·sqrt(g d)/max(1, slope), for the velocity that feeds foam and spray.
  - Science caveat: the Kennedy thresholds assume a grid that resolves steep fronts. On 3 m cells they must be retuned
    downward, and they "will mark surge fronts, not ocean breakers".
- **Fit:**
  - The whole solver needs about 180 rgba32float loads a step, roughly 15-20 ms: 8 times or more over budget.
  - The indicator needs 0 extra reads (WATER_DEPTH line 712).
  - Foam costs one small texture, about +0.05-0.1 ms.
  - Sponge and Froude cap are arithmetic only, about 0 ms.
  - Maps to WATER_DEPTH 712 and 793-797, WATER_FLUX 586, seaAt 404-408, painted.js 1147-1152.
- **Serves:** foam on breaking surges and dam bursts; the sea rim and swell.

**3. plynett/CelerisRiver: reference only.**

- **Read:** 8d3cc14 (2025-03-04, "duplicates"). 1 star; 3 commits, all on one day.
- **Licence:** MIT. LICENSE read ("Copyright (c) 2025 plynett"). No README. The same bundled externals, plus textures and
  USACE/USC logos without attribution.
- **Risk signs:** the same analytics and unpinned CDNs as #2. Stale.
- **Take:** nothing. Pass_Dissipation.wgsl is an older copy of the Boussinesq pass and is not referenced.
- **Verdict:** "read the main repository instead."

**4. uihilab/fluxcell: later (pick 7).**

- **Read:** c62d811 (2026-10-23, "feature: gtag addition"). First commit 2026-10-21; 9 commits; stars 10 (2 forks).
- **Licence:** MIT and clear. LICENSE read ("Copyright (c) 2026 HILAB"); package.json and README agree. The LICENSE carves
  out DEM data (USGS 3DEP, NOAA CUDEM: public domain), OpenStreetMap building masks (ODbL 1.0), NTHMP benchmark data and the
  lab logo. The search API showed NOASSERTION.
- **Risk signs:**
  - Very new; the paper is "in preparation", so not yet peer-reviewed.
  - The latest commit adds Google Analytics; the page also loads Google Fonts.
  - Commits are co-authored by an AI assistant.
  - Binary terrain data (.f32, .u8, .i8), some under ODbL. tools/ download scripts and Python tools not inspected.
  - No dependencies and no install scripts.
  - An established university lab (71 followers, 54 repositories).
- **What it is:** MUSCL-Hancock (MC limiter), hydrostatic reconstruction (Audusse 2004) and HLLC, with an optional low-Froude
  fix; a first-order Rusanov kernel; a fused-tile single dispatch.
- **Take now:** the outgoing-wave rim condition: rim level = sea level + outward normal speed of the first inside cell ×
  sqrt(d/g). Rim cells only, about 0 ms.
- **Take later:** a bench prototype (the 2-pass Rusanov kernel first, then the fused tile).
  - The fused tile is a guess of 1.5-3 ms. It uses 7 barriers and 16 KB of workgroup memory, untested on Adreno 740, "the
    kind of construct that has bitten us before".
  - Rusanov smears eddies under about 30 m.
  - Also: Kahan-compensated depth.
- **Serves:** the sea rim now; real bores and hydraulic jumps if the water core is ever replaced.

**5. aeplay/WebFlood: reference only.**

- **Read:** 31569ef (2018-09-04, "Create README.md"); last code cc284ce / 97aab6e, March 2015. Stars 60.
- **Licence:** MIT. LICENSE read ("The MIT License (MIT), Copyright (c) 2015 aeickhoff", the account's earlier name).
- **Risk signs:** abandoned (WebGL1). Minified underscore-min.js and other bundled libraries of unstated licence, duplicated.
  Committed PDFs. Local scripts only, no analytics. Established account (590 followers). The method is non-conservative.
- **Take:** only the notion of an upstream (semi-Lagrangian) read of F, +0.02-0.05 ms, unproven. "Better taken from
  Chentanez and Mueller 2010."

### Water: erosion projects with water

**6. fstrugar/riversim: port the idea now (picks 8, 1).**

- **Read:** e8843b4 (2018-03-11; code drop 2017-08-13; program dated 2009). Stars 14 (7 forks).
- **Licence:** MIT. LICENSE read ("MIT License, Copyright (c) 2010 Filip Strugar"); source/Readme.TXT repeats it. C++ files
  carry older zlib-style "AdVantage Terrain SDK" headers; both are permissive.
- **Risk signs:**
  - **Five .rar archives at the root** (prebuilt Windows binaries, a converter tool, three terrain datasets). Not
    downloaded.
  - Vendored DXUT and iniparser; leftover Microsoft copyright lines in shader headers; textures of unstated rights.
  - DX9, 4 commits, dormant.
  - Established author (CDLOD, XeGTAO, CMAA2).
- **Take now:**
  - ripples forced by a "perturbance" (speed plus speed differences to neighbours);
  - a persistent foam amount carried downstream, decaying 0.96 per tick, fed by ripple steepness and perturbance.
- **Take later or never:** back-traced ripples (they smear); more cascade layers; the conservative 3x3 momentum gather
  (about 0.3 ms, and only as part of replacing the pipes).
- **Fit:**
  - Forcing +0.02-0.03 ms; foam +0.03-0.05 ms plus one read in the terrain draw; FINE from about 0.1 to 0.15-0.2 ms.
  - But Fi has no free channel, so foam needs a new texture (rgba8unorm or rgba16float) and one of the 16 sampled slots in
    the terrain shader. That conflicts with the binding limit; see pick 1 for the Gr.y home.
- **Serves:** rapids, waterfalls, wading, foam near the player.

**7. LanLou123/Webgl-Erosion: reference only.**

- **Read:** cd7dc4b (2021-12-09). Stars 318.
- **Licence:** MIT. LICENSE read ("Copyright (c) 2021 Lan lou").
- **Risk signs:** a committed dist/bundle.js with source map; an .idea folder; webpack 3. It reads the whole 1024 x 1024
  RGBA32F height map back with readPixels (src/main.ts 336), and uses RGBA32F everywhere: patterns to avoid. Sediment is not
  conserved, by the author's own statement.
- **Take for water:** only the zero-cost depth clamp from its commented-out code (WATER_FLUX line 555). The "momentum memory"
  is diagnostic only. The rest goes to the ground session.

**8. Scrawk/Interactive-Erosion: reference only.**

- **Read:** 8182ba6 (2020-10-22). Stars 182.
- **Licence:** MIT. LICENSE read ("Copyright (c) 2017 Justin Hawkins"). Caveat: based on Stava et al.'s ShaderX7 code, whose
  terms are unstated.
- **Take:** nothing for water. For mud or lava, a second, heavily damped pipe fluid is a ready pattern (ground session).

**9. bshishov/UnityTerrainErosionGPU: reference only.**

- **Read:** 0e59f7c (2020-03-18). Stars 156.
- **Licence:** MIT. LICENSE read ("Copyright (c) 2019 Boris Shishov"). Height maps of unstated origin; README formula images
  come from a third-party host.
- **Risk signs:** kernels read neighbours from the texture they write, so results depend on execution order. Probable bugs:
  "sinTiltAngle" is a cosine, capped at 0.05; 0/0 in dry cells; A = 20 with L = 1/256 is far outside stability.
- **Take:** nothing.

### Water: alternative solvers

**10. kanaworksai-hue/beach-sandbox: port the idea now (picks 1, 7).**

- **Read:** c2c4607 (2026-10-19, the only commit on main). Stars 15.
- **Licence:** MIT. Root LICENSE read ("Copyright (c) 2026 kanaworksai-hue"). THIRD_PARTY.md says the KP07 step and foam model
  are a port of REBOOT16 "Realistic Shoreline Waves" (itch.io, MIT, notice reproduced). The props (.glb) were generated
  with a paid AI tool.
- **Risk signs:**
  - One squashed commit co-authored with an AI assistant, with no review trail. The conservation claims are README claims
    only.
  - The account looks under a year old and very prolific (52 repositories, 44 followers).
  - .glb props of unclear rights; an OFL font subset.
  - tools/ shell and Python helpers (no network calls in a keyword scan).
  - No install scripts, wasm or minified blobs. No instructions to agents; the README asks for stars.
  - Its numbers are for a desktop GPU with 4 cm cells.
- **Take now:**
  - foam diagnostics: surface rise rate against sqrt(g h), Froude above about 1.2, the dry-to-wet front, flow hitting a bed
    step;
  - a persistent advected foam field; foam stranded on the beach after the backwash; an aeration tint;
  - a dispersion-consistent, multi-component wavemaker with a relaxation band.
- **Fit:**
  - Diagnostics: 0 extra reads in WATER_DEPTH. The bed-step source needs 4 height reads.
  - A separate foam/stranded texture: about 0.1 ms a run, 0.05 ms a frame at half rate.
  - The wavemaker has no GPU cost.
  - KP07 itself: +1 to +1.7 ms a run, so "later". Its caustics: several ms.
- **Serves:** beaches, breaking surges, swash, bores.

**11. opengenius/godot_swe_ocean2d: port the idea now (pick 4B).**

- **Read:** ade2d15 (2025-06-21). Stars 10.
- **Licence:** MIT. Root LICENSE read ("Copyright (c) 2024 Evgenii Gubenko"). Its textures (caustics, foam, normals, sand,
  height) have no attribution: ignore them.
- **Risk signs:** a small personal project (23 commits, 5 followers, not a new account). It omits the paper's stability
  measures; its height clamp is not conservative.
- **Take:** the momentum-advection push (pick 4B). Divergence foam is free in WATER_DEPTH.
- **Fit:** +1 linear sample in WATER_FLUX, +0.03-0.05 ms. Their full solver would be 0.6-0.9 ms against our 0.3.
- **Verdict:** "an experiment behind a switch ... the cheapest route to the eddies and momentum our brief lists as
  missing."

**12. kircher1/LBM-SWE-Unity: reference only.**

- **Read:** 9f38342 (2022-06-05). Stars 38.
- **Licence:** MIT. LICENSE read (two copies, plus package.json).
- **Why not:** a D2Q9 lattice Boltzmann would need float32 in 3 textures, about 1.5-2.5 ms. No dry ground; subcritical flow
  only. Stale, CPU-only.

**13. ShunqH/ShallowWaterUnity: reference only.**

- **Read:** 8509603 (2026-02-04). Stars 3.
- **Licence:** none. /LICENSE and /LICENSE.md return 404; only the README claims MIT. Ideas only.
- **Why not:** first-order HLLC (0.4-0.6 ms fused) would smear a swell within a few wavelengths. 1 follower.

**14. tsupinie/fluid-gl: reference only.**

- **Read:** e095484 (2024-12-04). Stars 3.
- **Licence:** GPL-3.0. LICENSE read. Ideas only.
- **Why not:** a flat-bottom teaching solver. RK3 for the wind grid would hardly show, because our wind relaxes toward the
  prevailing wind.

### Water: caustics

**15. evanw/webgl-water: port the idea now (picks 2, 8).**

- **Read:** 73eda8b (2016-01-07; 3 commits; code dated 2011). Stars about 1.3k (271 forks).
- **Licence:** **MIT by file header only.** There is no LICENSE file, which is why the API shows none. water.js, renderer.js,
  main.js, cubemap.js, lightgl.js and index.html (line 6) each carry "Copyright 2011 Evan Wallace / Released under the MIT
  license". One script has no header.
- **Risk signs:** a photo texture and a cube map of unstated rights (take neither); WebGL1. A commit named "remove tracker"
  (a083b11); the current index.html loads only its own six local scripts. No build, no dependencies.
- **Take:** the area-ratio law evaluated per ground pixel (pick 2); the displaced-volume dipole for wading (pick 8). The
  light-mesh pass itself is not for us:
  - 0.2-0.4 ms;
  - it needs a 19th texture where painted.js 227-247 already declares 18 against a cap of 16 per stage;
  - a 1024 map covers only 16 m at caustic resolution.
- **Patents** seen in search, not read (not a legal opinion): US 11,830,125 (ray-guided caustics), US 10,127,711,
  US 9,576,553. "The Laplacian law is decades-old optics."
- **Serves:** shallow lakes, rivers, rain on ponds, wading.

**16. martinRenou/threejs-caustics: reference only.**

- **Read:** e24fa18 (2020-08-27). Stars 373.
- **Licence:** BSD-3-Clause. LICENSE.txt read. Its simulation shaders are word for word Wallace's MIT code, without the MIT
  notice.
- **Risk signs:** CC-BY and Apache assets attributed only on the web page; CDN scripts without integrity hashes.
- **Take:** two free notes for pick 2: folded sheets should add (use 1/|1+x|, not 1-x); a colour split with blue gain about
  3 % above red.
- **Why not:** "several ms" as built.

**17. martinRenou/threejs-water: reference only.**

- **Read:** 4d64f76 (2021-10-22). Stars 297.
- **Licence:** BSD-3-Clause. LICENSE read, added a year after the code. The shaders are near-verbatim Wallace without the
  notice. CDN without hashes.
- **Take:** nothing beyond #15.

**18. willeastcott/webgpu-water-playcanvas: reference only.**

- **Read:** ca42439 (2026-06-26; all 13 commits that day). Stars 20.
- **Licence:** MIT. LICENSE read, with two lines: Wallace 2011, and "the port authors", unnamed.
- **Risk signs:** 12 commits co-authored by an AI assistant. package-lock not audited. A Pages workflow with actions pinned
  by major tag. No fetch, XHR, beacon or WebSocket in a keyword scan.
- **Take:** cap the focus gain at 3; sweep moving sources along the segment travelled in the step (FINE 2456 and 2450).

**19. shanecelis/water-demo: reference only.**

- **Read:** 4268259 (2019-06-06). Stars 336.
- **Licence:** MIT. LICENSE read; the tiles texture is CC-BY.
- **Take:** nothing. One caution: the scheme needs each object's position for its shadow, so it does not scale to many
  objects.

### Water: ocean foam and drawing

**20. wave-harmonic/crest: port the idea now (picks 1, 3, 8).**

- **Read:** ff0602f (2026-11-17, README) on master; newest code 63fc069 "4.23.0" (2026-06-18). Stars about 4.0k (523 forks,
  5,357 commits).
- **Licence:** MIT. Root LICENSE read ("MIT License, Copyright (c) 2019 Wave Harmonic and contributors"). An identical copy
  sits in crest/Assets/Crest/Crest/, and the headers point to the root.
- **Risk signs:**
  - Foam, caustic and normal textures and example scenes without per-asset attribution: take no assets.
  - Asset Store affiliate links; the paid editions are separate products.
  - Recent commits come from one maintainer account, not the original author. No sign of a takeover, but not verified.
  - No binaries, wasm or install scripts seen.
- **Take** (UpdateFoam.compute 30-116; OceanFoam.hlsl 18-192):
  - The foam recipe (pick 1).
  - Smooth shallow attenuation of ripples: h *= 1 - (1 - saturate(2·depth/(2·cell)))·2·dt.
  - Ripples carried by the current.
  - A band-limited dipole for bodies: up ahead, down behind, added to speed.
  - Phase offsets centred on zero.
- **Fit:**
  - Foam: +1 bilinear read, +0.03-0.06 ms when wet, or +0.05-0.1 ms with its own texture.
  - The FINE changes are free or within noise.
  - Crest's dynamic waves use the same scheme as our FINE; ours is stable in one step (Courant about 0.26).
- **Serves:** rivers, rapids, eddies, wading.

**21. 2Retr0/GodotOceanWaves: reference only.**

- **Read:** a171446 (2024-09-27). Stars about 3.4k.
- **Licence:** MIT. LICENSE read ("Copyright (c) 2024 Ethan Truong"). Skybox CC0; FFT from OTFFT (MIT).
- **Risk signs:** addons/imgui-godot has a bin/ folder and a .gdextension file, so native binaries are likely, and no
  licence file was seen. Audio files and an image of unknown origin. The Smith masking helper is called with its arguments
  swapped.
- **Take:** possibly the roughness-aware Fresnel (Atlas, GDC 2019) to replace max(nv, 0.7·sig) at painted.js 1125-1146, and
  a 4-tap bicubic lookup.

**22. GarrettGunnell/Water: reference only.**

- **Read:** 1673a12 (2023-12-30). Stars 591.
- **Licence:** MIT. LICENSE read. Derived from Shadertoy MdXyzX; one hash is marked "copied from Hugo Elias" (terms not
  checked).
- **Take:** maybe later, domain-warped exp(sin) waves baked into a 256 x 256 tile (0.05-0.15 ms), replacing noise reads one
  for one. "A new look to tune, not a fix."

### Water: rivers

**23. Arnklit/Waterways: port the idea now (pick 3).**

- **Read:** cd2e219 (2022-08-22, README-only PR #17); last code d25a7c9 (2021-09-27). Stars about 1.4k (93 forks).
- **Licence:** MIT. LICENSE read ("Copyright (c) 2021 Kasper Arnklit Frandsen"). Headers say "See LICENSE.md" though the file
  is named LICENSE (cosmetic).
- **Risk signs:** low.
  - PNG/SVG art and Godot scene files; a stray backup file; test_assets not inspected.
  - A grep of 11 .gd files for HTTP, sockets, OS.execute, shell_open and environment reads found none.
  - Discord and Patreon links. Established account; works on Godot itself.
- **Take:** the four free details plus foam from a spare channel (pick 3).
- **Fit:** zero or negative cost (painted.js 1070-1078, 1091, 1148-1152).
- **Serves:** every river and lake.

**24. ACskyline/Wave-Particles-with-Interactive-Vortices: later.**

- **Read:** 99ed54e (2019-09-23). Stars 293.
- **Licence:** MIT. LICENSE read ("Copyright (c) 2019 ACskyline"). Vendored ImGui and DirectXTK12; their licence files not
  checked.
- **Risk signs:** **committed build output: WPWIV/x64/Release holds WPWIV.exe and WPWIV.pdb.** .vcxproj.user and imgui.ini
  committed. README images copied from conference slides. DX12 only; the C++ was not read.
- **Take later:**
  - foam placed where the velocity converges or separates (+2 bilinear reads of tV per water pixel in painted.js
    1148-1149);
  - ripples that travel relative to the water. Advecting the FINE ripples by tV (at most +0.05 ms) is cheaper than a
    wave-particle tile, which the binding limit blocks.

**25. Scrawk/Tiled-Directional-Flow: reference only (pick 3, one idea).**

- **Read:** 386892c (2022-01-30, README only); last project change d33dc2c (2021-02-03). Stars 133.
- **Licence:** "permissive, but two notices and no clean SPDX match". LICENSE read: MIT ("Copyright (c) 2017 Justin")
  followed by an appended creditware block, "Frans van Hoesel, (c) 2010" (commit 2e9f71f).
- **Risk signs:** assets of unclear rights.
- **Take:** only the amplitude normalisation sqrt(w² + (1-w)²). The full method assumes a static flow map; on our live
  velocity it would need new state and twice the reads.

### Air: weather

**26. silvanm/weatherbox: port the idea now (pick 5).**

- **Read:** 7d6b2d1 (2026-08-06). Stars 3.
- **Licence:** MIT. LICENSE read ("MIT License, Copyright (c) 2026 Silvan Muehlemann"); the sidebar agrees. Zero
  dependencies. No art or binaries.
- **Risk signs:**
  - 10 commits in five days, every one co-authored by an AI assistant from a product document.
  - config.js states "plausibility > correctness".
  - 2D only.
  - The owner account is long-standing (68 repositories).
  - A plain standard-library dev server; deployed to a hosting service.
  - No network calls. No instructions to agents.
- **Take:** its single microphysics pass, rewritten (pick 5). Not the projection, vorticity confinement or MacCormack.
- **Serves:** the Storm power, rain, lightning, the fog/mist power, gusts on grass, dust and water.

**27. niels747/2D-Weather-Sandbox: later (pick 5).**

- **Read:** 0fe98cf (2026-05-25). Stars 170 (86 forks).
- **Licence:** GPL-3.0. LICENSE read; app.js has the GPL notice. Ideas only, "rewrite from the published physics, not from
  the GPL text".
- **Risk signs:**
  - Committed minified libraries (dat.gui, pako, chart.js) without licence files.
  - A saves/ folder of compressed binary save files.
  - Images and sounds of unstated rights; Shadertoy-derived noise.
  - **It calls out to the network:** it fetches radiosonde pages from a French weather site through the author's own
    Cloudflare worker, used as a CORS proxy.
  - RGBA32F, about 10 iterations a frame.
  - The account looks genuine.
- **Take later:**
  - the lightning rule (strike chance from cloud plus precipitation density above a threshold, below freezing, with a
    refractory time);
  - fire feeds vapour;
  - rain scrubs smoke;
  - cloud-gated night cooling;
  - cold cloud precipitates at a lower threshold, and melting snow cools the air.
- **Fit:** zero or one read.
- **Serves:** the lightning power, fire, smoke, storms.

**28. Chiaki-meow/cloudSimulation: reference only.**

- **Read:** a1c55e4 (2026-09-21). Stars 3.
- **Licence:** none (all rights reserved). It also contains the publisher's copyrighted Stormscapes PDF and an image of
  unknown origin.
- **Why not:** unfinished; the rain terms are set to 0. Two cautions kept: do not snap to saturation in one step; vapour
  buoyancy (about 0.6·q_v) is free.

### Air: fine wind volume

**29. SaberZG/GodOfWarWindSimulation: later.**

- **Read:** f34e6f7 (2023-06-16; 3 commits that day). Stars 86.
- **Licence:** MIT. Root LICENSE read ("Copyright (c) 2023 SaberZG"). **But DynamicBone/ is the paid Asset Store package
  "Dynamic Bone", which cannot be relicensed as MIT.** There is other store content, and a grass module copied from another
  repository (wlgys8/URPLearn).
- **Risk signs:** no pressure step and no obstacles; constants not scaled by dt; a synchronous GPU read-back every frame on
  its CPU path; an .idea folder. Patents on the shipped system were not checked.
- **Take:**
  - the moving motor (a swept sphere pushing along normalize(radial + travel)), the omni motor (radial blast) and an edge
    fade, into our analytic wind streams at no pass cost;
  - later, a 128 x 128 fine wind window at 1 m: 0.02-0.04 ms, or 0.06-0.12 ms with sub-steps.
- **Not reachable:** the GDC 2019 talk (Renard) and its write-ups, so the numbers come from the reimplementation only.
- **Serves:** blasts from the powers, fast bodies pushing air, loose layers near the player.

**30. Marko534/godot-fluidsim-lbm: reference only.**

- **Read:** 69af7d6 (2026-09-30). 93 commits; stars 5.
- **Licence:** MIT. LICENSE read ("Copyright (c) 2026 Marko Iilioski"). A commit of 2026-06-12, "Changed LISENCES and
  README", means the terms changed.
- **Risk signs:** a publisher's review paper PDF committed; an add-on without a licence; .blend binaries; README and code
  disagree; a data race at edge cells.
- **Why not:** 3D lattice Boltzmann, 15.7-19.9 MB of state, 1-3 ms a step.

**31. Bijaykars/Windflow: reference only.**

- **Read:** 9bd28e6 (2026-11-06). 18 commits, 17 of them on 2026-10-29; stars 26.
- **Licence:** MIT. LICENSE read ("Copyright (c) 2026 Bijay Karki"). A first-day commit switched to MIT; earlier terms
  unknown.
- **Risk signs:**
  - **Odd instruction: a README section tells an AI coding agent to build the solution, run the app, click through it and
    report.** Not followed.
  - Every commit is AI co-authored; 26 stars in five weeks on a 2-follower account.
  - Releases carry an unsigned Windows installer and a portable zip (not downloaded).
  - The app updates itself from GitHub at run time; install.bat installs the .NET SDK through winget.
  - Its own documents admit a failing heat test and 20-35 % grid sensitivity.
- **Take** (from the papers, not this code): the nesting rule (impose at inflow, free at outflow, sponge band) for a fine
  wind window; divergence-free vector gusts from random Fourier modes (Smirnov et al. 2001; Kraichnan 1970), under 0.02 ms in
  WIND.

**32. LennartPaduch/WebLBM: later.**

- **Read:** 427ed87 (2026-02-13). 32 commits since 2025-10-12; stars 3.
- **Licence:** MIT. Root LICENSE and package.json, both added in the newest commit. It credits FluidX3D, whose licence forbids
  commercial use, so take from the papers (Lehmann 2022; Lehmann et al. 2022).
- **Risk signs:** refuses to start without shader-f16; a stray committed @tailwindcss/vite folder.
- **Take later:** a 2D, one-buffer, half-float lattice Boltzmann fine window. At 128 x 128 and 1 m, with 4-5 steps a frame,
  about 0.1-0.2 ms. Only objects of 8 m or more shed visible vortices. It needs a regularised collision. shader-f16 is
  reported on about 97 % of Adreno 7xx (to confirm on the phone).
- **When:** only after a simple fine window has proved worth it.

### Air: terrain wind

**33. aparis69/Desertscapes-Simulation: later.**

- **Read:** 3829822 (2022-08-11). Stars 30.
- **Licence:** MIT. LICENSE read ("Copyright 2019 Axel Paris"). The README asks for a citation.
- **What it is:** the repository code is a partial re-coding without the paper's wind model. The paper's model was quoted
  from memory, because its host was blocked: a Venturi term 1 + 0.005·height, and a warp toward the contours at 200 m and
  50 m (weights 0.8 and 0.2).
- **Take later:** a second, large-scale deflection from wide differences of Sh.z (±96 m): 3-4 reads, +0.01 ms. Do it after
  the Jackson-Hunt fix.

**34. firelab/windninja: later.**

- **Read:** 121ca01 (2026-11-30). Stars 198.
- **Licence:** no single SPDX id. LICENSE read: the main code is a US Government work in the public domain (17 U.S.C. 105);
  outside contributions are BSD-2-Clause.
- **Risk signs:** very large (3,865 commits; only six source files read); data-download code paths not read; links against
  GPL/LGPL libraries (irrelevant to ideas). An established government project.
- **Take later:**
  - a diurnal slope wind (1-3 m/s, flipping at dusk and dawn): 3 height reads along the fall line, +0.01 ms;
  - a stability scalar by time of day and cloud, deciding between "goes over" and "goes round" (free);
  - depth-weighted divergence (4 reads).

**35. igarciad/weather_simulation: reference only.**

- **Read:** 87069af (2018-02-25). Stars 38.
- **Licence:** MIT. LICENSE.txt read ("Copyright (c) 2011-2016 Ignacio Garcia Dorado, Daniel Aliaga"). Data under other
  terms. The search API showed NOASSERTION.
- **Why not:** a kilometre-scale cloud model costing several ms. Nothing for the wind stage.

**36. directed-games/directed-desert: port the idea now (pick 6).**

- **Read:** 0d9e94b (2026-12-03, "feat: fidelity tiers ..."). Stars 3.
- **Licence:** MIT. LICENSE read ("Copyright (c) 2026 IDNN Productions"); package.json and README agree. The holder's name
  differs from the organisation, the committer and a signature, so the rights holder is not clearly identified.
- **Risk signs:**
  - **Brand new:** all 36 commits on about 2-3 December 2026; the organisation has 1 follower.
  - Written with AI agents: a 90 KB agent instruction file and a 38 KB build prompt dated 1 December 2026.
  - **Odd instructions to AI agents** in the README (read the integration notes, run npm scripts before sending a change).
    Not followed.
  - A dev dependency fetched from GitHub at a pinned commit; an allowed esbuild install script; tool scripts that download
    from api.polyhaven.com and drive headless Chrome.
  - Hand-compacted one-line shaders, hard to audit. Its physics rests on the author's own tests.
- **Take:** one published formula, Jackson and Hunt 1975 in real-space form (pick 6). Not its FFT form (5 dispatches,
  0.2-0.5 ms, a driver risk) and not its dune bake.
- **Our wind stage as read** (sim.js 1415-1438):
  - seven nearest-cell height reads;
  - lee = clamp(3.5·(steepest upwind slope - 0.10));
  - steering where the gradient over 36 m exceeds 0.25;
  - speed = 1 + 2·(slope along the wind), cut back above 0.4, clamped 0.45-1.6.
  - Two weaknesses: the crest gets 1.0; and one 3 m cell stands for a 12 m wind cell, so a boulder can flip the lee on and
    off.

**37. weigert/SimpleWindErosion: reference only.**

- **Read:** a53d4a0 (2023-05-03). Stars 86.
- **Licence:** no LICENSE file (LICENSE, LICENSE.md and LICENSE.txt return 404). The README says "MIT License" and links a
  notice on a blog, which was not read. Unclear: ideas only.
- **Take:** nothing for the wind; one pick-up rule for the ground session.

### Air: wind detail and fog

**38. PavelDoGreat/WebGL-Fluid-Simulation: later.**

- **Read:** a2d2929 (2024-11-12); code last changed in 54ed78b (2020-05-29). Stars about 17.0k.
- **Licence:** MIT. LICENSE, the script header and the README agree.
- **Risk signs:** Google Analytics (index.html 190-195) with events from script.js; a promotional pop-up after 20 s on phones,
  linking to app stores and a redirect service; minified dat.gui; a font of unknown origin.
- **Take later:** vorticity confinement in WIND, +8 reads, +0.01-0.02 ms. "Modest hopes": our eddies die mainly from the
  2.5 s pull toward the prevailing wind (line 1438), not from the 4 % blur (line 1413). Its phone measures are things we
  already do, or WebGL-era tricks.

**39. cabbibo/glsl-curl-noise: reference only.**

- **Read:** 4cdfe83 (2014-09-07). Stars 156.
- **Licence:** no LICENSE file and no README; package.json says only "BSD". Treated as no licence.
- **Why not:** a slightly wrong (normalised) version of the formula.

**40. kbladin/Curl_Noise: port the idea now (pick 6).**

- **Read:** 14846e6 (2019-02-25); code last changed 2016-02-06. Stars 46.
- **Licence:** MIT. LICENSE read (Copyright 2019 Kalle Bladin, added three years after the code). The Ashima simplex noise
  inside keeps its MIT header.
- **Risk signs:** "None serious". A submodule fetched by SSH URL (not followed); the Stanford bunny. An established account.
- **Take:**
  - the baked curl texture (pick 6);
  - the paper's rule for sliding along a surface (alter the potential by distance, then take the curl);
  - adding fields as potentials, so the sum stays divergence-free.
- **Limit:** "detail on particles only, it does not change the wind grid."
- **Serves:** smoke, snow, leaves, embers, spray, dust; the whirls.

**41. mapbox/webgl-wind: reference only.**

- **Read:** b1f6468 (2026-06-18, a bot adding CODEOWNERS); code last changed 2019. Stars about 1.1k.
- **Licence:** ISC. LICENSE read. The demo data is NOAA GFS (public domain).
- **Risk signs:** a committed build output; data/download.sh (not run).
- **Why not:** screen-space trails smear with a moving camera and cost two full-screen passes; our streak cards already give
  the same reading for free.

**42. MirzaBeig/GPU-Fog-Particles: later.**

- **Read:** 324e6ce (2023-06-06). Stars 551.
- **Licence:** Unlicense. LICENSE.txt read. But the shader was generated by a paid editor and contains Ashima noise without
  its header, which the Unlicense cannot change.
- **Take later:**
  - puffs eroded by noise (one read of the bound noise, shifted by the particle's own number): about 0.03 ms per screen of
    puffs, 0.1-0.2 ms at our cap;
  - a soft fade by height above the ground.
  - Measure against puff overdraw first.

### Air: tornado and whirls

**43. Habrador/Unity-Tornado-Simulator: later.**

- **Read:** 46f0a76 (2021-11-29). Stars 41.
- **Licence:** MIT. LICENSE read ("MIT License, Copyright (c) 2021 Erik Nordeus"). Unity Standard Assets inside, under
  Unity's terms.
- **Take:** one shared funnel axis that lags and bends, for particles (funnel()), the air box (sim.js 2314) and the drawn
  strip (devils.js line 23).
  - Today particles circle a different centre from the drawn column.
  - Closed form: offset = (wind aloft - whirl travel velocity) × about 8 s × (h/H)^1.5, capped at 1.5 R.
  - Zero GPU passes.
- **From the literature** (the tornado reviewer), all arithmetic in oneWhirl and funnel(), no reads:
  - Our profile is already Kaufmann-Scully.
  - A Sullivan two-cell blend for strong wide whirls: c2 = smoothstep(18, 40, V) × smoothstep(20, 80, R); a downdraft of
    -0.25 V on the axis; outflow inside 0.67 rc; a calm eye.
  - Inflow faded with height, exp(-h/zi).
  - A hollow drawn shell.
  - **Pressure deficit 2ρV²/(1+x²).** The condensation funnel hangs (2V²/g)/(1+x²) below cloud base: 183 m at 30 m/s, 510 m
    at 50 and 1,000 m at 70. The same drop gives a wall cloud, and a waterspout hump of 0.000245·V²/(1+x²) m.
  - Debris drift τ·Vθ²/d (τ about 0.03 s for dust, 0.15 s for leaves, 0.5 s for spray).
  - Optional suction vortices.
  - "The blend thresholds, zi, the downdraft factor, the 8 s lean time and the tau values are my suggestions, not from
    papers."
- **Serves:** whirls, dust devils, tornadoes, the Storm power.

**44. fettstorch/UnityTornadoSimulation: reference only.**

- **Read:** fe72d51 (2019-05-15). Stars 22.
- **Licence:** none (raw path 404).
- **Risk signs:** a likely Asset Store skeleton pack committed.
- **Why not:** nothing new.

**45. patrickrb/threejsTornado: reference only.**

- **Read:** 6d4f213 (2017-09-01, branch develop). Stars 9.
- **Licence:** none; package.json is "private".
- **Risk signs:** a Google Analytics snippet with a live tracking id; about 45 unpinned 2016 dependencies.
- **Why not:** nothing new.

**46. skeelogy/skunami.js: later (pick 8).**

- **Read:** 5bfac56 (2013-10-26). Stars 68.
- **Licence:** MIT. LICENSE read ("The MIT License (MIT), Copyright (c) 2013 Skeel Lee"). A float-encoding shader and a blur
  are marked as from other sources, of unstated terms.
- **Risk signs:** a committed minified build (not compared with the source); examples bundle a physics library that
  normally ships a compiled blob; Windows .cmd helpers; dead since 2013.
- **What it is:** pipe model (Mei 2007), Elias "X water", Mueller GDC 2008 and its variant, and Tessendorf iWave, side by
  side.
- **Take:**
  - displaced-volume ripples (free; a capsule formula, no depth render and no read-back);
  - later perhaps iWave dispersion (+20 loads a cell, 0.2-0.3 ms, plus a stored channel), "a gain that the author himself
    found shaky at a small kernel".

### Air: grass in wind

**47. 2Retr0/GodotGrass: port the idea now (pick 6).**

- **Read:** 3785bec (2024-08-16). Stars 710.
- **Licence:** MIT. LICENSE read ("MIT License, Copyright (c) 2024 Ethan Truong"). A "fix license" commit on 2024-08-15.
- **Risk signs:** .wav loops of no stated source; a fan-character model (CC BY 4.0); imgui-godot with native binaries (not
  opened); an add-on of unstated licence.
- **Take:** tip lag, the contrast curve and a slowly wobbling heading (pick 6). Do not port its noise texture, since
  painted.js is at its binding limit.
- **Serves:** grass in wind, storms, gusts from the powers.

**48. GarrettGunnell/Grass: reference only.**

- **Read:** 6de5844 (2022-07-28, licence only); code 2f776a4 (2022-03-04). Stars 325.
- **Licence:** MIT. LICENSE.md read, added five months after the code. The README asks readers not to use the
  geometry-shader grass, which follows a third-party tutorial.
- **Take:** the idea of wave fronts instead of blobs, done our way: stretch the floraLean noise 1 along to 3 across the
  wind. Our far sheen (painted.js 732-738) already does this.

**49. spacejack/terra: reference only.**

- **Read:** ed8d04d (2020-04-04). Stars 524.
- **Licence:** CC BY-NC 4.0 (non-commercial) for the work. Only files with an MIT header are MIT.
- **Risk signs:** a committed minified bundle; vendored three.js.
- **Take:** only the contrast curve, already counted under #47.

**50. siliconjungle/inkwell-webgpu-grass: reference only.**

- **Read:** 9a14b51 (2026-08-10; all 3 commits that day). Stars 26.
- **Licence:** MIT. LICENSE read ("Copyright (c) 2026 James Addison").
- **Risk signs:** probably machine-assisted; Playwright scripts (not run); it reads the GPU adapter strings for a label.
- **Why not:** its wind is simpler than ours. Its culling would move about ten field reads per clump into the vertex shader.

### New projects that went viral

**51. Token-Gremlin/natural-disasters: later.**

- **Read:** d2bae38 (2026-09-01). Stars 313 (41 forks).
- **Licence:** MIT. LICENSE read ("Copyright (c) 2026 Davi (Token-Gremlin)").
- **Risk signs:**
  - **Crypto promotion.** SUPPORT.md advertises a memecoin on Solana and says the creator may receive trading rewards; 4
    of its 8 commits are about it.
  - A crypto-themed account with 5 repositories, all from August to October 2026.
  - The code arrived in one drop, written with an AI agent. The stars may be driven by the token community.
  - The puppeteer dev dependency downloads a browser on install.
  - No analytics or network calls found.
- **Take later** (ideas, rewritten):
  - a funnel shape as a source term in CLOUDS (about 20-30 operations per air cell, no reads);
  - a multi-stroke lightning flash with afterglow;
  - stateless rain (8-15k instanced quads, 0.1-0.2 ms, only if cheaper than our rain particles);
  - rain rings beyond the fine window.

**52. Noniv/web-ocean: port the idea now (pick 1).**

- **Read:** a07c7fd (2026-10-17). Stars 1.2k (173 forks).
- **Licence:** MIT. LICENSE read ("Copyright (c) 2026 Maksymilian Dendura"), added the day after the code.
- **Risk signs:**
  - One drop (2 commits). 1.2k stars in seven weeks.
  - The README says it was built with an AI coding tool and reviewed by screenshots.
  - A long-lived named account.
  - A committed minified build, not compared with the source.
  - build.mjs may load esbuild from the user's npx cache.
  - main.js posts log lines and screenshots to same-origin development paths.
  - LEAN mapping patent status not checked.
- **Take:**
  - foam with history: inject, drift, two time constants (a fast spray-seed channel);
  - drawn as a threshold on a pattern, soft when thin and crisp when thick; old foam cut into wind-aligned streaks;
  - with our own injection sources: Froude above 1 meeting slower water, a surface drop larger than the depth, fast shallow
    flow, wind above about 7 m/s, heavy rain.
- **Fit:** a 512 x 512 rgba16float map, about 5 reads, about 0.05 ms a run every 2nd frame, plus one read when drawing. Note:
  r16float is not a core storage format.
- **Take afterwards:** an anisotropic glitter lobe (Cox-Munk), 0 reads.

**53. Noniv/snowflow_demo: port the idea now (pick 8).**

- **Read:** 5450397 (2026-07-28). Stars 633.
- **Licence:** MIT. LICENSE read (same author).
- **Risk signs:** a single "Init" commit.
- **Take:** the half-float decay audit (pick 8). Everything else is for the ground session or desktop-only.

**54. 2600th/web-ocean-3d: port the idea now (pick 7).**

- **Read:** 9a165f2 (2026-11-20). Stars 70.
- **Licence:** MIT for code. LICENSE read: standard MIT text ("Copyright (c) 2026 Pranshul Chandhok and the Web Ocean 3D
  contributors") plus a paragraph saying third-party assets keep their own licences (ASSET_LICENSES.md). The licence file
  exists only since 2026-11-20.
- **Risk signs:**
  - 45 binary asset files (35.7 MiB), nine of them CC-BY models.
  - ASSET_LICENSES.md stresses independence from a named commercial water product, which suggests it is modelled on it:
    take published methods only.
  - Analytics injected when served by its host; scripts that download assets.
  - A folder of AI-agent progress notes; very large AI-assisted files (280 KB and 257 KB) that cannot be audited.
- **Take:** the closed-form shore lap and swash (pick 7). Caustics and a lightning flash cap later.

**55. iodiot/webgpu-ocean: reference only.**

- **Read:** 7e02051 (2026-10-20). Stars 9.
- **Licence:** MIT. LICENSE read.
- **Why not:** a clean, standard FFT ocean with nothing we lack.

---

## 5. What was searched (so nobody repeats it)

**How GitHub was read.**

- `gh api search/repositories` works (metadata only). `gh api repos/...` and api.github.com return 403.
- Reviewers read pages through WebFetch, which gives a summary, not exact code. They printed exact text files to the terminal
  with `curl raw.githubusercontent.com ... | sed`, never saved and never run.
- Nothing was cloned, downloaded, installed or run.

**Repository searches.** Six batches, about 130 queries, 12 results each, sorted by stars; about 450 unique repositories:

- **Batch 1 (24 queries):** shallow water webgpu, webgl, compute shader, equations gpu realtime, unity, godot, simulation
  terrain; virtual pipes water; pipe model water terrain; hydraulic erosion gpu, webgl, webgpu; heightfield water simulation;
  height field fluid; water simulation terrain flooding; flood simulation gpu; river simulation gpu; interactive water
  simulation shader; wave equation water ripples webgl; wave particles water; water simulation wgsl; fluid simulation
  webgpu; stable fluids webgpu; smoke simulation webgpu.
- **Batch 2 (24):** water foam simulation shader; flow map water shader; realtime caustics webgl; water caustics shader;
  ocean waves webgpu; ocean fft godot; gerstner waves shader; stylized water shader godot; water shader unity urp; water
  rendering opengl foam; rain ripples puddles shader; rain shader wet surface; waterfall shader particles; ice freezing
  simulation shader; wind simulation gpu; wind field terrain; wind simulation compute shader; god of war wind; wind volume
  unity; curl noise; vorticity confinement fluid; 3d fluid simulation gpu smoke; grass wind shader; grass webgpu.
- **Batch 3 (24):** tornado simulation; weather simulation gpu; procedural weather simulation; atmosphere simulation clouds
  rain game; cloud simulation fluid convection; stormscapes; volumetric fog; height fog shader; snow simulation wind; sand
  dune simulation wind; desertscape; wildfire simulation wind gpu; lightning generation shader; lattice boltzmann webgpu;
  lattice boltzmann shallow water; falling sand webgpu; sandbox physics webgpu; terrain water erosion unity compute; terrain
  simulation water godot; unreal shallow water plugin; water interaction ripple unity; boussinesq wave webgpu; dam break
  shallow water gpu; eulerian fluid webgl.
- **Batch 4 (32):**
  - Named repositories: evanw/webgl-water, LanLou123/Webgl-Erosion, Scrawk/Interactive-Erosion, wave-harmonic/crest,
    weigert/SimpleHydrology, weigert/SimpleWindErosion, PavelDoGreat/WebGL-Fluid-Simulation, Arnklit/Waterways,
    GarrettGunnell/Water, martinRenou/threejs-caustics, plynett/plynett.github.io, jbouny/ocean, dli/waves, spacejack/terra,
    GarrettGunnell/Grass, 2Retr0/GodotGrass, Scrawk/GPU-GEMS-3D- and 2D-Fluid-Simulation, amandaghassaei/gpu-io,
    tuxalin/water-rendering (this one failed with HTTP 422), SebLague/Hydraulic-Erosion, dandrino/terrain-erosion-3-ways,
    firelab/windninja, CaptainProton42/DynamicWaterDemo.
  - Plus: celeris webgpu; webgl-water; erosion with star filters; water, wind and fluid in WGSL; water terrain compute
    shader godot.
- **Batch 5 (24):** weather sandbox; user:niels747; bevy water; bevy shallow water; terrain water webgpu; erosion wgsl; water
  flow heightmap gpu; lava water steam simulation; fog simulation shader noise; dispersive shallow water; wave packets
  water; water surface wavelets; shallow water foam particles; splash spray particles water gpu; river rapids shader; snow
  accumulation wind gpu; weather system unity dynamic rain wind; rain run off terrain simulation; wind zone grass trees
  shader global wind; wind particles webgpu flow field; hurricane simulation gpu; dust devil; interactive wind vegetation;
  fluid flux.
- **Batch 6 (13, after the web searches):** Habrador/Unity-Tornado-Simulator, piellardj/water-webgpu, gijs/skunami.js,
  CedricGuillemet/VorteGrid, cwedk/celeris, Ruby-Dragon/FFTGrassAnimation, Cryszzz/CIS-5650-WebGPU-SNOW,
  haxiomic/GPU-Fluid-Experiments, keijiro/StableFluids, mmalex/windsim, skunami, "tornado unity twister clouds", "wind grass
  interactive unity compute fluid".
  - The salvage could not see this batch's output: it sits on a transcript page the salvage read but did not keep. The
    salvage's earlier notes say one query returned HTTP 422 and several of the repo lookups returned nothing.
  - Habrador and skeelogy/skunami.js were close-read; the others were not.

**Web searches (4):**

- WebGPU virtual-pipes water. Found lisyarus, cwedk/celeris, piellardj/water-webgpu, skunami.js, and Deluge (a Devpost
  project, not a repository).
- Unreal shallow-water plugins with foam advection. All commercial (Water Dynamics, Fluid Flux, NWH); none open source on
  GitHub.
- Real-time tornado simulators. Habrador, plus the vortex-particle idea, CedricGuillemet/VorteGrid.
- Game wind fields and grass. GodotGrass, z4gon/grass-compute-shader-unity, Ruby-Dragon/FFTGrassAnimation, bevy_feronia,
  GPU Gems 3 chapter 6, CWD-Sim 2024.

**Angles covered.** WebGPU, WebGL, Unity, Godot, Unreal (web search only), Bevy, research code beside papers, and Shadertoy
write-ups only where a repository pointed at them. **Not covered:** a dedicated search for Shadertoy write-ups mirrored on
GitHub. Papers and talks were mostly not opened, because their hosts were blocked (section 10).

---

## 6. Ruled out, and why

**(a) Close-read, then set to "reference only".** 28 repositories. Each one's reason is in section 4. In one line each:

| Repository | Reason |
|---|---|
| CelerisRiver | Frozen copy of #2 |
| WebFlood | Non-conservative, abandoned |
| LanLou123 | Water part weaker than ours |
| Scrawk erosion | Same water model, fewer features |
| bshishov | Bugs and in-place races |
| LBM-SWE-Unity | 5 times dearer, no dry ground |
| ShallowWaterUnity | No licence; smears |
| fluid-gl | GPL; flat bottom |
| threejs-caustics | Several ms; general receivers not needed |
| threejs-water | A port with nothing added |
| webgpu-water-playcanvas | Method unchanged; two details kept |
| water-demo | A port |
| GodotOceanWaves | FFT ocean; foam is a subset of Crest's |
| GarrettGunnell/Water | Per-pixel cost; a new look, not a fix |
| Tiled-Directional-Flow | Needs a static flow map |
| cloudSimulation | No licence; unfinished |
| godot-fluidsim-lbm | 3D LBM far over budget |
| Windflow | Desktop 3D solver; AI-built in nine days |
| weather_simulation | Different model; several ms |
| SimpleWindErosion | No licence; CPU toy |
| glsl-curl-noise | No licence; slightly wrong formula |
| webgl-wind | Screen-space trails smear |
| UnityTornadoSimulation | No licence; no air model |
| threejsTornado | No licence; decorative |
| GarrettGunnell/Grass | Idea already ours |
| terra | Non-commercial licence |
| inkwell-webgpu-grass | Simpler wind; culling does not fit |
| iodiot/webgpu-ocean | Nothing new |

**(b) Named by reviewers, not reviewed** (worth knowing; licence mostly unchecked):

- **Water solvers and data:** SasanTV/Celeris (the original Direct3D Celeris; Tavakkol and Lynett 2017);
  Behzadebr/WarpCeleris; cwedk/celeris (Celeris-WebGPU, licence unknown); rjleveque/nthmp-benchmark-problems (data);
  uihilab/FloodGame and uihilab/Floodcraft; REBOOT16 "Realistic Shoreline Waves" (itch.io, MIT; the upstream of
  beach-sandbox's foam model).
- **Wind and air:** plynett/LBM-3D-LES-air-over-waves (may matter for wind); Yogioo/WindSimulation3D (MIT per sidebar, after
  the same God of War talk); ProjectPhysX/FluidX3D (commercial use forbidden: papers only); cainrademan/Unity-Grass (no
  licence, "not intended for commercial use"; read only for the Ghost of Tsushima wind); wlgys8/URPLearn.
- **Rendering and references:** kanaworksai-hue/minamo; nmarchand73/water (a WebGPU fork of the evanw demo, MIT, but an
  overlay under CC BY-NC-SA; said to reuse the Laplacian for foam, unverified); evanw/lightgl.js;
  wave-harmonic/water-resources (a reference list); gasgiant/FFT-Ocean; iamyoukou/fftWater; Arnklit/WaterGenGodotDemo;
  Scrawk/Ceto, Scrawk/PBD-Fluid-in-Unity, Scrawk/Brunetons-Ocean; jakubnei/interactive-erosion;
  SlightlyMad/VolumetricLights.
- **Same authors' other work:** niels747/GLFW_fire_simulation (fire); skeelogy's skulpt.js; siliconjungle's
  inkwell-webgpu-sand and inkwell-webgpu-water; EthanCS/crest-godot (a Godot port of Crest, from search).
- **Wavelet water:** lecopivo/WaterSurfaceWavelets (MIT, 151 stars), seandillon92/WaterSurfaceWavelets-Unity and
  jeschke/water-wave-packets (no licence). The rivers reviewer said Jeschke's "Water Surface Wavelets" profile-buffer idea
  "deserves a separate look".
- **Mentions only:** the projects DaFrancc/Assisi (issue 757) and The-Ludus-Project/Ludus (issue 1710) appeared only as
  mentions of WindNinja.

**(c) Search hits never shortlisted.** The session recorded **no reason** for these. The salvage's reading of their
one-line descriptions is in brackets.

- **Well-starred:** Unity-Technologies/VolumetricLighting, CristianQiu/Unity-URP-Volumetric-Light, ArthurBrussee/Vapor and
  about ten other volumetric-fog renderers [lighting and rendering, not physics]; tessarakkt/godot4-oceanfft, jbouny/ocean,
  dli/waves, bearworks/URPOceanTessellation, many Gerstner and FFT ocean shaders [open-sea rendering, not water on terrain];
  matsuoka-601/WebGPU-Ocean, WaterBall, Splash and Particles4All, Wumpf/blub, jeantimex/fluid [particle fluids, not height
  fields]; weigert/SimpleHydrology [no licence per the listing]; SebLague/Hydraulic-Erosion,
  dandrino/terrain-erosion-3-ways, pyalot/craftscape (AGPL) [erosion: the ground session's half];
  amandaghassaei/gpu-io [a general GPU library]; Scrawk GPU-GEMS 2D and 3D fluid [textbook stable fluids];
  CaptainProton42/DynamicWaterDemo; codrops/RainEffect [no licence]; sirxemic/jquery.ripples; chinedufn/webgl-water-tutorial;
  Neopallium/bevy_water [no licence]; apengsigkarup/OceanWave3D-Fortran90, NumericalMathematics/DispersiveShallowWater.jl
  [engineering codes]; Chrissblock99/InfiniteGPURivers [GPL]; NanxiiChen/wind-simulation-GPU [GPL];
  kishimisu/WebGPU-Fluid-Simulation and piellardj/water-simulation-gpu [no licence]; many Unity URP water shaders.
- **Noise:** text-dump repositories, a game mod menu, spam pages, and unrelated "flux" or "dust-devil" projects.

---

## 7. Questions that are the owner's to answer

The session raised no new question about money, accounts or asset rights. Nothing is to be bought, nothing needs an
account, and no asset of anyone's would be used. It recorded one constraint that is a taste question already waiting for
you:

- **The height of the cloud base.** It is unanswered and must not move; see `tools/workflows/cloud-repos.md` "Cloud-height
  rule" and HANDOVER.md. Pick 5 (storm air) makes the clouds' capacity depend on temperature. Whether that moves the base
  was to be checked and was not. Until you answer, any build of pick 5 has to keep the base where it is.

A setting, not a taste question, for whoever restarts the work: the reviewers could not reach these hosts. Allowing them in
the session's network settings would let a new session read the papers and talks the reviewers quoted from memory:

- lisyarus.github.io, inria.hal.science, medium.com, developer.nvidia.com, cemyuksel.com, blog.maximeheckel.com;
- core.ac.uk, aparis69.github.io, arxiv.org;
- gdcvault.com, media.gdcvault.com, blog.playstation.com, zhuanlan.zhihu.com, mamoniem.com;
- 80.lv, catlikecoding.com, cainrademan.github.io.

---

## 8. For the other (ground) session

Sand, snow, soil, erosion, lava, fire, plants. Each reviewer left a note; the full text, cut at 420 characters by the
session, is in `transcript-extracts.md` section F. In short:

**Sediment carried by water:**

- **Celeris:** Shields-based pick-up, Meyer-Peter-Mueller bedload, a hard-bottom map, bed change dt·(E-D)/(1-porosity).
- **fluxcell:** exact settling, c *= exp(-ws·dt/h).
- **LanLou123 and Scrawk:** capacity Kc·max(0.1, sin slope)·|v|, clamped MacCormack transport, curvature-lowered talus,
  ridge-only smoothing.
- **Scrawk:** layered dissolution, regolith, slippage.
- **bshishov:** a Jako-Toth thermal rule; read the paper, not this code.
- **beach-sandbox:** suspended load as a 4th water variable, capacity Kc·min(depth, cap)·(speed - 0.25 m/s)², wall impact,
  repose angle by wetness (33° dry, 37° damp, 15° saturated, 80° packed and moist), shaders/compute/beach.compute 372-647.
- **riversim:** a ground-cover splat map from slope, curvature, distance to water and water speed.

**Lava, snow and crust:**

- **lisyarus' article:** a threshold-free creep term for lava or mud, flow × d²/(d² + 3·dt·nu) (Dagenais et al. 2018).
- **Waterways:** the flow recipe applies to a lava crust; erosion thresholds make ash or snow break into flecks.
- **Tiled-Directional-Flow:** wind ripples on sand and sastrugi on snow without stretching.
- **Noniv/snowflow_demo:** a berm channel for displaced snow, refill by diffusion plus upwind pull plus slump, and the
  half-float decay trap.
- **2600th/web-ocean-3d:** wet sand on two time constants (a shiny film of about 1.6 s, a dark damp bed of about 12 s).

**Wind on the ground:**

- **directed-desert:** dunes need shear peaking slightly upwind of the crest and a flux lagging by a saturation length
  (spacing about 20 saturation lengths); avalanche starts at 34° and stops at 33°.
- **Desertscapes:** deposition probabilities 1 in wind shadow, 0.6 on sand, 0.4 on bare ground; a 5-15° shadow ramp;
  abrasion.
- **SimpleWindErosion:** pick-up ∝ max(-wind·normal, 0)·speed.
- **SaberZG:** omni and moving motors to push sand, snow, leaves and ash, and to fan fire.
- **Curl_Noise:** embers and ash curl with ground temperature; blowing sand and snow streamers.

**Heat and fire:**

- **weatherbox:** slope-aware surface heating; wetness darkening with a 1.5 h drying constant.
- **niels747:** evaporation from vegetation and soil moisture; fire intensity = fuel - moisture - rain; dust lifted above a
  wind threshold; snow melt ∝ degrees above zero.
- **WindNinja:** the Bowen-ratio heat split; slope winds feed upslope fire runs.
- **igarciad:** a force-restore ground-heat slab.
- **GPU-Fog-Particles:** noise-eroded cards for steam and lava fumes.

**Not reviewed:** spacejack/terra's sand-to-grass boundary; skulpt.js; inkwell-webgpu-sand; evanw's analytic blob shadow and
occlusion; the swept-segment distance from the PlayCanvas port for footprints and tracks.

---

## 9. What the session had planned next, and how to carry on

**Its plan**, from the brief and its own messages:

1. Wait for the eight sceptic verdicts. Its last words: "I'll write the report when their verdicts arrive."
2. Write `tools/workflows/physics-repos-water-wind.md` in the five-part form above.
3. Commit it and push it to `ccr-b27f577a-uc4k9k-physics-water-wind`: no pull request, no game code, only that file.
4. Send the parent session one message with its top three picks (two lines each) and the commit hash.

None of this happened.

**How a new session can carry on (salvage):**

1. **Re-run the second look.** `recovered-workflow-sceptics.js` is the session's own script, recovered unchanged apart from a
   header. Before it can run:
   - its SCR path must point at the new session's scratch folder;
   - its pointer to `view.py` and `wf1.json` / `wf2.json` must be replaced by `transcript-extracts.md`, because those files
     are gone;
   - foam must be re-run too, since its detail is lost.

   The script starts all eight checkers at once through parallel(). The original brief asked for about 2 agents at a time
   on the 4-CPU container.
2. **Then write the report** from this file plus the verdicts, rank the picks, and push it as the brief said.
3. **The line numbers still hold** at dc94011 (see the top of this file). Re-check before editing if the code moves again.
4. **Fixes that need no further research.** These rest on code reading alone, and a new session could test them in the game
   directly:
   - the half-float decay at sim.js 2449 and 2466;
   - the absolute-time foam slide at painted.js 1148;
   - the two-phase ripple fixes.

   They are still unconfirmed: the sceptics for fine and ripples never finished.

---

## 10. What was not checked (honest list)

- **The second look did not happen** for 7 of 8 picks. The eighth (foam) survives as a verdict and one line. Every claim in
  sections 3 and 4 is a first reviewer's claim, untested by anyone else.
- **Nothing was measured on the phone.** Every cost is an estimate from rules of thumb.
- **Two numerical claims rest on toy models or arithmetic only:**
  - the netted-outflow figures (a 1D toy, not our 2D stage with lip clamp, Manning term and time power);
  - the half-float sticking points (arithmetic; Adreno rounding unknown).
- **Licences:** the session asked each sceptic to re-read the main repository's LICENSE, and that did not happen. Where a
  reviewer's licence text was cut at 330 characters in the session's own view, the rest is lost; section E of the extracts
  shows exactly where each ends. Third-party code bundled inside repositories (ImGui, DirectXTK12, minified libraries,
  geotiff.js and others) was generally not licence-checked.
- **Papers and talks** were mostly not opened, because of the blocked hosts in section 7. These were quoted from memory or
  search summaries:
  - Mei 2007, Dagenais 2018, Chentanez and Mueller 2010;
  - Kennedy 2000 (the reviewer said to read the original before tuning);
  - the Desertscapes paper's constants;
  - the God of War and Ghost of Tsushima talks;
  - Yuksel and Keyser 2009, GPU Gems caustics.

  The weatherbox reviewer read the Stormscapes paper. Weatherscapes was too large to fetch. Thunderscapes (arXiv 2412.00703)
  was not read.
- **Parts of repositories not read:**
  - Celeris' agent and automation folders;
  - fluxcell's tools/;
  - WindNinja beyond six files;
  - web-ocean-3d's two largest files;
  - Waterways' test_assets;
  - Unity project folders in several repositories;
  - minified builds never compared with their sources (web-ocean, skunami.js, terra, PavelDoGreat).
- **Account histories:** join dates were mostly not shown. Takeovers were judged from commit history only (Crest's
  maintainer change is unverified).
- **Patents:** none was searched except in passing (the caustics patents seen in search and not read; LEAN mapping
  unchecked; the Sony wind system unchecked).
- **The binding limit is inconsistent between sources:**
  - the caustics reviewer says painted.js declares 18 textures in group 1 (lines 227-247);
  - the grass reviewer says painted.js "is already at binding 15";
  - the session's own brief says the ground fragment stage is at its limit of 16.

  The salvage did not resolve which stage uses which; it matters for picks 1, 2 and 7.
- **Batch 6 search output.** It was on a transcript page the salvage read but did not keep, so the salvage could not show it
  here.

---

## 11. Files in this folder

- `REPORT.md`: this file.
- `transcript-extracts.md`: the session's tool output, verbatim, with times:
  - search listings;
  - the four web searches;
  - every reviewer's notes as the session printed them;
  - the licence and commit table;
  - the notes for the ground session.

  It is data written by tools and agents. Fields the session itself viewed cut short end where its view ended.
- `recovered-workflow-close-read.js`: the session's close-read workflow script, as it stood after its 01:56 edit that added
  the tornado group. Run 1 (01:53-02:37 UTC) covered the seven water groups; run 2 (02:38-03:25 UTC) the seven wind, weather
  and new-project groups. The salvage did not run it.
- `recovered-workflow-sceptics.js`: the session's sceptic workflow (03:29 UTC), with a header saying what happened to each
  checker and what a rerun must change. The salvage did not run it.
