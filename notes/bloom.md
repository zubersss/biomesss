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

## Where I stopped (paused at the owner's cut to two sessions, 2026-12-04 ~13:20 UTC)

The review: tools/workflows/reviews/bloom-9854026.json (12 confirmed). Branch merged with dev df8c047 (742bc4c: WIDE is
now wind, water, ice, storm and bloom; the test-file conflict resolved to dev's WIDE lines). All fixes below are in
024a0a7 and later; they build (build 570) and powers.test passes. NOT yet done for any of them: pictures, rehearsals,
no-compile, the flowers-stage timings, and an updated description in the sections above (which still describe
9854026 in places: e.g. the ice and rock claims).

- code-F4 / behaviour-F2 (noises in window coordinates): DONE, untested on the GPU. src/gpu/wgsl/sim.js flowers
  stage: `wq = q + U.world.xy`; rim flNoise(wq/19, 33u), patches flNoise(wq/9, 30u) and flNoise(wq/35, 31u), grass
  flNoise(wq/5, 32u). Next: a held whole-map bloom across a window move (the review's bloom-shift.js part=c) should
  keep sd about 0.27 and the share above 1.3 about 17 %.
- behaviour-F1 (grown marks lost when kept pieces come back): DONE, untested on the GPU. src/gpu/sim.js _restore
  pushes (i0, j0, C) to `sim.grownBack` for a restored piece whose B or Gr holds anything; src/gpu/engine.js shift
  calls the new `Flowers.markRect` for each after flowers.shift. Next: the review's desert walk (2 moves out and 4
  back): near tiles should stay about 64 / 84.
- code-F6 / bloom-look-1 (rock mask dropped): DONE, untested on the GPU. src/gpu/wgsl/painted.js: `grown =
  smoothstep(0.02, 0.1, Gr - tKind.g)` (one more textureLoad in the grass part, inside the window only); grass mix
  and flowers' cover multiplied by `1 - rockAmt * (1 - grown)`. Next: the knoll picture (1150,1650, no power) must
  match dev f0df5ae.
- code-F1 (thick ice shows no bloom): DONE, untested. sim.js: under-ice frost clamp times (1 - smoothstep(0, 0.05,
  bloom)); painted.js and the near flowers (sim.js scale line) hide under ice by Vw.z * smoothstep(0.5, 0.9, frost).
- code-F5 (frost never takes bloom's flowers on snow): DONE, untested. sim.js flowers stage, before rewind: no bloom,
  T < 0, grow > orig.z + 0.02: frost rises (about 20 s to full) and grow and grass die back toward the map's own
  (about 100 s).
- code-F3 / behaviour-F3 (markGrown 65k blocks a frame at 300-1500 m): DONE and TESTED in node: row spans by
  halving, g.fill; identical to the old block test in 300 random discs and strips; 1500 m held 0.046 ms, slid
  0.054 ms (was 0.4-0.6). (The scratch script is not committed: compare `markGrown` against a brute-force loop.)
- bloom-look-2 (camouflage from 300 m): DONE, untested. painted.js: carpet fades with pixel size (x 1 - 0.45 *
  smoothstep(0.6, 4, px)) and mixes 45 % toward the mean of the three colours; saturation boost 0.2 (was 0.3).
  Next: the 300 m whole-map picture.
- bloom-look-3 (motes linger): DONE, untested. sim.js particles: motes x (1 - smoothstep(0.3, 0.5, B.x)) x (1 - open
  water).
- code-F2 (flowers stage works every cell for good after a whole-map bloom in desert/snow): HALF. Not changed in the
  shader. A governor period of 8 was ruled out: Field.curAt and CYCLE = 8 assume periods 1, 2, 4. Written:
  tools/tests/bloom-cost.js (GPU stopwatch per stage: none / whole-map held / after letting go). Next: run it on this
  build (port 8080) and on 9854026 (a worktree build on 8081) in the prairie and the desert:
  `node tools/phys.cjs tools/tests/bloom-cost.js --url "?place=desert&nogov&nofolk&size=whole" --w 1204 --h 540`;
  add a steady-state skip at the top of the flowers stage (no bloom, no time, petals 1, scorch and frost 0, grow
  and grass at or above the map's own, no fire, water or strong wind read from the fields) only if 'after' shows a
  cost over 'none'.
- Then: pictures from 300 m of a whole-map bloom and from the ground at full size (before/after), no-compile, three
  rehearsals, unit tests, update the sections above, report the head to the coordinator.
