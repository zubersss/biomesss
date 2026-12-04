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
