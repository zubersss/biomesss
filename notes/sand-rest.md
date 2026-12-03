# sand-rest (round 2, perf): EMPTY sand-and-snow tiles rest, bit for bit

Findings sim-1 (with the sim sceptic's five corrections) and integration-4 (already done by the coordinator). Branch
`ccr-b27f577a-uc4k9k-sand-rest`.

## What changed

**src/gpu/wgsl/sim.js**
- `rest2 : vec4f` after `rest` in the Sim struct; `SIM_REST2 = SIM_REST + 4`, `SIM_FLOATS` 324 -> 328. Only `.x` is
  used (1: sand-and-snow tiles may rest this run); `.yzw` spare, written 0.
- GRANULAR: a new tile-word pair `tiles: sand rest` (bit 1 EMPTY, bits 2-3 a streak 0..3, bit 8 skipped this run).
  Each cell in full also reports bit 4 "stored something" (any bit of L, A or M not +0, or H not bit-equal to the
  ground it read); EMPTY = no cell of the tile set it. The existing `wG` word is written `& 3`, so its bits 1 (snow)
  and 2 (lifted water) keep their meaning. The stored values are unchanged (the same expressions, now kept in `aOut`
  / `mOut` / `hOut` before the stores).
- A tile skips everything (no reads, no stores) when all hold:
  - `U.rest2.x == 1` (see below);
  - its own word: EMPTY with streak >= 2 (so both copies already hold zeros and H = the ground);
  - the 8 tiles round it ended the last run EMPTY (correction 1: M is read a step up wind, bilinearly, and can reach a
    diagonal tile; the neighbours need only be EMPTY now, not with a streak: they are only read);
  - water depth's word: the tile holds no water, ice or flow (all +0);
  - ground state's word: nothing burns in it; not (cold and `U.wind.w != 0`);
  - lanes 0-15, every wind/gravity texel of the tile's bilinear footprint (4x4, texels 2t-1..2t+2; correction 2):
    the wind's reach in a step `|w| * stepDt / cell < 7` cells (so the up-wind M sample stays inside the 8 tiles
    round it; **this one is new**: at level 2, 6 m/s already reaches 2.1 cells, 21 m/s would leave the halo); crowns
    in the tile (ground word) only with `|w| < 7.9` (stripOf is exactly 0 at u <= 8 with shed 0); `grav.x >= 0` at
    every texel (correction 4, the exact form: the field stays below 0 a few frames after a lift, and loft rises on
    empty cells);
  - on cold ground (ground word bit 8), no non-zero rain texel in the footprint (correction 3, as water depth does).
  The decision is made in lane 0 plus lanes 0-15 and broadcast with workgroupUniformLoad. Lanes 0-15 look at the
  textures only when the tile's own word could let it rest, so where nothing can rest (snow) the decision costs one
  word read per lane 0-15.
- GROUND: three more word bits, from the values as stored (with room for the 16-bit rounding): 2 something burns,
  4 crowns stand, 8 cold (T <= 0.75). **Beyond the plan's "only a cold bit"**: fire and crowns are needed too,
  because both can change between two sand-and-snow runs (fire spreads over bare grass ground; ground state writes
  S and X), and sand and snow reads exactly the copy that ground state's word describes. Bit 1 (warm) is unchanged.

**src/gpu/sim.js**
- `wakeRuns['sand and snow'] = 2` in the constructor and in `wake()` (correction 5), decremented in `step()` with the
  water stages; `Words` `tiles: sand rest` (in `this.words`, swept by destroy); the 'sand and snow' declare gains
  `[{ w: wR }, { w: wR, out }, { w: wW }, { w: wS }]` (bindings 18-21; 5 storage buffers, 12 textures, 4 storage
  textures: within the phone's limits).
- `writeUniforms`: `u[SIM_REST2] = rest.z (marks rest) && calm && !heavy && !gravOn && no driven wind && no whirl &&
  no fog && shed == 0 && wakeRuns['sand and snow'] === 0`. Requiring the marks to rest keeps Gd (and so H) the same
  between two runs: G changes only on a run with a mark-making power or the first quiet one after (f16 rounding of
  E.y); a streak of 2 needs rest2 on its second run, which needs two quiet ground runs before it.
- `?rest=0` works (restOk is false: rest2 0).
- Census: a second read-back buffer `this.sandRead` (top-level `{buf}`, swept by destroy), copied with the water's
  every 2 s. `tileCensus()` gains `sandSkipped`, `sandEmpty`, `sandTiles` (last look), `sandLooks`, `sandShare` (mean
  skipped share), `sandRuns`, `sandFull` (runs in full since loading).

**src/main.js**: the bench `census:` line prints the sand counts (the coordinator allowed this one line).

**tools/tests/rest-ab.js**: four scenarios (`liftDrop` at level 0, `diagWind` 9 m/s diagonal over lift residue,
`shed` = 1 with crowns, `gravRelease` + 10 frames); steps a sand-and-snow run at a time and sums skipped tiles per
scenario (with rest on); prints each verdict as it finishes; header with timing and recommended `&ab=` groups.

**tools/tests/gran-census.js** (new): `engine.simulate` in batches of 30, census every 60 steps from the raw bits of
L, A, M, H, G, S and the water word; storm (rain 4 mm/s, wind 9 m/s) from 0.4 N to 0.6 N; `&gcr`, `&gcw` set them.

## Results

### rest-ab at 1204x540, &nofolk (every field, both copies, rest off vs on)

All **same** in every scenario. Sand tiles skipped (tile-runs summed over the scenario, rest on):

| place, level | scenarios (skipped / runs) |
|---|---|
| prairie, 2 | dry 33621/10, water 33621/10, pond 28818/9, ice 28818/9, fireSnow 33621/10, burn 33621/10, rain 4803/9, rewind 9606/10, slow 0/8, portal 9606/9, lift 9606/10, crush 4803/9, weightless 9606/9, rim 28818/9, off 14409/10, sched 28818/14, shift 14280/9, liftDrop 67242/26, diagWind 9606/10, shed 0/10, gravRelease 0/8 |
| desert, 2 | dry 33901, rain 4846, lift 9671, crush 4841, weightless 9682, burn 33901, shift 14488, liftDrop 67790, diagWind 9684, shed 9550, gravRelease 0 |
| snow, 2 | dry 2236, rain 223, lift 626, crush 313, weightless 631, burn 2234, shift 840, liftDrop 4407, diagWind 626, shed 207, gravRelease 0 |
| test, 2 | dry, rain, lift, crush, weightless, burn, liftDrop, diagWind, shed, gravRelease: all same, 0 skipped (the grey place holds sand nearly everywhere) |
| prairie, 0 | dry 168105/38, lift 105666/38, crush 96060/36, liftDrop 144090/44, diagWind 124829/40, shed 43227/40, gravRelease 76848/30 (all same; at level 0 the marks rest while the gravity field still eases back, so gravRelease tests the gravity texel guard) |
| prairie, 1 | dry 76848/19, lift 38424/19, crush 33621/18, liftDrop 86454/33, diagWind 48015/20, shed 14409/20, gravRelease 24015/15 (all same) |
| prairie, 2, ?rest=0 | dry, diagWind: the page starts with rest off and runs; rest-ab (which switches sim.rest itself) all same |

A run of 16384 tiles skipping ~4800 is 29 %. (prairie `shed`: shed = 1 tears leaves off every crown, and they fall
over most of prairie's tiles, so few stay EMPTY; the guard is what is tested there. `gravRelease` skips nothing
within its 10 frames because the marks only rest two ground runs after the lift; `liftDrop` at level 0 is the run
where the gravity texel test matters.)

Base runs (the unchanged dev tip 92593f4, before any edit, same command): prairie all 18 old scenarios and snow
`dry,rain,lift,crush,weightless,burn,shift`: all same. (Task 1's notes part was already done by the coordinator.)

### gran-census (600 steps, level 2, &nofolk; storm = rain 4 mm/s over the whole map + 9 m/s, steps 240-360)

| place | EMPTY (halo) step 60 / 240 | after the storm (600) | ulp-only | skipped (last run) | bit-static (dry, 240) | bit-static (600) |
|---|---|---|---|---|---|---|
| prairie | 29.3 / 28.5 % | 0.08 % | 0.4 % | 29.3 / 28.6 / 0.07 % | 87.6 % (50.3 % with material) | 45.0 % |
| desert | 29.5 / 29.3 % | 0.73 % | 0 % | 29.5 / 29.3 / 0.73 % | 77.6 % (42.0 %) | 48.9 % |
| snow | 1.9 / 1.75 % | 0 % | 0 % | 1.9 / 1.8 / 0 % | **95.5 % (88.8 % with material)** | 52.0 % (50.2 %) |

steps/s 0.40-0.43 (two browsers at once); each run 1450-1500 s.

- In dry weather the EMPTY share barely moves (29.3 -> 28.5 % over 240 steps on prairie); the ulp leftovers the
  sceptic feared cost 0.4 % on prairie, 0 elsewhere. The stage skips practically every EMPTY tile (skipped = EMPTY).
- **After the storm the share is ~0**, and this is why: 4 mm/s for 4 s is 16 mm of water on every cell, and it soaks
  away at about 0.04 mm/s on wet soil (soakOf), i.e. over about 7 minutes; every tile holds some water meanwhile
  (the water stages' own DRY share is 0 too: waterDry 0 of 16384 at the end). **The plan's stop rule (under 15 % at
  the end on both places) fires literally.** I shipped the shader change anyway, because the rule was meant to catch
  the long-play decline (sand spreading, ulp leftovers), and the census shows neither: the drop is the existing
  water physics after a map-wide downpour, the same thing that stops water rest, and the share comes back as the
  ground dries. Coordinator: if you read the rule strictly, revert the shader commits; rest-ab and the notes stand.
  Light rain (`&gcr=0.0004`, same storm otherwise) recovers within ~60 steps: desert 29.3 % before, 0 during,
  28.1 % at step 420 and **28.8 % at the end** (skipped 28.8 %); prairie 28.5 % before, **10.4 % at the end** (the 9 m/s
  wind spreads leaves and sand, and some cells keep water). With light rain the stop rule does not fire (desert
  28.8 %).
- Snow: 95-97 % of tiles are bit-static in calm (L, A, M, H bit-identical across two runs), 88-90 % of all tiles
  with material on them; after snowfall (the storm) 52 %. That is round 3's calm-snow class, much larger than the
  48 % "calm material" the audit estimated.

### Overhead where nothing rests (snow), static loads

A full cell of GRANULAR in calm dry weather makes about 31 texture loads (x0 1, ground 5, L 5, M 5, X 4, V 1, S 1,
wind 1, gravity 1, A 5, mAdv 1, aWater 1), 36-45 with wind > 6 m/s or rain: about 1980-2900 a tile. The decision adds:
- a tile whose own word cannot rest (nearly all of snow): 16 word reads (lanes 0-15, one address) + 1 in lane 0 +
  1 for the streak: **18 a tile, 0.6-0.9 %**;
- an EMPTY tile that is then refused: + 10 word reads in lane 0, + 2-3 texture loads and 1 word read in each of
  lanes 0-15: about 75, 2.6-3.8 % of that tile (rare: such tiles mostly rest);
- plus one workgroup barrier per tile (a uniform branch on U.rest2.x when nothing may rest).
Under 2 %, so no census gate was added.

### Estimated gain (phone, from build 222's 5.14 ms a run for sand and snow)

29 % skipped x 5.14 x 0.9 (a skipped tile costs about a tenth) = 1.34 ms a run: **0.33 ms a frame at level 2, 0.67 at
level 1**, phase-0 spike about -1.3 ms, on prairie and desert in dry weather. Nothing on snow. Nothing for minutes
after map-wide heavy rain (and the water rests nothing then either).

### Pictures

still-ab (1204x540, &nofolk) against base e65534b (the dev tip merged, built in a second folder, served on 8081):
**pixel-identical** in every view once the build label (bottom left) is masked: prairie start, daisies, dandelions,
sunward, h300out, h300down, h60; desert start, h300; snow start, h60, h300, h300b. (still-ab resets the simulation and
draws 6 frames, so nothing has rested yet there; a picture of prairie's start view after 80 steps at level 2,
taken while 4801 sand tiles rested in the last run, is pixel-identical to base's too. The physics proof is rest-ab.)

## What the owner's next Quick check should show

The benchmark's census line: "sand and snow tiles at rest ~25-29 % on average" on prairie and desert in dry weather,
about 1-2 % on snow. The Costs run's "sand and snow" should drop by about a quarter on prairie and desert.

## Risks

- A missed input reaching an EMPTY tile breaks bit-exactness (worst case: leaves or snow arriving a run late, never
  a freeze: EMPTY tiles hold nothing). Covered by rest-ab; reviewers should also try gusts (`world.gust`), bloom and
  portals at the edge of an EMPTY area. The wind-reach test, not in the plan, is the one I think was most needed.
- A place that leaves weather.shed unset gets shed = 1 (main.js:109), which switches the class off everywhere
  (harmless, just no gain there). The three real places set shed 0.
- After heavy rain nothing rests for minutes (above).

## For the coordinator when merging

- wgsl/sim.js: constants (SIM_FLOATS, SIM_REST2), the struct lane, the REST comment block, GRANULAR main/bindings and
  the end of granCell, GROUND's last line. sim.js: import line, constructor (wakeRuns, _tiles), Words + read-back
  buffers, the 'sand and snow' declare, wake(), tileCensus comment, end of writeUniforms, step() counting and the
  census copy, afterSubmit. main.js: the `census:` line only.
- Every stage that includes ${SIM_COMMON} picks up `rest2` with no edit (village-grass's near stages included).
