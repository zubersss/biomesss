# Dense clouds (2026-12-03, owner: "adding dense clouds ... how much better things look from a distance")

Files: `src/gpu/wgsl/clouds.js` (all of it), `src/gpu/cloudnoise.js` (one line: the weather map may be copied
out, for the map test), `src/gpu/engine.js` (the cloud passes and `_skyUniforms`). Nothing in `common.js` changed:
`cloudsBetween`, `cloudsOver`, `cloudShadow` and `cloudSky` read the clouds' picture as before (its scale comes in
`F.sky[0]`, which now describes the half-size history). Tests: `tools/tests/views-sky.js` (new),
`tools/tests/cloud-map.js` (new).

## What changed, and why

- **Weather that varies across the world** (`weatherAt` in `clouds.js`). The weather map's slow channel lays
  weather systems some kilometres across over the 21.5 km: fair (clear land), broken heaps, and overcast **decks**
  (stratocumulus a few hundred metres thick, with lumpy tops and holes) where it is cloudiest and the air is not
  building; **towers** (up to 2.6 km) where the kind channel is high. Heaped clouds stay apart however cloudy it
  is (their cover is capped; decks take over above it). It all drifts with the wind (a system passes in some
  minutes). Measured from the map test, share of the world: prairie 35 % clear, 34 % heaps, 21 % decks,
  10 % towers; desert 79 % clear, 20 % heaps; snow 20 % clear, 35 % heaps, 45 % decks.
- **Lower, so a flyer can reach them.** The flyer's ceiling is 1400 m over the sea in the prairie and the desert;
  the clouds' base was 1190 and 1800 m. It is now the land's mean height + 300 + 0.45 x the place's base
  (prairie about 860 m, desert 1140, snow 1110 over its window's mean), and fair heaps are a few hundred metres
  deep (taller where the air builds), so from the ceiling one flies over decks and fair heaps, beside towers.
- **Shapes**: a flat base (the cloud starts within a few metres of it); higher up it takes more of the billows to
  make cloud, so a heap narrows into a dome and a tower into turrets; denser through (x1.6 to 2.2, and the
  extinction x1.5), so heaps are opaque with crisp edges; the fine noise erodes mostly at its largest cells
  (cauliflower, not fur).
- **Light**: three steps toward the sun at the top two quality levels (was: the top one only); the later scattering
  orders kept weaker so that the sides of the billows away from the sun stay shaded (they were clipped white);
  a diffuse term for what passes through a whole thick cloud and a greyer light from below, so that the base of a
  deck is a dark grey (not blue-black) and the inside of a cloud is a pale grey mist; thinned within 90 m of the
  eye, so the figure still shows inside a cloud.
- **High layers** (`highLayers`): altocumulus flocks 3.2 km over the base and cirrus streaks along the wind at
  6.8 km, each a single sheet read once per ray (two texture reads each), thicker in cloudier systems, faded edge-on.
- **Shadows**: twice as dark (the extinction used for the shadow map x2, on top of the denser clouds); soft-edged
  from the 90 m texels; they move with the drift and read clearly from the air.
- **Sharper picture for the same march**: the history is now at half the main picture's size (was a quarter).
  The march stays at a quarter (same cost); each frame it takes one of the four half-size pixels under each of its
  own, in turn (`SUB_ORDER` in `engine.js`). The resolve gives that pixel the new march (weight 0.28) and lets the
  other three keep their reprojected history, drawn slowly (0.03) toward the march read smoothly between its
  pixels; with no history they take that smooth read. The history is clamped to the range of the four march
  samples nearest it (widened by a third), which changes smoothly from pixel to pixel (a range per march pixel
  showed the march's squares as a mosaic).
- **March grain**: the jitter along each ray is taken on the march's own pixels, shifted for each of the four
  half-size pixels (taken on the half-size pixels, two apart, the noise was a smooth ramp and drew bands round the
  eye on near clouds); rays of 1.2 to 6 km are stepped finer near the eye (curve 1.45; was even steps).

## Cost (phone estimates; the software GPU here measures nothing)

- March (quarter size, unchanged step counts 30/22/15): about the same. Per step a few more arithmetic ops
  (`weatherAt`); one more light step at quality 1; per ray, looking up, 4 texture reads for the high layers. The
  denser clouds end more rays early (the march stops when 99 % is hidden), which pays some of it back.
- Resolve: now at half size, 4x the pixels of before (about 0.5 MP at a 2 MP picture): per pixel 5 loads of the
  march (the four nearest, which also give the smooth read and the clamp; was 9 round each pixel), 1 for the smooth
  depth, 2 of the history. Estimate +0.1 to 0.15 ms.
- Shadow map: unchanged (256 x 256, 8 steps).
- Ground pixels: nothing added (they read the same shadow map and picture as before).
- Total: about +0.15 to 0.25 ms per frame. The governor's clouds knob still steps the march down.

## Tests that show it

- `node tools/phys.cjs tools/tests/views-sky.js --url "?place=prairie&nogov&views=ground,groundup,a300" --out
  shots/sky.png --w 1000 --h 450` (views: ground, groundup, sun, a60, a300, a1000, down1000, base, inside, top,
  above; `top=` sets the ceiling for top/above, 1395 by default; snow needs about `top=1900` to be over its decks).
- `node tools/phys.cjs tools/tests/cloud-map.js --url "?place=prairie&nogov" --out shots/map.png --w 700 --h 700`:
  the whole world's clouds from above (heaps grey by top height, decks blue-grey, towers warm), and the shares.
  Its rules copy `weatherAt` and the heights in `cloudAt`: keep the two alike.
- `views-clouds.js` (storm, fire, hole, whirl, lift) for the powers: unchanged behaviour.

## Left to do

- A storm's rain shafts and lightning show some sparkle while the history settles (the half-size pixels are
  refreshed every fourth frame).
- The place's cloud settings (`CLOUDS` in `main.js`) were left alone; the base is reinterpreted in
  `engine.js` (`_skyUniforms`). If the owner wants heaps higher in the desert again, that is the line.
- Cloud edges close to the eye (a few hundred metres) are soft, and show a fine dither for the first second after
  the view changes (each half-size pixel gets a new march every fourth frame); far clouds settle at once.
- `views-clouds.js fire` showed no fire catching at its spot in this build; the same view on the original build did
  not finish within 900 s here, so it was not compared (the smoke's drawing was not changed).
- Prairie start: the player stands at the edge of a broken-cloud system beside a big deck to the west, under a
  heaped cloud; looking west from the start is the deck's dark underside.
