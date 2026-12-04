# water-look (physics ports after round 5)

Branch ccr-b27f577a-uc4k9k-water-look, from the development branch at 78de92f (build 509). Plan:
tools/workflows/r5-prompts/water-look.txt.

## Port 1. Moving water: ripples that do not breathe or loop, foam that does not turn to static

Built as written in the plan (painted.js, inside `if (depth > 0.002) {`):
- (a) the ripples' two copies: centred offsets, a fresh start in the noise each turn (jA, jB), copy B reads the
  channels the other way round, the mix normalised (nrmW).
- (b) the foam's flecks: two dedicated reads (3.1 m tile, 0.6 x flow), taking turns as the ripples do.
- (c) the seethe read behind `if (S.y > 92.0)`: bit-identical output.

Test: tools/tests/water-time.js (new). The clock is held by redefining engine.time (and engine.shown, for after
wide-mist-time) and world.time as constant getters, and every simulation stage is switched off while pictures are
taken, so two pictures differ only by the water's clock. The water's pixels are found as those that change when only
the clock moves. Part (c) compares t = 6 and t = 600 (both at phase 0 of the 3 s turn, so the ripples' state is
alike) instead of the plan's 5 and 600.

### water-time.js results (software GPU, prairie, old build 509 against new)
The first two versions of the test measured nothing useful and were redone (whole-area SD is the sky's broad
reflection; the sun's far sparkle flips cell by cell with the clock; the wind's travel and the clouds' drift go on by
the frame, not by engine.time, so they are put back before each picture; the first slope found was a 20 m/s torrent).
Final form: the eye 4 m over the pond's deepest cell (and 8 m over the fast water) looking down, the plants, grass,
figure and particles left out, the fine detail measured as the mean |4-neighbour Laplacian| of luminance.

| part | old (509) | new | pass |
|---|---|---|---|
| (a) pulse, mid / ends | 0.971 | 0.996 | both pass (>= 0.92) |
| (b) loop, 3 s diff / half-turn diff | 2.02 / 8.44 (fails) | 5.49 / 7.83 | new passes |
| (c) foam, fine detail at 600 s / at 6 s | 40.5 / 38.5 | 8.2 / 9.6 | new passes |
| (c) foam, change per frame 600 s / 6 s | 22.4 / 21.2 | 19.5 / 21.3 | |

- (a) The breathing the plan predicts (0.71 of the strength at mid-blend) is in the ripples' normals; in the picture
  it hardly shows (old 0.971), because the luminance is a nonlinear mix of the sky's reflection, the bed and the
  Fresnel term, and from 4 m up most of the detail is the bed and the sky. The part stays as a check that nothing
  pulses; it does not tell old from new here. The normalisation's effect on the normals is exact arithmetic: two
  unrelated copies of unit SD mixed half and half have SD 0.707, and nrmW = 1/sqrt(wA^2 + (1-wA)^2) = 1.414 there.
- (c) In water at 2.5-11 m/s the old build's foam is static already at t = 6 (the squeeze grows as flow
  gradient x t, and the poured stream is strongly sheared): its fine detail is 4-5x the new build's at both times.
  Picture: notes/water-look/p1-foam-600s-old-left-new-right.jpg (old: fine dust; new: flecks).

### Other port 1 checks
- no-compile.js (prairie): PASS, 0 creations at every level.
- ground-gates.js against the old source (?ab=/src0, and the old source's own counts with gatesrc=/src0): texture
  reads per ground pixel on the window path 19.96 before and after in all three views; the dry ground view is 100 %
  identical inside the window and beyond; at 300 m and 1000 m only water pixels differ (window 99.7 %, beyond 98-99 %
  identical: the far world's lakes run the same branch). The seethe guard takes the boiling read off non-boiling
  water: the "all" averages drop by 0.07-0.08 reads (23.67 -> 23.60 at 300 m, 32.10 -> 32.02 at 1000 m).
- views-water.js (prairie pond, pondwest, lakesun, creek300), old against new: the same look; pixels differing by
  more than 8 of 255: 1.1 %, 8.1 % (pondwest: the glitter path toward the sun), 2.3 %, 2.1 %, all on water.
- rest-ab.js and water.js were not run for this port: the change is in the picture's shader only (painted.js), which
  the simulation never runs, so they cannot change.
