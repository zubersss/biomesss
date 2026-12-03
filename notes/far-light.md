# Far light (light on distant land)

Owner's request: "how much better things look from a distance". This area: the sun's light and shade on land far off
and seen from the air, so relief reads instead of flat colour.

## What was wrong
- The sun's shadow came only from the simulation's light field (`Sh`, LIGHT in `wgsl/sim.js`), which covers the 3 km
  window. Beyond it nothing cast a shadow, and inside it nothing beyond the window did.
- Valleys took the same sky light as crests at every scale beyond a few metres.
- Far off and from high up the land's slopes were lit only by the coarse mesh's normals, which haze flattened: snow
  ranges read as flat white-and-grey cut-outs, desert dunes and mesa flanks as one sand colour.

## What was added
- `src/gpu/farlight.js` (new): compute passes over the coarse world (one cell = 21 m, 1024 a side) and their WGSL.
  - **Shadows of the whole world**: the height of the top of the shadow over each cell is gathered toward the sun in
    passes that look 1, 2, 4 ... cells along the sun's way (each pass sees what the last had gathered: ten passes
    reach the whole world), stopping once the sun's climb over the reach exceeds the world's relief (8 passes on the
    snow, fewer on the flat ones). Two at once: shadows of all the land, and shadows of only the land *outside* the
    window (its inner part counts as nothing), because inside the window the light field already draws the shadows
    of the window's own land at 6 m. Run again when the window moves or the sun turns, **one pass a frame**; the old
    result stays in use until the new one is whole (it is in world cells, so it stays put when the window moves).
  - **Sky shut out of valleys**: for each cell, the horizon in eight ways out to 64 cells (1.3 km), measured above the
    plane the land itself lies in (a plain slope is not a valley; its tilt already turns it from the sky). Once, at load.
  - **Ridges and gullies**: each cell against the mean of two rings round it (40 m and 170 m off), scaled by how much
    the land of that world typically stands above or below its surroundings (measured at load on the CPU), so the
    prairie's gentle rolls are shown as plainly as the snow's ridges. Once, at load.
  - Packed four bytes a cell into one storage buffer: sunlit (all), sunlit (outside casters only), open sky, ridge.
    A **storage buffer, not a texture**, on purpose: the ground's fragment shader already reads 15 sampled textures
    and the phone (and WebGPU's guaranteed minimum) allows 16; other sessions may need that last slot.
- `src/gpu/engine.js` (hook-up, 6 lines): creates FarLight after the coarse world's texture, binds its buffer to the
  terrain layout as binding 21 (fragment, read-only storage), and encodes its next pass each frame after the
  simulation's step.
- `src/gpu/wgsl/painted.js`: binding 21, the include, two new functions (`farShade`, `farSlope`), and three lines in
  the light section:
  - `lit *= mix(farL4.y, farL4.x, wk)`: inside the window only the shadows of land beyond it, beyond the window all
    of them (`wk` is the existing 64 m blend to the coarse world, so the two meet without a seam);
  - `nl = dot(farSlope(n, v.nrm, dist), sunDir)`: the mesh's broad lie tilted further with distance (gain 0 below
    200 m, 1.2 by 2.5 km, 2.1 by 9 km), so sunward flanks stay brighter than the sides turned away through haze;
  - `col = c * (sunC * direct * farS.y + (skyL + bounce) * open * farS.x)`: sky light reduced by the valley's
    openness (squared), and both sun and sky scaled by the ridge term (up to about +-35 %, more far off), all fading
    in from 60 m to 600 m away so the near light is unchanged.
- Places that are not worlds (lab, test) get a one-cell buffer that reads as all lit, all open, no ridge.

## Cost
- Per ground pixel: 4 storage-buffer loads (one u32 each, bilinear by hand), their unpacking, and about 40 ALU
  operations (two normalizes, four smoothsteps, mixes). Estimate on the phone well under 0.25 ms at full picture size.
- Per frame: nothing while the window stays put. After a window move (at most every 6 s at full flying speed): one
  pass over 1024 x 1024 cells a frame for about 8 to 12 frames (5 loads a cell for the reaches), roughly 0.1 to 0.3 ms
  each on the phone. At load: the static pass (about 60 loads a cell, once) and the whole shadow at once.
- Memory: two rg32float 1024^2 (16 MB, the gathering), one rgba8 1024^2 (4 MB), the buffer (4 MB).

## Tests / pictures
- `node tools/phys.cjs tools/tests/far-light.js --url "?place=snow&nogov" --out shots/far.png --w 1204 --h 540`
  (views ground, 60/300/1000-out, 1000/1400-down; `?views=600-edge,300-far,...`, `?at=x,z`, `?yaw=`, `?nofar` clears
  the buffer: shadows, sky and ridges off; the slope tilt stays).
- `node tools/phys.cjs tools/tests/far-light-map.js --url "?place=desert&nogov" --out shots/farmap.png --w 1600 --h 420`:
  the four channels over the whole world with the window outlined (the second channel shows the window's own
  shadows left out).
- Before and after: build the parent commit into another folder, serve it on 8081 and pass `--port 8081`.
- Seen: snow from 1000 m looking out and down, far ranges now modelled (ridges, valleys, shaded flanks) instead of
  flat; desert far dunes and mesas take shape and shade; prairie gains broad light and shade in its rolls (its world
  is nearly flat, so less). Ground views near the player unchanged. No seam at the window's edge.
- Unit tests and `node tools/bench-dry.cjs check` pass ("errors: none").

## Left / known
- Shadows are as sharp as 21 m cells allow (soft over one cell); small mesas under about 40 m across cast little.
- Inside the window, shadows of land beyond it fall on the coarse world's height, not the window's own (a pit the
  player digs is not shadowed by a far mountain; nothing raised blocks a far shadow).
- The prairie's coarse world has little relief at the kilometre scale; most of its far look is the materials'.
- The light does not see the clouds' shadows any differently; cloud shadow is another area's.
