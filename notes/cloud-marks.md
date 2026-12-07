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

## Interface for the new clouds
The present march and shadow shaders are to be replaced (the owner's decision, 2026-12-04); the marks map, its
painting and who stamps what stay, and the new clouds should read the same map. Everything below is in
`src/gpu/engine.js` (`_cloudEdits`, `_editStampAt`, `_editSpans`, `editBound`, EDIT_TAU/LIN/TICK) and
`src/gpu/wgsl/clouds.js` (`EDIT_N`, `EDIT_TEXEL`, `EDIT_STAMPS`, `CLOUD_EDIT`, `cloudEdit()` in the marked field).

**The map.** `engine.editTex`: one `rg16float` texture, 512 x 512 texels of 64 m = 32768 m a side (one tile of the
weather map), usage TEXTURE_BINDING | RENDER_ATTACHMENT | COPY_SRC | COPY_DST, one mip, filterable. `engine.editNew`
is the scratch it is painted into (then copied back, box only). Both made at load; destroyed by the engine's sweep.
- **x = burnt / cleared away** 0..1 (how much of the cloud there is removed), **y = gathered** 0..1 (how much cloud
  is added where there was none). Gathering fills a burnt texel first and burning eats gathered cloud first, so a
  texel is rarely both. Every value is a whole number of 2048ths (floored: exact in a half float).
- **Addressing.** A point at window metres `p` (x, z) reads `uv = (p + F.world.xy - F.sky[2].xy) / 32768` with a
  **repeating** linear sampler (`sRep`), level 0. `F.world.xy` is the window's corner in world metres, `F.sky[2].xy`
  the clouds' drift (world metres, wrapped at 32768; the engine's `cloudDrift`). So a mark is fixed in world space
  less the drift: it drifts with the clouds' wind (about 11 m/s in the prairie: 0.7 km a minute) and stays put
  through window moves. It is not moved by `cloudMove` (whirls, the black hole's spiral, winds' push): it stands over
  the power that made it. If the new clouds drift differently, either feed the same drift or change `ed.ox/oz` in
  `_cloudEdits` (a stamp's map position is `window x + worldPos - drift`, mod 32768) to match.
- **The map repeats** every 32768 m, as the weather map does. A reader must fade marks out with distance from the
  eye: the present one multiplies by `1 - smoothstep(13000, 15500, distance(p, eye))`, so a mark's copy 32.7 km off
  never shows. Anything a reader samples beyond ~15 km should take no marks.
- **How it is used in the present clouds** (for reference): `cov = (cov + y(1 - cov))(1 - x)`, the storm's cover and
  anvil `*= 1 - x`, gathered cloud heaped taller (thickness toward 1500 m (0.4 + 0.6 cov), deck share x (1 - 0.85 y)),
  no rain under a burnt storm; the base never moves. The new clouds may use x and y however suits them (a density
  multiplier and an added density are the natural reading).

**When to read it.** `engine.cloudEdit.live` is true while the map may hold anything. The engine keeps an exact upper
bound on the largest x and y in the map (`ed.bx`, `ed.by`, `editBound`: put through each painting's own steps and the
same 2048ths rounding); `live = bx > 0 || by > 0`, and it is 0 only when the map is. While `live` is false the map is
all zero: draw with shaders that do not bind or read it (the present clouds keep two compiled forms, both made at
load, and switch on `live`; nothing is compiled in play). Bind it in a group of the cloud passes' own (the present
uses binding 7 of the march's group 1) and count it against the phone's 16 sampled textures per stage.

**How long marks last.** Fading runs on its own tick every 2 s (EDIT_TICK): `v = max(0, v e^(-dt/300) - dt/1200)`.
A full mark (1.0) is down to 0.2 about 5 minutes after the power stops and gone in about 8; 0.5 is gone in about 6.
Time held fast forward over a mark ages it faster; time rewound heals it (below). The menu's Reset clears the map
(`resetSky`: a clear pass, bounds 0, live false, box dropped). A place change makes a new engine, so a new map.

**Who stamps what** (`_cloudEdits`, once a drawn frame; at most 12 stamps a frame; a stamp is x, z, radius R,
burn, gather, heal per second at its middle, falling to nothing between 0.3 R and R (R stretched 0.75-1.25 by the
lumpy-rim noise); painted once 0.12 s of stamping has gathered (every fourth frame at 30 fps; every other frame until
perf-lean, notes/lean-passes.md), rates times the seconds since the last painting, capped at 0.2 s; a hold's last
unpainted frames are painted on the frame after it ends):
| power (brush kind, mode) | stamp | R (m) | rate /s at the middle |
|---|---|---|---|
| wind, driven (1, mode < 0.5), strength s > 25 | burn (a gale tears it thin) | 1.5 r, 400-1600 (the whole map's: over the eye) | 0.01 (s - 25) |
| wind, whirl (1, mode >= 0.5), s r > 900 | gather (rising air) | 1.2 r, 400-1200 | 0.15 x min(1, (s r - 400)/2500) |
| heat / fire (2) | burn | 300 + 9 r | 0.6 x ss(0.05, 0.5, last) x (0.4 + 0.6 x min(1, (r - 4)/30)) |
| gravity crush (4, mode > 2.5, last > 0) | burn (sinking air clears) | 400 + 10 r | 0.12 s last |
| gravity lift (4, mode > 2.5, last < 0) | gather | 350 + 9 r | 0.12 s (-last) |
| gravity gather (4, mode 2) | gather | 350 + 9 r | min(0.2, 0.006 s) |
| gravity slam (4, mode 1) | burn | 400 + 10 r | min(0.5, 0.08 s) |
| water held still, r >= 12 (3, slot 0, mode 0) | gather (rain) | 400 + 10 r | 0.25 min(1, last) |
| ice, wide and still, r >= 12 (5) | burn (seeded, it falls out) | 300 + 8 r | 0.15 min(1, mode) |
| time rewound (16, mode 2) | heal (x and y both shrink) | 300 + 10 r | 0.6 s |
| time fast forward (16, mode 1) | heal (ages marks) | 300 + 10 r | s / 90 |
| the black hole (scene.hole) | burn (swallows) | 1600 | 0.5 x hole strength |
| the storm the lightning power calls (rainCall > 0, storm grown > 0.05) | gather | 0.6 x storm radius | 0.08 x growth |
(r: the brush's radius in m; s: its strength; last: how strongly the power shows itself, see `src/game/powers.js`.)
A new power that should mark the clouds needs only a line here; the map, the bound, the box and the readers follow.

**Cost of the map itself** (independent of the clouds that read it): nothing while empty (no pass, no copy, the CPU
loops over 8 brushes and returns). While stamping: one scissored pass over the box of everything stamped since the
map was last empty (one 40 m heat: 29 x 29 texels) and a copy of the same box; a fading tick every 2 s the same.
Readers: one 2D read per sample that wants the marks (the present march reuses the sample's read for its two nearer
light steps).

**Tests that guard it:** `tools/tests/cloud-edits.js` (stamps, bound >= the map, nothing outside the box, rewind,
Reset, gale), `no-compile.js` (stamping through every knob level), `place-change.js ?marks`, `cloud-marks-time.js`
(a hole's life, marks-hidden twins), `cloud-marks-cost.js`. `cloud-forms.test.mjs` and the view/powers tests are
about the present clouds and will change with them.
