# Clouds: small, separate, dense, 60 to 80 m up, slow (2026-12-06)

The owner on build 885 (a phone screenshot of the desert, flying low, the whole sky one beige-grey sheet): "The clouds
are too large and massive now just make them fly 80 meters to 60 meters off the ground make them slow down and make
them denser with a lot more particle physics like 10x I want them to interact with the wind if pushed against or
pulled with I want gravity to gather them and turn them into a dark thunder cloud and all the other powers to interact
with them in some way".

Three steps, each its own commit. This file is the record of all three; NOTES.md has the dated section.

## Step A: the look

Pictures (all at `&clouds=3`, the phone's lowest cloud level), in `notes/clouds-small/`:
- `desert-f60-before-after.jpg`: the owner's screenshot reproduced on build 885 (flying 60 m over where the desert
  opens: inside the lid, all white) and the same view now.
- `desert-play-before-after.jpg`: the play camera on the ground there.
- `desert-f150-before-after.jpg`: flying 150 m up, level camera.
- `desert-under-turning.jpg`: from directly under a cloud, and flying at 60 m with the camera turning.
- `desert-views.jpg`, `prairie-views.jpg`, `snow-views.jpg`: the play camera on the ground and flying at 30, 60 and
  100 m in each place (the snow's four were taken a minute before the last change of the count, which changes the
  snow's count by under a twentieth).

Why build 885 was a lid (the coordinator's reckoning, checked with the pictures): the play camera looks 0.22 rad
down and shows only the lowest 18 degrees of the sky (a level camera 30), so the clouds seen are those 200 m to 3 km
away, from the side. Bodies kilometres wide and hundreds of metres tall on two levels, bases 25 to 50 m up, covered
every such sight line whatever the lanes did, and from under a body its base reached from edge to edge.

What changed, and where:

| what | build 885 | now | where |
|---|---|---|---|
| seeds over the world's wrap | 32 x 32, cells of 672 m | 96 x 96, cells of 224 m | `gpu/cloudseeds.js` SEED_GRID, SEED_CELL |
| a cloud's radius on the map | 230 to about 1000 m | two sorts mixed: puffs 80 to 100 m (45 % of them), heaps 110 to 170 m; the solid body is the middle two thirds (110 to 240 m across) | `puffs`, `small`, `big` |
| its thickness | up to 360 m, towers 380 to 680 m, and a second level of decks 80 to 140 m higher | 60 to 130 m, one level, no decks, no towers in fair weather | `low`, `deckShare`, `highShare` |
| cells that hold a cloud | 0.8 + 0.2 x cover in the streets, 0.12 of that in the lanes | 0.65 + 0.1 x cover, at most 0.75: about seven in ten in every place (0.45 + 0.4 x cover gave the prairie nine in ten: 48 % of its sky covered, the clouds joined into masses) | `least`, `fill`, `heapMax` |
| where in its cell | the middle 56 % each way | anywhere but the outer seventh (loose clumps of two to four, gaps elsewhere) | `one()` |
| the layer's base over the land | 40 m (each cloud 25 to 50), the desert's 10 m higher, the snow's 8 m lower | 70 m in every place (each cloud's own 60 to 80 over its own land) | `wgsl/cloudbody.js` CLOUD_BASE, `engine._cloudBody` |
| extinction per metre | 0.10 | 0.16 (solid a few metres inside the skin) | CLOUD_EXT |
| the lumps' reach | 260 m | 80 m (260 m joined clouds this small into banks) | LUMP_WARP |
| the body's base and top | fade over 34 m and 50 m | over 20 m and 30 m (firm) | CLOUD_BODY's target |
| the veil outside a body's skin | density from a fill of 0.12 | from 0.22 (a firmer outline) | `wgsl/clouds.js` bandStep |
| light from above inside a body | exp(-0.35 depth) | exp(-1.2 depth): a cloud 100 m thick has a grey base | `wgsl/clouds.js` shadeR `up` |
| drift | wind x 1.6 + 1.5 m/s | three tenths of that | `gpu/engine.js` CLOUD_DRIFT |

The seed map's column formula is unchanged (the air aim's mirror in `game/airaim.js` reads the grid's size from
`cloudseeds.js`, as the seed map's shader now does). The work per step of the simulation is the same: 128 seeds
worked out afresh a step (ROUND), so a round of all 9216 takes 72 steps, was 8; the seed map still looks at 9 cells
a texel. `all()` (at the start, at Reset) takes 7 to 40 ms for 9216 seeds, was about a ninth of that.

Left of the old sky and inert now: the streets and lanes (`breakAt`, `street`, `laneOver`, `laneLow`; `edgeAt` still
answers), the decks (`deckShare` under 0), the upper level (`highShare` 0). The place's own figures in `main.js`
(cover, type, follow, clock0) are as they were; its `base` is no longer read.

Figures (one run each on the shared rig at `&clouds=3`, `tools/tests/cloud-sweep.js`; "covered" is the share of the
columns of the near sky that hold cloud, "sun" the mean share of the sun's light on the ground there):

| | build 885 | now |
|---|---|---|
| desert: covered, sun | 48.4 %, 0.46 | 33.1 %, 0.44 |
| prairie: covered, sun | (not taken) | 41.3 %, 0.40 |
| snow: covered, sun | (not taken) | 20.7 %, 0.69 (no cloud stands over its mountains) |
| drift in the desert's wind of 6.7 m/s | 12.2 m/s | 3.7 m/s |
| drift in the prairie's wind of 6.0 m/s, the snow's of 5.0 m/s | 11.1, 9.4 m/s | 3.3, 2.8 m/s |
| desert, play camera: march / seed map / body / history, ms on the software GPU | 45.5 / 6.0 / 80.7 / 26.6 | 48.0 / 5.3 / 84.1 / 32.6 |
| desert, flying at 60 m | 68.6 / 8.2 / 118.7 / 40.2 | 34.5 / 3.1 / 44.0 / 14.9 |
| desert, flying at 150 m | 118.6 / 9.9 / 134.7 / 43.8 | 39.2 / 3.0 / 42.9 / 16.3 |

(The cost figures are one run each with other builders' runs on the same four processors, so they are no finer
than a third either way; the stages are the same code with the same steps a ray, and nothing was added to a frame.
Inside build 885's lid a flyer's rays marched cloud all the way, which is why its flying figures are the dearer.)
Checks at this commit: every unit test passes (the air aim's mirror among them); the bare device (WebGPU's
guaranteed minimums) reports 0 errors. Not run for this commit by its builder: `tools/tests/storm.js`, the
benchmark's three rehearsals (the coordinator runs them on the merged build).

What it is not: a cloud is still a soft thing at arm's length (the volume's cells are 48 m, the seed map's texels
84 m: a body under 200 m across has few of them; a puff under 150 m across would be a faint blot, so there are
none). Toward the horizon the clouds stand behind one another and read as a band with a lumpy top: with bases at
70 m that is what a field of them looks like from the ground. A flyer at 60 to 80 m is at the bases' height and
sees them edge on; one that flies right under a base sees a wide soft belly. And each cloud stands 60 to 80 m over
ITS OWN land: from a high standpoint (the plateau the desert opens on, some tens of metres over the oasis) the
clouds over the low ground ahead are at eye level and stand behind one another as a bank, with blue above; from the
prairie's flat ground they are overhead and apart.

## Steps B and C (waiting: the owner put the powers first, 2026-12-06 17:50)

Designed and partly written, not in the game. What a later builder starts from is kept in
`notes/clouds-small/steps-b-c/` (nothing there is read by the build or by the tests' loop):
`cloudbodies.js` (the bodies and the thunderhead, for `src/gpu/`) with `cloud-bodies.test.mjs` (passes: run it with
`CLOUD_ROOT=<a tree the two scripts were run on>/`), `cloudpush.js` (reads the powers' brushes into the bodies'
forces, for `src/game/`), `cloudwisps.js` (the wisps' motion; their pipeline is not written), `cloud-push.js` (the
browser test that casts each form at the clouds; never run), `apply_seeds.py` and `apply_rest.py` (put the bodies
into `cloudseeds.js`, the seed map's and the body's shaders, `sim.js`, `engine.js`, `airaim.js` and `main.js`: run
each with the repository's root; they fit the tree as of this commit), and `reactions-mechanism-build885.patch`
(an earlier mechanism for step C's reactions, against build 885: for its ideas, it no longer applies).

- **B, the clouds as bodies.** A seed a power takes hold of leaves the grid (its cell stands empty) and becomes one
  of up to 48 free bodies kept after the grid's seeds in the same buffer. The seed map's shader looks at them in one
  more loop whose count is a uniform (the free float `cp[39]`: no turn of the loop while there are none, so an idle
  frame costs what it does now), and the body volume follows its target within 0.6 s while any body moves (the same
  float's half) where it otherwise takes 18 s to grow and a minute to fade: that is what lets a cloud be seen to
  move. The bodies are stepped on the CPU from a short list of forces read off the powers' brushes (kind, mode,
  strength, place: a stream of wind, a whirl, the Gather, the hole, a Slam's burst, a Crush, a Lift): pushed and
  pulled, wound into a ring by a whirl and down a tornado's rope, drawn in from a kilometre by a Gather at the full,
  swallowed by the hole. Let go, a body coasts two seconds, comes to rest, stands 75 s, thins and its seed returns.
  The Gather's bodies merge at the point into ONE thunderhead (wider, taller and heavier with every cloud taken:
  radius 110 + 58 sqrt(n) to 430 m, height 90 + 24 n to 800 m), which lives 30 to 110 s after the hold; its rain
  goes through the powers' wide-weather slot and its bolts are the powers' own strikes.
- **B, cloud stuff as particles** (the owner's "a lot more particle physics like 10x" means the game's visible
  particles). The game's particle stage cannot carry a cloud kind cheaply: its particles are born within some 64 m
  of the eye from what the ground's fields hold there and are centimetres across; cloud stuff is born at clouds 70 m
  up and a kilometre off and is ten metres across. So: wisps of their own, stepped on the CPU with the bodies' forces
  (up to 1400, 1000, 700, 450 by the cloud level), drawn as soft cards by one small pipeline after the game's
  particles; none while no cloud is being moved.
- **C, one clear thing for every other power**, on the brushes and pulses, most used first: fire burns a cloud away
  from the hit outward with a glowing rim; water swells one dark until it rains; ice makes a snow cloud; lightning
  jumps between near clouds; mist breeds new small clouds; bloom opens them for sun and a rainbow shower; time
  stops, slows, speeds and rewinds their motion; space sends one through a portal; the Sword cuts one in two halves
  that drift apart.

## Step A2: the Gather no longer pulls the clouds all over the sky

The owner (2026-12-06 17:50): "the clouds get pulled all over the sky by the gravity one rn fix that".

Reproduced on step A's build before anything was changed (`tools/tests/cloud-gather.js`: the Gather held on the
prairie's ground 120 m ahead through the real powers; `gather-before-0s-6s.jpg`): within a second of holding, cloud
rises as towers over the whole near sky. It was not a wind. It was the engine's MARK for a gather
(`engine._cloudEdits`): "a gather lifts the air too" stamped cloud GATHERED over 350 + 9 r metres round the point
(710 m for the Gather's area of 40 m, 800 m at the most) at up to a fifth a second, and a full mark is cloud from the
base to 840 m over it, standing for five minutes (the marks fade over 300 s). Under the big masses of build 885 that
was one more mass; under small clouds it is a wall of towers 1.5 km wide over the player. The black hole did the
like the other way: the body wound every cloud within 2400 m round it at up to 26 m/s (cells carried that fast
smear) and its mark emptied the sky within 1600 m for five minutes.

What it does now (no new mechanism: the same marks, a few stamps and a little state in the engine):

| | before | now | where |
|---|---|---|---|
| the Gather's reach on the clouds | 350 + 9 r: 440 to 800 m, all of it filled with cloud | 260 m + 3.5 x the power's own reach on the ground (its area x 1.3, x 2.6 at full might), 300 to 800 m; cloud beyond it is not touched | `engine.js` GATHER_REACH |
| the cloud within the reach | grows, to 840 m tall | goes from where it stands (a burn mark, 0.15 to 0.45 a second by the pull) | `_cloudEdits` |
| over the point | the same as everywhere | ONE clump: a gather mark at most 320 m wide that settles at half a full mark (a heap some 350 m across and 500 m tall, grey under) | GATHER_CLUMP, GATHER_FULL |
| the point moves | a trail of cloud | the clump follows it (the burn round it takes what it leaves); a place left by more than 0.6 of the reach heals at once | `_gatherHeal` |
| let go | stands five minutes | the clump stays 8 s, then the place heals at a twenty-fifth a second for 100 s: half way back to the ordinary clouds half a minute after, all but gone after a minute and a half | GATHER_STAY, GATHER_HEAL, GATHER_MEND |
| the Mist aimed at the sky (its sky brush is a gather's) | the wide mark | the same wide mark as before: it breeds cloud (`world.skyMist`, one line in `main.js`) | `_cloudEdits` |
| the black hole's reach on the clouds | winds them in within 2400 m at 26 m/s round and 18 m/s in; mark 1600 m wide | within 900 m, at 16 and 14 m/s; the mark as wide; the sky it emptied heals the same way after it | `wgsl/cloudbody.js` HOLE_CLOUDS |

Not changed, and of the same family (a mark hundreds of metres wide that stands five minutes): a Lift's gathered
cloud (350 + 9 r), a Crush's and a Slam's cleared sky (400 + 10 r). They are step B's, with the bodies.


## Step B in the game, and the owner's message of 19:15 (2026-12-06)

The owner (on build 899): "The clouds still aren't dense enough and they overly react to gravity when i gather the
whole sky turns white it should gather better and closer and also make the clouds alot denser and alot more particle
style physics interactive with my powers ... i want to be able to pull the clouds apart with wind or gather or the
other abilities and enrich the clouds too with powers that become reactive like pouring lighting into a cloud to
create a storm cloud or gathering clouds with gravity till it becomes a ball of water ectera with all the other
powers doing something unique with the clouds".

Step B (the clouds as bodies) is in: `src/gpu/cloudbodies.js`, `src/game/cloudpush.js`, and the scripts' changes to
`cloudseeds.js`, the seed map's and the body's shaders, `sim.js`, `engine.js`, `airaim.js`, `main.js` (one line after
the powers' update). On top of it, what each power does to a cloud now (all of it on the CPU, a few dozen bodies; an
idle frame costs what it did):

| power, aimed at the clouds | what the clouds do | where |
|---|---|---|
| Wind, a stream | carried along; a strong one (k 0.6 and over) TEARS a cloud in two that fly apart, once a second a cloud, down to 80 m across | `TEAR`, `_tear` |
| Wind, a whirl / tornado | round it and in to a ring; a tornado ropes them down | (step B) |
| Gravity, Gather | drawn in from up to a kilometre and down, merged into ONE thunderhead no wider than 150 m in radius and no taller than 240 m (was 430 m and 800 m, then 280 m and 420 m: either way it stood over the whole near sky), dark from six clouds on; held on with nothing new coming (or once it holds 12 clouds), SQUEEZED over 4.5 s into a dark ball a third as wide; squeezed all the way it is a ball of WATER: it drops, faster and faster, and bursts on the land as a flood (some metres of water over a disc 30 to 60 m in radius, and a ring of force) | `HEAD`, `_headStep`, `cloudpush.js` `BALL` |
| Gravity, Lift / Crush / Slam / black hole | up; down and out; out and down; wound in and swallowed | (step B) |
| Storm (lightning) held over clouds | CHARGED: they darken (heavy cloud, shaded dark grey through), tower 2.4 times as tall, draw slowly together, keep the charge 90 s after the storm, and flash: a bolt from under one of them every few seconds | `CHARGE`, `STORM_CLOUD` |
| Water aimed at clouds | they swell, grey and heavy (the Water's own rain falls under them) | `WET` |
| Ice aimed at clouds | frozen: a wide flat thin sheet that stands still in any wind | `ICE` |
| Time (any bubble, ground or sky) | stopped: they stand still; slowed or hurried: their motion too; rewound: back in their own places at once | `F_TIME`, `_home` |
| Sword (a cut through the sky) | the clouds on its line cut in two halves that drift apart | `F_CUT` |
| Fire | burns them away (the marks, as before) | `engine._cloudEdits` |
| Mist | breeds cloud (the marks, as before) | |

"The whole sky turns white": the engine's marks for the Gather (a clump grown from nothing as wide as its reach), a
Lift (cloud grown over 350 + 9 r m) and a Crush or Slam (cleared over 400 + 10 r m), each standing five minutes, are
left out while the clouds are bodies: gravity moves the real clouds instead (`engine.js`, `bodies`).

The look ("a lot denser ... pale"): see "Denser" below.


### Denser

Compared in the game on the prairie (`tools/tests/cloud-light-ab.js`, views out, up and from 300 m, with the page's
`?cl_*` knobs; pictures in the session's scratchpad, clouds/look):

- Shading alone (thinner light, darker belly, eroded rims, a wider bump range) changed little, and the strong forms
  of it made the clouds see-through and bluish with a speckled core: a cloud darkened all over reads as thin, not
  dense. Erosion under 1 must never be used.
- What reads as dense is SHAPE: heaps as tall as they are wide. `cloudseeds.js` now makes a heap's height 0.85 of
  its radius (+0.45 by how tall the weather wants them, +0.3 by how built-up), within 90 to 230 m (was 0.55, 0.3,
  0.2 within 60 to 130 m). From the ground they are solid domes; from 300 m, voluminous.
- With them a mild shading (variant E): `LIGHT_THIN` 0.25 (was 0.15), the light from above counted 1.6 (was 1.2)
  down to a floor of 0.15 (was 0.22), a belly 0.7 as bright at depth 0.4 (was none), the outline's inner edge 0.28
  (was 0.22). E against F (the shape alone) is a small step: a crisper, more shaded underside.

The cost: the band of cloud is taller (the march's steps run through more of it). Measured with the bench before
publishing (build 903's checkpoint).
