# Storms, rain clouds, the Gather's storm, far rain (build 950 round 1, "world")

The owner on build 950, the words this answers:

- "the storm clouds should be darker and have rain and actually lighting coming out of them same for the rain ones"
- "the clouds I gather should first make a storm cloud since im gathering them before becoming a waterball holding it
  is what makes it"
- "when I use rain on the whole map things really far away look horrible wet like the mountains and hills"
- "everywhere where the water touches the clouds should be much more denser and interactive though but only at the
  places I initiate with unless its something powerful like gravity then some clouds a little bit further away can
  also be pulled in not the whole map just a little bit"

This is the behaviour half: where the rain falls, where the bolts start, when the Gather's cloud is a storm and when
a ball, how far the Water and the Gather reach, and how far land looks wet. How dark the clouds are drawn (the
clouds' march, wgsl/clouds.js, wgsl/cloudbody.js) is another round's; what it needs from here is at the end.

## a. Storms and rain clouds rain out of their bases, and strike out of the cloud

Before: every bolt (a storm's, a storm cloud's, the thunderhead's) started 140 m over the ground where it struck
(PLAIN.top), whatever the cloud. With bases 56 m up under a storm, 84 m of each bolt was inside the cloud and a stub
showed under it; seen from 1.5 km its 0.35 m core was a fifth of a pixel wide and its glow under two pixels, so the
owner saw next to no lightning. A cloud the Water soaked swelled a quarter wider and went grey, and never rained or
struck. Storms flashed only when they struck.

Now (game/powers.js, game/cloudpush.js, wgsl/streaks.js, wgsl/painted.js):

| what | until build 950 | now | where |
| --- | --- | --- | --- |
| where a bolt out of a cloud starts | 140 m over the ground | 130 m over the clouds' base there (at least 140, at most 700 m over the ground) | CLOUD_BOLT, Powers.cloudTop, CloudPush._baseAt |
| a bolt far off | its metres whatever the distance | no thinner than 0.9 px (core) and 2.6 px (glow), half widths, dimmed by the square root of the widening | streaks.js |
| flashes inside a storm between strikes | none | one every 1 s (full strength) to 3 s (weakest), a random share more or less; no channel, no thunder, no harm; the clouds' march lights the cloud; the eye's light flickers 0.3 of a bolt's | SHEET, Powers._sheet |
| a soaked cloud (wet over 0.35) or a storm cloud (charge over 0.5) | no rain | rains out of its base: up to 3, in storm slots the storms leave free, as rain only (kind 1, strength 0.01), over 0.8 of its width (60 m at least, a heap widening it up to 400 m), call 0.3 to 0.9, 0.8 mm/s falling besides | RAIN_CLOUD, CloudPush |
| bolts from clouds | storm clouds only, every 2.5 to 6 s | storm clouds and clouds soaked over 0.75, every 2.5 to 6 s, out of the base; flashes inside every 0.8 to 2.5 s | STORM_CLOUD |
| the thunderhead's rain | from darkness 0.12, call 0.2 + 0.7 k, 1.2 k mm/s, slot 3 only, marked held | call 0.3 + 0.7 k, 2 k mm/s (half once squeezed), slot 3 or any free slot, not held (a held slot took the sky's storm tower from a real storm let go) | HEAD_SKY |
| the thunderhead's bolts | from darkness 0.3, every (5 - 3.6 k) x (0.5..1.5) s | from 0.45, every (4.5 - 3 k) x (0.6..1.4) s, x 0.6 while squeezed; flashes every 0.8 to 2.2 s between | HEAD_SKY |

The storms' own rhythm is kept: their strikes come as often as before (STORM, st.next).

Each storm also keeps how much of the Water's wide rain has fallen into it (`soak`, full after 6 s, an e-fold of
120 s after), and the greenest big one is Powers.stormGreen (x, z, radius, green 0..1) for the march to tint (the
owner: "that green hue when its a big storm thats been infused with the storm and rain"). Nothing draws it yet.

## b. The Gather: a storm first, the ball only from holding on

Before: the thunderhead's darkness was (clouds held - 2) / 6, and the hold squeezed it as soon as nothing new had come
for 1.2 s: a gather of one to three clouds was a ball within about 4 s and never dark enough to rain or strike.

Now (gpu/cloudbodies.js HEAD, headK): its darkness is the greater of what it holds (full at 3.5 clouds) and the
seconds it has been held (full at 2.5 s), and it is not squeezed for its first 5 s (`brew`): dark, raining, striking.
Holding on after that squeezes it over 3.5 s into the ball (at once from a dozen clouds after 5 s; whatever still
comes, after 11 s). Let go while it brews, it lives on as the storm cloud. It is a taller tower: 150 + 30 per cloud
m tall up to 420 m (80 + 12 up to 240 until 950), 80 + 18 x sqrt(clouds) m wide up to 180 (70 + 16, 150).

Unit test (cloud-bodies.test.mjs, "storm first"): a 300 m ring, 3 s into the hold the thunderhead is a full storm
cloud (k 1.00, 11.6 clouds), not squeezed for its first 5 s, a ball at 8.5 s; let go while it brews it stays a
storm, no ball. cloud-rain.test.mjs: it rains at once and strikes before 5 s, its bolts starting in it.

## c. Far land under whole-map rain

Before: after a minute of whole-map rain some 3 cm of water lay on 99.4 % of cells; painted.js counted 2.5 cm as all
water, so every far pixel mirrored the sky (white-grey), and on the far mountains' coarse steep faces the ledges'
pools drew stripes.

Now (painted.js): from a quarter of a metre a pixel to 2 m, it takes 4 cm to 30 cm of water to count as water (2 mm
to 2.5 cm until 950), the far deep colour likewise (4 to 25 cm; 2 mm to 4 cm), and a far face steeper than 0.35 (all
of it at 0.8) is never water. The darkening of wet ground (0.52) stays: far land reads dark and wet. Near ground
(under a quarter of a metre a pixel) is as it was; a far lake or river is deeper and looks as it did.

## d. The Water and the Gather's reach

The Water acts on the clouds only over its own circle and a margin (REACH, unchanged), but more there: it soaks them
in 1.5 s (3 until 950), swells them more (0.3, 0.45, 1.0 of width, height, weight; 0.25, 0.3, 0.55), and draws them
gently together toward where it falls (0.3 of their distance a second, at most 8 m/s): one denser, darker heap,
which then rains and strikes (a). Unit test: weight 2.00, drawn in from 145 m to 115 m.

The Gather (gravity) reaches a little past its ring: a quarter of the ring's radius and 40 m more, at most 200 m more
(a 100 m ring reaches 165 m, a 300 m ring 415 m, a 480 m ring 640 m), at under half its pull out there (GATHER_OUT).
It took nothing outside its ring until 950. Never the whole map; the black hole reaches as it did.

## Pictures

The desert, `&clouds=3` (the phone's lowest cloud level), build 950 above, this branch below, in
`notes/storms-rain-gather/`:

- `bolt-far-before-after.jpg`: a full storm (300 m, 60 s old) 1.8 km off, the bolt it throws, cropped and enlarged
  three times. 950: a faint hair under the base; now a clear white stroke out of the base (its top 169 m over the
  ground, the base 54 m: 115 m of it inside the cloud). How much shows under the base is the base's own height: with
  the layer's base raised (the shape round's CLOUD_BASE) the bolt follows it.
- `far-wet-before-after.jpg` and `far-wet-cliffs-before-proto-after.jpg`: the start view after 150 steps of the whole
  map's rain (3 cm on 99.4 % of cells, as on 950). 950: the middle distance a grey-white mirror of the sky, white
  stripes on the far cliffs' ledges; now dark wet sand and rock, no mirror, no stripes (as the investigator's
  prototype, the middle strip of the second picture).
- `gather-before-after.jpg`: the Gather held at a cloud 800 m off for 4 s of the clouds' time. 950: 5.8 clouds in
  1.7 s, darkness 0.63, its rain's call 0.64 (0.76 mm/s), one bolt from 140 m; now darkness 1.00 from the first
  second, call 1.00 (2 mm/s), 258 m tall, 383 by the end (113 and 172), three bolts from 195 to 235 m up (out of
  its base) and four flashes inside it; let go, it rains and strikes on. Neither is squeezed in that time (this rig
  draws the clouds a thirtieth of a second a frame; the ball's timing is the unit test's: 8.5 s). The thunderhead is
  drawn white in both: how dark a heavy cloud is drawn is the march's (see below).
- `water-before-after.jpg`: the Water cast at the sky (a wide pour, 1.2 km), 3 s after letting go: the sky the
  same grey in both (the Water's own rain), and now three soaked heaps raining on through slots 0 to 2 (400, 145 and
  80 m wide, call 0.47, 0.23 mm/s besides) where 950 had none. Soaked past 0.75 they strike too (the unit test: 5
  bolts and 13 flashes in 20 s after a 3 s pour); this one was soaked to 0.51 in the rig's second of cloud time.

The rig tests are in the round's scratch folder (r1/world: storm-bolt.js, sky-hold.js, and the investigator's
far-wet.js).

## What it costs on the phone

- GPU: the bolts' far floor is a few operations a corner on the two strips each bolt already draws (no new pass, no
  more corners); the far-wet test is three smoothsteps on water pixels only. A flash inside a cloud draws nothing of
  its own (it lights the cloud through the four bolts the march already reads). A rain cloud's slot is one of the four
  storm slots the sim's air and the march's rain shafts always loop over; it adds a shaft while it rains. But see
  `stormy` below: while any slot rains, the march's band is the whole volume (as for the thunderhead's rain on 950).
- CPU: cloudpush walks the bodies (48 at most) three times a frame, with no allocation (its arrays are made once);
  the Gather's wider reach takes a few more clouds as bodies (a 300 m ring 23 against 15 in the rig), and the seed
  map's pass loops over the bodies, so a little more of it while the Gather holds.

## For the clouds' drawing (not changed here)

- engine.js `stormy` puts the march's band to the whole volume when any storm slot has strength over 0, a rain-only
  slot too (kind 1, strength 0.01: the thunderhead's rain since 950, a rain cloud's now). The review keeps it so: a
  slot's call grows the air box's cloud from 350 to 1500 m up (wgsl/sim.js, the call), which a shorter band would cut
  off (see the review's fixes below).
- cloudseeds.setStorms: skip slots of strength 0.02 and under (it stacks by strength, so 0.01 does next to nothing).
- Powers.stormGreen for the green under a big soaked storm; the rain clouds' darkness is the bodies' own weight
  (d[f+4], up to 2) as before. In the rig (clouds=3) the thunderhead, weight 2, is drawn white, on 950 as now: the
  march's heavy slate does not reach it.
- plants.js shoved plants round every bolt within 24 m, a flash inside a cloud too: it skips those (boltx top 0) now,
  as painted.js does (the review's fix, below).
- Flashes inside a cloud make no thunder (Powers.thunder feeds the folk as strikes); a far rumble could be played for
  them in main.js.

## The review's fixes (commit "Review fixes: ...")

- A flash inside a cloud before the clouds are out (cloudpush hands the powers a null base then) stood on the ground
  and lit the whole column: null > -1e6 holds in JS, so null passed for a number in Powers.cloudTop and _sheet. Both
  take null as "not known" now; cloud-rain.test.mjs checks it and calls the powers' own cloudTop.
- A storm's flash, for a player near the rim of a storm, could land outside it (a disc round the player, up to twice
  the storm's radius from its middle); it is kept within 0.9 of the storm's radius.
- streaks.js told a core from a glow by 1 m, so the giant's core (0.35 x 3.5 = 1.2 m) took the glow's 2.6-pixel floor
  far off; 2 m now (a glow is 3.2 m at least).
- plants.js: flashes inside a cloud no longer shove plants (see above).
- Left as it is, and why: engine.js `stormy` still puts the march's band to the whole volume while a rain cloud
  rains (some 60 to 80 s after the Water soaks one). A rain slot's call loads the air box with cloud as a storm's does,
  and that cloud can stand high: a band cut short would clip it. The march's steps grow with the band's length only
  for rays that cross more of it (at most N, as under any storm), so the cost is a storm's for that minute.


## What the review saw in the rig (desert, clouds=3, build 958 against 950)

- The Gather held at a cloud 800 m off, the clouds' time kept to the powers' (each rig frame steps the bodies a
  further fifteenth of a second): 3 s in, 950's thunderhead is at darkness 0.35, 118 m tall, no bolt yet; now 1.00,
  249 m, raining (call 1.00, 2 mm/s) and one bolt out of it from 192 m (its base 62 m over the land). 11 s in, 950's
  was squeezed away; now it is still a storm (squeezed 0.44, two bolts and three flashes) and, let go, swells back and
  strikes on (195 m). A heap from just past the ring is on its way in by then.
- The rain call's own cloud: wgsl/sim.js grows the call's cloud from 350 m up to 1500 m, whatever stands under it. Over
  a storm that is the storm's tower; over the thunderhead in its first seconds (a small white heap as the march draws
  it) it floats as a separate white column, joined to the heap only once the heap has grown (by 11 s). The march's
  (and sim.js's) to change: start the call's cloud at the slot's cloud top, or at the layer's base, not at 350 m.
- The Water poured at one cloud (some 270 m wide) for 3 s: on 950 as now, its own rain's call leaves the sky over and
  round it grey for a good while after. Now the soaked heaps rain on out of their bases besides (slots 0 and 1, 400 and
  87 m wide, call 0.9, 0.8 mm/s, a bolt from 213 m and three flashes in the 15 s after letting go); on 950 none did.
