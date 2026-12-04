# ground-grass (round-5 physics ports 1-5)

Branch ccr-b27f577a-uc4k9k-ground-grass, from the development branch at 78de92f (build 509). Plan:
tools/workflows/r5-prompts/ground-grass.txt. No salvage folder exists for this package (it is new), so restart.txt's
recovery steps do not apply.

Timing method: tools/tests/stage-times.js (new, committed) hooks the game's own GPU timestamp timer and reports the
median and minimum ms of every stage and pass over N drawn frames, on the software GPU. Old build served from a copy
on port 8081, new on 8080; same URL, run one after the other.

## Port 1. Grass gusts near the eye
Built as written: floraLeanNear in FLORA after floraLean; flowersNear (so FLOWERS_NEAR and GIANTS_NEAR) and
GRASS_NEAR use it; painted.js keeps floraLean.

My own check of the recipe's numbers (value noise as flNoise, numpy, 4000^2 samples): old factor mean 0.860, sd 0.216,
calm 3.2 %, gust 3.2 %; new mean 0.845 (-1.7 %), sd 0.515, calm 37.7 %, gust 26.3 %, p5-p95 0.35-1.82. The 0.95 cap
lowers the mean lean by 0.6 % at 13 m/s, 3.9 % at 16, 11.9 % at 25. Agrees with the plan.

## Port 4. Smooth shores (unit test first)
tools/tests/shore.test.mjs ports shoreLevel and the vertex/fragment combination to JS and pushes the edge through
real triangles (each square split on its rising diagonal) of 0.5, 1, 2 and 4 m over 3 m cells, with D stored as f16.
The edge is where the drawn depth falls to 2 mm (the outermost trace that smoothstep(0.002, 0.025) draws); measuring
at 1 cm instead shifts it 0.33 m down a 3 % bank by itself, which is the threshold, not the method. Two truths:
where the drawn ground (the triangles) meets the level, and where the cells' bilinear ground does.

| case | old: mean / max / peak-to-peak (m) | new, vs drawn ground | new, vs bilinear ground (2 m / 4 m pieces) |
|---|---|---|---|
| ponds r 22, 40, 58 | 1.37-1.57 / 2.5-2.9 / 2.4-2.8 | within 0.03 | 0.20, 0.07, 0.05 / 0.69, 0.34, 0.19 |
| banks 20 and 37 deg, slope 0.03 | 1.33-1.43 / 2.1-2.2 / 2.0-2.1 | 0.07 | 0.07 |
| banks, slope 0.1 | 1.65-1.82 / 2.7-2.9 / 2.6 | 0.03 | 0.03 |
| banks, slope 0.2 | 1.74-1.93 / 2.9-3.1 / 2.8-2.9 | 0.02 | 0.02 |

On 4 m pieces round a small pond the water meets the drawn ground exactly; the drawn ground itself is up to 0.7 m off
the bilinear ground's contour there (the triangles' own error, the same today), so that row is reported, not asserted.

Correction to the plan's test line "a sheet sloping 2 cm per cell gives plain bilinear": with the recipe's 2-4 cm
window it does not. A sheet sloping 2 or 4 cm per cell along x still reads as level (y = 1), and the drawn depth then
differs from the bilinear one by at most 0.63 / 1.25 cm, which nobody can see; from 8 cm per cell it is plain
bilinear (y = 0). I kept the recipe and assert those figures instead. A dry cell below the level gives y = 0, and
bone-dry corners (0, 0, 1), as designed.

### Port 1 results (tools/tests/grass-gusts.js, prairie start, wind 5.6, 2.0; 28,663 clumps)
| | calm (< 0.55 x mean) | gusting (> 1.45 x mean) | mean lean | p5 / p50 / p95 | max |
|---|---|---|---|---|---|
| old (509) | 2.6 % | 1.4 % | 0.221 | 0.134 / 0.221 / 0.302 | 0.36 |
| new | 33.7 % | 29.1 % | 0.233 (+5.5 %) | 0.084 / 0.199 / 0.440 | 0.46 |

- The shares land on the plan's 35-40 % and 25-30 % (calm a little under: local wind varies over the square).
- The mean is +5.5 %, just past the plan's 5 %: the median falls (0.221 -> 0.199) and the gusts pull the mean up.
  My numpy check of the bare formula gave -1.7 %, so the rest is how the noise falls on this square. Left as is (tuning
  the 0.35 floor down to 0.33 would bring it in, but the plan's figures were set on views, and nothing looks too bent).
- The plan's "maximum about 0.86" is the storm figure: at 5.9 m/s (1 - exp(-0.06 sp)) = 0.30, so the largest lean is
  0.30 x 1.82 x 0.9 = 0.49; the cap (0.95) binds only above about 13 m/s. Measured 0.46. No NaN.
- Pictures: notes/ground-grass/p1-prairie-start-old.jpg / -new.jpg: paler bowed swathes with more upright grass
  between them; far grass unchanged.

## Port 2. Footprints and trails that fade as designed
Built as written (the merge kept wide-water-ice's `max(..., 0.0)` on the tread line; the store guard composes).
tools/tests/fine-fade.js (prairie, calm and dry: local wind 4.1 m/s, every stage but wind and fine detail off):

| | after 300 steps: tread / brushed | after 900: tread / brushed |
|---|---|---|
| old (509) | 1.000 / 0.854 | 1.000 / 0.659 |
| new | 0.962 / 0.897 | 0.891 / 0.717 |
| plan | 0.961 / 0.895 | 0.887 / 0.717 |

The software GPU rounds stores to nearest: on it the old prints never fade and the grass trail sticks at 0.659 for
good, exactly as the plan foresaw. The new build follows the design's curves.

### Timings, ports 1 and 2 (software GPU, prairie start, 40 drawn frames, each build alone; median / min ms a run)
| stage | 509 | + port 1 | + port 2 |
|---|---|---|---|
| grass near | 9.24 / 7.55 | 9.51 / 7.85 (+2.9 %) | 9.09 / 7.35 |
| flowers near | 7.37 / 5.67 | 7.38 / 5.82 (+0.2 %) | 7.04 / 5.70 |
| giants near | 3.43 / 2.70 | 3.44 / 2.82 | 3.34 / 2.82 |
| fine detail | 20.88 / 15.80 | 20.85 / 15.85 | 22.03 / 17.99 (+5.7 % / +13.5 %) |
Stages nobody touched moved by -14 % .. +9 % between the same runs (gravity, light, flowers), so port 1 is within
noise. Port 2's fine detail is at the edge of it on the median and past it on the minimum: a warning, re-timed below.
(An early run made with two browsers at once read every stage about 2x and was thrown away: time alone.)

## Port 3. Grass parted along the trail
Built as written (central differences, k = 0.8, fade-in 0.9-1.25 m from the foot, gated on tr > 0).
tools/tests/grass-trail.js in the lab's belt of tall grass, calm air, three 20 m walks (east, 45 deg, west), read 30
steps after the feet left; banks = clumps 0.15-0.5 m off the line within 6 m of its middle:

| walk | clumps (+ / -) | old: lean out | new: lean out, mean (+ / -) | new medians (+ / -) | longest |
|---|---|---|---|---|---|
| east | 22 / 22 | 0.000 | 0.381 (0.389 / 0.373) | 0.476 / 0.497 | 0.78 |
| 45 deg | 19 / 22 | 0.000 | 0.456 (0.477 / 0.437) | 0.527 / 0.515 | 0.77 |
| west | 25 / 13 | 0.000 | 0.423 (0.438 / 0.395) | 0.450 / 0.523 | 0.78 |

No NaN. The push is larger than the plan's "a fifth to a third of the height" because the test's air is calm: in wind
the clump's own lean adds to it (and the trail halves the wind's part). Both sides agree within 11 % on the mean.
Pictures: notes/ground-grass/p3-lab-trail-old.jpg / -new.jpg, looking back along the east walk: the walked strip
reads as a lane parted to both sides instead of a lowered strip strewn at random.
(The test's first form read nothing on two walks: the grass square follows the eye only on drawn frames, and only
switches on then; it now draws two frames at the trail's end before it reads.)

### Port 2 re-timed (fine detail, two alternating pairs, each build alone; median / min ms)
port 1 only: 20.55 / 17.22 and 20.03 / 15.45; with port 2: 21.93 / 17.44 and 21.64 / 17.21. A steady +6 % on the
median (+1.2 ms on the software GPU's 21 ms), little on the minimum. Scaled to the phone's 0.09 ms that is about
+0.005 ms, inside the plan's expected +0.002..0.02. Accepted; the phone's Quick check should show 'fine detail'
within noise of before. (Where the window is untouched both guards fail at two compares; the cost is likely the
larger shader, the two pcg calls being compiled in.)

### Port 4 in the game: a correction to the recipe (the dry-hollow flood)
The first pictures (prairie pond60) showed the edge smoothed but with light-green dashes outside it, beyond where
the old edge was. Reading the fields round the pond (a scratch probe): of 189 rim blocks, 41 dry cells lie 0.7 cm to
59 cm (median 9 cm) below the pond's level: the map fills a pond only out to 1.3 r (prairie-world.js pondApply), so
lower ground beyond that stays dry. The recipe's bone-dry corners (z = 1) take their wet neighbours' level, and in
the fragment the ratio x/y of a triangle with one wet corner is that level: the hollow was drawn as up to 0.5 m of
water. (The recipe's `under` guard sets y = 0 only in the blocks that touch the hollow, not in the all-dry blocks
beyond, and where it does act it brings the old jagged band back, as dashes.)

The fix, kept small: the drawn depth is never more than the cells' own bilinear depth, at the vertex
(`min(L - h, depth)`) and per pixel (`min(lvl, Vw.w)`). At rest this never binds: across a rim the cells' bilinear
depth is at least the level's (a dry cell reads 0 where the level would read below 0), so the smooth edge is exactly
as before (the unit test's edges are identical to the digit). In a dry hollow it holds the water to what the cells
hold. With that cap the `under` guard is no longer needed and was removed (it only brought the old band back). The
unit test gained a case with dry ground below the level right at the rim: without the cap 591 of 40,000 points draw
water where the cells hold none (up to 46 cm deep); with it none.
Pictures after the fix (views-water, prairie): notes/ground-grass/p4-pond60-rim-old.jpg / -new.jpg (the pond from 60 m,
cropped at full size): the rim follows a smoother curve with fewer saw-teeth, the water no longer reaches up the bank,
and the dashes are gone. creek300: the one-cell creek is drawn narrower, at its true width, and from 300 m it reads a
little broken in places (the plan foresaw this); the coordinator may want the owner's eye on it.

### Port 4 costs (counts; the software GPU cannot time it)
The software GPU's timestamps on render passes read 0 ('pass: picture' is 0.000 in every run above), so the terrain
pass cannot be timed here; the phone's Quick check ('pass: terrain') is the judge. Counts: the vertex stage gains 8
textureLoads (the four cells fieldBilinear already read, so cache-hot) and about 40 ALU, only on pieces of 4 m and
less inside the window; the bone-dry test returns after the 4 depth loads for most of the land. The fragment stage
gains no load, one vec3 interpolant, one min and a few ALU, and stays at 16 sampled textures (nothing new bound).

## Port 5. Water cuts bare rock
Built as written: the water brush test folded into GROUND's fire-and-ice loop (`pourNear`), the cut after the growth
line, KR = 0.006, key 65u; src/gpu/sim.js's `marks` line gains `|| anyWater === 1` (and its comment and the struct's
rest note say why).

tools/tests/rock-cut.js (prairie, a bare slope of 0.27 by the player, pour kind 3 r 8 s 3 held 900 steps, the stages
that do not matter off): PASS.
- 60 steps with no brush first: G unchanged (0 cells).
- The pour: 1,303 cells cut, the deepest to the 1.5 m cap within the 900 steps (30 s), the farthest 88 m down the flow;
  no new pit, no neighbours more than 3.6 m apart, nothing cut beyond the pour's reach (r + 90 m).
- A whole-map surge (r 1500) for 150 steps: nothing cut beyond 374 m from the aim (limit 390).
- Rewind (kind 16, mode 2, r 60) for 60 steps: the sum of the cut over the map 733 -> 355 m (filling back).
Not yet in that test (left to rest-ab and later runs): the desert's sand cover, sim.shift, a creek 1 km off.

## Adversarial review of my own diff (one agent, read-only) and what I did
It found nothing serious: no WGSL scope, uniformity, NaN or range fault; port 5 never cuts while the marks rest (a
cut needs a kind-3 brush, which wakes them); the port 4 deviation can only trim water compared with today. Acted on:
- Port 2, risk on the phone: with an approximate log2 just under a power of two, dither16's step can double and a
  fading value round up past what was stored (a one-step rise, flicker). Now a fade is never stored above f0
  (`if (tread <= f0.x) { treadS = min(treadS, f0.x); }`, the same for brushed). Two ALU, no load (f0 is loaded).
- Port 4: in a world the shore weight dropped to 0 in one vertex step at the start of the 64 m blend band; it now
  fades with (1 - wb).
- Tests: rock-cut.js now really checks that nothing under 0.3 m of sand is cut (its header claimed it, the code did
  not); grass-gusts.js now passes or fails (calm > 25 %, gusting > 18 %; before port 1 about 3 % and 1-3 %); the
  rock-cut "no brush" step is labelled a sanity check (rest on/off agreement is rest-ab's).
Noted, not changed: a standing player's brushed stamp is re-dithered each frame and flips between two adjacent f16
values (invisible, and port 3 ignores clumps within 0.9 m of the foot); water sloping up to 4 cm per cell counts as
level (see port 4 above: the cap keeps it within about 1 cm); shoreLevel loads the 4 depth texels fieldBilinear just
read and outsideBy twice (cache-hot; sharing them would mean restructuring fieldBilinear, not worth the risk now).

## Checks on the whole package (build 563 unless said)
- Unit: flight, powers, governor, lod, makerect, storm, shore: all pass; bench-costs ALL PASS (27 bytes of garbage a
  frame); move-harness --check byte-identical, no pipelines made in moves.
- no-compile (prairie, build 558: all five ports; the review fixes since change no pipeline): PASS, 0 creations at
  every level of every knob.
- Rehearsals: bench-dry check in prairie, snow and desert: errors: none.
- rest-ab, prairie, sched 2 (build 558): all 21 scenarios "same", among them water, pond, rim, rewind, sched, shift and
  wide-water-ice's flood, skyRain, skyRainAll and wideIce. Desert sched 0 and snow sched 1: see below.
- fine-fade on 563 (after the review's clamp): same figures as before, PASS.
- Not run (time): rest-ab on lab and on every place at every level (12 runs of about 45 min); still-ab old vs new;
  lab-storm, flowers-live, views-snow/desert; rock-cut in the desert and with sim.shift; the rain-onset frames for
  port 4; erode/water/powers-phys/level/interact/world-keep re-baselines; 'sim: ground state' timing while pouring.

## What the owner's Quick check should show
- 'grass near', 'flowers near': as before (ports 1 and 3 within noise on the software GPU).
- 'fine detail': as before or a hair more (+6 % of 0.09 ms, about +0.005 ms).
- 'pass: terrain': at most about +0.05 ms (not measurable here).
- 'sim: ground state': idle unchanged; while the Water power is held the marks stop resting, so about +0.6 ms a ground
  run (about +0.15 ms a frame at schedule level 2, +0.3 at level 1); bench scenes that pour read about 0.15 ms higher
  in 'ground state': that is this, not a regression.

## Risks for the phone
- Port 5 adds a branch to GROUND's fire-and-ice loop (one compare per brush, a smoothstep only for kind 3) and a
  guarded block after the growth line: GROUND is a hot stage; time it on the phone idle and while pouring.
- Port 4 runs in the binning pass too (it feeds the position): 8 cache-hot loads per vertex on near pieces.
- Port 2's dither relies on log2; the clamp keeps a fade from ever rising, so the worst is a fade step half or twice
  as big at a power of two.

## For the coordinator at the merge
- FINE's store block (ports 2) sits right under water-look's rain lines; painted.js's fragment `depth` (port 4) sits 6
  lines above water-look's fine-window reads; both are separate hunks. Re-time FINE and the picture after both land.
- GROUND (port 5) is about 70 lines below bloom's edit; the Sword shares E.y (its floors are above 1.5 m: never cut;
  its scar marker can only deepen). Re-run rest-ab after the Sword and this branch have both landed.
- Port 4 deviates from the plan's recipe on purpose (the min against the cells' depth; `under` removed; the shore
  weight fades with the world blend): see "Port 4 in the game".
- The creek from 300 m reads narrower and a little broken: worth the owner's eye.
- KR = 0.006 (port 5): the cut reaches 1.5 m in about 30 s of a strong pour on a 0.27 slope; tune 0.003-0.01 by the
  phone's pictures if the owner finds it too fast.

## After the independent review (coordinator, 4af7c0f)
MAJOR, port 4, fixed: one-cell running creeks lost their water near the eye (a bare bed with beads or a thread,
then a width jump where the shore weight faded out). In a block with one wet cell the level is "sure" (off = 0), and
the level meets the creek's banks within about 0.15 m of the cell's axis. Fix, a flow gate:
- vertex (shoreLevel): one more load, the velocity of the deepest of the block's four cells, after the bone-dry
  return; y *= 1 - smoothstep(0.05, 0.2, speed);
- fragment: the shore weight fades by the same curve of the speed it already samples (Vw.xy);
- and where no corner of a triangle knows a level (all its wet corners running), the pixel keeps the cells' depth
  instead of the level-or-nothing (round a creek a bone-dry corner's z = 1 would otherwise still trim it from the
  dry side).
- **Outside my files, one character**: src/gpu/engine.js's terrain layout, binding 10 (the water velocity) 'f' ->
  'vf', so the vertex stage may read it (its own commit). The vertex stage then reads 5 sampled textures (limit 16);
  the fragment stays at 16.
- shore.test.mjs gained the case: a running creek one cell wide (banks 0.3 m up, 0.15 m deep, 0.6 m/s) is drawn as
  the cells draw it, 6.0 m of trace on 0.5/1/2/4 m pieces (exactly the bilinear depth); the same creek still is drawn
  2.9 m wide (a still pool meets its banks). Ponds' edges unchanged; all cases pass.
- Pictures: notes/ground-grass/p4-creek40-old-before-after.jpg (left 509, middle before this fix, right after: the
  ribbon is back) and p4-pond60-outlet-old-before-after.jpg (the outlet's first stretch whole again, the rim still
  smoother than 509's).
- Cost: one more load per near vertex in a wet block (the reviewer's count: near-vertex loads 8 -> 12 on dry blocks,
  17 on wet ones with this). It also runs in the binning pass; the phone's 'pass: terrain' will judge it.
MINOR, port 5, a known effect (not gated): the cut has no gate for houses or village paths. GROUND has no village
data bound (villageAt lives in the plants' stages, through a buffer), and no binding may be added; a pour held on a
house cuts the ground under it (9 cells by up to 0.22 m in 150 steps in the reviewer's run; to 1.5 m if held long),
and the house stays where it was, so it can stand over a ditch. Rewind or Reset fills it back.

## Where I stopped (paused by the coordinator: the owner cut cloud sessions to two)
Head: see the last commit on ccr-b27f577a-uc4k9k-ground-grass. Build 571 is the tree as it stands.
- Creek major (port 4 flow gate): DONE and tested. Unit test (shore.test.mjs, running-creek case) passes; built and
  drawn in the browser (creek40 and pond60, before/after pictures in notes/ground-grass/); it compiled and the ribbon
  and the outlet are back. Unit tests all pass on 571.
  NOT yet re-run on 571 (the step left): no-compile (prairie), and the three rehearsals `node tools/bench-dry.cjs
  check` with "", "&benchplace=snow", "&benchplace=desert". Expect them unchanged: the change adds no pipeline,
  texture or binding (binding 10's visibility changed in engine.js, which only alters the layout at load).
- House / rock-cut minor (port 5): written up as a known effect (notes above), not gated: GROUND has no village data
  bound and no binding may be added. Nothing half-done.
- rest-ab: prairie sched 2 (build 558) all 21 same; snow sched 1 (build 563) all same; desert sched 0 was cut off by
  the pause (killed, no result). Not run: lab, and the other place/level pairs. Re-run after the Sword lands.
- Still not done (as in the report): still-ab old vs new; rock-cut in the desert and across sim.shift; port 4's
  rain-onset frames; the re-baselines of erode, water, powers-phys, level, interact, world-keep; 'sim: ground state'
  timing while pouring.
