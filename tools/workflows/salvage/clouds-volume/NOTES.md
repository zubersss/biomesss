# Salvage: clouds-volume (round 5), from the transcript of session_01R5Bri3mGS1UtNiZjhMPXCF

The session ran from 03:20:49 (its prompt) to 03:40:16 UTC on 2026-12-04, when the model's weekly limit stopped it
in the middle of a turn. Its later turns (03:46:27, 03:53:05: background tasks finishing) all failed with the same
limit. Its branch ccr-b27f577a-uc4k9k-clouds-volume holds nothing of its own (fdfcb2b). It had written two new files
into the repository and committed neither; both are in clouds-volume.patch (start commit: base.txt). Its thinking is
not in the transcript (blank), so what it decided but did not write into a file or a message is lost.

## Job

As the session understood it (its prompt, the brief tools/workflows/r5-prompts/clouds-volume.txt, and the task list
it made at 03:26:20-03:26:29): make the visible clouds a simulated body in a low, world-anchored cloud volume that
replaces the weather-noise march; seeds for the weather's own clouds (Dobashi); light swept in the compute pass so
the march takes no light steps; bases low (about 120-250 m over the ground) with one figure for the layer's height;
a far sky beyond the volume; every power reacting as physics in the volume; Reset restores the sky; then the old
clouds removed whole. Publish early how the seeds are stored (notes/clouds-volume.md, "Seeds") for the sister
package clouds-puffs, and tell the coordinator. Work: a design panel first, then five steps that each show
something, push and message the coordinator after each.

Its task list, verbatim (subject; description):
1. Design panel: three designs, two judges, write the chosen design; "Workflow wf_f683ce87-4d6. Synthesize the
   result into notes/clouds-volume.md (design + Seeds section) and tell the coordinator." (in progress)
2. Before pictures and timings of today's clouds; "Prairie, desert, snow at 1204x540 from the ground, 300 m, above;
   software-GPU timestamps of pass clouds / cloud history / sim clouds / rain and shadow per run." (in progress)
3. Step 1: march of a stand-in volume with baked light; "New volume texture(s), a bake of seeds + light, the new
   quarter-size march reading it, feeding the existing history. Pictures in three places, counted cost and timing
   vs before. Push, message coordinator."
4. Step 2: the volume's rules and seeds; "Compute stage(s): advection, lift, condensation, seeds (Dobashi), rain
   kernel, light sweep; K made for its readers; window moves; Reset. Publish Seeds in notes. Push, message
   coordinator."
5. Step 3: every power reacts in the volume; "Wind, heat, water, gravity, ice, storm, mist, time, black hole, bolt,
   flying player, sword line. Pictures per power. Push, message coordinator."
6. Step 4: the far sky; "Beyond the fine volume: coarse copy or lit puffs from the same seeds; no seam; cost. Push,
   message coordinator."
7. Step 5: remove the old clouds whole; "Weather-noise march, textures, uniforms, marks map, tests that only it
   used. Nothing dead left. Update tests."
8. Verify, review, notes and report; "Unit tests, move-harness, costs, three rehearsals, no-compile, place-change;
   adversarial review workflow of own diff; notes/clouds-volume.md; merge dev; push; report to coordinator."

## Design

Certain (written into files):
- The design panel's brief: a fact sheet, FACTS.md (copied whole under Replay), that sets out what exists today
  (the march, its passes and costs, the air box C and K and every reader of K, the uniform U and the powers' brush
  kinds, the window's 384 m moves, the cloud height figures, the weather, the storm today, the cloud marks, the
  phone's rules) and the eleven questions every design had to answer with figures.
- The panel: a workflow (script copied under Replay) of three designers, each with one angle ("one-body": the air
  box replaced by one simulated body, perhaps a fine and a coarse level; "phone-first": least cost and risk, for
  example a fine volume beside the air box; "look-first": what makes 48 x 48 x 20 m voxels read as full soft
  cumulus, the far sky above all), then two judges (the owner's eye; the phone and delivery) returning a ranking,
  scores, fatal flaws, grafts, a recommended spec and open questions. The three designs were written; only the
  first ~400 characters of each survive (under Replay). The judges never ran (the limit). Nothing was chosen.
- The seeds, src/gpu/cloudseeds.js (written 03:38:42, wired to nothing yet). The session said at 03:36:38: "Meanwhile
  I've worked out my own design to weigh against the panel's." Only what this file shows of that design survives:
  - One seed per cell of a 32 x 32 grid of 672 m cells over the world (SEED_PERIOD 21504 m, the world's width; it
    wraps), in a frame that drifts with the wind aloft (world place = (x + drift.x, z + drift.z) mod 21504). A
    seed's middle stays inside its own cell (so the 3 x 3 cells round a spot hold every seed that can reach it,
    r <= 672 m).
  - 8 floats a seed, row by row (seed (i, j) at (j * 32 + i) * 8): x, z (drifting frame, m), r (radius, m),
    h (thickness at its middle, m), s (how much stands, 0..1; over 1 heavy and raining, up to 2 under a storm),
    base (offset against the layer's base, m, negative lower), flat (0 heap .. 1 deck), lump (0..1, its own number).
    1024 seeds, a Float32Array of 8192.
  - Storms: up to 4, 8 floats each: x, z (WORLD metres, not drifting), radius (m), grown 0..1, 4 spare. A storm
    clouds the sky over (cover toward 0.95), pulls the seeds under it toward its middle, makes them wide (0.95 of a
    cell), tall (to 820 m) and heavy (s times 1 + storm), and lowers their base by up to 90 m.
  - Lives of 7 to 15 minutes (420 + 480 x hash s), each life at another spot of its cell and of another size; slow
    weather systems from a 4 x 4 value noise over the world that changes every 900 s (cloudiness and kind); cover =
    place cover + cloudiness x coverK + (system - 0.5) x 1.15; kind = place type + 0.45 x squall + (system - 0.5) x
    0.8; decks where cover is 0.58-0.88 and the kind is not towers; towers from kind 0.55-1 (420-800 m); heap radius
    0.30-0.64 of a cell, heap height from the place's thick figure.
  - 128 seeds worked out afresh a step (all 1024 in 8 steps); dirty0/dirty1 give the range changed, for uploading.
  - The powers' lasting marks live on the seeds: burn and gather 0..1 per seed (stamp(x, z, R, burn, gather, heal,
    dt): rates per second at the middle; gather fills burnt cloud first, burn takes gathered cloud first, heal takes
    marks away (time turned back)); marks fade with MARK_TAU 240 s plus a linear loss; a whole-map stamp marks every
    seed. reset() clears marks and storms and works every seed out again (the menu's Reset).
  - Deterministic: everything follows the sky's own clock, the wind's drift and the powers (step(dt, vx, vz, rate):
    rate is how fast time runs for the sky, for the Time power).
  - Its header names the GPU side it was meant for: "the cloud volume, wgsl/sim.js CLOUD_BODY" (not written).
  - Credit in its header: the idea of Dobashi's automaton "as lukaciko/CloudRenderer has it, MIT, (c) 2013 Luka
    Cindro ... the idea only, written anew". (The session did not record a licence check of its own in the
    transcript; the licence is as the shortlist states it.)
- A timing test, tools/tests/cloud-time.js (browser test for tools/phys.cjs): medians of the GPU timer's slots whose
  names match /cloud|rain and shadow|sim: sky|sim: air/ over 24 frames per view (ground, up, a300, down from 1000 m,
  inside at 520 m), plus the march's size and the step count (frameUBO.data[399]). Meant for before/after runs.

Not decided in anything that survives: the volume's size and channels, its relation to the air box, the light,
the march, the far sky, the cloud height figure.

## Built

- src/gpu/cloudseeds.js (new, 173 lines): exports SEED_GRID = 32, SEED_CELL = 672, SEED_PERIOD = 21504,
  SEED_FLOATS = 8, SEED_COUNT = 1024, STORM_MAX = 4, STORM_FLOATS = 8; seedHash(i, j, n, k) (an integer hash to
  0..1); class CloudSeeds with constructor(place) (place = main.js CLOUDS figures: cover, coverK, type, thick, base;
  fields data, storms, drift, clock, burn, gather, marked, _at, _next, dirty0, dirty1, env = { cloudiness, squall }),
  region(x, z, k) (the slow weather systems), one(q) (works seed q out), all(), step(dt, vx, vz, rate = 1),
  stamp(x, z, R, burn, gather, heal, dt), _mark(q, f, burn, gather, heal, dt), reset(). Nothing imports it yet.
- tools/tests/cloud-time.js (new, 35 lines): the timing test above. Never ran to the end in the session (see
  Measured).
Nothing else in the repository was changed. The session did not get to the volume, the march, notes/clouds-volume.md
or any shader.

## Measured

- Built at 03:21:24 (before the fast-forward to fdfcb2b, which changed only HANDOVER.md): "build 456 (cef6326)
  main.3SH6A2YQ.js 1132 kB  mapgen.worker.GB7HF6SI.js 215 kB". The before pictures were taken from that build.
- Before pictures, prairie (tools/tests/views-sky.js, ?place=prairie&nogov&views=ground,groundup,a300,above,
  1204 x 540): it returned { "base": 445.26019287109375, "thick": 1250, "cover": 0.5361794829368591, "kind":
  0.5799999833106995 }, "took 358.6 s", "[log] sampled textures per shader: adapter 16, device 16, used 16"; shots
  prairie-ground, prairie-groundup, prairie-a300, prairie-above, prairie-above-down. It opened prairie-ground and
  prairie-a300 (and the owner's picture owner-434-desert-clouds.jpg); those two are copied here from the transcript
  as before-prairie-ground.jpg and before-prairie-a300.jpg (JPEG, 1204 x 540). The other three were never opened and
  are lost. The session wrote nothing about what they showed. What they show (this salvage's reading, not the
  session's): from the ground, a flat grey overcast deck over the left half of the sky and white heaps on the right,
  one large boxy heap with a soft, slightly grainy rim; from 300 m, a wide dark grey deck overhead with a flat base
  and a hard vertical wall at its edge, heaps on the horizon.
- Desert before pictures (views ground, a300) and the prairie timing run (cloud-time.js, views ground, up, a300,
  down) were started at 03:34:10. The machine was loaded (load average 8.45 at 03:36:33, 8.67 at 03:38:52). Their
  results came after the stop (the waiter finished at 03:46:27) and are lost with the container. No timing of the
  software GPU was obtained. Snow was not started.
- Phone figures it read (tools/workflows/phone-426.txt, build 426, already in the repository): pass clouds 2.71 ms
  as run | 2.34 at full clock; pass cloud history 0.28 | 0.24; sim clouds 0.07 | 0.06 | 0.06 in 100 % of frames;
  sim rain and shadow 0.01 | 0.01 | 0.02 in 25 %; the governor tried the clouds knob (0 > 3) and put it back three
  times ("saved nothing, put back (-2.83 ms of work)", "(0.04 ms of work)", "(-3.10 ms of work)").
- Checked by this salvage only: the seeds module loads in node and runs (constructor, step, stamp; 1024 seeds).

## Messages

Sent: none. The session sent no message to the coordinator or to any session.

Received: the coordinator sent one message, queued for the session at 03:27:05 (verbatim):

> From the coordinator: cloud search 3 sent a second update with better sources and a refined design; it is
> appended to tools/workflows/cloud-shortlist-3.md on dev (0f01abf): git fetch origin ccr-b27f577a-uc4k9k &amp;&amp;
> git merge FETCH_HEAD, and read "Update 2" before your design panel settles. What changes for you: (1) the volume
> may reach from the ground up to about 950 m, so that mist, steam, smoke, fog and cloud are ONE body (the Mist
> power's fog and the fire's smoke could then live in it: tell me if you take that on, the wide-mist-time package is
> working on wide fog now and I would point it at your volume); (2) light in the volume as optical depth (not
> transmittance, so that it filters linearly), amortised by slices into a back texture swapped when complete, the
> from-above term as a prefix sum per column (pmndrs/clouds, MIT: code may be ported with credit, its bundled voxel
> pack never); the ground's shadow read from the same volume, no shadow march; (3) a body from a coarse volume: each
> cell stores the fraction of it that is cloud and the march concentrates the water into heaps covering that
> fraction, with an inset + smoothstep remap that rounds cells into pillows, and the lookup warped by wind-carried
> noise by half a cell (weather3d MIT, newb-x-mcbe MIT, the latter made for phones); (4) a made storm as a
> life-cycle function painted into the same volume (StormLab MIT): the Storm package
> (session_01R5Bri3KcaC2gQ9FY66FErk, branch ccr-b27f577a-uc4k9k-storm) owns the power; agree the data with it (it
> writes its interface in notes/storm.md); (5) the volume follows the player by whole-cell shifts with refill at the
> rim. Details are provisional until the search's sceptics have checked each source: it will send you the checks
> directly; verify a licence in the file itself before porting a line.

Whether the session read it is not certain: the transcript holds it only as a queued notification (priority
"next"), no user turn carries it, and nothing afterwards shows it was acted on (no fetch of 0f01abf, no reply, the
seeds module does not mention it). It was not answered; the question in (1) (whether the volume takes on the Mist
power's fog and the fire's smoke) is open. The design panel did not see Update 2 (its fact sheet was written at
03:25:35, before the message).

## Left to do

In its own order (the task list above), with where each stood at 03:40:16:
1. Design panel: the three designs were finished (phone-first 03:36:33, one-body 03:44:23, look-first 03:53:04),
   the two judges failed at once with the limit (03:53:04). The designs' full texts are lost (only previews
   below). To do: run the panel again (the script and FACTS.md below are ready; FACTS.md should first take in
   "Update 2" of tools/workflows/cloud-shortlist-3.md, now on dev at 0f01abf, and the coordinator's message), choose,
   write notes/clouds-volume.md with the design and a "Seeds" section, and tell the coordinator the seeds' format.
2. Before pictures and timings: prairie pictures done (two kept here); desert pictures, snow pictures and every
   timing run still to do (cloud-time.js is ready for the timing).
3. Step 1, the march of a stand-in volume with baked light. The next step it was on when it stopped, as far as the
   transcript shows: it had just written the seeds module (to be the stand-in's source) and its last command
   (03:40:15) listed every reader of the sky uniforms F.sky and of the cloud functions outside clouds.js, to keep the
   reading side unchanged: common.js lines 259, 270, 286-287 (skyPicSmooth, the picture lookup, the shadow lookup
   with CLOUD_DIP, CLOUD_STORM_DIP, CLOUD_HOLE_DIP); painted.js 504 (cloudSky with tK), 1112 and 1116 (F.sky[3].x -
   120 as a cloud base, F.sky[1] for a cloud uv); terrain.js 98 (cloudSky with tK), 143-144 (skyPicSmooth);
   folk.js 1382 and flowers.js 345 (cloudShadow); particles.js 102, streaks.js 53, flowers.js 351 (cloudsBetween);
   clouds.js 615-658 (CLOUD_SHADOW, CLOUD_SHADOW_MARKS). Whether it meant to start Step 1 before the panel
   reported is not certain.
4. Step 2, the volume's rules and seeds (wire CloudSeeds to the weather in main.js, upload the dirty range, the
   CLOUD_BODY stage, the rain kernel, the light sweep, K for its readers, window moves, Reset), publish the Seeds.
5. Step 3, every power in the volume. 6. Step 4, the far sky. 7. Step 5, remove the old clouds whole.
8. Verify, review, notes and report.

## For other packages

- clouds-puffs: the seed list it was to draw from is the provisional format in src/gpu/cloudseeds.js (in the patch;
  see Design): 32 x 32 seeds of 8 floats in a drifting, wrapping frame, plus up to 4 storms of 8 floats. It was
  never published in notes/clouds-volume.md nor sent to the coordinator, so clouds-puffs has not been told; treat it
  as a proposal.
- Storm: cloudseeds.js expects storms as a list of up to 4 (x, z in world metres, radius, grown 0..1, 4 spare);
  this was not agreed with the Storm package (notes/storm.md did not exist on origin when the session looked at
  03:22:50: the storm branch was not there yet).
- wide-mist-time: the coordinator's question whether the volume should hold the Mist power's fog and the fire's
  smoke (ground to about 950 m) was never answered.
- The coordinator: cloud-marks (fc532e8, 03:00:34) was not on dev when the session looked; the session read its
  notes/cloud-marks.md from the branch. Nothing else found or fixed for other packages.

## Replay

How faithful the patch is: the session's only changes to the repository's files were two new files, and both are
in the patch exactly as the transcript has them: src/gpu/cloudseeds.js is the Write tool's content byte for byte,
tools/tests/cloud-time.js is the body of the heredoc in its Bash command of 03:26:52 (`cat > tools/tests/cloud-time.js
<<'EOF'`). No Edit, MultiEdit or NotebookEdit was made; no replayed edit failed.

Not redone, and why:
- 03:23:02 `git merge -q --no-edit origin/ccr-b27f577a-uc4k9k`: a fast-forward from cef6326 to fdfcb2b; the worktree
  starts at fdfcb2b, which is the same.
- The same 03:26:52 command also started a server (`node tools/serve.mjs 8080 dist`) and a browser run; not run
  (rules). Only the file it wrote was made, by hand from the heredoc.
- `npm ci`, `node tools/build.mjs` (dist/), the browser runs, `git fetch --unshallow`, `git push`, `git branch -f -q
  r5-<package> FETCH_HEAD` for storm, cloud-marks, cloud-search-2, cloud-search-3, clouds-puffs, wide-mist-time,
  wide-water-ice, bloom (local branch names only; only cloud-marks existed on origin then), mkdir of scratch folders.
- The node_modules link this salvage made in the worktree to build is left out of the patch.

Subagent and workflow work missing: the design panel (workflow wf_f683ce87-4d6, task wji6auglv). Its three designs'
full texts were in the dead container (/tmp/claude-0/-home-user-biomesss/c7f41c47-.../tasks/wji6auglv.output and
the workflow's journal); only the previews in its completion notice survive (below). The judges never ran.

Files written outside the repository that held findings:
- /tmp/claude-0/s/871377732581/scratchpad/panel/FACTS.md, the panel's fact sheet: copied whole below.
- The panel's workflow script (the Workflow tool's script; saved in the dead container as
  workflows/scripts/cloud-volume-design-panel-wf_f683ce87-4d6.js): copied whole below.
- /tmp/claude-0/s/871377732581/scratchpad/before/: prairie pictures (two copied here, three lost), prairie.log (its
  numbers are under Measured), desert.png/desert.log and time-prairie.log (never read: lost).

### The panel's three designs: what survives (the completion notice's previews, verbatim)

design:one-body

~~~~text
## 1. The volume

One body of air in two nested levels with the same channels, rules and vertical grid.

- **L0 (near)**: 128 x 128 x 32 cells of 48 x 48 m (6144 m wide), centred on the eye, snapped to 192 m.
- **L1 (whole sky)**: 128 x 128 x 16 cells of 192 x 192 m: a 24 576 m torus that wraps (beyond 12 km the march sees its copy, deep in haze).
- **A, the state** (rgba16float, compute only; tod…
~~~~

design:phone-first

~~~~text
## 1. The volume

**Q, "the cloud body"**: one 3D texture, 128 x 128 x 32, `rgba8unorm`, two copies (4.2 MB), no mips.

- **Cells**: 48 m across, so 6144 m wide: exactly the air box's footprint. 32 layers over 1600 m, not uniform: `y - y0 = 1600*(0.35w + 0.65w^2)`, inverse `w = (-0.35 + sqrt(0.1225 + 2.6*(y-y0)/1600))/1.3`. Layers are 17.5 m at the floor, 28 m at the base, 45 m at a heap's top, 82…
~~~~

design:look-first

~~~~text
## 1. The volume

One vertical scale for everything: `y = Y0 + 215·(exp(w/0.4354) − 1)`, `w = log(1 + (y − Y0)/215)·0.4354` (0..1 over 1920 m). Near layers are 16 m at the floor, 26 m at +150 m, 33 m at +250, 58 m at +600, 150 m at the top: fine where fog and bases are, coarse where only towers reach.

- **A** (the air; replaces C): 128 × 128 × 32, 48 m cells, 6144 m (C's span, so skyUV and K are …
~~~~

### FACTS.md (the panel's fact sheet, written 03:25:35), verbatim

~~~~markdown
# Facts for the cloud-volume design panel (biomesss, round 5, package clouds-volume)

Repository: /home/user/biomesss (branch ccr-b27f577a-uc4k9k-clouds-volume). READ-ONLY for the panel: do not edit, build,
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
4. The seeds: what a seed is (fields), where they come from (the place's CLOUDS figures, cloudiness, squalls,
   weather systems across the 21.5 km world), how many, how they are stored and reach the GPU, how they move, are
   born and die, how deterministic (a benchmark sees the same weather every time), how the far sky and the puffs
   package read the same ones. How a cloud TYPE is expressed (fair heaps, decks, towers, valley fog).
5. The light: how sun light and sky light are swept in the compute pass (direction of the sun is fixed per place but
   tilted; cost in reads; convergence when only part of the volume updates a frame), what the two light channels
   mean, and the shading formula in the march (dark flat bases, lit tops, silver rims, no grain; storm darkness;
   lightning from inside).
6. The march: segments, step count and distribution, reads per step, how the rim detail is applied and where the
   "depth into the body" comes from (computed how, in which pass), early exit, how it stays cheaper than today
   (count reads per pixel for sky rays, horizon rays, rays from above), how it feeds the existing history/resolve,
   rain shafts, the eye inside a cloud, and grazing rays near the horizon (the slab is thin and wide).
7. The far sky beyond the fine volume (from the ground, anything under ~4-8 degrees of elevation is beyond 3 km):
   coarse second volume vs analytic lit puffs from the seeds vs both; consistency with the near volume (no visible
   seam at 3 km, a cloud that drifts in must become the simulated one); cost.
8. The shadow on the ground and the light under the clouds (today: shadow map in history layer 2 + K.y).
9. Every power's reaction as physics in the volume (list each power from the brief and the rule that produces
   it), which act on cells, which on seeds (lasting), and what Reset does. The cheapest robust way for the storm.
10. Cost on the phone: cells/frame, texture reads per cell, march reads per pixel, passes added/removed, memory;
    governor knobs; risks for the phone's shader compiler; what to measure first.
11. Build order in steps that each show something (step 1 must be: the march of a stand-in volume with baked light).
~~~~

### The panel's workflow script (launched 03:26:13), verbatim

~~~~js
export const meta = {
  name: 'cloud-volume-design-panel',
  description: 'Three independent designs of the simulated cloud volume (rules, light, march, far sky), then two judges',
  phases: [
    { title: 'Design', detail: 'three designers, one angle each, read-only' },
    { title: 'Judge', detail: 'look/owner judge and phone-cost/risk judge compare the three' },
  ],
}
const FACTS = '/tmp/claude-0/s/871377732581/scratchpad/panel/FACTS.md'
const COMMON = `You are one member of a design panel for the new clouds of a WebGPU game that runs on one phone.
First read ${FACTS} whole (the facts, the brief, and the eleven questions a design must answer). Then read the code it
points to as far as your design depends on it (at least: src/gpu/wgsl/clouds.js, the CLOUD_COMMON/CLOUDS/SKY2D part of
src/gpu/wgsl/sim.js (search for "export const CLOUD_COMMON"), SIM_COMMON at the top of that file, the cloud passes in
src/gpu/engine.js (search "clouds: marched"), src/gpu/sim.js load()/shift(), tools/workflows/cloud-shortlist-3.md,
tools/workflows/r5-prompts/clouds-volume.txt). You are READ-ONLY: do not edit files, do not build, do not start
servers or browsers, do not use the network. Work alone; do not spawn agents.
Write ONE complete design that answers all eleven questions with concrete figures (dimensions, formats, channel
encodings, constants, cells per frame, reads per cell, steps and reads per pixel, update latency in frames), the
rules as short WGSL-like pseudocode where it matters (the update's order of operations, the light sweep, the march
step and its shading), and an honest list of the design's weak points. Count costs against today's figures in the
facts file. Prefer the simplest thing that gives the owner what they asked for: low clouds with a real body
("actual density"), soft full shapes with dark flat bases and lit tops, that visibly react to the world and to every
power. Keep the whole answer under about 2200 words; no preamble; markdown with the eleven numbered headings.`
const ANGLES = [
  { key: 'one-body', prompt: `Your angle: ONE BODY. The air box is replaced: one simulated, world-anchored body of air in which
vapour, cloud water, smoke and light all live (a fine level round the player and, if you find it right, a coarse level
for the rest of the sky), so that everything the player sees in the sky is the simulation and nothing is painted.
Push this idea as far as it stays affordable on the phone, and say exactly where it stops being affordable.` },
  { key: 'phone-first', prompt: `Your angle: PHONE FIRST. Lowest cost and lowest risk on the Adreno 740 and its shader compiler,
shortest path to something the owner can see, least disturbance to the simulation stages that already work (the air
box, K and their readers). Decide what is the least machinery that still makes the visible clouds a simulated body that
reacts to every power (for example a fine cloud volume beside the air box that exchanges with it, analytic far clouds
from the same seeds), and where a cheaper trick is as good as a simulated one. Give the cost of every piece.` },
  { key: 'look-first', prompt: `Your angle: LOOK FIRST. What makes a 48 x 48 x 20 m (or whatever you choose) voxel body read as full,
soft, heaped cumulus with dark flat bases, lit tops and clean rims on a phone at quarter-size march: how seeds shape
clouds (ellipsoids, smooth-min clusters, growth), how the "depth into the body" is obtained and used so the inside is
solid and only the rim is carved by noise, the light model and its channels, decks and towers and valley fog, the
storm's dark tower, the look from the ground, from 300 m and from above, and above all the horizon and far sky seen
from the ground (most of the sky a walker sees is beyond 3 km). Then make it affordable; say what each look feature costs.` },
]
phase('Design')
const designs = (await parallel(ANGLES.map(a => () =>
  agent(COMMON + '\n\n' + a.prompt, { label: 'design:' + a.key, phase: 'Design' }).then(text => ({ key: a.key, text }))
))).filter(d => d && d.text)
log(designs.length + ' designs written')
const VERDICT = {
  type: 'object',
  properties: {
    ranking: { type: 'array', items: { type: 'string' }, description: 'design keys, best first' },
    scores: { type: 'array', items: { type: 'object', properties: { key: { type: 'string' }, look: { type: 'number' }, reactions: { type: 'number' }, phoneCost: { type: 'number' }, risk: { type: 'number' }, comment: { type: 'string' } }, required: ['key', 'look', 'reactions', 'phoneCost', 'risk', 'comment'] } },
    fatalFlaws: { type: 'array', items: { type: 'object', properties: { key: { type: 'string' }, flaw: { type: 'string' }, fix: { type: 'string' } }, required: ['key', 'flaw', 'fix'] } },
    graft: { type: 'array', items: { type: 'string' }, description: 'the best ideas from the runners-up to graft onto the winner, each concrete' },
    recommended: { type: 'string', description: 'the design you would build, as a short spec: volume(s), channels, relation to the air box, update, seeds, light, march, far sky, shadow, powers, knobs, build order; with the figures' },
    openQuestions: { type: 'array', items: { type: 'string' }, description: 'what must be measured or tried in pictures before committing' },
  },
  required: ['ranking', 'scores', 'fatalFlaws', 'graft', 'recommended', 'openQuestions'],
}
const all = designs.map(d => `===== DESIGN "${d.key}" =====\n${d.text}`).join('\n\n')
const JUDGES = [
  { key: 'look-and-owner', prompt: `You judge for the OWNER'S EYE: will the result look like low, full, soft clouds with a real body, dark flat
bases and lit tops, seen from the ground (including the horizon), from 300 m and from above, with no grain and no
flat lenses; will every power visibly and believably change them within about a second; will the far sky and the
near sky be one sky. Be hard on hand-waving: where a design says "looks like X" check that its numbers (cell size,
steps, channels, light sweep) can actually produce X, and say what would look wrong (blocky 48 m cells, stair-stepped
20 m layers, smeared advection, popping at the fine/coarse seam, clouds sliding with the window, bands).` },
  { key: 'phone-and-risk', prompt: `You judge for the PHONE and for DELIVERY: recount each design's cost yourself (cells per frame x reads per
cell for the update; steps x reads per pixel for the march at 344 x 137; passes, memory, uploads) against today's
(march 2.34 ms, history 0.24, air box 0.06 ms a frame at 55k cells with ~10 reads each); find anything that breaks a
phone rule (16 textures, no compile/upload in play, shader shape, garbage per frame, tile-GPU passes), anything
numerically unsound (8-bit precision under small rates, semi-Lagrangian diffusion in thin layers, light sweep that
never converges under partial updates, window moves), and anything that breaks the readers of K or the other
simulation stages. Judge also how safely it can be built in steps that each show something, by one engineer.` },
]
phase('Judge')
const verdicts = (await parallel(JUDGES.map(j => () =>
  agent(`You are a judge on a design panel for the new clouds of a WebGPU game that runs on one phone. First read ${FACTS}
whole, and read the code it points to as far as you need to check claims (READ-ONLY: no edits, no build, no browsers,
no network, no spawned agents). Then judge the three designs below.\n\n${j.prompt}\n\nScore each design 0-10 on look,
reactions, phoneCost (10 = cheapest) and risk (10 = safest). Then give the design YOU would build: the best one with
the best ideas of the others grafted on and its flaws fixed, as a concrete short spec with figures.\n\n${all}`,
    { label: 'judge:' + j.key, phase: 'Judge', schema: VERDICT }).then(v => ({ judge: j.key, ...v }))
))).filter(Boolean)
return { designs, verdicts }
~~~~

## Checked

In the worktree at fdfcb2b with the patch applied (node_modules linked from the repository):
- `DIST=/tmp/claude-0/s/755881504675/scratchpad/salv/clouds-volume-dist node tools/build.mjs`: "build 458 (fdfcb2b+)
  main.3SH6A2YQ.js 1132 kB  mapgen.worker.GB7HF6SI.js 215 kB" (the same bundle hash as the session's build 456:
  nothing imports the two new files).
- node tests, each exit 0 with no FAIL line: flight ("all passed"), powers ("all passed"), governor (every case
  PASS, last "knob table ... clouds [30,22,15,10]"), lod ("all passed"), makerect ("byte-identical for every
  field", 756 cases), cloud-forms ("all passed {"march":[44312,46018,3],"shadow":[18058,19566,2]}").
- The session added no node test. tools/tests/cloud-time.js is a browser test (tools/phys.cjs) and was not run
  (no browsers here).
- Extra: `import('./src/gpu/cloudseeds.js')`, new CloudSeeds({cover:0.3, coverK:0.8, type:0.5, thick:1250}),
  step(1/30, 5, 2), stamp(1000, 1000, 500, 1, 0, 0, 1): no error, SEED_COUNT 1024, 2 seeds marked.
- `git apply --check` of clouds-volume.patch on fdfcb2b: clean.

## Check

A second, sceptical check, done on 2026-12-04 by a separate agent.

- Applies: yes. In a fresh detached worktree at fdfcb2bc2f0b, `git apply --index clouds-volume.patch` ran with no
  error or warning. It staged exactly two new files: `src/gpu/cloudseeds.js` and `tools/tests/cloud-time.js`.
- Builds: yes. With node_modules linked, `DIST=.../clouds-volume-check-dist node tools/build.mjs` printed "build 458
  (fdfcb2b+)  main.3SH6A2YQ.js 1132 kB  mapgen.worker.GB7HF6SI.js 215 kB". That is the same bundle hash as above,
  which is expected because nothing imports the new files.
- Tests: all six passed. flight, powers, governor, lod, makerect and cloud-forms each exited 0, and no output line
  had FAIL. Last lines: "all passed"; "all passed"; "PASS {"name":"knob table",... "clouds":[30,22,15,10]}"; "all
  passed"; "makeRect: 756 cases, 238.9 MB compared; byte-identical for every field"; "all passed
  {"march":[44312,46018,3],"shadow":[18058,19566,2]}".
- What I confirmed against the transcript (list_events, kinds ["assistant"]). I read all four pages, 03:20:58 to the
  usage-limit errors at 03:53:06, so this covers the whole session, not only the last 100 events:
  1. `src/gpu/cloudseeds.js` is the 03:38:42 Write content character for character (12626 characters, compared by
     program).
  2. `tools/tests/cloud-time.js` matches the body of the 03:26:52 heredoc byte for byte (cmp).
  3. The start commit is right. The 03:23:02 merge of origin/ccr-b27f577a-uc4k9k came before both files were
     written, and the transcript has no other merge, checkout, apply or commit.
  4. Every other Write or Edit went outside the repository: FACTS.md at 03:25:35 went to the session's scratchpad.
     Every other Bash command was read-only or ran tests (servers, browser runs, greps, reads, waits). The
     03:21:23 `npm ci` and build touched only node_modules and dist, which git does not track.
  5. The last repository-related command, the 03:40:15 grep for readers of `F.sky[` and the cloud functions, was
     read-only and changed nothing.
- What I corrected: nothing. The patch is complete and exact for the repository changes the transcript shows.
- What is still missing: the same losses listed above. These are the panel's full design texts, the judges' verdicts
  that never ran, the session's own design (its thinking blocks are empty in the transcript), three of the five
  prairie pictures, the desert pictures and all timing output. No file of the session's is missing from the patch.
- My worktree at the scratch path has been removed.
