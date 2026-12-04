# bloom (round 5): full bloom, everywhere, the whole map, and better at full size

Branch ccr-b27f577a-uc4k9k-bloom. Restarted package: the stopped session had taken only its first look (before
pictures and two picture scripts, tools/tests/bloom-spots.js and bloom-views.js); everything after is new here.

## What was weak and weird (first look, build 445)

- From above, a bloomed area was one round pale-lime disc, the same over grass, sand and snow, unlike the place's
  own flower fields: the pale seed heads of grass grown head high (below), with a hard round edge, and a cloud
  of glowing motes (a fixed number per square metre: a 50 m area held thousands).
- From the ground: tall grass of one even height everywhere, only a few small flowers in it. That grass was the
  weirdness at full size: bloom grew every blade to the top of its range (1.65 m, with the pale seed heads of the
  prairie's tallest grass), so from above the area was a pale disc of seed heads and from the ground a head-high
  wall.
- It would not grow in the cold (nothing below about -8 C: the snow place), on ice, and was painted away on rock.
- At most 50 m; the slid form cut at 50 m.

## What it does now (plain words)

- Held still ("Bloom"), at any size from 4 m to 1500 m, or the whole map (slider at the top): everything under it
  grows to full bloom in a few seconds: flowers thick and open in the place's colours, in patches as a real meadow
  (thicker here, thinner there, a few gaps), grass knee to waist high (not a head-high wall), burnt ground and burnt
  trees coming back. It grows on sand, rock, snow, ice, burnt ground and streets too; only open water stays bare.
  The edge is ragged, not a round stamp, and it fills from the middle outward. Glowing motes rise only where things
  are still growing, so they sparkle at the spreading front and die away once it is in full bloom.
- From the air, a bloomed area now reads as patches of flower colour; the whole map in bloom is a patchwork of
  colour over all the land.
- Slid ("Wild growth"): a strip running twice the size ahead, no longer stopped at 50 m. Tapped ("Burst of bloom"):
  a burst at the size chosen, the whole map at the top.
- After letting go, the flowers stay; on ice, frost slowly takes them again (the ice is not melted by bloom).

## Changes

- src/game/powers.js: `WIDE[BLOOM] = true` (4 m .. 1500 m, and the whole map from WHOLE up, as the wind); the slid
  form's strip runs twice the area's size (up to the map) instead of stopping at 50 m. The tap's burst takes the size
  as it is.
- src/gpu/wgsl/sim.js, flowers stage: under the power growth ignores the cold, the heat and dry ground (only a fire
  burning there and open water stop it), and runs about three times faster (full in a few seconds at full strength);
  it grows toward a patchy target (two value noises, ~9 m and ~35 m: flowers 0.5..1.4 (past 1, more than any meadow of the map holds, they are painted from afar as a carpet in their own colours), grass 0.28..0.62 (knee to waist: bloom used to grow every blade to 1.0, 1.65 m with pale seed heads, which from above was the pale disc and from the ground a wall the flowers were lost in), so thicker and
  thinner patches, taller and shorter grass, a few thin gaps) instead of one even level; the area's rim is ragged
  (a ~19 m noise moves it in and out). Ground-state stage: the soil is made rich anywhere but under water, crowns of
  burnt trees come back about twice as fast. Motes: per square metre fewer the wider the area (12 m / r, at least a
  fiftieth): the whole count grows with the radius, not its square.
- src/gpu/wgsl/painted.js: bloom-grown flowers and grass are painted on bare rock (the map grew none there, so
  only bloom's show); flowers on ice show while bloom keeps them from frost (frost-bitten under ice, as before, they
  are hidden). Figures only: two factors dropped, one multiplied; no new loop, branch or read.
- src/gpu/flowers.js: a whole-map bloom marks the flower blocks once instead of 65k blocks every frame.
- tools/tests/powers.test.mjs: "every power but the wind and bloom: 4 m to 50 m"; "bloom: 4 m to 1500 m, and the
  whole map".

## Costs

Software GPU in this container (no phone timings), 1204 x 540, bloom-views.js at sched 2:
- Prairie meadow, held at 50 m, 90 steps: flowers 0.72 -> 1.28 (before the change 0.72 -> 0.84), grass 0.31 -> 0.39
  (before -> 0.91: the head-high wall). Ground view 694,526 triangles in 76 draws (flowers 237,568 in 30), the same as
  before the change; from 100 m 263,520 in 43.
- Whole map (prairie): after 90 steps flowers 1.09 over the spot, 0.95 out to 60 m; ground view 651,385 triangles in
  75 draws (flowers 205,312 in 28); from 100 m 265,964 in 46. Simulated step 2.91 s against 2.78 s at 50 m (with
  pictures; noisy): the flowers stage then works every cell of the window on its steps (every 4th) instead of
  skipping bare ones.
- Rock (prairie): flowers 0 -> 0.80, grass 0.08 -> 0.77 (an earlier build of the change). Snowfield: flowers 0 ->
  0.81 (before the change nothing grew there).
- The flowers and grass drawn are bounded by the near squares, whose reach the governor's plantReach knob already
  sheds; no new draw, pass or texture. bench-dry costs (build 492): page work 0.34 / 0.90 ms mean / p95, errors none, "costs check: ok". Rehearsals prairie, snow, desert (build 492): each "errors: none". After merging the development branch (build 518): unit tests pass.

## Pictures (notes/bloom/, small)

- p4-meadow-high / p4-meadow-ground: prairie, held at 50 m: patches of colour with a ragged edge from the air; a
  dense mixed meadow of varied height from the ground. (Before: tools/workflows/salvage/bloom/before-*.jpg: a pale
  lime disc; a head-high wall of grass.)
- w4-whole-high: the whole map in bloom from 100 m.
- s2-snowfield-high: a snowfield blooming (an earlier build: the motes still shown there were then taken away).
- prairie-rock-ground: rock blooming (an earlier build, grass then still head high).
- d3-dune-ground: the desert dune: grass and flowers on the sand; motes still at the rim, on the sandstone mound.

## Risks for the phone

- The sim's flowers stage gains two value-noise calls (vnoise: 4 hashes) only where bloom works, and one more at
  the rim test; a whole-map bloom makes every cell of the window work the flowers stage (it otherwise skips the
  cells with nothing growing) on its steps (every 4th). Counted below.
- The drawing of flowers and grass is bounded by the near squares (the governor's plantReach knob sheds them).

## Not finished

- New trees where there were none (only burnt and felled trees come back): left out (trees cost far more than
  flowers on the phone).
- Places' own flower kinds for bloom (desert flowers in the desert, alpine in the snow): bloom uses each place's own
  three flower colours (meta.flowers) and its kind map; the desert and snow have no giant kinds, so they bloom in
  small flowers only.
- The whole-map patchwork can read a little blotchy from high up (the flowers' colour patches, floraTone, show once
  the carpet is thick); not tuned further.
- Pictures of the slid and tapped forms and of 300 m / 1500 m were not taken (the held form at 50 m and the whole
  map were; the sizes in between are the same code).
