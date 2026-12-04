# Design PF: "one byte-volume beside the air box" (phone first)

The plan in one line: a world-locked rgba8 volume V, 128×128×32. It holds cloud water, murk (smoke and rain), and optical depth to the sun and from above. The sim updates a quarter of it each frame. Its sources are the seed map M, the air box C and the marks map, with direct power sinks on top. The march reads V once and a noise texture once per step, with no light steps. C, K's meaning, the history resolve and every reader stay as they are.

## 1. The volume
- **V**: `rgba8unorm` 3D, 128×128×32, two copies (ping-pong), 2 MB each.
  - Cells are 48×48 m, so V spans 6144 m. That is C's footprint (2× the window), and a 384 m shift is exactly 8 cells.
  - Layers are not uniform. They are piecewise linear with three pieces: 8×40 m (valley fog, mostly under ground), then 16×25 m (around the bases), then 8×100 m (tops and towers). Total 1520 m.
  - `hOf(k)` and `kOf(y)` are each two clamps and a mad.
- **Channels**:
  - r = cloud water `f/2`, with f in 0..2. Above 1 is heavy (rains).
  - g = murk: `max(smoke, rain)`, 0..1.
  - b = optical depth to the sun `/8`.
  - a = optical depth from above `/8`.
  - Optical depth (not transmittance) is stored so trilinear filtering stays correct. It saturates at OD 8 (T = 3e-4).
- **Vertical placement**: Y0 = groundRef − 320 m. groundRef = today's `groundMean` from cloudground.js: fixed per world in prairie and desert, eased over 40 s in snow. So V covers ref−320 … ref+1200 m.
  - **The one figure**: `CLOUD_BASE = 180` (m over groundRef). It replaces CLOUD_LIFT + CLOUD_BASE_K. Seed bases are `groundRef + CLOUD_BASE + place offset (desert +60, prairie 0, snow −30) + seed base (±70)`.
  - The base is absolute, not terrain-following. So high snow hills stand in the cloud, and peaks above ref+1200 stand clear above the lid.
  - Valley fog lives in the 40 m layers (rule in 3).
  - A storm tower reaches the lid (≈1 km over the base). It spreads out there, and the flat lid reads as an anvil.
- **Anchoring**: toroidal in a frame that drifts with the wind aloft, the same drift as the seeds and the marks map (`engine.cloudDrift`, kept unwrapped in doubles and reduced per use).
  - Texel index = `floor((world − drift)/48) mod 128` on x and z. The sampler repeats on x and z and clamps on y.
  - `Sim.shift()` skips V, so there are no copies.
  - Columns brought in by a window move are listed in a small params buffer for 4 frames (`fresh` index ranges) and are set straight to the target.
  - Columns brought in by drift arrive one at a time at the upwind rim, where the rim rule takes them.

## 2. Relation to C and K
- V sits **beside** C, and C is not changed: rgba16 96×96×24, its rules, 0.06 ms. The coupling is one-way, C → V, one trilinear read per V cell:
  - C's cloud water (steam off boiling water, a lift's heap, a rain call) is a V source: `t = max(t, min(1.6·C.y, 1.5))`.
  - C's smoke goes into murk: `smoke = C.z/6`.
  - C's vapour deficit speeds up evaporation in V.
- Smoke and steam are drawn through V: steam as cloud water, smoke as murk. They stay coarse, about as today.
- **K** is still made by SKY2D from C, so rain, column cloud and smoke keep today's meaning. One line changes: K.y's shade sums only C's smoke. The cloud shadow now lives in the shadow map (Q8), and `cloudSky` already multiplies K.y by `cloudShadow`, so no reader changes shape.
- K.x rain still comes from C plus the storms (`rainCalled`). V's rain shafts are switched on exactly where `rainCalled > 0`, so the visible rain and the ground rain agree.

## 3. The update
- **Stage** `cloud body`: ALWAYS `[4, 0]`, SLABS 4, workgroup 4×4×4, dispatch [32, 8, 8].
  - **131,072 cells a frame**. The whole volume refreshes every 4 frames (0.13 s), each update advancing 4 steps (dt = 0.133 s × TS).
  - Governor option: SLABS 8 (0.27 s).
- **Inputs**: tVold, tC, tH, tWind, tGrav, tM, tEdit and sLin (7 textures), plus U and a 16-float params buffer (Y0, CLOUD_BASE, drift mod 6144, drift velocity, fresh ranges, σ). U's shape does not change.
- **Reads per cell: 11.**
  - 5 from V_old: advect, sun, and loads of layers k+1, k+2, k+3.
  - One each from C, H, Wind, Grav, M and Edit.

```wgsl
let k = cell.z; let y = Y0 + hOf(f32(k) + 0.5);
let a = frameXZ(cell.xy);                    // drifting-frame m, nearest the window
let p = a + P.drift - U.world.xy;            // window m
let hag = y - max(textureLoad(tH, mapCell(p), 0).r, U.b.x);
if (hag < -40.0) { store(cell, vec4(0, 0, 1, 1)); return; }   // under ground
let tm = timeAt(p); TS = tm.x; let dt = stepDt(); let adt = abs(dt);
// 1 velocity (as CLOUDS: ground wind→1.6×aloft, powerWind, whirlAt, lift/heat/whirl/clash up,
//   heavy gravity down, upslope) + black hole spiral + storm outflow at lid + flyer push
var v = airVel(p, y, hag) * select(1.0, -1.0, tm.y > 0.5);   // rewind runs it back
let rel = v - vec3(P.driftVel.x, 0, P.driftVel.y);         // drifting frame: bulk wind = no resampling
// 2 advect: one trilinear read
var f = sampleV(a - rel.xz * dt, y - rel.y * dt).r * 2.0;
// 3 target
let m = textureSampleLevel(tM, sRep, a / 21504.0, 0.0);
var t = seedProfile(m, y);                   // s · smoothstep(b-10,b+15,y) · (1-smoothstep(top-40,top,y))
t = max(t, valleyFog(hag, y));               // P.fogK · (y < ref-60) · (hag < 50)
let ed = editAt(p);                          // marks map: x burnt, y gathered
t = t * (1.0 - ed.x) + ed.y * (1.0 - t) * liftBand(y);
let c = sampleC(p, y); t = max(t, min(1.6 * c.y, 1.5));
t = stormTower(t, p, y);                     // U.storms: 1.4·grown from base-60-100·grown to lid
t = max(t, mistRise(p, hag));                // U.fogs: from the ground up to the base
// 4 Dobashi relax: grows inside a seed, evaporates outside it
let heal = 1.0 + 6.0 * tm.y;                 // rewind heals
let rate = select(1.0 - exp(-adt * heal / (25.0 + 40.0 * U.sky.y)), 1.0 - exp(-adt * heal / 20.0), t > f);
f += (t - f) * rate;
f = mix(f, t, max(rimW(cell.xy), freshW(cell.xy)));   // rim: last 8 cells ramp to 1
// 5 direct sinks (bite within one update): heat/fire, crush, black-hole core, ice, flyer tunnel, sword line
f *= exp(-adt * sinkRate(p, y, hag));
f -= max(f - 1.0, 0.0) * min(adt * 0.15, 1.0);        // rain-out kernel
// 6 light and rain from the old copy (top layers: loads past 31 read as zero)
let u1 = ld(k + 1); let u2 = ld(k + 2); let u3 = ld(k + 3);
let odK = min(8.0 * u3.a + 2.0 * σL * (u1.r * dz1 + u2.r * dz2 + u3.r * dz3) + 0.5 * f * σL * dz0, 8.0);
let s = sampleV(a + SUN.xz * 72.0, y + SUN.y * 72.0);
let odS = min(8.0 * s.b + 0.5 * (f + 2.0 * s.r) * σL * 72.0, 8.0);
let rain = select(0.0, max(2.0 * max(u1.r, u2.r) - 1.0, 0.93 * u1.g), rainCalled(p) > 0.0);
store(cell, vec4(dither(f * 0.5, cell, U.b.w), max(c.z / 6.0, rain), odS / 8.0, odK / 8.0));
```

- **Smearing**: semi-Lagrangian smearing is about |v_rel|·48/2 m²/s. In the drifting frame v_rel is only gusts and powers (about 2 m/s), so it is ≈48 m²/s, against 240 m²/s for 10 m/s in a fixed frame. The relaxation (τ 20–65 s) and the march's heap remap pull shapes back. Thin layers smear vertically only under real vertical motion.
- **8-bit precision**: stochastic rounding (`floor(x·255 + hash(cell, frame))`). Without it, relaxation steps under 1/255 would stall.
- **Stability**: semi-Lagrangian is unconditionally stable. Every rate is ≤ 1 per update. f is clamped to 0..2 and OD to 0..8. Rates use |dt|, so the time power can never make them anti-relax.

## 4. Seeds
- **Source**: `src/gpu/cloudseeds.js`, kept: 32×32 seeds in 672 m cells, 8 floats each, the 7–15 min lives, the region noise, 128 re-worked a step, all of it deterministic from the weather clock and the hashes.
- **Changes**:
  - Its own storms take the storm package's `skyFx.storms` (3×8, world m).
  - Its burn/gather marks are dropped: the marks map does that job at 64 m.
  - Its drift = `engine.cloudDrift` reduced mod 21504.
- **To the GPU**:
  - A storage buffer of 1024×8 f32 (32 KB). The dirty range is uploaded each step (4 KB).
  - Stage `sky map` (period 4, a quarter of M a frame, 4096 texels) splats it into **M**: rgba8 128², over 21504 m in the drifting frame (168 m texels, repeating).
  - Per texel: a loop over 9 seeds (buffer loads) plus 1 marks read.
  - M holds: r = strength/2; g = base offset +128 m (1 m steps); b = top over base /1200 (the dome is baked in: heap `h·sqrt(1−(d/r)²)`, deck flat with a soft edge); a = flatness.
- **Cloud type** comes from the seed: decks are wide, flat-topped and cover nearly everything. Heaps are domes that stay apart. Towers are tall (420–800 m). Valley fog is `P.fogK` per place (snow > 0 in damp weather) plus the 40 m layers.
- **One source for everything**: V, the far sky and any puffs all read M or the same buffer.

## 5. Light
- **Sun**: optical depth is propagated from the old copy: one trilinear read 72 m toward the sun, giving its OD and its water, then a trapezoid sum. The sun is fixed per place, so the tilt only changes where that read lands.
  - Converges at one 72 m step per full update. A 600 m path takes 8 updates, about 1.1 s. So a burnt hole lights up within about a second.
- **From above**: a 3-layer prefix sum per update (loads of k+1..k+3). 12 layers converge in 4 updates (0.5 s); all 32 in 1.4 s.
- **σL** = 0.02/m × f, the mean water before the heap remap.
- **Shading in the march**:

```wgsl
let Ts = exp(-odS); let ms = 0.30 * exp(-0.25 * odS) + 0.15 * exp(-0.05 * odS);
var L = sunL * (Ts * sunPhase(cosT, 1.0) + ms * sunPhase(cosT, 0.4)) * mix(1.0, 0.35 + 0.65 * powder, powderK);
L += mix(ambLow, ambTop, exp(-0.35 * odK)) * mix(1.0, 0.55, saturate(f - 1.0));   // dark flat base, storm darker
L += boltColumns(p);                                                          // today's F.bolts formula
```

- **What it gives**:
  - Flat bases: the base is where condensation starts, held level by the 25 m layers. They are dark because both ODs are high there.
  - Lit tops: odS ≈ 0 at the top.
  - Silver rims: the forward lobe on thin, low-ρ edges.
  - No grain, because there are no light steps.

## 6. The march
- **Target and output**: quarter size, the same 2-layer output (light, T; d0, dm, dyn). The SUB_ORDER, blue-noise jitter and CLOUD_RESOLVE are untouched.
- **Bind group**: tV (current copy, per schedule/phase as today), tM, tDetail (32³), tBlue, sRepXZ, sRep. 4 textures.
- **Segments**, front to back:
  - **A, the cloud band**: the ray inside V clipped to [bandLo, bandHi]. The CPU sets the band each frame from the seeds and storms: min base − 80 m to max top. Exponential steps from the band entry, `k = clamp(0.7·ln(len/40), 0.05, 6)`. **18 steps** at the floor.
  - **B, murk**: the part of the ray inside V below the band, clipped to 1500 m. **4 steps, V read only.**
  - **C, far sky**: Q7. **6 steps.**
- **The count is fixed per ray** and does not depend on where the eye is, so it costs no more under the base, in cloud or above it. Early exit at T < 0.01 only ever lowers the cost.
- **Density in A** (one V read and one noise read):

```wgsl
let v = textureSampleLevel(tV, sRepXZ, vec3((p.xz + F.world.xy - R.vDrift) / 6144.0, kOf(p.y) / 32.0), 0.0);
let f = v.r * 2.0;
let n = dot(textureSampleLevel(tDetail, sRep, wp / 480.0, log2(max(foot / 15.0, 1.0))), vec4(.5, .25, .15, .1));
var e = (1.0 - smoothstep(0.3, 2.5, 8.0 * v.a)) * 0.55;      // erosion: none in the body or at the base
e = max(e, 0.25 * (1.0 - smoothstep(100.0, 400.0, t)));      // near the eye: puffs to fly through
let rho = smoothstep(0.08, 0.38, f - e * n);                 // inset remap: fraction → heaps
let sig = 0.02 * rho * max(f, 1.0) * (0.15 + 0.85 * smoothstep(8.0, 80.0, t)) + 0.004 * v.g;
```

- **Depth into the body** is the from-above OD (v.a), made in the compute pass, so no extra channel is needed. Where f ≥ 1, ρ = 1: the inside is solid. Detail shows only at the rim and on tops.
- **From inside**: extinction is capped, so you can see about 150–250 m. The light still varies with height and toward the sun, and near-eye puffs and gaps go past. You get a lit, soft murk, not a screen.
- **Rain shafts**: the murk channel. Under a storm it holds rain propagated down from the heavy cloud above.
- **Reads per pixel** (today ≈ 150 at 15 steps):
  - Sky rays: A 36 + B 4 = **40**.
  - Horizon rays: 36 + 4 + 12 = **52**.
  - Rays from above: ≤ 52.
- **Grazing rays**: the band clip keeps steps where the cloud is. Level rays from the ground mostly reach far segment C.

## 7. The far sky
- **Segment C**: from where the ray leaves V to `maxd` (1.9 × the haze distance, up to 46 km), intersected with the far band.
- 6 steps, each one M read plus one coarse noise read. The column is analytic:
  - `rho = s · base ramp · dome top ramp`
  - `odS = 0.02 · s · (top − y) / max(sun.y, 0.2)`
  - `odK = 0.02 · s · (top − y)`
  - Shaded with the same function as A.
- **No seam**: V's last 8 cells are relaxed hard toward M's profile (the rim rule), so at 2.7–3.07 km V equals the analytic column it hands over to. A cloud that drifts in is that same column, and from there the rules take it over.
- **Cost**: 12 reads per horizon pixel, plus the sky map stage (≈0.01 ms).
- **Puffs**: I leave the puffs salvage out. It is a new instanced pipeline, never compiled, with an extra blend path. That is a compiler and render-pass risk for a strip under 8° of elevation.

## 8. Shadow and the light under the clouds
- **The shadow pass stays** (history layer 2, 256² texels of 90 m, `cloudShadow` unchanged), but each texel becomes **one read**:
  - Inside V: `T = exp(−8·V.b)` at (xz, hp). hp is the same projection height common.js uses: `F.sky[3].x − CLOUD_DIP − …`, with F.sky[3].x set to the seed base.
  - Beyond V: the analytic column OD from M.
- The whole map is redrawn every frame (65k reads, ≈0.03 ms). The band and shift logic go.
- **Light under the clouds**: K.y keeps smoke shade. The ambient term under a base comes from odK.

## 9. Powers
Most powers act through the existing U helpers in the update: velocity, target, sink. The lasting marks stay in the **marks map**, kept as the source and sink: it is merged, tuned per power, and the stage reads it in every cell for 1 read.

| Power | Rule |
|---|---|
| Wind / gale / whirl | Advection tears and turns the cloud. A whirl's core lifts it. Gale and great whirl marks thin and gather. |
| Heat / fire | Sink 0.8 s⁻¹ × heat in its column, rising air. Heat-burn mark: the hole heals in about 5 min. Smoke goes to murk through C. |
| Water / wide rain | Gather mark. C's vapour feeds V. |
| Gravity lighter / lift | Updraft of 7 m/s: the cloud stacks into towers. Gather mark. |
| Gravity heavier / slam | Downdraft: the cloud sinks to fog at the ground. Burn mark. |
| Gravity gather | Horizontal velocity toward the centre. |
| Gravity crush | Downdraft plus sink. |
| Ice / wide freeze | Sink 0.5 s⁻¹ plus rain shafts (snow) under it. Burn mark. |
| Storm | U.storms: a tower to the lid at heavy 1.4, a lowered base, outflow at the lid (anvil), shafts. Its seeds are gathered and stacked on the CPU (lasting, and seen in the far sky). |
| Mist | `U.fogs` source from the ground up, plus an updraft of 0.5 m/s. fogBanks stays for the 15 m banks. |
| Time | TS scales dt (slow, fast, stop). Rewind reverses velocity and heals ×7; the marks map has its own rewind heal. |
| Black hole | Inward spiral velocity, sink in its core, burn mark. |
| Bolt | Light only (`F.bolts` column in the march). |
| Flying player | 8 m/s radial push within 60 m, sink 0.5 within 20 m; heals by relaxation. |
| Sword | Segment sink: `falloff(distToSegment, 30 m)`. |

- **Bite**: direct sinks show within one update (≤ 4 frames). Moving cloud shows within about a second. Light catches up in about 1 s.
- **Whole-map powers**: radius 1e5 through `areaOf`.
- **Reset**:
  - `fresh = all` for 4 frames, so every cell is set to its target.
  - seeds.reset(); today's resetSky clears the marks map.
  - The storm package clears the storm list.
  - The light converges in about 1 s.

## 10. Cost on the phone
- **Estimates** at the floor, at full clock. "Today" is build 426's measured figure.

| Piece | Today (ms) | New (est. ms) |
|---|---|---|
| Sim `cloud body`: 131k cells × 11 reads (air box today: 55k × ~10 at 0.06) | — | 0.12–0.20 |
| Sim `sky map` | — | ~0.01 |
| March: 18 steps, 40–52 reads, far less ALU (no cloudMove, weather or stormAt; no light loop) | 2.34 | ≈ 0.9–1.1 |
| Shadow | inside the history pass | ≈ 0.03 |
| History | 0.24 | 0.24 (unchanged) |
| Air box + rain | 0.08 | 0.08 |
| **Total** | **≈ 2.66** | **≈ 1.4–1.65** |

- **Passes**: no render pass added. Two compute dispatches are added to the sim set; the old shadow band logic is removed.
- **Memory**: +4 MB (V ×2), +64 KB (M), +32 KB (seed buffer). −1.5 MB once the weather and shape noise go.
- **Governor knobs**:
  - Steps in A: 24 / 18 / 14 / 10.
  - SLABS: 4 → 8.
  - Far steps: 6 / 4 / 3.
  - Murk steps: 4 / 2.
- **Compiler risks**:
  - Storage writes to a 3D `rgba8unorm` texture are new in this codebase. Fallback: rgba16float, which doubles V to 8 MB and doubles the march's bytes.
  - The power loops in `cloud body` follow CLOUDS' existing pattern (8 brushes, 4 whirls, 3 storms).
  - The march loop has 2 reads and no nested loop.
  - No atomics, no barriers, no workgroup memory.
- **Measure first**, in order:
  1. The stand-in march against today's 'pass: clouds': 3 places × ground / 300 m / 600 m. The SwiftShader ratio, then phone Costs "hovering 300 m".
  2. The `cloud body` timestamp against 'sim: clouds'.
  3. The rgba8 storage write against rgba16.

## 11. Build order
1. **Stand-in volume with baked light** (load-time compute): splat M from the seeds, fill V with the target, run 12 light iterations. Then the new march (A + B + C) into the existing history, with the old march behind `?clouds=old` for A/B. Pictures and counted reads.
2. **`cloud body` stage**: drifting toroidal frame, fresh and rim, relaxation, C coupling, light recurrences, rain and murk. One-read shadow, K.y from smoke only, Reset.
3. **Powers**: each with a picture; marks map read in V; storm list.
4. **Far-sky tuning**: seam check across 384 m moves, governor knobs.
5. **Remove the old**: weather-noise march, weather and shape textures, high layers, cloudMove and skyFx push/whirl/lag, F.sky slots no longer read, their tests. Fix the marks-map test gaps.

## Weak points
- **48 m cells and 100 m top layers**: shapes rest on the heap remap and one noise. Tower tops may look blobby. A Sword cut is about 50 m wide at best.
- **No vapour thermodynamics in V**: cloud forms by relaxing toward seeds, plus C's real physics at 64/80 m, plus motion. Latent-heat feedback is only an updraft term.
- **Light lags about 1 s**, and repeated trilinear resampling softens shadow edges.
- **A thick deck seen from inside** stays fairly even (light gradient plus near puffs only).
- **Murk mixes smoke and rain** in one colour. Natural heavy cells rain on the ground only where C or the storms do.
- **Fresh-range bookkeeping** across quarters is easy to get wrong. If it is, wrapped cloud shows briefly about 3 km out.
- **Far columns are 168 m and smooth**, and powers show there only through marks.
- **Peaks above ref+1200** can never have cloud on them, and peaks inside the cloud get the shadow taken at floor height (a little too dark).
- **The rgba8 3D storage write** on the Adreno driver has not been measured.

Files read: /home/user/biomesss/notes/clouds-new/FACTS.md, /home/user/biomesss/src/gpu/wgsl/clouds.js, /home/user/biomesss/src/gpu/wgsl/sim.js, /home/user/biomesss/src/gpu/engine.js, /home/user/biomesss/src/gpu/sim.js, /home/user/biomesss/src/gpu/cloudseeds.js, /home/user/biomesss/src/gpu/wgsl/common.js, /home/user/biomesss/tools/workflows/cloud-shortlist-3.md, /home/user/biomesss/notes/regression-439.md, /home/user/biomesss/tools/workflows/r5-prompts/clouds-new.txt, /home/user/biomesss/tools/workflows/r5-prompts/clouds-volume.txt