AUDIT gpu of ccr-b27f577a-uc4k9k-preview-r3 at d8a0992 (e0e2d88 + the round-3 prompts; build 386)

Overall picture. I counted every draw of the picture pass at the phone's floor size (1372x546, the size level 6 gives on the phone's 2746x1093 canvas). For each draw family I took index-verts (index count x instances) and pixels passing depth (occlusion queries, overdraw included). Views: prairie (start, in the daisies, 60 m, 300 m out, 300 m down, 1000 m), snow (start, 60, 300, 1000 m) and desert (start, 300 m). Ground texture reads and hashes per pixel come from tools/tests/ground-gates.js at the same size. I replayed the CPU chunk loops of the plants and groves together with each instance's shader let-go test, to count live and dead instances.

After rounds 1-2 the vertex side is mostly clean. Folk are culled. Trees from altitude are culled, except desert palms. Grove cards are 45 % live and in view. Flowers are 62-79 % live. What is left is per-pixel:
- The ground's fragment work: 20-34 texture reads, plus 26-60 integer hashes per ground pixel on the prairie. At 60-300 m that shader covers 67-73 % of the picture.
- The pass to the screen: the sharpen added about 4 tonemaps per pixel. Above the floor, the canvas is 3 MP whatever the picture's size.
- Fixed passes with no knob: the cloud history and shadow map.

My biggest new findings are cheap:
- gpu-1: let the canvas follow the picture at every level, not only 5-6. It removes a 0.25-0.4 ms cliff exactly where the freed time should go.
- gpu-2: the sharpen costs about 0.1-0.2 ms at the floor, not 0.03-0.06.
- gpu-3: the prairie ground's hashes: half of them are the gust sheen, a purely painted effect.

How I got phone ms (this container has no phone timer), all at full clock, from build 222's Quick check and the probe:
- ALU: about 1.0-1.2 ms per (1000 ALU slots x 1 MP). Adreno 740 is about 1 TFLOP; the ground-shader sceptic used the same yardstick.
- To screen: 0.67 ms at the 3.0 MP canvas (build 222, measured), so about 0.22 ms per MP.
- Fetches: at most about 0.3 ms per million (from 'pass: clouds').
- Vertex work: priced by ALU per invocation (unique vertices about 0.4-0.5 x index-verts for these meshes). Position-dependent work counts twice (binning).
Scripts: passcount.js, plantlive.js and grovelive.js in my scratch directory (/tmp/claude-0/s/230340395237/scratchpad/), and the outputs pc-*.txt, pl-*.txt and gg-*.txt next to them.

## Counts at the floor (1372x546), the base for everything below
| view | terrain idx-verts / px | flowers+grass idx / px | plants idx / px | groves idx / px | sky px |
|---|---|---|---|---|---|
| prairie start | 304k (198 pieces) / 15.8 % | 769k / 85.9 % | 128k / 0.3 % | 627k / 1.5 % | 39 % |
| prairie daisies | 316k / 5.1 % | 626k / 156 % | 122k / 0.3 % | 289k / 1.2 % | 39 % |
| prairie 60 m | 381k (248) / 73.3 % | 0 | 132k / 0.2 % | 491k / 1.7 % | 25 % |
| prairie 300 m out | 174k (113) / 67.2 % | 0 | 132k / 0.1 % | 627k / 1.7 % | 33 % |
| prairie 1000 m | 117k (76) / 57.1 % | 0 | 29k / 0 | 627k / 1.4 % | 43 % |
| snow start | 352k (229) / 80.8 % | 0 | 456k / 61 % | 293k / 0.9 % | 6 % |
| snow 300 m | 233k (152) / 89.1 % | 0 | 99k / 0 | 189k / 1.1 % | 11 % |
| desert start | 332k (216) / 58.4 % | 0 | 1,015k / 18 % | 152k / 1.3 % | 40 % |
| desert 300 m | 203k (132) / 71.1 % | 0 | 433k / 0.7 % | 152k / 1.4 % | 30 % |

Other families are small:
- folk: 0-67k idx-verts after villages-look's cull;
- village ground: up to 16 % px at 60 m over the home village, a blended overlay;
- particles: 262k verts at the full knob; the phone sits at a quarter, and dead particles return on the first line;
- smoke and fences: small.

Ground reads and hashes per ground pixel (ground-gates), window / beyond:
- prairie ground: 20.0 / 36.4 reads, 60 flHash in the window.
- prairie 300 m: 20.1 / 31.7 reads, 34 / 24 flHash, 4-7 crownHash.
- prairie 1000 m: 22.3 / 33.4 reads, 26 flHash.
- snow 300 m: 27.2 / 38.6 reads, 0 hashes.

## gpu-1 [perf] Let the canvas follow the picture at every level, not only 5-6: the pass to the screen costs 0.25-0.4 ms more at levels 2-4 than it needs to
- severity: medium; effort: S
- files: src/gpu/engine.js:320-326 `_fitCanvas` (`const fit = this.resLevel >= 5`); post.js (unchanged)
- evidence:
  - At levels 0-4 the canvas stays at cw x ch = 3.0 MP. 'pass: to screen' then shades 3.0 MP whatever the picture's size (build 222: 0.67 ms at full clock at 3.0 MP).
  - At levels 5-6 it shades 0.94 / 0.75 MP (about 0.2-0.17 ms).
  - Picture sizes per level: L4 1.23 MP, L3 1.56, L2 1.92, L1 2.43.
  - Fitted, the pass would cost about 0.27 / 0.34 / 0.42 / 0.53 ms, against 0.67 now. That saves 0.40 / 0.33 / 0.25 / 0.14 ms.
  - NOTES (gov-7): "The browser's stretch is bilinear like the post pass's". So stretching in the compositor instead of in post looks the same. It is one bilinear stretch instead of two, because the compositor already stretches the 3 MP canvas to the 4.4 MP screen.
- why it matters now:
  - Every ms the rounds save goes back into sharpness, so the phone is meant to climb from level 6 to levels 5, 4 and 3.
  - The step from 5 to 4 adds the picture's own cost, plus about 0.47 ms of the canvas growing from 0.94 to 3.0 MP in the pass to the screen.
  - The governor learns that step as dearer than it is, and holds the phone at level 5 with headroom unused.
- fix: `const fit = this.resLevel >= 1` (or `renderW < cw`). Nothing else changes:
  - post already scales uv by w/cw;
  - the sharpen stays 0 below level 5 (its ss(0.9, 0.5, w/cw) ramp);
  - readback (tests) is untouched.
- gain: 0.25-0.4 ms at levels 2-4 (0.14 at level 1), by pixel count from the measured 0.67 ms. Nothing at level 0 or 5-6.
- phone cost / risk: each resolution change then resizes the canvas, which rebuilds the swap chain. NOTES says "possibly a one-frame hitch" on Chrome Android, which has not been measured (today this happens only at 4<->5). Two ways to handle it:
  - check the Quick check's hitch list near 'quality: resolution' events;
  - if hitches show, fit only from level 2 and keep the governor from flipping resolution during a trial.
  No look change. No knob: resolution owns it.

## gpu-2 [perf] The sharpen costs about 0.1-0.2 ms at the floor, not 0.03-0.06: four more full tonemaps per pixel
- severity: medium-low; effort: S
- files: src/gpu/wgsl/post.js fs (sharpen branch), engine.js post UBO p[6]
- evidence:
  - At levels 5-6 (the phone's 92 % case) each pixel of 0.75-0.94 MP reads 4 neighbours. It runs tonemap() on each: an ACES rational (3 divisions) plus pow(x, 1/2.2) per channel, which is log2 and exp2 on the SFU.
  - That is 12 more pow, 12 more divisions, 3 sqrt and 3 divisions for amp, and about 30 min/max: roughly 200-250 ALU slots plus 4 fetches per pixel.
  - The sharpen package priced only the 4 reads (+0.03-0.06 ms).
  - By the ALU yardstick: 0.75 MP x ~220 slots ≈ 0.15-0.2 ms at full clock (0.1 at the low end, if the SFU issues faster than I assume).
- fix (any of these, A/B with tools/tests/sharpen.js at &res=6, ≤ 2/255 against today's or retune the amount):
  - (a) CAS on the curve's output before gamma: compute y = clamp(a/b) for the 5 taps, sharpen, then one pow at the end. 3 pow instead of 15.
  - (b) Approximate pow(x, 1/2.2) by sqrt for the four neighbours only (they set amp and the lobe).
  - (c) Make "sharpen off" the governor's first step at the floor (loss about 1), or the resolution knob's last level. Today the sharpen is spent whether or not the phone can afford it.
- gain: about 0.1-0.15 ms at the floor with (a). With (c), the whole 0.15-0.2 ms when the governor needs it.
- phone cost / risk: (a) changes the limiter's response slightly (the gamma is applied after), so re-check grass shimmer and halos on bright sky in sharpen.js stills. No knob owns the sharpen today.

## gpu-3 [perf] The prairie ground: 26-60 integer hashes per pixel, half of them for the gust sheen, a purely painted effect; plus an exact cut to every flNoise
- severity: medium (prairie low flight and 300 m; low on foot, where grass hides 84 % of the ground); effort: S-M
- files: src/gpu/wgsl/painted.js:731-746 (the gust block: 4 flNoise), 717-718 (dry), sim.js:434-439 flPcg/flHash/flNoise (FLORA, shared with the sim's near stages)
- evidence:
  - ground-gates flHash per ground pixel: window 60 (ground), 34 (300 m), 31.5 (1000 m); beyond the window 21-25.
  - Terrain pixels visible: prairie 60 m 73 %, 300 m 67 %, 1000 m 57 % of the picture (0.43-0.55 MP at the floor). On the ground, 15.8 %.
  - Reading the code, at 300 m in the window:
    - dry: 2-3 flNoise = 8-12 hashes; it must match the sim's near clumps (sim.js:2339), so it stays;
    - floraLean: 2 flNoise = 8; shared with the sim, so it stays;
    - gusts: bend 2 flNoise + cluster 2 flNoise = 16 hashes, when wind > 1 m/s and 0.3 < px < 60 m (nearly all ground from the air);
    - painted flowers: floraTone, strokes and rims, where B.x > 0.004.
  - The gust mask is used only in painted.js (gc sheen and gustK for the painted flowers). Nothing in the sim reproduces it.
  - Cost of one flHash: 4 u32 multiplies (2 coordinate products, 2 in flPcg). On Adreno a 32-bit multiply is about 3 mul24 steps, plus ~8 bit ops and a convert: roughly 20-30 slots, so 31 hashes ≈ 600-900 slots per pixel.
- fix:
  - (a) Replace the gust block's 4 flNoise (bend and cluster, scales 60-400 m) with 2 textureSampleLevel reads of tNoise at those scales. tNoise is already bound, repeating and mipped. That is 16 fewer hashes where it runs. Look change: a different, same-character pattern of gust clusters (they drift anyway). Check views-prairie / views-far by eye at 60 and 300 m, with wind.
  - (b) Exact, everywhere flNoise runs (painted.js and the sim's flowers near / giants near / grass near stages): compute the coordinate products once per flNoise. hx1 = hx0 + 1597334677u and hy1 = hy0 + 3812015801u (u32 wraps the same). So 2 coordinate multiplies instead of 8: 16 -> 10 multiplies per flNoise, bit-identical (unless the compiler already does this strength reduction; the A/B and the Costs run will tell). Check with ground-gates' &ab= (must be bit-identical).
- gain:
  - (a): 16 x ~25 slots x 0.43-0.55 MP ≈ 0.2-0.3 ms at 60-300 m on the prairie; about 0.05 on foot.
  - (b): about 15-20 % of the remaining hash ALU, ≈ 0.05-0.1 ms in flight on the prairie, plus a little in the sim stages.
- phone cost / risk: (a) is a look change in an effect that moves; (b) has none. No knob reaches this (see gpu-8).

## gpu-4 [perf] Desert palms: 1,250 palms of 8-32 px drawn with a 120-triangle mesh (0.35-0.45 M index-verts) on the ground and from 300 m; plus loose grass chunks (60-83 % dead)
- severity: medium-low (desert legs); effort: S
- files: src/gpu/plants.js:226 FAR.palm = palm(4,4,8,3,false), beyond 90; draw() 683-713 (mesh choice on horizontal d2; chunk test `far = reach + half*1.42` with the chunk centre)
- evidence (plantlive.js, replaying draw() and the shader's per-instance test):
  - desert start: palms 1,348 instances, 564k index-verts (96 near-mesh palms at 1185 indices, 1,252 far at 360). Live palms by on-screen size (7 x size / (d x misc.w)):
    - under 8 px: 306;
    - 8-16 px: 647;
    - 16-32 px: 299;
    - 32-64 px: 49.
    So 953 palms under 16 px take 349k index-verts.
  - desert 300 m: 1,004 palms, 361k index-verts, all far mesh, all under 16 px (762 under 8 px). The whole plants family there is 0.7 % of pixels.
  - desert grass at the start: 12,751 clumps, 344k index-verts, only 39.8 % live (toCam ≤ 125 m and ≥ 2.5 px). At 60 m: 276k, 17 % live. Reeds: 777, 0 % live.
  - Snow pines and prairie thorns are fine: the pine far mesh is 63 indices; thorns are 128k at 76 % live.
- fix:
  - (a) A third palm mesh (e.g. palm(3, 2, 4, 2), about 25-35 triangles), used where the chunk's biggest palm is under ~16 px at its nearest corner. Use the same `big` array and the let-go formula draw() already has.
  - (b) For the mesh choice, use d2 + (cam.y − chunk ground)² instead of d2 (at 60 m up, 96 palms keep the 395-triangle mesh).
  - (c) Grass, scrub and reed chunks: test the chunk square's nearest point in 3D against reach, instead of centre + half·1.42. Add the size bound the trees use (a per-chunk biggest size into `big` for these kinds too: px = 1.2·size/(d·misc.w) < 2.5). Both are exact: no instance the shader keeps is dropped.
- gain:
  - (a): about 250-300k fewer index-verts (≈ 90k triangles, ~110k vertex invocations of the plants shader: 8 texture reads, airBetween) on the desert ground and at 300 m. About 0.05-0.15 ms by ALU and triangle setup.
  - (c): about 200k dead index-verts at the desert start (dead vertices still do fieldBilinear(tH) plus a distance, twice): about 0.02-0.04 ms.
- phone cost / risk: (a) slightly plainer palms under 16 px: check views-desert at 300 m and on the oasis edge. Knob: plants (treeLetGo) only moves let-go; the LOD itself has no knob.

## gpu-5 [perf] textureGather for the 32-bit fields (PLAN-R2 deferred: tWorld and tH), re-checked on the merged code
- severity: low-medium; effort: S-M
- files: common.js:79 fieldBilinear (painted.js vs: 5 calls = 20 tH loads per near vertex; plants.js vs: first line for every plant vertex, dead ones included; GROVES vs inside the window; folk.js; terrain.js); painted.js worldShape (12 tWorld loads of .x)
- evidence:
  - The plants shader's first read (fieldBilinear(tH)) runs on every instance vertex, before its let-go test: desert start ≈ 1.0 M index-verts, snow start 0.46 M.
  - worldShape's 12 loads read .x only and run while near3 > 0 (beyond-window pixels within about 4 km of a 300 m eye: prairie 300 m about 0.15 MP).
  - worldAt's 4 loads need all four lanes, so a gather there saves nothing. landAtW in the vs needs all four lanes too.
- fix:
  - (a) Exact: fieldBilinear as one textureGather(0, t, sNear, (fl+1)/N) with a non-filtering clamp-to-edge sampler. Clamp-to-edge equals today's clamp(i, 0, m).
    - It needs a sampler binding (type 'non-filtering') in the terrain, plants, groves and folk layouts. Samplers are under their own limit; the 16 sampled textures do not change.
    - Effect: 4 loads become 1 per call, so a near terrain vertex goes from 20 to 5.
  - (b) worldShape: 3 gathers of component 0 on tWorld with a nearest, mirror-repeat sampler instead of 12 loads (exact). Texels are 128-bit, so the bytes fetched stay the same: this one needs a phone A/B.
- gain: (a) about 0.05-0.15 ms on the desert and snow ground plus about 0.02-0.05 on terrain vertices, paid in binning and render. (b) 0.05-0.15 ms at 300 m if fetch issue is what limits it; unproven.
- phone cost / risk: (a) none to the look (bit-identical bilinear). Run no-compile.js and levels-test after the layout change. (b) A/B it.

## gpu-6 [perf] Flowers: the dead share (21-38 %) does not justify gpu-5(b) compaction; the cheap cut is the giant tiles' kind margin
- severity: low; effort: S
- files: src/gpu/flowers.js `_kinds` (±0.5 map-cell margin) and `_square` (one draw per kind bit per giant tile)
- evidence:
  - flowers-live gives 0.10-0.28 M dead vertex invocations per frame on the prairie (start 276,711 of 733,440).
  - After air-flowers a dead vertex reads its 4 instance attributes and the air attribute (80 B), computes `code`, and leaves. That is about 1/5-1/10 of a live vertex. The whole waste is ≈ 0.03-0.06 ms (binning included).
  - Compaction needs an atomic append in three sim stages, an indexed-indirect draw per region (no 'indirect-first-instance'), and Dawn's validation pass per indirect draw. Not worth it.
  - The biggest dead block, whole mid dandelion tiles (36,864 invocations), comes from _kinds setting a kind's bit from margin cells that lie outside the tile.
- fix: in _kinds, count each kind's cells inside the tile proper plus the sim's jitter reach (sim.js:2198, q = (g + 0.1..0.9) x cs). Leave the kind out when it has none.
- gain: ≈ 0.01-0.03 ms in the daisy and dandelion views. Record compaction as not worth doing.
- phone cost / risk: a too-tight margin would drop real flowers at a tile edge: flowers-live's live counts must stay identical.

## gpu-7 [perf] Far groves on the ground (0.63 M index-verts): 45 % of the cards are live and in view; what is left to cut is small
- severity: low; effort: S
- files: src/gpu/plants.js drawGroves (3072 m chunks), GROVES vs (airBetween per vertex)
- evidence (grovelive.js, the vs test replayed on the CPU):
  - prairie start: 23,228 cards sent (627k index-verts); 15,956 live; 10,557 live and in the frustum; 7,263 dead by size (beyond about 13 km).
  - The same at 300 m and 1000 m (20 of 49 chunks).
  - Snow: 10,838 sent, 10,553 live, 9,597 in view.
  - Occlusion: 1.4-1.7 % of pixels, so the woods on the horizon do show.
  - Each live card runs airBetween on all 13 vertices (≈ 140k evaluations on the prairie).
- fix: chunks of 768 m (re-bucketed at load), so the frustum and a per-chunk "farthest card under 0.6 px" distance cap (exact) cut the sent cards to about 12-13k. Optionally per-card air from a small compute pass, as FLOWER_AIR does.
- gain: ≈ 0.03-0.08 ms on the prairie, in every view.
- phone cost / risk: about 800 chunk tests on the CPU instead of 49 (cheap). No look change. Knob: far (groveReach).

## gpu-8 [governance] Who owns each picture cost now, and the gaps
- ground pixels in the window (20-27 reads; prairie also 26-60 hashes): 16 % of the prairie ground view, 57-89 % in flight and in the snow. Knob: resolution only. GAP: no knob reaches the ground's decorative per-pixel work. A uniform "ground detail" scale on px, applied to the gates that already exist (gusts px < 60, fine7 px < 6, flower strokes/dabs, lichen and joints, glints), would make a cheap step of the far knob or a new one. No compile is needed; it costs only look from the air.
- far land beyond the window (31-39 reads): far knob level 3 (farShape) skips worldShape. Otherwise resolution.
- terrain vertices (22-72k distinct): resolution (range0 tie), far (landDetail).
- flowers and grass: plants (plantReach).
- trees and palms: plants (treeLetGo); the mesh LOD has no knob.
- groves: far (groveReach).
- folk, fields, smoke: far (farFolk).
- sky pass (25-43 % px, ≈ 0.05-0.1 ms): resolution only. Fine.
- clouds march: clouds (4 levels). GAP: 'pass: cloud history' (0.28 ms at full clock in build 222) has no knob. Its shadow-map band (64 of 256 rows a frame, 8 cloudAt each) could go to 32 rows at clouds level 3 (about 0.02-0.05 ms).
- to screen: resolution (gpu-1 widens the fit). GAP: the sharpen is not governed (gpu-2c).
- particles: particles knob.

## gpu-9 [check] PLAN-R2's deferred gpu items against the merged code
- textureGather on tWorld and tH: still open. tH is exact and worth doing (gpu-5a). tWorld only helps worldShape and needs a phone A/B (gpu-5b).
- sky-10 (skyBase table): obsolete. air-flowers' exact rewrite took skyBase to 2 exp. Per ground pixel it runs 1.0-1.9 times; on flowers it is now per instance. A table would save nearly nothing and needs a texture slot the terrain shader does not have (it uses 16 of 16).
- sky-1 (cloud occluder): still about 0 on the route (the Quick check flies at 300 m under an 860 m base). Keep it deferred until the owner flies at 1000-1400 m.
- far groves on the ground: gpu-7 (counted: 45 % useful).
- gpu-5(b) flower compaction: gpu-6 (not worth it).

## Looked at and left out
- REFUTED: the main picture target is 3 MP while level 6 draws 0.75 MP, so is it cleared and stored whole? The phone's own data says no. In build 222 the cloud history target was 1373x547x3 layers (2.25 MP-layers of rgba16f) while drawing 0.44 MP-layers. 'pass: cloud history' measured 0.28 ms in all, where storing the whole target would have cost about 0.7 ms by the probe's fill rate. So the driver does not pay for the undrawn area. Resizing the targets would save about nothing.
- Snow pines (456k idx at the start): 61 % of pixels, 95 % live, far mesh already 21 triangles. Nothing to cut.
- Folk after villages-look: 0 idx-verts from 300-1000 m looking out. Done.
- Clouds' 7 box steps on ground rays: ≈ 0.02-0.05 ms. Skipping them needs the land's depth, which the march cannot have.
- Water pixels, particles, sky pass: small, nothing cheap left.
- Open question, not a finding: terrain triangles average 8.7-11 px (prairie 300 m: 57.9k triangles for 503k terrain pixels), so the far land's 31-39-read shader likely pays quad overshading on small far triangles. I could not count helper invocations here; the Costs run's farLand part is where to see it.

Full report: /tmp/claude-0/s/230340395237/scratchpad/audit-gpu.md (in my container). Nothing in the repository was changed.
