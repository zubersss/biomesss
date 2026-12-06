# Phone-report findings on build 222 (verified by a sceptic per lens)

## Lens phone-pic

Summary: The terrain draw dominates build 222's picture pass, which has 11 families of draws: plants and groves, about 395 flower-square draws, folk solid and far, terrain (360-540 pieces x 512 triangles), figure, fields and paths, shadows, sky, translucents, and smoke and marks. The terrain shader went from 424 to 1149 lines and from about 13 to 25-60 fetches per pixel, plus about 1000 ALU of grass hashes, and its vertex shader makes 24-38 fetches. The 11.18 ms route mean splits into three parts: ground legs at about 9.1-9.7 ms (+2.2 ms over build 44's 6.9: about 1-1.5 ms from ground per-pixel additions, 0.5-1 ms from far land, groves and folk, and 0.3-0.5 ms from per-vertex air on vegetation); a 48 s flight leg at about 17 ms (+1.6 ms to the mean, with land pixels at about 45-50 ms/MP against about 10 on the ground, from unmipped coarse-world point loads, up to 543 LOD pieces and sliver quads); and about +0.4 ms from the high-resolution start. On the flower leg, about 4.7 ms does not scale with pixels (plus about 8.4 ms/MP), so lowering the resolution cannot reach 7 ms, and the plants knob does not touch trees. The ranked cuts (far-land bake, terrain variants, grass-hash gating, unconditional light work, 3D LOD, flower and tree culling, near air path) are estimated to save 2-3.5 ms on the ground legs and 6-10 ms in flight, which would bring the route mean to about 6.5-7.5 ms at 0.8 MP. All of these are estimates from reading the code, so bench.js must first measure work rather than latency (phone-pic-1) before the phone can confirm them.

### phone-pic-1 [bug, severity medium after verification, effort M] Picture pass is one opaque timer and the bench's per-part table measures latency rather than work, so the inventory below cannot be confirmed on the phone yet
- files: src/core/bench.js, src/gpu/engine.js
- evidence: bench.js:158 gpuDone(i,total) pushes `total` (frame start to GPU finished) into cost.samples, and _stepCost/_endCost (bench.js:175-201) take the median of that, with base minus off. The table is therefore a latency difference rather than stopwatch work x clock, which explains the plants-knob trials reading -0.58, -0.30, -2.00 and -1.82 ms. The engine times only 'pass: clouds', 'pass: picture', 'pass: to screen' and 'pass: cloud history'.
Picture-pass inventory for build 222 (engine.js:419-452), in draw order, with coverage estimated from geometry and not measured. 'Start' is the hill view. '300 m' is level flight across, where sky is about 50%, window land about 32% and far land about 18%.
(1) plants by chunk, then groves.
- Vertex shader: about 20 field reads before the let-go test at plants.js:314, plus a per-vertex airBetween.
- Fragment shader: simple.
- Coverage: start 10-20%, 300 m 2-5% (dots and grove cards).
- Groves and the heavier per-vertex air are new since build 44.
(2) flowers.
- About 395 drawIndexed calls (one per tile, flowers.js:451-469), 16x16 instances each, with 45/21/12-vertex grass clumps and a per-vertex airBetween.
- Coverage: start or among the flowers 15-40% with about 1.5-2x overdraw, 300 m 0% (off above 22 m).
- The squares changed to 160x0.44 / 128x1.3 / 176x0.44 (the near grass is cheaper than build 44's 256x0.3).
(3) folk.drawSolid: people, beasts, houses. Under 3% coverage.
(4) folk.drawFar: about 253 far houses x 72 vertices, landAt per vertex, shadeLit and airBetween per pixel. Under 1% coverage.
(5) terrain.
- 363-374 pieces on the ground and 364-543 at 300 m, each 512 triangles.
- Vertex shader: 24-28 fetches inside the window, about 38 beyond it.
- Fragment shader: about 25-35 fetches inside the window and 40-60 beyond, plus about 1000 ALU of hashes.
- Coverage: start about 50%, 300 m about 50%.
- Build 44 had 424 lines and about 13 fetches per pixel. Build 222 has 1149 lines, and the land is drawn to 65 km.
(6) figure. Small.
(7) folk.drawGround: fields and paths.
- About 450-500 instances x 96 vertices, landAt x3 per vertex, blended with discard.
- Coverage: 3-8% at the start, 5-15% over the land at 300 m (drawn out to 7 km).
(8) shadows. Small.
(9) sky.
- Fullscreen, depth 'equal' at 0, with skyColor, skyPicSmooth and fogBanks per pixel.
- Coverage: start 35-40%, 300 m about 50%.
(10) particles, streaks, hole, devils: variable.
(11) smoke and marks: airBetween per pixel.
Attribution: build 44 drew the terrain first. The order 'what stands on the land first, then the land' dates from 4f15f60.
- fix: Fix the measurement:
- In bench.js, push the same stopwatch-ms x clock value the governor steers on into cost.samples, instead of `total`.
- Add F.parts bits that switch off one section of the terrain shader each (far land, grass from afar, crowns, light extras, streak) so their cost can be measured as a difference.
- In a diagnostic-only bench mode, end the picture pass after vegetation and folk and continue in a second pass with loadOp 'load'. Do not ship this split: on Adreno it costs a GMEM store and reload.
- gain: None directly. It turns the per-part table from latency (-2.0 ms for 'plants') into work, which is needed to confirm every estimate below.
- risk: Low. The diagnostic split adds about 0.3-0.6 ms of tile resolve, so it must stay off in normal and bench runs.
- sceptic's note: Confirmed: bench.js:158 gpuDone(i,total) pushes `total` (start of frame to GPU finished) into cost.samples, and _stepCost/_endCost take the median of that. So the per-part table measures latency, as NOTES already says for build 222. Wrong attribution: the plants trials (-0.58, -0.30, -2.00, -1.82) are not from the bench table. They are the governor's own trials (governor.js _trialWork: gain = t.before - this.work, and work = busy x clock), so they are already in work at full clock. They come from scene drift over a 32-frame trial in a moving view, or from a real effect (smaller squares exposing ground painted as grass from afar); the latency table does not explain them. The 11-item inventory is geometry guesswork and proves nothing about cost. There is also a hole the finding missed: farLight.encode's compute pass (engine.js:393, farlight.js encode) has no timestampWrites, so its work never enters `busy` or the governor's work. Severity is medium: this is a tooling defect that players never see, but every other estimate depends on it.
- sceptic's better fix: In bench.gpuTimes, compute `clock` before the `mode !== PLAY` early return. While this.cost is set, push busy*clock into cost.samples (for draw parts the picture slot ms*clock is cleaner), and stop pushing `total` from gpuDone. Add 'draw: folk', 'draw: clouds' and 'draw: sky' to the quick check's parts list (engine.parts already supports them). Give the far-light compute pass a timer slot. The shader-section bits and the split picture pass come later, and only in a diagnostic mode.

### phone-pic-2 [perf, severity medium after verification, effort L] Far land is sampled by point loads from the unmipped coarse world: bake it into one mipped rgba8 texture array
- files: src/gpu/wgsl/painted.js, src/gpu/engine.js, src/gpu/device.js
- evidence: Beyond the window, each terrain pixel makes these loads:
- worldAt: 4 rgba32uint loads and 8 unpack4x8unorm.
- worldShape (painted.js:111-116, called at 439): 3 x worldHeight = 12 loads whenever near3 > 0, which is wpx under about 126 m, so most far land within about 4 km of a 300 m eye.
- crownCanopy taps (painted.js:348, 883, 899): 1-4.
- farLightAt (painted.js:974): 4 storage-buffer loads.
- reliefSlope: 3-6 crag/dune samples.
All of these read tWorld, which is 1024^2 rgba32uint with no mips, so at grazing angles they are minified and thrash the cache. The vertex shader beyond the window calls landAt 5 times (centre and 4 neighbours for the normal), each a worldAt plus reliefHeight, for about 38 fetches per vertex.
The flight leg's land pixels cost about 45-50 ms/MP of work at full clock, against about 10 ms/MP on the ground legs. Flight runs 18-25 ms of picture against 9-11 on the ground and adds +1.6 ms to the 11.18 ms route mean.
The terrain fragment stage already binds 15 textures plus binding 21. device.js:23-30 does not request maxSampledTexturesPerShaderStage, so the default limit is 16 even though the phone offers 48.
- fix: Bake one rgba8unorm texture_2d_array, 1024^2 with a full mip chain. As an array it takes a single binding, so it avoids the 16-texture limit. Layers:
- (a) material .z, unpacked;
- (b) material .w, unpacked;
- (c) decoded water, shore and ice weights (filterable, instead of the shore code);
- (d) the normal xz plus hollow and curvature from worldShape;
- (e) far light, written by the compute that fills it today into an rgba8unorm storage view, followed by a small mip pass when it changes.
Keep the 32-bit height (.x) point-loaded for the vertex position.
In the fragment shader, replace worldAt, worldShape, the farL loads and the dithered canopy tap with about 4-5 trilinear samples.
In the vertex shader beyond the window, use 1 landAt plus 1 normal-layer sample instead of 5 landAt.
Fallback: request maxSampledTexturesPerShaderStage = min(24, adapter limit) and bake separate textures.
- gain: Flight: about 4-8 ms of the 18-25 ms picture, which is -0.8 to -1.6 ms on the route mean. Ground legs, where the hill and far views show far land: 0.3-1 ms.
- risk: Medium. Filtered shore and material weights blur the coastlines that the integer codes kept crisp, so check the coast seen from 300 m. The bake costs about 20-27 MB of VRAM and must be redone when the window shifts if the world materials change. Look-alike tests are needed at the window edge (worldBlendMat within 420 m).
- sceptic's note: The code facts are confirmed. Beyond the window each pixel runs worldAt (4 rgba32uint loads), worldShape (12 more loads while wpx < ~126 m, i.e. to ~4.4 km from a 300 m eye), farLightAt (4 storage loads), reliefSlope (5-8 noise samples) and up to 4 crownCanopy loads. The vertex shader calls landAt 5 times (~35-40 fetches). tWorld is a 16 MB rgba32uint texture with no mips.

The estimate is inflated. In level flight the far land covers only about 17% of the screen (the window edge 1.5 km ahead sits 11 degrees below the horizon). A 4-8 ms saving there would remove nearly all of that area's cost; 1-3 ms is more plausible, and none of it is measured.

The plan has errors:
- The terrain fragment stage already holds exactly 16 sampled textures (15 in group 1 plus tSkyPic in group 0), which is the default limit. A new array binding does not avoid the limit unless tWorld becomes vertex-only or device.js raises maxSampledTexturesPerShaderStage.
- Filtering decoded water, shore and ice weights is not the same as filtering the codes, because farWaterMix is nonlinear. Coasts would change.
- The coarse world is written once at load (engine.js:140-141) and never changes, so the bake is done once, not per window shift.
- sceptic's better fix: Go step by step.
1. In device.js, request maxSampledTexturesPerShaderStage = min(24, adapter limit).
2. Skip the window-only field reads beyond the window with `if (wk < 1.0)`. This is exact except for X.w and the edge wind feeding the sand wisps. The saving is modest, because those reads hit cached edge texels.
3. Bake the materials (.z/.w, already 8-bit, so exact at mip 0) and the far light into one mipped rgba8unorm array. Keep the water codes and the 32-bit height point-loaded.
4. Measure with phone-pic-1's work table before also baking the normal and hollow layer or changing the vertex side.

### phone-pic-4 [perf, severity medium after verification, effort S] Grass from afar runs about 36 integer hashes and 4 crown hashes per pixel, with ungated gust and patchwork parts
- files: src/gpu/wgsl/painted.js, src/gpu/noisetex.js
- evidence: painted.js:667-702:
- the dry tone uses flNoise x3 (line 675);
- grassPatch at line 678 (4 crownHash and 4 exp, painted.js:397-412) is always evaluated and only faded by smoothstep(0.15, 0.8, px);
- floraLean uses 2 flNoise plus flWind loops;
- the gusts use 4 flNoise (lines 689 and 692), computed even where the sheen is 0 (px > 60 or px < 0.3).
That is about 36 PCG-style hashes. Each 32-bit integer multiply is emulated on Adreno at about 3 instructions, so this comes to roughly 1000 ALU or more per grass pixel. Build 44 had 4 flNoise (16 hashes).
This code runs on all prairie ground, which is about 50% of the screen on the ground legs and the 32% window land at 300 m.
noisetex.js already provides a mipped 256^2 4-channel noise (cloudy r/g, speckle b, mid a) that is bound as tNoise.
- fix: Gate each part on px:
- `if (px > 0.15)` around grassPatch;
- `if (sheen > 0.0)` around the gust block;
- `if (px < 6.0)` around the finest dry octave.
Replace the dry-tone and gust flNoise with tNoise samples at 2 scales, rotated about 37 degrees to hide the tiling, with explicit LOD from px.
Apply the same treatment to the giants' rim noise (hn) in the flowers section (painted.js:753-857).
- gain: 0.4-0.8 ms on the prairie legs (tall grass, flowers, sunflowers) and 0.5-1 ms in flight.
- risk: Low to medium. Texture noise tiles every 256 texels. Compare the gust streaks side by side, because they were tuned on the hash.
- sceptic's note: Confirmed at painted.js:667-702. Per grass pixel: the dry tone runs 3 flNoise, grassPatch runs 4 crownHash and 4 exp unconditionally, floraLean runs 2 flNoise, and the gusts run 4 flNoise even where the sheen is 0. That is 36 flHash plus 4 crownHash, about 1000 instructions given Adreno's 3-instruction 32-bit multiply. Build 44 had 2 flNoise in this section, not 4.

The gates are exact, because the multipliers are exactly 0:
- grassPatch is weighted by smoothstep(0.15, 0.8, px).
- The 7 m octave is weighted by (1 - smoothstep(2, 6, px)).
- For the gusts, sheen and gustK are both 0 when wl <= 1 or px >= 60. gustK's only use (line 843) is multiplied by smoothstep(0.3, 1.2, px).
The gate must test these factors before the noise, not `sheen > 0`, which itself needs the gust noise.

On the ground the gates save little: px < 0.15 only within ~12 m, which is mostly under the drawn clumps. They save more in flight: px > 6 beyond ~0.9 km and px > 60 beyond ~3 km from 300 m.

The upper end of the estimate is inflated. The whole grass block is roughly 0.4-0.6 ms at full clock on ~0.4 MP, so 0.2-0.4 ms for the full fix is more plausible. tNoise is normalised fBm, not single-octave value noise, so replacing the hashes changes the look.
- sceptic's better fix: Ship the exact gates first:
- gust block: smoothstep(1, 7, wl) > 0 && px < 60;
- grassPatch: px > 0.15;
- 7 m dry octave: px < 6.
Then move the dry tone and the bend octaves to tNoise samples with explicit LOD. Keep the gust and band flNoise if the streaks change in a side-by-side comparison.

### phone-pic-5 [perf, severity low after verification, effort S] About 2.5 skyBase evaluations, the rock streak and far light are computed on every ground pixel
- files: src/gpu/wgsl/painted.js, src/gpu/wgsl/common.js
- evidence: These run on every pixel, wet or dry:
- painted.js:1003 adds skyColor(reflect(-view,n)) * shine.
- painted.js:1005 calls skyBase(...) for glass.
- The third skyBase is in airBetween -> hazeOver -> airTint.
skyBase (common.js:135-166) costs 2 normalizes, about 8 exp and 3 pow, and the prairie's low warm sun takes its low-sun branch.
The streak sA/sB (painted.js:594-595) is 2 noise samples computed unconditionally. Build 44 had 1, and only inside the rock branch.
farLightAt (painted.js:974) makes 4 storage-buffer loads on every pixel, inside the window as well.
- fix: - Wrap line 1003's sky term in `if (shine > 0.001)` and line 1005 in `if (glass > 0.001)`. Neither reads a texture with implicit derivatives, so this passes WGSL uniformity analysis.
- Compute sA and sB only when rockAmt > 0.01 or L.y > 0.
- Read far light as one bilinear sample from the rgba8 layer of phone-pic-2. Until then, take a single point load inside the window, where far light is constant over one coarse cell (21 m).
- gain: 0.3-0.6 ms on the ground legs and about 0.3-0.5 ms in flight.
- risk: Low. Shine and glass are spatially coherent, so the branch divergence is negligible. The images are identical apart from the thresholds.
- sceptic's note: Confirmed: line 1003's skyColor(reflect) and line 1005's skyBase run on every terrain pixel, although they are weighted by shine and glass. A third skyBase runs in airBetween -> airTint. sA and sB (594-595) are unconditional.

Lines 1003 and 1005 were already in build 44, so they are not part of the regression. Gating them is exact and passes uniformity analysis, since skyBase and skyColor read no textures and sA/sB use textureSampleLevel. The exact streak condition is rockAmt > 0.01 || (L.y > 0 && faceS > 0), because `streak` also feeds snowCover.

The estimate is inflated. Two skyBase calls (about 14 transcendental ops each) plus two samples on ~0.4-0.5 MP of terrain come to about 0.1-0.2 ms at full clock, not 0.3-0.6.

The far-light part is wrong. farLightAt blends four cells bilinearly (farlight.js:140-145), so far light is not constant over a cell. A point load would print 21 m squares into the shadows and the sky light inside the window, visible from the air.
- sceptic's better fix: Apply the shine, glass and streak gates (exact). Leave farLightAt bilinear, or move it into the rgba8 bake if phone-pic-2 is done.

### phone-pic-6 [perf, severity high after verification, effort M] Terrain LOD uses horizontal distance and one global height box, so from 300 m it draws about 2x the pieces and sub-pixel slivers
- files: src/gpu/terrainlod.js, src/gpu/engine.js, src/gpu/wgsl/painted.js
- evidence: terrainlod.js:63-66: _dist2 measures xz distance only. _visible (54-61) uses yMin/yMax, which engine.js:135-137 sets to the window and world min/max (-30 / +60) for every node.
The vertex morph uses distance(xz, F.cam.xz).
I ran TerrainLOD.select read-only in scratch scripts:
- 300 m, pitch 0.35: 543 pieces (level 0: 128, level 1: 96, level 2: 63, all beneath the eye), against 259 with 3D distance and tight bounds.
- 300 m, pitch 0: 364 pieces, against 225-244.
- Dive at pitch 0.62: 484 against 229.
- Looking down from 300 m: 400 pieces, against 97. There, 0.5 m cells give about 3-4 triangles per pixel.
Each piece is 512 triangles with a 24-38-fetch vertex shader, run in both the binning pass and the render pass on Adreno. Triangles beyond about 3 km from 300 m are about 7.5 px wide and 0.2-0.6 px tall, so 2x2 quads overshade them about 4x.
- fix: Use one crack-safe 3D metric everywhere: d = sqrt(dxz^2 + max(0, camY - yRef)^2), where yRef is a per-frame uniform (the ground height under the camera, clamped to the window max) stored in F.lod.z.
Apply it in _dist2, by passing camY to select(), and in the vertex-shader morph. It depends only on xz, so neighbouring pieces stay consistent.
Add per-node height bounds for _visible from a small CPU-side min/max pyramid of the coarse world (1024^2 down to 1, built once per window shift).
Optionally, when camY is above about 150 m, scale REACH for levels 6 and up by 0.8 to thin the slivers.
- gain: Flight: 0.5-1.5 ms (roughly 280k to 130k terrain triangles, fewer slivers). Looking down: more. Ground: about 0.
- risk: Medium. The CPU and vertex-shader formulas must match exactly, or cracks appear. The constraint that each level reaches at least 1.5x the previous one still holds, because the metric is monotone.
- sceptic's note: Confirmed and reproduced. _dist2 measures xz distance only (terrainlod.js:63-66), and yMin/yMax are global (engine.js:135-137). The prairie's coarse world reaches 537 m (built in node), so yMax is about 597 m, above a 345 m flying eye, and every piece under the eye passes the frustum test.

I ran TerrainLOD.select read-only with the real coarse heights (scratch scripts lod2.mjs and lod3.mjs). At 300 m over the start:

| view | now | 3D metric + tight bounds | 3D metric alone |
|---|---|---|---|
| pitch 0.35 | 596-609 | 242 | 279 |
| level | 383-401 | 215-219 | 255 |
| pitch 0.62 | 547-554 | 167 | 209 |
| looking down | 446-451 | 77-80 | 88 |
| on the ground | 398-435 | 391-410 | — |

At pitch 0.35, 152 of the pieces are level 0 and 106 are level 1, all under the eye and off screen, but still vertex-shaded in the binning pass. The ground is about unchanged.

Looking down, 0.5 m cells at 345 m are about 0.66 px, so roughly 4-5 triangles per pixel of the heaviest fragment shader in the frame, with heavy quad overshade. That is part of the route ('look down').

The 3D metric is crack-safe, because the per-frame dy is the same for every vertex and the metric stays 1-Lipschitz in xz. Risks: a constant dy coarsens hills that rise toward a low-flying eye (buttes of 120-185 m). Plants and flowers share `_visible`, so per-node bounds must not break those callers. The estimate is plausible and probably conservative for the look-down view. Severity should be high, not medium.
- sceptic's better fix: Step 1, small: add the 3D metric alone. Use dy = max(0, camY - yRef) in _dist2/select and in the vertex-shader morph (F.lod.z). Set yRef to the ground under the camera, raised toward the highest coarse height within about dy, so hills near the eye stay fine. Step 2: per-node height bounds from a min/max pyramid of the coarse world, used only for the terrain's own selection. Keep the global box for plants' _seen and flowers.

### phone-pic-8 [perf, severity low after verification, effort S] Trees are vertex-shaded out to 3200 m although the shader lets them go beyond about 1.3-1.7 km, after about 20 reads
- files: src/gpu/plants.js
- evidence: plants.js:650 sets far = k.reach * (k.reach > 1000 ? 1 : scale) + half*1.42. plants.js:654 ignores `above` for reach > 1000. There is no pixel-size cull.
The vertex shader reads S, X, Sh, wind, the stream and whirl loops, E, P, fieldBilinear(tH) (4 loads), grav and M before the let-go test at plants.js:314, `if (toCam > reach || shown <= 0.0)`. There, shown = smoothstep(2.5, 5, pxSize) and pxSize = 7*size/(toCam*misc.w).
At 0.75 MP, shown reaches 0 at about 1.3-1.7 km, so about 70% of the reach area is vertex-shaded twice on Adreno (binning and render) for nothing. Groves already draw the far forest.
- fix: On the CPU, per kind:
- dmax = 7*sizeMax/(2.5*misc.w);
- far = min(far, dmax) + half*1.42;
- add above^2 for all kinds, not only reach < 1000.
In the shader, compute toCam and pxSize from the instance's base position and size first, and return before any field read.
- gain: 0.2-0.8 ms, the most from the hill and at 300 m.
- risk: Low. Only geometry that is already invisible is removed. sizeMax must bound each kind's instance sizes.
- sceptic's note: Confirmed: plants.js:650 keeps trees (reach 3200) at full reach, and line 654 ignores height for them. Before the let-go test at :314 the vertex shader makes about 10 reads (S, X, Sh, wind, E, P, and tH as 4 loads), not about 20; grav and M are read after the test.

At 0.75 MP, misc.w is about 0.0022, so a size-1 tree is let go at about 1.27 km and the largest prairie tree (thorn, 1.6) at about 2.0 km. Plants exist only inside the 3 km window, so the waste is the part of the window beyond about 1.3-2 km: roughly a third to a half of the visible tree chunks from the window's middle, not 70% of the reach area. The gain is likely 0.1-0.3 ms.

The fix is exact if sizeMax bounds each kind's sizes. Caveat: adding `above` (camera height over the ground beneath it) for trees can cull trees on a hill higher than that ground, under a flying camera.
- sceptic's better fix: Reorder the shader: read tH, compute toCam, pxSize and shown, early-out, and only then read the other fields. This is exact. On the CPU, per kind: far = min(k.reach, 7*sizeMax/(2.5*misc.w)) + half*1.42, without the `above` term for trees, or using the chunk's own height instead.

### phone-pic-10 [quality, severity medium after verification, effort M] Governor knobs do not own the costs that grew: plants skips trees, resolution has a floor, and far detail has no knob
- files: src/main.js, src/gpu/plants.js, src/gpu/terrainlod.js, src/game/folk.js
- evidence: main.js:194-202 has these knobs:
- resolution: RES_STEPS 1 to 0.5;
- particles;
- simulation;
- clouds: 30/22/15;
- plants: plantReach 1 / 0.72 / 0.5 / 0.36.
plantReach scales only kinds with reach < 1000 and the flower squares (plants.js:650), not trees (3200) or groves. Shrinking the squares exposes more of the expensive ground, so the trials read -0.58 to -2.0 ms.
The flower leg fits about 4.7 ms fixed plus about 8.4 ms/MP. Cutting pixels 2.56x (1.92 to 0.75 MP) only took about 20.8 ms to 11 ms, so the run ended at the resolution floor.
TerrainLOD.setDetail(range0) (terrainlod.js:42) exists but nothing calls it. The game/folk.js reaches (fields and paths 7 km, far houses 9 km, villages 14 km) are fixed.
- fix: Add a 'far' knob with 3 steps:
- terrain range0 44 to 36 to 30 through setDetail, plus the REACH scale for levels 6 and up;
- grove reach x1 / 0.75 / 0.55;
- fields and paths reach 7 to 4.5 to 3 km, and far houses 9 to 6 km;
- haze threshold for the cheap beyond-window variant (phone-pic-3) 80% to 65% to 50%.
Extend 'plants' to own the tree let-go pixel size (2.5 to 3.5 to 5 px, feeding phone-pic-8's cull) and the grass-clump detail distances.
Keep 'resolution' for the ground per-pixel cost and 'clouds' for CLOUD_STEPS and cloudsBetween.
When the eye is above 100 m, order the governor to try 'far' before resolution.
- gain: 0.5-2 ms of headroom in flight before resolution drops. It does not reduce the floor but lets the governor hold about 0.8 MP at 300 m.
- risk: Low to medium. Coarser far steps can show a visible change in far detail while flying, so step it only when the camera moves less than about 30 m/s, or fade over 1 s.
- sceptic's note: Confirmed: the knobs are at main.js:194-202. plantReach scales only kinds with reach < 1000 and the flower squares (plants.js:650, flowers.prepare). TerrainLOD.setDetail is never called. Folk reaches are fixed (game/folk.js:1193/1196/1223: 14/7/9 km).

One claim is wrong: groves do scale with plantReach (plants.js:576, far = 16000*min(1, scale*1.2)). That shrinking the squares 'exposes more of the expensive ground', and so explains the negative trials, is a plausible guess but not shown; the trials are 24-frame work means in a moving view.

Changing range0 at run time is crack-safe, because engine.js writes F.lod.x from lod.range0 every frame. The 'far' knob matches NOTES' 'make every new cost governable'. Its haze-threshold step depends on phone-pic-3, which I refuted.
- sceptic's better fix: Add the 'far' knob without the phone-pic-3 step. Its steps: range0 through setDetail plus the REACH scale for the far levels (with phone-pic-6's metric), grove reach, field and path reach, and far-house reach. Fade the folk reach changes. Let 'plants' own the trees' let-go pixel size (phone-pic-8). Make the knob's loss depend on altitude, so that in flight the governor picks it before resolution.


## Lens phone-cpu

Summary: The window move is the biggest page cost. In node with a mock GPU it costs about 31 ms warm and 54 ms cold (b134: 74 ms), which comes to about 57-104 ms on the phone. About 70% of it is the per-cell half-float strip conversion in sim.makeRect, with another 6.5-15 ms in stream.move's 50 MB of array memmove and the cover loop, plus 15.8 MB of writeTexture. Moving the conversion into the tile worker, building the arrays across frames and swapping them in keeps every move frame under about 4 ms. Mean page work grew from 1.27 to 4.01 ms, while JS logic only doubled (0.27 → 0.6 ms here, about 1.2 ms on the phone). The rest is most likely the roughly 640 encoder calls per frame (283 plant chunk draws join exactly into 20, 160 flower draws into about 34) and about 700 kB of garbage per frame (b134: 223 kB); that split is inferred, so the per-part instrumentation should be added first. The start-view hitches come from starting at 1.92 MP (about 29 ms of picture at full clock, 11 s to settle), three pipelines compiled synchronously during play ('house fuel' on frame 1 costs 45-120 ms on this phone), and a 25 ms first frame (about 50-75 ms on the phone) from folk layouts and the home village waking, which the warm-up skips. All of these can move behind the loading screen.

### phone-cpu-1 [perf, severity high after verification, effort L] Window move: per-cell half-float strip conversion in sim.makeRect is about 70% of the 57-104 ms move frame. Do it in the tile worker and upload ahead of time
- files: src/gpu/sim.js, src/world/stream.js, src/world/mapgen.worker.js
- evidence: sim.shift (src/gpu/sim.js:302-353) refills every strip with makeRect (sim.js:242-274) and writeRect (sim.js:275), at sim.js:332-333. makeRect runs a closure per cell and calls toHalf per channel. In node with a mock GPU (harness.mjs, the real b222 sources, the prairie home window), one move east cost about 31 ms warm (31-50 ms over 12 east/west moves) and 54-57 ms cold (b134: 74 ms). makeRect accounted for 21.5-32.6 ms of that. Warm cost by field (ms): orig 2.7, S 2.2, kind 2.0, L0 1.8, L 1.7, H 1.7, Gr 1.4, V 1.3, X 1.3, ground 1.05, D 1.0, B 1.0, G 0.9, Sh 0.35. writeRect itself takes only 1-1.3 ms. engine.shift issues 24 writeTexture calls totalling 15.78 MB. Node here runs about 1.5-2x faster than the phone, which fits the phone's 104/80/57 ms window-move hitches.
- fix: 1) Move the packing code (the per-field rules in makeRect: half floats, rgba8, r32f) into a module the tile worker can import. When buildView finishes a tile, the worker also returns that tile's packed GPU bytes for each field (transferable ArrayBuffers). The worker already builds tiles a window ahead; see stream.update and the `inc` tiles in prepare. 2) The main thread then uploads the strip for the upcoming move into staging textures (one strip-sized texture per format, or reuse the scratch textures) one field per frame during the frames between prepare and move. That is about 1 MB of writeTexture per frame, with no conversion. 3) On the move frame sim.shift issues only copyTextureToTexture calls: shifted cur→oth, staging→strip, oth→cur. Until the strips are staged, the existing keepReady gate holds the move back. Interim option if this is too much work: keep makeRect on the main thread but run one field per frame after prepare, so 14 fields spread over 14 frames at about 1-3 ms each.
- gain: Takes about 40-75 ms of page work off the move frame on the phone (the makeRect share of 57-104 ms). With the interim one-field-per-frame option, the move frame drops by the same amount and each of the following 14 frames gains about 1.5-4 ms.
- risk: Medium. Strips must line up exactly with the window after the shift, and the KEEP fields (sim.js:454) write saved data back into oth. They must still land after the staged strips, or a staged strip will overwrite them. The worker needs the same toHalf rounding as the main thread. Validate by comparing a texture readback against the current path.
- sceptic's note: Confirmed. sim.shift (src/gpu/sim.js:302-353) fills every strip with makeRect (242-274), which runs a per-cell closure through a shared `each` helper. I re-ran the other agent's harness on the b222 sources. One move cost 62.5 ms cold, of which sim.shift was 44.2 ms and makeRect 41.1 ms. Warm moves cost 30.4-47.4 ms, with makeRect at 21.1-31.5 ms (about 70%). writeRect took 0.9-1.3 ms. The calls total 24 writeTextures and 15.78 MB. Node is about 1.6-1.8x faster than the phone, which reported moves of 98/77/57 ms, so the estimate holds. Two problems with the proposed fix. (a) The interim option, one field per frame after prepare, does not work as written. makeRect reads this.map in window coordinates, and the strip cells only reach map inside stream.move. Before the move they exist only in the tiles, so the conversion would have to read tile data. (b) The worker route would keep about 2 MB of packed bytes per tile across a 72-tile cache, roughly 150 MB more memory on the phone, and the finding does not mention this. Most of makeRect's cost is closure and megamorphic call overhead, not the half-float maths. In /tmp/claude-0/-home-user-biomesss/22cbe42f-854d-5311-bf03-016206abf1db/scratchpad/audit/verify-phone-cpu/mkrect.mjs, plain loops wrote identical bytes and were much faster on a 128x1024 strip: kind 2.0->0.3 ms, L 1.8->0.8, H 1.75->0.6, orig 2.7->1.2.
- sceptic's better fix: Step 1, cheap and with almost no risk: rewrite makeRect as one plain loop per field. Hoist the arrays, use no closures, and replace Math.round(255*Math.min(1,x)) with a clamped integer form. Check it with a byte-for-byte comparison against the current output for every field. That takes about 2/3 of makeRect off, about 13-14 ms in node and roughly 20-25 ms on the phone, with no change to the look, the physics or the worker protocol. Step 2, only if the move frame is still a hitch: build each strip's bytes from the incoming tiles' data, not from map. Do this on the main thread, one field per frame, from stream.ready until the move. Cache the result under the move target and let sim.shift use it, falling back to makeRect if the cache is missing. Write KEEP restores after the strips, as today.

### phone-cpu-2 [perf, severity medium after verification, effort M] Window move: 50 MB of CPU map memmove plus the cover loop in stream.move, and a 1-5 ms prepare frame. Build the shifted arrays across frames and swap them in
- files: src/world/stream.js, src/gpu/flowers.js, src/gpu/plants.js, src/gpu/engine.js
- evidence: WorldStream.move (src/world/stream.js:124-150) calls shiftArray (stream.js:164) on every map channel and on cover (stream.js:128-129). It then copies tile rows in with a.set and runs a per-cell cover loop. Measured in node (movepart.mjs): stream.move took 6.5-15 ms, of which shiftArray copied about 50 MB in 3-8.4 ms (layers and soil about 1.5 ms each). The frame before the move (stream.prepare → movePlants, stream.js:152-157) took 1.1-5.5 ms. Inside engine.shift (engine.js:475-498), flowers.shift took 0.14-3 ms (it allocates a new Uint8Array and loops per cell). plants.reload rewrites the whole instance buffer (0.35 MB writeBuffer). The rest of engine.shift was about 0.4 ms. The phone runs about 1.5-2x slower, so this is roughly 15-35 ms of the move frame.
- fix: 1) After prepare, a sliced job builds the shifted CPU arrays into back buffers: allocate one spare per channel once (about 50 MB, or reuse the arrays freed by the previous swap). Each frame it processes a band of rows: copyWithin or set from the old array, plus rows from the tile data, plus the cover rows. Budget it at about 1.5 ms per frame. On the move frame, stream.move only swaps the array references in `map` (one array per channel), so it costs near 0 ms. Readers that cache typed-array references (sim, flowers, folk, lod) must re-read them from map after the swap. 2) Slice movePlants by plant kind across frames; prepare already caches its result in `this.prepared`. 3) Rewrite flowers.shift to use copyWithin on its existing array instead of allocating and looping per cell. 4) Double-buffer the plants instance buffer: write the new one during the slice frames and swap bind groups on the move frame.
- gain: Takes about 12-30 ms of page work off the phone's move frame. The prepare frame falls from about 2-10 ms to at most about 1.5 ms. The extra cost is about 1.5 ms per frame for roughly 10-15 frames.
- risk: Medium. Any code that holds a typed-array reference across the swap will read stale data. Grep for cached `map.X` references in game/ and gpu/. A move that changes direction while a job is in flight must restart the job; keepReady already gates the move.
- sceptic's note: Partly confirmed. stream.move (src/world/stream.js:124-150) shifts about 48 MB of CPU arrays (ground 4, layers 16, soil 16, paint 4, cover 4, plus the small byte arrays) and runs the per-cell cover loop. In my harness run stream.move took 15.4 ms cold and 6.5-12.7 ms warm, mostly about 7 ms. That is roughly 25% of the move frame, so roughly 10-25 ms on the phone. The 15-35 ms estimate is a little high. Map arrays are not written at run time outside stream.move (grep found nothing), so back buffers built across frames are feasible. But they hold about 48 MB of extra RAM for good, on top of the map and a tile cache of about 58 MB. The rest of the fix is not worth doing: the prepare frame (0.9-5.8 ms) is a separate frame and causes no hitch at 4 ms mean page work. In my run plants.reload took 0.03-0.15 ms and flowers.shift 0.13-1.4 ms. Double-buffering the plants instance buffer saves nothing measurable.
- sceptic's better fix: Do phone-cpu-1 first, then measure again. If stream.move is still the main cost, add back buffers only for the arrays that dominate the copy (layers, soil, ground, cover; or all 10 if they must swap together). Fill them over about 5-10 frames between stream.ready and the move, then swap the references in map. Grep for cached map.X references before doing this. Keep movePlants, plants.reload and the plants buffer as they are. Optionally make flowers.shift copy rows in place with a preallocated scratch array: a small, safe change.

### phone-cpu-3 [perf, severity low after verification, effort S] Three compute pipelines are compiled synchronously during play, and the shift scratch textures are created at the first move. Create them at load with the Async calls
- files: src/gpu/sim.js
- evidence: Three pipelines are made with device.createComputePipeline (sync) at first use, not at load: 'particles move' (sim.js:360, first window move), 'changes' (sim.js:405, first census) and 'house fuel' (sim.js:666, layout 'auto', on the first folk.update that adds fuel, which is the first play frame at the home village). Every other pipeline is made with createRender/ComputePipelineAsync at load. The mockgpu.mjs log of resources created after loading=false showed 'house fuel' on frame 1, and 'particles move' plus three 1024² scratch textures (r32float, rgba8unorm, rgba16float, created at sim.js:325) on the first move. The phone probe (site/probe/index.html:680-700) measured 'first use' of a compute pipeline, compile included, at 45-120 ms on this phone. A sync compile blocks the page thread for about that long.
- fix: In Sim's async load, create all three pipelines with `await device.createComputePipelineAsync(...)` in parallel with the others; give 'house fuel' an explicit layout or keep 'auto'. Also allocate the three scratch textures there. Optionally dispatch each once (0 workgroups, or one on a dummy rect) during the warm-up so the driver's lazy work also happens behind the loading screen.
- gain: Removes a 45-120 ms hitch in the first second of play (house fuel), a pipeline-compile and allocation share (about 10-40 ms) of the first window move, and a compile hitch at the first census.
- risk: Low. It adds 3 short async compiles at load (well under 100 ms, in parallel) and about 12 MB of textures held from the start instead of from the first move.
- sceptic's note: The code location is confirmed. The impact is overstated. 'particles move' (sim.js:360), 'changes' (sim.js:405) and 'house fuel' (sim.js:666, layout 'auto', from folk.js:230 addFuel) are created with synchronous createComputePipeline during play. The three scratch textures (r32f, rgba8, rgba16f: 16 MB, not 12) are created at the first move. However, in Chrome, WebGPU calls go through Dawn's wire client: createComputePipeline serialises the call and returns at once. The compile happens in the GPU process, so it does not block the page thread, and it cannot account for the page work at the first move. In node, the cold first move (62 ms against 31 ms warm) is explained by cold JIT alone. The 45-120 ms probe figure (site/probe/index.html:680-700) covered four texture creations, two awaited pipeline compiles of the heavier sim shader, an init submit and a GPU round trip. It is not a compile-only cost, and Chrome's on-disk pipeline cache usually saves later runs from it. In the report, the 00:00 and 00:01 hitches show 41 ms of GPU work, which the GPU load alone explains. So the effect is at most a GPU-side stall that is not measured.
- sceptic's better fix: Keep the fix, because it is cheap and safe. Create all three pipelines with createComputePipelineAsync in Sim.load, alongside the others ('house fuel' can keep layout 'auto' and use getBindGroupLayout(0) later). Create the scratch textures and the fuel atlases/buffers there too. Do not count on removing a 45-120 ms hitch. Check it with a phone report that times the first move and the first play second.

### phone-cpu-4 [perf, severity medium after verification, effort S] Start view begins at 1.92 MP and takes 11 s to come down, and the benchmark's costing block forces it back up. Seed the knob levels from the warm-up and stop fixQuality from overriding them
- files: src/main.js, src/core/governor.js
- evidence: The resolution knob starts at engine.resLevel = level 2 (1.92 MP) with particles 0, simulation 1, clouds 0 and plants 0 (main.js:194-202). At about 14 ms/MP at full clock, the picture costs about 29 ms of GPU work there. That matches the 41 ms of GPU work seen in the first two seconds. The governor steps down one level per decision, so it took 11 s and 10 steps to reach the floor. Even the floor costs 17.4 ms of work, against a ceiling of 11 ms. The benchmark's fixQuality (main.js:516-517) forces resolution 2, particles 0 and simulation 1 for its parts-costing block, which explains the 00:24-00:25 hitches. The warm-up (main.js:221-225, 28 calibration frames with a 160-unit burst) already runs with GPU timers before play.
- fix: 1) After the calibration frames, compute picture ms per MP at full clock from the timer readings. Pick the starting resolution level (and plants/clouds) as the largest level that fits about 0.8 × cap, and pass it to addKnob as `level`. Also save the levels the governor settles on in localStorage (try/catch) and start from them next time. 2) Make fixQuality(true) freeze the current levels (governor.enabled = false) instead of forcing resolution 2. Or cost the parts at the current level and scale them. 3) Let the governor take two steps per decision while work is above 1.5 × cap.
- gain: Removes most of the first 2-11 s of overshoot: start-view GPU work goes from about 41 ms to about 11-17 ms. Also removes the benchmark hitches at 00:24-00:25.
- risk: Low to medium. A wrong estimate from the first frames could start too low; saved levels keyed by device and build guard against that. Benchmark numbers taken at the current levels are no longer comparable with older runs at level 2.
- sceptic's note: Confirmed. Engine.resLevel starts at 2 (engine.js:37). RES_STEPS[2]=0.8 of a 3.0 MP canvas gives 1.92 MP, and level 6 gives 0.75 MP. The governor ignores the first 45 frames, then takes one step per trial (SETTLE 8 + MEASURE 24 frames, about 1 s). It goes for the cheapest loss first: clouds, plants (put back), resolution, particles... The report shows 10 changes from 00:01 to 00:11. fixQuality(true) (main.js:516-517) forces resolution 2, particles 0 and simulation 1 for the parts table at 00:24. force() does not log, and the log then shows 'resolution 2 > 3' at 00:25, followed by another descent to 00:32. So 4 of the 6 hitches at the start and at 00:24-25 happen only in the benchmark, and the benchmark also overshoots for about 8 s after that block. The gain is overstated. 41 ms is GPU time as it ran, not work at full clock. At the floor, the start view still costs about 17-24 ms of work ('from the hill' mean 24.0), not 11-17. Starting there would still remove the start hitches, because GPU time as it ran would fall to about 25 ms.
- sceptic's better fix: The simplest robust option sits inside the governor. While work is above about 1.5x cap, jump resolution to the level whose predicted cost fits: MP_target ≈ MP × cap×fill/work, rounded to the next RES_STEPS level. Do not walk one level per second. Also store the settled levels per place in localStorage (wrapped in try/catch, keyed by place and build, clamped to at most a few steps below the default) and start from them next time. Skip all of this under ?nogov, ?res, ?sched and in tests, so the grey test place and the picture tests stay fixed. In the benchmark, make fixQuality(true) only freeze the current levels (governor.enabled = false), or drop the unusable switch-off table from the quick check. Seeding from the warm-up's picture timer slot also works, but it is more plumbing.

### phone-cpu-5 [perf, severity low after verification, effort S] First play frame does about 25 ms of JS here (about 50-75 ms on the phone) because the warm-up never runs folk. Run folk and every pipeline in the warm-up
- files: src/main.js, src/game/folk.js, src/game/villages.js, src/gpu/folk.js
- evidence: Folk is created at main.js:183, after engine.load, and the calibration loop (main.js:221-225) only calls engine.frame. In the harness, play frame 1 took 24.6 ms: folk.fill 10.6 ms (layout() plus checkLayout for all 104 prairie villages, memoized in v.lay afterwards, 10.9 ms), folk.update 4.6 ms (the home village wakes, plus the first addFuel) and engine.frame 8.3 ms (cold JIT on the folk and streak paths). Frames 2-6 settle to about 1 ms. At 1.5-2x for the phone that is about 50-75 ms, plus the house-fuel compile from phone-cpu-3.
- fix: Create Folk before the warm-up. In its constructor, or in a sliced loop during loading, compute layout() for every village (that fills v.lay). During the calibration frames, call folk.update(dt) and folk.fill once or twice each so the home village wakes behind the loading screen. Also draw at least one instance through each lazily used pipeline (people, streaks, hole, devils, addFuel) once, so JIT and driver first-use costs land there too.
- gain: Removes a 50-75 ms first-frame hitch on the phone. With phone-cpu-3, play starts without a stall over 10 ms.
- risk: Low. Loading takes about 15-25 ms longer. Make sure warm-up folk.update does not advance game state visibly, for example by using dt = 0 or restoring the clock.
- sceptic's note: Confirmed in the harness. Play frame 0 took 28.1 ms: folk.fill 12.2 (layout() and checkLayout for 104 villages; the harness measures that alone at 10.2 ms), folk.update 5.1, engine.frame 9.7. By frame 3 it was about 2 ms. On the phone that is probably 40-55 ms, once per load. It lands in the first second, which is already GPU-bound (00:00 hitch: 41 ms of GPU work), so it removes at most one late frame per session. Folk is already created before the warm-up (main.js:183, before 211-225), so the fix's 'create Folk before the warm-up' changes nothing. The real change is to run folk during the warm-up.
- sceptic's better fix: In the Folk constructor, which runs behind the loading screen, compute layout(v) and the coarse checkLayout for every village, so v.lay is ready. Call folk.update and folk.fill once or twice in the calibration frames. This also wakes the home village and issues addFuel. Together with phone-cpu-3 that moves the remaining first-use work behind the loading screen. Afterwards, reset anything the warm-up advanced (world.time is already reset nearby).

### phone-cpu-6 [perf, severity low after verification, effort S] About 640 pass calls per frame, of which 283 plant chunk draws join down to 20 and 160 flower draws down to about 34
- files: src/gpu/plants.js, src/gpu/flowers.js
- evidence: The mock GPU counted about 641 pass-level API calls per frame at the start view (b134: about 455 draws), with 478 drawIndexed (b134: 455) and 353 when flying. Logging drawIndexed arguments showed: plants.draw issues one draw per chunk per kind, and 283 of them become 20 if consecutive chunks with the same mesh and contiguous instance ranges are joined. That is exact; nothing extra gets drawn. drawGroves (one draw per 3072 m chunk) goes from 18-20 to 5. flowers.draw issues one draw per tile in distance order (_ord sort, flowers.js:425): 160 draws become 144 if joined in that order, or 34 if sorted by detail, then mesh, then instance offset. Chrome on Android pays a few µs per encoder call through Dawn's validation and command serialisation; the exact cost on this phone is unmeasured.
- fix: plants.draw: when walking chunks for a kind, extend the current draw while the next chunk is visible and its firstInstance equals the previous firstInstance + instanceCount; emit one drawIndexed per run. Do the same in drawGroves. flowers: sort the visible tiles by (detail level, kind, tile instance offset) instead of by distance. They draw opaque with a depth test, so front-to-back order only helps early-z a little. Then join contiguous runs the same way.
- gain: About 390 fewer encoder calls per frame. At an assumed 1.5-4 µs per call on the phone, that is roughly 0.6-1.5 ms of page work per frame, the biggest single item in the jump from 1.27 to 4.01 ms.
- risk: Low for plants and groves (exactly the same draws). Low to medium for flowers: losing distance order could cost a little GPU overdraw. Check the GPU timer before and after.
- sceptic's note: The draw counts are confirmed. My harness run showed plants 283 (20 if neighbours were joined), far groves 18 (5) and flowers 160 (144 in distance order, 34 sorted). In plants.draw and drawGroves (plants.js:571-662) there is no state change between chunk draws. movePlants packs each kind's chunks into contiguous instance ranges, so joining consecutive visible chunks with the same mesh is exact. The gain is speculative and probably overstated as page work. Chrome serialises encoder calls through the Dawn wire on the page thread at well under a microsecond each. Validation and Vulkan recording run in the GPU process, which is not counted as page work. The harness's 640 calls against the phone's 4.01 ms do not show that calls are 'the biggest single item'. Re-sorting the flowers risks extra overdraw in the picture pass, which is the bottleneck (11.18 ms at full clock), to save a little CPU.
- sceptic's better fix: Join the runs in plants.draw and drawGroves (exact, small change). For flowers, keep the order near to far. At most, sort by detail band first (detail already depends on distance) and by offset within each band, then join runs, and check the picture pass on the GPU timer. Measure the page-work change with phone-cpu-9's split before claiming a gain.

### phone-cpu-7 [perf, severity low after verification, effort M] About 700 kB of garbage per frame (b134: 223 kB). Math.hypot, _fillVillages closures, folkpose vector helpers and flowers._square
- files: src/game/folk.js, src/gpu/folkpose.js, src/gpu/flowers.js, src/gpu/folk.js
- evidence: Inspector sampling heap profile (harness ALLOC=1, start view): 702 kB/frame at b222 against 223 kB at b134. Flying: 495 against 127. Largest sources: folkpose helpers about 150 kB (armDirs, slerp, nrm, legIK, mul, rY return new arrays; the file comments 'allocation is fine here'); V8's Math.hypot builtin 110 kB (it allocates an arguments array); folk._fillVillages 88 kB (closures and arrays built per village per frame); _creature 57 kB; flowers._square 37 kB (literal arrays per tile). At 30 fps that is about 21 MB/s of allocation, so the young generation is collected several times a second. Each collection on the phone is about 0.3-1 ms, landing on random frames, which fits p95 5.2 ms against a mean of 4.0.
- fix: Replace Math.hypot(a,b[,c]) with Math.sqrt(a*a+b*b[+c*c]) in folk, folkpose, creatures and powers. Give folkpose helpers an `out` argument and module-level scratch Float32Arrays. In _fillVillages, hoist the per-village closures to methods and loop roads with index loops writing into a preallocated array. In flowers._square, use constant module-level arrays.
- gain: 700 → under 150 kB/frame. Roughly 0.2-0.4 ms of mean page work on the phone, plus fewer scavenge spikes (p95).
- risk: Low. These are mechanical changes, but folkpose out-parameters must not alias inputs. Compare poses on a fixed seed before and after.
- sceptic's note: Confirmed. A rerun with ALLOC=1 showed 732 kB per frame at the start view and 488 kB while flying. The top sources were Math.hypot 109/99 kB (the builtin allocates on every call), _fillVillages 90/78, _creature 59/54, flowers._square 37, and folkpose armDirs, slerp, nrm and pose together about 100. src/gpu/folkpose.js:34 does say that 'allocation is fine here'. The effect on page work is plausible but small, and it is not on the critical path: the game is GPU-bound and page work averages 4 ms of 33. The 0.2-0.4 ms gain is an upper-end guess.
- sceptic's better fix: Do the cheap part: replace Math.hypot with Math.sqrt(a*a+b*b[+c*c]) in the per-frame paths (folk.js has 46 calls, powers.js 19, flowers.js and gpu/folk.js a few). Also make the literal arrays in flowers._square constants at module level. Leave the folkpose out-parameter rework, the riskier part because of aliasing, until a phone trace shows GC pauses in frames.

### phone-cpu-8 [perf, severity low after verification, effort S] Per-frame JS doubled since build 134 (0.27 → 0.6 ms here). Far-village refresh and people posing run every frame at full rate
- files: src/game/folk.js, src/gpu/folk.js, src/gpu/folkpose.js
- evidence: Harness timings (mock GPU, same scene, same node): standing 0.59-0.64 ms at b222 against 0.27 at b134; walking 0.45-0.48 against 0.24; flying 0.41-0.43 against 0.15. Breakdown while standing at b222: folk.update 0.14, folk.fill 0.09 (_fillVillages loops over every village and road each frame), FolkDraw.prepare 0.14-0.17. Of that, poser.pose takes 0.07-0.14 ms for 15 people (about 5-9 µs each), and PEOPLE_FAR is 600 m. prepare also makes about 10 writeBuffers: 15 per frame and about 50 kB in total, against 10 and 18 kB at b134. flowers.prepare 0.08, engine.frame total 0.34. At 1.5-2x that is about 1.2 ms on the phone, against about 0.5 ms at b134.
- fix: 1) folk.fill: rebuild the far-village rows only when the camera has moved more than about 20 m, when a village wakes or sleeps, or every 8th frame. Otherwise reuse last frame's buffer and skip its writeBuffer. 2) FolkDraw.prepare: pose people beyond about 150 m every other frame (alternating halves) and people beyond 400 m every fourth frame. Only write the changed range of the instance buffer. 3) Pack the per-frame folk uniforms into one buffer so it takes one writeBuffer instead of several.
- gain: About 0.3-0.5 ms of mean page work on the phone, plus about 5 fewer writeBuffers per frame.
- risk: Low. Far poses update at 15 or 7.5 Hz, which does not show at that distance.
- sceptic's note: The per-frame JS is confirmed small. Standing: 0.83 ms in my run (folk.update 0.22, folk.fill 0.13, FolkDraw.prepare 0.21 of which pose 0.16, flowers.prepare 0.10). There are 15 writeBuffers per frame, 49 kB in all. I did not re-measure the b134 baseline. The 1.5-2x phone scaling does not hold for per-frame work: the harness's 0.7-0.8 ms against the phone's 4.01 ms is about 5x. So folk JS is a minor part of page work, and 0.3-0.5 ms is generous; 0.2-0.3 is more likely. The proposed refresh condition is unsafe. _fillVillages culls with a view cone (`seen`, folk.js:1167), so refreshing only on 20 m of movement or every 8th frame would leave stale rows when the camera turns, and far houses would pop in at the screen edges.
- sceptic's better fix: If done at all, key the cached far-village rows on camera position and direction, or remove the `seen` test from the cached list and leave culling to the GPU. Refresh at most every 2-4 frames, and always when a village wakes, sleeps, or its state changes. Posing people beyond about 150 m at half rate is safe. Measure on the phone first with phone-cpu-9.

### phone-cpu-9 [quality, severity medium after verification, effort S] The 4.01 ms page-work mean is not broken down by part. Add a per-part page-work split to the quick check, and stop bench.gpuTimes calling info() every frame
- files: src/main.js, src/core/bench.js, NOTES.md
- evidence: My best accounting of the phone's 4.01 ms (build 25: 1.27) is about 1.2 ms of JS logic (harness 0.6 ms × 1.5-2), about 0.2-0.4 ms of GC, and about 2-2.8 ms that is most likely the roughly 640 encoder calls plus 15 writeBuffers and the submit path at an assumed 2-4 µs each. That last part is inferred, not measured. NOTES.md:1945 still assumes 'page work ... is about 1 ms a frame'. Separately, bench.gpuTimes calls this.h.info() every frame (bench.js:170). info() (main.js:527-537) builds strings and calls folk.count(), which adds main-thread work during benchmarks outside the page-work measure.
- fix: In frame(), take performance.now() marks around stream and followWindow, folk.update, folk.fill, engine.frame (split into prepare and encode+submit) and the governor. Accumulate means and p95 over the quick check and report them with the existing work numbers. Optionally count encoder calls per frame through a thin wrapper enabled by a URL flag. In bench.gpuTimes, call info() once per run, or every 30 frames.
- gain: No direct gain. It turns the 2-2.8 ms that are currently inferred into measured numbers, so phone-cpu-6, 7 and 8 can be checked on the phone. Caching info() removes a few tenths of a ms per benchmark frame.
- risk: Low. performance.now() is coarse (about 0.1 ms) on Android Chrome, so rely on means over many frames.
- sceptic's note: Confirmed and needed. NOTES.md:1945 still says page work is 'about 1 ms a frame'. The node harness with a stand-in GPU reproduces only about 0.7-0.8 ms of the phone's 4.01 ms, so most phone page work is in places the harness cannot see: Dawn wire serialisation, writeBuffer/writeTexture copies, getCurrentTexture, submit, and timer readbacks. Without a split, phone-cpu-6/7/8 cannot be ranked. bench.gpuTimes does call this.h.info() every frame (bench.js:170) just to read .ref, and info() builds strings and calls folk.count(). But it runs in the timer's map callback, outside the page-work measure, and costs tens of microseconds, not 'a few tenths of a ms'.
- sceptic's better fix: Add performance.now() marks in frame(): followWindow/stream, folk.update, folk.fill, engine.frame split into prepare, encode, getCurrentTexture and submit, and the governor. Report means and p95 in the quick check. In bench.gpuTimes, read calibration.ref once (pass it in the hooks or cache it at start) instead of calling info(). An encoder-call counter behind a URL flag is optional.

### phone-cpu-10 [perf, severity low after verification, effort M] GPU side of the window move: sim.shift copies every field twice (about 276 MB), and far light re-marches over the following frames
- files: src/gpu/sim.js, src/gpu/farlight.js
- evidence: sim.shift (sim.js:302-353) copies each field cur→oth shifted, writes the strips, then copies oth→cur in full. The still textures (ground, orig, L0, kind) go through scratch textures, also twice. That is about 118 MB per pass over the fields plus 20 MB of stills, both doubled: about 276 MB of texture traffic in one frame. At the bandwidth this phone gets (about 20-30 GB/s effective for copies), that is roughly 10-18 ms of GPU work on the move frame, on top of a frame that is already at the 11 ms ceiling. farlight.js then re-marches over several frames after the move (GPU only). This is an estimate; GPU timer data for move frames was not available.
- fix: Short term: swap the cur/oth roles after the shifted copy instead of copying back (rebind the fields' bind groups, as the ping-pong already does each step), which halves the traffic. Spread the still-texture copies over the frames before the move into back textures that are swapped in. Long term: address the fields toroidally (sample at (uv + offset) mod 1) so a move only writes the new strips, about 1/8 of the window.
- gain: About 5-9 ms of GPU work off the move frame with the swap; about 15 ms with toroidal fields. This removes the GPU half of the move hitch, which the page-side fixes do not touch.
- risk: Medium for the swap: every bind group that references cur must follow it, and the sim's step parity must stay right. High for toroidal addressing, which touches every shader that samples the fields.
- sceptic's note: The copies are real. sim.shift copies every field cur->oth (shifted) and then oth->cur in full. The stills (ground, orig, L0, kind) and paintTex go through scratch textures twice. By my count about 101 MB of fields and 24 MB of stills are copied about twice each, roughly 240 MB copied, so 276 MB is about 15% high. The GPU cost is unmeasured: copies sit outside the timestamped passes, so 'GPU at work' never shows them. enc1 is submitted before the makeRect loop, so today the copies overlap the 30-100 ms of page work. The gain would only appear once the page-side fixes land. The 'swap' fix is harder than stated. Every sim stage's bind groups and the other passes' bind groups (plants, terrain, flowers..., through sim.viewAt(name, c, k)) are prebuilt for each step parity and schedule. Flipping cur/oth means either rebuilding hundreds of bind groups on the move frame, which is page work and would make the hitch worse, or prebuilding a mirrored set at load. 'Fi' is not shifted, so its parity must not flip.
- sceptic's better fix: After phone-cpu-1/2, first measure the move frame's GPU time, for example onSubmittedWorkDone timing of the move's submissions, or a timestamped compute pass before and after the copies. Only if it is still large, prebuild one mirrored set of bind groups at load, give Fi a full copy so it flips with the rest, and flip all fields with one 'swapped' flag. Optionally copy the stills into back textures before the move. Leave toroidal addressing for later.


## Lens phone-sim

Summary: At full clock the simulation costs about 4.0-4.2 ms per frame on the phone. Most of it is three 1024² stages. Per run, sand and snow costs 5.14 ms, ground state 2.39 and water depth 1.50. As run on the phone that is 7.4, 3.5 and 2.2 ms. These stages cost 2.6-4.3x what they did in build 15 (NOTES.md:448). The only stage with a per-cell skip for empty cells, water flux, stayed flat at 0.32 ms per run (it was 0.35). Every other stage reads and writes every cell, even though on the prairie home window 97% of 8x8 tiles hold no water, and 96.5% hold no sand, snow or water. The desert and snow maps are also over 97% dry. At level 2 this gives frame phases of 5.9 / 2.8 / 3.2 / 3.4 ms, with the sand stage alone on phase 0. Tile classes could save about 1.7-2.5 ms per frame on the prairie and about 1.0-1.6 on the desert and snow, by skipping dry tiles in the two water stages, lean or sleeping tiles in sand and snow, quiet ground marks and resting grass. That flattens the phase-0 spike. The governor's clock reference has to move off water depth first, or this skipping will corrupt its clock estimate.

### phone-sim-1 [perf, severity medium after verification, effort L] Sand and snow stage: split each run into per-tile FULL / LEAN / SLEEP classes instead of running the full body on every cell
- files: /home/user/biomesss/src/gpu/wgsl/sim.js, /home/user/biomesss/src/gpu/sim.js
- evidence: Cost: 1.40 ms per frame at full clock, which is 5.14 ms per run at level 2 period 4 (2.02 per frame as ran on the phone, phone-222 report). That is 2.6x build 15 (NOTES.md:448: 1.95 every frame). It is the phase-0 spike: the level-2 phase loads are 5.90 / 2.82 / 3.19 / 3.38 ms.

What the body does on every cell (GRANULAR, src/gpu/wgsl/sim.js:678-992):
- Reads at 715-728: X x5, ground x5, L x5, M x5, V, S, Wind and Grav.
- Slide loop at 750-785, with 12 pow per cell through tanSand/tanSnow.
- Air branch at 799-847: 4 more Wind samples and V x4.
- Samples: mAdv at 849, aWater at 863, Hs x5 at 870-881, K at 922.
- 6 dither16/cellRand calls, then 4 stores at 983-991.

Home-window census over 8x8 tiles with a 1-tile halo (scratch script asleep-grid.mjs):
- Prairie: 1.5% of tiles hold sand or snow; 3.5% hold sand, snow or water; 70.9% hold sand, snow, water or litter. Leaves cover 57.9% of cells, mean 0.09 mm.
- Desert: 70.2% of tiles hold sand. Snow: 97.7% hold snow.

Share of tiles a conservative wind rule lets sleep (tile grid-wind max x1.35 below the threshold of what lies there: sand 7, snow 6, leaves 6.5 m/s):
- Prairie: 39% in normal weather, 65% in a lull, 21% in strong wind.
- Desert: 35% in normal weather.
- fix: 1. Classify each tile from tile words in a storage buffer. GRANULAR already uses all 4 storage textures (oL, oA, oM, oH; PHONE_LIMITS storageTextures 4 at util.js:37), so the words go in a buffer, ping-ponged on the stage's own schedule. Each run writes the words for the next run:
   - Bits: has sand/snow/airborne/M, has water/ice/cold, and 'changed this run' (any output differs from its input).
   - Write them with one workgroup atomicOr, then workgroupBarrier, then lane 0 stores.
   - Before adding the barrier, restructure the early returns in NEIGH and the body: wrap the body in a function and remove the returns. n=1024 is a multiple of 8, so the guard never fires anyway.
   - Lane 0 reads the 3x3 neighbour words through workgroupUniformLoad at the top of main, so the class is uniform across the workgroup.
2. LEAN tiles: no sand, snow, airborne material, M, water, ice or cold in the 3x3; gravity normal; no power or foot rect touching the tile.
   - Decide 'gravity normal' from the uniform flags (u[15] and the power flags), never from the Grav field: it sticks at 0.99951 or 1.00098 in f16 and never reaches exactly 1.
   - Run only the leaves, ash and ember transport. Skip the slide loop and its pow, X x4, M x5, V x5, ground x4, the Grav/K/mAdv/aWater samples, and the sand and snow dither.
   - Store L=(0,0,leaves,ash), A=(0,0,z,w), M=0, H=ground.
3. SLEEP tiles: the tile was unchanged at the previous run across its 3x3, the tile's wind max x1.35 is below the threshold of what lies there (crowns use 8 m/s, unscaled), no foot or power rect touches it, and the ground and water words show no change. Skip the reads and all 4 stores.
   - This is safe because both ping-pong copies already hold the same values: the 2-run rule.
   - The tile's wind max comes from at most 9 wind texels, since a norm is convex.
4. Wake every tile (clear the words) when:
   - the world resets
   - shift() runs, unless the shift is a multiple of 8 cells
   - _restore runs
   - addFuel runs: sim.js:657-683 writes only the CURRENT copy of S and L, so mark the tiles it touches
   - the schedule level changes, since step() copies switched-off stages old to target at 555-590
5. Optional: a classify pass plus dispatchWorkgroupsIndirect with a separate lean pipeline, for better occupancy.
- gain: Prairie: 0.8-1.1 ms per frame (LEAN alone 0.55-0.9), with the phase-0 frame dropping from about 5.9 to about 2.5-3 ms at full clock. Desert: 0.3-0.5. Snow: 0.1-0.4, mostly from SLEEP in light wind. Near zero in storms and in flight, while frequent window shifts keep waking tiles.
- risk: This is the largest change in the audit: it touches the most-tested physics stage.
- A missed wake source leaves a sleeping tile frozen. Possible misses: a foot rect, addFuel, shift, or a power with a new flag.
- A wind threshold set too low stops leaves from lifting in gusts.
- Not identical, and shown only as an optional knob: on the prairie, the tiny crowns (≤0.05 on 96.8% of cells) shed leaves in gusts above about 8 m/s, which sprinkles litter everywhere. Keep that behaviour in the default.
- Tests (each at ?sched=0,1,2): sand.js, snow.js, desert.js, desert-wind.js, desert-pass3.js, desert-pass4.js, gravity.js, pass3.js, pass4.js, powers-phys.js, prairie-powers.js, lab-storm.js, world-keep.js, world-walk.js, folk-act.js, powers.test.mjs, plus the bit-exact A/B harness in phone-sim-4. SLEEP and dry tiles must match bit-exactly. LEAN may differ by at most 1 f16 ulp if it is a separate pipeline (FMA contraction differences).
- sceptic's note: The problem is real and in the right place. GRANULAR (src/gpu/wgsl/sim.js:704-992) runs its full body on every cell: about 37 fetches, 12 pow in tanSand/tanSnow and 6 pcg per cell, at lines 715-728, 750-785, 799-847, 849, 863, 870-881 and 922. I re-ran the analyst's census (quiet.mjs prairie) and got the same numbers: sand or snow in 1.5% of 8x8 tiles with a 1-tile halo, sand/snow/water in 3.5%, leaves on 57.9% of cells. The per-run arithmetic is right (1.40 ms per frame becomes 5.14 per run). The phase loads are worked out from the report, not measured.

The claimed gain is uncertain:
- 5.14 ms per run for about 84 bytes per cell is about 16 GB/s, so the stage is limited by latency and occupancy, not bandwidth or ALU.
- A LEAN branch inside the same pipeline keeps the same register allocation, so occupancy does not improve.
- LEAN still reads L, A x5, S, X, ground and Hs x5 and still does all 4 stores (about 68 of 84 bytes per cell).
- So 0.55-0.9 ms from LEAN alone is optimistic unless LEAN is its own pipeline (the optional item 5).

Correctness gaps in the spec:
(a) LEAN keeps A and leaf transport, but skips ground x4. Wherever A is airborne, the transport's climb/over term needs gnd[1..4] (hN at about line 822), so LEAN is not exact there.
(b) The SLEEP rules leave out several things. A sleeping tile never re-checks its own words, so any missed cause freezes it for good:
   - snowfall from K and U.wind.w on cold tiles (lines 922-923), which matters most on the snow map;
   - ash, which blows away above an unscaled u of 6 (line 928) and is missing from the threshold list;
   - the Grav field's tail: gravityAt switches back from gravityWant to the field when u[15] drops (line 183), and the field relaxes over about 0.3 s. A pile left steep by weightlessness should then slump, but its rect is gone and it was unchanged at the last run, so it sleeps and stands forever.
(c) At level 2, water runs twice per GRANULAR run, so its 'no change' word must be OR-ed over both runs.
(d) Every shift is 128 cells, always a multiple of 8. 'Wake unless the shift is a multiple of 8' therefore leaves the words pointing at the wrong tiles unless they are shifted too.
(e) A tolerance of '≤1 ulp' is not usable for an A/B check of LEAN: the dither and step() thresholds amplify 1-ulp differences over 120 steps.

The direction is sound. The 'high' rating rests on SLEEP, which is not safe as written.
- sceptic's better fix: Do it in two steps.

1. LEAN only. Its tile words are: has sand, snow, airborne sand/snow, M, water, ice.
   - The cold bit comes from a GROUND word, which stays in step with S.
   - The water bit is OR-ed over the water runs since the last GRANULAR run.
   - Run LEAN as its own pipeline: a tiny classify pass, then dispatchWorkgroupsIndirect, so LEAN gets its own register budget.
   - Keep the gnd x5 reads when A is present.
   - Measure on the phone.
2. Add SLEEP only after that, with the full list of wake and sleep conditions:
   - K or U.wind.w above zero on cold tiles;
   - ash blowing away when the unscaled u is over 6;
   - the Grav field changing: compare the tile's 3x3 Grav texels with the last run's, or keep tiles near a gravity power awake for about 2 s after it ends;
   - mist puffs;
   - words shifted along with shift(), or cleared;
   - a change of sim.off.
   Check it with the A/B harness: bit-exact for SLEEP, statistical for LEAN.

### phone-sim-2 [perf, severity high after verification, effort M] Water depth and water flux: a tile-level 'dry' class that skips all reads, and the writes after two dry runs
- files: /home/user/biomesss/src/gpu/wgsl/sim.js, /home/user/biomesss/src/gpu/sim.js
- evidence: Cost: water depth is 0.75 ms per frame at full clock, which is 1.50 ms per run at period 2 (2.9x build 15's 0.52). Water flux is 0.16 per frame, 0.32 per run.

WATER_DEPTH (src/gpu/wgsl/sim.js:552-671) has no early-out. Every cell:
- reads D, V, F x5, L, S, M, Grav and K (the rain sample at 613),
- runs the spring loop (608) and two 8-brush loops (608, 640),
- writes D (r32float) and V (rgba16float).

For a dry cell (d0=0, ice=0, no inflow, snow not melting) every term is zero:
- rain counts only if s.y>0.5;
- meltOf is zero when temp ≤ 0 (line 354);
- soakOf, evapOf and freezeOf are all zero at depth 0 and ice 0 (lines 356-372).
So the stored result is D=0, V=(0,0,0,0).

WATER_FLUX already has a dry-cell early-out (line 498, since 7ddab3b). Its 0.32 ms per run is the floor of 1 read + 1 write per cell.

The home windows have no water in 97.1% (prairie), 99.6% (desert) and 97.2% (snow) of tiles with a 1-tile halo.
- fix: 1. In water depth's previous run, set a per-tile bit 'all cells dry and nothing added' (d=0, ice=0, melt=0, rain term=0, m0.w=0, no inflow) into a storage-buffer word, ping-ponged on the stage's schedule.
2. At the top of main, lane 0 decides the class, broadcast with workgroupUniformLoad. A tile is DRY when:
   - its 3x3 tile words are dry;
   - K at the tile's corners is 0 and U.wind.w is 0, or the tile is cold. K is coarse, so the corner texels bound the bilinear sample.
   - none of these are active: a spring, a water or ice brush, the portal (U.portal[0].w), the time power (U.more.x), a clash, a spout, a splash, or a lift. The rects these use exist as uniforms.
   - GRANULAR's word shows no lifted water (M.w) or melting snow;
   - it is not a rim tile (the rim takes L0.z, line 662).
3. A DRY tile stores D=0 and V=0 without reading anything. After 2 consecutive DRY runs, skip the stores too: both copies then hold zeros.
4. Give flux the same tile skip on its writes, reusing the same words (flux runs just before, in the same pair).
5. Wake all tiles on the same events as phone-sim-1: reset, shift, _restore, addFuel and a schedule change.
- gain: Water depth: 0.75 down to about 0.03-0.17 ms per frame. Flux: 0.16 down to about 0.02-0.08. Total 0.6-0.85 ms per frame on all three maps in dry weather. Under warm rain across the window the gain shrinks to near zero, since the rain term is non-zero everywhere.
- risk: Do phone-sim-3 first. Water depth is the governor's clock reference (engine.js:295); making its cost depend on content breaks the governor.
- A missed source of water leaves a tile at 0. Possible misses: rain from the K texture, snowmelt under fire, the rewind's L0.z, the portal exit, a new power.
- Tests: water.js, level.js, erode.js, steam.js, desert-ice.js, fire.js, interact.js, powers-phys.js, prairie-powers.js, lab-storm.js, soak-map.js (conservation), world-keep.js, powers.test.mjs, each at ?sched=0,1,2, plus the bit-exact A/B harness in phone-sim-4. Dry tiles must match bit-exactly.
- sceptic's note: Confirmed. WATER_DEPTH (lines 552-671) has no early-out and reads D, V, F x5, L, S, M, Grav and K on every cell. For a cell with d0=0, ice=0, no inflow, no rain and no melt, everything works out to zero:
- rain only counts when s.y > 0.5;
- meltOf is 0 at or below 0 °C;
- soakOf, evapOf and freezeOf all give 0 (freezeOf gives min(0, ...) or -min(0, ...));
- every d0*lift/spout/clash/splash term is 0;
- vel *= d/0.0015 makes the velocity 0.
So it stores D=0 and V=0 exactly. Flux already has the d0≤0 early-out at line 498 (commit 7ddab3b checked). The census matches: 97.1% of prairie tiles are dry, halo included.

The stage does about 50 bytes per cell in 1.5 ms per run, which fits a bandwidth-bound stage, so skipping both reads and stores on dry tiles should recover most of it. 0.6-0.85 ms per frame in dry weather is plausible.

The rim (line 662), portal, springs, brushes and rewind are listed correctly.

Gaps:
- 'GRANULAR's word shows no melting snow' goes stale. GROUND runs at phase 2, between GRANULAR (phase 0) and the second water run (phase 3), and can warm snow through sun or fire. Melt must be (has snow, from GRANULAR's word, in step with L) AND (warm, from a GROUND word, in step with S).
- The prairie has 4 springs, so springs must be judged by their radius, not by a global flag.
- It needs the barrier and early-return restructure and per-cycle ping-pong buffers in Sim.build(), which today binds buffers the same way at every step.
- It cannot ship without phone-sim-3.
- sceptic's better fix: Do it as proposed, with these changes:
- Compute the melt bit as GRANULAR 'has snow' AND GROUND 'some cell above 0 °C', both words ping-ponged with their own fields.
- Test K at the texels the tile's bilinear footprint touches, together with U.wind.w.
- Wake every tile on reset, shift, _restore and a schedule change, and whenever sim.off changes.
- Ship it in the same package as the clock-reference move (phone-sim-3).
- Gate it on the A/B harness at sched 0, 1 and 2.

### phone-sim-3 [bug, severity medium after verification, effort S] Governor clock reference is 'sim: water depth': any content-dependent skipping there would make it misjudge the clock
- files: /home/user/biomesss/src/gpu/engine.js, /home/user/biomesss/src/core/governor.js, /home/user/biomesss/src/main.js, /home/user/biomesss/src/core/bench.js
- evidence: The reference is set at engine.js:295: `this.clockSlot = names.indexOf('sim: water depth');`.

How the governor uses it (governor.js workSample, lines 105-111):
- clock = ref/lastRef, and work = busy x clock.
- ref creeps down whenever lastRef < ref (line 109: `this.ref += (this.lastRef - this.ref) * 0.02`).

The bench's full-clock column uses the same reading (bench.js:162, refMs = ms[clockSlot]). The phone report gives 'full-clock reference: stage 1.51 ms'.

Today water depth does the same work on every cell, so this is safe. Once phone-sim-2 lands it will not be: a dry window makes the stage take about 0.05-0.2 ms.
- fix: 1. Point clockSlot at a stage that runs every frame and does the same work whatever the world holds. Wind fits: NOTES.md:491 requires it every frame at every level, and it has no content-dependent skips. Light is also fine while it stays every frame (not if phone-sim-9 adopts period 2). A sum of both slots also works.
2. Feed lastRef from a median or mean of the last ~16 readings rather than the 0.7/0.3 moving average. These stages take 0.16-0.25 ms, and Chrome may round timestamp queries to 100 µs.
3. Keep the load-time calibration burst (main.js:216-228), measuring the new reference.
- gain: 0 ms by itself. It is a prerequisite for the gains in phone-sim-1, 2, 5 and 6.
- risk: If the reference is not moved: when the window is dry, ref drifts down to about 0.05 ms. When a flood later wakes water depth, the clock reads about 0.05/1.5, so work is badly under-estimated. The governor then raises quality, and frames go late at 30 fps. The bench's 'at full clock' column also becomes wrong.

If it is moved: a short reference reads noisier.

Tests: governor.test.mjs (add a case where the reference cost changes with content), and bench-dry.cjs check on prairie, desert and snow, which must end 'errors: none'.
- sceptic's note: Confirmed:
- engine.js:295 sets clockSlot to 'sim: water depth'.
- governor.workSample (lines 105-111) takes clock = ref/lastRef and lets ref creep down whenever lastRef < ref.
- main.js:223-230 calibrates ref on that slot, and bench.js:162 and 242 read it too.

Today water depth does the same work on every cell, so this is not a current bug. It becomes one only if phone-sim-2 lands: a dry window makes the stage tiny, ref drifts down, and the next flood reads as a very slow clock.

It is a hard prerequisite for phone-sim-2 only. Phone-sim-1, 5 and 6 do not touch the reference stage, so the 'prerequisite for 1, 2, 5, 6' claim is overstated.

Noise: the phone's numbers (1.51 ms reference, 0.093 ms load unit) are not multiples of 0.1 ms, so there is no sign of timestamp quantization. A reference of 0.2-0.4 ms is workable with averaging.
- sceptic's better fix: Point clockSlot at 'sim: light' rather than wind. The sun is fixed (main.js:473), so light fetches the same pattern every frame and has no power loops. Wind's fetch positions follow the wind direction and its whirl and powerWind loops cost more while a power is on. The sum of wind and light also works.

Light must then stay every frame: drop the light half of phone-sim-9, or use wind if that half is adopted. Feed lastRef from a mean of about 16 readings.

Ship this together with phone-sim-2, not as a standalone 'high' bug, and add the governor.test case.

### phone-sim-4 [quality, severity medium after verification, effort M] Proof harness: a ?rest=0 switch and a bit-exact A/B field comparison at every schedule level
- files: /home/user/biomesss/tools/phys.cjs, /home/user/biomesss/tools/tests, /home/user/biomesss/src/main.js, /home/user/biomesss/NOTES.md
- evidence: - NOTES.md:495: every physics test must be run at every schedule level. ?sched=N exists (main.js:203), and so does ?schedx (main.js:180-181).
- The existing tests (sand.js, water.js, ...) compare against thresholds and pictures. They would not catch a sleeping tile that is one dither step off, or a dry tile that missed a drop of melt.
- Each skip proposed in phone-sim-1, 2, 5 and 6 is designed to be bit-identical, apart from LEAN's possible 1 f16 ulp from FMA contraction in a separate pipeline.
- dither16 and cellRand leave unchanged values exactly unchanged, so a bit-exact comparison is a fair test.
- fix: 1. Add ?rest=0 to disable every tile class and skip (the fields still allocate the same way).
2. Add a test tools/tests/rest-ab.js:
   - Run h.run(N≈120) twice from the same seed, with ?rest=0 and the default, at ?sched=0, 1 and 2.
   - Do this on lab, prairie, desert and snow, including a scripted sequence of powers: water, ice, fire, gravity, lift, time, portal, plus a window shift and addFuel.
   - h.read every simulated field (L, A, M, H, D, V, S, X, Gd, E, flowers) and compare. Sleep, dry and quiet paths must match bit-exactly; LEAN may differ by at most 1 f16 ulp.
   - Keep each run under ~250 steps for the software GPU.
3. Then run the existing suite at each level: sand.js, snow.js, water.js, level.js, erode.js, gravity.js, fire.js, interact.js, pass3.js, pass4.js, powers-phys.js, steam.js, desert-*.js, lab-*.js, prairie-powers.js, soak-map.js, world-keep.js, world-walk.js and folk-act.js. Also run levels-test.cjs, bench-dry.cjs check, powers.test.mjs and governor.test.mjs.
- gain: 0 ms. This is what allows phone-sim-1, 2, 5 and 6 to ship without changing the physics.
- risk: Low. The only cost is runtime on the slow software GPU: about 4 maps x 3 levels x 2 runs of 120 steps.
- sceptic's note: A sound enabler.
- h.run calls engine.simulate, which steps the sim directly with a fixed world, so repeated runs should be deterministic.
- dither16 returns an exactly representable value unchanged for any r (floor(k + r*0.999) = k), so a bit-exact comparison is fair for the SLEEP, DRY and quiet-marks paths.

Caveats:
- '≤1 ulp' will not hold for LEAN after 120 steps, because the dither and step() thresholds amplify small differences. LEAN needs a statistical comparison.
- Two page loads per variant (?rest=0) double the load time on the slow software GPU.
- sceptic's better fix: Make 'rest' a runtime switch on Sim. Run A then B in the same page, with sim.reset() between and h.read of every field after each run, and pass &nofolk. That halves the cost and keeps the starting state identical.

Scripted cases must include:
- snow with K rain (cold);
- weightless gravity, then release;
- ash in 5-6.5 m/s wind;
- heavy gravity next to a slope;
- a window shift;
- addFuel;
- a bench 'off' toggle.

Compare SLEEP/DRY bit-exactly and LEAN statistically.

### phone-sim-5 [perf, severity low after verification, effort S] Ground state rewrites ground marks (G) and their age (E) on every cell every run, though only mark-making powers change them
- files: /home/user/biomesss/src/gpu/wgsl/sim.js, /home/user/biomesss/src/gpu/sim.js
- evidence: Cost: ground state is 0.65 ms per frame at full clock, 2.39 per run (4.3x build 15's 0.56).

GROUND (src/gpu/wgsl/sim.js:997-1224):
- reads tGround0 and E (line 1166), then stores both G and E at 1222-1223 on every run;
- also reads M at 1084, which is only ever multiplied by a0.w, and A at 1028, used for embers only.

G and E change only under powers that make marks, all flagged in writeUniforms (sim.js:477-551):
- heavy (u[35])
- light (extra[3].w)
- shock or strike (more.y)
- hole (extra[0].w)
- bloom (more.z)
- time (more.x)
While quiet, canopy's min against flat is a no-op.
- fix: 1. In writeUniforms, add a counter marksQuiet: the number of consecutive ground-state runs with none of those flags set.
2. When marksQuiet ≥ 2, take a uniform branch in the same pipeline: skip the reads of tGround0 and E, and skip the G and E stores. Use 3 runs instead if the f32-to-f16 rounding of G needs one more run to settle. Both ping-pong copies then hold the same values.
3. Reset the counter on reset, shift, _restore and a schedule change.
4. Gate the M read at 1084 on a0.w > 0. This is exactly identical.
- gain: About 0.1-0.15 ms per frame: 2 of 4 stores and 2-3 of about 14 reads at 1024², on 1 run in 4.
- risk: If any channel of G or E evolves without a power, skipping freezes it. Examples would be a mark that fades or scorch that cools. Before relying on the flag list, check every formula that writes G and E is the identity while those flags are off.

Tests: erode.js, fire.js, pass4.js, powers-phys.js, prairie-powers.js, desert-burnt.js, world-keep.js and powers.test.mjs at ?sched=0,1,2, plus the A/B harness in phone-sim-4. These fields must match bit-exactly.
- sceptic's note: Verified. With heavy gravity (rainAt.w = u[35]), lift (extra[3].w), shock or strike (more.y), hole (extra[0].w), bloom (more.z) and time (more.x) all off:
- crack, down, flat and taken each equal e0 exactly;
- G = ground0 - e0.y is unchanged;
- so E and G are both identities.

Canopy only rises under bloom or rewind, so the min against flat is a no-op. It also stays stable across f16 rounding, so skipping the E read and the canopy line together is exact.

Both copies are equal after one quiet run, so a threshold of 2 is safe. reset, shift and _restore already leave both copies equal. Gating the M read on a0.w > 0 is exact in logic (0 times a finite value is 0), though restructuring could change FMA contraction on Adreno.

The gain is small: about 32 of about 100 bytes per cell on 1 run in 4, so 0.1-0.2 ms per frame. 'Medium' overstates it.
- sceptic's better fix: Do it as proposed, with a uniform branch. Count GROUND runs, not frames. Also reset the counter when sim.off changes. It is cheap, safe and small, so bundle it with whichever package touches GROUND.

### phone-sim-7 [perf, severity low after verification, effort S] Exactly identical micro-skips: samples and loops whose result is multiplied by zero or never used
- files: /home/user/biomesss/src/gpu/wgsl/sim.js, /home/user/biomesss/src/gpu/sim.js
- evidence: In GRANULAR:
- The aWater sample at 863 only matters through mix(...) at 864, with a factor that is 0 out of water.
- The K sample at 922 is only used for snowfall when s0.y ≤ 0.5.
- Each of the 6 dither16/cellRand calls computes a hash even when the value does not change.

Brush and spring loops that are not gated by a flag:
- water depth: the 8-brush loops at 608 (water) and 640 (ice) and the 4-spring loop;
- ground state: the fire/ice brush loop at 1086 and the springs at 1101.
Other power loops are already gated: extra[3].y/z/w, sun.w, rainAt.w, more.x-w, portal and extra[0].w.
- fix: 1. Gate the aWater sample on V.w > 0; mix(a, b, 0) equals a.
2. Gate the K sample on s0.y ≤ 0.5.
3. Call cellRand only when dither16's delta is non-zero.
4. In writeUniforms, add per-kind uniform flags (any water brush, any ice brush, any fire brush, any spring). Wrap each loop in `if (flag)`: a uniform branch in the same pipeline, so there is no FMA drift.
- gain: 0.05-0.15 ms per frame in total, nearly all of it in the sand stage's sample savings. The loops are ALU only and each under 0.05.
- risk: Very low: bit-identical by construction. Verify with the A/B harness in phone-sim-4 and with sand.js, snow.js, water.js and powers.test.mjs at ?sched=0,1,2.
- sceptic's note: Each skip is exact in logic:
- under = step(0.05, depth), so gating on depth ≥ 0.05 (or the superset V.w > 0) is safe, and mix(a, b, 0) = a for a finite b.
- Snowfall uses K only through step(s0.y, 0.5) (lines 922-923).
- dither16 leaves x unchanged whenever x/u is a whole number, so cellRand can be computed only when needed.
- The brush and spring loops are uniform.

The gain is overstated:
- the aWater fetch lands next to A texels already loaded, and K is 96², so both samples mostly hit cache;
- the brush loops are scalar uniform loops;
- the prairie has 4 springs, so the spring flag is always on there.
A realistic figure is 0.02-0.05 ms per frame. Restructuring can still change FMA contraction on the phone's compiler, so 'bit-identical' is guaranteed in logic, not necessarily in bits.
- sceptic's better fix: Fold these into whichever package touches GRANULAR or WATER_DEPTH as a cheap tidy-up, expect at most 0.05 ms, and confirm with the A/B harness. Not a package of its own.

### phone-sim-9 [perf, severity low after verification, effort S] Run light at period 2 on levels 1-2, and pause fine detail while flying high
- files: /home/user/biomesss/src/gpu/sim.js, /home/user/biomesss/src/gpu/wgsl/sim.js, /home/user/biomesss/src/main.js
- evidence: Light:
- LIGHT (src/gpu/wgsl/sim.js:2274-2309; declared at sim.js:228) runs every frame at 512² and does the same work everywhere: 0.16 ms per frame at full clock.
- The sun is fixed (main.js:473, world.sunDir = scene.sky.sunDir).
- Its inputs H and X change only on GRANULAR and GROUND runs (period 4 at level 2).
- It is iterative: the shadow advances up to 6 cells per run through Sh, and the z blur converges by mix(..., 0.07) per run. Once converged, its output equals its input.

Fine detail:
- FINE (2213-2270) costs 0.08 ms per frame.
- The fine window is invisible from high in flight. sim.js:491-493 already rebuilds it from finePrev and fineOrigin.
- fix: 1. In the level-1 and level-2 SCHEDULES (sim.js:48-53), give light [2,1], so it runs on the frames after GRANULAR and GROUND.
2. Skip FINE while the camera is more than ~40 m above the ground, and force a full rebuild on resume: finePrev = fineOrigin + 2*FINE_N, as at the first step.
- gain: Light: 0.08 ms per frame. Fine detail: 0.08 ms per frame, during high flight only.
- risk: Light is not identical while things change: after a power raises or lowers ground, shadows and the ambient blur settle half as fast (about 1 s instead of 0.5 s). At rest it is identical.

If phone-sim-3 picked light as the reference, it no longer runs every frame. The governor tolerates a reference that runs every other frame (governor.js:104), but using wind is cleaner.

Tests: views-high.js, world-above.js, world-keep.js and levels-test.cjs, plus a picture check of shadow lag under prairie-powers.js at ?sched=1,2.
- sceptic's note: Light: running it at [2,1] on levels 1-2 halves 0.16 to 0.08 ms per frame. It then runs on the frames after GRANULAR (phase 0) and GROUND (phase 2), as claimed, and it also lightens the phase-0 spike.

Costs of that change:
- Shadows advance 6 cells per run, so they cross the map half as fast, including in the fresh strips after a window shift, which start fully lit.
- The z blur settles half as fast.
- GROUND's sun warming (Sh.y) lags a little.
All of these are minor.

Fine detail: skipping it as written is not clean.
- A stage that does not run still has its field's current copy flip, because curAt depends only on the step number.
- The terrain and painted shaders (terrain.js:59-70, painted.js:549-557) and grass near (sim.js:2029) keep sampling Fi within about 46-60 m of the player at any height.
- So a low flyer would see two stale copies alternating, plus content from where the player was, wrapped onto water and grass.
- The rebuild on resume only fixes re-entry.
- The 0.08 ms saving applies only during high flight.
- sceptic's better fix: Light: adopt it as proposed. Then do not use light as the governor reference; use wind (see phone-sim-3).

Fine: before skipping, clear both copies (run it twice with everything cleared, or clear both textures once), then skip. Alternatively, fade nearWin with camera height in terrain.js and painted.js. Keep the forced full rebuild on resume as proposed.

### phone-sim-10 [quality, severity low after verification, effort S] The bench reports only cost per frame and the schedule comment holds build-15 costs: report per-run ms and the tile-class census
- files: /home/user/biomesss/src/core/bench.js, /home/user/biomesss/src/gpu/sim.js
- evidence: - bench.js:317-322 prints slotSum / slotFrames: ms per frame. It already keeps slotRuns (line 320) but never prints ms per run. The per-run costs here (sand and snow 5.14, ground state 2.39, water depth 1.50) had to be derived by hand from the 91%/9% split of schedule levels.
- The schedule comment at sim.js:37-47 still gives build-15 costs and says the schedules 'arrange the same load on every frame'. Today the level-2 phases carry 5.90 / 2.82 / 3.19 / 3.38 ms at full clock.
- fix: 1. In the GPU-time block of the bench report, also print slotSum / slotRuns and slotWork / slotRuns: ms per run, as run and at full clock.
2. Once phone-sim-1, 2, 5 and 6 land, add a census to the report: a small storage-buffer counter of FULL / LEAN / SLEEP / DRY tiles per stage, read back once per report.
3. Update the comment at sim.js:37-47 with current per-run costs.
- gain: 0 ms directly. It makes the phone report show whether tile skipping is working.
- risk: Very low. Run bench-dry.cjs check (prairie, desert and snow) and make sure the report still parses.
- sceptic's note: Valid and safe:
- bench.js:317-322 prints only slotSum/slotFrames.
- slotRuns is kept in gpuTimes but never printed.
- The comment at sim.js:37-47 still gives build-15 costs and the claim of an even load.

One caveat: slotRuns counts only readings above 0, because the timer stores 0 when d ≤ 0. Per-run figures for tiny stages will therefore read slightly high. The big stages are unaffected.
- sceptic's better fix: Print ms per run as run and at full clock, counting runs from the timer's ran flags rather than from ms > 0. Update the schedule comment. Add the tile-class census only once phone-sim-1 or phone-sim-2 lands. Check that bench-dry.cjs check still ends with 'errors: none'.


## Lens phone-gov

Summary: On the phone (build 222, prairie) the frame costs 17.4 ms of work at full clock. The picture pass is 11.18 ms (64 %), the simulation about 4.2 (24 %; sand and snow alone is about 5 ms on every 4th frame), clouds 1.30 plus 0.28 for their history, and the stretch to screen 0.67 (it always draws the full 3.0 MP canvas). Even at the 0.75 MP floor the picture pass still costs 11.2 ms. The governor's own resolution steps show only about 5 ms per MP (range 4.3 to 7.9) coming off, so roughly 6 to 7 ms of it (range 5 to 8) does not shrink with sharpness. That part is vertex, binning and sub-pixel triangles: 684k triangles, 438 ground pieces, and the ground's vertex code runs the land-height lookup 5 times per vertex. Flight adds another 6 to 8 ms (23.4 mean, busiest second 30.7). All five knobs sat at their cheapest 91 to 93 % of the time, and none of them reaches these costs. The drop of the work ceiling to 8.1 was not heat. The time power made the stage the clock is read from 2.3 times slower, so the clock read 30 % and the work 7.0, and the governor acted on that (reproduced in phone-gov/timepower2.mjs). The parts table cannot work as built: it times start-of-frame to GPU-finished on a phone that changes its clock, so it reads noise. A toy phone with 100 µs timestamps (phone-gov/abba.mjs) shows the proposed paired method recovering a 0.4 ms part as 0.40 ± 0.17 ms.

### phone-gov-1 [bug, severity medium after verification, effort S] The time power fools the clock reading: a false step up, a ceiling cut from 11 to 8.1 (not heat), and wrong learned savings
- files: src/core/governor.js, src/gpu/engine.js, src/gpu/sim.js, src/gpu/wgsl/sim.js, src/main.js, src/core/bench.js, src/gpu/unit.js
- evidence: Report, quality changes: '02:51 simulation 2 > 1: spare capacity [work 7.0 of ceiling 11.0, clock 30%, GPU busy 69%]' then '02:52 simulation 1 > 2: step up did not fit [work 8.1 of ceiling 8.1, clock 30%, GPU busy 80%]'. The pond part runs 02:26-03:06. Its TIME casts (benchscript.js prairie list, t=22.5 and t=27, held 3 s) fall at 02:48.5-02:51.5 and 02:53-02:56. Minute 3 averaged clock 68 %, and 0.68/2.3 = 0.30. The clock is ref/lastRef from the 'water depth' stage (engine.js:295, governor.js:105-110). When any time brush is live, sim.js:536-538 sets U.more.x. WATER_DEPTH (wgsl/sim.js:552ff) then calls timeAt() 6 times per cell, each an 8-brush loop (wgsl/sim.js:254-267), on 1M cells, so the stage gets slower while the clock does not change. The proof that the clock did not really fall to 30 %: work 15.6 at a true clock of 30 % would mean 52 ms of GPU time per frame, but busy was 23 ms and no frame was late in that part. governor.js:186 then set cap = max(work, before/0.88) = 8.1, and governor.js:135 holds it for 5400 frames (3 min), so it stayed to the end of the run. scratchpad/audit/phone-gov/timepower2.mjs feeds the governor a reference 2.3 times slower for 6 s. It reproduces 'work 7.3, clock 31 %, busy 69 %', a step up, and a learned cost of 6.9 ms for a free step, so the later real saving is put back as 'saved nothing'. Two related issues. governor.js:109 lowers ref on every noisy dip and never raises it, while the report uses the unadapted calibration.ref (main.js:529, bench.js:170), so the two use different yardsticks. Portals and springs also add work to the same stage. A frozen yardstick already exists: one load unit takes 0.093 ms at full clock now and took 0.098 in build 15.
- fix: (a) Right away: in main.js timer.onResult, pass refMs = 0 to governor.workSample and bench.gpuTimes on frames where sim.u[SIM_MORE] (time) is set, a portal is open or a spring or brush loop is active. The last good clock then stands. (b) Proper fix: read the clock from a dedicated probe. Run 6 load units every 4th frame in play (engine.loadUnits on frameNo%4==0, slot _tUnit; about 0.56 ms at full clock per run, 0.14 ms per frame on average). Take clock = calibration.unit*6 / mean of the last 8 probe times. Use a mean, not a median: Chrome, as I understand it, rounds WebGPU timestamps to 100 µs unless 'WebGPU Developer Features' is on, so medians of small times jump in steps. Leave the probe slot out of busy. Drop clockSlot. (c) Replace governor.js:109 with ref = min(ref, mean of the last 16 probe readings), and give the bench the governor's ref so the report and the governor agree. (d) Guard the ceiling: in _trialWork (governor.js:182-187), lower cap only when the clock is at least 0.85 times the highest clock seen in the last 60 s. Otherwise extend the trial by 30 frames. Never learn gainMs from a trial during which the clock moved more than 25 %; mark it inconclusive instead.
- gain: No direct ms. It removes false ceiling cuts: 8.1 instead of 11 is 26 % less budget for at least 3 minutes, about 1 to 2 resolution steps in a light scene such as the desert's 8 ms. It also stops wrong learned savings from pinning knobs. The probe in (b) costs about 0.14 ms per frame at full clock; (a) costs nothing.
- risk: Low. The probe is bandwidth-bound, like the stage it replaces. Check that the probe clock and the old one agree in calm scenes (log both in the report for one build).
- sceptic's note: Confirmed in code and log. The clock is ref/lastRef from 'sim: water depth' (engine.js:295, governor.js:105-110, main.js:232). WATER_DEPTH calls timeAt 6 times per cell when U.more.x is set (wgsl/sim.js:581-583 and 597), each an 8-brush uniform loop (254-267). Rewind adds a tL0 read (sim.js ~657). Portals add loads (622-627). mTime is set for any live kind-16 brush (sim.js:535-537), and TIME maps to kind 16 (powers.js:535). The bench timing fits: the pond part runs 02:26-03:06 and the first TIME cast is at t=22.5 for 3 s, so 02:48.5-02:51.5. At 02:51 busy is 69 % (23 ms), the same as the minute's mean of 23.0 ms. The clock read 30 % against the minute's median of 68 %. Unless the scene's work halved for a moment, which nothing explains, the reading is wrong. The 02:52 cap follows exactly from governor.js:182-186: max(work 8.1, 7.0/0.88). With a true clock near 68 % the work would be about 16, so there would have been no step up and no cut. The cap is held by :135, and the 03:46 saturation keeps min(8.1, 25) = 8.1, so the 8.1 at the end really is this event, not heat. Why I rate it medium, not high: in this run the cut changed nothing, because every knob was already at its floor and work (16-23) was far above both 8.1 and 11. And the trial ended by the 'step up did not fit' path, which learns no gainMs. The 'wrong learned cost' comes only from the toy, and timepower2.mjs reproduces a false resolution step-up but not the cap cut (it ends at cap 11.0). Problems with the fix as written: (a) must not blank the reading for springs. Springs are permanent map features (map.sources, sim.js:500-504) with a constant cost, so the clock would freeze for good wherever a spring is in the window. 'Any brush loop' would freeze it during nearly every cast. (b) puts 0.14 ms a frame of real load on a phone that is already over budget. The governor.js:109 drift is real but minor: it moves only when lastRef < ref, i.e. near full clock.
- sceptic's better fix: (a) narrowed: keep a per-frame flag ring, indexed like benchIdx[no & 63], set when SIM_MORE.x (time) is on or a portal is open (SIM_PORTAL+3 > 0). For those frames pass refMs = 0 to governor.workSample and bench.gpuTimes, so the last good lastRef stands. Leave springs and ordinary brushes alone. Add (d): never lower cap from a step-up trial when the clock reading fell by more than 25 % against its median over the last few seconds while busy stayed within 10 %. Mark such a trial inconclusive. If a frozen clock during long time-power use is a worry, run the 6-unit load probe only on flagged frames instead of every 4th frame, which costs nothing in normal play. Give the bench the governor's ref so the two agree.

### phone-gov-2 [bug, severity medium after verification, effort M] Replace the parts table: switch each part on and off in alternating blocks, time it with the GPU stopwatch at full clock, at the phone's own quality, and add the far parts and a 1000 m leg
- files: src/core/bench.js, src/game/benchscript.js, src/main.js, src/gpu/engine.js, src/gpu/farlight.js, src/gpu/plants.js, src/gpu/folk.js, src/gpu/terrainlod.js, src/gpu/wgsl/painted.js, src/gpu/wgsl/clouds.js
- evidence: bench.js:176-201 compares gpuDone totals (start of frame to GPU finished), 8 settle and 14 measured frames, one off-period per part. Finish time follows the phone's clock (build 12 and build 15 notes), and the result was grass -44.4, plants -28.1, flowers -10.7, terrain +31.0 against a base of 61.6 ms. fixQuality(true) (main.js:516-518) forces 1.92 MP, particles 0 and simulation 1 mid-run. That caused the 4 hitches at 00:24-00:25 (picture 21-23 ms) and an 8 s re-descent (quality changes 00:25-00:32). The check passes only 7 parts (benchscript.js 'what each part of the picture costs'): no clouds, far land, far light, groves, folk, villages, water or air. The far light compute pass is untimed (farlight.js:240 has no timestampWrites). Timestamps exist only at pass begin and end: in-pass timestamps need a Chrome developer flag the owner's phone does not have. A toy (scratchpad/audit/phone-gov/abba.mjs: clock changing every 50-300 ms, 100 µs timestamps, 3 % noise per frame) recovers a 0.40 ms part as 0.40 ± 0.17 with the method below and an 8-unit probe. With a 1-unit probe it gets ± 1.3; the finish-time method gets ± 1.0, and the real phone did far worse.
- fix: New segment option parts:[...] in bench.js, replacing _beginCost. (1) Do not force quality. Disable the governor, keep and record its levels, and run setUnits(8) for the whole block so every frame carries a 0.74 ms probe. (2) For each part, run 5 quads of A B B A blocks (A = on, B = off). Blocks are 4 frames aligned to frameNo%4==0, so every block covers each simulation phase once. Use 8-frame blocks with the first 4 dropped for stateful parts (clouds, flowers fade). (3) Per frame, work W = Σ slot ms × clock, with clock = 8×calibration.unit / that frame's unit time. Per quad, d = (A1+A2-B1-B2)/2 per slot. Report the mean of d over the quads ± SE, broken down by pass (picture, clouds, history, screen, simulation). Use means, not medians, because of the 0.1 ms rounding. (4) Sharpness sweep: alternate the floor level and floor-2 (0.75 and 1.23 MP) the same way. Report 'picture = X ms fixed + Y ms per MP'. (5) Optional split mode, bench only: end and restart the picture pass with load/store between 5 timed groups (plants and groves and flowers; folk; land pieces below level 7; land pieces from level 7 up, split with drawIndexed firstInstance since instances are sorted by level; everything after the land). Alternate split and unsplit to report the store/load cost of the splits. Low-resolution depth on Adreno makes the split costs only roughly additive, so the switching in (2) stays the main measure. (6) Switches to add, none of which compile anything: engine.parts.trees (plants kinds with reach>1000), plantsNear, groves (drawGroves), folkNear (drawSolid), folkFar (drawFar), folkGround (drawGround+shadows), smoke, farLand (skip _emit for pieces wholly outside the window), and uniform flags for farLight (skip farLightAt), water detail, painted crowns and grass-from-afar, highLayers (clouds.js:405), air. Also add a timer slot for the far light pass. (7) Three views: in the flowers (the current spot); a 'hold' step in FlightPilot at 300 m looking across (pitch 0.1) after 'across'; and a new climb to about 1000 m holding pitch about 0.06 toward the world's middle. Prairie clouds have their base near 860 m, so hold about 100 m under the local base or log 'in cloud'. Parts per view: ground 12, 300 m 10, 1000 m 8, plus a sweep at each. Time: about 2.8 s per part, about 95 s in all plus about 15 s of climbing, minus the 11 s old block. The quick check grows from about 3.9 min to about 5.6 min, or about 5.2 with 4 quads (± 0.2 ms). Keep it under 6 min. Or move the parts into a separate 'Costs' run of about 2 min started from the menu.
- gain: No frame-time gain by itself. It makes the costs of the picture's parts measurable to about ± 0.1-0.2 ms, gives the governor measured savings to start from, and removes the 4 hitches and 8 s of overload the old block causes.
- risk: Every switch must be a draw skip or a uniform, never a pipeline change (check with tools/levels-test.cjs). Turning far land off shows sky, which is still what that switch saves. The phone warms during the longer check, but the paired differences are immune to the clock.
- sceptic's note: The problem is confirmed. _beginCost/_stepCost/_endCost (bench.js:176-201) take medians of gpuDone 'total' (start of frame to GPU finished), which follows DVFS. COST_SETTLE 8 and COST_MEASURE 14 (bench.js:18). Each part gets one off period. fixQuality(true) forces resolution 2, particles 0 and simulation 1 (main.js:516-518). 7 parts × 2 phases × 22 frames is about 11 s. After the block, settle() gives 30 frames at 1.92 MP, which explains the 4 hitches at 00:24-00:25 (picture 21-23 ms) and the re-descent at 00:25-00:32. The far light pass has no timestampWrites (farlight.js:240), and in-pass timestamps do need a Chrome flag. Why medium, not high: this is bench-only and changes nothing in play. The fix is heavily over-scoped for an effort of 'M'. It has 30 switches, several of them new uniform branches in shipped shaders, a split-pass mode, three views and a 1000 m climb, and it would make the owner's quick check 1.5-2 min longer on a phone that heats. It also misses one hazard. ABBA blocks of 4 frames toggle large-area parts (far land vs sky, clouds, grass) at 3.75-7.5 Hz, which is a full-screen flicker in the photosensitive range, on the owner's screen.
- sceptic's better fix: Do the cheap part first. Take the parts block out of the quick check, which removes the 4 hitches and 8 s of overload at once. Make it a separate 'Costs' run from the menu. In it: do not force quality; disable the governor and keep its levels; measure each part as per-pass GPU stopwatch time × clock (for example with a small load-unit probe), not finish time. Alternate on/off over several pairs, using means. Keep blocks at 1 s or longer, or cover the canvas with an opaque 'measuring' overlay while parts toggle. Add only switches that already exist as draw skips (groves, folk near/far/ground, smoke, trees by reach) plus a timer slot for far light. Leave the shader flags, the split passes and the 1000 m leg until those numbers show they are needed.

### phone-gov-3 [perf, severity medium after verification, effort M] At the floor, 6-7 ms of the picture does not shrink with sharpness, and no knob reaches it: add knobs for the new far costs and pick steps by loss per ms saved
- files: src/main.js, src/core/governor.js, src/gpu/plants.js, src/gpu/folk.js, src/game/folk.js, src/gpu/engine.js, src/gpu/terrainlod.js, src/gpu/wgsl/clouds.js
- evidence: Resolution steps in the governor log, work at full clock before → after: in the flowers, 00:27 21.2→19.1 for -0.33 MP, 00:28 19.1→18.2 for -0.29, 00:31 18.6→17.7 for -0.19; at the start, 26.8→24.2 for -0.37 and 21.9→20.5 for -0.33. That is 4.3-7.9 ms per MP, about 5 in the middle, so at 0.75 MP only about 4 ms of the 11.18 ms picture is per pixel. Build 44 read all of its 6.9 ms as per pixel (9 ms per MP). There are 684k triangles: 438 ground pieces × 512 = 224k, and 12-14k grove cards of 13 vertices each. The ground's vertex code calls landAt 5 times per vertex (painted.js:288-310), each up to about 8 texture reads beyond the window. There are only five knobs (main.js:194-202): resolution, particles, simulation, clouds, plants, and all were at their cheapest 91-93 % of the time while work was 17.4, over the 11 ceiling. None covers land detail, far land, trees (plants.js:650 ignores the scale for reach>1000, i.e. the 3200 m trees), far groves on their own, people and animals far off (gpu/folk.js:685 PEOPLE_FAR 600, ANIMAL_FAR 1300), far houses to 9000 m (game/folk.js:1223), smoke, the high cloud layers or the cloud history. _stepDown picks by loss alone (governor.js:317), so a knob that saves nothing ranks the same as one that saves 2 ms.
- fix: Add knobs (kind 'work' unless noted), each a reach or count change and never a recompile. groves: a scale of its own [1, 0.6, 0.35] plus half density (shuffle the cards within each chunk in buildGroves and draw the first half). folkFar: far houses 9000→5000→3000 m, smoke ribbons halved, far animals off beyond 600 m. trees: reach 3200→2200→1600 m, passing the reach to the ground shader so the painted crowns start where the drawn trees stop. clouds: a level 3 (history refreshed every other frame) and high layers off. farLand: drop the second mirrored level beyond the world (terrainlod.js LEVELS+2 → +1). Ground detail and canvas size (phone-gov-4, phone-gov-7) follow resolution automatically. Order by loss (the first step of each in brackets): groves half (0.6), folkFar (0.8), clouds 0→1 (1.2), high layers off (1.4), trees 0.7 (1.5), farLand (2.0), resolution 2→3 (2.5), particles (3), clouds 1→2 (3.5), trees 0.5 (3.5), resolution 3→4 (4), near grass and flowers (5, only where measured to save), particles quarter (6), resolution 4→5 (7), 5→6 (9), simulation (10). Pick the step with the least loss ÷ max(saving, 0.05), where the saving comes from gainMs, seeded from the bench's paired table. A knob that saves nothing then sinks to the end without repeated trials. Move the knob table out of main.js into src/core/knobs.js so the game and the tests share it.
- gain: Honest estimate: 2-4 ms at full clock on the ground and 3-6 ms in flight (groves 0.1-0.4, trees 0.3-1.0 in flight, far villages and animals 0.05-0.3, far land 0.1-0.3, plus 0.5-1.5 from phone-gov-4 and 0.4 from phone-gov-7). That keeps sharpness 1-2 steps higher where it suffices. It will not bring 17.4 (ground) or 23.4 (flight) down to 11 alone: the picture's own content has to be cut too.
- risk: Trees drawn less far without the crowns painted from the same distance would leave a visible gap. The losses are taste: show the owner pictures of each step.
- sceptic's note: The facts check out. There are only 5 knobs (main.js:194-202). _stepDown ranks by loss alone (governor.js:317). Trees with reach >1000 ignore the scale (plants.js:650, 654). Groves are the only thing the plants scale reaches from the air (plants.js:576), and flowers and grass are off above about 22 m (flowers.js:439-441). PEOPLE_FAR 600 and ANIMAL_FAR 1300 (gpu/folk.js:685). Far houses are drawn to 9000 m (game/folk.js:1223). The ground VS calls landAt 5 times (painted.js:297-303). GRID 16 gives 512 triangles a piece, so 438 pieces make 224k triangles. Every knob sat at its floor while work was 17.4 against 11. The resolution-slope evidence is weaker than stated. From the finding's own pairs and the actual MP steps (0.366/0.327/0.286/0.191), I get 3.1-7.1 ms per MP, not 4.3-7.9. The before/after readings are confounded by casts and other trials. The slope also includes the clouds march and history and the particle fill, which scale with picture size too, so it is a loose fit, though it does point to a large fixed part. The gains are guesses. The ground items sum to about 1.2-3.9 ms, so '2-4' is optimistic at the low end, and half of it comes from phone-gov-4 and -7. Some proposed knobs are not simple reach changes. farLand (LEVELS+2 → +1) changes the root size and the per-level arrays, and brings back the band of sky at the horizon that the extra level was added to fix. A clouds level 3 that refreshes the history every other frame interacts with the temporal sub-pixel scheme.
- sceptic's better fix: Add the knobs that are pure draw-distance or count changes first: a grove scale separate from near plants (drawGroves already takes a scale), far folk distances (houses 9000 → 5000/3000, ANIMAL_FAR), and tree reach together with a matching crown-wash start uniform. Rank steps by loss ÷ max(learned saving, 0.05) so knobs that save nothing sink. Leave farLand and history skipping out until the paired bench (phone-gov-2) shows they pay. Expect about 1-3 ms, not a cure. Most of the cost has to come out of the picture's content.

### phone-gov-4 [perf, severity medium after verification, effort S] Ground mesh detail ignores both sharpness and height: tie the LOD range to resolution and use distance in 3D
- files: src/gpu/terrainlod.js, src/gpu/engine.js, src/gpu/wgsl/painted.js, src/gpu/wgsl/terrain.js
- evidence: range0 is fixed at 44 m (terrainlod.js:33), and setDetail() exists but nothing calls it. Distance is measured in the ground plane only (terrainlod.js:63, 92; engine passes cam.x, cam.z). The vertex shader's blend between levels does the same (painted.js:291, distance(xz, F.cam.xz)). scratchpad/audit/phone-gov/lod2.mjs runs the real TerrainLOD at the phone's aspect, pieces 2D/3D: ground pitch 0.08: 371; with range0 30: 188. At 300 m looking across: 364 vs 250 in 3D; with range0 30 and 3D: 119. Hovering at 300 m looking down (the flight's 'hover' step): 400 vs 97. At 1000 m: 180 vs 164. At the 0.75 MP floor (picture height 546 px, focal length about 454 px), a 0.5 m level-0 cell at its 44 m boundary is about 5 px across. Seen at a grazing angle it is well under a pixel tall, so the ground's expensive fragment shader runs on tiny triangles. The phone reported 438 pieces at the end.
- fix: In engine.setResolution: lod.setDetail(44 * clamp(renderH / 875, 0.6, 1)) (875 = picture height at level 2). F.lod.x already carries range0 to the shader (engine.js:331), so this is S effort. For 3D distance, pass hc = max(0, cam.y - solidAt(cam)) to select() and add hc² in _dist2. Use the same in the vertex shaders (painted.js and terrain.js): d = sqrt(dot(xz-cam.xz, xz-cam.xz) + hc²) through a free uniform lane, so CPU and GPU agree and no cracks open.
- gain: Ground pieces halve at the floor (371→188) and drop 30-75 % in flight. The land's vertex, binning and tiny-triangle cost is unmeasured; estimate 0.5-1.5 ms at full clock on the ground and 1-2 ms in flight. phone-gov-2's sweep and split will measure it.
- risk: If the CPU and GPU distances differ, cracks open between levels. Coarser shapes near the player are visible only at high sharpness, which is why this follows resolution.
- sceptic's note: Verified. range0 is fixed at 44 (terrainlod.js:33). setDetail (line 42) is never called (grep finds no caller). _dist2 and the shader's morph distance are both in the ground plane (terrainlod.js:63-66, painted.js:292, terrain.js:44). u[64]=range0 already feeds F.lod.x (engine.js:331), so tying it to resolution is a one-line S change. I reran the real TerrainLOD at the phone's aspect over 200 random positions and yaws (scratch lodpos.mjs). On the ground at pitch 0.08, mean pieces are 404 at range0 44 and 215 at 27.5, a ratio of 0.52-0.55, and the drop is spread over every level. At 300 m looking across: 398 → 201, 257 with 3D distance alone, 126 with both. So the piece counts in the finding hold. The ms gain (0.5-1.5 on the ground) is unmeasured and may be optimistic. Removing about 55k vertices and 97k mostly far, sliver triangles is likely a few tenths of a ms, plus whatever the tiny-triangle shading saves. The 3D part has a flaw the finding misses. hc = cam.y − solidAt(cam) is the height over the ground under the camera, applied to every node. Over a valley next to a ridge (the snow mountain), the nearby slope would be drawn one or two levels too coarse. The Lipschitz argument does keep it crack-free if CPU and GPU use the same hc.
- sceptic's better fix: Do the resolution tie now: lod.setDetail(44 * clamp(renderH/875, 0.6, 1)) in setResolution. For 3D, use a conservative height such as hc = max(0, cam.y − lod.yMax). lod.yMax is the window's highest land + 60 (engine.js:137) and is already known. Pass the same hc through a free frame-uniform lane to painted.js and terrain.js, so nearby hills are never coarsened. Measure with the bench's sweep before claiming ms.

### phone-gov-5 [bug, severity low after verification, effort S] The plants knob cannot reach today's costs, and its trials are judged against scene changes
- files: src/gpu/plants.js, src/gpu/flowers.js, src/gpu/engine.js, src/core/governor.js, src/main.js
- evidence: The trials logged -0.58 ms at 00:04 (walking into the flowers), -0.30 at 00:43, -2.00 at 01:44 (water then ice cast in the tall grass) and -1.82 at 03:48 (skimming in to land after the dive), and every one was 'put back'. What the knob touches: the trees (reach 3200) ignore the scale (plants.js:650, 654). Flowers and grass are not drawn at all more than 22 m above the ground (flowers.js:439), so in flight the knob only shortens the groves (plants.js:576). On the ground, the drawn grass and flowers come before the land so they hide its painting (engine.js:421-426), and shrinking them hands those pixels to the most expensive shader, with the painted far grass taking over. A trial compares the 24-frame mean of work before and after (governor.js:205-219) with no check on camera motion or casts. Each failure doubles uselessFor (governor.js:214); the retries at 00:41, 01:43 and 03:46 match 30 s, 60 s and 120 s intervals.
- fix: Split the knob into trees, groves (phone-gov-3) and near (grass, flowers and scrub only). Give near a prior saving from the bench's paired table, and keep it near the end of the order unless measured to save. Judge trials on the passes the knob touches: picture for draw knobs, clouds and history for clouds, simulation stages for the simulation. Only judge when the camera moved less than 15 m and turned less than 0.2 rad, altitude changed less than 10 m, and no cast started during the trial. Otherwise mark it inconclusive: keep the step if work is over the ceiling, but learn nothing and do not mark the knob useless. For knobs whose switching cannot be seen (resolution one step, cloud steps), measure by alternating 4-frame on/off blocks for about 1 s instead of comparing before and after.
- gain: Stops about 1 s of worse quality and pointless switching per trial (4 in this run), and stops wrong learned savings. Its real value comes through phone-gov-3: the knobs that do reach the costs get used.
- risk: Low. Being stricter about when to judge means fewer conclusions in flight. There, use the bench's measured savings for the altitude band (phone-gov-6).
- sceptic's note: Confirmed. The trials judge a 24-frame mean of work before against after (governor.js:205-219) with no check on motion or casts. uselessFor doubles 900 → 1800 → 3600 frames (:214), matching the retries at 00:41, 01:43 and 03:46. The four put-backs fall during walking, water and ice casts, and the dive. Trees >1000 m ignore the scale (plants.js:650). From the air the knob only shortens groves (plants.js:576, flowers.js:439). Plants and flowers are drawn before the land (engine.js:421-430), so a shorter reach can genuinely hand pixels to the ground shader. The cost is small: about 1 s of worse quality per trial, four times in this run. Risks the fix misses. Alternating 4-frame on/off blocks for resolution would flicker sharpness at 7.5 Hz. For clouds it would break the temporal history (half-size history and sub-pixel rotation), so they are not 'unseen'. 'Keep the step if over the ceiling but learn nothing' can lock in a step that saves nothing, losing quality for no gain.
- sceptic's better fix: Split off groves and trees as in phone-gov-3. Judge a trial on the pass the knob touches: the picture-pass ms × clock for draw knobs, which the governor can get from the timer slots. When the camera moved or turned a lot, or a cast began during the trial, put the step back without doubling uselessFor and without learning. Do not alternate resolution or cloud levels in short blocks during play.

### phone-gov-6 [perf, severity low after verification, effort M] The governor gives up one step per second while the cost doubles within seconds (start, after the cost block, take-off): remember levels per altitude band and start from the last ones
- files: src/core/governor.js, src/main.js, src/gpu/engine.js
- evidence: Start: 41 ms of GPU work and 67 ms hitches at 00:00 and 00:01, then 10 step-downs from 00:01 to 00:11. Each step is a trial of 8+24 frames (governor.js:44-45, about 1.07 s), after the first 45 frames are ignored (governor.js:126), starting from 1.92 MP (engine.js:37 resLevel=2) with work at 30.4. After the cost block the same thing again, 00:24-00:32, with 4 hitches. Flight: work 23.4 mean, busiest second 30.7, against 13.4-17.5 on the ground parts at the same quality. About 30 hitches between 03:29 and 03:43 at 300 m (GPU 33-39 ms, picture 25-30), the flight leg 4.31 % late, every knob already at its floor apart from plants.
- fix: (a) Save the knob levels and gainMs per place and build in localStorage (in try/catch), but not the ceiling, and start from them; start the bench from them too. (b) Altitude bands: ground (under 25 m over the land), low (25-150 m), high (over 150 m). Add governor.setBand(b), called from main when the band changes (with 5 m hysteresis). It saves the levels and gains of the band left and applies the entered band's remembered levels at once, then settles for 8 frames. (c) A big-overload path in _updateWork: when work > 1.4 × cap and no trial is running, step the best knob by as many levels (up to 3) as its learned savings say are needed to cover work - cap×fill. Judge after 4+12 frames. For resolution, use the measured 'fixed + per MP' fit from phone-gov-2.
- gain: Removes the 2 start hitches and about 8-10 s of overload per session, and the 4 after the cost block if it stays. In flight it applies the band's cuts on climbing instead of after 5-10 s of overload. How much ms that frees in flight depends on the knobs in phone-gov-3 and phone-gov-4.
- risk: Remembered levels from a hot session could start a cool session too low. Step-ups restore them within a few seconds, so this only costs some sharpness for a moment.
- sceptic's note: The facts check out. resLevel starts at 2 (engine.js:37). The first 45 frames are ignored (governor.js:126). Each step-down trial is 8+24 frames (:42-43, :194), so one step a second. The log shows 10 changes from 00:01 to 00:11 at work 30.4 and two 67 ms hitches at the start. The impact is smaller than implied. Thirty fps held (the phone clocked up), and only 2 start hitches came from this. The 00:24-00:32 repeat is caused by the forced quality of the cost block and goes away with phone-gov-2. In flight every knob was already at its floor at take-off, so altitude bands would have changed nothing in this run. Caveats on the fix. Keying the saved levels by build means the first run of each build gets nothing, and that is the quick check the owner pastes. Starting the bench from saved levels makes builds harder to compare. A band change applies several knob changes in one frame, a visible jump.
- sceptic's better fix: Just part (c): when work > 1.4 × cap and no trial is running, step the knob that saves most per unit of loss by up to 3 levels, judged after 4+12 frames. Optionally drop the starting resolution to level 4 when the first 16 readings show work above 2 × cap. Remember levels in localStorage per place only, not per build, and never for the bench. Add bands later if flight measurements show they help, once phone-gov-3's knobs exist.

### phone-gov-7 [perf, severity low after verification, effort S] The stretch to the screen still draws 3.0 MP while the picture is 0.75 MP: let the canvas follow the picture at the low steps
- files: src/gpu/engine.js, src/main.js
- evidence: 'pass: to screen 0.97 | 0.67' ms per frame, as it ran and at full clock. The canvas is capped at 3.0 MP (engine.js:32, 57-60) and is 2746x1093, while the picture is 0.75 MP for 92 % of the time. The probe found a light full-page pass costs 0.73 ms at 3.14 MP, scaling with pixels (NOTES 'Probe'). engine.js:55 already says the browser stretches the rest for free.
- fix: When the resolution knob is at level 4 or more (1.23 MP or less), set canvas.width/height to about 1.4 times the picture along each side, capped at the full size. Apply it on the knob change only, never per frame, then rebuild _finalPass's view on the next getCurrentTexture; the post uniforms p[0..3] already scale w/cw. Raise the 'loss' of resolution steps 4 to 6 by nothing: it rides on them.
- gain: About 0.35-0.4 ms at full clock while at the low steps (0.67 → about 0.27).
- risk: Resizing the canvas may cost a one-frame hitch on Chrome Android when the swap chain is rebuilt. That only happens on a resolution change. Stretching twice (post pass, then compositor) is slightly softer than once.
- sceptic's note: Confirmed. MAX_CANVAS_PIXELS is 3.0e6 (engine.js:32, 57-60) and the canvas is 2746x1093. The post pass is one bilinear read and a tonemap per canvas pixel (wgsl/post.js), and its uv already scales by w/cw and h/ch (engine.js p[0..3]), so a smaller canvas works without shader changes. 'to screen' 0.67 ms at full clock fits a bandwidth-bound full-canvas pass. The gain is slightly overstated. A canvas 1.4× the picture each side is 1.96 × 0.75 = 1.47 MP, so about 0.33 ms, a saving of about 0.34 at level 6 and only about 0.13 at level 4. It also assumes the compositor's upscale costs no more than it does now; it already scales 3.0 → 3.13 MP. Things to handle: skip the gpu.readback path (device.js:81 sets the canvas size itself); keep engine.cw/ch, the picture targets, separate from the canvas size; expect a swap-chain rebuild on each crossing.
- sceptic's better fix: As proposed, but only at levels 5-6, where the saving is worth a reconfigure. Keep a separate canvas-size field so this.cw/ch and the targets stay put. Skip it when gpu.readback is set. Resize only on the knob change.

### phone-gov-8 [quality, severity low after verification, effort S] governor.test.mjs does not model what the phone just showed: fixed costs, a reference stage that depends on the powers, knobs that save nothing, flight, start overload
- files: tools/tests/governor.test.mjs, src/core/governor.js, src/main.js
- evidence: The test's phone (governor.test.mjs:12-25) has refMs = 0.52/f, independent of content, and DVFS that answers within 6 frames. Its work is sim + 1.35×3.0×scale² + particles + 1.6, i.e. the picture is all per pixel with no fixed part. Only simulation, resolution and particles are built, with their own copies of the losses; clouds and plants from main.js:194-202 are missing. All 11 cases pass today (run here), including 'at the floor, nothing left', which only checks how often it changes. scratchpad/audit/phone-gov/timepower2.mjs shows the current governor steps up on a reference 2.3 times slower and learns a 6.9 ms cost for a free step. No test covers that.
- fix: Import the knob table from a shared src/core/knobs.js (phone-gov-3). Add cases: (1) reference ×2.3 for 6 s with busy unchanged: no step up, cap unchanged, no gain learned. (2) Fixed picture part, W = 4.2 + 1.6 + 0.67 + 6.5 + 5.0×MP: the far and detail knobs go before resolution drops under 1.23 MP, and the order of step-downs matches a recorded snapshot. (3) A knob that saves -0.5 ms: tried at most twice in 3 minutes and never kept. (4) Scene switch, work ×1.6 within 3 s for 40 s and back: at most N late frames, and the band's levels return on leaving. (5) Start at 2.7× the ceiling: under the ceiling within 2 s, at most 2 late frames. (6) DVFS lag of 60 frames before the clock rises: a step-up trial at a low clock never lowers the ceiling. (7) Node test of the bench's paired estimator on a phone with a changing clock and 0.1 ms rounding: within ± 0.2 ms of truth (seed it from scratchpad abba.mjs).
- gain: No frame-time gain. It keeps the fixes in phone-gov-1, -3, -5 and -6 from coming undone.
- risk: None. The tests stay node-only, about 1 s each.
- sceptic's note: Confirmed. I ran tools/tests/governor.test.mjs and all 11 cases pass. Its Phone has refMs = 0.52/f, independent of content (line 23), and DVFS that answers within 6 frames. Its work is sim + 1.35×3.0×scale² + particles + 1.6 (line 42), so it has no fixed picture cost. Only simulation, resolution and particles exist, with copied losses; clouds and plants are missing. Nothing covers a reference stage slowed by a power, a knob that saves a negative amount, or a large start overload. Test (1) is a cheap, direct guard for phone-gov-1's fix. Several other proposed cases (bands, knobs.js, recorded order snapshots) depend on changes that may not happen, and a snapshot of step order is brittle.
- sceptic's better fix: Add now: (1) reference stage ×2.3 for 6 s with busy unchanged: no step up, cap unchanged, nothing learned. (2) a constant fixed part of 7 ms in W. (3) a knob whose step saves −0.5 ms: tried at most twice in 3 min. (6) a DVFS lag of 60 frames: a step-up trial must not lower the cap. Import the real knob table once it lives in a shared module. Add the band, start-overload and estimator tests together with those features.

### phone-gov-9 [bug, severity low after verification, effort S] Bench bookkeeping: a pass is left out of 'GPU at work', and the report builds its info every frame
- files: src/gpu/farlight.js, src/gpu/engine.js, src/core/bench.js, src/main.js
- evidence: The far light pass (farlight.js:240, beginComputePass with no timestampWrites) runs 1 pass a frame over 1024² cells for about 8-12 frames after each window move (3 moves in this flight). It is in neither busy, the governor's work nor the report's table. bench.gpuTimes calls this.h.info() on every GPU result (bench.js:170). info() rebuilds 5 strings and walks villages and creatures (main.js:526-534, game/folk.js:1250), adding garbage to page work during the check. The clock is capped at 1.0 per frame (bench.js:170) but at 1.2 for minutes (bench.js:242).
- fix: Give the far light pass a timer slot (timer.compute(_tFar)). Store ref, target and refresh once at bench start instead of calling info() per frame. Use one clock cap, and one reference shared with the governor (phone-gov-1c).
- gain: Correct totals after window moves and slightly less page work in the check. Under 0.1 ms on average, but the hitch blame after window moves becomes truthful.
- risk: None.
- sceptic's note: Confirmed. The far light compute pass has no timestampWrites (farlight.js:240). It runs one dispatch a frame over the 1024² coarse grid (stream.js:11, farlight.js:154) for reaches+1 frames after each window move or sun change, and it is in neither busy nor the table. bench.gpuTimes calls this.h.info() on every GPU result (bench.js:170). That rebuilds the lines and calls folk.count(), which walks creatures and filters villages (main.js:526-534, game/folk.js:1250-1254). The clock cap is 1.0 per frame (bench.js:170) but 1.2 in clockOf (bench.js:242). The effect is tiny, as stated, but it does make the hitch blame after window moves understated.
- sceptic's better fix: As proposed: give far light a timer slot (timer.compute) and include it in busy. Cache ref, target and refresh at bench start instead of calling info() per frame. Use one clock cap, and the governor's ref, in both places.


## Refuted (do not plan)
- phone-pic-3 (Split the 1149-line terrain uber-shader into three pipelines (inside the window, edge band, beyond) with an override constant): refuted: The single 1149-line shader and the piece classes are real. My read-only TerrainLOD.select run at 300 m gives about 433 pieces inside, 25 in the band and 151 beyond. But the claimed gain rests on register pressure lowering occupancy, and nothing in the code or the phone report can confirm that.

The window and world paths are already behind branches that are coherent per region (wk, wkM, beyond), so the untaken path costs little ALU. The only waste that can be confirmed is the window field reads beyond the window: about 10 samples of clamp-to-edge texels, which mostly hit the cache. The 0.8-1.
- phone-pic-7 (Flower squares issue about 395 draws and vertex-shade every empty cell): refuted: The per-tile draws are real (flowers.js:451-469: one drawIndexed per tile and kind, from 100 small-flower, 64 giant and 121 grass tiles before culling). The GPU claim is weak. The early-out at flowers.js:188 is the vertex shader's first step and reads only instance attributes (i0.w, i3.z) and a2.x. There is no tKind load before it, so an empty cell costs one vertex fetch and a compare, and tall-grass tiles are mostly full.

The 0.3-1 ms GPU gain is unsupported. 'Most of the 395 draws' is unverified, since plant chunks and folk also draw per chunk. flowers.js has not changed since build 134, an
- phone-pic-9 (Per-vertex airBetween on vegetation, flowers and folk now reads clouds and haze even 20 m from the eye): refuted: Confirmed: airBetween now reads textures per vertex in plants (403, 540) and flowers (300). It calls cloudShadow (skyShadeDone is false there), cloudsBetween (1-2 tSkyPic reads) and hazeOver's skyBase; build 44's version read no textures.

The proposed near path breaks the look. It drops cloudShadow, which is the cloud shadow on plants and flowers, not haze. Near grass and flowers would stay sunlit inside a cloud shadow that darkens the ground beneath them (terrain uses cloudSky), and the dense-clouds work added those shadows.

The cost is per vertex: a few hundred thousand vertices, about 3 s
- phone-sim-6 (Flowers stage: the 'nothing here' early-out never fires on the prairie because grass is everywhere; let resting grass tiles sleep): refuted: The cost (0.16 ms per frame) and the early-out that never fires on the prairie (line 1791) are real. The fix and the gain do not hold up:

1. The cheap path's 'u < 15' lets flower cells skip petal tearing, which starts at u > 8, 9 or 11 by kind (floraHold). Water and ice (v.w > 0.2 tears petals, v.z frosts them) are not in its list either, so it is not identical.
2. The 0.13 ms from tile sleep needs most tiles asleep, and that cannot happen. Grass is stored as built with toHalf(k/255) and orig.w is k/255 in 8 bits. I checked: 131 of the 255 values round below the original. Those cells count as
- phone-sim-8 (Wind (256², every frame) reads 13 strided samples per cell from 1024² fields; give it a coarse copy): refuted: Wind's per-cell cost is real. The fix's 'near-identical' claim is wrong for H:
- heightAt (lines 1238-1242) fetches the nearest single 3 m cell of H.
- It is called at arbitrary offsets of 1.5, 4 and 9 wind cells along and across the wind (lines 1273-1283). It is not a bilinear centre sample.
- A 256² mean changes the land the wind sees by metres on dunes, cliffs and buttes, so lee, shade and steering change. That is a physics change, not 1 ulp.
- Only the X and S samples are exact 2x2 means.

Risks left out:
- The coarse buffers would be stale or offset after reset, shift and _restore for up 
