# ONE BODY: one simulated air volume from the ground up, lit by compute, marched in one read a step

The air box C goes away. A single world-anchored volume holds fog, steam, smoke and cloud. The lighting is baked into it a slice at a time, it casts the ground shadow and it makes K. A 2.5D column map built from the same seeds covers the far sky.

## 1. The volume

- **State B**: `rgba16float` 3D, 128 x 128 x 32, two copies (2 x 4 MB). It is only ever touched by compute.
  - x = vapour q (1 = saturated at the cloud base)
  - y = cloud water ql (0..4)
  - z = smoke (0..6)
  - w = heat θ′ (−6..+8, the buoyancy that carries latent heat, storm updrafts and rain cooling)
  - Steam and fog are cloud water in the low layers.
- **Look L**: `rgba8unorm` 3D, 128 x 128 x 32, one copy (2 MB). This is the only texture the march reads.
  - r = √(cloud fraction f), where f = smoothstep(0, 0.6, ql + 0.5·smoke).
  - g = √(OD to the sun / 32).
  - b = √(OD straight up to the lid / 32).
  - a > 0.5 means cloud, with body = 2a−1. a < 0.5 means smoke, with share = 1−2a. Linear filtering across a cloud/smoke edge passes through 0.5, which reads as rim cloud and does no harm.
  - The square-root encoding keeps thin mist and lit tops free of 8-bit banding.
- **Horizontal**: cells are 48 m, 6144 m in all, which is C's footprint, so `skyUV`, K and `cloudSky`'s inBox test stay valid. Addressing is **toroidal in the frame that drifts with the wind aloft**, the same frame as the seeds: `i = floor((x_world − D.x)/48) mod 128`, with D = Σ U.wind·1.6·dt.
  - The mean wind moves the clouds at no cost and with no diffusion.
  - A 384 m window step copies nothing. B is exempt from `Sim.shift`, as `Fi` already is.
  - Cells that enter the box are refilled (see 3).
- **Vertical**: absolute, not uniform: `y = Y0 + 1600·(0.3w + 0.7w²)`, with inverse `w = (−0.3 + sqrt(0.09 + 2.8(y−Y0)/1600))/1.4`.
  - Layers are 15 m at the floor (fog), 36 m at a prairie base, 57 m at heap tops and 98 m at the lid.
  - Prairie and desert: Y0 = groundMean − 60, fixed per world.
  - Snow: Y0 = window ground mean − 320, so valleys are inside and peaks rise up to about 1300 m into the body, which gives cloud touching high hills. Y0 is recomputed at each shift. If it moves more than 10 m, a one-off **re-layer pass** resamples B and rebuilds L (524k cells x 2 reads, about 0.25 ms, rare).
- **The one height figure**: `CLOUD_BASE` = 180 m. It sets the condensation surface `yb(x,z) = Y0 + 60 + CLOUD_BASE + seedBase(x,z)`, so bases sit about 120–250 m over the ground.
- **Storm towers**: they reach the lid (Y0 + 1600) and spread there as an anvil. Anything above the lid comes from the far map (7).

## 2. Relation to C and K

- **C is replaced.** Vapour from water, wet ground and boiling, smoke from fire, and the rain call all move into B. Smoke is drawn by the same march, dark brown through L.a.
- **K stays** at `rgba16float` 96², 64 m, window-anchored, so readers and `skyUV` are unchanged. It is made by a new stage, `rain and shadow` (period [4,2]). Per texel it walks the 32 layers of B top-down (32 reads) plus 2 reads of L:
  - K.x = rain from the rain kernel (3), in the same units as today
  - K.y = exp(−OD_sun at the ground + OD_sun at Ycut), the shadow from fog and smoke under Ycut only
  - K.z = column cloud
  - K.w = column smoke
- `cloudSky` multiplies K.y by `cloudShadow`, and history layer 2 holds the shadow above Ycut. The two do not double-count.

## 3. The update

**Stage `cloud body`**, ALWAYS [4,1], SLABS 4:
- 131k cells a frame, and each cell advances 4 steps at once (dt = 0.133 s).
- The governor knob for the update share can drop this to 1/8 (65k cells, dt = 0.27 s).
- Reads per cell: B self, B back-trace (trilinear), wind, grav, H at the cell, H upwind, seed map, K (8). Cells in the bottom two layers take 4 more reads of S and V.

```
TS = timeAt(xz).x; dt = stepDt()
pos = unwrap(id, D, box)                    // world pos inside the 6144 box
if entered(pos, prevBox[slab]) { store(equil(seedMap(pos), pos)); return }   // refill at the rim
o = load(B, id)
u = mix(ground wind, U.wind*1.6, smoothstep(150,900,hag)) + powerWind + whirl.xy + holeInflow + gatherDrawIn
rise = 3*o.w + heat flux*exp(-hag/260) + whirl.z + pw.up + lift*7 - slam*4 + orographic(H up-wind)
v = vec3(u*TS - U.wind*1.6, rise*TS)        // relative to the drifting frame
c = sample(B, toUVW(pos - v*baseDt))        // semi-Lagrangian, in w-space
c += ground sources (vapour, smoke) if hag < 2 layers; fogs (mist); called storms -> vapour + heat
s = seedMap(pos.xz)                         // target, base, top, kind (+ marks folded in)
inS = step(yb, y) * (1 - smoothstep(top_col - 30, top_col + 30, y))
c.x += (inS*1.15*qs(yb) - c.x)*min(dt*0.08*inS, 1)            // Dobashi: the seed supplies moisture
qs  = exp(-(y - yb)/400) * (1 + 0.5*heatBrush) * (1 - 0.1*valleyFog)
if c.x > qs { k=(c.x-qs)*min(dt*0.6,1); c.x-=k; c.y+=k; c.w+=2.5*k }        // latent heat
else        { k=min(c.y,(qs-c.x)*min(dt*(0.05+0.4*(1-inS)+shear),1)); c.y-=k; c.x+=k; c.w-=2.5*k }
P = max(c.y - 0.55*(1-0.6*call)*(1-ice), 0)*min(dt*0.25,1); c.y -= P   // autoconversion
if y < yb && K.x > 0 { e = K.x*subsat*dt*k_e; c.x += e; c.w -= 3*e }  // evaporating rain cools: downdraft
c.y *= 1 - holeSink - sword - eyeWake;  c.w *= exp(-dt/60);  clamp + finiteOr; store
```

- **Precision**: the state is f16 (C has run that way for a long time). Rates are capped by min(dt·k, 1).
- **Diffusion**:
  - The mean wind costs nothing in the drifting frame. Residual flow (low wind, powers) still smears.
  - Bases are sharpened every step by the qs threshold, since sub-saturated air evaporates fast.
  - Tops and sides are sharpened by entrainment outside the seed column.
  - Vertical rise of 1–7 m/s moves 0.1–1 m a step, under one layer.
- **Rain kernel**: Kessler-style autoconversion in the cell. In K, falling rain gains by accretion and loses by evaporation below the base (top-down: R += P; R *= 1 − 0.15·subsat·Δ). Evaporating rain feeds back as cooling and a downdraft, so storms build and then die.
- **Latency**: the state takes ≤4 frames, the look ≤8 and the history 2–4, so a power shows in **≤16 frames (0.5 s), about 0.25 s on average**.

## 4. The seeds

- Start from `cloudseeds.js` as it is: 32 x 32 seeds of 672 m, 8 floats each (x, z, r, h, s, base, flat, lump), lives of 7–15 min, region noise, 128 re-worked a step.
- The frame drift is the B frame drift, so `step(dt, U.wind·1.6, rate)` uses the same vector.
- Its `STORM_MAX 4` becomes the storm package's `world.sky.storms` (3 x 8).
- Its burn/gather are dropped in favour of the marks map (9).
- **On the GPU**:
  - A storage buffer of 32 KB; the dirty range (4 KB) is written each frame.
  - A pass **`seed map`** (ALWAYS [4,0]) writes M, `rgba16float` 128², in the same toroidal frame. Each column reads 9 seeds and 1 marks texel:
    - M.x = target (s × profile)
    - M.y = base offset
    - M.z = column top (dome for a heap: `base + h·sqrt(1 − (r/R)²)`; flat-topped when flat = 1)
    - M.w = kind (0 heap .. 1 deck, > 1 storm)
  - The storms' life-cycle tower (StormLab-style, a function of radius and grown 0..1) is added here from 6 uniform vec4s.
- **Types**:
  - Heaps: flat = 0, h = 150–500.
  - Decks: flat = 1, h = 150–260, seeds reaching into each other.
  - Towers: h of 420–800 plus heat.
  - Valley fog: `valleyFog = smoothstep(150, 300, yb − ground) · humidity · calm` lowers qs in the 3 bottom layers.
- **Determinism**: the seeds run on the weather clock, so a benchmark sees the same sky every time.
- **Other readers**: the far map reads the same buffer, and the puffs could too.

## 5. The light

**Pass `cloud light`** (compute, every frame, rolling): 16 texture rows x 128 x 32 = **65,536 cells a frame**, so the whole volume is rebuilt in **8 frames**. L is written in place, so the slab boundary can tear for up to 0.27 s (see weak points). Reads per cell: 1 + 6 neighbours + 6 toward the sun + 5 upward = **18**.

```
f   = frac(B[c])                                   // ql + 0.5 smoke
mn  = min(f of ±x, ±z, ±layer)                     // 6 loads
body= smoothstep(0.5, 1.0, mn)
odS = Σ_k σ·frac(B(p + sun·s_k))·Δ_k,  s = 30, 90, 210, 450, 930, 1500 m   (sun fixed per place, tilted)
odK = Σ_k σ·frac(B(p + up·s_k))·Δ_k,   s = 1 layer, 60, 150, 330, 700 m to the lid
store L = (sqrt(f), sqrt(odS/32), sqrt(odK/32), body or smoke code)
```

- σ = 0.010 per m at full fraction; smoke counts 0.6x.
- This stores optical depth, not transmittance, so it filters linearly (the pmndrs idea).

## 6. The march

- Same target, history and outputs as today: a quarter-size picture, one of the four sub-pixels a frame, blue-noise start.
- **Near segment**: the ray clipped to the box (xz, minus a 2-cell fade) and to [Y0, active top]. The active top is the CPU's max of seed tops and storms, else the lid.
  - **N = 16 steps** (knob 20/16/12/9), spaced along `pow((i + jit)/N, 1.6)`.
  - The count is fixed whatever the eye's height, so **under the base, inside and above cost the same**.
  - Early exit at T < 0.02.
- **Far segment** (beyond the box, or above the lid): 6 steps (7).
- Per step: 1 L read. Where `f > 0.02 && body < 0.85` (rims, about 40 % of steps that hit cloud), add 1 read of tShape (64³, kept): r = lumps at 600 m, gba = Worley detail.

```
m=L.r²; odS=32*L.g²; odK=32*L.b²; body=max(2L.a-1,0); smk=max(1-2L.a,0)
if rim { n = tShape(p/600 + drift, lod(footprint))
  cov = smoothstep(n.r-0.12, n.r+0.12, m)          // fraction -> separate heaps (weather3d)
  er  = (1-body)*0.45*(1-smoothstep(1.5,4,odK))     // erode tops, keep bases flat (bases have odK)
  d = smoothstep(er*(1-dot(n.gba,(.625,.25,.125))), 1, cov) }  else { d = m }
if odK > 2 && m < 0.25 { d *= streak(n vertical) }  // virga / rain shafts under cloud
sig = (d*(1-smk)*0.010 + m*smk*0.006) * (0.25+0.75*smoothstep(8,80,t))   // thinned round the eye
sunT = exp(-odS)*ph1 + 0.45*exp(-0.3*odS)*ph2 + 0.18*exp(-0.08*odS)
skyT = exp(-0.6*odK)
amb  = mix(ambLow, ambTop, skyT) * (0.35 + 0.65*skyT)        // dark flat bases, blue-white tops
Lc = sunC*sunT*mix(1, 0.35+0.65*(1-exp(-260*sig)), powderK) + amb + bolts(p)   // bolt columns as today
Ls = (sunC*0.35*exp(-odS) + amb*0.5)*vec3(.46,.42,.38)
accumulate as today (d0, mean distance, dyn)
```

- **Silver rims** come from the forward phase at low odS.
- **Storm darkness** comes from a huge odK and odS.
- **Inside the cloud**: visibility is about 300 m at σ = 0.010, so 48 m structure is seen and lit unevenly (odS changes across the body). Within 150 m of the eye the rim test is forced on, so wisps rush past. The result is a lit body, not a grey screen.
- **Reads per pixel**:

| ray | now | this design |
|---|---|---|
| sky ray from the ground | about 165 | 16 + about 6 rim + 6 far + 1 cirrus = about 29 |
| horizon ray | about 165 | about 12–20 (it misses the near clouds under 4°) |
| ray from above | about 165 | about 22 |
| worst case | — | 45 |

## 7. The far sky

- **Column map Fm**: `rgba8` 256², 84 m texels over 21.5 km, toroidal in the seed frame.
  - Contents: base offset, top, fraction, darkness, evaluated from the same 9 seeds and the storms' towers (up to 4 km), with the marks map applied.
  - Rebuilt rolling: 8k texels a frame, 9 buffer reads each.
- **March**: 6 steps through a slab between base and top, 1 2D read + 1 coarse tShape read each. Shading is painterly: brightness by height in the column, darkness by thickness.
- **Seam**: over the box's last 384 m the near density fades out and Fm fades in. Refilled rim cells start at the same seed equilibrium Fm draws, so a cloud drifting in keeps its shape and then comes alive.
- The puffs from the salvage are rejected (an extra pass and instanced cards, never compiled). They remain the fallback if Fm looks too flat.

## 8. Shadow and the light under the clouds

- **History layer 2** (256² of 90 m) holds transmittance from (xz, Ycut) toward the sun, with Ycut = yb − 80.
  - Inside the box: `exp(−odS)` from L, 1 read.
  - Beyond the box: from Fm, 1 read.
  - This replaces 8 cloudAt marches a texel.
- The engine sets u[396] = Ycut + CLOUD_DIP + the storm and hole terms, so `cloudShadow`'s shift toward the sun stays exact and its shape is unchanged.
- K.y adds the fog and smoke under Ycut.
- Under a deck the ground light is the terrain's own ambient times this transmittance, the same as today.

## 9. Powers

The marks map stays as source and sink, folded into the seed map once per column (cheap, published, heals in about 5 min). It covers the lasting marks: burn lowers the target and raises evaporation; gather raises the target and the top. Direct brushes act on cells for the first second.

| power | rule in B |
|---|---|
| wind / gale / streams | `powerWind` velocity carries it; shear adds to evaporation (tears); gale burn mark |
| whirl / great whirl | turning and updraft lift a column; gather mark |
| heat / fire | ground heat flux and the brush raise qs (evaporates) and heat θ′ (lifts); smoke from S.w; burn mark |
| water / rain | vapour from open water; a rain brush adds vapour aloft; wide-rain gather mark |
| gravity lift / light | rise + 7; gather mark heaps it |
| gravity heavy / slam / crush | rise − 4 drags cloud down; colder near the ground, so it lies as fog; burn mark |
| gravity gather | draw-in velocity piles cloud up |
| ice | autoconversion threshold goes to 0 in the brush, so it falls out into K.x (snow where cold); wide-freeze burn mark |
| storm | storm list makes seed-map towers: vapour and heat to the lid, rain threshold × 0.4, anvil outflow at the lid; seeds gathered and made heavy |
| mist | `fogAt` puts cloud water in the bottom layers with mild heat, so it rises into the base; small puffs stay analytic `fogBanks` |
| time | TS slows, speeds or stops the cell (inside a stopped bubble the residual is −U0); rewind relaxes cells to the seed equilibrium and heals marks |
| black hole | inflow and swirl; sink inside the radius; burn mark |
| bolt | F.bolts light in the march; heat pulse along the column |
| flying player | wake: ql × (1 − 0.3·speed/30) in the eye's cell; the march thins round the eye |
| Sword | cells within 24 m of the segment: ql × 0.2 and outward push |
| ring of force | `shockAt` outward push and evaporation |

**Reset**: `seeds.reset()`, the marks cleared, and a one-frame "refill all" flag on the body stage. B goes back to the seed equilibrium and L rebuilds in 8 frames.

## 10. Phone cost

| item | cells or pixels a frame | reads each | estimate (ms) |
|---|---|---|---|
| cloud body | 131k | 8 | 0.15 |
| cloud light | 65.5k | 18 | 0.12 |
| seed map, far map, K | small | — | 0.03 |
| march | 47k pixels | 22–45 | 0.6–0.9 |
| resolve | — | — | 0.20 |
| **total** | | | **about 1.1–1.4** |

- Today the same work costs 2.66 ms: march 2.34 + history 0.24 + C 0.06 + K 0.02.
- **Passes**: compute +2 (light, seed map), with the far map folded into the seed map's pass. Render passes: none added.
- **Memory**:
  - Added: B 8 MB, L 2 MB, M 128 KB, Fm 256 KB, seeds buffer 32 KB.
  - Freed: C (2 copies, 3.5 MB), weather, tDetail.
  - Net about +7 MB.
- **Knobs**: steps (20/16/12/9); update share (1/4, 1/8); far steps (6/3/0).
- **Compiler**: new shaders only, all flat, loops of 6 unrolled by hand. The terrain and sim hot shaders are untouched. K keeps today's 32-iteration column loop, which SKY2D already runs.
- **Measure first**: march ms at ground, 300 m, 600 m, inside a cloud and above it in prairie and snow, against build 426; then reads per pixel; then the light pass with its 18 reads.

## 11. Build order

1. **March of a stand-in volume with baked light**:
   - At load, one compute pass fills L from the seeds' equilibrium, then the light pass runs once.
   - The new march goes behind `?clouds=body`.
   - Pictures from the ground, from inside, under the base and from above, with ms and reads.
2. **The body**:
   - B, the body stage, toroidal drift and refill, the seeds buffer and seed map.
   - The rolling light pass, and K from B.
   - C deleted; rain, snow, wetness and probe tests pass.
3. **Powers**: the direct terms, the marks map folded into the seed map, the storm list, Reset.
4. **The rest of the sky**: the far map and seam, the shadow map from L and Fm, the snow re-layer.
5. **Removal**: the old march, tWeather and tDetail, its uniforms (cloudMove, skyFx warps, highLayers) and its tests.

## Weak points

- **48 m cells**: the player's wake, Sword cuts and small steam are coarse up close. The rim noise and the eye-thinning only hide this.
- **Residual advection still smears**: cloud a power made, outside a seed, softens over about a minute (σ of 100–200 m).
- **Rolling in-place light**: a seam can show for 0.27 s across a fast change. If it is visible, the fix is a second L copy (+2 MB, one swap).
- **Approximate rain feedback**: rain is a column property read back through K, so it lags 4 frames and the accretion is crude.
- **Snow re-layer hitch**: about 0.25 ms on one frame at some shifts.
- **The lid**: 1540 m over prairie ground. Taller towers depend on the far map's extension, which may show a seam at the lid.
- **The figure's shadow above Ycut**: the figure and plants above Ycut take their shadow from Ycut, so a flyer above a deck can be wrongly shaded.
- **L.a packing**: smoke inside cloud loses its tint.
- **Phone figures are estimates**: scaled from C's 0.06 ms and today's read counts. The light pass's 18 reads and the march's 3D rgba8 trilinear reads are the risk to measure first.
