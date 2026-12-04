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
- Unit tests, `move-harness --check`, the three rehearsals: see the report.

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
`prairie-lift-heap-300m.jpg`, `desert-heat.jpg`, `snow-heat.jpg`. Post-merge ones are named with `-dev` (see the
report for which exist).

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
