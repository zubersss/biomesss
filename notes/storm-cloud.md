# The storm's thundercloud (build 937)

The owner, on build 933, with a picture of a storm over the desert: "The clouds still look bad and blotchy and the top
of them are weak not enough high storm cloud colunimbus".

## What it was

A storm's cloud was the gathered mark alone (`Engine._cloudEdits`: a stamp `min(3000, 600 + radius)` m round the
storm, gathering a quarter of the storm's strength a second). The body lifts gathered cloud a flat 620 m over a
220 m deck (`top` in `CLOUD_BODY`), so a storm stood as a grey disc up to 6 km wide and under a kilometre thick: a
lens seen from below, no tower, no top.

A first try (build 934) put a tower into the cloud volume itself. The volume is 1.6 km tall, its cells 48 m, so the
tower was short, its top cut flat by the volume's lid, and its bulges came out as blotches of the cell size.

## What it is now

Each storm of the Storm power (not the whole map's, nor the Water's rain) stands a cumulonimbus over its middle, drawn
on its own, not in the volume: a shape worked out from a few numbers (`CB`, `cbInside`, `cbCloud`, `cbWater` in
`src/gpu/wgsl/cloudbody.js`), so it can be as tall as a real one and as sharp at any distance.

- a **tower** from the clouds' base up to 1.8 km (a small storm, or one let go early) or 5.2 km (the biggest), as
  wide as 200 m + half the storm's radius (300 to 900 m) and never under 0.27 of its height, narrowing a little as it
  rises and leaning downwind;
- its **top** domed over the middle (the overshooting top), and from 0.74 of its height up an **anvil**: a flat sheet
  that streams downwind 4.2 times the tower's radius (1.3 upwind), fanning out as it goes and thinning toward its
  far end, its underside rising a little toward that end;
- **bulges** over its skin: two sizes of noise (1.5 and 0.55 of the tower's radius), rising with the air, softer
  in the anvil, so the tower boils like cauliflower;
- **heavy** low down (water 1.38: dark slate) and fair at the top and in the anvil, lit from the sun across the tower
  (a chord through it toward the sun) and from above, with a soft shade of its own bulges;
- it **grows** from 0.3 of its height to all of it over the storm's first 30 s, and sinks back at its end;
- round it the gathered mark's lift is lowered by 0.7 (a dark deck), so the tower stands out of the deck.

How it is drawn (`src/gpu/wgsl/clouds.js`): each ray finds where it may first meet each tower (`cbTrace`, sphere
tracing the shape), then the tower is marched (`cbMarch`: 16 steps from its skin, a few dozen metres each, growing to
0.08 of its radius) at the moment the volume's own march reaches that distance (`cbFlush`), so near clouds stand in
front of it and far ones behind. Its shadow goes into the far shadow (`volShadow`). The engine works out each tower
once a frame (`_cloudBody`: `CloudP.cb`, three slots: the storm's middle, its radius, how tall the tower stands now).

Build 937 smoothed it: the shade of its own bulges was halved and taken over a shorter reach, the fine noise halved,
the heavy-water darkening on the sun-side lessened, and the steps through it kept short (they grew to a quarter of its
radius and skipped through the thin anvil, which showed as a see-through grey sheet).

## Tests

- `tools/tests/storm-cb.js`: a storm put in the list, grown full, seen from the ground (`d`, `r`, `age`, `up`, `side`).
  Seen 3.5 km off (`d=3500&up=-0.25`) and 9 km off (`d=9000&up=-0.12`) in the desert.
