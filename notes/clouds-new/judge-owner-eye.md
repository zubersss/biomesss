# Judge's verdict: clouds-new, open questions (a)–(d) and steps 2–5

Read: FACTS, the three designs, the chosen design, cloudbody.js, VOL_MARCH/VOL_SHADOW, `_cloudBody`, cloudseeds.js, the step-1 pictures (notes/clouds-new/step1-*.jpg), cloud-search-2/3, shortlist Update 2, the puffs salvage, physics-water-wind pick 5, storm.md "Interface for the clouds" and regression-439.

**What the step-1 pictures show** (prairie: ground, 300 m, above):
- Round white domes on the horizon that read like balloons.
- A grey-white woolly wall seen from 300 m.
- Grey cotton blobs seen from above.
- No lit tops, no dark flat bases, no near cloud overhead from the ground.

The structure is right. The light and the sampling are not yet doing their job. Most of the fixes are in (d).

## (a) The air box C: keep it beside the body, feeding it. Do not replace it.

- **Rain depends on C.** The storm package's rain runs through C: `rainCalled(q)` loads cloud into C at 350–1500 m, CLOUDS rains it out, and SKY2D writes K.x. K is what the ground, snow, wetness, particles and probe follow. Replacing C means rewriting the rain path and SKY2D and re-proving five readers, to save 0.08 ms and 3.5 MB. That risk buys nothing the owner can see.
- **C stays the cheap thermodynamic engine** (latent heat, rain cooling: physics pick 5, +0.01–0.05 ms). The body stays the 48 m picture state.
- **Conditions:**
  1. **Gate the coupling.** Today it is `f = max(f, 1.6·C.y)` everywhere. C condenses against holds(y)=exp(−y/520) on absolute height, so over the snow (ground 1000+ m) it makes blocky 64×80 m cloud at its own levels, not the seeds'. Take C.y in full below the body's base (steam, fog, mist). Above the base, take only the excess over the seed target (`max(0, 1.6·C.y − t − 0.3)`). Measure a snow column first.
  2. **Make K.y smoke only in SKY2D.** C's cloud is now in the body's shadow map, so as things stand it shadows twice.
  3. **Bring back rain shafts.** VOL_MARCH has none; 479 had curtains. Read K.x in the body stage (+1 read) and write rain into murk (g) under the base. The march streaks murk under the base with the old curtain read. Visible rain then equals ground rain.

## (b) Lasting marks: keep the merged marks map as source and sink, and fold it into the seed map too

- **Seeds are too coarse for marks.** A seed is one cloud in a 672 m cell, 228–484 m in radius. A heat stamp (300 + 9r m) on a seed erases or doubles a whole cloud: a cloud vanishing, not "a heat hole healing in ~5 min".
- **The map is the right grain.** 64 m texels, healing in about 5 min, a stamp table tuned per power, tests already merged.
- **Drop cloudseeds' own burn/gather.**
- **Fold the map into CM.** CLOUD_SEEDS reads tEdit, +1 read per texel. This puts marks in the far columns too: today a hole or a lift beyond 2.64 km is simply missing, a seam for reactions.
- **Bug that makes reactions worse than 479.** In CLOUD_BODY, cloud above the target decays with τ = 40 + 30·humidity s, and grows toward a target above it with τ = 18 s. A heat burn (ed.x → 1 in ~2 s) therefore shows in **40–70 s**, and a lift heaps in about **20–40 s**. 479 applied the marks directly in the march, so they showed at once.
  - Where ed.x > 0.02: `f *= exp(−adt·(0.7 + 3·ed.x))`, a τ of about 1 s.
  - Where ed.y is raising t: grow at τ ≈ 1.5 s.
  - Keep the slow rates for the weather's own life.

## (c) Far sky: the seed-map columns, upgraded into the 2.5D column map. Reject the puffs for now.

**Why not the puffs:**
- Never compiled, and no engine hooks.
- A new instanced pipeline with blending under the cloud into rgba16f, on a tile GPU, with 3–10 screens of overdraw in flight, untested. The search's own "ten-minute test" was never run.
- CPU cull and sort measured at 1.9–6.8 ms per update in node on a desktop, which is several times that on the phone.
- Chord lighting that "has to be matched by hand" to the volume's optical depth: a built-in seam.

**Why not as built:** the columns are smooth domes with no noise (the balloons in the picture), lit with fudges (`odS×0.4`, `odK×0.5`). They are also sampled at grain-making intervals. The far segment takes 8 steps over band.x…band.y:
- A 2° ray from the ground spans 4–23 km of band, about 2.3 km per step against clouds 500–900 m wide.
- A level ray from 300 m spans 2.6–46 km, about 5 km per step.

Every far pixel is a coin toss. This is search-2's diagnosis again (one sample per cloud: grain 2.48), with nothing in the history to hide it.

**Upgrades:**
1. Marks and the storm list painted into CM (see b).
2. Shading by one shared function and one OD formula on both sides of 2.64–2.96 km, with no fudge factors.
3. The same rim noise and inset remap out to about 8 km (mip by footprint).
4. 10 far steps placed inside the column band.
5. Beyond about 10 km, or wherever a step is longer than 400 m: read a 64² coverage-averaged copy of CM, written by the seeds stage into a field made at load (no mips during play). The horizon becomes a soft wall of heaps, not speckle.

Cost: +2–4 reads on horizon pixels only. If the step-4 pictures still fail, the fallback is a far panorama strip, unjittered and baked a strip a frame (search-2's "far tier"), before the puffs.

## (d) What the research changes in the design and in step 1's code

1. **Lit skin lost, so the clouds read flat grey** (the pictures).
   - The light grid is 48 m, but a cloud's sunlit skin is 1/σ ≈ 30 m. At the remap edge, the stored odS is already 0.5–1.5.
   - Jittered samples on 150–600 m steps land 50–300 m deep, where odS is 2–4 and only the multiple-scattering terms are left.
   - Cures:
     - First-contact refinement: on the first step with d > 0 while T > 0.9, re-sample at the step's front. That is 1–2 reads per ray (oss-web-3d, cloud-search-2).
     - Shade with the OD read half a cell sunward, capped by `σ·d·24 m` (cprai's banding fix: near tap plus volume beyond).
     - Drop the far fudges.
   - Target from above: tops near white, sides blue-grey, bases at about 25 % of the tops.
2. **Grey screen inside.**
   - `d = smoothstep(0.12, 0.42, f − er·(1−n))` with er ≤ 0.4 saturates to 1 for any f ≥ 0.82. The inside of a heap core or a deck is uniform, and visibility is about 60–100 m (σ up to 0.045/m).
   - With base = ground + 190, an eye at 600 m over a snow valley sits at the base: regression-439 again.
   - Cures:
     - Carve multiplicatively near the eye: `f·(1 − 0.6·eyeIn·(1−n))`.
     - Cap σ at about 0.006/m within 400 m, for about 300 m of visibility.
     - Keep the odS/odK gradient so the sun side and overhead are brighter.
3. **Wrap ghosts after every 384 m window move.**
   - Wrapped cells land 2688–3072 m out. The rim weight there is `smoothstep(2652, 3012, ·)`, about 0.03 at 2688. The near fade still draws them at about 94 %.
   - Result: cloud from 6 km away shows at 2.7 km for 20–70 s.
   - Fix: CP carries the last shift. For 4 frames (one per quarter), cells in the entered strip are set to target f, with light from the column formula.
4. **Rim light wraps.** The sun read 72 m out crosses the box edge, so OD comes from the opposite side. Rim cells (|rel| > 2600 m) should take the column OD from CM, the same formula `farAt` uses. That also unifies seam brightness.
5. **odK double-counts layer k+3.** `OD_MAX·u3.a` already holds half of layer k+3, and `2·u3.r·dz3` adds all of it again. Use `0.5·f3·dz3`.
6. **Extinction mismatch.** Light uses 0.02/m; the march uses 0.032–0.045/m. The light is 1.6× too penetrating. Use one σ.
7. **Missing reactions** (479 had them through cloudMove):
   - No black hole spiral or inflow, and the hole is not in `powerWind`. Add a spiral inward velocity, R = 2400 m, plus a core sink.
   - No direct sinks: heat column, ice fall-out, flyer wake, Sword.
   - Power winds move cloud at their real 10–20 m/s, invisible at 1 km. Scale power velocities ×3–4 at cloud height so a bite is seen within a second.
8. **Speckle in the history.** CLOUD_RESOLVE still clamps to the 4 nearest samples. At rims the box collapses about 1 frame in 8 (σ 0.37 simulated).
   - Use the plain 9-sample min/max box, blend 0.08–0.10, count to 16: +0.03–0.17 ms.
   - Never the mean ± k·σ box: it is patented, and search-2's measured gains came from that form.
9. **Grain in the band.** 14 exponential steps over up to 2.9 km give heaps at 1.5–3 km one sample each.
   - Place steps by column span (cure 1, measured 2.48 → 0.81): one CM read per coarse step, fine steps only inside base…top.
   - Trapezoid steps; jitter only within a few hundred metres.
10. **8-bit precision.** It is fine. r is dithered. OD quanta are 0.031 (3 % in thin cloud). Also dither b and a: the sun recurrence re-quantises about 8 times per path (bias up to ±0.12 OD).
11. **The storm.**
    - Seeds stack storms to h = 820 m under a lid at ground + 1480 m. The tower is 4–5× lower than 479's (600 + 3800·grown), so from 5 km it reads as a big heap.
    - Paint storm towers into CM from the list (`grown` sets height up to 4 km, `strength` fades it, `rain` darkens it). March above the lid with the column formula over the box as well as beyond it, for anvil and top. Near the body stays up to the lid.
    - Ground rain stays C's, which is another reason for (a).
12. **The toroidal drift frame itself is sound** (no smear, no copies). Also from the research: StormLab's life-cycle profile (MIT) for the tower shape, and pmndrs' column prefix sum (MIT) if odK lags.

## Build steps 2–5, ranked by what the owner will see

**Step 2: real bodies (light and sampling).** About 3 days.
- (d1) First-contact refinement and the sunward OD tap.
- (d6) One σ.
- (d5) The odK fix.
- (d2) The inside fix.
- (d9) Column-span step placement.
- (d8) The 9-sample history.
- (d3) Wrap strips refilled at once (cheap; the ghosts are visible).

Show pictures in prairie and snow, ground, horizon, 300 m, 600 m (inside) and above, against 426 and step 1. Read: lit-top to base brightness of 3–4×, a carved inside with 250–350 m of visibility, reads per ray. Measure 'pass: clouds' under the base, inside and above; under-base must cost the same as ground. Phone Costs "hovering 300 m".

**Step 3: every power bites within a second.** About 3 days.
- (b) Marks folded into CM, plus the fast burn and gather rates.
- (d7) Black hole spiral and sink, heat and ice sinks, power-wind gain, flyer wake, Sword segment sink.
- Storm towers from the list.
- Rain shafts from K into murk.
- Reset (seeds.reset, marks cleared, fresh = all).

One before/after pair per power, timed 1 s after the press. Must match 479:
- the heat hole heals in about 5 min;
- a lift heaps cloud;
- the black hole winds the cloud in and swallows it;
- time slows, stops and rewinds it, and rewind heals.

Run the cloud-edits and reset-storm tests.

**Step 4: one sky, near and far.** About 2–3 days.
- (c) Shared shading and OD formula, noise to 8 km, 10 far steps in the band, the 64² averaged far level.
- (d4) Rim cells lit from columns.
- Storm tops above the lid.
- Shadow beyond the box from CM.
- (a) C coupling gated, K.y smoke only.

Check:
- pictures across a 384 m move and a 3 km pan;
- a burn straddling 2.8 km;
- the horizon at 0–4° from the ground and from 300 m: no speckle, a converging base line;
- the rain, snow, wetness and probe tests.

**Step 5: removal and knobs.** About 1 day.
- Remove the weather march, tWeather (keep tDetail and tShape for rim noise), cloudMove and the skyFx warps, the old storm tower and its tests.
- Governor knobs:
  - band steps 24/18/14/10;
  - far steps 10/6/4;
  - body share 1/4 or 1/8;
  - span refinement on or off.
- Re-run the bench and the rehearsals.

**Budget, an estimate (step 1's own figures not yet timed on the phone).** Under 1.8 ms against 2.66 ms today:

| piece | ms |
|---|---|
| march | 0.9–1.2 |
| history with the 9-sample box | 0.27–0.4 |
| body | 0.15 |
| seeds and far level | 0.03 |
| C and K | 0.08 |

If the phone disagrees, cut far steps before band steps.

Files: /home/user/biomesss/src/gpu/wgsl/cloudbody.js (rates, rim and fresh strips, odK, sinks, coupling), /home/user/biomesss/src/gpu/wgsl/clouds.js (bandStep, farStep, farAt, fs; CLOUD_RESOLVE), /home/user/biomesss/src/gpu/engine.js (`_cloudBody`: last-shift field in CP), /home/user/biomesss/src/gpu/cloudseeds.js (drop burn/gather, storm towers).