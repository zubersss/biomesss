# clouds-puffs: what the stopped session had done (recovered from its transcript)

Session session_01R5Bri1W5KRiiHdJQJYCaUF, branch ccr-b27f577a-uc4k9k-clouds-puffs (never pushed, no commits), brief
tools/workflows/r5-prompts/clouds-puffs.txt. It ran from 03:20:59 to 03:39:49 UTC on 2026-12-04, about 19 minutes.
The usage limit stopped it one second after its second file write. Start commit: cef6326 (see base.txt).

The whole transcript was read: two pages of assistant events (03:20:59-03:29:42 and 03:29:46-03:39:49; nothing
older exists) and the user events (tool results) for the same span. The session's thinking is empty in the
transcript, so its reasons are known only from its three short progress lines and from the comments in the two files
it wrote.

In short: it read the brief and the code, fetched Cesium's cloud shaders through a web-fetch subagent, took baseline
pictures of the present clouds in the prairie, then wrote two new files: the puff shaders (src/gpu/wgsl/puffs.js)
and the CPU side with the GPU pass object (src/gpu/puffs.js). Nothing is wired in yet: the engine and main.js are
untouched, so the build and the game are unchanged.

## Job

As the session understood it (its own words, then what the files say):

- 03:29:39 (progress line): "I'm reading the cloud pass and its history and shadow, and a background fetch is
  pulling Cesium's cloud shader for the port. Next I'll check the brush layout, the URL flags and the test harness."
- 03:34:51: "Baseline pictures of the present clouds are in (4.5 min a run on the software GPU). Looking at them,
  then writing the puff shader and its pass."
- 03:37:59: "Shader written; now the CPU side (seeds, clusters, sorting, instances) and the hooks in the engine."

From the header of src/gpu/puffs.js: the puffs are "the second choice for the new clouds, built to stand alone and
to be cut down to the far sky of the first (a simulated volume near the player)". The URL switches them on: `?puffs`
draws them in place of the present clouds, `?puffs=far` draws them only beyond a distance (`?puffs=far:3000`, in
metres) under the present clouds. The present clouds stay the default. This matches the brief.

It read before it wrote: common.txt, cloud-shortlist-3.md, clouds-volume.txt, its brief, session-brief.md,
HANDOVER.md, BRIEF.md, src/gpu/engine.js (lines 1-830), src/gpu/wgsl/clouds.js (whole), src/gpu/wgsl/common.js,
cloudnoise.js, cloudground.js, main.js (CLOUDS, URL flags, where the engine is made, the `window.__game` hook), the
brush layout in powers.js, tools/phys.cjs, tools/tests/views-clouds.js, util.js, knobs.js, timer.js, and the
owner's picture tools/workflows/owner-434-desert-clouds.jpg. At 03:29 origin had no clouds-volume branch and no
storm branch, so there was no published seed format and no storm interface to follow. It kept its own seed array,
as the brief allows.

It did not run a design panel, a workflow or a review. It wrote no notes file.

## Design

Everything below comes from the code and comments in the two files. All figures are the session's.

Drawing
- A puff is an ellipsoid, R wide (seen from above) and H high, cut flat at its cloud's base. It is drawn as one
  instanced card that faces the eye (a triangle strip of 4 vertices). The pixel shader meets the ellipsoid in the
  space where it is a unit ball (Cesium's way), clips the hit to the base plane, and gives the flat underside the
  normal (0, -1, 0).
- It draws into the present quarter-size cloud picture: engine `_cloudPass`, the two rgba16float layers of
  `cloudMarch` (light = (C, T), and depth). Puffs go front to back with "under" blending: colour src=dst-alpha,
  dst=one; alpha src=zero, dst=one-minus-src-alpha. This works because `_cloudPass` already clears both layers to
  [0,0,0,1], which is T = 1, the march's own convention (`o.light = vec4f(r.C, r.T)`). In far mode the puffs drawn
  after the march therefore blend in under the present clouds.
- The card is placed in the march's sub-pixel scheme. The vertex position is scaled by `R.sub.zw / (2 R.size.zw)`.
  The fragment rebuilds the ray of the half-size pixel it stands for: `hp = floor(pos.xy) * 2 + R.sub.xy + 0.5`.
- Depth layer output: (t0 * 0.001 * a, tm * 0.001 * a, lightning share * a, a), where tm = t0 + min(len / 2, 60).
  This follows the march's depth layout (d0, dm, dyn), scaled by alpha.
- The rim alone is see-through. q = (the chord through the puff / the longest chord)^2. eat = 0.34 lumpy^2 + 0.16
  fine. a = smoothstep(eat, eat + 0.13 + 0.10 fine, q).
- Lumps: a 48^3 rgba8 3D texture made on the CPU at load (makeLumps), with mips down to 1. rgb is the offset to the
  nearest Worley point of a grid 4 cells a side (as a share of 1.1 cells; 0.5 = none). a is a finer Worley noise,
  0.65 from a grid of 8 and 0.35 from a grid of 16. It is read at (point on the unit ball) / 3.2 + a per-puff offset
  + a slow upward drift (time * 0.004). The mip comes from the march pixel's width over R * 3.2 / 48. The lumps bend
  the normal by off / |off| * lumpy * k.z, with k.z = 0.55.
- Sun light. The optical depth od is: the chord through the puff toward the sun * k.y (0.016 per m) * (1 to 2.2 with
  storm), minus log(the light the puffs above let through, a3.x) * (1 - 0.5 hgt). On top of that, a "whole cloud"
  term: the normal is mixed 35% with the direction from the cloud's middle (y stretched 1.6), and od gains
  (1 - smoothstep(-0.55, 0.35, facing)) * 1.6. Three orders of scattering as in the march:
  exp(-od) ph.x + 0.4 exp(-0.45 od) ph.y + 0.16 exp(-0.2025 od) ph.z + 0.26 exp(-0.025 od) (0.55 + 0.45 hgt).
  Phase = mix(HG(-0.15 k), HG(0.80 k), 0.55) at k = 1, 0.6 and 0.36. Gaps darken by 1 - 0.22 lumpy^2.
- Sky light: mix(ambLow, ambTop * 0.62, sqrt(hgt)) * (0.62 + 0.38 * how far the normal faces up) * (1 - 0.6 storm) *
  (1 - 0.15 lumpy). The total is * 0.95. Lightning adds (0.75, 0.80, 1.0) * a3.z. Air in front, worked out per
  vertex: airColor(-rd), amount = max(airAmt(c.y, d), 1 - exp(-(d / 50000)^1.5)).
- Kind 1, a shaft of rain: streaked noise; alpha = q * (0.35 + 0.65 nz.a) * 0.55, thinning toward the ground; colour
  amb * 0.75 + sun * 0.04. The shader has it, but the CPU makes no instance of kind 1 yet.
- Kind 2, the fog round the eye: a card over the whole picture, 4 m in front of the eye, grey from sun * 0.30 and
  the sky light. Its alpha is min(0.97, fog), where fog adds up 0.55 * a * (1 - ss(0.8, 1.45, e)) over the puffs
  whose ellipsoid distance e is under 1.45. The puffs themselves fade out by ss(1.0, 1.5, e), so the eye inside a
  puff sees fog, not a wall. The fog card writes a depth of 0.035 (35 m).
- Sword cuts: a second pipeline (PUFF_DRAW_CUTS) with up to two slabs in P.cut (plane n, d | middle x, z, reach,
  half width). The ray's span is clipped against each slab, and the cut face gets the slab's normal. PuffSky.cuts
  picks the pipeline. Nothing fills P.cut yet.
- Shadow (PUFF_SHADOW): drawn in the history (resolve) pass into attachment 2, the shadow map, which is cleared to 1.
  Blend is multiply (src * dst); the other two targets have writeMask 0. Each puff is a quad on the map's plane
  (height R.slab.x), stretched along the sun's line. That line is never flatter than 0.12 up, as cloudShadow in
  common.js has it. T = exp(-chord * k.y * 0.75 * amount). Beyond SHADOW_NEAR = 3500 m only the middle puff of a
  cloud casts a shadow, swollen (R * 1.42, H * 1.25).

Interfaces it fixed
- A puff instance is 16 floats (PUFF_FLOATS):
  - a0: the middle x, y, z (window m), R.
  - a1: H, the cloud's base height, how much shows (0..1), a number of its own.
  - a2: the cloud's middle x, y, z, then the kind (0 puff, 1 rain, 2 eye fog).
  - a3: the light from above (0..1), storm (0..1), lightning, 1 / the cloud's depth.
- A shadow instance is 8 floats (PUFF_SHADOW_FLOATS): x, y, z, R | H, base, amount, -.
- Pass uniforms PU are 32 floats (PUFF_UNIFORM_FLOATS): ambTop, ambLow, sunL, k, cut[4]. k = (0 [the header calls it
  the eye density; the shader does not use it], 0.016 sun density per m, 0.55 lump light, time).
- Bind group 1 of the puff pipelines: 0 = engine.cloudUBO (the clouds' RU struct), 1 = the puffs' PU, 2 = the lumps
  3D texture, 3 = a repeat sampler. Group 0 is engine.lFrame (the frame's).
- A seed is 8 floats (SEED_FLOATS): x, z (grid m: the world less the drift), base over the clouds' ground (m),
  radius (m), depth (m), strength 0..1.4, kind (0 heap .. 1 deck), tower 0..1. They are kept in PuffField.seeds,
  "the same row another source of seeds would fill".

Seeds and clusters (CPU)
- Figures:

  | Name | Value | What it is |
  |---|---|---|
  | PUFF_BASE | 180 m | over engine.groundMean; "the one figure that raises or lowers the whole layer" |
  | PUFF_MAX | 2048 | puffs drawn at most |
  | PUFF_SHADOW_MAX | 2048 | puffs in the shadow map at most |
  | CELL | 1100 m | a cell of the sky's grid |
  | K | 14 | puffs in a cloud at most |
  | RANGE | 20000 m | how far from the eye clouds stand |
  | GRID | 40 | cells a side kept round the eye |
  | CAND | 4096 | candidates gathered a frame |
  | LOD_D | [2600, 2100, 1650, 1300] m | the full-detail distance, by the governor's cloud quality |
  | SHADOW_NEAR | 3500 m | within this every puff casts its own shadow |

- The grid is laid in world coordinates less engine.cloudDrift, so it travels with the wind. Each cell has hashed
  ranks. The weather system over a cell comes from a slow noise: cloudier = 0.65 slow(9000 m) + 0.35 slow(3700 m);
  more towering = slow(14000 m). cover and kind are the present clouds' two figures from the frame uniforms, u[394]
  and u[395] (src/main.js CLOUDS and the day's weather).
- The seed formulas:
  - C = clamp(cover + 1.15 (reg - 0.5)); kd = clamp(kind + 0.8 (tow - 0.5)).
  - deck = ss(0.58, 0.88, C) * (1 - ss(0.55, 0.85, kd)); tower = ss(0.55, 1, kd).
  - strength = clamp((0.12 + C - rank) / 0.22 + grow, 0, 1.4).
  - radius = (230 + 330 r^2 + 150 C + 330 deck) * (0.5 + 0.5 min(s, 1)) * (1 + 0.25 max(s - 1, 0)).
  - depth = heap (1 + 1.6 tower r)(1 - deck) + (110 + 80 r) deck, times (1 + 0.5 max(s - 1, 0)), where
    heap = radius (0.62 + 0.45 r)(0.75 + 0.5 ss(0.3, 0.7, kd)).
  - base = PUFF_BASE - 70 (reg - 0.5) + 24 (r - 0.5) - 40 deck.
- A cluster has 14 puffs in the cloud's own units: a middle one, 4 shoulders, 4 crowns and a skirt of 5. They are
  ordered with the most important first (middle, shoulder, crown, shoulder, crown, shoulder, skirt, shoulder, crown,
  skirt, crown, skirt, skirt, skirt), so cutting the count drops skirts and crowns first. Puff size: R = r W grown,
  H = h D grown. H is capped at 1.15 R (2.6 R for the middle puff) and is at least R (0.30 - 0.12 deck).
- Puffs shading each other: the light at each puff's top is exp(-1.1 tau), where tau is the summed chord of the
  sun's line through the other puffs (aspect 0.85). It is worked out again when the sun moves (sun key in steps of
  1/40), for at most 24 clusters a frame.
- Fewer puffs far off: lodN = clamp(K (lodD / d)^1.25, 1, K). The last, partial puff shrinks (0.55 + 0.45 wk). Far
  off the middle puff swells (R * (1 + 0.42 (1 - tl)), H * (1 + 0.25 (1 - tl))). lodBias adapts: * 0.97 a frame
  while candidates are over 95% of PUFF_MAX, * 1.01 back toward 1 under 80%, floor 0.35.
- Culling: a sphere of radius 1.3 max(W, D) + 0.3 W against the 4 normalised side planes of viewProj. Range fade:
  1 - ss(0.82 RANGE, RANGE, dh). Far mode: show * ss(far, 1.25 far, d), far 3000 m by default.
- Sorting: a 16-bit key (distance * 1.6), radix sorted in two passes of 8 bits, nearest first.
- Overdraw and counts: stats = {clouds, cand, drawn, shadow, cover, inside, lodBias, fog}. cover is the sum over
  drawn puffs of their card's area / d^2 (each capped at 4), a proxy for the pixels shaded. Overdraw is capped only
  by PUFF_MAX, lodBias and the eye fog. There is no pixel cap yet.

## Built

src/gpu/wgsl/puffs.js (new, 269 lines). It imports FRAME and SKY from common.js, and CLOUD_RU and SHADOW_N from
clouds.js. All of these exist at cef6326. It does not edit clouds.js.
- Header: what a puff is; the Cesium credit with the Apache-2.0 notice, "Copyright 2011-2026 CesiumJS Contributors",
  calling the file a changed, hand-written port of the ideas; what is the session's own; the instance and uniform
  layouts.
- `PUFF_FLOATS = 16, PUFF_UNIFORM_FLOATS = 32, PUFF_SHADOW_FLOATS = 8`.
- `PUFF_COMMON`: the RU struct, the PU struct, and bindings 0/1 of group 1.
- `puffDraw(cuts)`, which makes `PUFF_DRAW` and `PUFF_DRAW_CUTS`.
  - Helpers: `hg4`, `sunPhase`, `lum3`.
  - `vs`: the card that faces the eye, padded for a near ball and by a pixel; the full-screen fog card for kind 2;
    the sub-pixel remap; air colour and phase per vertex; the lumps' mip.
  - `fs`: ray against the ellipsoid; base clip; sword slabs (cuts variant only); rim alpha from lumps; sun optical
    depth; scattering orders; sky light; lightning; rain kind; air; output of the two layers.
- `PUFF_SHADOW`: `sunLine()`; `vs` lays each puff's quad on the shadow map along the sun's line; `fs` gives the
  chord through the ellipsoid from the map plane, clipped at the base, and the transmittance multiplied into
  location 2.

src/gpu/puffs.js (new, 364 lines). It imports uniformBuffer, L, layout, bindGroup and renderPipeline from util.js,
and the shaders and sizes from wgsl/puffs.js.
- Exports: PUFF_BASE, PUFF_MAX, PUFF_SHADOW_MAX, CELL, K, RANGE, SEED_FLOATS.
- Helpers: `clamp`, `ss`, `mod`; `hash3(i, j, k)` (exported, integer hash to 0..1); `slow(x, z, size, salt)`
  (value noise for weather systems).
- `makeLumps(n = 48)` (exported): the 3D lump noise and its mips, as an array of {n, data}.
- `restCluster(i, j, out, o)`: a cell's 14 puffs at rest (PRS = 7 floats: x, y, z, r, h, light from above, own
  number).
- `clusterLight(rest, o, sun)`: the light at the top of each puff through the others.
- `class PuffField`, the part without the GPU:
  - constructor: arrays for slots, cell ranks, weather, rest, state (PST = 4: dx, dy, dz, scale), grow, lit, seeds,
    candidates, sort buffers, instances, shadows, planes, stats.
  - `reset()`, `_initCell(s, i, j)`, `_seed(s, cover, kind)`.
  - `update(env)`: cells round the eye, seeds, culling, LOD, shadows, eye fog, candidates, sort, instance list,
    lodBias.
  - `_sort(n)`, `_planes(m)`.
- `class PuffSky`, the GPU part (constructed with the engine):
  - `load(mode)`: '' / '0' / 'off' leaves it off; 'far' or 'far:<m>'; anything else means 'all'. It makes the
    lumps texture, sampler, UBO, instance and shadow buffers, the layout and bind group, and three pipelines. The
    draw targets are [f16 under, f16 under]; the shadow targets are [none, none, multiply].
  - `prepare(scene, u)`: fills env from scene.camera, u[380..381], engine.cloudDrift, u[394..395],
    engine.groundMean, cam.viewProj, sky.sunDir and engine.cloudQuality, then runs field.update. It then writes the
    PU uniforms: ambTop = u[44..46] * 0.75 + u[96..98] * 0.5; ambLow = (ambTop * 0.3 + lum * 0.7) * 0.42 +
    u[52..54] * 0.05; sunL = u[40..42] * u[43]; k = (0, 0.016, 0.55, engine.time). Last it uploads the instances
    and shadows.
  - `draw(pass, counts)`: "Into the clouds' pass (group 0, the frame's, is already set)".
  - `drawShadow(pass, counts)`: "Into the history's pass, with its viewport on the shadow map (cleared to 1)".
  - `reset()`, `destroy()`.

Not written: the hooks in src/gpu/engine.js and src/main.js, the reactions, the rain shafts from the CPU, tests,
notes and pictures of puffs.

## Measured

The session's own:
- Baseline of the present clouds. Build 456 (cef6326) was served on port 8081. It ran `node tools/phys.cjs
  tools/tests/views-clouds.js --port 8081 --url "?place=prairie&nogov&views=horizon,sunward" --out
  .../shots/base-prairie.png --w 1204 --h 540`. Result: {"horizon": {"s": 84}, "sunward": {"s": 84}} (s is seconds
  per view), "took 227.9 s" in the page, 4 m 25 s of wall time. It made base-prairie-horizon.png and
  base-prairie-sunward.png in its container's scratchpad. They are lost with the container.
- It looked at base-prairie-horizon.png and at the owner's picture owner-434-desert-clouds.jpg. It wrote nothing
  about what either showed.
- No pictures of puffs, no counts, no GPU timings: it stopped before the puffs were wired in.

Salvage check, not the session's (node, this container, with the recovered PuffField). Camera at (1500, 150, 1500)
looking along -z, fov 1.0 rad, aspect 1204/540, ground 0, kind 0.4, sun (0.4, 0.6, 0.69), quality 0. Each case ran
update() twice; the second time is listed.

| cover | clouds in range | drawn | shadow puffs | cover proxy | update time |
|---|---|---|---|---|---|
| 0.2 | 281 | 178 | 320 | 0.033 | 6.8 ms |
| 0.5 | 582 | 398 | 725 | 0.19 | 1.9 ms |
| 0.8 | 856 | 700 | 1103 | 1.15 | 3.0 ms |

The very first call took 40 ms (JIT and cluster light). makeLumps(48) gives 6 mips (48, 24, 12, 6, 3, 1). These
figures only show that the CPU side runs. They are not a measurement of the game.

## Messages

None. The session made no send_message call. The first picture the brief asks for was never sent. Its only texts
were the three progress lines quoted under "Job"; after them came four copies of the usage-limit message.

## Left to do

In the session's order, as far as the transcript allows. The order after step 1 comes from its brief and from the
promises in its file headers; the session itself wrote no list.

1. The next step, which it was on when it stopped: "the hooks in the engine" (its words at 03:37:59). It had just
   finished "the CPU side (seeds, clusters, sorting, instances)" (src/gpu/puffs.js). Not one line of the hooks was
   written. What the files' comments call for:
   - Make a PuffSky(engine) beside the present cloud pass. Call `load(mode)` with the URL flag; main.js reads URL
     flags and would have to pass `?puffs` / `?puffs=far[:m]` to the engine.
   - Call `prepare(scene, u)` once a frame after the engine's sky uniforms are written (u = the frame uniforms).
   - Call `draw(pass, counts)` in `_cloudPass`, where group 0 is already `bgFrames[prev]`.
   - Call `drawShadow(pass, counts)` in the resolve pass after its viewport is set to the SHADOW_N square.
   - Call `reset()` when the place changes.
   - Not settled in the transcript: in 'all' mode the march draw and the march shadow draw (pShadow / pShadowM)
     presumably must be skipped. In 'far' mode the puffs are drawn after them; the comments say "under the present
     clouds", and the blending makes that happen.
2. Reactions, promised in the header of puffs.js ("see 'Reactions' below"; the section was never written). The
   per-puff state (dx, dy, dz, scale) and the per-cloud `grow` are already added into positions, sizes and strength,
   but nothing changes them. Still to build: wind carries and tears; heat shrinks and burns off; water and rain grow;
   a lift raises; a crush presses down into fog; ice makes them fall out; a storm gathers puffs into a tower
   (engine.skyFx.storm, world.sky.rainCall); the black hole winds them in; time; the player pushing them aside; the
   Sword's cut (fill P.cut and set PuffSky.cuts); and engine._cloudEdits as a source and sink.
3. Storm clusters: tall and dark, with rain under them. The shader has storm (a3.y), lightning (a3.z) and the rain
   kind 1. The CPU always writes 0 for storm and lightning, `fogStorm` is always 0, and no rain instances are made.
4. Faults in the written code (recorded here, not fixed):
   - `this._inside++` in PuffField.update uses a field that is never set (it becomes NaN). `stats.inside` is never
     filled.
   - The header of wgsl/puffs.js points to NOTES.md, "Credits", which does not exist yet.
   - k.x (called "eye density" in the header) is written as 0 and not read.
   - The WGSL has never been compiled. No GPU or browser ran after the files were written.
5. Seeds from clouds-volume once it publishes notes/clouds-volume.md, "Seeds" (PuffField.seeds is the row to fill).
6. What the brief asks to show:
   - Pictures at 1204 x 540 beside the present clouds in the prairie, the desert and the snow: the start view,
     toward the sun, from 300 m up, under a storm, a power acting.
   - Counts (instances, pixels shaded, reads per pixel).
   - The cloud pass timed before and after.
   - Tests and a notes file with the Cesium credit.
   - The first picture sent to the coordinator.

## For other packages

- Cesium, from the session's web-fetch subagent at 03:29-03:30. It fetched CloudCollectionFS.glsl (10274 chars),
  CloudCollectionVS.glsl (1232 chars) and CloudNoiseFS.glsl (3030 chars) from raw.githubusercontent.com, main branch,
  HTTP 200, not reported cut. The three shader files carry no licence or copyright comment. LICENSE.md says
  "Copyright 2011-2026 CesiumJS Contributors", Apache 2.0. Its verbatim part was cut at char 39925 of 55677. The
  subagent noted that the fetch tool hands back a model-processed copy, so constants should be checked against the
  source. Apache 2.0 asks that the notices be kept and that changed files be marked. The verbatim shader text is in
  the transcript; it is not copied here. Read it from GitHub if needed.
- For clouds-volume: the puffs' far mode is built to sit under a volume. It draws into the same march target after
  the march, blending under it through T in alpha. It needs the volume to keep the march's (C, T) convention and the
  [0,0,0,1] clear.
- At 03:29 origin had no clouds-volume and no storm branch.

## Replay

- Faithful. The session changed exactly two repository files, both with Write (03:36:35 and 03:39:48), and both
  tool results say "File created successfully". The patch recreates them byte for byte:
  - src/gpu/wgsl/puffs.js: 15991 bytes, md5 ac3830490dfcaf096dc573fecafa0b4b.
  - src/gpu/puffs.js: 26504 bytes, md5 fa53a1add2c002660ebd2e1a0a11be76.

  The patch was checked by applying it to an export of cef6326 and comparing md5s. It also applies to the
  development tree (`git apply --check`).
- No Edit, MultiEdit or NotebookEdit calls, and no Bash command that changed tracked files. Commands not redone
  (they only installed, built, served, measured or copied into its own scratchpad): `npm ci`, `node
  tools/build.mjs`, serving dist on 8080 and a copy on 8081, the baseline picture run, `git fetch --unshallow`.
- Subagent: one web-fetch agent ("Fetch Cesium cloud shader"). It changed no files; its report is summarised under
  "For other packages".
- Files outside the repository that held findings: the two baseline pictures,
  /tmp/claude-0/s/794283463618/scratchpad/shots/base-prairie-{horizon,sunward}.png in its container. They cannot be
  recovered, and the transcript holds no description of them. Nothing else was written outside the repository.
- The salvage's node_modules link was left out of the patch.

## Checked

In the worktree (cef6326 + patch, node_modules linked):
- `DIST=... node tools/build.mjs`: "build 457 (cef6326+)  main.3SH6A2YQ.js 1132 kB  mapgen.worker.GB7HF6SI.js 215
  kB". The main bundle has the same hash as build 456, as expected: nothing imports the new files yet.
- The node tests, each exit 0 with no FAIL lines:
  - flight: all passed.
  - powers: all passed.
  - governor: PASS.
  - lod: all passed.
  - makerect: byte-identical for every field.
  - cloud-forms: all passed {"march":[44312,46018,3],"shadow":[18058,19566,2]}.
- The session added no test.
- `import('./src/gpu/puffs.js')` loads in node, and PuffField runs (see the salvage check under "Measured"). The WGSL
  was not compiled: there is no WGSL compiler here, and browsers are not to be started.

## Check

A second, sceptical check, 2026-12-04, in a fresh worktree at cef6326 (the commit in base.txt).

- Applies: yes. `git apply --index clouds-puffs.patch` applied cleanly and staged exactly two new files,
  src/gpu/puffs.js and src/gpu/wgsl/puffs.js. Their md5s after applying (fa53a1ad..., ac383049...) match the md5s
  of the content of the session's two Write calls, which I computed from the transcript again for this check.
- Builds: yes. With node_modules linked, `node tools/build.mjs` printed "build 457 (cef6326+)  main.3SH6A2YQ.js
  1132 kB  mapgen.worker.GB7HF6SI.js 215 kB".
- Tests: all pass. flight "all passed", powers "all passed", governor "PASS", lod "all passed", makerect
  "byte-identical for every field", cloud-forms "all passed {"march":[44312,46018,3],"shadow":[18058,19566,2]}".
  These only show that nothing existing broke. Nothing imports the new files, and the WGSL has still never been
  compiled.
- Transcript read: the newest page of 100 assistant events (03:29:46-03:39:49) and the page before it, which
  starts at the session's first event (03:20:59). Together they cover the whole session. The only calls that
  changed files are two Write calls: src/gpu/wgsl/puffs.js at 03:36:35 (15991 chars) and src/gpu/puffs.js at
  03:39:48 (26504 chars). There are no Edit calls. The session wrote no other repository file, so the patch is
  missing nothing. The last text before the limit errors was "Shader written; now the CPU side (seeds, clusters,
  sorting, instances) and the hooks in the engine." The hooks were never written.
- Confirmed in the patch, as the main things the session did near the end:
  1. PUFF_DRAW and PUFF_DRAW_CUTS (puffDraw(false/true)) in src/gpu/wgsl/puffs.js.
  2. PUFF_SHADOW in the same file.
  3. The CesiumJS credit with the Apache 2.0 line in that file's header.
  4. The class PuffField in src/gpu/puffs.js (seeds, clusters, the eye fog, reset()).
  5. The class PuffSky with load, prepare, drawShadow and reset in src/gpu/puffs.js.
  Also confirmed: `this._inside` appears only once, at the `this._inside++` in src/gpu/puffs.js line 241, and is
  never initialised. `fogStorm += 0` is a placeholder there. The Reactions section that line 14 refers to does not
  exist.
- Corrected: nothing. The patch already matches the transcript.
- Still missing: the same things listed above. These are the two baseline pictures, which are lost; the session's
  reasoning, since the transcript has empty thinking apart from short narration lines; the verbatim Cesium shader
  text from the subagent; and all the unfinished work (the engine.js/main.js hooks, Reactions, storm clusters and
  rain, the _inside fix, the NOTES Credits section, compiling the WGSL, pictures, timings, tests).
