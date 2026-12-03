# Package sim-tiles: tiles at rest (round 1, performance)

Findings: phone-sim-2 (water depth/flux DRY class), sim-3 (clock reference), sim-4 (A/B harness), sim-5 (ground
marks quiet), sim-7 (micro-skips), sim-10 (schedule comment, census). Branch `ccr-b27f577a-uc4k9k-sim-tiles`.

## What changed

1. **Clock reference** (sim-3): `engine.js:295` `clockSlot = names.indexOf('sim: light')`. Light runs every frame at
   every level, with a fixed sun and no power loops, so its cost does not depend on what the world holds. Water depth
   now does (it rests on dry tiles), so it can no longer be the yardstick. `rest-ab.js` prints `clockStage` (it reads
   `engine.timer.names[engine.clockSlot]`; the software GPU has no timer, so the phone's report is where it shows).
   Light must stay every frame (the light half of sim-9 stays deferred).
2. **`sim.rest`** (runtime boolean, default on; `?rest=0` turns it off). Flipping it calls `wake()` and applies at the
   next step. Everything is allocated the same way on or off; with it off every tile is worked in full and the tile
   words are still written.
3. **Tile words** (`Words` class in sim.js, `REST` block in wgsl/sim.js): a u32 per 8x8 tile (one workgroup), two
   storage buffers flipped on the writing stage's schedule like a field's copies, bound per step of the cycle by
   `build()` (new `words` option of `declare`). Four of them:
   - water depth: bit 1 every cell stored D=+0, V=(+0,+0,+0,+0) (tested on the bits, so -0 or a tiny flow is "wet");
     bits 2-3 how many runs in a row (0..3); bit 8 the tile was skipped (DRY) this run (the census counts it);
   - water flux: bits 1-2 runs in a row the tile sent nothing;
   - sand and snow: 1 some cell stores snow > 0, 2 some cell has lifted water (M.w) > 0;
   - ground state: 1 some cell stores T > 0 degrees.
   Sand and snow and ground state reduce their bits with a workgroup atomic and one barrier (their bodies moved into
   `granCell`/`groundCell` so the early return for cells outside the map no longer skips the barrier).
4. **Water depth DRY class** (sim-2). Lane 0 judges the tile, broadcast with `workgroupUniformLoad`. A tile is DRY
   when the step's `U.rest.x` is 1 and: it is not a rim tile; it and its four edge neighbours are dry (so no inflow);
   no lifted water (M.w) over it; not (snow AND warm) (melt: the sand-and-snow word in step with L, the ground word in
   step with S); no spring within its radius (+1 cell); no water (3) or ice (5) brush whose stroke box reaches it;
   and either the ground is not warm or the rain is zero at every K texel its cells' bilinear samples can touch
   (lanes 0-15 load up to 4x4 texels; a footprint wider than that counts as rain) with `U.wind.w` = 0.
   `U.rest.x` is 0 (every tile in full) while time is bent, a portal is open, a bolt or ring or a lift acts, a stage
   of theirs is off, or for 2 runs after `wake()`. Whirls, streams (dust devils, the wind power) are not in that list:
   spout, clash, lift and splash only ever multiply the old depth (0 on a dry tile); what they lift comes back through
   M.w, which is in the tile test.
   A DRY tile stores +0 with no reads; from the 3rd DRY run in a row (both copies hold it) it stores nothing.
   Full tiles run the old body unchanged (`depthCell`), which now returns whether its result is all +0.
5. **Water flux**: a tile whose water word says "dry" sends nothing (each cell would stop at its first test); it skips
   the read, and the write once both copies hold zeros. Reuses water depth's words (same schedule, runs just before).
6. **Ground marks quiet** (sim-5). `writeUniforms` sets `U.rest.z` when `marksQuiet >= 2` (GROUND runs, not frames,
   without heavy gravity, lift, bolt/ring, black hole, bloom or time) and no such power now. Then GROUND skips the E
   read, the canopy-vs-flat line and the G/E stores (ground0 read with them). Why it is exact: with those powers off,
   crack/down/flat/taken are identities of E and G = ground0 - E.y; after the first quiet run both copies hold the
   same. The canopy line: crowns only fall without bloom/rewind, and a crown that rounded above the bound on its way
   into f16 rounds to the same f16 again, so skipping the min stores the same bits (proved by the A/B runs).
7. **`wake()`**: counter-only (`wakeRuns` for flux and depth = 2, `marksQuiet` = 0), safe before load, idempotent.
   Called by `reset()`, a schedule change when it takes effect in `step()` (not in `setSchedule`, which only asks),
   a flip of `rest`, and by `step()` itself when it sees the set of rest-related stages switched off change, the
   window move (`coverGen`) or a restore (`restored`). So it works whether or not window-move's `this.wake?.()`
   calls have landed. `addFuel` needs no wake: it only lowers snow (the snow word stays conservative) and adds fuel.
   A stage switched off now also hands its tile words on (`copyBufferToBuffer`), like its fields.
8. **`tileCensus()`** returns one reused `{ waterDry, waterTiles, marksQuiet }`; water counts come from an async copy
   of the water words (staging buffer made in load, `mapAsync` only) every 2 s at most, from step 8 after a reset. Zeros until then. (The object is `this._tiles`: window-move has a `_census()` method.)
9. **`Sim.destroy`**: a generic sweep of every GPU texture/buffer among the Sim's fields, inside `this.scratch` and
   `this._moveRes`, the fields' and words' copies, the read-back buffers and `shiftUBO`, each destroyed once.
10. **sim-7** (exact in logic): the K sample in sand and snow only when `s0.y <= 0.5` (the snowfall line, kept as it
   was inside the branch); `dither16c` makes the random number only when the value is not already a whole f16 step
   (then the result is the same whatever the number); the water and ice brush loops in water depth only while such a
   brush exists (`U.rest.w`). Not done: the aWater gate (`mix(a, b, 0)` is not bit-exact for a = -0 when b's sign
   changes), the spring flags (the prairie always has springs).
11. Schedule comment rewritten with build 222's per-run costs and the rest classes (sim-10).
12. New uniform `rest : vec4f` at the end of the `Sim` struct (`SIM_REST`, `SIM_FLOATS` + 4).

## Proof: tools/tests/rest-ab.js (sim-4)

Each scenario runs twice in one page from `sim.reset()`, rest off then on, with `&nofolk`; every flat field (L, A, M,
H, D, V, F, S, X, G, E, B, Gr, wind, grav, K, Sh, Fi, cover), **both copies**, is hashed as raw bytes and compared.
Scenarios: dry, water poured on dry ground, a pond topped up, ice brush, fire on snow, burn in 6 m/s wind (ash),
warm rain (`world.rain`), pour then rewind, slowed time, a portal, lift then drop, crush, weightless gravity then
release, pour at the rim, a bench `off` toggle of water depth and ground state, a window shift (`sim.shift(384, 0)`,
places with a stream). `&ab=` picks scenarios, `&abn=` scales the steps.

Every scenario starts with 12 steps of nothing (so tiles are at rest when it acts: a reset works every tile in full
for two runs, and the marks need two quiet runs). `&ab=sched` (a change of level mid-pour) also exists.

**Results on the merged build (build 287, after the dev merge): 16 runs, 85 scenario comparisons, all bit-identical.**

| place | level 0 | level 1 | level 2 |
|---|---|---|---|
| lab (256²) | all 15 | all 15 | all 15 |
| prairie | - | - | all 16 |
| desert | - | - | 12 (dry, water, fireSnow, rain, rewind, ice, crush, off, portal, lift, rim, shift) |
| snow | - | - | the same 12 |

(lab has no stream, so no shift scenario there.) Levels 0 and 1 on the big maps were run before the dev merge and
before the settle step was added (26 runs, all identical incl. prairie/desert/snow at levels 0 and 1); the
coordinator asked to keep the rest short once the independent review (which ran 14 more scenarios of its own) passed.

**Negative control:** a build with the rain test removed from the DRY class makes the `rain` scenario differ (D, V, F
and cover, both copies), so the harness does catch a missed source. (Light rain, 0.4 mm/s, soaks away whole in the
full path too, so it cannot tell: the scenario uses 4 mm/s. Without the settle step every source arrived during the
post-reset full runs and nothing was tested; both found by the control and fixed.)

**Census on dry ground after 3+ runs (level 2):** prairie 15376 of 16384 water tiles DRY (93.8 %), desert 15808
(96.5 %), snow 15045 (91.8 %); ground marks quiet 22-25 runs. Acceptance: >= 80 % and marksQuiet >= 2.

## Numbers

Counted per cell (texture reads / stores), for one run of the stage:

| stage | full cell | DRY or quiet cell | per tile (64 cells) extra |
|---|---|---|---|
| water depth | 12 reads (D, V, F x5, L, S, M, grav, K) + 2 stores, about 104 bytes | 0 reads; 2 stores for the first two DRY runs, then 0 | 7 word reads, <= 16 K texels, 1 word store (both paths) |
| water flux (dry cell) | 1 read + 1 store | 0 + 0 (after 2 runs) | 2 word reads, 1 word store |
| ground state | ~14 reads + 4 stores | 12 reads + 2 stores (E and ground0 reads, G and E stores gone) | 1 barrier, 1 word store |
| sand and snow | as before | K sample skipped on warm cells, the pcg hash skipped for unchanged values | 1 barrier, 1 word store |

On dry prairie (93.8 % DRY) the water depth's memory traffic falls from about 109 MB to about 7 MB a run, and the
flux's from about 12 MB to under 1 MB: the source of the expected 0.6-0.85 ms per frame at full clock. No new
passes, draw calls or textures; one more uniform vec4; 4 pairs of 64 KB storage buffers and a 64 KB read-back buffer.
No allocation per frame (the census reuses its object and buffer). On the software GPU (CPU) the whole step runs
about 8-13 % faster with rest on (it is not the phone's cost profile; the phone report will tell).

## Pictures

After pictures at 1204 x 540 (merged build, rest on): `notes/sim-tiles/{prairie,desert,snow}.jpg`.
The same build with `?rest=0` against rest on: snow 1 pixel off by 1; desert 47 pixels (the wind button's highlight
animation and 3 sky pixels off by 1); prairie 879 pixels, less than the same build against itself run twice (1730:
particles and timing). Fields are bit-identical (above), so the picture cannot change; the look is kept.

Rehearsals on the merged build: `bench-dry.cjs check`, `&benchplace=snow`, `&benchplace=desert`: all `errors: none`.
The rehearsal cannot measure the census: `bench-dry.cjs` replaces `engine.frame` with a stub, so the simulation
makes no steps at all (2 water runs in a whole rehearsal, all of them in full right after loading).

## What the owner's next Quick check should show

- GPU time per frame: water depth about 0.75 -> 0.05-0.15 ms, flux 0.16 -> 0.02-0.08, ground state 0.65 -> about
  0.5 ms in dry weather on prairie, desert and snow (0.7-1.0 ms of work at full clock in all). Near no change under
  warm rain or while pouring water everywhere.
- The report's census line (one line in main.js, which builds it) now says, since loading: the mean share of water
  tiles at rest over every look (one look every 2 s), the share of water-depth runs that worked every tile (a power
  that wakes all tiles, a window move, a reset), and the share of ground runs that left the marks alone. It used to
  be a single look taken at the end of the report, right after the flight, whose window moves wake every tile: the
  "0 of 16384" seen on the merged build's snow rehearsal was that, and worse, the read of step 0 (the rehearsal never
  steps the simulation). Expected on the phone in the Quick check: water tiles at rest about 70-90 % on average
  (the scenes pour water and burn only on their own tiles; the window moves only in the flight), water worked in
  full on roughly 10-25 % of its runs (lift, bolt, time and portal switch rest off everywhere while they act, the
  flight's window moves wake for 2 runs each), ground marks rested well under half the time (a slam or a crush in
  most scenes). The ms saving then shows in the 'sim: water depth' and 'sim: water flux' rows, less in the scenes
  that use those four powers.
- The full-clock reference is now light's (about 0.16-0.25 ms instead of 1.5), so the "reference" figure in the
  report drops; the clock percentages should read as before (the governor's mean of readings smooths the noise).

## Risks

- A missed source of water would leave a tile dry: the A/B harness is the gate, run at every level on lab, prairie,
  desert and snow (see above for what was run). A new power that brings water must either set a global flag that
  zeroes `U.rest.x` (writeUniforms) or be added to `tileQuiet`.
- The light stage is a short reference (0.16-0.25 ms) and so noisier; governor package's mean of 16 readings covers it.
- Moving the stage bodies into functions and the added barrier could in principle change FMA contraction on the
  phone's compiler; the arithmetic of the full path is unchanged text.
- `U.rest.x` is 0 under the time power, portals, bolts and lifts: no gain while those act.
- Not done: a governor.test case for a content-dependent reference (governor.test.mjs belongs to the governor
  package; light does the same work every frame, so there is nothing new to test on this side).

## For the coordinator (merging)

- engine.js: only line 295.
- sim.js: `step()` now decides the schedule switch before `writeUniforms` (unchanged effect), wakes on the window
  move by watching `this.coverGen` and `this.restored` (window-move's counters; keep them incremented in shift and
  _restore). window-move's `this.wake?.()` calls are harmless extra wakes.
- `destroy()` sweeps `this.scratch` and `this._moveRes`: window-move should put its load-time objects there.
- wgsl/sim.js: the `Sim` struct gained `rest` at the end; SIM_FLOATS + 4. Any package adding a uniform after `world`
  must go after `rest` (or move SIM_REST).
- measure: `sim.rest` toggles the 'rest' part; `sim.tileCensus()` for the report. Its census line in main.js
  (`census:` in the bench info) was reworded by this package to use the new since-loading shares (it falls back to
  the old wording if tileCensus lacks them).
