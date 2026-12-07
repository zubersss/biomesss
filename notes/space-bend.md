# The Space power: the Bend (2026-12-07, builds 920 and 925)

The owner (2026-12-06): "Get rid of the portals for space and make it a bending ability where you shrink the distance
between two areas or you can increase it". On build 924, of the violet lens it was drawn with: "the space bend
abilities i dont like figure out another to portray it i want the distance to shrink up to whatever they eye is
looking at or to expand and other creatures and animals or me stuck in either is in a stretched or crunched world".

## What it does

Hold Space with an aim: a lane runs from where the player stood to the aimed spot. Its strength grows with the hold.

- **Fold** (the thumb still, or slid away): the lane is squeezed up to ten times. The aimed spot is drawn ten times
  as near, and a step along the lane carries ten. The hint reads "Fold · N times as near".
- **Stretch** (the thumb slid toward you): the lane is drawn out up to ten times, but the aimed spot is never pushed
  further than 1200 m off (a 300 m lane stretches four times at most). A step along it carries a tenth. The hint
  reads "Stretch · N times as far".

One bend stands at a time; a new one ends the last.

**Only while it is used (build 929).** The owner, on build 928: "I want the space to just bend temporarily when im
using the bending space almost like fast travel with so its only active while im using it not a second after it
disappears the second I come out the other end". So a bend holds while the pad is held. Let go, it lasts while the
player is in it (from 3 m behind where it was cast to its far end, within its half width; 40 s at most, a clock that
stopped time slows), and it is gone at once, without fading, the moment they come out of it: at the far end, out of
a side, or back behind where it was cast. Coming out at the far end ends it even while the pad is still held; the
hint then reads "Through", and no other bend is made until the pad is let go. (Until build 928 a bend stood 40 s
after the hold, wherever the player went, and faded over its last 4 s.)

## How it is drawn (build 925)

The world itself is drawn bent (`src/game/bendwarp.js`; the same sum in `bendWarp` in `src/gpu/wgsl/common.js`).
Along the lane, t metres from where it was cast, each point is drawn moved along the lane:

- from the player's spot to the aim, every metre is drawn as 1/k of a metre: folded, the land, the plants, the
  creatures and the player are squeezed along the lane; stretched, they are drawn out;
- beyond the aim the land gives the difference back over a run of the lane (at least as long as the lane, and one and
  a half times the difference): folded, the land just past the aim is spread out; stretched, it is squeezed;
- behind where it was cast, and past that run, nothing moves.

The knees at the cast, at the aim and at the run's end are rounded, so the land bends there and does not tear.
Across the lane the bend is whole out to 0.35 of its half width and eases to nothing at the half width. The half width
is 0.6 times the area or 0.35 times the lane's length, whichever is more, from 4 to 80 m.

The picture is bent round the player: the move the bend gives the player's own spot is taken off everything, so the
player and the eye stay where they are and the world is bent round them. Walking into a fold you see the land rush
past, ten times as much of it with every step, while you walk at your own pace in a squeezed world.

Everything drawn in the world goes through the bend: the land and water, the trees and plants, the flowers and grass,
the villagers, the animals and their houses, the player, the Sword's cuts and light, the water balls, the particles
and the dust devils. What each is shaded by (its textures, the simulation's fields, shadows, fog) is where it truly
is. The clouds and the sky are not bent.

While a bend stands the view's edges are widened for choosing what to draw (the land's pieces, the flowers, the folk)
by the most anything is moved, since what lies outside the view may be drawn into it.

The violet lens of builds 920 to 924 is gone.

## How things move through it

A move along the lane is scaled by one over the drawn length of a metre there, so a step that is drawn as a metre is a
metre in the picture: k metres of the land in the middle of a fold, fewer past the aim, where the land is spread out.
Only the part of a move along the lane changes, by no more than 8 m a frame. The player (walking, running, flying),
villagers, animals, birds, the hunters' shots, fireballs and water balls all take it.

## Aiming in a bent world

The eye keeps clear of the ground as it is drawn, and the aim falls on the ground as drawn and is then given where that
place truly is (`bendUnwarp`). While the bend itself is being cast its aim is where the eye looks in the world unbent,
or it would run away from the eye as the fold grows.

## Settings

`BEND` in `src/game/powers.js`: fold 10, stretch 10, far 1200 m · wide 0.6, lane 0.35, least 4, mostW 80 · step 8 m ·
life 40 s (the most once let go), back 3 m, grow 0.6 s · most 1.

`BENDW` in `src/game/bendwarp.js`: edge 0.65 (the share of the half width it eases over), knee 6 m, run 1.5, kneeF 0.25.

The frame carries the lane in slots 424..431 (a.x, a.z, u.x, u.z | length, k, half width, on).

## Tests

- `tools/tests/bendwarp.test.mjs`: the aim drawn near or far; nothing behind the cast or beside the lane; the land
  keeps its order along the lane and a metre is drawn as long as the drawing says, for folds and stretches long and
  short; a place drawn and found again.
- `tools/tests/powers.test.mjs`: strengths and hints, a step along and across, the 8 m bound, past the aim; let go it
  holds while the player is in it and is gone the moment they come out (far end, side, behind; the far end even
  while held); one at a time, the player running along a fold, reset, stopped time.
- `tools/tests/bend-world.js`: pictures of a fold from behind, from inside it and from beside it, and of a stretch.

The portal code is still in `powers.js` but nothing casts a portal any more.
