# Biomesss — Colab Pro AAA Pipeline Handoff Guide

This document hands off the active **Google Colab Pro (200 compute units)** AAA visual & physics upgrade pipeline for **`zubersss/biomesss`** so **Claude Code** (logged into the user's separate Claude Ultra/Max account on this Windows laptop) can seamlessly continue without losing any context, safety rules, or work already done.

---

## 1. Local Environment & Exact Paths (Windows)

- **Main repository:** `C:\Users\zuber\.gemini\antigravity\scratch\biomesss`
  - Active development branch: **`colab-worlds`**
- **GitHub Pages deploy worktree:** `C:\Users\zuber\.gemini\antigravity\scratch\biomesss-ghpages`
  - Branch: **`gh-pages`**
- **Node.js (v22 portable — `node` is NOT on system PATH!):**
  ```powershell
  $NODE = "C:\Users\zuber\.gemini\antigravity\brain\70b89e1d-4a10-46c1-954d-74bf3b3fb807\scratch\node_dir\node-v22.14.0-win-x64\node.exe"
  ```
  *(Or prepend `C:\Users\zuber\.gemini\antigravity\brain\70b89e1d-4a10-46c1-954d-74bf3b3fb807\scratch\node_dir\node-v22.14.0-win-x64` to `$env:PATH` in your shell.)*
- **Git:** `C:\Program Files\Git\cmd\git.exe` (already on PATH).
- **Shell:** Windows PowerShell 5.1 (use `;` instead of `&&` if running PowerShell 5.1 commands).

---

## 2. Non-Negotiable Rules & Constraints

1. **NEVER touch the main live site (`https://zubersss.github.io/biomesss/`).**
   - Deploy **ONLY** into the `colab-clouds/` subfolder of `biomesss-ghpages` (`C:\Users\zuber\.gemini\antigravity\scratch\biomesss-ghpages\colab-clouds\`).
   - Live preview URL for phone testing: **`https://zubersss.github.io/biomesss/colab-clouds/`**
   - NEVER push to `main` or `ccr-d59877e4-vnyh0i`. Work ONLY on `colab-worlds` (source) and `gh-pages` (`colab-clouds/` subfolder only).
2. **Target Device & Locked 30 FPS Rule:**
   - Primary test device: **Samsung Galaxy S23 Ultra** (`qualcomm adreno-7xx`, WebGPU Chrome Android, max 24 sampled textures per shader).
   - **Consistent 30 fps across all 4 biomes (Prairie, Desert, Snow, Jungle) with headroom for powers is NON-NEGOTIABLE.**
   - Do **NOT** open the heavy WebGPU 3D game in a local browser on this laptop — it is a weak laptop; the user tests on their S23 Ultra and sends back `BIOMES COSTS` reports.
   - Adreno 7xx GPU tips learned during this project:
     - Keep `discard` out of opaque geometry passes (split opaque `pSolid` before terrain and `pCutout` after terrain to preserve hardware LRZ / Early-Z).
     - Keep cloud raymarching at the existing step count (`VOL_STEPS = [15, 12, 10, 8]`, `FAR_STEPS = [6, 5, 4, 3]`) and keep 3D texture fetches cache-hot (`<= 128 KB–1 MB` mip levels).
     - Never double-fetch fallback packs when a newer pack is deployed.
3. **Aggressive Colab Pro Usage:**
   - The user has **200 Google Colab Pro compute units** (L4 / A100 GPUs) and explicitly wants **maximum AAA / RDR2 / UE5 visual realism** — do NOT be conservative with offline Colab compute! Bake the heaviest physics, fluid sims, raytracing, and neural/photoreal textures offline in Colab so the phone gets cinema-grade visuals at tiny runtime GPU cost.
4. **Always Pin Colab Links to the Exact Commit SHA:**
   - Always push the `.ipynb` to `origin/colab-worlds` first, then give the user the exact SHA-pinned URL:
     `https://colab.research.google.com/github/zubersss/biomesss/blob/<FULL_40_CHAR_SHA>/tools/colab/<notebook>.ipynb`
   - Never use branch names in Colab URLs (GitHub raw CDN caches branch refs).
5. **Always Visually Audit Every Colab Output BEFORE Integrating/Deploying:**
   - Every Colab notebook MUST render a high-res visual contact sheet (`preview_*.png`) showing all baked layers/frames/angles.
   - **Inspect the preview PNG with your image-reading tool** before copying `.bin` / `.bin.gz` into `site/assets/`. Catch flat textures, clipping, stretched columns, or dark artifacts before deploying!
   - Validate every `.bin` / `.bin.gz` header & magic bytes in Node before building.

---

## 3. Colab ↔ Claude Code File Handoff Loop

When running a new Colab bake with the user:

1. **You** write/update `tools/colab/<notebook>.ipynb` (and any shader/loader code if needed), commit & push to `colab-worlds`, and give the user:
   - The SHA-pinned Colab link.
   - Clear 3-step instructions (select A100 or L4 GPU → Runtime → Run all → wait for finish).
2. **Every Colab notebook** should save outputs to Google Drive (`MyDrive/biomesss_<name>/`) **AND** always call `google.colab.files.download(...)` at the end for both:
   - The packed asset (`*.bin` or `*.bin.gz`)
   - The visual audit image (`preview_*.png`)
   *(Wait ~20–25 s before `runtime.unassign()` so both browser downloads finish cleanly into `C:\Users\zuber\Downloads\` automatically — zero manual clicking!)*
3. **The user** downloads those two files to `C:\Users\zuber\Downloads\` (or syncs Google Drive for Desktop to `G:\My Drive\biomesss_<name>\`) and tells you *"it's downloaded"*.
4. **You**:
   - Locate the files in `C:\Users\zuber\Downloads\` (or `G:\My Drive\`).
   - Open and visually inspect `preview_*.png`.
   - Validate the `.bin` / `.bin.gz` binary header & sizes with Node.
   - Copy the validated pack into `site/assets/aaa/` or `site/assets/clouds/` (removing any superseded older pack version so mobile never double-fetches or bloats `dist/`).
   - Wire/polish any shaders & HUD version tag (`src/main.js`).
   - Run the full verification & test suite, commit on `colab-worlds`, rebuild `dist/` cleanly with the committed SHA, mirror `dist/` to `biomesss-ghpages\colab-clouds\`, commit & push both branches!

---

## 4. What Is Already Completed & Deployed (Build 1115, SHA `107a85b`)

All of these packs are already baked, visually audited, wired into `src/gpu/aaapacks.js` / `src/gpu/cloudnoise.js`, and live on `colab-clouds/`:

| Asset File | Size | Magic / Spec | Wired In | Status |
|---|---|---|---|---|
| `site/assets/aaa/worldpack_{prairie,desert,snow,jungle}.bin.gz` | 3.9–5.6 MB ea | 4-biome baked lighting / AO / 4-layer 3D terrain CFD wind | `aaapacks.js`, `painted.js`, `cloudbody.js` | Deployed |
| `site/assets/aaa/pbrpack_v4.bin` | 9.59 MB | Ground materials v4 (`BMPB v3` layout, nine 1024² layers): real CC0 scans (Poly Haven, ambientCG), **not a Colab bake**: built by `tools/aaa/ground_build.py` from `tools/aaa/ground_v4.json` | `aaapacks.js` (`groundLayersFor`), `painted.js` (unchanged) | In the source on `claude/compassionate-cray-xcyabb`, live on `colab-clouds/`; see section 5 |
| `site/assets/aaa/pbrpack_v3.bin` | 6.30 MB | The ground pictures before v4 | loaded only with `?ground=3` | **Kept for the owner's comparison on the phone** (an exception to section 3's "remove the superseded pack": the phone asks for one of the two, never both). Delete it, and the `?ground=3` branch of `groundPackUrl()`, once the owner has accepted v4: 6.3 MB less in `dist/` |
| `site/assets/aaa/worldart_v1.bin` | 7.36 MB | 12-layer architecture/world PBR (`BMAR v1`) | `aaapacks.js`, `folk.js` | Deployed |
| `site/assets/aaa/forest_bark_v1.bin` | 2.82 MB | 6×1024² Megascans bark (`BMBK v1`) | `aaapacks.js`, `plants.js` | Deployed |
| `site/assets/aaa/forest_foliage_v3.bin` | 5.15 MB | 12×1024² UE5 SpeedTree branch/frond/fern/vine cards (`BMFG v3`) | `aaapacks.js`, `plants.js` | Deployed |
| `site/assets/aaa/tree_impostors_v1.bin` | 4.92 MB | 12×1024² 8×8 hemispherical octahedral impostors (`BMIM v1`) | `aaapacks.js`, `plants.js` | Deployed |
| `site/assets/aaa/waterpack_v2.bin.gz` | 13.43 MB | Water v2 (`BMWT v2`, flags 7): 32×256² waves on a 24 m tile (slopes, height, foam), 32×256² colour caustics, 256² optics table per biome (L4, 2026-12-14 05:46, seed 42, `tools/colab/bake_water_v2.ipynb`) | `aaapacks.js` (`parseWaterPackV2`, `waterPackFetch`), `painted.js` (`wp2Wave`, `wp2Caust`, `wp2Through`) | Build 1158, on `colab-clouds/`; see `NOTES.md` ("Water v2 pack, part 2") |
| `site/assets/aaa/waterpack_v1.bin.gz` | 1.76 MB | 32-frame 512² JONSWAP FFT waves + foam + 536.9M-photon caustics (`BMWT v1`) | `aaapacks.js`, `painted.js` | **Fallback only**: fetched only if v2 is missing or with `?waterpack=1` (never both). Delete once the owner has accepted v2 |
| `site/assets/aaa/fluidfx_v1.bin` | 607 KB | 4×1024² 8×8 64-frame 3D Navier-Stokes fire/smoke/dust/splash (`BMFX v1`) | `aaapacks.js`, `particles.js`, `engine.js` | Deployed (post-video fix in `107a85b`: crisp sand grains + streaking water droplets + soft feathered smoke/steam + roaring 3D NS fire) |
| `site/assets/clouds/cloudpack_v4.bin.gz` | 11.49 MB | Cloud pack v4.2 (`BMCL v4`, flags 31): 16 sculpted 64³ hero clouds (`256×64×256` atlas), `128³` shape, `64³` detail, 120M-photon LUTs (baked on a T4, 2026-12-13, seed 42) | `cloudnoise.js`, `cloudbody.js`, `clouds.js` | In the source on `claude/compassionate-cray-xcyabb` (v3 removed); see section 5 |

---

## 5. Immediate Next Task (In Progress!)

> **Status, 2026-12-13 (a cloud session, branch `claude/compassionate-cray-xcyabb`; `colab-worlds` itself is untouched):**
> - **A is done.** `cloudpack_v4.bin.gz` (v4.2, the bake of 2026-12-13 04:31 on Drive `biomesss_cloud_v4/`) was
>   fetched through the Google Drive connector, its preview looked at, its header checked in Node, and it replaced
>   v3 in `site/assets/clouds/` (the loader's list no longer names v3). The pack is over the connector's 10 MB limit,
>   so it was rebuilt from `ckpts_v42/` (16 `hero_NN.npy`, `stage2_vols.npz`, `stage3_luts.npz`) with the notebook's
>   own packing code: the same 12,046,331 bytes as the file on Drive.
> - **B is done, and differently from the diagnosis below:** two of the four causes were real (the march's step
>   layout from above, and the history's depth), `span` was not a cause. The full account, with before/after numbers
>   and the knobs, is in `NOTES.md` ("Clouds seen from above hide what stands under them").
> - **New:** `tools/colab/bake_water_v2.ipynb`, cells 1-3 (waves + foam, the BMWT v2 header and pack writer); cells
>   4-6 are placeholders. See `NOTES.md` ("Water v2 pack"). The header is 64 bytes with ELEVEN u32 after the magic.
> - **The Jungle's speed, round 1 (build 1131, same branch):** the first savings that leave the picture the same to the
>   pixel (far groves culled in 768 m squares, tree shadows and far-tree cards as 4-corner strips, the clouds read
>   once a corner), two rig tools (`tools/tests/frame-census.js`, `tools/tests/stills-exact.js`), and the phone's Costs
>   run now weighs the Jungle under its roof with the forest's layers apart (`?bench=costs&place=jungle`, 6.2 min).
>   Counts, proofs and what is left to do are in `NOTES.md` ("The Jungle's frame").
> - **The Jungle's speed, round 2 (build 1132, same branch):** work the shaders threw away is no longer done (the
>   grass's colour under fallen leaves, sheen where there is no sand, cloud reads for shadows that are nought, the
>   light on a leaf card's corner), and far-grove squares past where a card is under a pixel are not sent. All four
>   places pixel for pixel as build 1131. The land shader's gates have a phone switch, `?litter=0` (without them).
>   Build 1133 adds `?edge=1` (crowns at the picture's rim that a chunk test loses; off by default, it costs 6 %
>   more tree triangles: `NOTES.md`) and `tools/tests/edge-crowns.js`; the default picture is build 1132's.
>   The Costs report now ends each leg with a line *stage by stage* (each simulation stage a run, clouds, glow).
>   **Waiting for the owner's Jungle `BIOMES COSTS` report** (`?bench=costs&place=jungle`): the levels the phone
>   holds, the sand stage's cost a run and the `shader forms:` line choose what is built next; the order is in
>   `NOTES.md` ("The Jungle's speed, round 2").
> - **Ground materials v4 (build 1134, same branch):** the eight AI ground pictures are replaced by nine real scans
>   (`pbrpack_v4.bin`; section 6 item 1, its first half). No shader line changed and the GPU holds what it held; the
>   Prairie, which was drawn with the Jungle's leaf litter and cobbles, gets its own ground and the grey rock through
>   the loader alone. `?ground=3` shows the old pictures. The Costs report now names the ground file it loaded.
>   What was measured, what the reviewers found and what is left (the lighting and colour half; the sandstone's
>   beds) is in `NOTES.md` ("The ground's materials"). New unit test: `tools/tests/ground-pack.test.mjs`.
> - **Jungle speed round 3 (build 1135, same branch), after the owner's Costs report on build 1133**
>   (`tools/workflows/phone-1133-jungle.txt`; 46.6 ms on the ground): the fields at each plant's foot read once a
>   plant in a compute pass, not at every corner (`?facts=0`); solid plants nearest first (`?nearfirst=0`); far trees'
>   cards work out their colours at two corners of four (`?farflat=0`); leaf cards drawn twice, first only their
>   depth, so the full leaf shader runs on 0.2 million pixels in place of 2.07 million (`?cover=0`). Same picture:
>   0 pixels differ in snow, desert and the Jungle from 300 m; 25 pixels by 1 to 7 of 255 in the Jungle's forest,
>   3 by 1 in the prairie. New tool `tools/tests/frag-census.js` counts the pixels each part's shader runs on.
>   **Waiting for the owner's Jungle Costs report on build 1135**; the shadows (4.9 ms, per quad sent, not per
>   pixel) are next: `NOTES.md` ("The Jungle's speed, round 3").
> - **The physics program (2026-12-14, builds 1146 on):** the owner asked for physics only from now on. Rounds 1, 1b,
>   3 and 4 are in (a real player body and 18 bug fixes; water that stays put and air that carries only heat; bodies that
>   hit things; every plant a damped spring). Rounds 5 and 6 (wind eddies, craters and the desert's sand, depth-aware
>   ripples and footprints, rising air and deep snow) are being built by four helper sessions on `claude/phys-*`
>   branches. Everything measured is in `NOTES.md` ("The physics program").
> - **Water pack v2 (build 1158):** the L4 bake is in the game and on `colab-clouds/` (`?waterpack=1` for v1,
>   `?optics=0` for the old water colours). `NOTES.md` ("Water v2 pack, part 2").
> - To take all of it into `colab-worlds`: merge `claude/compassionate-cray-xcyabb`.

### A. Cloud Fluid Physics v4.2 (`tools/colab/bake_clouds_v4.ipynb`)
- Notebook is ready and already pushed at `107a85b`:
  `https://colab.research.google.com/github/zubersss/biomesss/blob/107a85b86c4f4e31ed254b023dbab69e36b63e7c/tools/colab/bake_clouds_v4.ipynb`
- Bakes **`cloudpack_v4.bin.gz`** (`BMCL v4 flags=31`):
  - **16 × 128³→64³** wide multi-turret 3D hero cloud archetypes (`256×64×256` `tAtlas`: 4 humilis, 4 mediocris, 4 congestus, 2 stratobank, 2 supercell anvils) + 512-ray GPU hemisphere AO
  - **`256³→128³` `tShape`** + **`128³→64³` `tDetail`**
  - **400M-photon 64-bounce 3-wavelength Monte Carlo LUTs** (`tLut` 64×64×32, `tLutAmb` 64×64×16)
  - **`preview_cloud_v4.png`** (16-cloud contact sheet + 4 sky lighting scenarios: Midday, Sunset, Backlit Silver Lining, Brooding Supercell)
- **Loader check already verified:** `src/gpu/cloudnoise.js` already parses `BMCL v4` (`256×64×256`) and `src/gpu/wgsl/cloudbody.js` lines 424–460 already index all 16 archetypes (`isV4 = textureDimensions(tAtlas).z >= 200u`, `zRows = 4.0`). One tiny polish: bump supercell `v1` in `cloudbody.js` line 433 from `0.88` → `0.94` so the overshooting dome at `y=0.86+ry` isn't clipped.
- Once `cloudpack_v4.bin.gz` is downloaded, visually audited via `preview_cloud_v4.png`, and validated (`BMCL v4 flags=31`), copy it to `site/assets/clouds/cloudpack_v4.bin.gz` and remove `site/assets/clouds/cloudpack_v3.bin.gz` so mobile doesn't keep 7.7 MB of dead data.

### B. Cloud Occlusion Bug ("houses & trees below a cloud remain visible through the cloud") — Already Diagnosed!
We already tracked down the **4 exact root causes** in the engine (zero extra raymarch steps needed to fix!):

1. **`src/gpu/wgsl/clouds.js` — `CLOUD_RESOLVE` line 323 (Unclamped Temporal Depth Lag):**
   - `o.light` (`h`) is neighborhood-clamped at line 298 (`clamp(h0, lo - pad, hi + pad)`), so color/opacity snaps instantly when a near cloud moves over clear sky or a far cloud.
   - `o.depth` (`hd.xyz`) is **NOT clamped** at line 323 (`mix(hd.xyz, curD.xyz, k)` with `k ≈ 0.06`). For 15–25 frames after a near cloud covers a pixel that previously saw far cloud/cirrus (`d0 = 2000–8000 m`), `o.light` shows an opaque white near cloud while `o.depth.x / A0` still reports `d0 = 1500+ m` → `dist < d0` → houses & trees draw **right on top of the solid cloud**!
   - **Fix:** When `h0` is clamped significantly away from `[lo, hi]` (disocclusion / opacity jump `abs(h.a - h0.a)` or depth mismatch), boost the depth blend factor `kD` toward `1.0` (or clamp `hd.xy` using the min/max of the 4 bilinear `tMarch` depth samples) so `d0` snaps immediately with `o.light`!
2. **`src/gpu/wgsl/clouds.js` — `VOL_MARCH` lines 1297–1310 (Looking Down from Above Clouds at `N = 8` Steps):**
   - When flying above clouds (`ro.y > cloudTop`, looking down `rd.y < 0`), `kg = 0.7 * ln(len/30)` concentrates 5–6 of the phone's 8 steps in empty sky near the camera and leaves 1–2 giant 180–250 m jittered steps at the bottom where the 120 m cloud sits. Half the rays step straight over the cloud → `CLOUD_RESOLVE` blurs hits + misses into a ~50% translucent ghost!
   - **Fix:** When `rd.y < -0.05 && ro.y > R.vol2.z + 180.0`, use a gentler/uniform or reverse-weighted `kg` (smaller `kg`, e.g. `clamp(0.28 * log(len / 30.0), 0.05, 1.4)`) so steps stay evenly spaced down into the actual cloud layer — **ZERO extra steps, 0.0 ms GPU cost!**
3. **`src/gpu/wgsl/common.js` — `cloudsBetween` line 399 (Over-Stretched Occlusion Ramp):**
   - `let span = min(max(1.15 * (d1 - d0), 24.0), 140.0);`
   - Because `CLOUD_EXT = 0.16/m`, a real cloud reaches 95% opacity within ~19 m of `d0`, while `CLOUD_BASE = 100 m` and `FLOOR = 80 m` (trees are 15–30 m tall, houses 6–10 m). Stretching `span` to 140 m lets houses and trees 40–100 m beneath a cloud base bleed through!
   - **Fix:** Tighten `span` based on cloud opacity `A = 1.0 - c.a`: for dense clouds (`A > 0.5`), compress `span` down to `~18–48 m` (`let maxSpan = mix(90.0, 38.0, smoothstep(0.35, 0.85, 1.0 - c.a)); let span = min(max(0.85 * (d1 - d0), 16.0), maxSpan);`) and tighten `cloudCrisp` `solidCore = smoothstep(0.38, 0.70, A)`.
4. **`src/gpu/wgsl/clouds.js` — `VOL_MARCH` lines 449–450 & 814 (`eyeIn` Cap):**
   - Make `eyeIn` require actual proximity to cloud (`smoothstep(0.22, 0.68, volAt(e).r * 2.0)`) so merely skimming above a cloud doesn't thin the cloud beneath you into mist and expose houses/trees underneath.

---

## 6. Water Mega-Studio v2 (`tools/colab/bake_water_v2.ipynb` -> `waterpack_v2.bin.gz`) — Ready to Integrate After Colab Run!

Co-authored by Claude (Cells 1–3 oceanographic JONSWAP+Elfouhaily choppy Gerstner wave & curl-advected lacy foam solver) and Antigravity (Cells 4–6 1B-photon chromatic RGB caustics, 200M-photon 64-bounce 4-biome underwater radiative transfer + 4-bounce rough-water GGX Fresnel & shore surf LUT, Studio Contact Sheet + BMWT v2 packer).

- **Drive output:** `G:\My Drive\biomesss_water_v2\waterpack_v2.bin.gz` + `G:\My Drive\biomesss_water_v2\preview_water_v2.png` + `status.txt` (`ALL DONE for water v2 (ckpts_v2)`).
- **64-Byte Header (`<4sIIIIIIIIIIIfffI`, little-endian, whole file gzipped):**
  - `0: "BMWT"`, `4: ver=2`, `8: flags=7`, `12: wave_n=256`, `16: wave_frames=32`, `20: caust_n=256`, `24: caust_frames=32`, `28: optics_w=256`, `32: optics_h=256`, `36: seed`, `40..44: 0, 0`, `48: loop_sec (f32 = 8.0)`, `52: max_slope (f32)`, `56: max_height_m (f32)`, `60: 0`.
  - **Payload:** `delta_rgba(WATER_WAVE)` (`8,388,608 B`) + `delta_rgba(WATER_CAUST)` (`8,388,608 B`) + `WATER_OPTICS` raw (`262,144 B`, NOT delta-coded).
- **Hardware GPU Bindings in `src/gpu/engine.js` & `src/gpu/wgsl/painted.js` (21/24 frag, 7/24 vert — FASTER than v1's 16 SSBO loads!):**
  - `@binding(28) tWaterWave : texture_3d<f32>` (`256x256x32 rgba8unorm`, `vf`, wrap XYZ sampler):
    - `slope_xz = (tex.rg * 2.0 - 1.0) * maxSlope` | `height_m = (tex.b * 2.0 - 1.0) * maxHeightM` | `lacy_foam = tex.a`
    - Sample dual-cascade (e.g. `18–24 m` swell + `37°`-rotated `7.5 m` chop) with `w = fract(t / loopSec)`; apply subtle deep-water vertical wave displacement in `vs` (`smoothstep(0.35, 1.5, depth)`).
  - `@binding(29) tWaterCaust : texture_3d<f32>` (`256x256x32 rgba8unorm`, `f`, wrap XYZ sampler):
    - `caust_hdr_rgb = (3.0 * tex.rgb) / max(1.0 - tex.rgb, 0.08)` (`CAUST_SOFT_K = 3.0`, mean `1.0` sits near `64/255`!)
    - `swash_lace = tex.a` (multiply with Block 3 shore surf & whitecaps!)
  - `@binding(30) tWaterOptics : texture_2d<f32>` (`256x256 rgba8unorm`, `f`, linear clamp-to-edge sampler):
    - **Rows `0..127` (Biomes `0=Prairie, 1=Desert, 2=Snow, 3=Jungle`):** `u = sqrt(clamp(depth / 12.0, 0.0, 1.0))`
      - In-scatter + crest SSS: `v = (biome * 32.0 + 0.5 + 15.0 * clamp(sunDir.y, 0.0, 1.0)) / 256.0` → `inscatter = rgb * 0.35`, `crestSSS = a`
      - Transmittance + shoal: `v = (biome * 32.0 + 16.5 + 15.0 * clamp(sunDir.y, 0.0, 1.0)) / 256.0` → `T_rgb = rgb`, `shoal = a`
    - **Rows `128..191` (4-Bounce Rough-Water GGX Fresnel):** `u = clamp(nv, 0.0, 1.0)`, `v = (128.5 + 63.0 * clamp((alpha - 0.005) / 0.645, 0.0, 1.0)) / 256.0`
      - `R = F_rough`, `G = refl_y_bias`, `B = glint_boost (1.0 + 0.85 * B)`, `A = 1.0 - F_rough`
    - **Rows `192..255` (Shoreline Breaking Surf & Swash):** `u = fract(shore_phase)`, `v = (192.5 + 63.0 * clamp(depth / 1.50, 0.0, 1.0)) / 256.0`
      - `R = breaker_lip_foam`, `G = trailing_swash_lace`, `B = shoaling_crest_boost`, `A = wet_swash_sheen`
- Once `waterpack_v2.bin.gz` is validated & deployed to `site/assets/aaa/waterpack_v2.bin.gz`, remove superseded `site/assets/aaa/waterpack_v1.bin.gz`!

---

## 7. Upcoming High-Impact Colab Upgrades (After Clouds v4.2 & Water v2)

From the user's feedback across the session, the next highest-impact Colab Pro upgrades (keeping S23 Ultra at 30 fps) are:
1. **Photorealistic Ground & Terrain Mega-PBR + Realistic Lighting/Color Overhaul:**
   - User noted ground textures still don't look up to par and the lighting/colors feel a bit bright and cartoony.
   - **The ground textures are done without Colab** (build 1134, `pbrpack_v4.bin`: real scans, see section 5 and
     `NOTES.md`). What is left of this item is the lighting and colour half below, and it needs the owner's eye.
   - Bake a heavy Colab Pro terrain mega-pack (photorealistic grass/soil/mud/sand/rock/snow macro+micro albedo, normal, roughness, height/AO + biome-matched grounded atmospheric LUT / filimic ACES/AgX tone-curve tuning in `src/gpu/wgsl/post.js` & `painted.js`).
2. **Grass Coverage & Visibility Overhaul:**
   - User noted grass only loads in a small area near them and vanishes when looking around (check `src/gpu/flowers.js` / `F.flora[7]` square + frustum/distance fade + seamless blending into the painted terrain grass texture so there's never a visible pop-in square).
3. **Any further visual polish** requested after testing on their Samsung Galaxy S23 Ultra!

---

## 8. Exact Build, Test & Deploy Commands (PowerShell)

Always run all tests and build cleanly **before** deploying:

```powershell
$NODE = "C:\Users\zuber\.gemini\antigravity\brain\70b89e1d-4a10-46c1-954d-74bf3b3fb807\scratch\node_dir\node-v22.14.0-win-x64\node.exe"
$REPO = "C:\Users\zuber\.gemini\antigravity\scratch\biomesss"
$PAGES = "C:\Users\zuber\.gemini\antigravity\scratch\biomesss-ghpages"

# 1. Run core unit tests
& $NODE --test `
  "$REPO\tools\tests\shader-forms.test.mjs" `
  "$REPO\tools\tests\cloud-box.test.mjs" `
  "$REPO\tools\tests\cloud-bodies.test.mjs" `
  "$REPO\tools\tests\cloud-rain.test.mjs" `
  "$REPO\tools\tests\storm.test.mjs" `
  "$REPO\tools\tests\governor.test.mjs" `
  "$REPO\tools\tests\sword.test.mjs" `
  "$REPO\tools\tests\robe.test.mjs" `
  "$REPO\tools\tests\lod.test.mjs" `
  "$REPO\tools\tests\ground-pack.test.mjs"

# 2. Check vertex shader count (should report 0 unexpected changes)
& $NODE "$REPO\tools\tests\vs-count.mjs"

# 3. Commit source changes on colab-worlds FIRST (so build.mjs stamps clean SHA without '+')
git -C $REPO status
git -C $REPO add -A
git -C $REPO commit -m "Describe change"

# 4. Build dist/ cleanly from committed HEAD
& $NODE "$REPO\tools\build.mjs"

# 5. Mirror dist/ ONLY into biomesss-ghpages\colab-clouds\ (NEVER root!)
robocopy "$REPO\dist" "$PAGES\colab-clouds" /MIR /NFL /NDL /NJH /NJS

# 6. Verify ONLY colab-clouds/ changed on gh-pages, then commit & push both branches
git -C $PAGES status -s
git -C $PAGES add colab-clouds
git -C $PAGES commit -m "Deploy colab-clouds build XXXX"
git -C $REPO push origin colab-worlds
git -C $PAGES push origin gh-pages
```

*(Note: `robocopy` exits with codes `0–7` on success; only `>= 8` is an error.)*
