# Storm (round 5): the Lightning power becomes the Storm power

Branch `ccr-b27f577a-uc4k9k-storm`. Carried on from the stopped session's recovered patch
(tools/workflows/salvage/storm/, applied on e0f4655, merged with build 479). Its decisions stand unless named
below under "Changed from the recovered work".

## Interface for the clouds

Fixed 2026-12-04 (this is what clouds-new reads; changes after this date will be announced to the coordinator).
The storms are data only: nothing here depends on the present cloud shaders.

### The storm list: `world.sky.storms` (game side) and `engine.skyFx.storms` (sky side)

- `world.sky.storms` is `powers.storms` (the same `Float32Array`, set once in src/main.js), rewritten in full every
  frame by `Powers._stormsStep` (src/game/powers.js). `engine.skyFx.storms` is a copy made each drawn frame in
  `Engine._skyPowers` with x, z moved to **world metres** (x + worldPos[0], z + worldPos[1]); everything else equal.
  Read `skyFx.storms` from the cloud code (world metres, so a storm stays put through window moves).
- **4 slots x 12 floats** (`STORM_SLOTS = 4`, `STORM_FLOATS = 12`: src/game/powers.js, src/gpu/wgsl/sim.js, and
  re-exported by src/gpu/engine.js as `STORMS`, `STORM_FLOATS`; tools/tests/storm.test.mjs checks they agree).
  - Slots 0..2: the storms the Storm power made (at most `STORM.most = 3`), oldest first.
  - Slot 3: kept for the Water power's wide rain (a rain without bolts or gusts, kind 1; filled by the
    wide-water-ice package, which this session also carries out next). Empty (all 0) until then.
  - **A slot whose strength [3] is 0 is empty**; its other numbers are 0 too. Slots are not compacted in a fixed
    order across frames: a storm keeps its slot only as long as no older one ends. Do not key per-storm state on the
    slot number; match by place if a cloud needs to remember a storm (a storm moves at most ~3 m/s).

| index | name | meaning |
|---|---|---|
| 0 | x | middle, window metres (skyFx: world metres). The whole map's storm: the map's middle |
| 1 | z | as x |
| 2 | radius | metres, the power's area: full over the inner half, nothing at the rim. 4 m .. 1500 m; the whole map's: **1e5** |
| 3 | strength | now, 0..1 (0: empty slot). Held: grows from 0.2 to 1 over 5 s. Let go: stays at what it was let go with until the last 40 % of its life, then falls to 0 |
| 4 | grown | 0..1, what it was built to: held, = strength; let go, the strength it was let go with (does not fall as it weakens) |
| 5 | age | seconds since it was made (runs at the pace of time where it stands) |
| 6 | life left | share 0..1 of its life still to come (1 while held) |
| 7 | life left s | seconds still to come; while held, the life it would get if let go now (45 s .. 120 s by strength). Powers that feed or wear it move this |
| 8 | held | 1 while the thumb holds it (it follows the aim and grows), else 0 |
| 9 | whole | 1 if it is the whole map's storm (one at most), else 0 |
| 10 | rain | 0..1, the rain it calls down: `strength x (0.35 + 0.65 x clamp((radius - 4) / 296))` (a 4 m storm 0.35 of a 300 m one's; `stormRain` in powers.js). This is exactly what the simulation is given |
| 11 | kind | 0 a storm (bolts, gusts); 1 rain only (slot 3: the Water's rain) |

Suggested reading for a cloud: cover/darkness over the storm's disc ~ `grown` while `strength` fades it out at its
end; rain shafts ~ `rain`; build-up visible while `held`; the whole map's (`whole`) is a sky-wide overcast round the
eye. A storm drifts with the weather's wind (`world.wind`, 0.3 of its speed for storms 60 m wide or more, 0.045 for
the smallest) plus winds the powers drive over it; the whole map's does not move.

### The tower the present clouds draw: `engine.skyFx.storm` (frame uniforms 400..403)

One tower for the present cloud shaders only: x, z (world m), radius of its cloud (1000 + 1.6 x storm radius; the
whole map's 1e5; the sky's own rain call 2600), how far grown 0..1 (grows 0.12/s, falls 1/40 s; target strength x
(0.5 + 0.5 smoothstep(4, 300, radius)), a 50 m storm 0.53 of a wide one). Chosen: the whole map's storm, else the one
held, else the strongest-and-nearest (strength / (1 + distance beyond its radius / 1500)); changing storm far away it
sinks (0.5/s) and rises at the new place. The new clouds may ignore it and read the list instead.

### The cloud marks (`engine._cloudEdits`, see notes/cloud-marks.md)

Every non-empty slot with strength > 0.05 stamps **gathered** cloud each frame: rate 0.08 x strength per second at
its middle, radius min(3000, 600 + radius) m; the whole map's: 3000 m round the eye. The sky's old single rain call
(world.sky.rainCall, if anything still sets it) stamps the same at its own spot. A storm's gusts are wind brushes with
mode `GUST = 0.25`: they do **not** push the clouds (keep that rule: the gusts blow for minutes under the storm).

### The rain itself

Not from the cloud shaders: the simulation's uniform `storms : array<vec4f, 4>` (src/gpu/wgsl/sim.js, at
`SIM_STORMS`, the end of the Sim struct) holds per slot x, z, rain radius (max(radius, 1.5 air columns = 96 m on
the usual map)), rain [10]. `rainCalled(q)` loads the air over the spot with cloud (350..1500 m up) and lowers the
rain-out threshold in the CLOUDS stage; the SKY2D pass sums what rains out into the sky map K.x (m of water/s), which
the ground, streaks and sound already follow. The clouds can read K (rain, light, cloud, smoke per 64 m column) if
they want the rain the simulation actually makes.

### Reset

The menu's Reset: `powers.reset()` empties the list; `engine.resetSky()` clears skyFx.storm and skyFx.storms and the
marks map.

## Changed from the recovered work

- The storm list grew from 3 x 8 to 4 x 12 floats (grown, life left in seconds, rain, kind added; slot 3 for the
  Water's rain), so the clouds read the rain the simulation gets instead of re-deriving it, and so the Water's wide
  rain can go the same one way (one way for the sky to rain). The rain formula moved from sim.js to powers.js
  (`stormRain`). The Sim uniform `storms` has 4 entries (SIM_FLOATS + 16).

## Progress

- Recovered work applied and merged with build 479; unit tests pass (powers, storm, flight, governor, lod,
  cloud-forms).
- First pictures (prairie, software GPU, 1204 x 540, held 5.2 s at full then 30 steps by itself):
  - 50 m, aim 60 m ahead: rain streaks round the eye, the old tower's grey over the left of the sky, 4 bolts in
    6 s, petals and seeds blown off by the gusts (16 m/s). Sky-map rain 0.2 mm/s held, 0.4 mm/s by itself, over 3-4
    columns (64 m each). The ground under it stayed fully sunlit (sky-map light 1.0 at the storm's middle): its cloud
    is a few columns wide and its shadow falls along the sun, off to the side. Fixed: SKY2D now dims the light by up
    to a half where rain is called down (one figure in its store line, no new work).
  - Whole map: dark grey sky, rain everywhere (7744 of 9216 sky columns: the whole air box over the map), light 0,
    the ground wet everywhere after 36 steps, bolts at 20..250 m round the player. Rain 1.5 mm/s held, 2.0 mm/s six
    seconds on and still rising: checking where it settles (a two-minute storm at several mm/s would flood the map).
- The benchmark: a storm cast in a segment would live on into the next (and its flight); `Powers.endStorms()` is
  called by the benchmark's teleport to its next place, so the run's segments stay as they were.
- Whole-map rain, measured (software GPU, prairie, held 5.2 s then let go, the sky map read every 30 steps): before
  the change below it was still rising after 10 s (0.26, 0.72, 1.29, 1.70, 2.06, 2.30, 2.51, 2.66 mm/s from 3 s on;
  98,500 m3 on the window in 10 s). Why: the CLOUDS stage loads the air with `call x 0.5` a second and rains out a
  quarter of the excess a second, so the excess (which SKY2D reports as rain) settles at twice the call per layer:
  about 4.5 x call mm/s over the 14 layers, i.e. a two-minute whole-map storm would put half a metre of water on the
  map. Changed (one figure in the CLOUDS stage): rain called down rains out faster, `0.25 + 1.5 x call` a second
  instead of 0.25, so the excess settles at `0.5 call / (0.25 + 1.5 call)` per layer: about 0.65 mm/s under a full
  wide storm, 0.5 mm/s under a 50 m one (a few columns), with the onset as fast as before.
