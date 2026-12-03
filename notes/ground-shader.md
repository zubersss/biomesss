# Package ground-shader (round 1, performance): notes

Branch `ccr-b27f577a-uc4k9k-ground-shader`, from `ccr-b27f577a-uc4k9k` at 08a1da8 (development branch merged in
before reporting). Findings: phone-pic-4, pic-5, pic-2 (bake: **deferred**, see below), gov-9; plus the audit's
merge-1 / afar-4 (far light mirrored at the world's rim), which the coordinator added, in its own commit.

## What changed and why

**painted.js (ground's fragment shader): exact gates.** Each gate skips work whose result is multiplied by exactly 0
(or added as exactly 0) where it is skipped, so the picture is bit-identical (proved below, not just "within 2/255").
- Tall grass from afar (pic-4):
  - the 7 m dry octave (1 flNoise = 4 hashes) only while `px < 6` (its weight `1 - smoothstep(2, 6, px)`);
  - the patchwork `grassPatch` (4 crownHash, 4 exp) only while `px > 0.15` (its weight `smoothstep(0.15, 0.8, px)`);
  - the gust block (4 flNoise = 16 hashes) only while `wl > 1 && 0.3 < px < 60`. Its two outputs are sheen (weighted
    by `smoothstep(1, 7, wl)`, `1 - smoothstep(25, 60, px)`, `smoothstep(0.3, 1.5, px)`) and gustK, whose one other use
    (the flowers, about line 856) is weighted by `smoothstep(0.3, 1.2, px)`. The test is on these factors, not on
    `sheen > 0` (which needs the noise), as the sceptic said.
  - floraLean's 2 flNoise stay: no factor of it is ever exactly 0, so it cannot be gated exactly.
- pic-5:
  - the rock streak (2 noise samples) only where `rockAmt > 0.01 || (L.y > 0 && slope > 0.6)`: its uses are the rock
    branch and the snow on steep faces (`faceS > 0` iff `slope > 0.6`, times `smoothstep(0, 0.03, L.y)`);
  - the sky in wet ground's shine (`skyColor` = skyBase + the disc) only where `shine > 0`, the sky in glass (skyBase)
    only where `glass > 0`. skyBase evaluations per ground pixel go from 3 to about 1.0-1.9 (the one left is the air's,
    in airBetween; "evaluate it once and reuse" is impossible, the three look along three different directions);
  - far light near the eye: `farLightNear` (farlight.js) skips the 4 storage loads where the ground uses only its g
    channel times one and farShade weighs the rest by 0 (dist <= 60 m, inside the window) and g is provably 1: inside
    a box, in world metres, that the far light's pack pass writes after the cells (the window less a margin: 32 m + the
    lesser of the passes' reach and the world's relief over the sun's climb + the bilinear spread). Exact, but it fires
    only when relief / climb is small enough: at the rehearsal's suns the box is 18 m wide on the prairie (relief 535 m,
    sun 0.4 up) and empty in the snow (relief 3187 m). A small conditional gain; when it does not fire it costs 4
    same-address loads per pixel within 60 m.
- Crown wash (`farW`) and the palms' leafy shade: `dist * F.misc.w * max(F.fine.w, 1.0)`, so they follow the tree
  let-go that plants-folk will write to u[87]. Today u[87] is 0, which reads as 1: no change (exact).

**device.js / util.js (texture limit).** device.js requests `maxSampledTexturesPerShaderStage = min(24, adapter)` (16
with `?tex16`), logs `sampled textures per shader: adapter A, device D, used U`, and gives `gpu.texLimit`; engine.js
sets `engine.texLimit` from it (for measure's census line). util.js: `setTexLimit`, `sampledLimit(label)` (17 only
for the pipeline labelled `terrain` and only when texLimit >= 17; 16 for everything else) and `checkPipeline`, which
sums every bind group layout of a pipeline (a stage sees all groups at once) and is now called by `renderPipeline`
and `computePipeline`. Every pipeline passes it today (terrain: 16 fragment textures, 15 in group 1 + tSkyPic).
BRIEF.md has the one line about the 17th texture.

**The bake (pic-2): deferred, not shipped.** This container's adapter (SwiftShader) offers 16 sampled textures and
the device grants 16 (checked with `requestDevice({ requiredLimits: { maxSampledTexturesPerShaderStage: 24 } })` →
16), so a 17-texture terrain path cannot be tested here, and the plan says not to ship it untested. The plumbing it
needs (the limit request, engine.texLimit, the per-pipeline check that allows 17 for terrain only when granted, the
BRIEF line) is in. No landbake.js, no binding 22.

**Far light (gov-9, destroy, merge-1).**
- engine.js: 'pass: far light' is appended to the timer names (after 'pass: cloud history'), `this._tFarLight = nS +
  5`, and the frame calls `farLight.encode(enc, sky.sunDir, false, this.timer, this._tFarLight)`. encode takes
  `(enc, sunDir, now = false, timer = null, slot = -1)` and passes `timer.compute(slot)` as the pass descriptor only
  when it really encodes a pass; on idle frames it returns before that, so the slot's ran flag stays false and its ms
  0, and busy (the sum of ran slots) now includes far light whenever it runs. timer.js is unchanged.
- `FarLight.destroy()` (buffer, uniforms, the three textures) and `this.farLight?.destroy()` in engine.destroy.
- The far-light buffer is n*n + 4 words (the box after the cells); `clear()` writes the box as everywhere.
- merge-1 / afar-4 (separate commit 21844e5): `farLightCell` mirrors its index beyond the world's edge exactly as
  worldCell does, and only for cells outside the world (a branch, so no integer division on the common path).

**tools/tests/ground-gates.js (new).** Imports the ground shader's own source (serve the repository root), counts per
pixel by instrumenting it (texture reads, flHash, crownHash, skyBase, far-light cell loads; fieldBilinear counted as
its 4 loads), draws it over the view just shown into a float picture with the engine's own buffers and bind groups,
and reports means per path (window, edge band, beyond), within/beyond 60 m, and for grass pixels by pixel size.
`&ab=/src0` also draws another checkout's shader and this one, uninstrumented, with the very same inputs, and compares
them pixel by pixel (the game's own picture differs between runs: clouds move with the clock, the player's footing
wobbles). `&gatesrc=` picks the source counted. tools/tests/far-edge.js (new): prairie, 1400 m, clouds off, over the rim.

## Numbers (this container; counts are true on any device)

Exact A/B, old shader (08a1da8) vs new, same frame, same inputs, every ground pixel of 1204x540:
| place | ground | 300 m | 1000 m |
|---|---|---|---|
| prairie | 409641 px, 100 % identical | 414325 px, 100 % identical | 398543 px, 100 % identical |
| desert | 414162 px, 100 % identical | 423718 px, 100 % identical | 404899 px, 100 % identical |
| snow | 617234 px, 100 % identical | 544654 px, 100 % identical | - |
(maxAbs 0 everywhere: bit-identical, including with the far-light skip.) With the rim mirror added, prairie 1400 m:
91.4 % identical; the rest, the mirrored land past the rim, changes by up to 20/255 (the stripes going).

Per ground pixel, prairie, old -> new (mean over the ground of each view):
| view | tex reads | flHash | crownHash | skyBase | far-light loads |
|---|---|---|---|---|---|
| ground (2 m), all | 22.5 -> 20.5 | 72.1 -> 59.2 | 4.1 -> 1.4 | 3.0 -> 1.9 | 4.0 -> 3.8 |
| 300 m, all | 27.9 -> 26.1 | 35.1 -> 30.8 | 4.9 -> 4.9 | 3.0 -> 1.2 | 4 -> 4 |
| 1000 m, all | 41.0 -> 39.2 | 34.4 -> 26.2 | 6.1 -> 6.1 | 3.0 -> 1.5 | 4 -> 4 |
| far grass (px > 60), 300 m | 36.1 -> 34.5 | 36 -> 16 | 7.6 -> 7.6 | 3.0 -> 1.5 | |
| grass px 6-60, 300 m | 29.8 -> 27.9 | 36.1 -> 32.1 | 5.0 -> 5.0 | 3.0 -> 1.2 | |
| grass px < 0.3, ground | 22 -> 20 | 75.5 -> 59.5 | 4 -> 0.6 | 3.0 -> 2.0 | |
(flHash near the eye includes the flowers' dabs. Far grass: 36 -> 16, not the plan's "at most 12": the remaining 16 are
the 173 m and 31 m dry octaves and floraLean, none of which has an exactly-zero factor; making them cheaper changes the
look.) Snow: no grass hashes; skyBase 3 -> 1.5 (ground), 1.1 (300 m).

Pictures (1204x540, before = 08a1da8 on its own server, after = this branch): views-prairie (start, tallgrass, pond,
knoll), views-far at 2/300/1000 m in prairie, desert and snow, views-high 300/1000 m (prairie), views-desert, views-snow,
?place=test at 2/60/300 m. Differences match the run-to-run noise of a second "before" run (build-number label ~0.1 %
of pixels, moving clouds, one bad desert placement in the first before run); the exact A/B above is the proof.
Far edge before/after/difference: `notes/ground-shader/edge-1400m-before-after-diff.jpg`.

Expected phone gain (unchanged from the plan's sceptic-sized range): about 0.3-0.5 ms of ground fragment work at full
clock (grass gates mostly from the air; the sky gates everywhere on dry ground, 2 skyBase per pixel fewer; the streak
2 samples fewer off rock). Flight: no bake, so not the 1-3 ms. gov-9: 0 ms, but 'GPU at work' is complete after moves.

Checks run after merging the development branch (8add967): flight, powers and governor unit tests pass; bench-dry
check, &benchplace=desert and &benchplace=snow all end 'errors: none' (0 hitches over 50 ms). This container's GPU has
no timestamp-query, so no timer slots are listed in its rehearsal at all: 'pass: far light' in the slot list and in
busy can only be seen on a device with timestamps (the phone). ?tex16 loads and draws the same picture.

## What the owner's next Quick check should show
Nothing different to the eye (except: no light streaks over the land past the world's edge from high up). The timer
list gains 'pass: far light', non-zero only for a few frames after each window move or sun change, and it is now part
of 'GPU at work'. The census line can print engine.texLimit (measure's): on the S23 expect `device 24` (the phone
offers 48) while every shader still uses at most 16.

## Risks
- The gates are exact by construction and the A/B says bit-identical on this GPU; a driver that reorders float maths
  differently could differ by an ulp, nowhere near 1/255.
- Requesting 24 sampled textures: legal wherever the adapter offers it; nothing uses more than 16 yet. ?tex16 forces 16.
- The far-light box relies on the march's bound (each hop lowers a value by the sun's climb times its length). If
  someone changes MARCH or PACK (the 1-7 m smoothstep) the margin in `_margin()` must follow.
- The far-light buffer grew by 16 bytes; anything copying it should copy n*n*4 bytes of cells (far-light-map.js does).

## For the coordinator when merging
- engine.js lines touched: the far-light load line (+1 line: texLimit, ~146), the timer names (288) and a new line after
  289 (`_tFarLight`), the farLight.encode call (393), destroy (+1 line). measure owns timer.js and the bench: it should
  read 'pass: far light' by name (the slot index is nS + 5).
- painted.js: vs untouched (land-lod's). Gate edits at the rock streak (~590), grass (~677-700), crown wash farW (~881),
  far light / leafy (~987-990), shine/glass (~1016-1024). The crown wash reads `max(F.fine.w, 1.0)` as the plan says.
- farlight.js FAR_LIGHT_READ now has farLightNear and a mirrored farLightCell; the bake, if a later round does it, must
  mirror too (or use a mirror-repeat sampler).
- util.js renderPipeline/computePipeline now call checkPipeline; a package adding a pipeline whose groups together
  exceed 16 fragment textures will now be stopped while loading (that would draw nothing on the phone).
- The adapter's limit is 16 here, so the 17-texture path stays deferred: say so in the round's notes.
