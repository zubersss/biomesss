# Round 3 audit (on ccr-b27f577a-uc4k9k-preview-r3 at d8a0992: the development branch plus the seven round-2 packages then in review)

Eight auditor cloud sessions, one per lens, each following `tools/workflows/auditor-brief.md` with its prompt in
`tools/workflows/r3-prompts/audit-<lens>.txt`. Each report is kept as sent (also in `tools/workflows/r3-audit/<lens>.md`).
Each report then had a SCEPTIC cloud session (`tools/workflows/sceptic-brief.md`) that tried to refute every finding by
measurement; their verdicts are in `PLAN-R3.md`. Coordinator notes:

- coordinator, preview d8a0992: place-change.js ok (0 leaked over 4 changes, levels remembered per place), no-compile.js PASS (0 creations at every level, 28 steps). The window move still makes one 0.35 MB buffer 'plants places' during play (made and kept).

- owner-1 (the six sound assignments swallowed by a line comment) was fixed on the development branch at 3e08dcc during the audit.

# AUDIT gpu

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

# AUDIT sim

AUDIT sim of ccr-b27f577a-uc4k9k-preview-r3 at d8a0992 (build 386: e0e2d88 plus the round-3 prompts)

Overall picture. Most of the simulation's every-cell work now sits in three places:
- sand and snow: still every cell on snow, and on about 70 % of prairie tiles;
- ground state: every cell, every run, in every place (only its marks rest);
- wind, light and flowers, every frame (light is the governor's clock, so it stays as it is).
sand-rest was merged here as a commit its own session calls "work in progress, not yet verified". I tested it: it is bit-exact in the 8 prairie scenarios I ran (the 4 new ones included). It skips 21-29 % of prairie tiles in dry weather, but only 1.5 % on snow.
The biggest exact cut left is a calm class for snow. In calm weather 89 % of snow tiles are bit-static in sand and snow. 84 % pass every exactness condition except the wind check, and 32-36 % pass a safe wind check too.
The ground state's own outputs are bit-static on 93.6 % of snow tiles but only 0.1 % of prairie tiles (temperature changes every run there). An exact skip there is not possible by construction.
The governor settles and does not swing back and forth. In 30-minute sessions with the real Governor it makes 0 changes in the last minute, and the clock reads 0.98-1.00 of true.
But in the project's own simulated phone, about a quarter of its trials of steps worth 0.15-0.35 ms are judged "saved nothing". The main cause: when the phone changes clock speed during a trial, the governor's clock reading takes 16 readings to catch up. The cheap look knobs then sink in the order, and simulation level 2 (turns of 4) becomes the normal state, as the phone showed (91 %).
- sim-3 (the flip) still waits for the phone's own 'move copies' figure.
- sim-4 (slicing the prepare frame) should now be done: that frame is the largest page-work job of a move.
- sim-5 (a 4th level) should stay deferred.

Phone figures used: tools/workflows/phone-222.txt (ms per frame at full clock, level 2, prairie) and the round-2 notes.
Container figures come from node (the real Governor and knobs.js, move-harness) or SwiftShader Chrome (tools/phys.cjs).
Scratch scripts are in /tmp/claude-0/s/841400242859/scratchpad/ (in my container):
- t/snow-calm.js
- t/rest-ab-log.js (rest-ab printing each scenario as it finishes)
- t/stage-times.js
- gov/long.mjs, gov/misjudge.mjs, gov/run.mjs, gov/govD.js, gov/govE.js
No pictures: nothing in this lens changes the look. Each finding is backed by counts and test output instead.

## sim-1 [robustness] sand-rest is in the preview as an unverified commit; my checks pass, but its gates and notes are missing
- severity: medium (process); effort: S
- files: src/gpu/wgsl/sim.js GRANULAR main/sandQuiet (about 835-913), granCell's end (bit 4), groundCell's return (bits 2/4/8); src/gpu/sim.js writeUniforms (sandCalm, SIM_REST2), step (wakeRuns), census read-back; branch tip 5c28b36 (bdab2c7 "work in progress, not yet verified" plus a census-parameter commit). There is no notes/sand-rest.md, and none of the plan's numbers (census, overhead count, still-ab, the rest-ab matrix) are written down.
- evidence:
  - rest-ab on this tree, prairie, sched=2, &nofolk, 400x200, run as two halves with each scenario printed as it finished. Every field, both copies, bit-identical. Sand tiles skipped per scenario:
    - dry: 33621 in 10 runs (20.5 % of 16384 a run)
    - diagWind: 9606 in 10 runs
    - liftDrop: 67242 in 26 runs
    - lift: 9606 in 10 runs
    - gravRelease: 0 in 8 runs
    - shed: 0 in 10 runs
    - burn: 33621 in 10 runs
    - crush: 4803 in 9 runs
    allSame true in both halves.
  - Census after the dry scenario plus 60 steps: sandSkipped 4783, sandEmpty 6086 of 16384, i.e. 29.2 % skipped and 37 % EMPTY. A second run (after 80 steps) gave 4730 skipped. So prairie meets the plan's 25-29 %.
  - Snow (gran-census, 300 steps at sched 2, storm from step 120 to 180): skipped 1.5-1.6 % before the storm, 0 % during it and up to 120 steps after it.
  - I read the skip end to end against every term of granCell:
    - neighbour cells and the upwind M sample: the 8-neighbour words, plus a step limit of < 7 cells;
    - torn crowns: crown bit and footprint wind < 7.9, or shed;
    - snowfall: cold bit, plus rain or K in the footprint;
    - loft under negative gravity: gravity >= 0 at every footprint texel;
    - fire: ground bit 2; water and ice: the water word;
    - powers: sandCalm, i.e. time, strike, lift, portal, streams, whirls, fog, heavy, gravOn and shed; bloom through rest.z;
    - G: rest.z; the foot's kick and slide trigger only scale material that is not there;
    - window moves and schedule changes: wake().
    I found no gap. Overhead on snow, where almost nothing rests: lanes 0-15 each load the tile's own word and stop (16 loads of one address a workgroup), against about 40 texture loads per cell times 64 cells. That is negligible, so no gate is needed.
- fix: before the final merge, have the sand-rest session finish what its plan asks: notes/sand-rest.md, the rest-ab matrix on desert, snow and test, still-ab, and the bit-static census on snow (my numbers in sim-2 can stand in for that census). The code itself needs no change from me.
- gain: as planned, about 0.36 ms a frame at full clock on prairie at level 2 (29 % x 0.9 x 1.40 ms, the phone's per-frame sand-and-snow cost in build 222), about 0.7 at level 1. Desert is likely similar (plan census 29 %); snow gets about 0.02.
- phone cost / risk: low. The risk is process: an unverified commit has become part of what round 3 is planned on.

## sim-2 [perf] Snow: a calm class for sand and snow (bit-exact), sized at 32-36 % of tiles now and up to about 84 % with a per-tile wind factor
- severity: high (on snow, the place with no sand rest); effort: M (tier 1), M-L (tier 2)
- files: src/gpu/wgsl/sim.js GRANULAR (main, sandQuiet, granCell's end), groundCell's return; src/gpu/sim.js writeUniforms (rest2.y spare lane), Words 'tiles: sand rest' (spare bits)
- evidence:
  - Bit-static census in the snow world (gran-census, sched 2, wind 4.7 m/s, gust 0.35; "bit-static" = L, A, M and H the same bit for bit in both copies, i.e. the last two runs stored nothing new). Share of tiles bit-static / bit-static with something lying:
    - 60 and 120 steps after load: 97.0 % and 96.7 % / 89.1 % and 88.9 %
    - during the storm (9 m/s, rain 0.004): 2.2 % / 0 %
    - 60 steps after the storm: 58.2 % / 56.0 %
    - 120 steps after the storm: 54.7 % / 52.7 %
  - Which bit-static tiles also pass each condition an exact skip needs (my snow-calm.js, same world). Conditions applied in order; share of all 16384 tiles at steps 60 / 120 / 180:
    - static with material: 89.1 / 88.9 / 88.5
    - + all 8 neighbours static: 85.5 / 84.7 / 84.2
    - + A and M exactly 0 in tile and halo: 85.5 / 84.7 / 84.2
    - + gravity exactly 1 with no side pull over the footprint: 85.5 / 84.7 / 84.2
    - + water dry, no fire: 84.7 / 83.9 / 83.3
    - + no cell above 0 degrees (nothing melts): 84.4 / 83.7 / 83.1
    - + footprint wind max x 1.35 < 6 m/s: 32.3 / 35.3 / 36.5
    - + (sand present: x 1.35 < 7) and no snowfall (rain 0): unchanged, 32.3 / 35.3 / 36.5
    Wind over the 256² map: mean 3.8-4.1 m/s, max 7.7-9.4.
  - On prairie the same census finds 45-51 % of tiles static with something lying. Almost none of them pass the wind checks: the mean wind is 5.6 m/s, and leaves lift above 6.5, ash above 6 (u itself) and sand above 7. So this class is for snow, and for calm spots elsewhere.
- What a resting snow tile must meet, term by term from granCell, to be bit-exact:
  1. Its own L, A, M and H are bit-static: a streak of 2 or more runs, so both copies hold it. Its 8 neighbours were static in their last run, so every value it reads, including mAdv's upwind sample (< 7 cells) and tHs at ±1 and ±3 cells, is what it read last time.
  2. A and M are exactly +0 in the tile and its halo: no slide memory (slideS and slideN decay as exp(-dt·2.2) and exp(-dt·1.2) and reach 0 in f16 after about 70-100 runs), no loft, no lifted water, nothing in the air. This also takes out the wind-carried flux branch (sum > 0.02), deposition, embers and powder.
  3. Slides are zero: implied by 1 and 2 while G, gravity and hold do not change. That needs:
     - rest.z (G unchanged);
     - gravity bit-identical at every footprint texel, which in practice means exactly 1 with yw = 0 (tanSnow and tanSand depend on g, so EMPTY's "g >= 0" is not enough here), and gravOn = 0;
     - if sand lies in the tile or halo, X.w (hold) unchanged. X is written by the ground state, so this needs a new ground word bit "X unchanged this run", or the class restricted to tiles with no sand in the halo.
  4. Wind cannot lift anything:
     - snow: uLift = max(uS, 0.9·clash) <= 6, where uS <= 1.35 u;
     - sand: <= 7;
     - leaves: <= 6.5 when dry and bare;
     - ash: u <= 6;
     - torn crowns: u < 8 and shed = 0.
     Tier 1 uses the bound footprint max u x 1.35 < 6 (and < 7 with sand).
  5. Nothing melts: no cell with T > 0 (ground word bit 1, which already exists).
  6. No snowfall: if any cell is cold enough for snow (bit 8, T <= 0.75), then rain = 0 and K = 0 over the K footprint (as EMPTY already checks).
  7. No fire in the tile (bit 2) and the water word dry (no water, ice or flow).
  8. No power: sandCalm as it is, plus fog, which EMPTY already excludes globally.
  9. The player's foot is more than about 5.5 m from the tile (trig 2.5 m plus kick 2.6 m plus a cell), or the player is not on the ground (U.c1.x). EMPTY did not need this; a calm tile does. Lane 0 can test it from U.foot.
  10. No wake pending (wakeRuns), and the schedule unchanged (the period enters rs and every dt term).
  dither16c keeps an unchanged value exactly (it returns x when x is already a 16-bit value), so a static tile stays bit-identical.
- fix:
  - Reuse sand-rest's word pair. Bit 4 already says "stored something". Add bit 16 "every cell stored exactly what it read": compare stored, aOut, mOut and hOut with lay[0], aC, mob[0] and the old H, all of which granCell already holds in registers. Add a 2-bit static streak.
  - Lane 0 adds conditions 1-10 to sandQuiet as a second class. The wind, gravity and K loads are already in main.
  - Tier 2: on the run that first finds a tile static, also store the tile's maximum terrain speed-up (the uS/u factor, needing 5 tHs loads a cell, once) quantised into 8 spare bits of the word. Then test wind max x factor < 6 instead of x 1.35. That would take the share from the tier-1 32-36 % toward the 84 % that pass everything else. I did not measure tier 2 directly: the 84 % is its upper bound.
- gain: sand and snow on the phone costs about 1.40 ms a frame at full clock at level 2 (5.1 ms a run; the snow figure is assumed equal to prairie's). With a skipped tile at about a tenth of a full one:
  - tier 1: 0.40-0.45 ms a frame at level 2 (0.8-0.9 at level 1) in the snow world in calm weather;
  - tier 2: up to about 1.0 ms a frame at level 2.
  Both are less in and for about 2 minutes after a storm (55 % static two minutes on).
- phone cost / risk: exact by construction, if every condition above is carried. rest-ab needs new snow scenarios:
  - a gust raising the footprint wind over the bound;
  - the player walking onto a calm drift;
  - the sun warming a slope through 0 degrees;
  - snowfall starting;
  - a slide stopping (the slide memory decaying to 0);
  - gravity easing back after a lift (texels not exactly 1).
  The worst failure is the same as EMPTY's: snow moving a run late. Never a freeze, as long as wake() and the conditions hold.

## sim-3 [robustness] Governor: trials of small steps are judged "saved nothing" about 25 % of the time, so the cheap look knobs sink and simulation level 2 becomes the normal state
- severity: medium-high (it decides how the physics feels most of the time); effort: M
- files: src/core/governor.js workSample / _work (work = busy x clock, clock = ref / lastRef, lastRef = mean of the last 16 readings), _trialWork (the saved-nothing rule: gain < max(0.08, 0.15 x guess), then gainMs learned about 0 and uselessFor doubling), _pick / _rank
- evidence: node, the real Governor and knobs.js, in tools/tests/governor.test.mjs's own phone model (DVFS levels, hold 6) with:
  - the phone's part costs: picture 6.5 + 6.2 ms per MP (11.18 at 0.75 MP), clouds 1.3 / 0.95 / 0.65 / 0.43, simulation 6.0 / 4.0 / 2.7;
  - the light reference: 0.16 ms with Gaussian jitter; frame noise 2-5 %;
  - a scene that fits under the ceiling only at the floor (extra -7 ms).
  Results, 24 seeds of 5-minute sessions per row (gov/misjudge.mjs). Steps truly worth >= 0.15 ms judged "saved nothing" / sessions ending at simulation level 2:
    - reference jitter 0, frame noise 2 %: 29 of 114 (25 %) / 13 of 24
    - jitter 7 %, noise 2 %: 33 of 130 (25 %) / 22 of 24
    - jitter 7 %, noise 5 %: 39 of 139 (28 %) / 24 of 24
    - jitter 10 %, noise 5 %: 36 of 144 (25 %) / 24 of 24
  - Breakdown at 7 % / 2 %: clouds 0>1 (truly 0.35 ms) "saved nothing" in 9 of 27 trials; plants 0>1 (0.15 ms) 8 of 26; particles 0>1 (0.2 ms) 8 of 24; far 0>1 11 of 23.
  - A traced case (seed 2): during clouds 0>1 the model's true work fell from 11.04 to 10.73 ms. The phone stepped its clock down (level 5 to 4) mid-trial, and the governor's work rose from 11.06 to 11.20. Busy jumps at once, but lastRef, a 16-reading mean, lags the clock step, so the clock reads high for about 16 frames of the 24-frame window. Savings make the phone clock down, so this bias is systematic, against the very steps being measured.
  - Shown by an A/B: in gov/govE.js, work over the trial window = ref x (sum busy / sum reference readings), i.e. clock and busy from the same frames. At 0 jitter / 2 % noise, misjudged trials fall from 25 % to 6 % and sessions at simulation 2 from 13 to 4 of 24. With 7 % reference jitter the noise of a 24-frame mean (about ±0.15 ms) still keeps it at about 24 %, so small steps also need longer or repeated trials.
  - 30-minute sessions (gov/run.mjs) at extra -3 / -5 / -7: 48 / 34 / 24 changes; 0 in the last minute; the clock read 0.976-1.001 of true; at most 7 resolution 6<>5 flips in 30 minutes. So it settles and does not swing. But at -7 it ends at "resolution 6, simulation 2, clouds 2, plants 0, far 0", with plants (0.15 ms), particles (0.2) and clouds 2>3 (0.22) all put back as "saved nothing" just before simulation 1>2 was taken. Those three alone (about 0.57 ms) would have kept the frame under 0.9 x ceiling without the simulation's step.
  - The phone held simulation level 2 91 % of the time in build 222. It was far over its ceiling then, so this does not prove the mechanism on the phone; the model shows it happens even when the scene nearly fits.
- fix:
  1. Work for a trial as a ratio of means over the same frames: ref x mean(busy) / mean(reference reading), with held readings left out of both. This is unbiased under clock steps.
  2. A "saved nothing" verdict for a step whose guess is under 0.4 ms should need two trials in a row (or one of 72 frames) before gainMs is set to the measured value and uselessFor starts.
  3. Optionally hold a trial's measurement while the phone's clock is still moving (lastRef's 4-mean differs from its 16-mean by more than 5 %).
  The knob affected most is 'simulation': with 1-2 in place it should move to level 2 only after the cheap look steps are really spent.
- gain: no GPU ms. Under a tight budget the phone would keep the simulation at turns of 2 (wind carry capped at about 20 m/s instead of 10, slides twice as often, fire stepped at 15 Hz instead of 7.5) where 0.3-0.6 ms of clouds, plants and particles can pay instead. Learned savings (the order the governor ranks by) also become about right.
- phone cost / risk: governor.test cases must stay green. My hacked govE fails the time-power cases only because it reads held readings into the mean, which a proper fix leaves out. The Quick check's "work at full clock" figures move slightly.

## sim-4 [robustness] Governor: a trial that starts right after a put-back measures its "before" over frames of the old level
- severity: low-medium; effort: S
- files: src/core/governor.js _trialWork (put-back paths call _changed('up'), so _freshFrom = frame + 8, then wait = 6), _work (`since > 0 ? ... : 24`)
- evidence: after a put-back the next decision comes 7 frames later. There since = -1, so work falls back to the last 24 frames, 18 of them at the level just undone. Trace (seed 1): plants put back at frame 163 (true work up 0.15), particles started at 170 with 'before' = mean of frames 146-169, i.e. 18 frames at plants 1 and 6 at plants 0. Its true saving of 0.2 ms read as 0.005 ("saved nothing"). The same path follows "scene changed, put back" and "late frames kept coming, put back". In A/B (gov/govD.js: no decision until 8 fresh frames) misjudged trials fall from 25 % to 21 % at 0 jitter and from 25 % to 22 % at 7 % jitter / 2 % noise.
- fix: in _updateWork, after the trial and wait checks: `if (this.frame < this._freshFrom + 8 && !saturated) return;` (or wait = SETTLE + 8 after a put-back).
- gain: removes a systematic bias against the step after every put-back. With sim-3 it matters more, since fix 2 adds re-trials.
- risk: decisions come 2-10 frames later after a put-back. governor.test passes in full with govD (38 of 38 PASS lines).

## sim-5 [perf] Ground state: the remaining every-cell stage. It is bit-static on 93.6 % of snow tiles but 0.1 % of prairie tiles, and an exact skip is not possible by construction
- severity: medium; effort: M (snow only)
- files: src/gpu/wgsl/sim.js GROUND / groundCell (the T update near 1330-1340; marks rest at 1460)
- evidence:
  - Census of S and X the same bit for bit in both copies (snow-calm.js): snow 93.6-93.7 % of tiles; prairie 0.1 %. Prairie with only T ignored: 99.2-99.6 %. So on prairie T alone moves, every run, nearly everywhere.
  - Cause, from the code: `T += (Tsun - T) * (1 - exp(-dt * (0.25 + 0.01 u) * ...))`. u is the wind, which changes every frame through gust noise. Tsun follows the cloud shadow K.y, which moves every 4 frames. On snow, Tsun's sun term is scaled by 0.15 and T sits below 0 near its target, so the f16 store absorbs the changes. On sunlit prairie it does not.
  - Phone (build 222): ground state 0.65 ms a frame at full clock at level 2 (2.6 a run); about 0.5 after the marks rest.
- fix: a bit-exact skip would need the wind and K footprints bit-identical to the last run, which never holds (gust noise). Two options:
  - Leave it. Recommended unless snow sessions show it on the phone.
  - A coarse class for snow only: a tile whose S and X were static for 2 runs, with no fire, water, power or marks in its halo (the existing words), is worked every 2nd run. Cost: on resting snow tiles temperature follows wind and cloud shadow one run late (8 frames at level 2). Fire, water and powers still wake it at once through the words.
- gain: coarse snow option about 0.2 ms a frame at level 2 (93 % x 0.5 x 0.5 ms, less the overhead); nothing on prairie or desert.
- phone cost / risk: it is not bit-exact, so rest-ab cannot gate it. It needs a look at snow melt and fire on snow, and an owner-visible check that nothing seems frozen.

## sim-6 [perf, hitch] sim-4 re-checked: the prepare frame is now the largest page-work job of a move. Promote the slicing
- severity: medium (in flight a move comes every 5 s); effort: M
- files: src/world/stream.js prepare 245-262 and movePlants 266+; src/main.js followWindow 318-352 (`stream.prepare(map, wx, wz); return;`, one job on one frame)
- evidence (move-harness.mjs, 12 moves, quiet container):
  - --nowarm (as the game runs, since lifecycle took the warm-up out of loading): move frame mean 3.8 ms, max 6.7; prepare frame mean 3.9, max 6.3; first three moves: prepare 9.1 / 5.4 / 5.9 ms, move 8.6 / 6.7 / 5.7 ms; frames ahead median 2.1, max 4.7.
  - With the harness warm-up: move frame mean 3.5; prepare mean 3.5, max 6.4.
  Round 2's audit had the warm prepare frame at 2.9 ms mean. lifecycle found its cost comes back on every move with new tiles (V8 recompiles movePlants' per-call closures), so no warm-up can remove it.
  On the phone (2-4x node): about 8-16 ms of page work on one frame per move, on top of about 4 ms of normal page work, while the GPU is at work 24 of 33 ms (phone-222). The game's own rule for a late frame (page + GPU > about 31.5 ms) is then likely met on the prepare frame of most moves in flight.
- fix: as round 2 proposed: a cursor per kind and source in movePlants, `until = now + AHEAD_MS`, output arrays made once, followWindow calling it like stream.ahead. Output byte-identical (move-harness --check).
- gain: takes the 8-16 ms page-work spike out of every move, which is a likely late frame every 5 s in flight. No GPU ms.
- phone cost / risk: the move happens a few frames later. --check guards the bytes.

## sim-7 [perf, hitch] sim-3 (the flip) re-checked: unchanged, still waiting for the phone's own copy time
- severity: medium (in flight); effort: M-L
- files: src/gpu/sim.js shift 494-560
- evidence:
  - The fields are unchanged: 13 at 1024², 92 B a cell (L, D, H, V, F, S, X, A, M, G, E, B, Gr), plus wind, grav, cover, K, Sh, C and the stills through scratch. About 230-240 MB copied a move.
  - move-harness, last move frame: 75 writeTexture (15.78 MB), 49 copies, 4 submits, 4 timestamp writes and 1 resolve. lifecycle's stamps are in.
  - The game marks `move copies: X ms shifted, Y ms back` a few frames after each move. No phone report has carried it yet. SwiftShader's numbers mean nothing for the phone.
- fix: decide from the owner's next Quick check:
  - if Y (the copy back) is 3 ms or more on a move frame, do the flip: mirrored per-cycle bind groups through one sim.groupIndex getter, C (the cloud slabs) kept on copy back, and the stills given second copies;
  - if X + Y is under about 2 ms, drop it.
- gain: about half the bytes of every move frame (about 240 to 120 MB). Phone ms unknown until then.
- risk: as in round 2: every per-cycle bind-group user (engine, plants, folk, sim, keepReady, _restore).

## sim-8 [perf] sim-5 (a 4th simulation level) re-checked: keep it deferred
- severity: low now; effort: M
- evidence:
  - With sand-rest, period 8 for sand and snow saves about 0.5 ms a frame on prairie (1.03 a frame at period 4 halved) and about 0.7 on snow. Ground state at 8 saves about 0.25.
  - The physics costs found by round 2's sceptic stand on the merged code: settleOf at period 8 returns 1.6 times the lifted water; fire at 3.75 Hz; wind carry capped at 5 m/s.
  - sim-3 above shows the governor already takes simulation steps before cheaper look steps under a tight budget. A level 3 with loss 10-15 would very likely become the phone's normal physics.
- fix: none now. Revisit after sim-2, sim-3 and the next Quick check. If built, period 8 for sand and snow only, with water's settle share made period-aware.

## sim-9 [perf] Where the simulation's time goes now (per-stage estimate, phone ms a frame at full clock, level 2)
- severity: info (for planning); effort: none
- evidence: build 222's phone figures, minus each round's measured or estimated saving. Per stage: build 222 / now on prairie / now on snow / does it still work every cell every run?
  - sand and snow: 1.40 / about 1.03 (sand-rest 29 %) / about 1.38 (1.5 % rest) / yes, except EMPTY tiles
  - ground state: 0.65 / about 0.5 (marks rest) / about 0.5 / yes (sim-5)
  - water depth: 0.75 / about 0.05 (dry tiles 93-97 % at rest) / about 0.1 (dryShare 89 % in the snow census) / no
  - water flux: 0.16 / about 0.05 / about 0.05 / no
  - wind (256², every frame): 0.25 / 0.25 / 0.25 / yes
  - light (512², every frame, the clock): 0.16 / 0.16 / 0.16 / yes (must stay)
  - flowers (period 4): 0.16 / 0.16 / about 0.16 (not checked) / yes
  - the rest (fine 0.08, particles 0.09, clouds 0.06, grass/flowers/giants near 0.08, cover 0.04, gravity 0.03, probes 0.07, rain 0.01): 0.46 / 0.46 / about 0.4 / mixed
  - total: about 4.0 / about 2.7 / about 3.0
  At level 1 (turns of 2), add about 1.5 on prairie and 1.9 on snow. So most of the simulation's remaining ms is sand and snow on snow (sim-2) and the ground state (sim-5), then the every-frame trio.
  I tried to time each stage in SwiftShader (stage-times.js). GpuTimer drops any pass over 1000 ms (`d < 1000`), which takes out exactly the big stages there, so those numbers are not used.
- fix: none. For measurement: the Quick check's census line could also print the snow calm share once sim-2 lands.

## Checked and left out
- The governor's hold rule against a power slowing the reference stage (HOLD_MAX 240, then it accepts): with light as the reference it is moot. LIGHT reads only H, Sh and X at fixed offsets and no power term, so the time power cannot slow it. A 20 s time power in my model fooled the governor only because the model slowed the reference by hand. (A cleanup only: the hold may now be dropped, which would remove its rare false holds.)
- Place changes: lifecycle builds a new Governor with a fresh calibration per place; the "remembered levels" checks pass.
- Clock steps (slow drift 1 > 0.55 > 1): governor.test reads 0.991-1.009. The steps matter only for trials (sim-3).
- sand-rest's overhead on snow: 16 loads of one word a workgroup. No gate needed.
- A prairie calm class for sand, leaves and ash: 45-51 % of tiles are static with something lying, but the mean wind of 5.6 m/s (x 1.35 = 7.5) is over every pickup threshold. About 0.
- Bit 4 in sand-rest makes every non-empty cell do a workgroup atomicOr where before only snow cells did. It is small against granCell. I did not measure it on the phone; a subgroupOr could replace it if a phone trace ever shows it.
- governor.test.mjs on this tree: 38 of 38 PASS lines.

# AUDIT look-near

AUDIT look-near of ccr-b27f577a-uc4k9k-preview-r3 at d8a0992 (e0e2d88 + the r3 prompts; build 262 in this shallow-free container)

Overall: near the ground the merged build looks good at 2 m in all four places. Grass, flowers, sand ripples, ice, pond and oasis edges, smoke wisps, house shadows and the trodden yards all read well. village-grass works: no clumps stand on yard or path cores. What breaks the look is mostly at seams and hand-overs. (1) The giant-flower square snaps by 21 m tiles, so the opening view's sunflowers grow and shrink in bands when you turn by a tenth of a degree. (2) The drawn tall grass ends in a straight "hedge" line, because the painted grass beyond it is about a third darker. (3) Between 8 and 22 m up, the drawn plants shrink away and the giant fields turn into flat paint pancakes (the dandelion field reads as a white pond). Then come cheap, clear defects: tree roots poke out of the ground as dark spikes at every pine, palm and thorn foot; the moved snow home village has 63 pines and 63 junipers on its yards and paths; green crop fields are now flat striped paint up close; junipers and pines carry no snow on a snow-covered floor. Last, the sharpen measurably raises shimmer in the distant grass band. Every fix below costs nothing on the phone or saves a little. None needs a knob except where noted.

All pictures were taken at the phone's own sharpness: --w 2746 --h 1093 with &res=6, a 1373x546 picture (0.75 MP) with the sharpen on, as on the phone. Some are at 1373x546 &res=6 (said where). Paths are under /tmp/claude-0/s/462867247994/scratchpad/shots/ (in the auditor's container). My scratch tests are in /tmp/claude-0/s/462867247994/scratchpad/t/ (near.js: stills at chosen heights with ?v=name:x,z,yaw,pitch,dist,H; popt.js: finds a square snap; vtrees.js: trees on village rows; probe.js: map values at a point). The scratch experiment build (roots lowered) is in scratchpad/exp/. The full report file is /tmp/claude-0/s/462867247994/scratchpad/AUDIT-look-near.md. Nothing in the repository was changed.

## look-near-1 [quality] The giants' square snaps by a whole 21 m tile: in the opening view the sunflowers grow and shrink in bands on a 0.1 degree turn or a step
- severity: high (the game's first view, prairie start looking at the sunflowers); effort: S-M
- files: src/gpu/flowers.js:484-490 `_square` (the centre is tile-snapped: tx = floor((cam + look*ahead)/tileM)); src/gpu/wgsl/sim.js:2212-2215 (flowersNear: `mid` from the snapped `sq`, scale *= smoothstep(0.5, 14.0, rim) for giants); src/gpu/wgsl/painted.js:878-880 (inSquare from the same snapped F.flora[6])
- evidence: scratch popt.js scans the yaw at the start (1536,1560) and finds a snap between yaw 0.694 and 0.696 (0.11 degrees). mid2 goes from (1541.2,1520.4) to (1562.0,1520.4), one tile of 16 x 384/295 = 20.8 m. Pictures: popg-before.png and popg-after.png; the crop is popg-crop.jpg (top: before, bottom: after). The right third of the sunflower field switches between a flat taper and full-height heads, and heads across the field change size. In image rows 400-450 (the field's band), the share of pixels that change by more than 40 is 4.2 % and 16.8 % on the snap, against 0.9 % and 10.9 % for a 0.002 rad turn with no snap (bg-a/b.png). Every other band is equal to that baseline. The giants' rim fade is 14 m, shorter than the 20.8 m jump, so the jump shows. The tall grass (7 m tiles, 9 m fade) passes the same test with no excess change at all (popr-* vs br-*), and so do the small flowers (7 m tiles). The centre is put 44 m ahead in the look direction, so turning on the spot moves it too: a half turn crosses about four tiles.
- fix: measure `rim` (sim.js flowersNear and painted.js inSquare/atFeet) from a continuous centre, cam + look*ahead and not snapped, sent beside the snapped tile origin (one more vec2 in sim.flora2 / F.flora). Make the giants' fade at most half minus one tile (83 -> 62 m), so the smooth square always lies inside the snapped tiles. The tile list in `_square` stays as it is. Alternatives: widen the giant fade to more than 21 m, or ease the centre over about 0.5 s.
- gain: the start view stops "breathing" when you turn or walk. The same fix covers walking, since a step can cross a tile too.
- phone cost / risk: 0 (a few ALU in a stage of about 16k giant cells). The giants are drawn about 20 m less far ahead, so a little fewer vertices. Check views-prairie start/sunflowers/dandelions/daisies, and air-flowers' flowers-live counts.

## look-near-2 [quality] The drawn tall grass ends in a straight hedge line: the painted grass beyond its square is about 33 % darker than the blades
- severity: high (any walk in the prairie's tall grass, and the start meadow toward the west and the sun); effort: S
- files: src/gpu/wgsl/painted.js:706-747 (tall grass from afar: gc = mix(F.grass[0], F.grass[1], dry) ...; gc *= 1 - 0.42*smoothstep(0.3, 9, rim3) inside the square only); src/gpu/flowers.js (blade colour and light: skyL etc., line ~301); src/gpu/wgsl/sim.js:2314-2317 (grass height ramps to 0 over the last 9 m of the square, a Chebyshev square, so the far edge is a straight line across the view)
- evidence: pr-tall2.png (1250,1560, yaw -1.2, eye 2.2 m) with the crop tall2-edge.jpg, and pr-sun2.png (start, toward the sun) with sun2-edge.jpg. Bright lime 3D grass stops on a ruler-straight horizontal line about 55-60 m ahead (22 m ahead + 38.75 m half square), and flat, darker, bluer green continues beyond. Measured just inside and just outside the line, mean over 1000 px of width: tall2: drawn RGB (145,167,79), luma 156; painted (92,113,67), luma 105 (-33 %). sun2: drawn luma 169, painted 144 (-15 %). From 10-14 m up the same mismatch draws a round "lawn" around the eye (pr-s10-h.jpg, hs-sheet.jpg middle).
- fix: beyond the square (rim3 < 0) and at grazing views, raise the painted tall grass toward the blades' mean lit colour. For example, gc *= mix(1.45, 1.0, smoothstep(0.08, 0.45, view.y)), with the factor matched by measuring the drawn and painted luma as above on 3-4 views (into the sun, away from it, low sun, straw-dry grass). Better: work out the factor from the same sun and sky terms the blade shader uses (translucency included), so it holds at every sun height. Optionally break the straight edge: jitter rim3 by a 5-10 m noise in both the grass stage and painted.js (both read the same F.flora[7]), so the edge is ragged.
- gain: no hedge line around the player in tall grass; the grass field reads as one field to the horizon.
- phone cost / risk: 0 (a few ALU on prairie ground pixels). Make sure the far (beyond the window) grass colour, which far-flight/look-far tuned from 300 m, does not change: gate the factor by view.y and px < ~1 m.

## look-near-3 [quality] Lifting off (eye 8 -> 22 m): the drawn plants shrink to a disc around you, and the giant fields become flat paint pancakes (the dandelion field reads as a white pond)
- severity: medium (every take-off in the prairie; seen from 10-30 m for as long as you stay low); effort: S (paint), M (hand-over)
- files: src/gpu/flowers.js:524-527 (low = 1 - (above-8)/14: every square shrinks with the height, and all go at 22 m); src/gpu/wgsl/painted.js:808-812 (giant colours from afar: dandelion c0 = (0.90,0.92,0.95), headsShow 0.42-0.88, cover up to 1 with a hard rim)
- evidence: (a) vp-near.png (villages-view near, 28 m up) and vp-near-disc.jpg: a hard-edged, flat white-grey ellipse about 100 m across lies beyond the village; the chimney smoke rises into it. It stays with clouds, folk and plants switched off (blob-ab.jpg, blob-ab2.jpg). Picking its pixels (near.js &pick) lands at (1827,1692) to (1870,1640), where the map says bloom 255, bloomKind 1: the giant dandelion field (GIANTS 1830,1700). From above it reads as a pond or a snow patch. (b) The sunflower field: from 30 m a flat yellow mat with dark-green speckle (pr-s30-sun.jpg). At 10 m, 3D heads in the middle and flat yellow at both ends (pr-s10-sun.jpg, hs-sheet.jpg at 14 m). (c) The tall-grass disc at 10-14 m (look-near-2). Going from 21.5 to 22.5 m, where the squares switch off, changes only 2.3 % of pixels: not a pop, so the issue is the look in between, not the switch.
- fix (paint, zero cost): dandelion clocks are see-through. For kind 1 from afar, cut cover to about 0.5 and the head share to about half, take c0 to about (0.78,0.80,0.80), and let the stems' green through. For all giant kinds, keep a ragged, thinner rim even from above (the rimN term already exists: give it more weight when view.y > 0.3). (Hand-over, optional and with a knob: shrink the grass and flower squares with height more slowly, for example low from 8-30 m, under the plants knob, since it costs vertices.) look-near-2's colour match makes the disc much less visible on its own.
- gain: no white pond or flat yellow pancake in the first take-off; a smoother 10-30 m view.
- phone cost / risk: paint 0. A longer hand-over costs vertices while flying low: put it under the plants knob (it owns these squares).

## look-near-4 [quality] Tree roots poke out of the ground: dark spikes and whiskers at the foot of every pine, palm and thorn tree
- severity: medium (the snow world and its forest especially: high-contrast dark spikes on white, many trees in every view; desert palms and prairie thorns too); effort: S
- files: src/gpu/plants.js pine() :115-118, palm() :41-45, thorn() :143-147 (each root's top vertices a, b sit at y = +0.12 m and run down to -1.1 m at about 1 m out, so on any slope, or where the drawn land lies a little below the tree's sampled foot, the root's upper triangles stand above the ground)
- evidence: sn-s2.png, crop sn-s2-foot.png: 1-px black lines and brown slivers 0.5-1 m long beside every trunk foot at the snow start. foot-ab.png shows the same with ?sharpen=0, so the sharpen is not the cause. At street level in the snow forest (sv2-sheet.jpg, top: near.js at 1676,1257 yaw 2.356): every trunk stands on 1-2 m dark "spider legs". **Scratch experiment** (scratchpad/exp, the same tree with only the pine roots' a and b moved from y = 0.12 to -0.3, built and served on another port): roots-ab.png, left as built, right with the change: the black lines and brown slivers are gone; the trunk stands clean on the snow.
- fix: start the roots below the ground (a and b at about -0.25 m, c and d a little lower to keep the shape) in all three meshes. They only need to show when a tree is pulled out, and it still lifts with its roots.
- gain: clean tree feet everywhere.
- phone cost / risk: 0 (the same vertices). Check lab-grass (crush/lift) and the black hole's pull: roots should still show on a pulled tree.

## look-near-5 [quality] The snow home village stands in the forest: 63 pines and 63 junipers on its yards, paths and paddocks (trees are never kept off village ground)
- severity: medium (the snow world's only nearby village, about 530 m from the start; snow-valley moved it from (1298,1931) to (1696,1277), into the pines); effort: S-M
- files: plants are scattered at map build (src/world/scatter.js; snow.js:396-400); villages are planned later (src/game/folk.js _plan/_homeSpot). Nothing removes plants from the village rows: village-grass does it for grass and small flowers only (src/gpu/wgsl/sim.js VILLAGE_ROWS).
- evidence: scratch vtrees.js counts tree instances inside the home village's ground rows (strength > 0.5, within 300 m), with yards tested as their ellipse and other rows as their rectangle less its soft rim. Snow: pine 63 (yard 41, path 17, paddock 5) and shrub 63 (paddock 35, yard 15, path 13). Prairie: 4 thorn trees in fields. Desert: 12 palms in desert gardens (plausible: date palms). Picture: vs-near.png (villages-view snow near, 1373x546 res 6): the two houses and the road are crowded by pines, trees stand along and on the road, and the snowy paddock is dotted with dark junipers.
- fix: when a village's rows are written for a window (village awake or planned, and on each window move), mark the plant instances that fall inside yard, path, field or paddock rows (and within a few metres of a house) as size 0, once, on the CPU. Plants.movePlants already rewrites the instance buffer on a window move, so do it there or right after, with the uncut rows from engine.folk.ground. Keep desert garden palms. Optionally let a few trees stand at the edges of pastures.
- gain: the snow village reads as a village in a clearing; no trees on roads.
- phone cost / risk: 0 per frame. A few ms of CPU on a window move or village wake, sliced or in the worker if it grows. It must not run per frame. Coordinate with whoever owns plants.js / movePlants.

## look-near-6 [quality] Green crop fields are flat, blurry striped paint up close (village-grass made them bare)
- severity: medium (the prairie home village has 20 green crop and 11 ploughed rows; you walk past them on the way from the start); effort: S
- files: src/gpu/wgsl/sim.js VILLAGE_ROWS villageAt: kind 1 -> wheat (3D straw stalks), kind 4 -> pasture (short), every other kind -> bare (no clump), green crop (2) included
- evidence: turn-crop.jpg (near.js 1660,1575 yaw 0, eye 2 m, 1373x546 res 6): the field on the left is a flat carpet of soft green stripes. Next to it, grass and wheat stand in 3D, so it reads as a painted floor. rows.js confirms the field under the camera is kind 2, green crop (1622,1572, 35 x 79 m). Before village-grass, tall grass grew through it (wrong, but 3D).
- fix: treat green crop like wheat in villageAt (a third channel or a flag): keep the clumps, but only on the field's rows (cull clumps whose across-row phase fract(across / rowSpacing) falls between the rows, with the same row spacing FIELDS paints), green (dry 0.1), 0.35-0.5 m tall, no seed heads. Paddock (7) could be pasture-short rather than bare. Ploughed (3), paths and yards stay bare.
- gain: crops that stand in rows at street level, and match the painted stripes from the air.
- phone cost / risk: about 0: fewer clumps than before village-grass (half the cells are culled between rows); same stage and mesh. Re-run tools/tests/village-grass.js (its "on core" counts change on purpose for kind 2).

## look-near-7 [quality] On the snow world's floor, junipers and pines carry no snow while the ground is white: junipers read as flat dark tents lying on the snow
- severity: medium-low (the snow start and every snow walk); effort: S
- files: src/gpu/plants.js:376 (pine boughs) and :390 (juniper): snow = ... * (1 - smoothstep(-3, 1, S.y)), keyed on the simulated temperature only. The plants VS already samples P = tPaint (line 292), whose .y is the painted snow cover.
- evidence: probe.js at the snow start (1392,1716): sim temperature S.y = 0 deg C and paint snow = 230/255. At (1010,2240): 0 deg C, paint 229. So the snow factor is at most 0.16, and only on the tips where tone > 0.86: effectively none. Pictures: sn-pines2-h.jpg (flat dark green 3-tier pyramids, up to 2.5 m wide and 0.6 m high, lying on white snow, no snow on them) and sv-sheet.jpg (middle, from 10 m: dark flat polygons scattered over the snow). snow-valley's notes call the forest below 70 m snow-free "by design" for the far crown wash; but the ground there is white, so the near plants contradict it.
- fix: snow on plants = max(the cold term, smoothstep(0.5, 0.9, P.y) * (1 - X.x char)) for junipers (more) and pine tips (less). It is zero cost, since P is already read. If the "green valley floor" is the intent, the alternative is to take the paint's snow off the floor, which is a much bigger change.
- gain: junipers read as snow-covered mounds, pines as dusted; the floor matches its trees.
- phone cost / risk: 0. Fire and melting change the sim's fields, not the static paint, so gate by alive/char as above. The look-far lead about meanC's snow share should be decided together with this.

## look-near-8 [quality] The sharpen (0.07 at levels 5-6) raises frame-to-frame shimmer in the distant grass band by about 17 %
- severity: low-medium (the owner was told to watch for it; the phone sits at levels 5-6 about 92 % of the time); effort: S
- files: src/gpu/wgsl/post.js (CAS on tonemapped taps), src/gpu/engine.js p[6] (`?sharpen=`, default 0.07)
- evidence: prairie start at eye 2 m, three stills with the camera moved 0.04 m twice, at res 6 and 2746x1093 (shA-a/b/c.png with the default; sh0-a/b/c.png with ?sharpen=0). Mean |luma change| between frames: near grass 22.5 -> 24.4 (+8 %); the 30-80 m grass band (rows 480-600) 18.3 -> 21.4 (+17 %); pixels changing by more than 32: 26.0 % -> 29.7 %; high-frequency energy of the near grass +30 % (9.2 -> 12.0). The sharpen package's own notes said shimmer could not be judged from stills. This sub-pixel move method is a cheap proxy that can be re-run. Caveat: these come from the read-back presenter, where the taps fall between texels; on the phone the post pass runs 1:1 and the browser stretches it.
- fix: either lower the default to 0.05, or make the limiter stricter on busy texture: amp = clamp(min(mn, 1 - mx)/mx)^1 instead of sqrt (ridges and edges keep the most, grass loses the most). Judge with the method above plus ridge crops. Keep ?sharpen= for the owner's taste.
- gain: less shimmer in the grass at a tiny loss of crispness.
- phone cost / risk: 0 (one fewer sqrt). The owner's Quick check may settle it first.

## look-near-9 [quality, minor] Thorn trees stand in prairie fields (4 near the home village); folded into look-near-5's fix
- severity: low; effort: (same as 5)
- evidence: vtrees.js prairie: thorn in crop 1, pasture 1, ploughed 2.
- fix: as look-near-5.

## Checked and fine (one line each)
- villages-look shadows: houses, people and animals cast shadows away from the sun at noon (vp-near-h.jpg) and at low sun (vpl-near-h.jpg, sunel 0.25), with no floating or sunk patches seen. In tall grass they show only between blades (known, in its notes).
- villages-look smoke: near plumes are faint wisps that fade into the sky; no pillars.
- villages-look fields: whole rectangles from 28 m, no grass strips through wheat.
- village-grass: yards and paths are bare dirt at street level, with the soft mottled edge (turn-crop2.jpg); wheat stands even.
- Pop when the tall-grass or small-flower square snaps by a 7 m tile: no change above the camera-motion baseline; the 9 m rim fade hides it.
- The 22 m switch-off of all drawn flowers and grass: 2.3 % of pixels change from 21.5 to 22.5 m (only the paint's texture on the sunflower mat). Not a pop.
- Water edges: prairie pond from its bank and toward the sun, and the desert oasis edge with reeds, read well. Snow lake ice cracks read well.
- Desert sand ripples at 2-3 m are crisp, with the shadow lying on them; the oasis palms at 10-30 m are fine apart from the uniform lawn under them (part of look-near-3's 10-30 m look).
- The grey test place at 2, 10 and 30 m: clean grid, no errors.
- The blue ring in the grass is the chosen power's ground mark (groundMark), by design.

## Refuted or left out
- A white "cloud" over the prairie village at 28 m: it is the giant dandelion field (look-near-3), not a cloud, fog or water.
- Folk frustum-cull pops while turning: my cull and nocull pictures differ, but by the folk's own random moves (the village life is not seeded in my scratch test), so this proves nothing either way. villages-view (seeded) is the right test, and the villages-look session ran it (106-163 px, label only).
- The black whiskers at trunk feet are not the sharpen (identical with ?sharpen=0); they are look-near-4.

## Ranking by what the owner would notice on the phone in the first five minutes
1 (start view sunflowers breathing), 2 (grass hedge line), 3 (take-off pancakes), 4 (roots, very visible in snow), 5 (snow village in the forest), 6 (flat crop), 7 (snowless junipers), 8 (shimmer), 9.

# AUDIT look-far

AUDIT look-far of ccr-b27f577a-uc4k9k-preview-r3 at d8a0992 (build 262)

Overall: from the air the merged build holds together well in all three worlds. The desert at 300 m, 1000 m and the ceiling looked right. Sunset from the ground looked right. Far villages at 3-5 km read as specks with smoke. At the world's rim, from 1400 m with clouds off, there were no stripes. I found no seam at the window edge on the prairie at 300 m, before or after a move. What the owner will notice most when flying:
1. In the snow world, the "comb" on the valley walls from 250-300 m. It is confirmed as the snow's share of the fall-line streaks, and a one-line change removes it (pictured below).
2. On the prairie, the creek stops dead at the window edge. Beyond it the coarse world has the creek's bed and its line of trees, but no water.
Two round-2 proposals did not hold up when I measured them:
- snow-valley's look-9 change (snow share in meanC from cold*0.12 to 0.3) changes nothing measurable from 300 m.
- look-7's cloud holes are not lost history: every pixel holds 8 marches at clouds levels 2 and 3. At level 2 I counted 0 pinholes.
The prairie start sits under a cloud, so 3 of 5 spots I sampled at 1000 m are inside it (flat grey). That is the cloud-height question, which waits on the owner; I left it alone.

All pictures are 1204x540 on the software GPU. Most are ?nogov&clouds=2 (the phone's clouds level). The A/B stills hold the game and draw a fixed number of frames by hand: my scratch copy of still-ab.js takes views from the URL. A/B variants were built in a scratch worktree, served on 8081, against dev on 8080. The worktree also has debug output modes on the reserved slot F.worldx[0].y. Picture paths are in my container, under /tmp/claude-0/s/206109732826/scratchpad/p/. The full report is /tmp/claude-0/s/206109732826/scratchpad/audit-look-far.md.

## look-far-1 [quality] Snow valley walls from 250-300 m: the comb is the snow's share of the fall-line streaks. Fading it by pixel size removes it
- severity: high (the first thing seen on taking off in the snow world, on both walls); effort: S
- files: src/gpu/wgsl/painted.js:675, `snowCover`. The term is `(streak - 0.5) * 0.32 * faceS`. `streak` is read at 626-632: two textureSampleLevel calls, 9 m across, 70 m along the fall line.
- evidence:
  - A/B, same still, snow start, 250 m up, looking down (pitch 0.85), and two 300 m views. Base: p/comb/base-*.png. Variant with only this term faded: p/comb/var-*.png. 2.6 % of pixels change, all on the walls.
  - Crops at 2x: p/comb/crops-d250.png (top: right wall, base on the left, variant on the right).
    - In base, every snow patch on the walls has a combed, scratched edge: rows of thin white teeth about 2 m apart, running down the slope.
    - In the variant the same patches have clean, soft-edged outlines.
  - The 300 m look-out view shows the same on the right wall: p/comb/cmp-o300.png, base on top.
  - This confirms far-flight's diagnosis (streak = 0.5 removed the comb) and narrows it to the snow's share.
  - Fading the rock's share as well (rock *= 0.62 + 0.6 * streak, line 656) made no visible difference at 250 m (p/comb/crops2-d250.png). Leave the rock streaks alone.
- fix: line 675: `(streak - 0.5) * 0.32 * faceS` -> `(streak - 0.5) * 0.32 * faceS * (1.0 - smoothstep(0.2, 0.5, px))`.
  - From the ground and up to about 100 m, px is under 0.2, so the gullies are kept where they read as gullies.
  - Optional free saving, exact because the weight is 0: at line 627, `(L.y > 0.0 && slope > 0.6)` -> `(L.y > 0.0 && slope > 0.6 && px < 0.5)`. Snow-only steep pixels beyond 0.5 m/px then skip the two streak reads; rock pixels still take them.
- gain: the walls read as patchy snow on rock, not combed. Both edits cost nothing.
  - The optional gate saves 2 of about 27-46 texture reads on far snowy steep pixels (the snow terrain at 300 m is 27 reads/px in the window: far-flight's ground-gates table). That is about 5 % of the terrain fragment's reads there. On a 300 m snow view, where walls are a large share of the screen, I estimate 0.03-0.1 ms on the phone. This is an estimate from read counts, not measured.
- phone cost / risk: none. Snow patch edges on walls far off become a little rounder and blob-like, as the variant crops show.

## look-far-2 [quality, seam] The prairie creek ends at the window edge; beyond it the coarse world has its bed and its trees, but no water
- severity: medium (seen whenever one flies along the creek at 200-400 m, about 400 m from the start); effort: M
- files: src/world/stream.js `packWorld`/`shoreCode` (300-339) read `d.layers[k*4+3]` of the coarse world as built (map.js:67). The coarse world's own build (the prairie world generator) has no water along the creek.
- evidence:
  - views-water creekedge (prairie, 250 m): p/water/w-creekedge.png and its crop p/water/crop-edge.png.
    - The creek is a thin cyan zig-zag line (3 m cells) that stops abruptly about 400 m ahead.
    - Past that point the row of trees that lines it carries on toward the horizon, along a dry groove.
  - Debug still of the same view (red = beyond the window, green = water depth read by the shader): p/water/cmp-edge.png. The green line ends exactly where the red begins. Beyond, Vw.w = fw.water = 0 along the creek's line.
  - The coarse world map (node tools/mapview.mjs prairie out.png world, crop p/water/world-home.png) shows why: the creek's channel runs south out of the home map as a grey groove with no blue in it. Only ponds and lakes have water in the coarse world.
- fix: give the coarse world the creek's water at load time, so shoreCode's 1-cell stream path ("a stream one cell wide keeps about the width it has", painted.js:84) draws it beyond the window. Two possible ways:
  - (a) in the prairie world generator, lay a shallow depth (about 0.2-0.5 m) in the coarse cells along each kind:'creek' source's channel down to where it joins a river or pond;
  - (b) in the coarse build, mark a coarse cell wet when the channel's carved depth there passes a threshold.
  - Check with views-water creekedge and creek300, and tools/coarse-match.mjs (the window and the coarse world must still agree at the edge band). Check the snow world's home stream the same way: snow-rivers.js has a separate point ground.
- gain: rivers and creeks run on past the window edge instead of stopping, while flying.
- phone cost / risk: 0 ms per frame (load-time data). Risks:
  - The coarse world's water feeds the far land's shore darkening and the shapes' shoreK (painted.js:126-129), so the banks change a little beyond the window.
  - The villages read the coarse world (villages.js:39) for dry spots, so check that village placement does not change, or update home-hash on purpose.

## look-far-3 [quality] look-9: snow-valley's proposed meanC change (snow share cold*0.12 -> 0.3) does nothing measurable. The dark-mat gap lies elsewhere
- severity: low; effort: S (to drop the proposal) / M (a real fix, if wanted)
- files: src/gpu/wgsl/painted.js:984 (meanC), 978-983 (gapC/aslant, covMeanA)
- evidence: far-forest.js (snow start, 300 m, look out, views all/nocrown/noplants), dev against the variant with 0.3. My scratch analysis (t/ffstat.py) measures luminance on the pixels the wash changes by more than 30.
  - dev (0.12): 35,543 wash pixels; with wash 99.1; trees only 142.9; wash only 100.3; the drawn trees' own pixels 118.0.
  - 0.3: 37,055 wash pixels; with wash 100.4; trees only 142.7; wash only 102.9; drawn trees 117.6.
  - The forest gets 1.3 lum lighter, against a gap of 19 lum to the trees drawn one by one. The pictures cannot be told apart: p/ff/cmp.png, dev on top, 0.3 below.
  - Why: snowy pine crowns near the eye carry only about 6 % snow on average. Their tops take snowy*0.75 at most, and over a dome crown the smoothstep on n.y averages 0.13 (my Monte Carlo), so 0.45 x 0.13 = 0.06. The far mean's 0.12 is already above that.
  - The darkness from 300 m comes from two things: covMeanA's aslant term turns the gaps into crown colour seen side-on (F.crown*0.75), and the leaf colour is multiplied by 0.85.
  - Note: in this view the forest below the start reads as a forest of dark pines, not a smear (p/ff/base-all.png).
- fix: do not ship the 0.3 change. If the owner finds the forest too dark, the lever is the aslant gap colour in cold places: the sides of snowy pines, like hiC's mix(1.0, 1.4, cold*...), instead of F.crown*0.75. Match it against the drawn trees' 118 with ffstat. I did not test this.
- gain / phone cost: none / none.

## look-far-4 [quality] look-7 cloud holes, measured as PLAN-R2 asked: the history is kept everywhere and the pinholes are gone at level 2. Level 3 is grainier
- severity: low; effort: none (close look-7)
- files: src/gpu/wgsl/clouds.js CLOUD_RESOLVE / CLOUD_MARCH
- evidence:
  - cloud-history.js, prairie, 300 m, after 40 frames:
    - ?clouds=2: counts [0,0,0,0,0,0,0,0,100,0] (100 % of 480x216 history pixels hold 8 marches, meanDyn 0).
    - ?clouds=3: the same.
  - Pinholes, counted on its picture (sky region 1000x250: pixels inside cloud, 7x7 mean blueness under 25, with blueness more than 30 above that mean): 0 at level 2, 3 at level 3.
  - Crops at 3x: p/hist/c2-crop.png and p/hist/c3-crop.png.
    - Level 3's big cloud has a mottled, cauliflower-grained body, a ragged edge, and two single sky-blue dots near its top.
    - Level 2 is smooth.
  - So whatever made the audit's holes is not lost history. On this build they show only at level 3, which the governor takes last (loss 5).
- fix: close look-7. If level 3's grain is to be worked on, it is a march-step question (10 steps): measure it with this same pair, not with a resolve change.
- gain / phone cost: none / none.

## look-far-5 [quality] What is left on the snow walls after look-far-1: a fine diagonal hatch on bare rock at the sun's terminator, from the rock's crag normal
- severity: low; effort: S; verdict: plausible (diagnosed, fix not tried)
- files: src/gpu/wgsl/painted.js:660 (craggy: n += (nNear ... ) * 0.5 + (nMid ...) * 0.5) * rockAmt * (0.25 + 0.75 * face)), 1033-1035 (nl, direct)
- evidence:
  - Debug stills of the 250 m snow view with clouds off (p/dbgs/crops-l.png):
    - The hatch, short dark diagonal dashes about 2 m apart, is in `direct` and in `nl`.
    - It is not in `lit` (shadows only), not in the albedo, and too faint to see in the normal output (p/dbgs/crops.png).
    - It is not the clouds: with clouds off it is stronger (p/csh/crops.png).
    - It is not the snow ripples: a faster ripple fade, smoothstep(0.12, 0.35, px), left it (p/dbgs/crops-r.png).
  - A small normal noise on a face lit at a grazing angle swings nl around 0, so the 4.7 m noise octave shows as hatching.
- fix (untested): fade the nNear half of the crag term with pixel size: * (1.0 - smoothstep(0.3, 1.0, px)) on the nNear vector only, keeping nMid. Check with the 250 m view and a ground view of a rock face.
- gain / phone cost: calmer bare rock walls from the air / 0.

## look-far-6 [quality, open question] The prairie ground from 60-300 m reads soft and streaked toward the vanishing point, like a zoom blur
- severity: medium as something the owner sees (the default world, every flight at 300 m); effort: unknown; no fix proposed
- evidence:
  - p/ab1/cmp300.png (300 m, look out: clouds on above, clouds off below) and its crop p/ab1/crop-smear.png. The grass is long blurry strokes radiating from the eye.
  - It is in the albedo (debug mode 1, p/dbg/grid.png top right). It is not in the lighting, not the clouds, and not temporal: the stills are drawn with a still camera.
  - Taking out each of these grass factors alone left it: floraLean, grassPatch, nNear/nMid (p/dbg2/grid.png).
  - The rotated view (+90°) still converges on the screen centre.
  - The colour's structure there is only value noise at 31 m and 173 m, the 64 m patches and a weak 7 m octave. The 31 m noise alone (p/dbg4/grid.png) already looks streaked in this lens.
  - The camera's lens is 62° high, about 107° wide at the phone's 2.2:1, so blobs in the lower corners are stretched along the rays.
  - Tried, and neither visibly changes it: maxAnisotropy 8 on sTri (p/aniso/cmp.png); a 7 m octave at twice the strength plus a 15 m octave (p/fine/cmp-o300.png).
- fix: none to propose with evidence. Leave it for the look panel / owner's taste. The wide lens is the main amplifier.

## Checked and left out (one line each)
- Window-edge seam before/after a move (prairie, 300 m, clouds off, 4 directions, move 9216 -> 9600): nothing visible. The pairs differ only by camera settling (p/seam/cmp*.png). A weak test.
- World rim and mirror band from 1400 m, clouds off (far-edge.js): no stripes. The land fades into a flat haze band before the rim (p/edge/e.png).
- Desert at 300 m, 1000 m and the ceiling: right (p/desert/grid.png). The grey oval is the playa.
- Sunset from the ground and looking away: right (p/sun/grid.png).
- Inside the cloud layer:
  - In the prairie (base 860 m, 1250 m thick, cover 0.54), at 1000 m, 3 of 5 spots 700 m apart are inside cloud (100 % grey). The start is one of them, so views-high, villages-view air1000 and sunset-high at 900 m are all flat grey.
  - At 1300 m the eye is above most tops (p/inl/grid.png).
  - In the snow world, from 1000 m the deck (base 1187 m) is a flat grey lid with a straight lower edge (p/snow/t-1000-out.png).
  - All of this is the cloud-height taste question. Not changed.
- Clouds level 3 grain: see look-far-4. gov-knobs notes the same.
- Far villages at 3-5 km (villages-view far): read as specks with chimney smoke (p/vil/v-far.png).
- views-water lake300 and lakesun show no lake in view (p/water/grid.png). The standpoints are likely stale: a test lead only, not checked further.
- The snow walls' grey and white "cow print" from 300-1000 m is the snow lying on rock (snow sim), not a render fault.

# AUDIT integration

AUDIT integration of ccr-b27f577a-uc4k9k-preview-r3 at d8a0992 (build 386; e0e2d88 plus the round-3 auditor prompts)

Overall: the nine round-2 packages fit together cleanly where they meet in code. I checked every shared seam by reading it and running it, and found no broken interface. The checks:
- uniform slots: Frame (432 floats; u[416] farShape set by the far knob, read in the shader), Sim (rest2 at SIM_REST+4, SIM_FLOATS +4), cloud RU (56) and post UBO;
- per-stage binding limits (a probe that counts every pipeline layout from page start): terrain fs 16/16 sampled textures as before; sand and snow 5/10 storage buffers and 4/4 storage textures; flowers vertex buffer slot 2 is bound at the only draw site;
- timer slots ('pass: flowers air' = index 24 = nS+6, marked ran, in the 'other' group);
- tests: no-compile (PASS, 28 steps, 0 creations); place-change (ok, 0 leaked over 4 changes; ?selftest catches the old leak); unit tests; move-harness --check; three bench-dry rehearsals and the costs rehearsal; village-grass.js on the merged tree; reset-storm.js.
The defects are where packages interact in behaviour, not in interfaces, plus process and documentation gaps:
(1) Grass and flower instances that village-grass now culls are still drawn, so the dead share of the flowers' vertex work near a village rises to 75-91 %. That is well past the 50 % bar air-flowers set for compaction, so compaction should come back into round 3.
(2) sand-rest went into the preview as a commit marked "work in progress, not yet verified". It has no notes file, no review, and its acceptance test does not fit a 45-minute run. I re-ran 8 of its scenarios and they are bit-identical; the other 14 are unknown.
(3) snow-valley moved the snow home village into the pine forest. Paths and yards don't clear trees, so pines stand on the village's road and square.
(4) A few documents and tests now say untrue things. No GPU memory or object leaks, no compiles in play, no layout overflows.

## integration-1 [perf] Village-grass culls grass and small flowers as scale 0, but the draw still runs every instance: 75-91 % of the flowers' vertex work near a village is dead (air-flowers' compaction bar was 50 %)
- severity: medium; effort: M
- files: src/gpu/wgsl/sim.js flowersNear / GRASS_NEAR (village-grass: culled clump written as scale 0); src/gpu/flowers.js draw() 564-585 (fixed instance count per tile), FLOWER_DRAW vs line 192 (dead instance: early return, but every mesh vertex of it still runs); encodeAir 538 (already visits every instance and knows live/dead)
- evidence: flowers-live.js on the merged tree, with folk on and the village rows active. The variant is $S/probe/flowers-live-yard.js: the views of tools/tests/flowers-live.js plus two at village-grass's yard (1681, 1599). 1204x540.
  | view | village rows | instances | live | dead vertex inv. | live vertex inv. | dead share |
  | yard, yaw 0 | 21 | 43,520 | 12,582 | 640,467 | 215,853 | 74.8 % |
  | yard, yaw 270 | 20 | 38,912 | 4,570 | 631,554 | 62,718 | 91.0 % |
  | start (6 rows near) | 6 | 38,400 | 25,697 | 281,223 | 452,217 | 38.3 % |
  In the yard, the near small-flower tiles are wholly dead (768 instances x 180 indices = 138k invocations; 0 live). Grass near is 479 of 512 dead and grass far 12-16k of 20-21k dead. Before village-grass merged, air-flowers measured grass "nearly all live (95-100 %)" and the overall dead share at 21-38 %. That was under its 50 % bar, so "Stretch (compaction) not done".
- fix: compact in the pass that already looks at every instance. FLOWER_AIR (encodeAir) reads each instance's scale and kind anyway. It could atomically append live instance indices per (set, mesh detail, kind) to an index buffer and write drawIndexedIndirect args. The draw then reads the instance through that index (one more storage read per vertex). No compile at run time; the knob that owns it is plants (fewer tiles). A cheaper first step for the wholly dead near/mid tiles: the CPU knows the village rows it uploaded (Sim._vr) and the tiles' squares, so it can skip a tile whose square lies wholly inside a bare row. This was the round-2 deferred gpu-5(b); village-grass makes it pay.
- gain: from 0.63-0.64 M down to roughly 0.05 M dead vertex invocations a frame when standing in a village. Dead invocations exit after their 64 B instance fetch, but on Adreno each runs in both the binning and the render pass. My order-of-magnitude estimate is 0.1-0.3 ms at full clock in a village. I got there from the flower leg's ~4.7 ms of pixel-independent cost at ~0.8 M index-verts in build 222, scaled down for the early return. It needs the Costs 'flowers' part measured at a village to confirm.
- phone cost / risk: one atomic per live instance in the air pass, plus indirect draws. Instance order changes overdraw slightly. Keep it exact: an A/B against the current draw must be pixel-identical.

## integration-2 [robustness] sand-rest is in the preview as an unverified work-in-progress commit with no notes, no review and an acceptance test too long to run
- severity: medium; effort: S (process) to M (finish the package)
- files: merge 2deac73 of bdab2c7 ("sand-rest: EMPTY sand-and-snow tiles rest bit for bit (work in progress, not yet verified)"). It touches src/gpu/sim.js (wakeRuns, sandRest words, sandRead, SIM_REST2), src/gpu/wgsl/sim.js (GRANULAR skip; ground state's tile word now carries bits 2/4/8), main.js (census line), tools/tests/rest-ab.js and gran-census.js. There is no notes/sand-rest.md; the HANDOVER table lists no reviewer; origin/ccr-b27f577a-uc4k9k-sand-rest is still at bdab2c7.
- evidence:
  - rest-ab.js with all scenarios (?place=prairie&nogov&nofolk&sched=2, 602x270) did not finish in 2700 s. Each scenario takes 2 x 60-140 s on the software GPU. It printed nothing: "TEST THREW: Target page ... closed" after 20 of 44 half-runs.
  - A subset, &ab=dry,shift,liftDrop,diagWind,shed,gravRelease,burn,rain, in 2172 s: allSame true, every scenario "same". Skips: dry 33,621 tile-runs in 10 runs, liftDrop 67,242 in 26, shed 0, gravRelease 0, rain 4,803. Census: sandEmpty 6,086 of 16,384 tiles; mean skipped share 21 %; sandFull 14 of 37 runs.
  - Not run on the merged tree: water, pond, ice, fireSnow, rewind, slow, portal, lift, crush, weightless, rim, off, sched. The full run had stepped through the first 10 of them, but its results were lost at the timeout.
  - I checked the seams: water depth reads the ground word with & 1u only (wgsl/sim.js 631, 661), so the new bits 2/4/8 don't change the water's rest. wOut is masked & 3u for the water. Words and sandRead are swept by Sim.destroy (place-change: 0 leaked). Window moves, restores, schedule changes and reset all reach wake(), which now includes 'sand and snow'.
- fix: before round 3 builds on it, finish the package as its brief asks: notes/sand-rest.md, a reviewer, and rest-ab over every scenario on desert, snow and prairie (split into two or three &ab= runs of ~20 min each, and say so in rest-ab's header). Until then, treat it as unreviewed physics code.
- gain: the census says EMPTY tiles are 37 % of the prairie's 16,384 and 21 % are skipped on average. The saving in the sand and snow stage should be read from the phone's 'sim: sand and snow' slot.
- phone cost / risk: if any scenario differs, a tile skipped while something reached it freezes a value (sand or snow that does not arrive or move), on the very places that are mostly empty (prairie).

## integration-3 [quality] snow-valley put the snow home village in the pines: trees stand on its road and in its square (paths and yards never clear trees)
- severity: low-medium (seen at the snow start); effort: S-M
- files: src/world/places/snow-home.js (snow-valley: home village moved (1298,1931) -> (1696,1277)); src/game/villages.js houseFits/checkLayout 346-372 (houses refuse canopy > 0.45; fields and paths check only water, rock and giants; nothing removes map.plants under a layout)
- evidence: villages-view.js ?place=snow&nogov&views=ground,home60 on the merged tree. home60 ($S/vv-snow-home60.png, crop $S/vv-snow-home60-crop.png, 3x): the village (2 houses, a fenced paddock with sheep, a straight road) sits in a dense pine stand. A dozen pines grow on the road where it crosses the forest and in the trodden square round the two houses. The paddock itself is clear. Counts: 45 ground rows, 3 near fields on the fine grid, 18 path pieces, 13 shadows, 0 pipelines made. villages-look's whole fields and village-grass's cleared yards make the trees on them stand out more than before.
- fix: either (a) clear trees under a woken village's yards, paths and fields: drop plant instances whose foot lies in a row, in the same pass that reads engine.folk.ground for the grass, or once when the village wakes. Or (b) add the canopy test the houses use to paths and fields in checkLayout, so a layout avoids woods, and pick a snow start village spot out of the trees. (a) matches what the grass now does.
- gain: the snow start's village reads as a clearing, not a camp in a forest.
- phone cost / risk: (a) is a CPU pass over the near plant chunks when villages wake (not per frame). (b) can push villages out of forested places entirely.

## integration-4 [quality, docs] notes and NOTES.md statements the merges made untrue
- severity: low; effort: S
- evidence:
  - notes/air-flowers.md:112 "Lab pictures (lab-flowers, lab-giants, lab-grass; ...): LAB_RESULTS": a template placeholder never filled. The lab pictures it claims were compared are not reported.
  - NOTES.md "Decisions and why" (current-state text, not round history): "30/22/15 steps along each ray (the governor's clouds knob)". Now 30/22/15/10, 4 levels (gov-knobs).
  - Same section: "Four render passes and one compute pass per frame". Now there is also the 'flowers air' compute pass on every frame with flowers or grass, 'far light' on some frames, and two stamped empty compute passes per encoder on a window move (lifecycle).
  - NOTES.md 1463 and 2149 describe farWater, which far-flight removed (replaced by landAtW(..).y).
  - NOTES.md 3276 "?clouds=N forces the clouds knob (0-2)". Now 0-3.
  - notes/sand-rest.md does not exist (see integration-2).
  - tools/tests/bench-costs.test.mjs:73 lists slot names without 'pass: far light' and 'pass: flowers air'. Harmless, but the test no longer mirrors the engine's list.
- fix: fill or delete the placeholder; correct the three NOTES lines when notes/*.md are folded in.

## integration-5 [robustness, tests] tests that no longer test what they say after the merges
- severity: low; effort: S
- evidence:
  - tools/tests/vs-count.mjs compares this checkout against --from origin/ccr-b27f577a-uc4k9k by default. Today it prints far-flight's change (band -4 tWorld -4 tD, far -4 tWorld). Once far-flight is on dev it prints 0 change forever, and nothing pins the counts (no expected numbers, no failure).
  - tools/tests/rest-ab.js: see integration-2. With every scenario it exceeds a 45-minute timeout at 602x270 and prints nothing. Its header gives no subset advice.
  - tools/tests/place-change.js reports ok:false when run without govmem=1 even with 0 leaks: the memory check is folded into the same ok. Its header example does say govmem=1, but the lifecycle notes and HANDOVER say just "run place-change.js". With ?place=prairie&govmem=1 it is ok:true. I ran it both ways.
- fix: give vs-count fixed expected counts (near 0/20/4, band 20/20/4, far 20/0/0) and fail on a rise. Split rest-ab's default into groups, or print each scenario's verdict as it finishes. Name govmem=1 wherever place-change.js is listed as a regression step.

## integration-6 [robustness] the flowers-air timer slot can be marked as run on a frame with no air pass
- severity: low; effort: S
- files: src/gpu/engine.js:453 (timer.compute(this._tAir) is evaluated as an argument, which sets ran[24] = 1, before encodeAir decides); src/gpu/flowers.js:551 (if (!any) return; when every set with tiles is hidden by show)
- evidence: by reading. It happens in the Costs run: with parts.flowers = false, a view with small or giant flower tiles and no grass tiles reaches encodeAir with any = false. The slot is then resolved unwritten: Dawn resolves unavailable queries to 0, so it reads 0 ms but counts as a run (bench counts runs from ranDone). Not seen in the prairie legs (grass is always in view there), so the effect today is nil.
- fix: pass the timer to encodeAir and call timer.compute only just before beginComputePass (as farLight.encode does with its slot).
- gain: correct run counts in the Costs report; no frame-time change.

## integration-7 [quality] dead code left by the merges
- severity: low; effort: S
- evidence: eslint no-unused-vars over src:
  - src/gpu/folk.js:917 ox (villages-look, b69e50f);
  - src/gpu/sim.js:10 FLORA_CELL import and 96 REST_STAGES (unused; REST_STAGES predates round 2 but its list now misses nothing new);
  - src/gpu/farlight.js:22 bindGroup import;
  - src/world/places/snow-home.js:7 noise2 import.
  - WorldStream.warm (src/world/stream.js:51) and Sim.warmMove are shipped in the game bundle but called only by tools/tests/move-harness.mjs (lifecycle took them out of the load path, by decision).
- fix: drop the unused names. Optionally move warm/warmMove behind a harness-only import.

## Checked and fine (one line each, so the planner need not re-check)
- Frame UBO layout: struct sums to 432 floats; world at 380, sky 384-415, worldx 416 (far knob level 3 -> engine.farShape 0 -> u[416] 0, back to 1 at level 0: probe on the merged tree).
- Sim UBO: rest2 at SIM_REST+4 matches the struct order; SIM_FLOATS +4; y, z, w zeroed each step.
- Binding limits (probe of every pipeline layout): terrain fs 16/16 textures (unchanged); sand and snow 12 textures, 5 storage buffers, 4/4 storage textures (at WebGPU's minimum: the next addition to this stage must be a buffer, not a storage texture); ground state 14 textures and 4/4 storage textures; flowers vs 3 vertex buffers; flowers air compute 3 storage buffers; folk shadows vs 3 textures.
- Flowers vertex slot 2: flowers.draw is the only draw of that pipeline and binds slot 2 for every set.
- Timer: 'pass: flowers air' at index 24 = nS+6, ran on the prairie start (software timer 8.7 ms, meaningless as phone time). The governor sums busy over all slots, so the air pass is in work. bench groups it under 'other'.
- Governor reach: flowers air shrinks with the plants knob (tiles 55/17/82 -> 15/9/25 at plants 3); village rows 6 -> 0 at plants 3 (by design: grass grows through villages again at the floor); far 3 farShape; clouds 3 CLOUD_STEPS[3] = 10; sharpen is gated on resolution 5-6; folk shadows cost no knob but are small (108 verts x 13-31 casters).
- no-compile.js on the merged tree: PASS, 0 creations at all 28 steps (1038 s).
- place-change.js govmem=1: ok, 0 leaked over prairie > desert > test > snow > prairie; GPU 318.6 MB (prairie, snow) and 254.5 MB (test). ?selftest: ok (6 objects caught). One window move makes only 'plants places' (0.35 MB).
- village-grass.js on the merged tree (after villages-look): every view onCore 0 and culledOffRow 0; uploads while still 0; 0 pipelines and modules; counts as in its notes.
- Unit tests (flight, powers, governor, lod, makerect, bench-costs) pass. move-harness --check: byte-identical, 12/12 move copy timings.
- bench-dry check (prairie, snow, desert): errors none. bench-dry costs: ok (12/12 parts, sweep).
- reset-storm.js: ok (storm 0.988 -> 0 at Reset).
- Pacer across a place change: play() sets playing=false without pacer.stop(); start() is guarded, so there is no second loop.
- Long sessions: new counters (sandLooks, villageRowsWrites, moveCopySeq, longRefs window) are bounded or doubles. Nothing new grows without bound.
- villages-view ground picture on snow shows a dark rectangle with nothing casting it: it is the player's shadow (painted.js 1029), drawn while the test hides the figure (parts.figure = false). A test artefact, not a defect.

Pictures and logs: $S = /tmp/claude-0/s/456699201691/scratchpad (vv-snow-home60.png, vv-snow-home60-crop.png, fly.log, restab2.log, nocompile.log, pc2.log, pcself.log, vg.log, probe/limits-prairie.txt, probe/flowers-live-yard.js, probe/limits.cjs). Full report file: $S/AUDIT-integration.md (in the auditor's container).

# AUDIT phone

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

# AUDIT page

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

# AUDIT owner

AUDIT owner of ccr-b27f577a-uc4k9k-preview-r3 at d8a0992 (build 386)

Overall: the game itself reads well to a first-time player on the phone. The world loads, the HUD is clean, the menu works, and the Quick check and Costs flows end on a clear "Copy results" screen ("Copy this text and paste it back to Claude"). The rehearsals (check, costs) end "errors: none". The owner's experience is let down by small things around the game:
- one real bug: since Dec 2, every world sound except wind is silent (fire, water, rain, slides, storm, steam);
- the Quick check tells the owner to "choose a power" while the controls are hidden, and nothing says it plays itself;
- the menu, a rotation or leaving the app can quietly spoil or abort a check;
- the start screen at the phone's real size (748x298 CSS, from phone-222.txt) has titles spilling out of the cards and an out-of-date subtitle;
- the error screen asks the owner to send its text but has no Copy button;
- nobody knows how long loading takes on the phone, because the report does not say.
Every fix below is text, CSS or a few lines of page code: no GPU cost and no per-frame cost. None of the findings sits in a round-2 package. The sound bug is older: it is in published builds 222 and 324.

Pictures (in this auditor's scratch, /tmp/claude-0/s/591838420823/scratchpad/shots/, 748x298 CSS at dpr 2 or 3.75): phone-1-start.png, phone-3-first.png, phone-4-menu.png, phone-8-report.png, phone-9-error.png, qc-start.png, plus rig-1-start.png (1204x540) and s23-1-start.png (914x411, a 2400x1080 canvas). Each picture is described in words below.

## owner-1 [quality] Fire, water, rain, slides, storm and steam make no sound: a line comment swallowed their assignments
- severity: high; effort: S
- files: src/main.js:476, frame()
- evidence: the line reads `heard.wind = Math.max(...);   // (flying fast, the air rushes past) heard.fire = pr[48]; heard.water = pr[49]; heard.slide = pr[50]; heard.storm = pr[51]; heard.rain = pr[52]; heard.boil = pr[53];`. Everything after `//` is a comment. `git log -L` shows commit 9013d63 ("Rushing air while flying", Dec 2) turning the working line from 201a113 into this. grep finds no other assignment of heard.fire, water, rain, slide, storm or boil anywhere in src. So they stay at their initial 0, and Sound.update (src/audio/sound.js:85-90) sets the gain of fire, crackle, water, waterLow, rain, slide and steam to 0 every frame. Only the wind, footsteps, thunder, taps and the held-power tones still play. The commit is in published builds 222 and 324.
- fix: put the six assignments back on their own line, after the comment.
- gain: the owner hears fire crackle, water, rain, sand and snow slides, the storm and steam again, as designed.
- phone cost / risk: none. These are six stores; the audio nodes already exist and are already updated every frame (to 0).

## owner-2 [quality] The Quick check and the Costs run open with "Choose a power ..." while the controls are hidden, and nothing says the check plays itself
- severity: medium; effort: S
- files: src/main.js:248 (play: `if (!bench && ...) shell.toast('Choose a power · ...', 7000)`), src/main.js:279-283 (startBenchmark awaits play() and only then makes `bench`), src/main.js:509 (the progress hint)
- evidence: play() sets bench = null at its start, and startBenchmark only creates bench after play() returns, so the toast condition is always true during a check. Run on the rig (the Quick check button tapped at 748x298): toast = "Choose a power · set its size on the right · hold the big button and slide your thumb to send it", opacity 1; touch layer visibility hidden; menu button shown. qc-start.png shows that tip over the prairie with no controls on screen. The only sign of the check afterwards is the small 12 px uppercase hint under the aim mark, "measuring 0:30 of about 3:42".
- fix: give play() a flag (play(id, { bench: true })) and skip the toast when it is set. In startBenchmark, after bench.start(), toast for about 8 s: "The check plays by itself for about 4 minutes. Please don't touch the screen. The results come up at the end." Change the hint to "Quick check: 1:30 of 3:42 · hands off" (and "Costs: ..." for the Costs run).
- gain: the owner knows what is happening and what to do: wait, then copy.
- phone cost / risk: none (one toast). The bench-dry rehearsal is unaffected.

## owner-3 [robustness] The menu, Reset, "Choose another place" or leaving the app can spoil or abort a check without a word
- severity: medium; effort: S
- files: src/main.js:619-628 (shell.onMenu), src/core/bench.js:306-307 (interrupted() returns at once unless it is a Costs run in its parts or sweep phase), src/main.js:625-627 (visibilitychange), site/index.html (#menu)
- evidence: during a check the menu button stays visible (computed display flex, checked on the rig).
  - Opening the menu pauses the run. For the Quick check, bench.interrupted() returns at once, so the report does not mention the pause.
  - "Reset the world" during a check resets the world mid-route, and nothing records it.
  - "Choose another place" drops the run with no message.
  - Leaving the app adds "the page was hidden during the run: timings after that are not to be trusted" to the errors, but the run carries on, so the owner only learns at the end that the 4 minutes were wasted.
  - The menu already fills the phone's 298 CSS px height exactly (phone-4-menu.png: 5 pills from top 26 to bottom 570 of 596 device px). Any new entry would fall off the screen, because #menu has no scroll.
- fix: while a bench runs, the menu shows two pills: "Carry on with the check" and "Stop the check" (which goes back to the start screen). If the page was hidden during a check, toast on return: "The check was interrupted when you left the page. Its numbers may be off: start it again when you can." For the Quick check, add "paused N s" to the errors (the Costs run already re-measures). Give #menu .box `max-height: 100%; overflow: auto`.
- gain: no wasted 4-minute runs, and no untrustworthy numbers pasted without the owner knowing.
- phone cost / risk: none. Touches the menu handler only.

## owner-4 [quality] Start screen at the phone's real size: titles spill over the card tops, SOON covers two titles, two dead cards, and the subtitle is out of date
- severity: medium; effort: S
- files: site/index.html (#start CSS, .card, `<p class="sub">`), src/ui/shell.js:5-12 (PLACES), src/ui/shell.js:46-58 (showStart)
- evidence: phone-1-start.png (748x298 CSS at dpr 3.75, the phone's own size).
  - The six cards are 110x124 CSS px. The "Snow mountain" title plus its 4-line description is taller than that, so the title runs off the top edge.
  - The SOON badges sit on top of the "Autumn" and "Tropical" titles.
  - Forest and coast are not in AVAILABLE, so they show as dimmed SOON cards that do nothing when tapped.
  - The buttons wrap onto a second line, taking 85 px of the 298.
  - The subtitle still says "Five small places. Wind, fire, water, gravity and ice are yours to play with." There are three 21.5 km worlds plus the test ground, and ten powers.
  - At 1204x540 and 914x411 everything fits.
- fix:
  - Leave out the places that are not available (in showStart: `if (!ok) continue;`), which gives 4 cards of about 170 px.
  - Add `@media (max-height: 340px) { .card span { display: none } }`, or give the cards a smaller font there.
  - New subtitle: "Big worlds to walk and fly across. Ten powers to play with: wind, fire, water, gravity, ice, lightning, mist, bloom, time and space."
- gain: the first screen the owner sees looks finished and tells the truth.
- phone cost / risk: none.

## owner-5 [quality] Developer buttons on the start screen sit beside the two the owner is asked to use
- severity: low; effort: S
- files: site/index.html (#startRow: benchBtn "Full benchmark (10 min)", the "Phone probe" link)
- evidence: phone-1-start.png. The owner is asked for Quick check and Costs only. The 10-minute full benchmark runs on the test ground, and the phone probe is a developer page. These two make the button row wrap at phone size.
- fix: show Full benchmark and Phone probe only with ?dev (the full benchmark stays reachable with ?bench=full). Relabel the two kept buttons "Quick check (about 4 min)" and "Costs (about 4 min)" (the rehearsals: the check route is 3.70 min and the Costs run 3.75 min, before loading).
- gain: fewer wrong taps, and one row of buttons on the phone.
- phone cost / risk: none.

## owner-6 [robustness] The error screen asks the owner to send its text but offers only Reload
- severity: medium; effort: S
- files: site/index.html (#message, window.showProblem, the msgBtn handler); the same copy code as src/ui/shell.js:96-104 (_copy)
- evidence: phone-9-error.png. It reads "The graphics chip reported an error. Please send the text below to Claude." Under it is the detail in a small pre block (11 px) and one gold button, Reload. Copying means a long press, a selection drag and Copy on a 298 px-tall screen. Reload throws the text away. The same holds for "Something went wrong ... Please copy the text below and send it to Claude."
- fix: add a gold "Copy the text" button, shown when there is detail text. It calls navigator.clipboard.writeText(detail), falls back to select plus execCommand('copy'), and then shows "Copied. Now paste it into the chat." Make Reload the plain (non-gold) button.
- gain: when something breaks on the phone, the error actually reaches the coordinator.
- phone cost / risk: none.

## owner-7 [quality] The results screen is titled "Benchmark finished" for every run, and Close loses the results for good
- severity: low-medium; effort: S
- files: src/main.js:612-618 (finishBenchmark: `shell.report('Benchmark finished', text)`), src/ui/shell.js:91-95, site/index.html (#report)
- evidence: phone-8-report.png. The title is "Benchmark finished" for the Quick check and Costs too. The text lives only in memory (window.__benchReport). One tap on Close, a reload, or Android killing the tab in the background, and the 4-minute run is gone. Nothing in src saves it (grep localStorage: only the governor's levels).
- fix: title it by kind ("Quick check finished", "Costs run finished"). In finishBenchmark, save the text with localStorage.setItem('biomes.lastReport', ...) of about 5-8 kB, inside try/catch. On the start screen, show a "Last results" pill when a saved report exists; it reopens the report screen.
- gain: a run the owner forgot to copy can still be sent.
- phone cost / risk: none (one write per run).

## owner-8 [quality] Loading: stage names are developer words, the bar sits at 99 % through the warm-up, and no report says how long loading took
- severity: medium; effort: S
- files: src/gpu/sim.js:148 (`'Preparing the world: ' + sp.name`), src/main.js:207-245 (the warm-up: 48 settle steps and 40 calibration frames under 'Warming up' at 0.99), src/main.js:556-569 (the report info lines)
- evidence: load texts sampled every 50 ms on the rig (prairie, 748x298):
  - Starting the graphics 2 % → Building the land 8-48 % → Sending the land to the graphics chip → Preparing the world: gravity / wind / water flux / water depth / sand and snow / ground state / rain and shadow / fine detail / cover / light / flowers / flowers near / giants near / grass near / particles / probe / folk probe → Preparing the picture 80 % → Preparing the sky 90 % → Warming up 99 %.
  - The bar sat at 99 % from 25.6 s to 73.2 s, 65 % of the load. That share is the software GPU's; on the phone it is the 48 settle steps plus 40 frames with a 160-unit load burst, which I estimate at a few seconds stuck at 99 %. That estimate is not measured.
  - Neither the Quick check nor the Costs report has a load time, so the owner's wait has never been measured.
- fix: show "Preparing the world" with no stage name ("probe", "folk probe", "water flux", "ground state" mean nothing to the owner). Move the bar from 0.90 to 1.00 across the settle steps and the calibration frames (one shell.loading call each). Keep timestamps in play() (start, land built, engine loaded, warm-up done) and add one line to the bench info: "loading took 6.2 s (land 1.9, graphics 2.8, warm-up 1.5)".
- gain: the bar never looks frozen, and the next Quick check tells us how long the owner waits. That is the first fact needed to shorten it.
- phone cost / risk: none per frame. About 40 extra DOM text writes during loading.

## owner-9 [quality] The first tip does not say how to walk, look or fly
- severity: low-medium; effort: S
- files: src/main.js:248 (the first toast), src/main.js:396 (the flight tip, shown only after the first take-off)
- evidence: phone-3-first.png. The only first-play text is "Choose a power · set its size on the right · hold the big button and slide your thumb to send it" (7 s). Nothing says that the left thumb walks (the stick only appears where the thumb lands, so it is invisible until touched), that dragging the right side looks around, or that the wing button flies. The page-turn button (two dots) has no label either.
- fix: two tips in turn. First, 5 s: "Left thumb: walk · right thumb: look around · wing button: fly". Then, 6 s: "Choose a power (the two dots show five more) · set its size on the right · hold the big button and slide to send it".
- gain: a new player, or the owner after a break, finds every control in the first 15 seconds.
- phone cost / risk: none.

## owner-10 [robustness] Turned to portrait, the game keeps running behind the "Turn the phone sideways" cover
- severity: low; effort: S
- files: site/index.html (#rotate is shown by `@media (orientation: portrait)` only), src/main.js (nothing pauses)
- evidence: on the rig I switched the viewport from 748x298 to 298x748 mid-play. #rotate covered the page, and pacer.running stayed true: frames, the simulation and the governor all kept going. During a check that silently feeds the run frames that nobody sees. When the viewport went back to landscape, the canvas (1496x596) and the controls came back right.
- fix: add a matchMedia('(orientation: portrait)') listener that pauses like the menu does and resumes on landscape. During a check, treat it like leaving the page (owner-3).
- gain: no heat or battery spent on a hidden picture.
- phone cost / risk: none.

## owner-11 [quality] The build label is a hidden button inside the walking-stick area
- severity: low; effort: S
- files: site/index.html (#ver: `pointer-events: auto`, in #hud, which comes after #touch in the page, so it lies on top of it), src/ui/shell.js:31 (a tap on it toggles the frame meter)
- evidence: #ver sits at the bottom left, about 120x18 CSS px, inside the left 42 % of the screen where the walking stick starts. A thumb landing on it toggles the frame meter instead of walking. The meter is already in the menu.
- fix: set `#ver { pointer-events: none }` and drop its click handler. Keep the label itself.
- gain: no surprise meter, and no lost stick touch.
- phone cost / risk: none.

## Three things for the owner to try after round 3 (plain words)
1. Light a fire in the tall grass of the prairie, then pour water on it: you should now hear the crackle, the hiss of steam and the water. Tell us if any sound is too loud or missing.
2. Run the Quick check without touching the phone until the results screen comes up, then tap "Copy results" and paste. Also tell us roughly how long the loading screen took before the game appeared.
3. Fly up to about 300 m over the snow valley and the prairie and look down and around: tell us if anything flickers, looks striped, or turns into a blur when you move.

## Checked and left out
- Switching places, Reset and the Copy results button work as written (code read; Close goes back to the start screen).
- The menu and the controls fit at 748x298 and at 914x411.
- Rotating back to landscape restores the canvas and the controls.
- The version check reloads a page left over from an older build.
- The Quick check (3.70 min) and the Costs run (3.75 min, "costs check: ok") rehearse cleanly.
- The power names and size labels ("Fire · 15 m", "whole map") are plain words.
- The frame meter is developer text, but the owner has to ask for it ("Show frame meter").
- Sound on/off, full screen and the meter are not remembered between visits. Low value; I left it out.
