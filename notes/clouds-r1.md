# Package `clouds` (round 1, quality): notes

Branch `ccr-b27f577a-uc4k9k-clouds-r1`. Findings from `AUDIT-227.md`; the sceptics' better fixes are used where given.
The cloud height is not changed (afar-1, the owner's taste question, is still open). No texture or binding was added
to the frame bind group (lFrame).

## What changed, and why

| finding | what was done | where |
|---|---|---|
| afar-3 | The clouds' base no longer follows the window's mean ground. Prairie and desert: one fixed figure for the whole world. Snow (its 3 km window means spread by 660 m): 0.4 of a very wide mean (a tent 12 km in radius round the window's middle), eased over 40 s. Both are anchored at the home window's old figure, so the base at the start is exactly what it was. The choice is made from the data (the spread of the window means), not from the place's name. | new `src/gpu/cloudground.js`; engine.js `_cloudGroundAt`, the load line, `_skyUniforms` |
| afar-2 | The march's start along each ray (the jitter) = the march pixel's value in a 64x64 blue-noise tile, + 0, 1/4, 3/4 or 1/2 for its four half-size pixels (so the four take evenly spread starts), stepped on by the golden ratio each time the same half-size pixel is marched again (every 4th frame, in integer arithmetic). Before: interleaved gradient noise plus a per-frame value offset, which drew a fixed comb of stripes 8-13 px apart. Two simpler versions were tried and dropped: a PCG hash per half-size pixel, and blue noise read per half-size pixel. Both had no comb, but they were 2x grainier in still views and flickered 3-4x more. Their four march samples round each history pixel clumped (white-noise-like at stride 2), and the history's clamp to those four samples kept yanking the history. The tile was made once by void-and-cluster and is kept as base64 in cloudnoise.js (4 KB, uploaded while loading). It is bound in the march's own group 1 (binding 6), not the frame group: the march's fragment stage now has 6 sampled textures. | clouds.js `fs`; cloudnoise.js; engine.js `lCloud` |
| sky-2, afar-5 | The march stops at `maxd = min(46000, 1.9 * max(farHaze, 8000))`: prairie 26.6 km, desert 24.7 km, snow 31.4 km. Beyond that a sample only paints the sky's own colour. The power curve is kept. Where the eye is inside the cloud layer and the ray runs long and level (stretch over 6-15 km, blended in), the steps grow by a constant factor from about 100 m (k = 0.7 ln(len/40)). This blend is faded out for rays that end at the layer's floor within the cap, so rays looking down onto decks keep the power curve (the sceptic's objection). `?clouds=N` forces the clouds knob (0-2) for pictures. | clouds.js `fs`; main.js one line |
| sky-6 | (a) Each history pixel counts the marches it holds (layer 1 .w, up to 8), and its own update takes `max(k, 1/(n+1))` with k = 0.18 (was a flat 0.28). The count is reset where reprojection fails or the history is fresh. A fresh block is sharp after 4 frames, and a settled one averages more marches. A reset when the clamp moves the history far was tried and dropped: it kept edges noisy. (b) The march writes the share of what it found that is cloud lit by lightning (layer 1 .z). The resolve uses `k_nonown = mix(0.03, 0.35, dyn)` and `k_own = max(k, 0.35 dyn)`, so a flash lights all four pixels of a block together. Rain is left out, and the cap is 0.35, not 0.5: with rain in and 0.5 the history followed the noisy march under the whole storm and flickered 4.5x more (measured). (c) dropped, as the plan says. (d) The rain noise's mip comes from the footprint across the picture: `log2(max(t*pix, 2.8)/2.8)`. | clouds.js `marchStep`, `CLOUD_RESOLVE`; engine.js r[22] |
| sky-7 | The base ramp is widened by how far the sample reaches up and down: `soft = t*pix + ds*abs(rd.y)`, width = `clamp(soft/thick, old, 0.3)`. It is spread about the old ramp's middle, so it dips below the base as much as it rises above it and the cloud keeps its mass. Widening only upward, the sceptic's literal version, thinned cloud bottoms seen from below and showed sky through them. The same rule applies to the storm's base. Light and shadow samples pass 0. | clouds.js `cloudAtW` |
| sky-12 | The drift is kept whole in JS doubles. Each noise gets it reduced by its own tile: weather and shape mod 32768 (F.sky[2] as before), detail mod 640, the altocumulus' weather mod 42598.4 and shape mod 2600, the cirrus' weather mod 42598.4, and its streaks along and across the wind mod 16000 and 1500. | engine.js `_skyPowers`, `_skyUniforms`; clouds.js `cloudAtW`, `highLayers`; RU drA..drC |
| sky-3 | The layer's floor and top, "any power moves the clouds" and "any bolt in flight" are worked out once a frame on the CPU (RU.slab). `cloudMove` returns at once when no power acts on the clouds, and the bolt loop is skipped when no bolt flies. The 3 orders of sun phase, the smoke phase, the powder factor, ambTop and ambLow are worked out once per ray (in Ray). In the resolve, the two duplicate loads for the pixel's own march sample are gone (the smooth read is exact there), and the line of sight is interpolated from the vertex stage (two mat4 x vec4 fewer per pixel). Not done: airAmt's per-frame exp, which is in common.js's air functions (not this package's). | clouds.js, engine.js |
| sky-4 | Only the sceptic's safe part: the nearest light sample (22 m toward the sun) reuses the primary sample's weather read. Light samples read the noise a mip coarser (+1.0 instead of +0.5). The detail fetch is skipped once 70 % of the ray is hidden (T < 0.3). The od reuse was dropped. | clouds.js `marchStep` |
| sky-11 | Particles: `cloudsBetween` in the vertex stage. A lit particle's see-through is scaled (the pixel stage premultiplies), a glow's light is scaled. A lit particle wholly hidden is dropped (at alpha 0 it would read as a glow). Bolts and portal rims: scaled per corner. | particles.js, streaks.js (adds SKY) |
| sky-8 | The sceptic's version, with no new bindings. Each frame the shadow pass marches a 64-row band of the 256x256 map afresh (all of it every 4 frames), plus the rows and columns brought in by a move of the map. The rest is last frame's map (tSkyPic layer 2 of the history being read), moved by whole texels. All of it is marched afresh when a power moves the clouds, a storm is up, the base moves 15 m, cover or kind moves 0.01, or there was no map last frame (clouds switched off). | clouds.js `CLOUD_SHADOW`; engine.js RU.shd |
| sky-5 | The cloud picture is capped at RES_STEPS[2]'s size. The textures are allocated at the cap (march and history 0.64x the pixels of before), and above the cap `r.pix` is corrected (RU.drC.z = renderH/(2 hhv)). | engine.js load, `frame()` |

The cloud UBO (RU) grew from 36 to 56 floats: slab, drA, drB, drC, shd. Its WGSL struct is now one shared string
(`CLOUD_RU`). SHADOW_N/SHADOW_TEXEL moved into clouds.js (the shader needs SHADOW_N).

## Counts (true on any device)

- Passes, draw calls, triangles: unchanged (the cloud passes are the same three draws).
- Bindings: frame group unchanged (3). The march/shadow group has 7 (+1 blue-noise texture). The march's fragment stage reads 6 sampled textures; terrain is unchanged at 16.
- Cloud textures (2746x1093 phone canvas): march 687x274x2 -> 550x219x2; histories 2 x 1373x547x3 -> 2 x 1099x438x3, all rgba16float. Cleared and stored each frame (the passes clear whole attachments: the march and one history): about 21 MB -> 13.5 MB. Allocated: 39 MB -> 25 MB. At the phone's floor (0.75 MP) the drawn area is unchanged (343x137 march, 686x273 history).
- Shadow map: `cloudAt` calls per frame 524k -> about 135k when nothing forces a full refresh (64 of 256 rows marched, plus new rows/columns after a snap; the rest is one textureLoad each). Full refreshes while a power moves the clouds or a storm is up.
- March per lit step (level 2): the 6 hg4 (pow 1.5) + 1 smoke hg4 + ambTop/ambLow per step are gone (about 20 transcendentals per lit step). One weather fetch fewer per lit step (the nearest light sample). No detail fetch behind T < 0.3. cloudMove's 4+4 loops and the hole branch are gone without powers. Per primary step: +2 ALU for the soft ramp.
- Steps within 2 km of the eye, flying inside the layer, level ray (15 steps, what the phone runs): prairie 2 -> 6 (bounds 101, 237, 422, 672, 1011, 1469 m; before 351, 1224, 2539), snow 2 -> 6, desert 2 -> 7. At 30 steps 5 -> 13-14.
- Resolve per pixel: 9 -> 7 fetches, 3 -> 1 mat4 x vec4.
- Garbage per frame: none added (`mod`/`ss` are module-level; `_shadowRef` is made once).
- Load: makeCloudGround about 10-50 ms in node (one pass over every other coarse cell); blue noise 4 KB uploaded once.
- Estimated phone gain (not measured: the software GPU here times nothing): march 0.05-0.15 ms (sky-3) + 0.03-0.1 ms (sky-4) at the floor; shadow map about 0.05-0.1 ms (sky-8); attachment clear/store 0.05-0.2 ms (sky-5, depends on the driver's fast clear); resolve 0.02-0.04 ms. Total maybe 0.2-0.5 ms at full clock. **For the governor:** the clouds knob's per-level gain prior (0.25) can stay; the march at level 2 is perhaps 10-15 % cheaper than before.

## Pictures and measurements (1204 x 540, ?nogov&clouds=2, software GPU)

Tools: `views-sky.js` (+`settle`: a fresh history at frames 4, 12, 28), `views-clouds.js` (+`stormflick`: five
pictures a few frames apart under a storm), `cloud-base.js` (new: the base along 8 flights from the start),
`cloud-history.js` (new: reads back the history's sample count). The stripe measure: a 2D spectrum of a crop
(detail = picture minus a 31 px box blur), strongest peak with a 6-16 px period over the median of that ring.
Grain: rms of the detail; its frame-to-frame part: rms of the difference of two pictures of the same still view
(f12 and f28), divided by sqrt 2.

| measure | before | after |
|---|---|---|
| comb peak, prairie settle (deck interior), f4 / f12 / f28 | 7170 / 1177 / 1744 at 7.7-13 px | 27 / 24 / 17 (no peak) |
| comb peak, snow settle (deck underside), f4 / f12 / f28 | 13451 / 4951 / 2460 at 7.7-9 px | 23 / 28 / 46 (no peak) |
| comb peak, prairie a300 (heap top-centre) | 283 at 12.3 px | 44 (no peak) |
| grain rms, prairie settle f28 / snow settle f28 | 0.39 / 1.40 | 0.35 / 1.35 |
| grain's frame-to-frame part, prairie cloud edges / snow deck | 5.53 / 1.31 | 4.81 / 1.33 |
| storm from below, five pictures: mean change per pixel / pixels changing by > 12 of 255 | 0.88 / 0.6 % | 1.49 / 0.6 % |
| history sample count after 40 still frames (prairie 300 m) | (none kept) | 100 % of pixels at 8 |
| cloud base along 8 flights from the start, snow: worst change | up to ~950 m (it followed the 3 km window mean: 962-2120 m) | 143 m (1185-1330 m) |
| cloud base, prairie / desert | followed the window: 836-988 / 1104-1362 m | 860 / 1139 m everywhere |
| cloud base at the start, prairie / snow | 860.26 / 1186.41 m | 860.26 / 1186.41 m (unchanged) |

Pictures (in `notes/clouds-r1/`, before above, after below):
- `prairie-settle-f4-before-after.jpg`, `prairie-settle-f28-before-after.jpg`: flying just under the base, sideways
  to the sun, 4 and 28 frames after a fresh history. Before: a diagonal comb over every cloud, still there at f28.
  After: no comb; fine grain at the edges at f4, smooth interiors by f28. The near heaps also look different (finer
  near steps from inside the layer, the soft base).
- `prairie-a300-before-after.jpg`: 300 m over the start. The checker on the big heap is gone, and the heap shows
  its billows.
- `snow-above-before-after.jpg`: over the snow decks at 1900 m. The diagonal stripes on the deck tops are gone, and
  the far decks read fluffier.
- `storm-up-before-after.jpg`: under a held storm, looking up. Before: smooth with a fine comb, and a bolt in
  flight. After: no comb; the storm's thin edge shows some speckle (sky through it, see Risks); a little darker
  underneath (the soft base puts the base's mass a little lower).
- Also looked at, not committed: prairie a1000, top and above; snow a300, a1000 and top; the grey test place
  (`?place=test`, groundup: its sky and clouds draw). Snow a1000, just under a deck: the same picture, and the
  bright streaky band where the deck meets the far mountains is softer. Prairie top (looking down at a deck from
  1395 m): the petals that showed through the deck before are hidden now (sky-11).

Checks: `node tools/build.mjs`; `flight`, `powers`, `governor` unit tests pass (after merging the development
branch); rehearsals `node tools/bench-dry.cjs check` (prairie, snow, desert) end `errors: none`
(all three: errors: none, on build 275 after merging the development branch at ce0b9de, and again on build 290 after merging it at 5f34dea). No new bindings in the frame group; the march's fragment stage reads 6 sampled
textures.

## What the owner's next Quick check should show

- Flying in the snow world: the clouds stay where they are. They no longer rise and sink by hundreds of metres as you fly toward the high range.
- No comb of fine stripes on the clouds' sides while flying or turning. What grain is left is fine and even, and it settles within a few frames after a turn (not a second).
- Flying inside the cloud layer (600-1400 m over the prairie): near clouds have crisper edges.
- Smoke, sparks and bolts below a deck or inside a cloud are hidden by it.
- Clouds' cost: the Costs table (measure package) should show the clouds' passes a little cheaper.

## Risks

- **Grain instead of stripes.** The jitter now gives a fine random grain instead of a fixed comb. In still views its size is the old comb's or a little less (table above). Under a storm the mean frame-to-frame change is 1.7x the old (1.49 vs 0.88), but the share of large changes is the same (0.6 % of pixels). The thin edge of a storm seen from below shows some sky-coloured speckle. Watch it on the phone in a storm.
- **History 0.18 instead of 0.28** once a pixel holds 5+ marches: a cloud that changes takes about 1.6x as long to follow. Moving across the picture still raises the weight (`moved*0.02`), the clamp to the 4 march samples bounds ghosting, and lightning raises it (dyn). The clouds' own drift is 0.3 m a frame, which is invisible.
- **The soft base** spreads the base's ramp over the sample's vertical reach (up to 30 % of the cloud's thickness far off or seen steeply through long steps). The mass is kept, but bases seen from below are a little softer and darker, and a storm's underside a little darker.
- **Fine near steps** apply only with the eye inside the layer and level rays. Far heaps at 15-26 km get coarser last steps (they are 80-95 % haze there).
- **Snow world on the high range:** the base there is now up to ~140 m higher than at the start instead of up to ~950 m, so decks lie lower against the high ground. A player walking high in a deck system is in fog.
- **Shadow band refresh:** a missed full-refresh trigger would make the shadows of a power's clouds lag by up to 4 frames. The triggers are derived from the same arrays as cloudMove (whirl size, hole, push, lag) plus the storm and jumps in base, cover and kind.
- **sky-5 cap with land-lod's canvas fit (gov-7):** the cap is computed from `this.cw/ch` at load. If land-lod changes `cw/ch` at run time, hwv/hhv are still clamped to the allocated size, which is safe, but the cap then sits at a different share of the canvas.

## Not done

- Pictures at the default clouds level (`?nogov` without `clouds=2`: 30 steps), `views-high.js`, and the other
  power views in `views-clouds.js` (fire, hole, whirl, lift): not re-run, for lack of browser time (about 5 min a
  view here). The changes that touch them are the same as at level 2. The whirl/hole/push/lag paths go through
  `anyMove`, which is derived from the same arrays as before.
- sky-3: airAmt's per-frame exp is still worked out per call (it is in common.js's air functions, not this
  package's). The march still un-projects its two points per pixel (cheap next to its 15 steps); only the resolve's
  were moved to the vertex stage.
- sky-4: the od reuse (dropped, as the sceptic advised).
- `?clouds=N` is not added to knobs.js's "do not remember levels" list (governor's file). With `?nogov`, which the
  picture tests use, nothing is remembered anyway.

## After the review (round 1)

- **The home cloud ground is kept per world** (`W.cloudG0`, cloudground.js). The review said `meta.home` is never
  set. In fact every world sets it (prairie, desert, snow and proto metas; map.js passes it on). But an engine made
  after the window had moved away from home fell back to the coarse world's figure for the home window, a few
  metres off (23 m in the snow). Now the figure is worked out once per world, when it loads at home, and every
  later engine for the same world reuses it.
- **Engine.destroy** frees the cloud histories (an array) and the cloud noise (shape, detail, weather, blue noise):
  about 25 MB at phone size that leaked per place change, Quick check or benchmark start.
- **The menu's Reset** calls `engine.resetSky()`: the storm, the whirls' turn, the winds' push and bent time's lag
  are cleared, and the shadow map and history are made afresh. Before, a storm built to 1 kept its tower and shadow
  for up to 40 s. It is one call in main.js's reset branch.
- **Storm-edge speckle:** left as it is. The tried variant (the pixel the march took keeps at least 0.28 while a
  storm is up) measured worse on the same merged build. Mean change per pixel over stormflick: 1.48 now, 1.72 with
  the variant. Pixels changing by > 12: 0.65 % now, 0.75 % with it. Frame-to-frame rms at the storm's edge: 2.94
  now, 3.27 with it. A wider clamp would let more ghosting through, so it was not tried. Rehearsals after the merge
  at 899b975: prairie, snow and desert end errors: none.

## For the coordinator: merging

- `src/main.js`: my only line, `if (params.has('clouds')) governor.force('clouds', ...)`, is now right after `addKnobs(...)` (merged with the governor package's move of the table into knobs.js; the conflict there is resolved in my merge commit). It needs the 'clouds' knob to exist.
- `src/gpu/engine.js`:
  - My lines: the imports (clouds.js, cloudground.js), `SHADOW_N/SHADOW_TEXEL` removed from engine.js (now imported), module-level `mod`/`ss`, the cloud texture block (load: `halfW/halfH` from RES_STEPS[2]), the cloud-ground line where `groundMean` was set, `lCloud` (+binding 6) and `bgCloud` (+blue view), `cloudUBO` size, `this._cloudPix` after hwv/hhv in `frame()`, `_skyUniforms`, the new `_cloudGroundAt`, and `_skyPowers`'s drift line.
  - Conflict-prone spots: line 27 RES_STEPS (I only read it), the `frame()` lines near hwv/hhv (371-373), and the import list.
  - `destroy()` is not touched. The blue-noise texture lives in `cloudNoise` like the other noise textures (integ-1, leaks on place change, is round 2).
- `src/gpu/wgsl/common.js`: not changed (cloudShadow still computes its own floor, matching RU.slab.x).
- New files: `src/gpu/cloudground.js`, `tools/tests/cloud-base.js`. Tests changed: `views-sky.js` (+`settle` view), `views-clouds.js` (+`stormflick` view).
- Interfaces: `?clouds=N`; `engine.cloudGround` / `_cloudGroundAt()`; the clouds knob is unchanged (levels and losses).
