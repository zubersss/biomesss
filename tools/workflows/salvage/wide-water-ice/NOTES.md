# wide-water-ice: what the stopped session did (recovered from its transcript)

Session session_01R5Bri2m9hbbW1MKhdJhCqw, branch ccr-b27f577a-uc4k9k-wide-water-ice, brief
tools/workflows/r5-prompts/wide-water-ice.txt. It ran from 03:05:31 to 03:39:01 UTC on 2026-12-04, when the weekly
limit stopped it mid-turn. Its thinking was not kept in the transcript (empty thinking blocks), so the reasons below
come from its code comments, its one message, its task list and its few lines of text. Where I add a reading of my
own it says so.

Files here:
- base.txt: the commits the patches apply to, and how that is known.
- wide-water-ice.patch: what came after the partial push, against 6b1662a (the branch's head on origin).
- wide-water-ice-from-e0f4655.patch: all of the session's work in one diff, against e0f4655 (its start commit).

## Job

As the session understood it (its brief, common.txt, and its own summary in the WIP commit and its task list): make
the Water and Ice powers wide (`WIDE[WATER]`, `WIDE[ICE]` true: the size slider runs 4 m .. 1500 m, then the whole map)
and worth using at every size:
- Water held still: a pour up to 50 m as before; wider, rain from the sky over the area, from a drizzle at a light
  touch to a cloudburst at full that fills hollows and floods low ground within about a minute; seen (streaks), heard,
  the light dimmed, the ground wet; cloud gathers in the marks. Slid (Surge): wide, a flood driven that way. Tapped:
  wide, a short cloudburst.
- Ice held still: freeze as before up to 50 m; wider, frost, ice on water, snow cover, plants frosted, thin on land and
  thick on water; snow may fall. Slid (Ice wall): wide, a long wall. Tapped: wide, a burst of cold over the area. The
  freeze keeps burning cloud in the marks.
- Count costs against 50 m, bench-dry costs and the three rehearsals, rest A/B, no-compile; pictures at 1204 x 540 of
  every form at 50 m, ~300 m, 1500 m and the whole map in the prairie, desert and snow; notes/wide-water-ice.md;
  report to the coordinator.
- Owned: the WATER and ICE branches of src/game/powers.js, WIDE[WATER], WIDE[ICE], their lines in
  tools/tests/powers.test.mjs, and what the simulation, engine and shaders need for the wide forms. Not the Storm's
  rain call (world.sky.*), not clouds.js, not the other powers' branches.

## Design

What it chose, and the reasons its comments and message give:

1. Rain goes through the sky map, not through world.sky.rainCall. A new brush kind 7, "rain from the sky", whose
   strength is metres of water a second. The sky-map stage (SKY2D in src/gpu/wgsl/sim.js, the stage 'rain and shadow':
   96 x 96 columns of 64 m over a box twice the map's width when n >= 1024, run every 4th frame) adds the fall of every
   kind-7 brush to its rain channel (K.x), and the snow of a wide freeze too. From there it comes down "as the weather's
   own rain does": water where the ground is warm, snow where it is cold, wetting the ground, "seen and heard" (the
   sound's rain follows the sky map: src/audio/sound.js line 3 says so), and the light (K.y) is dimmed under it. Its
   message: "so the hot water and sand shaders stay untouched; I do not use world.sky.rainCall, so nothing to combine
   with the storm package in main.js." An area not much wider than a 64 m column is sampled at four spots per column
   so the same amount falls wherever its middle lies.
   (My note: this adds a loop over the 8 brushes, with four areaOf calls per brush, to the SKY2D stage. It is not a
   hot stage (96 x 96, every 4th frame), but common.txt asks that any added loop be named in the notes as a risk for
   the phone. The session had not written its notes yet.)
2. Rates per square metre (`fallOf(Rs)`, a share of what a pour of 10 m gives): up to 50 m as before,
   min(1, (10/Rs)^1.5); beyond 50 m it eases off slowly: (10/50)^1.5 x (50/Rs)^0.88. With the existing charge curve
   (0.02 + 1.33 ch^1.5) that gives at full about 25 mm a second over 300 m and 6 mm a second over 1500 m and the
   whole map (the whole map uses Rs = R_MAX = 1500), "a cloudburst that fills the hollows and floods low ground within
   about a minute (the old rule would have left 0.7 mm there: a drizzle)". Held only a moment: under 0.2 mm a second
   ("it only wets"). The fall per square metre falls steadily with the size, no jump where pour turns to rain (tested).
3. "Beyond 50 m" is `beyond(R) = R > LIMIT + 0.01`: a slider place worked out for 50 m gives 50.00000000000002, which
   had turned the 50 m pour into rain in the test.
4. Surge beyond 50 m (`surgeOf(R, ch)`): the brush stays kind 3 (water poured and driven), its direction scaled by
   1 + (0.15 + 0.3 ch - 1) x smoothstep(50, 200, R): from 200 m on 0.15 .. 0.45 of a small surge's push, "gently when
   the thumb has barely slid, a flood wave at the rim ... never under a tenth, or the simulation takes it for no way".
5. Taps beyond 50 m last `tapOf(Rs, most)` = 0.6 + (most - 0.6) x smoothstep(50, 400, Rs) seconds: water a
   "Cloudburst" (kind 7, 4 s from 400 m on, strength 2.5 x f x fallOf(Rs), no ring of force: "nothing bursts"); ice a
   "Cold snap" (kind 5, 2.5 s from 400 m on). Up to 50 m both are the bursts they were.
6. Ice height (`iceTall(R)`): up to 50 m clamp(R x 0.45, 1.2, 9) as before; beyond, max(0.04, 9 x (50/R)^2.2): about
   0.175 m at 300 m, a few centimetres from about 500 m on, 0.04 m over the whole map. "The land must not be buried under
   a slab ... (water still freezes as deep as it lies: thin on land, thick on water)." The growth rate of a freeze is
   unchanged (grow x min(1, sqrt(12/Rs))).
7. Snow in a wide freeze: `ICE_SNOW = { from: 50, full: 200, fall: 0.0011 }` exported from src/gpu/wgsl/sim.js. Only a
   still (not slid) kind-5 brush; k = clamp(mode, 0, 1) x smoothstep(50, 200, r); fall = 0.0011 x k^1.5 m of water a
   second, "it lies as three times as much snow: about 10 cm in half a minute"; light dimmed by 0.6 x f x k.
8. Ice wall beyond 50 m: as long as the area is wide, at most 1500 m (`WALL = { most: 1500, thick: 15 }`; the whole
   map's too), brush radius 15 m (30 m thick), height min(clamp(R x 0.6, 2.5, 12), 22.5) x tall = 12 m at full; it
   grows as fast as a 50 m wall ("or it would take minutes to stand"). Every wall, small ones too, now starts from the
   aim (ax, az) instead of the area's middle (mx, mz), so that the whole map's wall runs from the aim, not from the
   middle of the map.
9. Cloud marks (src/gpu/engine.js): kind 7 gathers cloud exactly as a still kind-3 pour of 12 m and over did; the
   reach of the water and ice marks is `markReach(k0, k1, r)` = min(k0 + k1 r, max(k0 + 50 k1, min(1.7 r + 300,
   7500))): unchanged up to 50 m; beyond, "a little past the power's own area and not ten times it (a mark is full over
   the inner third of its reach: 1.7 r + 300 puts that over the power's inner half); the whole map's (r = 100 km)
   covers the window and the sky seen from it."
10. A rain let go (post-push): if the held form was 'Rain' and the charge over 0.15, a 3 s kind-7 pulse at the same
    rate, last = 0.7 x charge: "a rain let go does not stop dead: it eases off over three seconds".
11. `areaFor(r, power)`: the inverse of radiusOf, exported, for scripts that think in metres (the benchmark; see
    Messages and For other packages).

The size slider with WIDE on, as the session printed it (place, radius, label): 0 -> 4 m; 0.2 -> 13.9 m "15 m";
0.3 -> 26 m; 0.405 -> 50.1 m; 0.5 -> 90.5 m; 0.6 -> 169 m "150 m"; 0.72 -> 357 m "350 m"; 0.8 -> 588 m "600 m";
0.9 -> 1098 m; 0.94 -> 1409 m; 0.95 and up -> whole map.

Interface for the clouds (the session had not written this heading; from its code): world.sky.* is not touched. The
marks: a held still brush of kind 3 or 7 with r >= 12 stamps a gather (0.25 x min(1, last)); a still kind 5 with
r >= 12 stamps a burn (0.15 x min(1, mode)); both reach markReach(...) as above. The sky map's K.x now also carries the
powers' rain and freeze-snow, and K.y is dimmed under them.

## Built

All in 6b1662a unless marked (post-push), which is the content of wide-water-ice.patch.

src/game/powers.js
- Header table: Water and Ice rows describe the wide forms; brush kinds list kind 7 "rain from the sky (strength: m of
  water a second)".
- `WIDE = [true, false, true, false, true, false, false, false, false, false]` (wind, water, ice).
- New module constants and helpers after HOLE: `fallOf(Rs)`, `surgeOf(R, ch)`, `iceTall(R)`, `beyond(R)`,
  `WALL = { most: 1500, thick: 15 }`, `tapOf(Rs, most)`.
- New export `areaFor(r, power = 0)`: wide: clamp(log(r/R_MIN)/log(R_MAX/R_MIN), 0, 1) x WHOLE; else
  clamp(log(r/R_MIN)/log(LIMIT/R_MIN), 0, 1). (It returns WHOLE for any r >= 1500 on a wide power.)
- Held, `i === WATER`: rate = (0.02 + 1.33 ch^1.5) x fallOf(Rs). Slid: 'Surge', kind 3, direction x surgeOf(R, ch).
  Still and beyond(R): 'Rain', kind 7, strength rate. Still and up to 50 m: 'Pour', kind 3.
- Held, `i === ICE`: still: 'Freeze', last = iceTall(R) x tall. Slid: 'Ice wall' as in Design 8 (strength `up` =
  growth of a wall of min(Rs, 50) m x 1.6; centre ax + dx len, az + dz len; start ax, az).
- Tapped, `i === WATER`: beyond(R): 'Cloudburst' pulse of kind 7 for tapOf(Rs, 4) s; else the old 'Burst' plus its
  ring, now with fallOf(Rs). Tapped, `i === ICE`: pulse of tapOf(Rs, 2.5) s with last iceTall(R); hint 'Cold snap'
  beyond 50 m, else 'Ice burst'.
- (post-push) Release: `else if (i === WATER && this.form === 'Rain' && this.charge > 0.15)` a 3.0 s kind-7 pulse,
  placed after the wind's let-go branch and before the time's.

src/gpu/wgsl/sim.js
- New export `ICE_SNOW = { from: 50, full: 200, fall: 0.0011 }` (after CENSUS_SLOTS).
- SKY2D, end of main: the loop over U.brushes[0..7] described in Design 1 and 7 (uses areaOf and the brush fields
  p.xy, p.z, p.w (kind), d.xy (dir), d.z (strength), d.w (mode), e.w (last)); the store becomes
  vec4f(rain x 0.00016 + fall, exp(-shade x 0.55) x (1 - 0.45 x dimmed), cloud, smoke).

src/gpu/engine.js
- New `markReach(k0, k1, r)` before `export class Engine`.
- The marks: `(kind === 3 || kind === 7)` for the gather, reach markReach(400, 10, r); the freeze's burn reach
  markReach(300, 8, r).

tools/tests/powers.test.mjs
- Imports areaFor; B() gains `exact` (the strength unrounded); `near` moved up to the top.
- Water: 50 m still a pour (s 0.1 .. 0.13); 300 m rain ~25 mm/s; whole map ~6 mm/s at the map's middle; 1500 m the
  same as the whole map; held a moment a drizzle (< 0.2 mm/s); the fall eases off steadily from 50 m to 1500 m; 300 m
  slid east a flood (kind 3, dx 0.4 .. 0.5, s 0.02 .. 0.03); a hair slid over the whole map a trickle (dx 0.12 .. 0.2);
  a small surge as hard as ever.
- Ice: 50 m a 9 m mound as before; 300 m last 0.1 .. 0.2 with mode > 0.95; whole map a glaze 0.03 .. 0.05 m at the
  middle; the cap sinks steadily from 50 m to 1500 m; a 300 m wall (800, 470), r 15, height 12, as fast as a 50 m
  wall; a whole-map wall 1500 m from the aim; a 50 m wall unchanged.
- Sizes: "every power but the wind, the water and the ice: 4 m to 50 m"; water and ice run to the whole map; areaFor
  inverts radiusOf (and areaFor(1e5, ICE) === WHOLE).
- Taps (section 2b): water at 300 m a single kind-7 pulse (no ring), about 0.6 + 3.4 x 0.81 s; water over the whole
  map four seconds, exact strength 0.009 .. 0.013; water at 50 m still a burst with a ring; ice over the whole map a
  2.5 s cold snap, last 0.03 .. 0.05, mode 1; ice at 50 m still an 'Ice burst' with last 9.
- "every power in every form: only brush kinds 1-7, 9, 15 and 16".

tools/tests/wide-water-ice.js (new, post-push; a phys.cjs page test, not a node test)
- Casts the real Powers with faked thumbs: `power=water|ice`, `views=<held|slid|tap><radius m|whole>,...`,
  `hold=<s>`, `after=<steps>`, `aim=<m>`, `at=x,z,yaw,pitch`, `up=<m>`. Per view: sim/flowers/powers/sky reset, stand
  at the place's start, cast, a picture taken with the powers frozen (`still`), then means over the inner half of the
  area before, at the end of the hold, and after (water mm, share under water, share over 30 cm, deepest, wetness,
  ice mm, share iced, snow mm, ground temperature, the sky map's rain and light at the aim), the rain and snow
  particle counts (census[4], census[2]), tris and draws. Its own areaFor (whole = 1; else log(r/4)/log(375) x
  0.95 - 1e-6).
- The 03:28:34 edit: the hold now sets heldMs = 3000 at once (full charge within 12 frames) and runs the rest of the
  hold with h.run (faster in the test browser); the after-run steps the powers for at most 150 frames and then runs
  the fields alone; "held at full" in the usage line.

tools/tests/rest-ab.js (post-push)
- Four scenarios: skyRain (kind 7, 300 m, 0.02 at the dry spot), skyRainAll (kind 7, r 1e5, 0.006, map middle),
  flood (kind 3, 300 m, 0.02, dx 0.45 at the wet spot), wideIce (kind 5, 400 m, s 0.3, mode 1, last 0.06, y 2 at the
  wet spot). Never run.

## Measured

- Unit tests (node tools/tests/powers.test.mjs): after the first cut at 03:19 three of the old lines failed as expected
  (50 m cap, "4 m to 50 m", known kinds). Failures that changed the code: the 50 m pour read as rain (radius
  50.00000000000002) -> `beyond()`; the drizzle and the trickle read 0 because B() rounds to 3 places -> `exact`; the
  whole-map tap's strength was 0.0112, outside the bound 0.012 .. 0.018 the session had first written -> bound
  0.009 .. 0.013. "all passed" at 03:24:01 (before the push) and again at 03:27:42 after the release pulse.
- Builds: "build 446 (e0f4655+) main.FDYQLVVJ.js 1134 kB" (03:19), "build 447 (6b1662a+) main.44UCPJJX.js 1134 kB"
  (03:26).
- One whole-map rain experiment (the scratch script x/rain1.js, copied under Replay), prairie, kind 7, r 1e5,
  0.006 m/s, 120 steps, software GPU, 302.6 s (2 s a step). Over the whole window (n x n cells):
  - before: share over 12 mm 0.004, over 10 cm 0.002, over 50 cm 0.002, deepest 2.9 m, ground 24.8 C (min 23.3), sky
    rain 0, mean sunlight 1. (Its mean depth and wetness were cut off in the output the session read.)
  - after 60 steps: mean depth 14.25 mm, wetness 0.986, over 12 mm 0.013, over 10 cm 0.002, deepest 2.91 m, ground
    24.4 C, sky rain 0.006 everywhere (max = mean), mean sunlight 0.55.
  - after 120 steps: mean depth 26.03 mm, wetness 0.999, over 12 mm 0.993, over 10 cm 0.002, over 50 cm 0.002,
    deepest 2.92 m.
  - tile census at the end: waterTiles 16384, waterRuns 78, waterFull 2, groundRuns 78, marksQuiet 78, marksRested 76,
    looks 20, dryShare 0.235, waterDry 0.
  - (My reading: 120 steps at 1/30 s is 4 s; 6 mm/s for 4 s is 24 mm, close to the 26 mm mean, so the rain reached the
    ground at about its stated rate. Ponds and deep water had not grown yet in 4 s. The session read these numbers at
    03:25:52 and went straight on to pictures; it wrote nothing about them.)
- Pictures: two picture runs started at 03:26:02 in the prairie (water `views=heldwhole,held300&hold=3`, ice the
  same), two software-GPU browsers at once. By 03:36 pw-heldwhole.png (1,261,316 bytes) and pi-heldwhole.png
  (1,371,949 bytes) existed in the session's scratch folder; the held300 views were still running at 03:39. The
  session never looked at any picture. They were in its container and are lost. No costs (bench-dry, rehearsals,
  rest A/B, no-compile) were measured.

## Messages

To the coordinator, 03:13:48 (delivered), verbatim:

> wide-water-ice, early heads-up (no action needed from me; it concerns every wide package): turning a power's WIDE
> entry on changes what every place on the size slider means for that power (radiusOf: 4 m x 375^(area/0.95) instead
> of 4 m x 12.5^area). The benchmark script (src/game/benchscript.js, not mine) gives sizes as slider places, so its
> Water/Ice casts change size once WIDE is on: the default 0.2 goes from 6.6 m to 13.9 m, 0.3 from 8.5 to 26 m, 0.5
> from 14 to 90 m, 0.72 (the Quick check's "wide pour" casts) from 25 m to about 357 m, i.e. a rain over a third of a
> kilometre. The Quick check then measures something else than build 439 did (the same holds for Mist, Bloom, Time,
> Storm casts). Two ways: (a) leave it, and read the next Quick check as a new baseline; (b) keep the benchmark's
> sizes in metres: I will export `areaFor(radius, power)` (the inverse of radiusOf) from powers.js on my branch so
> bench.js/benchscript.js can ask for the old radii; wiring it in is one line in bench.js where `this.area` is set
> (your call, since those files are not mine). I am carrying on with the design: the wide rain and snowfall go
> through the sky's rain map (stage 'rain and shadow', 96x96, every 4th frame) so the hot water and sand shaders stay
> untouched; I do not use world.sky.rainCall, so nothing to combine with the storm package in main.js.

The WIP commit 6b1662a (03:24:08), its subject: "WIP wide water and ice: the size slider runs to the whole map for
both; beyond 50 m water held still is rain from the sky (brush kind 7, through the sky's rain map), a wide freeze is
thin on land and snows, a long ice wall, wide taps". No other message was sent.

## Left to do

The session's own task list (03:26:47), in its order:
1. "Design and first cut of wide Water and Ice" -- completed ("Done as WIP commit 6b1662a").
2. "Tune by experiment: rates, look, every form at 50/300/1500/whole in prairie, desert, snow" -- in progress: "Run
   tools/tests/wide-water-ice.js for every form and size in the three places; look at the pictures; fix what looks
   wrong; a minute-long cloudburst run to check flooding; surge strength; ice glaze and snowfall."
3. "Costs and regression: bench-dry costs, three rehearsals, rest-ab, no-compile, unit tests" -- "Count what the wide
   forms cost against 50 m (stages, cells, particles); run node tools/bench-dry.cjs costs and the three rehearsals;
   rest-ab with rain and wide ice scenarios; no-compile tests; all unit tests."
4. "Adversarial review of own diff, notes, merge dev, push, report to coordinator" -- "Review workflow on the branch
   diff; fix confirmed findings; write notes/wide-water-ice.md with pictures under notes/wide-water-ice/; merge the
   development branch; rerun tests; push; send_message to the coordinator; stay available for the review."

Where it stopped: inside task 2, waiting for the first two picture runs (prairie, water and ice, held over the whole
map and over 300 m). While waiting it had added the rest A/B scenarios (for task 3), the rain's ease-off on release,
and made wide-water-ice.js faster (full charge at once). Its last reads were of how the ground shader draws water
depth (painted.js, `if (depth > 0.002)` and the texture reads of the water branch, "how thin water films are drawn"),
which suggests it meant to check how a few millimetres of rain look on the ground; it did not say.

Not yet done at all: pictures looked at; the desert and the snow; the slid and tapped views; a minute-long
cloudburst (flooding); the frost on plants and the snow cover checked; the rain streaks checked to show the kind-7
rain (the session relied on the sky map feeding them, unverified); costs against 50 m and the governor knob (if a
wide form costs more); bench-dry costs; the rehearsals; rest-ab (scenarios written, never run); no-compile;
the merge of the development branch (see For other packages: it breaks powers.js as is); notes/wide-water-ice.md;
the report.

## For other packages

- The benchmark and `areaFor`: the coordinator acted on the 03:13 message in dev commit 7b90c0c, which adds its own
  `areaFor` (wide: min(t/log(375), 0.999) x WHOLE, so never the whole map; r floored at 4 m) and `benchArea`, wired in
  src/main.js (`bench.driver.areaOf = benchArea`). The session's branch adds a different `areaFor` (wide: up to WHOLE
  itself) at the same spot. Merging the development branch into the session's branch merges without a textual
  conflict and leaves two `export function areaFor` in powers.js: "SyntaxError: Identifier 'areaFor' has already been
  declared" (checked with git merge-tree and node --check). wide-water-ice-from-e0f4655.patch does not apply on the
  development head (powers.js hunk at line 60). Keep one areaFor: the session's test line `areaFor(1e5, ICE) ===
  WHOLE` needs the session's version; benchArea was written against dev's (the 0.999 cap keeps a bench cast off the
  whole map). Whichever is kept, adjust the other side's use.
- Brush kind 7 (rain from the sky) is new. src/game/folk.js `_sense` does not know it: a kind-7 brush of r <= 400 lands
  in `odd` (it puzzles, it does not harm); r > 400 is skipped as weather. That is for folk-blame to decide. The engine's
  cloud marks treat kind 7 like a still pour (see Interface for the clouds). Any other code that switches on brush
  kinds (unit test "only brush kinds ...") must allow 7.
- The storm package: the wide rain does not use world.sky.rainCall/rainX/rainZ/rainRadius; nothing to combine in
  src/main.js.
- markReach in engine.js is a general rule for marks beyond 50 m; the wide-mist-time package's marks (if any) may want
  the same.
- powers.test.mjs: the "every power but the wind ... 4 m to 50 m" line now excludes water and ice; the coordinator
  resolves the one-line clashes there and in WIDE with the other wide packages.

## Replay

- The patch is complete for what the transcript shows. 6b1662a is the pushed state at 03:24:08 (checked against a
  grep the session ran at 03:27:27: identical). After it, four changes were replayed in time order, exactly: the Write
  of tools/tests/wide-water-ice.js (whole file, 6480 characters, from the tool input), and the three python heredocs
  (rest-ab.js 03:27:15, powers.js 03:27:41, wide-water-ice.js 03:28:34) run unchanged in the worktree. Every assert in
  them passed (as they had for the session: its outputs were "ok", "all passed", "done").
- No Edit/MultiEdit/NotebookEdit tool calls; no subagents or workflows were used; no git merge.
- Commands not redone (they only read, build, serve, test or take pictures): npm ci, build, serve, phys.cjs runs, the
  unit tests. Two pre-push scripts had failed for the session and changed nothing (03:23:09: an assert stopped it
  before the write; it was rerun corrected at 03:23:19); both are inside 6b1662a's state anyway.
- Files outside the repository that held findings: the pictures (lost, never viewed), the experiment's output file
  (its numbers are under Measured, as far as the session read them), and the exploratory script below, written to
  the session's scratch folder at 03:19:36 as x/rain1.js (2422 bytes) and run as
  `node tools/phys.cjs <that file> --url "?place=prairie&nogov&nofolk&rate=0.006&steps=120" --w 1204 --h 540`:

```js
// exploratory: rain over the whole map at a given rate; what the fields do
const q = new URLSearchParams(location.search);
const rate = +(q.get('rate') || 0.006), steps = +(q.get('steps') || 240), R = +(q.get('r') || 1e5), kind = +(q.get('kind') || 7);
const [sx, sz] = g.map.meta.start; const n = g.map.n, cell = g.map.cell;
g.pause(true); await h.run(30);
const stats = async () => {
  const D = await h.read('D'), V = await h.read('V'), S = await h.read('S'), L = await h.read('L'), K = await h.read('K');
  let vol = 0, wetSum = 0, c1 = 0, c10 = 0, c50 = 0, mx = 0, ice = 0, iceCells = 0, snow = 0, tmin = 1e9, tmean = 0;
  for (let k = 0; k < n * n; k++) { const d = D[k]; vol += d; if (d > 0.012) c1++; if (d > 0.1) c10++; if (d > 0.5) c50++; if (d > mx) mx = d;
    wetSum += S[k * 4]; ice += V[k * 4 + 2]; if (V[k * 4 + 2] > 0.01) iceCells++; snow += L[k * 4 + 1]; tmean += S[k * 4 + 1]; if (S[k * 4 + 1] < tmin) tmin = S[k * 4 + 1]; }
  let kmax = 0, ksum = 0, sun = 0; for (let k = 0; k < K.length; k += 4) { kmax = Math.max(kmax, K[k]); ksum += K[k]; sun += K[k + 1]; }
  return { meanDepth_mm: +(vol / (n * n) * 1000).toFixed(2), wetMean: +(wetSum / (n * n)).toFixed(3), over12mm: +(c1 / (n * n)).toFixed(3), over10cm: +(c10 / (n * n)).toFixed(3), over50cm: +(c50 / (n * n)).toFixed(3), maxDepth: +mx.toFixed(2),
    iceMean_mm: +(ice / (n * n) * 1000).toFixed(2), iceCells: +(iceCells / (n * n)).toFixed(3), snowMean_mm: +(snow / (n * n) * 1000).toFixed(2), Tmean: +(tmean / (n * n)).toFixed(1), Tmin: +tmin.toFixed(1), Kmax: +kmax.toFixed(5), Kmean: +(ksum / (K.length / 4)).toFixed(5), sunMean: +(sun / (K.length / 4)).toFixed(3) };
};
const out = { place: g.map.meta.id, n, rate, R, kind, before: await stats() };
h.brush(0, { kind, x: R > 5000 ? g.map.size / 2 : sx, z: R > 5000 ? g.map.size / 2 : sz, r: R, s: rate, mode: +(q.get('mode') || 0), last: +(q.get('last') || 1) });
const t0 = performance.now();
for (let i = 0; i < steps; i += 60) { await h.run(Math.min(60, steps - i)); out['t' + Math.min(steps, i + 60)] = await stats(); }
out.secPerStep = +((performance.now() - t0) / 1000 / steps).toFixed(2);
out.census = g.engine.sim.tileCensus ? { ...g.engine.sim.tileCensus() } : null;
if (q.has('shot')) { await h.stand(sx, sz, g.map.meta.startYaw || 0, 0.12, 8); await h.shot('rain'); }
h.clearBrushes();
if (q.has('after')) { await h.run(+q.get('after')); out.after = await stats(); }
return out;
```

## Checked

In the replayed worktree (6b1662a plus the patch), with node_modules linked from the main checkout:
- `DIST=... node tools/build.mjs`: "build 447 (6b1662a+) main.NFIFI63Z.js 1134 kB mapgen.worker.GB7HF6SI.js 215 kB".
- flight: exit 0, 59 PASS, 0 FAIL, "all passed".
- powers: exit 0, 164 PASS, 0 FAIL, "all passed" (sizes along the slider: 0: 4 m 0.1: 7 m 0.2: 15 m 0.3: 25 m
  0.4: 50 m 0.5: 90 m 0.6: 150 m 0.7: 300 m 0.8: 600 m 0.9: 1100 m 0.95: whole map 1: whole map).
- governor: exit 0, 72 PASS, 0 FAIL.
- lod: exit 0, "all passed".
- makerect: exit 0, "756 cases, 238.9 MB compared; byte-identical for every field".
- cloud-forms: exit 0, "all passed {"march":[44312,46018,3],"shadow":[18058,19566,2]}".
- tools/tests/wide-water-ice.js and tools/tests/rest-ab.js are page tests for tools/phys.cjs (a browser), not node
  tests: not run. Both parse as async function bodies (checked with new Function).
- No shader was compiled here (the build bundles; the WGSL change in SKY2D was compiled only in the session's own
  experiment and picture runs, which ran without a reported error: "sampled textures per shader: adapter 16, device
  16, used 16", exit 0).

## Check

A second agent checked this package on 2026-12-04, without trusting it.

- Applies: yes. In a fresh worktree at 6b1662a, `git apply --index wide-water-ice.patch` applied cleanly. It changed
  src/game/powers.js and tools/tests/rest-ab.js and added tools/tests/wide-water-ice.js. In a second worktree at
  e0f4655, `wide-water-ice-from-e0f4655.patch` also applied cleanly (6 files, +212 -27). Both give the same index,
  file for file (`git ls-files -s` identical).
- Builds: yes. `DIST=... node tools/build.mjs` printed "build 447 (6b1662a+)  main.NFIFI63Z.js 1134 kB
  mapgen.worker.GB7HF6SI.js 215 kB".
- Tests: all pass. flight, powers, governor, lod, makerect (756 cases, byte-identical) and cloud-forms all passed.
  The two browser test files in the patch cannot be checked with `node --check`, because, like every
  tools/tests/*.js browser script, each is an async function body that ends in a top-level `return`. Both compile
  as an AsyncFunction body with parameters g and h. They were not run, because the rules forbid starting a browser.
- Confirmed against the transcript (the last 100 assistant events, plus the pages back to 03:24:26). These are the
  five changes the session made after its push, and each is in the patch exactly:
  1. 03:25:26 Write of tools/tests/wide-water-ice.js. Undoing the 03:28:34 edits on the patched file gives back the
     Write's content. Its distinctive lines (pulses, stats with rainAtAim_mm_s, census rainDrops/snowFlakes, the
     reset with resetSky) are all present.
  2. 03:27:15 rest-ab.js: four scenarios skyRain, skyRainAll, flood and wideIce after `shift`. These are in the patch
     exactly.
  3. 03:27:41 powers.js: a released Rain (charge > 0.15) leaves a 3 s kind-7 `_pulse` that eases off, placed before
     the TIME release branch. This is in the patch exactly.
  4. 03:28:34 wide-water-ice.js: the held/slid form is at full charge at once (heldMs = 3000, 12 frames, then
     `h.run` for the rest of the hold). This is in the patch.
  5. Same edit: the after-run steps the powers for at most 150 frames, then runs the fields alone, and the comment
     reads "held at full (3)". This is in the patch.
  After 03:28:34 the session only listed files, waited for its two phys.cjs picture runs, and was cut off at 03:39:01
  by the usage limit. It wrote no other file. No file it wrote is missing from the patch.
- Corrected: nothing. The patches are unchanged.
- Still missing (as NOTES.md says above): the pictures pw-heldwhole.png and pi-heldwhole.png and the results of
  the held300 runs (/tmp/claude-0/s/837988333354/scratchpad/p1/ in the lost container). They were never viewed and
  cannot be recovered. Neither the rest-ab scenarios nor tools/tests/wide-water-ice.js has ever been run to
  completion with a result anyone has seen.
