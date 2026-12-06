# wide-mist-time: what the stopped session had done (recovered from its transcript)

Session session_01R5BrhzGS17bVu2nF3vSP6G, branch ccr-b27f577a-uc4k9k-wide-mist-time (never pushed, never committed).
It ran from 03:05:28 to 03:39:33 UTC on 2026-12-04 and stopped mid-turn on the usage limit. Start commit: e0f4655
(see base.txt). The patch here (wide-mist-time.patch) is its working tree at the moment it stopped, rebuilt by
replaying every change it made in order; the replayed bundle has the same hash as its own last build (see Replay).
Nothing in its tree was reviewed, measured on the phone, or reported to anyone.

## Job

As the session read it (tools/workflows/r5-prompts/common.txt and wide-mist-time.txt; its design file, quoted whole
under Replay): give Mist and Time the wide size slider the Wind has (4 m .. 1500 m, then `whole`: R = 1e5 about the
map's middle), `WIDE[MIST] = WIDE[TIME] = true`, and make both worth using at that size.
- Mist wide: up to the whole map, thick fog at full (sight some tens of metres), thinner at the low end, lifting
  after it is let go about as puffs do; still ride the wind, be torn by a gale, burnt off by heat, frozen out by ice,
  lifted, pressed down, drawn in. Slid: a bank that drifts across the area. Tapped: a fog that comes and goes.
- Time wide: the whole window slow / fast / backward / stopped; everything time reaches behaves over the map as in a
  bubble; a whole-map rewind ends cleanly and its cost is known; with no rim, the changed time must still be readable
  without a new full-screen pass.
- It owned the MIST and TIME branches of src/game/powers.js, the puffs, WIDE[MIST], WIDE[TIME], their lines in
  tools/tests/powers.test.mjs, and what sim/engine/shaders need for these two; not the other powers' branches and
  not src/gpu/wgsl/clouds.js.
- The common brief asks for a design panel before building and an adversarial review of the diff before reporting.

## Design

The design it wrote at 03:19 (design.md, outside the repository; whole text under Replay) and then changed after
its own reading and the first critic's report. What the tree holds at the stop:

Mist, wide (R > LIMIT = 50 m): "banks", not puffs. Up to 2 banks beside the 8 puffs (R <= 50 m keeps the puffs
exactly as before). The figures it fixed (`BANK` in powers.js, final values):
- `most: 2` banks. Held still: thickens at `quick` 0.5/s until `first` 0.3 (a thin mist within a second), then at
  `grow` 0.13/s toward 1 (about six seconds to the full), follows the aim and the chosen size; lasts FOG.life 30 s
  after let go, fading over the last 40 % (as puffs). Tapped: thickness `tap` 0.75 x strength, comes at `come`
  0.8/s, lives FOG.tapLife 10 s; flicked: drifts 0.6 x clamp(Rs/8, 6, 50) m/s (not for the whole map); hint "Fog".
- Slid ("Fog bank"): a bank of radius R (whole map: a "front", radius `front` 1.5 x the map size) that starts
  (radius + lead) up wind of the aim, lead = `lead` 150 m + how far the aim lies ahead of the player along the slide;
  rolls at (0.4 + 0.6 charge) x clamp(Rs/8, 6, 50) m/s, thickness 0.3 + 0.7 charge, rate 3 x grow; after it has
  gone lim = 2 r + lead + 150 m the next one sets out while still held; the whole-map front stops after r + lead and
  stays. Let go, a sent bank (not the front) rolls on.
- A cast feeds a bank already over much the same area (middle within half the larger radius, radii within 2x; the
  whole map's is always the same one); else a new one replaces the fainter of two. A fading bank is taken up at the
  thickness it shows.
- Rim: whole map r/2; sent min(0.35 r, `rimSent` 100 m); otherwise min(0.35 r, `rimMost` 250 m). Level (thickest)
  inside I = r sqrt(1 - 2 rim / r).
- Density per metre at full (picture): `dense` 0.066 + `denser` 0.154 x (1 - smoothstep(50, 250, r)), times the
  square of the thickness (0.066: 95 % hidden at 45 m; thickness 0.3: about 500 m). Small banks thus start near a
  puff's 0.22 (no jump at 50 m). Fog depth over the ground `deep`: clamp(0.2 r, 15, 30) m.
- Simulation weight `felt` 0.3 x thickness squared (so a thin whole-map mist does not put out every fire);
  clearings `clears` 2, open 2/s, shut `shut` 0.15/s.
- Per frame each bank (Powers._mistWide): rides the wind at its middle (0.8x, not while held); a gale over 8 m/s
  thins it by (u - 8) x 0.02 /s; every brush acts by the share of the bank it covers (`_share`:
  min(1, (r/R)^2) x areaOf(d, r + R/2)): wind stream pushes it; whirl thins (0.02 s x share); fire/heat pushes when
  aimed and over strength 200 thins 1.5 x share; gravity gather pulls its middle; ice thins 0.6 x share; the black
  hole thins 0.5 x its share; time slows / hurries / rewinds it by the share (it thins at 0.05 x fast and 0.6/s under
  rewind, its life runs at the pace). A power well inside a far wider bank (3 r < R and d + r < R) opens a clearing
  there (heat, ice, whirl core, gale lane, crush/slam, lift, black hole); a gather and a lift also make a puff of fog
  every 0.5 s (0.3 + 0.6 x the bank's thickness, 6 s, radius max(4, r/2)) that the gather draws in and the lift
  raises, as with any puff. A bolt thins a bank by 0.1 x min(1, (20/R)^2).
- Picture: the Frame uniform grows by `mist : array<vec4f, 7>` at slots 432..459 (FRAME_FLOATS 432 -> 460). Layout
  (common.js comment and Powers.wideFog): [0], [1] bank x, z, radius, density per metre; [2] per bank K (how many
  times thicker a plain round bank is made before it is levelled) and the level radius; [3], [4] clearings x, z,
  radius, density taken out at their middle; [5].x, .y per bank the share of a sight line to the ground that runs
  above that bank's fog; [5].z, .w per bank how far its top stands over the eye; [6].x the sky's time look. The fog is
  a blanket D deep over the ground: a sight line is taken to come down evenly from the eye's height to the ground at
  its end, so the fog fills its last part. The eye's height is taken over the bank's own ground at its nearest point
  when the eye is outside the bank (a valley bank seen from a cliff is not a column). One block in fogBanks
  (common.js) behind `if (F.mist[0].w > 0.0)`: a branch-free helper `bankPath` (ray through a round bank with the
  puffs' parabolic profile), K x bank - (K - 1) x level bank for each of 2 banks, minus 2 clearings. The sky pass
  ends its fog distance at the fog's top: min(2500, max(mist[5].z, mist[5].w) / max(dir.y, 0.02)).
- No governor knob was planned (no extra pass, draw, texture or particle).

Time, wide:
- `WIDE[TIME] = true`; the kind-16 brush needs nothing for R = 1e5 (timeAt is radius-agnostic on CPU and GPU).
- One clock for the world (Powers._clock at the player, written to `powers.clock`): each time brush counted by
  areaOf x smoothstep(WIDE_CLOCK = [40, 250] m, r); pace = scale - 2.5 x rewind (slowed down to 0.02, up to 8x,
  backward when rewound). In main.js `world.pace` = pace (the weather's clock `turnWeather(dt * pace)` and the
  clouds' drift), and `scene.pace` = pace clamped to [-1.5, 3] for what the picture animates by F.cam.w (sway,
  ripples, flicker, churn) and for `world.time` (kept >= 0). engine.time stays real time; engine.shown is new and is
  what goes into F.cam.w (u[35]).
- Clouds: drift x world.pace; a bubble's cloud lag grows only by rate - (1 - pace) (rewind's lag rate 2.5 x min(1, s)),
  so a whole-map brush leaves no lag to snap back. A whole-map heal stamp (time's kind 16 in engine._cloudEdits whose
  full part covers the edit map) also lowers the edit bounds (ed.sh), so the marks map empties after a full rewind.
- Readable without a rim: `timeShown(s, mode, r, last)` (exported from powers.js, also used by engine.js for
  F.times): min(1, how/0.25) x (0.35 + 0.65 how) x (1 - 0.45 smoothstep(40, 250, r)) x clamp(last): no floor as it
  fades, 45 % weaker over a wide area, eased in by the brush's `last`. The sky gets the same look (terrain.js
  `timeSky`, from mist[6].x): slowed cold and pale, sped up warm, rewound sepia, stopped almost grey. Hints: the held
  form's name plus " · whole map"; while a stop-time pulse lives, "Time stopped" (+ " · whole map" when r > 5e4).
- Stop time lasts 3 + 5 x smoothstep(50, 1500, Rs) s (up to 8 s wide), its look fading over its last 0.4 s. A
  rewind let go eases off with a 0.6 s pulse (this broke a test check; see Left to do).
- Dust devils live and wander at timeAt(x, z).scale where they are.

Review it asked for: two read-only critics (agents) launched 03:19:56 and 03:20:12 on design.md: "phone cost"
(cost and plumbing) and "look and play" (what the owner sees, the header's promises). The look-and-play report
came back at 03:33 and most of its points were built at 03:36-03:39 (points 3, 4, 5, 6, 8, 9, parts of 1 and 11).
The phone-cost critic wrote its report into a file (wc/r.txt) at 03:39:38, five seconds after the session had
stopped; the session never saw it. Both reports are quoted whole under Replay.

## Built

All uncommitted; file by file (the patch has the exact text).

Line counts (added/removed): powers.js 273/7, engine.js 24/12, sim.js 8/0, wgsl/common.js 39/3, wgsl/sim.js 6/4,
wgsl/terrain.js 18/1, main.js 15/5, powers.test.mjs 23/16, wide-views.js 82/0 (new).

src/game/powers.js:
- `WIDE = [true, false, false, false, false, false, true, false, true, false]` (Wind, Mist, Time).
- `export const BANK = {...}` (figures above), `const WIDE_CLOCK = [40, 250]`, `export function timeShown(...)`.
- Constructor: `this.banks` (2 x 4: x, z, r, shown thickness), `this.bankIn` (level radius), `this.clears` (2 x 4),
  `this.wide` (4 x 4, for the simulation: banks, then clearings as negative entries), `this._banks`, `this._bank`
  (the bank the held power feeds), `this._clears`, `this._mid` (map middle, set each update from mapSize),
  `this.clock = { pace, look }`.
- Window shift moves banks, clearings and their arrays; reset clears them and the clock.
- `_clock(x, z)`: the world clock at the eye (above).
- `_bankAt(x, z, r, whole, life, sent)`, `_shown(p)`, `_share(p, o, d)`, `_mistWide(dt)` (bank physics, clearings,
  puffs from gather/lift, writes banks/bankIn/clears/wide), `wideFog(m, ex, ey, ez, heightAt)` (fills the frame's 28
  mist floats; returns whether any bank), `_clear2(by, x, z, r, much, dt)` (a clearing per brush slot, 8 = black hole).
- `_mist(dt)` calls `_mistWide(dt)` first; `update` calls `this._clock(player.x, player.z)` after `_mist`.
- Strike: a bolt thins banks it lands in.
- MIST held: R > LIMIT branch (bank: still or sent), else the old puffs unchanged. MIST tapped: R > LIMIT bank tap
  ("Fog"), else the old puff. MIST let go: a sent bank rolls on; `want` 0. `_bank` cleared on press and on let go.
- TIME tapped: stop lasts 3 + 5 smoothstep(LIMIT, R_MAX, Rs). TIME let go: new "Rewind" branch (0.6 s pulse).
- Pulses: a kept kind-16 pulse fades its `last` over its last 0.4 s and sets the hint "Time stopped[ · whole map]".
- Held hint: form + " · whole map" for Time or Mist when whole.

src/main.js: fx.mist (Float32Array 28); `world.fogWide = powers.wide`; `powers.wideFog(fx.mist, camera.x, camera.y,
camera.z, heightAt)` sets fx.anyFog; pace / shownPace / world.pace / scene.pace before `turnWeather(dt * pace)`;
`world.time = max(0, world.time + dt x shownPace)`; dust devils at the local time scale.

src/gpu/engine.js: `import { timeShown } from '../game/powers.js'`; `this.shown` (F.cam.w, u[35]) at scene.pace,
kept >= 0; fx.mist into u[432..]; F.times' strength from timeShown; cloud drift x world.pace and the bubble lag
change; `ed.sh` (whole-map heal) lowers the cloud-edit bounds.

src/gpu/sim.js (writeUniforms): wide banks and clearings fill the U.fogs slots that no puff holds (puffs first).

src/gpu/wgsl/sim.js: `fogAt` accepts negative entries (`f.w != 0.0`) and clamps to 0..1; the `fogs` comment.

src/gpu/wgsl/common.js: FRAME_FLOATS 460; `mist : array<vec4f, 7>` in Frame; `fn bankPath(...)`; the wide block in
fogBanks; timeTint's strength is now `fract(t.w)` (the 0.35 floor moved into timeShown on the CPU).

src/gpu/wgsl/terrain.js: `fn timeSky(col)`; the sky pass tints by it (after the clouds are laid in) and passes the
shortened fog distance when a bank exists.

tools/tests/powers.test.mjs: imports WIDE, BANK; the old "every power but the wind: 4 m to 50 m" check became three
WIDE-driven checks (not wide: 4-50 m; wide: 4-1500 m then whole map; wind, mist, time wide and gravity, fire, space
not); `M14` (the 14 m the old checks cast mist and time at, on the wide slider); `tap`'s default area is M14 for
any wide power but the wind; mist/time casts use M14. Its comment says the wide forms "have their own checks at the
end": none were written (BANK is imported and unused).

tools/tests/wide-views.js (new, 82 lines): a browser picture script for tools/phys.cjs: views mist-held, mist-low,
mist-slid, mist-tap, mist-meets, time at sizes 50, 300, 1500, whole (`?views=`, `?sizes=`, `?yaw=`, `?fly=`); it
drives Powers directly (the simulation is not stepped) and prints per view the banks, clears, pace, look and hint.

## Measured

- Baseline at e0f4655 (03:13): `node tools/build.mjs`: build 445, main.CN7Q4WRB.js 1131 kB; powers.test.mjs: all
  passed.
- After its first mist and test edits (03:27): powers.test.mjs 143 PASS, all passed. After 03:28: all passed; the
  build failed once on a backquote inside a WGSL template comment (fixed by sed at 03:29): build 446 (e0f4655+),
  main.DTET3FL7.js 1150 kB.
- Last state (03:39:33): build 446 (e0f4655+), main.O2GVTJR4.js 1153 kB (+22 kB over the base bundle);
  powers.test.mjs SOME FAILED: one check, "... let go, nothing lingers" (line 241: a rewind let go leaves a kind-16
  pulse, which the session had just added on purpose).
- Pictures: one run at 03:30-03:32, `node tools/phys.cjs tools/tests/wide-views.js --url
  "?place=prairie&nogov&views=mist-held&sizes=300,whole"` (86.7 s): p-mist-held-300.png,
  p-mist-held-300-after22s.png, p-mist-held-whole.png (1204 x 540) in its scratch folder, now lost. For the whole
  map it printed banks [1536, 1536, 100000, 1, ...], clears all 0, pace 1, look 0, hint "Mist". It looked at the
  three pictures and at an enlarged crop of the horizon band (y 180-260) of the whole-map one, and read how
  particles take their haze. What it saw is not written anywhere in the transcript (its reasoning is not
  recorded); the shaders compiled ("The shaders compile and the first pictures are out").
- Nothing measured on the phone, no frame times, no cost of the fog block, no whole-map rewind cost.

## Messages

None. The session sent nothing to the coordinator or to any other session (no send_message call in the
transcript). Its only visible lines were working notes: "Reading the brief and the code the Mist and Time powers
touch (...) before designing the wide forms."; "Backticks inside a template string; fixing the comment."; "The
shaders compile and the first pictures are out; looking at them."; "I'll rerun the patch with the constants slice
ending at the PORTAL line instead."

## Left to do

The session kept no written to-do list; this is from where it stopped, the brief, and the two critic reports.
1. The step it was on: its last edit (03:39:32) re-laid the frame's mist field to 7 vec4 (460 floats, per-bank fog
   tops, the sky look moved to mist[6].x), rebuilt, and ran powers.test.mjs, which now fails "... let go, nothing
   lingers" because of the rewind ease-off pulse added at 03:38:53. Next: decide between the pulse and the check
   (the check is in its own lines) and make the test pass.
2. Take the pictures it had planned (wide-views.js: mist-held at 50/300/1500/whole, mist-low, mist-slid, mist-tap,
   mist-meets, time; from the ground and with ?fly=) and judge them; only mist-held 300/whole was ever taken, and
   before the 03:36-03:39 rework.
3. Add the wide forms' own checks to powers.test.mjs (the comment promises them; BANK is imported for them).
4. The look-and-play points not yet built: particles ignore banks (scale their alpha by exp(-tau) of the bank
   helper); fog light (ease the sun's strength into u[43] by the thickness at the eye); the wide mist tap's hint
   "Fog" still lasts one frame (the critic asks for a toast; the time hints were done); folk do not notice banks (puzzle once per cast up to 400 m, wider is weather) and a whole-map
   rewind should heal houses, the charred and the frozen as well.
5. The phone-cost points, none acted on (full text under Replay), the first two marked must-fix: rising rays
   through a bank take the whole chord (a white cut-out of far ridges under a clear sky; fix with an end distance
   `tb` for rising rays like the sky's); the sky's shortened distance also cuts the puffs (give the wide block its
   own end argument); the eye's height should be the ground under the player, eased about 1 s; particles; a rewind
   in the cold never reaches rest (half-float `ice` stalls above nought: snap when within 1e-4); banks should take
   U.fogs slots before puffs; cap the cloud drift's pace near 3; pass 1/a and skip the level call when K = 1; delete
   the redundant early-out term in the flowers stage and call flowers.clearGrown() after a full rewind.
6. src/game/benchscript.js still casts Mist at area 0.8 and Time at 0.6. With WIDE[MIST] and WIDE[TIME] those now
   mean a 588 m bank and a 169 m time bubble, not the 30 m and 18 m of before; the design planned to rescale them so
   the metres stay the same. Not done: benchmark numbers from this tree are not comparable to earlier ones.
7. Then, per the common brief: the adversarial review of its own diff, NOTES.md record, phone check (the fog block's
   cost in 'pass: picture' against 8.99 ms, per the phone critic), push to its branch, report to the coordinator.

## For other packages

- Frame uniform: FRAME_FLOATS 432 -> 460, a new field `mist : array<vec4f, 7>` at slots 432..459 appended after
  `worldx`. Any other package that appends to the Frame (storm, clouds-new, wide-water-ice) will collide here.
- `WIDE` is one line every wide package edits (Water 2, Ice 4, Lightning/Storm 5, Bloom 7): the merged line must be
  the union. The new test checks read WIDE generically, but the third check asserts gravity, fire and space are not
  wide.
- In powers.test.mjs `tap(sel)` now defaults to area M14 (14 m) for every wide power but the wind: other packages'
  tap checks for Water, Ice, Storm, Bloom change their metres automatically once those powers are wide.
- F.cam.w is now engine.shown, which runs at the world pace clamped to [-1.5, 3] and can stop or run backward; the
  clouds' churn (clouds.js, which this package must not touch) follows it. engine.time is still real time.
- engine.js imports `timeShown` from src/game/powers.js (a new gpu -> game import). F.times' fourth value is now
  code + timeShown(...) and the shader's timeTint no longer adds its 0.35 floor.
- Cloud drift is multiplied by world.pace; the cloud lag formula for kind 16 changed; a whole-map time heal lowers
  the cloud-edit bounds (engine._cloudEdits, ed.sh). Relevant to clouds-volume / clouds-new and cloud marks.
- wgsl/sim.js `fogAt` now sums negative entries (clearings) and clamps; fogAt is read by the sand-and-snow stage
  (GRANULAR): the phone critic asks for this to be recorded as a phone risk (NOTES.md 3416).
- A bolt now thins fog banks (in the strike code shared with the Lightning/Storm branch).
- benchscript.js casts at area 0.8 / 0.6 now mean far wider Mist and Time (item 6 above).

## Replay

How the patch was made: worktree at e0f4655, then every file change of the session replayed in time order. The
session edited only through Bash (python heredoc scripts that replace exact strings, asserting each is found once;
one `sed -i`; files written into its scratch folder) and one Write into the repository; no Edit tool, no git
command that changes files, no merge. The scripts were run again exactly, with only the paths changed (the
repository path to the worktree, its scratch folder to mine), and only their file-changing part (the trailing
build/test/grep commands were run separately or skipped). In order:
1. 03:22:14 powers.js: WIDE, `_clock`, WIDE_CLOCK [60, 400], clock field, reset, `_clock` call. Output matched (grep
   lines 78, 116, 190, 196, 637).
2. 03:22:30 main.js (pace, devils, world.time) and engine.js (shown, u[35], drift, lag).
3. 03:22:42 engine.js (cloud-edit heal bounds). Output matched (lines 19, 228, 237, 239, 745, 751, 753).
4. 03:25:37 powers.js: BANK (first version), banks fields, shift, reset, bolt, `_bankAt`, `_shown`, `_share`,
   `_mistWide`, `_clear2`. Output matched (the module's export list).
5. 03:26:32 powers.js: clearings only well inside, `sent` banks, held/tapped/let-go wide mist. Output matched (46
   PASS, the same four FAIL lines).
6. 03:27:06 powers.test.mjs: WIDE checks, M14. Output matched (143 PASS, all passed).
7. 03:28:19 common.js (FRAME_FLOATS 456, mist field, bankPath, fog block) and terrain.js (timeSky, sky fog
   distance). Output matched (the same git diff --stat, 6 files, 296+ 34-).
8. 03:28:57 powers.js (dense, deep, felt, `wide`, wideFog first version), main.js, engine.js, sim.js, wgsl/sim.js.
   Test output matched (all passed); the session's build then failed on a backquote in the comment.
9. 03:29:01 `sed -i` on common.js removing the backquotes.
10. 03:30:09 Write tools/tests/wide-views.js (written verbatim from the transcript).
    Check: the tree at this point was compared with the diffs the phone critic printed at 03:34-03:35 (git status;
    git diff of sim.js and wgsl/; every +/- line of powers.js; of main.js and engine.js): identical but for a
    trailing newline lost in the printing.
11. 03:36:59 a powers.js rework script that failed in the session on its own assertion (WIDE_CLOCK line already cut
    away by its first slice) and wrote nothing; replayed, it fails at the same line and leaves powers.js unchanged.
12. 03:37:33 wrote patch2.py and held_block.txt into the scratch folder (no repository change).
13. 03:38:14 wrote bank_block.txt and ran patch2.py on powers.js (BANK final, WIDE_CLOCK [40, 250], timeShown, the
    bank block, the held block, tap and let-go figures). Output matched ("ok 0.13 0.543").
14. 03:38:53 powers.js (timeShown in `_clock`, stop 3-8 s, rewind let-go pulse, stop fade and hints, whole-map
    hints), main.js (wideFog with heightAt, shownPace), engine.js (shown >= 0, F.times by timeShown), common.js
    (timeTint strength, mist comment, two-bank ends), terrain.js (mist[5].w, fogD). Output matched (no output).
15. 03:39:32 powers.js (per-bank fog tops, look in m[24], 28 floats), main.js (Float32Array(28)), engine.js (import
    timeShown), common.js (FRAME_FLOATS 460, mist 7 vec4), terrain.js (mist[6].x, fogD from both banks). Output
    matched: the same single FAIL and "build 446 (e0f4655+) main.O2GVTJR4.js 1153 kB": the replayed build has the
    same bundle hash as the session's.
Faithfulness: every repository change in the transcript is in the patch; no replayed edit failed to apply except
the one that failed for the session too. Nothing was left out. The node_modules symlink made for the checks is not
in the patch. Subagents: the two critics were read-only and changed no file.
Lost: the three pictures (only their names and the printed JSON are known); serve.log (the session started
`node tools/serve.mjs 8080 dist` at 03:13 in the background; not redone).

Files written outside the repository that held findings, copied here from the transcript:

### design.md (the session's design, 03:19:33, given to both critics)

```
# wide-mist-time: the design to be criticised (round 5 of biomesss)

Repository: /home/user/biomesss (branch ccr-b27f577a-uc4k9k-wide-mist-time). Brief: tools/workflows/r5-prompts/common.txt
and tools/workflows/r5-prompts/wide-mist-time.txt. The phone's rules: BRIEF.md "Rules of this kind of phone",
tools/workflows/session-brief.md. READ-ONLY: do not edit, build, commit or start browsers.

Two powers get the wide size slider (4 m .. 1500 m, then the whole map: `whole`, R = 1e5 about the map's middle,
exactly as the wind): Mist and Time. `WIDE[MIST] = WIDE[TIME] = true` in src/game/powers.js.

## Facts found in the code
- The window the simulation holds is 3072 m wide (1024 cells of 3 m); it follows the player.
- Mist today (powers.js `_puff`, `_mist`, FOG): up to 8 puffs, radius <= 90 m, moved on the CPU. The picture draws
  them in `fogBanks` (src/gpu/wgsl/common.js): a loop over F.fogs[8]: ray/disc intersection, parabolic profile, a
  height factor from the ray's mid-height over the puff's own floor (F.fogY). Called by airBetween (ground, plants,
  folk, figure, devils), by flowers.js and by the sky pass (terrain.js SKY_PASS, dist 2500). Gated by F.fx.z.
  The simulation reads the puffs in `fogAt` (wgsl/sim.js): damp, cool, fires gutter, snow on frozen ground.
- Time today (kind 16 brush): `timeAt` per cell in every stage (GPU) and `Powers.timeAt` (CPU): radius-agnostic, so
  R = 1e5 already works for the fields, particles, pulses, bolts, black hole, portals, folk (c.slow).
  NOT slowed in any bubble today: everything the picture animates by the global clock F.cam.w (engine.time): tree
  sway (plants.js), water ripples, fire flicker, folk idle, clouds' churn; and the drifts summed on the CPU
  (world.drift: waves over grass and water; engine.cloudDrift; the weather's clock in main.js turnWeather).
  Clouds over a bubble get `lag` (engine._skyPowers kind 16 -> F.sky[7], read by cloudMove in clouds.js, which must
  not be touched): when the brush ends lag snaps to 0: the clouds over it jump (for the whole map: the whole sky).
- While any time brush is on, the water stages' tile rest is off (sim.js writeUniforms `calm`) at any size.
- Rewind: each of four stages (water depth, sand and snow, ground state, flowers) reads the as-built texture for
  cells with rewind > 0; the flowers stage loses its early-out for empty cells while rewound.

## Mist, wide (R > 50 m): "banks"
- CPU: up to 2 banks `{x, z, r, d (thickness 0..1), life, vx, vz}` beside the 8 small puffs (R <= 50 m keeps the
  puffs exactly as they are).
  - held still: one bank over the area (whole map: r = 1e5 at the map's middle), d grows toward 0.35 + 0.65 x charge
    at ~0.5/s; released it lives 30 s, fading over the last 40 % (as puffs do).
  - slid ("Fog bank"): a bank of radius 0.6 R starts 0.4 R upwind of the aim and drifts the way it is sent at
    (0.4 + 0.6 charge) x clamp(R / 12, 5, 40) m/s (while held it stops 0.4 R beyond the aim; let go it drifts on).
    Whole map: a bank of radius 3 x the map whose front starts 150 m upwind of the aim and rolls over everything.
  - tapped: a bank over the area at 0.9 thickness that comes (about 1 s) and goes (10 s).
  - A new cast over much the same area feeds the bank that is there; else it takes the older bank's place.
  - Every frame, per bank: rides the wind at its middle (0.8 x), a gale over 8 m/s thins it (wide winds by how much
    of it they cover), powers act by the share of the bank they cover (heat, ice thin it; a gather drags its middle;
    time slows / hurries / rewinds it by the share covered).
  - Local powers inside a bank (heat over 200, ice, lift, crush, slam, a whirl's core, the black hole) make a
    "clearing": up to 2, `{x, z, r, k}` eased open (2/s) and shut (0.5/s): no fog there, in the picture and in the
    simulation (so a fire can burn inside fog once its heat has burnt the fog off).
- Simulation: U.fogs keeps 8 slots: banks and clearings take free ones; a clearing is a NEGATIVE entry. In `fogAt`:
  `if (f.w > 0.0)` becomes `if (f.w != 0.0)` and `min(o, 1.0)` becomes `clamp(o, 0.0, 1.0)`. (fogAt is used by the
  sand-and-snow stage, whose restructuring once cost 6x on the phone: this is two tokens, no change of shape.)
- Picture: the Frame uniform gets one new field at its end, `mist : array<vec4f, 5>` (FRAME_FLOATS 432 -> 452):
  [0],[1] banks x, z, r, density per metre (0.066 x d^2: at full, 95 % hidden at 45 m; at the low end at ~370 m);
  [2],[3] clearings x, z, r, density taken out; [4] x: share of a ray to the ground that runs above the fog
  (max(0, 1 - D / hE), D = 30 m the fog's depth over the ground, hE the eye's height over the ground under it),
  y: max(D - hE, 0) (for the sky), z: the sky's time look, w: 1 if any bank.
  The fog is a blanket D deep that follows the ground (a slab): for a ray to a surface point the height over the
  ground is taken to fall evenly from hE at the eye to 0 at the point, so the fog fills the part [x * dist, dist] of
  it. In `fogBanks`, after the puff loop (left as it is), one block behind `if (F.mist[4].w > 0.0)`: four calls of a
  branch-free helper (ray/disc path with the same parabolic profile) - two banks added, two clearings subtracted,
  max(.., 0) - added to tau. About 100 ALU ops and 4 sqrt per pixel while a bank exists, nothing otherwise.
  The sky pass passes its own distance when a bank exists: min(2500, F.mist[4].y / max(dir.y, 0.02)), so the sky
  thins overhead and is hidden toward the horizon; from above the fog the sky is clear and the land wears a blanket.
- No governor knob is planned for it (no extra pass, draw, texture or particle); the ALU block is the cost.

## Time, wide
- `WIDE[TIME] = true`; the brush itself needs nothing (R = 1e5 covers every cell).
- A global pace for what runs on global clocks: `P = S - 2.5 x Rw`, where S (scale) and Rw (rewind) are `timeAt` at
  the eye with each brush weighted by w(R) = smoothstep(60, 400, R) (so bubbles up to 60 m change nothing, the whole
  map changes everything). P multiplies: engine.time's advance (F.cam.w: sway, ripples, flicker, churn; backward in
  a rewind), the weather's clock and world.drift (main.js turnWeather), and the clouds' drift (engine._skyPowers).
  A bubble's cloud lag then grows only by what the global pace does not already cover (rate_i - (1 - P)), so a
  whole-map brush leaves no lag and nothing jumps when it ends. (Rewind's lag rate becomes 2.5 s to match.)
- Readable without a rim: the tint timeTint already lays over everything inside (ground, plants, folk); the sky gets
  the same look from one new float (F.mist[4].z, weighted like P) in a small function used by the sky pass only.
  The hint line names the form while it acts.
- Cloud marks: kind 16 in engine._cloudEdits stamps heal with radius 300 + 10 r; whole map: one stamp that covers
  the map.
- The benchmark route (src/game/benchscript.js) casts mist at area 0.8 and time at 0.6: rescaled so the metres stay
  what they were (30 m, 18 m).
```

### The look-and-play critic's report (delivered to the session at 03:33:01, whole)

```
Figures are the design's plus the uncommitted working tree (BANK in /home/user/biomesss/src/game/powers.js); line numbers are the working tree's as read, and it is still being edited.

1. **must-fix · Hints die with the thumb.** The hint is set only while held (powers.js:679); a tap's lasts one frame, then `shell.hint('')` blanks it (main.js:424, shell.js:94). Change: as the black hole does (:788), while a time brush over 400 m is live (pulses too) show "TIME STOPPED · WHOLE MAP" etc.; wide mist tap: toast "Fog".

2. **must-fix · Particles ignore banks** (particles.js:94-96 takes hazeOver only). In 45 m fog, far smoke, embers, rain and dust draw at full contrast. Change: in their vertex stage scale alpha (glows: rgb) by exp(-tau) of the bank helper.

3. **must-fix · Slid at 300/1500 m equals held, seen from the ground.** Centre 0.4R upwind, radius 0.6R (powers.js:623) puts the player (aim ≤ 150 m) inside from frame one; it stops with the aim at 0.67 r (:625), 55-90 % thick at 1500 m. Change: lim = R + 150 (trailing rim clears the player), speed (0.4 + 0.6 ch) × clamp(R/8, 6, 80), then let go and the next sets out; sent rim ≤ 100 m (250 m at 16-40 m/s is a 6-16 s fade, no wall). Whole map sent away starts behind the player: say so.

4. **should-fix · Held thickness cannot be chosen.** Charge fills in 2.2 s and BANK.grow is 0.5, so sight always ends at 45 m. Change: wide held grow 0.15/s (2 s ≈ 500 m, 4 s ≈ 125 m, 6.7 s 45 m); tap 0.7 thick, come 0.5 (now a stray tap blinds for 6 s).

5. **should-fix · 50 → 55 m jump.** Puff: 0.22 d per metre, 15 m deep (common.js:330); bank: 0.066 d², 30 m. Change (CPU): k = 0.066 + 0.154 (1 - smoothstep(50, 250, r)); D = clamp(0.2 r, 15, 30).

6. **should-fix · Thin mist kills fire map-wide.** d = 0.35 (sight 370 m) passed to fogAt guts every fire (e-fold 2.4 s), soaks all ground and snows 4 mm/s on frozen ground (wgsl/sim.js:1263-1265, 1077); heat's clearing shuts 2 s after release. Change: sim weight 0.3 d²; BANK.shut 0.15.

7. **should-fix · Fog light.** fogC is flat (common.js:332): (0.84, 0.89, 0.93) against a (0.62, 0.72, 0.82) horizon; near ground keeps full sun and hard shadows; on snow the screen is blank. Change (no shader): ease sunColor.a × (1 - 0.5 × thickness at the eye) into u[43].

8. **should-fix · Time tint.** Slow 58 % and stopped 90 % (common.js:193-198) are too heavy with no outside to compare. Stop is `keep` (powers.js:722), rewind ends without a pulse (:738), let-go floors at 21 %: full-screen pops. Change over 400 m: half strength, no floor, `how` eased in 4/s, out 2/s (engine.js:427); tint the sky after the clouds are laid in (terrain.js:145). Stop: 3 + 5 smoothstep(50, 1500, Rs) s; 3 s of a frozen world is not worth using.

9. **should-fix · Clock.** ×8 turns flickers of 23 and 13 rad/s (wgsl/folk.js:1333, painted.js:1157) into 29 and 17 Hz at 30 fps: clamp `engine.shown`'s pace to [-1.5, 3] and keep it ≥ 0. Rims show no seam, but a 200 m stopped bubble still sways at 64 %: WIDE_CLOCK [40, 250].

10. **should-fix · Folk.** Banks are not in powers.fogs (game/folk.js:262), so nobody notices fog; added naively, everyone re-puzzles forever (:611-614), as in a 300 m time bubble, while at 450 m nobody reacts (:254). Puzzle once per cast up to 400 m; wider is weather. Whole rewind: houses stand again (:494), the dead stay gone, the charred and frozen stay so: heal them too.

11. **note · Header, wide.**
   - Hold: gale (whole wind strips whole fog in 1.4 s), ice, rewind, fast forward, heat while held.
   - Nominal: rides the wind (whole is pinned), strike, lift = crush = one hole (header says pressed down; drop crush and slam).
   - Fail: gather (6 m/s × share ≈ 0: feed a puff at its middle; a lift: a risen puff), portal, "pools in hollows" (summits are coated; a valley bank seen from a cliff is a column: when thin, take hE over the bank's ground).
```

### The phone-cost critic's report (written to its scratch file wc/r.txt at 03:39:38; never delivered)

```
Reviewed against the working tree, which is already ahead of design.md (456 floats, `mist[6]`, levelled rims, `BANK.felt` 0.3); line numbers are the tree's.

1. must-fix: a bank whites out everything solid behind it. common.js:358 `ta = F.mist[5].x * dist` is 0 for a walker, so a surface ray takes the whole chord whatever its height, while sky rays end at 28/dir.y (terrain.js:160). A ridge behind a bank 500 m off is a white cut-out under clear sky; in whole-map thin mist (0.008/m) a face 3 km off at 20 degrees gets tau 24, the sky above it 0.66. Fix: end every rising ray as the sky's: `tb = select(dist, min(dist, F.mist[5].y / max(rd.y, 0.02)), rd.y > 0.0 && F.mist[5].y > 0.0)`.
2. must-fix: the sky's shortened distance also cuts the puffs (terrain.js:160 into common.js:340 `min(.., dist)`): with any bank alive, puffs against the sky end at 28/dir.y, and vanish once the eye is 30 m up. Fix: a separate argument for the wide block's end; the sky passes (2500, fogD).
3. should-fix: the eye's height is raw and the camera's (main.js:464). The camera over a drop, or a flyer crossing a ridge, flips every pixel in one frame (30 to 60 m: half of each ray and all the sky clear). Fix: ground under the player, eased about 1 s.
4. should-fix: particles shine through. particles.js:95-96 is haze only, beyond 60 m: smoke, dust, spray, sparks stay at full contrast in 45 m fog. Streaks and the black hole (devils.js:54) have no air (glows: tolerable). Fix: in the particle vs, under `F.fx.z > 0.0`, scale by exp(-tau), lit ones toward fogC x alpha.
5. should-fix: rewind does not end at rest where it is cold. wgsl/sim.js:789 `ice = mix(ice, l0.w, k)` is stored as a half float (:612): 9 m after 15 s leaves 1.4e-7, and rounding stalls it a few steps of 6e-8 above nought; only warm air removes it (:781-782), so :802 never calls the tile DRY again. Whole-map freeze then rewind in the snow place: every tile, until Reset (water depth 1.06 to about 1.5 ms a run). Fix there: `ice = select(ice, l0.w, abs(ice - l0.w) < 1e-4)`.
6. should-fix: slots. sim.js:770-774 gives banks only slots no puff has: with eight puffs the bank is drawn, not simulated. Banks first.
7. note: the simulation's bank is full only to r/2 (wgsl/sim.js:354), the picture's to r - rim: the rolling front (r 4608 m) is at 12 % 500 m behind its visible edge. felt 0.3: wet 0.105/s and cooling 0.09/s are bounded (fires still die: 3 x wet squared, :1215); snow is not: 0.0012 m/s (:1079), 7 cm a minute on all frozen ground; 0.15 if the snow place's faces slide.
8. note: whole-map rewind over 50 m, per run: one more load per cell in water depth (:789), sand (:1098), ground (:1361): 1.05 M cells, not 870; rest is off for any time brush already (sim.js:802-803). Flowers lose the early-out everywhere (:1941, toward the prairie's 0.68 ms a run): `&& tq.y <= 0.0` is redundant (such a cell stores 0 either way), delete it. After a full rewind, flowers.clearGrown().
9. note: Frame and cost. 456 floats is safe (util.js:17: 1824 B; no minBindingSize, :26; flowers.js:406 binds the same buffer). The block is 2 sqrt and 8 divides by `a` a pixel for one bank, 6 and 24 at worst, and per vertex in plants.js:408, 548 and flowers.js:310. Cheaper, same picture: pass 1/a; skip the level call when k.x is 1 (whole map: multiplied by 0). "Nothing otherwise" cannot be shown here: have the Quick check compare 'pass: picture' without mist with 8.99 ms. WGSL has no mediump; the product form holds at r = 1e5.
10. note: time. Keep engine.time real (engine.js:379): pacing it slows people twice (gpu/folk.js:988, folkpose.js:650). world.time backward is safe (phases only: wgsl/sim.js:146, 409, 1648, 2459). Not paced: storm, whirl turn, wind push (engine.js:790-798). At pace 8 the clouds drift 50-140 m/s through a 0.7 s history (engine.js:624) and smear: cap the drift's pace near 3. benchscript.js:167-168 still cast mist 0.8, time 0.6.
11. note: brief. Lift and crush only open a clearing; no knob, though in 45 m fog plant reach and the cloud march could be cut for a net saving; fogAt's two tokens change GRANULAR's text (NOTES.md:3416): record it as a phone risk.
```

Note on point 1 of the phone report: it was written against the 456-float tree, where mist[5].y was the sky depth;
in the final tree mist[5].y is the second bank's share and the fog tops are mist[5].z/.w, so the fix's indices
would need to follow the final layout. (The line numbers in both reports are of the tree as each critic read it.)

## Checked

In the replay worktree (node_modules linked from the repository for the run only, not in the patch):
- `DIST=.../wide-mist-time-dist node tools/build.mjs`: build 446 (e0f4655+), main.O2GVTJR4.js 1153 kB,
  mapgen.worker.GB7HF6SI.js 215 kB (the same hash the session's last build printed).
- flight.test.mjs: all passed (exit 0).
- powers.test.mjs: 142 PASS, 1 FAIL ("... let go, nothing lingers", the rewind ease-off pulse), SOME FAILED,
  exit 1. This is the session's own last result; at e0f4655 the test passes.
- governor.test.mjs: 72 PASS, no FAIL, exit 0.
- lod.test.mjs: all passed (exit 0).
- makerect.test.mjs: 756 cases, byte-identical for every field (exit 0).
- cloud-forms.test.mjs: all passed (exit 0).
- The session added one test, tools/tests/wide-views.js; it is a browser picture script for tools/phys.cjs, not
  a node test, and was not run (no servers or browsers here).
- The patch applies: `git apply --cached --check -R` of it against the staged tree passes (it is the staged diff
  from e0f4655).

## Check

A second agent checked this package on 2026-12-04, sceptically, against the transcript; nothing was committed,
pushed or sent.

- Applies: yes. In a fresh detached worktree at e0f4655, `git apply --index wide-mist-time.patch` applied cleanly
  (9 files, 488 insertions, 48 deletions; tools/tests/wide-views.js is a new file).
- Builds: yes. `node tools/build.mjs` printed `build 446 (e0f4655+)  main.O2GVTJR4.js 1153 kB`, the same bundle
  hash the session's own last build printed at 03:39:33.
- Tests: flight, governor, lod, makerect and cloud-forms pass. powers prints SOME FAILED, on one check only:
  `FAIL ... let go, nothing lingers [{"x":500,"z":470,"r":14.1,"kind":16,...,"mode":2,"last":0.62}]`. This is
  word for word the session's last test output (03:39:33), so it is the session's state, not a replay fault. The
  lingering brush is kind 16 mode 2 (rewind), which fits the rewind ease-off pulse (powers.js, `this._pulse(0.6, ...,
  2, ...)` after "a rewind let go eases off over half a second") added in its 03:38:53 edit.
- Confirmed against the session's last assistant events (03:33 to 03:39), each present in the patched tree:
  1. The BANK constants rewritten (quick 0.5, first 0.3, grow 0.13, come 0.8, tap 0.75, rimSent 100, ...) with the
     "quick, first, grow" comment: the patch2.py script, run at 03:38:14 (it printed `ok 0.13 0.543`).
  2. The bank code block from bank_block.txt (`_bankAt`, `_mistWide`, `wideFog`, `_clear2` and the rest): its whole
     10.7 kB text is in src/game/powers.js.
  3. Stop time lasting `3 + 5 * smoothstep(LIMIT, R_MAX, Rs)` s, stopped time fading over its last 0.4 s, the
     'Time stopped · whole map' hint, and the rewind ease-off pulse (03:38:53 edit).
  4. From the same 03:38:53 edit, in other files: engine.shown advancing by scene.pace, world.time kept >= 0 at the
     shown pace (main.js), wideFog called with the eye's x, y, z and heightAt, timeShown(...) * f in the clock, and
     the ' · whole map' hint (powers.js, main.js, engine.js, common.js, terrain.js).
  5. The last edit (03:39:32): `mist` as 28 floats, FRAME_FLOATS 460, wideFog writing m[22 + k] (each bank's top over
     the eye) and m[24] = clock.look, timeSky reading F.mist[6].x, the sky's fogD using max(F.mist[5].z, F.mist[5].w).
  Method: every replacement text of the edit scripts run at 03:37:33/03:38:14, 03:38:53 and 03:39:32 was searched
  for in the patched tree. All are present except texts a later edit in that same list replaced, and each of those
  later replacements is present.
- Files the patch might lack: none found. In these last events the session wrote no file into the repository
  outside these scripts. The only other file written there is the phone-cost critic's report (wc/r.txt, in the
  session's scratch folder, not in the repository); its content is the phone-cost report already in this file.
  Only the newest page of assistant events (41 events, 03:33 to 03:39) was read for this check; the earlier
  transcript was not re-read, so a file written earlier and never mentioned again cannot be ruled out by this check
  alone. The first recovery's matching bundle hash is strong evidence against one, but only for files that go
  into the bundle.
- Corrected: nothing. The patch was not changed.
- Still missing (as the first recovery said): the 3 pictures and what the session made of them; the open failing
  check above, which still needs a decision; and everything in its "left" list.
