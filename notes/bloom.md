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

PENDING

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

PENDING

## Pictures

PENDING

## Risks for the phone

- The sim's flowers stage gains two value-noise calls (vnoise: 4 hashes) only where bloom works, and one more at
  the rim test; a whole-map bloom makes every cell of the window work the flowers stage (it otherwise skips the
  cells with nothing growing) on its steps (every 4th). Counted below.
- The drawing of flowers and grass is bounded by the near squares (the governor's plantReach knob sheds them).

## Not finished

PENDING
