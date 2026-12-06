# Flowers from the air, and denser grass (build 904)

The owner, 2026-12-06 19:15, on build 899 (with a picture of a sunflower field from about 20 m up, one of a
dandelion field from 7 m, one of the prairie's grass from the ground): "the flowers look horrible flying above them
they dont render till im close to them they should render and look good at least 200 meters to 300 meters above them
and the grass should be denser as well".

## What was wrong (seen in the owner's pictures and again with `tools/tests/flowers-air.js`)

- The giants (dandelion, daisy, sunflower) were drawn one by one only up to 8 to 22 m over the ground. Above that the
  ground painted them, flat: a sunflower field was brown blots (its dark middle 0.6 of the head, painted always as a
  face) nearby and, further off, a yellow wash cut by large green blots (a coarse noise octave as strong as the
  grain); a dandelion field was a pale grey stain like frost.
- Round the eye, while the giants were still drawn, the sunflowers' heads face the sun, tipped 60 degrees: looked at
  against the sun one sees their green backs ringed with petal tips. The paint round them showed faces. A ring of
  green backs inside a field of brown blots.
- The grass: beyond the near clumps (the near square) the rings' tufts, 6 and 4 blades a cell of 1.2 m and 3.84 m,
  stood apart over a pale floor lit as open ground.

## What changed

- `flowers.js`: the giants have their own height band, `GIANT_UP` 25 to 45 m (their square shrinks away through
  it, keeping the governor's share); the small flowers and the grass keep 8 to 22 m. The sunflower's dark middle is
  0.46 of its head (was 0.62), its rays from 0.42 to 0.74 (were 0.56, 0.80): a real one's middle is a little under
  half its width.
- `painted.js` (the far flowers): a giant's head is read where the line of sight passes at its height (2.2 to 4.2 m:
  `GIANT_TALL`), capped at five times that across the ground, fading once a pixel is as wide as the plant is tall: the
  heads slide over the land as the eye moves, and a field seen aslant rises over the ground behind it (the same way
  the far tree crowns stand up). Each painted head is lit: a dandelion's ball by the sun on its sphere, a flat head a
  little darker toward its rim. Between the heads, where a giant field stands, its leaves in the heads' shade (not
  the open grass). A sunflower shows its face or its green back by where the eye is against the sun (the same tilt
  as the drawn ones), in the dabs, the strokes and the wash. The strokes' coarse octave is 0.12 of the noise (was
  0.3), and soft (the heads' share plus a grain, not a hard cut of the noise, which drew worms of green across a
  field from 40 m); a giant's dabs are drawn with rims as soft as a pixel is wide out to where a pixel spans nearly
  two cells (0.8 to 2.3 m a pixel; the small flowers' as before). Looked down on, a giant field shows 0.72 heads
  (0.9 aslant; was 0.42 and 0.88) and covers 0.85 of the ground (0.92 aslant; was 0.6 and 0.85): from 250 m a
  sunflower field was a faint stain.
- The grass: the rings' tufts 9 and 6 blades at full detail (were 6 and 4; 9, 6, 4 and 8, 6, 4 by detail), so a ring
  cell is half again as covered; out to some 180 m from the eye the ground between them takes the grass's shade, a
  little greener (`painted.js`, after the near clumps' own shade).

## Cost

- The giants drawn from 22 to 45 m up: the same square and tiles as on the ground (all at the plainest detail from
  that far), only while the eye is over a field of them.
- The rings: about 50 000 more triangles at full detail (ring 0: 9216 cells x 9 blades; ring 1: 10816 x 6), frustum
  culled by tiles as before.
- The paint: a few more operations a pixel, only on giant fields.

## Tests

`node tools/phys.cjs tools/tests/flowers-air.js --url "?place=prairie&nogov&nofolk&kinds=3,1&heights=6,25,40,80,250"`
(`?noclouds` for the fields alone): the biggest field of each kind, from each height, looking down at it.
