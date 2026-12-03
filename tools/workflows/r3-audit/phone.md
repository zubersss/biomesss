AUDIT phone of ccr-b27f577a-uc4k9k-preview-r3 at d8a0992 (build 262: dev + far-flight, air-flowers, sand-rest, gov-knobs, snow-valley, villages-look, lifecycle)

Overall picture. On the phone's hard rules the merged tree is clean, and I checked it rather than assumed it. I wrapped the WebGPU device in the page (scratch inst.js + rig.cjs) and logged every pipeline, bind group layout, pass, texture, buffer, dispatch and upload. Then I ran prairie, desert and snow at the phone's canvas size (748x298 css at dpr 3.67 = 2744x1093), with the phone's missing feature hidden (no float32-filterable). Snow also ran with rg11b10ufloat-renderable hidden, to force the rgba16float fallback.
- Results: 0 GPU errors in all three places. All 63 pipelines sit inside WebGPU's guaranteed minimum limits; the closest are at 16/16 sampled textures, 4/4 storage textures, 15/16 vertex attributes and 11/16 inter-stage variables.
- Every pass clears and either stores or discards; nothing loads, nothing is re-entered in the same frame, depth is never sampled, and there is no MSAA.
- no-compile.js on the merged tree passes at all 28 knob levels, with the corners too: 0 pipelines, 0 textures, 0 buffers, 0 writeTexture during play.
- place-change.js: 0 objects leaked over 4 changes; the GPU peak equals the steady value (327.5 MB at 1204x540), so old and new places never overlap.
- A forced device loss shows "The graphics stopped … Reload to carry on" (no black screen).

What is left is smaller. The biggest perf item: at the floor, where the phone lives 92 % of the time, the frame clears and stores about 17 MB of render-target area that is never drawn. WebGPU has no render area, so the picture, cloud history and cloud march are cleared and stored whole. Then come three robustness items: sin-based hashes whose precision WGSL/Vulkan do not promise at the arguments used, device loss without recovery, and an unlogged swap-chain rebuild at the 4↔5 resolution crossing.

GPU memory on the phone is about 345 MB (textures 331 MB, buffers 14 MB; 184 MB of that is the simulation's field pairs), plus about 80 MB of map arrays in JS, up to about 180 MB after window moves (spare set, kept pieces). That is comfortable for a 12 GB phone in the foreground.
Scratch files (my container): /tmp/claude-0/s/374190186534/scratchpad (dump-*.json, analyze.js, sinhash.mjs, nc-prairie.txt, pc.txt, p/). Full report: /tmp/claude-0/s/374190186534/scratchpad/audit-phone.md.

## phone-1 [perf] At the floor, 17 MB a frame of render target is cleared and stored but never drawn (picture, cloud history, cloud march)
- severity: medium; effort: S-M
- files: src/gpu/engine.js:64-65 (picture and depth made at cw x ch), 291-292 (_mainPass clear/store), 456-457 (setViewport w x h); 69-83 and 231-232 (cloud march and histories, capped at RES_STEPS[2]); 441-447 (history pass: 3 attachments, shadow drawn in 256x256 of a 1098x438 layer)
- evidence: WebGPU has no render area. Dawn's Vulkan render pass covers the whole attachment, so on a tiler every bin of the attachment is cleared and resolved to memory, even the bins outside the viewport. Bytes stored per frame at the phone's canvas 2744x1093 (sizes from the in-page dump, levels from RES_STEPS):
  | level | picture drawn of 3.00 MP | picture stored / drawn | history stored / drawn | march stored / drawn | stored, never drawn |
  |---|---|---|---|---|---|
  | 2 | 1.92 MP | 11.4 / 7.3 MB | 11.0 / 7.8 | 1.8 / 1.8 | 7.3 MB |
  | 4 | 1.23 | 11.4 / 4.7 | 11.0 / 5.2 | 1.8 / 1.2 | 13.3 MB |
  | 6 (floor, 92 % of the time) | 0.75 | 11.4 / 2.9 | 11.0 / 3.4 | 1.8 / 0.7 | 17.4 MB |
  The history's third layer (the cloud shadow) is 1098x438 for a 256x256 shadow: 3.7 MB stored a frame and 7.3 MB allocated for 0.5 MB used. Depth (depth32float, 3 MP) is discarded, so it costs only GMEM and bin count, not stores. NOTES.md:3293 and AUDIT-227 sky already counted this for the clouds and capped them in round 1. Nobody has counted it for the picture target itself (phone-gov-7 shrank only the canvas at levels 5-6, and the picture texture stays 3 MP).
- How I tie it to phone ms: the only phone yardstick for clear-only area is build 222's 'pass: cloud history', 0.28 ms at full clock. That pass stored 17.2 MB a frame (1373x547x3), of which 13.8 MB was never drawn, and it also shaded 0.37 MP x 2 targets plus the 65k-texel shadow. So clear-only stores cost at most 0.28/13.8 = 0.02 ms per MB on the phone (less if Adreno's UBWC fast-clear makes empty bins nearly free). Today's 17.4 MB is then at most 0.35 ms; my estimate is 0.1-0.2 ms. It also adds about 0.5 GB/s of DRAM writes, which turn into heat on a phone that throttles after 10 minutes. The owner's next Quick check settles the price per MB for free: build 324's history pass stores 11.0 MB against build 222's 17.2 MB, for the same drawn area.
- fix (no compile, no upload): (a) A second picture+depth pair sized to level 5 (1536x612, 0.94 MP, +7.2 MB), used at levels 5 and 6, and the full pair at 0-4. Choose by level in frame() (two _mainPass descriptors and two bgPost bind groups made at load); post's uv scale already comes from w/cw, so it becomes w/picW. At level 6 that stores 3.6 MB instead of 11.4 MB. (b) Optional: move the cloud shadow out of the history's third layer into its own 256x256 rgba16float target, written by a compute pass (rgba16float write-only storage is core) or a small render pass. That cuts 3.7 MB stored a frame and 7.3 MB allocated, and the history pass drops from 24 to 16 bytes per pixel (fewer bins). (b) adds a pass, so do it only if the Quick check's history figure shows clear-only stores cost real time. Ship (a) behind a switch (?pic=fit / ?pic=full) so the Quick check can A/B it; default it on once the phone shows a gain. No governor knob needed: it follows the resolution level.
- gain: about 0.1-0.2 ms of picture-pass time at the floor (upper bound 0.35 ms for all three targets), plus less memory traffic and heat. That is the size of a whole round-2 package's saving, for an S-M change.
- phone cost / risk: +7.2 MB VRAM for (a). Switching pairs at the 4↔5 crossing changes nothing visible (the picture is redrawn every frame). Tests drawn at level 2 are unchanged.

## phone-2 [robustness] Ten fract(sin(x)*43758) hashes get arguments of 1e5-1e7; WGSL and Vulkan promise sin's precision only on [-π, π]. On a GPU that range-reduces in fp32, the rain drops on water become a diagonal lattice, worse the longer the game runs
- severity: medium-low (the likelihood on Adreno 740 is unknown and cannot be checked here; the fix is cheap and cost-neutral); effort: S
- files: src/gpu/wgsl/sim.js:387 hash21 (vnoise; heat jitter at 1294 with p*0.618+17, p up to 1024), 2114 vHash, 2363 hash31, 2527 hashf and 2554 (the rain drops on the fine ripples: hashf(q + U.a.y * 7.13), where U.a.y is the time in seconds); src/gpu/wgsl/folk.js:21-22, 1350 (houses fading in by dithering on floor(pixel)), 1633, 1815; src/gpu/wgsl/streaks.js:12. painted.js already uses an integer hash (hash2i, line 349).
- evidence: the WGSL spec, and SPIR-V's GLSL.std.450 on Vulkan, give sin an accuracy of 2^-11 only inside [-π, π]; outside it nothing is promised. A common mobile implementation computes x/2π in fp32 and takes fract, which keeps only the bits left after the integer part. scratch sinhash.mjs is the drop field exactly as the shader computes it (q = window m + time*7.13, dot with (127.1, 311.7)), over 64x64 fine cells at 1000 m:
  * exact sin: 1075 distinct hash values, 20.0 % of cells over the 0.8 drop threshold
  * fp32 range-reduced sin at time 0: 59 distinct values, 28 %; after 10 minutes, 17; after 1 hour, 5 values. Drops then fall on a regular diagonal lattice (printed in the output: rows of '#.#.#' shifted one cell each row) instead of at random.
  Heat jitter and house dithering get about 250-500 distinct values: banded rather than broken.
- fix: replace the sin-hashes with an integer hash on bitcast<u32> or on cell indices (pcg2d, or painted.js's hash2i), and keep time out of hash arguments: use the step count modulo a period, or a u32 frame counter. Same cost (a few integer ops for one sin).
- gain: the phone's rain rings, heat flicker, smoke and house fade-ins stay random whatever its sin does and however long it runs.
- phone cost / risk: the random patterns change: the same look in distribution, different exact pixels and drops. Pictures that compare pixel-exact (still-ab) need new baselines. Physics only through the heat jitter, which is noise anyway.

## phone-3 [robustness] Device loss: a plain message, but a dead end. No retry, no plain sentence for out-of-memory, and in the test rig a late rejection overwrites the message
- severity: low-medium; effort: S for (b) and (c), M for (a)
- files: src/main.js:151-160 (onError: problem() stops the game, and the only way on is the Reload button, site/index.html:181); src/gpu/device.js:47-50 (device.lost), 52-55 (uncapturederror: any first error stops play); device.js:80-95 readbackPresent (try/finally with no catch; engine.js:510 calls after() without catch); site/index.html:186-190 (any unhandled rejection replaces whatever message is on screen with "Something went wrong")
- evidence: scratch t-lost.js calls g.gpu.device.destroy() mid-play.
  * Prairie run: the message is "The graphics stopped / The phone took the graphics chip away from the page. Reload to carry on." with detail "first: The graphics chip stopped answering (destroyed) … build 262 …; quality …". Picture: p/lost2-lost.png. The message is right and there is no black screen.
  * Test-place run: an in-flight read-back rejected ("mapAsync … Buffer was unmapped before mapping was resolved", then "The Device was lost before mapping was resolved"). Each unhandled rejection replaced the message, and the screen ended on "Something went wrong … send it to Claude". Both came from the software presenter's readbackPresent. On the phone's path every mapAsync has a rejection handler (timer.js:37, sim.js afterSubmit 901-941, _save, census; checked line by line), so on the phone the right message stays. But any device-loss test in this container shows the wrong text.
  * No GPUOutOfMemoryError mapping exists (grep: none), although integration-1 suggested one in round 2.
  * Likelihood on the phone: Android can kill Chrome's GPU process to free memory while the game sits in the background with other apps open, or after a GPU hang (Chrome's watchdog). The page holds about 345 MB of GPU memory and 80-180 MB of arrays. If the renderer itself is killed, Chrome reloads the tab (nothing to do there). If only the GPU process goes, the game stays on this message.
- fix: (a) On 'lost' with a reason other than 'destroyed', and play running: call initGPU again and play(the same place), keeping the player's position. The world's changes are lost anyway, and the kept pieces in sim.kept could be replayed later. Show "The graphics restarted; changes to the world were lost" as a toast. After 2 losses in a minute, fall back to today's message. (b) In onError, when e.error is a GPUOutOfMemoryError, show "The phone ran out of graphics memory. Close other apps and reload." (c) Give readbackPresent's async function a catch and engine.frame's after() a .catch, so tests see the real message.
- gain: a lost GPU costs a few seconds of loading instead of a trip to the start screen. Tests of device loss become possible.
- phone cost / risk: (a) must not loop: cap the retries. The Engine and Sim are already rebuilt per place, so the code path exists (play()).

## phone-4 [robustness] The canvas is resized during play when the resolution crosses levels 4↔5 (a swap-chain rebuild), and nothing logs it
- severity: low; effort: S
- files: src/gpu/engine.js:314 setResolution → _canvasDirty; 320-325 _fitCanvas sets gpu.canvas.width/height to the render size at levels 5-6, back to 2744x1093 at 0-4
- evidence: each crossing changes the WebGPU canvas's size. The next getCurrentTexture() then makes a new set of swap-chain buffers (3 MP rgba8, about 12 MB each). That is an allocation in the middle of play, which BRIEF's "nothing made during play" spirit forbids. Its cost on Android Chrome is unknown here. Neither _fitCanvas nor setResolution marks an event, so if it hitches, the Quick check's hitch list says "no event near it". The governor's trials walk up and down across 4↔5 whenever the phone has a little headroom, and every failed trial is 2 rebuilds.
- fix: events.mark(`canvas ${w}x${h}`) in _fitCanvas (one line), and judge from the next Quick check. If those frames show up as hitches, either keep the canvas at the level-5 size for levels 4-6 (one crossing fewer), or add a few seconds of hysteresis before shrinking.
- gain: no hitch, or at least an explained one.
- phone cost / risk: none for the mark.

## phone-5 [robustness] Limits: everything fits WebGPU's guaranteed minimums, and four stages are at or next to the limit; the loading-time check still does not count vertex inputs or inter-stage variables
- severity: low; effort: S
- files: src/gpu/util.js:37-66 (checkLayout/checkPipeline count textures, samplers, storage textures, storage buffers and uniforms); src/gpu/device.js:24-34 (requested limits)
- evidence: scratch analyze.js over the 63 pipelines that each place makes (all are made at load; no level makes another). Each line is the highest use against the WebGPU minimum, with the pipeline that uses it:
  * sampled textures: 16/16, terrain (the 17th-texture path is not used by any shader; ground state uses 14, particles 13)
  * storage textures: 4/4, sand and snow x1/x2/x4 and ground state x1/x2/x4. No room to add an output there, although the phone offers 8 and the device asks for 8; util holds layouts to 4 on purpose.
  * storage buffers: 5/8, sand and snow
  * uniform buffers: 2/12
  * samplers: 4/16
  * bind groups: 3/4
  * vertex buffers: 3/8 (flowers)
  * vertex attributes: 15/16 (folk people, locations 0-14)
  * inter-stage variables: 11/16 (folk people)
  * colour bytes per sample: 24/32 (cloud history)
  * workgroup memory: 16 B of 16 KB
  * invocations per workgroup: 64/256
  * largest dispatch: 1024x128x16
  * texture size: 2744 of 8192
  * largest buffer: 4 MB
  Validation on the container's device, which grants exactly 16 sampled textures and 4 storage textures (the phone's 48 and 8 are higher), gave 0 errors. So none of these can silently fail on the phone.
- fix: count vertex attributes (16 or fewer), vertex buffers (8 or fewer) and the @location outputs of the vertex stage (16 or fewer) in renderPipeline, and fail at load with the pipeline's name. folk people is one attribute from a raw createRenderPipeline error. Integration-6 was judged "not a risk" in round 2; the S-cost check is still worth having, because the next folk change adds an attribute.
- gain: a future 17th attribute fails with a plain message at load, not as a Dawn error string.

Checked and clean (one line each):
- float32-filterable is absent on the phone (NOTES:401): with it hidden, all three places load and draw with 0 validation errors. Every r32float/rg32float binding is declared unfilterable-float.
- No rg11b10ufloat-renderable: the fallback to rgba16float works (snow: 0 errors, picture 22.9 MB instead of 11.4).
- rg11b10 picture banding: sky pictures (views-sky groundup and a300, ?clouds=2) in rg11b10 against rgba16float differ by a mean of 0.6-1.1 levels. Steps per column and distinct colours are the same, so there is no visible banding to fix.
- Tile rules: 19 passes a frame (13 sim compute + far light + clouds + history + flowers air compute + picture + to screen). All colour attachments clear and store, depth clears and discards, no loadOp 'load', no target re-entered in a frame, no depth sampled, no MSAA. The sky draws with depth 'equal' against the clear value only.
- Storage textures are all write-only in core formats (rgba16float, r32float, rg32float, rgba8unorm); no read-write storage textures.
- Large coordinates: reversed-Z depth32float (near 0.25, far 60 km). Window-local positions, with world offsets only in noise.
- Time over long sessions: f32 seconds keep 0.25 ms of precision after an hour; the only time-fed hash is phone-2's drops. Logs are fixed rings (stats.js Ring, EventLog), and kept pieces are capped at 48.
- Uploads in play: 0 writeTexture over every knob level; writeBuffer about 46 KB a frame in 17 calls on the prairie (far houses, village ground, terrain instances).
- Without timestamp-query (hidden): the game runs with 0 errors; the governor's work reads 0 and it steers on late frames only. The phone offers the feature, so this is only a fallback.
- Place changes: 0 leaked objects, old place not held while the new land is built, peak = steady.
- Window move: makes 0 textures and 0 query sets; the one buffer made ('plants places', 0.35 MB) comes from Plants.reload growing its buffer 1.25x only when the new plants no longer fit, so it stops after the first moves. Refuted as a finding.

Leads checked: no-compile.js re-run on the merged tree (gov-knobs' lead): PASS. lifecycle's place-change.js on the merged tree: ok, leaked 0.
