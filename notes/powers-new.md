# The powers, batch 2: sub-abilities (2026-12-06)

The owner, of the first builds of this batch (891, 892: a tornado and a throw reached by holding a power on past
its full strength): "these are not unique abilities ... you're just making the circle bigger. Give each of the
abilities more unique abilities that pertain to the elements ... add unique sub abilities to all of them while
still focusing on the physics based aspect ... they're supposed to be very interactive with each other." And of
the controls: "I like how the abilities are used from a single button, keep that always for all of them, just add a
sub abilities button ... once you click sub abilities it should replace the regular powers with the sub abilities
while still using the singular pad ... to go back to regular you just click regular."

So: every power is its one button and the one pad, exactly as before this batch. Nothing is reached by holding a
power past full any more (the ring round the pad fills to 100 % and stops; the Gather's own might still builds, and
shows in the world, not in the ring). Each power gains SUB-ABILITIES: separate, named things of its element, each
a different kind of thing, each leaving something physical, each meeting other powers.

This file is what is built: for each thing the line the player is shown, how it is cast, what is seen, what it
leaves, what it meets, and how to test it. The order of building is the owner's: the button, Gravity, Fire, Space,
Wind, Water, Ice, Storm, Mist, Time.

## The sub-abilities button (src/ui/touch.js, site/index.html)

- One more round button sits over the powers' arc, between the page button and the size slider: a plus in a dashed
  ring, in the colour of the chosen power. For a power that has no sub-ability yet it is dim and does nothing.
- Pressed, the five power buttons give their places to that power's sub-abilities: a picture and a one-word name
  each, the arc tinted in the power's colour, the first one armed (filled). Tap another to arm it. The page and
  Sword buttons are away meanwhile. The button itself now reads "REGULAR" with a back arrow: pressing it is the
  one way back to the power buttons, with the same power chosen as its plain self.
- The same pad casts whatever is armed; its knob wears the armed one's picture; the line under the aim names it
  while nothing is cast; a message at the top says how it is cast when it is armed
  ("Wind · Tornado — hold: it spins up where you aim. Slide: it walks that way").
- A power chosen is always its plain self: nothing is remembered between visits to the sub-abilities.
- The first time a power that has sub-abilities is chosen (or cast) in a visit, one line says so:
  "New for Wind: Tornado (the + button)". Never during a benchmark.
- Keyboard: Q is the button, 1-5 arm.
- Sizes at a 915 x 412 page: the button 45 px across, the sub-abilities' buttons 47 px (the power buttons' own
  size and places). Nothing overlaps (tools/tests/powers2-phys.js, case `layout`, checks every power and the Sword
  by numbers, at any window size).

**How to list an ability (any power, the Sword too).** The table `ABILITIES` in src/game/powers.js has a row for
every power and one for the Sword. Add an entry after the row's first: `{ key, name, how, icon }` (key: what the
code calls it; name: the one word on the button; how: the line said when it is armed; icon: what goes inside an
`<svg viewBox="0 0 24 24">`, or add one under the key to `ICONS` in src/ui/touch.js). The button, the swap, the names
and the lines follow the table. While it is armed `input.sub` is its place in the row; `Powers` latches that at the
pad's press as `Powers.sub` and `Powers.ability` (the key) for the whole cast; the Sword's code reads `input.sub`
at its own press.

**The pulse slots** (`Powers._pulse`, the one place; unchanged from the first commit of this batch). Seven slots. A
tap, a strike or a ring always gets one: a free slot; with none free, the place of a tap or ring in its last half
second; failing that the oldest lingering thing gives way, never a storm's gusts. Lasting things (a walking
tornado, a thrown gather, a field ...) hold four of the seven at most.

Tests: `node tools/tests/powers2.test.mjs` (names, the armed ability, every form's brush numbers; that a power's
first button gives exactly the forms it always had: `node tools/tests/powers.test.mjs` passes unchanged). In the
world: `node tools/phys.cjs tools/tests/powers2-phys.js --port 8092 --url "?place=prairie&nogov&t=layout" --out shot.png --w 915 --h 412`
(t: layout | wind | buttons | gravity ...).

## Wind

### Tornado
**The line**: "Wind · Tornado — hold: it spins up where you aim. Slide: it walks that way".

**How**: hold the pad: a tornado spins up at the aim, 24 m/s at once and 70 m/s once the ring is full (2.2 s).
Slide the thumb: it leaves the hand and walks the way the thumb went, 5 m/s barely slid to 14 m/s at the rim, and
turns with the thumb while the thumb stays down ("Tornado: walking"). Let go: it walks on by itself, twelve
seconds in all, fading over the last three. Let go without sliding: it stands and wanders with the wind. A tap: a
small one where you aim. One at a time.

**What is seen and left**: a funnel 1.2 times the area chosen across (30 m at most) that tears up grass and leaves,
lifts sand and snow, lays trees over; along its path flattened grass and moved sand. Over water it is a waterspout
(measured: walked over a 12 m pond it took 2300 of 5700 m3 and wetted the ground down its path); over fire a fire
whirl that carries the fire along.

**In the code**: `TORNADO`, `Powers._tornado`; held it is a wind brush of mode 1 in slot 0, walking a pulse tagged
'tornado'. `Powers.watch` is what the simulation reports under it.

(Still to come at Wind's turn: the tornado made its own thing, a tall narrow funnel that carries what it crosses and
flings it; and the Updraft.)

## Gravity

The plain power is as it was: Gather (hold), Lift / Crush / Pull (slide), the Slam (tap), and the smallest gather
held collapses into a black hole.

### Throw
**The line**: "Gravity · Throw — hold to gather, then slide: it flies that way with all it holds".

**How**: hold: a gather, as the plain one ("Gather: slide to throw"; at the smallest size it does not collapse).
Slide: the gather leaves the hand with what hangs in its middle and flies the way the thumb went, 20 m/s barely
slid to 40 m/s at the rim, for 2.6 s (50 to 100 m), steered while the thumb stays down ("Throw"). Slid at once,
it grabs what is there and throws that. Where it stops, what it held comes down and a ring of force runs out.

**What is seen and left**: the heap of water, sand, snow and leaves crosses the land as one body and falls as a
mound: the pond it came from lowered (measured: 5300 m3 moved, 3400 m3 landed 80 m off), a wet heap, a trail.

**In the code**: `THROW`, `Powers._throw`: a pulse tagged 'throw' (the gather, kind 4 mode 2, its might in its
last number) and one tagged 'throwWind' (a wind stream of the throw's speed: what hangs in the air drifts with the
wind, so without it the gather left its load behind).

### Hole
**The line**: "Gravity · Hole — a black hole where you aim. Keep holding: it follows your aim".

**How**: press: a black hole opens where you aim, at once (one to a cast). Keep the thumb down and it creeps toward
the aim ("Black hole: led"), living at half its pace while it is led. **In the code**: `Powers._open`, `_lead`.

### Moon
**The line**: "Gravity · Moon — low gravity where you aim, for eight seconds. Jump!".

**How**: tap or hold: the area keeps a quarter of its weight for eight seconds after the thumb lifts (measured: the
player's weight there 0.25). What is thrown there flies four times as far, a jump goes four times as high, animals
hop and drift down unhurt. **In the code**: `MOON`, `Powers._moon`: a pulse tagged 'moon', a gravity brush of mode 0.
(It becomes one level of the gravity fields.)

## Fire

**Steam** (an interplay of the plain power, no button): heat at half strength or more held on water 10 cm deep or
more makes puffs of fog, one every 0.7 s, just outside the heated area, drifting outward ("Heat: steam"). They are
fog like the Mist power's: the folk see and hear a fraction as far through them. `STEAM`, `Powers._puff`.

(The firestorm of an earlier commit of this batch, reached by holding heat past full, is gone with the rule.)
