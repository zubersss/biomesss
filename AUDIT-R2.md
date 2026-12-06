# Audit at the start of round 2 (4 auditor sessions, each finding checked by its auditor)

Four auditor cloud sessions looked at the development branch at 0db4492-64d56b6 with the round-1 packages still under review
(plants-folk, clouds-r1 and, for sim and integration, sim-tiles) merged in locally, each through one lens: `gpu` (picture pass cost),
`look` (pictures in the three worlds and the test place), `sim` (simulation, CPU, hitches, memory, governor) and `integration`
(how the nine round-1 packages fit, robustness). The brief: `tools/workflows/auditor-brief.md`. Pictures and scratch scripts cited are
in the auditors' own containers (paths given for reference; re-take them with the test named). The round-plan workflow's sceptics then
checked every finding against the code (their verdicts are in PLAN-R2.md).

# AUDIT gpu

AUDIT gpu of ccr-b27f577a-uc4k9k at 0db4492 (+ plants-folk 4d7fe0d + clouds-r1 40a2096 merged locally = bcc755a, build 225)

Overall picture. I counted what the picture pass does at the phone's floor size (1372x546, the size of level 6 on the 2746x1093 canvas), per draw family, with occlusion queries (pixels passing depth, overdraw included) and vertex counts (index count x instances), on the prairie (ground start, in the flowers, 300 m across, 300 m down, 1000 m) and the snow (ground, 300 m, 1000 m). I also counted texture reads per ground pixel by region with tools/tests/ground-gates.js. The script is passcount.js (in my scratch directory); the full report is in my scratch directory as audit-gpu.md.
- On the prairie ground, the drawn grass and flowers take 87-89 % of the pixels (overdraw included) and hide the ground, which shades only 14-15 % of the picture. The sky shades 39 %. The vertex work is large and mostly hidden: flowers and grass 0.77-0.85 M index-vertices, far groves 0.63 M (for 1.5 % of pixels), terrain 0.30 M (198 pieces, about 57k distinct vertices), trees 0.13 M.
- At 300 m the ground is 60 % of the picture (31 % of it beyond the window, at about 40 reads a pixel against 20 inside) and the sky 40 %. At 1000 m, 89 % of the ground pixels are beyond the window.
- In the snow from 300 m and 1000 m, the trees send 0.49 M index-vertices for 0-2 % of pixels.
- The clouds' march at the floor is 343x137 pixels x 15 steps (plus 7 box steps on every ray below the base and 2 high-layer reads). The history is 686x273.
- Since build 222, land-lod halved the ground pieces at the floor, and plants-folk cut the draws from 454 to 77 (ground) and 313 to 47 (300 m). So what is left is per-pixel work on the far land, vertex work hidden behind grass or too small to see, and the sky.

How I turned counts into phone ms. This container has no timer, so I used two yardsticks from the phone's own numbers:
- ALU: the ground-shader sceptic sized the ~1000-ALU grass-hash block on ~0.4 MP at 0.4-0.6 ms at full clock, which is about 1.2 ms per (1000 ALU x 1 MP).
- Fetches: 'pass: clouds' 1.30 ms at full clock covers about 47k pixels x roughly 60-100 fetches = 3-5 M fetches, which is at most ~0.3 ms per million fetches (an upper bound, because these are 3D reads with heavy ALU).
- Vertex work on Adreno is paid twice for anything the position depends on (binning, then render).
Every ms below is an estimate. The Costs run (measure) has parts that will confirm most of them: terrain, farLand, trees, groves, flowers, folkNear/Far, sky, clouds.

## gpu-1 [perf] Every read of the coarse world does four integer divisions (worldCell's mirror), on every far pixel and far vertex
- severity: medium; effort: S
- files: src/gpu/wgsl/painted.js:36-41 worldCell (used by worldAt, worldHeight, farWater, crownCanopy; LAND_WGSL is also used by folk's groundY)
- evidence: `var k = ((i % vec2i(p)) + vec2i(p)) % vec2i(p);` runs unconditionally, with p = 2 x textureDimensions (not a constant): that is 4 signed i32 modulos per texel load. Adreno has no integer divider, so each is a polyfill sequence of roughly 15-25 instructions, and Dawn adds its own i32 % guard. farlight.js:141-147 farLightCell already guards the mirror with `if (any(i < 0) || any(i >= n))` (ground-shader's merge-1 did this there), but worldCell was left unguarded.
  - Calls per far pixel: worldAt 4, worldShape 12 (while near3 > 0, out to about 4 km from a 300 m eye) and crownCanopy up to 4, so 16-20 worldCell calls = 64-80 modulos, about 1300-1600 instructions.
  - Calls per far vertex: 5 landAt x 4 + farWater 4 = 24 worldCell calls = 96 modulos, half of them again in binning.
  - Far pixels at the floor (ground-gates, 1716x683 viewport, render 1372x546):
    - prairie 300 m: 0.637 x 0.314 of the screen = 0.15 MP;
    - prairie 1000 m: 0.53 of the screen = 0.40 MP;
    - prairie ground: 1.5 % of the screen;
    - snow 300 m: 4.5 % of the screen.
- fix: `if (all(i >= vec2i(0)) && all(i < vec2i(n))) { return textureLoad(tWorld, i, 0); }` before the mirror. This is exact (the mirror is the identity inside the world) and has no look change. The branch is coherent (the world's rim is 10 km and more off).
- gain: about 0.15-0.3 ms at 300 m, 0.4-0.8 ms at 1000 m and ~0.02 on the ground (ALU yardstick), plus ~0.02-0.05 ms of far-vertex work. Confirm with the Costs 'farLand' part, before and after.
- phone cost / risk: none. Test by running ground-gates' &ab= A/B for bit-identity, as ground-shader did. No knob is needed (it saves work).

## gpu-2 [perf] The far land is still the dearest pixel in flight: 40-42 reads beyond the window against 20 inside. The bake (pic-2) is the next large cut, and the phone can take it
- severity: medium (high for flight); effort: L
- files: src/gpu/wgsl/painted.js fs (worldAt/worldShape/crownCanopy/farLightAt beyond the window; the window fields L,Vw,S,X,P,Sh,E at 450-470 are still sampled beyond it and then overwritten at 504), src/gpu/device.js, src/gpu/util.js
- evidence: ground-gates at the floor size gives reads per ground pixel, window / beyond:
  - prairie ground: 20.0 / 44.7 (beyond is 2 % of ground);
  - prairie 300 m: 20.3 / 40.3 (beyond is 31 %);
  - prairie 1000 m: 23.4 / 42.0 (beyond is 89 %);
  - snow 300 m: 27.2 / 46.7.
  Beyond, 16-20 of those reads are unmipped rgba32uint point loads (16 MB tWorld), plus 4 far-light storage loads.
  ground-shader deferred the bake only because this container grants 16 sampled textures. The ground-shader notes expect the S23 to report "device 24" (it offers 48); I could not check that from here.
- fix:
  - (a) Now, exact: skip the 7 window-field reads beyond the window (`if (!beyond)` around them, using the values line 504 sets anyway). This is pic-2's sceptic step 2, not done in round 1. Check X.w and the edge wind for the sand wisps, as the sceptic noted.
  - (b) The bake as planned (.z/.w and the far light in one mipped rgba8 array, binding 22 on the 17-texture path, today's path kept for ?tex16 and 16-texture devices). It cannot be tested here, so ship it behind a switch (?bake=1) that the owner's next Quick check turns on for one place. util.checkPipeline already refuses a pipeline over the device limit while loading, so the phone cannot silently draw nothing. Make it the default once the phone shows it.
- gain: (a) ~0.05-0.1 ms at 300 m (the reads hit cached edge texels). (b) 15-20 fewer reads on far pixels, about 2-3 M fetches at 300 m and 6-8 M at 1000 m: 0.3-0.7 ms at 300 m and ~1-2 ms at 1000 m.
- phone cost / risk: (b) about 20 MB of VRAM. It changes the look slightly where filtered materials replace point loads (do not filter the shore codes). The 17-texture path is phone-only until verified. Knob: none (a fixed per-pixel cost; only resolution reaches it).

## gpu-3 [perf] Trees seen from above: the CPU's chunk cull ignores height, so in the snow 0.49 M tree index-vertices are sent for 0-2 % of pixels from 300 m and 1000 m
- severity: medium (snow flight), low (prairie); effort: S
- files: src/gpu/plants.js:695-705 draw (the tree chunk test), plants.js vs 258-266
- evidence: the shader lets a tree go on the 3D distance from its base (`toCam = distance(vec3f(base.x, h, base.y), F.cam.xyz)`, pxSize < 2.5). The CPU's exact chunk cull (plants-folk) uses horizontal distance only, by design, so that trees on a hill above the ground under the eye are kept.
  - Measured 'plants' family:
    - snow 300 m: 495k index-verts, 2.1 % px;
    - snow 1000 m: 489k index-verts, 0 px;
    - prairie 300 m: 136k index-verts, 0 px;
    - prairie 1000 m: 101k index-verts, 0 px.
  - Each sent vertex still does fieldBilinear(tH) (4 loads), and since the position depends on it, it runs in binning too.
- fix: per tree chunk, keep the highest tree base, computed in _chunkSizes from map.solidAt at load and on a window move, plus a margin for piled snow and sand (as land-lod uses, +40 m). Then cull on `sqrt(max(0, dC - half*1.42)^2 + max(0, cam.y - top)^2) > letGoDist`. This is exact and conservative, and safe on hills (it uses the chunk's own top, not the ground under the eye).
- gain: snow 300-1000 m: ~0.1-0.3 ms (about 300k vertex invocations x 4 loads x 2 passes, by the fetch yardstick). Prairie flight: 0.03-0.1 ms. 0 on the ground.
- phone cost / risk: none to the look. Knob: plants (treeLetGo) already scales letGoDist.

## gpu-4 [perf] Far groves: 23k cards (627k index-vertices) are vertex-shaded every prairie frame for 1.4-2 % of the pixels
- severity: medium-low; effort: S
- files: src/gpu/plants.js:592-610 drawGroves, GROVES vs 475-510
- evidence: the 'groves' family shows 627,156 index-verts (27 per card, 13 distinct vertices: about 300k invocations) at the prairie ground, flowers, 300 m out and 1000 m views, with 1.4-2.0 % of pixels. The snow shows 292k with 0.9-2.5 %. Every vertex repeats the card's whole let-go test (hash, length, smoothsteps; inside the window also fieldBilinear(tH) + a tX read) before almost all cards return. The CPU cuts only by groveR (16 km) and the frustum, on 3 km chunks.
- fix: an exact CPU cap per chunk:
  - far = min(groveR, 1.5 x tallMax / (0.6 x misc.w)), so cards that the shader's px test gives up are not sent. At the floor, misc.w ≈ 0.0026 gives about 12.7 km instead of 16, about 37 % less area.
  - Skip chunks wholly inside the window and nearer than the trees' let-go distance (there letgo = 0).
  - Optionally, order the cards so that a card's let-go is read from a per-card value computed once (not 13 times).
  Measure with the Costs 'groves' part first.
- gain: 0.05-0.3 ms (vertex count down by perhaps a third to a half; the per-vertex cost of a card that is let go is small but paid twice).
- phone cost / risk: none (exact caps). Knob: far (groveReach), but its level 0 cuts nothing that the cap would not.

## gpu-5 [perf] Flowers and grass: 0.77-0.85 M index-vertices a frame where they grow; empty and other-kind instances run the whole mesh, and every live vertex does the full airBetween
- severity: medium (prairie legs: the flower leg had the 4.7 ms fixed cost in build 222); effort: M
- files: src/gpu/flowers.js draw 467-491, vs 183-305 (airBetween at 302)
- evidence:
  - 'flowers' family: start view 768,768 index-verts in 33 draws (86.9 % px, overdraw included); in the flowers 845,568 (88.6 %).
  - Meshes (index triangles per instance): small 60/15/4, giants 46-60/15-24/9-11, grass 27/7/4 near/mid/far, x 256 instances per tile.
  - An instance with scale <= 0, or whose cell holds another kind (giant tiles are drawn once per kind present), returns after reading its 64 B, but every mesh vertex of it still runs.
  - A live vertex runs airBetween: hazeOver (airTau + hazeThrough + airTint→skyBase, about 25 transcendentals), cloudShadow (1 read) and cloudsBetween (mat4 + 1-2 reads), although a whole clump spans under a metre.
  - plants-folk joined the draws (150 → 30), but the vertex work is unchanged.
- fix:
  - (a) Cheap, near-exact: evaluate the air once per instance at its foot (the same for all its vertices, at most a metre apart), not per vertex. The look change is under 1/255 inside 22 m.
  - (b) Larger: the 'flowers near' / 'giants near' / 'grass near' sim stages already visit every cell. Let them append live cells per kind to a compact instance list, plus drawIndexedIndirect args. Then draw only live instances of the right kind (WebGPU has indirect draws, no compile at run time).
  First read the Costs run's 'flowers' part: if it is still over ~1 ms, do (b).
- gain: (a) 0.1-0.4 ms on the prairie legs. (b) Depends on the empty share: if half of the instances are empty, about half of the flower vertex cost, possibly 0.5-1.5 ms of the build-222 fixed 4.7 ms (part of that may have been the 395 draws, already joined).
- phone cost / risk: (b) one indirect buffer per square; the sim stages gain an atomic append. Order within a band changes (front-to-back is lost within a tile, but it already is). Knob: plants (plantReach shrinks the squares).

## gpu-6 [perf] Terrain vertex shader: what is left after land-lod
- severity: low; effort: S
- files: src/gpu/wgsl/painted.js vs 288-312, landAt 191-203, farWater 89-92
- evidence:
  - Distinct terrain vertices at the floor: prairie ground 198 pieces (57k), 300 m 113 (33k), 1000 m 76 (22k); snow ground 229 (66k, of which 66 pieces lie beyond the window even on the ground), snow 300 m 143.
  - Reads per vertex: inside the window, 24 loads (5 x fieldBilinear(tH) + tD), of only 12 distinct texels on levels 0-2. Beyond the window, about 5 x (4 tWorld + 2-4 noise) + farWater's 4 tWorld = 34-44, plus 96 modulos (gpu-1).
  - farWater(xz) repeats the centre landAt's worldAt (merge-2's remainder: land-lod removed the tD half only).
  - Snow at 300 m and 1000 m: hc = 0. yRef is the highest land within 3 km + 60 m, so the land-lod 3D metric does nothing over the snow start. This is conservative by design; it is noted only because the snow is where flight pieces stay high (143 at 300 m).
- fix: a landAtW that returns (height, far water) from the centre worldAt (exact, 4 loads fewer per far vertex), plus land-lod's shared 4x4-texel helper for near pieces (8 of 24 loads, exact, measure on Adreno).
- gain: ~0.03-0.1 ms together.
- phone cost / risk: none. Knob: far (landDetail) and resolution (the range0 tie) own the piece count.

## gpu-7 [perf] skyBase: an exact rewrite (sky-10's better fix) pays in the sky pass (39-44 % of the prairie picture), on every ground pixel and on every flower vertex
- severity: low; effort: S
- files: src/gpu/wgsl/common.js:135-166 skyBase; terrain.js SKY_PASS
- evidence:
  - Sky pass pixels: prairie 39.3 % (ground), 40.0 % (300 m), 43.5 % (1000 m); snow 6-28 %.
  - Per sky pixel: 2 mat4, skyPicSmooth (4 reads), skyColor = skyBase (2 normalizes, 3 exp + 3 more in the low-sun branch, pow 3/12/70) + pow 900, and fogBanks.
  - skyBase runs again once per ground pixel (airTint, 1.0-1.5 after round 1's gates), once per live flower or plant vertex (about 0.5 M in the flowers) and once per march pixel.
  - Not done in round 1 (common.js is unchanged).
- fix: as the sceptic gave: one exp and powers by multiplication (e^5, e^6, e^7, e^9, e^14), s^3, s^12 and s^70 by squaring, and airTint's hue ratio on the CPU. About 14 → 4 transcendentals, with an identical look (verify with ground-gates' A/B, max 1/255).
- gain: 0.05-0.15 ms across the picture pass (more in the flowers, where it is per vertex).
- phone cost / risk: none. Knob: none needed.

## gpu-8 [perf] Clouds at the floor: what the knob can still give, and why the occluder (sky-1) gives nothing on the route
- severity: low; effort: S (knob level) / M (occluder)
- files: src/core/knobs.js clouds knob; src/gpu/engine.js CLOUD_STEPS [30, 22, 15]; clouds.js fs
- evidence:
  - The phone sat at clouds level 2 (15 steps) from 00:06 on (build 222 log), at 1.30 + 0.28 ms at full clock. clouds-r1 estimates 0.2-0.5 ms off that.
  - The march has a level-independent part: 7 box steps (one 3D tC read each) on every ray below the base, ground rays included, plus 2 high-layer reads.
  - sky-1's occluder only helps with opaque cloud between the eye and the land, which on the route never happens: the flight holds 300 m under the 860 m base. Its gain is about 0 on the route and on the ground.
- fix: add a clouds level 3 at about 10-11 steps (light steps 2), with taste checked in views-clouds and the history count from clouds-r1. Keep sky-1 deferred until the owner flies at 1000-1400 m in a Quick check.
- gain: about 0.2-0.3 ms when the governor takes it, at a small loss of look (the history averages 8 marches now).
- phone cost / risk: grain at cloud edges. Knob: clouds (new level, loss about 5).

## gpu-9 [perf] 'To screen' after the canvas fit: about 0.17 ms left at levels 5-6, with nothing more to take cheaply; sky-9's sharpen is affordable there
- severity: low; effort: S
- files: src/gpu/engine.js _fitCanvas, wgsl/post.js
- evidence: at levels 5-6 the canvas is the picture's size (0.75-0.94 MP), so post is 1:1: 0.67 ms x 0.75/3.0 ≈ 0.17 ms by pixel count. The only larger cut would be drawing the main pass straight into the swap chain (no post pass), which breaks HDR blending of particles, smoke and decals and the exposure. Not recommended.
- fix: none for cost. sky-9 (RCAS sharpen, amount keyed on renderW / this.cw) at 1:1 costs 4 more reads per pixel: about +0.03-0.06 ms at 0.75 MP, a cheap gain in look at the size the phone lives at.
- phone cost / risk: grass aliasing shows a little more (keep it mild).

## gpu-10 [quality of governance] Which knob owns each picture cost, and where none does
- ground pixels (window 20 reads, beyond 40-47): 14-15 % of the prairie ground view, 56-60 % in flight, 80 % in the snow. Knob: resolution only.
- far-land pixels: up to 89 % of the ground at 1000 m. No knob apart from resolution (the 'far' knob trims pieces, not pixels).
- terrain vertices: 22k-66k distinct. Knobs: resolution (range0 tie), far (landDetail).
- flowers and grass vertices: 0.77-0.85 M index. Knob: plants (plantReach).
- trees: 0.1-0.5 M index. Knob: plants (treeLetGo).
- groves: 0.29-0.63 M index. Knob: far (groveReach).
- folk near, far, fields and smoke: under 0.1 M; 1-3 % px. Knob: far (farFolk).
- sky pass: 39-44 % px on the prairie. Knob: resolution only.
- clouds march and history: 47k px x 15 steps; 187k px. Knobs: clouds (steps), resolution (sizes).
- cloud shadow map: 64 of 256 rows per frame. No knob.
- far light: only after moves or a sun change. No knob.
- to screen: 0.75 MP at levels 5-6. Knob: resolution (the fit).
- particles: up to 65k quads (dead ones return at once in the vertex shader). Knob: particles.
Gaps that matter: the far-land per-pixel cost has no knob below resolution. A 'far' step could lower the crown wash's and the far grass's detail beyond the window (e.g. skip worldShape: 12 of the 40 reads), which loses look only from the air. The clouds knob has no level below 15 steps (gpu-8).

## gpu-11 [perf] Near folk drawn from altitude
- severity: low; effort: S
- files: src/gpu/folk.js drawSolid
- evidence: 'folk.drawSolid' sends 93,735 index-verts in 3 draws at prairie 300 m for 0 px (37k at 1000 m, 58k in the snow for 0 px).
- fix: drop creatures and houses whose 3D distance makes them sub-pixel (the same 7·size/(d·misc.w) test as the trees) on the CPU when filling rows.
- gain: ~0.02-0.05 ms in flight. Knob: far (farFolk).

## Looked at and left out
- Particles: 262k vertices at full particles here, but the phone sits at a quarter (65k), and dead ones return at the first line. Owned by the particles knob.
- The march's box steps (7 per ray below the base): each is one tC read and an early-out cloudAt. Small next to the 15 cloud steps; skipping them would need a readback flag.
- Grass overdraw (87-89 % px of a ~60 % area, about 1.45 layers): the fragments only write a vertex colour. Cheap on a tiler; not worth re-sorting.
- merge-2 (tD twice): land-lod removed it beyond the window. The rest (farWater) is in gpu-6.
- sky-1 occluder: refuted for the route (gpu-8).

# AUDIT sim

AUDIT sim of ccr-b27f577a-uc4k9k at 0db4492 (+ plants-folk, clouds-r1, sim-tiles 95117ab merged locally: build 233, d7404c7)

Overall picture. After sim-tiles, nearly all of the simulation's every-cell work is in one stage: sand and snow (phone build 222: 5.14 ms a run at full clock, 1.40 ms a frame at level 2). After it come ground state (about 0.5 a frame once the marks rest), wind 0.25 and light 0.16 every frame, and flowers 0.16. With water at rest, the whole simulation should read about 3.0-3.2 ms a frame at full clock on the phone in dry weather (was 4.2).
- The next bit-exact cut is an EMPTY tile class in sand and snow: 25-29 % of prairie and desert tiles (census below). The wind-gated SLEEP of phone-sim-1 only pays on snow at the places' default winds.
- The biggest open hitch is no longer page work. It is the GPU side of the window move: about 230 MB of texture copies on one frame, never measured, worst in flight where a move comes every 5 s. The prepare frame (movePlants) is still one unsliced job, as large as the move frame itself.
- The governor does what its tests say (governor.test: all PASS). But now that its reference is light (0.16 ms), its min-ratchet of a 16-reading mean reads the clock 4-8 % low with ordinary timer noise, and 20 % low if the phone's timestamps come in 0.1 ms steps.
- Page work in the container is about 1.3 ms a frame (2.6-5 ms on the phone). Garbage is 214 kB a frame warm, mostly village life.

Phone figures used: tools/workflows/phone-222.txt and phone-findings.md (per-run costs). Container numbers are from node or SwiftShader Chrome; each estimate says how it was carried to the phone. The full report with tables is also in my scratch file AUDIT-sim.md.

## sim-1 [perf] Sand and snow: an EMPTY tile class (bit-exact), the next and largest exact cut in the simulation
- severity: high; effort: M
- files: src/gpu/wgsl/sim.js GRANULAR main/granCell (about 833-1131), REST block (485-508); src/gpu/sim.js writeUniforms (SIM_REST lanes, 735-752), Words/declare (236-240)
- evidence: sand and snow is now the only 1024² stage that works every cell of every run with no skip. Phone: 1.40 ms a frame at full clock, 5.14 a run (2.02 a frame as run).
  Census in this build: scratch gran-census.js via tools/phys.cjs, 16 steps after load, 8x8 tiles with a one-tile halo, 16384 tiles per place.
  | place | A in halo | M in halo | water in halo | EMPTY (L, A, M, water, fire all 0 in halo) | EMPTY and tile wind max x1.35 < 8 | material, wind x1.35 < 6 |
  | prairie | 1.6 % | 0 % | 3.2 % | 29.2 % | 25.0 % | 0.1 % |
  | desert | 30.5 % | 4.6 % | 0.5 % | 29.4 % | 4.2 % | 0.2 % |
  | snow | 1.2 % | 1.1 % | 2.9 % | 1.4 % | 1.4 % | 48 % |
  Tile wind max: mean 5.6 / 6.1 / 4.4 m/s, highest 7.3 / 7.4 / 5.8.
  Reading granCell, take a cell with L = A = M = 0, V = 0, S.w = 0 and its 4 neighbours empty. Every term is 0 except:
  - `torn = stripOf(canopy, u)`: crowns shed above u = 8 m/s, or with extra[3].x;
  - snowfall: s0.y <= 0.5 with K or wind.w > 0;
  - fog freezing out (more.w);
  - rewind (mix toward L0);
  - the portal's exit;
  - M's upwind sample under a power wind (streams, whirls).
  The foot kick, lift, ring, bloom and hole all scale what lies there, or the water depth, so they give 0 on an empty dry cell. The stores are then L = 0, A = 0, M = 0 and H = G + V.z, all equal to what is already stored once G is quiet (rest.z) and V is dry.
- fix: water depth's DRY machinery, applied to GRANULAR:
  1. New word bits. GRANULAR's own word gains bit 4 "something in L, A or M" and bit 8 "crowns here" (x0.y > 0), both written by the existing atomicOr. GROUND's word gains bit 2 "fire" (S.w > 0).
  2. Lane 0 judges EMPTY from the last run's words of the tile and its 4 neighbours, then broadcasts it with workgroupUniformLoad. The conditions:
     - no bit 4 on any of the five;
     - the water word dry on all five;
     - no fire;
     - not (crowns and tile wind max >= 8), read from the 2x2 wind texels;
     - not (cold and rain or snowfall), using the same K footprint test as water depth plus the ground word's warm bit;
     - none of the time, fog, portal, streams or whirls flags (a new U.rest lane);
     - rest.z set (the marks rest, so G and therefore H are unchanged).
  3. EMPTY tiles store zeros and H; from their 3rd run in a row they store nothing.
  4. wake() also resets the new streak. rest-ab gets the extra scenarios from phone-sim-1's sceptic list.
- gain: 25-29 % of 5.14 ms a run on prairie and desert, i.e. about 1.3-1.5 ms a run: 0.32-0.37 ms a frame at level 2 (0.65-0.75 at level 1). The phase-0 spike drops from about 5.9 to about 4.5 ms. Snow: about 0; a material SLEEP there (48 % of tiles in calm) would be a separate step with the full phone-sim-1 condition list. The estimate assumes a skipped tile costs about a tenth of a full one.
- phone cost / risk: bit-exact by construction; rest-ab is the gate. EMPTY tiles hold no material, so a missed source cannot freeze anything. The worst case is new leaves or snow arriving a run late. The barrier already exists.

## sim-2 [robustness] Governor clock: the min-ratchet over a 16-reading mean of a 0.16 ms stage reads the clock low
- severity: medium; effort: S
- files: src/core/governor.js _reading 201-202 (`if (refs.count >= 16 && lastRef < ref) ref = lastRef`), clock getter 145; src/main.js 233-235 (calibration = median of 12); engine.js 308 (clockSlot = light)
- evidence: `ref` only ever falls, to the lowest 16-reading mean seen. It therefore settles at the noise floor, and ref/lastRef reads low at a steady full clock. Light is about 10x shorter than water depth was, so the same timer jitter is about 10x larger relative to it.
  Simulation with the real Governor (scratch ratchet.mjs, 10 min at a true clock of 1):
  | reference and noise | mean clock read | lowest |
  | light 0.16, 5 % | 0.960 | 0.918 |
  | light 0.16, 10 % | 0.918 | 0.829 |
  | light 0.16, 3 % + 0.1 ms timestamp steps | 0.797 | 0.548 |
  | light 0.23 as run, 3 % + 0.1 ms steps | 0.909 | 0.762 |
  | old water depth 1.5, 5 % | 0.957 | 0.914 |
  A 64-reading window halves the bias (0.98 / 0.96) but does not help with 0.1 ms steps (0.87). With 0.1 ms steps the calibration median lands exactly on 0.2 or 0.1. phone-findings:489 saw no sign of 0.1 ms steps in build 222, so the 5-10 % rows are the realistic case.
- fix:
  (a) reference = sum of the every-frame, content-independent stages light + wind + gravity (about 0.44 ms). Or use wind + gravity alone (0.28 ms), which frees light to run at period 2: phone-sim-9's deferred half, worth 0.08 ms a frame.
  (b) lower ref from a long mean (64 accepted readings) rather than the 16 used for lastRef.
  (c) take the calibration as a mean, not a median.
  Add a noisy-reference case to governor.test.
- gain: the governor would stop holding about 0.5-1 ms (4-8 %) more work than its ceiling allows, so the phone runs cooler. No GPU cost.
- risk: wind has power loops; the hold rule already covers that, as it does for the time power. measure's clock figures change.

## sim-3 [perf, hitch] The GPU side of the window move: about 230 MB of texture copies on one frame, unmeasured
- severity: medium (high in flight); effort: S to measure, M to halve
- files: src/gpu/sim.js shift 454-500 (per field: `moved(enc1, cur, oth)`, then `enc2.copyTextureToTexture(oth, cur, dims)`; stills go through scratch and back); engine.js shift (paint)
- evidence: what one move (128 cells) copies:
  - 13 fields at 1024², 92 B a cell: a shifted copy of 84 MB plus a full copy back of 97 MB;
  - Sh, wind, grav, cover and C: about 10 MB;
  - the four stills (20 B a cell), through scratch and back: 39 MB;
  - plus 15.8 MB written (75 writeTexture).
  That is about 230 MB copied, or 460 MB of memory traffic on one frame. At an effective 30-60 GB/s that is about 8-15 ms of GPU work, on top of the frame's own 11-17 ms, so the move frame very likely misses its 33 ms. In flight at 77 m/s a move comes every 5 s. Only page work is timed today ("window moved (N ms)"; plan cpu-10).
- fix:
  1. Measure: empty timestamped compute passes before enc1 and after enc2 (a new 'move' timer slot), shown in the move event.
  2. Flip instead of copying back: one mirrored set of the per-cycle bind groups (sim stages and the draw groups indexed schedule*CYCLE+phase), selected by a `swapped` flag. This drops the 97 MB copy back.
  3. Skip cover and K, which every run rewrites in full.
  4. Optionally give the stills a second copy too (21 MB more GPU memory) to drop their copy back.
- gain: about 4-8 ms of GPU off every move frame (estimated from bytes); step 1 turns it into a phone number.
- risk: every place that indexes a per-cycle bind group must honour the flag. rest-ab's window-shift scenario and world-walk/world-keep are the gates.

## sim-4 [perf, hitch] The prepare frame of a move (movePlants + springs) is one unsliced job as big as the move frame
- severity: medium; effort: M
- files: src/world/stream.js prepare 231-238, movePlants 252-282; main.js followWindow
- evidence: move-harness.mjs --moves 12, quiet container:
  - move frame mean 3.6 ms (max 6.8);
  - prepare frame mean 2.9 (max 6.4);
  - frames ahead: median 2.1, 99 % 5.0, max 7.3 (budget AHEAD_MS = 2).
  On the phone (2-4x slower) the prepare frame is 6-25 ms per move. Timing every piece (scratch ahead-wrap.mjs) shows single makeRect pieces of Gr, Sh and B taking 7-24 ms once (median 0.1-0.5 ms: first use or GC). So the first moves of a session still carry 15-50 ms frames on the phone.
- fix: slice movePlants like stream.ahead: a cursor per kind and source, `until = now + AHEAD_MS`, the output array made once. The output is the same bit for bit, and followWindow's order stays as it is. Also warm one _rect piece of each field behind the loading screen.
- gain: removes a 6-25 ms page-work spike per move on the phone.
- risk: low; the move happens a few frames later.

## sim-5 [perf] A coarser simulation level for the floor (level 3: sand and snow and ground state every 8th frame)
- severity: medium; effort: M
- files: src/gpu/sim.js SCHEDULES 49-53, CYCLE 20 (8 -> 16), build; per-cycle bind groups in engine/plants/folk; knobs.js 'simulation'
- evidence: in build 222 every knob sat at its cheapest 91-93 % of the time, including simulation level 2. At period 8, sand and snow would cost 0.64 instead of 1.29 ms a frame, and ground state 0.26 instead of 0.53: 0.9 ms back for the governor at its floor. Water stays at period 2.
  Physics cost, read from the code:
  - slides are capped at rs = 0.2 a run, which period 4 already reaches, so piles and avalanches settle at half speed;
  - wind-carried sand and snow is capped at 0.45 cell a run: 10 m/s at period 4, 5 m/s at period 8;
  - heat diffusion is 0.012 per run, still stable;
  - fire's step doubles (the fire test is the check).
  Coarser, never frozen.
- fix: SCHEDULES[3] = { ...ALWAYS, 'sand and snow': [8,0], 'water flux': [2,1], 'water depth': [2,1], 'ground state': [8,4] }. CYCLE = 16, because period 8 repeats only every 16 steps; this doubles the per-cycle bind-group lists. The knob gets a 4th level with a large loss so it is the last step down. Test at ?sched=3: sand, snow, fire, desert-wind, powers.test, rest-ab.
- gain: about 0.9 ms a frame at the floor (0.6 with sim-1 in).
- risk: more bind groups. Slower slides and drifts, only while the phone is at its floor.

## sim-6 [perf] Far village rows rebuilt and uploaded every frame
- severity: low; effort: S-M
- files: src/gpu/folk.js prepare 938-945; src/game/folk.js _fillVillages
- evidence: scratch pagework.js (prairie start, 150 frames warm, 100 measured, writeBuffer/writeTexture wrapped):
  - 45.6 kB uploaded a frame. Of that, far houses 10.3 + village ground 12.2 + fences 2.4 + smoke 1.6 = 26.4 kB (58 %). No texture is written per frame.
  - Page work by part, container mean / p95 ms: engine prepare 0.45 / 0.7 (of it folk draw prepare 0.20, flowers.prepare 0.13), encode 0.27 / 0.4 (sim.step 0.11), submit 0.08, folk.update 0.21, folk.fill 0.17, governor 0.013.
  - That is about 1.3 ms here and 2.6-5 ms on the phone.
- fix: rebuild and upload the far rows only when a village's state changes, the camera moves or turns beyond a small threshold, or at most every 4th frame (cpu-8's cache, keyed on camera position and direction).
- gain: about 0.1-0.2 ms of page work a frame on the phone.
- risk: a far row may lag its village by up to 3 frames.

## sim-7 [perf] Garbage per frame, warm: 214 kB/frame, mostly village life and posing
- severity: low; effort: S (cheap ones) / M (folkpose, cpu-7)
- evidence: CDP sampling heap profiler (scratch alloc.cjs, 200 frames of warm-up, 60 measured): 213.6 kB/frame. Top sources:
  - flowers._square 15.1, folkpose pose 15.0, cover read-back callback 12.7, _creature 12.7;
  - subarray 12.1: from device.js:89 (the software presenter, container only) and game/folk.js:452 `_answer` (one view per creature, house and shot per frame);
  - _ask 8.6, _fillVillages 7.8, armIK 6.5, _think 6.1, folkpose rY/rZ/pelvisPt/nrm 18.8 together.
- fix: make `_answer` return an offset into sim.folkData (3 callers). Recheck _square's temporaries. The folkpose out-parameter rework stays deferred (cpu-7) until a phone trace shows GC pauses.
- gain: 30-40 kB/frame from the cheap ones, 50-60 more from folkpose. That means fewer minor GCs (0.5-2 ms each), not a steady ms.

## sim-8 [robustness, memory] A place change keeps the old place's CPU memory alive while the new one is built
- severity: low; effort: S
- files: src/main.js play 163-177 (loadMap runs before `engine.destroy()`, while `map`, `engine` and `folk` still point at the old place)
- evidence: these stay reachable during loadMap:
  - the old map: 50.6 MB of prairie window arrays (layers 16.8, soil 16.8, ...; scratch mapsize.mjs);
  - the old Sim's `kept` pieces: up to 53 MB;
  - folk and flowers' grown blocks.
  About 100 MB of old CPU memory overlaps the new place's build. The GPU side is fine.
- fix: `engine?.destroy(); engine = null; folk = null; map = null;` before loadMap.
- gain: about 100 MB lower peak on every place change; Android kills tabs under memory pressure.
- risk: anything that runs during loading must tolerate null (the error handler already does).

## Checked and left out
- Simulation knob trials measuring before the schedule switch: at most ~4 of 24 measured frames carry woken water. That is about 0.13 ms bias on a 1.8 ms saving.
- phone-sim-1's wind-gated SLEEP on prairie and desert: only 0.1-0.2 % of tiles qualify at the default winds (48 % on snow).
- Water flux resting during powers: exact, since fluxCell stores 0 for d0 <= 0 whatever the powers do.
- Wakes on a schedule change or a window move: +1.6 ms of water work on two frames. Negligible.
- Per-frame uniform uploads (about 3 kB): negligible.
- GPU memory overlap on a place change: none.
- The tile census's bit 8: matches the word layout.

Nothing was changed, pushed or published. Scratch scripts are in /tmp/claude-0/s/211100274885/scratchpad (alloc.cjs, gran-census.js, pagework.js, ratchet.mjs, ahead-wrap.mjs, mapsize.mjs).

# AUDIT look

AUDIT look of ccr-b27f577a-uc4k9k at 0db4492 (+ plants-folk 4d7fe0d + clouds-r1 40a2096 merged locally = build 299, c82ae8c)

Overall: from the ground and from 300 m the three worlds hold together well; the far-light stripes past the world's rim (merge-1/afar-4) are gone and the awake villages' houses no longer vanish from high up (near-3). Settled clouds (12 frames) look clean. What still shows most: in the snow world, the home valley is a ruler-straight, constant-width trough with square ends, which reads as a canal or a rectangle from 300-1000 m right after take-off. Around villages, fields are cut in two where their decals sink under the ground, chimney smoke stands as 40 m white pillars, grass grows over yards and paths, and houses cast no sun shadow. On snow the 2.7 m ripples still lie as a comb over whole walls from 300 m. All of these can be fixed at no cost on the phone, or with a knob. Most of the deferred quality list is still open (status table at the end). Every picture is at 1204x540 with ?nogov&clouds=2 (the phone's clouds level). Pictures are under /tmp/claude-0/s/672059671868/scratchpad/p/ in my container (written as p/... below; the full report is /tmp/claude-0/s/672059671868/scratchpad/look-report.md). Two caveats about the test rig: views-high and folk-scene take their picture only 2 frames after a jump, so the clouds in those shots are unsettled grain (that is the test, not the build; see look-7). And the rig draws at full sharpness, so it never shows the phone's 0.75 MP upscale.

## look-1 [quality] Snow world: the home valley is a straight, constant-width trough with square step ends (a "canal" seen on take-off)
- severity: high (first thing seen from the air in the snow world); effort: M
- files: src/world/places/snow-home.js floorAt(s) (lines 16-20) and the valley-floor width/wall code that uses nearValley(); VALLEY polyline
- evidence: p/snowhi/s-1000m-out.png and its crop p/snowhi/c-floor.png: below the player the valley floor is a pale rectangle with dead-straight parallel sides and a square corner where the lake step ends. p/snowhi/s-300m-down.png: the frozen floor at the lake reads as a light-blue rectangle with straight top and side edges. The map itself, p/ridge/home.png (from `node tools/mapview.mjs snow <out> home`), shows the cause: from the moraine to the mouth the floor is one flat band of constant width with straight edges, and straight bands run across it at the lake/moraine steps. floorAt depends only on s (the distance along the valley), and the floor's half-width is constant, so every level step ends on a straight line across the valley and the walls start on two parallel straight lines. afar-8 (villages-life) made the forest edge ragged, but the floor and the snow/rock line under it are still straight. Related, cause not settled: p/ridge/c-3.png (ridge view; top: all, middle: groves off, bottom: plants off) shows a rectangular block of painted pine canopy with a straight top edge and a straight left edge on the far valley wall. It stays with plants and groves off, so it is in the map's canopy data (snow.js pines, lines 336-351), not in plants-folk (it is the same in a build without plants-folk: p/ab/old-c.png vs p/ab/new-c.png).
- fix: in snow-home.js, give the floor a varying half-width, w(s) = w0*(1 + 0.35*n1(s/180)) with a slow 1D noise, and shift the step ends per side by an across-valley noise: s' = s + 40*n2(x/90, z/90) inside floorAt's smooth() calls, so each step ends on a ragged line instead of a cross-cut. Keep LAKE_LEVEL and the start's spot. Rebuild home-hash, run coarse-match, and take snow pictures at 300 and 1000 m before and after. For the canopy rectangle: dump the canopy with mapview (or the audit's scripts/canopy.mjs) around window (900-1300, 1100-1500), find which input of `pines` has the straight edge (bay's clamped neighbour reads at view edges, `fine ? fbm : 0`, or `far`/inside()), and fix that input.
- gain: the valley reads as a glacial trough, not a canal, from 300 m up, in the first view after take-off.
- phone cost / risk: 0 ms (map data, built at load). It changes the home map on purpose (hashes, possibly house, fuel or tree spots near the floor) and the plant count a little.

## look-2 [quality] Fields cut in two: field decals sink under the land on their 2x8 grid (near-2, still shows)
- severity: high (in every view of a village from 60-300 m); effort: M
- files: src/gpu/wgsl/folk.js FIELDS vs (grid and z nudge, about 1571-1591); src/game/folk.js path split (pieces up to 160 m)
- evidence: p/folk/f-above.png (folk-scene 'above', 90 m over the home village) and its crop p/folk/c-field.png: a wheat field is cut into two separate pieces by a strip of grass where a low ridge crosses it (the decal dips under the land), and both pieces have ragged, torn edges. The same crop shows the green crop field's rows as fine parallel lines about 3 px apart, which will crawl and shimmer as the camera moves.
- fix: the sceptic's version of near-2: a second FIELDS pipeline with an override grid of 6x24 for fields within about 400 m (far rows stay 2x8); cut near paths into pieces of 24 m or less on the CPU; keep the 1.005 nudge. For the shimmer, fade the crop-row stripe by its own footprint: multiply its contrast by 1 - smoothstep(0.3, 0.6, fwidth(rowPhase)).
- gain: whole fields that lie on the land, with no missing strips, and no crawling stripes.
- phone cost / risk: about 0.01-0.03 ms (a few thousand more field vertices, each with 3 fieldBilinear). Knob: the governor's 'far' level picks the near grid (2x8 at its lowest level).

## look-3 [quality] Chimney smoke stands as 40 m white pillars (near-7, still shows)
- severity: medium; effort: S
- files: src/gpu/wgsl/folk.js SMOKE vs (H = 42*size*..., about line 1757), alpha and colour in the fs
- evidence: p/folk/f-calm.png (calm village from 45 m: four white columns rise from roofs to the top of the screen, about 10 times the house height), p/vil/p-near.png and p/vil/p-home60.png (straight grey-white pillars over the houses). From 1400 m, p/edge/e.png shows each far village's plume as a white speck on the land.
- fix: the sceptic's version: H = mix(24, 42, smoothstep(300, 1500, dist)) * size, near alpha about 0.4 with a stronger fade toward the top, and the top colour pulled toward fog/sky. Keep the lean floor and the blue-grey base.
- gain: plumes that rise and thin out like wood smoke, not columns.
- phone cost / risk: negative (shorter, fainter near plumes shade fewer pixels with blending). Far plumes are unchanged.

## look-4 [quality] Snow ripples lie as a comb over whole walls from 300 m (afar-12, still shows)
- severity: medium (snow world from the air); effort: S
- files: src/gpu/wgsl/painted.js line 721 (the `t1 * 0.085 * aa1 * rippleSnow` term), aa1 at line 463
- evidence: p/snowhi/s-300m-down.png and its crop p/snowhi/c-ripple.png: regular parallel bands across the right valley wall, at 300 m up.
- fix: the sceptic's version: multiply only the snow term `t1 * 0.085 * aa1 * rippleSnow` by (1 - smoothstep(0.25, 0.7, px)). Leave sand and the 0.21 m terms alone.
- gain: no even stripes over snowfields seen from the air; the ripples stay underfoot.
- phone cost / risk: 0 ms (one smoothstep on a value already in scope).

## look-5 [quality] Grass and flowers grow through village yards and paths (near-1, still shows)
- severity: medium-high (from the ground, villages look unfinished); effort: M
- files: src/gpu/wgsl/sim.js GRASS_NEAR / FLOWERS_NEAR (unchanged since round 1); src/game/folk.js _fillVillages ground rows; src/gpu/folk.js
- evidence: p/vil/p-ground.png (villages-view 'ground', prairie): tall grass clumps stand on the pale path on the right and run right up to the houses. sim.js has no village mask (git diff 08a1da8..HEAD: not touched).
- fix: the sceptic's version: each frame, pass the nearest 16-32 ground rows within about 60 m (already in window coordinates and shifted by FolkDraw.shift) in a small uniform array to GRASS_NEAR/FLOWERS_NEAR. Test each clump against them analytically: kill it on yards and paths, and shorten it to crop height on fields.
- gain: yards, paths and crops show from the ground.
- phone cost / risk: about 0.01 ms of ALU (31k clumps x up to 32 rectangles). Knob: the rows test skips when the grass knob is at its lowest level, or N drops to 8.

## look-6 [quality] Houses and people cast no sun shadow (near-5, still shows)
- severity: medium; effort: S
- files: src/gpu/wgsl/folk.js SHADOWS vs (s0.z is unused), src/gpu/folk.js shadow rows
- evidence: p/vil/p-near.png and p/folk/f-above.png: the houses stand on the land with no cast shadow, though the land shows clear sun and shade, so they look pasted on.
- fix: the sceptic's version: put the caster's height in s0.z, and in the vs shear the grid by -sunDir.xz/max(sunDir.y, 0.25)*height (clamped to 3x height) toward the side away from the sun. Keep a small contact blob, and fade by smoothstep(0.05, 0.3, sunDir.y).
- gain: houses and people sit on the ground.
- phone cost / risk: 0 ms (same 54 vertices per shadow, a few more ALU; maybe a few more pixels for long shadows at low sun).

## look-7 [quality] Clouds at the phone's level: 4 px stair-step edges and sky-blue pinholes in settled clouds, heavy grain for the first frames after a jump
- severity: medium (clouds are in most views); effort: M
- files: src/gpu/wgsl/clouds.js CLOUD_RESOLVE (lines 512-570: neighbourhood clamp lo/hi, k), CLOUD_MARCH
- evidence: p/sky/pr-a300.png (views-sky a300, 12 frames, ?clouds=2) and its 4x crop p/sky/a300-crop.png: the left cloud's edge steps in 4 px blocks, and single sky-blue dots sit inside the white cloud. p/high/pr-1400m-out.png (2 frames after a jump): the cloud tops are covered in grain and the edges are blocky. Compare p/sky/pr-above.png (12 frames), which is clean. clouds-r1's notes say a fresh block is sharp after 4 frames. At 2 frames it is not, and a fast turn on the phone gives the same fresh-history case.
- fix: (a) For the pinholes, in the resolve: where the pixel's own march sample is far more transparent than all 4 neighbours (a.T > hi.T of the other three + 0.3), take the smooth read instead of the own sample (the 4 loads a00..a11 are already there). (b) For the blocky edges, bias the upscale weights by depth/transmittance similarity (joint bilateral over the same 4 loads) instead of plain bilinear. (c) Try a resolve weight of max(k, 0.5) for n < 2 so a fresh history converges in about 3 frames. Check with views-sky settle and the stormflick view.
- gain: smooth cloud edges and no holes at the phone's level; less 'dither' after jumps and fast turns.
- phone cost / risk: 0-0.02 ms (ALU on loads already made). Risk: ghosting if (c) is too strong. The clouds package owned this file in round 1.

## look-8 [quality] The picture is stretched to the screen with plain bilinear from 0.75 MP (sky-9, not done)
- severity: medium (the phone sits at its floor most of the time; this rig cannot show it); effort: S
- files: src/gpu/wgsl/post.js (21 lines, one textureSampleLevel), engine.js post uniforms
- evidence: post.js reads one bilinear sample (line 16). The phone draws at 0.75 MP of 3 MP 92 % of the time (Quick check, build 222), so every far edge (ridges, houses, trees, cloud edges) is a 2x bilinear blur. These pictures are at full size and do not show it. A ?res= step picture would.
- fix: the sceptic's version: an RCAS-style sharpen in post with textureLoad of the centre and 4 neighbours, amount = 0.2-0.25 * smoothstep(0.9, 0.5, renderW/cw), applied before exposure and tonemap, and limited by local contrast.
- gain: crisper far land, houses and cloud edges at the phone's real sharpness.
- phone cost / risk: about 0.1-0.2 ms at 3 MP output (4 more loads per screen pixel in a 0.67 ms pass), and 0 at full sharpness (amount 0, branch skipped). Knob: amount is set from the governor's resolution level, and a 'sharpen' knob can turn it off.

## look-9 [quality] Snow forest seen from 300 m reads as a flat, dark-green mat (the 'moss smear' lead)
- severity: medium (snow world from the air); effort: M
- files: src/gpu/wgsl/painted.js crown wash (around 880-900), plants.js grove frost (F.crown.w per place)
- evidence: p/skys/s-a300.png (views-sky a300 over the snow start, 12 frames) and p/snowhi/s-300m-out.png: the valley forest below the start is a uniform dark-green blotch with no snow on it and almost no light and shade, darker than any tree drawn close by. In p/snow/s-ridge.png the same forest across the valley is a grey stipple of tiny trees, then flat paint.
- fix: in the crown wash for snow places (F.crown frost > 0), add a frost/snow dusting on the sun-facing tops (mix toward the snow colour by frost * smoothstep over the crown's up-normal) and a hash speckle at crown scale that fades with px, so the mat breaks into lit tops and dark gaps. Per integ-4 (3), bake a per-card frost value from the coarse snow byte for groves.
- gain: snowy conifer forest from the air instead of moss.
- phone cost / risk: 0 ms (a few ALU in an existing branch). Check that the prairie and desert crowns are unchanged.

## look-10 [robustness of the test] views-snow 'mouth' is a stale standpoint: it stands the player in the home stream's bed
- severity: low; effort: S
- files: tools/tests/views-snow.js (mouth: [520, 2780, ...], written for the snow mountain's first version)
- evidence: p/snow/s-mouth.png: a dark sheet across the foreground with a pale cyan ring. p/mouth/m-top.png (my probe, 120 m over the spot) shows the ring is the power's aim mark on the ground, and the player stands in the stream: within 120 m there are 145 wet cells, at most 0.10 m deep (same at load). The dark sheet is the wet stream bed and gravel, about 15-20 m wide, which at eye level reads as a black lake. The view is 'broken' because it now lands in the stream, not because of a rendering fault.
- fix: move the standpoint 30-60 m onto the grassy bank, facing up valley (check it with mapview home). Optionally lighten the wet-gravel bed colour a little in snow.
- gain: the test shows the green valley mouth it was written for.
- phone cost / risk: none.

## Deferred quality items of PLAN-227, checked against this build
- merge-1 / afar-4 far light at the rim: FIXED. p/edge/e.png vs p/edge/n.png (far-edge, prairie 1400 m, clouds off): no radial stripes beyond the rim. The difference (p/edge/diff.png) is ordinary shading. A very faint straight line along the rim remains (p/edge/c-seam.png, 3x). Known limit: mirrored r channel (invisible in the haze).
- afar-6 signed far shadows: open (farlight.js PACK still stores lit; clear() writes 0x80ffffff).
- integ-5 re-march after move: open (farlight.js still restarts the full march on a window move).
- integ-3 far shadows on groves/houses: open (grove and village layouts have no farL).
- near-1 yards under grass: open, shows (look-5). near-2: open, shows (look-2). near-5: open, shows (look-6). near-7: open, shows (look-3).
- near-8 feet on slopes: open (wgsl/folk.js BEASTS unchanged; not pictured). near-9 fences: open (game/folk.js still pushes fences at d - R < 450).
- near-3 houses vanish high: FIXED (horizontal-distance cut at 1800 m).
- afar-8 snow forest edge: FIXED for the forest edge (villages-life); the floor under it is still straight (look-1).
- afar-9 far silhouettes: open (LAND_WGSL unchanged; shows only in motion). afar-12 ripple fade: open, shows (look-4).
- merge-3: open (painted.js:130 still smoothstep(0.02, 1.0, ...)). merge-4: open (plants.js:504 `var ground = inst.z;`). merge-5: open (painted.js:892 hard switch). merge-9: open (painted.js:772 `B.x *= 1.0 - wkM;`).
- integ-4 crown style per place: open (not pictured). integ-6: open (Plants.load returns before loadGroves when the window has no plants; drawGroves is still called from inside Plants.draw). integ-7: open (folk.js:1012/1019 non-indexed pass.draw).
- sky-1 occluder: open. sky-9 sharpen: open (look-8). sky-10 skyBase: open (still 6 exp + 4 pow).

## Checked and left out (one line each)
- Grey or white ovals beside villages (p/vil/p-near.png, p/folk/f-above.png): ponds and the creek seen at a grazing angle, reflecting a bright sky. The same ponds are blue from steeper angles (p/water/w-pond60.png). Not a defect.
- Cyan rings on the ground in every place: the power's aim mark.
- Forest rectangle on the snow ridge view: not from plants-folk (the same without it, and with plants off). Listed under look-1.
- Cloud grain in views-high/folk-scene shots: unsettled history after 2 frames (test timing). Settled views are clean apart from look-7.
- Grey test place (p/test/t2.png): sky, land, snow and sand draw correctly at 30 and 300 m.
- Grey screen inside cloud at 1000-1400 m over the prairie and the deck over the snow start: known, cloud height waits on the owner.

# AUDIT integration

AUDIT integration of ccr-b27f577a-uc4k9k at 64d56b6 (+ plants-folk, clouds-r1, sim-tiles merged locally = 86e74e4, build 234)

Overall: the nine packages fit together better than the merge history suggests. Every shared layout I checked matches between JS and WGSL: Frame 432 floats (u[83] grove reach in camUp.w and u[87] tree let-go in fine.w, read the same way by plants.js and painted.js), cloud RU 56 floats = the WGSL struct (224 B), Sim 324 floats with `rest` at 320. Inter-stage varyings peak at 11 locations (people), vertex inputs at 15 of 16 (people), terrain is still 16 of 16 sampled textures, cloud march 6. A real window move (east, menu reset, west) with all three pending packages merged gives 0 GPU errors: rest words wake (2 runs), far light restarts, plant chunk sizes are recomputed. place-change.js passes; rehearsal (prairie) ends "errors: none"; all unit tests pass; move-harness --check is byte-identical. A live-object harness that wraps createTexture/createBuffer/destroy shows FarLight.destroy and the Sim sweep (scratch, _moveRes, shiftUBO, words, census) free everything. What is still wrong: two cloud resources survive a place change; the new clock reference interacts badly with Chrome's 0.1 ms timestamp steps (simulated with the real Governor class); deferred merge-7/merge-2 leftovers are still in the tree; NOTES.md has several statements the merges made untrue. Clean-ups worth one small package: integ-1 remainder + harness, merge-7 + merge-2 remainder, NOTES fixes, the limit checker's missing checks.

## integration-1 [robustness] The two cloud histories and the four cloud-noise textures are never destroyed (the rest of integ-1 is fixed)
- severity: low-medium; effort: S
- files: src/gpu/engine.js:672-676 Engine.destroy (the loop only frees fields that are themselves a GPUTexture/GPUBuffer; this.cloudHist is an array, this.cloudNoise a plain object); cloudnoise.js:130-170
- evidence: harness /tmp/claude-0/s/080257514150/scratchpad/t/leak.js (wraps the device's createTexture/createBuffer/destroy, tags every object with the engine it was made by, then play prairie -> test -> prairie). After each change the only objects left from older engines are 'clouds a', 'clouds b', 'cloud shape', 'cloud detail', 'cloud weather' and 'cloud blue noise': 7.9 MB per change at 1204x540. Everything else (far light 24 MB, sim scratch 16 MB, shiftUBO, census/fuel, words, plants, flowers, folk) is destroyed. Phone size: canvas 2746x1093 gives histories 1099x438x3 layers x 8 B = 11.6 MB each, so 23.1 MB, plus 1.7 MB of noise: about 25 MB per place change, Quick check or benchmark start. GC frees them eventually, but V8 does not see GPU memory pressure. Note: the harness's own Map keeps references, so it cannot show whether they pile up; it only shows they are never destroyed.
- fix: in Engine.destroy add `for (const t of this.cloudHist || []) t.destroy(); for (const t of Object.values(this.cloudNoise || {})) t?.destroy?.();` (the sceptic's integ-1 fix). Optional: cache cloudNoise per device, since it does not depend on the place. Optional (integ-1 item 5): in device.js onError, map a GPUOutOfMemoryError to "The phone ran out of graphics memory. Reload the page."
- gain: about 25 MB lower peak GPU memory during the benchmark's own reload. No frame time.
- phone cost / risk: none; destroy already runs before `new Engine`.

## integration-2 [robustness] The new clock reference ('sim: light', 0.16-0.25 ms) plus Chrome's 0.1 ms timestamp steps makes the clock read 13-26 % low at full clock, so work is under-read
- severity: medium (if the phone's Chrome quantizes timestamps, which is its default without developer features; governor.js:161 already assumes it may); effort: S
- files: src/gpu/engine.js:308 (clockSlot = 'sim: light', sim-tiles); src/main.js:230-232 (calibration: median of the last 12 readings); src/core/governor.js:145, 200-202 (clock = ref/lastRef, lastRef = 16-reading mean, ref only ever follows lastRef down); bench.js:430 (the report's full-clock figures use the same reference)
- evidence: node harnesses /tmp/claude-0/s/080257514150/scratchpad/t/govq.mjs (the real Governor class) and quant2.mjs. Each reading is quantized to 0.1 ms at a random phase, and the GPU is at full clock throughout. Results:
  * light, true 0.23 ms, 0.1 ms steps: governor.clock mean 0.872, min 0.696; work (busy x clock) under-read by 13 %.
  * light, exact timestamps: 1.000.
  * water depth (old reference, 1.51 ms), 0.1 ms steps: 0.993.
  * Over true values 0.16 / 0.20 / 0.23 / 0.25 ms, the clock reads 0.74 / 1.00 / 0.87 / 0.83 at full clock.
  Two causes. The calibration median of 2-3 quanta is biased (true 0.23 gives a median of 0.2). Then the down-only ratchet follows the lowest of many noisy 16-reading means. On a 1.5 ms stage both errors were about 1 %; on a stage of 2-3 quanta they are 13-26 %. Effect: the governor thinks it has headroom it does not have (it under-reads work at the floor, where the phone lives), and the Quick check's 'at full clock' columns and the clock % read low.
- fix: calibrate with the mean of 32 or more readings (not the median of 12). Let `ref` follow down only from a long mean (a separate Window(256)), keeping the 16-mean for lastRef. Simulated: 0.95-0.97 at full clock over 0.16-0.25 ms (quant2.mjs, last line). Alternative: time light over two dispatches or sum it with gravity and wind when no power is on, to get above about 1 ms. Check the phone's raw light readings (are they multiples of 0.1?) before choosing.
- gain: governor work estimate about 10-20 % more accurate: fewer late frames from over-committing, and true full-clock columns in the report.
- phone cost / risk: none per frame. Touches governor.js (governor package) and main.js calibration.

## integration-3 [quality] merge-7 and merge-2 leftovers are still in the tree
- severity: low; effort: S
- files and evidence (all still present at 86e74e4):
  * painted.js:282/312: the `haze` varying is written as the constant (0,0,0,1) and applied in the fragment (4 interpolants for nothing).
  * painted.js:124: `struct Relief` is unused.
  * painted.js:46: worldHeight's .y is never read.
  * painted.js:299-300: tD is read twice inside the blend band, and farWater repeats worldAt's 4 tWorld loads. land-lod fixed only the wb >= 1 case (297).
  * game/folk.js:577: `_blendAct(c, dt0)` uses unscaled time, so blends run at full speed in slowed time.
  * game/folk.js:830-831: a comment line appears twice.
  * game/folk.js:343-344: st.damage is assigned twice.
  * gpu/folk.js: the row-layout doc still marks rows 15/23 '-'.
  * common.js:67: `worldx` reserves 16 frame floats (416-431) that nothing writes or reads.
- fix: as AUDIT-227 merge-7 (sceptic's split) and merge-2 (sceptic's better fix: one landAtW returning height and far water, tD under a real branch). Drop or document worldx.
- gain: about 0.01-0.04 ms of vertex work; clearer code for round 2; correct blend speed under the time power.
- risk: very low; pixel-identical except the _blendAct timing.

## integration-4 [quality/docs] NOTES.md statements the merges made untrue; sim-tiles notes unfinished
- severity: low; effort: S
- evidence:
  * NOTES.md:104 and :440 say the clock is read off `water depth`; it is now `sim: light` (engine.js:308).
  * NOTES.md:1026 and :1228-1229 say the terrain fragment reads 15 textures and talk of a free 'last slot'; it is 16 of 16. The device now asks for up to 24, and util.js sampledLimit allows only terrain a 17th, and only where it is granted.
  * NOTES.md:1373 says the cloud base sits "over its window's mean"; clouds-r1 made it fixed (prairie/desert) or 0.4 of a 12 km mean eased over 40 s (snow).
  * NOTES.md:1390 says the resolve weight is 0.28; it is now max(0.18, 1/(n+1)) with a per-pixel count.
  * NOTES.md:1388-1401: the march and history sizes are now capped at RES_STEPS[2].
  * notes/sim-tiles.md still contains RESULTS_PLACEHOLDER, COUNTS_PLACEHOLDER and PICS_PLACEHOLDER.
- fix: correct these lines when folding notes/*.md into NOTES.md; ask sim-tiles to fill its placeholders before merge.

## integration-5 [robustness] place-change.js claims "the old engine destroyed cleanly" but cannot see GPU objects
- severity: low; effort: S
- files: tools/tests/place-change.js:1-3 (it checks only that no problem screen shows and the governor's memory)
- evidence: it passes today (run here: ok true, 4 places) while integration-1's 25 MB stays undestroyed. Nothing in tools/tests counts live GPU objects across a place change or a window move.
- fix: add the wrapper from leak.js (wrap g.gpu.device.createTexture/createBuffer and destroy at test start; play reuses the device) and fail if any object of an earlier engine is still alive after a change. Add the same check across one window move: a move should create no textures (move-harness already shows 'textures made 0' on the mock).
- gain: integ-1 cannot come back silently; any new package's buffers are covered.

## integration-6 [robustness] The per-pipeline limit check misses vertex inputs and disagrees with the limits the device is given
- severity: low; effort: S
- files: src/gpu/util.js:37-66 (checkPipeline counts textures, samplers, storage, uniforms over all groups: integ-2's main point is done); device.js:28-35
- evidence:
  * People use vertex locations 0-14 (folk.js inst(3,12)), 15 of 16, and nothing checks vertex attributes or buffers. A 17th from the folk package would fail inside createRenderPipelineAsync with a raw message instead of the pipeline's name.
  * PHONE_LIMITS holds storage buffers at 8 and storage textures at 4, while the device asks for 10 and 8. The device limits are not the design budget, which is fine, but the comment block at util.js:34-37 no longer matches device.js.
- fix: in renderPipeline, count desc.buffers' attributes (16 or fewer), the buffer count (8 or fewer) and the highest shaderLocation (under 16), and throw "'people' needs 17 vertex inputs; the phone allows 16". Update the comment.

## integration-7 [robustness] The menu's Reset leaves a lightning storm over the place for up to 40 s
- severity: low; effort: S
- files: src/main.js:610 (reset: folk, sim, flowers, powers); engine.js _skyPowers (skyFx.storm decays at dt/40 once rainCall is 0)
- evidence: Reset says "The world is as it was." but never touches engine.skyFx. A storm built to 1 keeps its tower, its dark underside and its cloud shadow (u[400-403], RU slab) for 40 s afterwards. The sim's rain does stop (powers.reset clears rainCall), so the storm is visible and gives no rain.
- fix: an engine.resetSky() that zeroes skyFx.storm/whirl/push/lag and sets _shadowRef.ok = false and cloudPrev = null, called from the reset branch.

Checked and clean (one line each):
- Uniform layouts JS vs WGSL: Frame (432), RU (56), Sim (324, rest at 320) all match.
- No shader near the inter-stage limit (people 11 locations, 33 components).
- Terrain sampled textures 16 of 16, unchanged by the merges. Cloud march 6, shadow 7.
- Timer slot order is the same in every schedule's stage set.
- Every governor knob reaches its cost: landDetail (lod.setDetail), treeLetGo and groveReach (plants.glide; the CPU chunk cull matches the shader exactly), farFolk (FolkDraw._glide), cloudQuality (u[399]). The resolution knob still scales the cloud march (hwv).
- Window move with all merges: 0 GPU errors, wake=2, far light restarts, history kept, plant chunk sizes recomputed.
- Reset clears kept pieces and tile words.
- Worker failures retry; the stream's tile cache is bounded.
- Tests reference no removed properties.
- Rehearsal (check, prairie): errors none. Unit tests flight, powers, governor, lod, makerect and bench-costs all pass.

