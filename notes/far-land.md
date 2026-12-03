# Far land (2026-12-03, owner: "refine how things look from further up in the sky ... but mostly how much better things look from a distance")

My share: the land seen far off, beyond the simulation window (from the coarse world, 21 m cells), from the ground
looking out and from the air: its shape, its materials, the mesh's level of detail, the camera's far distance.
Files: `src/gpu/wgsl/painted.js` (the far-land functions and the branch that shades land from the coarse world),
`src/gpu/terrainlod.js`, `src/gpu/wgsl/terrain.js`. Outside my files: one line in `src/main.js` (camera far 30 km ->
60 km for a world), and two small anti-aliasing fixes inside the shared rock code of `painted.js` (below).

## What was wrong (baseline pictures, build 86)
- Distant land was smooth blobs: the coarse world is 21 m cells, bilinear, and the mesh far off is coarser still
  (a piece 10 km away is ~110 m across), so dunes, crags and ribs were simply not there. The desert's sand sea read
  as soft swells, the snow mountains as smooth grey walls, the prairie and the desert plateau as flat paint.
- Beyond the world's edge (10+ km from the middle) the coarse map's last cells were clamped and smeared outward into
  long straight stripes (a striped band along the prairie's horizon from the air).
- The land ended 16 km out (LOD root 32 km, far plane 30 km): from 300 m up a band of sky showed under the horizon.
- Distant steep rock faces shimmered: the sandstone bands (a dark seam every 13 m of height) and the fall-line streaks
  were read without regard for how much height a pixel spans, and became combs and moire. The streak noise also repeats
  exactly every 9 m across a slope, so the snow kept to it formed a perfectly even comb over a whole mountainside.

## What changed
- **Shape, beyond the window** (`reliefAmp`, `duneAt`, `cragAt`, `reliefHeight`, `reliefSlope`):
  smaller shapes of the place's own kind, following the coarse world's lie, in world metres (stay put as the window
  moves), coming in over the first 400 m beyond the window's edge:
  - dunes where there is sand on gentle ground: a long back to the wind, a sharp brink, a steep slip face, 150 m
    crest to crest, up to 12 m high, crests bent by a slow noise and broken into lengths, flat floors between. The
    direction is fixed (west by a little north, the prevailing wind of all three places), since the wind veers in play;
  - crags and ribs (ridged noise, 375 m to 6 m) on steep and rocky ground, 2 + 26 x the place's sharpness m high
    (far more round the mountains), the finer ribs only where seen;
  - swells of 2.5 to 5 m everywhere.
  None on water. In the mesh (so ridgelines and dune crests show against the sky near by) they fade as they become
  finer than a piece of the mesh (dunes by 2.6 km, crags as their mip blurs, read at the piece's size); in the light
  they fade as they become finer than a pixel (dunes by the pixel's reach *across the crests*, not its length).
- **Per-pixel shape from the coarse world** (`worldShape`): where a pixel spans under ~3 cells, the light uses the
  coarse world's slope read over about a pixel's reach (three reads on a triangle: centred, no grid at the cells'
  edges), not the mesh's coarser one, and the crest/hollow measure (height against the mean round it) that the light
  field gives inside the window; further off the mesh's own smooth normal (no reads).
- **Materials that vary and follow the lie** (the block after "the world's land from afar"): patches from a few
  hundred metres to a few kilometres: dark gravel pavements and darker varnished patches on level hard ground; sand
  blown out in streaks along the wind (places with sand); broad greener and drier ground, thinner growth on steep and
  stony ground; the far tall grass thinning in patches, its green/gold varied broadly (`farDry`); snow blown off
  crests and sliding off the steepest faces, lying deeper in hollows; a broad tone variation over all of it. Crests
  and swales colour as they do near by (grass gold on crests, green in swales; sand paler on crests).
- **No seam at the window's edge**: what the land is made of (rock, gravel, sand, snow, growth, canopy, tall grass)
  blends to the coarse world's over a band that wanders between ~80 and ~400 m inside the edge (`worldBlendMat`), so
  where the two differ a little no straight line shows from the air. What has happened (char, glass, ash, marks,
  fire) stays the window's own but for the last 64 m, as before. Height still blends over 64 m.
- **Beyond the world's edge** the world is mirrored (`worldCell`): no stripes.
- **LOD** (`terrainlod.js`): a world is drawn out to 65 km (one more level), the far plane is 60 km, so the land runs
  into the haze; the levels beyond ~11 km hand over to coarser pieces sooner (`REACH`: 0.85, 0.7, 0.6, 0.5 of the
  plain doubling), shared with the vertex shader's morph through `LOD_WGSL` (`lodReach`), so pieces still slide
  smoothly onto the coarser grid (no cracks, no popping). Shapes added to the mesh depend only on the spot and the
  distance, continuously, so a vertex shared by two levels gets the same height from both.
- **Shimmer fixes in the shared rock code**: the sandstone bands fade to their average where a pixel spans more than a
  few of them in height (`bandSeen`, from `fwidth` of the height); the fall-line streaks take their mip level from
  the height a pixel spans as well as its width; the streaks wander slowly across the slope (`sW`, from the 331 m
  noise already read), breaking the 9 m repeat.

## Cost (estimated for the phone; nothing measured here means anything)
- Per far pixel (beyond the window), on top of the 4 coarse-world loads it had: the crag noise 3 reads (6 near by),
  dunes 2 (sand, near by), material patches 2 (3 with sand), and where a pixel spans under ~3 cells (the nearer few
  km) 12 more coarse-world loads for the per-pixel shape. Typically 5 to 8 extra reads; at most ~23.
  Inside the window: 1 read within 420 m of its edge (the band), nothing elsewhere; a few ALU everywhere (fwidth).
- Per vertex beyond the window: the coarse world read as before (`worldAt` instead of `worldHeight`, same 4 loads)
  plus 1 to 4 noise reads, five times (the vertex and its four neighbours for the normal).
- Mesh: drawing to 65 km adds about 30 pieces (~15k triangles, ~10%) beyond 11 km, mostly covering what was sky.
  (Each level's ring costs ~30 pieces whatever its reach; making the far levels coarser saved ~10.)
- Altogether I estimate 0.3 to 0.45 ms of phone GPU time.

## Tests
- `node tools/phys.cjs tools/tests/far-land.js --url "?place=<prairie|desert|snow>&nogov" --out shots/far.png --w 1204 --h 540`
  (views ground, 60, 300, 1000, 1000d; `?views=`, `?yaw=`, `?at=`; prints pieces and triangles per view and per level).
  Good ones: desert `&yaw=1.57` (the sand sea and the plateau), snow `&yaw=2.4` (over the mountains), prairie default.
- `tools/tests/world-above.js` (`?place=desert&nogov&move&H=1800&pitch=1.0`) for the window's edge after a move.
- `tools/tests/far-steady.js` takes shots a few metres apart in flight; in this container the camera is not exactly
  repeatable between shots, so the diff cannot single out shimmer here (left for a better harness).
- Unit tests and `node tools/bench-dry.cjs check` pass.

## Left
- The silhouettes 5 to 15 km off are still drawn by pieces ~60 to 130 m across; doubling the density there would cost
  about twice the far triangles. Not done.
- The desert plateau is still plain from close above; washes and drainage (in the coarse data, thin) could be drawn
  darker. The prairie world is genuinely flat; its interest from afar must come from light, water and woods.
- Inside the window (not mine): near snow on slopes has jagged 3 m patch edges and wind ripples that run in even
  lines from a few hundred metres; the canyon rim in the desert shows 3 m steps.
- When the window moves (~1.2 km off), the land taken in changes from the coarse world with its made-up shapes to the
  fine map: a small change in shape a kilometre off. The shapes are kept a few metres high to keep it small.
- Anyone placing things on the far land (trees, villages beyond the window) by the coarse height alone will find the
  ground up to ~12 m (dunes) or ~28 m (crags round mountains) off it; `reliefHeight(xz, worldAt(xz), outsideBy(xz))`
  in `painted.js` gives the difference.
