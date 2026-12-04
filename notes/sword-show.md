# sword-show: the Sword made seen (round 5)

Branch `ccr-b27f577a-uc4k9k-sword-show`, from the development branch at f0df5ae (build 507). Merges third, after
sword-core and sword-ground. Written as the work goes.

## What is built

- **src/gpu/figure.js** — parts 6 (blade, 12 triangles: a diamond-section blade 1.0 m long, 5 cm wide, 1.2 cm thick,
  its tip a wedge) and 7 (guard and grip, 24 triangles): +36 triangles, vertex layout unchanged (stride 28). `Fig`
  gains `sword : vec4f` (floats 8..11 = `sword.pose`: drawn, phase, kind, realm). rotY/rotZ as `my`, `mz` matrices
  next to `mx` (mat3x3f), the trunk twist, and every swing kind as a row of keys in one table (`SWING_KEYS`) that the
  vertex shader (from a 3.6 KB uniform buffer made and written once at load, `engine.figKeys`, binding 3 of the
  figure's group: a const array read at a runtime index would be copied into each vertex's own memory by the phone's
  compiler) and the CPU (`figTip`, for the tip trail) read alike. Realm II plays rows 11..14 for kinds 1, 2, 3, 7:
  1.5 x the arc and the twist (chop 240° instead of 160°, sweep ±150° and a 60° twist instead of ±100° and 40°,
  thrust and guide deeper and higher). In realm II the blade floats upright 0.4 m off the right shoulder (bobbing
  1.5 cm each way at 0.5 Hz), flies to the hand over phase 0..0.2 of a swing and back over 0.75..1. The tear (9) is
  both arms crossed then flung wide with the blade left at the shoulder; the still (10) is the blade raised upright
  before the face, held from 0.2 to 0.6, then drawn level to the right. Realm I's guide hides the blade (the sword
  itself flies, FX_FLYING). The blade glows steel white (realm I) or gold (realm II), brightest at its edges (the
  part number runs 6.0 at the spine to 6.8 at the edges, interpolated: no texture).
  With `drawn = 0` and kind 0 the old vertex path runs unchanged and the blade is clipped away.
- **src/gpu/swordfx.js, src/gpu/wgsl/swordfx.js** — one pipeline made at load (premultiplied blend, depth 'greater', no
  depth write), one storage buffer (66 instances x 4 vec4, then 64 x 8 flying-sword trail places, then 12 x 2 tip
  places: 12.6 KB, made at load), one draw of 32 segments per instance, only while there is any (or while warming).
  Kinds: slash, phantom (with 3 afterimages), ring, flying sword (with its 8-place trail), rift, time sheet, half rim,
  tip trail, sparks, arc.
- **src/gpu/wgsl/post.js** — `struct P { scale, grade, seam, band }` and the design's flat lines (8.3), no branch, still
  one read.
- **src/gpu/engine.js** — figUBO 12 floats from `sw.pose`; postUBO 16 floats (`_swordSeam`: the seam projected each
  frame); `swordfx` made after the streaks and prepared right after the figure's uniform is written (it reads the pose
  from there); the Sword's stamps in `_cloudEdits` and the kind-16 `still` guard; `this.cloudBase = base` in
  `_skyUniforms`.

## Decisions

- The phases: the strike lands at phase 0.5 of every swing (keys at 0, 0.2, 0.4, 0.5, 0.6, 1). sword-core drives the
  phase; for a realm-II strike the 0.3 s intent should run phase 0 -> 0.5 and the 0.6 s return 0.5 -> 1.
- The phantom blade: it lands over the first half of its age, and the afterimages trail it by 0.133 of its age each
  (0.06 s of sword-core's 0.45 s life). It stands in the vertical plane of the cut, 6 % of the line's length tall (4 m to
  60 m), pointed at p1.
- The half rim (FX_HALFRIM), as sword-core writes it: p0 the portal end's centre, p1 - p0 the unit way that half goes
  (the cut's normal, + or -), p2 = (radius, the cut's direction). The half drawn is the one centred on p1 - p0; it
  slides 0.6 radius that way over the first 60 % of its age and folds shut toward its middle.
- The flying swords' trails are kept by the order of the FX_FLYING instances in `sword.fx` (the k-th flying sword of a
  frame is the k-th of the next); a jump of over 30 m starts a trail afresh.
- The knob's level 1 "trail every other frame": the tip trail takes a new place every other frame (it is drawn every
  frame, so it does not flicker), afterimages and sparks are off; level 2 also drops the flying swords' trails.
- The seam's far side is the side of the line away from the player (the post line carries no normal).

## Interface for the clouds

For clouds-new, which keeps reading this (and for anyone who replaces `engine._cloudEdits`):

- **What the Sword stamps.** sword-core lists burn stamps in `sword.stamps` (Float32Array(64 x 4): x, z in window
  metres, R in metres, burn per second at the middle) and `sword.nStamps`; each lives 2 s (the core ages them out).
  - Lines up to the sky (Heaven Splitter, the Ten-Thousand Swords' path, the Space Cut's rift): a stamp every 120 m
    along the line inside the window, R 160 m, burn 1.5 /s.
  - A Mountain Leveller whose plane is at least `cloudBase` - 280 m: stamps round its rim every 120 m and over its disc
    on a 240 m grid, nearest the player first, at most 64.
  - Realm I never reaches the clouds.
- **How it reaches the clouds today.** In `engine._cloudEdits`, after every other power's stamps (and the black hole's
  and the storm's), at most 4 of the Sword's stamps a frame go through `this._editStampAt(x, z, R, burn, 0, 0)`, so at
  least 8 of the 12 places (`EDIT_STAMPS`) stay the other powers'. They take turns: the turn (`engine._swordTurn`)
  moves on by the number placed only on frames that paint (`ed.run`), so no stamp is skipped; each is placed with its
  burn x (stamps listed / stamps placed), so its burn per second over its turns is the core's. Frames that paint come
  every 0.06 s while anything adds to the map.
- **Half-plane time.** The kind-16 branch is `else if (kind === 16 && still)`: a Time Cut's stop (a time brush with
  dx, dz set: it acts only beyond its line) neither heals the marks nor ages them as a disc. The Sword greys its own
  side through the post seam instead.
- **The cloud base.** `engine.cloudBase` is set in `_skyUniforms` to the base the clouds are drawn at (window y);
  main.js copies it each frame into `sword.cloudBase` (sword-core). clouds-new: please keep setting
  `engine.cloudBase` (or tell the coordinator the new name).
- **A request to clouds-new: a narrow line stamp.** The marks map's texels are 64 m (`EDIT_TEXEL`), so a lane burnt by
  a chain of round stamps can be no cleaner than about two texels (some 130 m), with scalloped rims. A cut through the
  clouds wants a straight, narrow lane: a stamp kind that takes a segment (x0, z0, x1, z1, half-width, burn) and burns
  a capsule, at a finer texel near the line or as an analytic lane read by the march, would make Heaven Splitter's
  cloud lane as exact as its cleft. Until then the Sword uses the round stamps above.

## Review (one adversarial agent on the diff) and what was done

- Confirmed correct: the old vertex path untouched with `Fig.sword` = 0; `figTip` equal to the shader line by line;
  post.js bit-identical with the seam off; `_swordSeam` side, clipping and no NaN; the stamps' bounds; buffer offsets.
- Fixed: the garbage test was flaky (its own harness boxed numbers); the swing table moved from a WGSL const array to
  a uniform buffer; the tip trail restarts on a fresh swing and on a jump of over 10 m (a window move), and is
  uploaded only on frames it takes a place; an end clipped behind the eye can no longer overshoot the other end.
- Left as is: flying-sword trails follow the order of FX_FLYING instances (a sword that ends shifts the later ones'
  trails by one; at most 8 places smear); the Sword's cloud stamps keep their burn per second only on average (each is
  placed with burn x listed/placed, and CLOUD_EDIT clamps a painting's burn at 1).

## Interface changes

None to the fixed interfaces. Inside sword-show's own lines: the figure's bind group gains binding 3 (the swing
table); `engine.figKeys`.

Requests to sword-core (seen by reading its branch, not needed for the interfaces):
- **Swing timing.** sword-core starts each swing at the moment of the cut (`_swingTo(kind, T)` sets phase 0 at the
  strike) and, in realm II, restarts it at the strike after the intent's own swing. The figure's swings (DESIGN.md
  8.1) wind up over phase 0..0.4 and land the blow at phase 0.5, so as sword-core has it the blade lands about 0.2 s
  after the cut, and realm II winds up twice. For the blow to land on the cut: start the swing 0.5 T before the strike
  (realm I: start it at the release with the cut 0.5 T later, or play phase from 0.5 at the strike), and in realm II
  let the intent's swing run on through the strike (T = 0.6 s from the intent's start: phase 0.5 at the strike)
  instead of starting a new one.

## Measurements (software GPU in the container; no phone timings)

- **No Sword: bit-identical.** still-ab.js, prairie `start` and `h60`, this branch against the development branch
  (f0df5ae): the only differing pixels are the build number's label (38..110 x 522..535).
- **Counts** (sword-show.js `cost`, prairie): no Sword 4 passes / 68 draws; the Sword idle (sword in the hand, no
  light) 4 / 68; a rift's seam with the grey 4 / 68; twenty light instances with the seam 4 / 69 (+1 draw). The
  figure: +36 triangles (716 instead of 680). Idle adds no pass and no draw.
- **Post pass** ('to screen', the GPU's timer, 2 rounds x 8 frames each, ms in software): no Sword 51.8, idle 55.6,
  seam + grey 53.3, light + seam 52.0: within the run's noise (idle without a seam reads higher than with one). The
  post shader gains six flat lines, no branch and no read. The picture pass read 0 in software (its slot's pair too
  close for the counter), so the main pass is shown by counts: one draw of at most 65 x 64 triangles.
- **Hot shaders** (GRANULAR, GROUND, painted.js, terrain.js, timeTint): not touched by this package.
- **Bytes per frame** written to the GPU: figure +16 B (12 floats instead of 8), post +32 B (16 instead of 8), the
  sword light only while it lives: 64 B per instance, + 128 B per flying sword's trail, + 384 B for the tip trail on
  the frames it takes a place (a held Ten-Thousand Swords: 12 x 64 + 12 x 128 = 2.3 KB). The swing table (3.6 KB) is
  written once at load.
- **Garbage**: node `--expose-gc tools/tests/sword-show.test.mjs`: the sword light's prepare (20 instances of every
  kind, a flying sword's trail, the tip trail), the tip's pose and the seam: under 1.2 B a frame over 30000 frames
  (noise; the same loop with nothing in it reads 0.2).
- **Seam side** (same test): 2900 random eyes and lines, 140000 ground points in view: none on the wrong side.
- **Rehearsals**: `node tools/bench-dry.cjs costs`: ok, errors: none; `check`, `check "&benchplace=snow"`, `check
  "&benchplace=desert"`: errors: none each.
- **no-compile.js** with a live Sword set on `world.sword` (the figure swinging in realm II, ten light instances of
  every kind, the seam and grey, four cloud stamps): PASS, 0 creations at every level.
- **Unit tests** (flight, powers, governor, lod, makerect, bench-costs, move-harness, sword-show.test): all pass.

## Pictures (notes/sword-show/, 602 x 270)

realm1-idle, realm2-idle (floating at the shoulder), swings-realm1-and-chop2 (chop, sweep, thrust, dash, sheathe,
guard, guide; and the realm-II chop: bigger, gold), realm2-tear, realm2-still, one-line-slash, sig-minus0.2 / sig-0
(the signature: the intent's dim grey, then the phantom blade coming down with its black edge), crescent-arc,
gold-arc, ten-thousand-swords (with their trails), rift-seam, time-grey and time-grey-turned (the grey stays beyond
the line as the eye turns), portal-cut, desert-rift, snow-crescent.

## What the owner's Quick check should show

The Quick check runs no Sword, so it should read as before (the figure's extra triangles are not drawn without the
Sword). With the Sword (after sword-core): a steel sword in the hand in realm I; a gold sword floating at the right
shoulder in realm II that flies to the hand for each strike; each ability's swing; and its light.

## Risks for the phone

- The figure's vertex shader: a uniform branch, then for the Sword ten table reads and a few 3x3 matrices per vertex
  (716 vertices' worth of indices, 544 vertices): small. The table is a uniform array (no per-vertex copy).
- The sword light: transparent ribbons, blended; the rift's and time sheet's strips can cover a large part of the
  screen (a 120 m rift 50 m away covers the top third): fill cost while they live (6 s, 8 s). The knob 'sword' (level
  1: no afterimages or sparks; level 2: no flying-sword trails) sheds some.
- The post pass: six flat lines more, the same one read.

## Not finished / open

- The swing timing against sword-core (see Interface changes): the blow lands 0.2 s after the cut as sword-core has
  it now.
- The Leveller's arc at large radii was only checked from close (crescent-arc, gold-arc); my wide test views framed it
  off the screen.

## With sword-core merged (a3a7a64)

Its src/game/sword.js replaces the stand-in (the shared head checked identical to sword-common.txt). Unit tests
(sword, flight, powers, governor, lod, makerect, bench-costs, move-harness, sword-show.test) pass. still-ab with the
Sword not chosen: the 3D picture identical to the development branch (only the build label and sword-core's new
Sword button differ). Driven through the real interface (touch.setSword, taps on the pad): with-real-core.jpg shows
realm I chosen, a One Line tap (the slash), realm II chosen (the blade floating), the realm-II intent (grey), the
strike and the Space Cut's rift. The draw-line stand-in after the streaks stays until sword-ground lands.
