# The city

The owner (2026-12-06): "add a city with a lot more people in it deeper in the map make sure you plan out the city
and the interactive nature of it make it seem alive".

The whole plan is `notes/city-plan.md` (written from reading the code only, before anything was built). This file is
the record of what stands: step 1 of the plan's four. Pictures are in `notes/city/`.

## The plan in one page

- **Where.** On the prairie, where the creek that runs past the start meets the river: 4.1 km south of the start, on
  level, dry ground inside a bend of the river, below the valley's bluffs. It cannot be seen from the start: the
  player comes to the bluff's edge and the town lies below. The creek and a road lead to it.
- **How big.** About 125 building pieces (a row of shops is one piece) along two main streets that cross at a market
  square, with back lanes, a quay, fields, a common and a road, about 900 m across in all. A village has 7 to 12
  houses.
- **How many people.** Up to about 200 in the streets at once (64 fully simulated as villagers are, the rest a cheap
  crowd that walks the streets), fewer when the phone is short of time. A village has at most 22.
- **What makes it alive** (steps 2 and 3): a city clock, jobs with places to go, small scenes, a crowd that parts
  round the player, a bell and a market hum, moods that remember what the player did, and an answer to every power.
- **What it costs.** No new render pass, texture, binding, shader or pipeline in step 1; one more draw call (the
  coarse figures) while city people are in view, none when the city is out of sight. The danger is the page's own
  work, and the crowd's size is the valve.
- **Order.** Four steps, each ending in something the owner can open: 1 the city stands (village shapes); 2 it
  lives; 3 it answers the powers; 4 it gets its own buildings (the new shader comes last: it is the part a phone may
  refuse and the part least needed for "alive").

## Step 1: what stands (2026-12-06)

Open `?place=prairie&at=city` (the bluff above it, looking down) or `?place=prairie&at=square` (on its market
square); or walk or fly 4 km south from the start, down the creek, along the road. Play in the prairie says once
where it is ("A city lies 4 km down the creek, to the south").

### The site and the ground
- `CITY` in `src/world/places/prairie-world.js`: the square at world (10500, 14900). Everything is laid out in the
  city's own frame: `a` metres down the High Street (from the North Gate toward the river), `b` metres along Cross
  Street (toward the creek). The land there is level to 0.4 m over the built part and dry; **no height is changed**.
- `cityAt(x, z)` gives [built, belt] for any spot. `prairie.js` uses it: in the built part (blocks along the streets,
  a cross, not a disc) nothing grows and the ground is pale dried mud; in the belt round it (fields and common, about
  40 ha) trees, reeds, shrubs and flowers are gone and the grass is shorter. Both the fine window and the far, coarse
  land ask the same function. The home map is byte for byte what it was (`tools/home-hash.mjs`).
- Why the grass is taken off the map itself in the built part: a village keeps grass off its ground with rows the
  grass stage reads, but only the 64 rows nearest the eye, and its houses stand on one trodden yard. A town's
  houses have no yard each.
- Why the built ground's "how green" paint is nought: a house's timber is fuel in the soil where it stands (a square
  of cells up to 24 m, square to the world, not to the house), and the ground draws fuel as turf. A village's yard
  hides it; round a town's rows it was a bright green skirt along every wall. With the paint at nought the turf is
  straw-coloured and thin and is lost in the mud.

### The plan (`src/game/city.js`, `planCity`)
- **Seven quarters, each a village to the code** (they stand in the folk's list of villages, wake within 1100 m,
  sleep beyond 1500 m, are drawn from afar as villages are, keep their damage as villages do): the Square, the
  North-west, North-east and South-west homes, the Stores and the quay, the Craftsmen, the Common.
- **126 pieces** in today's house shapes: the hall (a long timber house) and its bell tower (a tall narrow one), 54
  rows of shops along both sides of the High Street and Cross Street (timber houses 15 to 22 m long), 45 homes on
  the back lanes each with a fenced kitchen garden, 4 stores (barns) on the Quay Road, a windmill's tower, a smithy,
  a mill, 4 gate houses, 3 wells, 6 market stalls and 3 fair tents (round tents), 2 barns on the common.
- **Streets**: the High Street (400 m, 8 m wide) and Cross Street (330 m) cross on the square; a back lane behind
  each side of each; the Quay Road along the river front and the quay (a strip of trodden ground 30 m wide on the
  bank, the river's trees cleared for 180 m); Mill Lane; a way out west over the common. They are a net of 39 points
  and 50 pieces (3.6 km) that people walk, with the way from any point to any other worked out once.
- **Fields**: about 40 fields (wheat, green crops, plough, pasture) over the belt and up into the angles of the cross to
  the garden fences; a fenced pasture with a flock on the common; a fairground.
- **The road**: 3.5 km in 19 straight pieces from the home village down the creek's valley to the North Gate (it
  fords the creek five times: the creek's real course wanders more than its plan suggests).
- One village of the world stood on the site (412 m from the square) and is gone; no other village, and none
  within reach of the start, is changed (`tools/tests/city-life.mjs` checks this).
- About one house in four has a chimney, and so smoke: a hundred plumes side by side were a fog bank.

### The people (`CityLife` in `src/game/city.js`)
- One kind of record (a creature of the folk's), stepped one of two ways. **Awake**: exactly a villager of the
  quarter it stands in. Those within 70 m of the player are awake, 64 at most; calm, they go on walking the streets
  instead of pottering round a house. **Crowd**: it walks its way along the streets' net (keeping to the right, two
  lanes each way on the main streets), goes toward somewhere it has in mind (one in three: the square), and now and
  then stands a while with arms folded or hands on hips. No senses, a few sums a frame.
- **What fire, wind and water do to villagers they do in the streets.** The simulation is already asked about every
  creature's spot each frame; a crowd walker reads that answer, and one that is burnt, flooded, blown at, pulled,
  struck, frozen, in bent time or near the black hole becomes a villager on the spot, whatever the cap (up to 40
  over it; beyond that it runs on). The powers' own happenings (the door in folk.js) wake the crowd in reach the
  same way. The houses are village houses: they burn, break, ice over and are cut as village houses are. A long row
  keeps people and the player out by its own rectangle (a village house's round would close half the street).
- **Drawing**: a coarse figure (about 200 triangles shown against 720; the same parts, poses and shader) for city
  people further than 45 m; with more people in view than the cap, those beyond 25 m take turns at being posed
  afresh and keep their last pose in between.
- **The valve**: the folk's step is timed; over 1.6 ms for a second and a half the caps go down a rung (crowd 136,
  86, 56, 16; then poses a frame 48, 32, 24; then the awake 64, 48, 32), under 0.9 ms for six seconds up a rung. The
  governor's far knob (people drawn to 600, 450, 300 m) takes the crowd down one and two rungs with it. With
  `?nogov` the valve stands still.
- Herds are held to two while the city is awake and keep 430 m off it; the city's flock is in its pasture.
- Pools: houses 96 to 160, the probe's points 384 to 448 (creatures stay at 256).

### What it looks like
Pictures in `notes/city/` (the rig's, 1204 by 540):
- `bluff.jpg`, `bluff-dusk.jpg`: where `?at=city` opens the game, 1.3 km off and 80 m above it. A band of roofs
  with two towers, smoke, fields and the road in; small in the frame (400 m of town at 1.3 km). People cannot be
  seen from there: the game draws people to 600 m, and at 1.3 km one is under a pixel tall.
- `air-2500m.jpg`: from 150 m up, 2.5 km off toward the start. The eye is at the clouds' base there; the town shows
  under it as roofs, towers and fields at the end of the road. It does not vanish, and it is not large.
- `air-over-it.jpg`: from 120 m up at its edge: the cross of streets, the square, the rows, homes and gardens, the
  fields, the flock on the common, the river's bend; people are dots in the streets and on the square.
- `square.jpg`: on the market square at eye height: the hall and its tower, the stalls (round tents), the well,
  people crossing.
- `street.jpg`: in the High Street: rows of shops with their porches either side, people walking it.
Rows of shops are stretched timber houses: one door and two windows each, which is step 4's to mend.

### The numbers (the test rig: a slow software graphics chip and a shared processor; not the phone)
A whole frame, quality at its best (`?nogov`), 1204 by 540 (`tools/tests/city-view.js`, `folk-page-cost.js`):

| where | draw calls | triangles | people in view, fine + coarse | posed that frame | houses |
|---|---|---|---|---|---|
| the bluff, the city asleep 1.3 km off | 60 | 480 k | 0 | 0 | 213 far |
| 150 m up, 2.5 km off | 54 | 358 k | 0 | 0 | 305 far |
| 120 m up at its edge | 38 | 420 k | 0 + 106 | 34 | 130 |
| on the square | 55 | 464 k | 21 + 74 | 45 | 61 |
| in the High Street | 47 | 425 k | 3 + 133 | 50 | 124 |
| in a back lane | 57 | 463 k | 0 + 125 | 43 | 99 |
| 30 m from the home village | 74 | 543 k | 11 + 0 | 11 | 9 |
| the open prairie | 52 | 600 k | 0 | 0 | 11 |

The town's frames draw fewer triangles than the open prairie's: no grass stands in its streets. The coarse figures
are one more draw call while city people are in view.

The page's own time for people and houses, ms a frame, in the real game (`tools/tests/folk-page-cost.js`: the folk's
step, handing their rows to the drawing, the drawing's preparing of them):

| where | the folk's step | rows handed over | drawing prepared | together |
|---|---|---|---|---|
| on the square: 202 people (59 awake), 137 houses, 80 people and 50 houses in view | 0.84 | 0.55 | 1.09 | 2.48 |
| 30 m from the home village: 18 people, 11 houses | 0.58 | 0.57 | 1.91 | 3.06 |
| the open prairie, the nearest village 1.5 km off | 0.48 | 0.48 | 0.72 | 1.69 |

Read these with care: the rig is shared, and the village's and the prairie's rows were taken while eight other test
runs had its four processors, the city's while two had (the village's "prepared" of 1.91 ms for 11 people is that,
not the village). What they do show is that the city awake is of the same size as a village to the page, not many
times it: its crowd is cheap to step, and all but a few of its figures are the coarse one and are posed in turns.
The node figures below were taken one after another and can be read against each other.

The folk's step alone in node, run one after another on the rig (`tools/tests/city-life.mjs`, `folk-cost.mjs`): the
city awake with 206 people and 137 houses 0.31 ms; a calm village (15 people, 36 animals, 9 houses) 0.06 to 0.07 ms,
0.25 to 0.27 ms with the powers on it; the prairie with the city asleep 0.10 ms. So the city awake is five times a
calm village and about one under the powers. Of the city's step the crowd's own walking is about 4 %; keeping people
out of 134 houses was 39 % until the test for each house began with a cheap box (now about 17 %).

Loading: building the land is as long as it was to within what the rig can tell (home window 1.4 to 1.5 s, the
coarse world 1.5 to 2.4 s, both before and after); planning the city takes 11 to 18 ms once. `?at=city` and
`?at=square` build the home map first and then the window at the city: one more window's building (the two flags
are for testing; play starts as it did). The coarse world's land at the city matches the fine window's to 0.06 m on
average (0.3 m at the 99th percentile, `tools/coarse-match.mjs`).

### What differed from the plan
- No "start elsewhere" existed, and the home village's spot is found on the home map: `?at=` loads the home map
  first (for that spot), then the window at the city.
- The probe held 384 points for 416 slots (the last 32 shots were never answered); with 160 houses it is 448, the
  same slack.
- The river's nearest bank lies east-south-east, so the High Street runs north-west to south-east, not north to
  south; the creek is 400 m from the square, not 340, so the mill stands at the end of Mill Lane with a footpath on
  to the creek; the bluff's edge is 80 m up and 1.3 km off (plan: 50 to 60 m, 1.4 km).
- A fuel square is at most 24 m: pieces are kept under 22.5 m long, so one square each serves.
- The plan put the city's code in villages.js for step 1 and made city.js in step 2: it is in city.js from the start.
- The crowd wakes by reading the simulation's answer at its own spot (free: the probe runs over every slot), which is
  stronger than the plan's "woken by the door and by pieces".
- The built ground is a cross along the streets, not the plan's oval: an oval of bare ground read from the air as
  a grey disc with a town drawn on it.
- People on the road walk only its last 800 m (the net holds the road's last three points), not the whole road.
- The clouds' base is now about 70 m over the land, so "from 150 m up" over the high prairie is inside them; the
  town is found from under the base or through the gaps.

### The tests, and what was run (2026-12-06, on the rig)
- `tools/tests/city-site.mjs` (node): the site is level and dry, no piece overlaps another or stands in water, the
  net of streets is whole, the road stands out of standing water. Passed.
- `tools/tests/city-life.mjs` (node, the real land, a stand-in simulation): only the one village on the site is
  gone; seven quarters wake; nobody inside a wall; the crowd keeps to the streets; a fire and a gale wake and alarm
  the crowd and burn the rows; the valve's ladder and the governor's knob; asleep 1.8 km off. Passed.
- `tools/tests/city-view.js` (the game): the pictures and the counts above.
- `tools/tests/city-powers.js` (the game): fire on a row of shops 120 m up the High Street: the row alight, the 5
  crowd walkers within 30 m of it all turned villagers (8 with those who came by), all 8 alarmed. A gale down Cross
  Street: the 4 crowd walkers in it woke (9 full people there at the most), 4 off their feet at once. Water poured
  into the High Street by the quay: the 2 crowd walkers there woke (9 full people at the most as others walked in),
  all 9 alarmed. So what the three do to villagers they do in a street. Not looked at in pictures: how a street on
  fire or under water looks.
- `tools/tests/city-no-compile.js` (the game, on the square, down the High Street, the far knob's three levels):
  pipelines, shader modules and layouts made after loading: 0. (`no-compile.js` itself, which walks every knob at
  the start, takes over twenty minutes on this rig and did not fit in the time: not run.)
- `tools/tests/bare-device.js` with `?bare&at=city`: errors 0. `tools/bench-dry.cjs check` for the prairie, the
  desert and the snow: each "errors: none", no hitch over 50 ms, no quality change.
- `tools/home-hash.mjs prairie`: identical to before. `tools/tests/maps-stats.mjs`: all well. The 13 unit tests:
  all passed. `tools/tests/folk-far.js` (the home village from the ground and the air): as before.
- `tools/tests/city-place-change.js` (the game: prairie, desert, prairie in one page): no errors; 103 villages and
  the 7 quarters both times, 126 pieces, no city in the desert.
- **Not run, or not to their end** (the rig was shared with other builders' test runs, a step of the real game took
  two to three seconds on it, and the builder's time was called in): `no-compile.js` (over twenty minutes; the
  city's own short one above stands in for it, and no call that makes a pipeline, a module or a layout was added
  anywhere in the source); `place-change.js` (it went prairie, desert, test, snow with a picture of each and ran out
  of its ten minutes on the way back to the prairie; the short one above covers that return); `folk-act.js` (ran
  out of eight minutes; the villages under the powers were checked in node, `folk-cost.mjs`: 10 hostile, 5 fleeing,
  as before, and by the three rehearsals); `far-knobs.js`, `plants-draws.js`, `plants-alloc.cjs` (not started:
  nothing of the plants' or the knobs' own code was touched). The page-cost table's three rows were not taken at
  one load of the rig. Whoever merges this should run those six on a quiet rig.

## What steps 2 to 4 are to do (from the plan, with what step 1 learned)
- **Step 2, it lives**: the city clock (market, noon rest, work, evening), jobs with places to go, scenes, the
  crowd parting round the player, heads turning, children following, the smith, pigeons, the bell, the hum. The
  net, the crowd and its two ways of being stepped are there: step 2 gives walkers jobs and destinations (`walk.to`
  is a point of the net today; `turn()` picks the next), and puts scenes at points. Its test should be named other
  than `city-life` (taken by step 1's node test) or extend it.
- **Step 3, it answers**: the bucket line, the bell on the tower, the watch, the builders, the moods and their
  memory, per power (plan part 5). Each quarter keeps damage and blame as a village does today; the city as a whole
  has no mood yet. An alarmed town holds up to 104 people awake: watch the folk's step there.
- **Step 4, its own face**: shop fronts, two-storey houses, the hall and tower, the windmill's sails, boats, gates:
  a new shader and its twin for the Sword's cut, made at loading. Rows get doors and windows per shop. If the phone
  says no, the city keeps step 1's shapes.
- Not done in step 1 and worth doing early in step 2: people walking the whole road; a street's verge of grass
  against the rows (the built ground's edge wanders by two or three metres on purpose, and grass stands against
  some back walls); market stalls that are stalls (they are round tents).
