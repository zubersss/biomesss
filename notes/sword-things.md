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
- **The house twin decides "inside"** by the opening, not by `front_facing` (the house mesh is not wound one way: its
  own shader flips normals toward the eye): a pixel takes the cut face's colour only where the eye is on the side a
  plane took away, the line of sight crosses that plane within the house (walls, and a pitched roof's slope), and the
  face turns its back on the house's middle. (look-1, review-sword-run: deciding by the middle alone painted the roof
  by the ridge with the face colour, above a bowed line. The flat grey slab of that review's picture was the review
  build's own: a stroke knocked the two halves it had just made, and one of them was emptied; fixed since by the
  "made this stroke" guard in `_knockPieces`.) Pictures, a real-Sword One Line tap through the prairie house at
  (1720.6, 1551.4): look1-before-front-8m, look1-before-back-8m (the bowed line), look1-after-side-13m-1s,
  look1-after-front-8m-1s, look1-after-back-8m-1s, look1-after-along-1s, look1-after-face-testonly (one half moved
  8 m off by the test, to show the other's cut face).
- **Trees' frame**: metres from the foot, turned its own way (world-aligned); the foot's height on the CPU is the built
  map's (`map.solidAt`), so a level cut through a tree on ground the simulation has moved is off by that much.
  The crown's life at the cut is the built canopy (`map.soil` channel 3 × 3.5), not X.y (the CPU never sees X).
- **The tree twin's instance** is 80 bytes (x, z, size, own | plane | fall | plane 2 | crown life, push), not 64:
  the push of a knocked piece needed a place.
- **sword-core merged** (a3a7a64): src/game/sword.js is sword-core's own; the test drives the real Sword (events
  written into it by hand; its floor widened by the test's shafts and shelves, since the ground is not carved yet).
  The engine hook lines (sword-ground's) are still carried as a stand-in, in their own commit marked "stand-in, drop
  at merge".

- **Spread work (after the coordinator's review).** The search for what a stroke cut among the plants is time-boxed:
  a copy of each event is searched at most 0.5 ms a frame (the clock read per chunk, and every 256 plants inside a big
  chunk of small plants, where it stops and goes on next frame); queued hits are taken at most 256 and 0.4 ms a frame;
  the cut trees are given out in turn (no search of the pool); stumps have their own rows, written only when they
  change, so a falling top rewrites at most 1024 rows. Trees may fall a few frames late; no frame stalls.
  Second pass (the integration session saw findMs 7.2 ms in the prairie): the box is now also a work cap, because a
  clock box alone does not hold while the code is cold: at most 1500 plants and chunks searched and 64 hits taken a
  frame, the clock read every 32 plants; the search is run once behind the loading screen (while the Sword warms up)
  on a stroke that can cut nothing, so the first real stroke finds it compiled; lying trees are no longer looked at
  every frame, and time is asked tree by tree only while a time brush lives; a stroke far from a cut tree skips it at
  once. Measured on the event's own frame, warm: 0.7-0.8 ms in the prairie, snow and desert; median frame of the
  work after it 0.1 ms; the first stroke of a session 2-8 ms. The remaining outliers of this container (up to ~20 ms,
  on any phase: the search, the falling, the rows) come with the same pauses in a control (a fixed 0.05 ms loop that
  allocates nothing, timed at the same moments: up to 6-28 ms): the test page itself is paused (the software GPU
  shares the 4 CPUs), not the trees' work. A desert-wide line's 3453 trees are now taken over ~36 frames (about a
  second); trees fall that much later.
- **Queued hits keep their world place.** Each queued hit carries its place in the world; when taken after the window
  moved it is found again in the new places. A search under way when the window moves shifts its event with the
  window and starts over on the new places. Tested on a real window move in the desert: 600 trees waiting in the
  queue, all cut after the move, none standing.
- **Cut trees are zeroed in map.plants.data itself** (the sizes as built kept aside in `_size0`), so sword-core's
  `aimAt`, which reads map.plants.data, passes through cut trunks as the design says.
- A resting half is looked at every 8th frame.
- **Review.** One adversarial review of the diff (a separate agent) found: a cut shot could still hit the player that
  frame; the warm-up could write past the animals' rows; a split half was knocked twice by one stroke; a house half's
  second plane could keep the wrong side; planes were moved to the middle too eagerly; a cut bird was drawn perched.
  All fixed. Its smaller points: queued tree hits dropped on a window move (fixed since, above); a shot piece's slanted cut face
  can turn a half-turn about the shaft as it tumbles through the vertical; birds' extra size in the bird shader is not
  in the halves' middle offset (up to ~0.2 m off).

## What each ability does to the things (in plain words)

- One Line / Heaven Splitter / a Flying Sword groove / Ten-Thousand Swords (lines): people, animals, houses, arrows and
  trees on the line are split along it. People and animals stand a quarter second, then the halves topple apart (an
  animal's halves roll onto their sides); a house's halves part and sink, and after 8 s it is rubble; trees fall in two
  halves; bushes in a wide slot are gone. Inside a wide swath each thing is split its own way.
- Crescent / Mountain Leveller (level): everything crossing the plane is cut level: the tops of people slide off and
  fall, the legs topple after; a house's roof and upper walls slide 3 m off; trees leave stumps with rings and their
  tops fall. A house or folk standing wholly above the plane drop onto the shelf (the house as rubble).
- Piercing Bore / Sky Piercer (shafts): what stands over it is cut through its middle; folk walking in fall in.
- Iaido Dash: everything within 2 m of the path on the slanted plane is cut and hangs still 0.6 s, then all falls.
- Sword Ward: arrows, spears and stones entering it are cut in two and fall; attackers inside it are severed.
- A second stroke through lying pieces knocks them 2 m; an animal's half or a stump is cut once more.
- Every stroke tells the folk through folk-blame's door once; who blames whom is folk-blame's.

## Counts and costs

- **Idle (nothing cut): nothing added.** No pass, no draw (drawCut and the tree twin return before binding anything;
  cutTrees does no upload and no staging). Still pictures with no cut: pixel-identical to the development branch
  (still-ab.js, prairie, all 7 views; only the build stamp differs). The simulation is untouched (no field, no brush,
  no shader of the simulation is changed), so rest-ab has nothing to compare.
- **Hot shaders:** none touched (GRANULAR, GROUND, painted.js, terrain.js, timeTint unchanged), so nothing to time.
  The cut twins are copies of the folk and plants shaders, drawn only while there are halves.
- **Draws while halves exist:** one per twin with halves (people, animals, birds/rabbits, houses, shots: at most 5)
  and one per tree kind with cut pieces. Triangles: 720 per person half, 760 per animal half, 80 per small, 130 per
  house half, 32 per shot piece (48 people halves: 34.6k); a cut tree draws its kind's mesh twice.
- **Bytes per frame:** people halves 208 B each (48: 10 KB), animal halves 128 B, house halves 96 B, shot pieces 64 B,
  only while any exist; tree pieces 80 B each, only on frames they move; the plants' instance ranges, one writeBuffer
  per changed chunk on the frames hits are taken.
- **CPU** (this container, noisy: numbers vary 3x run to run): the folk's frame 0.3-1.5 ms with or without 48 halves
  (the halves themselves 0.05-0.5 ms); preparing the halves' rows 0.3-0.9 ms; the frame of a crescent through 24
  folk 1-5 ms (with the door). A whole-map line across a forest (after the time-boxing, against sword-core's real
  Sword): 518 trees in the snow, 3453 in the desert (taken over 10-12 frames); the dearest frame of the plants' work
  0.8-1.5 ms here (SEARCH_MS 0.5 + TAKE_MS 0.4 + the uploads and rows), against 8-30 ms before. If the phone still
  shows it, SEARCH_MS and TAKE_MS in src/gpu/plants.js are the two numbers to lower.
- no-compile.js (prairie): PASS, 0 creations at every level. The twins compile at load and draw once while warming.
- Unit tests (flight, powers, governor, lod, makerect, bench-costs, move-harness, folk-blame): all pass.
- bench-dry costs: ok; check, &benchplace=snow, &benchplace=desert: errors none each.
- folk-act.js: the folk act as before (fire, mist, storm).

## Pictures (notes/sword-things/, 1204 x 540)

person-wolf-05s-snow, person-wolf-3s-desert, crescent-group-desert, crescent-house-roof-off-desert,
trees-stumps-tops-snow, tree-upright-desert, house-rubble-prairie, ward-spear-snow, iaido-falling-desert.
Until sword-ground lands the ground is not cut, so folk falling into a bore or onto a Leveller's shelf sink into the
uncut ground (the test checks their heights instead). In the desert, pieces lying on the map's built ground can be
under drifted sand (as arrows that stick are today).

## Interface as built, and interface changes

- As fixed: `folk._sever(ctx)`, `folk._bodies(dt)`, `if (c.gone) …` at the top of the creature loop, `h.cut`,
  `sword.floorAt(x, z, map.solidAt(x, z) + c.fix, false)`, `sword.pushOut` for creatures, `folk.drawCut(pass, c)`,
  `plants.cutTrees(sword, map)`, `plants.drawCut(pass)`, `plants.reapplyCuts()`, `plants.clearCuts()`, the door.
- Additions (compatible, no change needed by others): `plants.cutTrees(sword, map, step)` takes an optional step
  (tests); otherwise it ages pieces by `engine.time`. `plants.drawCut(pass, c)` counts draws into c when given.
  `FolkDraw.sword` is set by the game's fill (the Sword, for its warm-up).
- The houses' flag is skipped in `fill` (where near houses are drawn) and in the smoke of `_fillVillages`.

## For the coordinator at the merge

- Drop the engine stand-in commit (src/gpu/engine.js: take sword-ground's block,
  which already calls `folk.drawCut?.(mp, c)`, `plants.drawCut?.(mp)` and `plants.cutTrees?.(scene.world.sword,
  this.map)`).
- src/game/folk.js: my lines are few (see above); folk-blame's code untouched. One more line than the list: the shots
  loop skips a shot cut this frame (`if (!s.gone) this._shot(…)`) so a cut arrow deals no hit.
- main.js (sword-core) must call `engine.plants?.clearCuts?.()` at Reset; folk.reset clears the halves itself.
- The test sets a plain stand-in Sword; after the merge it still works (it replaces `powers.sword` for its run).

## Left open

- Halves of a creature cut while lying are drawn standing.
- Shot pieces never take a second plane (they are knocked only).


## Review 1 of the combined Sword (tools/workflows/sword/review-1/things.json): what was done

Branch ccr-b27f577a-uc4k9k-sword-fix-things, cut from -sword-all fd9fc66. All 16 findings fixed; none judged wrong.

- **things-1 (major)** The cut-tree pool is 1024 trees now, and a full pool takes a new tree only once the oldest has
  come to rest; until then the hit waits in the queue (16384). The oldest's first piece joins the stumps at its final
  angle (a stump, or a half lying where it fell). Test `pool` (snow, 24 whole-map lines, 1098-1520 trees): pool 1024,
  the rest in the stumps all lying at their final angle, none frozen upright.
- **things-2 (major)** A stroke reaching a half that has not finished coming apart keeps its own fall: the earlier
  push is folded into where it starts, and the new push and turn are added on top; only a half at rest is baked.
  Test `knock2`: a second half-12 line 0.1 s after the first: both halves toppled (up axis 0.12, mode 3).
- **things-4, spec-4 (major)** Waking houses stand on the Sword's floor: where the ground under a house has gone down
  more than a metre it stands on it as rubble; where its corners differ by more than 3.5 m (a cleft under it) it is
  gone. Cuts through villages asleep in the window are written into what befell them (their houses' damage), so the
  far drawing leaves those houses out and waking shows them broken. Caveat (from the sceptic): floorAt forgets
  records folded or healed, while the field keeps the carve. Test `wake`: a house planed to rubble comes back on the
  shelf after its village sleeps and wakes; a Leveller over a village asleep breaks its 5 houses.
- **integration-01 (major)** Every record keeps its plant's size as built (cut trees, stumps, hidden plants); Reset,
  rewind and bloom give that back, and a window move gives it back to the sizes kept aside. Test `reset` (desert,
  a real window move with the cut trees still inside): built 0.7 and 1.0; after the move 0 and 0 (still cut);
  rewind 0.7; Reset 0.7 and 1.0.
- **things-3** A thin stroke (a line under half 1.2 m, a dash) cuts a house only where its plane crosses the box; a
  shaft's plane is moved through the house's middle.
- **things-5** A resting half's age is counted once (lies the full 10 minutes).
- **things-6** When the stumps (4096) or hidden plants (8192) wrap, the oldest is forgotten and stays cut.
- **things-7** A second cut through a house half, a stump or a lying top makes a piece of its far side (where the pool
  has room; else trimmed), each pushed its own way. The plane is carried into a fallen piece's own frame.
- **things-8** Folk hiding in a house that is cut are cut with it.
- **things-10** A level plane is never moved (a cut at the ankles stays at the ankles).
- **things-11** Level stumps draw only their trunk and roots (the first indices of each tree mesh): the desert's palm
  stump draws 261 indices, not its whole 1185 (a pine's 81 of 186, a thorn's 75 of 264). Pieces in flight (at most 2048) still draw the whole mesh; the cut twin
  keeps the trees' let-go, so far ones collapse before raster. No CPU view cull of the rows (they are written only
  when they change); left as is.
- **integration-03** engine passes the counter: `this.plants.drawCut?.(mp, c)` (one line in engine.js).
- **integration-04** gpu/folk.js drawCut makes no closure (a method).
- **spec-9** Folk lying down are hit as high as they are broad, not as they stand; a person lying is drawn in its own
  knocked-over pose (the pose is frozen with it, the plane carried through it exactly); an animal lying is turned on
  its side about its middle (the side it was lying on cannot be read on the CPU, so it may lie on the other side
  once cut); lying halves only part, they do not topple.
- **spec-8** left alone, as asked (the clouds' cut waits for the new clouds).

Checked after: all parts of sword-things.js pass against the real Sword (snow; and prairie, desert for the new
parts); no-compile with cuts (`&nocompile`: every creating call of the device counted while every cut part is drawn;
prairie: none; the window-move parts create the stream's own kept pieces, as any move does); bench-dry costs ok;
check, &benchplace=snow, &benchplace=desert, &benchsword: errors none; unit tests pass. Costs on the stroke's frame:
0.6 ms prairie, 0.7-8 ms desert and snow typical warm (outliers with the control loop's pauses); first stroke 4-5 ms.

## After review 1: folk in a cleft, and what one stroke's frame costs (coordinator 13:02 and 13:15)

**Folk in a cleft.** sword-fix-core (9776bf8, merged here to test against) holds a body short of a cleft's closed end
with `sword.pushOut`. In folk.js `_creature` the body was set on the ground at its new place first: one step past the
closed end stood on the rim (20 m up), and pushOut, asked at the rim's height, did nothing. Now pushOut is asked right
after the move, at the old height (still down on the floor), and then the body is set on the ground at its pushed
place. The call after `_keepOut` stays, for one in the air and after the houses' push; for one already inside it's a
cheap no-op. Test part `cleft`: walking at 2.5 m/s, running at 6 m/s in 0.1 s frames, and shoved at 40 m/s (about
1 m in one frame) along a 4 m wide drawn cleft into its closed end. All three stay on the floor, 0.39-0.45 m short of
the end. Without the change the shove fails: on the rim on frame 0, ending 3.1 m past the end. (Walking and running
pass either way: the grip takes the speed back to walking, and one step stays inside the 0.4 m margin.)

**The "0.7-8 ms" in the line above, exactly.** It was the CPU time of `F.update` + `plants.cutTrees` on the stroke's
frame, timed by the `cost` part straight after the page loaded. That was too soon: what loading leaves to do (V8's
compiling and collecting) was still running, and a plain-math control loop timed at the same moments read 3-37 ms.

Test part `strokes` (`&strokes=40&settle=5000`). It idles 5 s, then makes 40 strokes near the village, each a One
Line 40 m long through 3 freshly spawned folk, or a 12 m Crescent round them (every 5th through a house). Each
stroke's frame is timed in the browser: `F.update` + `cutTrees`, against the frame just before it (no stroke), with
the folk's sever and door and the trees' steps timed separately. The first 20 strokes are the cold ones, the last 20
warm. Times in ms, median / worst over 20:

| | stroke frame | no-stroke frame | folk on the stroke | trees on the stroke | sever | door |
|---|---|---|---|---|---|---|
| desert, warm | 0.4 / 2.2 | 0.1 / 0.7 | 0.3 / 0.8 | 0.1 / 1.9 | 0.1 / 0.6 | 0 / 0.5 |
| snow, warm | 0.7 / 1.2 | 0.2 / 0.3 | 0.4 / 0.8 | 0.3 / 0.6 | 0.2 / 0.4 | 0.1 / 0.1 |
| desert, cold (first 20) | 0.7 / 5.2 | | 0.5 / 4.3 | 0.1 / 2.1 | 0.2 / 3.0 | |
| snow, cold (first 20) | 0.9 / 12.5 | | 0.5 / 11.8 | 0.3 / 4.0 | 0.3 / 8.7 | |

So the Sword's own part of a warm stroke's frame is 0.3-0.5 ms, and at worst about 1-2 ms. That is under the ~2 ms
line, so nothing is spread further: the trees' search and take already have their time box. The cost was in the first
two strokes of a session, which run the cut's code for the first time (snow: the first stroke's sever 8.7 ms, the
second's trees 4.0 ms).

**Warm-up.** `FolkCut.warm` is called from `Folk.warm` behind the loading screen, as the trees' search already was.
- It finds a clear spot 60-200 m from the player and spawns a person and an animal there.
- They are cut by a One Line of its own. This is not one of the Sword's events, so the door is not told and no village
  counts them.
- A real house's halves are made too.
- Everything falls for 1.5 s and is knocked once, is drawn in the warm-up's two frames, and is then cleared. The house
  is put back as it was, and so are the counters.

After it, settled, the first strokes cost 2.4 / 6.5 ms in the snow (was 12.5 / 7.9) and 4.4 / 4.4 ms in the desert
(was 5.2 / 2.5). By the sub-step times, the rest is mostly page pauses: in the same runs, frames with no stroke reached
4-9.6 ms, and the slow frames' time sits in no Sword step or spreads over unrelated ones (`_villages` 12 ms, `_watch`
18 ms, a 32 ms step of V8's mark-compact in `--trace-gc`). In the 40-stroke runs after loading without the settle,
stroke frames of 20-55 ms show up with the plain control at 15-37 ms around them: the page itself is busy there,
mostly with no Sword step running.

## Where I stopped (paused, 14:08)
- The pushOut order in folk.js: done and tested (beea768; test part `cleft`).
- The desert and snow stroke frame (the "up to 8 ms"): done. It was measured right after loading; settled, a warm stroke
  costs the Sword 0.3-0.5 ms (table above). The cold first strokes are warmed behind the loading screen (88a943b).
- Nothing half done; nothing open from review 1. The next step is only the merge onto -sword-all (6386222), then
  `npm run build` before any phys.cjs test (it runs dist/).
