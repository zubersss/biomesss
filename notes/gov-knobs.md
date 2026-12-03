# gov-knobs (round 2): a true clock reading, two new cheap governor steps, and the no-compile test

Findings: sim-2 and integration-2 (one fix), gpu-8 (clouds level 3), gpu-10 (the far knob's worldShape step).
Branch `ccr-b27f577a-uc4k9k-gov-knobs`.

## What changed, and why

### 1. The clock reading (governor.js, main.js calibration, bench.js)
The clock is `ref / lastRef`: the reference stage's time at full clock over its time now. Since sim-tiles the
reference stage is 'sim: light', 0.16-0.25 ms at full clock: two or three steps of a timer that may round its
timestamps, with 5-10 % jitter of its own. Three things read the clock low on such a short stage:
- **The ratchet.** `ref` followed the 16-reading mean down and never up, so it settled at the lowest 16-mean of the
  session: a few standard errors under the truth.
- **The calibration.** The median of the last 12 readings of the loading burst lands on a timer step (true 0.16 ms
  with 0.1 ms steps reads 0.2, 25 % off).
- **The hold.** The rule that holds readings while a power slows the stage (newest 4 more than 25 % above the 4
  before, the rest of the work not grown) fired on timer noise: 13-33 % of readings on a stepped timer, and each hold
  takes back the slow readings, which biases lastRef and the ratchet low.

Changes:
- `ref` now follows down only a long window: a second `Window(256)` of accepted readings (the 16-reading window stays
  for lastRef). Once it holds 64 readings, `ref` is lowered to its mean **plus two standard errors** when that is below
  `ref`. The plan said "to its mean"; in the test the plain 256-mean still read 4-5.5 % low on stepped timers (the
  lowest of many 256-means, with one reading's noise at 20-31 %). Plus two standard errors only lowers on a fall that
  noise alone would rarely show; at steady jitter that error is 0.6-2 %, so it costs nothing when the yardstick is
  right and still corrects a high calibration within about 8 s.
- A hold **starts** only when the 4-mean rose by more than 25 % **and by more than 0.08 ms** (`HOLD_FLOOR`). The
  plan said 0.06 ms; with 0.1 ms steps on 0.16 ms a 4-mean rises by 3 steps of 0.025 (0.075 ms) by chance, which
  held 7.7 % of readings at 0.06. An **ongoing** hold lasts while the rise is more than 12.5 % and more than 0.04 ms
  (hysteresis: half of each). (Review fix: the first version applied a 0.1 ms floor to the ongoing hold too, so one
  timer step of noise released a real power's hold, which then could not restart, since the slow readings filled the
  4 before: a 1.4x power on a stepped timer read a phantom clock-down and stepped quality up 4-5 times; the review's
  sequence, a 1.5x power at half clock on 0.1 ms steps, was never held. The old rule, 25 % for start and ongoing,
  also lost 1.4x holds on noise.) An ongoing hold is judged against `holdBase`: the larger of the 4 readings before it
  began and the 16-mean then (after the slow readings that began it are taken back), so that a hold begun on 4
  readings that were low by chance ends at once (on 0.1 ms steps at a warm clock such holds took 4-8 % of readings).
- Calibration (`Governor.calibrate`, called from main.js 233-234): the loading burst is 40 frames (was 28), and ref
  and the load unit are the mean of those of the last 24 readings that are at most max(1.5x their median, median +
  0.11 ms) + 1e-6 (the clock-up ramp's slow readings and slow strays left out; the stage cannot run faster than full
  clock, so nothing is cut below; at least one 0.1 ms step above the median is kept, and the float32 rounding of the
  readings is allowed for), plus half a standard error of those readings (ref only falls later, so a start that is low
  by chance would stay for the visit; one that is high is corrected by the long window, or errs on the safe side).
  With fewer than 24 readings (the software GPU's 5 frames) the plain mean of what there is. (Second review: the
  first version trimmed the highest and lowest 4, which on 0.1 ms steps dropped more of the lower step than its share
  and left the yardstick 9 % high (0.175 for a true 0.16). The long window could not take it down, as it lowers ref
  only when the phone runs near full clock, which a warm phone rarely does. The second reviewer then found that a
  plain `v <= 1.5 x median` dropped every 3-step reading on 65.5 us steps, because the readings are float32 and 3 steps
  read 7.5e-9 above 1.5 x 2 steps: 18 % low. Hence the margin and the extra 0.11 ms.)
  Over 200 loading bursts per row (governor.test, float32 readings, 6-frame ramp, 5 % jitter), calibration / true,
  mean (lowest), now against the first version's trim of 4 high and 4 low:

  | timer, stage | now | trim |
  |---|---|---|
  | 65.5 us, 0.13 ms | 1.013 (0.925) | 1.008 (0.977) |
  | 65.5 us, 0.16 ms | 1.024 (0.922) | 0.993 (0.845) |
  | 65.5 us, 0.23 ms | 1.014 (0.913) | 1.001 (0.855) |
  | 0.1 ms, 0.13 ms | 1.031 (0.855) | 0.919 (0.769) |
  | 0.1 ms, 0.16 ms | 1.033 (0.891) | 1.035 (0.820) |
  | 0.1 ms, 0.23 ms | 1.019 (0.897) | 0.957 (0.870) |
  | none | 1.005 (0.973-0.977) | 1.000 (0.966-0.971) |

  On 0.1 ms steps no estimator over 24 readings keeps every burst above 0.9: a reading there is 0.1 or 0.2, 30-35 %
  noise, and a mean of 24 swings about 7 %. The trim's worst is better in one row (65.5 us at 0.13 ms).
  Warm phone for 10 minutes (clock 0.6, never near full clock), 4 bursts each: 65.5 us steps read 0.977, 1.012, 1.012,
  1.046; 0.1 ms steps 1.129, 1.029, 0.949, 1.029.
- bench.js: the per-frame clock behind every "work at full clock" figure is `ref / governor.lastRef` (the hooks already
  pass the governor) instead of `ref / this frame's single reading`; `clockOf` uses a mean, not a median. A new report
  line after "full-clock reference" prints the raw reference readings' count, how many different values, and the
  smallest step between two of them (`smallestStep(readings)`, exported, pure): the phone's timer quantum if it has one
  (65.54 us, 100 us), or about 0.001 us if it has none. It is in every report, the Quick check included.

### 2. Clouds level 3: 10 steps (gpu-8)
`CLOUD_STEPS = [30, 22, 15, 10]` (engine.js:30); the clouds knob has 4 levels, loss [1.2, 3.5, 5]; `?clouds=` clamps to
0..3 (main.js:199). The march step layout in clouds.js is unchanged (see the pictures: no bands near the eye), so levels
0-2 draw exactly as before. Light steps stay 2 (`select(2, 3, N > 16)`). The box below the layer keeps its 7 steps.

### 3. The far knob's 4th level: worldShape off beyond the window (gpu-10, knob side)
Level 3 keeps level 2's reaches (landDetail 0.65, groveReach 0.35, farFolk 2) and sets `engine.farShape = 0`; levels
0-2 set `farShape = 1`. far-flight writes it to u[416] and reads it as `F.worldx[0].x`: until far-flight merges this
step changes nothing on the GPU (it is a free step the governor may take and learn saves nothing; see risks).
Look lost: FAR_GROUND [3, 6, 9], FAR_HIGH [0.8, 2, 3] (the far knob still ranks first above 150 m).
`plantReach` keeps [1, .72, .5, .36] and `farFolk` keeps 0..2.

### 4. KNOBS_VERSION = 2
Remembered levels under version 1 are ignored (the calibration changed the units of every remembered level, and the
two knobs have a new level).

### 5. tools/tests/no-compile.js (new)
After load it wraps `createRenderPipeline(Async)`, `createComputePipeline(Async)`, `createShaderModule` and
`createBindGroupLayout`, draws 8 frames, walks every level of every knob (governor.force, 4 frames each), then every
knob at its cheapest and every knob at its best together, and fails on any call (listed with the knob, level and
where it was made). A last, deliberate `createShaderModule` checks that the wrapper sees calls. About 116 frames:
some 20 minutes at 1204x540 in the software browser (give it `timeout 2400`).

## The knob table now

| knob | levels | what each level does | look lost per step |
|---|---|---|---|
| resolution | 7 | RES_STEPS 1 .. 0.5 | 1, 1.5, 2.5, 4, 6, 9 |
| particles | 3 | all, half, quarter | 3, 6 |
| simulation | 3 | every frame, turns of 2 (default), turns of 4 | 0.6, 10 |
| clouds | **4** | 30, 22, 15, **10** steps | 1.2, 3.5, **5** |
| plants | 4 | plantReach 1/.72/.5/.36, treeLetGo 1/1.25/1.6/2 | 2, 5, 8 |
| far | **4** | landDetail 1/.8/.65/.65, groveReach 1/.6/.35/.35, farFolk 0/1/2/2, **farShape 1/1/1/0** | ground 3, 6, **9**; above 150 m 0.8, 2, **3** |

## Numbers

### The governor's clock (tools/tests/governor.test.mjs, new cases; true clock 1 unless drifting)
Mean of `governor.clock / true clock` from 8 s on, over 5 minutes; "8-18 s" is the mean from 8 to 18 s; "held" is the
share of readings the hold rule took. Old = the governor and calibration at the base (`GOVERNOR=<old governor.js>`).

| case | old: clock (8-18 s) / held | new: clock (8-18 s) / held |
|---|---|---|
| light 0.16 ms, 5 % jitter | 0.961 (0.964) / 0 | **0.995** (0.995) / 0 |
| light 0.16 ms, 10 % jitter | 0.914 (0.947) / 0.2 % | **0.973** (0.977) / 0 |
| light 0.23 ms, 10 % jitter | 0.916 (0.933) / 0.2 % | **0.988** (0.996) / 0 |
| light 0.16 ms, 3 %, 0.1 ms timer steps | 0.774 (0.848) / 33 % | **0.955** (0.985) / 1.9 % |
| light 0.16 ms, 3 %, 65.5 us timer steps | 0.860 (0.849) / 20 % | **0.981** (0.994) / 0 |
| light 0.23 ms, 3 %, 0.1 ms timer steps | 0.905 (0.910) / 17 % | **0.974** (0.992) / 0.8 % |
| slow drift 1 > 0.55 > 1, 5 %, 65.5 us steps | 0.841 (0.846) / 13 % | **1.009** (0.991) / 0 |
| calibration with a long ramp and 3 strays | 0.957 (0.962) / 0 | **0.994** (0.996) / 0 |

The one case under 0.97 (0.1 ms steps on 0.16 ms): the yardstick itself ends within 2 % (0.984), but at full clock the
16-reading mean's noise (8 %) is clipped at a clock of 1, which reads about 3 % low. The phone's raw reading of 1.51 ms
in build 222 rules that timer out (it is not a multiple of 0.1); the new report line will say which timer it has.
The calibration alone, on 0.1 ms readings of a true 0.16 ms with 4 strays: 0.164 (the first version's trimmed mean 0.175, the median of 12 0.2).

Work = busy x clock, so the work figure is 4-14 % truer at full clock on the realistic timers (no quantum or 65.5 us),
as the plan expected: about 0.5-1.8 ms at 13 ms of work.

All 28 earlier governor cases still pass; the ones whose final levels moved did so because clouds and far have a 4th
level now (e.g. 'far too heavy' ends at clouds 3, far 3; 'flight at 300 m' at far 3).

### A power slowing the reference stage (review cases, governor.test.mjs 11b and 11c)
The simulated phone with the stage at 0.16 ms read through a stepped timer, extra 4 ms of work, rest of the work
unchanged, a 6 s power, 4 start frames each. Steps up during the power, summed over the 4 starts:

| power, timer | base governor | first version (5739b55) | now |
|---|---|---|---|
| x1.4, 0.1 ms steps | 8 (one start never held, clock 0.38) | 18 (all four never held) | 5 (the same one start; others 0) |
| x1.4, 65.5 us steps | 3 | 18 | **0** |
| x1.6, 65.5 us steps | 0 | 0 | 0 |
| x2.3, 0.1 ms steps | 0 | 0 | 0 |
| review's sequence: 1.5x at half clock, 0.1 ms steps | held throughout, clock kept 0.533 | never held, clock 0.356 | **held throughout, clock 0.533** |

### A power every minute for 8 minutes (second review's cases, governor.test.mjs 11d)
Stage 0.16 ms, a power slowing it for 6 s every minute, 8 minutes. Knob changes, against the same phone with no power:

| power, timer, load | no power | base governor | first version (5739b55) | now |
|---|---|---|---|---|
| x1.4, 65.5 us, extra 4 | 15 | 23 | 71 | **15** |
| x1.5, 65.5 us, extra 4 | 15 | 15 | 52 | **15** |
| x2.3, 65.5 us, extra 4 | 15 | 15 | 15 | 15 |
| x1.5, 0.1 ms, extra 4 | 13-14 | 14 | 72 | **13** |
| x1.7, 65.5 us, extra 9 (heavily loaded) | 22-25 | 25 | 22 | 22 |

The power is held for 100 % of its frames in every case now (base: 91 % at x1.4).

### bench.js (tools/tests/bench-costs.test.mjs, new cases)
- smallestStep: 0.1 ms timestamps read 100 us; 65.536 us read 65.54 us; an exact timer reads under 0.1 us with
  hundreds of different values; zeros left out, float noise is not a step.
- The per-frame clock on a reference reading 0.4 / 0.6 ms around a true 0.5 (two timer steps): from a single reading
  (capped at 1) the work at full clock read 8 % low; from the governor's mean it is exact.

### In the software browser
- **no-compile.js** (prairie, 1204x540): `PASS: 0 creations at every level`. 28 steps: start, resolution 0-6,
  particles 0-2, simulation 0-2, clouds 0-3, plants 0-3, far 0-3, all knobs at their cheapest, all at their best. 0
  calls at each step, and the wrapper caught its own test module. 887 s.
- **far-knobs.js** (prairie, 300 m), stepped through the governor's table: at far level 3 `engine.farShape` = 0 (groves
  16000 -> 2538 m, houses 9000 -> 3052 m, trees let go at 1.99x); back at level 0 it is 1 again. far-flight is not in
  dev yet, so the picture beyond the window does not change. On the merged tree after far-flight, check that only the
  far land beyond the window changes.
- **After merging dev** (0372b23, with sharpen): build 345, all unit tests, move-harness --check and the three
  rehearsals pass again (`errors: none`). bench-dry has no GPU timings, so the new 'raw readings' line does not appear
  there (its block needs busy readings); bench-costs.test checks it.
- **After the reviews' fixes and merging dev again** (7b84eb0): build 377, governor.test (72 cases),
  bench-costs, flight, powers, lod, makerect, move-harness --check and `bench-dry check` (`errors: none`) pass.
- **levels-test** prairie and snow: ok at both page sizes, 26 settings each, the new levels included.
- **Rehearsals** `bench-dry check`, `&benchplace=snow`, `&benchplace=desert`: each `errors: none`.
- **still-ab** at ?clouds=0, 1, 2 against the base (dev tip 92593f4, served on 8081), 1204x540, prairie start and
  h300out, snow start and h300: 12 pairs, pixel-identical apart from the build-number label (every differing pixel is
  inside x 44-108, y 522-533: "build 327" vs "326").
- **Clouds level 3** (pictures in `notes/gov-knobs/`, level 2 on top, level 3 below, half size):
  - inside the layer (1485 m, base 860 m, 1250 m thick) looking out; inside looking level (1173 m); just below the base
    (710 m); 500 m over the start; the snow start. There are no bands near the eye at level 3. Cloud edges and wisps are
    grainier. From inside, looking level, a faint brighter arc shows at the top of the picture, where rays leave the
    layer (fewer samples per km); that is far from the eye and mild. I left clouds.js's step layout unchanged, so
    levels 0-2 stay exactly as they were.
  - cloud-history (300 m, prairie): 100 % of pixels hold 8 marches at level 3, the same as at level 2.
  - (made with a scratch script that flies at the layer's base + a share of its thickness: the views in
    views-clouds.js stop at 500 and 2000 m, below and above the layer.)

## What the owner's next Quick check should show
- A new line under "full-clock reference": `reference stage's raw readings: N, D different; smallest step ...`. If the
  step is 65.54 us or 100 us the phone's timer rounds; about 0.001 us means it does not.
- The clock % and the "work at full clock" columns read a little higher at full clock (4-14 %), so the governor
  should hold sharpness about 0.5-1.8 ms lower near the ceiling. No frame time changes.
- Clouds may be seen at level 3 (10 steps) when the phone is over budget at the floor: grainier cloud edges.

## Risks
- **The far step before far-flight merges is a no-op on the GPU.** The governor may take far 3, measure no saving and
  learn it saves nothing (then it sinks to the end of the order, as designed). After far-flight merges it saves 0.1-0.3
  ms at 300 m. Remembered levels are reset by the version bump anyway.
- **Clouds at 10 steps** are grainier at edges; from inside the layer looking level, a faint brighter arc shows at the
  top where rays leave the layer. Its loss (5) ranks it after plants 1 and resolution's middle steps.
- **The hold's start floor of 0.08 ms** is larger than the plan's 0.06. At full clock (0.16 ms) a power has to slow
  the reference stage by more than 1.5x to start a hold; clocked down it needs less (at half clock 1.27x). The only
  powers known to do it (time, portals) slow it about 2.3x. A 1.4x power at half clock on 0.1 ms steps can still miss
  its start when a stray step sits in the 4 readings before (1 start of 4 in the test, the same as the base).
- **The calibration** ends within about 1-3 % on the test's timers. A yardstick that starts high is brought down by the
  long window only once the phone runs near full clock for a few seconds; a warm phone that never does keeps it,
  reading the clock (and work) that much high: the safe side, it holds less sharpness, not more.

## For the coordinator when merging
- main.js: only line 199 (`Math.min(3, ...)`) and 225, 233-234 (calFrames 40, `Governor.calibrate`). Lines 192-198 and
  215-224 are untouched; lifecycle's 163-191 / after 214 / 311-338 / 610 are not touched.
- engine.js: only line 30. far-flight (u[416]) must read `this.farShape ?? 1`; the knob sets it on every far level.
- The no-compile test should be run on the merged tree (it is the check for every package's pipelines):
  `timeout 2400 node tools/phys.cjs tools/tests/no-compile.js --url "?place=prairie&nogov" --w 1204 --h 540`.
- far-knobs.js now steps the real governor table (plants 3, far 3) and records `farShape` and the far level.
