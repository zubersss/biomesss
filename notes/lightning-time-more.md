# Lightning and time made more (build 937)

The owner, on build 933: "make some the lightning branch out onto the highest things and by its self like natural
lightning before it comes down also add lightning ball that floats doesnt kill but stuns and electries everything near
make a giant lightning strike of its under 5 and a volley of lighting like dense if its only at 100 meters though";
and "make time more over powered make it so if I keep holding forward it goes even faster and it shows what it would
look like in the future and same for the past and actually show that even after the time ability is gone wherever was
the circle was at least and the future should be more doom and bombs less tech".

## Lightning (`BOLT`, `GIANT`, `VOLLEY`, `ORB` in `src/game/powers.js`)

- **Every bolt** now comes as a leader that forks as it feels its way down from the cloud (faint, the first 0.3 of its
  0.42 s), then the stroke, which flickers out. Each has four branches; its kinks are as large as it is long.
- **Branching onto the tallest things**: six bolts in ten (every giant one) look round where they struck (40 spots,
  3 m out to 2.5 times their reach) for things standing 2 m or more over that ground (crowns count 9 m), and strike
  the two tallest apart from each other too, at 0.45 of their power: heat, a strike that hurts what stands there,
  thunder. In the drawing those are the first two branches, ending on the tops (`Powers.boltx`).
- **The giant bolt**: a tap at the slider's very bottom (4 m, under 5): 3.5 times as thick and bright, from 320 m,
  heating 9 m round for 0.45 s, a blast of force 48 m out, the ground shaking for 140 m round, a 4.5 s roll of thunder.
- **The volley**: a tap at 70 to 150 m: 24 bolts over 1.6 s at random over the area, each at the tallest thing within
  10 m. Up to eight bolts are drawn at once now (they were four); the newest four light the land and the clouds.
  The volley's bolts make no rings of force and branch onto nothing (two dozen would take every brush slot).
- **Ball lightning**: the Storm's new ability, double tap and hold (as Fire out is fire's). A ball of light floats
  2.4 m over the ground at the aim, led by it at up to 9 m/s while held; let go, it drifts with the wind and wanders
  for 14 s (flicked: off that way at 4 m/s). It kills nothing: every person and animal within 9 m drops where it
  stands and lies twitching, its body crackling blue-white, for 3.5 s after the ball has gone (folk.js `_zap`). Arcs
  leap from it every 0.14 s or so, to a stunned body first, and light the land where they land.

The drawing (`src/gpu/wgsl/streaks.js`) has 58 instances now: eight bolts of six ribbons, the old portal rims, and the
ball's core, glow, arc and crackle. The frame's uniforms grew by `bolts2`, `boltx`, `orb` (slots 476..595).

## Time (`RUSH`, `ERA`)

- **Held on, ever faster**: fast forward runs as before for its first second (up to 8 times), then doubles every
  1.2 s, to 512 times; the line under the aim says how fast ('Fast forward ×64'). The simulation itself runs at most
  12 times as fast (its steps would be too long to hold together beyond that); the world's clock at most 24.
- **Shows what it comes to**: the area comes to look like the future, ever more as it is held (all of it 8 s in): the
  colour drained to ash and soot, then a smoky red-brown cast; on the ground soot, cracks, and far ahead embers glowing
  in them; over a wide area the sky goes to red-brown smoke. From 0.35 of the way on, **bombs** fall in it (within
  120 m of the aim), one every second or so, more often further ahead: a burst of flame, a crater, a ring of force, a
  boom. A rewind held on goes back the same way into the past: the wild land before anyone, deeper and greener, in a
  warm light, moss over the ground.
- **Kept after**: let go, the area keeps the look of what it came to (`Powers.eras`, six at most), until the game is
  reset. A rewind held over one ahead takes it back toward now and past it, into the past; fast forward the other way.

Tests: `tools/tests/powers.test.mjs` (lightning, more; time made more), `tools/tests/folk-blame.test.mjs` (ball
lightning stuns, never hurts). Pictures: `tools/tests/lightning-views.js`, `tools/tests/time-views.js`.
