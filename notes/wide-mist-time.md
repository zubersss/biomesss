# wide-mist-time (round 5, restarted)

Branch ccr-b27f577a-uc4k9k-wide-mist-time. Carries on the stopped session's work (tools/workflows/salvage/wide-mist-time/
NOTES.md holds its whole design, the two critics' reports and the replay); this file says what the tree holds now and
what was decided after the restart. Its decisions stand except where said below.

## What the owner will see (plain words)

Mist (the size slider now runs 4 m .. 1500 m, then "whole map"):
- Up to 50 m: puffs of fog, exactly as before.
- Held still, over 50 m: a fog bank lies over the area chosen (the whole map: over everything). Within a second a thin
  mist, then it thickens the longer it is held: after about six seconds sight ends at some tens of metres. Let go, it
  stays half a minute and lifts over its last twelve seconds. The hint says "Mist · whole map" when it is the map's.
- Slid ("Fog bank"): a bank sets out up wind of where you aim and rolls toward and over you; held on, the next one
  follows. Over the whole map a fog front rolls in and stays.
- Tapped ("Fog"): a fog that comes in a second and is gone in ten. Flicked, it drifts that way.
- Other powers on it: a gale thins and blows it away (a whole-map gale clears a whole-map fog in a couple of seconds),
  heat burns a clearing in it, ice freezes it out, a whirl's core and the black hole open holes, a gather draws puffs
  of it in, a lift raises a cloud of it, a bolt thins it, slowed or rewound time holds it or takes it back. The folk
  near where a new bank (up to 400 m) was cast stop and puzzle at it once; nobody blames the player for fog, and a
  bank hides the player from the folk as it hides them from the player.
Time (4 m .. 1500 m, then the whole map):
- Held still: slow time; slid away: fast forward (up to 8x); slid toward you: rewind; tapped: time stops (3 s small,
  up to 8 s wide). Over the whole map all of it runs so: the fields, the plants' sway, rain and weather, the clouds'
  drift, the folk and animals, the dust devils. With no rim to see, the whole picture and the sky take the look:
  slowed cold and pale, sped up warm, rewound like an old photograph, stopped almost grey; the hint says
  "... · whole map". A whole-map rewind takes the land back to how it was made and heals the clouds' marks.

Pictures (602 x 270, from 1204 x 540) in notes/wide-mist-time/: prairie-mist-held-300, prairie-mist-held-whole,
prairie-mist-slid-whole-7s, prairie-mist-tap-50-8s, prairie-time-stopped-whole, prairie-time-rewind-whole,
snow-mist-held-whole, snow-mist-whole-gale-lane, snow-mist-whole-heat-clearing, desert-mist-held-1500,
desert-mist-slid-1500-2s, desert-time-slow-whole. (All forms at 50, 300, 1500 m and the whole map were taken in the
three places and looked at: tools/tests/wide-views.js.)

What the owner's Quick check should show: 'pass: picture' with no mist within 3 % of build 507's (see Timings). The
Quick check casts no bank and no wide time (benchArea keeps its route the same as earlier builds), so the whole-map
fog's phone cost is the per-pixel estimate under Risks, not a Quick-check figure. No new knob is needed (no pass,
draw, texture or particle added).

Seen in the pictures: a thin bright line along the horizon through a wide fog. It was not a land seam but the power's
ground mark on edge pixels (its lines are drawn at least a pixel wide, and there a pixel spans hundreds of metres);
the coordinator's fix round fades the mark out where a pixel spans far more ground than its lines.

## Steps since the restart

1. Branch from e0f4655, the recovered patch applied and committed (ec0ea85), the development branch (build 507) merged
   (one conflict in engine.js `_editStampAt`: the development side's box of marks kept, the whole-map heal line kept
   in front of its `burn + gather <= 0` return; `sh: 0` added to cloudEdit's first state).
2. The one failing check ("rewind let go, nothing lingers"): **the pulse stays** (over the whole map a rewind ending
   at a blow pops the whole screen's look; the look-and-play critic's point 8). The check now asks that it eases off
   and is gone within 0.8 s.
3. Phone-cost must-fix 1 (a bank whited out far ridges seen through it): in fogBanks' wide block a climbing line of
   sight now ends where it has climbed past the fog's top over the eye (`ea`, `eb` = min(dist, top / max(rd.y, 0.02))
   for rd.y > 0, per bank, from F.mist[5].z, .w). Two selects and one divide, flat; no new branch.
4. Phone-cost must-fix 2 (the sky's shortened distance cut the puffs too): the sky pass passes 2500 m again, as before
   this package; the wide block ends the sky's line itself by the rule of step 3. (terrain.js: the `fogD` line gone.)
5. Phone-cost should-fix: banks take the simulation's fog slots first (slots 7, 6, ... down; a puff put out of the
   simulation is still drawn); the eye's height over each bank's ground is eased (2.5/s, about a second;
   powers.wideFog takes dt) so a camera over a drop or a flyer over a ridge no longer flips the fog in one frame;
   rewind snaps the ice home once within 1e-4 (wgsl/sim.js water depth, inside the rewind branch that was already
   there: one select; the tile can rest again after a whole-map freeze + rewind in the snow); the clouds' drift pace
   capped at 3.
6. Look-and-play: particles take the fog (wgsl/particles.js vertex stage, under `F.fx.z > 0`: one fogBanks call per
   vertex: lit particles go the fog's colour, glows dim). Folk: a new bank up to 400 m across is told to the folk once
   through `folk.happened({ kind: 'mist', harm: 0, fromPlayer: false })` (main.js, after folk.update): those near
   stop and puzzle; never blame (harm 0, not from the player's body: folk-blame's rules, its code untouched). Wider
   banks are weather: not told.
7. Unit checks for the wide forms (powers.test.mjs, before "every power in every form"): mist whole held 1 s / 8 s /
   let go 10 s / 31 s; 300 m held; 300 m tapped comes and goes; whole-map slid front rolls; time whole held (clock
   slowed, hint), rewind (clock backward), let go (back to 1), stop (still at 5 s, running at 9 s). All pass.
8. Benchmark sizes (salvage Left to do 6): already settled on the development branch (benchArea keeps the old
   metres for powers that became wide). Nothing to do.

9. Adversarial review of the diff (one read-only agent): no index or NaN faults found (the 28 floats line up with the
   WGSL readers; bankPath stays finite at r = 1e5; time pace stays in [-1.5, 8]; folk.happened with harm 0 never
   blames). Acted on: a line coming down from above the fog now enters it no sooner than at the fog's top (F.mist[6].y,
   .z, written by wideFog: flyers, birds, smoke over a fogged valley are no longer fogged as if on the ground); each
   start is kept at most its end (WGSL clamp with low > high differs between GPUs: SPIR-V's FClamp is undefined);
   clearings use the widest stretch of both banks; the eye's eased height is kept on the bank, not its slot; a
   clearing opens once a frame however many banks the power stands in; the ' · whole map' hints made once; the folk
   are told where a bank was cast (a sent bank starts far up wind). Not acted on: the per-frame `windAt` arrays and the
   `timeAt` object for the dust devils (the puffs already did the same; small), the full fogBanks per particle vertex
   (see risks).

## Timings

tools/tests/mist-cost.js, prairie start, eye on the ground looking at the horizon (pitch 0.1), 602 x 270 (the software
GPU stamps no render pass and its picture pass at 1204 x 540 runs over the timer's 1 s cap, so the drawing is timed by
the wall clock per frame with the simulation and the clouds switched off; 8 frames a case, a round = every case once).
"Before" = the development branch f0df5ae (build 508), "after" = this branch at 5657456 + the mist-cost change.

| drawing, ms a frame | no mist | whole-map bank at full | 300 m bank |
|---|---|---|---|
| before, round 1 / 2 | 1100 / 1106 | (no banks: 1131 / 1156) | (1175 / 1169) |
| after, round 1 / 2 | 1219 / 1200 | 1263 / 1238 | 1231 / 1219 |

- The banks themselves cost little over no mist on the same build: whole map +3.3 %, 300 m +1.3 % (within the noise:
  the before build's three identical cases spread 6 %).
- **Warning: with no mist at all, after is over before in most pairs.** No mist, ms a frame (before / after):
  run one after the other: 1100/1219, 1106/1200, 1300/1475, 1369/1281, 1256/1344; run at the same moment (two
  browsers): 2044/2169, 2106/2319, 3075/3494 (four browsers). Mean +8 %, 7 of 8 pairs over.
  Bisect: this branch without the wide fog block (v1): 1275, 1250 (sequential, no before beside it); also with the
  development branch's particle and sky shaders (v2): 1244, 1213; with every shader as on the development branch, only
  this branch's JS (v3): beside before 2013/1863 (+8 %) and 2856/2839 (+1 %), and sequentially 1300, 1319 against a
  before of 1319 run right after. The page's own work a frame (JS) is 0.2 ms in both builds: the frame is all GPU.
  The machine drifted 1100 -> 1370 over the hour; identical builds differ by up to 8 % between runs.
  Reading: the software GPU here cannot resolve a difference under about 10 %; half of the gap is still there with
  identical shaders. Nothing was found to undo. **For the phone: the Quick check should compare 'pass: picture'
  with no mist against build 507's (8.99 ms median in phone-426) and flag anything over +3 %.**
- The simulation's stages (summed, each the mean of the frames it ran) are too noisy here to say anything of a
  whole-map rewind (before: off 2278 / 2255, rewind 1596 / 967; after: off 2189 / 2183, rewind 1395 / 1432):
  rewind never costs more than off in these runs.

10. Merged the development branch at 8f2a079 (storm, wide-water-ice, folk-weather) at 9e87a1f: WIDE the union; both
    sides' window shift, reset, taps and let-gos; the clouds' drift keeps the storms and the pace. No Frame clash (the
    storms reach the sky by skyFx). Whole-map time slows storms too (they read timeAt). Rehearsals after it: check,
    snow, desert all "errors: none"; costs check ok. Unit tests: powers, storm, folk-blame, flight, governor, lod,
    cloud-forms, move-harness all pass. no-compile not run (this package creates no pipeline, texture or buffer).

## Not done / left open

- Fog light (sun eased down inside thick fog), the "Fog" toast for a wide tap, a whole-map rewind healing houses and the
  charred and frozen folk (folk.js is folk-blame's: not touched).
- Phone-cost notes not acted on: pass 1/a and skip the level call when K = 1 (a restructuring of the block: left as it
  is, the block runs only while a bank lives); the flowers stage's redundant early-out term and clearGrown after a
  full rewind (the flowers stage is a hot shader not otherwise touched here).

## Risks for the phone

- fogBanks' wide block (common.js): about 2 sqrt and 8 divides a pixel per bank, behind `if (F.mist[0].w > 0.0)`;
  nothing while no bank lives. Called from airBetween (ground, plants, folk, figure), flowers.js, the sky pass and now
  the particles' vertex stage.
- wgsl/sim.js fogAt: `f.w != 0.0` and a clamp (two tokens in the sand-and-snow stage's text: GRANULAR, whose
  restructuring once cost 6x on the phone). The water depth stage: one select inside the rewind branch.
- Frame uniform 432 -> 460 floats (`mist : array<vec4f, 7>`, slots 432..459). Any other package that appends to the
  Frame collides here: the coordinator must lay them one after the other.

## The coordinator's fix round (2026-12-04, branch ccr-b27f577a-uc4k9k-wide-mist-time-fix)

The review (wf_18df03a8-6a6: 1 major, 7 minor; with the partial review on -review-wide-mist-time d038c5f) and what
was done, on f5dd173 with dev 23ab1aa+ merged:
- code-F1 (major): a third wide cast dropped the fainter bank in one frame (a whole-map fog vanished at a stroke).
  Now the bank that gives way (never the whole map's while another can, else the fainter) lifts over a second, and the
  new bank waits for its place at nought (one already waiting gives its turn to the newer cast). The reviewer's probes
  (probe2-4) show no drop over 0.03 in a frame.
- behaviour-F2: a stop and a rewind together drove the clock to -2.48; now pace = scale (1 - rewind) - 1.5 rewind,
  clamped to [-1.5, 8].
- code-F2: the folk hook told the folk the bank's whole radius, and folk skip anything wider than 60 m as weather;
  now they are told min(r, 60) round the cast, so those near it puzzle.
- code-F3 / behaviour-F1: folk sight through banks: folk.js _thin also reads Powers.banks (exp of BANK's density by
  the share of the line inside the bank): a full whole-map bank gives 0.12 over 60 m (puffs as before).
- code-F4: windAt writes into an array it is given (sim.js, main.js, powers.js this._w): no garbage per frame.
- code-F5 / C2: the level part of a bank's fog is worked out only where K > 1 (a uniform test).
- look-F1 / L2: groundMark fades out where a pixel spans far more ground than its lines (the bright specks and the
  horizon line through fog).
- behaviour-F3: the notes now say the Quick check measures only the no-mist case.
- Left: C3 (a long whole-map rewind in a place's first seconds holds world.time at 0: the rain-drop hash and the
  wind crests stand still until it ends); B1 (the time hint lags the pace, unverified).
