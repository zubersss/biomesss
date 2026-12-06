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
  shows once a visit; a power's second line only after its first thing has been done (src/main.js `newsFor`,
  src/game/powers.js `NEWS` and `Powers.found`). Never during a benchmark.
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

