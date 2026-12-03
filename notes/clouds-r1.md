# Package `clouds` (round 1, quality): notes

Branch `ccr-b27f577a-uc4k9k-clouds-r1`. Findings from `AUDIT-227.md`; the sceptics' better fixes are used where given.
The cloud height is not changed (afar-1, the owner's taste question, is still open). No texture or binding was added
to the frame bind group (lFrame).

## What changed, and why

| finding | what was done | where |
|---|---|---|
| afar-3 | The clouds' base no longer follows the window's mean ground. Prairie and desert: one fixed figure for the whole world. Snow (its 3 km window means spread by 660 m): 0.4 of a very wide mean (a tent 12 km in radius round the window's middle), eased over 40 s. Both are anchored at the home window's old figure, so the base at the start is exactly what it was. The choice is made from the data (the spread of the window means), not from the place's name. | new `src/gpu/cloudground.js`; engine.js `_cloudGroundAt`, the load line, `_skyUniforms` |
| afar-2 | The march's start along each ray (the jitter) is now read from a 64x64 blue-noise tile at the half-size pixel. It steps on by the golden ratio each time the same half-size pixel is marched again (every 4th frame, in integer arithmetic). Before, it was interleaved gradient noise plus a per-frame value offset, which drew a fixed comb of stripes 8-13 px apart. The tile was made once by void-and-cluster and is kept as base64 in cloudnoise.js (4 KB, uploaded while loading). It is bound in the march's own group 1 (binding 6), not the frame group: the march's fragment stage now has 6 sampled textures. | clouds.js `fs`; cloudnoise.js; engine.js `lCloud` |
| sky-2, afar-5 | The march stops at `maxd = min(46000, 1.9 * max(farHaze, 8000))`: prairie 26.6 km, desert 24.7 km, snow 31.4 km. Beyond that a sample only paints the sky's own colour. The power curve is kept. Where the eye is inside the cloud layer and the ray runs long and level (stretch over 6-15 km, blended in), the steps grow by a constant factor from about 100 m (k = 0.7 ln(len/40)). This blend is faded out for rays that end at the layer's floor within the cap, so rays looking down onto decks keep the power curve (the sceptic's objection). `?clouds=N` forces the clouds knob (0-2) for pictures. | clouds.js `fs`; main.js one line |
| sky-6 | (a) Each history pixel counts the marches it holds (layer 1 .w, up to 8), and its own update takes `max(k, 1/(n+1))`. The count is reset where reprojection fails or the history is fresh. A fresh block is sharp after 4 frames. (b) The march writes the share of what it found that is rain, or cloud lit by lightning (layer 1 .z). The resolve then uses `k_nonown = mix(0.03, 0.5, dyn)` and `k_own = max(k, 0.5 dyn)`. (c) is dropped, as the plan says. (d) The rain noise's mip comes from the footprint across the picture: `log2(max(t*pix, 2.8)/2.8)`. | clouds.js `marchStep`, `CLOUD_RESOLVE` |
| sky-7 | The base ramp is widened by how far the sample reaches up and down: `soft = t*pix + ds*abs(rd.y)`, ramp = `clamp(soft/thick, old, 0.3)`; the same rule for the storm's base. Light and shadow samples pass 0. | clouds.js `cloudAtW` |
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

RESULTS_PLACEHOLDER

## What the owner's next Quick check should show

- Flying in the snow world: the clouds stay where they are. They no longer rise and sink by hundreds of metres as you fly toward the high range.
- No comb of fine stripes on the clouds' sides while flying or turning. What grain is left is fine and even, and it settles within a few frames after a turn (not a second).
- Flying inside the cloud layer (600-1400 m over the prairie): near clouds have crisper edges.
- Smoke, sparks and bolts below a deck or inside a cloud are hidden by it.
- Clouds' cost: the Costs table (measure package) should show the clouds' passes a little cheaper.

## Risks

- **Grain instead of stripes.** The blue-noise jitter gives random grain instead of a fixed pattern. In some converged views (the snow deck underside seen level from just under it) its frame-to-frame part is larger than the old comb's, because the old pattern partly cancelled between neighbours. The longer history (0.18) is meant to pay for this; see the results above.
- **History 0.18 instead of 0.28** once a pixel holds 5+ marches: slower to follow change (a cloud that changes takes about 1.6x as long). Moving across the picture still raises it (`moved*0.02`), the clamp to the 4 march samples bounds ghosting, and rain/lightning raise it (dyn).
- **Storm view:** with dyn, rain and lit storm cloud follow the march faster, so they look grainier in a still picture but flicker less over time (see the flicker numbers).
- **Fine near steps** apply only with the eye inside the layer and level rays. Far heaps at 15-26 km get coarser last steps (they are 80-95 % haze there).
- **Snow world on the high range:** the base there is now up to ~140 m higher than at the start instead of up to ~950 m, so decks lie lower against the high ground. A player walking high in a deck system is in fog.
- **Shadow band refresh:** a missed full-refresh trigger would make the shadows of a power's clouds lag by up to 4 frames. The triggers are derived from the same arrays as cloudMove (whirl size, hole, push, lag) plus the storm and jumps in base, cover and kind.
- **sky-5 cap with land-lod's canvas fit (gov-7):** the cap is computed from `this.cw/ch` at load. If land-lod changes `cw/ch` at run time, hwv/hhv are still clamped to the allocated size, which is safe, but the cap then sits at a different share of the canvas.

## For the coordinator: merging

- `src/main.js`: my only line is after the `?sched` line: `if (params.has('clouds')) governor.force('clouds', ...)`. The governor package moves the knob table (main.js 194-202) into `src/core/knobs.js`. Keep my line after the knobs are added (it needs the 'clouds' knob to exist), wherever `?sched` ends up.
- `src/gpu/engine.js`:
  - My lines: the imports (clouds.js, cloudground.js), `SHADOW_N/SHADOW_TEXEL` removed from engine.js (now imported), module-level `mod`/`ss`, the cloud texture block (load: `halfW/halfH` from RES_STEPS[2]), the cloud-ground line where `groundMean` was set, `lCloud` (+binding 6) and `bgCloud` (+blue view), `cloudUBO` size, `this._cloudPix` after hwv/hhv in `frame()`, `_skyUniforms`, the new `_cloudGroundAt`, and `_skyPowers`'s drift line.
  - Conflict-prone spots: line 27 RES_STEPS (I only read it), the `frame()` lines near hwv/hhv (371-373), and the import list.
  - `destroy()` is not touched. The blue-noise texture lives in `cloudNoise` like the other noise textures (integ-1, leaks on place change, is round 2).
- `src/gpu/wgsl/common.js`: not changed (cloudShadow still computes its own floor, matching RU.slab.x).
- New files: `src/gpu/cloudground.js`, `tools/tests/cloud-base.js`. Tests changed: `views-sky.js` (+`settle` view), `views-clouds.js` (+`stormflick` view).
- Interfaces: `?clouds=N`; `engine.cloudGround` / `_cloudGroundAt()`; the clouds knob is unchanged (levels and losses).
