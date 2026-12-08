# Natural cloud shapes, high bases, and dark storms (2026-12-08, build 951)

The owner, on build 950 (his whole message is in the round's brief; these are the parts this note answers):

- "some of the clouds are way too low make them be above 80 meters unless I pull the clouds down"
- "when I raise a cloud with heat it should still form a natural cloud shape not a direct line going up"
- "same for rain when I fill the clouds with rain and fly high above it the whole sky is a square of cloud make it
  natural cloud shapes"; "where the water touches the clouds should be much more denser"
- "the storm clouds should be darker ... same for the rain ones"; "make the storm clouds darker like actually storm
  clouds and give them that hues from the sun or that green hue when its a big storm thats been infused with the
  storm and rain"
- "when im flying around them they also dont look like normal natural cloud shapes"

His pictures: shot1 (a straight column of cloud rising out of the clouds over a fire; low, speckled clouds over the
dunes), shot2 (walls of cloud with straight sides standing on the ground round him), shot3 (after rain over the whole
map, from high up: one flat grey slab with a straight square edge).

The clouds keeping their shape as he flies round them, and thin cloud no longer holed, are in clouds-steady.md (the
same build). Rain falling, bolts out of the clouds, the Gather and the far wet ground are in the other notes of this
round.

## 1. Clouds too low: walls on the ground

**Why.** The layer's base stood 70 m over the land's MEAN some 700 m across (CLOUD_BASE, cloudground.js), each cloud's
own base 60 to 80 m over that, a storm's 10 m lower. The desert's dunes, rims and mesas stand 20 to 60 m over that
mean, so a cloud over a crest stood 12 to 60 m over it; flying low, its side is a wall from the ground up (shot2).
Nothing kept a cloud off the ground right under it.

Measured on the rig (desert, clouds=3, the near box, 4096 columns of 48 m; the lowest cloud in each column over the
ground under it), build 950:

| | build 950 | build 951 |
|---|---|---|
| cloudy columns | 1117 | 1057 |
| lowest cloud under 80 m over its own ground | 530 (47 %) | 0 |
| under 60 m | 189 | 0 |
| under 40 m | 98 | 0 |
| the lowest of all | 12 m | 86 m |
| the cloud ahead of the start (B): its base over its land | 58 m | 103 m |
| the mean top of the cloudy columns over their ground | 132 m | 178 m |

**What changed.**
- CLOUD_BASE 100 (70 until build 950): each cloud's own base 90 to 110 m over its land, a storm's 5 m lower.
- The land a cloud's base follows counts the crests: each 700 m block's height is half way from its mean to its
  highest ground, not the mean (cloudground.js).
- The volume keeps no cloud under FLOOR = 80 m over the ground right under it (CLOUD_BODY), counted at each cell's
  bottom (counted at its middle, the first try still showed cloud down to 63 m: the layers there are 30 to 35 m apart
  and the march reads between them). A power that pulls clouds down (heavier gravity, and the clouds a power is
  moving: the hot circles round them) lowers that floor by up to FLOOR_PULLED = 60 m, to 20 m: "unless I pull the
  clouds down".
- Cloud under the floor, or carried under its heap's base (down a lee slope, by a power's wind), clears in about 4 s
  (it faded over 40 to 70 s: a curtain reaching down to the ground).

Pictures: clouds-natural/base-side.jpg (the cloud ahead of the start, from the side: its base 58 m over its land on
build 950, 103 m now), clouds-natural/base-fly60.jpg (flying 60 m up: the heaps stand clear of the ridges).

## 2. Heat raised a straight column

**Why.** Three things, all straight up:
1. Heat under a cloud lifted its base 110 m and stretched it as a whirl's rope is stretched: 1.84 times as tall and
   0.825 times as narrow (cloudbodies.js, F_HEAT through `tall`). A heap 300 m tall stood as a smooth spire 550 m tall.
2. The fire's updraft in the volume (CLOUD_BODY, `rise`) lifted cloud with nothing to stop it at the heap's top, up to
   26 m/s while the sand stayed hot: a tube as wide as the fire. Under hurried time one round could carry cloud several
   layers.
3. Steam over boiling water (the box) rose 1.1 to 1.7 km in 64 m cells: a pole a cell or two wide (the body took
   all of the box's cloud above the base, see 3 below).

**What changed.**
- BOIL (cloudbodies.js): heat keeps the heap's flat base (20 m lift at most) and swells it up AND out: at full heat
  1.2 times as wide and 1.8 times as tall, never over 560 m unless it was already; it grows over 3 s and settles back
  over 20 s once the fire is gone. Its own easing, apart from the whirl's rope.
- A heap taller than it is wide (h / r over 1.2) is drawn as a tower: fuller sides, higher shoulders drawn in round its
  crown, so its top is a cauliflower of turrets, not a smooth dome (the seed map, CLOUD_BODY).
- The updraft lifts cloud only inside its heap, up to its top; a turret carried over the top clears in about 6 s; no
  cell takes cloud from more than two layers over or under it in one round; the steam stops a little over the heap
  standing there.

Measured. The cloud bodies alone (node, the unit test's sky, full heat over a circle of 60 m radius under the cloud
nearest the test's spot, held 10 s, then gone):

| | build 950 | build 951 |
|---|---|---|
| its base lifted after 1 s, 4 s, 10 s | 90, 110, 110 m | 16, 20, 20 m |
| its height (199 m at the start) after 4 s, 10 s | 366, 366 m | 313, 347 m |
| its radius (152 m at the start) after 4 s | 126 m (narrower: a spire) | 177 m (wider: a heap) |
| 5 s after the fire is gone | base still 40 m up, back to 199 m tall | base 7 m up, 314 m tall, settling |

On the rig (the oasis, a 50 m fire held 3 s under the cloudiest column near it) nothing showed: under the heat the
rig's software GPU takes some 3 s a simulation step, so in 3 s of heat the cloud never became a body, and a longer
hold does not finish in the 15 minutes a rig run has. The heat's tower is shown by the unit test and the numbers
above only; it wants a look on the phone.

## 3. Rain over the whole map: one square slab

**Why.** The Water's rain from the sky (a brush of kind 7) did three things to the clouds:
1. The seeds took its slot in the storm list as a storm: every seed under it was drawn toward its middle, stacked and
   made heavy: one flat ceiling some 820 m deep over the whole map.
2. The engine stamped a mark 1.6 times as wide as the rain (7.5 km for the whole map's) that filled every cell of the
   near box from the base to 840 m for five minutes. The far sky, drawn from the seeds, had none of it: one grey slab
   ending in a straight square edge 2.6 to 3 km out, the near box's edge (shot3).
3. Worst of all, the cloud body took ALL of the air box's cloud above the clouds' base. Its comment, since the body
   was first written, says the opposite (all of it under the base, above it only what it holds beyond the weather's
   own); the two branches of the code were the wrong way round. Rain over the whole map loads the box's air (6 km
   square) with cloud up to 1.4 km: on the rig, with the rain held 4 s, every one of the window's 4096 columns was
   cloudy from about 220 m up to the volume's top at 1.4 km. That is shot3's slab, and its square edge is the box's.

**What changed.**
- The body takes the box's cloud above the base only beyond the weather's own cloud there, and no higher than a
  little over the heap standing there (CLOUD_BODY): the rain makes the clouds it touches denser; it no longer stands
  in the empty sky. Under the base, as before.
- The rain from the sky stamps no mark in the volume (engine.js); the Water's ball and squeeze still do.
- Its slot soaks the seeds under its own circle instead (SOAK in cloudseeds.js): a few more cells cloud over (0.12 of
  the cells besides the weather's own), each heap up to 25 % wider (no wider than 0.8 of a cell) and up to 2.2 times as
  tall (no taller than 480 m), 60 % heavier (dark grey: "much more denser"), its base 5 m lower. Full inside the rain's
  circle, none 250 m past it. The near box and the far sky are both drawn from the seeds, so they match: heaps and
  towers with gaps between them, no edge. A soaked heap stays soaked for minutes after the rain stops (a third left
  after 4 minutes).
- Heavy cloud fills in within 5 s (was 18 s), so the water is seen taking hold where it is poured.

Measured. The seeds alone (node, the desert's weather, rain over the whole map at 0.8): 6989 of 9216 cells with a
cloud, mean radius 113 m, height 137 m, weight 0.90, none heavy, before; 7898 cells, 133 m, 267 m, 1.34, 6880 heavy,
soaked (a storm stacks every seed to the volume's height instead). In the volume (rig, desert, clouds=3, the rain
held 2 s and 1 s after; the rig's software GPU takes some 3 s a step under the rain, so no longer): with the box still
taken whole (this round's code before that fix, the rain held 4 s) every one of the 4096 columns cloudy from about
220 m to 1.4 km; now 1048 cloudy columns, the highest top 313 m over its ground, as before the rain, the soaked heaps
still growing in. (The heaps take 5 to 18 s to grow into their soaked shapes; the rig cannot hold the rain that long, so
the soaked heaps' full height and darkness want a look on the phone.)

Pictures: clouds-natural/rain-high.jpg (the owner's shot3 from build 950 beside the rig's view from high up with the
rain over the whole map: heaps with gaps between them and no edge, though only 2 s into the rain).

## 4. Storm and rain clouds: dark, with the sun's hues, green deep in a big one

**Why.** Heavy cloud (water over 1.05: a storm's, a soaked heap, the Gather's thunderhead) was lit as one flat slate
(0.36, 0.38, 0.44 times its light) through and through, its sunny top the same as its belly, so a storm read as a
grey lump with no sun on it. The storm's thundercloud (CB) held over 1.05 only in its lowest few hundred metres
(1.38 at its foot, 0.98 by 0.45 of its height), so the 5 km tower stood as fair cream cloud.

**What changed** (clouds.js shadeR, bandStep, farStep; cloudbody.js cbWater):
- Heavy cloud counts as heavy only under some depth of cloud from above: its top skin, seen from above or afar, is lit
  as fair cloud is, with the sun's colour on it, over a dark body.
- Toward the sun it counts only a little deeper than its own depth (2, was 4): at 4 even its sunlit flank took a
  twentieth of the sun and stood charcoal on the sun's side too; now that flank takes the sun's own colour.
- Its depths, its belly and the sky's and land's light on it are blue-grey slate (0.34, 0.37, 0.43) and lose their
  colour (a first try at 0.26 kept the land's light warm: in the desert a muddy brown, near black 3 km off, smoke
  more than cloud); the sun's own light where it reaches the skin keeps the sun's colour (a golden or pink sun gilds
  a storm's top); its belly a third darker still.
- The thundercloud is heavy through its lower 60 % (1.95 at its foot, 1.12 by 0.62 of its height), fair in its top and
  anvil.
- Green deep in a big storm the rain has fed: a storm of 150 m radius or more with the Water's rain falling on it greens
  over half a minute and loses it over two minutes after (engine.js _skyPowers, fx.green; R.look). Only in its heavy
  belly and lower body, full up to 300 m over the clouds' base and gone by 1.3 km, less where the sun reaches its
  skin, over its circle and the thundercloud's flanks round it (full to 1.6 km past its circle): at most 0.9 of a grey
  teal-green (0.70, 0.96, 0.88) on the slate. Three tries before it, on the rig from 3 km off: the first faded the
  green out from the storm's own circle, which lies inside the tower's skin, 1.4 km round at its foot, so from outside
  it showed nowhere; the second, up to 1.5 km, at (0.72, 1.0, 0.80), on its sunlit side too, turned the whole tower
  olive; the third, gone by 1 km and only where the sun did not reach, left a trace no eye would see.

Pictures: clouds-natural/storm-high.jpg (a storm of 500 m radius with the Water's rain poured over it, seen from
3 km off and 400 m up, the same run on both builds: build 950's cream tower; build 951's dark grey one, its sunlit
flank lighter, a faint grey-green in its lower body; not yet seen from nearer or under it),
clouds-natural/storm-green-tries.jpg (the green's first two tries, see above: none showing, then the whole tower
olive).

## What it costs on the phone

- GPU: the floor and the under/over clearing in the cloud body are a few smoothsteps and two exps per cell on the
  round-robin it already does (no new texture reads). The storm look adds a few colour mixes and one exp per lit
  sample in shadeR, one smoothstep per step in bandStep and farStep, and a branch on a uniform (no work at all with no
  green storm). No new passes, no new texture reads, no extra march steps.
- CPU: the soak is one exp and a few multiplies per seed on the 128 seeds a step already worked out; the green is a
  4 by 4 loop over the storm slots per frame; no allocations per frame.
- The cloud uniform grew from 104 to 108 floats (R.look).

## Numbers kept

| | until build 950 | build 951 |
|---|---|---|
| CLOUD_BASE (m over the land) | 70 | 100 |
| a storm's base lowered by | 10 m | 5 m |
| least cloud over the ground under it | none | 80 m (20 m when pulled) |
| cloud under the floor or its base clears in | 40 to 70 s | about 4 s |
| heat: base lifted, height, width | 110 m, 1.84x, 0.825x | 20 m, 1.8x, 1.2x (0.7 of full heat: BOIL.most) |
| heat's updraft past the heap's top | unbounded | none past top + 60 m |
| rain from the sky: volume mark | 1.6 x its radius, base to 840 m, 5 min | none |
| rain on the seeds | a storm: stacked to one ceiling | soaked: 1.35x wide, 2.2x tall, 1.6x heavy |
| heavy cloud fills in | 18 s | 5 s |
| heavy light | flat slate 0.36, 0.38, 0.44 | slate 0.34, 0.37, 0.43 in its depths, uncoloured, sunlit top |
| air box's cloud above the base | all of it | beyond the weather's own, up to a heap's top + 120 m |
| a big storm fed by the rain | no green | teal-grey, 0.9 of (0.70, 0.96, 0.88), lowest 1.3 km, 30 s in, 120 s out |
| thundercloud water | 1.38 to 0.98 by 0.45 | 1.95 to 1.12 by 0.62 |
| heavy cloud counted deeper toward the sun | 4 (the thundercloud 2.5) | 2 (1.5) |
