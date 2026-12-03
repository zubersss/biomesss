# villages-look (round 2, quality): whole fields, smoke wisps, sun shadows, a frustum cull for the folk

Findings: look-2, look-3, look-6, gpu-11 (the sceptic's frustum version), sim-7 (the `_answer` part), integration-3
(the folk items), and the flaky villages-view test. Files: src/gpu/folk.js, src/gpu/wgsl/folk.js, src/game/folk.js,
tools/tests/villages-view.js. Nothing outside them was touched.

## What changed and why

**Fields (look-2).** Fields within 1500 m of the eye are now drawn on a 6 x 24 grid (new pipeline 'village ground near',
`FIELDS_NEAR`). Far rows keep the 2 x 8 grid. On 2 x 8, the land rose between the grid corners and cut fields in two:
strips of grass ran across wheat, and yards sank in places. Both grids come from one WGSL template
(`fieldsWgsl(gx, gy)`), so both pipelines are created at load. I used no override constants because util.js's
`renderPipeline` cannot pass them.
- **Why 1500 m, not 400 (review fix).** At 400 m the switch showed in ordinary flight: each field flipped between cut
  and whole as it crossed 400 m, and strips a few pixels wide came and went at 300-450 m. Coarse and fine pictures
  side by side (prairie home village, rows held) still differ at 600 m (a notch in the wheat field), barely at 900 m,
  and by 1500 m a field 30 m wide is about 9 px, with any notch at or under a pixel. So the switch lies there, with no
  hysteresis needed. It costs little because the frustum cull keeps near fields few. Near fields counted at R = 400 /
  1500 m: 10 / 10 at 160 m back, 0 / 10 at 600 m back, 0 / 10 at 900 m, 0 / 10 at 1300 m, 1 / 8 at 1000 m up. Each is
  864 vertices instead of 96 (+768).
- **Distance with height (second review).** The near test and the path piece length use the 3D distance to the row,
  with the land's height under its middle from `engine.map.solidAt`. That is cheap and makes no garbage, and it is
  only asked within 2.7 km. Fields far below the eye count as far: prairie air1000 has 0 near fields. Snow air1000
  keeps 2: they lie about 1.0-1.2 km off, inside the 1500 m line, by the same rule as everywhere (+1.5k vertices).
- **Paths and roads** are cut into pieces, drawn on the coarse grid: 24 m near the eye, longer with distance
  (`max(24, 0.06 x d)` m; a game piece is at most about 160 m), on every knob level. The cells then stay about as many
  pixels long anywhere, so no step in that shows either. At far-knob level 2 the road no longer breaks where it crosses
  the stream (it used to be uncut there). Each piece carries a third
  vec4, the stretch along the whole rectangle that it covers. The shader then works out every pattern, edge and pixel
  size in the whole rectangle's own coordinates. The pieces meet with no seam and no double alpha, and only the
  rectangle's real ends get the soft rim.
- **The game's rows are untouched.** `engine.folk.ground` and `nGround` keep the 8-float contract and exactly what
  `_fillVillages` writes. FolkDraw copies the rows each frame into its own drawn arrays (12 floats a row): `_gFar`
  goes to `bGround` (now 48-byte rows, sized for the pieces) and `_gNear` goes to the new `bGroundNear`. Both are
  destroyed in `destroy()`. Because the copies are rebuilt each frame from the shifted rows, they follow
  `FolkDraw.shift` by construction.
- **Draw order.** Near fields are drawn before the coarse rows. The game writes a village's fields before its paths and
  roads, and the first version (near fields drawn last) painted fields over the paths crossing them.
- **The far knob owns the cost.** The fine grid is used only while `engine.farFolk < 2` (far-knob levels 0-1). At level
  2 every field is on the coarse grid. The paths' pieces are on every level: they are coarse-grid instances, about 50-90
  a view (5-9k vertices).
- **Ground vertices, prairie, rows held** (eye back from the home village / up; base, the 400 m version, now):
  - 160 / 60 m: 37,920, 33,600, 35,616
  - 330 / 60 m: about 37,000, 28,416, 30,528
  - 600 / 80 m: about 37,000, 17,856, 27,456
  - 900 / 120 m: about 37,000, 16,320, 25,824
  - 1300 / 150 m: about 37,000, 15,552, 23,232
  - 1500 / 1000 m: 37,248, 15,264, 21,024

  So the review fix costs +2k to +10k vertices against the 400 m version, and the total stays under base everywhere
  (the cull pays for it). By the earlier estimate (26-52k field vertex invocations about 0.02-0.06 ms), that is about
  +0.01 ms, only near villages, owned by the far knob.
- **Crawling rows:** `mpp = max(k2.y, max(fwidth(loc.x), fwidth(loc.y)))`. The rows vary across a field, and the old
  footprint was measured only along it.
- The 1.005 depth nudge is kept.

**Smoke (look-3).** The plume's height comes from its foot's distance, worked out before `plumeAt`:
`Hn = mix(26, 42, smoothstep(150, 1000, dist)) * size`. Near, it thins out toward the top
(`1 - 0.4 * near * smoothstep(0.3, 0.95, t)`), and the top colour is mixed toward `airColor` (0.25 t²).
- **Second review:** the first version (peak alpha 0.4, a stronger fade, 24 m) was nearly invisible within 300 m.
  Smoke is a sign of life, so near peak alpha is now 0.75 (far 0.6, as before).
- The result is a thin, soft wisp, plain to see low down and fading higher, shorter than the old pillar.
- Pictures at 30, 120 and 300 m, before | after: `smoke-prairie.jpg` and `smoke-desert.jpg`.
The lean floor, the blue-grey base and the far widening are unchanged, so far plumes still mark villages.

**Shadows (look-6).** Each shadow row's s0.z is now the caster's height, not the ground height (which the shader never
read; it reads tH):
- houses: wall height plus roof rise per style, from the house mesh's own numbers, stretched as HOUSES stretches the
  roof;
- people: 1.74 x size x far growth;
- animals: `folkBody(kind).height` x size x far growth;
- a creature lying down: down to 20 % of that.

The shadow draw is now 108 vertices per caster. Vertices 0-53 are the contact blob as before (always drawn).
Vertices 54-107 are the cast shadow:
- the same footprint, its vertices moved by `shadowVec * t`, where t runs from 0 on the sun side to 1 on the far side;
- `shadowVec = -sunDir.xz / max(sunDir.y, 0.25) * height`, clamped to 3 x height;
- its strength is `smoothstep(0.05, 0.3, sunDir.y) * landLit(foot) * cloudShadow(foot)`, so a caster already in a
  mountain's or a cloud's shadow casts nothing, and nothing is cast at night;
- a firmer edge than the blob, paler toward its far end;
- the row's own yaw is kept;
- it needs no new bindings: landLit and cloudShadow were already in HEAD.

**Frustum cull (gpu-11, the sceptic's fix).** In `FolkDraw.prepare`, creatures and houses whose box lies outside the 4
side planes in `engine.lod._planes` (the `TerrainLOD._visible` test, `boxSeen`) are left out:
- **Box sizes.** People: 2 x size x growth wide and tall. Animals: their length or height x size x growth (up to 3.2).
  Houses: half the diagonal plus 0.8 m, and the roof and chimney over the walls, plus the walls' foot below.
- **Shadows** get their own box, the footprint plus the cast length, and as high and low as the cast length plus 2 m
  (3 m for houses), so a long low-sun shadow lying up or down a slope is not culled at the screen edge (second review).
  A creature with a mark over its head gets 2.5 m more on its box's top. A caster just off screen still casts its shadow
  into view.
- **Marks** are drawn only for creatures in view.
- **Ground rows** are culled too, with the world's height range as the box's height (`lod.yMin`..`yMax`) and the rim a
  far field grows to stay a pixel wide.
- **Houses** in view are compacted into `_houseRows`, so `drawSolid` draws only those.
- **Unchanged:** the far-figure growth and the 1800 m house cut.
- **No cull** without the land drawn this frame (`parts.terrain === false`), or with `folk.cull = false` (for tests:
  `&nocull` in villages-view).

**sim-7.** `_answer` returns an offset into `sim.folkData`, or -1. Its 3 callers (`_house`, `_creature`, `_shot`) index
`folkData` directly. A subarray view costs about 113 B in V8 (measured in node: 120.8 B per view including the
array slot that holds it). With 42-110 creatures, houses and shots asking each frame, that is about 5-12 kB less
garbage a frame.

**integration-3 (folk items).**
- `_blendAct(c, dt)` now gets the slowed time (`dt = dt0 * c.slow`), so an animal's blends run at the time power's speed.
- The duplicate comment is gone.
- The first, overwritten `st.damage` is gone.
- Creature row fields 15 and 23 are documented in the row doc in src/gpu/folk.js.

**The flaky villages-view test.** The cause was the per-village view cone in `_fillVillages`
(`dx*fx + dy*fy + dz*fz > d*0.42 - 1.3R`): it reads the camera's direction. The test's `h.shot` ran the real frame
loop for "2 frames or more, whatever the clock allowed". That loop eased the camera, followed the window, and ran the
village life with real time steps. Desert home60 printed `far 19, ground 100, smoke 5` in one run and
`far 23, ground 108, smoke 7` in another on the same base build.

The test now does what still-ab does:
- it holds the game, sets the clock to 0, and writes each view's rows once (`F.fill`, then `folk.hold`);
- it draws 4 frames by hand and waits for the GPU, then takes the picture;
- it seeds `Math.random` (the village life's chances) and resets the folk, so the people and animals are the same on
  every run too;
- it wraps `createRenderPipeline(Async)`, `createComputePipeline(Async)` and `createShaderModule` after loading and
  prints what was made (must be 0);
- `&sunel=` sets the sun's height and `&nocull` turns the cull off;
- it also prints what is drawn: houses, shadows, coarse rows, near fields, path pieces, ground vertices, index-verts,
  and what was culled.

## Counts (container, software GPU; no phone timings)

**villages-view, three runs per place:** identical output, every count included, on prairie, desert and snow (3 of 3
each). Pipelines and shader modules made after load: 0 in every run.

**Folk index-verts (drawSolid), shadows and ground vertices.** A scratch counter at the map's start (same counter on
both builds; base = d9bb85c, build 326):

| view | base idx-verts | new idx-verts | base / new houses, creatures drawn | ground verts base -> new |
|---|---|---|---|---|
| prairie, 300 m looking out | 102,735 | 0 | 11/11, 39 -> 0/11, 0 | 37,344 -> 30,720 |
| prairie, 300 m looking down and back | 102,735 | 2,250 | 11, 39 -> 0, 2 | 38,976 -> 29,856 |
| prairie, 1000 m | 46,125 | 0 | 11, 19 -> 0, 0 | 37,344 -> 18,912 |
| snow, 300 m looking out | 54,366 | 0 | 5, 20 -> 0, 0 | 3,456 -> 576 |
| snow, 300 m with the village in view | 54,366 | 53,115 | 5, 20 -> 5, 17 | 10,464 -> 12,000 |
| snow, 1000 m | 20,376 | 0 | 5, 10 -> 0, 0 | 3,456 -> 576 |

The audit's figures were 94k, 37k and 58k. The counts with the village in view hardly change, and the pictures at
300 m and 1000 m differ from base by 106-163 pixels (mostly the build-number label), so no house or figure in view is
lost. Ground vertices go up only where near fields are in view and little is culled: in snow at 300 m with the
village in view, +15 %.

**villages-view, prairie home60:**
- in: 395 ground rows;
- drawn: 260 coarse rows (45 of them path pieces), 10 near fields on the fine grid, 163 rows culled;
- 33,600 ground vertices (base 37,920);
- shadows: 31 casters, 108 vertices each (base 40 casters, 54 each).

**prairie air1000:** 0 of 11 houses drawn (the home village lies under and behind the eye), 19,584 ground vertices
(base 37,248).

**still-ab with &nofolk against base,** prairie (7 views) and snow (4 views): pixel-identical apart from the
build-number label (the only differing box is 44..109 x 522..535).

**Unit tests:** flight, powers, governor, lod, makerect, bench-costs and move-harness --check all pass.

**Rehearsals:** `bench-dry.cjs check`, `check "&benchplace=snow"` and `check "&benchplace=desert"` each end
`errors: none`. `bench-dry.cjs costs`: `costs check: ok (legs 2, parts per leg 12/12, sweep yes)`.

## Pictures (notes/villages-look/, each pair base | new, 1204 x 540 crops)

- `fields-home60.jpg`: prairie home village from 60 m up. On base, the left green field has a sunk strip of grass and
  the right wheat field is cut in two. In the new build both are whole, and the path still runs over the field.
- `near-noon.jpg`: the village from 28 m up at the place's own sun. The houses cast shadows away from the sun, the
  smoke is a fainter wisp, and the trodden yards lie whole on the land.
- `near-lowsun.jpg`: the same at a low sun (`&sunel=0.3`): long shadows from houses and people.
- `switch-600m.jpg`: the home village from 600 m back and 80 m up, rows held: the coarse grid (what the 400 m switch
  drew here) | the fine grid (drawn here now). The wheat field right of the road has a notch on the coarse grid.
- `desert-near.jpg`, `snow-near.jpg`: the desert and snow home villages from 28 m up. The smoke is shorter and fainter.
  In the snow valley the houses stand in the mountain's shadow, so they cast none (by design: no double dark).

## What the owner's next Quick check should show

- From 60-300 m over a village, fields are whole rectangles (no grass strip through wheat), and crop rows do not
  shimmer as you fly.
- Near smoking houses, the smoke rises as thin grey wisps about four house-heights tall that fade into the sky. From a
  kilometre and more, the plumes still show as before.
- Houses, people and animals have shadows lying away from the sun, long at evening, none at night or under a cloud's
  shadow.
- In flight, nothing changes in what you see. The village behind you is simply not sent to the graphics chip.

## Risks

- **Low sun on bumpy land:** a long shadow (up to 3 x height, about 20 m for a barn) on a 3 x 3 grid can dip under
  rough land at its far end. The cast part is lifted 6 cm (the blob 4 cm) plus the 1.004 nudge. None was seen in the
  pictures.
- **Grass hides shadows:** in tall grass, the shadows (drawn on the land) show only between the blades. Shadows on the
  grass itself would need the grass shader (village-grass's or a later package's).
- **Path order:** a path drawn over a near yard in the same village now follows all near fields (it used to follow
  them anyway in the game's order, fields before paths).
- **Box sizes:** if a creature grows bigger far off than the boxes allow, it could pop at the screen edge. The boxes use
  the same growth formulas as the shaders, plus 0.5 m.
- **The knob step at farFolk 1 -> 2** switches fields within 1500 m from the fine to the coarse grid at once. That is
  the old look, a small pop of strips in fields within about 600 m, only when the governor steps. In flight there is
  no switch to see (it lies at 1500 m).
- **Far roads dashed (not changed here):** a road 600-900 m off shows as dashes, the same on every level and on the
  fine and coarse grids. It looks like the decal dipping under the land's coarser far mesh (terrain LOD), not the
  decal's own grid. A distance-scaled lift would be the fix, in a later package.

## For the coordinator when merging

- **Contract kept:** `engine.folk.ground` (8 floats a row, same order and kind codes), `nGround` and `MAX_GROUND`, and
  what `_fillVillages` writes. Cut pieces exist only in FolkDraw's own `_gFar` and `bGround`. village-grass reads the
  CPU array, never `bGround`, so nothing changes for it.
- **Changed:** `bGround`'s GPU layout (48-byte rows, `MAX_GROUND + 1024` rows). It is read only by FolkDraw's own
  pipelines.
- **New GPU object:** `bGroundNear` (destroyed in `FolkDraw.destroy`), and two pipelines ('village ground near'; the
  coarse 'village ground' now takes 3 vec4s). lifecycle's leak check should see the buffer destroyed.
- **Engine interfaces read:** `engine.lod._planes`, `lod.yMin` and `yMax`, `engine.frameUBO.data[36..38]` (the sun,
  for the shadow-cull radius), `engine.farFolk` and `engine.parts.terrain`. engine.js, main.js, painted.js and
  terrainlod.js are not edited.
- **New FolkDraw fields** for tests: `cull`, `stats` (culled counts, near fields, path pieces, idxVerts, groundVerts).
- **Conflict-prone spots:** tools/tests/villages-view.js is rewritten (village-grass's notes run it, not edit it). In
  src/game/folk.js, only `_answer`, its 3 callers, `_sleep`'s first line, one comment and the `_blendAct` call changed.
- **village-grass.js on the merged tree** (dev 3e08dcc+ merged): the same numbers as village-grass's notes in every
  view (yard yaw 0: 29,059 → 9,961, 19,098 culled, 0 off-row; the moved farm: 4,589 culled), 0 uploads while still,
  0 pipelines after load.
