# Salvage: package `storm` (session session_01R5Bri3KcaC2gQ9FY66FErk)

Recovered from the session's transcript. The session ran from 03:05:31 to 03:39:09 UTC on 2026-12-04 and stopped
on the usage limit ("You've hit your Fable limit"). It never committed, pushed or sent a message. Start commit:
e0f4655 (base.txt). The patch (storm.patch) is its working tree at the moment it stopped, rebuilt by re-running its
own edit scripts in order; its final `git diff --stat` (printed by its last command at 03:39:05) matches the
replay's exactly: 11 tracked files, 413 insertions, 91 deletions, plus 2 new files (tools/tests/storm.js,
tools/tests/storm.test.mjs).

## Job

As the session understood it (its brief tools/workflows/r5-prompts/storm.txt plus common.txt, and its own task list
of 03:12):

- The Lightning power becomes the Storm power: the player sees "Storm" (NAMES, icon: a cloud with a bolt, hints,
  toast); internal names (LIGHTNING = 5, the icon key `lightning`) stay.
- Held still: a storm builds over the area at any size from 4 m to the whole map (the power becomes wide); the
  longer held, the stronger. Let go, it stays and lives by itself for a minute or two, weakening, drifting with the
  wind, raining, striking, gusting. Several at once (decide the number by cost); Reset clears them.
- Whole map: one storm over everything, bolts round the player. Slid: chain lightning. Tapped: one bolt.
- Rain, light, wet ground and thunder must hold at every size.
- The sky is driven through data only (the storm call and the cloud marks), not the present cloud shaders; the
  interface for the clouds goes in notes/storm.md under "Interface for the clouds".
- Report per common.txt: pictures at 1204x540 of every form at 50 m, ~300 m, 1500 m, whole map in prairie, desert,
  snow; costs vs 50 m (bench-dry costs, three rehearsals, no-compile tests); review of own diff; notes; merge the
  development branch; push; send_message to the coordinator.

Its task list (TaskCreate, 03:12:20-03:12:26), verbatim subjects and descriptions:
1. "Baseline: measure today's thunderstorm" - "Rain footprint and look of the present Lightning power held at 14 m
   and 50 m in the prairie (K map, probe rain, picture)."
2. "Build the Storm power's CPU side (powers.js)" - "NAMES[5] = Storm, WIDE[LIGHTNING], storms list: build while
   held, live on after release (drift, weaken, strike, gust, react to powers), whole map, Reset, shift; unit tests in
   powers.test.mjs."
3. "Carry several storms to the simulation and the sky" - "world.sky.storms -> sim uniforms (rain calls in the air
   box stages), engine.skyFx.storm(s) and frame uniforms 400..403, cloud marks stamps, shadow refresh, resetSky;
   main.js copies; icon, hints, toast, sound."
4. "Pictures, costs and rehearsals" - "Pictures at 1204x540 of held/slid/tapped at 50 m, 300 m, 1500 m, whole map in
   prairie, desert, snow; bench-dry costs; three rehearsals; no-compile tests; counts vs 50 m."
5. "Adversarial review, notes, merge dev, report" - "Review workflow on own diff; notes/storm.md with 'Interface for
   the clouds'; merge the development branch; rerun tests; push; send_message to the coordinator."

Status when it stopped: 1 completed (03:25), 2 completed (03:38), 3 in progress, 4 started (two picture runs
launched, never read), 5 not started.

## Design

Everything below is read from the code it wrote (its thinking was not kept in the transcript; its few lines of text
are under Messages). Figures are exact.

The storms (src/game/powers.js):
- `STORM = { most: 3, low: 0.2, build: 5, life: [45, 120], fade: 0.4, near: 220, drift: 0.3 }`.
  - most 3: its comment: each storm let go holds one of the eight brushes for its gusts, and the simulation drives
    four winds at most, so one is left for the power being held.
  - A new storm starts at strength 0.2 and reaches 1 after 5 s held (`s += dt * 0.8 / 5`). The meter round the pad
    (`charge`) shows the storm's strength.
  - Let go, it lives T = 45 + 75 * clamp((s - 0.2) / 0.8) seconds (45 s let go at once, 120 s at full strength); its
    strength is `top * clamp(left / (0.4 T))`: full until the last 40 % of its life, then down to nothing.
  - One more than three takes the place of the storm with the least life left.
  - Held where a storm of about that size stands (centre within half the larger radius, radii within a factor 2,
    same whole-map flag), the power takes hold of that one again and builds it up. Over the whole map there is one
    storm; a sized storm can stand inside the whole-map one.
  - A storm begun less than 0.5 s before the thumb slid is dropped (it was the start of a chain).
- Drift once let go: `STORM.drift * clamp(r / 60, 0.15, 1) * min(1, pace)` times (the weather's wind
  `powers.skyWind()` = `world.wind`, plus the driven winds over it): 0.3 of the wind speed for storms 60 m wide or
  more, 0.045 for the smallest. Removed when its life ends or when it drifts out of [-0.5, 1.5] x map size.
- Reactions once let go (seconds of life a second; `over` = how much of the storm a power's cloud mark reaches,
  reach = 300 + 9 * min(r, 1500) m): a gale (driven stream > 25 m/s) wears 0.4 (s - 25) over; strong heat wears
  12 * smoothstep(0.05, 0.5, last) * (0.4 + 0.6 clamp((r - 4) / 30)) over; a crush wears 2.4 s last over; a lift feeds
  s (-last) over; a gather feeds min(1.6, 0.05 s) over; a slam wears min(10, 1.6 s) over; wide rain (water brush in
  slot 0, still, r >= 12) feeds 2 min(1, last) over; a wide freeze (ice, still, r >= 12) wears 3 min(1, mode) over; a
  great whirl (s r > 400) feeds 1.2 wk over; the black hole within 1600 m + size wears 15 * pull * min(1,
  (1600/size)^2). Life runs at the pace of time where it stands (`timeAt().scale`); rewind adds 40 * rewind per
  second (gone in seconds). The storms' own gust brushes (mode GUST) are skipped.
- Bolts: power pw = 0.4 + 0.6 s, reach 14 + 22 pw m (unchanged from the old thunderstorm). Interval held:
  2.4 - 2.0 s + rnd * 0.5 s; let go: 2.6 - 1.6 s + rnd * 1.2 s. A storm let go below strength 0.12 strikes no more.
  A storm wider than 220 m with the player under it, and the whole-map storm, put 70 % of bolts 15..220 m from the
  player (the whole-map storm: 30 % at 220..920 m); the rest anywhere within 0.9 r of its centre. Bolts within 8 m
  of the map's edge are skipped.
- Gusts: radius 1.5 * max(r, 12) (whole map: 1e5), strength (5 + (4 + 16 s) * gust) * (held ? 1 : min(1, left / 4)),
  gust = 0.55 + 0.45 sin(0.9 t) sin(0.37 t + 1); direction the wind there (from the west in still air). Held: brush 0
  via `_set`, mode GUST. Let go: a pulse of its own with t = 1e6 (never expires while the storm lives; refreshed
  each frame to follow the storm), mode GUST.
- `GUST = 0.25`: a wind brush's mode marking a storm's gusts: a stream like any other to the simulation; the sky
  does not let it push the clouds (engine._skyPowers).
- `STORM_FLOATS = 8`. `Powers.storms` (Float32Array 3 x 8, rewritten every frame, window metres): x, z, radius (m;
  whole map: 1e5 and x, z the map's middle), strength 0..1 (0: none) | age (s), share of life left 0..1 (1 while
  held), 1 while held, 1 if whole map.
- The old single rain call is no longer written by the Storm: `powers.sky.rain` stays 0 (tested), so `world.sky`
  rainCall/rainX/rainZ/rainRadius are left for other powers (wide Water).
- Chain lightning (slid): starts from the aim (ax, az) instead of the area's middle, and runs at most 200 m
  (`min(R * 2, 200)`) before starting again. Tap: the bolt strikes at the aim (ax, az), not the area's middle (so at
  whole-map size it is not put in the middle of the map).

Rain (src/gpu/sim.js, src/gpu/wgsl/sim.js):
- Baseline finding (its words, 03:25): "today's storm makes no rain at 14 m and hits a single sky column at 50 m
  (the rain call is narrower than the sky's grid)". The air box is 96 x 96 columns over 2 x 3072 m (64 m a column;
  48 columns, 128 m, on smaller maps).
- Each storm's rain radius sent to the GPU is max(r, 1.5 * the air's column) (96 m on the usual map), so the nearest
  column is inside its full inner half; its call is strength * (0.35 + 0.65 * clamp((r - 4) / 296)): a 4 m storm
  calls 0.35, 300 m and wider 1 (`STORM_RAIN = [0.35, 1]`).
- New uniform `storms : array<vec4f, 3>` at the end of the Sim struct (`SIM_STORMS = SIM_REST + 4`, SIM_FLOATS + 12):
  x, z, rain radius, call. New WGSL helper `rainCalled(q)`: the max of the sky's one call (as before) and the three
  storms' `w * areaOf(distance, radius)`. It replaces the call in the two air stages only (the CLOUDS stage, per
  voxel, and the column pass SKY2D). Flat code, no loop added (three extra areaOf per voxel/column); it was not timed.

Sky (src/gpu/engine.js):
- `export const STORMS = 3, STORM_FLOATS = 8, STORM_GUST = 0.25` (tested equal to the powers' figures).
- `skyFx.storms` (3 x 8, world metres) is a copy of world.sky.storms with x, z moved to world metres.
- `skyFx.storm` (frame uniforms 400..403, which the present cloud shaders draw as one tower) is now chosen: score
  whole map 10 s; held 1 + 3 s; else s / (1 + d / 1500) (d: camera distance beyond its radius); the sky's one rain
  call wins when 2 * rainCall > best score (then as before: 2600 m, strength rainCall). Tower radius 1000 + 1.6 r
  (whole map 1e5); target strength s * (0.5 + 0.5 smoothstep(4, 300, r)) (a 50 m storm 0.53 of a wide one's; its test comment says 0.54). It
  grows 0.12 a second, falls 1/40 a second; when the storm to show is far from the tower (> 0.3 x the smaller
  radius away, or radius off by more than 3x) the tower first sinks (0.5 a second) and then rises at the new place.
- Cloud marks (`_cloudEdits`): every storm with s > 0.05 stamps gathered cloud, rate 0.08 s, radius min(3000,
  600 + r) (whole map: 3000 m at the camera, u[32], u[34]). The sky's rain call now stamps at its own spot, rate
  0.08 rainCall, radius min(3000, 600 + rainRadius) (before: only when rainCall > 0, at the tower, 0.6 x tower radius).
- Shadow map full refresh: no longer every frame while a storm stands; only while its strength changes by more than
  0.002 a frame, it moves more than 20 m, or its radius changes by more than 1 % (the stored previous fx.storm in
  `_stormRef`).
- Driven winds with mode GUST do not push the clouds (fx.push stays 0 for them, but they still take a push slot).
- `resetSky` also clears skyFx.storms.

Interface for the clouds (the session wrote it only in code comments, engine.js above `_skyPowers`; notes/storm.md
was never written). Restated from the code:
- `world.sky.storms` = `powers.storms` (same array object, set once in src/main.js): 3 storms x 8 floats, window
  metres: x, z, radius m (1e5: whole map), strength 0..1 (0: no storm) | age s, life left 0..1 (1 while held), held
  0/1, whole map 0/1.
- `engine.skyFx.storms`: the same in world metres (x + worldPos[0], z + worldPos[1]).
- `engine.skyFx.storm` (frame uniforms 400..403): one tower for the present clouds: x, z world m, radius, grown 0..1.
- Cloud marks: one gather stamp per storm (above) and one for the sky's rain call.
- The rain itself comes from the Sim uniform `storms` (above); it does not depend on the cloud shaders.

Sound (src/audio/sound.js): thunder beyond 900 m keeps fading: a further factor
`(1 - 0.8 * clamp((dist - 900) / 2100))`, down to 0.2 at 3000 m, on top of the old distance term. One voice: a clap fainter than half of one still rolling is dropped
(`_boomEnd`, `_boomK`). This applies to every caller of sound.thunder (meteor, ring of force too).

Icon (src/ui/touch.js): a cloud with a bolt under it. It drew candidates with a playwright page (icon.cjs in its
scratchpad) at 38 px and 92 px, compared five, and kept
`<path d="M6.500 12.500a4.250 4.250 0 0 1 .5-8.470A5.500 5.500 0 0 1 17.600 5.200 3.700 3.700 0 0 1 17.500 12.500z" .../>
<path d="M13.400 13.400L8 20h3.300L9.900 24l5.900-7h-3.300l1.900-3.600z" .../>`.

## Built

File by file, as the patch holds it.

- src/game/powers.js (+168/-29): header table and rules rewritten for the Storm; NAMES[5] = 'Storm';
  WIDE[5] = true; `STORM`, `STORM_FLOATS`, `GUST` exported; constructor: `storms` (Float32Array 24), `_storms`,
  `_held`, `skyWind` (replacing `_t`; `_next` now only for mist); `shift` moves the storms; `reset` clears them.
  New methods: `_storm(x, z, r, whole)` (take hold of an existing storm or make one, evicting the one nearest its
  end), `_endGust(st)`, `_letGo(st)` (life from strength), `_stormsStep(dt, player, mapSize)` (reactions, life,
  drift, bolts, gusts, then writes `this.storms`). In `update`: the LIGHTNING held branch now builds `this._held`
  (follows the aim at k = min(1, 3 dt), sets whole, r, strength, charge; form 'Storm'); chain from the aim, 200 m
  cap; tap bolt at the aim; after the release block: a storm no longer held is let go (or dropped if it was the
  start of a slide), then `_stormsStep` runs every frame.
- src/gpu/wgsl/sim.js (+13/-3): SIM_FLOATS + 12, `SIM_STORMS`, struct field `storms`, `rainCalled()`, used in the
  CLOUDS stage and the SKY2D pass.
- src/gpu/sim.js (+13/-1): imports SIM_STORMS; `export const STORM_RAIN = [0.35, 1]`; writes the three storms'
  uniforms from world.sky.storms each step (radius floor 1.5 x `_fieldCell(fields.C)`).
- src/gpu/engine.js (+56/-17): constants STORMS, STORM_FLOATS, STORM_GUST; skyFx.storms; shadow refresh rule
  (`_stormRef`); resetSky clears storms; `_cloudEdits` stamps per storm and for the rain call; `_skyPowers` picks the
  tower from the storms or the rain call, sinks/rises on a change of place, GUST winds do not push.
- src/main.js (+3): `world.sky.storms = powers.storms; powers.skyWind = () => world.wind;` after `new Powers`. The
  per-frame copy of powers.sky.rain into world.sky.rainCall (line ~428) is unchanged.
- src/ui/touch.js (+3/-2): the storm icon; the header comment says the storm's slider goes to the whole map.
- src/audio/sound.js (+13/-6): thunder far fade and one-voice gate; comments name the storm.
- tools/tests/powers.test.mjs (+127/-17): WIDE-driven size checks (replacing "every power but the wind"); NAMES with
  Storm; the old "lightning held" check replaced by the storm block (held at 0.6 = 169 m shown as "150 m"; build;
  meter; old rain call left at 0; gusts; let go; a minute later; weakening; gone after two minutes; a weak storm
  lives a minute; three at once; eviction; take hold again; a smaller one inside is its own; whole map (middle,
  gusts, bolts round the player statistically over 60 s: 0.5 < share within 256 m < 0.9, none past 1 km); held
  again is the same storm; a sized storm inside it; tap at the top is at the aim; slid chain to 200 m; drift with
  the sky wind; small storms drift less; driven wind carries it; gale/heat/crush wear; lift feeds; far heat does
  nothing; stopped time; rewind; black hole; window shift; reset; slide start). The spike test taps at the 14 m
  place (A14) since the slider now runs to 1500 m. The gusts test expects mode GUST and a free gust brush after.
- tools/tests/storm.test.mjs (new, 79 lines, node, no GPU): engine/powers constants agree; SIM_STORMS + 12 === SIM_FLOATS;
  a held storm's skyFx.storms in world metres; tower over it (1000 + 1.6 r, about 0.53 of full for 50 m); tower follows
  a weakening storm; gone after; two storms: tower at the one the eye is at, sinks and rises at the other; whole
  map tower 1e5 full height; a small storm inside does not take the tower; the rain call still builds the old
  tower (2600 m) and dies over 40 s; GUST does not push the clouds, a wind does. Calls
  `Engine.prototype._skyPowers` on a stub.
- tools/tests/storm.js (new, 65 lines, phys.cjs browser script): holds a storm at `size` (4..1500 or whole), `hold` ms, lets
  it run `after` steps, `form` held/slid/tap, `two` extra storms; reports the sky map rain (mm/s, columns, m3/s),
  ground wetness and water, skyFx.storm, brushes, cloud marks, probe rain, counts; pictures 'held' and 'free'.
- tools/tests/views-clouds.js: storm views cast at the 50 m place (`STORM50`) and no longer set world.sky.rainCall
  by hand.
- tools/tests/lab-spikes.js: '5 thunderstorm' renamed '5 storm'; the three storm rows use area 0.324 (30 m on the
  wide slider) instead of 0.8.
- tools/touch-test.cjs: page two's first button is "the storm"; its slider top must read 'whole map'.

## Measured

- Baseline (old code, prairie, held 6 s, software GPU, base-rain.js; each run took ~720 s):
  - 50 m (area 1): sky map 96 x 96, map 3072 m; maxRain 0.000747 in 1 column (rainCols 1); at the centre 0.000747;
    light at the centre 1; probe rain 0.0000461; skyFx.storm [10794.4, 10733.6, 2600, 0.692]; wind [5.66, 1.95].
  - 14 m (area 0.5): radius 14.14; no rain anywhere (maxRain 0, rainCols 0, probe 0); skyFx.storm as above.
  - It looked at base50-held.png (03:25:22); the transcript does not say what it saw.
- Unit tests during the build (powers.test.mjs): failures it fixed in order (03:30:42, 03:35:59, 03:36:44, 03:37:01),
  then 8 runs all passed (03:37:13). The whole-map bolt check was made statistical after it failed 4 of 6 runs with
  five samples. storm.test.mjs: all 14 passed at 03:38:42.
- Build 03:37:13: "build 446 (e0f4655+)  main.L33KH542.js 1143 kB  mapgen.worker.GB7HF6SI.js 215 kB".
- Icon pictures (icon.png, 03:33:38 and 03:33:55): candidates compared; result only seen in the choice it made.
- Pictures of the new storm: two runs launched at 03:37:55 (tools/tests/storm.js, prairie, size=50 and size=whole,
  after=30, 1204x540, outputs p50.png / pwhole.png in its scratchpad). At 03:39:05 their logs were still empty; no
  result was ever read. No costs, rehearsals, no-compile runs or stage timings were measured.

## Messages

It sent no message to the coordinator or any other session (no send_message call). Its progress lines, verbatim:
- 03:11:17 "Baseline first: I'm measuring what today's thunderstorm actually does (rain footprint, look) at small
  sizes before changing it."
- 03:22:32 "Baseline runs are taking longer than expected; checking whether they are stuck."
- 03:25:22 "Baseline done: today's storm makes no rain at 14 m and hits a single sky column at 50 m (the rain call
  is narrower than the sky's grid). Looking at the picture, then building."
- 03:28:04 "Writing the Storm power's CPU side in `powers.js` now (storms list, build while held, life after
  release, reactions)."
- 03:32:34 "Wiring the storms into the engine's sky data now (world-metre storm list, which one the present clouds
  draw, cloud stamps, shadow refresh)."
- 03:34:58 "Now the unit tests for the Storm power (rewriting the lightning lines of `powers.test.mjs`)."
- 03:37:07 "Making the whole-map bolt test statistical (it was flaky with five samples), then building and looking
  at the first pictures."
- 03:39:07 (system) "You've hit your Fable limit · resets Dec 11, 1am (UTC). Switch to another model to continue."

## Left to do

In its own order (its task list), as precisely as the transcript allows:

1. The step it was on: task 3 was in progress and task 4 had just begun. Its last command (03:39:05) updated the
   scripts that cast the old lightning (views-clouds.js, lab-spikes.js, touch-test.cjs), printed `git diff --stat`
   and read the logs of the two picture runs (storm.js at 50 m and whole map), which were still empty. Next: wait
   for those runs, look at held.png / free.png and the reported numbers (sky map rain, wet ground, tower, marks),
   and fix what looks wrong.
2. Rest of task 3 ("icon, hints, toast, sound" etc.): icon and sound are done; NAMES gives the toast "Storm". Not
   seen done (my reading, not its statement): any hint text beyond the form names 'Storm' / 'Chain lightning' /
   'Bolt'; tools/tests/powers-views.js still casts LIGHTNING at area 0.8 (now 600 m, not 30 m);
   tools/tests/reset-storm.js still describes "the lightning power"; src/game/benchscript.js comments say
   "thunderstorm" and its BOLT cast uses area 0.8 (the development branch's 7b90c0c `benchArea` maps that back to
   30 m once merged).
3. Task 4: pictures at 1204 x 540 of held / slid / tapped at 50 m, 300 m, 1500 m and whole map in prairie, desert,
   snow (storm.js takes size, form, two); `node tools/bench-dry.cjs costs`; the three rehearsals; no-compile.js and
   no-compile-marks.js; counts vs 50 m; per common.txt also time the CLOUDS and SKY2D stages before and after
   (rainCalled adds work there) and keep a handful of small pictures under notes/storm/.
4. Task 5: adversarial review workflow on its own diff; notes/storm.md with "Interface for the clouds" (the content
   is restated under Design above); merge the development branch (the patch applies cleanly to ceb4510, see
   Checked); rerun tests; push to ccr-b27f577a-uc4k9k-storm; send_message to the coordinator.

## For other packages

- clouds-new: the interface above. The storms are data only: world.sky.storms / skyFx.storms (3 x 8), skyFx.storm
  (one tower, uniforms 400..403), cloud-mark gather stamps per storm and for the rain call. A storm's gusts are
  wind brushes with mode 0.25 (GUST); the present sky does not let them push the clouds; the new clouds should
  keep that rule. The rain no longer depends on the cloud shaders (Sim uniform `storms`).
- wide-water-ice: world.sky's fields are unchanged and the Storm no longer writes powers.sky.rain, so the sky's one
  rain call (main.js copies powers.sky.rain each frame) is the Water power's alone. Changed for it: the rain call
  now also stamps gathered cloud at its own spot (rate 0.08 x call, radius min(3000, 600 + rainRadius)) and still
  builds the old 2600 m tower when it outranks the storms (2 x call > the best storm's score). A storm let go is
  fed by wide rain (water brush in slot 0, still, r >= 12) and worn by a wide freeze (ice brush, still, r >= 12).
- Anyone adding to the Sim uniform struct: it now ends with `storms : array<vec4f, 3>` (SIM_FLOATS + 12);
  storm.test.mjs checks SIM_STORMS + 12 === SIM_FLOATS, so new fields go after it and that test changes.
- Coordinator (one-line clashes): WIDE[5] = true; the powers.test.mjs line "every power but the wind" is replaced by
  two WIDE-driven checks that cover other packages' WIDE flips by themselves, plus a check that the wind and storm
  are wide and gravity, fire, space are not.
- Sound: the one-voice gate and the far fade apply to every sound.thunder caller (meteor, ring of force).
- Driven winds: a storm let go holds one pulse slot (of the brushes) for its gusts for its whole life, so up to
  three slots are taken while three storms live; the gusts count as driven winds in the simulation's four-wind
  limit.
- folk-blame (my observation): storms now strike for minutes after the thumb lifts; those bolts come through
  powers.thunder like any other.

## Replay

- Faithful. Every change came from 13 Bash python scripts (03:27:13 .. 03:39:05) and 2 Write calls; no Edit,
  MultiEdit, subagent or workflow was used. I re-ran each python script unchanged with the worktree as the
  current directory (they use relative paths), and wrote the two files from the Write inputs. All asserts held. The
  first script (03:27:13) uses plain str.replace without asserts; I checked each of its seven replacements matched
  exactly once. The test outputs after each step matched the transcript's (the same failures with the same numbers at
  03:30:42 and 03:35:59, apart from the random gust strengths and the old spike check 'a bolt tapped strikes the
  tallest thing', which failed at random in one run on each side before 03:36:44 changed it; all passing after
  03:37:13), and the final `git diff --stat` matches its last one exactly.
- Not redone (they change no repository file): npm ci and builds; the server (node tools/serve.mjs 8080 dist) and
  the phys.cjs browser runs; the icon picture runs (the first wrote /home/user/biomesss/shots/icon.png, which it
  moved out to its scratchpad at 03:33:42; git status then showed no stray file).
- Files outside the repository: its scratchpad /tmp/claude-0/s/062787447058/scratchpad held base-rain.js (the
  baseline script, below), icon.cjs (the icon page), logs and pictures. The findings in them are the baseline
  numbers under Measured; the pictures are lost with the container. base-rain.js as written:

```js
// baseline: today's thunderstorm held at a given size; what rain does the sky map hold?
const prm = new URLSearchParams(location.search), P = g.powers, out = {};
const area = +(prm.get('area') || 1), ms = +(prm.get('ms') || 6000);
const [sx, sz] = g.map.meta.start, yaw = g.map.meta.startYaw || 0;
const tx = sx + Math.sin(yaw) * 60, tz = sz - Math.cos(yaw) * 60;
g.pause(true); await h.run(8);
await h.stand(sx, sz, yaw, -0.1, 7);
const input = { sel: 5, area, cast: { down: true, pressed: true, released: false, heldMs: 0, dx: 0, dy: 0, hasDir: false, mag: 1, peak: 1 } };
const aim = { x: tx, y: g.map.solidAt(tx, tz), z: tz };
for (let t = 0; t <= ms; t += 33.3) {
  input.cast.heldMs = t; P.update(1 / 30, input, g.player, aim, g.camera.yaw, g.map.size); input.cast.pressed = false;
  g.world.sky.rainCall = P.sky.rain; g.world.sky.rainX = P.sky.rainX; g.world.sky.rainZ = P.sky.rainZ; g.world.sky.rainRadius = P.sky.radius || 90;
  await h.run(1);
}
const K = await h.read('K'), n = Math.sqrt(K.length / 4), size = g.map.size;
let mx = 0, cnt = 0; for (let k = 0; k < K.length; k += 4) { if (K[k] > mx) mx = K[k]; if (K[k] > 1e-6) cnt++; }
const ci = Math.floor((tx + 0.5 * size) / (2 * size) * n), cj = Math.floor((tz + 0.5 * size) / (2 * size) * n);
out.n = n; out.size = size; out.radius = P.sky.radius; out.maxRain = mx; out.rainCols = cnt; out.atCentre = K[(cj * n + ci) * 4]; out.lightCentre = K[(cj * n + ci) * 4 + 1];
out.probeRain = g.engine.sim.probe[52]; out.storm = Array.from(g.engine.skyFx.storm);
out.wind = g.world.wind.slice();
await h.shot('held');
return out;
```

  Run as: `node tools/phys.cjs <scratch>/base-rain.js --url "?place=prairie&nogov&nofolk&area=1&ms=6000" --out
  <scratch>/shots/base50.png --w 1204 --h 540` (and area=0.5 for 14 m).

## Checked

In the replay worktree at e0f4655 + patch (node_modules linked from the main checkout):
- `DIST=... node tools/build.mjs`: "build 446 (e0f4655+)  main.L33KH542.js 1143 kB  mapgen.worker.GB7HF6SI.js 215 kB"
  (the same names and sizes the session's own build printed).
- flight.test.mjs: exit 0, all passed. powers.test.mjs: exit 0, all passed (and 12 more runs: no failure).
  governor.test.mjs: exit 0, no FAIL. lod.test.mjs: exit 0, all passed. makerect.test.mjs: exit 0, byte-identical
  for every field (756 cases). cloud-forms.test.mjs: exit 0, all passed. storm.test.mjs (the session's): exit 0,
  all 14 passed.
- The patch also applies cleanly (git apply --check and --3way) on the development head ceb4510 as it stood during
  this salvage; there powers.test.mjs and storm.test.mjs both exit 0. Not checked: anything in a browser or on a GPU.

## Check

A second, independent check (2026-12-04, after the salvage). The patch was not changed.

- Applies: yes. In a fresh detached worktree at e0f4655, `git apply --index storm.patch` applied with no
  error. 13 files, +557/-91 (this count includes the two new files, tools/tests/storm.js and
  tools/tests/storm.test.mjs).
- Builds: yes. `node tools/build.mjs` printed "build 446 (e0f4655+)  main.L33KH542.js 1143 kB
  mapgen.worker.GB7HF6SI.js 215 kB".
- Tests: flight, powers, lod and cloud-forms printed "all passed". governor ended with a PASS and printed no
  FAIL. makerect printed "byte-identical for every field" (756 cases). storm.test.mjs printed "all passed".
- What I read: the newest page of the session's assistant events (03:33:27 to 03:39:09 UTC; the page holds the
  session's last 21 tool calls before the usage-limit messages). From it I confirmed five late changes in the patch:
  1. The Storm icon in src/ui/touch.js (03:34:13): the moved cloud path and the new bolt path
     "M13.400 13.400L8 20h3.300L9.900 24l5.900-7h-3.300l1.900-3.600z" are in the patch.
  2. The thunder in src/audio/sound.js (same script): the fade beyond 900 m, `(dist - 900) / 2100`, is in the patch.
  3. The powers.test.mjs rewrites (03:35:59, 03:36:44, 03:37:01, 03:37:13): the WIDE import and the not-wide size
     check, `near(R6, 169, 1)`, `near(mine.x, 1110, 5)`, the storm moved to (1560, 1420), and the whole-map bolt
     check over 30 s (`nearBy > 0.5 && nearBy < 0.9`) are all in the patch.
  4. The two Write calls, tools/tests/storm.js (03:37:53) and tools/tests/storm.test.mjs (03:38:41): both files in
     the patched tree are byte-identical to the content the session wrote.
  5. The session's last edit (03:39:05), a script that changed tools/tests/views-clouds.js (STORM50 and the "storm"
     view), tools/tests/lab-spikes.js and tools/touch-test.cjs: I ran that script unchanged on the base (e0f4655)
     copies of the three files. It ran without an assert failing, and all three results are byte-identical to the
     patched files.
- Files the patch lacks: none in the repository, as far as this page shows. The session wrote shots/icon.png into
  the repository by mistake and moved it out to its scratch folder at 03:33:42. The pictures and the logs of the
  two storm runs started at 03:37:55 (p50, pwhole) were in the lost container's scratch folder. They are not
  recoverable and were never read.
- Corrected: nothing.
- Still missing (unchanged from above): the pictures and run logs, the session's reasoning, and tasks 3 (rest), 4
  and 5. Not checked here: older transcript pages (the salvage above replayed them), and anything in a browser or
  on a GPU.
