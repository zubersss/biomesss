# Smooth clouds, a storm that stands, and the Gather's physics (round 3, team A, 2026-12-09, on build 1016)

The owner, on build 1016: "the clouds are still patchy abd static like and glitches make them smoother and better
looking". In his recordings the clouds were fine held still and went to grain the moment he turned or flew: dark dots
over the sunlit faces, grain on the grey bellies, crumbly rims, small squares along the outlines, flat cut walls on
the heaps and a star-shaped hole with straight sides in a storm's deck.

Round 2's reviewers, on the Gather: its storm was "light grey, not dark slate" from 400 to 800 m, it was squeezed
into a ball before it ever stood as a storm, and the Gather lifted a flat-topped tan box of dust over its middle.

The causes are the investigator "gravity and clouds", round 3 (its pictures and logs in the round's scratch folder,
inv-a). Each change below says what it was until build 1016.

## 1. The clouds while the view moves (src/gpu/wgsl/clouds.js, CLOUD_RESOLVE)

The clouds are marched at a quarter of the screen with a dither that changes every frame, and a half-size history
averages the frames. Each frame the history takes a share k of the new march. Until build 1016 that share grew with
how far the pixel's cloud moved across the picture: 0.02 a half-size pixel, up to 0.4 more. The owner's turns move
the picture 20 or more half-size pixels a frame, so while he turned k was about a half: the picture WAS the raw
march, two frames' mean, which is the grain. The turn itself is reprojected exactly (last frame's view, read with a
Catmull-Rom spline) and the box of the nine samples round each pixel keeps a ghost from trailing, so the extra share
bought nothing.

- Now 0.004 a half-size pixel, 0.08 at most (`?cl_mov=`, `?cl_movmax=`): a 25 px turn takes 0.08 more than a pixel
  held still, about 0.14 in all once its history is full (1/17 + 0.08), a mean of some seven frames (0.18 and five
  frames, said here until the review: the 0.08 cap was missed).
- The box's room past its span (`pad`, 0.2 of the span) can grow while moving (`?cl_pad=`, `?cl_padmv=`); left at 0.2
  in the game.

## 2. The rim's two lights (clouds.js, bandStep)

A sample that lands in the thin fringe just outside a body's skin was lit by the cell's raw depths: darker toward the
sun, lighter on the shaded side than the skin behind it, and it used the ray up so the skin was never found. Which of
the two a ray got was its jitter's luck: dark dots over the sunlit faces, light specks over shaded ones, rims ending
in crumbs. Now the fringe is lit by the skin's own rule (the cell's own share taken off, its heaviness, the mean light
of its lumps), the nearer to being skin the more (`?cl_fringe=0` for the old light). About ten operations a fringe
sample, no texture read.

## 3. The outline sharpened on a moving picture (src/gpu/wgsl/common.js, cloudCrisp; src/gpu/engine.js)

cloudCrisp steepens the outline of settled cloud. It judged "settled" by the history's frame count, which a turn does
not reset, so it sharpened the raw march's dither along every moving rim into crumbs. The engine now works out how
far the view turned and moved this frame in half-size pixels (eased, so it does not flick on and off) into the frame
uniform's free lane `F.lod.w` (0 until build 1016), and cloudCrisp leaves a rim soft while the view moves 3 to 10 px
a frame. One uniform, no GPU cost.

## 4. Heaps cut like a cake, the star hole (src/gpu/wgsl/cloudbody.js, CLOUD_SEEDS)

A heap's shoulders stood near full height almost to its rim, where its cover faded: its top fell 55 m in the last
twentieth of a fair heap's radius (107 m on a tower), a flat grey wall. A deck kept 0.39 of its thickness at its rim
(1 - 0.3 d^4): a disc with an upright edge, and the gap between four or five such discs was a star with straight sides.
Now both come down to nothing at the rim, rounded as a pillow's edge, from 0.55 of the radius on a heap and 0.5 on a
deck (`?cl_rimh=`, `?cl_rimd=`), and a deck's cover fades from 0.6 of its radius (0.7 until build 1016, `?cl_rimw=`).
The seed map's pass only.

## 5. Heavy cloud's fringe lit as fair cloud (clouds.js, bandStep)

The fringe's thinning (0.6 at most, for the pale wisps of a fair heap's rim) was also applied to a heavy column's
fringe and to its heaviness. At 800 m the outline's softness covers half of every outline, so the Gather's storm was
a grey core in a white see-through haze, and every fringe sample in a heavy belly a light square. A heavy column's
fringe is now as heavy as its skin and lit by the skin's own rule all through (as section 2, but the whole fringe:
a first form that left its outer part at its raw depths put dark crumbs on a storm tower's sunlit face on the rig);
only the mist round an eye inside a cloud stays light.

That alone made the Gather's storm WHITER at 3 s (the rig, 800 m off: the column's mean 189 against 164 at build
1016, white puffs): a skin turned to the sun was lit in full down to its base, a heavy column's dark coming only
from above (its depth toward the sky floored by its lower part, heavyCol's second number). Its lower part, belly and
base, is now deep toward the sun as well: at least 3 at the base, half of it at half the column's height, nothing
from 0.6 of it up (`?cl_hsun=`, 0 until build 1016), so the crown and upper flanks keep the sun's colour; the same in
the far steps past the near box. One max a sample. At 3 s, 800 m: the column's mean 160 (164 before), its lower
belly 154,148,143 (158,153,150), a dark base, no white puffs (zoom-st012-at3.png: build 1016, the first form, now).
From 800 m in the desert the haze holds every cloud near 150 (round 2 measured a dark storm there at 158,161,168).
At 400 m (glook2.js dmin=330 dmax=480, 3 s of holding, zoom-n4-at3.png: build 1016 above, now below) the storm
is a dark slate mass where build 1016 had a dark band along its base: its belly beside the figure 98,95,94 (133,126,119
at build 1016). Where its dark meets the lit heap round it, its top, the march's squares show more than before (the
contrast is higher): see section 10.

## 6. The storm before the ball (src/gpu/cloudbodies.js, HEAD)

| | until build 1016 | now |
|---|---|---|
| idle (s before the brew starts) | 1.2 | 2.5 |
| brew (s to full dark) | 5 | 8 |
| squeeze (s of squeezing into the ball) | 3.5 | 4 |

With three to five clouds gathered the ball was made by about 8.5 s; now the storm stands dark for some 8 s and the
ball comes at about 12 s (the unit test: ball at 12.0 s, the wide ring at 13.2 s).

## 7. The Gather's box of dust (src/gpu/wgsl/sim.js, gatherBall and gatherDraw)

Every particle the Gather held was lifted to heights spread evenly up to one top (the core's hang), and its swirl
(half speed even in the still middle, some 20 m/s) flung what arrived out to the ring where the inward pull held it:
from the side a tan box with a flat top and straight walls. Now each particle has its own place in a ball over the
gather's middle (its distance out and its height from its own number; the ball 0.3 of the gather's radius across, at
most 1.2 times the hang, and as tall as the hang, clamp(R/2, 3, 16) m), pulled to it at twice the distance off (10
m/s at most; first tried at 0.9 and 6 m/s, which the swirl overpowered: the box stayed), and the swirl in the still
middle slowed to a tenth (was a half), the ball's own slow roll. A few operations a particle while a gather is held.

## 8. The Throw and the black hole (src/game/powers.js, src/gpu/wgsl/sim.js)

- The Throw: what is thrown at once carried 0.3 of the might at least (`THROW.least`, now 0.5); where it landed only a
  ring of 0.1 + 0.2 of the might over 1.3 times its area: 87 m off on the dunes, no mark. Now it lands as a blow: half
  a second of four times the weight over 0.7 of its area (a dint, what stands knocked down), and a ring of 0.25 +
  0.35 of the might over 1.6 times the area; the shake 0.45 + 0.55 (was 0.3 + 0.5).
- The black hole swallowed only within its event radius x 3 + 3 m at 5 a second; the sand and dust it pulled in piled
  up in a ring round the pit. Loose stuff (sand, dust in the air) is now swallowed within x 4 + 6 m at 9 a second
  (`swallowOf(q, loose)`); the water's reach is unchanged.

## 10. A smooth box for the history, tried, left off (clouds.js, CLOUD_RESOLVE, ?cl_vbox=1)

The squares along the growing storm's top at 400 m are the history's box (the investigator "speck", cause C): the
least and greatest of the nine march samples round a pixel, the same over two by two half-size pixels and jumping at
their edge, so a history held in it while the picture changes under it (a storm growing, a turn) comes out in squares
a march pixel across. Tried: a box from the mean and spread of the same samples under the light's own blur (smooth
from pixel to pixel), 1.5 spreads each way. The growing storm at 400 m: dots 3.5% to 3.0%, the squares along its top
gone by eye (zoom-n4abc-at3.png: build 1016, now, the smooth box). But under a fair heap held still (sm.js views=u,
the same framing each run): dots 0.4% to 0.7%, spread 1.71 to 2.09 (moving 0.7% / 2.09 to 0.6% / 2.20), the same with
2.5 spreads: the spread of a few samples is narrower than their range and holds the history tighter to the new
march. The owner's first complaint is grain on fair cloud, so it stays off (`?cl_vbox=1`, `?cl_vboxg=` to try it);
costs nothing while off, about twenty operations a half-size pixel on. Next: take the smooth box only where the
history lies outside the plain one (the clamp's own test), so a still heap keeps the plain box.

## Measures (BEFORE build 1016 on the rig's port 8122, AFTER this round on 8131 and 8133)

The clouds, the snow world, clouds=3, the investigator's view script (sm.js: the same views held still and while
the camera turns 0.05 rad and flies 3 m a frame, as the owner does). In the box over the heap's lower rim and belly
(300,0 to 1050,160 of 1204 x 540): "dots" is the share of cloud pixels more than 10 levels off a 9 x 9 blur of
themselves, "grain" the spread of that difference.

| view | BEFORE dots / grain | AFTER dots / grain |
|---|---|---|
| under a heap, looking up, turning | 1.0% / 2.39 | 0.5% / 1.90 |
| the same, held still | 0.2% / 1.56 | 0.2% / 1.44 |
| the investigator's best try (motion share only, then with the crisp gate) | 1.3% / 2.46, 0.9% / 2.30 | |

By eye (pictures in the round's scratch folder, impl-r3-a: cmp-*.png and zoom-*.png): the lit faces turning are as
smooth as held still; the rims softer, fewer crumbs; a heap's side seen from 200 m up rounds off instead of ending in
a straight grey wall. Left: small square steps along a dark rim against the sky while turning (fewer than before).
A wider box while moving (`cl_padmv=0.5`) made them worse (a row of blocks hanging from the rim): not taken.

The black hole, 10 s on the dunes (grav.js t=h; sand in m3 within 10, 25, 50 and 100 m of it):

| | open | 6 s | 10 s |
|---|---|---|---|
| BEFORE | 1119, 10719, 32140, 104436 | 330, 7082, 37822, 113382 | 267, 6059, 40157, 105774 |
| AFTER | 267, 7257, 28722, 101011 | 7, 1371, 27128, 102618 | 3, 1026, 25629, 89948 |

Before, the sand within 50 m grew by a quarter (piled in a ring round the pit); now it falls by a tenth, and within
100 m by 11%.

The Gather on sand and water (grav.js t=g): the flat-topped tan box over its middle at 3 and 7 s is a rounded mass
with no flat top and no straight walls (zoom-g2-held3.png, zoom-g2-held7.png: BEFORE left, AFTER right).

## 9. Ice, Fire and Wind on the ball of water (src/game/waterball.js, src/gpu/waterball.js, powers.js _waterBalls)

Until build 1016 the ball was let go the moment the Gather was, whatever power was chosen, and a ball in flight read
only the bends of space: nothing could act on it. Now, if another power is chosen while the ball is held (the pad
still down) and the Gather is then let go, the ball hangs where it is for 3 s (`WATER_BALL.keep`); holding the
Gather again takes it back; after the 3 s it is let go as before.
- Ice cast on it (its brush over the ball) freezes it: through in about a second at full charge (0.4 + 0.6 of the
  charge a second). Drawn white-blue and still (its wobble stops). Let go frozen, it does not turn back into clouds:
  it falls straight down as a block and lands as an Ice burst over 0.6 of the flood, as a tap of Ice lays one.
- Fire thaws it first (1.5 a second at full heat), then boils it away, 0.3 of it a second at full heat; what boils
  off rises as puffs of cloud (each 0.3 of a cloud), and a ball boiled away is gone, all of it clouds again.
- A driven Wind (not a whirl) carries a flying ball, half the wind's speed a second, and a hanging one a quarter.
- One more vec4 a ball in the balls' uniform (the ice share) and a mix in its fragment shader: no cost to speak of.
- tools/tests/waterball.test.mjs (new): the freeze, the fall, the boil, the wind.

## Heavy cloud seen still

sq.js, the desert, clouds=3: hv, a fair heap 600 to 1100 m off made heavy; st, a Storm power's storm 1500 m ahead.

- st (cmp-q023-st.png, build 1016 then the fringe alone then now): the pale streak and the rows of square blocks in
  the storm's dark belly at build 1016 are gone; now one even slate with a thin smooth band low down.
- hv (zoom-q023-hv.png): a dark line along the heavy heap's base where it was white; its tower's crown as grainy as
  before (dots 0.6% at build 1016, 0.8% now; the first form of the fringe change 0.7% with dark crumbs).

## Left for later

- The +3 ms at 300 m (the band's top over a 300 m flyer): see the end.
- Fields leave no mark on the ground and do not flatten plants (needs the ground's mark and the plants' stage, not
  this round's files).
- Small square steps along a dark rim against the sky while turning: fewer than at build 1016, not gone; and the
  squares where a growing storm's dark meets lit cloud (section 10: a fix tried, left off).
- The Gather's storm from 800 m in the desert is as grey as the haze lets any cloud be (about 150); darker would mean
  a lighter haze in front of heavy cloud, the sky's code.
- round2.md item 4 (the rain call's spire over open sky) and item 3 (natural shapes up close): not reached.

## The +3 ms at 300 m (not taken back this round)

The phone's Costs report on build 1016, hovering 300 m up: clouds 11.78 ms (8.73 at build 950), cloud over 36% of the
view (29%). Most of it follows the share of cloud: 8.73 ms x 36/29 is 10.8 ms, so some 2 of the 3 ms are the more and
taller clouds of round 1 (100 m bases, towers), which the owner asked for. The rest, by the investigator's reading of
the code (engine.js, `cloudBand[1]` = base + the tallest top within 3.8 km x LUMP_HIGH 1.22 + 60 m): the band's top
now stands above a 300 m flyer, so his rays looking out and up march the band's 8 steps to the near box's edge
where before they skipped it. The fix that would answer it: a 16 x 16 map of the tallest top in each tile of the
seed map (one tiny pass), read at the ray's foot and 1.5 and 3 km along it, ending a rising ray's band where it
clears them (+60 m). Not done: the rig cannot measure a phone's GPU time, and a ray ended too early cuts a tower's
top; it wants before and after pictures and one Costs run on the phone. This round's own additions cost next to
nothing (below).

## What this round costs on the phone

- The history's motion share, the box's pad: constants. The view's motion: one number a frame from the engine into a
  free lane of the frame's uniform; cloudCrisp one smoothstep a pixel.
- The fringe lit as its skin: about ten operations for a march sample in a body's fringe, no read; the heavy column's
  read moved, not added (still only near a storm).
- The heaps' rims: the seed map's pass only (96 x 96 texels when seeds change).
- A heavy column's belly dark toward the sun: one max a sample, near and far.
- The gather's ball: a loop over the 8 brushes a particle while a gather is held (as gatherDraw already does).
- The black hole: none. The ball under the powers: JS, two balls x 9 brushes a frame; one more vec4 in the balls'
  uniform and a mix a pixel of the ball.
