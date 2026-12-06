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

