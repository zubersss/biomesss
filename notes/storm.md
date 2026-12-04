# Storm (round 5): the Lightning power becomes the Storm power

Branch `ccr-b27f577a-uc4k9k-storm`. Carried on from the stopped session's recovered patch
(tools/workflows/salvage/storm/, applied on e0f4655, merged with build 479). Its decisions stand unless named
below under "Changed from the recovered work".

## What the Storm power does now (for the owner)

- The fifth button is now **Storm** (a cloud with a bolt). Its size slider runs from 4 m to 1500 m, then the whole map.
- **Held still**: a storm builds where you aim, as large as the slider says. The longer you hold it, the stronger it
  gets (full after five seconds; the ring around the pad shows how strong). Cloud gathers and darkens above it, rain
  falls under it, the ground under it gets darker and wet, bolts strike in it, and gusts blow (strong enough to tear
  petals and seeds off the flowers).
- **Let go**: the storm stays and lives on by itself. A storm built to full lives about two minutes, and one let go at
  once lives 45 seconds. It weakens over the last part of its life and drifts slowly with the wind. It keeps raining,
  striking and gusting, so you can make one, walk away, and make another. Up to three stand at once; a fourth replaces
  the one nearest its end. Hold the power again where a storm stands and you take hold of that storm and build it up.
  Other powers reach it: a wind carries it, while a gale, strong heat, a crush, a slam, a wide freeze and the black
  hole wear it down. A lift, a gather, a great whirl and wide rain feed it. Slowed time makes it last longer, and
  rewound time ends it in seconds. The menu's Reset clears them all.
- **Whole map**: one storm over everything: a dark sky, rain everywhere (snow in the snow place), the light low,
  bolts all round you, and gusts over the whole map.
- **Slid**: chain lightning, as before (bolts one after another from the aim the way you slide, up to 200 m).
- **Tapped**: one bolt at the aim, as before.
- Sizes: at 50 m it is a local shower about 100-200 m across with a few bolts. At about 300 m it is a real storm over
  the area you stand in. At 1500 m it covers a large part of the map, and the whole map covers everything. Rain is
  about 0.5 mm a second at every size from about 300 m up (heavy rain: puddles in hollows over its life, not a flood).
  Thunder fades with distance up to 3 km.

Tapped: one bolt at the aim (checked: 1 strike, 60 m ahead). Slid: 23 strikes in 3 s along the slide, no storm left.

Pictures (small, notes/storm/): p50-free (50 m, let go), p300-free (300 m), pwhole-free (whole map, prairie),
swhole-free (whole map, snow: a snowstorm), d300-held (desert, 300 m), pslid-slid (chain lightning).

## What the owner's Quick check should show

In the stage "lightning, mist, bloom, time and space at the pond" the first cast is now a 30 m storm held 5 s. It
rains over the pond and goes on striking for the rest of that stage. The benchmark ends it as it moves on, so the
flight that follows is as before. Nothing else in the run changes.

## Risks for the phone

- The CLOUDS stage (per voxel) and SKY2D (per column) each gained four flat `areaOf` (no loop, no branch). Software
  timings showed no rise, but a phone compiler can differ, so watch "sim: clouds" in the next Costs run.
- A storm lives up to two minutes, and so do its costs: the marked cloud forms (+9 % march, +23 % history pass),
  one marks painting every other frame, its gust wind (the whole map's over all of the window), and wet ground under
  its rain (the whole map's wakes every water tile, as a whole-map Water rain does). No new governor knob: the
  simulation and particle knobs already shed these.
- Up to three gust pulses are held for minutes (see Review).

## Not finished

- Pictures of every form at every size in all three places: taken were 50 m, 300 m and whole map in the prairie,
  300 m in the desert, whole map in the snow, chain lightning and a bolt in the prairie. Not taken: 1500 m, and the
  desert and snow at the other sizes.
- With the present clouds, a storm of a few hundred metres still shows a mostly blue sky beside its grey tower (the
  desert most of all). A sky-wide dark comes only with the whole-map storm. The new clouds (clouds-new) can read
  the storm list and do better.
- A no-compile run with storms cast during it (the storm adds no pipeline: only uniforms and figures). no-compile.js
  as it is (heat and lift marks, every knob level) passes on this branch: 0 creations at every level.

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
whole map's: 2600 m round the eye at 0.6 grown at most, so the present clouds' base is not lowered over the whole sky; the sky's own rain call 2600), how far grown 0..1 (grows 0.12/s, falls 1/40 s; target strength x
(0.5 + 0.5 smoothstep(4, 300, radius)), a 50 m storm 0.53 of a wide one). Chosen: the whole map's storm, else the one
held, else the strongest-and-nearest (strength / (1 + distance beyond its radius / 1500)); changing storm far away it
sinks (0.5/s) and rises at the new place. The new clouds may ignore it and read the list instead.

### The cloud marks (`engine._cloudEdits`, see notes/cloud-marks.md)

Every non-empty slot with strength > 0.05 stamps **gathered** cloud each frame: rate 0.25 x strength per second at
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
- Whole-map rain after the change (same run): 0.19, 0.37, 0.48, 0.49, 0.52, 0.53, 0.55, 0.56 mm/s from 3 s on (settled),
  light 0.08 under it; 13,700 m3 on the window in 10 s (was 98,500). A 55 m storm: 0.09 .. 0.30 mm/s over 4 columns
  from 5 s on, light 0.79. Then the air is loaded twice as fast and rains out at 0.25 + 3 call (rain under a small
  storm sooner), and the dimming is `1 - 0.5 min(2 call, 1)` (a small storm's ground at half light too).
- 300 m held 4 s and 40 steps by itself: 0.46 .. 0.50 mm/s over 48-54 columns, light 0.5, 2-3 bolts, gusts 8-15 m/s
  over 450 m, the ground under it wet (0.51). Picture: streaks everywhere round the eye, the old tower's grey to the
  left, the rest of the sky still blue: the present clouds draw one tower and the marks gather slowly. The marks'
  gather rate per storm went from 0.08 to 0.25 x strength a second (full in about 4 s held).
- Rehearsals on this branch: `bench-dry check` prairie, desert, snow: errors none (prairie's forms include Storm);
  `bench-dry costs`: costs check ok (legs 2, parts 12/12, sweep yes).

## Costs

Counted (true on any device):
| | before (dev, build 479) | the storm |
|---|---|---|
| CLOUDS stage, per voxel (96 x 96 x 24, a quarter a frame) | `rainCalled`: 1 falloff | 1 falloff + 4 areaOf (distance, divide, smoothstep each), flat, no loop or branch |
| SKY2D, per column (96 x 96, every 4th frame) | 1 falloff | the same as CLOUDS + one multiply for the dimming |
| Sim uniforms | SIM_FLOATS | + 16 floats (the four rain slots) |
| CPU per frame | the old thunderstorm | 3 storms at most: a loop over the 8 brushes each (wear and feed), a bolt now and then, the storm list (48 floats) rewritten; no allocation in the loop (the list and the storms' objects are made once per storm) |
| brushes | the held one | one pulse slot per storm let go for its gusts (3 at most), a driven wind to the simulation (counts in its four winds) |
| cloud marks | none from the lightning | one gather stamp per storm (of 12 a frame): the map is painted every other frame while a storm lives, a box of (600 + r) m round it (whole map: 3 km round the eye, ~94 x 94 texels); the marked cloud forms are used while the map holds anything (+9 % march, +23 % history pass in software, see notes/cloud-marks.md) |
| shadow map full march | every frame while a storm stood | only while a storm's strength, place or size changes (held and growing; its last weakening) |
| bolts | 1 per 0.5-2.4 s held | the same held; 1 per 1-3 s per storm let go (3 storms: about 1-3 a second) |

Timed (software GPU, prairie, 20 drawn frames, GPU timestamps; the software GPU's numbers wander by +-40 % between
runs in this container with another browser at work, so only gross changes show): with no storm, the CLOUDS stage
15.5 ms on this branch and 25.2 ms on the development build, SKY2D 1.29 and 1.73 ms: no rise to see from the four
areaOf. With a 50 m storm let go: CLOUDS 36.0 ms (dev with its old storm just ended: 32.5), cloud history 75 ms (46:
the marked form and the shadow refreshing while the storm moves), the marks' painting 2.5 ms.

The whole-map storm costs what the whole-map wind and a whole-map rain cost: its gusts are a wind over all of the
window (the wind is already wide), and its rain wets every tile, so the water stages run everywhere while it rains
(the Water's whole-map rain does the same). Risk for the phone: a storm lives up to two minutes, so these costs last
as long; the governor's simulation and particle knobs shed them as for the wind and the rain (no new knob).

## Review of the diff (one adversarial reviewer, code only)

- Fixed: starting a slide (chain lightning) within half a second of pressing ended a living storm when three stood
  (the new storm evicted one, then was dropped as the start of a chain): the one it ends is now kept aside and comes
  back with its gusts (tested). The "start of a slide" test now counts real seconds held (`heldT`), not the storm's
  own clock, which crawls in slowed or stopped time. `shift()` no longer moves empty slots (an empty slot is all 0).
- Known, left: three storms let go hold three of the seven pulse slots for their gusts, so many bolts at once (each
  takes two pulses) cut each other's flashes and rings short sooner; their gusts count against the simulation's
  four driven winds and the sky's four pushes (a fifth wind let go is not felt). `timeAt()` returns a small object,
  now once per storm per frame too (as the pulses already do).

## The coordinator's review (code lens), fixed

- F1: a storm let go lights the sky by its bolts' distance from the player: full within 300 m, nothing from 2.5 km
  (`lit` in _strike); the storm held, the tap and the chain flash in full (tested).
- F2: the benchmark ends the storms and their sky (`engine.endStorms`: tower, list, shadow refresh; the marks stay)
  at its teleports and when the next power is cast (`bench.driver.onCast`), so the pond stage's mist and the flight
  read as before (tested).
- F3: a storm's gusts take the last free pulse slot (`_pulse(..., high)`), so winds let go keep their order and the
  sky's push on the clouds does not jump back (tested).
- F4: taking hold of a standing storm and sliding at once (chain lightning cast over it) leaves it as it was (tested).
- F5: called rain is stepped exactly in the CLOUDS stage (excess and load as e' = e(1 - f) + call/k f, f = 1 - exp(-k dt));
  measured over the whole map: 0.745 mm/s at normal time, 0.748 mm/s under time hurried x3 (before: about a quarter
  at x2, nothing from x3). With no call the stage is as before.
- F7: timeAt() hands back one reused object (no garbage per storm per frame).
- F8: cloud-marks-powers.js 'storm' casts a 50 m storm and no longer sets world.sky.rainCall.
- Behaviour lens F2: the whole-map storm's tower was 1e5 m wide and fully grown, so the present clouds lowered their
  base by 260 m over the whole map (a flyer 250 m up sat in grey cloud for two minutes). Now the whole map's tower is
  2600 m round the eye, at most 0.6 grown (as the old rain call's), following the eye; the sky-wide dark comes from
  the dimmed light, the rain and the marks (tested in storm.test.mjs).

## For later (after the new clouds): small storms' strength in the sky

The coordinator's taste note: at 50 m (and the Quick check's 30 m) the old clouds' tower now grows to about 0.53 of a
full one (`_skyPowers`: target `s x (0.5 + 0.5 smoothstep(4, 300, r))`, radius 1000 + 1.6 r = 1080 m), where the old
thunderstorm reached 1.0 over 2600 m (its rain call, about 0.69 strength, built the 2600 m tower to full). For a
small storm to look as strong as before it would need: target `s` (drop the size factor, or floor it at 0.9 from
about 20 m up) and a radius of at least 2000 m, so that the cover and the base dip reach the old ones; its rain call
`0.35 + 0.65 smoothstep` could rise to about 0.7 for 30-50 m so the sky map darkens as before (the light dimming is
already at its full half from a call of 0.5). Not built: the new clouds will read the storm list (strength, grown,
rain) and decide their own body; this is the knob if small storms read as weak there.

## Snow under a whole-map storm (storm-snow, after build 547)

The look finding: in the snow place a whole-map storm drives the snowfall to the particle cap round the eye, and
the far flakes, each drawn at its pixel or two minimum, covered the upper half of the picture as screen static.
Fixed in the particles' draw (src/gpu/wgsl/particles.js, kind 2 only): a flake fades from about 8 m out to a tenth of
its strength by 35 m, and past 200-320 m it is not drawn (degenerate, no fragments). Near flakes are as they were.
One smoothstep pair in the vertex stage, nothing in the fragment stage, no new pipeline.
- Picture, the same view from the snow start after a whole-map storm held 2 s (notes/storm/snow-whole-before-after.jpg,
  top before, bottom after): pixel-to-pixel luma difference in the upper half 7.87 before, 3.79 after (the review's
  measure, on its own view: 17.2 against 2.0 with no storm). The far snowfall reads as a soft veil with a few flakes,
  the near ones fall as before.
- Cost (software GPU, wall ms per drawn frame, particles on minus off, two rounds): before +2.06 / +2.97 s, after
  +1.40 / +1.11 s: the particle draw got cheaper (the far ones are no longer drawn).
- A 50 m snowstorm (aim 60 m ahead; notes/storm/snow-50m-before-after.jpg): luma difference in the upper half 9.84
  before, 5.20 after. Its particle cost read +1.30 / +1.33 s before and +1.76 / +1.94 s after: the software GPU's
  wall times wander by more than that between runs (the whole-map pair ran side by side and shows the saving); the
  change can only remove fragments (fade scales alpha; past 200 m the card is not drawn), never add any.
- Snow rehearsal `bench-dry check "&benchplace=snow"`: errors none. no-compile.js in the snow place: PASS, 0 creations.
