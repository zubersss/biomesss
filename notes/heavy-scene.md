# The heavy scene: a storm over the whole map and every power at once (build 932)

The owner, on build 929: "things start to slow down when the storm and a bunch of abilities are used through out the
whole map optimize the performance while also increasing the quality".

## What was looked at, and what it showed

Everything here was measured on this machine (no phone): node for the page's own code, the software GPU
(swiftshader) for the GPU's. The software GPU's times are not the phone's: its simulation stages are dear out of all
measure with its drawing passes, and its passes run on the same cores as the page, so a few ms either way is noise.

- **The page's own work** (`tools/tests/heavy-page.mjs`, node): the powers and the folk together stay under 0.25 ms a
  frame, calm or heavy.
- **The page in the browser** (`tools/prof-page.cjs` with `tools/tests/heavy-setup.js`, the browser's CPU profiler):
  a few ms more in the heavy scene, spread thin. The two that stood out were checked in node and are cheap:
  `CloudSeeds.band()` 0.036 ms, a step of the seeds 0.14 ms, `bandNear` 0.006 ms; the cover's read-back is decoded
  once every 16 steps. `CloudSeeds.all()` costs 7.3 ms (about 20 on the phone), but it runs only when the place or the
  weather jumps (the squalls change the weather by under 0.005 a frame; the test is against the last frame's).
- **The GPU, drawing passes only** (`tools/tests/heavy-cost.js` with `&once=1&passes=1`, 960 x 432, calm then every
  power cast): clouds 28.3 -> 35.0 ms, cloud history 20.4 -> 23.2, to screen 16.9 -> 20.7 (a fixed-cost pass: noise),
  cloud marks 0 -> 9.4 (painted every other frame while a power marks the clouds), flowers' air 6.7 -> 6.7. The
  picture pass read 0: the GPU timer read any pass over 1000 ms as 0, and the software GPU takes longer than that over
  it (`GpuTimer.maxMs`, raised by the test; the phone's passes are far under it).

What a storm does to the GPU, from the code:
- the clouds' band is the whole volume while a storm stands or rain is called (`engine._cloudBody`, `stormy`): the
  march takes its full number of steps on nearly every ray, where on a fair day the short stretches take fewer;
- rain over the whole map wets every tile: the water stages work every tile (they rest on dry ones, about 97 % in dry
  weather), and slowed time stops the water depth resting at all; a power that marks the ground stops the ground
  state resting;
- the particles: rain, splashes, smoke, steam, flames and petals, capped at 2.2 screens of soft puffs and 5 of
  small cards (`Sim` census: particleGate, smallGate);
- the cloud marks' painting, every other frame.

None of these could be weighed against the others here, so the phone measures them:

## The Costs run's third leg

Menu, Costs (now about five and a half minutes; the button reads "Costs (6 min)"): after the ground leg and the
300 m leg, back on the ground, a wide fire and a wide freeze (aimed apart), a bloom, the whole map's mist, slowed
time, wind and rain, and the storm over the whole map cast last (a cast of any other power ends the benchmark's
storms), then particles, clouds, sky, land, plants, trees, flowers and the resting tiles each off and on while it
rages (`HEAVY_PARTS`, about 70 s; the storm lives two minutes). The report's third block, "under a storm over the
whole map, every power cast", against the first, "on the ground", shows what the heavy scene adds and where.

The benchmark now has room for four legs (`LEGS`; a sweep's tags start at `SWEEP_TAG = LEGS * 128`).
`node tools/bench-dry.cjs costs` checks the three legs (12, 12 and 8 parts), the sweep, and at most 6 minutes.

## Next

With the phone's report: cut what the heavy leg shows is dear, without lowering what the eye sees.
