# A cleaner picture: dither, smooth cloud shadows, sharper cloud history (2026-12-07)

Three small changes to how the picture is made, none of them meant to cost more than a few hundredths of a
millisecond. None was seen in a browser here: the checks at the end are for the coordinator.

## 1. Dither against banding (`?dither=0` turns it off)

A storm's grey sky, mist, haze, the undersides of clouds and dark water fall so gently that the steps between the
levels the picture can hold showed as contour bands. Two places round them off:

- **The last pass** (`POST` in `src/gpu/wgsl/post.js`): just before it writes the screen, one level each way at most
  (`picDither(pos) / 255`). The screen holds 256 levels a channel.
- **The sky and the ground**, before they are stored in the picture (`SKY_PASS` in `src/gpu/wgsl/terrain.js`,
  `TERRAIN_PAINTED` in `src/gpu/wgsl/painted.js`, only their last line): the picture is rg11b10, six bits after the
  point for red and green and five for blue, so its steps are 1/128 to 1/64 of the value (twice that for blue). The
  colour is multiplied by `1 + d * (1/128, 1/128, 1/64)`, `picDitherHdr`.

`d` (`picDither` in `src/gpu/wgsl/common.js`) is two numbers 0..1 from an integer hash of the pixel (lowbias32 of
x + 65536 y), summed, less 1: -1..1, a triangle, most often near 0. There is no time in it: a pixel gets the same
every frame, so a still picture stays the same and nothing crawls.

`?dither=0` (read once, as `?cl_crisp=` is, in `common.js`) makes `d` 0, and the picture is then the same, bit for
bit, as without the dither. (`src/core/knobs.js` holds the governor's table, not a knob reader; the clouds' own
`knob()` in `cloudbody.js` reads `?cl_` names, so the dither has its own plain name.)

## 2. Smooth cloud shadows

The land read the clouds' 90 m shadow map with one bilinear read (`cloudShadow` in `common.js`). Bilinear is smooth
in value but not in slope, and from the air every shadow's rim showed straight facets along the texels, a checker of
diamonds over the desert. Now `cloudShadow` is a cubic B-spline from four bilinear reads, the same maths as
`skyPicSmooth` (common.js) and `cloudMapSmooth` (painted.js), but over the map's own texels (`cloudMapSmooth` reads
pairs of them).

- Where the read is made is unchanged (`cloudShadowUV`, the same expression as before); a broad shadow is as dark as
  before and stands where it stood. The B-spline only rounds off: a shadow three texels (270 m) or more across keeps
  its full darkness in its middle; a narrower one comes out a little lighter in its core and a little wider.
- Each of the four reads is kept within the map's own texels (the first 256 each way of the picture's layer 2; the
  rest of the layer is cleared to full sun). Past the map's edge the sky is taken as clear, faded in over one texel
  from the middle of the edge texel, as the plain read faded it toward the cleared layer. (Before, past the two edges
  at the texture's own corner the plain read stretched the edge texel outward; now every edge fades to clear the same
  way. The map is 23 km across round the sun's ray from the eye, and readers fade it out from 9.5 to 11 km, so its
  edge is seldom in view.)
- Beyond 11 km, where the shadow is faded out entirely, the four reads are skipped.
- The number 256 is written again in `common.js` (`SHADOW_N`), since `clouds.js`, where the map's size is set, imports
  `common.js`. Keep the two the same.

Who reads which:

- `cloudShadow` (smooth): the land and water (`cloudSky`, both ground shaders), the grass and flowers (once per
  instance, `FLOWER_AIR` in flowers.js), and the folk's cast shadows (folk.js).
- `cloudShadowQuick` (the old single read, unchanged): `airBetween` for what does not light itself through
  `cloudSky`: the trees (per vertex), people, the figure, the Sword's cut faces, dust devils, the water ball. The trees
  are drawn corner by corner, metres apart, and four reads at every corner of every tree would cost more than the
  smoothness could show there. In a shadow narrower than about three texels a tree can come out a little darker than
  the ground round it (the B-spline lightens such a shadow's core); in a broad shadow the two agree. To make them all
  smooth, change the one call in `airBetween` back to `cloudShadow`.

## 3. Sharper clouds while moving (`?cl_histcr=0` for the old read)

`CLOUD_RESOLVE` (clouds.js) moves last frame's clouds to where they are seen now and reads them there. One bilinear
read at a place between pixels is a small blur, and while the view moves it is taken again every frame: after a turn
the near heaps were soft. Now that read is a Catmull-Rom spline over four by four of the history's pixels, from five
bilinear reads (the four corner reads of the full nine left out, and the five weights divided by their sum, which is
between 0.98 and 1). Each read's place is held within last frame's part of the history (`R.prevCU.zw`, as the
plain read's was, and 0 below). The spline overshoots its pixels a little, so the light is kept at 0 or more and the
share let through within 0..1, and then the existing box (the least and greatest of the nine march samples, padded)
holds it as before.

What is not touched (`notes/clouds-static.md`): the march's nine samples, their despeckle (`?cl_spk`), the small
blur and the wider blur where the history counts for little (`?cl_grain`), the first frame after a jump (it reads no
history), the distances layer (`hd`, still one read, which also carries the pixel's frame count), and how much of the
new march each pixel takes.

## Costs (not measured)

- Dither: an integer hash and a few multiplies per pixel in three passes; no reads.
- Shadows: three more reads and some 30 operations per land pixel within 11 km of the eye, and per grass instance.
  The map is 256 x 256 texels, so the reads hit the cache.
- Cloud history: four more reads of the history per half-size pixel where it is read (the resolve's stage had some
  fifteen reads already).

## For the coordinator to check

1. **Banding**: a storm sky (the storm power over the whole map, looking toward the horizon) and the whole map's mist,
   the same view with `?dither=0` and without; also dark water under cloud. The contour bands should be gone without
   a visible grain; a still view should give the same picture twice.
2. **Cloud shadows** from 250 m up in the desert (sun not too high, scattered heaps): the shadows' rims round, no
   facets or diamond checker; the shadows as dark and in the same places as before (compare against a build before
   this one). Also look at a forest under small cloud shadows for trees darker than their ground.
3. **Clouds while turning**: turn steadily for a few seconds near heaped clouds; their outlines should stay as sharp
   as when still. Compare with `?cl_histcr=0`. Watch for any ringing (dark or bright rims) round bright cloud edges
   against the sky, and that a gathered cloud overhead still shows no speckle (the static of build 916).
4. **Costs**: the governor's Costs run on the phone, the clouds' history stage and the land, against the build before.
