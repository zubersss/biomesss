# village-grass (round 2, look-5): grass and small flowers follow the village's ground rows

## What changed

Tall grass and small flowers used to grow straight through village yards, paths and fields: the grass and flower
stages knew nothing of the village. Now, each frame, the nearest village ground rows go to those two stages. A
clump on a yard, path or crop is not grown, wheat stands even and straw-coloured, and pasture is grazed short.

- **src/gpu/sim.js**
  - Instance-buffer block: a new storage buffer `Sim.villageRows` (2064 B), holding a vec4 header
    `(count, 0, 0, 0)` and then up to 64 rows of two vec4 each, `(x, z, yaw, kind) | (halfLen, halfWidth, seed, strength)`.
    It is a top-level Sim field, so `Sim.destroy()` sweeps it. The pick and upload arrays (`_vr`, `_vrPick`, `_vrDist`)
    are made once.
  - `flowerBuf` and `grassBuf` gained `COPY_SRC` usage, so the test can read the clumps back. Their names, sizes and
    the 64 B layout are unchanged. (air-flowers' flowers-live.js needs the same read-back. If that branch adds
    `COPY_SRC` too, the lines clash only textually: keep one copy.)
  - The 'flowers near' and 'grass near' declares bind `this.villageRows` after their instance buffer. 'giants near'
    is unchanged.
  - New `setVillageRows(rows, n, camX, camZ, on)`, placed before `read()`. It goes through `engine.folk.ground` (the
    uncut rows, exactly as `_fillVillages` writes them) and keeps the nearest 64 whose rectangle comes within
    `Sim.VROW_REACH` = 75 m of the eye, nearest first (an insertion list, no sort and no garbage). It then makes one
    `writeBuffer` of 16 + 32·k bytes, and only when the list differs from the last upload (kept in `_vrLast`, compared
    float by float). The rows change only on a window move, when villages come or go, or when their fade changes, so
    with the eye still there are no uploads (review fix). A box test before the trig skips rows far away. When `on`
    is false the count is 0.
- **src/gpu/engine.js**: one new line after the `flowers.prepare` line (347):
  `this.sim.setVillageRows(folk.ground, folk.nGround, cam.x, cam.z, on)`, with
  `on = parts.folk !== false && (sim.floraOn || sim.grassOn) && plantReach > 0.36`. Two conditions go beyond the
  plan's line. With folk off (`&nofolk`, the Costs run's switch) there are no fields drawn, so nothing is culled. With
  neither square drawn (from about 60 m up) there is nothing to test.
- **src/gpu/wgsl/sim.js**, only inside the flowersNear/GRASS_NEAR range:
  - A new `VILLAGE_ROWS(binding)` WGSL snippet holds the rows binding, `vHash`/`vNoise` copied from FIELDS, and
    `villageAt(q) -> (bare, wheat, pasture)`.
  - Per row it runs a bounding-circle early-out (`hl + hw + 1`), then the rotated rectangle in FIELDS' own frame:
    `along = c·dx + s·dz`, `across = c·dz − s·dx`.
  - Yards (6) follow FIELDS' round, mottled patch: `bare = smoothstep(0.1, 0.6, patch alpha)`, so the grass thins
    where the painted yard thins.
  - Paths (0), green crop (2), ploughed (3), kitchen garden (5), paddock (7) and desert garden (8) are bare inside an
    edge about 1 m soft, broken by the same mott (`smoothstep(-0.5, 0.5, inside + (mott − 0.5)·0.8)`).
  - Every weight is multiplied by the row's strength (the far fade), and all rows combine by max.
  - **Small flowers** (not giants: the snippet is emitted only when `!giant`) are culled on bare and on wheat. They
    keep growing in pastures. A clump with `bare ≥ 0.999` returns before any texture read.
  - **Grass**:
    - Bare culls it, again before any texture read.
    - Wheat skips the "short grass is sparse" thinning, so every cell has its stalk, at a height of 0.8 m × (0.94..1.06),
      straw-coloured (`dry` 0.9..1), with seed heads (`d.y` = 1). Fire, water and the earth power still act on it.
    - Pasture is scaled by 0.15.
    - The instance layout (a, b, c, d; 64 B) and what each lane means are unchanged.
- **tools/tests/village-grass.js** (new): see below.

## Numbers (prairie home village, 1204x540; `tools/tests/village-grass.js`)

Each view is drawn with the rows test forced off, then on. The grass buffer (176² = 30 976 slots) and the flower
buffer (160² = 25 600) are read back and compared slot by slot. "Culled" means live with the test off and gone with
it on. "Off-row" means a culled clump that is not within a metre of any uploaded row: that would be a misaligned row.
"On core" means a clump left standing on the solid middle of a path, crop or paddock.

| view | rows (kinds) | grass live off → on | culled | off-row | on core (off) | flowers off → on |
|---|---|---|---|---|---|---|
| yard, yaw 0 | 21 (11 path, 3 wheat, 3 crop, 1 ploughed, 2 pasture, 1 yard) | 29 059 → 9 961 | 19 098 | 0 | 0 (4 584) | 1 301 → 552 |
| yard, yaw 90° | 21 | 29 126 → 8 460 | 20 666 | 0 | 0 (4 231) | 697 → 230 |
| yard, yaw 180° | 21 | 29 126 → 8 360 | 20 766 | 0 | 0 (5 622) | 679 → 54 |
| yard, yaw 270° | 20 | 29 019 → 5 659 | 23 360 | 0 | 0 (9 087) | 1 468 → 366 |
| by a wheat field | 18 | 29 166 → 15 510 | 13 656 | 0 | 0 (8 026) | (square off) |
| by a pasture | 19 | 29 156 → 16 124 | 13 032 | 0 | 0 (3 799) | (square off) |
| 60 m up | 0 | grass and flower squares are off | - | - | - | - |
| after 2 window moves (1.1 km, window 9216,9216 → 8448,8832), a farm | 4 | 29 070 → 24 481 | 4 589 | 0 | 0 (2 728) | (square off) |

- **Wheat** (clumps clear of the square's rim): before, 1.135 ± 0.182 m of green and straw. After, **0.777 ± 0.105 m**
  (0.798 ± 0.032 seen from the pasture), `dry` 0.95 ± 0.03 (straw). Every cell has a stalk (5 280 of 5 313).
- **Pasture**: 1.143 ± 0.187 m → **0.165 ± 0.035 m**.
- **Turning** (the rows within 50 m of the player at the 4 yaws): identical. The pick depends on the eye position
  only, never on the yaw, so nothing pops when turning. The eye circles 5 m round the player, and the 75 m reach
  covers the whole grass square (it reaches about 72 m ahead), so a row the square touches is always picked.
  The 64 cap was never reached: at most 21 rows near the home village (404 rows written in all).
- **Pipelines or shader modules made after load: 0** (wrapped in the test).
- **Uploads while the eye is still** (`uploadsWhileStill`, every view): 0. In a mock, one moved row gives one upload.
- **CPU, setVillageRows** (node, mock device): 4.6 µs a frame with 400 rows, 20 µs with the 1536-row maximum (55 µs
  before the box test). It makes no garbage, and with the test off it makes 1 upload in 10 frames.
- **GPU** (estimate; none of this was measured on the phone): about 57k invocations (grass and small flowers) × up to
  21 rows here (64 at most) × about 8 ALU for the circle test, plus the rectangle test on hits. That is about 10-15M
  ALU when a village is near, about 0.01-0.03 ms, as planned. The rows are read uniformly across the workgroup (the
  same address for every invocation). In return, every culled clump skips its 10-12 texture samples. Near the home
  village that is 45-80 % of the grass, so the stage may well come out cheaper than before. The draw is unchanged
  (the instance count is fixed); culled instances are written as scale 0, exactly as clumps with no grass always
  were. At the plants knob's lowest level (`plantReach` 0.36) the count is 0, and the loop then costs one load and
  one compare per clump.

## Checks

- `node tools/build.mjs`: builds (327).
- Unit tests: flight, powers, governor, lod, makerect, bench-costs (27 bytes per frame) and `move-harness --check`:
  all pass.
- `bench-dry.cjs check`, plus `&benchplace=snow` and `&benchplace=desert`: each ends `errors: none`.
- `still-ab.js &nofolk` against base (92593f4, served on 8081), prairie (start, daisies, dandelions, sunward,
  h300out, h300down, h60) and snow (start, h60, h300, h300b): **pixel-identical** except the build label in the
  corner (44..109, 522..534).
- `rest-ab.js ?place=prairie&ab=dry,water`: `allSame: true` (the near stages write no physics fields).
- `villages-view.js` on prairie and desert (ground, home60), run only:
  - Prairie ground: the path on the right, which was covered in tall grass (the audit's evidence), now shows clear
    (`vv-ground-before/after.jpg`).
  - Prairie home60: 951 px differ, from small grass changes at the village's near edge.
  - Desert: no grass near the village (the desert's tall grass map is empty there), so no change. The few hundred
    px that differ are the known flake in that test (villages-look task 7).

Pictures (602x270, under `notes/village-grass/`): yard before/after and turned, wheat before/after, pasture
before/after, the farm after the window moved before/after, and the villages-view ground before/after.

## Why the per-village view cone does not matter here

`_fillVillages` drops a whole village when `dot(dir, toVillage) ≤ 0.42·d − 1.3·R` (d is 3D, R is the layout's
radius).
- Standing within about 0.9 R of its middle, the right-hand side is below −d, so the village is always kept.
- Further off, it is dropped only when its middle lies well behind the eye. At d = R that means more than about
  150° off the view direction. The nearest part of its disc then reaches at most about 0.12 R forward of the eye, at
  about 0.47 R to the side, which is about 75° off-axis, outside the 1204x540 view (about 52° half-width).
- The grass square reaches only about 17 m behind the eye, and its tiles there are frustum-culled in the draw anyway.
- So the grass can only be left uncut where it is not drawn. And where a village's fields are not drawn, the grass
  standing there is consistent with the ground under it.

## What the owner's next Quick check should show

Walking into a village on the prairie: the yards round the houses and the paths are bare, trodden earth. Green
crops and ploughed fields show their rows with no tall grass on them. Wheat fields are a waist-high, even, golden
stand. Pastures are short green turf inside their fences. Outside the village the grass is as before. Turning on
the spot changes nothing. When the plants knob is at its lowest level, grass grows through villages again, as it
did before.

## Risks

- **Coordinate frame after a window move.** The rows come from `engine.folk.ground`, which `FolkDraw.shift` moves in
  the same frame as the window. They are uploaded at the top of `engine.frame`, after main.js has moved everything
  and filled the rows. The move test found 0 off-row clumps after 2 moves.
- **The 64-row cap** in a large village: the nearest rows are taken first. The home village used 21.
- **The mott copy** (`vHash`/`vNoise`) must stay identical to FIELDS'. If villages-look changes the FIELDS edge or
  the mott, the grass edge drifts from the painted one. Long roads (cut into rows of at most 160 m) have a large
  bounding circle, so they cost a full rectangle test per clump within it.
- **Wheat ignores the grass map's height** (it is a crop, so it stands on short-grass land too). A hard wind that
  mows the grass does not lay the wheat down, but fire, water, the earth power and the black hole still act on it.

## For the coordinator when merging

- **src/gpu/sim.js**:
  - The instance-buffer block now holds 4 new lines after `giantBuf`, plus `COPY_SRC` on the `flowerBuf` and
    `grassBuf` lines (air-flowers may add the same flag there).
  - The two declares ('flowers near', 'grass near') have `this.villageRows` added to their buffers.
  - The new method sits just above `async read`.
  - Nothing else in sim.js changed (sand-rest's and lifecycle's ranges are untouched).
- **src/gpu/engine.js**: one line after 347. air-flowers inserts after 306 and 446, so the hunks do not abut.
- **src/gpu/wgsl/sim.js**: the new `VILLAGE_ROWS` snippet sits just before the "flowers near the eye" comment, with
  edits inside flowersNear and GRASS_NEAR only. The Sim struct is unchanged, with no new lanes.
- **villages-look**: the contract is the kind codes, `GROUND_FLOATS = 8` and the field order. Run
  `tools/tests/village-grass.js` on the merged tree: off-row 0, on-core 0, and culled counts close to the ones above
  (the yard view's counts depend on which rows the village writes).
