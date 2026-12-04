# Salvage of the round-5 package `bloom`

Session session_01R5Bri1pBz57nn2YgCEmmG1, branch ccr-b27f577a-uc4k9k-bloom (never pushed), brief
tools/workflows/r5-prompts/bloom.txt (with common.txt). It ran from 03:05:34 to 03:42:34 UTC on 2026-12-04 and stopped
mid-turn at 03:42:35 on the usage limit (four limit lines in a row, then nothing). Start commit: e0f4655 (base.txt).

In short: the session had only got as far as the brief's first step, "see it as the owner does". It read the brief and
the growth code, wrote two picture scripts (the whole patch, 2 new files and 105 lines), took the "before" pictures of
Bloom held at 50 m (the largest size at e0f4655) in the prairie meadow, on a desert dune and on a snowfield, and had
desert and snow runs for more spots still going. It had not written down its findings, chosen a design, changed
any game code, written notes, committed or sent a message. Its reasoning is not in the record (the transcript holds
its thinking blocks empty), so nothing here says what it concluded unless it printed or wrote it.

## Job (as the session understood it)

Only its own progress lines show how it understood the job, and they follow the brief's first step to the letter:
- 03:06:50 "Reading the brief and the growth code is done; next I'm starting the game locally and taking the "before"
  pictures of Bloom at its largest size in the three places."
- 03:09:32 "Spots found in all three places (meadow, village, shore, dunes, rock, dry lake, snowfield, ice). Now writing
  the script that holds Bloom at each and photographs it from the ground and from 100 m up."

The brief (read at 03:05:43): make Bloom (power 7, sim kind 9) more powerful (held, it brings everything to full growth
quickly: grass at full height, flowers thick and in full flower, the giant blooms where the place has them, burnt and
felled trees back, new growth where there was none); full bloom "even where plants shouldn't grow" (sand, rock, snow,
ice, dry lake beds, burnt ground, streets; not under water) by lifting what limits growth (`orig`, `kind`, `B`, `Gr`,
ground kinds, damp, snow cover in src/gpu/sim.js and src/gpu/wgsl/sim.js; the places' `bloom`/`bloomKind` maps); make it
look right at full size (variety, patches and gaps, a soft ragged edge and no round stamp, growth spreading outward,
plants that fit the place); `WIDE[BLOOM]` on so the slider reaches the whole map, with the cost of a window in full
bloom counted and kept playable (thin with distance or the governor); slid (Wild growth) and tapped (Burst of bloom)
follow (their reach is cut at LIMIT today). It owns the BLOOM branch of src/game/powers.js, `WIDE[BLOOM]`, its lines in
tools/tests/powers.test.mjs, the simulation's growth stages, how grown flowers and grass are drawn, the places' bloom
maps. Not the other powers' branches, not the clouds.

## Design

None chosen. The session stopped before writing down what was weak or weird, and before any design. Nothing in the
transcript fixes a figure or an interface.

What it read at e0f4655 that a design will start from (facts of the base code, quoted from its reads; what it made of
them is not recorded):
- src/game/powers.js: `LIMIT = 50` (line 59); `WIDE = [true, false, ...]` (line 63: only the wind is wide); the BLOOM
  branch (lines 468-470): slid = 'Wild growth', a strip `len = Math.min(R * 2, LIMIT)` ahead, brush radius
  `Math.max(2, R * 0.35)`, kind 9, strength `0.1 + 0.9 * ch`, mode 1; held still = 'Bloom', radius R, kind 9, strength
  `0.1 + 0.9 * ch`, mode 0. Tapped (line 539): `this._pulse(0.7, mx, mz, R, 9, 0, 0, f, 2, ay, 1)`, 'Burst of bloom'.
- src/gpu/wgsl/sim.js: `growAt(q)` (line 342) sums `b.d.z * areaOf(strokeDist(b, q), b.p.z)` over brushes of kind 9 ("round
  over its area"). The flowers stage (lines ~1934-2004): comment "bloom grows flowers and grass wherever it is cast (on
  any ground but water, ice and bare rock)"; `soil = (1.0 - smoothstep(0.05, 0.3, v.w + v.z)) * step(0.02, s.z + orig.w +
  bloom)`; under bloom `k = min(1.0, dt * bloom * 1.2 * thrive) * soil; grow = mix(grow, max(grow, max(orig.z, 0.85)), k)`
  (so flowers are pushed toward 0.85 or the as-built value, whichever is more). The ground-state stage (lines
  ~1266-1275): under bloom fuel goes toward `max(orig.x, 0.7 * soil)`, the crowns toward the as-built `orig.y` (not while
  burning), char weathers, the ground gets wetter (`wet + grow * dt * 0.06`); line 1347: growth stands flattened
  plants up and brings back torn-out trees (`flat`, `taken`, `crack` decay). Particles: bloom raises motes (line 1693,
  `motes += f * b.d.z * 0.1`; sparks with an own number of a third to two thirds are bloom's, they "rise slowly and
  glow a while").
- src/gpu/sim.js: `B` (flowers: thickness, petals, scorch, frost) and `Gr` (grass height now) are kept fields; `tOrig`
  ('as built': fuel, crowns, flowers, grass; never changes); `tKind` (r: kind of flower, g: grass height as grown, b:
  damp; from `map.bloomKind`, `map.tall`, `map.damp`); `hasFlowers = true` ("flowers can be grown anywhere now"); the
  'flowers' stage is in ALWAYS at [4, 3] (every 4th step); line 771 sets the `mBloom` flag (SIM_MORE + 2) when any
  kind-9 brush is on.
- src/gpu/flowers.js line 449 reads kind-9 brushes (`markGrown`: the coarse map of where bloom worked, so the near
  squares draw flowers and grass there); src/gpu/plants.js (trees: `burnt` from char and canopy, `felled` from flat,
  `taken` torn out); src/gpu/engine.js lines 121-146: every place has flower colours (`meta.flowers`, defaults
  `[[1.0, 0.72, 0.10], [0.80, 0.16, 0.50], [0.98, 0.93, 0.78]]`) and grass colours (`meta.grass`); the terrain shader
  reads `tGr` (painted.js binding 19).
- NOTES.md line 623: "The desert and the snow mountain have no flowers any more (no `bloom`, no `bloomKind`, no
  `meta.flowers`...)" (an older note: bloom-spots.js found `meta.flowers` true but `bloom`, `bloomKind` and `tall` absent
  in the desert and the snow at e0f4655).

## Built

No game code was changed. Two new picture scripts (run through tools/phys.cjs in a browser), both in the patch:

### tools/tests/bloom-spots.js (new, 40 lines; written 03:07:35)
Finds spots to try Bloom on, nearest the start, by what the map holds there, and prints window coordinates.
`node tools/phys.cjs tools/tests/bloom-spots.js --url "?place=desert&nogov"`.
- `tests`: one test per ground kind on the map's CPU arrays (`layers` L, `soil` S, `paint` P, `ice` I, `tall` T, `bloom`
  B): dune (sand > 1.5), thinSand, rock (paint.r > 220, no sand, snow or water), gravel (paint.g > 200), mud (paint.b > 200, no water), snow
  (snow layer > 0.6, no ice), ice (> 0.25), water, bare (dry bare soil, no rock paint, no tall grass), meadow
  (bloom > 180), trees (soil.w > 0.6).
- For each: the count of cells, and the nearest cell more than 25 m from the start whose neighbours 4 cells off pass
  too (a patch, not a speck), with its distance and slope (`flat`).
- The water's edge nearest the start (a dry cell with deep water 3 cells off); the three nearest villages
  (`g.folk.villages`, window coordinates, on/off); `meta` (has flowers, grass colours, bloom/tall/kind maps, air temp).

### tools/tests/bloom-views.js (new, 65 lines; written 03:09:56, edited 03:24:33)
Pictures of Bloom as the owner casts it, held at full for a while at a spot, seen from the ground and from 100 m
up, with what the fields hold there afterwards.
`node tools/phys.cjs tools/tests/bloom-views.js --url "?place=desert&nogov&spots=dune,764,2276;rock,710,2231" --out shots/bloom.png --w 1204 --h 540`.
URL switches: `spots=name,x,z[,burn];...` (window metres; `burn` burns the spot with Fire first: 50 steps at area 0.75,
then 130 steps), `hold` (steps held, default 180), `area` (the size slider, default 1), `form=held|slid|tap`, `dist`
(how far ahead of the player the aim is, default 30), `high` (height of the second picture, default 100), `whole` (the
player stands on the spot), `after` (steps after letting go, default 20), `yaw` (default 0.785), `noground`, `nohigh`,
`nofigure`, `burnshot`; added by the edit: `warm=0` and `sched=k`.
- `cast(sel, x, z, steps, dir, a)`: drives `g.powers.update` (Powers) directly with a held thumb at the aim, one
  simulated step per update, then releases and runs `after` idle steps. After the edit: unless `warm=0`, the thumb
  is first held for 80 updates (about 2.7 s) without stepping the world, so the simulated hold is at full charge
  from its first step ("the charge builds over two seconds").
- `still(name)`: a picture with Powers.update stubbed out (so the picture does not cast).
- `fields(x, z, r)`: reads B, Gr, S, X back and gives over a disc: mean flowers (B.x), grass (Gr.x), fuel (S.z), crowns
  (X.y), the share of cells with flowers > 0.5 and grass > 0.5, and temp and wetness at the centre.
- Per spot: `sim.reset()`, `E.flowers.clearGrown()`, `P.reset()`; stand `dist` m back along `yaw`; optional burn;
  `before` fields (20 m); the cast (held, slid north, or a tap then `hold` idle steps); `msPerStep`; `after` (20 m) and
  `rim` (min(60, 1.2 x the ring)) fields; the form's name and ring radius; a ground picture with triangle and draw counts
  (all, and the flowers'); a picture from `high` m up, looking down at the spot (before the edit: 70 m back, pitch
  0.75; after it: 45 m back, pitch 0.95), with counts.
- The edit also made the start `g.pause(true); if (prm.has('sched')) sim.setSchedule(+prm.get('sched')); await h.run(12);`
  (was `await h.run(20)`).

## Measured

All on the software GPU in the session's container (no phone timings), base code e0f4655 (build 445).

Spots found by bloom-spots.js (window metres; [x, z, distance from start, slope] or [x, z, distance]):
- Prairie (start 1536,1560): meadow 1553,1580 (26 m); water's edge 1490,1859 (302 m); rock 1160,1661 (390 m); villages
  1681,1599 (150 m, on), 637,1022 (1048 m, on); bare soil: 11 cells, no patch; sand, snow, ice, mud: none. Maps: bloom,
  tall, kind all present; air 24 °C.
- Desert (start 734,2236): dune 764,2276 (49 m); rock 710,2231 (25 m, slope 1.35); thin sand 881,2297; gravel 1139,1844;
  mud (the dry lake) 2099,2411 (1376 m); water 860,2111; water's edge 848,2123 (161 m); bare 1154,1889; trees
  761,2171; village 645,2068 (190 m, on). No bloom, tall or kind map; meta.flowers present; air 33 °C.
- Snow (start 1404,1716): snowfield 1430,1715 (26 m); rock 1595,1703 (191 m, slope 1.21); gravel 1499,1778; ice
  1505,1541 (202 m); trees 1418,1745; bare 884,2567; village 1298,1931 (240 m, on); no water edge. No bloom, tall or
  kind map; meta.flowers present; air 5 °C.

Prairie meadow, Bloom held at 50 m (ring 50, form "Bloom"), 120 steps held from no charge (the first script: the
2 s charge simulated within the hold), 20 after, default schedule, aim 30 m ahead (the only spot whose numbers were
printed):

| over the disc | flowers | grass | fuel | crowns | flowers > 0.5 | grass > 0.5 | temp | wet |
|---|---|---|---|---|---|---|---|---|
| 20 m, before | 0.72 | 0.31 | 0.33 | 0.04 | 1.00 | 0.00 | 24.3 | 0.16 |
| 20 m, after | 0.84 | 0.91 | 0.67 | 0.04 | 1.00 | 1.00 | 26.7 | 0.30 |
| 60 m, after (rim) | 0.71 | 0.61 | 0.49 | 0.04 | 0.93 | 0.54 | 26.7 | 0.30 |

Draws: from the ground 694,526 triangles in 76 draws, the flowers 237,568 triangles in 30 draws; from 100 m up
453,038 triangles in 44 draws. 2,362 ms per simulated step (with pictures, in that container).

Timing of the software GPU (scratch script time-steps.js below, prairie, 1204 x 540): ms per simulated step
schedule 0: 4,371; schedule 1: 2,132; schedule 2: 1,602; schedule 2 with a 50 m kind-9 brush on: 1,643; one drawn
frame (`h.show`): 5,550. It then ran the desert and snow pictures at `sched=2` (hold 90, after 8, warm on).

Pictures it took (1204 x 540) and looked at: prairie meadow, desert dune, snowfield, each from the ground and from 100 m
up. Recovered from the transcript and kept here as before-*.jpg (recompressed). Pictures made but never looked at and
now lost: desert rock and snow rock (ground and high); still running when it stopped: desert mud (dry lake) and
shore, snow ice and village. Their printed numbers (desert.txt, snow.txt) were never shown and are lost.

What the pictures show (this is the salvager's reading; the session's own reading is not in the record):
- From 100 m up, in all three places, the bloomed area is one round patch of the same pale, nearly white lime colour,
  brighter in the middle, with a speckled edge and the faint aim-ring arc round it. It looks like a disc laid on the
  land, the same on grass, sand and snow, and nothing like the place's flower colours (the prairie's own giant field
  beside it is a solid yellow).
- From the ground: the player stands in tall grass inside the area (yellow-green in the prairie, dry gold on the
  desert dune, dark olive between the spruces on the snowfield), with only a few small flowers low in it (blue and
  purple, pink in the snow). Many bright lime dots hang in the air over the area and up the dune's slope against
  the sky, and the middle distance glows pale lime. Whether the pale colour from above is mostly these dots (the
  glowing motes bloom raises) or the flowers' heads and grass tips is not certain from the pictures.
- The HUD in every picture shows "15 m" and the wind selected: the script drives Powers.update directly, so the HUD
  is not updated. The cast was Bloom at 50 m.

## Messages

None. It sent nothing to the coordinator or to any other session (no send_message call). Its only words were its
progress lines in its own chat, verbatim:
- 03:06:50 "Reading the brief and the growth code is done; next I'm starting the game locally and taking the "before" pictures of Bloom at its largest size in the three places."
- 03:09:32 "Spots found in all three places (meadow, village, shore, dunes, rock, dry lake, snowfield, ice). Now writing the script that holds Bloom at each and photographs it from the ground and from 100 m up."
- 03:18:22 "First run works (slow: about 2.4 s per simulated step here). Looking at the pictures now."
- 03:33:19 "Before-pictures are coming in (desert dune and snowfield so far); looking at them."

## Left to do

Everything after the first look. In the brief's order, as far as the transcript shows:
1. The step it was on when it stopped (03:42:34): reading who uses kind 9 and what limits growth (its last command
   grepped the JS for `kind === 9` and sim.js for `SIM_WORLD`/`SIM_REST`) while the desert and snow picture runs went
   on. Before that it had read the terrain shader's flower and grass painting (painted.js 225-295, 470-600, 640-910),
   the engine's flower and grass colours, the prairie's flower and grass layout (prairie.js 318-372), every reader of
   `Gr`, the trees' burnt/felled/torn-out code (plants.js) and the bloom motes (particles in sim.js).
2. Finish the before pictures: desert mud (dry lake) and shore, snow ice and village (and look at desert rock and snow
   rock again: they are lost); in the prairie the brief also asks for burnt ground (bloom-views.js has `,burn` for it),
   bare soil (bloom-spots found no patch of it in the prairie), a village street (village 1681,1599) and a lake shore
   (1490,1859). At `sched=2`, about 1.6 s per step plus about 5.5 s per picture in that container.
3. Write down what is weak and what looks weird, for both readings of "it looks weird when its full sized" (the area:
   a hard round edge, an even carpet, no variety, popping in; the plants once grown: size, shape, colour).
4. Design (common.txt suggests a design panel workflow before building), then build: stronger growth to full; growth
   on sand, rock, snow, ice, dry lake, burnt ground, streets (lift the limits in the flowers and ground-state stages and
   what the near squares and the terrain draw); variety, a ragged edge, outward spread, place-fitting kinds;
   `WIDE[BLOOM] = true` and the whole-map form; slid and tapped forms past LIMIT; the cost of a window in full bloom
   (draws, triangles, plant passes) with a governor knob or thinning by distance; its lines in powers.test.mjs.
5. After pictures of every form (held, slid, tapped) at 50 m, about 300 m, 1500 m and the whole map in the three places;
   `node tools/bench-dry.cjs costs` and the three rehearsals; unit tests; no-compile checks; notes/bloom.md with a
   handful of small pictures; merge the development branch; push; report to the coordinator.

## For other packages

Nothing in another package's code was found broken or changed. Useful to the other sessions:
- tools/tests/bloom-spots.js finds spots of each ground kind (dune, rock, gravel, mud, snow, ice, water's edge, bare
  soil, meadow, trees) and the nearest villages in any place: reusable for any power's pictures.
- For slow picture runs on the software GPU: `g.engine.sim.setSchedule(2)` cut a simulated step from 4.4 s to 1.6 s in
  its container (bloom-views.js takes `&sched=2`).
- Pictures driven through Powers.update directly show the HUD's own size and power (15 m, wind), not the cast.
- No change to what the sky is told (nothing for the clouds).

## Replay

The patch is complete and exact for what the session wrote into the repository:
- tools/tests/bloom-spots.js and tools/tests/bloom-views.js: written from the heredocs in its commands, byte for byte
  (quoted heredocs, so no shell expansion).
- The python edit of bloom-views.js (03:24:33): rerun as it was; each of its five `s.replace` targets was found exactly
  once and replaced (python's replace would have done nothing silently otherwise; checked before running).
- No Write, Edit, MultiEdit or NotebookEdit calls; no subagents or workflows; no git commit, merge, checkout or reset.
- Not redone (read-only, build, serve or picture commands): `git fetch --unshallow`, `npm ci`, `node tools/build.mjs`,
  `node tools/serve.mjs 8080 dist`, the bloom-spots and bloom-views picture runs, the timing run.
- Files written outside the repository, in its scratchpad (/tmp/claude-0/s/848903173377/scratchpad, gone with its
  container): before/spots-{prairie,desert,snow}.txt and before/prairie-meadow.txt (their content is under Measured);
  before/desert.txt and before/snow.txt (never printed: lost); before/*.png (the six it looked at are recovered here as
  before-*.jpg, recompressed as the transcript holds them, 1204 x 540; desert-rock and snow-rock pictures are lost);
  serve.log, t.png (nothing of note); time-steps.js, verbatim:

```js
g.pause(true); await h.run(8);
const out = {};
for (const k of [0, 1, 2]) { g.engine.sim.setSchedule(k); await h.run(8); const t = performance.now(); await h.run(16); out['sched' + k] = +((performance.now() - t) / 16).toFixed(0); }
h.brush(0, { kind: 9, x: g.map.meta.start[0], z: g.map.meta.start[1], r: 50, s: 1 });
await h.run(4); const t = performance.now(); await h.run(16); out.bloomSched2 = +((performance.now() - t) / 16).toFixed(0);
const t2 = performance.now(); await h.show(2); out.frame = +((performance.now() - t2) / 2).toFixed(0);
return out;
```
  (run as `timeout 600 node tools/phys.cjs $S/time-steps.js --url "?place=prairie&nogov" --w 1204 --h 540 --out $S/t.png`)

The picture runs as it started them, for repeating them:
- `node tools/phys.cjs tools/tests/bloom-views.js --url "?place=prairie&nogov&spots=meadow,1553,1580&hold=120" --out $B/prairie.png --w 1204 --h 540`
  (the first version of the script: no warm-up, default schedule)
- `node tools/phys.cjs tools/tests/bloom-views.js --url "?place=desert&nogov&sched=2&hold=90&after=8&spots=dune,764,2276;rock,716,2240;mud,2099,2411;shore,848,2123" --out $B/desert.png --w 1204 --h 540`
- `node tools/phys.cjs tools/tests/bloom-views.js --url "?place=snow&nogov&sched=2&hold=90&after=8&spots=snowfield,1430,1715;rock,1595,1703;ice,1505,1541;village,1298,1931" --out $B/snow.png --w 1204 --h 540`
  (each with `timeout 2400`, two at once). Note the desert rock spot it used, 716,2240, differs from the finder's 710,2231.

## Checked

In a detached worktree at e0f4655 with the patch applied (node_modules linked from the main checkout):
- `DIST=... node tools/build.mjs`: build 446 (e0f4655+), main.CN7Q4WRB.js 1131 kB, mapgen.worker.GB7HF6SI.js 215 kB (the
  same bundle hash as the session's build 445 at e0f4655: the patch touches no game code).
- flight.test.mjs: all passed (59 PASS). powers.test.mjs: all passed (141 PASS). governor.test.mjs: passed (72 PASS).
  lod.test.mjs: all passed. makerect.test.mjs: 756 cases byte-identical. cloud-forms.test.mjs: all passed.
- The session added no node test. Its two scripts are browser scripts for tools/phys.cjs (not run here: no browsers);
  both parse as the async function body phys.cjs wraps them in.
- `git apply --check` of bloom.patch passes on e0f4655.

## Check

A second agent checked this salvage on 2026-12-04, starting from a fresh detached worktree at e0f4655.

- Applies: yes. `git apply --index bloom.patch` ran cleanly at e0f4655. It adds exactly two files,
  tools/tests/bloom-spots.js and tools/tests/bloom-views.js.
- Builds: yes. `DIST=... node tools/build.mjs` printed "build 446 (e0f4655+)  main.CN7Q4WRB.js 1131 kB
  mapgen.worker.GB7HF6SI.js 215 kB", the same bundle hash recorded above.
- Tests: all six pass (flight, powers, governor, lod, makerect, cloud-forms).
- The two scripts: `node --check` rejects them with "Illegal return statement". That is expected, because they have a
  top-level `return`. Both parse without error as the body of an async function (`new AsyncFunction('g', src)`), which
  is how phys.cjs runs them. They were not run in a browser.
- What I confirmed against the transcript: I read every assistant page, back to the first event at 03:05:42, not just
  the last 100. The session made no Write, Edit or Agent calls. It wrote into the repository in three places only, and
  the patch holds all three:
  1. bloom-spots.js. The heredoc at 03:07:35, re-extracted from the transcript, is byte-identical to the patched file.
  2. bloom-views.js. The heredoc at 03:09:56 is the original version.
  3. The python edit of bloom-views.js at 03:24:33. I applied it to that heredoc text myself; each of its 5 targets
     occurred exactly once. The result is byte-identical to the patched file. Its five changes are all in the patch:
     the warm-up loop that holds the charge without stepping the world; `const warm = prm.get('warm') !== '0'`; the
     `&sched` switch calling `sim.setSchedule`; the high camera 45 m back at pitch 0.95 (it was 70 m and 0.75); and
     the updated comment for the high camera.
  The session's only other files were in its own scratch folder: time-steps.js, the before/*.png pictures and the
  *.txt outputs. Its `npm ci` and build wrote only node_modules and dist, which are not tracked.
- Corrected: nothing. The patch was not changed.
- Still missing, as stated above and outside the repository: the session's reasoning (its thinking blocks are empty),
  the contents of desert.txt and snow.txt, and the desert-rock and snow-rock pictures, along with any later pictures
  from the runs that were still going.
