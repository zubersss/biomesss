# The powers: a design for making each one its own

Written 2026-12-06 for the owner's request: "make the grass growing ability more powerful make it be able to
revive the dead and grow trees beyond normal height and taller grass and make every power more unique i feel like
they are very stale at the moment make them have more abilities or uses or physics playarounds".

This is a design only. Nothing in the repository was changed and nothing was run. Every fact about the present game
has its file and line. Ideas are my own or come from the game's own notes; no outside code is used.

Short names for files (all under /home/user/biomesss):

| short | file |
|---|---|
| P | src/game/powers.js |
| W | src/gpu/wgsl/sim.js (the simulation's shaders) |
| S | src/gpu/sim.js (fields and stages) |
| PL | src/gpu/plants.js (trees) |
| FL | src/gpu/flowers.js (flowers, giant flowers, grass on the CPU side) |
| PT | src/gpu/wgsl/painted.js (the ground's picture) |
| FK | src/game/folk.js (people, animals, houses) |
| FC | src/game/folkcut.js (what the Sword leaves of them) |
| SW | src/game/sword.js |
| M | src/main.js |
| T | src/ui/touch.js |
| PY | src/game/player.js |
| SO | src/audio/sound.js |

Left out on purpose: how the clouds answer each power (designed elsewhere) and the shape of the Sword's cuts (being
built now). Where a new thing needs something from them, the hook is named and nothing more.

---

## 0. What the game has today that this design builds on

**How a power reaches the world.** A power only writes "brushes": 12 numbers each (place, radius, kind, direction,
strength, mode, start of a stroke, height, and a last one) (P:61-69). There are 8: slot 0 is the power being held,
slots 1 to 7 are "pulses" that run on by themselves (a tap, a ring, a wind let go) (P:289-309). The simulation reads
kinds 1 wind, 2 fire, 3 water, 4 gravity, 5 ice, 6 strike, 7 rain from the sky, 9 bloom, 15 ring of force, 16 time
(P:61-62). Kinds 8, 10 to 14 and 17 up are free.

**The controls.** Ten powers on two pages of five buttons, and the Sword (T:23, T:59). One thumb pad: a tap under
240 ms is the quick form; held still it builds over 2.2 s; slid, the strength is how far the thumb has gone
(P:77-78, T:322-343). A size slider: 4 m to 50 m, and for the wide powers on to 1500 m and "whole map" (P:79-85).
Under the aim mark a line of text names the form in use (M:551, src/ui/shell.js:125). The Gather already goes on
building when held past full, and the meter round the pad runs on to 220 % for it (P:1015, T:453-457).

**Free room found (this is what makes the Bloom cheap):**

- The grass field `Gr` has four numbers a cell and uses one. The flowers stage writes it as
  `vec4f(grass, 0, 0, 0)` (W:2174). It is kept when the window moves (S:19) and is already read by the grass,
  the flowers near, the giant flowers, the particles and the ground's picture. **Three free numbers in every cell
  of the world, with no new texture.**
- The bloom brush's mode and its last number are written (P:1110-1111, P:1197) but the simulation reads only its
  place, radius, stroke and strength (W:405-410). Two free numbers on the brush.
- The report the simulation sends back each step about the player's spot has unused numbers (W:1602-1656: slot 13 has
  two, slot 15 is empty).
- A house's row for drawing has one unused number, the last (FK:1685-1688).
- The CPU can change one tree's size at any time (PL:838); this is how cut trees are hidden and put back
  (PL:1133-1164).

**Limits that bind (from NOTES.md 1946-1957 and the task):** the ground's picture already reads 16 of the 16
textures WebGPU guarantees; the ground stage of the simulation writes 4 of 4 storage textures (S:288-308); no
optional GPU features; nothing may cost more on an idle frame; a new cost on the phone needs a knob the governor
can turn. **Nothing in this design adds a texture, a simulation stage, or a button.** The few places where a
shader gains a line are named.

**Five rules for where new forms live.** Used the same way on every power, so that learning one teaches the rest:

1. **Hold past full: the power overdoes it.** The meter runs past 100 % as the Gather's does. (Bloom, Whirl, Heat,
   Freeze, Mist, Portal.)
2. **Hold, then slide: send what you built.** Only if the held form had built past full before the thumb moved; a
   thumb that slides at once still gives today's slid form. (Tornado, Gather.)
3. **Smallest size, held: the lasting thing.** As the Gather becomes the black hole today (P:1023-1026). (Spring,
   ball lightning.)
4. **Aimed at your own feet: the power acts on you.** (Bloom's beanstalk, wind jump, ice tower, mist cloak.)
5. **Cast with your feet off the ground.** (Bloom's seed.)

Each new form shows its name in the line under the aim the moment it begins, which is how the owner finds it.

---

## 1. BLOOM, in full

### 1.1 What it does today

Held: "Bloom" over the area; slid: "Wild growth", a strip from the aim outward; tap: "Burst of bloom", 0.7 s
(P:1109-1112, P:1197). It is a wide power: 4 m to 1500 m and the whole map (P:85). In the simulation the three
forms are one thing: a number `grow` at each cell (W:405-410). Where it is above nought:

- flowers rise to a patchy 0.5 to 1.4 and grass to 0.28 to 0.62 (knee to waist), in seconds (W:2146-2158);
- the ground's fuel returns, existing crowns regrow **to what the map gave them and no further**, char fades, the
  ground is wetted (W:1358-1367); marks heal: felled trees stand, trees the black hole took return, cracks close
  (W:1448);
- a tree cut by the Sword, a stump, or small plants it hid come back after 2 s of bloom at their foot
  (PL:1133-1158);
- it grows on sand, rock, snow, ice, burnt ground and streets, not on open water; on snow the frost takes it again
  once let go (notes/bloom.md; W:2161-2166).

What it cannot do today: no tree where the map had none, nothing taller than the map made it, grass capped at the
waist on purpose (notes/bloom.md: full height read as a pale disc from above), and it does nothing for people,
animals or houses (to the folk it is one of the things they never hold against the player: FK:37-38).

### 1.2 Its identity

**Life that overdoes it.** The verb is *overgrow*. The other powers move, heat, freeze or break what is there;
Bloom is the one that *makes more of the living*, and past a point makes too much: grass you cannot see over,
trees three times their size, houses wrapped in vine, the dead standing up. Its play is planting, raising,
mending, and climbing what you raised. Its weakness is its charm: everything it makes is fuel.

### 1.3 Exactly what "dead" there is in this game

| what | how it dies today | does anything bring it back today |
|---|---|---|
| a burnt tree | crown burns away, ground chars, trunk drawn as a black stump (PL:302-308) | Bloom and rewind, by a plain fade (W:1363-1365) |
| a felled tree | the mark "flat" over 0.5 (PL:333), from a great Gather, a crush, the lift | Bloom (W:1448), rewind |
| a tree the black hole took | the mark "taken" (PL:365-370) | Bloom (W:1448), rewind |
| a tree the Sword cut | its size set to 0, a stump left (PL:987-1012) | Bloom after 2 s, rewind after 1 s: it pops back (PL:1133-1164) |
| grass and flowers | mown, scorched, frozen, torn out (W:2061-2145) | regrow in about 150 s; Bloom in seconds |
| a person or animal knocked out | hp at 0: it lies 25 to 40 s with stars over its head, then gets up with a third of its hp (FK:1137-1149, FK:1500) | only time |
| a bird at hp 0 | taken out of the world (FK:1253) | nothing |
| a person or animal the black hole swallowed | marked gone, the village's remembered number of people lowered (FK:1150-1153) | **nothing** |
| a person or animal the Sword cut | taken out as a swallowed one is; the halves lie 600 s (FC:37); rewind only fades the halves (FC:701) | **nothing** |
| a house burnt, broken, or cut | damage, burnt, char; a cut house is rubble after 8 s (FK:910-957) | only rewind mends (FK:938) |
| a burnt village | its houses as above, its people fled or lost; the village remembers anger and wrongs (FK:728) | rewind for the houses; nothing for the people |

So "revive the dead" has real work to do in the last five rows, and can look far better in the first four.

### 1.4 The new abilities

#### A. Overgrowth (the heart of it)

- **Trigger.** Hold Bloom past full. A new number `over` builds from 0 to 1 over 6 s, exactly as the Gather's
  `might` does (P:1015). The line under the aim reads "Bloom", then "Overgrowth", then "Overgrowth: full"; the
  meter runs on past 100 %. The brush's free last number carries `over` to the simulation.
- **Seen and heard within a second or two.** The waist-high grass keeps rising: by half way it is over a person's
  head, at the full it is canes 4 m tall, darker and thicker, with no pale seed heads. Every tree in the area
  swells and climbs (see B). A slow creak and a rising rustle, deeper as it builds; motes stream upward the whole
  time (they are born at the growing front today: W:1835).
- **What it does to the world afterwards.** See 1.5 (giants) and 1.6 (tall grass). It stays until burnt, mown,
  torn out, frozen, or rewound. Grass that is destroyed and regrows by itself comes back at its normal height:
  overgrowth is only ever made by the power.
- **How it is carried, and the cost.** The flowers stage, which already writes `Gr`, writes `over` into the second
  number of the cell (W:2174) and lowers it whenever it lowers the grass. The grass stage already reads that very
  texel (W:2333-2458): height becomes `0.20 + 1.45 x tall + 2.6 x over` metres (today's line: W:2409), width up by
  a half, seed heads off above 0.3. The ground's picture already reads `Gr` where it lights standing grass
  (PT:757, PT:811) and deepens the green there. In the ground stage the fuel that bloom restores (W:1362) is
  allowed up to 0.8 higher by the brush's own `over`: no new texture read. **No new texture, stage or binding
  anywhere.** Idle frame: nothing. While casting: the same cells the Bloom works today. Drawing: the same number
  of blades, taller. My guess for the phone: standing inside a full cane brake and looking along it, 0.5 to 1.2 ms
  more in the grass pass; elsewhere nothing. The governor's plants knob thins blades as it does now.
- **Size.** Full overgrowth at any size up to 1500 m. Over the whole map it is capped at half (grass about 2.9 m,
  trees twice their size) until the phone has been measured; the cap is one number.
- **Files.** P (the build, the hint, the meter), W (flowers stage, grass stage, three lines in the ground stage),
  PT (two lines), SO (one voice), M (feed the voice: M:602-606 feeds only powers 0 to 3 today).
- **Risk.** Fill cost on the phone (measured in batch 1's tests). The fuel field going above 1: every reader of
  it has to be checked (the ground's picture, the fuel under houses W:2891-2905, the flames). The view from the
  ground: see 1.6.

#### B. Giant trees

- **Trigger.** The same hold. Nothing else to learn.
- **How tall.** Up to three times the tree's own size: `size x (1 + 2 x over)`. The game paints its woods from afar
  as trees 11 m tall (PT:1008), so a full giant stands about 33 m: higher than the lift's ceiling of 18 to 28 m
  (M:477-481). A tree grows the whole way in about 8 s.
- **How drawn.** By the tree's own size, which the CPU can set (PL:838). The CPU keeps a short list of "overgrown
  places" (at most 32: centre, radius, how far overgrown, in world metres) and raises the size of the trees inside,
  nearest the player first, at most 48 trees a frame: the wood rises outward from where you stand, as a wave.
  Because it is the real size, everything follows without a shader change: the near and far shapes, shadows, the
  Sword's cut pieces (PL:559-600 are made from the same shader text), the leaning in wind. After the window moves,
  the sizes are put back from the list, as cuts are (PL:1237). Trees too far to draw one by one are painted from
  the crown field (PT:980-1015); the painted height there takes `Gr`'s overgrowth, which that shader already reads.
  **The trees' vertex shader does not grow by one line.**
- **How they collide.** Today no tree stops the player (nothing in PY or M does it; only the Sword's aim knows
  trunks, SW:1321-1364). A trunk 40 cm thick that you pass through is forgivable; one of 1.5 m is not. So a tree
  over 1.8 times its size pushes the player out of its trunk, the way houses do (M:492), and a tree over 2.2
  times can be **stood on**: coming down onto its crown from above, the floor is the crown's top (the hook is
  where the Sword adds its floors today, M:464-471). Ways up: fly, the lift, an ice tower, the beanstalk (F
  below). From crown to crown of a full grove is a running jump.
- **Under wind.** A tree's lean is in proportion to its size (PL:353-355), so a giant bends as the tree it was,
  its top moving three times as far: in a gale the crowns of a grove swing by metres. Standing on a crown is
  only possible while the wind at the tree is under 15 m/s; above that you are shaken off. A great Gather, a
  tornado or a crush fell it like any tree (the same mark), and it lies 30 m long.
- **Under fire.** The crown that bloom restores (W:1363) is allowed up to twice the map's own under full
  overgrowth, so a giant's crown burns about twice as long and feeds the fire twice as much: a giant alight is a
  torch seen from far off, and leaves a giant black snag. (The readers of the crown number must be checked for
  values over 1: PL:303-308, PT:410-414, PT:996.)
- **Under lightning.** A bolt picks the tallest thing by a score in which a crown counts 9 (P:432-471, P:330-335,
  from the map as built). The crown's score is multiplied by the tree's present size. **A giant is a lightning
  rod**: plant one beside a village and the storm strikes the tree, not the roofs. Then it burns.
- **Under the Sword.** The cut itself belongs to the Sword's builder. The hook: one function,
  `plants.sizeAt(x, z)`, that the trunk capsules (SW:1321-1364) and the cut height use, so that a giant is cut
  as a giant. A felled giant's top is a far bigger falling piece.
- **Cost.** GPU: none new; more pixels covered near a grove (my guess: 0.3 to 1 ms standing inside one). CPU: at
  most 48 small buffer writes a frame while a wood is rising, nothing after.
- **Files.** PL (sizes, the list, the push-out, the crown floor, `sizeAt`), P (score of a strike), M (two hooks), PT
  (painted height).
- **Risk.** The camera inside a giant's crown (the pine already draws its boughs in for an eye inside it:
  PL:320). A tree three times the size shows its triangles at arm's length; if it reads badly, cap at 2.5.
  Collides with the Sword builder's work in PL: do this part after the Sword is merged.

#### C. Reviving the dead

- **Trigger.** Bloom over the dead thing: any form, held about a second. No new gesture.
- **Trees.** They already come back; they will now *grow* back. A burnt tree greens from the foot upward (the
  shader already has a number for how alive the crown is, PL:308; leaves at each height appear as it passes
  them). A cut tree climbs out of its stump over 1.5 s (six steps of size through PL:838) with its creak. Felled
  trees stand as today.
- **The knocked out.** Half a second of bloom on a creature that lies knocked out (FK:1137-1149) and it wakes at
  once with full hp and its char gone, flowers round where it lay, rising as it does today (animals fore legs
  first, FK:1262). Any hurt creature standing in bloom heals a quarter of its hp a second.
- **Those the Sword cut.** A second and a half of bloom over the halves (FC): flowers come up through them, the
  halves fade as they do under rewind (FC:701, the same number), and the creature stands up out of the flowers
  on that spot, whole.
- **Those the black hole swallowed, and birds.** There is no body. The game keeps a list of "the lost" (at most
  64: what it was, its village or herd, its home spot), filled where they are taken out today (FK:1150-1153,
  FK:1253). Bloom held 2 s over a village's ground, or a herd's, brings its lost back one every half second, each
  rising out of the ground among flowers by its own door; a bird flies in. The village's remembered number of
  people is put back (FK:1151 lowers it).
- **Houses, and a burnt village.** Three seconds of bloom on a burnt, broken or cut house and it grows back over
  4 s: the black beams green from the ground up, the roof rises, and it is whole again but **a living house**,
  moss on the roof and vine on the walls (the free number in the house's row, FK:1685-1688, tells the house
  shader how green). A living house holds half the fuel (W:2891-2905) and is harder to break. Bloom a whole burnt
  village from the middle with the size slider wide and you watch it come back house by house and person by
  person.
- **What the folk make of it.** A new thing told to them through the way they already hear of events (FK:570):
  "revived". The one brought back is dazed for a few seconds; the village's anger at the player (FK:728) falls and
  the wrong done to that one is struck out. Bloom becomes the power you say sorry with.
- **Cost.** All on the CPU, a few dozen checks a frame while Bloom is held, nothing otherwise. One number in the
  house shader.
- **Files.** FK (wake, heal, the lost, houses, the event), FC (halves), PL (growing back), the house's shader
  (green), SO (a soft bell for each one that stands up: SO:172-177).
- **Risk.** Taste (question 1). FC and PL are in the Sword builder's hands now: after the merge.

#### D. Far stronger growth (small things that add up)

- **The burst rolls out.** The tap is a 0.7 s pulse over the area today (P:1197). It becomes a wave: it starts at
  a third of the area and its edge runs out to two and a half times it in 1.5 s. You see a ring of green travel
  over the land. (A pulse can already change as it runs, P:301-309; this adds a growing radius.)
- **It grows on after you let go.** A held Bloom let go at full keeps growing for 6 s and creeps a fifth wider, as
  a wind let go blows on today (P:1207-1210).
- **Water and time feed it.** Wet ground already helps flowers (W:2146-2158). The build of `over` is twice as
  fast on wet ground and runs at the pace of time where it stands (P:339-355), so rain first, or Fast forward on
  top, makes a jungle in a quarter of the time.
- **Hardy.** Overgrown plants last four times as long against frost (one factor at W:2161-2166): a garden in the
  snow that stays for minutes.
- **Cost.** None to speak of. **Files.** P, W (one factor). **Risk.** None beyond tuning.

#### E. Wild growth becomes the Hedge (and the fuse)

- **Trigger.** The slid form, as today. Slid past six tenths the strip is overgrown at once, with no waiting:
  the line under the aim reads "Hedge".
- **Seen.** A wall of canes 2 to 4 m tall and a few metres thick runs out from the aim, up to twice the area long.
- **Afterwards.** It slows walkers and hides what is behind it (1.6). It passes over houses and greens them. And
  it is a line of fuel from one place to another: light one end and the fire walks the hedge to the other. With
  wind behind it, it runs. **A fuse you draw.**
- **Cost.** None: it is A along a stroke. **Files.** P. **Risk.** None.

#### F. The beanstalk and the seed (the giant flower as lift and as parachute)

Giant flowers exist: dandelion 2.6 m, daisy 2.2 m, sunflower 4.2 m (NOTES.md 581-611; FL:21, FL:238), where the
map put them (W:2236-2323).

- **Beanstalk. Trigger:** Bloom with the aim at your own feet. A tap raises one giant sunflower under you to
  about 6 m; held, it keeps climbing while you hold, to 25 m at the full. **Seen:** the ground heaves, a stem as
  thick as a barrel carries you up on a head 4 m wide, swaying a little. **Afterwards:** it stands as a tower
  with a platform: a lookout, a way onto a giant's crown or a roof, a place to cast from. It burns, a gale or a
  crush breaks it, the Sword cuts it. At most 8 stand; the ninth makes the oldest wilt.
- **Seed. Trigger:** tap Bloom while your feet are off the ground. A giant dandelion seed opens over you: you fall
  at 2 m/s and go where the wind goes. **Afterwards:** this is what makes the Wind a way to travel: blow yourself
  across the valley, rise over a fire, go up a tornado. It ends when you land or tap again.
- **Giant flowers anywhere.** Under overgrowth, about one cell in fifty is given a giant flower of its own (the
  kind goes in `Gr`'s free fourth number; the giant flowers' stage already reads `Gr`), and all giant flowers in
  overgrowth stand up to four times as tall: sunflowers the height of a house.
- **Cost.** The beanstalks are a second small draw (at most 8) with the giant flowers' own pipeline; the seed is
  one more. CPU: the platform's height and the fall. Nothing idle. **Files.** FL, W (the giant flowers' stage: a
  few lines), M, PY, P. **Risk.** The stem sways in the shader while the platform is worked out on the CPU: keep
  a beanstalk's sway small. Eight spots of the folk's probe (W:2834-2888) are lent to the beanstalks so that fire
  and wind reach them honestly.

#### G. A forest in a minute (new trees)

- **Trigger.** Go on holding at "Overgrowth: full" on ground with no tree near: the line reads "Jungle". Saplings
  come up 6 to 9 m apart, skipping water, houses and steep ground, and are full trees in about 10 s; held on,
  giants. A 50 m area is about 160 trees in one cast of 20 s; three casts are a wood.
- **How.** The crown field itself is raised by the brush in the ground stage (W:1363 today only restores the
  map's own): so the new wood burns, is painted from afar as a forest (PT:980-1015) and hides the folk as woods
  do (FK:117), with no new field. The trees you see near you come from a pool of extra tree shapes (256 on the
  phone, 512 elsewhere) that the CPU places by a fixed pattern inside the overgrown places near the player; walk
  away and the pool is used elsewhere, come back and the same trees stand where they stood. Kinds by place:
  broad-leaved and shrub on the prairie, palm at damp spots and thorn on dry in the desert, pine in the snow.
- **Cost.** The same as walking into a natural wood of that size (my guess: 0.5 to 1.5 ms with 256 in view); the
  governor's tree knob covers them if they share the trees' draw path. notes/bloom.md says new trees were left
  out for cost: that is why this is batch 4, behind a measurement, and why the pool is small.
- **Files.** PL (the pool, the pattern), W (two lines in the ground stage), P. **Risk.** Cost; the Sword and
  the strike must know the pool's trees (the same `sizeAt` hook).

#### H. Set aside for later: seeds on the wind, roots that hold

Overgrowth creeping downwind when a strong wind blows over it; grass holding sand and snow against wind and soil
against a flood. Both fall out of the simulation and both make the flowers stage or the sand stage work in cells
that rest today. Batch 6, measured first.

### 1.5 Giants and the other powers, in one place

| power | what happens to a giant |
|---|---|
| Wind | its top swings three times as far, and shakes you off in a gale; a tornado or great Gather fells it; it lies 30 m long |
| Fire | burns twice as long, a torch; leaves a giant black snag; Bloom greens the snag from the foot up |
| Lightning | draws bolts from three times as far: a rod that guards a village, then a torch |
| Sword | cut as a giant (hook `sizeAt`); the top is a huge falling piece |
| Gravity | the lift cannot reach its crown (33 m against 18 to 28 m); the black hole tears it out like any tree |
| Ice | an ice tower beside it is the stair up |
| Time | rewind returns it to its own size; Fast forward makes it rise faster |
| Space | a Blink to a point in the air (M:563) puts you over its crown |

### 1.6 Taller grass: what it does

- **How tall.** From today's 0.2 to 1.65 m (W:2409) up to about 4.2 m at the full.
- **Walking.** In grass over 2 m you wade: top speed down by up to a third, as in shallow water (PY:76). A jump
  clears it, flying is free. The blades already part within 1.25 m of your feet and leave a trail (W:2422-2442):
  in overgrowth they part 2 m wide, so you walk in a green tunnel and leave a path behind you that others can be
  seen to have used. The player's grass height comes back in a spare number of the report (W:1602-1656).
- **Seeing.** The notes capped grass because head-high grass was "a wall from the ground" (notes/bloom.md). Now it
  is the wish, but the camera must not sit in a wall: blades also part round the spot under the eye, as they do
  round the feet (two spare uniform numbers and a few sums a blade).
- **From above.** The pale disc is gone because overgrown canes have no seed heads and the ground under them is
  painted deep green.
- **People and animals.** Woods already cut the folk's sight (FK:117). Overgrown grass does the same for any
  creature shorter than it, both ways: they lose you, you lose them. They move through it at six tenths of their
  pace. The CPU knows where from the list of overgrown places, and knows it has burnt from the char and fuel it
  already hears of at each creature (W:2834-2888). Hide in it, herd with it, lose a chase in it.
- **Fire.** More fuel: a cane brake burns about one and a half times as long and far hotter, and with wind
  behind it, it runs. The biggest fire in the game is a jungle you grew a minute ago. Burnt, it is gone, and what
  regrows is ordinary grass.
- **The Sword and the mower.** Where the Sword's scar lays the grass (tools/workflows/sword/DESIGN.md), the overgrowth is cut to
  nothing: a clean lane through the brake (one line in the flowers stage).

### 1.7 Best combinations

- **Rain, then Bloom:** twice the speed. **Bloom under Fast forward:** eight times.
- **Hedge, then a spark:** a fuse to anywhere.
- **A giant by the village, then a Storm:** the rod takes the bolts.
- **Seed, then Wind:** flight. **Seed over a fire:** a balloon.
- **Beanstalk, then Blink or a portal from the top:** a long way in one step.
- **Black hole or Sword on a village, then Bloom:** undo it, and be forgiven a little.
- **Jungle, then Gather:** a ball of leaves and blades the size of a hill; let go, it rains green.
- **Ice round a garden in the snow:** hardy overgrowth keeps it.

---

## 2. The other powers

For each: what it does today, the one idea that should be its own, new things with trigger, what you see and hear,
what it leaves, cost, files and risk, and its best combinations. "CPU only" means no shader is touched.

### 2.1 WIND

**Today.** Held: "Whirl", up to 50 m/s; slid: "Wind", a stream of 3 to 45 m/s; tap: "Gust", a push that travels
at 25 to 45 m/s with a ring of force ahead of it (P:978-981, P:1155-1206). Let go, a wind blows on for 8 s and a
whirl for 6 s (P:1207-1210). Over the whole map a whirl is one great storm (P:980). Wind carries sand, snow,
leaves, embers, spray and mist, lays grass and trees over, feeds fire, and pushes the player (PY:105, PY:168-169).
A whirl over water is a spout (W:306), over a fire a fire whirl (M:388-392), and its updraft lifts the folk
(W:2830) and, by the same upward pull, the player (PY:120).

**Identity: it carries.** Wind makes nothing and destroys little; it *moves what is loose to somewhere else*,
including you, the fire, the fog and the seed. Its play is steering and travelling.

**New 1. Tornado (the most telling).**
- Trigger: hold the Whirl past full: "Whirl" becomes "Tornado" (rule 1); then slide to send it walking (rule 2).
- Seen and heard: the column tightens and climbs, its roar drops in pitch; past the full it reaches twice as high
  and turns at up to 70 m/s. Slid, it leaves your hand and walks that way at up to 14 m/s for 12 s, leaning into
  its path.
- Afterwards: it takes on whatever it crosses, because the simulation already does that: a spout over water that
  rains out downwind, a dust devil over sand, a fire whirl over fire, a white column over snow. Houses break
  where wind passes 42 m/s (FK:910-957), trees come down, giants last longest.
- Cost: none. A whirl is four numbers the CPU already sets each frame (M:374-385); this moves them and raises
  them. CPU only.
- Files: P, M. Risk: the wind power owns whirl slots 0 and 3 only (M:370): one held and one walking at a time.

**New 2. Wind jump.**
- Trigger: tap Wind with the aim at your own feet (rule 4).
- Seen and heard: a thump, a ring of dust, and you are thrown 6 to 10 m up (by the size slider).
- Afterwards: a second jump from anywhere on the ground; with a stream slid afterwards you are carried on
  (PY:105 already pushes you). The way onto roofs, crowns and ice walls.
- Cost: none. CPU only. Files: P, M, PY. Risk: none; height is one number.

**New 3. Sails.**
- Trigger: none of its own. Things with area are carried properly: Bloom's seed (1.4 F), and, as a hook for the
  Sword's builder, the Sword's falling pieces (the wind at a spot is already known on the CPU, S: `windAt`).
- Seen: a cut tree top or a roof sailing away in a gale.
- Cost: none. Files: PY, (SW, a hook). Risk: none.

**Best combinations.** Tornado over a lake, then over a fire: it puts out what it crosses. Tornado over a burning
prairie: a walking fire whirl. Seed and Wind: flight. Wind behind a lit hedge. Wind on a soaked fog bank (2.7):
delivery. Two winds head on raise a wall of air between them (W:146-169): fog and embers pile up there.

### 2.2 FIRE

**Today.** Held: "Heat", from warming to 3500 degrees a second; slid: "Driven fire"; tap: "Flame"
(P:982-986, P:1155-1206). At most 50 m (P:85). Fire burns fuel, litter and crowns, wet ground is harder to light,
burnt ground regreens over minutes (W:1214-1311). Heat boils water to steam, melts ice and snow, burns off mist
(P:54-55), and fuses dry sand to glass above 1000 degrees (W:1379). A fire draws its own draft (S:802-803).

**Identity: it changes what things are.** Wood to char, sand to glass, water to steam, ice to water, a village to
a ruin. Everything else moves or shapes matter; Fire *transmutes* it, and then lives on without you for as long
as there is food. Its play is chain reaction and the forge.

**New 1. Firestorm (the most telling).**
- Trigger: hold Heat past full on ground that is burning: "Heat" becomes "Firestorm" (rule 1).
- Seen and heard: the air starts to run *toward* the fire from all sides, grass and trees lean in, the flames
  gather into a turning column, the sound goes from crackle to a steady roar.
- Afterwards: it is a fire whirl the fire made itself: it lives 8 s after you let go and drifts with the
  weather's wind, throwing embers that start fires where they land. It ends where the fuel ends.
- Cost: none: the CPU places a whirl that draws in (W:135-140 has that number) on the brush, and the code that
  turns a whirl on fire into a fire whirl (M:388-392) does the rest. CPU only.
- Files: P, M. Risk: it borrows a whirl slot; if a Tornado holds both, the Firestorm waits.

**New 2. Steam.**
- Trigger: none of its own: Heat held on water.
- Seen and heard: a hiss, and a fog bank grows over the boiling water and drifts off.
- Afterwards: the bank is a real one: it drains downhill, wets the ground, damps fires, hides you
  (W:1353-1355, FK:117). Fire on a lake makes the cover you sneak in under. Fire and Water make Mist.
- Cost: none: the CPU already knows the water's depth and heat at the aim (M:388 reads them) and already has the
  code that makes puffs (P:625 on). CPU only. Files: P. Risk: none.

**New 3. Glass that matters.**
- Trigger: none of its own: glass is made as today, by Heat or a bolt on dry sand.
- Seen: as today, a shine. What is new is what it does: glass is as slippery as ice under your feet (PY:88
  knows only ice today; the glass under the player comes back in a spare number of the report), and water
  poured on it does not soak away.
- Afterwards: fuse a bowl in the dunes, pour water, and the pool stays: an oasis you made, and Bloom will ring it
  with palms. Slide across the desert on a glass road. A slam, a gust or a strike shatters it, as they shatter
  ice today (W:288, W:864): for glass that is one new line in the ground stage.
- Cost: one factor where sand drinks water, in the water stage (to be checked: if that stage does not already
  read the field with glass in it, it is one more texture read there, well inside the limit). Files: W, PY.
  Risk: small; a lake that never drains keeps its tiles awake.

**New 4. The thermal.**
- Trigger: none: be in the air over a big fire (Bloom's seed, or flying).
- Seen: you rise on the fire's column. The simulation already works out rising air over heat for what floats
  in it (W:2526-2534); the player's report gets it in a spare number (W:1602-1656).
- Cost: none. Files: W (one number), PY. Risk: none.

**Best combinations.** Heat on a snow slope above a village: meltwater. Heat on an ice wall: a door. Driven fire
along a hedge. Firestorm in a jungle. Glass bowl, Pour, Bloom: an oasis. Steam, then Wind: fog where you want it.

### 2.3 WATER

**Today.** Held: "Pour" up to 50 m, "Rain" from the sky beyond (snow where it is cold); slid: "Surge", the water
driven as a flood; tap: "Burst" or "Cloudburst" (P:987-997, P:1155-1206). Rain eases off over 3 s (P:1223-1225).
Water flows, pools, soaks, freezes, boils, puts fire out, wets ground so it is harder to light, carries the
player (PY:93) and can be swum in (PY:72-73). The map has springs: four places at most that give water for ever
(S:794-799, W:806-812).

**Identity: it finds the way down, and it stays.** Every other power's work fades; water you pour is still there
an hour later, somewhere lower. Its play is plumbing the land: rivers, lakes, moats, floods.

**New 1. Spring (the most telling).**
- Trigger: hold Pour on the smallest size for 2.2 s: "Pour" becomes "Spring: opening", then "Spring" (rule 3, the
  very gesture that makes the black hole).
- Seen and heard: the ground darkens, water wells up and keeps welling after your thumb is gone; a steady
  bubbling.
- Afterwards: a spring that runs until you open another, rewind over it, or reset. Put it on a hill and you have
  made a river: it finds its bed, fills hollows into lakes, and you shape its course with crush dents, ice dams
  and the Sword's cleft.
- Cost: none on the GPU: the springs are read every step whether used or not (W:806-812). If the place already
  uses all four, the player's takes the one farthest away. CPU only.
- Files: P, S (one slot), M. Risk: running water keeps the land round it awake: one spring at a time, and its
  rate capped; check with the rest test.

**New 2. Surf.**
- Trigger: none of its own: stand in a Surge.
- Seen: you are carried on the front of your own flood at its speed instead of being washed over.
- Afterwards: a way to cross a plain in seconds, and to arrive with the flood.
- Cost: none: the water's flow at the player is already known (PY:93); the carry is raised while a Surge is
  held. CPU only. Files: PY, M. Risk: none.

**New 3. Water that carves (later, measured first).**
- Trigger: none: fast water over sand.
- Seen: a flood takes sand with it and drops it where it slows: gullies, fans, a delta at the lake.
- Cost: sums in the stage that already slides sand (NOTES.md 361), for wet cells only. Files: W. Risk: the
  highest in this section: moving the ground is how "glitch mountains" were made before (NOTES.md 754-763).
  Batch 6.

**Best combinations.** Spring and an ice wall: a reservoir; melt the wall for a flood. Spring through a standing
portal (2.9): water in the desert. Pour on glowing rock: steam. Rain, then Bloom. Water and a bolt (2.6). Surge,
then Freeze: a wave that stands for ever (the ice power freezes water where it is, W:854-856).

### 2.4 GRAVITY: lift, crush, pull, slam, gather, and the black hole

**Today.** Slid up: "Lift"; slid down: "Crush", with a ring of force and marks in the ground; slid sideways:
"Pull" (P:1000-1008). Held: "Gather", which builds past full to the "Great gather", draws in air, water, sand,
leaves, tears out grass and trees, and lets everything fall with a ring when let go (P:1011-1021, P:1211-1217,
notes/gather.md). Held on the smallest size it collapses into the black hole: 7.5 s, a reach of 140 m (P:90,
P:1023-1026, P:1287-1296). Tap: "Slam" (P:1155-1206). At most 50 m (P:85). It is already the richest power.

**Identity: it changes what "down" means.** Not a push: a change of the rule everything obeys. Its play is the
moment of *letting go*.

**New 1. Throw (the most telling).**
- Trigger: hold a Gather until it has built a little past full, then slide (rule 2): "Throw".
- Seen and heard: the whole hanging mass, water, sand, leaves, leaves your hand and flies that way at 20 to
  40 m/s for up to 3 s, trailing what it cannot keep, and bursts where it stops with the ring it has today.
- Afterwards: a lake's worth of water lands on a fire 80 m off; a dune lands on a house; a jungle's leaves rain on
  a village.
- Cost: none: it is the same gather brush, moving. A pulse can already travel (the Gust does, P:1155-1206). CPU
  only.
- Files: P. Risk: how much the moving gather keeps is up to the simulation; too little and it is a smear, which
  is still a sight. Tune the speed.

**New 2. Steer the black hole.**
- Trigger: hold Gravity while the hole lives. Today the thumb does nothing then (P:1009-1010).
- Seen: the hole creeps toward the aim at 6 m/s, bending everything as it goes.
- Afterwards: you walk it through a wood, along a river, away from the village you did not mean.
- Cost: none. CPU only. Files: P. Risk: none.

**New 3. Moon patch.**
- Trigger: none of its own: a Lift let go at full.
- Seen: the lifted things come down slowly, and for 8 s the area keeps a quarter of its weight.
- Afterwards: you and the folk jump four times as high there (PY:118 already takes the number); water poured in
  stands up in domes; a Wind jump from a moon patch clears a giant.
- Cost: none: a weak lift as a pulse, inside the strengths the lift has today. CPU only. Files: P.
  Risk: the notes forbid a weightless middle (notes/gather.md): this is weak, never nought.

**New 4. Crush packs (later).**
- Trigger: none: Crush on snow or loose sand.
- Seen: snow pressed to blue ice, sand pressed firm so that it neither slides nor blows.
- Cost: a few sums in a stage that already has both the weight and the snow; to be checked which. Files: W.
  Risk: medium; batch 6.

**Best combinations.** Gather over a lake, Throw at a fire. Gather a soaked fog bank and Throw it. Moon patch and
Wind jump. The hole steered through a jungle, then Bloom to bring it all back. Pull sideways on a river, then
Freeze: water frozen running uphill.

### 2.5 ICE

**Today.** Held: "Freeze": frost, then ice up to a height set by the size; slid: "Ice wall", three times the
area long, up to 12 m tall, and beyond 50 m a wall up to 1500 m long and 30 m thick (P:1029-1040). Tap: "Cold
snap" or "Ice burst" (P:1155-1206). It freezes standing water first, where it stands (W:854-856). Ice is
slippery (PY:88), melts in warm air, shatters under a ring of force (W:288, W:864); creatures freeze, houses ice
over (FK:910-957).

**Identity: it is the only power that builds.** Everything else changes what is there; Ice *puts up solid things
that stay*: walls, bridges, towers, slides. Its play is architecture, and stopping a moving thing mid-motion.

**New 1. Ice tower and ice fort (the most telling, and CPU only).**
- Trigger: Freeze with the aim at your own feet (rule 4). On a small size: "Ice tower". On a size over 8 m: "Ice
  fort".
- Seen and heard: a groan and cracking; a pillar of blue ice carries you up, to 25 m at the full (the height it
  may reach is the brush's last number, P:1040: the tower doubles it). The fort is the same ice grown only at the
  rim of the area: a ring wall round you in three seconds.
- Afterwards: a lookout, a stair onto a giant's crown, a rod for lightning (2.6), a shelter from a herd, a
  flood or a fire. It melts in the sun where it is warm.
- Cost: none for the tower (CPU only). The fort needs one line where the ice's height is capped (W:854-856), to
  shape it as a ring.
- Files: P; W (one line, the fort). Risk: none for the tower.

**New 2. Ice ramp.**
- Trigger: slide the Ice wall *toward you* (down on the pad): "Ice ramp".
- Seen: the wall grows from the aim back to your feet, rising evenly from nothing at your feet to its full
  height at the aim.
- Afterwards: run up it onto a roof or a crown; slide down it; take a run and leave the top as a ski jump (ice
  keeps your speed); let a spring run down it as a flume.
- Cost: one line in the same place (the cap rises along the stroke). Files: P, W. Risk: none.

**New 3. Brittle.**
- Trigger: none of its own: a ring of force (Slam, Gust, strike, Gather let go) on things frozen hard.
- Seen and heard: a tree standing in ice at 20 below shatters at a third of the force it would need otherwise: a
  frozen wood goes down like glass, with the sound of it.
- Afterwards: Ice becomes the opener for every power that pushes.
- Cost: one factor where a shock fells trees, in the ground stage, which already has the ice, the cold and the
  shock at hand (W:1339-1348). Files: W. Risk: small. Frozen creatures are knocked out by it, not broken (taste:
  no gore asked for).

**New 4. Deep freeze.**
- Trigger: hold Freeze past full (rule 1): "Deep freeze".
- Seen: the cold stays: for 20 s after you let go the ground there is far below nought, breath-white.
- Afterwards: a trap: water poured there, a surge that arrives, rain, a fog bank drifting in, all freeze on
  touching it.
- Cost: none: a weak ice pulse left behind. CPU only. Files: P. Risk: one of the seven pulse slots for 20 s
  (section 3).

**Best combinations.** Tower, then Seed and Wind. Ramp, then run and Blink at the top (a blink keeps your speed,
M:559-560). Surge, then Freeze: the standing wave. Ice wall across a spring's valley. Freeze a wood, then Slam.
Fort, then Storm overhead.

### 2.6 LIGHTNING, shown as "Storm"

**Today.** Tap: "Bolt"; slid: "Chain lightning", bolts every 3 to 6 m along up to 200 m; held: "Storm", a storm
that builds over the area, lives 45 to 120 s after you let go, drifts, rains, gusts and strikes by itself; three
at most (P:1041-1062, P:159, P:476-595). A bolt strikes the tallest thing in its reach, is drawn to a Gather and
to the black hole, goes through portals, sends out a small ring and thins mist (P:45-47, P:432-471). A strike is
about 26,000 degrees a second over a few metres: it sets alight, fuses dry sand to glass, boils water
(W:1341-1347).

**Identity: it chooses for itself.** Every other power lands where you point. Lightning lands where the *world*
says: on the tallest thing, the wettest, the nearest pull. Its play is aiming by shaping the land, and then
standing back.

**New 1. Rods (the most telling for its cost).**
- Trigger: none of its own. The bolt's choice (P:432-471) today knows only the map as it was built (P:330-335).
  It learns what you have made: giants and planted trees (their present size), ice towers and walls, beanstalks,
  houses.
- Seen: bolts bend to the giant you grew, the tower you froze, the roof.
- Afterwards: you steer a whole storm for its two minutes by what you build before it. A giant by the village
  guards it; a tower in the middle of a herd does the opposite.
- Cost: none. CPU only. Files: P (the score), PL (`sizeAt`), FK (roof heights). Risk: none.

**New 2. Live water.**
- Trigger: none of its own: a bolt that lands in water.
- Seen and heard: sparks run out over the surface, a sharp crack instead of the boom; every creature standing in
  that water within 40 m is thrown down for 5 s; you too, if you are in it. Wet ground carries it half as far.
- Afterwards: Water becomes the wire. Pour a moat, wait, strike it. Or learn not to stand in your own flood under
  your own storm.
- Cost: none on the GPU: the CPU already hears the water's depth at every creature (W:2834-2888) and at the
  player. The sparks are the strike's own, born wider. CPU only, bar a particle number.
- Files: P, FK, SO. Risk: none.

**New 3. Ball lightning.**
- Trigger: hold Storm on the smallest size for 2.2 s (rule 3): "Ball lightning".
- Seen and heard: a white-blue ball the size of a head hangs at chest height, humming, and begins to wander.
- Afterwards: for 20 s it drifts with the wind, is drawn by a Gather and the black hole, goes through portals,
  and once a second snaps a small bolt at the tallest thing within 15 m. You herd it with every other power: blow
  it, pull it, send it through a door.
- Cost: one bright sprite and a small strike a second, which is the strike's present code at a fifth of its
  strength. CPU only. Files: P, M (drawing it with the bolt's own glow), SO (a hum).
  Risk: small; it uses a pulse slot for a fifth of a second each second.

**Best combinations.** Giant, then Storm. Moat, then Bolt. Chain lightning across dry dunes draws a line of glass
(then the glass matters, 2.2). Ball lightning and Wind. A bolt into a soaked fog bank (2.7). Stop time, then
Bolt: it hangs in the air (P:59).

### 2.7 MIST

**Today.** Tap: "Puff of mist" or "Fog"; held: "Mist"; slid or wide: "Fog bank"; aimed at the sky: "Gather cloud"
(P:1064-1108, P:1155-1206). Mist rides the wind, is torn by a gale, burnt off by heat, frozen out by ice, raised
by a lift or a whirl, pressed down by a crush, drawn in by a Gather, carried through a portal; it drains
downhill, pools in hollows and thins as it spreads (P:54-58). On the ground it wets, cools and gutters fire
(W:1353-1355) and lays snow where it is cold (W:1164). It takes nine tenths of the folk's sight (FK:117).

**Identity: it is the medium.** It hides, and it *carries*: what you put into a bank, the bank takes somewhere
else and lays down. It is the one power whose best use is always with another.

**New 1. Soaked fog (the most telling).**
- Trigger: none of its own: hold another power on a fog bank for a second. Bloom makes "Seed fog" (green-gold),
  Ice makes "Freezing fog" (blue-white), a bolt makes "Charged fog" (it flickers).
- Seen: the bank takes the tint, and from then on does that power's work, weakly, wherever it lies: flowers and
  grass come up under seed fog as it drains down the valley; freezing fog glazes what it crosses; charged fog
  throws down every creature in it the next time anything strikes it.
- Afterwards: you make the delivery and the wind, the slope or a portal does the carrying. Seed fog poured down
  a burnt hillside regreens the whole of it without you.
- Cost: none on the GPU: a soaked bank lays a weak brush of that kind under itself. Two soaked banks at most,
  each one pulse slot. The tint is one number a bank (the fog's four are full, W:413-416: it goes in one of the
  spare uniform numbers listed in the clouds' map). CPU only, bar the tint.
- Files: P, the fog's picture (src/gpu/wgsl/common.js `fogBanks`, per NOTES.md 684). Risk: pulse slots (section 3).

**New 2. Cloak.**
- Trigger: tap Mist with the aim at your own feet (rule 4): "Cloak".
- Seen and heard: a bank closes round you and goes where you go for 20 s; the world's sounds dull as if through
  wool (one filter on the game's sound, SO).
- Afterwards: the folk cannot see you past a few metres (their sight in mist is already cut, FK:117). Walk into
  a village, or out of one.
- Cost: none. CPU only. Files: P, SO. Risk: none.

**New 3. Drizzle.**
- Trigger: hold Mist past full (rule 1): "Drizzle".
- Seen and heard: the bank darkens underneath and begins to rain itself out, thinning as it does; a patter.
- Afterwards: real water on the ground (the rain brush that exists, kind 7), snow where it is cold. A soaked
  bank's drizzle carries its power down with it.
- Cost: none: a rain brush under the bank. CPU only. Files: P. Risk: one pulse slot while it rains.

**Best combinations.** Steam (2.2) is fog you did not have to cast. Seed fog and Wind. Freezing fog down a
valley, then Slam (brittle, 2.5). Cloak and the Sword's dash. Charged fog over a herd. A bank through a standing
portal.

### 2.8 TIME

**Today.** Tap: "Stop time" for 3 to 8 s; held: "Slow time", down to a twentieth; slid: "Fast forward", up to
eight times; slid toward you: "Rewind", which draws the area back to how the map was made (P:1113-1122,
P:1200, W:312-325). Rewind restores land, water, ice, fuel, crowns, flowers, marks (W:1472-1477), mends houses
(FK:938) and cut trees (PL:1133). Bolts hang in stopped time, taps and rings run slowly, the hole lives longer,
storms age at the local pace (P:59-60, P:48-51).

**Identity: it is the stage hand.** It does nothing to the world itself; it changes *when* the other powers act.
Its play is the set-up: stop, arrange, release.

**New 1. Walk the stopped world (the most telling).**
- Trigger: none of its own: step into time you have stopped.
- Seen: water there is as hard as glass under your feet; flames stand still and do not burn you; rain hangs.
- Afterwards: run across a lake, climb a stopped wave, walk through a fire to the house behind it. When time
  starts again, what you stand on is water again.
- Cost: none: the CPU already knows the pace of time at a spot (P:339-355); stopped water counts as floor where
  the floor is worked out (M:464-471) and stopped fire does no harm. CPU only.
- Files: M, PY, P. Risk: standing on water as time restarts must drop you in, not throw you.

**New 2. Wind-up.**
- Trigger: none of its own: cast other powers into stopped time.
- Seen: each cast leaves its mark hanging there, unmoving. When the stop ends, all of them go off together, each
  half as strong again.
- Afterwards: the one way to make several powers land in the same instant: a bolt, a gust and a flame at once.
- Cost: none on the GPU: the CPU holds the casts back (six at most) and lets them go as the pulses they would
  have been. Files: P, M (the hanging marks). Risk: all seven pulse slots are wanted at the release (section 3).

**New 3. Rewind brings back the lost.**
- Trigger: Rewind at nine tenths or more over a village or a herd's ground.
- Seen: those the hole swallowed or the Sword cut are there again, as Bloom brings them (1.4 C), without the
  flowers.
- Cost: none: the same list and the same function. Files: FK. Risk: taste, with question 1.

**New 4. Evening and morning (later, measured first).**
- Trigger: Fast forward or Rewind over the whole map.
- Seen: the sun moves: toward evening under Fast forward, back to the place's own hour under Rewind.
- Cost: the game can already put the sun at another height (M:201-208, made for pictures); whether moving it
  every frame makes anything be worked out again (far light, shadows) has to be measured before this is promised.
- Files: M, P. Risk: cost unknown. Batch 6.

**Best combinations.** Stop, walk out onto the lake, Freeze under your feet before it restarts. Wind-up with
anything. Slow time on a fuse. Fast forward on Bloom, on a spring's valley filling, on a storm you want over.

### 2.9 SPACE

**Today.** Tap: "Blink", you are at the aim, with your speed kept (P:1201-1205, M:555-566); held: "Portal", one
doorway, the next one held is its exit; slid: "Portal pair", exit 15 to 150 m on (P:1123-1146). At most 12 m
wide, open 45 s (P:147). Water, sand, snow, heat, air, mist, bolts and the player go through
(W:326-371, W:831-835, P:45-46, P:54-56). A Blink can end at a point in the air, and leaves you flying there
(P:956, M:563).

**Identity: here is there.** It joins two places, and whatever the simulation does at one it now does at both.
Its play is plumbing and reach.

**New 1. Cast through (the most telling).**
- Trigger: none of its own: aim any power into an open doorway.
- Seen: the aim mark jumps to the far side; your power lands there.
- Afterwards: rain on the far village from here; Bloom on the other bank; a bolt round a corner. With two
  separate portals the exit can be anywhere you have stood.
- Cost: none: one mapping of the aim, with the helpers the bolt already uses (P:358-401). CPU only.
- Files: P. Risk: none.

**New 2. Standing portal.**
- Trigger: hold a Portal past full (rule 1): "Standing portal".
- Seen: its rim turns from flickering to steady.
- Afterwards: it stays 5 minutes instead of 45 s. Now it is plumbing: a lake drains into a desert valley all that
  time, and Bloom makes the valley green behind it.
- Cost: none new, but an open portal has a known cost every step (tools/tests/portals-cost.js), now for longer.
  It closes early if you go more than 1.5 km away. CPU only. Files: P. Risk: that cost on the phone.

**New 3. Blink wake.**
- Trigger: none of its own: a Blink made while no portal is open.
- Seen: for 2 s a doorway stays where you stood and one where you landed.
- Afterwards: what was chasing you, the flood, the fire's heat, the animal, comes through after you.
- Cost: none. CPU only. Files: P. Risk: none; skipped when the player has portals open.

**Best combinations.** Spring, standing portal, Bloom: irrigation. A long fall, then a Blink to the foot of an
ice ramp: the speed is kept. Cast through and Storm. Ball lightning through a door. A bank
of seed fog through a standing portal.

### 2.10 THE SWORD: Iaido Dash and Heaven Splitter

**Today.** The owner kept two abilities (T:59). **Iaido Dash:** a cut along a path of 6 to 40 m that you are
carried along in 0.15 s; things come apart at the click of the sheath 0.6 s later (SW:771-788, SW:30-35).
**Heaven Splitter:** 0.4 s of stopped time, then a line 4 m to 1500 m long, or the whole map, cut deep into the
world for 20 s (SW:707, SW:857-886). The Sword cuts trees, folk, houses, mist, bolts, the hole and portals; its
scar lays grass, takes fuel and fire away and parts water. The cuts' shapes are being built now and are not
touched here.

**Identity: one stroke, and it is decided.** The powers are held, built, steered; the Sword happens once.
The dash is the stroke you *travel with*; the Splitter is the stroke that *divides the world*.

**New 1. The blade takes what it cut (both abilities; the most telling).**
- Trigger: none of its own: dash through fire, water, ice, a bolt, overgrowth or fog. For 10 s the line under
  the aim names it ("Iaido Dash · fire") and the blade shows its colour.
- Seen: the next cut, of either ability, lays that power along its whole line: a Heaven Splitter 600 m long that
  is a wall of fire; a canal that fills; a wall of ice; a hedge; a run of bolts; a river of fog.
- Afterwards: ten variants of two abilities, found by playing.
- Cost: none: after the cut is made as it is made now, one pulse is laid along the same line with the brush of
  that power (a brush can be a stroke already, W:109-116). CPU only.
- Files: SW (one hook after the cut is recorded), P. Risk: SW is being rebuilt: after its merge. One pulse slot.

**New 2. The dash as a way to move.**
- Trigger: none of its own.
- Afterwards: a dash that passes through a doorway carries on from the exit; a dash begun in the air goes where
  you look; a dash off the top of an ice ramp or a crown ends in a glide if a Seed is opened.
- Cost: none. Files: SW (hooks only). Risk: belongs to the Sword's builder to accept or not.

**Hooks the Sword needs from the Bloom:** giants and planted trees through `plants.sizeAt`; beanstalks as things
that can be cut; the scar mows overgrowth; those it cuts go on the list of the lost (1.4 C).

**Best combinations.** Dash through a campfire, then Heaven Splitter: a firebreak turned into a fire line. Dash
through a spring's stream, then Splitter across a valley: a canal. Cloak, then dash.

---

## 3. Two budgets every builder must keep

**Pulse slots.** There are seven (P:289-309) and today's taps, rings and winds let go use them. New things that
want one: Bloom growing on (6 s), moon patch (8 s), deep freeze (20 s), soaked fog (two, while it lies), drizzle,
the blade's line, ball lightning (a fifth of a second a second), wind-up (up to six at once). Rule: a tap or a
ring always gets a slot; a lingering thing takes one only while four or fewer are in use, and the oldest
lingering thing gives way. One function decides (`_pulse`, P:301-309), so the rule is written once.

**The phone.** Nothing here costs anything on an idle frame. What can cost while it is on screen:

| thing | where the cost is | my guess, S23 Ultra | the knob |
|---|---|---|---|
| cane brake 4 m tall | pixels of the grass pass | 0.5 to 1.2 ms inside one | plants knob (thins blades) |
| giant grove | pixels of the trees | 0.3 to 1 ms inside one | cap on size (3, else 2.5) |
| planted trees (batch 4) | tree shapes drawn | 0.5 to 1.5 ms with 256 in view | pool size, tree knob |
| standing portal | every step while open | as tools/tests/portals-cost.js says | life, distance |
| a spring | land near it never rests | small; check with rest-ab.js | one at a time, rate |

All guesses: batch 1's tests measure the first two before anything else is built on them. The iPhone has never
been tested (HANDOVER.md): the shader changes here are a few lines in stages that already compile, on purpose.

---

## 4. The build plan, in batches a builder can take one at a time

Tests are run as the repository does it: `node tools/phys.cjs tools/tests/<test> --url "<flags>" --out <file.png>
--w 1204 --h 540`. Inside a test: `h.run(n)` steps, `h.show`, `h.shot(name)`, `h.look`, `h.stand`, `h.brush(i,
{...})`, `h.read('Gr')`, `h.volume` (tools/phys.cjs:30-49). The Bloom's present tests are the pattern to copy:
tools/tests/bloom-spots.js, bloom-views.js, bloom-cost.js. Unit tests are tools/tests/*.test.mjs.

After every batch, whatever it touched: tools/tests/no-compile.js and bare-device.js (the limits),
stage-times.js (the stages' cost), still-ab.js and rest-ab.js (an idle frame is no dearer), and the governor's
level read on the phone itself.

### Batch 1: the Bloom as the owner spelt it

Two halves, because the second works in files the Sword's builder has open.

**1a. Overgrowth, tall grass, stronger growth, the hedge.** (1.4 A, D, E; 1.6)
- Files: P (the build past full, hints, meter, the burst that rolls out, growing on, wet and time, the hedge), W
  (flowers stage: write and lower `over`, the frost factor, the scar's mowing; ground stage: fuel and crown
  allowed higher by the brush; grass stage: height, width, heads, parting round the eye; the player's report:
  grass height), S (the report reads `Gr`: 10 textures become 11), PT (deeper green), PY and M (wading), SO and M
  (the voice).
- Tests. Unit, in tools/tests/powers.test.mjs: `over` builds only past full; the three names; the brush's last
  number carries it; the whole map's cap; today's tap and slid forms unchanged below six tenths. New
  tools/tests/bloom-over.js: at the spots bloom-spots.js finds (meadow, dune, snow, trees) in the prairie, the
  desert and the snow, hold 12 s; `h.read('Gr')`: second number at least 0.9 inside the area and 0 beyond 1.3
  times it; fuel raised in `h.read('S')`; pictures from the ground and from 100 m. New
  tools/tests/bloom-over-fire.js: the same patch lit by a fire brush: burns at least 1.3 times as long as plain
  bloom; `over` is 0 afterwards; what regrows is ordinary. Cost: bloom-cost.js with overgrowth at 50 m, 1500 m
  and the whole map; lab-grass.js and grass-far.js pictures at 0, half and full.
- Risks: pixels of tall grass on the phone; the fuel number above 1; the whole-map Bloom's own cost is noted as
  half done (notes/bloom.md) and must not get worse (the cap).

**1b. Giants and the revival.** (1.4 B, C; 1.5) After the Sword's merge.
- Files: PL (the list of overgrown places, sizes rising, sizes after a window move, push-out, crown floor,
  `sizeAt`, trees growing back instead of popping), P (the strike's score), M (two hooks), PT (painted height),
  FK (wake, heal, the lost, houses, the event, sight and pace in tall grass), FC (halves), the house's shader
  (green), SO.
- Tests. New tools/tests/bloom-giants.js: at a "trees" spot the trees inside reach three times their size in 8 to
  10 s and keep it after the window is moved away and back; a bolt near a giant picks it; the player walked at a
  trunk stays outside it; plants-draws.js shows no more draws than before. New tools/tests/bloom-revive.js (after
  folk-act.js and folk-scene.js): in a prairie village knock one person out, swallow one, cut one, burn one
  house, cut one house; Bloom for 4 s; all five are back, the village's number of people is what it was, its
  anger is lower, the houses' free number is above nought. sword-cuts.js and folk-blame.js still pass.
- Risks: taste (question 1); pixels near a grove; working in PL and FC beside the Sword.

### Batch 2: one new thing for every power, with no shader touched

Wind: Tornado and sending it. Fire: Firestorm, Steam. Water: Spring, Surf. Gravity: Throw, steering the hole,
moon patch. Ice: the tower. Lightning: Rods, Live water. Mist: Cloak, Drizzle. Time: walking the stopped world.
Space: Cast through, standing portal, Blink wake. And the two things they share: rule 2 ("hold, then slide") and
the pulse-slot rule of section 3.

- Files: P (nearly all of it), M (whirls, floors, hooks), PY (carry, jump), FK (live water, roof heights for
  rods), S (the spring's slot), SO (the tornado's pitch, the spring, the muffling, the crack on water).
- Tests. Unit, powers.test.mjs: each new form's name and brush numbers; slid at once still gives today's form,
  slid after building gives the sent one; the slot rule under seven and under eight wants; storm.test.mjs
  unchanged. New tools/tests/powers2-phys.js (after powers-phys.js): a tornado walked over a pond lowers the pond
  and wets the ground downwind; a Throw moves a measured volume (`h.volume`) from a pond to a target 60 m off; a
  spring's valley gains water steadily after the thumb is gone and stops under rewind; the tower's ice under
  the player and the player's height; stopped water bears the player and drops him when time restarts; a bolt in a
  pond puts down the folk standing in it; a cast aimed into a doorway lands at the exit. Cost: portals-cost.js for
  the standing portal, rest-ab.js with a spring running, gather-cost.js with a Throw. folk-blame.js: who the folk
  blame for each.
- Risks: the feel of "hold, then slide" (question 3); slots running out in a busy moment; two whirl slots.

### Batch 3: ice builds, the last own-feet forms, and the Sword's blade

Ice: ramp, fort, brittle, deep freeze. Wind: the jump. Fire: glass that matters (slippery, holds water,
shatters), the thermal. Sword: the blade takes what it cut (after its merge).

- Files: P, W (two lines where ice's height is capped; one factor and one line in the ground stage; one factor
  where sand drinks water; two numbers in the player's report), S (the report reads the field with glass: 11
  textures become 12), PY, SW (one hook), SO.
- Tests. New tools/tests/ice-builds.js (after lab-spikes.js and desert-ice.js): the ramp's height along its
  stroke rises evenly; the fort is a ring; a frozen wood is felled by a ring of a third the strength that leaves
  an unfrozen one standing; a glass bowl keeps its water for a minute where sand loses it. sword-cuts.js and
  sword-things.js again; a unit test for what the blade carries and for how long.
- Risks: timing with the Sword; the binding count of the water stage (to be read before the factor is added).

### Batch 4: the Bloom, part two

Beanstalk, Seed, giant flowers anywhere, the forest in a minute. (1.4 F, G)

- Files: FL, W (the giant flowers' stage; two lines in the ground stage), PL (the pool), P, M, PY.
- Tests. lab-giants.js with overgrown giants; new tools/tests/bloom-jungle.js: trees placed only on dry, open,
  gentle ground, never more than the pool, the same trees after going away and coming back; plants-draws.js; the
  beanstalk's platform under the player as it climbs; the Seed's fall of 2 m/s and its drift in a wind.
- Risks: the cost of trees on the phone (the reason the notes left them out); platform and sway.

### Batch 5: the carriers and the toys

Soaked fog, ball lightning, wind-up, rewind bringing back the lost, sails and the dash's movement (hooks).

- Files: P, src/gpu/wgsl/common.js (the tint), M, FK, SW (hooks).
- Tests. mist-cost.js; new tools/tests/fog-soak.js: flowers rise under a seed-fog bank as it drains downhill,
  with no Bloom held; powers.test.mjs for the wind-up's release and the slots.
- Risks: slots; a spare uniform number for the tint.

### Batch 6: each alone, measured before it is promised

Water that carves, crush that packs, seeds on the wind, roots that hold, evening and morning. Each with its own
before-and-after cost test and a long soak, because each makes the simulation work where it rests today, or
moves the ground.

### Why this order

Batch 1 is what the owner asked for in his own words. Batch 2 gives eight of the ten powers their most telling
new thing in one go and cannot break a shader or the iPhone, because it touches none. Batch 3 gives Ice its
second and third and the Sword its first as soon as the Sword's files are free. After batch 3 every power has its
best new thing. Batches 4 and 5 are the rest; batch 6 is what might not be worth its cost.

---

## 5. Thought of and set aside

- The powers taken out before (earth, lava, snow, sand, geyser, meteor, shockwave: NOTES.md 649-714): none is
  brought back.
- A bookmark for rewind (back to a moment you chose instead of to the map as built): needs second copies of
  several fields and a pass of its own.
- Wind shadow behind walls and giants: the powers' winds are worked out by formula and nothing blocks them
  (W:146-169); it would take a new stage.
- Seeing through a portal: far too dear for a phone.
- Portals hung in the air: the doorways have no height of their own today (P:1129); a good later idea.
- Any new button: not needed.

---

## 6. Three questions of taste for the owner

1. **How far may the Bloom's revival go?** People and animals truly killed (cut by the Sword, swallowed by the
   black hole) stand up again out of the flowers, the village forgives a little, and a burnt house comes back
   green and grown over with vine rather than as it was. *Recommended: yes to all three.* It is what "revive the
   dead" says, and it gives every harm in the game an answer.
2. **How wild may it grow?** Grass over your head (about 4 m: on the ground you walk in a green tunnel and see
   little) and trees three times their size (about 33 m), at any size up to 1500 m; over the whole map half of
   that until the phone has been measured. *Recommended: the wild one.* The tame one would be 2.5 m and twice.
3. **May every power's hold take new meanings?** "Hold past full" and "hold, then slide", as the Gather has
   today, with the new form's name shown under the aim and no new button. The notes say the controls are a
   matter of taste and to ask again (NOTES.md:133). *Recommended: yes.*
