# Package land-lod (round 1, performance): the ground mesh at the detail the screen can show

Findings addressed: pic-6, gov-4, gov-7 (see `tools/workflows/phone-findings.md`). Branch
`ccr-b27f577a-uc4k9k-land-lod`.

## What changed and why

1. **Height pyramid** (`terrainlod.js setHeights`, called from engine.load). Built once at load: min/max of the top of
   the land plus the water on it (what a vertex stands at), over the coarse world (1024 cells of 21 m) for a world, or
   over the map's own land for a place that is not one (test, lab). Level 0 is a plain array of the cells (4 MB for a
   world), levels 1-10 hold min and max (2.8 MB). No per-cell work after load: a window move only re-queries the
   window's box from the pyramid (`setWindow`, called from engine.shift, unchanged signature).
2. **Per-node height bounds for culling** (`_visibleNode`, used by select/_node/_emit). A node inside the world uses
   its own pyramid range with today's margins (-30, +60). Where it overlaps the window, 40 m more on top (the
   simulation piles sand, snow, ice and water) and the window's lowest underneath. Nodes beyond the world's edges
   (mirrored land), places without a pyramid, `?lod3d=0`, and an eye less than 40 m over the ground use today's
   global box (on the ground nearly every node is in view, so the query would only cost page time).
   `_visible` (plants and flowers, through engine._seen) is unchanged.
3. **3D distance with one height per frame.** `hc = max(0, camY - yRef)`, where yRef is the highest land in the
   pyramid within max(1 km, 3 x the eye's height over the ground) of the eye, plus 60 m. `_dist2` adds hc², and the
   vertex shaders use the same number (`u[66]` = `F.lod.z`, through `lodDist` in LOD_WGSL), so the CPU's choice and
   the vertex sliding agree. Beyond the radius a higher hill is drawn at most about 5 % coarser than true 3D distance
   would give. On the ground hc is 0: nothing changes there.
   - Deviation from the plan's text: the plan wrote `yRefCam = max(lod.yMax, ...)`. lod.yMax is the box of *all* the
     land (the world's highest + 60, 596 m on the prairie), which would make hc 0 at 300 m and give no gain; the
     sceptic's note it came from took lod.yMax to be the window's box. I use the pyramid's local maximum instead, and
     the test measures how far the window's own (finer) land and water stand over the pyramid: at most 9.2 m over
     and 23.6 m under it (desert; prairie 4.4/2.5, snow 6.3/4.9), against margins of 60 and 30.
4. **Crack-free edges, whatever range0** (new; needed for the resolution tie). The node test found that today's
   mesh already has crack mismatches: on every view, about 850 of 19000 neighbouring pairs, all at the far levels
   9-12 (11-60 km, where REACH < 1 makes each level reach only 1.65-1.7x the one before, so a coarse piece is still
   sliding where its finer neighbour has finished). With range0 under about 57 m the same happens near the eye
   (at range0 27.5: slides of up to 0.6 of a cell at levels 0-8). Fix: each piece carries 4 flags in the fraction
   of its level (`inst.w = level + edges / 16`): an edge whose neighbour square lies within the finer level's range
   (exactly the CPU's own rule for drawing that neighbour finer) is held on this level's grid (`lodMorph` in
   LOD_WGSL). The finer side always reaches k = 1 at that edge by the selection rule, so the vertices meet. Result:
   0 mismatches on every view, at both range0 44 and 27.5. Where today's slides were 0 (near levels at range0 44)
   nothing changes; at the far levels the slits are gone.
5. **Detail follows the picture and the far knob** (engine.frame, before select):
   `lod.setDetail(max(20, 44 * clamp(renderH / 875, 0.6, 1) * (landDetail ?? 1)))`. At the phone's level 2 and up
   range0 stays 44; at levels 5-6 (render height 612/546) it is 30.8/27.5.
6. **skipBeyond** (`select(viewProj, cx, cz, cy, skipBeyond)`): engine passes `parts.farLand === false` (measure's
   Costs run) and then nothing beyond the window is drawn.
7. **gov-7: the canvas follows the picture at levels 5-6** (`engine.setResolution` -> new `_fitCanvas`). The canvas
   backing store becomes renderW x renderH (CSS size unchanged, so the browser stretches it); below level 5 it goes
   back to cw x ch. Separate fields `canvasW/canvasH`; `cw/ch`, the targets and RES_STEPS are untouched. Only on a
   level change, never per frame, never with the read-back presenter. engine.load (line 60) records the full size
   and re-applies the fit (a place loaded while at level 5-6). The post shader already scales uv by w/cw, so the
   pass to the screen copies the picture 1:1 into the smaller canvas.
8. **Vertex shader, small exact saving** (painted.js vs): beyond the window of a world (worldBlend = 1) the window's
   water depth (a 4-texel bilinear read, twice) is no longer read and then thrown away; the world's water is used
   directly (mix(x, w, 1) = w).

`?lod3d=0` restores today's metric and box for A/B (the edge flags stay: they only remove cracks).

## Before / after counts

`node tools/tests/lod.test.mjs` (node, no GPU; phone aspect 2746x1093, three spots x eight yaws per case, the
worlds built at their home windows). Pieces of 512 triangles each; "floor" is range0 27.5 (levels 5-6).

| world | view | pieces before | after (range0 44) | after at the floor |
|---|---|---|---|---|
| prairie | ground 2 m, pitch 0.08 | 402 | 402 | 215 |
| prairie | 300 m, pitch 0.35 | 593 | 274 | 139 |
| prairie | 300 m, level | 390 | 236 | 123 |
| prairie | 300 m, looking down | 430 | 186 | 98 |
| prairie | 1000 m, pitch 0.35 | 248 | 190 | 93 |
| desert | ground | 397 | 397 | 211 |
| desert | 300 m, pitch 0.35 | 586 | 280 | 144 |
| desert | 1000 m, pitch 0.35 | 333 | 191 | 94 |
| snow | ground | 429 | 429 | 234 |
| snow | 300 m, pitch 0.35 | 623 | 315 | 163 |
| snow | 300 m, looking down | 478 | 467 | 250 |
| snow | 1000 m, pitch 0.35 | 708 | 227 | 118 |

- Ground: within 0 % of today at range0 44, and no piece within 300 m coarser than today (checked piece by piece).
- Crack mismatches: before 845-1086 per case (300-360 looking down), after 0 at range0 44 and at 27.5.
- Snow looking down from 300 m barely changes: the peaks within a kilometre stand over the eye, so hc is 0 (correct:
  that land is near).
- The phone flies at levels 5-6: 300 m pitch 0.35 goes from about 590-620 to 140-165 pieces (about 300k -> 75k
  terrain triangles), each with the 5-landAt vertex shader in both the binning and the render pass.
- Page time of select (node, prairie, 4000 runs): ground 21 -> 21 µs; 300 m 30 -> 55 µs (the pyramid queries; fewer
  than half the pieces come out).
- In the game (software GPU, views-high.js on the prairie, all draws): 300 m out 648k -> 444k triangles, 300 m down
  688k -> 450k; 1000 m out 471k -> 410k.

## Pictures

1204x540, before (build 230) and after, same scripts, software GPU. Note: this container's picture is 540 px tall, so
range0 here is already 27 (the floor's value), the hardest case for the look.

| views | mean / max difference (0-255), share of pixels over 8 | seen |
|---|---|---|
| views-high prairie 300 m out / down | 1.07 / 1.63; 1.0 % / 1.6 % | same; faint sub-pixel shading on the far hill and rocks |
| views-high prairie 1000 m out / down | 0.66 / 0.51; 0.1 % | same |
| views-prairie start, feet, knoll | 0.08, 1.97, 2.08 | same (differences are grass sway and timing) |
| views-desert start, dunes, mesa | 0.43, 0.15, 0.39 | same (the first dunes/mesa run differed: the rig's probe put the player at another height in one of the runs, not the drawing; rerun matched) |
| views-snow start, ridge, down | 0.49, 1.41, 0.52 | same |
| ?place=test, 2 m and 300 m | 0.17-0.99 | same |

Maximum differences of ~100-140 are single pixels at cloud edges and grass blades (temporal noise). No cracks, no
holes, no pops in any. Committed: `notes/land-lod/prairie-300m-before-after.jpg`,
`notes/land-lod/desert-mesa-before-after.jpg` (top before, bottom after).

Other checks: world-walk.js on the prairie (two window moves, pictures after: no cracks), world-keep.js (ok: true).
`?lod3d=0` runs (300 m: 526k triangles against 444k with it on, 648k before). `?present=canvas` does not start on
this container's software GPU for the old build either ("device destroyed"), so `_fitCanvas` was checked with the
read-back presenter set aside for the call: levels 4 and 3 keep the canvas 1204x540; 5 gives 674x302, 6 gives 602x270
(the render size), the targets and cw/ch stay 1204x540; with the read-back presenter nothing changes.

## What the next Quick check should show

- Flying at 300 m: fewer ground triangles (the census line's tris), the picture pass in flight down by about 1.5-3 ms
  at full clock if the terrain vertex work is what the critic thinks; fewer hitches over the far view.
- On the ground at the floor: range0 27.5 instead of 44 (about half the near pieces), a few tenths of a ms.
- 'pass: to screen' at levels 5-6: about 0.67 -> 0.3 ms at full clock (the canvas is 0.6-0.75 MP instead of 3).
  A short hitch when the governor crosses between level 4 and 5 (the swap chain is resized).
- No slits in the far land (they were rare and hazy before; now none).

## Review fixes (coordinator's adversarial review of 6f05801)

- [major, fixed] `_fitCanvas` ran inside `setResolution`, which the governor calls after `engine.frame` has
  submitted (main.js:475 frame, :480 governor.update): resizing the canvas in that task drops the frame being
  presented (one black frame per level 4<->5 change). Now `setResolution` only marks `_canvasDirty`, and
  `engine.frame` applies the fit at its start, before `getCurrentTexture`. The load-time call stays.
- [remark] Window nodes are culled with their pyramid range + 100 m on top and the window's lowest - 30 m underneath.
  What the simulation can do to the land is far inside that: the tallest thing a power raises is an ice wall of at
  most 12 m (powers.js ICE: min(clamp(R x 0.6, 2.5, 12), ...)); the black hole leaves a hole 7 m deep (HOLE.deep);
  heavy gravity presses soft ground in by about press x soft (metres); the lift heaves it by a fraction of a metre; every
  power but the wind reaches 50 m at most. Sand and snow drift by metres. So no margin change.
- [remark] The held-edge snap of up to about 0.7 of a cell at levels 5-6: see the risks below.

## Risks

- Culling trusts the pyramid: a node inside the world whose land rose more than 60 m over the coarse cells (100 m in
  the window) could be culled while in view. Measured static difference is under 10 m; powers pile metres, not tens.
- hc trusts the pyramid within the radius; a spire finer than 21 m cells standing more than 60 m over its cells would
  be drawn a level coarser from above. None found on the three worlds.
- Edge flags pack 4 bits into the instance's level (exact in f32 for levels <= 12); anything else that reads
  `lod.inst[...+3]` as an integer must floor it (nothing does today besides terrainlod's own sort).
- At range0 27.5 a held edge stays on its level's grid while the piece's middle slides: where the neighbour switches
  finer, its odd vertices on that edge snap back by up to about 0.7 of a cell. Sub-pixel on gentle land; maybe a
  pixel or two on steep slopes, only at levels 5-6. (Before, this would have been a crack.)
- Two-level jumps between neighbours (not fixed by the flags) need range0 x (2 R(l-1) - R(l-2)) >= 22.6 m; with the
  far REACH values that holds down to range0 about 32 for levels 9-10 and not for 11-12 below range0 45-56. The test
  finds none in any case (they would show as mismatches); they are 30-60 km off in the haze.
- `_fitCanvas` resizes the canvas on a level 4<->5 change: one swap-chain rebuild, possibly a one-frame hitch on
  Chrome Android. The browser's stretch is bilinear like the post pass's.

## For the coordinator when merging

- engine.js: my lines are 52-60 (line 60: canvasW/H and `_fitCanvas()` at load), 134-140 (pyramid, `use3d`,
  `setHeights`), 304-313 (`setResolution` + `_fitCanvas`), the `setDetail` line before select (~329), select (~330)
  and u[64..67] (~345). Nothing in 138-146 (ground-shader's bake goes after my block; the line numbers shifted by
  +4 below my block).
- painted.js: only `vs` (lodMorph, and the depth block). terrain.js: only its vs. LOD_WGSL (terrainlod.js) gains
  `lodDist` and `lodMorph`; `lodReach` is unchanged.
- Interfaces kept: `F.lod` = (range0, 0.7, hc, 0); `select(viewProj, cx, cz, cy, skipBeyond)`; `_visible`
  unchanged; `setResolution(level)` same signature; RES_STEPS untouched; reads `engine.landDetail ?? 1` and
  `engine.parts.farLand !== false`.
- governor: nothing to do; `landDetail` (if the 'far' knob sets it) scales range0 down to 20.
- ground-shader: `reliefHeight` (LAND_WGSL, theirs) still takes `distance(xz, F.cam.xz) / 66` as the mesh's cell
  size; with the 3D metric pieces under a high eye are coarser than that guess, so the dunes there fade a little
  later than the mesh can hold. Harmless (they are beyond the window, a few hundred m below), but `lodDist(xz)`
  would be the matching number if they touch it.

## The terrain vertex shader's five landAt calls (asked for; one small exact part shipped)

Each vertex reads landAt at its own spot and at xz +- e on both axes for the normal (e = max(3 m, cell x (1 + k))).

- **Shipped (exact):** beyond a world's window the vertex read the window's water depth (bilinear, 4 texels; written
  twice) and then threw it away (mix(.., farWater, 1)). Now skipped there. About 4-8 of roughly 45 reads per far
  vertex.
- **Inside the window, near pieces (levels 0-2, e = the map's 3 m cell):** the five bilinear reads land one texel
  apart and share texels: 12 distinct texels instead of 20. A helper that loads the plus-shaped 4x4 block once and
  does the same mixes gives the same heights up to the last bit of (xz +- 3) / 3 against xz / 3 +- 1. Saves 8 of
  ~24 loads per near vertex: about 10 % of the terrain vertex reads on the ground, about 0 in flight (hc removes
  those levels from 300 m up). Not shipped: it needs a helper next to fieldBilinear/landAt (ground-shader's
  LAND_WGSL / FIELD_READ), and the branch (only where e == 3 m and the 4x4 block is inside the map) has to be
  measured on Adreno before it is worth it.
- **Beyond the window (the bulk in flight):** landAt = worldAt (4 loads, unpacking, the water code) plus
  reliefHeight (2-4 noise reads, dunes and crags), five times. No exact saving: the normal needs the relief at the
  four neighbours. But note: the fragment shader adds the relief's slope again per pixel beyond the window
  (painted.js fs: `rs = reliefSlope(...)`, `wn = normalize(wn - rs * wn.y)`, `n = mix(n, wn, wk)` with wk = 1 there)
  on top of `v.nrm`, which already holds the relief at the mesh's scale. So where the mesh resolves a crag or a dune
  its slope is counted about twice. If that emphasis is not intended, the vertex normal beyond the window could come
  from worldHeight alone (4 loads, no relief, no unpacking: roughly half the far vertex work), leaving the small
  shapes to the fragment once. That changes the look (crags and dunes a little softer from afar), so it is a
  decision for the quality round or ground-shader, not this package.
- Forward differences (3 reads instead of 5) would cut 40 % everywhere but shift every normal by half a step: a look
  change, not taken.
