# sword-show: the Sword made seen (round 5)

Branch `ccr-b27f577a-uc4k9k-sword-show`, from the development branch at f0df5ae (build 507). Merges third, after
sword-core and sword-ground. Written as the work goes.

## What is built

- **src/gpu/figure.js** — parts 6 (blade, 12 triangles: a diamond-section blade 1.0 m long, 5 cm wide, 1.2 cm thick,
  its tip a wedge) and 7 (guard and grip, 24 triangles): +36 triangles, vertex layout unchanged (stride 28). `Fig`
  gains `sword : vec4f` (floats 8..11 = `sword.pose`: drawn, phase, kind, realm). rotY/rotZ as `my`, `mz` matrices
  next to `mx` (mat3x3f), the trunk twist, and every swing kind as a row of keys in one table (`SWING_KEYS`) that the
  vertex shader and the CPU (`figTip`, for the tip trail) read alike. Realm II plays rows 11..14 for kinds 1, 2, 3, 7:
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
- The phantom blade: it lands over the first half of its age, and the afterimages trail it by 0.1 of its age each
  (0.06 s if its life is 0.6 s). It stands in the vertical plane of the cut, 6 % of the line's length tall (4 m to
  60 m), pointed at p1.
- The half rim (FX_HALFRIM): p0 the portal's centre, p1 - p0 how far and which way that half slides (along the cut),
  p2.x the radius; the half drawn is the one on the left of p1 - p0 (left = (dz, 0, -dx)), so the core's two
  instances for a cut portal, with opposite p1 - p0, draw the two halves. p2.w (seed) above 0.5 colours it as the way
  out (teal), else the way in (violet).
- The flying swords' trails are kept by the order of the FX_FLYING instances in `sword.fx` (the k-th flying sword of a
  frame is the k-th of the next); a jump of over 30 m starts a trail afresh.
- The knob's level 1 "trail every other frame": the tip trail takes a new place every other frame (it is drawn every
  frame, so it does not flicker), afterimages and sparks are off; level 2 also drops the flying swords' trails.
- The seam's far side is the side of the line away from the player (the post line carries no normal).

## Interface for the clouds

(see below, filled in as built)

## Interface changes

None so far.
