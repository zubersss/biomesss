# sword-ground (round 5): the Sword's cuts in the ground and on screen

Branch `ccr-b27f577a-uc4k9k-sword-ground`, from the development branch at 66d9448 (build 507). Built to
tools/workflows/sword/DESIGN.md 3.5, 3.6, 3.8, 3.11, 10, 12 and sword-common.txt (the interfaces).

Work in progress: this file is written as the work goes.

## What is built

- `src/game/sword.js`: the shared head and the stand-in class, character for character from sword-common.txt
  (its own commit, "stand-in, drop at merge": take sword-core's file at the merge).
- `src/gpu/wgsl/cuts.js`: `CUT_GROUND` (writes E, G, H, L), `CUT_STATE` (writes S, X, V, F), `FACES_COLOR` and
  `FACES_LID`.
- `src/gpu/cuts.js`: the carve queue (rules and rects in window metres), the frame's unique tiles (a 64-bit mask per
  window tile), the copies back, the window-move re-bake, folds; the piece list and the two instanced draws.
- `src/gpu/engine.js`: `sword: true` in parts; `this.cuts` made and loaded after the folk; the carve right after
  `sim.step`; `cuts.prepare` and `plants.cutTrees?.()` before the main pass; the new main-pass order (cut bodies and
  tree pieces, the figure, the faces, then the land; `swordfx.draw` after the streaks); `cuts.shift` in `shift`; the
  `_times` exclusion of half-plane time brushes; a timer slot 'pass: sword cuts' (appended last, so every other slot
  keeps its index).
- `src/gpu/wgsl/sim.js`: the half-plane line in `timeAt` (DESIGN.md 3.4, exactly as written there).
- `src/gpu/sim.js`: one line in `_restore`: `this.lastKept?.push(r.i0, r.j0, got.at)` (the `?.` so a Sim without
  cuts never throws; cuts.js sets `sim.lastKept = []` at load).
- `src/core/knobs.js`: the knob 'sword' (work, 3 levels, loss [0.6, 2], gain 0.3, `engine.swordDetail = l`).

## Decisions (and where this differs from the design)

- **`cuts.shift(dx, dz)` takes metres**, not `(di, dj)`: both sides are this package's, and the queue is in metres.
- **Mitres.** I read `sword.mitre[2i]` (end A) and `[2i+1]` (end B) both as tan(half of the path's left turn at that
  joint, walking A to B, "left" as seen from above with y up: the direction (dz, -dx)). A wall at across offset w
  then starts at u = mA * w and ends at u = L - mB * w. If sword-core signs end A the other way, flip `pc.b.x` in
  the faces' vertex stage (one sign). Listed under "Interface changes".
- **Liners inside a carved cleft (the design's "from the floor up to the rim") hid the sky.** A depth-only liner
  nearer the eye than the wall, standing up to rim height, writes depth over the sky beyond the wall's rim (the sky
  is drawn after, depth 'equal' 0): the first picture from inside showed black wedges above both rims. Changed:
  - a liner's top is the rim, but never above the line from the eye to the wall's rim (`linerTop`); from above the
    rim nothing changes;
  - with the eye inside a carved cleft or shaft (below its rim, between its walls), the floor's liner is raised to
    0.3 m under the eye and spans the whole kerf (the CPU writes it into the piece, `pieceBuf` [1].w): the land's
    coarse far pieces that bridge the cleft below the eye then fail (those above the eye face away and are culled).
  - What is left: with the eye deep inside a carved cleft, bits of the land's own trench (the 4.25 m band the field
    never carves, and the coarse ground pieces far along the cleft) can show just above the rim lines. Any depth-only
    face there would hide the sky over the rim instead. The honest limit of a 3 m field with a 4.25 m inset; the
    walls themselves are exact.

## Interface changes

- Mitre sign at end A, as above (no change needed if sword-core uses the same reading).

## Measurements

(to come)
