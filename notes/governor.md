# Package `governor` (round 1, performance) — notes

Branch `ccr-b27f577a-uc4k9k-governor`, from `ccr-b27f577a-uc4k9k` at 08a1da8. Findings: gov-1, gov-3, gov-5, gov-6
(part c and per-place memory), gov-8, cpu-4, pic-10 (the knobs), sim-3 (the governor's half: the 16-reading mean;
moving `clockSlot` off water depth is sim-tiles' line 295).

## What changed

**src/core/governor.js**
- **Clock (gov-1, sim-3).** `lastRef` is the mean of the last 16 accepted readings of the reference stage (was a 0.7/0.3
  average); `ref = min(ref, lastRef)` once 16 are in (was a 0.02 creep on every dip). `clock` is now a getter
  (`min(1, ref/lastRef)`); `ref` stays a field. Both are what `measure` reads.
- **Held readings (gov-1 d).** A reading is held (not accepted) while the newest 4 readings are more than 25 % slower
  than the 4 before them *and* the rest of the GPU's work (busy minus the reference stage) grew by less than 0.4 of
  that. The time power and portals slow only that stage; a real clock drop slows every stage alike. The 1-3
  readings that began a hold are taken back. Not judged in the 8 frames after a knob changes. A hold longer than
  240 readings (8 s) is taken as a real change and the readings are accepted.
  - **Deviation from the plan** (which said "3 s medians of lastRef and busy"): with medians, the clock drop that
    follows a big saving (the phone clocks down once the load falls, and the rest of the work grows back to where
    it was) looked exactly like the time power. The test "start at 2.2 x the ceiling" read work 26-70 % too high for
    8 s and stepped the simulation down for nothing. The short before/after comparison tells the two apart.
  - Busy minus the stage is used rather than busy itself, so the rule does not depend on whether the stage's extra
    time counts as "busy unchanged" (the test runs both ways).
- **Cap guard (gov-1 d, DVFS lag).** A step-up trial never lowers the cap if a reading was held during it, or if the
  clock is under 0.85 of its highest in the last minute (`clockMax`, from 30-frame maxima). While the clock lags
  like that, a step-up that looks saturated is extended by 30 frames, at most twice. (Saturation outside a trial
  still lowers the cap: that is how heat is learned; the guard there broke the "hotter still" test.)
- **Review fixes (round 1).**
  1. Hold check blind spot: the check used to be off for 8 frames after every change, so a slowdown that began
     inside that window was accepted for good. Now, after a step down, the newest 4 readings are compared with the
     moment of the change. A clock drop keeps the ratio of the stage to the rest of the work (less the step's
     saving); a power slows only the stage, so it is held when the stage is 25 % slower and the rest/stage ratio fell
     below 0.75 of what it was. After a step up there is no window (the normal test is safe there). Only jumps keep a
     short window. Test 11b: the power starts 3 frames into a step-down trial. Pushed code: 5 false step-ups and a
     5.3 ms learned saving. Now: 0 step-ups, largest learned saving 0.86.
  2. Unsteady step-downs are no longer simply kept. One is kept only if work clearly fell; otherwise it is put back,
     nothing is learned, `uselessFor` is untouched, and that knob rests 3 s (doubling while this repeats, at most a
     minute) so the next step tries another knob instead of pumping this one. Test 13b (the -0.5 ms knob while
     looking about every 60/120 frames): the knob was down 2990 frames, now 160/64. Swinging round: 10 changes, work
     9.6, nothing learned.
  3. `saveLevels` saves a knob under trial at the level it came from. Loaded levels are clamped to [default,
     default+3]: a remembered level never makes the start more expensive.
  4. `window.__game.play` pauses the frame loop before loading (play() unpauses at the end).
- **Review fix (round 2, behaviour lens).** After an overload jump the jumped knob was blocked for the usual
  back-off (150+ frames). Its step costs were never learned, and the 0.5 ms first guess is pessimistic for
  resolution's low steps. So when a short overload ended, the spare capacity went to other knobs and resolution
  stayed at its floor. Now the jumped knob is blocked only for the judging window (4 + 12 + 30 frames). Until it is
  back at its level from before the jump, its step up may come once it fits under the step-down line (0.9 x
  ceiling), in its normal turn by look per ms. Test 15b (2 s of +12 ms after settling): pushed code: resolution
  stayed at 6 for the rest of the run. Now: back at 3 about 10 s after the overload ends; clouds' cheap step comes
  first by look per ms, and the simulation steps up only after resolution is back.
- **Context (gov-5).** `setContextSource(fn)`: once per update `fn(ctx)` fills one reused object `{above, x, z, yaw,
  casting, place}`; knobs may have a `context(ctx, knob)` hook. A work-judged trial is *unsteady* when, during it, the eye
  moved more than max(40 m, 0.5 x above), turned more than 30 degrees, or casting changed. Then nothing is learned and
  `uselessFor` is untouched.
  - Unsteady step-downs: see review fix 2 (put back unless work clearly fell, with a per-knob rest against pumping).
    The flight test shows that at 300 m and 30-77 m/s trials still conclude (8 conclusive, 0 unsteady).
- **Ranking (gov-3, gov-5).** Step-down picks the lowest `loss / max(gain, 0.05)`; step-up picks the highest among knobs
  whose learned cost fits. `gain` is the learned saving, or until measured the knob's `rankGain` (1 by default). So
  the designed order (by loss) holds until savings are known, and a knob found to save nothing sinks. A conclusive
  "saved nothing" now records the measured saving (clamped at 0). Its wait doubles, or quadruples if the step made
  things worse. Every knob's look losses are unchanged.
- **Overload jump (gov-6 c, cpu-4).** When work > 1.4 x cap and no trial runs, one knob jumps: the one whose whole jump
  loses least look per ms it should save. Resolution jumps straight to the level whose pixels fit (MP x cap x fill /
  work, using the knob's `pixels` table). Work is taken as all per pixel, so this under-cuts and never over-cuts.
  Other knobs jump up to 3 levels, as many as their savings say. It is judged after 4 + 12 frames. Overload steps
  are kept without learning, except that a single step that clearly saved nothing in a steady scene is put back.
  After a jump the governor waits 30 frames, so the phone can clock down before the next trial is judged.
  `work` is now averaged only over readings taken since the last change settled (4-24 of them), so no decision
  still sees the frames before a jump.
- **Remembered levels (cpu-4, gov-6 per place).** When `ctx.place` changes, the governor saves the current levels to
  `localStorage['biomesss.levels.<place>.<KNOBS_VERSION>']` (try/catch), goes back to the defaults, and loads the new
  place's levels. Each loaded level is clamped to between the knob's default and 3 steps below it. Levels
  are also saved at most every 10 s while they change, and by main.js just before a new Governor replaces the old
  one (play() makes a new one per place). Nothing is loaded or saved when `memory` is off, while `benching`, while
  disabled (`?nogov`, `fixQuality`), or before the place is known. `resetLevels()` puts every knob back to its
  default and forgets this place's entry. `benching` is a plain flag.
  - **Interpretation:** the plan says "benching (no trials, no saving)". I made it "no remembered levels loaded or
    saved". Stopping trials would freeze the Quick check at the default levels, and the Quick check exists to show
    the governor working. Freezing for the Costs run is `enabled = false` (measure's freezeQuality).

**src/core/knobs.js (new)**: `KNOBS_VERSION = 1`, `addKnobs(governor, engine, {params, resSteps})`, and
`memoryAllowed(params, software)` (the skip list, shared with the test). The table keeps the same levels, losses,
kinds and first-guess gains as main.js had. New:
- `resolution` gets `pixels = resSteps²`.
- `plants` also sets `engine.treeLetGo = [1, 1.25, 1.6, 2]`.
- New `far` knob (kind work, levels 0-2): `engine.landDetail = [1, 0.8, 0.65]`, `engine.groveReach = [1, 0.6,
  0.35]`, `engine.farFolk = [0, 1, 2]`. Its loss is [3, 6] on the ground and [0.8, 2] above 150 m. Until its
  saving is measured it ranks as 0.32 ms a step on the ground and 1 ms above 150 m. So on the ground it comes after
  resolution's last step (9) and before the simulation's coarsening (10). High up it comes first.
- `?sched` is applied here.

**src/main.js**
- Lines 189-204 (now 190-207): `governor.saveLevels()` on the old governor, then the new Governor with
  `version: KNOBS_VERSION, memory: memoryAllowed(params, gpu.software)`, then `addKnobs(...)`. The context closure
  fills ctx in place: world x/z (camera + window corner), yaw, height over the land, casting (`powers.active >= 0`,
  or a new cast since the last frame) and `map.meta.id`. It also sets `governor.benching = true` whenever a bench
  exists. The `?nogov` line is unchanged.
- Line 563 (now 565): `window.__game.play`.
- **Outside my lines:** one import line at the top (`import { addKnobs, memoryAllowed, KNOBS_VERSION } from
  './core/knobs.js'`). There was nowhere else to put it.

**tools/tests/governor.test.mjs** imports the real table (knobs.js) on a stub engine. RES_STEPS comes from engine.js.
`GOVERNOR=<path>` runs it against another governor module (that is how the "old" column below was made). All 11 old
cases kept, 17 new ones (28 lines of output, all PASS).
**tools/levels-test.cjs** takes a place argument (`lab` default; other places use two sizes, since they are slow on
the software GPU) and honours `PORT`. **tools/tests/place-change.js** is new.

## Numbers (simulated phone, node; same seeds; old = governor at 08a1da8 with the same knob table)

| scenario | old | new |
|---|---|---|
| start at 2.2 x the ceiling (work 24.4, resolution 2): frames until work is under 11 | 357 (11.9 s) | 45 (the governor's first frame: one jump 2 -> 6) |
| time power, ref x2.3 for 6 s, busy unchanged: step-ups / learned / cap | 5 step-ups, gains learned | 0 / nothing / 11 unchanged |
| same with the stage's time in busy | 5 step-ups | 0 step-ups (some steps down: the frame really is heavier), cap 11 |
| DVFS lag 60 frames, a heavy picture: lowest cap | 9.2 | 11 |
| knob saving -0.5 ms, at the floor: tries in 3 min | 3 | 2, never kept |
| walking, far knob stepped while resolution had room | 273 frames | 0 |
| swinging round during trials: savings learned from moving scenes | 10 | 0 (9 marked unsteady) |
| flight at 300 m: far stepped first | frame 239 | frame 44 (first step), 8 conclusive trials |

Governor CPU in node: 0.30 µs a frame (old 0.18). Allocation over 100k frames on the same input: 5.1 B/frame (old
6.5); it comes from the trial objects, made once per change. The context closure allocates nothing.

## Browser checks (this container, software GPU)
- `node tools/tests/governor.test.mjs`: all 23 PASS. `flight.test.mjs` and `powers.test.mjs`: all passed.
- `node tools/levels-test.cjs` (lab, 4 sizes): ok, 20 settings each. `node tools/levels-test.cjs prairie`: ok, 24
  settings each (all six knobs, all levels, no graphics errors).
- `place-change.js` (`?place=prairie&govmem=1`): prairie -> desert -> test -> snow in one page. No errors, and the old
  engine is destroyed each time with no validation errors. Exactly one key per place
  (`biomesss.levels.{desert,prairie,snow,test}.1`). The test place arrives at the default levels (it has no plants
  knob, so 5 knobs).
- Pictures at 1204x540, `?place=prairie&nogov`, start view and views-high at 60 m: before and after are the same within
  run-to-run noise. Pixels differing by more than 15/255: start 508 of 650k; 60 m out 1426, before vs before 984;
  60 m down 5006, before vs before 3974. Level 0 is unchanged, and the new engine properties are not read yet.
  Triangles: start 829k (826k before, folk moving), draws 455 (456).
- Rehearsals: `bench-dry.cjs check`, `&benchplace=snow` and `&benchplace=desert` each end `errors: none`.

## What the owner's next Quick check should show
- The start: one quality change in the first 2 s ("resolution 2 > 6: far over the work ceiling") instead of ten
  changes over 11 s, and no start hitches from overload. Remembered levels are not used in benchmarks, so every
  Quick check starts from the defaults.
- Under the time power (the pond part): no "spare capacity" step-up, and the ceiling stays at 11 (not cut to 8.1).
- Fewer "saved nothing, put back" lines that repeat, and "far 0 > 1" lines in flight once land-lod and plants-folk
  read the far properties. Until then the far knob saves nothing measurable and sinks after one try.
- In play (not benchmarks), a second visit to a place starts from the levels it settled on last time.

## Risks
- The hold rule is a guess about the phone: it holds when the reference stage slows by more than 25 % within 4
  readings while the rest of the work grows less than 0.4 of that. A real clock drop at the same moment as a
  load drop of 30 % or more could be held for a while. The error is safe (work reads too high, so quality is cut
  needlessly), lasts at most 8 s, and is not judged in the 8 frames after a knob change.
- An unsteady step-down that happened to coincide with a lighter scene is kept, and is undone only when there is
  room for a step-up.
- Remembered levels from a hot session start the next visit lower, by at most 3 steps per knob. Step-ups restore
  them within seconds once there is room.
- The far knob's `rankGain` (0.32 ground, 1 high) is a first guess, chosen to keep the plan's order. Learned savings
  replace it within a session.

## For the coordinator when merging
- **main.js**: my edits are the import line (top), the block at 190-207 (governor creation, addKnobs, context source),
  and `play:` at the start of the `window.__game` line. plants-folk adds one line before 225, measure edits 231-234
  and startBenchmark, and window-move edits followWindow. None of these overlap, but the line numbers shift by +3
  after my block.
- **Interfaces as written in the plan:** `governor.ref` (field), `governor.clock` (getter), `setContextSource`,
  `resetLevels()`, `benching`, `enabled`; `KNOBS_VERSION` and `addKnobs` from core/knobs.js; engine.treeLetGo,
  landDetail, groveReach and farFolk (set by the knobs, read with `??` by land-lod and plants-folk); `?govmem=1`;
  `window.__game.play`.
- measure should keep calling `governor.force(...)` / `enabled = false` as now. `benching` only stops the
  remembered levels.
- sim-tiles moves `clockSlot` (engine.js 295). Nothing in the governor depends on which stage it is.
