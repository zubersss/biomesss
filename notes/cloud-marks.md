# cloud-marks: the powers leave lasting marks on the clouds

Branch `ccr-b27f577a-uc4k9k-cloud-marks`. Started from 43c405f (the first version); the development branch reworked
the marks meanwhile (f36d6f3: two shader forms, five-minute marks, more stamps, light-step reuse; efeda4b: the
clouds brought down) and was merged in at f95809d, taking its side wherever the work overlapped. What this branch
adds on top of it is listed below. Measured on b6db8f0 and later (= f95809d + this branch).

The idea comes from **[Bonkahe/SunshineClouds2](https://github.com/Bonkahe/SunshineClouds2)** (MIT,
(c) 2025 David House): its signed effectors and its painted mask, made lasting. **Only the ideas were used.** Nothing
from that repository was downloaded, run or copied; the code is our own WGSL (see `tools/workflows/cloud-repos.md`).

## What this branch adds (over the development branch)
1. **The painting pass paints and copies only the box of everything stamped since the map was last empty**
   (`cloudEdit.box`, map metres, unwrapped about its middle, widened by each stamp's radius x 1.25; split where the
   map wraps into at most 2 x 2 scissored rectangles, one draw and one copy each; the copy descriptors are made at
   load, the spans kept in Int32Arrays: no garbage per frame). Outside the box the map is empty and stays so; the
   painting that leaves the map empty drops the box. `tools/tests/cloud-edits.js` checks that nothing is marked
   outside it.
2. **Gathered cloud heaps up** (marked form of `cloudAtW` only): its thickness rises toward
   1500 m x (0.4 + 0.6 cover) with the gather, the deck share is cut by 0.85 x gather, and it is kept under the
   layer's top (`cloudTopMax() - 40`) so it keeps a round top; only where gathered (`ed.y > 0`). The **base is
   unchanged**: it uses the deck share before the cut (`deckB`). Before this, a lift in a clear patch inside a deck
   region made a flat grey extension of the deck; now a white cumulus rises (`prairie-lift-heap-300m.jpg`).
3. **Lumpy rims**: the painting pass stretches each stamp's reach by 0.75-1.25 from value noise fixed to the map
   (integer hash, cells of 420 and 170 m, repeating with the map), so a hole is not an oval and no two are alike.
4. Tests: `cloud-marks-view.js` (before/after of a burn, gather or slam ahead, from the ground and at 300 m),
   `cloud-marks-time.js` (a hole's life at 0/1/3/5 min, time run forward, each picture with a marks-hidden twin),
   `cloud-marks-powers.js` (the black hole, a storm with a hole burnt in it, a lift from 400 m),
   `cloud-marks-cost.js` (the marked march against the plain one), `no-compile.js` (heat then a lift mark the
   clouds before the knob walk), `place-change.js ?marks` (heat marks each place before it is left),
   `cloud-edits.js` (box checks).

The unmarked shaders (CLOUD_MARCH, CLOUD_SHADOW, CLOUD_RESOLVE, CLOUD_FIELD) are byte-identical to the development
branch's (checked by importing both modules and comparing the strings).

## Checks (on the merged code)
- `cloud-edits.js` (prairie, 1204 x 540): ok. Heat's box 29 x 29 texels, 45 x 45 with the lift 1.4 km off; nothing
  marked outside the box at any step; rewind, Reset, gale as the development branch's checks.
- `no-compile.js` with heat then a lift stamping: PASS, 0 creations at every level of every knob (30 steps); the
  marks were live from the start of the walk to its end.
- `place-change.js ?place=prairie&govmem=1&marks`: ok, 0 leaked at every change, marks live in every place when it
  was left.
- Earlier, on 43c405f: place-change ok (leaked 0); cloud-edits ok after the rewind fix.
- `cloud-forms.test.mjs` (the development branch's guard on the two forms): its allowance of swapped lines raised
  from 4/3 to 6/5 for the three gathered-heap lines (thickC's let/var, the base line reading deckB, the thickness
  line); the plain forms still must not mention the marks.
- Unit tests (flight, powers, governor, lod, makerect, bench-costs: 27 bytes a frame), `move-harness --check`: pass.
  Rehearsals `bench-dry check` (prairie, desert, snow): errors none, 0 hitches; `bench-dry costs`: costs check ok.
- Cost on the software GPU (`cloud-marks-cost.js`, prairie start looking up a little, GPU timestamps, 3 alternating
  rounds of 12 frames): the marked march / the plain one = **1.089** (each round +8 to +10 %); the history pass
  (which draws the shadow band) 1.23 (about +6 ms of 280 ms in software: its 8 samples a texel each read the map);
  painting one heat mark's box: 1.6 ms a painting in software (5 paintings in 12 frames). The march is under the
  1.1 asked about; the box painting is in anyway, since it is the larger saving on the phone (fragments and bytes).
- Pictures with the powers (post-merge): a storm with heat in its middle gets a clear gap right through it
  (`storm-heat-hole-dev.jpg`); the black hole swallows the deck overhead (`black-hole-up-dev.jpg`); a hole burnt over
  the player, looking down wind, against the same moment with the marks hidden (`hole-1-3-5min-vs-plain-dev.jpg`):
  at 1 min (0.7 km down wind) a blue gap at the top of the frame, at 3 min (2.1 km) an obvious gap in the middle,
  at 5 min (3.3 km, bound 0.16) nearly healed. With the base now 370-490 m, a camera 400 m up is inside the layer
  (all mist): the lift was looked at from 150 m (the gap ahead fills with heaped cloud).

## Costs (true on any device)
| | 43c405f | development branch | this branch |
|---|---|---|---|
| idle (no marks) | a uniform flag tested per sample | the plain shaders, build 426's text: nothing | the same |
| reads per march sample, marks live | 1 + up to 3 (light steps) | 1 + 1 (third light step) | the same |
| painting fragments | 262 144 | 262 144 | the box: one 40 m heat 29 x 29 = 841; a lift beside it ~45 x 45 |
| copy | 1 MiB | 1 MiB | the box: 3.4 KB for one heat mark |
| paintings | every frame / every other | every other frame while stamping, a fading tick every 2 s | the same |
Window moves: marks are laid at window metres + the window's corner - the drift, and read at the same, so they stay
where they are in the world (as the weather they sit in does).

## Pictures (`notes/cloud-marks/`, top before, bottom after unless said)
Pre-merge (43c405f, the old cloud height): `prairie-heat-hole-from-ground.jpg`, `prairie-heat-hole-300m.jpg`,
`prairie-lift-heap-300m.jpg`, `desert-heat.jpg`, `snow-heat.jpg`. Post-merge (the clouds brought down):
`storm-heat-hole-dev.jpg`, `black-hole-up-dev.jpg`, `hole-1-3-5min-vs-plain-dev.jpg` (left marked, right hidden).

## Not done
- Optional: steam or smoke reaching the cloud base leaving a lasting puff. The air box lives on the GPU and the CPU
  does not know when vapour reaches the base: a stamp from it needs a read-back (the folk probe could carry one
  number) or a painting every frame (a cost at idle). Left for later.

## Risks and what to check when merging
- `src/gpu/wgsl/clouds.js` `cloudAtW`, marked form: `deck` is the deck share after gathering, `deckB` the one for the
  base; whoever touches the base line in the marked form must keep `deckB` there. The unmarked form is unchanged.
- `src/gpu/engine.js`: the painting block in the frame's encoder (scissored draws, up to 4 copies), `_cloudEdits`'
  tail (spans, box dropped when empty), `_editStampAt` (box widening), `_editSpans`, `resetSky` (`has = false`).
- `tools/tests/no-compile.js` and `place-change.js` gained the stamping (place-change only with `?marks`).
