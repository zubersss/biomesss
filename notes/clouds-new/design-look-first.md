# Clouds-new design: look first, then make it affordable

## 1. The volume
- **Two 3D textures plus one 2D texture, all 128 x 128 x 32 cells of 48 x 48 x 30 m.** Each spans 6144 m by 6144 m (the C box's span) and 960 m of height.
  - **State W**, rgba16float, ping-pong (the simulation's Field pattern):
    - r: cloud water (0..1.2; 1 = full cumulus, over 1 = heavy and raining)
    - g: vapour (C's units)
    - b: smoke (C's units)
    - a: updraft memory (m/s, signed; holds latent heat and a lift's lasting rise)
  - **View V**, rgba8unorm, one copy, written by the light stage. It is the only thing the march reads:
    - r: cloud fraction c = sat(w / 0.6)
    - g: sqrt(smoke / 6)
    - b: optical depth to the sun / 12
    - a: optical depth straight up / 24

    Optical depth is stored, not transmittance, so it filters linearly (pmndrs/clouds).
  - **Seed map Sd**, rgba16float, 128²: per column, x = strength 0..2, y = base, z = top (both in m over Y0), w = flat 0..1.
- **Vertical layout.**
  - Y0 = floor((groundRef − 120) / 30) · 30.
  - groundRef is cloudground.js's ground. In snow it is min(that, the window's 25th-percentile ground), so most valleys lie inside the volume. Snow peaks to 1600 m go through it, which is the cloud touching high hills.
  - Base level baseY = groundRef + **CLOUD_BASE** (170 m) + 0.08 · (place.base − 1150), plus the seed's own −90..+35. That gives desert 216, prairie 170, snow 162. CLOUD_BASE is the one figure that moves the whole layer.
  - Tops reach groundRef + 840. Heaps can be up to about 670 m deep. A storm's tower above the volume is drawn by puffs (section 7).
- **Anchoring: toroidal, in the seeds' drifting frame.**
  - Cell (i, j, k) holds the world-minus-drift point X with i = floor(X / 48) mod 128 (and the same for j and k).
  - All reads use a repeat sampler at uv = (p.xz + world − drift) / 6144 and w = (y − Y0) / 960.
  - The mean wind aloft is carried exactly, by the coordinate alone. A 384 m window step copies nothing.
  - The outer 10 columns (480 m) are relaxed hard to the seeds' equilibrium (section 3). So columns that wrap in after a step or a drift are refilled within 4 frames, 2.7 km out, where the volume has already faded out.
  - The new textures are skipped in Sim.shift, as 'Fi' is. Y0 moves only in whole layers (snow, eased over 40 s). The march and the update clamp y to [Y0 + 15, Y0 + 945], so the wrapped layer is never read.

## 2. Relation to C and K
- **The volume replaces C.** Vapour, smoke and steam live in W: steam is water condensed in the low cells, drawn white. Smoke is drawn from V.g in the same march, brown and dark. So mist, steam, smoke, fog and cloud are one body.
- **K** stays rgba16f, 96², window-relative and copy-shifted, with skyUV unchanged. A new 'rain and shadow' stage loops over the 32 layers of each K column, reading W through the drift mapping. It writes:
  - x: rain = Σ rainOut(w, q) · 30 m · k. This is the same function the update uses, as the simulation's own convention requires.
  - y: transmittance through smoke only. The cloud shadow now comes from the shadow map, so cloudSky's k.y × cloudShadow does not shadow twice.
  - z: column cloud Σw · (30/80) · 1.6, scaled to C's units so readers' thresholds hold.
  - w: column smoke in the same scale.
- No reader's shader changes shape.

## 3. The update
- **Stage 'cloud body'.** Workgroup 4x4x4, a quarter of the rows a frame, each cell advancing 4 steps (dt = 0.133 s · TS). That is **131,072 cells a frame**, every cell every 4 frames.
- **Reads per cell, about 7:** own textureLoad, 1 trilinear back-trace, Sd, wind, grav, H and its upwind neighbour. The ground layer also reads tS/tV, 16 + 16 loads, as today.
- **Order of the rules:**
```
TS = timeAt(xz); dt = stepDt()
horiz = mix(groundWind, U.wind*1.6, ss(150,900,hag)) ; horiz = powerWind/whirl/hole/ring/gather terms
res   = horiz*TS - driftVel                              // only the residual moves cells: small Courant
rise  = heat + 2.2*w*ss(top..) + old.a + lift*7 + whirl.z + orographic - heavy*3 + fogRise + stormRise
c     = sample(W, back(p, res, rise, dt))                // semi-Lagrangian, trilinear
edge  = ss(118-10,118, colDistFromRim)                   // rim relax / refill
t     = Sd.x * ss(Sd.y-15,Sd.y+15,yr) * (1-ss(Sd.z-40,Sd.z+10,yr)) * 0.6   // seed target water
w    += (t - w) * select(dt/60, dt/18, t > w)            // Dobashi: forms inside, decays outside
vap  += ground fluxes (as C: open water, wet, boil, lift, mist puffs, bloom)
cap   = exp(-(y-baseY)/520) * capK(fog: x0.6 in valleys hag<40, place fogK*humidity)
condense/evaporate vap<->w as C (0.6/s, 0.05/s)
w    -= powerSinks (heat, hole, ice, tear, flyer) ; w += powerSources (lift, gather, rain, storm)
P     = rainOut(w,q) = 0.25*max(w - wc, 0), wc = 0.7 normally, 0.15 under ice / rainCalled(q) / storm
w    -= P*dt ; a = old.a*exp(-dt/20) + latent(0.8*dCondense) ; smoke *= exp(-0.03dt)
first 8 frames / Reset: c = equilibrium(t)
```
- **Diffusion.** Residual Courant is about 0.03 cell per update, so trilinear smearing reaches about 250 m in 2 minutes. That is harmless for the look: seed relaxation re-pins shapes, and the march's remap (section 6) turns a blurred fraction into crisp rims.
- **Precision.** State in half floats loses nothing at these values (vapour ≥ 1e-3). Only V is 8-bit.
- **Latency.** A power reaches a cell in ≤ 4 frames and its light in ≤ 4 more; the history settles in 4. A power visibly bites in about **0.3-0.5 s**.

## 4. The seeds
- **Source and fields.** src/gpu/cloudseeds.js as it is: 32 x 32 seeds of 672 m over 21.5 km, 8 floats each (x, z, r, h, s, base, flat, lump), lives of 7-15 minutes, regional systems over 15 minutes, 128 re-worked a step. They are deterministic from the weather clock and hashes, so a benchmark sees the same sky every time.
- **Storms.** STORM_MAX = 3, and `storms` becomes engine.skyFx.storms. Its floats 0-3 (x, z in world m, radius, strength) are exactly the slots `one()` already reads.
- **Path to the GPU.**
  - A 32 KB storage buffer; each step uploads its dirty range (4 KB).
  - Stage 'cloud seeds' paints Sd a quarter of the rows a frame: 4096 columns × 9 neighbouring seeds × 2 loads = 74k loads.
  - Per column it takes the max over seeds of strength and top:
    - heap: top = base + h · sqrt(1 − (d/r)²)
    - deck: top = base + h · (1 − 0.3 (d/r)⁴)
- **Types.**
  - Heaps: flat 0.
  - Decks: flat 1, a sheet with holes; the lumpy top comes from the march.
  - Towers: large h, smaller r, and the update adds 1.5 m/s to a so tops bulge.
  - Valley fog: not a seed; it comes from the cap rule in valleys (place figure fogK: snow 0.5, prairie 0.15, desert 0).
  - Storm: the storm list draws seeds in, stacks and makes them heavy (already in `one()`), plus stormRise and wc = 0.15 under rainCalled.
- **Shared with the far sky.** The puffs read the same Float32Array (section 7). A small CU uniform bound only to the cloud stages carries Y0, baseY, drift, rim origin, eye trail and sword, so SIM_COMMON's struct keeps its shape.

## 5. The light
- **Stage 'cloud light'.** The same quarter as the update, one frame behind, thread per cell, into V. Reads per cell: 1 own + 4 toward the sun (36, 108, 252, 540 m, trilinear) + 3 straight up (45, 135, 315 m). That is **8 reads, 1.05M reads a frame**.
```
tauS = SIG*Σ len_k*(w_k + 0.5*smoke_k) ; tauU = SIG*Σ len_k*(w_k + 0.5*smoke_k)   // SIG = 0.045/m (0.6 water)
V = (sat(w/0.6), sqrt(smoke/6), tauS/12, tauU/24)
```
- **Convergence.** The sun is fixed per place, so light never chases the sun. After a power it converges within 8 frames. Quarters may sit up to 4 frames apart, which shows only as a soft row seam during violent change.
- **Shading in the march:**
```
up   = exp(-0.35*tauU)                       // 1 on tops -> 0 under a deep body
sunS = exp(-tauS)*ph.x + 0.4*exp(-0.45tauS)*ph.y + 0.16*exp(-0.2tauS)*ph.z + 0.26*exp(-0.025tauS)*(0.55+0.45up)
crev = 1 - 0.45*(1-h)*(1-body)               // hollows between lumps get less sun
silver = (1-body)*hg(cosT,0.85)*0.35*exp(-0.5tauS)
amb  = mix(ambLow, ambTop*0.62, sqrt(up)) * (1-0.6*storm)
L    = sunL*(sunS*crev + silver)*(1-0.55*storm) + amb + bolts(F.bolts, as today)
```
- **What each part gives.**
  - Dark flat bases: large tauU and tauS there, so only ambLow and the 0.26 diffuse term remain: grey-blue, not black.
  - Lit tops: tau near 0.
  - Silver rims: only on thin, sun-backed edges.
  - Storm darkness: a tall, heavy column gives a very large tauU, multiplied by the storm factor.
  - Lightning: today's analytic column, with no reads.

## 6. The march
- **Segment.** One per ray: the volume's box clipped to 3.3 km of horizontal distance.
  - n = clamp(len / 90, 10, N), with N = 24/18/14/10 from the governor.
  - Steps are geometric from about 12 m to about 400 m: t = t0 + len · (e^{k x} − 1) / (e^k − 1), k = clamp(0.7 ln(len/40), 0.05, 8).
  - The blue-noise jitter and SUB_ORDER are kept. Early exit at T < 0.02.
  - Cost does not depend on where the eye is, so it is **no dearer under the base**.
- **Per step: 1 read of V; 1 read of the detail noise only where 0.02 < c and body < 0.95 and t < 4 km.** The 32³ texture is kept, mip by footprint.
```
c = V.r ; if (c < 0.02 && V.g < 0.01) skip
body = sat(max((c-0.5)/0.35, min(tauS,tauU)/3))      // depth into the body: 1 inside, under bases, 0 at side/top rims
body *= mix(1, ss(60,400,t), eyeIn)                    // inside a cloud: show its lumps near the eye
h = (noise read) ? n.r*0.62+n.g*0.28+n.b*0.10 : 1
h = mix(h, 1, max(body, select(0,0.7, y < baseY-20)))  // solid inside; fog/steam below base stays smooth
d = ss(1-c, 1-c+0.22+ds/600, h)                        // weather3d fraction -> heaps + newb-x inset/smoothstep
d *= (1-ss(2500,3200,dxz)) * (1-ss(top-60,top,y)) * trail(eye path) * cut(sword)
sig = d*0.045*mix(1, 0.3, eyeIn*(1-ss(150,500,t))) * (0.18+0.82ss(10,90,t)) + V.g²*0.036
```
- **Depth into the body** is worked out in the march from data it already has (the fraction gradient plus the stored optical depths), so it costs no channel or pass. Rims carve on tops and sun-facing sides; bases stay flat and clean.
- **Eye inside a cloud.** eyeIn = V.r at the eye: one read per pixel, the same texel for every pixel. Inside, the density is lower within 150-500 m and the near body is carved into lumps, so the flyer sees about 300 m of lit and shaded lumps, brighter overhead and darker below. It is not a grey screen.
- **Grazing rays.** The softness widens with ds, the noise lod follows the footprint, and the volume hands over to the puffs before 3.2 km.
- **Rain shafts.** Analytic from the storm list and the rain call, under the base, using today's streak read.
- **Output.** The same two layers and depth encoding, so the resolve is untouched. highLayers is kept (the 2D weather and detail textures, 2-4 reads a ray).

## 7. The far sky
- **Puffs from the salvage**, the Apache-2.0 Cesium port, driven by cloudseeds' list instead of their own grid. Up to 14 puffs per seed, fewer far off.
  - Drawn under-blended after the march into the same target.
  - Fade in over 2600-3300 m while the volume fades out over 2500-3200 m.
  - Same phase function, ambTop/ambLow and base level, and tops capped at the volume top except in a storm.
- **Why not a coarse copy.** From the ground everything beyond 3 km sits at 1-8°. A coarse slab at that angle is the grazing, thin, grainy lens the owner dislikes. Puffs give clean silhouettes and a base line converging on the horizon, at no step cost.
- **The seam.** A cloud drifting in is refilled from the same seed, so it matches what the puffs drew.
- **Storm.** A tower of 20-30 dark puffs plus an anvil puff from the storm list, from volume top − 150 m to base + 600 + 3800 · grown. It covers the volume's top cut.
- **Cost.** PUFF_MAX 2048/1024/512, about 0.3 ms GPU (estimate). CPU work (cull, sort) every 4th frame.

## 8. Shadow and light under the clouds
- **Shadow map.** cloudShadow is unchanged. The engine writes F.sky[3].x = Y0 + CLOUD_DIP, so the projection length max(..., 0) is 0 and each texel is the ground point itself.
  - The shadow pass (still in the resolve) does 1 read per texel: exp(−12 · V.b) at y = baseY − 30, the sun's optical depth through everything above the base.
  - The whole 256² map is drawn every frame: 65k reads, against 8 cloudAt per texel today.
  - Beyond 3 km the puff shadow quads multiply in (from the salvage).
- **Under the clouds.** K.y = smoke only. Ambient under the clouds follows from K.z as today, and the march's ambLow does the same for the cloud itself.

## 9. Powers
- **Two paths.** Every power acts on cells at once through the brushes in U, inside 'cloud body'. Wide powers (radius ≥ 300 m) also call seeds.stamp, rerouted from _cloudEdits' stamp table, which leaves a mark that lasts about 5 minutes and heals. **The marks map, its pass and its tests are removed.**

| Power | On cells | On seeds |
|---|---|---|
| Wind: gale and driven winds | powerWind carries the cloud; tearing evaporates at 0.05 · \|Δv\|/s | gale burn |
| Whirl | drawIn converges and wh.z lifts: a tower at the middle | great whirl gather |
| Heat and fire | w −= f · 1/s (whole column if strength > 200); rise; smoke from S.w | heat burn: a hole that heals in about 5 min |
| Water: jet, spring, rain | vapour plus water near the ground; wide rain adds water at the base | wide rain gather |
| Gravity: lighter, lift | rise += 7 · lift; a += 2: heaps grow into towers | lift and gravity gather |
| Gravity: heavy, slam, crush | sinking; no low evaporation, so the cloud sinks as fog | crush and slam burn |
| Gravity: gather | inward velocity | gather |
| Ice | wc → 0.15: the cloud falls out; K.x falls as snow below freezing | wide freeze burn |
| Storm | storm list: rise, heavy water, wc 0.15; puff tower | gathers, stacks and makes heavy |
| Lightning bolt | lit from inside in the march (F.bolts) | none |
| Mist | vapour and water at the ground under each fog puff, rise 0.8 m/s: it rises into the cloud | none |
| Time | TS slows, speeds or stops the cell; residual = horiz · TS − drift, so the cloud lags; rewind sets the forming rate × 6 | rewind and fast heal |
| Black hole | spiral inflow; w −= 2 · f/s at the core | burn |
| Ring of force | outward push | none |
| Bloom | a little humidity | none |
| Flyer | march: a capsule along the last 8 eye positions (CU) with a 25 m clear core; sim: a 1-cell wake that refills in about 10 s | none |
| Sword | march: a slab cut (plane, reach, fade); sim: w × 0.3 in a 48 m band | none |

- **Reset.** seeds.reset(), then the volume set to the seed equilibrium for 8 frames. The storm package clears its own list.

## 10. Cost on the phone
- **March: reads per pixel at the floor (N = 10).**
  - Today: about 10 × 3.5 + 2-3 light steps × 2 reads ≈ 65, plus 4 for the high layers.
  - New: 10 V reads + about 4 noise reads + 1 eye read + 2-4 high-layer reads ≈ 17-19.
  - At N = 14: sky ray about 22, horizon about 21, looking down from above about 17, under the base about 20.
- **Cost of each look feature:**
  - Rim noise: about 0.35 read a step, roughly 0.15 ms.
  - Eye-inside read: 1 a pixel.
  - Silver, crevices, fog smoothing: arithmetic only.
  - Flyer's parting: about 10 ALU a step.
  - Sword: about 8 ALU a step, only while live (a uniform branch).
  - High layers: 2-4 reads a ray.
  - Puffs: about 0.3 ms GPU.
- **Estimated ms at full clock, from today's 2.34 + 0.24 + 0.08:**
  - Clouds pass 0.8-1.1.
  - Puffs 0.3.
  - Resolve and shadow 0.2.
  - Simulation:
    - body: 131k cells × 7 reads
    - light: 131k × 8 reads
    - seed map: 74k loads
    - K: 9.2k columns × 32 layers / 4 frames
    - total about 0.3

  Total about **1.6-1.9 ms against 2.66**.
- **Memory.** +8.4 MB (W) + 2.1 MB (V) + 0.2 MB; −3.5 MB (C), −1.2 MB (shape noise), −2 MB (marks map).
- **Passes.** No render pass is added: the puffs draw inside the cloud pass and the shadow inside the resolve. Three compute stages are added and one removed.
- **Governor knobs:**
  - steps 24/18/14/10
  - update share: a quarter, or an eighth a frame (latency doubles)
  - far sky: PUFF_MAX and LOD_D
- **Compiler risk.**
  - March: one loop with a conditional textureSampleLevel. Flat, no barriers or atomics.
  - Update: the brush loops as the simulation's helpers already do.
  - SIM_COMMON is untouched: CU is a separate binding.
- **Measure first:** the step 1 march against the old pass at the same N; then 'cloud body' + 'cloud light' timestamps against 'clouds' at 0.06.

## 11. Build order
1. **The march of a stand-in volume with baked light.** A one-shot compute at load paints Sd from seeds and W at equilibrium, then runs the light stage once. A new march behind ?clouds=new.
   - Pictures at 1204 x 540: prairie, snow, desert; ground, horizon, 300 m, 600 m (inside the cloud), above.
   - Counts of steps and reads; the timestamps against the old march.
2. 'cloud body' + 'cloud light' + the new K stage live; C retired. Check that rain, snowfall, wetness, the probe and particles still read K.
3. Powers: cell rules, stamp rerouting, the flyer's trail, the sword, the storm list, Reset. Before and after pictures per power.
4. Far sky: puffs from the seeds and the storm tower; the 3 km seam checked in pictures; the shadow map from V plus the puff quads.
5. Removal: the weather march, cloudMove, the shape noise, the marks map and its tests, C and its uniforms.

### Weak points
- The 30 m layers soften the base edge over about 30 m. A very thin deck (≤ 2 layers) reads as haze.
- Small powers (4-50 m) are smaller than a cell. In the picture they show only through the march's analytic flyer and sword terms; their effect on the sim is a coarse 48 m bite.
- A seed 672 m across means a wide burn takes out whole seeds. 80 seeds in the volume may look regular; the heap noise has to hide that.
- The volume's flat top under a storm relies on the puffs covering it. A non-storm tower is capped at about 670 m.
- Smoke or fog in valleys below Y0 (deep snow valleys) is lost.
- The puffs' chord lighting differs from the volume's optical depths, so the colour has to be matched by hand. The puffs' CPU sort costs time on the phone.
- The ms figures are estimates from read counts; the phone is the judge.
- Light quarters lag each other by up to 4 frames, which shows only as a soft row seam during violent change.
