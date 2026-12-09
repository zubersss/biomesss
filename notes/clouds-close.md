# Storm clouds, flashes and the gloom under a storm (2026-12-08, round 2, builds 982 to 987)

The owner, on build 950 (the parts this note answers):

- "the clouds I gather should first make a storm cloud since im gathering them before becoming a waterball holding it
  is what makes it"
- "the storm clouds should be darker and have rain and actually lighting coming out of them same for the rain ones"
- "make the storm clouds darker like actually storm clouds and give them that hues from the sun"
- "when im flying around them they also dont look like normal natural cloud shapes"

And what round 1's pictures showed on top of that (the coordinator's gh-at3, gh-at11, gh-after1 of the Gather, sb-under
under a storm; the round 2 investigator's flash, under and fly views): the Gather's storm drawn white; square blocks in
a storm cloud each time a flash lit it; the underside overhead going white for most of a second at each flash; a
narrow white spire on the Gather's storm when rain was called over it; and under a storm the land in sunshine and the
sky a pale sunlit haze.

All numbers below are from the rig (desert, `clouds=3`, the phone's pace of 1/30 s a frame for the powers), mean
colour of a patch of the picture, 0 to 255. "Before" is build 981 (3d7558d), "after" this branch.

## 1. Square blocks when a flash lights a cloud

**Why.** The clouds are marched at a quarter of the picture and settled into a history at half of it. The history
takes only a share of each new frame. When a bolt lit the cloud the light jumped, and the history, held in the box of
the nine samples round each point, followed it over several frames as a copy of the last frame squared off on the
half-size grid: big square blocks, every 0.8 to 3 s in a storm. On top of that the bolt's own light was a strobe of
six square jumps over the flash, each a new jump for the history to follow.

**Change** (`src/gpu/wgsl/clouds.js`, CLOUD_RESOLVE and shadeR). Cloud a bolt lights takes the new march outright while
the flash lasts and the frame after (the history's own record of the bolt light catches the frame after), where its
light has jumped against what the history held (see the end of 3). The bolt's light dies away smoothly with a soft
flicker, no square jumps.

**Seen.** A sheet flash in a heap 800 m off, one frame after: at build 981 the heap white with square blocks in it;
now lit, smooth, no blocks (pictures fl-f1 against a1-f1, put side by side in cmp-flash.png).

## 2. The flash whites out the storm overhead

**Why.** The bolt's light inside the cloud was 9 times the light, falling to a third at 220 m. Against a storm's dark
belly, whose own light is about a tenth of that, it was thirty times over.

**Change** (`clouds.js`, shadeR). 4 times, falling to a third at 160 m, dying away as the square of what is left of the
flash; seen in a storm's belly from under it, less again. The cloud glows round the bolt; the bolt's own stroke
(streaks.js, team B's) carries the flash.

| under the Storm power's storm, the sky in the upper picture | build 981 | after |
|---|---|---|
| before any flash | 92, 86, 95 | 83, 68, 58 |
| 3 frames after a sheet flash | 216, 216, 223 | 132, 125, 128 |
| 10 frames after | 184, 179, 186 | 87, 71, 61 |
| 3 frames after a strike | 239, 238, 241 | 164, 157, 159 |

## 3. The Gather's storm and every heavy cloud: dark, with the sun's hues

**Why.** A cloud counted heavy (dark slate) only where the volume held it heavy *under some depth of cloud from above*.
The volume is a height field, a dome over a flat base, so every flank the eye sees is a top with next to nothing over
it: the Gather's storm (raining, striking) stood white. The investigator, holding a heap at water 2 and drawing it with
its slate at 0.34 and at 0.02, found only 1315 pixels changed.

**Change** (`clouds.js`, heavyCol, bandStep, farStep, shadeR). Where a ray meets cloud it reads that cloud's column in
the seed map: how heavy (the most of the four texels round it, each by its weight in the filter, so the edge is smooth
and reaches past the 84 m texels), where its base is and how tall it is. A heavy column is slate up its height, its top
third less (the sun's own colour on its crown); up to 0.6 of its height it is shaded as under a deep body, so its base
and belly are dark; its sunlit flanks keep the sun's light and colour. The thin cloud round its skin and under its base
takes the same, so the fringe is as dark as the base beside it. The sky's light on its deep parts is less again and the
belly darker (0.5, was 0.35). The far sky's heavy heaps follow the same rules. In the body (`cloudbody.js`) heavy cloud
fills in within 3 s (was 5), so the Gather's storm is dark within its first seconds.

**Found on the way.** The investigator's test held a heap at water 2 but at a SMALLER radius than its fair cloud had
(130 m against 157): the fair cloud's outer shell, which fades over 40 to 70 s, stood round the heavy core, and the eye
saw that shell (the seed map reads about 1 there). At radius 200 the whole heap is heavy, as it is in the game (a
storm, a soak and the Gather all widen the cloud they make heavy).

| a heap held at water 2, radius 200 m, 800 m off | build 981 | first try (column, odK) | after |
|---|---|---|---|
| crown | 199, 195, 191 | 188, 184, 182 | 181, 178, 178 |
| middle of its face | 178, 174, 171 | 171, 166, 160 | 158, 155, 154 |
| belly | 121, 119, 120 | 109, 107, 108 | 103, 101, 103 |
| shaded side | 153, 153, 157 | 137, 142, 151 | 134, 137, 145 |

At 800 m the desert's haze lies over the heap; a darker slate (0.24, was 0.34) and belly (0.65, was 0.5), tried with
the knobs, took the belly only from 103 to 99: kept as they are.

**The Gather's storm** (the rig's hold of the Gather, 1 s after letting go; the storm's belly and crown, measured
where the storm stands in the picture):

| the Gather's storm | build 981 | after |
|---|---|---|
| belly | 173, 166, 158 | 75, 74, 76 |
| crown | 210, 206, 201 | 176, 170, 166 |

A dark slate storm with a lit crown, where at build 981 it was a pale grey heap (pictures bd-after1 and d3-after1,
put side by side in cmp-head-left.png).

**Found on the way: where the Gather's storm stands in the rig's pictures.** The rig freezes the aim in the window's
metres. When the window moved on by 384 m during the hold, the frozen aim moved 384 m with it in the world, and the
storm (which follows the aim) went with it: it stands to the LEFT of the figure, 400 m off, its top out of the
picture. The tall white spire straight ahead, where the aim first was, is not the storm: it is the box's cloud the rain
call loaded there before the aim moved (see 4). Round 1's reading of gh-at11 ("the storm a white spire") and this
round's first look at c3 (the storm "missing") both took the spire for the storm. In the game the aim follows the
eye and does not jump.

**The flash rule and the dark storm.** The rule of 1 (cloud a bolt lights takes the new march whole) at first left the
whole of the Gather's dark storm in the march's raw grain while any bolt lived: its own light is so little that a
bolt's faint light hundreds of metres off counted as a flash, and its belly came out as dark squares speckled into its
white (d3-after1-zoom.png). Now the new march is taken whole only where the light has jumped against what the history
held (the blurred new march against the history as read): a flash still is, a faint glow is not. And the history's
record of the bolt light now fades by at least half a frame: taken at the history's own slow share it lingered for a
second after the last bolt, and the call's cloud, thinning in that second after letting go of the Gather, came out in
the march's squares (v1-after1).

A last run of the Gather (v2), where the window did not move during the hold: the storm stands straight ahead where it
was aimed, 806 m off, 72 m across and 203 m tall at 11 s (90 and 273 m 1 s after letting go): one grey tower seen
through the desert's haze (lower body 158, 161, 168), smooth, no squares, no second spire beside it (v2-head-zoom.png).
Young and that far off it is grey, not yet the dark slate it is at 400 m (75, 74, 76 above).

## 4. The rain call's white spire on the Gather's storm

**Why.** Rain called over the Gather's young thunderhead loads the air box with cloud from 350 m up (wgsl/sim.js, the
call band). The box's cloud stood up to 120 m over every column's top, so over the head it showed only above its
highest columns: a narrow white spire on its peak, lit as thin fair cloud.

**Change** (`src/gpu/wgsl/cloudbody.js`). Over a heap 30 m or more tall the box's cloud stops 15 m over its top, so the
call's cloud shows inside the head, as part of it. Over open sky it stands as before. The call band itself (sim.js) is
unchanged.

**Seen.** With the box's cloud stopped over a heap's top, nothing stands on the storm's peak (d1, d2: no spire). With
the old rule (the knob, e1) a tower of the box's cloud stood up to 477 m where the head's own cloud stops at 380 m.

**Left.** The call's cloud left behind over open sky still stands as a white spire (d3, straight ahead: see 3, where
the rig's frozen aim moved the storm away from it). Over open sky the box's cloud may stand up to 120 m over the
"top", and the call's own mark of gathered cloud (engine.js _cloudEdits, 0.08 of the call a frame over 600 m and more)
raises that top by 220 m and 620 m times the mark: the box's cloud stands up to 1 km. Next: take the box's ceiling from
the heaps' own tops (the seed map), not from the top the marks raise; it touches the Storm power's deck too, so it
wants its own pictures.

## 5. Under a storm: land in shadow, grey-blue gloom, grey rain

**Why.** Every cloud's shadow stopped at a third of the sun (SHADE_FLOOR 0.34), and the ground kept a quarter more on
top of that, so under the darkest storm the land had half the sun. The sky's colours under a storm were the open
sky's. And with the desert's low sun (23 degrees) the storm tower's shadow, read at six even heights, missed the
tower's foot: the land under its sunward half stood in sunshine.

**Change.**
- `clouds.js` volShadow: under heavy cloud (a storm's tower, the Gather's storm, a soaked or charged cloud) the
  shadow goes down to STORM_FLOOR, 0.06 of the sun. A fair heap's shade is as it was. The tower's six reads are closer
  together low down ((j + 0.5) / 6 squared of its height), the same six.
- `painted.js` (the ground): its floor of a quarter of the sun goes with the storm's shadow, and so do the sky's light
  on it (grey-blue) and the warm light the land throws back.
- `common.js` airBetween: plants, people and the figure take the same gloom; airColor: the dust the gusts raise is
  grey-brown under a storm, not sunlit.
- `engine.js` _stormGloom: standing under a storm (its tower, a storm over the whole map, or heavy cloud overhead:
  `cloudseeds.js` heavyOver), the sky's colours (top, the band over the horizon, the horizon, the haze) go to a dark
  grey-blue, about two fifths of their brightness, eased in over 0.7 s. How deep in it the eye stands is passed to the
  shaders in skyTop.w.
- `clouds.js` rain curtains: lit as under the cloud that rains them, grey, not pale veils.

| under the Storm power's storm, 260 m from its middle | build 981 | first try | after |
|---|---|---|---|
| sky straight up (uup) | 91, 79, 80 | 62, 53, 54 | 63, 53, 51 |
| ground in front of the figure, 16 frames in | 187, 153, 117 | 153, 113, 83 | 135, 97, 67 |
| the same, 20 frames after a flash | 174, 133, 98 | 69, 50, 44 | 71, 50, 35 |
| the land far off, out from under it | 190, 165, 136 | 210, 183, 143 | 210, 183, 140 |

("first try": the gloom as the open sky's colours dimmed, and the tower's shadow read at six even heights.) The sky
overhead is the storm's underside seen through the dust its gusts raise, and that dust took the full sun and the sand's
colour: a warm brown grey. Now the dust's colour under the gloom is mostly grey (common.js airColor). The upper picture
(the top 200 rows) under the storm:

| the upper picture under the Storm power's storm | before the dust change | after |
|---|---|---|
| before any flash | 92, 75, 64 | 72, 67, 68 |
| 3 frames after a sheet flash | 121, 109, 105 | 116, 112, 118 |
| 10 frames after | 94, 76, 64 | 95, 83, 77 |
| 3 frames after a strike | 151, 139, 135 | 151, 142, 140 |

(c4 against g2.) Grey now, a little blue in a flash; not yet the clear grey-blue of a real storm's gloom.

**Left.** The sand the storm's gusts blow (wgsl/particles.js, team B's) is lit by the full sun whatever the cloud over
it: bright specks on the dark ground under a storm. It should take the cloud's shadow as the plants do
(cloudShadowQuick in common.js).

## 6. Natural shapes from close and from 50 to 300 m up

Tried and undone (the investigator's fly views s0, n50, t300 of a heap 945 m off, before and after):

- **Billows lit from the noise's slope toward the sun** (a second read of the fine noise where a ray meets a skin):
  no difference the eye could find on the rig's views, for one more texture read a ray. Undone.
- **A sharper outline near by** (the outline's softness t / 4800, was t / 3200): it opened brown holes along a heap's
  base seen from 50 m (more of them than at build 981). Undone.
- **Lighter wisps at the rim** (to take the dark crumbs off a heap's lower outline): the crumbs on the rig turned out
  to be holes onto the land, not dark wisps. Undone.

Kept: the outline past 512 m at most 0.16 of the carved field's range (was 0.22, reached at 704 m): at 800 m the fringe
round a far heap is narrower. Near heaps are as they were.

## What it costs on the phone

- Heavy columns: a pair of texture reads (one read, one gather of the seed map) where a ray meets cloud, kept for the
  next 120 m of the ray. At the phone's 8 steps a step is longer than that, so it is a pair for most steps that meet
  cloud, on a march whose steps each read the volume and the noise. Only while heavy cloud stands near the window (the
  review's gate: RU.hv, set by the engine from CloudSeeds.bandNear, held 3 s): in fair weather, most of the time,
  nothing.
- Flash: nothing more in the march (fewer operations: no strobe); in the history, two dot products and a smoothstep a
  pixel at half size (the light's jump).
- Shadow under a storm: one read of the seed map for each of the 256 by 256 shadow texels a frame.
- Gloom: a few multiplies a frame on the CPU (one walk over 25 seed cells and the bodies, no allocation); on the
  ground, a smoothstep and two max more a pixel for where it applies (the review).
- Shapes: nothing (what cost something was undone).

## Numbers kept

| what | before | after |
|---|---|---|
| bolt light in the cloud | 9, a third at 220 m, strobe of 6 square jumps | 4, a third at 160 m, smooth |
| history on bolt light | DYN_K of each frame | the new frame whole where the light jumped (0.15 to 0.4 of it) |
| the history's record of bolt light | fades at the history's share | at least half a frame |
| heavy: from the volume | smoothstep(1.05, 1.8, f) x smoothstep(0.4, 2.5, depth from above) | (1.05, 1.6) x (0.15, 1.2), and the column |
| heavy column | none | seed map 1.1 to 1.5, top third to 0.55, deep shade to 0.6 of its height |
| sky's light on heavy cloud | slate | slate x 0.6 deep in it |
| heavy belly | 0.35 | 0.5 |
| heavy cloud fills in | 5 s | 3 s |
| air box cloud over a heap | to 120 m over its top | to 15 m over its top |
| shadow under heavy cloud | 0.34 | 0.06 |
| ground's floor in shadow | 0.25 | 0.25, down to 0.03 under a storm |
| sky under a storm | open sky | grey-blue, about 0.4 |
| rain curtains | amb 0.75 | amb 0.6 |
| storm dust's colour under the gloom | the sand's | 0.6 of the way to its grey |
| far outline | to 0.22 | to 0.16 |

## Review (round 2)

The reviewer's pictures are in the round's scratch folder (review-r2-a): "before" build 981 on its own port, "after"
this branch, through the same rig scripts and the same views.

**Changed.**

- The march reads the heavy columns only while heavy cloud stands near the window (RU.hv, see "What it costs").
- The ground's gloom under a storm (painted.js) read the sky map's sunlight, which smoke and steam dim as well as
  cloud: a fair heap's shade over a fire's smoke, dry and in fair weather, went toward a storm's gloom (the land's floor
  down to 0.03, its sky light grey-blue). It now reads the same sunlight only where the cloud layer's own shadow is a
  storm's (under a fair heap's 0.34, fully by 0.2), where rain falls (the sky map's rain), or while the eye stands in a
  storm's gloom. Under the Storm power's storm the cloud's shadow, cast along the desert's low sun, can miss the land
  in front of the eye; there the rain the storm calls (which halves the sky map's sunlight) is what darkens it, so the
  rain counts. The land in front of the figure, the same views and the same history on this code:

  | under the Storm power's storm | build 981 | sunlight read everywhere (the implementer's rule) | after |
  |---|---|---|---|
  | storm-bolt, under, before the bolt | 200, 166, 132 | 103, 75, 55 (the same rule there: the layer's shadow is a storm's) | 103, 75, 55 |
  | flash2 uflash, before any flash | 189, 159, 130 | 154, 119, 86 | 158, 124, 89 |
  | flash2 uflash, 10 frames after a flash | 187, 153, 118 | 147, 110, 73 | 150, 113, 75 |

  (The 136, 104, 78 of the implementer's own flash2 run was its build 987, a working tree before its last commits;
  the rule read on this code gives 154, 119, 86. The first tries here, the layer's shadow alone and the eye's gloom,
  were compared against that number at first, wrongly: the rule's own cost is the 4 above.)
- Comments: the heavy column's height is the seed map's top there, a dome's (so a flank's skin takes the crown's
  lighter slate and the deep shade falls on the base and the belly); the shadow pass's heavy share; old values the
  house way.

**Checked, as it was.** Flying through a heap and back (rv-fly2): the view 4 to 12 frames after, change 6.1, specks
1.8, cover flips 5.5 (build 981 6.1, 1.8, 5.3). Bases (nat.js, case base): none under 80 m over the land, the lowest
86 m. The Storm power's tower from 1.5 km: darker (the upper picture 38, 42, 51; build 981 63, 69, 82). Whole-map rain
from 450 m up: natural heaps, a little greyer (the picture 154, 145, 138; build 981 167, 158, 151).

**Left.**

- The Gather's storm at 3 s of holding is a white heap, as at build 981. The seeds count the head heavy within about
  half a second of its life (its water passes 1.5 of 2), so the column's slate is there; what shows white is most
  likely its young skin turned to the sun, which a heavy cloud keeps in the sun's colour (sunT). A patch of its face:
  183, 187, 192 (build 981 196, 197, 200). At 11 s and 1 s after letting go it is light grey seen from 800 m
  through the desert's haze (11 s: 201, 208, 217; after: 163, 171, 184 high up, 167, 165, 165 low; build 981 214, 219,
  225 and 180, 186, 196, 194, 190, 187), with a bolt and no big squares. It is dark slate only from nearer (the
  implementer's 400 m: belly 75, 74, 76).
- A heavy heap's dark belly 800 m off (flash2 heavy2, and the same in f1 and f5) shows the march's own pixels as
  squares, lighter ones in the dark. They are faint at build 981 and plain now because the belly is darker. Neither
  the deep shade from the column (knob hdeep 0) nor the wisps' lighter share (knob hthin 0) takes them away; the
  heavy column's cache is not it either (a read every step: the same). Next: find which samples light those march
  pixels (a skin met past T 0.08 keeps the volume's own heaviness; a carved gap shows the lighter cloud behind).
- Whole-map rain seen from 60 m up and from the ground (rainhigh mid, ground): the soaked heaps now have dark grey
  bellies and the land under them a storm's dark shadow; the dotted fringe round every heap is as at build 981, but
  the darker bellies show the march's pixels as above.
- Shapes flown round at 50 to 300 m (fly.js n50, u150, t300, o300) are as at build 981: flat-sided walls and a crumbly
  fringe of holes at the base. Nothing kept from this round touches them.
