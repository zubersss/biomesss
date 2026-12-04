# cloud-light: cheaper sunlight in the cloud march (result: nothing shipped)

The package asked for a cheaper cloud march on the phone (2.34 ms of work at full clock, build 426) with no visible
change, from two of takram's ideas (ideas only, no code taken): (a) fewer light steps with distance, (b) long-range
sunlight from a Beer-shadow-map lookup in the spare g/b/a channels of the clouds' shadow map. **Neither qualifies:**
(b) changes the shading plainly, and (a) has too little to save. Nothing in the shader, the engine or the knobs
changed. What this branch adds is the A/B tool (`tools/tests/cloud-light-ab.js`), these notes and three small
pictures.

## How it was measured
- **Pictures:** `tools/tests/cloud-light-ab.js` draws still pictures (game held, simulation reset, 12 frames by
  hand per view) at 1204 x 540: `out` (ground, horizon), `up`, `sun`, `away`, `h300`, `h300sun` (flying at 300 m),
  `dusk`, `duskaway` (sun 4 degrees up). Two runs of the same build match to the pixel **if the views come in the same
  order** (the camera carries state from one view to the next), so every comparison used the full list of 8 views.
  Differences are the largest channel difference per pixel, 0..255, with the build label masked out.
- **Counts:** a throwaway instrumented copy of the shader counted the cloud field's texture reads per march ray
  (weather, shape and detail reads in cloudAt/cloudAtW) for the main samples, light step 1, and light steps 2-3
  (of these, the ones made for samples beyond 8 km). The counts go to the march's two layers, and the test reads
  them back with `&count=1`. That instrumentation script is not committed, because it would rot.

## Counts (build 431 = dev at 43c405f, prairie and desert, 30 steps, 3 light steps, per march ray, all rays in the picture)

| view | samples | cloudy samples | main reads | light step 1 reads | light steps 2-3 reads | of which beyond 8 km |
|---|---|---|---|---|---|---|
| prairie out | 15.8 | 0.43 | 10.4 | 0.41 | 1.63 | 0.38 |
| prairie up | 24.1 | 1.15 | 21.7 | 1.13 | 4.41 | 0.36 |
| prairie h300 | 18.0 | 0.25 | 12.3 | 0.24 | 0.88 | 0.43 |
| prairie away | 20.8 | 0.32 | 15.5 | 0.29 | 1.12 | 0.54 |
| desert out | 19.7 | 0.08 | 13.1 | 0.07 | 0.24 | 0.06 |
| desert up | 35.1 | 0.23 | 29.4 | 0.22 | 0.77 | 0.11 |
| desert h300 | 20.2 | 0.02 | 13.3 | 0.01 | 0.06 | 0.06 |

Most of the march's reads are the main samples' weather reads: every sample inside the slab reads the weather
before it knows whether there is cloud. A cloud is opaque within a few steps, so cloudy samples are few per ray.
- Light steps 2-3 make up 6-16 % of the reads in prairie (h300 6.5 %, out 13 %, up 16 %) and 2-5 % in desert.
  Removing **all** of them (that is (b), if its one fetch were free) would be worth about 0.15-0.35 ms on the phone by
  read share (2.34 ms x share).
- The part beyond 8 km, the only part (a) can touch, is about 3 % of the reads in prairie's horizon and flight
  views, 1.3 % looking up, and 0.5 % in desert. Removing every one of them is worth **at most about 0.07 ms**, which
  is under the 0.1 ms bar before any loss of look is counted.

## Pictures (prairie, 8 views; max / mean difference, share of pixels over 8)
- **(b) Beer shadow map, replacing light steps 2-3 everywhere.** The shadow pass took 16 samples and stored the front
  depth, mean density and total optical depth in g/b/a; the march made one fetch in place of steps 2-3.
  - Max difference 75-124, mean 3.1-14.4, and 11-43 % of pixels over 8: the cloud bodies come out lighter and flatter.
  - That was to be expected: the map's 90 m texels and its depth steps of up to 440 m cannot hold what the 126 m and
    500 m light samples see.
  - It also costs more in the shadow pass (16 samples where there were 8).
  - Picture: `notes/cloud-light/b-shadowmap-up.jpg` (top: today, middle: (b), bottom: difference x16).
- **(a1) only light step 1 beyond 12 km, blended from 8 km.**
  - Max 34-58, mean 0.16-0.72, and 0.7-3.2 % of pixels over 8, all in the horizon band: far clouds get brighter.
  - Picture: `notes/cloud-light/a-drop-far-out.jpg`.
- **(a2) the same, with step 1's density carried over steps 2-3's span.** Max 45-86, mean 0.36-2.1: worse.
- **(a3) light steps 1-2 beyond 12 km, with step 2's density carried over step 3's span.**
  - The best by far: max 27-62, mean 0.08-0.37, and 0.12-1.5 % of pixels over 8, at the horizon and the far tops
    in flight.
  - Side by side it is hard to see, but some far cloud tops change by 16 levels or more.
  - It saves only half of the 0.07 ms above (steps 3 beyond 12 km): about 0.03 ms.
  - Picture: `notes/cloud-light/a-extrapolate-far-h300.jpg`.

(In an earlier message to the owner's session I gave the largest difference of (a1) as "about 130": that was the
build label in the corner, before it was masked. The real figure is 34-58.)

## Decision
(b) does not pass "no visible change". (a) passes it at best in form (a3), and that form saves about 0.03 ms. All
of (a) together cannot reach 0.1 ms. The coordinator's bar was also stricter for any edit to the plain march: reads
removed outright, no new branches, private variables or functions, at least 0.1 ms, and no visible change. No
variant clears it, so the march is left exactly as the phone already runs it.

## If someone tries again
The light steps are not where the march spends its reads. The main samples' weather reads are (10-30 per ray,
against 1-5 for all the light steps). The place to look is skipping empty sky without reading the weather at every
step: for example a coarse "any cloud here" map read once per few steps, or larger steps while the weather says
clear. That is a different package, it changes the march's sampling, and it needs pictures as careful as these.

## For the coordinator
- No runtime file changed, so there is no conflict risk in clouds.js or engine.js. The merge of dev (3024031) into
  this branch took dev's clouds.js whole: my experiments were dropped there.
- `tools/tests/cloud-light-ab.js` is new. Its `&count=1` needs an instrumented shader (described above). Without it,
  it is a plain still-picture A/B for the clouds, including dusk.
- Nothing for the owner's Quick check: nothing changed.
- I did not re-run the rehearsals, because no runtime code changed. The unit tests were run after the merge (see the
  report).
