# Regression: dev head f95809d (build 444 here; published 439 = efeda4b, same src) against 426

Change under test: the clouds come down. Their base is now groundMean + 230 + 0.15 x the place's figure (about
370-490 m over the ground, was 730-1090 m), and the dips under it are smaller (src/gpu/wgsl/common.js). Served from
its own worktree on port 8082. SwiftShader, 1204 x 540. src/ was not changed.
**Stopped early at the coordinator's request** (the owner's limit of 4 sessions). The checks not run are listed at the end.

| check | result |
|---|---|
| no-compile-marks.js (new), `&nofolk` | **pass**: 0 creations with no power, heat held (live true) and after Reset (live false); the wrapper sees the call made on purpose (131 s) |
| no-compile.js, prairie | **pass**: 0 creations in all 28 steps (526 s). No error lines in any log |
| cost of 'pass: clouds', no marks, against 426 | close on the ground; **2x at 300 m over the prairie, 1.8x at 600 m over the snow** (table) |
| clouds on the ground / fog | **600 m over the prairie start: the whole screen is cloud. Snow at 600 m: a flat grey ceiling across the upper half. Snow peaks rise into the cloud** (pictures) |

## Cost of 'pass: clouds' (no powers)
A scratch test (cloudcost.js, in the style of still-ab.js) holds the game, resets the simulation and draws frames by
hand. It reports the median GPU timestamp over 24 frames after 6 warm-up frames. 426 (port 8081) and 444 were run side
by side on the same 4 CPUs, so read the ratios: these are SwiftShader ms, not phone ms. 'cloud history' did not move
(35-44 ms in every case).

| view | prairie 426 → 444 | snow 426 → 444 |
|---|---|---|
| ground, start | 342 → 349 (+2 %) | 340 → 341 (0 %) |
| ground, looking up (pitch -0.5) | 514 → 520 (+1 %) | 593 → 518 (-13 %) |
| ground, sunward | 367 → 321 (-12 %) | 316 → 357 (+13 %) |
| 300 m up | **302 → 606 (2.0x)** | 298 → 299 (0 %) |
| 600 m up | 452 → 283 (-37 %, inside the cloud) | **303 → 558 (1.8x)** |

On the ground the change is within this rig's noise (about ±13 % between views). Wherever the eye flies just under the
base, the march costs about twice as much: 300 m over the prairie, and 600 m over the snow, where the ground under the
start is lower than the snow's wide mean. Inside the cloud it costs less. The Costs run on the phone ('clouds, hovering
300 m up') is the place to read the real figure.

## Pictures (426 left, 444 right; start, up, 300 m, 600 m)
notes/regression-439/prairie-426-vs-444.jpg, notes/regression-439/snow-426-vs-444.jpg
- Prairie 600 m (yaw = startYaw, pitch 0.25, camera 24 m back): **flat grey, nothing but the figure**. The eye is
  inside the deck. On 426 the same view shows the land and the clouds above.
- Snow 600 m: a flat grey ceiling with a straight lower edge across the upper half; the mountains are hidden above it.
- Snow 300 m: the far peaks go up into the cloud's grey. With the base 370-490 m over the mean ground, the higher
  peaks now stand in the clouds, so cloud touches the ground there.
- On the ground, the clouds are lower and larger in the sky and look heavier; the ground is not fogged at the start
  of the prairie or the snow.

## Not run (stopped)
place-change, cloud-edits, the rehearsals (prairie, snow, desert) and bench-dry costs on f95809d; the storm held in the
prairie and the snow; the black hole; views-clouds high500. On 3024031 (notes/regression-434.md) all of these passed.
The f95809d change only moves cloud heights (four src files, 16 lines), but they have not been run on it.
