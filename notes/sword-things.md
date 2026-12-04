# sword-things (round 5): what the Sword's cuts do to what stands on the land

Branch `ccr-b27f577a-uc4k9k-sword-things`, from the development branch at f0df5ae (folk-blame already in: build 507).
Design: tools/workflows/sword/DESIGN.md 5.11, 9.1, 9.2, 9.5, 11, 12. Brief: tools/workflows/r5-prompts/sword-things.txt.

(Written as the work goes; the report at the end.)

## What was built

- **src/game/folkcut.js** (new; keeps folk.js's own edits to a few lines for the merges): the class `FolkCut`, which
  `Folk` owns as `this._cut`.
  - `sever(ctx, sword)` (through `Folk._sever`, called right after `_sense` in `update`): for each `E_CUT` / `E_THING`
    event (pending ones skipped) and the ward:
    - creatures tested with `eventHits` (feet to height × size; radius 0.3 m for people, half the longer of width and
      0.7 × length for animals), cut with `eventPlane` at their middle (moved through the middle when it passes
      outside the body, as a bore's plane can), taken out with `_swallowed` (the village's count goes down), and
      collected; at the frame's end the nearest 24 to the eye get bodies (two halves each).
    - standing wholly above a level cut: not cut (they fall onto the shelf through `floorAt`).
    - houses: hidden (`h.cut`, skipped by `fill` and the chimney smoke), `h.damage = 1` at once (so a village put
      away while the halves fall keeps it as rubble, and the house's own damage watch in `_house` sees no jump: no
      blame is judged there), two house halves; after 8 s the house shows again as rubble. Wholly above a level cut:
      `h.y = V_Y`, rubble at once.
    - shots: crossing a cut this frame (or inside the ward): two pieces, cut by the stroke's plane where it crosses the
      shaft within its length, else square across the middle; the flight ends (no hit dealt).
    - pieces already cut: knocked 2 m along the stroke's normal (with a hop and a turn about the upright); an animal's
      half with its second plane free is cut once more (a new pool entry keeps the other side); people's halves are
      only knocked; house halves take a second plane and are pushed; shot pieces are thrown.
    - the door: `folk.happened({ kind: 'sword', fromPlayer: true, harm, hurt, x, z, r, x0, z0 })` once per event that
      touched anything or passed within 120 m of a creature, with the shapes of 9.1 (whole-map lines clipped to the
      window; a sector under 180° as the stroke along its bisector, r = R sin(|sweep| / 2); a shaft as a disc; a dash
      as its path, r 2); and once per frame in which the ward severed anything. `hurt` is one array, used again.
      Nothing here calls `_anger`, `_alarm` or `_hurt`, or touches `village.angry`.
  - `bodies(dt, sword)` (through `Folk._bodies`, right after): halves still for 0.25 s + `V_DELAY`, aged by
    `sword.timeAt(x, z).scale`; then by the plane's lie (level: the top slides off along the stroke at 2 m/s and tips
    over the edge and falls; the lower part stands 0.4 s then topples; upright: both topple away from the plane over
    0.6 s; between: the upper slides down the cut, the other topples). They rest on `floorAt(…, true)`, fall into cuts,
    are gone 8 m down a rift, fade under rewind ≥ 0.5, and lie 10 minutes or until their place is wanted.
  - `fill(draw, sword)`: rows for the cut twins (layout in folkcut.js's header).
- **src/game/folk.js** (sword-things' lines only): the import, `this._cut` in the constructor, `_sever` and `_bodies`
  after `_sense`, `if (c.gone) { this._remove(c, i); continue; }` at the top of the creature loop, `_ground(c, x, z)`
  = `sword.floorAt(x, z, map.solidAt(x, z) + c.fix, false)` at the three ground lines (and a creature whose ground
  drops more than a metre below it, where the Sword lowered it, goes into the air and falls in), `sword.pushOut` after
  `_keepOut`, `_cut.clear()` in `_clearAll` (Reset), `_cut.shift` in `shift`, `h.cut` skipped in `fill` and the smoke.
- **src/gpu/folk.js, src/gpu/wgsl/folk.js**: five cut twins (`PEOPLE_CUT`, `BEASTS_CUT`, `SMALL_CUT`, `HOUSES_CUT`,
  `SHOTS_CUT`), made from the shaders' own text at load by exact replacements that throw if the text drifts. The test
  is placed after the body-local pose and before the whole-body turn; the far side of each plane is discarded, nothing
  is culled, and where the inside shows through the opening it is painted flat and pale and lit by the plane's normal.
  `drawCut(pass, c)`: one draw per twin with halves; one discarded instance before the eye while `sword.warm > 0`.
- **src/gpu/plants.js**: `cutTrees(sword, map)`, `drawCut(pass)`, `reapplyCuts()` (end of `reload`), `clearCuts()`,
  the size shadow, the queue, 512 cut trees, 4096 stumps, 8192 hidden plants, and the `PLANTS_CUT` twin.

## Decisions (and where they differ from the design)

- **Halves' motion in the shaders.** People: the half's turn is laid into the pose's own whole-body turn (pitch and
  roll, i3.xy) and yaw (i0.w), decomposed as yaw · rotX · rotZ, with the lunge offsets folded into the position; the
  pose itself is worked out once per half (frozen) and the plane carried through the pose's turn into the frame the
  shader tests in. Animals and small: the frozen row's knocked-over (8) and tumble (9) are read by the twin as a roll
  and a pitch in radians about the middle (the twin's one change beyond the test, made because the original turn
  hides the side it falls to in a hash of the creature's number, which the CPU cannot repeat exactly); the twin
  draws the legs as standing (tilt 0). A creature cut while lying or rearing is drawn in its standing pose.
- **A four-legged half rolls onto its side** rather than toppling end over end "away from the plane": a front half cut
  across the body toppled away from the cut ended standing on its nose. The halves also slide 0.35 m apart.
- **The house twin decides "inside"** by where the wall faces (from the house's middle), not by `front_facing`: the
  house mesh is not wound one way (its own shader flips normals toward the eye).
- **Trees' frame**: metres from the foot, turned its own way (world-aligned); the foot's height on the CPU is the built
  map's (`map.solidAt`), so a level cut through a tree on ground the simulation has moved is off by that much.
  The crown's life at the cut is the built canopy (`map.soil` channel 3 × 3.5), not X.y (the CPU never sees X).
- **The tree twin's instance** is 80 bytes (x, z, size, own | plane | fall | plane 2 | crown life, push), not 64:
  the push of a knocked piece needed a place.
- **Engine hook lines** (sword-ground's) and **src/game/sword.js** (sword-core's) are carried as stand-ins, each in its
  own commit marked "stand-in, drop at merge".

## Left to do / open

(filled in as the work goes)
