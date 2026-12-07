# The Space power: the Bend (2026-12-07, build 920)

The owner (2026-12-06): "Get rid of the portals for space and make it a bending ability where you shrink the distance
between two areas or you can increase it".

## What it does

Hold Space with an aim: a lane runs from where the player stood to the aimed spot. Its strength grows with the hold.

- **Fold** (the thumb still, or slid away): distance along the lane is shrunk up to ten times. A step of one metre
  along it carries ten. The hint reads "Fold · N times as near".
- **Stretch** (the thumb slid toward you): distance along the lane is grown up to ten times, so a step carries a tenth.
  The hint reads "Stretch · N times as far".

Only the part of a move that runs along the lane is scaled, and by no more than 8 m a step, so nothing jumps through
the ground. A move across the lane is untouched. The lane's half width follows the cast's size, 4 to 30 m, and its edge
and ends ease in, so walking into a fold speeds you up smoothly.

A bend lasts 40 s after the hold ends and fades over the last 4 s; at most two stand at once (a third replaces the
oldest). Stopped time slows a bend's clock like everything else. Everything that moves over the ground takes it: the
player (walking, running, flying), villagers, animals, birds, the hunters' shots, fireballs and water balls.

## Settings (`BEND` in `src/game/powers.js`)

fold 10, stretch 10 (the most each way) · wide 0.6 (half width per unit of the cast's size), least 4, mostW 30 ·
edge 0.3 (the share of the half width over which it eases in), ends 6 m · step 8 m · life 40 s, tail 4 s, grow 0.6 s ·
most 2.

## How it looks

The last pass (`wgsl/post.js`, filled by `Engine._bendLens`) draws a lens round the far end of the strongest bend: the
picture inside is drawn larger for a fold (1 + 0.32 ln k: 1.74 at ten times), smaller for a stretch, easing to nothing
at its rim, where a ring of violet light runs round (one way for a fold, the other for a stretch). The first try
was a streak along the whole lane; its ends were projected from the ground at the player's feet, and from behind the
player that streak ran off the bottom of the screen and up into the sky, so it was replaced.

## Tests

`tools/tests/powers.test.mjs`: the fold and stretch strengths and hints, a step along and across, the 8 m bound, life
and fade, two at most, the player running along a fold (over 20 m in a second), reset, stopped time.
`tools/tests/bend-look.js`: pictures of a fold and a stretch 60 m ahead.

The portal code is still in `powers.js` but nothing casts a portal any more; it can go once the bend has settled.
