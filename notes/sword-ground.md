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

## What each ability now does, for this part (in plain words)

- **One Line** (realm I): a razor-thin slit with flat walls and a bright steel rim line, 12 m deep by default, exactly
  from A to B. The grass along it is laid down and fire cannot cross it. Seen from far off it is a dark hairline. In
  dry sand or snow its walls stand 3 s, then pour in and leave a trough that stays. Across water it parts the water,
  which closes over it after 1.5 s.
- **Crescent** (realm I): a level cut. Hillocks and drifts above the plane are planed exactly flat: a flat face with
  fine planing lines, a sharp wall where the sector's edge meets the ground left standing.
- **Flying Sword** (realm I): its groove is drawn as one path, the walls meeting cleanly at each turn. The Piercing
  Bore is a round shaft with walls and a floor.
- **Heaven Splitter** (realm II): a cleft 15 m wide (from 130 m strokes), carved for real at least 60 m deep and down
  below the lowest ground its line crosses: mountains split to their foot, water pours in, the player and the folk
  fall in and show inside. Whole map: it runs across the window and on into new ground as the window moves. From
  inside: exact walls, the sky through the opening. Its rim is gold, fading to steel in 10 s.
- **Mountain Leveller** (realm II): hills planed flat at the aimed height, up to the whole window (spread over four
  frames), with the exact flat cap and walls; sand, snow and ice above the plane trimmed, fire put out.
- **Ten-Thousand Swords** (realm II): a carved swath 24 m wide along the swords' path; the Sky Piercer a carved shaft
  15 m round and 150 m deep that drains lakes.
- **Space Cut** (realm II): the rift is a bottomless black slit while it lives; sealed, a gold hairline seam.
- **Time Cut** (realm II): the stop beyond the line freezes the simulation only on that side (the half-plane line in
  the simulation's time); the picture's own time tint skips it (the post seam greys that side). Severing strokes into
  the frozen world are pale hairlines until they land, then cut like a One Line.
- **Iaido Dash, Sword Ward**: no cut in the ground (nothing of this package).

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

- **The knob 'sword'** is added only where `engine.cuts` exists (the governor test's mock engine has none, so its
  table is as before), and while no cut is drawn its `context` marks it useless for that frame, so the governor never
  spends a trial on it then (a trial that saves nothing costs the other knobs their turn: with it always present,
  governor.test.mjs "a short overload, then back" failed; it passes now).
- **The carve reads less than the design's table suggests**: each rule returns at once for a cell beyond its scar
  band (most of a rect's box), the rims are read only for a carved core or a fold, and only the mask's set bits are
  visited (firstTrailingBit), not all 64. Same results (the crossing compare is bit-equal).
- **The land's own coarseness.** The terrain's level of detail is 2 to 16 m between vertices away from the eye. Round a
  carved cut seen from the air its coarse triangles sag into the hole well past the drawn rim (a square "bevel" round
  a Sky Piercer seen from 30 m up, teeth along a Heaven Splitter from 300 m). The fields are exact (read back: carved
  only 4.25 m inside the walls); the faces are exact; the sag is the land's mesh. A fix belongs to terrainlod.js (not
  this package): refine the nodes that overlap a carved record. Asked of the coordinator.

- **Review fixes** (one adversarial review of this diff, its findings checked and fixed): pending records now show
  their pale hairline (the heal test skipped them: no scar under them yet); the raised floor liner applies only within
  80 m of the eye and never above a piece's own ground (on a cleft running downhill it floated over land and sky);
  past 4096 pieces the farthest (beyond 400 m) become hairlines instead of later records vanishing; a rule taken
  over several frames does its water push and trough only in the first; a window move re-applies a release (loose
  cells, trough) to restored pieces kept before it; the piece list makes no closures per record (no garbage).
  Left as is: the level bake clears crowns (X.y) wherever y < G + 12 m inside the sector, also where the ground
  already lies below the plane (trees there are cut by the plane too).

## Interface changes

- None. sword-core's `_join` sets both mitres at a joint to tan(half the left turn), as read here.

## Measurements

- **With no cut, nothing changes** (software GPU, prairie):
  - still-ab.js, 7 views, this branch against the development branch (build 507 served on another port): every
    picture identical except the build number in the corner; draws and triangles the same in every view.
  - The fields, both copies of every flat field, hashed after five scenarios (dry, a slowing time brush, a whole-map
    stop, a rewind after pouring water, and six drawn frames): identical to the development branch in all five
    (`sword-cost.js &swc=fields`, run on both builds). So the half-plane line changes nothing for a round brush.
  - Passes and draws with no record: 4 passes, the same draws as before (counts0 in sword-cost).
- **The crossing compare**: two One Lines crossing, in one frame and in two frames (the simulation held so only the
  carve runs): E, G, H, L, S, X, V, F all bit-equal (0 cells differ).
- Stage times before the half-plane line (software GPU, sched 0, ms; noisy, see below for the after-run).
