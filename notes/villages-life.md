# villages-life (round 1, quality package)

Findings: near-4, near-6, near-10, afar-8, integ-8 (AUDIT-227.md; the sceptics' better fixes were used).
Branch `ccr-b27f577a-uc4k9k-villages-life`, from c514b3d.

## What changed and why

**near-4: one rule for a house, far and at wake** (src/game/villages.js, src/game/folk.js `_fits`).
- New `houseFits(r, L, hx, hz)` in villages.js: the middle and four corners of the footprint, rise of 3.5 m or
  less, no water or lake ice (> 0.05), canopy 0.45 or less; middle off rock (< 0.6) and clear of the giant flowers.
  `r` is either reader (the coarse world far off, the map as built in the window).
- `checkLayout` marks houses with it (it used to test the middle only, for water, rock and giants), and
  `folk._fits` is now `map.inside(hx, hz, 8)` plus `houseFits(this._reader(), ...)`. So the houses drawn from afar
  are the houses built when the village wakes. (The one new thing at wake is the rock test, which the far test
  always had; layouts sit on land with little rock, so no probe village lost a house to it.)
- `layout()` records which house a spoke path (square, road/shore, scatter) or kitchen garden belongs to
  (`p.house`, `f.house`). checkLayout marks them not-ok when their house is not ok, so no path runs to nothing.
- Fences are kept per field: `lay.fenceAll` holds every fence segment with its field (`e.f`), and checkLayout puts
  the segments of the fields that can lie in `lay.fences` (`lay.fenceOk` = any left). Before, one bad fenced field
  hid every fence of the village. `_fillVillages` is unchanged: it still reads `lay.fenceOk` and `lay.fences`.
- No nudging and no canopy clearing (the sceptic's advice).

**near-6: livestock stay in their pasture** (folk.js `_beast` calm-goal branch, new `_stockApart`).
- Stock of a village whose layout has a pasture or paddock (`lay.pasture`, unless checkLayout marked it not-ok)
  pick a goal uniformly in its rotated rectangle, 2 m in from the fence. The 0.6 pull toward the village middle is
  gone. Villages with no pasture (the desert) keep the old goal round the middle, without the pull.
- `_stockApart(c)`: a pairwise push among one village's stock (gap 1.4 x body length, as herds use), used while
  grazing/resting and walking calm. It returns a shared pair, so no garbage. No hard clamp: an animal that fled
  just walks back to a goal inside.
- The people branch of `_think` still has an unreachable stock clause (animals return earlier to `_beast`); left
  alone.

**near-10: people's idle poses follow bent time** (folk.js C[o+23] line for people, src/gpu/folkpose.js).
- People's row 23 = `slot + 1 + min(slow, 7.99) / 16`. The poser reads `slot = Math.floor(row[r+23])` (it used
  Math.round, which a fraction would have broken) and `slow = fract * 16`.
- The poser's `dt` is multiplied by `slow` right where it is measured, so the clock (`m.time`: idle sway,
  breathing, chores, turning steps) and every smoothing (spd, puff, turn, spin, blend) run at the time where the
  person stands. The turn and spin rates are divided by the same scaled dt, so they are rates in that time. With
  time stopped, dt is 0: the pose holds. The GPU never reads row 23 for people.

**afar-8: a ragged forest edge in the snow world** (src/world/places/snow.js, pines). Stronger than the sceptic's
numbers, on purpose (see below).
- `edgeN = clamp(2.6 (0.6 gn(x/130) + 0.4 gn(x/62)), -1, 1)`: a 60-150 m noise from M's gradient noise, computed for
  coarse and fine views alike. The x2.6 matters: the two-octave sum alone spans only +-0.36 (5th-95th percentile),
  so the thresholds barely moved.
- Wall side: `pines = ... slope < 0.95 ... smooth(0.75 + 0.20 edgeN, 0.35 + 0.25 edgeN, slope) ...` (was
  `slope < 0.66`, `smooth(0.66, 0.36, slope)`). For n = +1, density at slope 0.65 / 0.75 / 0.85 is 0.97 / 0.65 /
  0.26: tongues of trees up the wall. For n = 0 it is about 0.16 at slope 0.65; for n = -1 it is 0. The floor
  (slope ~0.02) is unaffected for any n.
- Floor side: where edgeN < 0, `bay = 1 + edgeN * smooth(0.05, 0.22, wide)`, with `wide` the slope over 36 m
  each way (`Math.max(1, round(36 / cell))` cells, so one cell in the coarse whole, whose own cells are 21 m). It
  climbs over the last ~30 m of floor before a wall, so bays of open snow reach in from the foot.
- Why not the sceptic's exact numbers: transects across the trough at the start show the floor flat
  (slope 0.01-0.05) right to the foot, then 0.6-0.7 at once, rising to 0.9 over ~100 m. With smooth(0.72+0.18n,
  0.30+0.10n) and gate 0.90 (and even with n spread to +-1) the wall got 0.2-0.37 density at best and no bays.
  Canopy cells > 0.45 rose by only 0.4 % (1 % with the spread), and the 300 m picture and the canopy map were
  unchanged: still a straight-sided strip. No treeBand jitter (it does nothing on the floor).

**integ-8: tools/horizon.mjs decodes the shore code** (depth = code > 4096 ? 0 : max(code, 0), as farlight.js
waterOn; lake ice drawn in an ice colour). villages.js's raw > 0.02 test is left as it is (intentional).

## Numbers, before -> after

- Houses drawn far (checkLayout ok, map reader) vs built at wake, every village within 3 km of the start whose
  layout is checked on the map (probe: wakes each one, counts, puts it back to sleep):
  - snow: home village 7 far / 5 built / 2 spokes to nothing -> 5 / 5 / 0.
  - prairie: 11 / 11 / 0 -> 11 / 11 / 0 (home and the farm at 1 km).
  - desert: 8 / 8 / 0 -> 8 / 8 / 0.
  Only these villages lie inside the window within 3 km of the starts; the others within 3 km are off the map
  and drawn from the coarse world, which now uses the same rule (they cannot be woken in a probe).
- Whole worlds by the coarse reader (seed 7, node): houses drawn far prairie 684 -> 661, desert 121 -> 120, snow
  153 -> 153; paths prairie 624 -> 602, desert 131 -> 130. These are houses that used to be drawn from afar and
  vanish at wake (mostly canopy).
- Livestock, prairie home village, 7 animals, pasture 23 x 53 m, 240 s of calm (CPU updates) then 200 simulated
  steps: outside the pasture at 0/60/120/180/240 s: 0/1/3/4/6 -> 0/0/0/0/0; mean distance from the pasture's
  middle 5.9/12.4/20.5/28.1/36.9 m -> 5.9/7.2/8.8/5.3/4.3 m; after the 200 steps 6 outside (37.2 m) -> 0 (4.1 m).
  Closest pair later on: 0.5-6 m -> 1.2-1.8 m.
- Time bubble (node, folkpose.js directly, 10 s of real time, idle): m.time at slow 1 / 0.25 / 0 / 3:
  10 / 10 / 10 / 10 s -> 10 / 2.5 / 0 / 30 s.
- Snow home map: pines 10189 -> 11077 (+888, +8.7 %); shrubs 7787 and grass 53653 unchanged; cells with canopy
  > 0.45: 33515 -> 36932 (+10 %). (The sceptic's numbers alone: +377 pines, +126 canopy cells, no visible change.)
- home-hash (snow): soil d870f17c14 -> 8f650749ba, plants 4c6f7c9419 -> affe38f960; damp, ground, ice, layers,
  paint, sources unchanged. Prairie and desert identical. (No expected values are stored in home-hash.mjs or
  coarse-match.mjs, and NOTES.md records none for snow after the world work, so there was nothing to update there.)
- coarse-match snow: the same output before and after (it does not test canopy). A scratch check of canopy (mean
  of 7 x 7 fine cells against each 21 m coarse cell, four windows plus the start): mean |fine - coarse| 0.022 /
  0 / 0.019 / 0 / 0.039 -> 0.021 / 0 / 0.020 / 0 / 0.036. The new terms agree in both views.
- Snow world villages: siting reads canopy, so a few spots in the snow world shift (still 40 villages; houses by
  the coarse reader 153 -> 159). Far houses in the snow village pictures 88 -> 94 for the same reason.
- Village pictures' counts (villages-view): prairie far houses 181 -> 175 (ground 395, fences 78, smoke 59,
  awake houses 11: unchanged). Snow home village: fences 0 -> 17 (before, one paddock that cannot lie hid every
  fence of the village; now only its own fence goes), ground rows 110 -> 109, awake houses 5 -> 5.
- maps-stats snow: all well.
- Phone cost: in the snow world, the pines up the walls fill plant chunks that used to be empty: the reviewer counted
  +1-5 % plant instances, +10-18 % plant draw calls (66->73 at the start, 156->184 at the mouth) and +1-3 % triangles
  at the views-snow standpoints. The plants knob (reach) turns this down; if draws matter on the phone, tighten the
  edgeN > 0 tongue (the 0.20/0.25 dial). Elsewhere none per frame. CPU only at wake (a reader object per `_fits` call) and one 2-octave noise per cell
  in the snow map build. The stock push is 3-7 animals x 3-7 per calm animal per frame.

## Pictures

Committed (small, before above, after below), in notes/villages-life/:
- `snow-canopy.jpg`: the snow home map's canopy round the start (1.2 km square, top down; left before, right
  after; red dot the start). Before: a straight-sided green strip. After: tongues of trees up the left wall and
  bays of open snow along the right edge.
- `snow-300m.jpg`: views-air h300 in the snow world. Before: the valley forest is a dark rectangle with straight
  sides. After: its edge is ragged (bays on the right, tongues reaching out at the lower left).
- `pasture.jpg`: the prairie home village after 240 s of calm plus 200 steps, from above the pasture. Before: the
  sheep stand among the houses by the square. After: they graze inside the fenced pasture.
- `snow-village.jpg`: villages-view near, snow home village. The spoke that ran from the square into the pines
  to the right is gone. Pines also now climb the valley wall behind it.
Not committed (scratch): villages-view ground/home60/near in prairie (the same look before and after; only the
clouds differ) and snow (home60 shows the fringe of pines up the left wall foot).

## What the owner's next Quick check should show

Nothing in the numbers (no cost change). In play: in the snow start village no paths into the trees; sheep and
horses grazing inside their fenced pastures; people in a slowed-time bubble moving their arms and heads slowly too;
the snow start's valley forest with a ragged edge from the air and a few pines up the wall foot. In the snow
home village the good paddock now has its fence.

## Risks

- Fewer far houses in wooded villages (they now agree with what wakes): about 3 % of prairie houses.
- The snow home map changes on purpose: +888 pines (+8.7 %) in the home map, some of them on the wall foot near the
  start. Plants are a measured cost, so the plants knob covers them. If the owner finds the tongues too bold,
  0.20/0.25 in the smooth() are the dial.
- Snow world village spots shift a little (siting reads canopy).
- A village whose pasture is marked not-ok keeps the old goal round its middle (no pull): its stock may stand among
  houses as before.
- Houses on rock (>= 0.6 at the middle) are now not built at wake either; none found in the probes.

## For the coordinator when merging

- src/game/folk.js: my hunks are `_fits` (205-215 before), the import line (26), the calm-goal branch of `_beast`
  (about 915-935) plus the new `_stockApart` just before `_chore`, and the one people line that writes C[o+23]
  (about 1130). plants-folk also edits folk.js (warm(), far reaches, posing rate, Math.hypot replacements): if it
  replaced the `Math.hypot` in my calm branch's `dd` line, keep its form.
- Interface: C[o+23] for people is now fractional (slot + 1 + slow/16). folkpose reads it with floor. plants-folk's
  half-rate posing is fine: pose() measures its own real dt per mind (now - m.t0, clamped to 0.2 s) and scales it.
  If plants-folk raises that 0.2 s clamp or skips pose() for longer, the clamp is what to check.
- villages.js `checkLayout` now reads `lay.fenceAll` (set by `layout()`); any other code building layouts by hand
  must set it.
- The snow home map hashes change (soil, plants): expected.
