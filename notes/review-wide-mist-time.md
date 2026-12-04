# Review of wide-mist-time (f5dd173 against dev 8f2a079): stopped part-way

Stopped on the coordinator's word (cloud sessions cut to two). No sceptic pass was run, so nothing below has been
refuted or confirmed by a second reader, except where it says "checked". Base build served from a worktree at
8f2a079, head at f5dd173, both built in the reviewer's container.

## Findings (none blocking)

| id | severity | how sure | finding |
|---|---|---|---|
| L2 | minor | seen in pictures + isolated (not sceptic-checked) | whole-map mark's centre dot smears bright specks on far land, unfogged |
| C3 | minor | code reading only | a long whole-map rewind early in a place freezes `world.time` at 0 |
| C2 | minor | code reading only | whole-map bank runs a wasted `bankPath` per pixel |
| L1 | minor (tooling) | checked: rerun with the fix gives bit-identical pictures | still-ab.js does not reset the new `E.shown` |
| C1 | information | timing inconclusive | the +8 % "no mist" slowdown on the software GPU |
| B1 | unverified lead | one probe, not followed up | the time hint and `look` lag behind the pace |

**L2. The whole-map power mark leaves bright specks on far land, drawn over the fog.**
- Pictures: review-wide-mist-time/wide-snow-mist-slid-whole-7s.jpg (a white strip mid-screen, clear while nearer
  trees are hazed) and wide-desert-mist-held-whole.jpg (scattered specks). The same streak is in the package's own
  notes/wide-mist-time/prairie-mist-slid-whole-7s.jpg. In a rewind the patch is yellow (Time's mark colour).
- Isolation: the specks are absent in a clear picture from the same eye. They stay with particles off and with plants
  and grass off. Their colour, 219,221,223, is Mist's mark colour.
- Cause (look reviewer's reading):
  - A whole-map cast sets `ringR = 0` (powers.js ~832), so groundMark draws only its centre dot.
  - That dot is `px * 1.1` wide, where px is fwidth(xz), which at grazing far pixels is hundreds of metres.
  - terrain.js and painted.js mix the mark in after airBetween, so it is the one thing left unfogged. It will
    sparkle as the eye moves.
- Already present at base in kind (the dot), but made visible by the fog.
- Fix: for a whole-map cast draw no dot, or cap the dot's width or fade it by `1 - smoothstep(1, 4, px)`.

**C3. A long whole-map rewind early in a place freezes `world.time` at 0.**
- Where: main.js:526 `world.time = max(0, …)`; engine.js:397 clamps `shown` the same way.
- Failing case: load a place, wait 20 s, rewind the whole map at full for 15 s. Then:
  - The rain-drop hash at wgsl/sim.js:2491 hits the same water cells every step; that pass's dt is not time-scaled.
  - The wind crests (:2494), the swell (:418) and the sway clock stand still until the rewind ends.
- Fix: let them go negative, or feed the hashes a separate time that always increases.

**C2. The whole-map bank wastes one `bankPath` per bank per pixel.**
- Where: common.js:371-372. The whole-map bank always has k.x = 1, so the second `bankPath` is multiplied by 0: one
  sqrt and three divisions per pixel (and per particle vertex) for nothing.
- Fix: guard it with `if (k.x > 1.0)` (a uniform branch), and hoist `1/a` in bankPath.
- Whole-map fog per pixel when on: the 8-puff loop plus up to 6 bankPath (6 sqrt, about 20 divisions). No texture
  reads, uniform branches. Also runs per sky pixel and per particle vertex, and no knob sheds it.

**L1 (tooling). still-ab.js gives false differences after this change.**
- engine.js now feeds u[35] (F.cam.w: sway, ripples) from the new `E.shown`. still-ab.js resets only `E.time = 0`.
- Fix: `E.time = 0; E.shown = 0;` (review-wide-mist-time/still-ab-shown.js).
- With that, all six views are bit-identical to base except the build label: prairie start/h60, snow start/h300,
  desert start/h300. So the picture with no mist and no time cast is unchanged.

**C1. The +8 % "no mist" slowdown on the software GPU.**
- Code lens: on a real GPU the only new idle per-pixel work is the sky pass's `timeSky` (one uniform load and a
  compare, terrain.js:141-144). No new passes, dispatches, textures or bindings. Frame UBO 1728 to 1840 B, already
  uploaded every frame.
- Likely cause (not confirmed): SwiftShader runs masked branches without skipping, so the new wide-mist block
  (common.js:359-378) and particles.js:100-106 run idle there. On Adreno the uniform branch is skipped.
- My timing (mist-cost.js "off", wall ms per run, one run each, then stopped):

  | build | off | whole | bank300 |
  |---|---|---|---|
  | base 8090, run 1 | 3430 | 3230 | 3195 |
  | base 8090, run 2 | 3260 | 3273 | 3078 |
  | head 8091 | 3125 | — | — |

  The behaviour lens: base 3437.6, head 3125.1. So idle head was not slower than base in these runs: inconclusive,
  noise of about ±5 %.
- A scratch build with common.js:359-378 removed was made, but its timing was not run (stopped). Next step: compare it
  against head and base, alternating, several rounds.

**B1 (unverified lead, one probe, not followed up). The time hint and `look` seem to lag the pace.**
- The behaviour probe's phases, in order (pace, hint):
  - after a stopped tap: 0.02, "Time stopped"
  - fast-forward held 8 frames: pace still 0.067, hint "Fast forward"
  - let go: pace 5.93, hint "Time stopped"
  - held rewind: pace 3.11, hint "Rewind"
  - rewind let go: pace -1.46, hint "Time stopped"
- `look` stayed 4.543 throughout. This may be the earlier stop pulse (8 s, kept) still alive in another slot, so it
  may be right. Check: one cast at a time, with pulses cleared between.
- Probe: the behaviour scratch (time-probe.js), not kept.

## Checks run

- **Code lens (done):** read every source file of the diff; Frame offsets match (mist 432..459, 1840 B); nothing
  created during play.
  - powers.test and governor.test pass.
  - Reset clears banks, clearings, wide and clock (also seen live, below).
  - `shift()` moves the banks, clearings and wide.
  - Garbage: only `windAt` arrays per bank per frame (an existing pattern).
- **Sword hook (code lens):** the `timeSide` factor goes cleanly on `f` at powers.js:310 (both pace and look come from
  it). Other kind-16 disc readers for the Sword's merge: `_mistWide` powers.js:596 and the cloud lag loop in
  `_skyPowers` (engine.js ~893).
- **Look lens (done):**
  - With no mist and no time cast: bit-identical to base in six views (with L1's fix).
  - Wide forms on 8091: whole-map held mist, slid bank, stopped time and rewind, in prairie, desert and snow.
  - They match the package's pictures: an even fog with no wall, bands or seams, the sky fogged alike, readable
    stopped time. Rewind's sepia is subtle in snow, which is the design.
- **Behaviour lens (stopped part-way):**
  - Rehearsals `PORT=8091 bench-dry check`, `&benchplace=snow` and `&benchplace=desert`: errors none each.
  - no-compile.js with a whole-map mist and time live: PASS, 0 creations at every level.
  - Reset after whole-map mist and stopped time: banks, clearings, wide, brushes and pulses all clear. Pace 1, look 0,
    hint empty, the mist and time uniforms zeroed one frame after. No NaN.
  - A window shift: pictures taken, not analysed.
  - Time probe (stopped, fast-forward, under a storm, rewind): no NaN in the UBO or the fields, water constant, land
    unchanged. See B1.
- **Not run:** the sceptic pass; place change; `bench-costs.test.mjs` garbage; the unit tests flight/powers/governor
  from the behaviour lens (the code lens ran powers and governor); the C1 timing with the scratch build; a long
  rewind for C3; whole-map fog cost on the phone (no phone here).
