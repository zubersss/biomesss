# sword-ground (round 5): the Sword's cuts in the ground and on screen

Branch `ccr-b27f577a-uc4k9k-sword-ground`, from the development branch at 66d9448 (build 507). Built to
tools/workflows/sword/DESIGN.md 3.5, 3.6, 3.8, 3.11, 10, 12 and sword-common.txt (the interfaces).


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

- **The carve pass** (sword-cost.js `&swc=carve`, software GPU, the pass's own timestamps, ms, three runs each, after
  the reach early-out; before it they were about 9 x more):

  | stroke | tiles | rects | ms (software) | phone, est. |
  |---|---|---|---|---|
  | 60 m (kerf 6 m, drawn only) | 16 | 1 | 1.4 / 1.5 / 2.1 | ~0.01 |
  | 300 m Heaven Splitter (carved) | 80 | 2 | 11.9 / 8.1 / 11.5 | ~0.04 |
  | 1500 m line | 444 | 8 | 43.9 / 44.9 / 62.3 | ~0.2 |
  | whole-map line | 1228 | 23 | 109.5 / 71.4 / 107.7 (one frame) | ~0.4 |
  | whole-window Leveller | 4096 a frame | 8 a frame | 1428 / 1414 / 1238 over 4 frames | ~1.3 a frame |

  Phone estimate: scaled by the ground-state stage, which costs 614 ms here on the same run and 2.4 ms on the phone
  (256 x). By that scale every case is inside DESIGN.md 10's 2 ms on the cut's frame. It is an estimate, not a phone
  measurement: watch "pass: sword cuts" in the benchmark. If the Leveller's frames run over, take fewer tiles a frame
  (MAX_TILES in cuts.js).
- **The main pass**: the software GPU does not stamp render passes ('pass: picture' reads 0 there), so its time can
  only be judged by counts, and by whole frames (8.6 s / 7.6 / 7.5 / 7.8 s for 0 / 1 / 10 / 100 records: noise is
  larger than any difference). Counts:

  | records in view | passes | draws | triangles added | pieces |
  |---|---|---|---|---|
  | 0 | 4 | 70 | 0 | 0 |
  | 1 | 4 | 72 | +288 | 8 |
  | 10 | 4 | 72 | +2.2 k | 61 |
  | 100 | 4 | 72 | +11.2 k | 310 |
  | inside a 600 m cleft | 4 | 38 | (the land mostly fails under the faces) | 131 |

  Idle: no pass, no draw, no upload, no CPU work. Alive: 2 draws and the pixels of slots and caps; the land skips the
  pixels under the lids. A carve frame adds 1 compute pass (2 dispatches) and 8 copies per rect.
- **No compiles in play**: no-compile.js with a step added first (the stand-in Sword warming for 3 frames, then a cut
  of each kind: a One Line, a carved 120 m line, a whole-map line, a full Crescent, a Sky Piercer, a rift and a
  pending line, so the carve and both faces draw), then the walk of every knob, the new 'sword' one included:
  "PASS: 0 creations at every level" (35 steps, prairie).
- **A One Line in dry sand** (desert, sword-cuts.js `scn=sand`): the walls stand 3 s, then fade pixel by pixel where
  the rim is loose; at the release the trough lowers the line's centre cell 1.14 m (26.48 m to 25.34 m; DESIGN.md
  expects 1.1 m for a default One Line), 0.55 m on average along the band, and it is still there at 12 s (the
  software GPU is too slow for 30 s in a test's time: `&sandlong` runs to 30 s). Pieces of the slit whose rim is not
  loose (firm or damp ground) keep their walls, as the design says.

## Later: LOD over cuts (a separate small package, agreed with the coordinator)

The land's mesh is chosen by distance (terrainlod.js) and its vertex shader (LOD_WGSL, part of the terrain's hot
vertex stage) slides each piece's odd vertices onto the coarser grid by the same distance. Seen from the air, the
coarse pieces round a carved cut (2 to 16 m between vertices) sample the carved floor and sag into the hole past the
drawn rim: a square bevel round a Sky Piercer from 30 m up, teeth along a Heaven Splitter from 300 m. Inside a carved
cleft the same coarse pieces show above the rim lines. The fields and the faces are exact; this is the land's mesh.
The fix, kept small:
- a "held fine" bit in each piece's inst.w (next to the edges) that sets the morph to 0 in lodMorph: one select, no
  loop, no new read;
- on the CPU, select() forces the nodes that overlap a live carved record's box (LINE or SHAFT with half >= 6.5 m,
  and LEVEL caps) one or two levels finer than distance gives, capped (say 256 extra pieces), the records' boxes from
  engine.cuts (counted once a frame from sword.records when gen changes);
- borders stepped one level at a time (a forced node's neighbours at most one level coarser, with their facing edges
  held as today), so no crack;
- measured: the terrain's vertex and fragment time (still-ab and the stage timer) before and after with no cut (must be
  identical: no bit set), triangles and draws from 300 m with no cut and with a whole-map line.
- **The half-plane line in timeAt, timed** (sword-cost.js `&swc=stages`, sched 0, rest off, 20 frames, prairie; the
  development branch and this branch run one after the other on the same machine; ms on the software GPU's stage
  timestamps). With a round time brush over the whole map (the line runs, giving 1.0):

  | stage | before | after |
  |---|---|---|
  | wind | 30.9 | 34.3 |
  | water flux | 293.1 | 317.7 |
  | clouds | 28.7 | 27.8 |
  | fine detail | 34.6 | 34.0 |
  | light | 30.2 | 29.7 |
  | flowers | 581.1 | 622.8 |
  | particles | 82.9 | 90.0 |

  With no time brush at all (timeAt returns before the line) the same run gave wind 34.0 / 29.2, water flux 307 / 305,
  flowers 535 / 498: the noise between two runs is about +-10 %, larger than any change the one select could make.
  The sand-and-snow, water-depth and ground-state stages read 0 here in both builds (the software GPU's stamps for
  them, with rest off), so they could not be timed. Treat water flux +8 % and particles +9 % as a warning to check
  on the phone's own stage timer with a Time Cut alive; the line costs nothing while no time brush exists (timeAt's
  early return on U.more.x). The fields are bit-identical (above).
- **Merged the development branch at 8f2a079** (storm, wide-water-ice, folk-weather). Conflicts only in sword-core's
  lines (NAMES with Storm and the Sword, WIDE with the Sword false, sword.tick beside the storm's flag, both setup
  blocks in main.js), taken as the union; and one test line of sword-core's in powers.test.mjs: `Powers.timeAt` now
  hands back one reused object, so the half-plane check copies each result at once. Unit tests all pass after it.
- **Rehearsals** (after the merge, software GPU): `bench-dry check` default, `&benchplace=snow`, `&benchplace=desert`:
  each "errors: none", no hitch over 50 ms; `bench-dry costs`: "errors: none", costs check ok (legs 2, parts per leg
  12/12, sweep yes).
- **The carve's ratio to the phone, measured** (coordinator's ask): sword-cost.js `&swc=carve`, sched 0, the carve's
  own timestamps beside the light and wind stages in the same frames. Light read 15-39 ms and wind 16-32 ms here
  (phone: 0.2 ms each): about 115 x. Ground state read 0 in most frames here and 170-950 ms in others (its stamps are
  unreliable on this GPU), so it was not used. Carve, ms here (three runs) and on the phone at 115 x:
  60 m 1.1-1.3 (0.01); 300 m 3.2-5.1 (0.04); 1500 m 23-38 (0.3); whole-map line 75-100 in one frame (0.8); a
  whole-window Leveller 840-1270 over 4 frames, about 275 a frame (2.4 ms a frame: over 2 ms). So the frame's tile
  budget (cuts.frameTiles) is now 2048: the Leveller is spread over 8 frames at about 1.2 ms each on the phone; a
  whole-map line still carves in one frame.
- **Snow** (sword-cuts.js `scn=oneline,level,splitter` on snow): a carved Heaven Splitter through deep dry snow leaves
  its core uncarved during the 20 s hold (loose cells wait for the release, as designed), so the field's floor was the
  surface and the cleft drew shallow for 20 s. Fixed: before the release a carved record's floor is never above the
  floor it is cut to (min(H at the middle, min(lower rim - depth, R_A0))); after it, the field's own.

## Pictures (notes/sword-ground/, 1204 x 540)

prairie-oneline-2m, prairie-splitter-rim, prairie-splitter-300m, prairie-inside-cleft-3m (the eye 3 m below the rim
of a 600 m Heaven Splitter: exact walls, the sky through the opening, the player inside), prairie-skypiercer,
prairie-leveller (the shelf's cap with planing lines), prairie-whole-map-after-move (a whole-map line running on into
new ground after a window move), prairie-pending (a pending cut's pale hairline), desert-range-split (the range cut to
its foot, strata in the walls), desert-water-parted, desert-water-closed, desert-sand-12s, snow-oneline-2m,
snow-splitter-rim, snow-inside-cleft-3m, snow-leveller, prairie-rewind-0s and prairie-rewind-2s (a rewind bubble over the
far half of a slit: that half closes pixel by pixel, the near half stays).

## What the owner's Quick check should show

The Quick check has no Sword segment (sword-core's `&benchsword` adds one); its numbers should be as before: with no
cut nothing of this package runs (no pass, no draw, no upload).

## Risks for the phone

- The carve's cost is estimated from the software GPU (115 x, from the light and wind stages in the same frames), not
  measured on the phone: watch "pass: sword cuts" in the benchmark; lower `cuts.frameTiles` if a frame runs over.
- The faces' fragment work is unmeasured here (the software GPU does not stamp render passes): 2 draws, pixels of slots
  and caps only, discard only for the dithered fades and the cap's test, no frag_depth. Watch 'pass: picture' with
  many cuts in view, and from inside a cleft.
- The half-plane line runs in every stage's timeAt while a time brush exists: within noise here, water flux +8 % and
  particles +9 % in one run; check on the phone's stage timer with a Time Cut alive.
- A whole-window Leveller's level caps: up to about 2300 tiles of 64 m, culled by view and by the built ground above
  the plane; each a discard test where nothing was cut.

## Not finished

- LOD over cuts (above): the land's coarse mesh sags round carved cuts seen from the air, and shows bits of its own
  trench from deep inside a cleft. A later package, queued by the coordinator.
- 30 s of sand in a test (12 s measured; `&sandlong` runs to 30 s, too slow here).
- The slope-from-downhill picture was not taken as its own scene (judged from the range split and the hill pictures).

## Review 1 (tools/workflows/sword/review-1/ground.json): fixes on ccr-b27f577a-uc4k9k-sword-fix-ground

Branch cut from sword-all fd9fc66. Each finding, what was done:

- **ground-1 (major), water in a carved chasm**: the floor of a carved record is drawn at the water's surface (H + D)
  whenever water stands in it (D > 0.05 m at the middle), not only when it is under 1 m deep; a dry loose core before
  the release keeps the cut floor. Check: `scn=checks` lakeCut (a cleft through a lake: 5.9 m of water in it after
  8 s, its floor drawn as water; picture checks-lake-cut).
- **ground-2 (major), the raised floor liner hid near effects**: raised only on pieces more than 28 m along the cleft
  from the eye (the coarse far land is what it is for); near pieces keep the floor's liner at the floor; none in a
  shaft. Check: raisedLinerNearEye (0 raised pieces within 28 m, 30 beyond).
- **ground-3 (major), whole-map Leveller edges**: the radial edges are always drawn for a sector, walked only over
  the part inside the window (clipped as a line is); only the arc keeps its "near the window" test. Check:
  wholeLevellerEdges (199 edge pieces for a 90 degree whole-map sector; there were 0).
- **ground-4 (major), culling box**: each piece's box reaches min(ground - depth, R_A0) - 60 m (a rift 400 m). Check:
  deepCleftNearPieces (13 pieces within 40-160 m of an eye on the floor of a cleft split 300 m down; there were 0).
- **ground-12 (major), cap tiles on every move**: worked out lazily, only when a level cut is drawn after loading or a
  move (`capDirty`). Check: capTilesOnMove (a move with no level cut: 0.2 ms, the walk not done).
- **spec-3 (major), LOD over cuts, built now** (the coordinator's call): the land's level-of-detail distance, on the
  CPU (terrainlod.js `_dist2`) and in the land's vertex stage (LOD_WGSL `lodDist`, so the morph agrees), becomes
  min(d, d / 4 + distance to the nearest carved cut) near the 8 carved records nearest the eye (LINE and SHAFT with
  half >= 6.5 m as capsules, LEVEL rims as rings and their radial edges as lines; gpu/cuts.js `lodCuts`, a uniform at
  binding 22 of the land's layout, written only when it changes). Up to two levels finer at a cut, back to the eye's
  own distance 0.75 d away; the metric's slope stays under 1.6, so neighbouring pieces still differ by at most one
  level (no cracks seen). With no carved cut the count is 0 and both the CPU and the shader take the old distance
  exactly: still-ab with no cut identical to sword-all fd9fc66 (7 views, only the build label differs), fields
  bit-identical (5 scenarios). Counts from 300 m up looking along a whole-map Heaven Splitter: land pieces 121 -> 302,
  triangles 381 k -> 477 k for the frame; back to 121 when the cut goes. The rims of a whole-map line from 300 m are
  now clean (checks-lod-300m) where they were saw-toothed. Timing: the software GPU does not stamp render passes, so
  'pass: picture' (the land is drawn in it) cannot be timed here; see the counts above and below, and measure the
  land's vertex stage on the phone with a cut in view. Risk for the phone: the land's vertex stage gains a loop of up
  to 8 segment distances, run only while a carved cut exists (0 iterations otherwise), and more pieces near cuts.
  What is left round a Sky Piercer seen from the air: its walls in the mesh are now steep, but a square dark band
  stays round it: that is the land's shading from its smoothed height field Sh (6 m cells, the light stage), which
  sees a 150 m hole and darkens round it; not the mesh, and not this package's shader.
- **ground-5 (minor), kept pieces on the wall clock**: kept pieces are stamped with the Sword's clock (`sim.keepClock`,
  set by cuts.encode each frame; sim._save stores it as `entry.clock`, _restore pushes it into lastKept), so pauses
  and a hidden tab cannot skew it; a record released in the same frame as a window move is not released again.
- **ground-6 (minor), a seam's trough on re-bake**: F_SEAM records are not treated as released.
- **ground-7 (minor), cap rim by ray**: each radial edge's distance is to its ray, measured in its own pixels (fwidth of
  that distance, in uniform flow).
- **ground-8 (minor), deep caps speckled**: the cap's test allows H above the plane by max(0.1, depth / 1024 + 0.02).
- **ground-9 (minor), the hold through dry snow**: kept as is, as the sceptic says each fix undoes a design decision
  (the floor at H brings back the shallow cleft; carving the loose core at once starts the pour at once). The player's
  side is sword-core's floorAt (not this package): if wanted, floorAt could treat a carved record's core as open until
  its release. Left for the coordinator.
- **ground-10 (minor), lift and heave erase the marker**: the fix is on the CPU in sword-core's `_heal` (heal or remove
  a record under a lift or heave brush, as for rewind): not this package's file, and the GPU side must not change (a
  hot stage). Left for sword-core, with that suggested fix.
- **ground-11 (minor), rules spread across a keep**: a kept piece is re-baked for records born up to 2 s before it was
  kept (a re-bake is harmless; the rules compose).
- **ground-13 (minor), closures**: `_segClip`'s slabs and `_setPlanes`'s rows written out; no closure per rebuild.
- **ground-14 (minor), destroy**: `Cuts.destroy()` lets go of its buffers; engine.destroy calls it and
  `swordfx?.destroy?.()` (sword-show has no destroy yet: listed for it), then drops both.

## Where I stopped (paused 2026-12-04 ~13:25 UTC, on the coordinator's word: one child session only)

Branch ccr-b27f577a-uc4k9k-sword-fix-ground (from sword-all fd9fc66). Every finding of review-1/ground.json and spec-3:

| finding | state | test / measure |
|---|---|---|
| ground-1 water in carved chasms | done, tested | checks lakeCut: 5.9 m of water in a cleft through a lake, floor drawn at its surface |
| ground-2 raised liner hid near effects | done, tested | checks raisedLinerNearEye: 0 raised within 28 m, 30 beyond |
| ground-3 whole-map Leveller edges | done, tested | checks wholeLevellerEdges: 199 edge pieces (were 0) |
| ground-4 culling box to R_A0 | done, tested | checks deepCleftNearPieces: 13 near pieces (were 0) |
| ground-12 cap tiles on every move | done, tested | checks capTilesOnMove: 0.2 ms, walk not done |
| spec-3 LOD over cuts | done, tested in pictures and counts; phone timing not possible here | checks lodOverCuts: land pieces 121 -> 302 with a whole-map line from 300 m, 121 again without; still-ab with no cut identical to fd9fc66; fields bit-identical |
| ground-5 kept pieces on the Sword's clock | done | not separately tested (window-move scene not re-run) |
| ground-6 seam trough | done | not separately tested |
| ground-7 cap rim by ray | done | builds and draws; no picture taken |
| ground-8 cap tolerance by depth | done | no picture of a deep level taken |
| ground-9 hold through dry snow | not done, on purpose (design decision; sword-core's floorAt) | - |
| ground-10 lift/heave erase the marker | not done (sword-core's `_heal`; GPU must not change) | - |
| ground-11 margin for spread rules | done | not separately tested |
| ground-13 closures | done | - |
| ground-14 destroy | done (Cuts.destroy; engine calls it and swordfx?.destroy?.()) | place-change.js not run |

Checks run on this branch (head 9854776 and after): unit build loads; scn=checks all ok; still-ab (no cut) identical to
sword-all fd9fc66 except the build label (7 views); fields A/B (5 scenarios) bit-identical to fd9fc66.

Not run yet (stopped when paused): no-compile with cuts (killed mid-run), the land counts with 0/1/10/100 records
(sword-cost.js swc=main, killed), the unit tests after these changes, the three rehearsals, &benchsword, costs,
place-change.js, a fresh window-move scene for ground-5/6/11.

Next steps, in order, when resumed:
1. `node tools/phys.cjs <scratch>/no-compile-sword.js` (no-compile.js with the cut-of-each-kind step: see "No compiles
   in play" above) and `sword-cost.js swc=main` for the land counts; unit tests (sword, powers, flight, governor, lod,
   makerect, bench-costs, move-harness); place-change.js.
2. Re-take the lake-cut and whole-map-line pictures (`scn=checks`) into notes/sword-ground/.
3. The integration the coordinator described (merge -sword-fix-ground onto sword-all 6386222; things' two open items:
   folk.js pushOut before the ground snap, with a test; the stroke frame's page work, median and worst of 20 strokes,
   time-boxed if over ~2 ms), then the full checks on the combined head, and report.
