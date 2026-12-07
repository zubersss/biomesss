# The clouds' "static" (2026-12-07, builds 920 and 921)

The owner, on build 916: "The clouds still look static". Their picture: a gathered cloud overhead in the desert, its
underside speckled about one march pixel across.

## What it was

The clouds are marched at a quarter of the picture's size, a few steps a ray, each ray starting at its own point
along its first step. Each frame's march is settled into a history at half size (`CLOUD_RESOLVE` in
`src/gpu/wgsl/clouds.js`). A ray now and then comes out far brighter or darker than those round it: it started in a
gap, or deep in a fold. Averaged over sixteen frames that is nothing, but:

- **after a jump or a new view** the first frame was stored raw, four nearest samples, specks and all, and they faded
  only as 1/n over the frames after (a sixth of their strength left five frames on);
- **a gathered cloud**, which moves on its own, took each new march at 0.35 at least, so its history never settled;
- **a fast turn** took more of each new march too.

The A/B pictures: the fine skin lumps (`?cl_bump0=1&cl_bump1=1`) made no difference. The despeckle alone took out
some of it. Running the first frame through the same guards took out nearly all of the bright specks in
`views-desert.js` (wadi, shot six frames after the jump).

## What was changed

1. **Despeckle** (`?cl_spk=0` turns it off): each of the nine march samples round a pixel is held between the second
   least and the second greatest of them. A lone speck comes back in line; an edge, made of several samples on each
   side, is not touched.
2. **The first frame after a jump** goes through the despeckle and the blur too (until build 921 it took the four
   nearest samples as they were).
3. **A wider blur where the history counts for little** (`?cl_grain=0` turns it off): a tent two march pixels out each
   way, mixed in as the new march's share rises from 0.12 to 0.5.
4. **A gathered cloud** takes the new march at 0.2 at least (`?cl_dyn=`, 0.35 before).
5. **A fast turn** adds at most 0.4 to the new march's share.

`?cl_kmin=k` forces the new march's share up to k everywhere, to see the worst of the grain.

## Left

Cloud edges come out a little softer right after a jump; they sharpen again as the history fills. A body seen while
moving fast keeps a faint, larger mottling (`?cl_kmin=0.6`).
