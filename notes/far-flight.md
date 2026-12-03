# far-flight (round 2, perf): the far land's per-pixel and per-vertex cost in flight

Findings: gpu-1, gpu-2(a), gpu-6, gpu-3, gpu-10 (shader side), integration-3 (painted.js/terrain.js items), look-4.
Base for every comparison: the development branch at 92593f4 (build 326), built and served on 8081.

## What changed

| task | file | change |
|---|---|---|
| 1 gpu-1 | painted.js `worldCell` | In-world fast path before the mirror: `if (all(i >= 0) && all(i < n)) { return textureLoad(...); }`. The 4 signed i32 modulos now run only for cells outside the world (its rim, 10 km and more from the start). Used by the terrain, folk.js `groundY` (LAND_WGSL) and every far read. |
| 2 gpu-6 / integration-3 | painted.js `vs` | New `landAtW(xz) -> vec2f` (height, the coarse world's open water from the same 4 cells). The vertex uses `.y` instead of `farWater(xz)`, which re-read the same 4 tWorld cells; `farWater` is gone (nothing else called it). The window's water `tD` is read once, under a real branch, and only where it is used. |
| 3 integration-3 | painted.js, terrain.js | The constant `haze` varying is gone from both shaders (and its multiply-add in painted.js's fs). VOut locations: painted.js world 0, nrm 1, water 2; terrain.js world 0, water 1 (it has no nrm). `struct Relief` removed. `worldHeight` keeps its `vec2f` signature (the plan's interface lists it as unchanged; the compiler drops the unused `.y` anyway). |
| 4 gpu-2(a) | painted.js `fs` | Beyond the window of a world (`!(beyond && F.world.z > 0)` false), tL, tV, tS, tX, tPaint (with its farLand mix), tSh, tE and tGr are not read. There wk = wkM = 1 and lines "a world: what lies on the land beyond" + the `if (beyond)` line replace each of them; X.w, the one lane carried over, is read by nothing. tK (sky map, twice the window) and tWind (sand wisps, strokes) stay outside. The three `textureSample` noise reads stay in uniform control flow. |
| 5 gpu-10 shader side | painted.js, engine.js, common.js | `if (beyond && F.worldx[0].x < 0.5) { near3 = 0.0; }` before the worldShape block: exactly what near3 = 0 gives. engine.js: one new line after `u.set(this.worldPos, 380);`: `u[416] = this.farShape ?? 1;`. common.js line 67 documents worldx[0].x as the far-shape flag and 417..431 as reserved. Default 1 (full); gov-knobs' far level 3 sets 0. |
| 6 look-4 | painted.js | The snow ripple normal term only (`t1 * 0.085 * aa1 * rippleSnow`) times `(1 - smoothstep(0.25, 0.7, px))`. Sand and the 0.21 m term unchanged. |
| 7 gpu-3 | engine.js line 204 | `this._seen = (x, z, s) => this.lod._visibleNode(x, z, s);`: plant and grove chunks are tested against the tight per-node box (pyramid min/max - 30 / + 60 m, + 40 m and the window's lowest inside the window), falling back to `_visible` under 40 m up, outside the world, or for `?lod3d=0`. |
| 7b (optional) | plants.js | **Dropped**: the 3D let-go term per tree chunk. With the tight box, tree index-verts from 1000 m are already 0.8-1.1 % of what they were (below); the sceptic put the term at ~0 at 300 m and 0.01-0.04 ms at 1000 m before the box, which leaves nothing measurable after it. plants.js is unchanged. |
| 8 | tools/tests/ground-gates.js, tools/tests/vs-count.mjs (new) | Counts below. |

## Counts

### Per pixel (ground-gates, 1204x540, `?nogov`, views ground / 300 m / 1000 m; base = base's source instrumented)

Texture reads per ground pixel, and worldCell's mirror (4 i32 modulos each) per pixel, by path:

| place, view | path | share | reads base -> branch | mirror runs base -> branch |
|---|---|---|---|---|
| prairie ground | beyond | 0.022 | 44.30 -> 36.30 | 16.12 -> 0.12 |
| prairie 300 m | window | 0.688 | 19.96 -> 19.96 | 0.18 -> 0 |
| prairie 300 m | edge band | 0.013 | 37.00 -> 37.00 | 16.00 -> 0 |
| prairie 300 m | beyond | 0.299 | 39.61 -> 31.62 | 14.20 -> 0.30 |
| prairie 1000 m | window | 0.103 | 22.71 -> 22.45 | 1.84 -> 0 |
| prairie 1000 m | edge band | 0.017 | 38.00 -> 38.02 | 16.00 -> 0 |
| prairie 1000 m | beyond | 0.880 | 41.22 -> 33.26 | 14.72 -> 0.52 |
| snow 300 m | window | 0.935 | 26.99 -> 26.99 | 0.16 -> 0 |
| snow 300 m | edge band | 0.016 | 46.13 -> 46.14 | 16.83 -> 0 |
| snow 300 m | beyond | 0.049 | 46.37 -> 38.38 | 17.16 -> 0.08 |
| snow 1000 m | window | 0.472 | 27.06 -> 27.06 | 0.87 -> 0 |
| snow 1000 m | edge band | 0.038 | 45.21 -> 45.21 | 17.09 -> 0 |
| snow 1000 m | beyond | 0.490 | 45.99 -> 38.00 | 17.32 -> 0.04 |

- Beyond the window: 8 reads fewer per pixel (the 7 window fields and tGr). In the edge band the reads stay (wk < 1 needs the window's fields there); its 16-17 mirror runs per pixel go to 0.
- The mirror runs left beyond are pixels past the world's rim (the mirror is needed there). Pixels more than 5 coarse cells inside the world (worldShape reaches 3 cells, plus the bilinear cell): **0 mirror runs** in all six views (350k-617k such pixels each).
- wk = wkM = 1 at every pixel beyond the window of a world: `beyondWkNot1` = 0 in all six views (prairie 300 m: 123,909 such pixels; 1000 m: 343,120; snow 1000 m: 232,749). So gpu-2(a) is exact, and the fallback (gating on wk >= 1 as well) is not needed.

### A/B of the shader (ground-gates `&ab=`, same inputs, float pictures)

- Each change on its own against base, prairie 300 m: tasks 1+2 (guard, landAtW, tD) **bit-identical**; task 5's flag (=1) **bit-identical** in both forms tried; task 6 on the prairie **bit-identical**; task 4 alone 99.87 % identical, the rest within 1.19e-7 (mix(a, b, 1) rounds by an ulp when `a` changes; it cannot be bit-exact without reading `a`).
- All together: 86.6-86.8 % of pixels bit-identical, max |difference| 1.8e-7 (prairie) and 1.3e-6 (snow, ripple term excluded) in linear HDR, **0 pixels differ in 8 bits** (max8bit 0, over1of255 0) in every view of both places. The differing pixels are spread evenly over the window (87.2 % identical), the edge (85.8 %) and beyond (85.5 %); inside the window every input is identical, so this is the software compiler ordering arithmetic differently once the control flow changes, not a change of what is computed. The plan asked for bit-identity; this is as close as the software GPU allows, and invisible.

### Per vertex (node tools/tests/vs-count.mjs: static, from the WGSL call graph of TERRAIN_PAINTED's vs)

| vertex | base tWorld / tH / tD | branch tWorld / tH / tD |
|---|---|---|
| near (window, > 64 m from its edge) | 0 / 20 / 4 | 0 / 20 / 4 |
| band (window's last 64 m) | 24 / 20 / 8 | 20 / 20 / 4 |
| far (beyond the window of a world) | 24 / 0 / 0 | 20 / 0 / 0 |

Far vertex: 4 tWorld loads fewer (farWater's repeat of worldAt), and its 24 -> 20 worldCell calls no longer run the modulos. Band vertex: 4 tWorld and one fieldBilinear(tD) (4 loads) fewer.

### Plants and groves (index count x instances handed to the GPU per frame; a scratch copy of plants-draws.js counting index-verts)

| place, view | plant draws base -> branch | plant index-verts base -> branch | grove index-verts |
|---|---|---|---|
| prairie ground | 26 -> 26 | 78,936 -> 78,936 | 491,292 (same) |
| prairie 300 m | 26 -> 26 | 80,520 -> 75,504 | 491,292 (same) |
| prairie 1000 m | 27 -> 5 | 53,064 -> 3,960 | 491,292 (same) |
| prairie after a window move (600 m east), 300 m | 23 -> 24 | 102,174 -> 95,658 | 479,817 (same) |
| snow ground | 13 -> 13 | 415,875 -> 415,875 | 276,480 (same) |
| snow 300 m | 10 -> 11 | 447,585 -> 313,425 | 276,480 (same) |
| snow 1000 m | 8 -> 3 | 484,551 -> 5,229 | 276,480 (same) |
| snow after a window move, 300 m | 4 -> 3 | 82,026 -> 10,962 | 276,480 (same) |

The groves do not change: their chunks are 3072 m across, so each chunk's box spans most of the land's heights and stays in view. On the ground nothing changes (the tight box is used only above 40 m). After the move, `lod._wx0/_wz0` = `worldPos` = (9600, 9216): the grove chunks (window coordinates from worldPos) and the box agree.

## Pictures (tools/tests/still-ab.js, 1204x540, `&nogov&nofolk`, against base)

- prairie start, h300out, h300down, h60: **pixel-identical**.
- desert start: 2 pixels differ by 1/255 (an ulp crossing a rounding step, see the A/B above); desert h300: identical.
- `?place=test` start, h300: **pixel-identical**.
- snow start: 38,612 pixels differ, 48 by more than 2/255, max 3; h60: 82,148 / 46 / max 3; h300: 121 / 0 / max 2; h300b: 557 / 0 / max 2. All of it is the snow ripples' normal fading at px 0.25-0.7 m, i.e. the snowfield some 10-60 m off on the ground views (difference image: `notes/far-flight/snow-start-ripple-diff.jpg`, top the branch, bottom the difference x16). At full size the two pictures cannot be told apart.
- views-high (snow 60/250/700 m), views-far (prairie 300 m, 1000 m), far-knobs (prairie): these run the clock, so they are compared by eye against base: the same pictures, apart from the clouds' drift and far-knobs' easing timing (its per-step counts follow the same course).

### look-4: the comb seen from the air is not the ripples

The ripple fix is in as specified, but the even comb across the snow walls from 250-300 m (views-high snow 250m-down, right wall) **is still there**, nearly unchanged: from that height px is over 0.7 m, so aa1 had already faded the ripples there. A diagnosis build shows what draws it: with the snow's fall-line streaks off (painted.js, `streak = 0.5`: the 9 m diagonal noise that snow on steep faces keys to through `(streak - 0.5) * 0.32 * faceS` in snowCover, and the rock's streaks) the comb is gone; with the rock's level bands off (`bandSeen = 0`) it stays. `notes/far-flight/snow-wall-comb-diagnosis.jpg`: branch, streaks off, bands off. That is look-9's ground (snow-valley's diagnosis this round); I did not change it. A fix would fade the streak term's snow share with lodS or px, the way the ripples now fade.

### The far knob's top step (engine.farShape = 0)

`notes/far-flight/farshape0-prairie-300m.jpg` and `farshape0-snow-300m.jpg`: from 300 m, farShape 1 (top), 0 (middle), difference x8 (bottom). The difference starts exactly at the window's edge and lies only beyond it: the far land's small relief (ridges and gullies of a few cells) reads a little smoother; the colours, the haze and everything inside the window are untouched. Prairie: 85k pixels differ, max 30/255; snow 19-59k, max 58-78/255 (on the lit and shaded flanks of the far mountains). For the coordinator's look check; it is only ever on when the governor takes the far knob's top step.

## Expected gain (unchanged from the plan; nothing here measures phone time)

From 300 m about 0.15-0.35 ms at full clock (guard 0.1-0.2, beyond reads 0.03-0.1, tight plant box 0.01-0.05, landAtW and the varying 0.005-0.02); from 1000 m about 0.3-0.7 ms (snow plant culling 0.05-0.15: 484k -> 5k index-verts). The farShape step adds 0.1-0.3 ms at 300 m when taken. On the ground about 0.02-0.03 ms.

## What the owner's next Quick check should show

No look change anywhere except a slightly calmer snowfield some tens of metres off on the ground (the ripples fade there now). Flight costs a little less; the far step is not on by default.

## Risks

- `_visibleNode`'s box (+60 m over the pyramid, +40 m more and the window's lowest inside the window) could cut a very tall tree or deep piled snow at the very top of the screen from altitude. The 300 m stills (prairie h300out/h300down identical, snow h300/h300b different only by ripples) show nothing missing; the snow tree at its tallest is well under 100 m.
- Bit-identity: see the A/B above (1-ulp differences, 0 in 8 bits).
- The comb from the air remains (see above): look-4's fix does not remove it.

## For the coordinator when merging

- engine.js: line 204 (`_seen`) and one new line after `u.set(this.worldPos, 380);` (`u[416] = this.farShape ?? 1;`). sharpen's post UBO lines (405-407 at r2base) sit just below, untouched.
- common.js: only the `worldx` comment line (67).
- Interfaces: `engine.farShape` (gov-knobs sets it; default 1 through `??`), F.worldx[0].x; slots 417-431 reserved. LAND_WGSL keeps landAt, worldAt, worldHeight, worldCell with their signatures (folk.js compiles unchanged); `landAtW` is new; `farWater` is removed (nothing outside painted.js used it). Terrain VOut: painted.js world 0, nrm 1, water 2; terrain.js world 0, water 1.
- gov-knobs' far-knobs.js check (farShape = 0 at far level 3) works once both are in.
- Tests: ground-gates.js has a second render target now (worldCell calls, mirror runs, the wk/wkM check, inside-the-world flag) and the A/B splits identical pixels by path. vs-count.mjs takes `--from <rev>` (default the development branch).
