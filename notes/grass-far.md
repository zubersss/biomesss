# grass-far: the grass out to 200 m (2026-12-06)

The owner: "Keep working on the grass there's a tuft of grass that follows you around instead of being on the whole
map the grass should be visible from the whole map or whatever can render in your visual field up to 200 meters if
you can manage."

Branch ccr-d59877e4-vnyh0i-grass, from 61769bd (build 575).

## What was wrong
Tall grass was drawn blade by blade only inside one round field that follows the eye (radius 38.7 m times the plants
knob's reach 1 | 0.72 | 0.5 | 0.36, so 14 to 39 m; and none at all from 22 m up). Beyond it the ground was only
painted, flat, and in a different light: the blades catch a low sun, the painted ground was lit as level ground.
So the field read as a pale tuft on a darker lawn, and it moved with the eye. Its middle also moved in steps of a
tile (7 m), so the whole rim jumped as one walked.

## What is drawn now
Three sets of grass, each a round field that goes smoothly with the eye, one inside the next:

| | cells | a clump or tuft every | from .. to (m, on the ground) | drawn with |
|---|---|---|---|---|
| near (as before) | 176 x 176 | 0.44 m | 0 .. 14-35 (the knob) | clumps of 9, 7 or 4 blades |
| ring 0 | 96 x 96 | 1.2 m | where the near ends .. 46 | a tuft of 6, 4 or 3 broad blades |
| ring 1 | 104 x 104 | 3.84 m | 46 .. about 180 round a point 40 m ahead: 220 m ahead, 185 m sideways | a tuft of 6, 4 or 3 broader blades |

- A ring's tufts grow in where the finer grass inside it shrinks away (9 m of overlap near to ring 0, 22 m ring 0
  to ring 1) and shrink away over the last 50 m of ring 1, so nowhere is there a line. Past that the ground is
  painted, in the same light (below).
- Where a tuft stands is a hash of its cell in the world (as the near clumps): nothing is kept per tuft, and a tuft
  never moves. Cell sizes divide 384 m, so the lattice survives a window move.
- The rings are worked out by the same stage as the near clumps (wgsl/sim.js `grassStage(far)`: one text, three
  shaders: 'grass near', 'grass ring 0', 'grass ring 1'), written in the same 64-byte form into buffers of their own,
  and drawn by the same pipeline as all the flowers (no new render pipeline; the vertex shader gained one `mix`).
  So a tuft answers everything a clump does: the Gr field (burnt, mown: gone), fuel (stubble), char, fire's glow,
  water and ice (none), the black hole, a pressed-down or flattened place, the wind and its gusts and whirls (lean),
  the land's shadow, the clouds' shadow and the haze (the 'flowers air' pass), village yards, paths and crops.
  Left out for the rings: the push round the feet and the trail (the fine window is 128 m wide and they are small).
  Added for the rings: none on a slope steeper than the ground is painted as grass (0.7 to 1.3), since tufts
  standing out of a cliff were all one saw of it from afar (the desert's mesa after a Bloom).
- From the air: the near grass goes as before between 8 and 22 m over the ground, ring 0 between 30 and 70 m, ring 1
  between 70 and 150 m (each ring closes the hole the one inside leaves). Higher, the ground is painted only.
- The plants knob never shortens the rings. It picks which of each tuft's three meshes a ring is drawn with
  (`RING_MESH`): level 0: 6 blades and 4; level 1: 4 and 4; levels 2 and 3: 4 and 3. Fewer blades are broader, so the
  cover stays. (A first form thinned the tufts by a hash and widened the rest; but an instance left out by a hash is
  still handed to the GPU, so it saved nothing, and was taken out.)
- The near field itself: its middle now goes smoothly with the eye (the sim reads it from `flora4[1].xy`) and its
  square of tiles is the one whose middle is nearest; its radius is at most half a tile (3.5 m) under the square's
  half width, so at the knob's full level it is 35.2 m, not 38.7 m.

## The painted ground under and beyond (painted.js)
`canopy`: where the ground is painted as tall grass (the same weight as its colour, times how tall and how alive),
the sun's share is what the blades get (0.55 + 0.35 x the sun's height + the glow through them when the sun is
behind), times 0.8, and the sky's share 0.45, instead of level ground's. Fading out between 300 and 900 m from the
eye, where the land's own light and shade are the picture. With it the tufts stand on ground of their own colour:
from 12 m up they read as texture on a meadow, not as specks on a lawn, and where ring 1 ends nothing changes tone.
This changes the prairie's look within about half a kilometre in a low sun: warmer and lighter (pictures below).

## Villages
`Sim.setVillageRows` takes rows from 225 m while a ring is drawn (still the nearest 64, nearest first); the
buffer's header is now (rows within 75 m, rows in all): the stages near the eye loop over the first number, as
before, the rings over the second. Off at the knob's lowest level, as before (engine.js' own condition).

## Costs (this container's software GPU; prairie, in tall grass at 1250, 1560, 1204 x 540)
What the rings add, counted (tools/tests/grass-far.js):

| plants knob | on the ground | 12 m up | 40 m up |
|---|---|---|---|
| 1 | 39,936 triangles | 47,232 | 29,056 |
| 0.72 | 37,376 | 37,632 | 26,624 |
| 0.5 | 31,616 | 31,872 | 23,616 |
| 0.36 | 31,616 | 32,384 | 24,960 |

(Triangles handed to the GPU, counting the tiles' empty slots; the whole picture is about 400,000. Before, the grass
at 12 m up was 16,896 to 35,840 triangles and nothing from 22 m.) Draw calls: +14 on the ground (24 to 30 for all
flowers and grass, where there were 10 or 11), +4 where the view is open (the pond: 15). Tiles left out between two
listed ones (up to 4 in ring 0, 6 in ring 1) are listed after all so a row is one call.
Standing at the knob's lowest level: 2,620 near clumps, 4,015 tufts in ring 0, 5,994 in ring 1.

Timed here (the game's own stopwatch, medians of 24 frames, twice, rings off then on):

| | rings off | rings on |
|---|---|---|
| sim: grass near | 10.8, 11.5 ms | 12.1, 11.6 ms |
| sim: grass ring 0 | - | 3.3, 3.2 ms |
| sim: grass ring 1 | - | 4.4, 4.1 ms |
| pass: flowers air | 2.1, 2.3 ms | 3.4, 3.3 ms |
| a whole frame (wall clock, knob 0.36) | 7.37, 7.37 s | 8.02, 7.74 s (+5 to 9 %) |

So the rings' work in compute is about 8.6 ms here, three quarters of the near grass's 11 ms. By the yardstick of
notes/ground-grass.md (fine detail: 21 ms here, 0.09 ms on the phone) that is about 0.04 ms on the phone.
**Not measurable here: the picture pass** (the software GPU's stopwatch reads 0 for render passes). The rings add
about 10 % to the picture's triangles, all small and through the flowers' vertex shader; my estimate for the phone
is 0.2 to 0.5 ms at the knob's level 0 and less at the others, not a measurement. The phone's Quick check will show
it in 'pass: picture' and in the "Costs" benchmark's 'flowers and grass squares' line.

## Tests
- tools/tests/grass-far.js: pictures and counts at each knob level and height (&nofar=1: the rings off).
- tools/tests/grass-far-steady.js: PASS. Along the view something stands at least 1.1 m tall in every 10 m out to
  170 m (near to 10 m, ring 0 to 40 m, ring 1 beyond, at knob 0.36); over 9 steps of 1 m and 5 turns of 0.1 rad no
  clump or tuft changed its height by more than 0.29 m (limit 0.5); no NaN.
- tools/tests/grass-far-events.js (from 14 m up, knob 0.36): tufts standing in ring 1: 5,988 at the start, 5,850
  after a fire 100 m ahead (r 22 m, still burning), 5,740 after a 45 m/s wind brush mowed a patch 70 m off;
  mean lean 0.21 -> 0.33 in both rings in a 14.6 m/s wind; no NaN.
- Unit tests all pass (storm.test.mjs now also checks the uniforms end with `flora4`); bench-costs with --expose-gc:
  27 bytes of garbage a frame, as before. Rehearsals `bench-dry.cjs check`: prairie, snow, desert: errors: none.
  bare-device (`?bare`): errors 0. no-compile: nothing made after load at any level of any knob.
  grass-gusts: PASS (calm 31.5 %, gusting 30.3 %). village-grass (yard, 60 m up): 0 clumps culled off a row, 0 left
  on a core; no tufts in the fields from 60 m.

## Pictures (notes/grass-far/)
- ground-lowest-knob-before-after.jpg, ground-full-knob-before-after.jpg: from the ground (build 575 above, now below).
- 12m-lowest-knob-before-after.jpg, 40m-lowest-knob-before-after.jpg: low flights.
- burnt-and-mown-from-14m.jpg, gale-from-14m.jpg: a fire's patch and a mown one (right of it) stand bare; a gale.
- pond-ground.jpg (none in the water), desert-bloom.jpg (where Bloom grew it; the mesa's face kept clear),
  village-60m.jpg (fields and yards kept clear).

## Not proven on the phone
- The time of the picture pass with the rings (above), and of the two new compute stages.
- Whether the Samsung's driver takes the two new compute shaders (they are the near stage's text less the fine
  window, plus two height reads for the slope) and the flowers' vertex shader with its one more `mix`.
- Flicker: far tufts' blades are 0.4 to 0.85 m broad so as to stay over a pixel wide at 200 m at the phone's
  resolution; on the test rig (1204 px) they hold still, a phone at a low resolution level may shimmer at the rim.
- The look of the warmer, lighter painted grass in the owner's eyes.

## Changed outside flowers.js / painted.js / wgsl/sim.js / knobs.js
- src/gpu/sim.js: the rings' two buffers and stages (declared after 'grass near'), `flora4` and `farOn`, their
  dispatches and skips in the stage loop, the uniforms' upload, `setVillageRows` (reach and header).
- src/gpu/engine.js, three lines: `flowers.noRings()` when plants are off; `|| flowers.farCount` in the conditions
  of the air pass, the draw and the village rows.
- tools/tests/storm.test.mjs: the uniforms' end.
