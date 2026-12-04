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

- **Spread work.** The search for what a stroke cut among the plants is spread over frames (a copy of each event,
  4000 plants and chunks a frame); hits are taken 256 a frame; a resting half is looked at every 8th frame.
- **Review.** One adversarial review of the diff (a separate agent) found: a cut shot could still hit the player that
  frame; the warm-up could write past the animals' rows; a split half was knocked twice by one stroke; a house half's
  second plane could keep the wrong side; planes were moved to the middle too eagerly; a cut bird was drawn perched.
  All fixed. Its smaller points left as they are: queued tree hits are dropped when the window moves mid-queue (a
  whole-map line across a forest while the window shifts leaves the rest standing); a shot piece's slanted cut face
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
  folk 1-5 ms (with the door). A whole-map line across a forest: 293 trees in the snow, 1486 in the desert (taken
  over 5 frames); its frame 8-30 ms here, the frames after 0.1-10 ms. **Risk for the phone**: the line's frame is the
  dearest; the search budget (4000) and the hits a frame (256) are the knobs to lower if the phone hitches.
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

- Drop the two stand-in commits (src/game/sword.js: take sword-core's; src/gpu/engine.js: take sword-ground's block,
  which already calls `folk.drawCut?.(mp, c)`, `plants.drawCut?.(mp)` and `plants.cutTrees?.(scene.world.sword,
  this.map)`).
- src/game/folk.js: my lines are few (see above); folk-blame's code untouched. One more line than the list: the shots
  loop skips a shot cut this frame (`if (!s.gone) this._shot(…)`) so a cut arrow deals no hit.
- main.js (sword-core) must call `engine.plants?.clearCuts?.()` at Reset; folk.reset clears the halves itself.
- The test sets a plain stand-in Sword; after the merge it still works (it replaces `powers.sword` for its run).

## Left open

- Queued tree hits dropped on a window move (above). Halves of a creature cut while lying are drawn standing.
- Shot pieces never take a second plane (they are knocked only).
