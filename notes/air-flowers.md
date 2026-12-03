# air-flowers (round 2, perf, size M): findings gpu-5, gpu-7

## What changed

1. **tools/tests/flowers-live.js (new).** On the frame drawn, reads back the three instance buffers (through a copy
   shader: they are STORAGE | VERTEX only, so not copyable) and prints per draw (square, kind, detail) the instances,
   live (scale > 0 and of the draw's kind) and dead, and the live and dead vertex invocations (index count x instances).
   Also wraps every pipeline and shader-module constructor of the device and counts calls over 30 frames of play, and
   prints the timer's names and the air slot.
2. **skyBase (wgsl/common.js), exact rewrite.** One `e = exp(-u0)`; exp(-k u0) for k = 5, 6, 7, 9, 14 as products of
   e, e², e⁴; exp(-2.6 u0) kept. pow(s, 3), pow(s, 12), pow(s, 70) by squaring. Six exp and three pow become two exp.
   Signature unchanged.
3. **Haze gate: tried and dropped** (see "The haze gate"). hazeOver is as it was.
4. **Per-instance air (flowers.js).** New compute pipeline 'flowers air' (FLOWER_AIR), made at load. Per frame,
   `Flowers.encodeAir(enc, cur, show, desc)` uploads the tiles listed in prepare (each giant tile once, though it is
   listed once per kind) into one 1.5 kB buffer (a 256-B-aligned part per set), and dispatches 4 x 64 invocations per
   tile, for the sets draw() will draw (show.flowers / show.grass). Each live instance works out, at the middle of its
   stem's height, M and A with airBetween(col) = col * M + A, from this frame's cloud history picture, and writes
   them as half floats (pack2x16float: 16 B per instance, indexed like the instance buffers) to an air buffer per
   set. Dead instances (scale <= 0) return at once. Own layouts with compute visibility: group 0 = frame UBO + cloud
   history + sampler (one bind group per history picture), group 1 = instances (read-only), air (read-write), tiles.
5. **FLOWER_DRAW** reads M and A as instance attributes at locations 7 and 8 (float16x4, vertex buffer slot 2) in every
   draw; `o.color = airBetween(...)` became `timeTint` (only when F.fx.w > 0) followed by `col * M + A`.
6. **engine.js** (the three spots the plan gave): 'pass: flowers air' appended to the timer names (slot nS + 6),
   `this._tAir = nS + 6`, and after the cloud history is made current:
   `if (this.parts.plants && nInst && (counts)) this.flowers.encodeAir(enc, cur, this.parts, timer ? timer.compute(this._tAir) : undefined);`
   (the draw's own condition: counts are 0 whenever !(plants && nInst)). Flowers.destroy frees the new buffers.

## Live and dead instances (flowers-live, base build, 1204x540, ?nofolk)

| view | draws | instances | live | dead | live vertex inv. | dead vertex inv. | dead share |
|---|---|---|---|---|---|---|---|
| prairie start | 30 | 38,400 | 26,073 | 12,327 | 456,729 | 276,711 | 37.7 % |
| prairie daisies | 23 | 31,744 | 27,482 | 4,262 | 450,282 | 131,862 | 22.7 % |
| prairie dandelions | 24 | 24,064 | 20,873 | 3,191 | 364,410 | 95,622 | 20.8 % |
| prairie h60 | 0 | - | - | - | - | - | (none drawn above 22 m) |
| desert start, snow start | 0 | - | - | - | - | - | (none grow there) |

Where the waste is: the small flowers (start: 365 of 512 near, 1039 of 1536 mid, 8365 of 11520 far instances dead:
the small-flower field is sparse), and near giant tiles of a kind barely present (daisies: near daisy tile 250 of 256
dead; dandelions: both mid dandelion tiles wholly dead, 36,864 invocations). Grass is nearly all live (95-100 %).
Per-draw tables: run the test. Identical counts on the new build (the instance data is not touched).

**Stretch (compaction) not done**: the dead share is 21-38 %, under the plan's 50 % bar. For round 3: compacting would
save at most 0.1-0.28 M vertex invocations on the prairie (the small flowers' far mesh and near giant tiles); a cheaper
target is skipping a giant tile's kind draw when that kind's share of the tile is tiny (CPU knows the bits only, not
counts, today).

**0 pipeline or shader-module creations during play** (30 frames, both builds, prairie/desert/snow). Timer (swiftshader
offers timestamp-query): names end with 'pass: flowers air' at index 24 (nS = 18, nS + 6), `engine._tAir === 24`.

## Affinity of airBetween's parts (task 4)

From the WGSL: timeTint mixes the channels (grey = dot(c, w)), so it is linear but not per channel: kept per vertex,
before the rest (as airBetween orders it). The rest, per channel in col:
- cloud shadow: `col * mix(0.48, 1, shadow)` (the flowers never set skyShadeDone) - a scale;
- hazeOver: `col * T + airTint(view, a) * (1 - T)` - affine;
- cloudsOver: `col * (1 - c.a) + c.rgb` - affine;
- fogBanks: `mix(fogC, col, e)` = `col * e + fogC * (1 - e)` - affine, but kept per vertex (review fix, below).
So the shadow, haze and clouds compose into one `col * M + A`; timeTint before it and fogBanks after it stay per vertex.

## The haze gate (task 3): dropped

The gate as planned: skip airTint when `max(1 - T) * Amax < 0.008 * lum(col * T) + 3e-5`, Amax a uniform-only bound
of airTint's channels. The bound was derived and checked (scratch test, airTint over 65,536 directions x 5 amounts,
7 sun heights): it holds in the prairie and desert, at Amax 3.1-4.1 against a true maximum of 1.33-1.82 (about 2.5x
loose, mainly the sun-glow and forward-glow terms at their peaks). With Amax around 3.7 and grass at lum ~0.1, the
gate needs 1 - T < ~2e-4, i.e. a couple of metres of prairie haze:
- ground-gates (prairie start, the terrain's own skyBase count per pixel, within 60 m): 1.95 with and without the gate:
  it **never fired on the ground**;
- where it did fire (the figure from 300 m up, where the low haze is thin), it moved the figure's blue by 2/255 on
  7 pixels (over the 1/255 limit for non-plant pixels); at 0.004 it would fire even less.
So the A/B cannot meet 1/255 with a useful share of gated pixels, and per the plan the gate is dropped. A tighter
per-direction bound would cost about what it saves. The per-instance air removes the flowers' share of this work
anyway.

## skyBase exactness

- Scratch GPU test (old function from the base source vs new, 65,536 directions, sun heights -0.05 .. 0.95, with the
  prairie's and the desert's frame numbers): max abs difference 3.9e-6, max relative 3.9e-6 (float rounding).
- ground-gates &ab (base painted shader vs new, prairie): 300 m identical to 4.8e-7 (0 pixels at 1/255),
  1000 m 6e-8 (0 pixels); skyBase evaluations per ground pixel unchanged (ground 1.93, 300 m 1.17, 1000 m 1.47): the
  rewrite makes each one cheaper, it does not remove calls.
- Transcendentals per skyBase: 6 exp + 3 pow (each pow a log2 + exp2) = 12, down to 2 exp (the two normalizes stay).

## Pictures: still-ab against base (1204x540, &nofolk, build label masked)

Per-channel max difference, and pixel counts at 1 and 2 (out of 650,160):

| view | max | at 1 | at 2 | over 2 |
|---|---|---|---|---|
| prairie start | 2 | 11,064 | 27 | 0 |
| prairie daisies | 2 | 12,373 | 81 | 0 |
| prairie dandelions | 2 | 9,460 | 46 | 0 |
| prairie sunward | 2 | 8,148 | 33 | 0 |
| prairie h60 | 0 | 0 | 0 | 0 |
| prairie h300out | 1 | 2 | 0 | 0 |
| desert start | 2 | 2 | 1 | 0 |
| desert h300 | 1 | 7 | 0 | 0 |
| snow start, h60 | 0 | 0 | 0 | 0 |
| snow h300 | 1 | 4 | 0 | 0 |
| test start, h300 | 1 | 10-14 | 0 | 0 |

The 2s on the prairie are all on flower and grass pixels (the air at the stem's middle instead of each corner, and
half-float M and A): within the 2/255 allowed there. The prairie h300out figure pixels that the haze gate had moved
by 2 went back to 0-1 once it was dropped. The desert start's one pixel at 2 is a 3-pixel speck at (397, 209) whose
blue moved 159 -> 158 (no flowers or grass grow there; most likely a float-rounding step of the skyBase rewrite on a
glint, or the speck's own randomness): over the 1/255 limit by one level on one pixel of 650,160.

views-sky.js and views-air.js run the live frame loop (clouds move, the grass waves) and are not repeatable: two runs of
the base build alone differ by up to 115/255 there. Their mean shift base -> new is under 0.1/255 on sky and ground
(noise). The skyBase proof is the exact test above plus still-ab's sky (sunward, h300out: no sky pixel over 1).

Lab pictures (lab-flowers, lab-giants, lab-grass; also live, so compared by eye, base left, new right):
`notes/air-flowers/labs-fire-frost-burnt.jpg` (flowers on fire, frosted, burnt; grass burning and burnt) and
`notes/air-flowers/labs-giants.jpg` (stripped flowers, blown dandelions, sunflowers). Fire, scorch and frost colours
are unchanged (they are made before the air, in code this package did not touch); lab-flowers and lab-grass report
`fails: []` on both builds. (Only the figure's pose differs: the live frame loop.)

## Estimate

- Per-instance air: a live flower vertex no longer runs airBetween (cloudShadow 1 read, hazeOver ~12 transcendentals
  after the rewrite's savings plus airTint, cloudsBetween a mat4 and 1-2 reads, fogBanks when misted). Prairie start:
  ~0.46 M live vertex invocations become ~0.03-0.05 M air evaluations (live instances: 26k start, 27k daisies) plus
  the pass's dead-instance exits (~12k reads of 16 B). At the audit's ~250-300 ALU-equivalents per airBetween this is
  the audit's 0.1-0.25 ms of render-pass work at full clock; the pass itself costs about 10 % of that. Read the
  new timer slot 'pass: flowers air' in the next benchmark (it lands under 'other').
- skyBase: 0.03-0.08 ms (the sky pass in every view, plus the ground's 1.2-1.9 calls per pixel).
- Haze gate: 0 (dropped).
- Compaction: not done; at 21-38 % dead the upper bound was ~0.1-0.3 ms.

## Review fix: mist banks per vertex again

The second reviewer found that one mist value per clump (fogBanks folded into M and A) made the mist's edge over the
grass blotchy: the banks thicken by 0.22 per metre of path, so the near and far sides of one clump differ (up to
30/255). fogBanks is now applied per vertex in FLOWER_DRAW after `col * M + A`, only while F.fx.z > 0 (a uniform
branch: free without mist). Mist stills (prairie start, &nofolk, banks laid by hand into scene.fx; pre-package build
vs fix, and in brackets the reviewed build f3297bb): eye inside a bank max 2 [6]; rim 8 m ahead max 2, 21 px at 2 [22];
a small bank 10 m ahead and 6 m aside max 2, 38 px at 2 [30]; from 10 m up max 1 [2]. Also: the timer slot is now
marked only when the air pass runs (encodeAir takes a function for the descriptor, made once in engine.js).

## Checks

- Unit tests (flight, powers, governor, lod, makerect, bench-costs, move-harness --check): all pass, before and after
  merging the development branch.
- Rehearsals before the merge: prairie, snow, desert each 30.00 fps, 0 late frames, 0 hitches, `errors: none`;
  Costs run: `costs check: ok (legs 2, parts per leg 12/12, sweep yes)`. After merging the development branch (build
  361): the same three rehearsals `errors: none` (30.00 fps, 0 late, 0 hitches), costs check ok, flowers-live 0
  creations and the same live/dead counts. After the review fix and merging the development branch at 133105d
(build 399): unit tests and move-harness pass, prairie rehearsal `errors: none` (30.00 fps, 0 late, 0 hitches),
flowers-live 0 creations, 'pass: flowers air' at slot 24, same counts.

## Owner's next Quick check should show

No visible change. The benchmark's 'other' group gains the air pass's time on the prairie legs (small); 'picture'
should drop by more than that on the flower legs.

## Risks

- Air at the stem's middle instead of per corner: on 4 m sunflowers next to a fog bank or a cloud's shadow edge, the
  whole plant takes one shade. Within 2/255 in every still; mist banks were not in the stills.
- Half-float M and A: no banding seen; switch to float32x4 (32 B) if it ever shows.
- One more compute pass per frame where flowers or grass are drawn (between the cloud history and the picture), and
  one writeBuffer of 1.5 kB.

## For the coordinator when merging

- engine.js: only the timer names line, the `_tAir` line after `_tFarLight`, and the 2-line block after
  `this.bgFrame = this.bgFrames[cur]; this.cloudCur = prev;`. far-flight edits common.js's Frame / line 67: this
  package changed skyBase and nothing else there (hazeOver is unchanged after dropping the gate).
- village-grass: keeps the 64 B instance layout and buffer names; if it adds instances or changes how a clump's height
  is made, FLOWER_AIR's height (`tall * scale * (1 - 0.35 wilt) * (1 + 0.12 clamp(d.w)) * (1 - 0.93 flat)`, halved)
  should follow FLOWER_DRAW's.
- Any new draw of flowers.js's pipeline must bind vertex slot 2 (the air buffer of its set).
