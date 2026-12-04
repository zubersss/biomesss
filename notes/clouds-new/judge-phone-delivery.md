# Judge (phone and delivery): verdicts on the open questions and build steps 2-5

## Cost recount: what the phone actually pays

The baseline is build 426: march 2.34 ms, history 0.24 ms, air box C 0.06 ms, K 0.02 ms, total **2.66 ms**. The scale comes from cloud-search-2's counted reads, where a 3D read counts as 2 read-equivalents. Today's 30-step march costs 43.5 eq a ray for 2.34 ms; the 10-step level costs 26.4 eq.

**The new march (VOL_MARCH, 344 x 137 = 47.1k rays, fixed counts at every eye height):**

| ray | 3D reads (eye 1 + murk 4 + band N + rim noise ~0.3N) | 2D reads (blue noise, high layers 2, far 8 on horizon rays) | eq at N=24 / 14 / 10 |
|---|---|---|---|
| sky ray from the ground | 1+4+N+~4 | 3 | 69 / 49 / 41 |
| horizon ray | same | 11 | 77 / 57 / 49 |
| from above or inside | same | 3 | 69 / 49 / 41 |

- **Correction to the designs.** The designs claim 17-22 reads a pixel. That figure counts a 3D read as 1, and it ignores that today's march skips clear sky with a cheap 2D weather read, while the new march reads the 3D volume on every step.
- **What this means.** By reads alone, the new march at its top level (VOL_STEPS 24) costs more than today's top level. At N=14 it about equals it.
- **Where the saving comes from.** ALU: no light-step loops, no cloudMove, stormAt or weather recipe. My estimate is 1.2-2.0 ms. The designs' 0.6-1.1 ms is unproven.
- **The cost under the base is fixed by construction** (fixed step counts), which answers regression-439's "2x under the base".

**The stages:**
- **'cloud body':** 131k cells a frame x 13 reads (tV, tM, tEdit, tC, tH x1-2, tWind, tGrav, advect, u1-u3, sun tap) = 1.7M reads. C does 0.55M reads for 0.06 ms, so this is about **0.15-0.3 ms**. It also writes rgba8unorm 3D storage, which has never been measured on Adreno.
- **'cloud seeds':** 65.5k texels x 18 buffer reads, all on one frame in four, so a **~0.1 ms spike every 4th frame**. Spread it over 4 slabs.
- **Shadow:** 65.5k texels x 1-2 reads, about 0.03 ms. It replaces 16k texels x 8 cloudAt samples.
- **Total: about 1.8-2.6 ms against 2.66.** Render passes added: none. Compute dispatches added: 2. Memory: about +5 MB (CV 2 MB x2, CM 0.5 MB x2).
- **What this means for the knobs.** Set VOL_STEPS so the top level stays within today's read budget: start at **[18, 14, 12, 10]**, and raise it only after the phone has timed it.

**Phone rules:** texture counts are fine (body 7, march 6 plus the frame group). Terrain is untouched. Nothing is compiled or uploaded during play. One rule is broken: **`CloudSeeds.region()` allocates a closure (`const at = ...`) on every call**, which is about 256 allocations a frame. Make it a method.

## (a) The air box C: keep it beside the body, feeding it (as now)

**Reasons:**
- **C is what K is made from.** K is read by water depth, sand and snow, ground state, fine detail, particles, the probe and the terrain. The storm package's rain reaches the ground through `rainCalled` in the air stages.
- **Replacing C would mean rebuilding all of that and re-proving it**, with vapour thresholds (holds(y) = exp(-y/520)) squeezed into 8 bits.
- **The terrain shader binds tC (binding 7)** and is at 16 of 16 textures.
- **Keeping C costs 0.08 ms and 3.5 MB**, and the body reads it with 1 read a cell.

**One line must change:** the body takes in C's cloud (`f = max(f, 1.6 c.y)`), so the new shadow map already holds C's cloud, and `cloudSky` multiplies K.y by it. So **SKY2D's shade must sum C's smoke only**. Otherwise steam and power-made cloud shadow the ground twice. This changes the producer only; no reader changes shape.

Rain shafts drawn in the march must be keyed to the same storms that drive `rainCalled`, so the rain you see and the rain on the ground agree.

## (b) The marks map: keep it as source and sink

**Reasons:**
- **Resolution.** Seeds are 672 m apart and 230-480 m in radius. `stamp()` marks a seed whenever `d < R + 0.6r`. So a 4-50 m heat brush would erase a whole 500 m cloud, not burn a hole in it. The map's 64 m texels are what gave build 479 its hole.
- **It already works.** It is tuned per power, fades in about 5 min, is merged and tested, and costs 1 read a cell.
- **In a compute stage the two-shader-forms trick is not needed:** a cleared map reads zero.

Seeds keep the storms, and they should also take stamps from whole-map and 1500 m wide powers, so the far sky shows those too.

**A bug in step 1 makes reactions worse than build 479's.** The marks act only through the relaxation of the body toward its target:
- **Burning** fades cloud with τ = 40-70 s, so a heat hole takes about a minute to open. In 479 it opened at once.
- **Gathering** grows cloud with τ = 18 s.
- **Fix:** add a mark-driven fast rate, `rate = max(rate, (ed.x + ed.y)·(1 - exp(-adt/2)))`, a τ of about 2 s. The mark still sets the healing (about 5 min) because it sets the target.

## (c) Far sky: keep the seed-map columns already built

- **CM already is the 2.5D column map:** strength, base, top and flatness at 84 m. A separate column texture adds nothing.
- **Cost:** 8 2D reads on horizon rays only, no pass, no compile risk.

**Puffs rejected for now:**
- The salvage was never compiled.
- They need a new instanced pipeline, a CPU sort every 4th frame (a garbage risk) and an extra blend path, at about 0.3 ms (estimated) for a strip under 8° of elevation.
- Their chord lighting differs from the volume's optical depths, so the seam would need matching by hand.
- The sceptic check of Cesium's own shader: a screen-space impostor with constant light, 8 dependent reads, 25 sin() calls and a discard per fragment, and an atlas baked during play.
- They stay as the fallback if the columns look flat. Cesium's rim formula and noise-tied shading can go into `farStep` as ALU, for free.

**Two fixes for the far sky:**
- **Brightness seam.** `farStep` shades with `c.y·0.4, c.z·0.5`, but the volume's own optical depths at equilibrium are about 1x. Across the 2640-2960 m cross-fade the same cloud therefore changes brightness. Match the factors inside the cross-fade.
- **Marks.** `farAt` should read the marks map, behind the existing live branch.

## (d) What should change in step 1's code

1. **odK double-counts every third layer.** `OD_MAX·u3.a` already holds half of u3, and the code adds u3 in full again. The from-above depth comes out about 17% too large, so the bases are too dark. Use `+0.5·u3` instead.
2. **The fresh flag lasts one frame while the body updates a quarter a frame.** `cp[7]` is cleared after one frame, so three quarters never reset. `resetSky()` neither calls `cloudSeeds.reset()` nor clears `_volFresh`, so Reset does not restore the new sky. `step(U.b.w, 8)` depends on the sim's step count. **Fix:** hold the flag 4 frames.
3. **The 384 m window move leaves stale cells.** The cells that come in hold wrapped content from about 3 km behind. They are visible between 2688 and 2960 m for up to 4 frames. Worse, the partial rim mix (2652-3012 m) keeps a ghost of them for many updates.
   - **Fix:** for 4 frames after a move, pass the move vector in CP. A cell is new if `rel·sign(shift) > VOL_SPAN/2 - |shift|`: set it to the target. In the march, fade `near` to 0 in that band.
   - The steady drift is safe: wrapped cells appear beyond 3012 m, out of sight.
4. **Grain risk.** Band steps grow exponentially. A 3 km grazing ray at N=10 has a last step of about 850 m; at N=24, about 330 m. A heap meets one sample or none, which is search-2's diagnosis of the owner's picture.
   - Measure the search-2 grain and speckle figures on the new march at N = 10, 14 and 24.
   - If the 10-step level is over about 1.3: (i) the history's plain 9-sample least/greatest box, with blend 0.08-0.10 and a count to 16 (+0.03-0.17 ms; the patented mean ± sd form must not be written); (ii) cure 1, fine sub-steps only inside a column span. This measured 2.48 → 0.81. The span would come from CM, or from a 128² rg8 span map written by a K-like column stage (about 0.02 ms).
   - Do not let the governor sit at 10 steps until this is measured.
5. **Rims lose their silver.** The rim noise carves density but keeps the cell's mean odS and odK, so carved rims shade grey. This is the light-volume "pins the sunlit skin to slices" problem from cloud-search-3. Lower odS and odK where the noise carves: one multiply.
6. **Light convergence.** From above: about 3 layers a hop, about 1 s. Toward the sun: 72 m a hop, one hop every 4 frames, so about 0.5 s per 300 m and over 3 s for a 1 km cast shadow. Acceptable. An L of 96 m is an easy speed-up.
7. **8-bit precision.** Fine.
   - The ±0.5-quantum dither keeps slow fades going. A 0.0012 change per update would otherwise round away against a 0.0078 quantum.
   - The inset remap gives about 38 levels across a rim: low banding risk.
   - The real cost is smearing. With a CFL of about 0.02, σ is about 140 m a minute, sideways and vertically, so power-made cloud loses its flat base in about a minute. Seeded cloud keeps its base through relaxation.
8. **Snow.** The floor is Y0 = groundMean - 120. Valleys at about 300 m lie below it, so their fog is lost. The ground cut uses tH clamped to the window, and half the box lies outside the window.
9. **Storm.** VOL_MARCH has no rain shafts and no storm-specific darkening. The tower is capped by the seeds at about 820 m. Read the storm list for the shafts in the murk stretch (ALU only). Use `grown` for cover and `strength` for the fade, as storm.md suggests.

## Build steps 2-5, ranked by what the owner sees

**Step 2: the body behaves, and the phone says what it costs.**
- Fix (d)1-3, the fast mark rate from (b), the region() closure, K.y smoke only, slabbed seeds, and VOL_STEPS [18, 14, 12, 10].
- Run the phone's Costs: prairie, snow and desert x ground, 300 m, 600 m, inside a cloud and above, against 426. Time the rgba8 storage write against rgba16f, and the 'cloud body' stage against 'sim: clouds'.
- Checks:
  - no-compile and no-compile-marks;
  - cloud-edits: a heat hole visible within 1 s and healed in about 5 min, a lift heaping cloud, the black hole swallowing it, time healing it;
  - reset-storm, with Reset restoring the sky;
  - the K readers' tests: rain fills, snowfall, wetness, the probe;
  - the regression-439 views: no grey screen at 600 m and no extra cost under the base.

**Step 3: the picture.**
- Silver rims ((d)5).
- The 9-sample history box; cure 1 if the grain needs it.
- Rain shafts and storm darkening from the storm list.
- Far-sky brightness matching, and marks in the far sky.
- Pictures across a 384 m window move and at the 2.8 km seam.
- Measure grain and speckle at each step count.

**Step 4: the powers on cells,** each with a before and after picture.
- Heat sink in its column, and heavy gravity sinking cloud into fog.
- The black hole's inflow and sink in its core.
- Ice making cloud fall out, mist rising, the flyer's wake, the ring of force, the Sword.
- Whole-map and wide powers stamped into the seeds.

**Step 5: removal.**
- The old march, cloudMove and the skyFx warps, the old shadow band logic, and the marks' two shader forms.
- Keep tWeather and tShape while the high layers use them, or bake the high layers.
- Update the tests.

Each step is one engineer's change behind `?oldclouds`. Steps 2 and 3 touch only new shaders and the CPU, so they are safe to check on SwiftShader by counts and timestamps first. The phone is the judge of the march's milliseconds.

Files: /home/user/biomesss/src/gpu/wgsl/cloudbody.js (odK, fresh flag, rim and window move, mark rate), /home/user/biomesss/src/gpu/engine.js (`_cloudBody` cp[7], `resetSky`), /home/user/biomesss/src/gpu/cloudseeds.js (`region` closure), /home/user/biomesss/src/gpu/wgsl/clouds.js (volMarch, farStep factors, VOL_SHADOW), /home/user/biomesss/src/gpu/wgsl/sim.js SKY2D (K.y).