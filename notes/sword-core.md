# sword-core (round 5): the Sword's brain and hands

Branch `ccr-b27f577a-uc4k9k-sword-core`, from the development branch at 66d9448 (after ae457a8, folk-blame merged).
One session builds all four Sword packages in order (core, ground, show, things); this is the first.

## What it is, in plain words (for the owner)

The Sword is the eleventh power. It has its own button beside the page button. While it is chosen the five power
buttons become the five abilities of the realm, and the page button becomes the realm switch (I, II). Realm II's
first three buttons are realm I's in gold with a dashed halo (the super versions); its last two (Space Cut, Time
Cut) have their own pictures and no halo. Every ability keeps its own place on the size slider, and the slider says
what it sets ("depth 12 m", "radius 60 m", "length 600 m", "whole map").

The gesture is the same for all ten: press the big button where one end should be, turn the view with the same thumb
to the other end (the faster the thumb, the faster it turns; held at an edge of the screen it keeps turning that way;
the view narrows to 0.6 x while drawing, for precision), let go to strike. A tap makes the quick form along the view.
To cancel: bring the aim back to where you pressed and let go, or rest the thumb on the lit Sword button until it
turns red and let go there. The menu cancels too.

What this package does alone (before the ground, the show and the things land): the cuts exist as exact records and
per-frame events; the mark on the ground shows the stroke from A to B (white in realm I, gold in realm II); mist puffs
are split, bolts snuffed, the black hole ended, portals cut; dust devils end; time stops beyond the Time Cut's line
(the far side's water, sand, fire, folk, mist stop; your side runs); the Space Cut's two ends become a portal pair you
can walk or fall through; the player falls into drawn slots (half >= 1.2 m) and carved clefts, and the Iaido dash
carries the player along its path. Nothing is drawn or carved yet: that is sword-ground's and sword-show's.

| ability | drag (press, turn, let go) | tap |
|---|---|---|
| I-1 One Line | a 0.3 m slit exactly A -> B, depth from the slider (12 m) | 12 m straight ahead, from 1 m in front of the feet |
| I-2 Crescent | a level cut about the player at A's height, from A's bearing round to B's (up to a full turn) | a full circle at the waist |
| I-3 Flying Sword | held: a sword follows the aim at 45 m/s for up to 6 s cutting a groove (a joined record every 4 m) | the Piercing Bore: a 1.2 m shaft at the aim |
| I-4 Iaido Dash | B = the aim, capped at the slider's length; let go: 0.15 s dash, one slash plane (25 degrees), still 0.6 s | dash along the view by the slider's length |
| I-5 Sword Ward | held: three blades orbit for up to 20 s (published in `sword.ward`) | one parry and a small ring of force |
| II-1 Heaven Splitter | a cleft exactly A -> B, kerf |AB|/10 (1.5-15 m), floor min(rim - 60 m, lowest ground on the line - 20 m), after 0.4 s of stopped time; "whole map": the whole line (or a ray from the near end when the line would pass the feet) | from half + 4 m ahead, the slider's length; "whole map": a ray |
| II-2 Mountain Leveller | everything above A's height in the drawn sector, up to 1500 m round or the whole map; a ring of force | a full circle at the aim's height |
| II-3 Ten-Thousand Swords | held: twelve swords (12 m ring) follow the aim at 90 m/s for 10 s, a 24 m swath (a record every 8 m) | the Sky Piercer: a carved shaft 15 m round, 150 m deep |
| II-4 Space Cut | a black rift exactly A -> B (at least 8 m) for 6 s; its ends are a portal pair; it seals with a flash and a ring, leaving a hairline seam | from 6.5 m ahead, the slider's length |
| II-5 Time Cut | no stop alive: time stops beyond the line for 8 s (the whole map by default). A stop alive: a severing stroke, a pending cut exactly A -> B on the stopped side (at most 8), refused on the running side ("beyond the line") | a stop alive: time resumes and every pending cut lands in that frame. None: beyond a line through the aim the world is drawn back for 3 s |

Realm II strikes (but the severing strokes and the Time Cut's taps) wait out 0.3 s of intent: the picture dims, greys,
the camera pulls back 3 m, a slow-time pulse; then the strike with the phantom blade, a flash, the bell and thunder.

## Files

- `src/game/sword.js`: the shared head exactly as sword-common.txt (checked byte for byte at the first commit), then
  the real `Sword` class with the interface fields and methods of sword-common.txt section 2, and `timeInto`,
  `SWORD_HINTS`. Beyond the interface it publishes for main.js: `meter`, `sounds`/`nSounds`, `dash`, `used`, `held`,
  `busy()`, `riftFall(x, y, z)`, `floorAtAll` (tests).
- `src/game/powers.js`: only the hook lines of DESIGN.md 4 (SWORD, NAMES, WIDE, `timeSide` and its factor in
  `timeAt`, the constructor, shift, reset, `update(..., cam)`, `tick`, the held-chain guard, the cast and release
  lines, the release guard, `else if (i === SPACE)`, the mark).
- `src/ui/touch.js` + `site/index.html` (CSS): the Sword button (214 degrees, radius 142 s, size 15 s), abilities,
  realm switch, halo, `sword`, `realm`, `ability`, `swordAreas`, `cast.cancelled`, `cast.moved`, the thumb's turn
  (gain 0.3-1 by speed), the edge turn in `take()`, the resting cancel, `releaseAll` cancels, keys g / 1-5 / tab or
  p / arrows with e, `setSwordMeter`. POWERS stays at ten.
- `src/game/camera.js`: `fovScale`, `pull`.
- `src/audio/sound.js`: a bell (3 partials), a second ringing voice and a sub, built in `start`; `sword(what, power)`
  for draw, cut, heavy, thrust, sheath, parry, tick, whoosh, fly, ward, swarm, rift, seal, stop, resume; `tap(10)`.
- `src/main.js`: every line of sword-common.txt section 5.
- `src/core/bench.js`, `src/game/benchscript.js`: the driver's sword fields, casts `{ power: 10, realm, ability }`,
  `swordSegment` appended by `&benchsword`.
- Tests: `tools/tests/sword.test.mjs` (new), Sword lines in `powers.test.mjs`, `flight.test.mjs`,
  `tools/touch-test.cjs`; pictures `tools/tests/sword-core-ui.js`.

## Decisions (where the design left room, or this file differs)

- **Folding at 512.** The design folds "the oldest" and removes it "at the next fold", which leaves no slot for the
  new record at the first overflow. Here: from 496 records on, joined path records nearly in line are merged first
  (3.10 step 1); if still 496 or more, the 16 oldest that are not a live rift are marked `F_FOLDED` (gen++) and are
  removed on the next frame's tick, so the ground sees each folded record for exactly one frame. Only if 512 are
  reached in one frame are the oldest folded removed at once.
- **Merging** happens only at the full list (3.10), never as a path is cut, so every record keeps the E_CUT it
  struck with.
- **Hints.** The first three uses of each ability are counted in localStorage `swordHints` (by `sword.used`); the
  hint is shown with the toast when that ability is chosen while it has been used fewer than three times (a
  `shell.hint` would be overwritten the next frame by the power's form).
- **The post seam's side.** The greyed (stopped) side, and the rift's sheared side, are the side the normal
  (-(z1 - z0), x1 - x0) of `post[2..5]` points to; the core orders the ends so the player is on the other side.
  sword-show must use this convention (Interface note below).
- **The Iaido dash** moves the player in main.js after `powers.update` (the dash starts in `cast`, ages in `tick`).
- **The rift's fall-through:** main.js asks `sword.riftFall(x, y, z)`: inside the open slit and 8 m below the
  ground, the player comes out 4 m past the end farther from where they fell in, 10 m above the ground, through
  `moveTo(..., 'portal')`.
- **CPU cuts** (mist, bolts, hole, portals) are done the moment an event enters `events` (so each event once,
  queued ones on the frame they move in). The rift's own portal pair is not cut by its own VOID event.
- **The ward's mist and bolts** are the core's (each puff split once by a ward); creatures and shots are the things'.
- `cast.moved` (new on touch and the bench driver): the thumb has moved 0.32 pad radii; drives the FOV ease and the
  edge turn.

## Interface notes for the other Sword packages

- `post[2..5]` side convention: above.
- `sword.fx` instances FX_RIFT and FX_TIME are written every frame while they live (age = t / life); FX_FLYING for
  the flying sword, the swarm and the ward's blades every frame while held (age 0, p1 - p0 a unit direction);
  everything else lives in an internal list and is aged by tick.
- E_CUT for a SHAFT carries an explicit vertical plane (the camera's right) in V_NX..V_NZ / V_PX..V_PZ.
- Pending records (F_PENDING) emit E_CUT when they land, with R_BORN reset to the landing time.

## Interface changes

None needed so far.

## Measurements

- **Shaders:** sword-core changes no shader (the GPU half-plane line is sword-ground's). No pipeline, texture, buffer
  or bind group is made; nothing is uploaded: 0 bytes a frame to the GPU, 0 passes, 0 draws. Hot stages: unchanged
  (nothing to time; the half-plane select is timed by sword-ground).
- **CPU, no garbage:** `node --expose-gc tools/tests/sword.test.mjs`: 600 frames of a held Flying Sword (records made
  along the way) and 600 frames of 100 records under a rewind brush (the heal) each leave under 64 kB of heap growth
  after GC (the test's bound; measured well under it). The meter's words are made only when they change; aimAt's
  height function is made once.
- **floorAt:** the 32 m buckets give the plain loop's answers on 10000 random points over 120 random records (both
  `all` true and false). With no records it returns `ground` at once (the game's ~600 calls a frame cost nothing).
- **Rehearsals** (software GPU): `bench-dry check` default, `&benchplace=snow`, `&benchplace=desert`: errors none.
  `bench-dry costs`: errors none, costs check ok (2 legs, 12/12 parts, sweep). `&benchsword`: see below.
- **Unit tests:** sword.test.mjs (all), powers.test.mjs (with the Sword lines), flight, governor, lod, makerect,
  bench-costs (--expose-gc), move-harness --check: all pass. touch-test.cjs: ALL PASS, its new Sword run included
  (realm switch and halo, the stroke turning the view with no direction, the edge turn > 0.3 rad, the resting cancel
  turning the button red and striking nothing, a pass over the button striking, leaving bringing the power back).

Pictures (notes/sword-core/, 1204 x 540): prairie-realm1.jpg (realm I's abilities, the slider "depth 12 m", the
toast with the first-use hint), desert-realm2.jpg (realm II: the halo on 1 to 3, the realm button II, gold),
desert-drawing-fov.jpg (a Heaven Splitter being drawn, the view narrowed to 0.6 x, the meter "59 m"),
prairie-toast-struck.jpg (after the strike). The mark A -> B is the existing reticle line (kind 6, gold): thin in the
desert picture; the cuts themselves are drawn by sword-ground.

## Review fixes (an independent review of the diff, all confirmed, all fixed, each with a test)

1. A Time Cut drawn at an angle never let time run again on a tap: the stop's pulse was found by comparing a
   Float32Array value with a full-precision number. Now compared with `Math.fround` (and its middle too).
2. Garbage every frame while the Sword was chosen: `swordSlider` (strings) each frame in `cast`, a closure per house in
   `aimAt`'s box test and per call of the line clip. Now the slider's value is worked out only when it changes, and the
   box/clip slabs are a method writing scratch fields. The ground march was split out of `aimAt`, its result passed
   through a typed array (a number returned from a call that is not inlined is boxed). Measured in node with the
   functions optimised: tick + cast 0.8 B a frame, aimAt over 40 folk and 40 houses 1.7 B a call (was ~280 B). The
   unit test now measures allocation with no GC in between, after a long warm-up.
3. A rift sealing wiped portals the player had opened since: now only the rift's own pair is closed.
4. Events kept stale record indices (V_REC) when a record was removed later in the frame or while queued: `_remove`
   now keeps every event out this frame and every queued one pointing at its record (-1 if removed).
5. The first-use hints of Flying Sword and Ten-Thousand Swords were used up in one flight (a use counted per 4 m);
   the Ward's never counted. Now one use per start.
6. The full-list merge could lose its place after a removal, and the fold could take pending records (which then never
   landed). Both fixed. Also: an Iaido dash whose middle lies in stopped time now waits and lands when time resumes
   (it was dropped).

- **Swing timing (sword-show's request):** a swing whose blow lands at a strike is played from phase 0.5 (the figure's blow,
  DESIGN.md 8.1); a realm-II intent's swing is 2 x the intent long, so it reaches 0.5 at the strike, and runs on through it
  (no second wind-up). Tested.

## Left to do / not finished

- The pictures of a cut being drawn only show the mark; faces, light and the figure's sword come with the other
  three packages.
- `P.clock` (wide-mist-time's `_clock`) has not landed: when it does, its `f` gains `* timeSide(b, o, x, z)` (one hook
  line, sword-core's, at the merge) and the test line of DESIGN.md 12 is added.
- The hints are shown with the toast when an ability is chosen (first three uses), not through `shell.hint`.
- A sketch of the ground package (carve pass and faces, compiling, not finished) was made here before the handover
  gave sword-ground to its own session: branch `ccr-b27f577a-uc4k9k-sword-core-groundsketch`, for reference only.
