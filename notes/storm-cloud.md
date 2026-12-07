# The storm's thundercloud (build 934)

The owner, on build 933, with a picture of a storm over the desert: "The clouds still look bad and blotchy and the top
of them are weak not enough high storm cloud colunimbus".

## What it was

A storm's cloud was the gathered mark alone (`Engine._cloudEdits`: a stamp `min(3000, 600 + radius)` m round the
storm, gathering a quarter of the storm's strength a second). The body lifts gathered cloud a flat 620 m over a
220 m deck (`top` in `CLOUD_BODY`), so a storm stood as a grey disc up to 6 km wide and under a kilometre thick: a
lens seen from below, no tower, no top.

## What it is now

Each storm of the Storm power (not the whole map's, nor the Water's rain) stands a cumulonimbus over its middle
(`CB`, `cbInside`, `cbCloud`, `cbWater` in `src/gpu/wgsl/cloudbody.js`):

- a **tower** 200 m + half the storm's radius wide (300 to 900 m), as tall as the cloud volume holds over the clouds'
  base (about 1.2 km; a small storm's, or one let go early, lower), narrowing a little as it rises and leaning
  downwind;
- its **top** domed over the middle (the overshooting top), and from 0.62 of its height up an **anvil** that flares
  out to 2.6 times the tower's width, its underside rising toward its rim, leaning downwind 0.9 of the tower's radius;
- **bulges** some 170 m across over its skin (the body's lumps, worked out only near the skin), travelling with the
  drift, so the tower seethes;
- **heavy** low down (water 1.38: dark slate, its base near black) and fair at the top and in the anvil (lit white by
  the sun, grey on the side away from it: the body's own light);
- it **grows** from 0.3 of its height to all of it over the storm's first 30 s (its cells build within seconds, so
  the tower is seen to rise), and sinks back as the storm weakens at its end;
- round it the gathered mark's lift is lowered by 0.7 (a dark deck about 400 m thick), so the tower stands out of
  the deck rather than inside a lens.

The engine works out each tower once a frame (`_cloudBody`: `CloudP.cb`, three slots: the storm's middle in window
metres, its radius, how tall the tower stands now). The march's far sky draws the same towers (`farCb` in
`src/gpu/wgsl/clouds.js`, from `RU.cb`), lit from their height and a chord toward the sun, so a storm kilometres off
still shows its tower and anvil, and the volume's rim shows no seam. The far shadow takes them too.

## Tests

- `tools/tests/storm-cb.js`: a storm put in the list, grown full, seen from the ground (`d`, `r`, `age`, `up`, `side`).
