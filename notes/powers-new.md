# The powers, batch 2: a new thing for each (2026-12-06)

The owner: "make every power more unique i feel like they are very stale at the moment make them have more
abilities or uses or physics playarounds". The design is notes/powers-design.md (section 2 and "Batch 2" of section
4). This file is what was built of it: for each new thing the line the player is shown, how it is triggered, what
is seen, what it leaves, and how to test it. No shader, texture, pipeline, binding or button was added: every new
thing is the CPU writing the brushes the simulation already reads.

## How the player finds them

- The line under the aim names a form the moment it begins ("Tornado", "Throw", "Spring: opening" ...).
- When a power is chosen (or first cast in a visit, for the one the game opens with) the small message at the top
  says in one line what is new and how: "Wind · 15 m — Whirl: keep holding past full for a tornado ...". Each line
  shows once a visit; a power with two or three new things shows one more of its lines each time it is chosen,
  and never one for a thing the player has already done (src/main.js `newsFor`, src/game/powers.js `NEWS` and
  `Powers.found`). Never during a benchmark.
- A few things say so as they happen, once: the black hole as it forms ("keep holding and it follows your aim"),
  the spring as it opens, stopped water the first time it bears the player.
- The meter round the pad runs on past 100 % for every power that builds past full, as the Gather's did.

## The two shared rules

**Hold, then slide: send what you built** (design rule 2). `Powers.over` (0..1) is how far a held power has built
past its full strength (the Gather's own is `might`, unchanged). If the thumb slides once that is at least
`OVER.from` (0.15), `Powers._send` sends what was built and `Powers.sent` is true until the thumb lifts: the meter
stays full and the thumb steers. A thumb that slides at once, or before that, gives the slid form as it always was.

**The pulse slots** (design section 3; `Powers._pulse`, the one place). Seven slots. A tap, a strike or a ring
always gets one: a free slot; with none free, the place of a tap or ring in its last half second; failing that the
oldest lingering thing gives way. A thing that lasts (a wind let go, a walking tornado, a moon patch ...; a storm's
gusts) takes a free slot only while fewer than four of the seven hold lasting things; beyond that the oldest
lingering thing gives way to it, never a storm's gusts. So three slots are always left to taps and rings.
(The design said "a lingering thing takes one only while four or fewer are in use": counted here over the lasting
things only, since a bolt's strike and ring hold two slots for a fraction of a second every time a storm strikes,
and a tornado refused for that would feel broken. And a tap first takes the place of a tap that has all but faded
rather than end a walking tornado for it.)

Tests: `node tools/tests/powers2.test.mjs` (the slot rule under seven and eight wants; every new form's name and
brush numbers; slid at once against slid after building). In the world: `tools/tests/powers2-phys.js`.

## The lines the player is shown (copy these to the owner)

- Wind: "Whirl: keep holding past full for a tornado, then slide your thumb to send it walking"
- Gravity: "Gather: hold past full, then slide your thumb to throw what it holds"
- Gravity: "Black hole: keep holding and it follows your aim" (also said as the black hole forms, until one has been led)
- Gravity: "Lift: let go at full and the ground there stays light for a while. Jump!"
- Fire: "Heat: keep holding on burning ground and a firestorm rises out of the fire"
- Fire: "Heat held on water boils off steam: a fog of your own to hide in"

## Wind: the tornado, and sending it

**The line**: "Whirl: keep holding past full for a tornado, then slide your thumb to send it walking".

**How**: choose Wind, hold the thumb still (a whirl, as ever). Keep holding once the meter is full: over four
seconds more it builds into a tornado (the meter runs on to 220 %, the line under the aim says "Tornado", then
"Tornado: full"). Then slide the thumb: it leaves the hand and walks the way the thumb went ("Tornado: sent"), slow
if the thumb is barely slid (5 m/s), fast at the rim (14 m/s), and it turns with the thumb for as long as the thumb
stays down. Lift the thumb and it walks on by itself. Not over the whole map (a whirl there is a storm already), and
not for a whirl aimed at the clouds.

**What is seen**: the whirl's column grows 1.6 times as wide and as tall (a 26 m whirl's funnel goes from 68 m to
108 m) and turns at up to 70 m/s instead of 50: it tears up more grass and leaves, lifts more sand and water, lays
trees over further; its roar drops in pitch and swells. Sent, it crosses the land for twelve seconds (some 170 m at
the full pace), fading over its last three. Over water it is a waterspout, over fire a fire whirl, wherever it
walks (the simulation is now asked what the walking whirl stands on; before, only what lay at the aim was known).

**What it leaves**: what a whirl leaves, along a path: flattened and torn grass, sand and snow moved, a pond it
crossed lowered and the ground down its path wet where the spout rained out, fire carried along. One walks at a
time (a second one sent ends the first). Let go where it stands instead of sent, a tornado lasts up to twelve
seconds (a whirl: six) and drifts with the wind as a whirl does.

**In the code**: `TORNADO` and `Powers._send` in src/game/powers.js (the sent tornado is a pulse tagged 'tornado',
a wind brush of mode 1 like any whirl: kind 1, strength up to 70, radius up to 1.6 times the area); `Powers.watch`
and `Powers.aimIs` (what the simulation reports at the walking whirl and at the aim), filled in src/main.js from the
probe's third spot, which was free; `heard.over` for the sound.

**To test**: `node tools/tests/powers2.test.mjs` (the WIND block); in the world
`node tools/phys.cjs tools/tests/powers2-phys.js --port 8092 --url "?place=prairie&nogov&t=wind" --out shot.png --w 1204 --h 540`
(a tornado sent across a pond: the pond is lowered, the ground beyond it wetted).


## Gravity: the throw, leading the black hole, the moon patch

**The lines**: "Gather: hold past full, then slide your thumb to throw what it holds" · "Black hole: keep holding
and it follows your aim" · "Lift: let go at full and the ground there stays light for a while. Jump!"

**The throw.** Hold a gather (thumb still) past full until it has built a little (from 15 % of its might, about a
second past full; the longer, the more it holds), then slide the thumb: the gather leaves the hand with what hangs
in its middle and flies the way the thumb went, 20 m/s with the thumb barely slid, 40 m/s at the rim, for 2.6
seconds (50 to 100 m), steered while the thumb stays down. Where it stops, what it held comes down and a ring of
force runs out, as from a gather let go. The line under the aim says "Throw". What is seen: the heap of water, sand,
snow and leaves that hung over the gather crosses the land as one body and falls as a mound; what it passes over is
dragged after it. What it leaves: the pond it was gathered from lowered, a wet heap where it landed, a trail between.
In the code: `THROW`; the flying gather is a pulse tagged 'throw' (a gravity brush of mode 2, as built, its might in
its last number) and a second tagged 'throwWind' (a wind stream of the throw's own speed over 1.3 times its area):
what hangs in the air drifts with the wind, not with the gather, so without that wind the gather flew on and left its
load behind (the design did not know this).

**Leading the black hole.** Once the smallest gather has collapsed, keep the thumb down: the hole creeps toward the
aim at 6 m/s, at the height over the ground it formed at, and lives at half its pace while it is led (up to 15 s
instead of 7.5, some 80 m of travel). "Black hole: led" under the aim. What it leaves: a trench of swallowed ground
along its path instead of one pit. In the code: `HOLE.steer`, `HOLE.slow`, `Powers.hole.held` and `.up`; `hole.x, y, z`
move, nothing else about the hole changed.

**The moon patch.** A lift (thumb slid up) let go at nine tenths of its strength or more leaves the area light for
eight seconds (fading over the last two): a quarter of its weight. What was lifted comes down slowly; a jump there
goes four times as high; animals in it hop and drift down unhurt. "Moon patch" under the aim. No heave of the ground
and no cracks, as the lift itself makes. In the code: `MOON`; a pulse tagged 'moon', a gravity brush of mode 0
("lighter", which the simulation always had and nothing used), strength 0.75, last -1. The design asked for a weak
lift (mode 3): that would have heaved and cracked the ground for eight seconds, since the lift's heave does not go
by its strength.

**To test**: `node tools/tests/powers2.test.mjs` (the GRAVITY block); in the world
`node tools/phys.cjs tools/tests/powers2-phys.js --port 8092 --url "?place=prairie&nogov&t=gravity" --out shot.png --w 1204 --h 540`
(a gather over a pond thrown east: the pond lowered, water landed 78 m off; then a lift let go: the player's weight).

## Fire: the firestorm, steam

**The lines**: "Heat: keep holding on burning ground and a firestorm rises out of the fire" · "Heat held on water
boils off steam: a fog of your own to hide in".

**The firestorm.** Hold heat (thumb still) on something that burns. Once it is at full and the ground under the aim
is burning, it builds for three seconds ("Firestorm", then "Firestorm: full"; the meter runs past 100 %): a whirl of
wind rises out of the fire at the aim, 14 to 36 m/s, 1.2 to 1.9 times the heated area across, and the simulation
draws a whirl that stands on fire as a fire whirl: a turning column of flame that throws sparks and carries the fire
outward. It stays at the aim while the heat is held. Let go, it lives on by itself for as long as there is fire
under it (25 s at the longest), drifting with the wind, and can be blown along by a wind sent through it; with no
fire under it, it dies within five seconds. On bare rock or sand nothing burns and heat stays heat. What it leaves:
a wider burn than the heat alone, in the shape of where it wandered. One at a time.
In the code: `FIRESTORM`; a pulse tagged 'firestorm' (a wind brush of mode 1, a whirl like any other) kept up by the
cast while it is held (`Powers._mine`), then fed by `Powers.watch.fire` (the simulation's report at the walking
whirl; `watch.tag` says which whirl is watched).

**Steam.** Heat at half strength or more held on water 10 cm deep or more makes puffs of fog, one every 0.7 s, just
outside the heated area (inside it the heat burns mist off), drifting outward: "Heat: steam". They are fog like the
Mist power's: the folk see and hear a fraction as far through them, the ground under them is wetted and cooled.
In the code: `STEAM`; `Powers._puff`, by `Powers.aimIs.water`.

**To test**: `node tools/tests/powers2.test.mjs` (the FIRE block); in the world
`node tools/phys.cjs tools/tests/powers2-phys.js --port 8092 --url "?place=prairie&nogov&t=fire" --out shot.png --w 1204 --h 540`
