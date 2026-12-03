# Villages: where they stand, how they are laid out, how they look from afar

Owner's request (shared): "refine how things look from further up in the sky and adding dense clouds and better
village placement and characters and animations but mostly how much better things look from a distance".
This part: villages, where they stand and how they look from afar.

## What changed

**Where (`src/game/villages.js`, new; called from `_plan` in `src/game/folk.js`).** Each 1152 m square of a world is
looked over at 36 spots (a 6 x 6 grid, jittered, the same every time). A spot is thrown out if it is in water, on
rock, under trees, steeper than 7 m over 60 m, within 45 m of water, or (snow only) dead level for 60 m round: the
coarse world has no ice of its own, but a frozen lake is flat to the centimetre there and land never is. The rest
are scored: water within 80-330 m (much more in the desert: oases), the edge of a forest 110-230 m off (but not
trees all round), lower than the land 450 m round (shelter; most in the snow), gentle. The best spot of a square
holds a settlement if its score passes the place's bar; none nearer than 520 m to another. The score and a die give
its size: farmstead, hamlet or village. Counts with seed 7: prairie 125 (28 farmsteads), desert 14 (by water),
snow 53 (30 farmsteads). Planning the whole world takes about 0.1-0.2 s in node.

**Layouts (`layout()` in villages.js)**, all from the village's own number, in metres from its middle:
- *shore* (water within 220 m, not desert): a road along the shore, houses on the land side facing it, strip fields
  behind;
- *road*: a road along the way the land runs most level, houses on both sides facing it, a well, strip fields behind;
- *square*: houses in a ring facing a well (desert: courtyard houses and tents; snow: cabins and yurts), spokes from
  the square to each door, a road out both ways, fields round about off the road;
- *scatter* (prairie hamlets): farms (a house and a barn each, with fields) spread 55-125 m out, paths to the well;
- *farm*: one home (and a barn), a pasture and two fields, a track out.
Prairie: wheat, green crops, ploughed earth, a fenced pasture (the livestock spawn in it), fenced kitchen gardens
behind some houses. Desert: green irrigated gardens toward the water, only where there is water. Snow: a fenced
paddock. Every settlement has trodden ground round its houses. Neighbours within 2.6 km are joined by a road
(bending once) unless the way crosses water or rock or climbs over 22 %.

**Waking** (`_wake`) builds the houses from the layout (same indices, so what befell a house is still kept by
index), each kept only where it fits (`_fits`: corners within 3.5 m, no water or ice, not among trees nor giant
flowers). People are capped at 22 a village (big villages have up to 12 homes).

**The home village** (`_homeSpot`) is chosen among dry gentle spots 110-540 m from the start by: the way the player
looks, distance, trees round it, giant flowers within 75 m, whether it can be seen from the start (land or a wood
between), water near, and how many of its houses would fit. Prairie: a road village 150 m off, in view; desert: by
the oasis, 190 m, in view; snow: 240 m behind the start in the one open stretch of the wooded valley (the old spot
was also behind; the valley ahead is forest). It is planned first, so tests that take the first awake village get
it; the rest of the world, home map included, is planned round it (380 m clear of the start, 900 m of it).

**Drawing** (`src/gpu/folk.js` `_loadVillages`, `drawFar`, `drawGround`, `drawSmoke`; shaders `FAR_HOUSES`, `FIELDS`,
`FENCES`, `SMOKE` in `src/gpu/wgsl/folk.js`; rows written by `_fillVillages` in `src/game/folk.js`):
- *Far houses*: villages not awake are drawn from their layouts within 9 km: walls, a roof (pitched, flat, a cone as a
  pyramid) and a chimney, 24 triangles, colours as the near houses (adobe from afar a bit darker, whitewashed about
  half the time, near and far, so desert villages show on sand). Far off a house grows up to 3 times so it stays about
  3 px across: a village reads as a cluster of roofs. Broken houses are left out, burnt ones darkened.
- *Ground*: yards, paths, roads, fields, pastures, gardens, paddocks are rectangles laid on the land (2 x 8 cells
  following its heights), soft-edged, drawn after the land without depth writes (like the creature shadows). Rows and
  furrows fade out below a pixel; a field's dark edge and a road are kept about a pixel wide, so from the air the
  fields are a patchwork and the roads lines. Inside the window they give way to what the powers did (char, fire,
  flood, ice, snow, ash). Within 7 km; small paths and gardens within 2.5 km.
- *Fences*: a post and two rails per 5 m span, within 450 m.
- *Smoke*: a ribbon facing the eye per smoking chimney (60 % of chimneys; cabins, timber houses, tents' crowns, some
  adobe roofs), rising 30-60 m, straight first then down the wind, puffs drifting up it; far off it is widened to at
  least 2 px (and made fainter), so a village's smoke shows from kilometres. Within 14 km; at most 2 plumes for a
  village beyond 2.5 km. Awake villages smoke from their live houses (none from a burning, burnt or broken one).
Heights for all of these come from painted.js's own `landAt` (shared as `LAND_WGSL`, not copied): the window's heights
inside, the coarse world beyond with the relief the terrain makes up there (dunes, swells, crags), so a far village
stands on the land as drawn. This adds 2-3 noise reads and a coarse-world read per vertex beyond the window (vertices
only).
Everything is in world metres (positions from the village's world position less the window's corner every frame;
noise in the field shader from `world.xz + F.world.xy`), and heights come from the same blend the terrain uses
(window heights inside, the coarse world beyond, mixed over the last 64 m: `groundY`), so nothing seams or moves
when the window moves.

Outside my files: `src/gpu/engine.js`, three one-line calls (far houses and fences before the land, ground after
it, smoke after the sky). The villages' bind group (`vLayout`) is my own; it reads the folk uniforms, the land's
shadow and height, the coarse world texture and the simulation's V, L, S, X fields.

## Cost

Per frame, phone GPU, estimated (not measured: this container's GPU is software):
- Far houses: about 250-500 instances x 72 vertices (prairie from 300 m: 253); each vertex reads the land's height
  (4 or 8 texel loads) and the land's shadow once; their pixels are few (a few pixels a house). ~0.05-0.1 ms.
- Ground: about 450-500 instances x 96 vertices (3 height reads each within 1.5 km, 1 beyond). Per covered pixel:
  4 sampled texture reads (V, L, S, X; inside the window only), ~40 ALU for the pattern, then the usual lighting and
  air (`shadeLit`, as houses). Only pixels under a field or path pay; from 60 m over a village that is up to a third
  of the screen, from 300 m+ a few percent. ~0.1-0.25 ms, worst when hovering low over fields.
- Smoke: 60-140 ribbons x 48 vertices; per pixel 4 hashes of value noise and the air; near plumes cover a few percent
  of the screen. ~0.05 ms.
- Fences: up to ~100 spans x 90 vertices, near only. Negligible.
Total roughly 0.2 ms typical, 0.4-0.5 ms worst case; 3-4 extra draw calls. No new full-screen pass. CPU: filling the
rows walks every planned village once a frame (~125 in the prairie; layouts are cached).

## Tests that show it

- `node tools/phys.cjs tools/tests/villages-view.js --url "?place=prairie&nogov" --out shots/vil.png --w 1204 --h 540`
  (new): ground (start looking at the home village), home60, home300, air1000 (toward a far village), far (700 m off a
  sleeping one, 120 m up), near (28 m up), plans (one of each plan inside the window). Also desert and snow.
- `views-high.js` (prairie `heights=60,300,1000&yaw=0.8`): the land was empty from 300 m; now villages, smoke and roads
  dot it to the horizon.
- `folk-scene.js` and `folk-act.js` still work (fire, fight, storm, mist; the burnt house shows from above).
- Unit tests pass; `node tools/bench-dry.cjs check` ends "errors: none".

## Known problems and what is left

- The snow home village is behind the start (the valley ahead is wooded); its smoke shows when the player turns.
- Village houses may be dropped where trees or slopes are when it wakes (the far layout keeps them if the coarse
  world says the spot is dry): a house can vanish when a village wakes at 1.1 km. Rare on the prairie, more in snow.
- Fields are rectangles on the land; on a slope crossing a crest they can float or sink a little far off (the land's
  coarse triangles there); the depth nudge (0.5 %) hides most of it.
- Grass and flowers drawn one by one near the eye still stand on paths and fields (another session's area).
- The villages on the desert are few (the desert world has little water); more oases in the coarse world would bring
  more.
- A layout's houses don't know about the window's finer streams: a field may lie across a brook too thin for the
  coarse world (the field shows the water through only where it is deep).
