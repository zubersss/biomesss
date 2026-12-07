# Lightning and time made more (build 937; time put back to speed alone in build 947; two looks of lightning in build 950)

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

## Two looks (build 950: `BOLT`, `PLAIN`, `GIANT`)

The owner after build 949: "make the regular chain lightning the old lightning it was before but the volley into the
new one and make the big strike into the old one as well but make it more powerful like 3x".

- **The old look** (as before build 937), every bolt but the volley's: a tap, the Chain, a storm's, the Gather's
  thunderhead's. It strikes at once, a jagged line from a cloud 140 m up (its top up to 15 m off to the side, kinks of
  9 m narrowing to 2 m at the ground), drawn for 0.3 s, bright, dim, bright again, gone. No leader, no branches, and it
  branches onto nothing (`PLAIN`; the drawing in `streaks.js` as it was in build 936).
- **The new look**, the volley's alone: everything said above under "Every bolt" and "Branching" (`BOLT`). Its branches
  onto the tallest things are struck (a strike that hurts, thunder) and heated while a brush slot is free; with two
  dozen bolts coming down, mostly they are only drawn and heard.
- **The giant bolt**, in the old look, about three times what build 937 made it: three times the heat (at 3) over 16 m
  round (9 m before: about three times the ground) for 0.9 s, a blast of force 144 m out at 3 (48 m at 1), the ground
  shaken up to 420 m off (140), a 12 s roll of thunder (4.5), a flash 2.2 times a plain one's (1.6); whoever stands
  within 12 m of it is struck (4.5 m for a plain bolt), and houses within 8 m of their walls (3 m) are hurt nearly as
  hard as three plain strikes. 3.5 times as thick and bright as a plain bolt, from 320 m up, drawn for 0.6 s; it branches
  onto nothing now.

Each bolt carries its look to the drawing in the spare place of its first branch (`Powers.boltx`, the 8th of its
twelve: 1 for the new look); the land's light from a bolt waits for the stroke only in the new look (`painted.js`).

## Time (`RUSH`)

- **Held on, ever faster**: fast forward runs as before for its first second (up to 8 times), then doubles every
  1.2 s, to 512 times; the line under the aim says how fast ('Fast forward ×64'). The simulation itself runs at most
  12 times as fast (its steps would be too long to hold together beyond that); the world's clock at most 24.
- **The rewind too** (build 947): held on past its first second it goes back faster, doubling every 1.2 s, to 16
  times as fast as at first ('Rewind ×8'): the land, the water, the snow, houses mended, all drawn back sooner.
- Build 937 also showed what the area came to (a doom ahead, with bombs falling, and a wild past) and kept that look
  after the thumb was lifted. The owner on build 946: "get rid of the future and past look though just make it speed
  or reverse things": gone in build 947 (`ERA`, `Powers.eras`, the bombs, the frame's `eras` slots, the looks in
  `timeTint`, the painted ground and the sky).

Tests: `tools/tests/powers.test.mjs` (lightning, more, and its two looks; time made more), `tools/tests/folk-blame.test.mjs` (ball
lightning stuns, never hurts). Pictures: `tools/tests/lightning-views.js`.
