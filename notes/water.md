# Water from a distance and from the air (2026-12-03)

Owner's request: "refine how things look from further up in the sky ... but mostly how much better things look from
a distance". This part: lakes, ponds, rivers and the coarse world's water beyond the window, seen far off and from
the air.

## What was wrong (pictures before: `tools/tests/views-water.js`, all three places)
- Water reflected only the plain sky gradient: no clouds in it, so from the ground a pond under a cloudy sky was a
  flat grey-white sheet, and from the air a lake was one flat colour.
- The ripples are a 3.1 m and a 1.3 m noise read at the pixel's size: from afar they flatten to a perfect mirror,
  so the sun's glitter (a very tight highlight on the ripple normals) vanished beyond a few tens of metres. No path
  of light toward the sun on a far lake.
- Far water (the coarse world, 21 m cells) was the depth read bilinearly: the shore was wherever any depth reached,
  a blob round each wet cell; nothing marked the land at its edge; the small far ponds were dark blots of wet ground.
- The coarse world packed lake ice into the snow byte, so beyond the window every frozen lake and glacier was plain
  snow, while inside the window the same ice is drawn as ice: no frozen lake read as ice from afar, and they changed
  look at the window's edge.

## What changed
- **The coarse world's water number** (`src/world/stream.js`, new `shoreCode`, one line in `packWorld`; outside my
  files, the smallest change that gives the far water a shore and its ice): over water the depth (as before); over
  lake ice and glaciers 8192 + the ice's thickness; over dry land minus the distance to the nearest water or ice over
  64 m (two chamfer sweeps over the 1024 x 1024 world at load, a few tens of ms). Nothing on the CPU reads that number
  (`coarseHeight` reads only the height). Read in the shader by `farCode` / `farWaterMix` (`painted.js`): each of
  the four cells round a spot decoded and mixed, so the shore is a smooth line where the signed number crosses
  nothing (moved a few metres outward so a stream one cell wide keeps its width), the ice is known, and the land
  just past the shore knows how near it is. A world packed without the code still reads right (its water, no ice,
  no shore). `worldAt` gives `ice` and `shore` besides; its other outputs are unchanged. The vertex shader takes the
  far water's depth from `farWater` (decoded) instead of `worldHeight(...).y` (same four reads).
- **Ice beyond the window**: `Vw.z` takes the far ice's thickness, so the far lake ice and glaciers go through the
  same ice painting as the window's (frost-white to blue with its thickness, drifts of snow on it). From afar the
  drifts' edges are softened with the pixel's size (a hard edge a few pixels across made scales on far ice).
- **The water section** (`painted.js` "---- water"):
  - the sky *and its clouds* in the water: where the reflected ray meets the clouds' floor, how clear the sky is
    there, from the clouds' shadow map (layer 2 of the clouds' picture, 90 m texels), read as a cubic B-spline over
    pairs of texels (`cloudMapSmooth`, 4 reads) and displaced by the ripples (so their rims break up as on a real
    lake). Under-lit clouds are grey in the middle and sunlit toward their rims and the sun. Just above the horizon
    the reflection is the far shore, dark under the haze, not the bright rim of the sky (calm water only).
  - Fresnel (Schlick) on the ripple normal, with the slope too fine to draw at that distance (`sig`, grows as the
    ripple noise is read at smaller mips): a ruffled far surface never shows a perfectly glancing mirror, and the sky
    it reflects is a little higher. From the ground: mirror-bright at a glancing angle. From the air: 2 to 5 %, so
    the water shows its own colour: green-blue for a pond's few metres, dark blue for a lake deeper than ~4 m.
  - the sun's glitter: near the eye the old per-ripple glints (unchanged); further off a Beckmann lobe with the
    unseen slope as its width: a broad path of light toward the sun on a far lake, wider the rougher the water. In
    it, sparkles: cells a pixel across (across the line of sight, so they do not stretch into bars at a glancing
    angle), fixed in the world, each lit for a moment (7 a second) with the mean kept.
  - the wind on open water from afar: two reads of the noise (a streaky one 170 m along the prevailing wind by 34 m
    across, and an 83 m one), carried by how far the wind has blown (`F.drift.zw`, so they stay put in the world and
    run with the wind), read at the pixel's size (no shimmer): rougher patches and calm slicks. They set the ripples'
    strength near the eye and the unseen slope far off (the glitter's width, a little more sky caught).
  - the shallows: the bed shows pale and warm through a hand's depth to a metre of water (a pale ring round ponds
    and lakes seen from the air); from far off, water a pixel wide is given at least the colour of 0.7 m of water, so
    a thin stream still reads as water and not as its gravel bed.
  - the shore: round the far world's water the land within ~10 m of the shore is dark with wet (from the shore
    distance). The window's own shores keep the simulation's wetness (the window's water is on 3 m cells and a band
    from its depth showed the cells as steps).
- Near water (the fine window's rings, flow, foam, boiling, the powers' effects) is the same code as before.
- No seam where the window's water meets the far water: both are drawn by the same code; the depth blends over the
  window's last 64 m as before (`views-water.js` with `?go=0,-3840`, `edge300` / `edge60` / `edgesun`: the lake
  4 km north lies across the window's edge).

## Cost
- Per water pixel, added: 6 texture reads (2 for the wind patches, 4 for the clouds' reflection) and about 100
  arithmetic operations (the cloud colour and far-shore mixes, the Beckmann lobe, a hash). Per ground pixel
  (all): a derivative of the position and a few operations for the shore band; beyond the window the decoding of
  the four cells already read (about 30 operations). Per vertex: nothing more (the far water's depth is the same
  four reads as before).
- Estimate on the phone: water covers a small part of most frames; with a lake filling a third of the screen, about
  0.15 to 0.3 ms. At load: the shore distance over the coarse world, a few tens of ms once.

## Tests that show it
- `node tools/phys.cjs tools/tests/views-water.js --url "?place=prairie&nogov" --out shots/water.png --w 1204 --h 540`
  (pond, pondwest, pond60, creek300, lake300, north1000, river1000, creekedge, lakesun), the same with
  `&go=0,-3840&views=edge300,edge60,edgesun` (a far lake across the window's edge, its glitter path);
  `?place=desert&nogov` (oasis, oasis300, lake1000, lake300); `?place=snow&nogov` (start, lake60, south1000: the
  far glaciers as ice), and `?place=snow&nogov&go=0,4224&views=frozen300,frozen800` (a frozen lake in the far world).
- Unit tests pass (flight, powers, governor); `node tools/bench-dry.cjs check` ends "errors: none".

## Left
- The window's own shorelines still follow its 3 m cells (stairs at a pond's rim from the air); a smooth shore there
  would need a higher threshold on depth, which would hide the thin sheets of water the powers make.
- The far world's creeks narrower than a coarse cell are not in the coarse world at all (the home creek ends at the
  window's edge); that is the coarse world's data.
- Reflections show the sky, the clouds and a dark band for the far shore, not the land itself (no hills or trees
  mirrored).
- The clouds' shadow map is not the cloud straight overhead but along the sun's ray through the layer, so the clouds
  in the water are where their shadows are, shifted toward the sun by up to a few hundred metres; seen in rippled
  water this does not show.
