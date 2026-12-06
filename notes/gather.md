# The Gather, made the strongest pull in the game (2026-12-06)

The owner (2026-12-06): "work on the gather it should gather more things it doesn't feel powerful enough it should
pull down and gather clouds as well and a bunch more for everything else."

Branch `ccr-d59877e4-vnyh0i-gather`, from the development branch at 61769bd (build 857 in the main link).
The clouds are not in this: the coordinator builds "pull down and gather clouds" inside the cloud shaders. What this
branch hands the cloud code is listed under "What powers.js hands the rest of the game".

## What the Gather was

A brush of kind 4, mode 2, strength `4 + 30 x charge` m/s2 (34 at the full, after 2.2 s), the same on every size.
The simulation turned it into a sideways pull of gravity toward the middle, full out to 0.65 of the area's radius and
gone at 1.3 times it (`gravityWant` in `src/gpu/wgsl/sim.js`). Everything that reads gravity answered: sand and snow
slid in and heaped, water ran in and stood as a mound, particles flew in, flowers lost petals, grass and flowers
leaned a little, trees leaned a little, people, animals and the player were tugged, mist puffs were drawn in at
6 m/s, bolts within 40 m struck its middle. Held on the smallest area (under 5.2 m) for 2.2 s it collapsed into the
black hole (reach 46 m, 65 m/s2 at the most).

Measured on the lab's dunes at 50 m held 9 s (`tools/tests/gather.js`, the build before this work): the sand within
25 m of the middle went from 8 900 to 24 400 m3 and the heap stood 11 m higher, so sand was never the weak part.
What was weak: it reached no further than 65 m however long it was held, nothing in the air came with it (the wind
stood still), water only mounded, flowers kept their roots, trees and houses stood, and holding it longer than two
seconds changed nothing.

## What it is now

**It builds for as long as it is held.** `powers.might` (0..1) grows over `GATHER.build` = 7 s once the charge is
full. With it:

- the pull grows to `1 + GATHER.pull` = 2.2 times (34 -> 74.8 m/s2);
- the reach grows from 1.3 to 2.6 times the area's radius (`gatherReach`, the same rule in `powers.js` and in the
  shader): 50 m on the slider reaches 65 m at once and 130 m at the full; 15 m reaches 20 m and then 39 m;
- the mark on the ground grows with it (from the area's radius to the true reach), the meter round the pad counts on
  past 100 % to 220 %, the hint goes from "Gather" to "Great gather" (might 0.3) to "Great gather: full", the hum
  drops in pitch and swells, and the ground near it trembles (the camera's shake, harder the nearer and the more it
  has built).
- The size slider sets the area as before: a bigger area is a wider reach at every stage. The smallest area still
  collapses into the black hole after 2.2 s and has no time to build.

**What it takes, and how (all in existing stages; no stage added, none widened):**

| what | how it answers | where |
|---|---|---|
| loose sand, snow | slides in from the whole reach and heaps (as before, from further); the pull turns a little about the middle (0.1 to 0.35 of it sideways), so it runs in curved arms | `gravityWant` |
| the air, dust, powder snow, leaves, embers, ash | a wind toward the middle that turns as it comes, 5 m/s at first strength, 12 m/s at the full, still in the middle: it raises dust, snow and leaves and carries them in (the same exact cell-to-cell carrying the wind uses: nothing made or lost), fans a fire and bends its flames inward | `gravAir` |
| what hangs in the air over the middle | once it has built, the middle (out to half the area's radius) bears up what is in its air, 3 to 16 m (half the area's radius): a ball of dust, leaves and spray over the heap. Let go, it falls where it hung | `gatherCore`, GRANULAR's loft |
| water | runs in as before; once it has built, the middle draws it up into the air (up to 0.9 of the water there a second at the full) and holds it; let go, it falls back as the lift's water does | `gatherCore`, water depth + GRANULAR |
| particles | fly in with the wind and the pull, circle, and are held at the height of the hanging mass in the middle | PARTICLES |
| flowers | petals torn as before, now over the whole reach; laid over toward it (flat from about 60 m/s2); past 45 m/s2 torn out by the roots (the flowers' own field goes down; it grows back as after a gale) | FLOWERS stage, `pullLean` |
| grass | laid over the same way; past 45 m/s2 torn out (blades fly) | FLOWERS stage, particles |
| trees | lean with the pull (as before, now up to 2.2 times as far), shed leaves in the inward wind; past 25 m/s2 small plants are worked loose (the third mark, to 0.28); past 55 m/s2, which only a gather held more than half way reaches, trees go over and lie (the mark to 1, as under a crush). Bloom and rewind stand them up again | GROUND stage |
| houses | lose to a sideways pull past 30 m/s2: slowly at 34 (a creak), down in about three seconds at 75; and where the trees go over, the house on that ground is broken at once | `folk.js _house` |
| people, animals | dragged by the pull the simulation reports to them (as before; 2.2 times as hard at the full), and they feel it from as far as it reaches (their "this is a harmful power" event has the reach as its radius), so they flee and blame from further off | `folk.js _sense` |
| the Sword's cut pieces | body halves and house halves lying on the ground are dragged toward it at up to 10 m/s (they are not in the simulation: `Powers.pullAt` gives them the pull) | `folkcut.js _drag` |
| mist | puffs are drawn in from the whole reach, at 6 to 15 m/s | `powers.js _mist` |
| bolts | one striking anywhere within its reach (or 40 m, if that is more) strikes its middle | `powers.js _strike` |
| the player | tugged as before by the pull the probe reports, now up to 2.2 times as hard and from further | (no change) |

**Let go** with at least `GATHER.burst` = 0.15 of its might: the loft over the middle is gone within a second or so,
so the dust and the water it held fall; the heap slumps to its angle of rest; and a ring of force (kind 15, strength
0.1 to 0.3) runs out from a quarter of the area's radius to 1.3 times it. The hint says "Gather let go".

**The black hole** is the far end of the same thing: it pulls from 140 m (was 46), 150 m/s2 at its heart falling
evenly to nothing at its reach (was 65 x k^1.3). At every distance that is more than the widest gather held to the
full (75 m/s2 out to 65 m, nothing past 130 m). It tears out what grows within about 75 m (`holeRip`, k^2.5; was
within about 40 m). The hole it leaves is the size it was (25 m across at the top, 7 m deep: the bowl is now in
metres, not a share of the reach), and gravity is upside down only within the same 7 m or so of it.

## What was deliberately not done

- No weightless middle. NOTES.md "Glitch mountains": a gather that made its middle weightless built a spire. What
  it heaps keeps its weight and stands as loose stuff does; only what is already in the air is borne up.
- The inward wind is 12 m/s at the most, not a storm's 30: at 16 m/s and thick dust the first pictures showed a pale
  sheet of dust laid over the dunes (the particles' birth square, edge and all). Dust and powder particles are born
  a third as thickly inside a gather's reach for the same reason.
- The pull on sand is not made harder: it was already at the bound (loose stuff climbs no slope steeper than its
  angle of rest plus 0.8, and no more than a fifth of a height difference moves in a step, the glitch-mountain
  guards). More sand comes because it comes from further.
- Clouds: the coordinator's.

## What powers.js hands the rest of the game (for the cloud code)

- The gather's brush (slot 0, or the sky brush `skyB` when aimed at the clouds): x, z, radius, kind 4, mode 2 as
  before. **Strength** (index 6) was 4..34 and is now 4..74.8: `(4 + 30 x charge) x (1 + 1.2 x might)`.
  **Last** (index 11) was always 0 and is now `might`, 0..1.
- `powers.might`: 0..1, the same number; 0 when no gather is held.
- `GATHER` and `gatherReach(R, might)` are exported: the reach in metres of a gather on radius R.
- `powers.hole.reach` is 140 (was 46). `hole.x, y, z, pull, eventR, deep, age, flash, born` mean what they meant.
- The mark on the ground (`reticle.r`) of a gather being held is its reach, which grows; it was the area's radius.
- `powers.pullAt(x, z, out)`: the sideways pull of the gathers and the hole at a spot, m/s2.
- The hints "Great gather", "Great gather: full" and "Gather let go" are new; the form still begins with or contains
  "ather" (the sound looks for that).

## The simulation's flags

- `U.sun.w` was 1 while any gravity power acts; it is 2 while one of them is a gather (still "above a half" for
  every older test). The gather's wind, its lifted middle and its drag on plants are looked for only then.
- The marks (cracks, pressed, flattened) wake while a gather pulls harder than 25 m/s2 (`drag` in
  `Sim.writeUniforms`), as they do under a crush.

## Measured

All with `tools/tests/gather.js` (the powers' own casting, the size slider at the top: 50 m), on this rig's software
GPU, weather wind off. "Before" is the build this branch started from (61769bd), run with the same test.

**The lab's dunes, held 9 s** (the new build has by then built to 0.95 of its might):

| | before | now |
|---|---|---|
| sand within 25 m of the middle (was 8 900 m3) | 24 400 | 28 200 |
| sand within 50 m (was 23 000 m3) | 32 400 | 57 100 |
| the heap in the middle | +11.0 m | +13.2 m |
| the pull, the reach | 34 m/s2, 65 m | 72.7 m/s2, 127 m |
| water drawn over the dunes from the lab's sea, 60 to 100 m off | none | 6 300 m3 within 50 m |

**The real desert (x 1500, z 1420: dry dunes), held 10.5 s to the full, then 5 s let go** (pictures
`notes/gather/desert-held.jpg`, `desert-after.jpg`):

- sand within 25 m: 1 170 -> 20 000 m3; within 50 m: 6 040 -> 41 200 m3; within 100 m: 61 800 -> 98 600 m3 (it comes
  from beyond 100 m: the reach is 130 m). 555 m3 hangs in the air while held, 32 m3 five seconds after.
- the heap: +17.9 m held, +17.8 m after it has slumped.
- the guards: all the sand of the window before and after: 30 574 944 and 30 574 941 m3 (nothing made or lost); no
  lone towers; the steepest step between two cells 1.7 m before, 4.1 m while held (a heap held against a pull stands
  steeper, as it did before this work: 4.0 m on the lab's dunes), 1.9 m after; no number that is not a number.

**The lab's meadow, held 9 s:**

| share left, within 50 m (and within 100 m) | before | now |
|---|---|---|
| petals (0.64; 0.63 at the start) | 0.006 (0.41) | 0.005 (0.014) |
| flowers standing (0.64; 0.63) | 0.64 (0.63): none torn out | 0.07 (0.33) |
| tree crowns (0.36; 0.43) | 0.36 (0.43): none | 0.12 (0.27) |
| leaves in the air | 0.2 m3 | 334 m3 |
| the "flattened" mark, mean within 50 m | 0 | 0.92 |

**The lab's pond (2 650 m3), held 9 s:** before, all of it stood as a mound in the middle (2 280 m3 within 10 m).
Now 1 850 m3 of it hangs in the air over the middle and 170 m3 is left on the bed; 8 s after letting go 2 030 m3 is
back within 50 m (the rest splashed out a little further). The lab's water in all: the same before and now (-1.4 %
in both: the lab's own springs and sea).

**A prairie village (the one nearest the start), held 9.5 s** (pictures `notes/gather/village-half.jpg`,
`village-held.jpg`, `village-after.jpg`; the eye 100 m off):

- grass within 50 m: 0.60 -> 0.05 (torn out); within 100 m: 0.57 -> 0.21. Flowers within 50 m: 0.085 -> 0.001.
- 15 people and 7 animals within 140 m, all calm: at the end 17 are down and 4 flee; on average they stood 40 m
  from the middle and lie 25 m from it; 14 are within 25 m (6 at the start). One animal got away.
- 7 of the 9 houses are broken (damage past a half), the mean damage 0.75 (0.82 a few seconds after).
- What the pictures show: at half hold the petals of the fields all round pour across the land into the village and
  wind up over its middle; at the full the grass streams in as blades and the fields within the mark are stripped.

**The black hole, on the lab's dunes and meadow (born after 2.5 s, 7.5 s of life):**

| | before | now |
|---|---|---|
| reach | 46 m | 140 m |
| sand swallowed | 15 600 m3 | 46 500 m3 |
| flowers left within 50 m, within 100 m (0.64, 0.63) | 0.13, 0.50 | 0, 0.03 |
| crowns left within 50 m, within 100 m (0.36, 0.43) | 0.05, 0.35 | 0, 0.05 |
| the pit it leaves under itself | 5.3 m | 5.3 m |

On the dunes it now reaches the lab's sea and drags it in: 133 000 m3 of water lay within 50 m afterwards (the sea
at the map's rim has no end). A black hole opened within 140 m of a sea will flood the land round it for a while.

**The spike test** (`tools/tests/lab-spikes.js`, which now hands the black hole to the simulation as the game's loop
does; before, the hole it opened never reached the simulation there): the gather, the black hole, a great gather of
20 m held to the full and a great gather on snow: no towers, no numbers that are not numbers, no cliff steeper than
before. A great gather of 50 m on the lab's dunes fails the cliff bound (4.1 m a cell against 3.4): its reach takes
in the lab's sea, and wet sand stands steeper. On dry dunes it holds (the desert, above). It is left out of the
list there, with that reason.

## Cost

No stage was added and none widened. While a gather is held the stages that already read gravity do a little more
(the gather's wind at the five spots the sand stage asks about, its lifted middle, its drag on plants), and the marks
are awake (as under a crush) once it pulls past 25 m/s2.

`tools/tests/gather-steps.js` in the prairie (wall-clock ms for one simulation step run without drawing, the least of
three runs of 12; software GPU, so the time is the shaders' own work; a run to run offset of some 6 to 9 % shows in
the "no power" rows, so read each column against its own first row):

| a brush of 50 m held | before (61769bd) | now |
|---|---|---|
| no power | 1 772 | 1 935 |
| a gather at first strength (34 m/s2) | 1 880 (+6 %) | 2 179 (+13 %) |
| a great gather at the full (75 m/s2, might 1) | 1 900 (+7 %; the old build ignores might) | 2 245 (+16 %) |
| a lift | 2 133 (+20 %) | 2 257 (+17 %) |
| a crush | 2 128 (+20 %) | 2 205 (+14 %) |
| no power, again | 1 793 | 1 888 |

So a held gather cost about 6 % of a step more than no power and now costs 13 to 16 %: what a lift or a crush costs.
`tools/tests/gather-cost.js` (the game's own stage timer over drawn frames) could not tell the builds apart: its
run to run noise on this rig (some 10 % of a frame) is larger than the difference.

Not measured on the phone. If a great gather held there shows in the work per frame, the first thing to look at is
the marks waking (the ground stage then works every tile in full): raise `drag`'s 25 m/s2 in `Sim.writeUniforms`
toward the 55 at which trees fall, and plants are only loosened later.

## Checks run

- every `tools/tests/*.test.mjs` passes (powers.test.mjs has new checks: the build-up, the mark, the ring on letting
  go, the far reach on mist, bolts and `pullAt`; no older expectation had to change);
- `node tools/bench-dry.cjs check`, and with `&benchplace=snow` and `&benchplace=desert`: each ends "errors: none";
- `tools/tests/bare-device.js` with `?bare`: errors 0, no optional feature.

## Not done, not proven

- Not proven on the phone: the cost above; how the streams read at the phone's sharpness; the hum on its speaker;
  the tremble of the camera (felt, not measured).
- Fire and embers bent in, and the player's tug, are by construction (the fire stage and the particles read the
  gather's wind; the player reads the pull the probe reports): no numbers were taken for them.
- The trees a great gather tears out fall the way each leans by its own number, as trees felled by a crush do, not
  toward the gather: the plants' picture has no "which way it fell" to give them, and a new one would be a new field.
- A camera pull-back was not added; the shake is.
- The pale motes of running sand still show the particles' birth square from far off (100 m and more) while a whole
  reach of sand runs at once: thinned to streaks, not gone. The same square shows under any power that sets a wide
  area of sand sliding.

