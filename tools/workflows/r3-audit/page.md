AUDIT page of ccr-b27f577a-uc4k9k-preview-r3 at d8a0992 (build 262/263; e0e2d88 + the round-3 prompts merge)

Overall picture. I measured the page's own work in a real Chrome (the container's headless Chromium, SwiftShader WebGPU, so every WebGPU call really goes through Chrome's GPU channel as on the phone) with an in-page probe: every frame's page work split by function, every writeBuffer/writeTexture (calls, bytes, by buffer label), every encoder call, every device create/map, plus CDP CPU profiles, a sampling heap profile and a GC trace. Runs: prairie standing still; prairie/snow/desert flying at 300 m and 77 m/s; desert standing still from the first frame; the first 30 frames after a load; place changes; and build 222 under the same probe to tie the numbers to the phone. In steady play the page is cheap: about 2 ms a frame here (p50 1.1-1.8 ms). Encoder calls are down from 651 (build 222) to 251 standing and 155 flying. Uploads are 17 writeBuffers / 43.8 kB a frame standing still. The first frames after a load peak at 8 ms, and the HUD does no DOM work per frame. What is left is spikes, all around the window move, and load time:
- The desert moves the window twice within 2 s of every visit (its start lies 802 m W and 700 m S of the window's middle), the first time diagonally: 32-44 ms of page work and 31.6 MB of texture uploads on one frame, standing still.
- Any diagonal move doubles the move frame. A straight move still costs 17-28 ms, almost all of it the 75 texture uploads (15.8 MB) through the GPU channel. The prepare frame (movePlants) is 7.6-13.9 ms in one piece.
- Load and place change: the land is built by one worker for 2.6-3.1 s (node) while the phone has 8 cores, and every load and place change first waits 0.65 s for the refresh calibration.

Phone scaling (how I got the factors):
- Move-type work (big copies, uploads, JS loops): about 1.0x (0.9-1.1). Build 222's first window move costs 115.8 ms of page work in this container's Chrome. The phone's Quick check of build 222 shows its first move as "page work 104 ms; the window moved ... (98 ms)", and the container's mark reads the same 98 ms.
- Steady per-frame work: 1-2x. Build 222 here gives p50 1.5-3.1 / mean 2.3-5.2 ms against the phone's mean 4.01.
- Plain node (map building): phone-findings' 1.5-3x (node 31 ms vs phone 57-104 ms for build 222's moves).
The phone is GPU-bound, so I rank by hitches and load time, not by mean ms.

Scripts and raw runs (my container): /tmp/claude-0/s/729908871916/scratchpad/pw/ (drive.cjs + instr.js: the probe; sum.cjs, heapsum.cjs, gcsum.cjs, cpusum.cjs; mapgen.mjs, quad.mjs, quadc.mjs; wtbench.cjs; placechange.cjs; run JSONs). The report is /tmp/claude-0/s/729908871916/scratchpad/audit-page.md. No pictures: nothing in this lens changes the look.

## page-1 [perf] The desert moves its window twice in the first 2 s of every visit, the first time diagonally (32-44 ms of page work, 31.6 MB uploaded, two GPU copy frames)
- severity: high (every desert visit, and the desert Quick check, starts with it); effort: S-M
- files: src/world/places/desert.js meta (start [734, 2236], home [9216, 9216]); src/world/build.js homeView; src/world/stream.js wanted(); src/main.js play (player.place at meta.start)
- evidence:
  - The desert's start is 802 m west and 700 m south of the home window's middle (prairie: 0/24 m, snow: -132/180 m). wanted() moves when the player is more than STEP = 384 m out, so the window wants (-384, +384) at once and then (-384, 0) again.
  - Desert, standing still from the first frame (desert-still.json):
    - frame 0: prepare 6.8 ms (js 10.1); ahead frames up to 7.9 ms;
    - frame 35, "the window moved to 8832, 9600 (30 ms)": js 32.4 ms, 150 writeTexture calls, 31.6 MB;
    - frame 37: a second prepare (9.0 ms);
    - frame 62, "moved to 8448, 9600": js 17.3 ms, 75 calls, 15.8 MB.
  - The desert flight run hit the same first move at 43.9 ms (sim.shift 35.9 ms).
  - On the GPU each move also copies every field twice (sim-3, about 230 MB). SwiftShader timed it at 31+20 and 28+18 ms here; the phone's 'move copies' line will give the real figure.
  - These two moves throw away half of the home window built at load.
- fix: load the desert's window centred on its start: snap the offset to STEP (-768, +768) and apply it in one place at load. That means map.world x0/z0 = home + offset, with meta.start, the desert bench script's at/go points and the desert tests' window coordinates shifted by the same amount through one helper. Or simply set desert meta.home to [8448, 9984] and translate the desert's window-coordinate constants by (+768, -768). No knob.
- gain: removes a 32-44 ms page frame (about the same on the phone, by the 1.0x calibration) and a 17 ms one, two prepare spikes of 7-10 ms, and two full GPU copy frames, all from the first seconds of every desert visit. The desert's start view then has its whole window built for it.
- phone cost / risk: none at run time. The risk is a missed constant in window coordinates (bench script, views-desert, desert tests): grep the desert's 'at:' and the test standpoints; still-ab on the desert start view must match.

## page-2 [perf] A diagonal move doubles the move frame; flight near 45 degrees makes most moves diagonal (and restarts the ahead work when the target changes)
- severity: medium-high; effort: S
- files: src/world/stream.js wanted() (moves x and z in the same call); src/main.js followWindow (a new target means a new prepare and a new ahead job)
- evidence:
  - A diagonal move is 150 writeTexture / 31.6 MB and 32-44 ms of page work, against 75 / 15.8 MB and 17-28 ms for a straight one (desert runs above; prairie 23.4, snow 27.9).
  - In flight, a move comes 30-40 frames after the threshold is crossed (prepare, 28-43 ahead frames, keepReady). At 77 m/s that is 77-100 m. On any heading whose other axis crosses within that distance, the pending move turns diagonal: the ahead job (70-100 ms of work spread over 28-43 frames) is thrown away and movePlants runs again.
  - Measured (fly45.json, prairie, 300 m, 77 m/s, heading 45 degrees):
    - frame 178: prepare (5.2 ms);
    - frame 191: the target turned diagonal, prepare ran again (5.0 ms) and the ahead job restarted;
    - frame 223, "the window moved to 9600, 9600 (37 ms)": js 43.2 ms, sim.shift 34.2, 150 writeTexture calls, 31.6 MB.
  - So a diagonal flight gets a 43 ms page frame per move, every 5-7 s.
- fix: in wanted(), step only the axis that is further out (one STEP per move); the other axis follows as the next move. Each of the two moves then costs a straight move, on frames about a second apart, and the other axis can no longer retarget a pending job.
- gain: the worst move frame drops from 32-44 ms to the straight 17-28 ms (and to about 5 ms with page-3).
- phone cost / risk: for about a second the player can be up to a step further from the middle on the second axis. The window's own edge clamp (main.js, 160 m) still holds them. move-harness --check covers both axes.

## page-3 [perf] A straight move frame is still 17-28 ms of page work: the 75 strip uploads (15.8 MB) go through the GPU channel on that one frame
- severity: medium (high together with page-2); effort: M
- files: src/gpu/sim.js shift (the writeRect loop over _shiftList), writeRect; engine.shift (ground kinds strip); plants.reload ('plants places', 0.3-1.0 MB writeBuffer on the move frame)
- evidence:
  - Move frames: prairie 23.4 ms (sim.shift 17.9 of engine.shift 20.1; stream.move 0.7); snow 27.9 ms (sim.shift 17.7). makeRect is at 0 (shiftAhead made every strip ahead), so what is left is the uploads.
  - wtbench.cjs (same Chrome) writes 16.25 MB in 23 writeTexture calls in 35.2 ms the first time, then 13.3 ms, then 5.8-7.1 ms. The game's first move is the cold case. One 1 MB strip on its own takes 0.1-0.5 ms.
  - Node's move-harness says 2-13 ms for the same move because its mock only memcpys; the GPU channel's transfer buffers are the difference.
  - By the 1.0x calibration the phone pays about the same 17-28 ms, on a frame that already carries about 230 MB of GPU copies.
- fix: upload the strips ahead.
  1. shiftAhead already makes each strip's bytes. As each one is finished, writeTexture it into a staging texture per format (or one staging texture per field strip, 15.8 MB in all), at most about 2 MB a frame, inside the existing AHEAD_MS budget.
  2. On the move frame, sim.shift then encodes copyTextureToTexture staging -> oth for each strip (enc1/enc2 as today). The KEEP restores (_restore) still write after them.
  3. Do the same for the ground-kinds strip and for the plants buffer (a second plants buffer filled ahead and swapped on the move).
  4. Fall back to today's writes when the staged strips do not match the move, as shift already does for the bytes.
- gain: about 15-20 ms off every straight move frame on the phone (down to about 5 ms), 30+ off a diagonal one.
- phone cost / risk: about 16 MB more GPU memory (or reuse sim.scratch where the formats allow), and a little GPU copy work (the strips are 7 % of the window). The risk is the order of writes vs copies: move-harness --check must stay byte-exact (it compares every strip written).

## page-4 [perf] The prepare frame (movePlants) is one unsliced job of 7-14 ms, and the ahead slices overshoot their 2 ms budget
- severity: medium; effort: M
- files: src/world/stream.js prepare / movePlants (sim-4, deferred in round 2 "only if it still shows"); _aheadBand; src/gpu/sim.js shiftAhead
- evidence:
  - Prepare frames in Chrome: prairie 7.6 and 5.1 ms (stream.prepare; frame js 9.5); snow 13.9 ms (js 15.5; 70 074 plants); desert 6.8 and 7.7 ms (62 516 plants). By the 1.0x calibration, about the same on the phone. It is now the second-largest page spike after the move frame.
  - Ahead frames:
    - prairie: 43 frames, mean 2.40 ms, max 6.2, 3 over 3 ms;
    - snow: 28 frames, mean 2.53, max 5.3, 5 over 3 ms;
    - desert: single shiftAhead frames of 5.9-7.5 ms.
  - The first move of a session also allocates the 48 MB of back buffers inside ahead frames (_aheadBand: `new src.constructor(src.length)`, one per call).
  - lifecycle's note: V8 recompiles movePlants' closures on every move with new tiles, so a warm-up cannot remove this.
- fix: slice movePlants as sim-4 proposed: a cursor per kind and source, `until`, the output arrays made once, the same output bit for bit. Cut shiftAhead's pieces from 32k cells to about 8k so a slice stays near the budget.
- gain: a 7-14 ms frame (snow) becomes several 2-3 ms frames; ahead frames stay under about 3 ms.
- phone cost / risk: the move comes a few frames later. move-harness --check.

## page-5 [load] The land is built by one worker per part: 2.6-3.1 s for the home window; quarter views give the same window in a quarter of the time
- severity: medium (every load and every place change); effort: M
- files: src/world/map.js loadMap (two workers: the window and the coarse world); src/world/build.js buildView
- evidence (node, mapgen.mjs / quad.mjs / quadc.mjs). 'Building the land' in Chrome took 2.5-3.1 s at first load and 4.1-5.5 s on place changes here.

  | place | home window | coarse world | home window as 4 quarters (margin 64), each | quarters equal to the whole? |
  |---|---|---|---|---|
  | prairie | 2582-2959 ms, 46.4 MB | 2171-2416 ms | 639-763 ms (sum 2713) | 470 ground cells differ, max 7.2 cm; every other array identical |
  | snow | 2738-3062 ms, 48.3 MB | 1366-1874 ms | 643-774 ms | identical |
  | desert | 1429-1512 ms, 44.0 MB | 1147-1259 ms | 316-458 ms | identical |

  - Coarse world as 4 quarters: desert identical (margin 32); prairie (margin 0) 0.03 % of the packed words differ, max 1 cm; snow (margin 32) 0.11 % differ, max 2.68 m at some cell.
  - Main thread after the build: packWorld 66-84 ms, GameMap 9-11 ms, the top-height scan 7-13 ms (fine).
  - Phone: at x1.5-3 (node), the prairie and snow land takes 4-9 s today, on 2 of 8 cores.
- fix:
  - Build the home window as 4 quarter views in 4 workers and stitch them on the main thread (the stitch is the buildView crop already, about 0.1 s).
  - First find the prairie's 470-cell difference: a feature drained or settled over more than 64 cells. Widen the margin for it, or anchor it to the world.
  - Split the coarse world in 2 halves only where it comes out identical (the desert today), or once its view-dependent part is found. Otherwise keep it whole on its own worker; it is then the longer job for the prairie (2.2 s against 0.7).
- gain: home window 2.6-3.1 s -> 0.65-0.8 s in node. With the coarse world unchanged, 'Building the land' goes from max(2.8, 2.3) to 2.3 s on the prairie, from 3.1 to 1.9 s in the snow, and from 1.5 to 1.2 s in the desert. With the coarse world split too, about 0.8 s everywhere. On the phone (x1.5-3) that is 1-6 s off every load and place change.
- phone cost / risk: the phone has 4 big and 4 small cores, so with 4-6 workers at load a quarter on a small core is a straggler (use 4 workers, not 8). The byte-compare above is the acceptance test (add it as a tool).

## page-6 [load] Every load and every place change waits 0.65 s for the refresh calibration before the land starts building
- severity: low-medium; effort: S
- files: src/main.js play: `await pacer.calibrate();` before `loadMap(...)`; src/core/pacer.js calibrate(40)
- evidence: calibrate awaits 40 animation frames (0.67 s at 60 Hz). On place changes in Chrome (placechange.cjs), 'Building the land' appears 651, 652 and 670 ms after play() for desert, snow and prairie. The map is built in workers, so the wait buys nothing, and on a place change the refresh is already known.
- fix: start loadMap first and calibrate while the workers build (`const mapP = loadMap(...); if (!pacer.calibrated) await pacer.calibrate(); map = await mapP;`), and calibrate once per session.
- gain: 0.65 s off every load and every place change on the phone (it refreshes at 60 Hz too).
- phone cost / risk: none. The median of 35 frame deltas is robust to the main thread's 0.1 s of packWorld.

## page-7 [measure] The rehearsals cannot see a window move or a hitch, and nothing reports load time: add load lines to the Quick check and a real-frame page probe to the tools
- severity: medium (it hides page-1..4 from every regression check); effort: S
- files: tools/bench-dry.cjs; src/core/bench.js report; src/main.js play; new tools/tests/page-probe.cjs (from my scratch drive.cjs + instr.js)
- evidence:
  - The three rehearsals (check, snow, desert) end "errors: none" with 0 hitches; page work mean 0.23/0.13/0.17 ms, max 15.0/8.8/6.5 ms.
  - bench-dry stubs engine.frame and runs 400 virtual frames between yields, so the tile workers never catch up and the window never moves (no "window moved" line). The desert's two start moves (page-1) are missed too.
  - Load time: here SwiftShader compiles for 15 s and the warm-up frames take 25-30 s, so only the phone can time pipeline compiles and the warm-up. The warm-up is 40 calibration frames, each awaited, plus 48 settle steps: about 1.3-1.8 s on the phone by its frame times. The Quick check prints none of this.
- fix:
  1. The Quick check prints the load: page open -> land built -> pipelines ready -> warm-up done -> first frame, and the same for a place change. The marks already exist as shell.loading steps; keep their timestamps.
  2. Add the real-frame page probe as a tool: per-frame page work by function, uploads by label, encoder calls, and a flight leg (standing; flying 300 m at 77 m/s, straight and at 45 degrees; the desert start). It runs in 10-15 min here.
- gain: no frame time. It puts the load and the move spikes under regression checks, and gives page-5/6 a phone number.
- phone cost / risk: none.

## page-8 [perf, hitch risk] About 250 kB of garbage a frame: a scavenge every 3 frames, and major collections whose finalisation took 33-44 ms here
- severity: low (no phone evidence of a GC hitch); effort: S for the cheap part
- files: src/game/folk.js _fillVillages (closures ground/smoke/path/seen), _creature, _think, _ask, _keepOut, get origin() (a new array per call); src/gpu/flowers.js _square; src/gpu/folkpose.js pose/gait/rY/rZ/pelvisPt/armIK
- evidence:
  - Sampling heap profile, prairie standing, 150 frames: 276.6 kB/frame. Of that, 19.1 kB is the software presenter's subarray (container only) and about 6 kB is my probe, which leaves about 250 kB/frame of the game's own.
  - Top sources (kB/frame): _fillVillages 23.8 + its path closure 7.7 + layout 5.3; flowers._square 18.5; _creature 16.7; folkpose pose 12.0 + gait 10.1 + rY/rZ/pelvisPt/armIK/legIK/nrm 19.9; _think 9.1; _ask 8.6; _keepOut 8.6; FolkDraw.prepare 6.4; _stockApart 4.1; _dist2 4.1.
  - These functions create no objects in their source, so this is almost all V8's boxed numbers passed to calls it does not inline (the closures, map.solidAt, inView).
  - GC trace over the same 150 frames: 47 scavenges (one per 3.2 frames), median 1.21 ms, p90 6.42 (SwiftShader starves the parallel GC threads here). 2 major collections were finalised in 44.1 and 32.9 ms; 2 more were the profiler's own.
  - Build 222's phone hitch list has no hitch without a GPU or page cause, so GC has not been shown to cause a hitch on the phone.
- fix: the cheap ones:
  - in _fillVillages, turn ground/smoke/path into loops that write the rows inline (no closures over the counters);
  - cache `origin` in two numbers per frame;
  - in _square, inline solidAt/inView for the tile centre.
  Measure with tools/tests/plants-alloc.cjs. Leave folkpose's out-parameter rework (cpu-7) deferred.
- gain: about 50-60 kB/frame less (one scavenge every 4 frames instead of 3), and fewer promotions into the old space.
- phone cost / risk: none to the look; closures inlined by hand must keep the same row order.

## Checked and fine (numbers for the record)
- Steady page work, prairie standing (solo run, levels 2 and floor): mean 2.1 ms, p50 1.8. Flying: mean 1.8-2.0, p50 1.1-1.3 (FolkDraw.prepare 0.06). Phone (x1-2): about 2-4 ms, under build 222's 4.01. By part, standing (ms mean):
  - folk: folk.update 0.24-0.36, folk.fill 0.21, FolkDraw.prepare 0.29-0.30;
  - flowers.prepare 0.13-0.19, sim.step 0.13-0.16, lod.select 0.05-0.06, plants.draw 0.04;
  - engine encode 0.35-0.41, submit 0.12, governor 0.01-0.02.
- Uploads: standing, 17 writeBuffers and 43.8 kB/frame (village ground 11.4 kB, far houses 10.5, folk points 4.3, terrain instances 3.4, fences 2.5, poses 2.1, frame 1.7, creatures 1.7, smoke 1.6, sim 1.3, flowers air 1.3, ...). About 30 kB of it is unchanged while standing still. Flying: 10.7 calls, 36 kB. No writeTexture outside moves. 17 small writeBuffers take under 0.1 ms here, so re-sending unchanged rows costs nothing measurable (sim-6 stays deferred).
- Encoder calls: 251 standing (79 draws/dispatches, 50 setBindGroup, 18 passes), 155 flying; build 222: 651 (490 draws/dispatches). Per frame also 5.2 mapAsync + getMappedRange (read-backs), 1 command encoder, 0 bind groups made.
- First frames after a load: 8.0, 3.2, 7.5, 6.6 ms, then 2-3 ms (folk's warm-up behind the loading screen works).
- The window move after lifecycle (no warm-up in the load path): on the page side the first move is not a 50 ms hitch (prairie 23.4 ms, snow 27.9 ms; build 222: 115.8 ms here, 104 ms on the phone), but see page-1..4.
- HUD and menus: per-frame DOM writes happen only on change (setCharge, hint, the meter every 15 frames, the benchmark's hint every 30 frames). One small thing: touch.js _move/_down call getBoundingClientRect on every pointer event after writing transforms, a forced style/layout per event. Cache the rect in layout() (low).
- Map worker messages: tiles are 0.67-0.74 MB, built in 46-384 ms (snow slowest), and transferred without copying. The load posts 44-48 MB per part, also transferred.

## Looked at and left out
- Compiling the 24 simulation pipelines in parallel instead of awaiting each one: sim.build awaits getCompilationInfo and createComputePipelineAsync one after another, and engine.load awaits about 20 more in turn. A/B here, from 'Sending the land' to 'Preparing the picture': 9.7/11.1 s sequential vs 9.5/7.7 s parallel. SwiftShader cannot show the difference. Worth trying once page-7's load lines give a phone number.
- Unchanged uploads (sim-6), the governor's own cost (0.01-0.02 ms), the meter: not worth a package.

Nothing in the repository was changed, pushed or published.
