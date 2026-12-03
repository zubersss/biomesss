# World-scale features (2026-12-03, owner: "refine how things look from further up in the sky ... but mostly how much better things look from a distance")

My share: the coarse world of each place: what there is to see kilometres off and from the air. Files touched:
`src/world/places/prairie-world.js`, `desert-world.js`, `desert.js` (the oases' and wadis' cells), `snow.js` (the
per-cell look beyond the home map), `snow-world.js`, `snow-net.js` (one more number out of `lowest()`). No shader, no
change to `stream.js` / `packWorld` (the packed format is exactly as it was), nothing in the simulation.

## What changed, and why
**Prairie** (it was the weakest: from the hill where the game opens the plain was level to the horizon, nothing broke
the skyline in any direction).
- Landmarks (`MOUNTS` in prairie-world.js, applied in `land()` so windows, the coarse whole, lake and creek levels all
  see the same ground): to the north-east, in the opening view, a broad mesa (1.3 km across, 185 m) with three buttes
  and a spire, and behind them, 10 degrees to the right, the Pine Hills (a dome 4.6 km across, 450 m, dark with pines,
  ravines down its flanks, rock on its crown); to the north a cuesta 3.3 km long (its face toward the start: a
  caprock cliff that stands high in stretches and dies out in others, over a talus slope under pines); a dome to the
  north-west; buttes to the south beyond the river and to the south-east. Ponds, knolls and flower fields keep off them.
- The river: its bluffs steeper (narrower, a lip under the top) and a belt of "breaks" along the valley (up to ~40 m
  of higher ground cut by ravines, rock and pines on the broken slopes): the valley now reads from the air as cut into
  the plain (walls 60-75 m), not as a soft dip.
- `o.hill` over 1 now means a thick pine forest (prairie.js grows pines in proportion to it).

**Desert** (it read well already; what was missing: anything over the home basin's rim, oases you could find from the
air, and the plateau round the home basin was a 10 km slab of bare rock).
- The jebel (north-east, 9.5 km) raised to about 850 m: from the start it now stands clearly over the basin's rim,
  the landmark of the opening view.
- A field of buttes on the plateau north-east of the home basin (a fifth `MESAS` region).
- Sand streaks: tongues of sand trailing kilometres down wind across the plateau's rock (the rock bared less there;
  the sheets of sand that already lie where rock is thin do the rest).
- Oases: each a grove some 1 km long (drawn out along a way of its own, palms in clumps), a green ring, thorn trees
  beyond; the ground is levelled only where it lies near the oasis's level, so cliffs and dunes beside it stand. Grass
  clumps (drawn one by one) only near the pool as before; further out green turf only (plant counts stay sane).
- Wadis: their lines of thorn trees and scrub now also in the coarse whole (before: only in windows), so beyond the
  window a dry riverbed is a pale line of gravel between dotted lines of trees.

**Snow** (beyond the home map only; the home map is as it was):
- A snow line: about 560 m, some 230 m lower on faces turned from the sun and higher on those turned to it, wandering
  with the country; below it bare scree, rock and alpine turf (colour only: no extra grass clumps), snow only in drifts.
- Rock bands: beds ~30 m thick every 90-130 m up across the steeper faces, no snow on them (thick enough for the coarse
  whole's 21 m cells).
- Wind-scoured crests: `lowest()` now also gives how far above it the next valley's side stands (snow-net.js
  `out[9]`, the lattice's `W_RIDGE`); near 0 on a ridge, where the windward side is bared.
- Glaciers: lateral moraines of dark scree where the ice thins at its edge.
- Horns (`HORNS` in snow-world.js): lone pyramid peaks with four arêtes, ~950 m over the range: one 6 km up the
  opening view, to the right of the home peak (~2000 m), one to the west. Raised only above the lowest valley floor
  round each (worked out once), so no valley is dammed and windows match the coarse whole.

## Cost
- Phone GPU per frame: **none**. Nothing per pixel or per vertex was added; the coarse world's texture is the same
  size and format. (The land beyond the window has more relief, so a few more distant triangles are not culled; the
  terrain mesh is fixed, so no change in vertex count.)
- Building (node, this machine; budgets 3 s): prairie whole 1.7-1.8 s (as before), windows 1.3-2.5 s; desert whole
  1.2 s, windows 0.6-1.3 s; snow whole 1.3-1.7 s, windows 1.7-2.3 s.
- Plants per window: desert windows with an oasis ~110k (was ~62k; prairie windows run ~90-100k); prairie windows
  near the breaks or the Pine Hills 60-110k (pines, scrub); snow as before.

## Tests that show it
- `node tools/horizon.mjs <place> out.png [x,z|start] [heights] [yaw] [pitch]`: the coarse world from a spot, in
  seconds, no browser (haze as the game's airAmt). E.g. `node tools/horizon.mjs prairie p.png start 2,300,1000`.
- `node tools/phys.cjs tools/tests/views-far.js --url "?place=prairie&nogov&heights=2,300,1000&yaws=0.785,3.9" --out s/far.png --w 1204 --h 540`
  (new: only outward views at chosen heights and ways; ~100 s alone).
- `node tools/home-hash.mjs [--from <checkout>]`: fingerprints of every array of each home map. Identical to the base
  commit 9e521b3 for all three places (the landmarks and breaks start 10 m outside the home square; the snow look
  fades in over 500 m outside it).
- `node tools/coarse-match.mjs <place> [x,z ...]`: windows built round the new features against the coarse whole:
  0.3-1.9 m mean, as over the home map (the jebel's sharp ridges 2.9 m).
- `node tools/tests/maps-stats.mjs prairie desert snow`: all well.
- `node tools/mapview.mjs <place> out.png world` shows the whole of each.

## For others
- Village placement (`src/game/folk.js`) reads the coarse world; the format is unchanged. Butte and mesa tops are
  flat and dry and may get villages; the steep new ground will not.
- The far haze (another session's) decides how much of all this shows: on the prairie the river's breaks 3 km off are
  lost in it from 300 m up; the landmarks stand out.

## Left to do
- Prairie "patchwork of grass and flower colour": what the far land shows of grass is the shader's own noise (`farTall`
  is only how tall); flower colour is not in the packed coarse world. Needs a shader change or a packed channel.
- Snow: frozen lakes and glaciers both pack into the far map's snow byte, so beyond the window they read as snow;
  tarns in the cirques were not added.
- The horns are plain pyramids: crags of their own would help close up.
