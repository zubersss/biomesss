# sand-verify: checking 43c405f (sand and snow back to build 222's shader)

Branch `ccr-b27f577a-uc4k9k-sand-verify`, checked at head 43c405f (build 431). **No change to src/**: I found no bug.
Verdict: **43c405f is right.** All five checks pass.

## 1. GRANULAR is identical to build 222: PASS

- **Template text.** I cut the `GRANULAR` template literal out of `761d1ae:src/gpu/wgsl/sim.js` (build 222) and out of
  HEAD. Both are 315 lines and **byte-identical** (sha1 `57358048…` for both). Build 426 (bfeaca4, no src change up to
  db25142) differs from them in the parts the package describes, and only there: the `wOut` binding 17, `${REST}`,
  main as a wrapper (granCell, atomicOr, workgroupBarrier, a tile-word store), dither16c, and the rain sample inside
  `if (s0.y <= 0.5)`.
- **Bindings.** The `declare('sand and snow', …)` line in src/gpu/sim.js is character for character build 222's:
  the same 12 inputs, 1 sampler, outputs [Lf, A, M, H], and no `words`. The field definitions (formats and sizes of
  Gd, Lf, V, S, X, A, M, Wind, Grav, K, L0, H) are the same lines as in 222. `build()` lays out and binds the same way
  when `words` is empty (the only new loops are over `sp.words`, which is empty here). `step()` dispatches the stage
  the same way: one compute pass with ceil(n/8)² workgroups.
- **Expanded WGSL.** I imported each version's `src/gpu/wgsl/sim.js` in node and took `GRANULAR` after
  STAGE_PERIOD and STAGE_PHASE were filled in. HEAD is 699 lines, 222 is 696, 426 is 734. The **only difference
  between HEAD and 222** is 3 lines: `struct Sim` gains a last member, `rest : vec4f` (16 bytes at the end of the
  uniform block, SIM_FLOATS + 4). GRANULAR never reads `U.rest`. Build 426 had the same member, so it cannot explain
  the change from 222 to 426. On Adreno, an unused member at the end of a uniform block changes no code and no
  register use; I judge it harmless.
- **Outside the shader**, the device-level difference since 222 is that device.js asks for
  `maxSampledTexturesPerShaderStage` up to 24 (421f5af; the phone's report says "textures per shader allowed 24").
  Build 426 had that too. It does not touch the shader, and I don't expect it to matter. If the next Quick check
  still shows sand and snow slow, `?tex16` is the switch that rules it out.

## 2. Tiles at rest are bit-exact: PASS (6 of 6)

I ran `tools/tests/rest-ab.js` with `&nogov&nofolk`, two browsers at a time. Every flat field, both copies, came out
bit-identical with rest on and off:

| place | sched | scenarios | result | water tiles DRY at the end | time |
|---|---|---|---|---|---|
| prairie | 2 | 17 (with shift) | all same | 15323 / 16384 (dry share 0.69) | 3383 s |
| desert | 2 | 17 | all same | 15802 / 16384 (0.71) | 3317 s |
| snow | 2 | 17 | all same | 15012 / 16384 (0.68) | 2570 s |
| lab | 0 | 16 (no shift in lab) | all same | 536 / 1024 (0.39) | 779 s |
| lab | 1 | 16 | all same | 542 / 1024 (0.40) | 546 s |
| lab | 2 | 16 | all same | 558 / 1024 (0.40) | 443 s |

The water still rests at about the same share as before (the phone saw 70 % at 426): the per-cell look did not make
it rest less.

## 3. Reasoning check of WATER_DEPTH: PASS

The tile can be DRY only if `tileQuiet` holds. That needs `tileDryRound`: the tile and its four neighbours stored d,
ice and velocity all +0 at the last run, and the tile is not on the rim. So in `depthCell` d0 = 0, ice = v0.z = 0,
every inflow `in*` is 0 (the neighbours' outflows), and every `-d0·…` term is 0. These are the ways left for water to
appear, and what guards each one:

- **springs** and the **water/ice brushes**: `tileQuiet`, with the same circle and stroke tests.
- **rain** (`s.y > 0.5`): the rain-map texel scan plus `U.wind.w`, gated by the warm-ground word. This part is not
  new in 43c405f.
- **lifted water** `m0.w · settleOf(m0.z)`: it adds water only when `m0.w > 0`. A negative or zero value adds
  nothing that survives `max(d, 0)`. Per cell: `textureLoad(tM, p, 0).w > 0.0`, the same binding (6), the same copy
  (old M), and the same texel as depthCell.
- **melting snow** `meltOf(l.y, s.y) · 0.35`: it is positive only when `l.y > 0` and `s.y > 0`. Per cell:
  `tL.y > 0` (binding 4, the same copy as depthCell) and the ground word's bit 1. That bit is `T > 0.0` OR-ed over
  the tile's cells, written by ground state together with S on S's schedule, and water depth reads it old, as it
  reads S. It covers `s.y > 0` exactly. A negative `l.y` gives d = 0 through soak and evaporation, so it is no gap.
- **portal, rewind (`tq.y`), bolts, rings, lift**: `U.rest.x = 0` while any of them acts (`calm`, mTime).
- **ice melt, shatter, swallow**: ice = 0, or they only multiply or remove.

The per-cell look is skipped where `tileDryRound` fails, but that tile is not DRY anyway. The new condition is the
old sand word's own test (`stored.y > 0`, `wair > 0`) applied to the very texels depthCell reads. It is therefore at
least as exact as the word it replaces.

**Other readers of the removed sand word:** none. A grep of src and tools finds no `words.gran`, `wG` (apart from an
unrelated local in folk.js) or `tiles: sand`. `Object.values(this.words)` (reset, destroy, window move) now simply
holds three words. The dead `REST_STAGES` constant that still listed 'sand and snow' is already removed on the development
branch, which I merged.

## 4. Unit tests and rehearsals: PASS

- flight, powers, governor, lod, makerect: all pass. `bench-costs.test.mjs`: ALL PASS (27 bytes of garbage per
  frame).
- `move-harness.mjs --check`: byte-identical, no pipelines made during moves.
- `bench-dry.cjs check`: prairie, `&benchplace=snow` and `&benchplace=desert` all end with `errors: none`.

## 5. Timing on the software GPU: PASS (HEAD = 222)

I timed every stage with timestamp queries (my script in the scratchpad: 12 warm-up steps, then 40 steps at
`sched=0`, each step its own submit), on prairie with `&nogov&nofolk`. I ran HEAD, 222 and 426 one after another,
twice. Each cell is the median and the minimum ms per run, on SwiftShader:

| build | sand and snow | water depth | water flux | ground state |
|---|---|---|---|---|
| HEAD run 1 | **1241** / 1156 | 800 / 638 | 173 | 979 / 804 |
| 222 run 1 | **1246** / 1183 | 628 / 579 | 172 | 605 / 558 |
| 426 run 1 | **1717** / 1543 | 758 / 610 | 176 | 889 / 777 |
| HEAD run 2 | **1370** / 1232 | 804 / 622 | 176 | 1004 / 793 |
| 222 run 2 | **1330** / 1184 | 633 / 592 | 172 | 631 / 579 |
| 426 run 2 | **1809** / 1680 | 796 / 621 | 178 | 937 / 868 |

- Sand and snow at HEAD is within noise of 222 (−0.4 % and +3 %). Build 426 is +38 % even on the software GPU. The
  commit message says the software GPU "showed no such change"; with per-stage timestamps it does show one, only far
  smaller than the phone's 6x.
- Ground state is about 60 % slower than 222 on SwiftShader at both 426 and HEAD. It uses the same wrapper pattern
  (groundCell, atomicOr, barrier, word). **The phone did not show this:** 2.4 ms a run at 222, 2.51 at 426
  (phone-426.txt). It is listed here because the pattern matches; the phone is the judge.
- Water depth at HEAD is within noise of 426 (the per-cell look costs nothing visible). Against 222 it pays for the
  rest pre-pass on SwiftShader, but on the phone it was 1.5 → 1.06 ms a run.

## What the owner's next Quick check should show

On prairie, `sim: sand and snow` should be about 5 ms a run (25 % of frames at level 2), as at build 222, and no
longer 30 ms. Water depth should stay near 1 ms and still report about 70 % of water tiles at rest. If sand and snow
is still slow, the shader is not the cause (it is byte for byte 222's). Try `?tex16` next.

## For the coordinator

- No src changes on this branch: only this notes file and the merge of the development branch (at 73dc549).
  After the merge, GRANULAR, WATER_DEPTH and the expanded GRANULAR WGSL are unchanged from 43c405f, so the
  rest-ab runs stand. I re-ran the unit tests, move-harness and the three rehearsals on the merged tree (build 448).
- Watch ground state on the next phone report. Its shader has the same wrapper shape the sand shader had at 426.
  The phone showed no cliff there at 426, but if it ever grows, the same cure applies.
