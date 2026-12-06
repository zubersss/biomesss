# The city: the plan

Written 2026-12-06 by the planner, from reading the code only. Nothing in the repository was changed, and the game,
the browsers and the build were not run. Two small node scripts were run once each, on one core at low priority, to
look at the land at candidate sites; they are beside this file (`site.mjs`, `site2.mjs`) and read
`src/world/places/prairie-world.js` only.

The owner's words: "add a city with a lot more people in it deeper in the map make sure you plan out the city and the
interactive nature of it make it seem alive".

Every fact below carries a file and line. Where I could not check something, it says "not checked".

## The plan in one page

- **Where.** On the prairie, where the creek that runs past the start meets the river: about 4.1 km south of the
  start, on dead level, dry ground inside a bend of the river. It lies below the valley's bluffs, so it cannot be seen
  from the start: the player comes to the edge of the bluff and the whole city lies below. The creek and a road lead
  to it.
- **How big.** About 110 building pieces (a row of four shops is one piece) standing for about 230 homes, shops and
  stores, in an oval about 420 by 360 m, with fields, a common and a quay round it, about 900 m across in all. A
  village today has 7 to 12 houses.
- **How many people.** About 320 live there. Up to about 200 are in the streets at once at the best quality (64 fully
  simulated, the rest a cheap crowd that walks the streets), stepping down to about 120 and 80 when the phone is short
  of time. A village today has at most 22 and showed 14 or 15 on the phone.
- **What makes it alive.** A city clock (market, noon rest, work, evening), jobs with places to go, small scenes, a
  crowd that parts round the player, heads that turn, children who follow, animals in the streets, a bell and a
  market hum, and five moods (calm, festive, afraid, mourning, grateful) that remember what the player did.
- **What it costs.** No new render pass, no new texture, no new binding. About 9 more draw calls while in the city,
  none when it is out of sight. The danger is the page's own work: about 1 ms more on a 5 ms budget of which 3.5 ms
  is used today. The crowd's size is the valve.
- **Order.** Four steps, each ending in something the owner can open: the city stands (village shapes); it lives; it
  answers the powers; it gets its own buildings. The new shader comes last, because it is the part the phone may
  refuse and the part least needed for "alive".

One correction to the brief: it names five places. Three can be played: desert, snow and prairie
(`src/main.js:36`). The autumn forest and the tropical coast were never built.

---

## What the code does today (the facts the plan rests on)

### Villages
- One settlement at most per square of 1152 m, and settlements at least 520 m apart
  (`src/game/villages.js:20-21`). A site is scored from the coarse world: no water, little rock, few trees, a rise
  under 7 m within 60 m, water 80 to 330 m off (`villages.js:54-88`). Sizes are farmstead, hamlet, village
  (`villages.js:103-114`); a village has 7 to 12 houses (`villages.js:187-335`).
- The whole world is planned once, the same every time: the home village first, then `planWorld`, then roads that join
  each settlement to the nearest one or two within 2600 m (`src/game/folk.js:198-211`, `villages.js:118-173`).
  Rounds named in `keep` are left free of villages (`folk.js:202-209`).
- A house stands only where its middle and four corners are within 3.5 m in height, dry, off rock, out of trees
  (`villages.js:352-360`, checked at waking, `folk.js:735`).
- A village wakes when the player is within 1100 m of its middle and it is 90 m inside the simulated window, and is
  put away beyond 1500 m (`folk.js:149`, `folk.js:703-726`). Waking makes live houses, people (at most 22:
  `folk.js:753`), livestock, and lays fuel under each house so that fire takes it (`folk.js:727-773`). Putting away
  keeps what befell it, per village, for the session: burnt, damage, how many people and animals are left, what it
  knows of the player (`folk.js:774-785`).
- Asleep, a village is drawn from its layout: far houses, the ground (fields, yards, paths, roads), fences and chimney
  smoke (`folk.js:1706-1802`).

### People and animals
- Pools: 256 creatures, 96 houses, 64 thrown things (`folk.js:72`). Kinds of person: villager, child, spear, archer;
  animals: deer, wolf, goat, camel, bison, horse, rabbit, bear, bird, sheep (`folk.js:75-97`).
- Every creature is stepped on the page each frame (`folk.js:328`), and asks the simulation one question a frame
  about the spot it stands on; a house asks about its whole floor (`folk.js:895-906`). The answers come back a frame
  or two late: ground, water depth, ice, fire, temperature, wetness, wind with the powers' winds, gravity and pull,
  char, flattening, the water's flow, a ring of force, snow, fuel (`src/gpu/wgsl/sim.js:2823-2833`). The probe has
  384 points.
- What they do when calm: potter within 32 m of the village's middle, do chores, carry things, turn to the player
  within about 10.5 m and wave (`folk.js:1257-1361`). The chores that have a pose: hoeing, chopping, gathering from
  the ground, a jar on the head, a bucket, firewood on the shoulder, arms folded, hands on hips, hands behind the
  back, waving, a child hopping (`src/gpu/folkpose.js:150-160`).
- How each power reaches them: through one door, `folk.happened(what)` (`folk.js:570-653`). Harm frightens a village
  and its people run to a standing house and hide; rain sends them indoors (`folk.js:630-635`); strange things puzzle
  them. Awareness, proof and blame are worked out per creature: nobody blames the player for what they did not see
  them do (`folk.js:98-124`). This is the owner's own rule, in their words in HANDOVER.md: "make the only react to
  powers that can forsure be blamed to me from there field of awareness".
- A body in the fields: alight in fire, put out in water, frozen where ice grows, slower on ice, in snow and in water,
  swims in deep water, thrown and knocked down by wind, carried through doorways of space, swallowed by the black
  hole, slowed by slow time (`folk.js:960-1068`).
- **They do not die of harm**: at no health left they are knocked out for 25 to 40 s (`folk.js:1105-1149`). Only the
  black hole and the Sword take a person for good (the village's count falls: `folk.js:1150-1153`,
  `src/game/folkcut.js`); the Sword's two halves lie for ten minutes.
- A house: fire and char burn it (the roof sags, then falls), a crush or strong gravity flattens it, wind over 42 m/s,
  a sideways pull, a ring of force and a bolt break it, ice glazes it, snow lies on its roof, and **rewinding time
  mends it** (`folk.js:910-957`, the mending at 937-938). The Sword cuts it in two (`folkcut.js`).
- **Villagers do not rebuild.** Nothing in the code mends a house except the player's rewind.
- **There is no day and night**: the sun is fixed per place; `setSun` is for tests and pictures (`main.js:201-216`).
  A squall comes every five minutes (`main.js:60-74`).

### Drawing
- One mesh and one draw call per family: people, animals, birds and rabbits, houses, thrown things; plus shadows and
  marks (`src/gpu/folk.js:838-847`, `1205-1228`). A person shows about 720 triangles, a house about 240
  (`gpu/folk.js:817`). Animals far off already use a second, coarse mesh in the same pipeline
  (`gpu/folk.js:383-386`, `818`, `848`).
- All six house styles are in one mesh; each house is a row of numbers (place, size, style, damage, soot, fire, ice,
  snow), and the shader folds away the parts of other styles (`src/gpu/wgsl/folk.js:1086-1151`). Damage, soot, ice
  and snow are drawn by the shader from those numbers.
- Far houses are 24 triangles each, drawn up to three times their size so a village still shows
  (`wgsl/folk.js:1507-1577`); 1536 of them at most, 1536 ground rows, 768 fences, 256 smoke plumes
  (`gpu/folk.js:14-23`).
- How far things are drawn, by the governor's "far" knob: people 600, 450, 300 m; animals 1300, 900, 600 m; far
  houses 9000, 5000, 3000 m; ground 7000, 4500, 3000 m (`gpu/folk.js:696-697`, `src/core/knobs.js:24`, `56-58`).
- Solid things are drawn before the land (`src/gpu/engine.js:589-606`), so a house hides the land's pixels behind it,
  and the land's pixels are the dear ones.
- Chimney smoke leans with the wind the frame is given (`wgsl/folk.js:1767` on). As far as I read, that is the
  world's wind (`engine.js:464`), not the wind of a power at that house.

### The world
- A place is 21,504 m across; the hand-made home map (3072 m) has its corner at 9216; the simulation is a 3 km window
  that follows the player in steps of 384 m (`src/world/region.js`). Beyond the window the land is drawn from a coarse
  map of the whole world.
- The prairie's start is at (10752, 10776) in world metres (`src/world/places/prairie-world.js:24`). The river comes
  in from the west, passes about 2.5 km south of the home map and goes out to the east, on a floodplain between
  bluffs (`prairie-world.js:9-12`, `57-60`). The home map's creek runs south to the river
  (`prairie-world.js:75`). The big landmarks (buttes, domes, a cuesta) are placed by hand (`prairie-world.js:85-106`).

### The limits
- At most 16 sampled textures in a fragment stage, and the land uses all 16: nothing new can be bound to the land
  (NOTES.md 1952-1955). Only what every WebGPU device guarantees; `?bare` proves it (NOTES.md 3548-3570).
- No pipeline made and no texture uploaded after loading; fixed pools; no garbage each frame (BRIEF.md; knobs.js:3).
- On the phone a change in the shape of a shader can cost several times the work it adds, and nothing on this machine
  shows it (NOTES.md 3417-3418). The phone once refused large vertex shaders (HANDOVER.md).
- The newest phone report on record (`tools/workflows/phone-426.txt`): one village awake, 9 houses, 15 people, 49
  animals; the page's work 3.47 ms a frame, of which the folk 0.75 ms (1.20 at the worst twentieth) and filling
  their rows 0.25 ms; 52 draw calls, 355 thousand triangles; the picture pass 8.99 ms at full clock at 0.75 MP, and
  the governor held at its lowest resolution 99 % of the time. (That run had a fault in sand and snow that has been
  mended since; there is no newer report in the repository.)
- Sound is all made in the page: voices built once on the first tap, a sound is only a change of gain or filter
  (`src/audio/sound.js:51-77`). There is a bell (three partials, `sound.js:177`) made for the Sword.
  **Nothing sounds for people, animals or places today.**

---

## 1. Where

### What "deeper in the map" can mean
The home village is 110 to 540 m from the start (`folk.js:218-242`). Everything hand-made is within the 3 km home
map. "Deeper" can only mean out in the big world, beyond the home map, where the window has to follow the player.
The city is planned from the world like a village, so it shows from afar and wakes as the player comes.

### The site (prairie)
**The angle between the home creek and the river: centre about (10500, 14900) in world metres, 4.1 km south of the
start.** From the survey scripts:

| | |
|---|---|
| distance from the start | 4130 m |
| height range over a round of 720 m | 0.4 m (dead level: the river's floodplain) |
| standing water, marsh inside that round | none, none |
| the river | 256 m from the centre, about 50 m wide (`prairie-world.js:399`), its water about 1.5 m below the ground |
| the home creek | 340 m to the east; it meets the river at about (10900, 14870) |
| the land to the north | rises from 7 m at the city to 50 to 80 m on the bluffs, 1.2 to 1.6 km off |
| which bank | the same bank as the start: no river to cross |

Why here:
- **The player can find it without being told.** The creek that runs past the start runs to it. Water leads there.
- **The land needs no flattening.** Every house can stand (`villages.js:352-360`) with no change to the heights.
- **The reveal.** From the start it is hidden by the bluffs. At the bluff's edge, about 1.4 km off and some 50 to
  60 m above, the whole city lies below as roofs, fields and smoke, and its quarters come to life one by one as the
  player goes down (a quarter wakes at 1100 m).
- **Water at the door**, for the quay, the mill, and for what the player's Water and Ice can do there.
- It is clear of the hand-placed landmarks (the nearest butte is at (10350, 17650), `prairie-world.js:104`).

The builder tunes the centre by up to 100 m with a site test (step 1). The site is a constant written by hand in
`prairie-world.js`, as the lakes and landmarks are; it is not searched for at loading.

### How the player finds it
1. **The creek.** Follow the water down from the start.
2. **A road** from the home village down the creek's valley to the North Gate. Roads today join settlements within
   2600 m (`villages.js:150-173`); the city's road is laid on purpose, in about 20 straight pieces, as ground rows
   (roads are rows already, `folk.js:1706-1802`), a little wider than a village road.
3. **People on the road.** Two or three travellers with loads, walking to the city or back, within a few hundred
   metres of the player whenever the player is near the road. They wave. They are the cheap crowd (part 4).
4. **From the air**: far houses out to 9 km, the patchwork of fields, and smoke.
5. **The bell.** It carries about 2.5 km, louder as the player nears.
6. **One line of news**, once, when the player first stands by the home village: "The road follows the creek down to
   the city." (The game already shows the folk's news as short lines: `main.js:629`.)

For the owner and for tests: `?place=prairie&at=city` starts the game on the bluff above the city. (Not checked:
whether a start-elsewhere switch already exists; none was found in `main.js`.)

### The other two places
The same kit and the same code, a site by hand in each world, surveyed the same way. Not checked: I did not read
`desert-world.js` or `snow-world.js` closely enough to name sites. They are step 5, after the prairie's city is
right on the phone.

---

## 2. The layout

### The prairie city: a river market town
Painted timber and brick, shops with tall square fronts along two main streets that cross at a market square, a hall
with a bell tower, a quay on the river, a windmill, a mill on the creek, fields and a common round it.

```
                          north: the bluffs, the creek's valley, the start (4 km)
                                     the road from the home village
                                               |
     fields (wheat, green crops,          [North Gate]             fields
     ploughed)                                 |
                    North-west homes        H  |  s    North-east homes
                    rows round yards,       i  |  h    rows, gardens,
                    a well                  g  |  o    a well                \  the home creek
                                            h  |  p                           \
 the common                                    |  s                            \   the mill on the creek
 (pasture, sheep, [West Gate]== Cross Street ==SQUARE== Mill Lane == smithy ====o
 the fairground)                 shops      hall and bell tower,   craftsmen     \
                                            the well, market stalls               \  the windmill
                    South-west homes        S  |          South-east: stores       \
                    kitchen gardens         t  |          warehouses, pens
                                            r  |      ______ the quay ______
                                            .  +-----/  boats      boats    \
        ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ the river, about 50 m wide ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~
```

- **Main streets.** High Street runs from the North Gate through the square to the quay, about 380 m, 8 m wide.
  Cross Street runs from the West Gate through the square and on as Mill Lane to the creek, about 320 m. Back lanes,
  4 m wide, run behind the rows.
- **Seven quarters**, each about the size of a village: the Square, North-west homes, North-east homes, South-west
  homes, the Stores and quay, the Craftsmen (smithy, mill), and the Common with the fairground and fields.
- **Landmarks**, each readable from far: the hall with the bell tower (the tallest thing, about 26 m), the windmill
  on the river bank, the mill on the creek, the two gate arches, the quay with its boats and crane.

### Each quarter is a village to the code
This is the main reuse. A quarter is planned as one "village" with its own middle, its own layout, its own stored
state, and it wakes and sleeps by the rule villages already have (`folk.js:703-726`). So:
- The city wakes a quarter at a time as the player comes, never all in one frame.
- A quarter is small enough to lie inside the window whenever the player is within 1100 m of its middle, as a
  village is. The whole city, 900 m across with its fields, might not: its far side could lie beyond the window's
  rim while its near side is already close.
- What befell each quarter is kept as villages keep it (`folk.js:774-785`).
- The seven share one **city record** for what is common to them: the clock, the streets, the crowd, the mood and
  the memory.

### How it is generated to sit on the land
1. **The site** is a constant in `prairie-world.js`, given to the world as `W.city`.
2. **No village is planned inside it**: the city's round is added to `keep` (`folk.js:202-209`). The roads' planner
   then joins the city to its neighbours as it joins villages.
3. **The plan** is worked out once from the seed, as a village's layout is (`villages.js:187-335`): the two streets
   from the site's axes (High Street points at the river's nearest bank), the square at the crossing, rows of pieces
   along the streets, single houses along the lanes, landmarks at fixed places. Each quarter's share of the plan is
   its layout, in the form layouts already have: `{ houses, fields, paths, fences, fenceAll, pasture }`.
4. **Each piece still has to pass the one rule for standing** (`villages.js:352-360`) when its quarter wakes. On this
   site all of them do; on another place's site, a piece that fails is left out, as in villages.
5. **The ground under it**, in the place's generator (`src/world/places/prairie.js`, where each cell's grass, trees
   and colours are decided, lines 304-404): inside the city's outline no tall grass, no trees, no reeds, no small
   flowers, little fuel, and the "gravel" colour for a trodden, paved look. A pure function of the spot, so the coarse
   world and the fine window agree, and the far land shows a pale patch where the city is. The heights are not
   touched. This is needed because the game keeps grass off only the 64 nearest ground rows
   (`src/gpu/sim.js:1039-1078`), and a city has more rows than that near the eye.
6. Yards, gardens, the square's paving, the quay's planks, streets and roads are ground rows, drawn over the land by
   the pipelines that draw village ground today.

### Style per place (for step 5)
- **Prairie**: the river market town above.
- **Desert**: a walled adobe city round water, flat roofs, a tall watchtower, a covered market, a caravan yard with
  camels. The wall and its gates belong here (adobe is style 0 today).
- **Snow**: a log and stone town in a valley, steep roofs, a great hall, smoke from every chimney, a frozen pond
  people slide on.

---

## 3. The building kit

### What exists and is used as it is
Timber house, barn, well, tent (the market's stalls), with their damage, soot, fire glow, ice, snow, rubble and the
Sword's cut (`wgsl/folk.js:1075-1296`). Far houses. Ground rows of nine kinds. Fences. Smoke.

**Step 1 builds the whole city from these four**, at their own sizes and at larger ones (a house's size is three of
its numbers, and the shader stretches the shape: `wgsl/folk.js:1106-1120`). It is a very big village, but it stands
in the right place with the right streets, and it proves the site, the pools, the waking and the far view before any
shader is written.

### New shapes (step 4)
All built in code, as every mesh in the game is (`gpu/folk.js:490-688`). No models, no pictures, nothing copied.

| piece | what it is | about how many |
|---|---|---|
| shop row | three or four shops under one roof, tall square fronts, doors and windows, an awning | 44 |
| two-storey house | a timber house with a second row of windows | 30 (with the plain houses) |
| hall and bell tower | a long hall, a square tower with an open top and a bell | 1 |
| windmill | a round tower and four sails that turn with the wind | 1 |
| water mill | a house with a wheel on the creek | 1 |
| warehouse | the barn's shape, longer, with a loading door | 6 |
| gate arch | two posts and a beam with a small roof | 2 |
| market stall | the tent today; later a frame with a striped cloth | 12 |
| boat | a hull and a mast, moored | 4 |
| well, fountain | the well today | 3 |
| smithy, inn, pens | houses and a barn with their own yards | 5 |

About 110 pieces. A row counts as one piece: one row of numbers, one question to the simulation, one square of fuel
(fuel squares are at most 24 by 24 m, `gpu/sim.js:1013-1034`, which is why a row is at most four shops long).

### How they are drawn cheaply
- **Their own mesh and their own shader, made at loading, beside the village houses' shader and not inside it.** The
  village houses' shader is not touched, so a village frame costs exactly what it costs today, and the city's shader
  can be measured on the phone by itself, with a switch to turn it off. It uses the same bindings as the houses
  (one buffer of numbers, two textures: `gpu/folk.js:827`): no new texture, no new binding.
- **One draw call per shape**, each over only that shape's part of the mesh: about 8 more draw calls in the city.
  (Today every house runs the whole houses' mesh through the vertex shader and folds most of it away,
  `wgsl/folk.js:1105`. With 110 pieces and a bigger mesh that would be mostly wasted work.)
- **The vertex shader stays small**: the houses' own (about 55 lines, `wgsl/folk.js:1096-1151`) and five lines that
  turn the sails. No loops, no arrays.
- **Nearest first.** The pieces are sorted front to back every half second, so a street of buildings one behind
  another does not shade the hidden ones.
- **Far off**, a piece is a far house: 24 triangles in the existing far-house draw call. A row is a long one, the
  tower a tall narrow one. To leave the far-house shader alone, new shapes borrow the colours of the timber house
  and the barn there.
- **Pools.** Houses 96 to 160 (`folk.js:72`), the probe 384 to 448 points (`wgsl/sim.js:2833`). These are numbers,
  not changes of shape. A piece further than 250 m from the player is stepped every fourth frame.

### Damage, destruction, rebuilding
- **Damage and destruction are what houses have today**, piece by piece: fire, crush, wind, pull, ring, bolt, ice,
  the Sword (`folk.js:910-957`). Each shape gets its own strength in a small table: a stall falls to a wind of
  18 m/s, a shop row at 42 as houses do, the tower stands to 55.
- **Fire spreads along a street** by itself: rows touch, their fuel touches, and the simulation carries fire through
  fuel.
- **The people indoors.** A piece holds one or two people who are not in the streets. When it burns or breaks they
  run out. So harming a building always shows people.
- **Rebuilding is new.** When a quarter is calm again, builders walk to a damaged piece with timber on the shoulder
  (a pose and a load that exist) and hammer at it (the chopping pose). While they work, the piece's damage number
  falls, about 1 % a second for each builder, and the shader's own damage shape runs backwards: the walls stand up,
  the roof rises. A burnt piece is cleared to rubble first, then raised. A street takes five to ten minutes. The
  player's rewind still mends at once (`folk.js:937-938`), fast-forward time makes the builders quick, and a bloom
  nearby trebles their pace.
- **Kept for the session**, as villages keep theirs. The menu's reset puts the city back (`folk.js:315`).

---

## 4. The people

### How many
| | today, a village | the city |
|---|---|---|
| live there | 22 at most | about 320 |
| in the streets at once, best quality | 14 to 22 | about 200 |
| fully simulated | all | 64 at most, the nearest |
| the cheap crowd | none | up to 136 |
| when the phone is short of time | | 150, then 120, then 80 in the streets |
| animals in the streets | 3 to 7 in a pasture | about 16, and the common's flock |

The creatures' pool stays at 256 (`folk.js:72`). Near the city the wild herds are held to two (they are five at most
today, `folk.js:150`), so the pool is the city's.

### Full simulation near, a cheap crowd far
One kind of record, two ways to step it.
- **Awake** (the nearest 64, within about 70 m of the player, and anyone a power touches): exactly a villager today.
  A question to the simulation each frame, a body in the fields, senses, awareness, blame.
- **Crowd**: the same record with a flag. It walks its route along the streets and that is all: a few sums a frame,
  no question to the simulation, no senses. It is drawn by the same people's draw call, with a coarse figure of about
  180 triangles instead of 720 (as far animals already have a coarse one, `gpu/folk.js:383-386`), posed every second
  or fourth frame (far people are already posed every other frame, `gpu/folk.js:699`).
- **Changing over** is setting the flag: a crowd person within 70 m of the player becomes awake where it stands; an
  awake one beyond 90 m, calm and on its feet, becomes crowd. Nothing is made or thrown away.
- **Streets as a net.** About 60 points (crossings, gates, corners of the square, doors) and the street pieces between
  them, with a table that says, from any point, which way to go for any other. Worked out once with the plan. A
  walker keeps to one of four lanes, so walkers do not walk through houses or, mostly, through each other.
- **How the crowd knows what happens**, without senses of its own:
  - every power goes through the one door (`folk.js:570-653`); the door wakes the crowd people within the power's
    reach, so those at the place it happens are fully simulated from then on;
  - beyond the 64, the rest answer by a simple rule: walk fast away along the streets from harm, stop and turn toward
    something strange;
  - the pieces' own questions to the simulation tell the city where there is fire, flood or ice, and crowd people
    near such a piece are woken;
  - what the player is, the crowd learns as villagers do: those who saw tell those near them (`folk.js:119`).
- **At most 48 figures are posed in a frame**, the nearest first, the rest in turn.

### What makes them alive

**A city clock.** There is no night in the game, so the city has a day of its own doings, about eight minutes long,
marked by the bell:
1. Morning: stalls open, porters carry from the quay, water is fetched.
2. Market: the square is full.
3. Noon: three strokes of the bell; people rest by the well, the streets thin.
4. Work: the smith, the builders, the fields, the mill.
5. Evening: children play, people walk on the quay.
6. Quiet: most are indoors, about 40 % in the streets.

The sun does not move. The player hears and sees the time pass in what people do. Coming back, the city is never
doing what it was doing.

**Jobs.** A job is a number on a person that picks where they go and what they do there. All of them use poses and
loads that exist unless marked new.

| who | what they do |
|---|---|
| stall keeper | stands at a stall, arms folded or hands on hips; turns to passers-by; waves the player over |
| shopper | walks stall to stall, stops a few seconds at each, carries a basket (the bucket) or a jar |
| porter | carries a load on the shoulder from the warehouses to the market and walks back empty |
| water carrier | well to homes with a bucket |
| smith | hammers (the chopping pose; the axe is the hammer) |
| gardener, farmer | hoes in the gardens and the fields |
| fisher | on the quay, hauling (the gathering pose), or watching the river, hands behind the back |
| builder | carries timber to a damaged piece and hammers at it |
| the watch | spears at the gates and the hall, a pair walking High Street in step; archers with them |
| elders | stand in twos and threes by the well and talk (new pose: small movements of the hands) |
| children | tag on the square, hopping, following the dog, first to run to the player |
| herder | drives six sheep through the West Gate to the pens at market time |

**Animals in the streets.** Sheep and goats in the market pens, horses tied at a rail (they rear when frightened
already, `folk.js:132`), a flock of eight pigeons on the square that goes up in a burst when the player or a child
runs at them and comes down again (birds exist, `folk.js:95`), and a dog or two that follow the children and run up
to the player. The dog is the wolf's shape, smaller, with its own colours and manners; not checked: that the animals'
table takes a new kind without a change to their shader.

**Small scenes.** Short written pieces for two to six people: where each stands, which pose, how long. At most three
at once, only among the awake.
1. Haggling: two at a stall, hands moving, one walks off, comes back.
2. Tag: one child runs, three chase, they swap.
3. Two neighbours talking over a fence; they stop and look as the player passes, then go on.
4. The watch changes: two march to the gate, two march away.
5. A porter drops his load and stoops to pick it up (more often when the player's wind gusts).
6. The herder and the sheep.
7. The ring dance on the square (festive).
8. The vigil (mourning).
9. The queue at a doorway of space (when they have grown curious).
10. Children running under the flying player.

**Greeting the player.** Villagers turn and wave within about 10 m today (`folk.js:1257-1361`). In the city:
- **The crowd parts.** Walkers steer round the player: by 3 m when calm, 7 m when the player's sword is out, 12 m
  when the city knows and fears them. Walking into the market, the crowd flows round the player every second. This
  one rule does more than any other to make the player feel among people.
- **Heads turn.** About four in ten of those within 12 m look at the player for a second or two as they pass.
- **By what the city thinks of the player** (the memory, part 5):
  - a stranger: glances, a few waves, children stare and follow at 8 m;
  - known and liked: waves from 20 m, children run up, stall keepers call, a few people walk along behind;
  - known and feared: the crowd keeps 12 m off, people step into doorways as the player passes, two of the watch
    follow at 15 m;
  - known and hated: the watch comes at the player as armed villagers do today (`folk.js:1515-1621`).

---

## 5. The interactive nature

For each power: what is there today (with the line), and what the city adds. "Sees" means within a second or two.
Nothing here changes the owner's rule of blame: a person blames the player only for what they perceived the player
do.

### Wind
- Today: knocks people down by their kind's strength (a villager at 20 m/s, a child at 14: `folk.js:83-84`), breaks
  houses over 42 m/s (`folk.js:910-957`).
- The player sees: every awning and stall cloth streams; people lean into it with a hand on the hat (new pose); the
  windmill's sails spin with the wind's speed and turn the other way when the wind is turned; over 18 m/s the stalls
  go over and the square empties; **over 25 m/s the bell rings by itself**. Children run with a light wind, laughing
  by their hopping.
- Smoke leans with the world's wind today. To make every chimney lean with the player's own wind, each plume would
  carry the wind its house reads; a small change to the smoke's rows. Worth doing in step 3; not needed before.

### Water
- Today: rain sends people indoors (`folk.js:630-635`); water puts out a burning person; people wade and swim.
- A shower: within two seconds people run for the eaves with an arm over the head (new pose), stall keepers stay
  under their cloths, the square is nearly empty in ten; children come out and hop in the wet. When it stops the
  doors open and people look up.
- A flood: the ground is level, so the water lies in the streets and drains slowly to the river. People wade away
  from wet quarters to dry ones (the pieces tell the city which are which).
- **Water on a burning house** puts the fire out in the simulation, as now. Those who saw the player do it cheer
  (wave and hop), and it is the best deed the city knows.

### Fire
- Today: a house with fuel burns, the roof falls; people catch fire, run, hide; a village that saw the player do it
  is angry and its armed come at the player (`folk.js:581-653`, `910-957`, `1515-1621`).
- The player sees, within a second of a piece catching: **the alarm, the bell rung fast**; the market empties away
  from the fire; and the nearest six to ten people run not away but to the well or the quay with buckets, and back
  to the fire: **a bucket line**. A child in fear runs to the nearest grown-up and stays by them.
- The line's water is real if the folk may borrow one of the simulation's eight brushes when the player's powers
  leave two free (slots 1 to 7 are for taps and strikes: `src/game/powers.js:128`). If that proves awkward, the line
  slows the piece's damage instead. The builder decides in step 3.
- After: black shells, people standing before them hands on hips, then the builders.

### Ice
- Today: people freeze where ice grows, walk slowly on ice, houses glaze, snow lies on roofs (`folk.js:960-1068`).
- A cold snap: people fold their arms and stamp; **every chimney in the city smokes harder** (a number in the smoke's
  rows), seen from far off within seconds.
- Ice on the square: **children run to it and slide**; grown-ups walk carefully and now and then one sits down hard
  (the knock-down that exists, harmless).
- The river frozen at the quay: when calm, people walk out on it.
- A wall of ice across a street: walkers stop, stare (the puzzled state exists), and go round by the lanes.

### Storm and lightning
- Today: a bolt strikes the tallest thing near its aim, by the land's height and the trees' crowns
  (`powers.js:428-446`); a strike damages a house; lightning is not blamed on the player unless they have been seen
  to have powers (the owner's rule).
- **The bell tower takes the bolt and the bell rings.** The tallest-thing search is on the page, so buildings can
  count by their height with a few lines there. People duck (the cowering pose exists); horses rear.
- As a storm builds: people hurry, not run, for home; the streets empty in about fifteen seconds; the watch stays at
  the gates.
- **The city reads the weather.** The squall that comes every five minutes (`main.js:60-74`) is known a little ahead:
  twenty seconds before it the bell strikes twice and the stalls are covered. The player learns to read the city.

### Mist
- Today: people are puzzled; mist takes nine tenths of what they see (`folk.js:117`).
- People slow and stop at corners, hands out; the bell tolls slowly as a fog signal; children play hide and seek.
- **What the player does in mist is not seen**, so it is not blamed: the awareness rule already does this.

### Bloom
- Today: everything grows back, even burnt trees.
- Gardens and the market's flower stall burst into colour (the garden rows' strength); people stop and stoop to pick
  (the gathering pose); children run in.
- **A big bloom on the square starts a festival**: the ring dance, a tune, more people out.
- Bloom on a burnt quarter: the builders work three times as fast. The city takes heart.

### Gather and the black hole
- Today: a gather drags people and pulls houses apart; the black hole swallows people for good and the count falls
  (`folk.js:1150-1153`; HANDOVER.md on the stronger Gather; `powers.js:90`).
- A gather: stall cloths stream toward it; people lean away from the pull and struggle off (new pose), those in its
  middle are dragged as now; roofs strip; the bell clangs.
- The black hole: the pieces in its reach come apart and the people in it are gone. **Afterwards the city mourns**
  (below): people stand round the hole's rim looking down, the bell tolls once for each one lost.

### Time
- Today: slow time slows a person; rewind mends a house; rewind does not bring back the swallowed or the cut
  (`folk.js:937-938`; `folkcut.js`).
- Slow: the street moves slowly, and **the bell's note drops**. Stopped: people hold mid-step, pigeons hang in the
  air.
- Fast forward: the market day races, and **builders rebuild in seconds**.
- **Rewind a burnt house while people watch**: it stands again; they stare, then cheer. The second-best deed.
- Rewind after the black hole: the houses stand, the people stay gone, the mourning stays.

### Space
- Today: creatures are carried through doorways; a blink or a step through one, seen, is proof of what the player
  is (`folk.js:123-124`).
- A doorway across High Street: walkers whose way crosses it come out of the other one and look about, bewildered.
- **Left standing between the market and the quay, people begin to use it** after a minute, if the city is not
  afraid: a queue of five to eight, stepping through one by one. Children dare each other through and back. If the
  city is afraid, walkers keep 15 m off and one of the watch stands by it.

### The Sword
- Today: cuts people (gone; two halves lie ten minutes), houses (two halves, then rubble) and thrown things; "They
  saw your blade cut." (`folkcut.js`; `folk.js:123-124`).
- A drawn sword in a crowd: **the crowd opens to 7 m round the player** at once.
- A cut: the alarm; everyone off the streets in ten seconds; **the watch comes as a body**, six to ten together from
  the hall and the gates, not one by one.
- Afterwards people keep 8 m from what lies in the street, heads down.

### Flight
- Today: seen more than 1.5 m off the ground for a second, it is proof (`folk.js:118`, `123`).
- Take off in a street: **heads turn up in a wave through the crowd** as the player passes over; arms point (new
  pose); **children run along below**.
- Land on the square: the crowd draws back into a ring about 8 m round; if the city likes the player it closes in
  slowly to 3 m, the children first.

### The chains
- Fire, the bucket line, the player's Water, cheers: the city is grateful.
- A storm's bolt on the tower, the bell, a roof alight, the storm's own rain slowing it.
- Water on the square, then Ice: a rink, and the children come.
- Ice on High Street, then Wind: people slide down the street.
- Wind on a fire drives it along a row (the simulation does this); the alarm quickens.
- Mist, then anything: harm with no one to blame. The city is afraid and not angry.
- Fire, then Bloom: gardens back, builders at treble pace, mourning turns toward gratitude.
- The black hole, then rewind: the houses return, the people do not.
- A doorway and the crowd: a short cut that people take.
- Fast-forward time on a ruined street with builders at work: it rises as the player watches.

### The city's moods and its memory
The city record holds five numbers, each fed by what its people perceived and each fading with time. The strongest
is the mood. Fear and anger are the villages' own (`folk.js:1655`), added up over the quarters.

| mood | what brings it | what the player sees and hears |
|---|---|---|
| calm | nothing | the clock, the jobs, the hum of the market |
| festive | a big bloom on the square, high gratitude, or the fair that comes round by the clock | the ring dance, a tune, children everywhere, nearly everyone out |
| afraid | harm seen or felt | the streets empty as people run indoors and hide (as villagers do, `folk.js:1257-1361`), the bell rung fast, the watch out, **the hum falls silent** |
| mourning | a person swallowed or cut | a slow toll, people gathered at the place, nobody greets the player, work stops for a while |
| grateful | a fire put out, a house mended, a storm turned away, seen done by the player | waves from afar, a few who follow, children close |

**Memory.** The record keeps, for the session, as villages keep theirs: the deeds seen (fires put out, pieces mended,
people lost, pieces destroyed), whether the city knows what the player is and how it learnt, and one number from
hated to loved worked out from the deeds. That number sets the greeting (part 4) and a line of news on coming back:
"The city remembers the fire you put out." or "They have not forgotten the hole." Harm weighs more than help, and a
life lost weighs most: the city can forgive a burnt street that the player helped mend; it does not forget the
swallowed.

---

## 6. Sound

As cheap as today's: voices built once on the first tap, then only changes of gain and pitch
(`sound.js:51-77`). No recordings.

| sound | how | cost |
|---|---|---|
| the market's hum | one new voice: the shared noise through two band filters (about 450 Hz and 1.8 kHz), their gains wandering; as loud as the number of calm awake people within 60 m | two filters and two gains, once |
| the bell | the bell that exists (`sound.js:177`), at a low note; quieter with distance, heard to 2.5 km | none new |
| its patterns | the hours (slow), the squall's warning (two strokes), the alarm (fast), the toll (one every four seconds), a gale (ragged), in slow time (lower) | a few numbers |
| the smith | the existing "tap" in the hammer's rhythm, within 50 m | none new |
| pigeons going up | three soft taps | none new |
| the fair's tune | the bell's voices played softly as notes, two a second, five notes of a scale, within 80 m | none new |

The most telling sound is a silence: when the city is afraid, the hum stops within a second.

The page tells the sound what it hears each frame (`main.js:608`); the folk add two numbers, the crowd's loudness
and the bell's next stroke.

No voices for people or children: a made-up voice would sound wrong, and recordings are assets with rights.

---

## 7. Cost

These are estimates from the code and from the newest phone report. Steps 1 and 2 each end with a measurement on
the phone; the caps below are set from that, not from this table.

### Each frame, standing on the square (the worst place)
| | today (phone-426, a village) | the city | how it is held |
|---|---|---|---|
| page: the folk's step | 0.75 ms | about 1.1 ms | 64 awake at most; the crowd is a few sums each; far pieces every fourth frame |
| page: filling rows | 0.25 ms | about 0.5 ms | crowd rows beyond 150 m every other frame |
| page: posing figures | about 0.1 ms | about 0.4 ms | 48 poses a frame at most |
| **page, all the game** | **3.47 ms** | **about 4.5 ms** | the rule is under 5 ms |
| draw calls | 52 | about 61 | one for the coarse figures, about 8 for the city's shapes |
| triangles | 355 thousand | about 450 thousand | coarse figures; one shape's triangles per piece |
| render passes | 4 | 4 | none added |
| textures and bindings | | none added | the houses' bindings |
| the picture's pixels | 8.99 ms at full clock, 0.75 MP | about the same, perhaps less | buildings are drawn before the land and hide it; no grass grows in the city; pieces sorted nearest first |

### Away from the city
Out of reach: seven more entries in the list of villages, and nothing drawn. In far reach: about 110 far houses, 60
ground rows and 14 plumes more, in draw calls that exist. No more draw calls, no more passes.

### What the governor thins first
1. **The far knob, as now** (`knobs.js:56-58`): the city's far houses, ground and smoke shrink with the villages'.
   People are drawn to 600, 450, 300 m, so fewer of the crowd are drawn.
2. **New: the crowd's own valve.** The governor steers on the graphics chip's time; the city's risk is the page's
   time. The folk's step is timed already (the phone report prints it). When it runs over its share, the caps step
   down: the crowd 136, 86, 56, 16; then the poses a frame 48, 32, 24; last the awake 64, 48, 32. They step up again
   when there is room. An apply sets numbers only, as the rule for knobs says (`knobs.js:3`).
3. Then everything else as today.

### At loading
| | |
|---|---|
| planning the city | a few milliseconds beside 0.1 to 0.2 s for the world's villages (NOTES.md 1645) |
| the ground under it | one test per cell near the site; nothing measurable beside the map-maker's seconds (NOTES.md 916-966) |
| step 4's two shaders (the city's and its twin for the Sword's cut) | not known on the phone; to be measured. Made at loading, never in play (`tools/tests/no-compile.js`) |
| meshes | about 100 kB |
| first waking | a quarter at a time; fuel is laid 64 squares a frame already (`folk.js:319`); the new code paths are run once behind the loading screen, as the village's are (`folk.js:300-306`) |

---

## 8. The order to build it in

Every step ends with: `node tools/bench-dry.cjs check` ending "errors: none"; `tools/tests/no-compile.js` (no
pipeline after loading); `tools/tests/bare-device.js` (`?bare`); and the owner's phone report with the city in view,
compared with one taken just before the step.

### Step 1: the city stands
The owner opens `?place=prairie&at=city`, or walks down the creek: a town of about 110 buildings in village shapes on
the river plain, its streets, square, fields and road, smoke over it, far houses from the air, and about 200 people
walking the streets and the road.

- Files: `src/world/places/prairie-world.js` (the site), `src/world/places/prairie.js` (the ground under it),
  `src/game/villages.js` (the city's plan and its quarters' layouts), `src/game/folk.js` (the quarters among the
  villages, the keep-out round, the road, the houses' pool, the crowd flag and its walk, fewer herds near the city),
  `src/gpu/folk.js` (the bigger pool, the coarse figure and its draw, the cap on poses), `src/gpu/wgsl/sim.js` (the
  probe's size), `src/main.js` (`at=city`).
- Risks: the ground change alters the built map near the site (it must not touch the home map, and coarse and fine
  must agree); the pools; a hitch as quarters wake; grass in the streets if the ground change is wrong.
- Tests:
  - new `tools/tests/city-site.mjs` (node): the site is level and dry, clear of the river and the creek, every piece
    passes the standing rule, and the plan is the same twice;
  - `tools/home-hash.mjs` (the home map unchanged), `tools/coarse-match.mjs`, `tools/tests/maps-stats.mjs`;
  - new `tools/tests/city-view.js` with `tools/phys.cjs`: pictures from the bluff, from 300 m up and from the
    square; counts of draw calls, triangles, people awake and crowd; pipelines made after loading: 0;
  - `tools/tests/folk-cost.mjs` with a city awake: milliseconds a frame for 64 awake and 136 crowd;
  - `tools/tests/far-knobs.js`, `plants-draws.js`, `plants-alloc.cjs` (no more garbage a frame),
    `place-change.js`, `folk-act.js` and `folk-far.js` (the villages as before).

### Step 2: the city lives
The owner walks into the market: the crowd parts round them, heads turn, stall keepers wave, children follow, the
smith hammers, pigeons go up, the bell strikes and the square fills and empties with the clock; the hum is there.

- Files: new `src/game/city.js` (the city record: clock, jobs, the streets' net, scenes; kept out of `folk.js`,
  which is 1809 lines), `src/game/folk.js` (a calm person asks the city what to do; changing between awake and
  crowd), `src/gpu/folkpose.js` (new poses: talking, pointing, an arm over the head, a hand on the hat, leaning
  from a pull, a bow), `src/audio/sound.js` (the hum, the bell's patterns), `src/main.js` (what is heard).
- Risks: the page's time (this is where the 1 ms is spent); people stuck or walking through houses; the hum sounding
  like hiss.
- Tests: new `tools/tests/city-life.js`: after a minute of city time, how many are doing what, by job; every walker
  moved; nobody inside a building; at least three scenes ran; the crowd keeps its distance from the player.
  `tools/tests/folk-anim.js` and `folk-look.js` for the new poses. `folk-cost.mjs` again. The hum and the bell are
  for the owner's ear.

### Step 3: the city answers
The owner tries each power on the square and sees part 5 happen: the bucket line, the bell on the tower, the rink,
the queue at the doorway, the watch coming as a body, the builders, and the moods with their memory.

- Files: `src/game/city.js` (moods, memory, the answers, rebuilding, the bucket line), `src/game/folk.js` (the door
  passes each happening to the city and wakes the crowd in reach; strengths by shape; damage that can fall),
  `src/game/powers.js` (a tall building counts for a bolt; a brush lent for the buckets), `src/gpu/wgsl/folk.js`
  and `src/game/folk.js` (smoke that leans with the wind at its house: optional), `src/audio/sound.js` (alarm, toll,
  tune).
- Risks: breaking the owner's rule of blame; a city that is afraid all the time, or never; the borrowed brush
  getting in the way of the player's powers.
- Tests: new `tools/tests/city-act.js`, as `folk-act.js` is for villages: for each power a brush on the square, then
  within two seconds the counts of states, the mood and the bell's pattern; fire then buckets (the damage stops
  rising); rewind (mended, gratitude up); the black hole (the count falls, mourning). `folk-blame.test.mjs` and
  `folk-blame.js` extended to the city: mist and lightning are not blamed without proof. New
  `tools/tests/city-memory.mjs` (node): leave and come back, and the mood, the damage and the count are kept.

### Step 4: the city's own face
The owner sees the city as a city: shop rows with square fronts, two-storey houses, the hall and bell tower, the
windmill turning with their wind, the mill, the quay with boats, the gates.

- Files: `src/gpu/folk.js` (the city's mesh, its pipeline, its draws, the sort), `src/gpu/wgsl/folk.js` (the city's
  shader and its twin for the cut), `src/game/folkcut.js` (the Sword's cut on the new shapes),
  `src/game/villages.js` (the shapes in the plan).
- Risks: **the phone's compiler** (the lesson of sand and snow; the refused vertex shaders); Safari, untested; the
  Sword's builder is at work in the sword's files now, and this step changes `folkcut.js`, so it waits for that work
  to land. (Steps 1 to 3 keep clear of the clouds' and the Sword's files; they touch `src/main.js` in a few lines.)
- Tests: new `tools/tests/city-look.js`: each shape near, far, damaged, burning, iced, snowed on, cut;
  `tools/tests/still-ab.js` and `stage-times.js` with the city's shader on and off; the Sword's tests on houses;
  and above all the phone report before and after. If the phone says no, the city keeps step 1's shapes and loses
  nothing of its life.

### Step 5 (later): the other places
The desert's walled city and the snow's valley town: a site each, a table of shapes and jobs each, the same code.

---

## 9. Three questions of taste

1. **How does the city take the player?**
   Recommended: friendly and curious until wronged. It remembers, it can forgive what the player helps to mend, and
   it never forgets a life lost. The other way: wary from the start, the watch quick to come.
2. **Does the city mend itself?**
   Recommended: yes. When it is calm its builders raise what was broken over five to ten minutes, where the player
   can watch, and the player's rewind, fast-forward and bloom help. The other way: it stays as the player left it
   until the menu's reset, as villages do.
3. **Which city first, and its look?**
   Recommended: the prairie's river market town of painted timber and brick, with a bell tower and a windmill. The
   desert's walled city and the snow's valley town follow with the same code.

---

## What was not checked

- The phone's numbers since the sand and snow fault was mended: the newest report in the repository is build 426.
- Sites in the desert and the snow.
- That a dog can be a new row in the animals' table with no change to the animals' shader.
- That the folk can borrow a brush slot cleanly for the bucket line.
- What two more shaders cost at loading on the phone, and whether Safari accepts them.
- Whether "triangles are cheap on this phone" holds at 450 thousand: the report shows 355 thousand at a steady
  frame; the code's own note warns about tiny far triangles (`gpu/folk.js:383-385`), which is why the crowd has a
  coarse figure.
