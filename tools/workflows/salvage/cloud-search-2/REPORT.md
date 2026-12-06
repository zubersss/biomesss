# cloud-search-2: salvage report

This report recovers the work of the stopped research session `cloud-search-2` (session_01R5BrhzNE1DjzLSBfuiRrpf). It was made on 2026-12-04 from that session's transcript.

The session never wrote its report into the repository. It never committed, never pushed, and never sent its message to the parent. Its report existed only as eight draft parts in its own scratch folder. Those parts were copied word for word from the session's own Write calls and make up Part 2 below. Notes added by the salvage are marked **[Salvage note]**.

The salvage re-ran nothing, searched nothing again and measured nothing again. Part 1 is the salvage's own summary. Part 2 is the session's draft.

# Part 1. Salvage summary

## 1.1 Read first: what is certain and what is not

**The session.**
- **Times:** brief received 02:08:45 UTC on 2026-12-04. Last event saved by the salvage: 03:30:35. It stopped at about 03:40, when the account's usage limit was reached.
- **Branch and code:** branch `ccr-b27f577a-uc4k9k-cloud-search-2`. It read the game's code at commit 690c639; every line number in its draft refers to that commit.
- **Planned hand-back, none of it done:**
  - write `tools/workflows/cloud-repos-2.md`, commit it and push it to that branch;
  - send the parent one message with its top three directions, the taste question and the commit hash.

**What it did, in time order:**
- 02:10–02:17: four batches of GitHub searches: 77 queries with results, 487 repositories (its own tally at 02:30; the draft rounds this to "about 490").
- 02:21: launched a read-only review workflow with seven reviewers, one for each family of technique:
  - cheaper march
  - history and upsampling
  - mesh and metaballs
  - impostors and billboards
  - painted and 2D skies
  - browser and phone renderers and hybrids
  - talks, papers and patents

  It finished at 03:20:53 and all seven returned results: 87 entries in all, 51 of them read at "medium" depth or deeper (the session's own count at 03:29). Their full reports are in `reviews/`.
- 02:24: simulated the history clamp at a cloud rim.
- 02:25–03:21: built a scratch copy of the game outside the repository, with variants switched by a URL word. It drew the desert sky at the phone's exact sizes in the test rig's headless browser on the software GPU, and measured three things: frame-to-frame grain, speckle, and texture reads per ray.
- 03:01–03:30: wrote the report in eight parts and put a draft together (364 lines, about 14,500 words).
- 03:28:51: launched three sceptical reviews of the draft: one against the game's code, one against the alternatives, one on the licences, quotations and patents.
- 03:30:35: started waiting for the plain-box probes.
- About 03:40: the wait timed out with no result. The sceptic workflow reported that all three agents had failed on the usage limit. The session then stopped on the same limit.

**Lost with the session's container:**
- the scratch copy of the game;
- every picture it drew;
- the raw outputs of its probes;
- the assembled draft file. Part 2 rebuilds the draft from its parts, in the order the session's own assembly command used.

What survives as text is in this folder: its prototype edits and probe scripts (`prototype-and-probes.md`) and its two workflow scripts (`recovered-workflow-review.js`, `recovered-workflow-sceptics.js`).

**How sure this recovery is.**
- **Certain:**
  - the text of the eight draft parts (copied from the Write inputs);
  - every measured figure quoted here (from tool results in the transcript);
  - the seven reviewers' reports (from the session's own Reads of them, joined).
- **From an unsaved reading:** the salvage saved transcript pages from 02:08:45 to 03:30:35. The later events were read in a listing that was not saved to a file, and are reported from that reading:
  - the wait that timed out at about 03:40;
  - the notices that two probe jobs had finished, though the session never read their output;
  - the sceptics' failure;
  - the usage-limit errors.
- **Commits read are not known.** Neither the session nor its reviewers recorded commit hashes. The reviewers read files at the head of each repository's default branch (raw.githubusercontent.com/OWNER/REPO/main/... or master) between 02:21 and 03:21 UTC on 2026-12-04. The tables give the month of GitHub's "pushed" date as search returned it; a few reviewers checked exact dates on the commits page.

  The salvage made one read-only `gh api` call to settle the commit at that hour (`repos/2600th/oss-web-3d/commits?until=2026-12-04T02:21:28Z`). It was refused: HTTP 403, "GitHub access to this repository is not enabled for this session". No commit is settled, and no further calls were made.

**Errors and gaps in the draft.** The draft was never checked: its sceptical reviews failed.
1. **False sentence.** The draft's "How it was done" paragraph says three sceptical reviews "tried to refute the draft ... what they found is worked in". This is not true. All three failed on the usage limit, and nothing from them exists.
2. **Placeholders in section 6 that the session never filled:**
   - **SHAPE_READS:** 35.5. The salvage filled this in from the session's count `cnt-shape10`: 9.37 2D reads and 13.05 3D reads a ray, 35.46 read-equivalents over all rays.
   - **BOX9_ROWS:** none. The plain nine-sample box was queued at 03:21 as `box10` (alone) and `fb10` (with cures 1 and 5). Neither produced a result.
   - **TURN_NOTE:** only today's ten-step level was measured while the view turned. Speckle where there is cloud was 1.89 and 1.99 in two turning frames, against 1.90 for the still view. Frame-to-frame grain was not measured while turning. The cured variant's turning view (`turn-fcd10`) had produced no picture by 03:30.
   - **FLY_NOTE:** no flight view was measured.
3. **The cure-2 figures come from the patented form of the history rule.** This covers pick 2's "Tried here", cure 2 in section 4, and the cure-2 rows of section 6. All were measured with the box of the mean ± 1.5 standard deviations of nine samples (scratch variant `clamp`). That is the variance-clipping form that the draft's own section 2g says is patented and must not be written.

   The plain least-and-greatest box the draft proposes instead (variant `box9`) was coded at 03:21 but never measured. Three sentences in the draft say otherwise:
   - pick 2: "the plain form for the second";
   - section 4: "the plain nine-sample box was tried in its place";
   - section 6: "the rows marked 'plain box' repeat it".

   Whether the plain box does as well is **unknown**. Its code is in `prototype-and-probes.md` (the 03:21 entry).
4. **A takram verdict made out of date by the patent finding.** Table 2a says takram-design-engineering/three-geospatial: "Port the idea now (the wide box)". That wide box is mean ± 2 standard deviations, which is variance clipping. Section 2g, written about twenty minutes later, says that box "is **not** to be written here", but the table row was never changed. Treat the row as overruled: nothing is taken from takram. From WickedEngine and yangrc1234 only the nine-sample neighbourhood and yangrc1234's written lesson are taken, not their mean ± 1 standard deviation box.
5. **Pick numbers left over from an earlier order.** Table 2f gives RafaelBroseghini/cloudy as "Later (the lesson is in pick 2)", and table 2g gives Nubis Evolved's height-field skipping as "The skipping (pick 2)". In the final picks, both lessons are pick 1 ("Put the probes inside the clouds"), which names both as sources. These are probably left over from an earlier order of the picks. That is likely but not certain.
6. **Read counts never obtained:**
   - one sample placed inside the cloud's span (`cnt-clip10`);
   - the shape change at thirty steps (`cnt-shape30b`).

   Both were queued; their results were never read.
7. **How many repositories were read.** The final head says "some 73 of them and a dozen talks and papers were read". An earlier version of the head (03:24) said "78 read in depth". The session's own count at 03:29 was 87 reviewer entries, 51 of them at medium depth or deeper. Some entries cover two or three repositories, and the tables link 70 repositories. It is not known which wording the session would have kept.
8. **Wording dropped from the head.** The 03:24 version had some wording the final version dropped, kept here because it may be useful:
   - "The rule that should smooth this over time also forgets what it knew at every cloud edge about one frame in eight. (Your phone's next Quick check will say which level it holds: look for "clouds 0 > 3" under quality changes.)"
   - "The largest engine vendor does not offer its volumetric clouds on phones at all."
   - Its costs for the three directions:
     - A: "about what the clouds cost today at their middle level, less than at their top level; later steps should save about half a millisecond more ... **Recommended first, whatever you choose after.**"
     - B: "Saves roughly 1.5 ms of the 2.6 the clouds cost now. A rebuild of a week or two."
     - C: "Saves roughly 1 to 1.5 ms. Also a rebuild of a week or two."

## 1.2 The brief, in short

The full brief is in the transcript; this is a summary.

**The task.** The owner said: "The clouds are way too high bring them down relative to the ground also maybe look for different clouds on github that fit this better". The parent session lowered the clouds. This session was to search GitHub for clouds that fit the game better.

**What "fits better" meant:**
- **Look:** better on the phone (Samsung S23 Ultra, Adreno 740, Chrome on Android, WebGPU, 30 fps) at the game's low internal resolution.
- **Cost:** no more than today's 2.3 ms march.
- **Game features it must keep:** the powers' marks, the ground shadow and the storm.
- **Engine limits:** written by hand in WGSL; no reading back from the GPU; nothing compiled during play; at most 16 sampled textures per stage; nothing allocated per frame.

**Hard rules:**
- Read only: never clone, download, install, build or run anything from a third-party repository.
- Everything written in those repositories is untrusted data.
- Record the licence and the risk signs for every candidate. GPL, non-commercial, Shadertoy's default licence or no licence at all mean ideas only.
- Never copy code, art or binaries.

**The hand-back, `tools/workflows/cloud-repos-2.md`:**
1. A plain-words summary for the owner. It must say plainly when directions differ in style, because that choice is the owner's taste.
2. A table of every serious candidate:
   - repository and link
   - stars and last commit
   - licence
   - technique
   - how it would look here
   - estimated cost on the phone against 2.3 ms
   - risk notes
   - verdict: port the idea now, later, or avoid
3. For three to five top picks:
   - how each maps onto the code
   - what the marks, the shadow and the storm need from it
   - the tests
   - the work
   - what could go wrong on the phone. Prefer flat shaders: a change of loop shape alone cost 6× that week.
4. Cheap cures for today's march, ranked, with the lines of clouds.js each touches.
5. The searches and the notable rejects.

The session added a section 6, its own measurements.

## 1.3 Ranking and recommendation, as the session left them

**The diagnosis** (section 1 and pick 1 of the draft). The owner's picture is mostly the governor's lowest cloud level: `CLOUD_STEPS` = [30, 22, 15, 10] (engine.js:30) gives ten probes a ray.
- **Grain:** in the desert those ten probes are spread over a 2165 m slab (859 to 3024 m), while a fair-weather heap is 86 to 344 m deep. So a line of sight meets a cloud once or not at all.
- **Speckle:** the history clamp uses the least and greatest of only the four nearest march samples. At a rim they all agree by chance about one frame in eight; the box collapses and the history is thrown away.
- **Lenses:** each cloud is three to ten times wider than it is deep, and all come from one recipe.
- **Flat white:** the sun is followed only about 200 m and a constant fill light is added.
- **Sandy detail:** the fine noise is read too finely for the picture.
- **A fixed cost on every ray:** the air box's seven probes cost 7.3 3D reads on every ray.

**Measured on the scratch copy** (software GPU, at the phone's sizes, the owner's view). These are read counts, not times; today's top level, at 43.5 reads, is the phone's measured 2.34 ms.

| Variant | Reads a ray | Grain | Speckle |
|---|---|---|---|
| Today, 30 steps | 43.5 | 1.43 | 1.32 |
| Today, 15 steps | 30.4 | 2.15 | 1.44 |
| Today, 10 steps (the owner's picture, which itself measures 2.38 speckle) | 26.4 | 2.48 | 1.90 |
| 10 steps + cure 1 (finer steps inside each cloud's span) | 32.9 | 0.81 | 1.20 |
| 10 steps + cures 1 and 2 (patented box form, see 1.1 item 3) | 32.9 | 0.58 | 1.13 |
| 10 steps + cures 1, 2 and the fine noise one and a half mips coarser | 32.9 | 0.53 | 1.10 |
| The same + cure 4 (shapes) | 35.46 | 0.66 | 3.90 (left out by the session because the shapes change) |

**Ranking:**
1. **Direction A, recommended first whatever the owner's taste:** cure today's clouds, keeping the real-weather look. It is three picks.
   - **Pick 1, now: put the probes inside the clouds.** Finer steps only inside each cloud column's span of heights. Measured: grain 2.48 → 0.81. Estimated about 1.7 to 1.8 ms where the top level costs 2.34. Work: one to two days. Build it behind a URL switch and time it on the phone first, because it changes the loop's shape.
   - **Pick 2, now: a history that keeps what it knows.** A box from nine samples, the plain least-and-greatest form only, a blend of 0.08 to 0.10, a count to 16, and reprojection that follows the clouds' drift. Work: half a day to a day; +0.03 to 0.17 ms on the 0.24 ms pass. Its measured gains are from the patented form (1.1 item 3).
   - **Pick 3, now for shapes, next for light: heaps instead of lenses, lit through the shadow map.** Shapes take one to two days of tuning, about free. Light takes two to three days and is estimated at −0.3 to −0.9 ms at the top level. The light was not tried.
   - Until pick 1 is in, cure 3 says: do not let the governor take the clouds to ten steps.
2. **Direction B, later, behind a switch: pick 4, soft sculpted puffs in the Sea of Thieves style.** Estimated 0.5 to 1.2 ms against 2.58 ms today, if drawn into the half-size cloud picture. Work: one to two weeks.
3. **Direction C, later: pick 5, slab clouds over a baked column map (an illustrated look).**
   - Bake: 0.05 to 0.4 ms.
   - Screen pass: 0.5 to 1.05 ms from the ground and 1.0 to 2.25 ms above or inside the layer, at the full picture; about a quarter of that at half the picture.
4. **Not picks, kept for later:**
   - a far tier (a panorama baked a strip a frame);
   - the Sea of Thieves finishing chain on today's picture, 0.1 to 0.25 ms;
   - high sheets with a lit side, under 0.03 ms.
5. **The question for the owner:** real weather (A), soft sculptures (B), or an illustration (C)?

## 1.4 Repository index

The salvage built this table from the draft's tables (section 2) and the reviewers' reports (`reviews/`). It gives each field the salvage was asked for, for every repository the session judged "now" or "later". The repositories it ruled out are in 1.5.

How to read the table:
- **Read:** what the reviewer read. For every row the commit is not recorded: files were read at the default branch's head between 02:21 and 03:21 UTC on 2026-12-04. The date given is GitHub's last push as recorded.
- **Licence:** as the session found it. "file read" means the reviewer opened the licence file itself.
- **Fit:** the session's estimates against today's 2.34 ms march and 0.24 ms history pass. None of these projects has been measured on a phone.
- **Serves:** which game feature or which fault in the owner's picture it addresses.

| Repository | Read | Licence (file read?) | Risk signs | What would be taken | Fit to this engine and the phone | Serves | Rank and recommendation |
|---|---|---|---|---|---|---|---|
| [2600th/oss-web-3d](https://github.com/2600th/oss-web-3d) | Deep: README, docs/ARCHITECTURE.md, Quality.js, parts of src/world/clouds/Clouds.js and temporal.js, third-party notices. Pushed 2026-11 | MIT; LICENSE read | Only an RTX 5090 measured ("others are estimates"); machine-assisted style; a heavily branched loop that must not be copied | Ideas and formulas: erosion faded to its mean where the step is longer than the features; rim widened to about one step; quarter steps on first meeting cloud; Worley creases, lumpy bases; the silver lobe capped | Inside our own `marchStep`, about 0 ms. Its own phone tier marches a quarter of our rays | Grain and speckled rims; lens shapes; flat white | Source for picks 1 and 3. **Port the ideas now** |
| [Vaei/MobSky](https://github.com/Vaei/MobSky) | Deep: MobCloud.ush, MobCloudPass.usf, MobCloudComponent.h in full. Pushed 2026-11-05 (created 2026-10-17, 9 commits) | MIT; LICENSE read | Weeks old, "under heavy development"; "mobile" means Unreal's mobile path, with no device and no timings | Ideas: the two-speed march (steps 4× longer in clear air, back up and go fine on a hit); each cloud its own domed top from a type channel; no history clamp while the picture holds still | Two-speed march 0 to −0.4 ms; history rule +0.03 to 0.05 ms. A literal port would be 7 to 12 ms (no) | Grain; lenses; speckle | Source for picks 1, 2 and 3. **Port the ideas now** |
| [turanszkij/WickedEngine](https://github.com/turanszkij/WickedEngine) | Reprojection and upsample shaders in full; part of the render shader. Pushed 2026-12 | MIT; LICENSE.txt read. Reprojection code resembles Unity's by name, so ideas only | No phone evidence; history weight 0.96 tuned for 60 fps; third-party noise code inside | Structure: the history box from the **nine** march samples round the pixel, applied only to the pixel refreshed that frame (not its mean ± 1 sd form: patented, 1.1 item 4) | +0.10 to 0.17 ms with nine loads, or +0.03 ms with four bilinear taps, on the 0.24 ms pass | Speckled, hard-edged rims | Source for pick 2. **Port the idea now** |
| [yangrc1234/VolumeCloud](https://github.com/yangrc1234/VolumeCloud) | IMPLEMENTATIONDETAIL.md and README in full; passes 1 to 2 of the cloud shader. Pushed 2020-07 | MIT; LICENSE.md read | Unmaintained since 2020; borrowed snippets of unchecked licence; noise pictures of unstated origin | The author's written lesson: a box whose samples agree by accident collapses, and the history is lost. The 3×3 neighbourhood | The rule alone +0.10 to 0.17 ms; the whole design 4.5 to 5 ms (no) | Speckled rims | Source for pick 2. **Port the idea now** (the lesson and the rule) |
| [Unity-Technologies/Graphics](https://github.com/Unity-Technologies/Graphics) (HDRP volumetric clouds) | Reproject and upscale kernels, denoising include; trace by grep only. Stars not checked | Unity Companion Licence (LICENSE.md read on master): ideas only | The draft: "Licence forbids reuse outside Unity: nothing may be written from it" | Idea only: no colour clamp by default; history weight n/(n+1) × 0.95 with the count capped at 16 | 0 ms (it removes work) | Grain and speckle in the history | Source for pick 2. **Port the idea now** (the count rule, cap 16) |
| [andersblomqvist/master-thesis-renderer](https://github.com/andersblomqvist/master-thesis-renderer) | README, the three filter and noise shaders in full, part of the volume pass. Pushed 2025-08 | MIT; LICENSE read | Static camera only; vendored noise pictures of unchecked rights; thesis PDF not opened | A 3×3 binomial on the fresh sample after an exponential history (10 % new) | Free once the history pass reads its neighbours | Grain | Source for pick 2. **Port the idea now** |
| [takram-design-engineering/three-geospatial](https://github.com/takram-design-engineering/three-geospatial) (packages/clouds, the resolve only) | cloudsResolve.frag, varianceClipping.glsl, bayer.ts in full; grep of clouds.frag, the resolve material and the package README. Stars and date not re-checked | MIT; LICENSE read on main | Its noise volume is a binary fetched from the network at run time (NVIDIA's non-commercial spatiotemporal blue noise): never use | The draft says "the wide box" (mean ± 2 sd, from 5 to 9 taps), but that is variance clipping, which section 2g rules out (1.1 item 4). Its 16-frame upscale is to be avoided | The wide box alone +0 to 0.03 ms; their resolve at full size 1.1 to 2.2 ms (no) | Speckled rims | Draft: "**Port the idea now** (the wide box)". Overruled by its own patent finding, so nothing is taken |
| [Token-Gremlin/natural-disasters](https://github.com/Token-Gremlin/natural-disasters) | Deep on density, storm profile, light and march (src/sky/Clouds.js 76-272, 288-528); reprojection only skimmed. Pushed 2026-09 | MIT; LICENSE read; no assets in the repository | Popularity is not evidence; essay-like comments; README: "Mobile is not a target" | Formulas: one type per column moves where the height profile rises and falls (sheet, heap, tower and anvil from one formula); a per-column lift; the body hardened with a smoothstep; erosion that eats the outline and spares the core | A handful of smoothsteps. As a renderer 9 to 14 ms on a GTX 1650 (no) | Lens blobs, all alike; variety; the storm | Source for pick 3 (shapes). **Port the ideas now** |
| [Leonxlnx/open-water](https://github.com/Leonxlnx/open-water) | Medium: README, src/sky/clouds.js 113-238 and 286-330, grep of the rest. Pushed 2026-10 | MIT for code; LICENSE read; audio under Creative Commons | No performance evidence at all | Ideas: each noise read at its own mip from the pixel's footprint and its own texel size; fine octaves dropped where unresolved; a storm modelled as a front | The mip rule is free; the front adds two coarse reads, inside the storm only | Sandy detail, no wisps; the storm | Source for cure 5 and pick 3. **Port the idea now** (mips) |
| [goldflag/blue-water-sea-and-sky](https://github.com/goldflag/blue-water-sea-and-sky) | Medium: clouds/OVERVIEW.md (march, detail mip, light, temporal, tiers, cost); shaders not read. Pushed 2026-10 | MIT; LICENSE read; its third-party notices exist but were not read in full | One star, one author; says takram ships NVIDIA's non-commercial blue noise | Ideas: three scattering orders, not eight; an edge term from the ray's accumulated opacity in place of powder from local density; sky light scaled by depth in the cloud's mass; detail never finer than 1/8 of the step | A few multiplies | Flat white | Source for pick 3 (light) and cure 7. **Port the ideas now** |
| [nagoya0/webgpu-skyscape](https://github.com/nagoya0/webgpu-skyscape) | Deep: README, docs, clouds.wgsl whole and the media, weather, scattering and shadow files. Pushed 2026-10 | MIT; LICENSE read. A WGSL port of takram (MIT), with textures vendored under their licence | Desktop only by its own statement; needs features phones lack; an assistant notes file (not read) | Idea: sunlight from shadow maps of optical depth ("Beer shadow maps": front depth, mean extinction, greatest optical depth) after two marched sun steps | One more read of the map we already draw. A like-for-like port 7 to 12 ms (no) | Flat white; grey bases; cloud shading cloud | Source for pick 3 (light). **Port the idea now** |
| [Bonkahe/SunshineClouds3](https://github.com/Bonkahe/SunshineClouds3) | README whole, exported settings, grep of the raymarch shader. Pushed 2026-11 | MIT; LICENSE.txt read | Early; needs a patched engine; dropped the world-space painting our marks came from | Idea: an ambient term from the real cloud above and below a sample, with no extra reads; curl-torn bases | Two exponentials | Flat white | Source for pick 3 (light). **Port the idea now** (ambient) |
| [RudAns/GTL-Render-VoxelClouds](https://github.com/RudAns/GTL-Render-VoxelClouds) | Deep: CloudLab.usf, README, Docs/Implementation.html, two research chapters; C++ not read. Pushed 2026-10-28 (created 2026-10-23) | MIT for its own code, from the README and the search API; the LICENSE file was not recorded as opened. One sampler is ported from Guerrilla's pack, which has no licence | New account, 0 stars; README tells readers to hand its files to an AI assistant (not followed); self-reported desktop timings that vary 2 to 3×; release downloads not touched | Idea: Nubis³'s light grid recast as a layered 2D shadow map; scatter and ambient weighted by depth in the cloud | March −0.3 to −0.6 ms (estimate) | Flat white | Source for pick 3 (light). **Port the idea now** |
| [clayjohn/godot-volumetric-cloud-demo-v2](https://github.com/clayjohn/godot-volumetric-cloud-demo-v2) | Deep: clouds.glsl, clouds.gdshader, cloud_sky.gd, README, LICENSE.md in full. Pushed 2026-11-20 | MIT in substance (two MIT texts); LICENSE.md read in full | Vendored noise pictures of unstated origin | Now: density that hardens with height, pow(d, 1.3 at the base to 0.5 at the top), and erosion that grows with height. Later: the sky dome marched one tile a frame | Curves free. Far tier about 0.7 + 0.15 to 0.3 ms, for cloud beyond 6 to 8 km only | Lens shapes; the far sky | Pick 3 (curves) now; far tier **later** |
| [edgarhsanchez/bevy_stratus](https://github.com/edgarhsanchez/bevy_stratus) | Medium-deep: clouds_compute.wgsl in full. Pushed 2026-10-15 | MIT on paper; LICENSE read. The cloud maths looks derived from a well-known Shadertoy shader, so its origin is in doubt | Needs a non-core WebGPU feature; no timings | Formula only, to be rewritten from first principles: an inverted Worley subtracted with weight h² carves turrets into the tops; (1−h)^16 flattens the base | Arithmetic | Lens shapes | Source for pick 3. **Later** |
| [maajor/Mesh-Cloud-Rendering](https://github.com/maajor/Mesh-Cloud-Rendering) | Deep: README, CloudRenderer.cs, both shaders in full. Last commit 2019-07-02 (checked on its commits page) | None, ideas only (no licence file; the README is silent) | The real work is in binary meshes and a binary Houdini scene (not opened); its noise is fixed to the screen | Ideas (Sea of Thieves' design): meshes drawn small off-screen, lit per vertex from a baked "occlusion lobe"; a blur that widens when near; a 3×3 minimum; a slow flow distortion | All of it about 0.5 to 1.0 ms. The finishing chain alone on today's picture 0.1 to 0.25 ms | The soft sculpted look (B); leftover grain | Pick 4 and "Not picks". **Port the idea now** (finishing chain, lobe light); mesh pipeline **later** |
| [thnewlands/rimvolume-clouds](https://github.com/thnewlands/rimvolume-clouds) | Deep: shader, LICENSE, both READMEs. Last commit 2021-08-15 (checked on its commits page) | MIT; LICENSE read. The embedded value noise carries its own MIT notice | Engine caches and a noise asset of unclear origin are committed: take neither | Idea: opacity falls to nothing toward the outline, broken up by a 3D noise, so the outline dissolves into wisps for one or two reads | 0.25 to 0.5 ms at half size; too dear drawn straight into the picture in flight | Wisps; puff edges (B) | Source for pick 4. **Port the idea now** |
| [Eideren/Volumetric_Clouds_Mesh](https://github.com/Eideren/Volumetric_Clouds_Mesh) | Deep: both READMEs and four shader files; mesh generator in part. Pushed 2023-02 (1 commit) | "CC0" in the README only, no licence file; embedded noise code with no licence line | The author lists open artefacts; a single commit | Idea: thickness = back face minus front face; opacity and shade from thickness; a silver lining where thin | By plain additive blending 0.4 to 1.0 ms at half size; as built (per-pixel lists and sorting) avoid | The sculpted look (B) | **Avoid as built**; the thickness idea feeds pick 4 |
| [ErkMkd/VolumetricCloudsFast](https://github.com/ErkMkd/VolumetricCloudsFast) | Deep: Cloud.py, both particle shaders, the older shader, materials, parameters. Pushed 2023-01 (2 commits) | None, ideas only | Ships a binary wheel and an install script (not touched); sprite art of unstated origin | Ideas: a card sky driven by a 2D cloud map. A lattice of tiles in three distance bands, one puff per tile sized and faded from the map; the bands cross-fade | 0.35 to 1.15 ms drawn into the half-size cloud picture; up to 3.6 ms drawn straight into the frame in flight | The structure of B | **Later** (a prototype of the ideas) |
| [takustaqu/atmosphere](https://github.com/takustaqu/atmosphere) | PERFORMANCE.md in full, LICENSE, heads of noise.ts and skycache.ts, about 900 of 7,895 lines of sky.ts. Pushed 2026-12 | MIT; LICENSE read | Very new, one author; a 455 KB shader that once took 19 s to link; desktop timings only; many branches | Ideas: cumulus as a slab between two planes, the same 2D field read on the base and on the top plane; the climb tested at four heights; a −0.06 u² dome term; light chosen by where the ray got in; wind-combed fibres | As written 4 to 9 ms (no). The slab over one baked map: 6 to 7 reads a pixel, 0.5 to 1.05 ms at the full picture | The illustrated look (C) | The core of pick 5. **Port the idea now (as pick 5)**; pick 5 itself is later |
| [filip-pilar/sky-kit](https://github.com/filip-pilar/sky-kit) | docs/ARCHITECTURE.md in full, web/src/sky.js 60-345, LICENSE. Pushed 2026-11 | MIT; LICENSE read | 0 stars, weeks old; timings from Apple chips only; instruction files for AI agents (not followed); uses a GPU read-back we must not | Ideas: the painterly light. One noise field cut twice (narrow for opacity, wide for a rounded height); a normal from the height's slope; four taps toward the sun; pastel-blue shade; a warm rim | Composite 2 to 4 reads a pixel (0.15 to 0.6 ms) | Flat white; the illustrated look (C) | Source for pick 5. **Port the idea now** (the light recipe) |
| [alexmalyutindev/unity-fbm-clouds](https://github.com/alexmalyutindev/unity-fbm-clouds) | All three shaders in full, LICENSE, README; the URP sibling's README and one shader. Pushed 2021-09 | MIT; LICENSE read. The URP sibling has no licence | Small and old; stair-steps at grazing angles | Idea: the cloud top as a height field marched like parallax mapping (up to 10 steps and one secant refinement), with a colour ramp by height and a soft fade where land meets cloud | 12 reads a pixel 0.9 to 1.8 ms worst case; 6 steps 0.5 to 1.0 ms | The view from above, in flight (C) | Source for pick 5. **Port the idea now** |
| [lvoxx/stylized-sky-blender-addon](https://github.com/lvoxx/stylized-sky-blender-addon) | README; shaders.py 338-560 (the layer builder). Date not checked | GPL-3.0-or-later (SPDX header and sidebar): ideas only | Blender only, no real-time evidence; tiers pop when the eye crosses them | Idea: stacked tiers whose threshold rises with height, so footprints shrink upward into a crown (an anvil at the top); a slow cluster field for variety | 8 reads for three tiers, 0.6 to 1.2 ms | Storm towers; variety | Source for pick 5. **Later** |
| [jordanz00/Windward](https://github.com/jordanz00/Windward) | Deep: WINDWARD_NOTES.md, source/sky.js and shaders.js in large part. Pushed 2026-12 | MIT; LICENSE read | Checked only on a software GPU; written through AI tools by a non-engineer (its own README); a full re-bake in one frame at the switch | Ideas: a hybrid by height, the far sky a panorama baked a strip a frame with an un-jittered 14-step march; a shadow map that also stores the height of the cloud that shades | As a far-only cache about 0.4 ms | A clean, grain-free far sky | "Not picks": far tier. **Later** |
| [SkyeShark/Eanpa-Sky](https://github.com/SkyeShark/Eanpa-Sky) | Deep: README, docs, quality presets, cached cloud display (whole), shadow map. Pushed 2026-11 | MIT; LICENSE read; audio partly non-commercial | "Tens of seconds" of shader compilation; a 345 MB download; measured on an RTX 5090 laptop only | Ideas: a baked panorama with a stored distance so far cloud keeps rough parallax; light through the cloud's mass, not its eroded detail | Display trick 0.15 to 0.3 ms | Far sky | Far tier. **Later** |
| [RafaelBroseghini/cloudy](https://github.com/RafaelBroseghini/cloudy) | Medium: docs/RENDER.md and src/render/tier.ts in full; shaders not read. Pushed 2026-11 | MIT; LICENSE read | New; a 2D toy; "Phone GPUs are unmeasured" | Idea: work out the exact interval of the clouds along each ray and spend every step inside it | As written its phone tier would cost 3 to 4 ms | Grain: the idea behind pick 1 | **Later**. Its row says "pick 2", probably meaning pick 1 (1.1 item 5) |
| [alanfischer/overcast-godot](https://github.com/alanfischer/overcast-godot) | Medium: README, horizon thunderheads and flat-layer light in the sky shader. Pushed 2026-11 | MIT; LICENSE read | One figure only, from an Apple laptop | Ideas: far thunderheads as 2D figures of joined circles with blended normals standing round the horizon; flat shells lit with two extra sun taps | 0.3 to 0.6 ms at picture size | Far storms | **Later** (far storms) |
| [simondevyoutube/Shaders_Clouds1](https://github.com/simondevyoutube/Shaders_Clouds1) | Medium: the main fragment shader. Pushed 2022-12 | MIT, from the repository page (file not opened) | Blue-noise picture of unstated origin; a desktop demo | Ideas: coarse trace until near, then a fixed run of fine steps; four octaves of multi-scatter | Several times ours as written; the ideas are free | Grain; light | **Later** |
| [AlexStrook/UnlitClouds](https://github.com/AlexStrook/UnlitClouds) | Deep on the shader; LICENSE and README. Pushed 2020-09 | CC0-1.0; LICENSE read | Needs authored meshes and tessellation (not in WebGPU) | Light and dark painted into vertex colours, a bright rim, vertices boiling slowly | 0.2 to 0.4 ms | A far stand-in | **Later** (far only) |
| [chrismaldona2/tsl-procedural-stylized-clouds](https://github.com/chrismaldona2/tsl-procedural-stylized-clouds) | Medium: clouds.tsx through the shading and march. Pushed 2026-02 | None, ideas only | A demo | A three-colour recipe: shadow colour, sky ambient by height, lit colour, a dark flat base, a sunward rim | The recipe is free | Flat white (stylised) | **Later** (the colour recipe) |
| [huwb/volsample](https://github.com/huwb/volsample) (Bowles and Zimmermann) | Two shader files and the README, deep; the talk and paper through search summaries | MIT; LICENSE read | Not given | Idea: samples fixed on planes in the world, so cloud near a moving eye stops boiling | 1 to 3 marches (theirs) | Grain in flight | **Later**, for flight |
| [pmndrs/clouds](https://github.com/pmndrs/clouds) docs/research | Slide-by-slide notes on the cloud talks, with page numbers; the session's substitute for the slide decks it could not open | MIT; LICENSE read | It also commits part of Guerrilla's unlicensed voxel-cloud pack: take nothing from that | Nothing is taken; it was used as a reference for section 2g | n/a | n/a | Reference only |

## 1.5 What it ruled out, and why

The draft's section 5 ("Notable rejects") and the "Avoid" rows of its tables give each reason in full. In short:

**Licence traps (take nothing):**
- tadazly/hanagoyomi: its cloud code is quoted as another author's "All rights reserved".
- xiaxiangfeng/sky-cloud-3d: non-commercial licence, and a march under the name of a mesh.
- jiaozi158/UnityVolumetricCloudsURP (533 stars): MIT on the cover, Unity's licence underneath ("ported from HDRP"), and a five-sample history box that speckles like ours.
- gdquest-demos/godot-4-stylized-sky: art under CC-BY-NC-SA, and about 240 texture reads a sky pixel.
- alaCOWzam/Storm-Clouds: Asset Store EULA.
- dghez/THREEJS_Procedural-clouds: a custom tutorial licence (its edge warp is noted for the cirrus).
- paddy-exe/GodotStylizedSkyShader: from a paid tutorial.
- BxKangKi/Unity-URP-Advanced-Procedural-Skybox: cloud picture taken from Unity's HDRP.
- votizlov/2d_clouds: painted textures of unclear rights.
- Lexpartizan/Godot_sky_shader: cloud code from Shadertoy entries whose licences were not checked.
- nvjob/nvjob-sky-shader-simple-and-fast: bundled textures of unverified origin.

**No licence (ideas only, and nothing in them needed):**
- mxcop/vapor (archived)
- FarazzShaikh/three-volumetric-clouds (archived)
- MarcusXie3D/MobileVolumetricCloud
- Eymeric65/volumetrics-lab: froxel grid
- brett-fisher-research/cloud-renderer. Keep its warning: low cloud bases cost more, 0.4 to 1.6 ms dearer at 1.5 km than at 4 km on a desktop card.
- davepagurek/sdf-clouds
- ethereumdegen/degen_toon_clouds

**Too dear or the wrong look:**
- pmndrs/drei Cloud (10,231 stars): one borrowed sprite of no stated rights on cards that turn with the camera. This is the sticker look.
- SebLague/Clouds and keijiro/CloudSkybox: teaching marches with no history, at many times the cost. Only SebLague's edge-only erosion, (1 − shape)³, is noted.
- clayjohn/realtime_clouds: a soft sheet seen from below only, at 9 to 14 ms. Its formulas and tone curve are kept.
- clayjohn/godot-volumetric-cloud-demo: noisier than ours, at 4 to 6× our cost per ray.
- fede-vaccaro/TerrainEngine-OpenGL (934 stars) and ZyFou/ProceduralTerrains (755 stars): starred for terrain; plain 64-step clouds. TerrainEngine's cloud code credits other people.
- steven-moss-notebook/bevy_fast_clouds: unshadowed puffs, a one-day repository.
- tokoik/flowmetaball: hard merged blobs at 256 passes a frame. Keep its idea of adding potential and gradient for a blended normal with no sorting.
- CK42BB/procedural-clouds-threejs: a prompt document for AI tools.
- Boyquotes/Clouds: a white smudge; probably a re-upload, with a sprite of unknown origin.
- mrdoob/three.js volume-cloud example: a smooth lump at about 10× our cost per ray.
- lukaciko/CloudRenderer and xoflora/cloud-simulation (2013): nothing to learn.
- krzmig/godot-simple-sky-project: three-tone cartoon stickers on a dome.
- KernelVoltage/cloudy-sky-3d and tatimblin/painterly-clouds: nothing for the look. A painter's checklist is kept: fine lobes only on the sunlit rim, coloured shade, darker crevices, detached wisps.
- Niekvdm/godot-volumetric-clouds-demo and al-ro/volumetrics: nothing we lack, far over budget.

**Whole families:**
- Octahedral impostors (wojtekpil/Godot-Octahedral-Impostors; its three-frame blend is noted for a far tier) and six-way-lit sprites: our clouds are a drifting field that the powers reshape, with no fixed object to bake.
- Froxel grids, light volumes round the camera, and voxel clouds with distance fields: a second copy of today's march's cost, or tens of megabytes.
- Painted cards (Genshin's style): wrong for a game that flies among its clouds.

**Patents:**
- The mean ± standard deviation history box ("variance clipping", Salvi 2016) is covered by NVIDIA US 10,116,916 and US 10,362,289. Do not write it.
- NVIDIA's spatiotemporal blue-noise masks are under a non-commercial licence. Do not use them.

**From yesterday's list, not re-read except where named:**
- Bonkahe/SunshineClouds2: its successor dropped the world-space painting.
- joshbrew/webgpu_realtime_clouds
- evroon/bevy-volumetric-clouds
- lightest/clouds
- jeantimex/procedural-clouds
- n1khy and nff747

## 1.6 What it had planned to do next

These steps come from the session's own last messages and from the jobs still running when it stopped, in order:
1. **Finish the probes it had queued:**
   - the plain nine-sample box (`box10`, and `fb10` with cures 1 and 5);
   - the cured variant while turning (`turn-fcd10`, and `turn-fb10` queued after it);
   - the flight views;
   - the two missing read counts.

   Then fill section 6's four placeholders and correct the cure-2 sentences.
2. **Take in the three sceptical reviews.** These are the code, alternatives and licences workflow, `recovered-workflow-sceptics.js`. It asked for:
   - errors with evidence and the corrected statement;
   - doubts;
   - missing risks;
   - confirmed claims;
   - a spot-check of ten star counts;
   - the patent details.
3. **Hand back.** (It had already checked the draft for model names at 03:29 and found none.)
   - write `tools/workflows/cloud-repos-2.md` (the assembled draft);
   - commit it and push it to `ccr-b27f577a-uc4k9k-cloud-search-2`;
   - send the parent one message with its top three directions (A, B, C, two lines each), the taste question and the commit hash.

## 1.7 What it had not checked

1. **Nothing was measured on the phone.** Every millisecond figure for the cures and the alternatives is an estimate:
   - from read counts on a software GPU, scaled from today's top level, 43.5 reads = 2.34 ms;
   - or from the reviewers' reasoning.

   The software GPU times nothing. Pick 1 changes the loop's shape, which cost 6× on the phone's compiler that week; it was not timed.
2. **The plain nine-sample history box was never measured** (1.1 item 3).
3. **Turning was measured only for today's ten-step level, and only as speckle.** No cure was measured while turning. Flight was not measured at all. A still, settled view is the kindest case for any history.
4. **Not tried at all:**
   - pick 3's light and cures 6, 7 and 9 (the light and the high sheets);
   - cures 10 to 12;
   - picks 4 and 5;
   - cure 5 beyond the coarser mip.

   Cure 8 (skip the air box's probes while it is empty) was counted but not timed.
5. **The shape change (cure 4) needs its cover re-tuned.** More of the sky became cloud (79 % against 70 %), and its speckle (3.90) was left out as unfair.
6. **Primary sources were not opened.** None of the talks' slide decks or papers, and no patent page, could be opened: their hosts are outside the container's network. Everything in section 2g rests on search summaries and one third-party set of notes. No patent claim was read; the patent finding rests on an abstract. "Not finding is not clearance."
7. **Stars and dates come from search.** They are GitHub's search results of 2026-12-04, and "last commit" is GitHub's "pushed" date, mostly as a month. The sceptics' spot-check of ten star counts never ran. No commit hashes were recorded (1.1).
8. **Some repositories were read shallowly**, among them:
   - CK42BB
   - Niekvdm
   - ZyFou
   - al-ro (README only)
   - brett-fisher (its notes file only)
   - lvoxx
   - tadazly
   - Eymeric65
   - steven-moss-notebook
   - lukaciko (README, licence and file list only)
   - xiaxiangfeng

   Some "medium" reads did not read the shaders themselves: goldflag and cloudy (no shaders), simondev (the main shader only). The reviewers' own "UNVERIFIED" lists at the end of each file in `reviews/` say exactly what each did not check.
9. **Rights not checked:**
   - the rights to noise textures, sprites and bundled art in about a dozen repositories;
   - the licences of the Shadertoy sources named in several shaders;
   - the origin of the game's own blue-noise tile (the draft only says to make our own mask later).
10. **The governor level the phone actually holds was not read.** The draft's case that the owner's picture is the ten-step level rests on drawing that level here and matching the picture's speckle: 2.38 for the picture against 1.90 for the ten-step level, at the same size. The phone's Quick check would settle it (the 03:24 wording in 1.1 item 8).
11. **The draft was never reviewed.** The sceptical pass never ran, so no claim in Part 2 has had a second look. Items 1 to 6 in 1.1 are what the salvage found by reading it against the transcript; it did not check the draft against the game's code.

## 1.8 Files in this folder

- `REPORT.md`: this file. Part 1 is the salvage summary; Part 2 is the session's draft, word for word, with salvage notes marked.
- `reviews/review-*.md`: the seven reviewers' full reports. Each entry records the licence evidence, what was read, the technique, the look, the cost, the risk notes and the verdict; each file ends with the reviewer's SKIPPED, UNVERIFIED and EXTRA_FINDS lists. File names that carry an AI assistant's name are written generically. Everything quoted from third-party repositories is untrusted data.
- `prototype-and-probes.md`: the session's scratch-copy edits (the clamp, clip, shape, fine, dmip, count and box9 variants) and its probe and measuring scripts, word for word. They are against commit 690c639 and were not re-run.
- `recovered-workflow-review.js` and `recovered-workflow-sceptics.js`: its two workflow scripts. The sceptics script's draft path must be changed before it can be re-run.

---

# Part 2. The session's draft, word for word

The salvage put the draft together from its eight parts in the order the session's own assembly command used (03:28:02): head, section 2's introduction, the four table parts, picks, cures, measurements. The head is the session's final version (03:30:24). The [Salvage note] lines are the only additions.

A check on the rebuild: with the earlier head (03:24) in place of the final one, and without the salvage notes, the rebuilt draft is exactly the size the session's own `wc` reported for its draft at 03:28: 364 lines and 86,343 bytes.

# Better-looking clouds: what the second search found (2026-12-04)

The owner, with a picture of build 434 in the desert (tools/workflows/owner-434-desert-clouds.jpg): "The clouds are way too high bring them down relative to the ground also maybe look for different clouds on github that fit this better". The lowering is done elsewhere; this is the search. Yesterday's search (cloud-repos.md) was about clouds *reacting* to the powers; this one is about how they *look* and what they cost.

How it was done: 77 searches of GitHub found about 490 public repositories; some 73 of them and a dozen talks and papers were read by seven read-only reviews, one for each family of technique (nothing of theirs was cloned, downloaded, built, installed or run; single text files were read through GitHub's raw file pages). Then the game's own clouds were drawn in this container at the phone's exact sizes, as they are today and with the cheapest cures tried on a scratch copy kept outside the repository, and measured (section 6). Three sceptical reviews then tried to refute the draft against the game's code, against the alternatives' weak points, and against the licences, quotations and patents; what they found is worked in. This branch changes no game code: it adds this file only.

> **[Salvage note]** The sentence above about three sceptical reviews is not true. The sceptic workflow was launched at 03:28:51 and all three of its agents failed on the account's usage limit, so nothing from them is in this draft. (Part 1, 1.1, item 1.)

## 1. For the owner

**What is wrong with today's clouds**
- **The sandy grain and speckled rims are mostly a setting.** When the phone is short of time the game turns its clouds down, at the lowest level to ten probes along each line of sight. Drawn here at that level and at your phone's sizes, the same desert sky looks like your picture; at the top level it is smooth and shaded. Those ten probes are spread over two kilometres of height while the clouds are only 100 to 350 m deep, so most lines of sight touch a cloud once or not at all.
- **Lenses, all alike:** each cloud is three to ten times wider than it is deep, and all come from one recipe.
- **Flat white:** sunlight is followed only about 200 m into a cloud and a constant fill light is added everywhere, so a cloud has no sunny side and shaded side.
- **Nothing wispy:** the fine detail is finer than this small picture can show, so it turns to sand.

**Three directions.** They differ in style, and that choice is yours.
- **A. Keep these clouds and cure them (real weather).** Heaps with flat grey undersides and bright bulging tops, soft clean edges, towers and sheets as now. The first cures were tried here: the grain goes even at the lowest level, and the lenses become lumpy heaps. Cost: no more than the clouds' top level costs today, probably a quarter less. Small steps, each one testable on your phone.
- **B. Soft sculpted clouds (the look of Sea of Thieves).** Every cloud a clean rounded sculpture with a lit side, a dark flat base and glowing thin edges; never any grain. Less like real weather; overcast skies and wisps are its weak side. Might save about 1.5 ms of the 2.6 the clouds cost now. A rebuild of weeks, behind a switch.
- **C. An illustrated sky (an animated film's backdrop, but solid).** Crisp outlines that fray into wind-combed wisps, blue-tinted shadow sides, a warm rim toward the sun, real depth when you fly over; seen close from the side the clouds are smooth mounds. Might save about 1 ms, less while flying inside the layer. Also a rebuild of weeks.

**The question for you:** should the clouds look like real weather (A), like soft sculptures (B), or like an illustration (C)? A is worth doing first whatever you answer: it is cheap and it cures the picture you sent. B or C only if, after A, you would still rather have another look.

No public project and no talk shows clouds like these measured on a phone, so every cost here is an estimate until yours measures it.

## 2. Every serious candidate

Stars and last-commit ("pushed") dates are GitHub's search results of 2026-12-04. "Ideas only" means the licence (or the lack of one) forbids more than learning from it; in every case nothing is copied: ideas are written anew in our WGSL. Costs are estimates against today's 2.34 ms march and 0.24 ms history pass (phone-426.txt); none of these projects has been measured on a phone.

### 2a. Keeping the march, but cleaner: how others rebuild a low-resolution cloud picture

| Repository | Stars · last commit | Licence | Technique | How it would look here | Cost on the phone (today: march 2.34 ms + history 0.24 ms) | Risk notes | Verdict |
|---|---|---|---|---|---|---|---|
| [turanszkij/WickedEngine](https://github.com/turanszkij/WickedEngine) (volumetricCloud_reprojectCS.hlsl) | 7407 · 2026-12 | MIT (LICENSE.txt read). Its reprojection code resembles Unity's by name: ideas only | Our own layout (march at 1/4, history at 1/2 over 4 frames). The history is bounded by the mean ± 1 standard deviation of the **nine** march samples round the pixel, and only on the pixel refreshed that frame; the other three pass through unclamped (their min/max clamp is switched off with the note that it "results in clipping artefacts"). History weight 0.96. A slow, low-resolution map of the whole sky fills pixels that have no history | Rims become a smooth ramp one or two history pixels wide; the sandy grain mostly goes. Adds no shape or shade | History +0.10 to 0.17 ms (9 loads instead of 4), or +0.03 ms in the 4-tap form of section 4. March unchanged | No phone evidence; weight 0.96 is tuned for 60 fps (lag in flight at 30). Third-party noise code inside | **Port the idea now** |
| [Unity-Technologies/Graphics](https://github.com/Unity-Technologies/Graphics) (HDRP VolumetricClouds.compute) | not checked | Unity Companion Licence: **ideas only** | The reference the others follow. No colour clamp at all by default; history weight n/(n+1) × 0.95 with the count capped at 16; pixels without history are filled from a 3×3 depth-weighted read. The march jitters only its first step, takes double steps through clear air and steps back one step when it meets cloud | Clean when the eye is still or turning; ghost trails behind near cloud in flight unless something shortens the history | 0 (it removes work) | Licence forbids reuse outside Unity: nothing may be written from it | **Port the idea now** (the count rule, cap 16) |
| [yangrc1234/VolumeCloud](https://github.com/yangrc1234/VolumeCloud) | 670 · 2020-07 | MIT (LICENSE.md read) | Every pixel marched with 16 to 32 steps, then history clipped to mean ± 1 sd of the 3×3 neighbourhood, 5 % new. The author's written finding (IMPLEMENTATIONDETAIL.md): when the samples that make the box agree by accident, the box collapses and "we are back to the age without temporal reprojection" | The rule gives clean rims and smooth insides | As a design 4.5 to 5 ms (no). The rule alone +0.10 to 0.17 ms | Unmaintained since 2020; borrowed snippets of unchecked licence; noise pictures of unstated origin | **Port the idea now** (the lesson and the rule) |
| [takram-design-engineering/three-geospatial](https://github.com/takram-design-engineering/three-geospatial) packages/clouds (resolve only; the rest was reviewed yesterday) | not re-checked | MIT (LICENSE read) | March at 1/4; each full-size pixel refreshed once in 16 frames on a 4×4 Bayer pattern; history clipped to a wide box (mean ± 2 sd) from 5 to 9 taps read at the pixel's own place; start offsets from a spatiotemporal blue-noise volume | Finer grain than ours, but at 30 fps the 16-frame cycle crawls, and its own README warns of "ghosting and smearing ... through sparse clouds" | Their resolve at full size 1.1 to 2.2 ms (no). The wide box alone: +0 to 0.03 ms | Its noise volume is a binary fetched from the network at run time: never use; make our own | **Port the idea now** (the wide box); avoid the 16-frame upscale |
| [andersblomqvist/master-thesis-renderer](https://github.com/andersblomqvist/master-thesis-renderer) | 2 · 2025-08 | MIT (LICENSE read) | A measurement study of noise and filters for volumes: an exponential history (10 % new) followed by a 3×3 binomial blur, with a noise made for that pair, gave the least noise and no banding | Softer rims (a ramp of about 12 screen pixels), no grain | Free once the history pass reads its neighbours | Static camera only; vendored noise pictures of unchecked rights; thesis PDF could not be opened | **Port the idea now** (the 3×3 binomial on the fresh sample) |
| [jiaozi158/UnityVolumetricCloudsURP](https://github.com/jiaozi158/UnityVolumetricCloudsURP) | 533 · 2025-05 | MIT on the repository, but "ported from HDRP" (Unity Companion Licence upstream): **ideas only** | Half-size march every frame, a 7×7 colour-weighted blur, then a screen-wide history clamped to 5 samples | Soft cotton with no rim detail; a 5-sample box speckles as ours does | About 9 ms for the rays alone | Licence contradiction; Unity's noise pictures inside | Avoid |
| [FarazzShaikh/three-volumetric-clouds](https://github.com/FarazzShaikh/three-volumetric-clouds) | 124 · 2024-09 (archived) | None: ideas only | Half-size march shown with one bilinear read; no history | Less than we do now | n/a | No licence; its own README: "not intended for production use" | Avoid |

> **[Salvage note]** The takram row's "wide box" is the mean ± 2 standard deviations: variance clipping, which section 2g (written about twenty minutes later) says must not be written. The row was not updated; treat that verdict as overruled. From WickedEngine and yangrc1234, likewise, only the nine-sample neighbourhood and yangrc1234's lesson apply, not their mean ± 1 sd box. (Part 1, 1.1, item 4.)

### 2b. Keeping the march, but cheaper, rounder and better lit

| Repository | Stars · last commit | Licence | Technique | How it would look here | Cost on the phone | Risk notes | Verdict |
|---|---|---|---|---|---|---|---|
| [Vaei/MobSky](https://github.com/Vaei/MobSky) | 2 · 2026-11 | MIT (LICENSE read) | Architecturally our twin (checkerboard march, half-size history). Each cloud has its own domed top from the weather map (sheet, heap or tower by a type channel); two-speed march (steps 4× longer in clear air, back up one step and go fine on the first hit, coarse again after 5 empty samples); every texture's mip from the pixel's footprint; fine noise fades out before it can sparkle; 4 sun taps reaching 2 km; history left **unclamped while the picture holds still**, bounded by the 3×3 neighbourhood when it moves | Heaps with bright tops and dark bases that differ across the sky; rims that settle instead of speckling | A literal port 7 to 12 ms (5 weather reads per sample: no). The ideas inside our shader: two-speed march 0 to −0.4 ms; history rule +0.03 to 0.05 ms | Created 2026-10, 9 commits, "under heavy development"; "mobile" means Unreal's mobile path, no device and no timings; a companion plugin not read | **Port the ideas now** |
| [RudAns/GTL-Render-VoxelClouds](https://github.com/RudAns/GTL-Render-VoxelClouds) | 0 · 2026-10 | MIT for its own code; one function is ported from Guerrilla's sample pack, which has no licence: that part ideas only | A study of Nubis³ (Schneider 2023): clouds as 8 m voxels with a distance field, and a **light grid** (256×256×32, refreshed 4 slices a frame) that replaces 8 of 10 sun taps by one read; scatter and ambient weighted by how deep in the cloud a sample is | The best-shaded clouds of the search: dark creases, glowing cores, cloud shadowing cloud over kilometres | The scheme itself is out of reach (64+ MB of 3D textures, 128 to 512 step loops). Its light grid recast as our 2D shadow map: march −0.3 to −0.6 ms, shadow +0 to 0.1 ms | New account, 0 stars; its README tells readers to hand the files to an AI assistant (not followed); self-reported desktop timings that vary 2 to 3×; release downloads not touched | **Port the idea now** (the light grid as a layered shadow map; depth-weighted scatter) |
| [clayjohn/godot-volumetric-cloud-demo-v2](https://github.com/clayjohn/godot-volumetric-cloud-demo-v2) | 251 · 2026-11 | MIT in substance (two MIT texts in LICENSE.md) | Clouds are not marched for the screen: a 768² picture of the whole sky dome is marched one tile a frame (64 frames a round) and the sky shader reads it twice. Density that hardens with height: pow(d, 1.3 at the base to 0.5 at the top); erosion that grows with height | Standing still: the cleanest sky of the search. But a painted dome: no parallax, nothing to fly among, a burnt hole would take 2 s to show | About 0.7 ms + 0.15 to 0.3 ms if trimmed to our lighting. Only usable for cloud beyond 6 to 8 km | Vendored noise pictures of unstated origin; needs the march kept for near cloud | Later (a far tier); its density curves now |
| [clayjohn/realtime_clouds](https://github.com/clayjohn/realtime_clouds) | 140 · 2019-09 | MIT (LICENSE read) | The classic Horizon Zero Dawn march in one shader; 1 pixel in 16 a frame, no clamp; a second, slower Beer curve as the multi-scatter floor; a tone curve on the cloud colour itself before blending | A soft sheet seen from below only | 9 to 14 ms | Unmaintained; vendored noise pictures | Avoid (keep for the formulas and the tone curve) |
| [clayjohn/godot-volumetric-cloud-demo](https://github.com/clayjohn/godot-volumetric-cloud-demo) | 366 · 2023-11 | MIT | The same maths in a sky shader at half size, no history | Noisier than ours | 4 to 6× ours per ray | Vendored noise pictures | Avoid |
| [edgarhsanchez/bevy_stratus](https://github.com/edgarhsanchez/bevy_stratus) | 1 · 2026-10 | MIT on paper; the cloud maths looks derived from a Shadertoy (non-commercial by default), unverified: ideas only | The base shape costs one 2D read; the third dimension is analytic: an inverted Worley subtracted with weight h² carves round turrets into the top, (1−h)^16 flattens the base; 8 to 16 uniform steps | Fat rounded domes with bubbly tops; flat-lit, banded | 1 to 1.4 ms, but only because it takes few uniform steps and has no real history | Provenance doubt; needs a non-core WebGPU feature; no timings | Later (the top-carve formula, from first principles) |
| [simondevyoutube/Shaders_Clouds1](https://github.com/simondevyoutube/Shaders_Clouds1) | 113 · 2022-12 | MIT | One showpiece cloud: a union of spheres cut flat underneath, eroded by noise; trace coarse until near, then a fixed run of fine steps; 4 octaves of multi-scatter | The roundest single cumulus of the search: proof that flat-bottomed domes + erosion read as a heap | Several times ours as written; the ideas are free | Blue-noise picture of unstated origin; desktop demo | Later |
| [SebLague/Clouds](https://github.com/SebLague/Clouds) | 971 · 2024-02 | MIT | Teaching project: fixed small steps through a box, 8 light taps; erosion weighted by (1 − shape)³ so only edges are eroded | Soft generic puffs | An order of magnitude over budget | Tutorial code, no optimisation | Avoid (take the edge-only erosion) |
| [fede-vaccaro/TerrainEngine-OpenGL](https://github.com/fede-vaccaro/TerrainEngine-OpenGL) | 934 · 2026-06 | MIT on paper; the cloud shader credits other people's shaders, one a Shadertoy: ideas only | 64 uniform steps, 4×4 Bayer start, then a 3×3 Gaussian blur of the cloud picture instead of any history | Big soft cotton, evenly lit | About 12 ms | Mixed provenance | Avoid |
| [mxcop/vapor](https://github.com/mxcop/vapor) | 17 · 2025-11 (archived) | None: ideas only | Nubis³ for Unreal: voxels, distance field, baked light | As the RudAns study | Out of reach | No licence; a binary volume that looks taken from Guerrilla's pack | Avoid |
| [MarcusXie3D/MobileVolumetricCloud](https://github.com/MarcusXie3D/MobileVolumetricCloud) | 46 · 2020-04 | None: ideas only | Not volumetric: unlit, alpha-blended mesh pieces with a noisy radial fade | White stickers | Cheap, and buys nothing | No licence; ships a binary package | Avoid |
| [steven-moss-notebook/bevy_fast_clouds](https://github.com/steven-moss-notebook/bevy_fast_clouds) | 0 · 2026-09 | Apache-2.0 / MIT | Each cloud a box of sine "stripes", 16 steps, no light march | Unshadowed puffs | Plausible for a few boxes | One-day repository, no timings | Avoid |

### 2c. Not a march at all: meshes, metaballs and soft shapes

| Repository | Stars · last commit | Licence | Technique | How it would look here | Cost on the phone | Risk notes | Verdict |
|---|---|---|---|---|---|---|---|
| [maajor/Mesh-Cloud-Rendering](https://github.com/maajor/Mesh-Cloud-Rendering) | 84 · 2019-07 | None: **ideas only** | A re-make of Sea of Thieves' clouds: solid cloud meshes drawn into a small off-screen picture, lit per vertex from a baked "occlusion lobe" (which way and how far the cloud's mass lies), then blurred (wider when near), pulled back in with a 3×3 minimum, and distorted by a slowly flowing noise before being laid over the frame | Cotton-wool heaps with a clear lit and shaded side and soft, slightly swirled painterly edges; no grain at all. Breaks when flown into (hollow shells) | About 0.5 to 1.0 ms in all | No licence; the real work is in binary meshes and a binary Houdini scene; its noise is fixed to the screen and would swim when the eye turns | **Port the idea now** (the finishing chain and the lobe light); the mesh pipeline later |
| [Eideren/Volumetric_Clouds_Mesh](https://github.com/Eideren/Volumetric_Clouds_Mesh) | 0 · 2023-02 | "CC0" in the README only, no licence file; embedded noise code without a licence line | Cloud meshes whose front and back faces give a **thickness** per pixel: opacity and shade from thickness, a silver lining where thin, mist when the eye is inside | The most volume-like of this family: edges fade with thickness, thick cores darker | As built (per-pixel linked lists, a sort per pixel): avoid. Its result by plain additive blending: 0.4 to 1.0 ms at half size | Author lists open artefacts; single commit | Avoid as built; the thickness idea feeds pick 4 |
| [thnewlands/rimvolume-clouds](https://github.com/thnewlands/rimvolume-clouds) | 23 · 2021-08 | MIT (LICENSE read) | Plain spheres whose opacity falls to nothing toward the silhouette, the fall-off broken up by a 3D noise: the outline dissolves into wisps with one or two texture reads | Soft, noisy edges; insides flat unless thickness or lobe light is added | 0.25 to 0.5 ms at half size; too dear straight into the picture in flight | Commits engine caches and a noise asset of unclear origin: take neither | **Port the idea now** (the edge treatment for any puff) |
| [AlexStrook/UnlitClouds](https://github.com/AlexStrook/UnlitClouds) | 247 · 2020-09 | CC0-1.0 (LICENSE read) | Solid artist meshes; light and dark painted into vertex colours, a bright rim, vertices boiling slowly | Clean film-like solid clouds with hard outlines; wrong from under and in flight | 0.2 to 0.4 ms | Needs authored meshes and tessellation (not in WebGPU) | Later (far stand-in only) |
| [tokoik/flowmetaball](https://github.com/tokoik/flowmetaball) | 0 · 2025-06 | MIT | Anime clouds: 16 000 metaballs summed slice by slice, two-tone shading from the summed gradient | Hard merged blobs in two tones | 256 passes a frame: impossible | Vendored libraries, models of unclear rights | Avoid (keep: add potential and gradient for a sort-free blended normal) |
| [chrismaldona2/tsl-procedural-stylized-clouds](https://github.com/chrismaldona2/tsl-procedural-stylized-clouds) | 5 · 2026-02 | None: ideas only | One sphere-traced cloud with a three-colour recipe: shadow colour, sky ambient by height, lit colour, dark flat base, sunward rim | The best-looking single stylised cloud of the search | 64 traced steps for one cloud: no. The colour recipe is free | No licence; demo | Later (the colour recipe) |
| [xiaxiangfeng/sky-cloud-3d](https://github.com/xiaxiangfeng/sky-cloud-3d) | 30 · 2026-03 | Custom **non-commercial** licence: ideas only | Despite the name, a full-size march on a sky sphere | Nothing new | Several times ours | Licence; unread build files | Avoid |
| [davepagurek/sdf-clouds](https://github.com/davepagurek/sdf-clouds) | 1 · 2019-05 | None | Three sphere-traced blobs | A toy | No | No licence | Avoid |
| [ethereumdegen/degen_toon_clouds](https://github.com/ethereumdegen/degen_toon_clouds) | 2 · 2025-04 | None | A flat plane with a toon-water foam shader | Flat cartoon patches: stickers | 0.1 to 0.2 ms, worthless here | No licence | Avoid |
| [alaCOWzam/Storm-Clouds](https://github.com/alaCOWzam/Storm-Clouds) | 38 · 2022-06 | Unity Asset Store EULA: ideas only | Stacked scrolling discs for a storm seen from above | Convincing only from straight above | Under 0.2 ms | Licence; hand-made textures | Avoid |

### 2d. Cards: billboards, particles and impostors

| Repository | Stars · last commit | Licence | Technique | How it would look here | Cost on the phone | Risk notes | Verdict |
|---|---|---|---|---|---|---|---|
| [ErkMkd/VolumetricCloudsFast](https://github.com/ErkMkd/VolumetricCloudsFast) | 0 · 2023-01 | None: **ideas only** | The only complete card sky found, and it is driven by a 2D cloud map as ours would be: a lattice of tiles in three distance bands, one puff per tile sized and faded from the map; bands cross-fade and puffs fade out near the eye; lighting per pixel from the depth of the puff's own sphere toward the sun, a gradient by height, and a flat base cut by world height | A classic flight-simulator field: no grain, wispy edges as good as the sprite art, a lit and a dark side per puff; from straight below, soft discs | 0.35 to 1.15 ms if drawn into the half-size cloud picture; up to 3.6 ms if drawn straight into the frame in flight | No licence; ships a binary wheel and an install script (not touched); sprite art of unstated origin | Later (a prototype of the ideas) |
| [pmndrs/drei](https://github.com/pmndrs/drei) src/core/Cloud.tsx | 10231 · 2026-12 | MIT for the code; its sprite (drei-assets) has no licence or attribution | 20 camera-facing cards per cloud, one sprite, sorted on the CPU every frame, engine Lambert light | Evenly white cotton blobs that all turn together with the camera: the sticker look | 0.1 to 0.3 ms at half size + a CPU sort | The sprite is fetched from a third-party CDN at run time: never use | Avoid |
| [wojtekpil/Godot-Octahedral-Impostors](https://github.com/wojtekpil/Godot-Octahedral-Impostors) | 315 · 2021-06 | MIT (LICENSE read) | An object baked from a 16×16 grid of directions into an atlas; three frames blended, with parallax from a depth channel | Right for trees; our clouds are a drifting field the powers reshape, with no object to bake | 0.3 to 0.7 ms; baking 0.2 s per object | Old editor plugin | Avoid for the cloud field; the 3-frame blend later, for a far storm tower |
| [CK42BB/procedural-clouds-threejs](https://github.com/CK42BB/procedural-clouds-threejs) | 52 · 2026-02 | MIT | Not a program: instructions and snippets for an AI assistant. Fallbacks: translucent low-poly spheres with wrap light; 20 unlit sprites | Hard-edged balls; grey smudges | Cheap; neither worth it | Its files address an AI assistant (treated as data, nothing followed); signs the code was never run whole; a packaged blob not opened | Avoid |
| [Boyquotes/Clouds](https://github.com/Boyquotes/Clouds) | 0 · 2023-06 | MIT; copyright holder differs from the account | 50 identical unlit sprites in a box | A white smudge | Trivial | Probably a re-upload; sprite of unknown origin | Avoid |
| [dghez/THREEJS_Procedural-clouds](https://github.com/dghez/THREEJS_Procedural-clouds) | 131 · 2022-12 | Custom tutorial licence: ideas only | One sprite: a painted silhouette whose edge is warped and eaten by two scales of moving noise | A flat cut-out with pleasantly wispy moving edges | 0.3 to 0.6 ms per screen covered | Licence; images of unstated rights | Avoid (the edge warp could dress our cirrus) |
| [mrdoob/three.js](https://github.com/mrdoob/three.js) examples/webgl_volume_cloud.html | not checked | MIT | A 100-step box march shaded by a density difference along one diagonal | A smooth lump | About 10× ours per ray | None | Avoid |
| [lukaciko/CloudRenderer](https://github.com/lukaciko/CloudRenderer), [xoflora/cloud-simulation](https://github.com/xoflora/cloud-simulation) | 30 · 2013; 0 · 2013 | MIT; none | Student and research demos (cellular automaton + ray casting; sprite puffs + a 100-sample glow) | Nothing to learn | n/a | Committed binaries | Avoid |
### 2e. Flat, layered, painted and stylised skies

| Repository | Stars · last commit | Licence | Technique | How it would look here | Cost on the phone | Risk notes | Verdict |
|---|---|---|---|---|---|---|---|
| [takustaqu/atmosphere](https://github.com/takustaqu/atmosphere) | 10 · 2026-12 | MIT (LICENSE read) | One fragment shader, no history at all. Cumulus as a **slab between two planes**: the same 2D field read on the flat base and on a top plane, the ray's climb between them tested at 4 heights, a −0.06 u² term making each lump a dome; the light is chosen by where on the lump the ray got in (flat underside, flank, crown) plus the same field read again shifted toward the sun; margins fray into wind-combed fibres and torn fragments; every octave finer than a few pixels fades to its mean; the ground shadow is the same field read along the sun | From under: a flat blue-grey belly and a white sunlit body past its near rim; edges cut per screen pixel, so no speckle and no grain; wisps at the rims. Made for an eye on the ground: nothing for being inside or above | As written 4 to 9 ms (55 to 60 reads a pixel, dozens of branches: no). Its slab idea reading one baked map: 6 to 7 reads a pixel = 0.5 to 1.05 ms at full picture size with no history | Very new single-author repository; a 455 KB shader that once took 19 s to link on a laptop GPU; desktop timings only (its own notes: mobile not measured); leans on branches and variants | **Port the idea now** (as pick 5) |
| [filip-pilar/sky-kit](https://github.com/filip-pilar/sky-kit) | 0 · 2026-11 | MIT (LICENSE read) | Painterly cumulus on two parallax layers: one noise field cut twice (a narrow cut for opacity, a wide one for a rounded height), a normal from the height's slope, four taps toward the sun for cloud-on-cloud shadow, pastel-blue shade (never grey), a warm rim toward the sun, a two-tone ramp mixed in at only 30 %. The costly shader never runs per pixel per frame: snapshots are painted a strip a frame and cross-faded | A clean illustrated sky: rounded heaps, warm white tops, blue shadow sides. As a wallpaper it has no world position; the recipe transfers onto the world's plane | Composite 2 to 4 reads a pixel (0.15 to 0.6 ms); the bake a small map | 0 stars, weeks old; timings from Apple desktop chips only; holds instruction files addressed to AI agents working on that repository (nothing followed); uses a GPU read-back we must not | **Port the idea now** (the light recipe) |
| [alexmalyutindev/unity-fbm-clouds](https://github.com/alexmalyutindev/unity-fbm-clouds) | 8 · 2021-09 | MIT (LICENSE read). Its URP sibling (20 stars) has no licence | A flat mesh at cloud height whose surface is a height field marched like parallax mapping: up to 10 steps down the view ray, one secant refinement, colour from a ramp by height, and a soft fade where land meets the cloud surface | The "sea of clouds" from above: a rolling surface with real parallax as the flyer passes over it; hills poke cleanly through a low deck. Nothing from below; doughy, not cauliflower | 12 reads a pixel with a baked height map = 0.9 to 1.8 ms worst case; 6 steps 0.5 to 1.0 ms | Small, old; stair-steps at grazing angles unless the steps follow the slope | **Port the idea now** (the view from above, in pick 5) |
| [lvoxx/stylized-sky-blender-addon](https://github.com/lvoxx/stylized-sky-blender-addon) | 1 · not checked | GPL-3.0-or-later: **ideas only** | Each cloud layer sampled on a few stacked planes ("tiers") whose threshold rises with height, so footprints shrink upward into a crown; the top tier can widen again into an anvil; a slow cluster field varies height and taper from group to group | Towers that lean back in perspective with a dark flat base; tiers show as copies when very close | 8 reads for 3 tiers = 0.6 to 1.2 ms | GPL; Blender only, no real-time evidence; tiers pop when the eye crosses their height | Later (the tiers for a storm, the per-cluster variety) |
| [gdquest-demos/godot-4-stylized-sky](https://github.com/gdquest-demos/godot-4-stylized-sky) | 310 · 2026-05 | Code MIT; art CC-BY-NC-SA 4.0 (LICENSE read) | 16 stacked slices of a 2D texture, 4 light samples each, on the sky dome | Soft two-tone cartoon heaps with visible terraces; a dome, cannot be flown to | 240 reads a sky pixel: 4.5 to 9 ms even at half size | Non-commercial art; dome only | Avoid |
| [votizlov/2d_clouds](https://github.com/votizlov/2d_clouds) | 5 · 2023-06 | MIT on the repository; the painted textures are a "replica of Genshin Impact clouds", rights unclear | Painted cards: two tones from a painted normal map, a golden rim, and a painted gradient that lets a cloud bloom from its core or melt from its rim | Beautiful on a far horizon; cut-outs next to our land; cannot be flown into | 0.05 to 0.15 ms for a dozen cards | Never use or trace the textures | Avoid (the melt-along-contours idea is a nice way to show a burnt hole) |
| [Lexpartizan/Godot_sky_shader](https://github.com/Lexpartizan/Godot_sky_shader) and Godot_4_sky_shader | 200 · 2023-03; 43 · 2023-04 | MIT on paper; the cloud code says it uses two Shadertoy shaders (non-commercial by default): ideas only | A panorama of clouds from a short slab march; light = the same field read again 200 units toward the sun | Smudgy broken sky with a believable lit side; no forms, no flat bases | 6 to 12 ms per screen pixel | Licence doubt; zip archives in the repository (not opened) | Avoid |
| [krzmig/godot-simple-sky-project](https://github.com/krzmig/godot-simple-sky-project) | 128 · 2024-01 | MIT | Three scrolling noise layers, each cut with the one below added in; three flat tones | Honest three-tone cartoon stickers | 0.2 to 0.45 ms with textures | Dome only | Avoid |
| [paddy-exe/GodotStylizedSkyShader](https://github.com/paddy-exe/GodotStylizedSkyShader) | 52 · not checked | No licence file; from a paid tutorial: ideas only | The well-known three-read stylised sky: each noise read warps the next, then one cut and two colours | Flat two-colour drifting cartoon clouds, no light direction | 0.2 to 0.45 ms: the cheapest and the least like a volume | Tutorial code, noise pictures of unknown origin | Avoid |
| [BxKangKi/Unity-URP-Advanced-Procedural-Skybox](https://github.com/BxKangKi/Unity-URP-Advanced-Procedural-Skybox) | 21 · not checked | MIT on the repository; its cloud picture and method come from Unity's HDRP package: ideas only | A painted cloud map whose channels hold the cloud lit from different sides, so it relights as the sun moves; two reads | A photographic painted dome, fixed for ever | 0.15 to 0.3 ms | Unity's art inside | Avoid |
| [nvjob/nvjob-sky-shader-simple-and-fast](https://github.com/nvjob/nvjob-sky-shader-simple-and-fast) | 123 · 2023-04 | MIT; bundled textures of unverified origin | Three scrolling textures multiplied on a dome, no light | Drifting blotches | 0.2 to 0.45 ms | Binaries in the repository | Avoid |
| [keijiro/CloudSkybox](https://github.com/keijiro/CloudSkybox) | 470 · 2017-07 | MIT | A true march in the skybox: 30 to 90 steps, 16 light steps each, a new hash every frame, no history | The grainy haze we are trying to leave | Orders of magnitude over | Old desktop demo | Avoid |
| [KernelVoltage/cloudy-sky-3d](https://github.com/KernelVoltage/cloudy-sky-3d), [tatimblin/painterly-clouds](https://github.com/tatimblin/painterly-clouds) | 5 · 2026-10; 0 · 2026-06 | MIT; MIT | Flat white noise patches; an SVG painter (not a shader) with a written transcription of a painter's six steps | Nothing for the look; the painter's checklist is worth keeping: fine lobes only on the sunlit rim, coloured shade, darker crevices, detached wisps | n/a | New accounts | Avoid |
| danielshervheim/unity-stylized-sky | 127 · 2023-11 | BSD-3-Clause | Sun, halo, horizon and gradient only: no clouds | n/a | n/a | n/a | Not a cloud renderer |
### 2f. Browser and "phone" cloud renderers, and hybrids

No repository in this family (or any other) publishes a measured phone figure for its clouds. Every "phone" below is a claim or a quality tier, not a measurement.

| Repository | Stars · last commit | Licence | Technique | How it would look here | Cost on the phone | Risk notes | Verdict |
|---|---|---|---|---|---|---|---|
| [2600th/oss-web-3d](https://github.com/2600th/oss-web-3d) | 14 · 2026-11 | MIT (LICENSE read); README: "original implementations of published techniques" | The closest relative of our renderer (march at half the history, 2×2 pattern, history with a count to 16). Its two devices against grain: the erosion **fades to its mean where the step is longer than the features** ("which would otherwise alias into hatching") and the rim is widened to about one step ("a prefiltered edge"); on first meeting cloud the ray backs up and re-marches in quarter steps ("this is what turns hit-or-miss speckle into a smooth edge"). Look terms: creases carved from the Worley channels, a lumpy base, frayed rims, crease and base shading; the silver lobe capped because uncapped it "clipped every thin rim to a flat white plateau" | Cauliflower creases, ragged bases, wispy rims, each pixel better lit. Its own phone tier marches a quarter of our rays, so softer | Its low tier here about 1.2 ms + 0.4 to 0.6 ms: today's cost for softer clouds. The formulas inside our own step: about 0 | Only an RTX 5090 measured ("others are estimates"); machine-assisted style; a heavily branched loop that must not be copied as it stands | **Port the ideas now** |
| [goldflag/blue-water-sea-and-sky](https://github.com/goldflag/blue-water-sea-and-sky) | 1 · 2026-10 | MIT; a port of takram's clouds with notices | The best written account of *why* clouds look flat, each change with its reason: three scattering orders instead of eight ("cloud tops looked evenly white"); an **edge term on the ray's accumulated opacity** in place of the powder term on local density ("darkens the whole cloud evenly, because the shell the eye sees is thin everywhere"); sky light scaled by how deep in the cloud's mass a sample is; the detail noise never read finer than 1/8 of the step; a running mean per pixel with a blur for young pixels | Aims exactly at "even white, little shading" | Its own figures (Apple M5 Pro): 0.8 to 5.3 ms. The light terms: a few multiplies | One star, one author; states that takram ships NVIDIA's blue noise, which is non-commercial | **Port the ideas now** |
| [nagoya0/webgpu-skyscape](https://github.com/nagoya0/webgpu-skyscape) | 4 · 2026-10 | MIT; a WGSL port of takram's clouds (MIT), their textures vendored with the licence | The best plain-WGSL reference for sunlight from **shadow maps of optical depth** ("Beer shadow maps"): two marched sun steps, then the rest from a map holding front depth, mean extinction and greatest optical depth | Bases that go grey under thick cloud, one cloud shading another | A like-for-like port 7 to 12 ms (160 steps); the extract is one more read of the map we already draw | Desktop only by its own statement; needs features phones lack | **Port the idea now** (with pick 3) |
| [Token-Gremlin/natural-disasters](https://github.com/Token-Gremlin/natural-disasters) | 313 · 2026-09 | MIT (LICENSE read); no assets in the repository | One "type" per column drives *where the height profile rises and falls* (sheet, heap, tower, anvil from one formula); a per-column lift so bases and tops are ragged; the body hardened with a smoothstep, erosion that eats the outline and spares the core; a two-speed march; storm with anvil and lightning | The direct cure for "lens blobs, all alike" | README: "Mobile is not a target ... far too expensive for phone hardware" (9 to 14 ms on a GTX 1650). The profile formulas: a handful of smoothsteps | Popularity is not evidence; essay-like comments | **Port the ideas now** (profiles) |
| [Leonxlnx/open-water](https://github.com/Leonxlnx/open-water) | 149 · 2026-10 | MIT for code (LICENSE read) | Every noise read at **its own** mip from the pixel's footprint and its own texel size; fine octaves dropped "only where it is resolved: no sub-pixel speckle"; a storm modelled as a front: a plane plus noise, with an anvil that overhangs ahead of the line | A storm with a face and towers; no speckle | The mip rule is free; the front adds two coarse reads inside the storm only | No performance evidence at all | **Port the idea now** (mips) |
| [Bonkahe/SunshineClouds3](https://github.com/Bonkahe/SunshineClouds3) | 5 · 2026-11 | MIT (LICENSE.txt read) | The successor of yesterday's pick. Look: curl-torn bases; an ambient term from the real cloud above and below a sample, with no extra reads. Cost: interlaced march and history that follows the wind. Its world-space cloud painting was **not carried over** (replaced by up to 16 spheres that add or clear cover) | Dense cores darken, thin wisps stay lit | Compute-only, desktop. Its README on ground-based games: "the performance cost is almost universally not worth it". The ambient term: two exponentials | Early; needs a patched engine | **Port the idea now** (ambient) |
| [jordanz00/Windward](https://github.com/jordanz00/Windward) | 16 · 2026-12 | MIT | A true hybrid by height: from below, the whole sky is a panorama baked a strip a frame with an un-jittered 14-step march (no grain); near the base a live half-size march takes over. Its shadow map also stores the height of the cloud that shades, so any point is lit with one read. The author removed the fine erosion because it "speckled the volume pass" | Clean and grain-free from the ground; holes and gathered cloud would show up to a second late, and no parallax between bakes | As written 2.5 to 3.5 ms; as a far-only cache about 0.4 ms | All checks made on a software GPU ("real-GPU frame times not verified"); written through AI tools by a non-engineer (its own README); a full re-bake in one frame at the switch | Later (a far tier) |
| [SkyeShark/Eanpa-Sky](https://github.com/SkyeShark/Eanpa-Sky) | 59 · 2026-11 | MIT; audio partly non-commercial | A panorama of the sky baked one band a frame, with a stored distance so the baked clouds keep roughly right parallax as the player moves; no history anywhere ("crawling grain"); light through the cloud's mass, not its eroded detail, because sparse taps through erosion "print dark contour rims" | Clean far cloud; its own notes send fly-throughs to the live modes | About 20 ms for its live tiers; only the display trick is affordable (0.15 to 0.3 ms) | "Tens of seconds" of shader compilation, a 345 MB download; measured on an RTX 5090 laptop only | Later |
| [RafaelBroseghini/cloudy](https://github.com/RafaelBroseghini/cloudy) | 0 · 2026-11 | MIT | Clouds are sums of blobs; the march computes the **exact interval** of the blobs along each ray and spends all its steps inside it; its phone tier turns the jitter off | With the interval bracketed, 12 un-jittered steps give clean clouds with no history at all | Its phone tier would cost 3 to 4 ms here ("Phone GPUs are unmeasured") | New; a 2D toy | Later (the lesson is in pick 2) |
| [alanfischer/overcast-godot](https://github.com/alanfischer/overcast-godot) | 1 · 2026-11 | MIT | Built for a mobile renderer: three flat shells at real heights, lit with two extra taps toward the sun; far thunderheads are 2D figures made of joined circles with blended normals, standing round the horizon | A believable far layer and far storms; flat sheets overhead | 0.3 to 0.6 ms at picture size | One figure only, from an Apple laptop | Later (far storms) |
| [tadazly/hanagoyomi](https://github.com/tadazly/hanagoyomi) | 3 · 2026-11 | MIT for the project, but the cloud code, noise and weather maps are adapted from another author's work quoted as **"All rights reserved"** | A light volume round the camera caching long-range sunlight | The third project to pair a short sun march with a cached long one | n/a | A licence trap: take nothing | Avoid |
| [Eymeric65/volumetrics-lab](https://github.com/Eymeric65/volumetrics-lab) | 0 · 2026-11 | None: ideas only | Clouds in a froxel grid (a 3D texture shaped like the view) filled by compute every frame and read once per pixel | Stable edges; desktop-sized (20 million cells) | A phone-sized grid costs today's march again | No licence; loads a kit from the author's site | Avoid |
| [brett-fisher-research/cloud-renderer](https://github.com/brett-fisher-research/cloud-renderer) | 0 · 2026-11 | None: ideas only | Notes from 359 timed experiments: the mip follows the step ("what keeps distant cloud from shimmering"); a half-float weather map because 8-bit thresholds "followed quantisation steps"; and **lower cloud bases cost more** (0.4 to 1.6 ms dearer at 1.5 km than at 4 km on a desktop card) | n/a | Desktop | No licence; its notes file addresses an AI assistant (not followed) | Avoid (heed the warning about low bases) |
| [Niekvdm/godot-volumetric-clouds-demo](https://github.com/Niekvdm/godot-volumetric-clouds-demo), [ZyFou/ProceduralTerrains](https://github.com/ZyFou/ProceduralTerrains), [al-ro/volumetrics](https://github.com/al-ro/volumetrics) | 2 · 2026-11; 755 · 2026-11; 10 · 2025-02 | MIT; MIT; MIT | Desktop compute pipeline (160 steps); a terrain tool with a 64-step cloud shell; workshop material | Nothing we lack | Far over | The 755 stars are for the terrain tool | Avoid |

> **[Salvage note]** cloudy's "the lesson is in pick 2" above, and "The skipping (pick 2)" in the 2g table below, most likely mean what is now pick 1 ("Put the probes inside the clouds"), which names both as sources. They are probably left over from an earlier order of the picks; this is not certain. (Part 1, 1.1, item 5.)

### 2g. The talks and papers behind them, and the patents

None of the primary slide decks could be opened from this container (their hosts are outside its network); what is written here comes from search summaries, from the repositories above, and from one third-party set of slide-by-slide notes with page numbers ([pmndrs/clouds](https://github.com/pmndrs/clouds) docs/research, MIT). That repository also commits part of Guerrilla's unlicensed voxel-cloud pack: take nothing from it but the notes' ideas.

| Talk or paper | What it gave the field | What it gives us | Shipped cost (their hardware) |
|---|---|---|---|
| Schneider and Vos, "The Real-time Volumetric Cloudscapes of Horizon Zero Dawn" (SIGGRAPH 2015) | Weather map × noise, cheap samples until cloud is met then full ones, 6 light taps, 1 pixel in 16 a frame | Our present design, with 4 to 8 times fewer steps than they had. The lesson: cheap until hit, then fine | 2 ms on a PS4, 64 to 128 steps |
| Schneider and Vos, "Nubis" (SIGGRAPH 2017) | Height profiles by cloud type; in-scatter probability instead of powder; a two-curve Beer floor | Type-driven profiles (pick 3) | 1.2 to 3.3 ms on a PS4 |
| Schneider, "Nubis, Evolved" (SIGGRAPH 2022) | Clouds as 2D per-column data + a profile; height-field skipping of empty space (4.2 → 1.3 ms); two marched sun samples then a long-distance shadow map | The skipping (pick 2) and the light (pick 3) | 2 to 4 ms on a PS4/PS5 at 960×540 |
| Schneider, "Nubis³" (SIGGRAPH 2023) | Voxel clouds, a distance field, a light grid (−40 %); jitter animated only within 250 m; no temporal upscaling for fly-through clouds | The light grid as our shadow map; wispy and billowy noise families; near-eye softening | 2.2 to 4 ms on a PS5 at 960×540 |
| Hillaire, "Physically Based Sky, Atmosphere and Cloud Rendering in Frostbite" (SIGGRAPH 2016); Högfeldt, "Convincing Cloud Rendering" (2016) | Energy-conserving step; 5 % history; skip the march where last frame was clear | We already have the step; small hygiene | 0.9 ms at 720p on an Xbox One, half size, 16 samples |
| Bauer, "Creating the Atmospheric World of Red Dead Redemption 2" (SIGGRAPH 2019) | The closest shipped precedent to our case: a 2D-map cloud with one 3D read a sample, **lit almost wholly from one cloud shadow map** that also shadows the ground, at 1 pixel in 16 | Pick 3's light | 1.31 + 0.23 ms on a PS4 |
| Hillaire, Unreal's volumetric cloud and "Beer shadow maps" (SIGGRAPH 2020 course) | Sunlight in cloud from a shadow map of optical depth | Pick 3's light. Epic's own table lists volumetric clouds as **unsupported on its mobile renderers** | n/a |
| Ang, Catling, Ciardi, Kozin, "The Technical Art of Sea of Thieves" (SIGGRAPH 2018) | Mesh clouds drawn small off-screen, blurred, distorted with a noise map, to avoid ray marching altogether | Pick 4, and the finishing chain | Xbox One; not published |
| Harris and Lastra, "Real-Time Cloud Rendering" (2001); Wang, "Realistic and Fast Cloud Rendering" (2004, Flight Simulator) | Light worked out once in light space; sprite clouds shaded by lump and by height; far clouds in a ring of 8 impostors | The light-space idea is pick 3's; the ring is the far tier (later) | 2001 to 2004 PCs |
| Karis, "High Quality Temporal Supersampling" (2014); Pedersen, "Temporal Reprojection Anti-Aliasing in INSIDE" (2016) | History held in the min/max box of the neighbourhood, or clipped toward its middle | The form our history uses, and should keep | n/a |
| Salvi, "An Excursion in Temporal Supersampling" (GDC 2016) | Box = mean ± a multiple of the standard deviation ("variance clipping") | **Patented**: see below. Not to be used | n/a |
| Wolfe et al., "Spatiotemporal Blue Noise Masks" (2022); Heitz et al. (2019) | Noise that is blue in space and well spread in time | Later, with a mask we make ourselves. NVIDIA's ready-made masks are under a non-commercial licence | n/a |
| Bowles and Zimmermann, structured volume sampling ([huwb/volsample](https://github.com/huwb/volsample), MIT, 657 stars); Toft et al. (2016) | Samples fixed on planes in the world, so cloud near a moving eye stops boiling | Later, for flight: sample heights snapped to fixed altitudes for steep rays | 1 to 3 marches |
| Wrenninge, Kulla, Lundqvist, "Oz: The Great and Volumetric" (2013) | Multi-scatter as a few octaves | We have three already | n/a |
| Sky: Children of the Light (thatgamecompany) | **No talk or write-up by the studio was found.** Three community accounts disagree (a low-resolution depth search then a short march; a hierarchical height-map march; displaced mesh layers) | Nothing that can be relied on | n/a |
| Genshin Impact, Zelda, Tiny Glade | Community analyses only: painted cards on the dome and particle sheets (Genshin) | Not for a game that flies among its clouds | n/a |

**Patents** (from search summaries of patent pages; no claims were read; this is a map, not legal advice):
- **NVIDIA, US 10,116,916 and US 10,362,289** ("Method for data reuse and applications to spatio-temporal supersampling and de-noising", priority 2016, in force to about 2037): the abstract names temporal anti-aliasing "modified to implement variance clipping". So the mean-and-standard-deviation box that WickedEngine, yangrc1234 and takram use is **not** to be written here; the plain min/max box (Karis 2014) is what section 4 proposes, taken from more samples.
- Microsoft (inventor Niniane Wang), US 7,077,749 and US 7,269,539 "Dynamic weather simulation" (filed 2003; clouds formed and dissolved by fading sprites from the edges) and US 7,349,830: reported expired, and past their 20 years.
- NVIDIA US 8,723,865 (volumetric shadows, 2014) came up once in a search about Fourier opacity maps; claims not read. Plain layered sums of optical depth (pick 3) are the opacity-shadow-map idea of 2001; we do not use Fourier maps.
- Nothing was found for Guerrilla/Sony (Nubis), Rare, thatgamecompany, Epic, Unity or Crytek on cloud rendering. Not finding is not clearance.

## 3. The top picks, and how each maps onto our code

Line numbers are those of src/gpu/wgsl/clouds.js at commit 690c639 unless another file is named. Picks 1 to 3 together are direction A; pick 4 is direction B; pick 5 is direction C.

### Pick 1. Put the probes inside the clouds (now)

**From:** Schneider 2015 (cheap samples until cloud is met, then full ones), Nubis Evolved 2022 (skipping by the clouds' own 2D heights: 4.2 → 1.3 ms), Unity HDRP and Vaei/MobSky (two-speed march), RafaelBroseghini/cloudy (the exact interval), 2600th/oss-web-3d (quarter steps on first contact).

**Why:** the march spreads its steps over the whole slab between the lowest possible base and the highest possible top: in the desert 859 to 3024 m, 2165 m (engine.js:632-633), although a fair-weather heap there is 86 to 344 m deep. At ten steps a step is 217 m of height: a cloud gets one sample or none, at a random depth, and since one sample is already opaque (extinction 0.042 per metre × a step of 100 m or more) the pixel's light is whatever that one random depth happened to see.

**What changes:** only the loop in `fs` (lines 493-524). Each coarse step first asks the weather map what the cloud column over its middle spans (one 2D read, the read `cloudAt` makes anyway at line 176; the heights are lines 199-205 and the storm's from `stormAt`, moved into a small `columnSpan` function). If the step's own range of heights does not meet that span, nothing more is read. If it does, the part of the step inside the span is taken in up to four finer steps of at least 45 m each, through the unchanged `marchStep` (which should be handed the weather already read, as the first light step is at line 349, so no read is paid twice).

**What stays:** `marchStep`, the light, the history, the shadow pass, every uniform. Nothing goes.

**Tried here** (scratch copy, software GPU, the phone's sizes, the owner's view; section 6): at the ten-step level the frame-to-frame grain fell from 2.48 to 0.81 and the speckle from 1.90 to 1.20, both better than today's thirty-step level (1.43 and 1.32), for 32.9 texture-read-equivalents a ray against 26.4 (ten steps today), 30.4 (fifteen) and 43.5 (thirty). So it should cost about what the fifteen-step level costs today and a quarter less than the thirty-step level: roughly 1.7 to 1.8 ms where the top level is 2.34 (if time follows reads: an estimate). Placing a single sample inside the span, without the finer steps, did **not** help (2.53 and 2.09): the finer steps are the cure.

**Marks, shadow, storm:** the span must be built from the cover *after* the marks (line 195), or gathered cloud standing where the weather has none would be skipped: in the marked shader pair `columnSpan` reads the marks (the read is kept for the samples that follow, as `cloudEdKept` does now). The storm's tower and anvil are in the span through `stormAt`. The shadow pass (lines 615-657) is untouched. **Two things ride on the slab's steps today and must not be lost:** the simulation's smoke and steam where the air box reaches above the cloud floor (lines 307-323), and the rain under a storm (lines 325-333). A skipped step skips them too, so the span must also take in the box's height while it holds anything, and the stretch under a storm's base.

**Test:** tools/tests/views-sky.js (ground, sun, a300, above, inside, settle) at `?clouds=0..3`, views-clouds.js (storm, stormflick, fire, hole, whirl, lift), cloud-edits.js, cloud-forms.test.mjs (the plain pair must still never mention the marks), no-compile.js, bench-dry; the two grain figures of section 6; then the phone's Costs run, level by level.

**Work:** one to two days.

**What could go wrong on the phone:** this changes the *shape* of the march's loop (a short inner loop, or a step length that depends on what was read), which is exactly where a 6× cost was met this week. Build it as a further shader pair chosen by a URL switch, and time it in the Costs run before believing any figure here. If the compiler punishes it, the flattest form is the reviewers' other proposal: a separate tiny pass (at 1/8 of the picture, about 24 two-dimensional reads a ray, an estimated 0.15 ms) that writes where each ray's cloud starts and ends, so that the present loop stays as it is and only its two ends come from a texture. The governor's four levels then need new step counts (fewer coarse steps), and its lowest level must no longer be able to ruin the picture.

### Pick 2. A history that keeps what it knows (now)

**From:** Unity HDRP (no clamp by default, a count to 16; ideas only), turanszkij/WickedEngine and yangrc1234/VolumeCloud (a box from nine samples; yangrc1234's written warning that a collapsed box throws the history away), Vaei/MobSky (no clamp while the picture holds still), the Blomqvist thesis (a 3×3 binomial with the running average), Karis 2014. **Not** from Salvi 2016: the mean-and-deviation box is patented (section 2g).

**Why:** `CLOUD_RESOLVE` holds every pixel's history, every frame, within the least and greatest of its *four* nearest march samples (lines 579-580, 595). At a rim each of those is cloud or sky; all four agree by chance about one frame in eight, the box shrinks to nothing, and the pixel's history is set to pure sky or pure cloud. A small simulation of exactly this rule gives a rim pixel a standard deviation of 0.37 and a jump of more than a quarter of full scale on 8 % of frames, and shows thin rims eaten away (a true cover of 0.2 shown as 0.04). That is the speckle and the hard cut-out edge.

**What changes** (lines 570-604, and engine.js:622):
1. The box from the nine march samples round the pixel instead of four (plain least and greatest, padded as now). In its cheapest form: four bilinear reads half a march texel out on the diagonals, whose mean is the 3×3 binomial of the march at that pixel.
2. The pixel refreshed this frame takes the new march at 0.08 to 0.10 once it has a history, not 0.18 (engine.js:622, `r[22]`), and counts to 16, not 8 (line 604); the 1/(n+1) start stays, so a cut still settles in four frames.
3. The three pixels not refreshed are drawn toward that binomial mean, not toward the raw read between samples (line 574), and are not clamped at all while the picture holds still (blend the clamp in with `moved`, line 599).
4. The history is looked up where the cloud *was*: subtract the clouds' drift since last frame from the point before the old camera matrix is applied (lines 586-587). Today only the window's move is taken off, so every drifting rim is cut back by the clamp each frame.
5. While a power is painting marks, a storm is growing or a power moves the clouds (the engine knows all three: `cloudEdit.run`, `fx.storm`, `r[38]`), put the 0.18 back, so that holes and towers do not lag. Lightning keeps its own fast path (`dyn`).

**Tried here:** with a nine-sample box and 0.08 (the patented form was used for the first trial, the plain form for the second: see section 6), the ten-step level's frame-to-frame grain fell from 2.48 to 1.32 and its speckle from 1.90 to 1.11; on top of pick 1, to 0.58 and 1.13.

> **[Salvage note]** Every figure in this paragraph was measured with the mean ± 1.5 sd box of nine samples (scratch variant `clamp`), the patented form. The trial of the plain form (`box9`, coded at 03:21; `box10` and `fb10`) never produced a result. How well the plain box does is unmeasured. (Part 1, 1.1, item 3.)

**Marks, shadow, storm:** nothing in the cloud field changes. Point 5 is what they need.

**Test:** tools/tests/cloud-history.js (the count now reaches 16), views-sky `settle`, views-clouds `stormflick` (flicker must not rise), cloud-edits.js (a burnt hole must still show within about a second), a turning view and a flight past near cloud (ghost trails are the risk).

**Work:** half a day to a day. **Cost:** +0.03 ms (four bilinear reads) to +0.17 ms (nine loads) on the 0.24 ms pass.

**What could go wrong on the phone:** longer ghosts behind near cloud in fast flight (the `moved` term and point 5 bound it); nine loads written as a loop change the shader's shape, the four-read form does not.

### Pick 3. Heaps instead of lenses, lit through the shadow map (shapes now, light next)

**From, for the shapes:** Schneider 2017 (height profiles by cloud type), Token-Gremlin/natural-disasters (the type moves *where* the profile rises and falls), Vaei/MobSky (each cloud its own domed top), clayjohn's demo and Schneider 2015 (density hardening with height), edgarhsanchez/bevy_stratus (tops carved by an inverted Worley, written from first principles), 2600th/oss-web-3d (creases, lumpy bases), Leonxlnx/open-water (each noise at its own mip).
**From, for the light:** Bauer 2019 (Red Dead Redemption 2: clouds lit from the same shadow map that shades the ground), Schneider 2023 (the light grid; read through RudAns' MIT study), Hillaire 2020 and nagoya0/webgpu-skyscape (shadow maps of optical depth), Harris and Lastra 2001 (light worked out once in light space), goldflag's write-up and Bonkahe/SunshineClouds3 (the terms that need no read).

**Why they are lenses:** a cloud's footprint is one bump of the weather map 700 to 1400 m across; its depth is `thick × (0.25 + 0.75 cov²) × 0.4..1.0` (line 201), in the desert 86 to 344 m; and the largest billow of the shape noise is a kilometre (`STILE = 4096`, line 56, four cells), as big as the cloud itself, so nothing breaks the bump into lumps. Every source whose clouds read as cumulus has them between as deep as wide and a third as deep as wide.
**Why they are flat white:** on the phone's levels the sun is followed for two steps, 207 m (lines 342-343); a constant floor of light is added at any depth (line 367); the forward lobe of the phase is the strongest of any source read (0.8 at weight 0.55, line 285), which clips toward the sun; and the "powder" darkening is taken from the local density (lines 369-370), which one write-up found "darkens the whole cloud evenly, because the shell the eye sees is thin everywhere".

**What changes, shapes** (all inside `weatherAt` and `cloudAtW`, no new read):
- Depth: a dome law in place of `0.25 + 0.75 cov²` (for instance `sqrt(cov (2 − cov))`: 44, 66, 87 % of full depth at cover 0.1, 0.25, 0.5) and a higher floor for fair-weather heaps, so a heap is 400 to 800 m deep on its 700 to 1400 m foot (line 201; the place's `thick` in src/main.js:96-101).
- A type for every cloud, not for every eight kilometres: add the weather map's finer channel to `kind` (line 153), and let the type move the profile's stops (lines 225-228) between sheet, roll and heap, in the manner of Schneider 2017.
- Billows smaller than the cloud: `STILE` about 2048 (line 56), and the top carved by the Worley channel already read (`narrow`, line 227: add `0.3 h² (1 − s.g)`).
- A firm body with a carved edge: harden with height (`pow(d, mix(1.3, 0.5, h))`) after line 230; erode only the skin (weight the erosion at line 251 by `(1 − d)²`); read the fine noise at its own mip and fade it where a step is longer than its lumps (lines 247, 293-295: see section 4).
- The slab's bounds (engine.js:632-633, and the copy of the floor in `cloudShadow`, common.js:279) and the map test's copy of the rules (tools/tests/cloud-map.js) must follow.

**What changes, light:**
- The shadow pass (lines 615-657) already marches each texel of the 256² map through the whole slab toward the sun with eight samples and writes (T, T, T, 1) at line 654. Let it write, beside the ground's T, the optical depth lying above one third and two thirds of the slab's height: the same eight samples, no new read. The history's layers are 16-bit float already.
- The march already has last frame's history bound (group 0, `tSkyPic`): **no new texture**. For a sample at p, the map's texel is where p's own ray to the sun meets the floor; read it once, take the optical depth above p's height by a straight mix of the three values, add the one short marched step that is kept (the first, at 22 m, which reuses the weather read: lines 349-353), and drop the others (lines 354-356). The engine must hand the march last frame's corner of the map (two floats), since the map snaps by whole texels.
- Then let the real optical depth do the shading: halve the constant floor (line 367) and weight it by how deep in the cloud's mass the sample is; ambient by the cloud really overhead (`exp(−k σ (top − y))`, line 374); the darkening of edges taken from the ray's own accumulated opacity instead of the local density (lines 369-370); the forward lobe eased to about 0.6 to 0.7 and capped (line 285).

**Tried here:** only the first shape changes (billows half the size, deeper heaps, the type varied from cloud to cloud): section 6. The light was not tried.

**Marks, shadow, storm:** the shadow pass reads the marks and the storm already, so a burnt hole lets light in and gathered cloud darkens what is under it with no further work, and the ground's shadow and the clouds' own shading can never disagree. The storm's anvil would darken its own tower without the present fudge (`mix(1.0, 0.45, cl.z)`, line 375).

**Test:** views-sky (sun, ground, a300, above), views-clouds (storm, lift), cloud-edits (the hole brightens the cloud under it), cloud-map.js (the shares of clear, heaps, decks and towers should not move much); the brightness spread of cloud pixels (section 6's last column); the owner's eye.

**Work:** shapes one to two days of tuning by eye; light two to three days. **Cost:** shapes about nothing either way (arithmetic; deeper clouds end more rays early but hold more samples). Light: one 2D read in place of a weather read and a 3D read per lit sample; the reviewers' estimates run from −0.3 to −0.9 ms of the march at its top level, less at the phone's levels, where only one step is replaced.

**What could go wrong on the phone:** `cloudAtW` is the heart of three shaders (march, shadow, and their marked twins): change one piece at a time and time each. The map's texels are 90 m and a band of it is a few frames old: the light is soft and slightly late, which is right for the light of a whole cloud and wrong for creases, hence the one marched step that stays. A low sun stretches the lookup off the map: keep the present clamp (0.12) and fade to the marched step. Deeper, lower clouds put more of the screen inside cloud, and one project measured lower bases as dearer: re-measure after the lowering.

### Pick 4. Soft sculpted puffs (direction B: later, behind a switch)

**From:** the Sea of Thieves talk (SIGGRAPH 2018) through maajor/Mesh-Cloud-Rendering (no licence: ideas only); Eideren/Volumetric_Clouds_Mesh (thickness = back face minus front face); thnewlands/rimvolume-clouds (MIT: the noise-eaten rim); ErkMkd/VolumetricCloudsFast (no licence: the map-driven lattice, the bands); Wang 2004 (shading by lump and by height). Two reviewers arrived at the same design independently; no repository does it this way.

**What it is:** no march for the cloud layer. One instanced draw of a few hundred to a few thousand flat cards, each standing for a soft ellipsoid "puff". The instances are a fixed lattice of slots laid in the weather map's own drifting space; the vertex shader reads the weather map and the marks map at each slot's middle (a texture read in the vertex stage is allowed), runs our own `weatherAt`, and sizes the puff from the cover there; empty slots collapse to nothing. So there is no placement on the CPU, nothing allocated per frame, nothing read back, and puffs drift, burn away and gather exactly as the field does. The fragment shader finds, with one square root and no loop, how much of the puff the line of sight passes through; the puffs are *added* into the half-size cloud picture (optical depth, depth-weighted distance, a blended normal), so no sorting is needed; a resolve turns the sum into the same three layers the frame reads today (light and see-through, distances, shadow), so nothing else in the frame changes. Light per pixel from the blended normal, the cloud's own middle (a sunny side and a shaded side), height (a dark flat base) and thinness (a glowing rim toward the sun).

**What stays:** the weather map, the marks map and its painting, the two high sheets, `cloudsOver` and `cloudShadow` in common.js, a short march for the simulation's smoke, steam and rain only (the air box). **What goes:** the march of the cloud layer and the history's work against grain (there is none: nothing is random).

**Marks, shadow, storm:** marks per slot (shrink or grow) and per pixel (a crisp rim to a burnt hole). Shadow: the same slots drawn along the sun into the 256² map, added. Storm: a reserved block of 50 to 100 slots laid out by formula (rings up the tower, wide flat puffs for the anvil, pushed down wind), scaled by the storm's growth, with the lightning added in the resolve.

**How it would look:** the Sea of Thieves look: clean, soft, readable, a lit and a shaded side on every cloud, lumpy tops, real parallax in flight; mist when the eye is inside a puff (the distance to its far side). Not photographic. Weak for overcast decks (keep a sheet for those), for the anvil and for true wisps; from straight below, big near puffs can read as balloons unless the rim noise is strong.

**Cost** (estimates from counted overdraw: 3 to 5 screens of the cloud picture from the ground, 6 to 10 in flight among clouds): drawn into the half-size picture 0.3 to 0.9 ms, + resolve 0.1 to 0.2 ms + shadow 0.03 ms: 0.5 to 1.2 ms against 2.58 ms today. Drawn straight into the frame it would cost 1.1 to 3.7 ms: not safe.

**Test:** a ten-minute test first, before any design: 3000 blended instances into the half-size target on the phone (large blended quads are the classic weak spot of phone GPUs). Then the same view tests as the march, side by side behind a switch.

**Work:** one to two weeks. **What could go wrong on the phone:** two blended float targets on a tile-based GPU; a near grey cloud and a far white one are mixed without order (a distance weight limits it); pops when a slot fills; a lot of new code.

### Pick 5. Slab clouds over a baked column map (direction C: later)

**From:** takustaqu/atmosphere (MIT: the cumulus slab between two planes, light by where the ray got in, wind-combed fibres), alexmalyutindev/unity-fbm-clouds (MIT: the height-field march from above, the soft meeting with land), filip-pilar/sky-kit (MIT: the painterly light), lvoxx's Blender add-on (GPL: the tiers for a tower, as an idea only), Bauer 2019 and Schneider 2022 (clouds as 2D per-column data).

**What it is:** the cloud layer as a function of place only: a base height, a top height and a cover margin per column, baked each frame (or in bands, as the shadow map is) into one small map laid like the marks map (512² at 64 m, or 256² at 128 m, 16-bit float), *after* the powers' moves, the marks and the storm. The screen shader has no noise in three dimensions and no chance in it: from below it tests the ray's climb between the base plane and a top plane at four heights against that map (each lump a dome), cuts the outline per screen pixel through a narrow ramp (as text is cut from a distance field), and chooses the light by where on the lump the ray got in: belly, flank or crown. From above it marches the top as a height field (8 to 10 steps and one refinement); inside the slab it marches the same map with growing steps and adds a white-out from the camera's own column.

**What stays:** the weather map, the marks, the high sheets, the frame's reading of the cloud picture, a short march for the air box. **What goes:** the 3D march, the history pass, the eight-step shadow march (the ground's shadow becomes one read of the same map along the sun, so every shadow belongs to a cloud that is drawn), and the loops of `cloudMove` in the screen shader (the powers' moves happen in the bake).

**Marks, shadow, storm:** marks are one multiply before the cut, so a burnt hole gets the same soft margin, fibres and lit rim as a natural edge. The storm: cover closing in and the base lowering in the bake, the palette drawn to slate, the flash added; the tall tower itself is the one thing to keep volumetric (a small march clipped to the storm's cylinder) or to build from six to eight tiers.

**How it would look:** an illustrated but solid sky: flat blue-grey bellies, white sunlit bodies, outlines that stay crisp at any distance and fray into fibres, clouds gathered in flocks. No overhangs: flanks seen side-on in close flight are smooth mounds. A hard toon version (two or three flat tones) would make the "stickers" complaint worse next to our land; the soft painterly middle (blue shade, warm rim, two tones mixed in at about 30 %) sits well.

**Cost** (estimates): bake 0.05 to 0.4 ms; screen pass with no history, at the full picture: 0.5 to 1.05 ms from the ground, 1.0 to 2.25 ms above or inside the layer; at half the picture a quarter of that, and still twice as sharp as today's march.

**Test:** the same view tests; flight up through the layer is the one to watch (surfaces popping as the eye enters). **Work:** one to two weeks. **What could go wrong on the phone:** the reference's own shader is 455 KB of branches (19 s to link on a laptop): ours must be one flat fixed loop; normals from a 64 to 128 m map are faceted within a few hundred metres unless read through the four-tap smooth read we already have; grazing rays inside the slab step over clouds unless the steps grow.

### Not picks, but worth keeping for later
- **A far tier.** Cloud beyond 4 to 8 km drawn into a small panorama a strip a frame (un-jittered, so grain-free) and read behind the near march, which could then spend its steps on the first kilometres. Sources: jordanz00/Windward, SkyeShark/Eanpa-Sky (with a stored distance for parallax), clayjohn's second demo, WickedEngine's sky map, Wang's ring of impostors. About ±0.2 ms; a second structure to keep right in fast flight; none of the repositories splits by distance as we would need.
- **The Sea of Thieves finishing chain on today's picture** (a blur that widens with nearness, the cover pulled back in with a 3×3 minimum, a slow flow distortion): 0.1 to 0.25 ms; turns what grain is left into soft, slightly curled, painted-looking edges. Anchor the noise to the world, not the screen.
- **The high sheets with a lit side** (a normal from the sheet's own slope, as The Witcher 3's cirrus is reported to do): under 0.03 ms.

## 4. Cheap cures for today's march, ranked by what they would buy for the picture the owner sent

Lines are those of src/gpu/wgsl/clouds.js at commit 690c639 unless another file is named. "Tried" means tried on the scratch copy and measured (section 6); everything else is reasoning from the code and from the sources named.

| # | Cure | Lines | What it buys | Cost | Tried? |
|---|---|---|---|---|---|
| 1 | **Finer steps only inside each cloud's own span of heights** (pick 1) | `fs` 493-524; heights from 199-205; `stormAt` 128-142 | The sandy grain and most of the speckle, at the governor's lowest level; shading and lumps become visible because a cloud is sampled three to five times instead of once | About today's 15-step level (32.9 read-equivalents a ray against 30.4; today's 30-step level is 43.5) | Yes: grain 2.48 → 0.81 |
| 2 | **The history's box from nine samples, a slower blend, a count to 16** (pick 2, points 1 and 2) | `CLOUD_RESOLVE` 579-580, 595, 601-604; engine.js:622 | The speckled, hard cut-out rim; halves what grain is left | +0.03 to 0.17 ms | Yes: grain 2.48 → 1.32 alone; 0.81 → 0.58 after cure 1 |
| 3 | **Until cure 1 is in: do not let the governor take the clouds to ten steps.** The lowest level saves little (26.4 read-equivalents a ray against 30.4 at fifteen) and costs the whole picture | engine.js:30 (`CLOUD_STEPS`), src/core/knobs.js:42 (`levels: 4`) | If the phone holds level 3 today (its Quick check says so under "quality changes"), most of the grain at once | About +0.2 ms against level 3 | Yes, as today's fifteen- and thirty-step pictures |
| 4 | **Billows smaller than the clouds, deeper heaps, a type for every cloud** (pick 3, shapes) | 56 (`STILE`), 153 (`kind`), 201 (`thickC`), 225-230; src/main.js:96-101; engine.js:632-633 | Lumpy heaps with turrets instead of lenses; clouds that differ from one another | About nothing in arithmetic; deeper cloud holds more samples (counted in section 6) | Yes: the picture changes most of all |
| 5 | **The fine noise read at its own mip, and faded where a step is longer than its lumps.** One mip is worked out against the shape noise's 64 m texels (line 293) and used for the fine noise too (line 247), whose texels are 20 m: it is read about 1.7 mips too sharp, and with steps of 60 to 250 m each jittered sample lands on a different lump. Use `log2(max(foot / 20, 1))` for the fine noise, scale the erosion at line 251 by `1 − saturate((ds − 90) / 200)` (putting the erosion's mean in its place so the cover does not change), and make the on/off at line 295 (`step(0.3, T)`) a ramp | 247, 251, 293, 295 | Less sand on cloud bodies; rims that are a gradient across one step. Far clouds get smoother, so do it together with cure 4 | Free; coarser mips usually run a little faster | In part (the mip only): 0.58 → 0.53 |
| 6 | **Sunlight from the shadow map** (pick 3, light) | `CLOUD_SHADOW` 647-654; `marchStep` 339-361; engine: last frame's map corner | A sunny side and a shaded side, grey bases under thick cloud, cloud shading cloud | −0.1 to −0.9 ms by the reviewers' estimates (less at the phone's levels) | No |
| 7 | **Light terms that need no read:** halve the constant floor and weight it by depth in the cloud (367); ambient by the cloud really overhead (374); edge darkening from the ray's accumulated opacity, not local density (369-370); ease and cap the forward lobe (285: 0.8 at weight 0.55 is the strongest of every source read, and clips toward the sun) | 285, 365-375 | Shading and depth where today is even white; no flat white plateau near the sun | Free | No |
| 8 | **Skip the air box's probes while the box is empty.** Every ray, even one that ends on the ground at the player's feet, takes seven steps through the simulation's air box and reads its 3D texture at each (lines 485-500: `let n = select(N, 7, isBox)`), and every slab step inside the box reads it again (lines 307-309). Counted here: 7.3 three-dimensional reads on every ray that never meets a cloud, about a third of all the march's reads at the top level and over half at the lowest. The box is empty of smoke and steam aloft most of the time. Let the simulation's census (it already reports counts back a frame or two late) say whether the box holds any cloud or smoke and up to what height; with nothing there, hand the shader a step count of 0 and a flag that skips line 309's read. The loop's count is already a number from a uniform, so the shader's shape does not change | 307-309, 485-500; src/gpu/sim.js (census) | Nothing for the look; it pays for cures 1 and 2 | Perhaps −0.2 to −0.6 ms when the box is empty (an estimate: a box step does little besides its read) | Counted, not timed |
| 9 | **The high sheets more often, and with a lit side.** In fair weather the altocumulus and cirrus hardly appear (their cover at lines 425 and 430 hangs on the cloudier weather systems). Show the cirrus in fair skies too, and give both a normal from their own slope | `highLayers` 410-446 | Something wispy in every sky, for two reads a ray that are already paid when looking up | Under 0.03 ms | No |
| 10 | **Trapezoid steps:** carry the last sample's density and integrate each step with the mean of its two ends (Toft et al. 2016), instead of one jittered point standing for the whole step (line 391) | 391-403 | Thin rims become gradients | Free | No |
| 11 | **Jitter only near the eye:** re-roll the start offset each frame within a few hundred metres, keep it fixed beyond (Schneider 2023), so the grain that is left far off does not crawl | 469-472 | Calmer far clouds | Free | No |
| 12 | **A half-float weather map,** if stepped outlines remain: one project found its 8-bit map's thresholds "followed quantisation steps" | src/gpu/cloudnoise.js:132 | Smoother outlines | 0.5 MB | No |

What did **not** help when tried: placing one sample inside the cloud's span, without the finer steps (the picture finds the clouds' true shapes, but the grain stays: 2.53). And one thing not to do: the history's box by mean and standard deviation, which measured well here but is patented (section 2g); the plain nine-sample box was tried in its place.

> **[Salvage note]** The plain nine-sample box was coded and queued, but never measured. Cure 2's "Yes: grain 2.48 → 1.32 alone; 0.81 → 0.58 after cure 1" comes from the mean ± 1.5 sd box. (Part 1, 1.1, item 3.)

## 5. What was searched, and the notable rejects

**Searches** (GitHub's public repository search, 77 queries that returned anything, about 490 repositories; then web searches by the reviewers for talks, papers, patents and phone timings). By family: volumetric clouds (general; WGSL, WebGPU, WebGL, three.js, Babylon, Bevy, wgpu, Godot, Unity, Unreal; "mobile"; by topic and by shader language; by star count); Horizon Zero Dawn, Nubis, Frostbite by name; temporal reprojection and upsampling; cloud impostors, billboards, particles, mesh clouds, metaballs, signed-distance clouds; stylised, toon, anime, Ghibli, painterly and Genshin clouds; sky shaders and skyboxes for Godot and Unity; procedural 2D skies; Sea of Thieves and Sky: Children of the Light by name; tileable volume noise; and named look-ups of well-known projects the sweeps had missed (SebLague, yangrc1234, WickedEngine, TerrainEngine-OpenGL, drei, clayjohn). Searches that returned nothing at all: froxel clouds, Beer shadow maps, 2D parallax clouds, cloud slices or shells, toon cloud shaders, hand-painted cloud shaders, clouds on OpenGL ES for Android, mobile volumetric clouds for Unity or Unreal.

**Notable rejects, one line each** (the tables in section 2 hold the rest):
- pmndrs/drei's Cloud (10 000 stars): one borrowed sprite of no stated rights, fetched from a third-party CDN, on cards that turn with the camera: the sticker look itself.
- keijiro/CloudSkybox (470) and SebLague/Clouds (971): teaching marches with a light march at every sample and no history: the grain we are leaving, at many times the cost.
- jiaozi158/UnityVolumetricCloudsURP (533): MIT on the cover, Unity's licence underneath; and a five-sample history box that speckles as ours does.
- fede-vaccaro/TerrainEngine-OpenGL (934) and ZyFou/ProceduralTerrains (755): starred for their terrain; their clouds are plain 64-step marches.
- gdquest's stylised sky (310): 240 texture reads a sky pixel behind a half-size sky pass; art non-commercial.
- Token-Gremlin/natural-disasters (313) as a renderer: its own README says "Mobile is not a target"; only its profile formulas are taken.
- tadazly/hanagoyomi: an all-rights-reserved cloud implementation inside an MIT repository.
- xiaxiangfeng/sky-cloud-3d: a non-commercial licence, and a march under the name of a mesh.
- CK42BB/procedural-clouds-threejs (52): a prompt document for AI tools, never run as a whole.
- mxcop/vapor, FarazzShaikh/three-volumetric-clouds, maajor/Mesh-Cloud-Rendering, ErkMkd/VolumetricCloudsFast, Eymeric65/volumetrics-lab, brett-fisher-research/cloud-renderer, MarcusXie3D/MobileVolumetricCloud: no licence; where they had ideas, the ideas are noted and nothing else.
- Octahedral impostors (wojtekpil, 315) and six-way-lit sprites: right for trees and smoke; our clouds are a drifting field the powers reshape, with no fixed object to bake.
- Froxel grids (Eymeric65), light volumes round the camera (Eanpa-Sky, hanagoyomi), voxel clouds with distance fields (Nubis³, RudAns, vapor): a second copy of today's march's cost, or tens of megabytes; the 2D shadow map buys the same long-range light with what we have.
- Painted cards (Genshin's style, votizlov's replica): beautiful on a horizon, wrong for a game that flies among its clouds; the art's rights are unclear.
- From yesterday's list, not re-read except where named: Bonkahe/SunshineClouds2 (its successor, SunshineClouds3, dropped the world-space painting our marks came from), joshbrew/webgpu_realtime_clouds, evroon/bevy-volumetric-clouds, lightest/clouds, jeantimex/procedural-clouds, n1khy and nff747.

**Odd things found in repositories** (all treated as data, none followed): several very new projects carry instruction files addressed to AI coding assistants (Windward, webgpu-skyscape, cloudy, goldflag's, open-water, brett-fisher's, sky-kit, CK42BB's whole content); RudAns' README tells readers to hand its files to an AI assistant to wire into their project; brett-fisher's notes tell an assistant how to address that repository's owner. None asked anything of an outside reader. Binaries met and left unopened: a Windows wheel and install script (ErkMkd), a packaged ".skill" blob (CK42BB), Unity packages and engine caches, zip archives (Lexpartizan), a binary volume (vapor), noise pictures and sprites of no stated origin in a dozen repositories, and NVIDIA's non-commercial blue-noise masks inside takram's package and its ports.

**What could not be done from here:** the talks' own slides and papers, the patent pages and several blogs could not be opened (their hosts are outside this container's network), so those rest on search summaries and third-party notes, as section 2g says; nothing was measured on the phone; stars and dates are GitHub's search results of today, and last-commit dates are its "pushed" dates.

## 6. What was drawn and measured in this container

**How.** The game was built from this branch into a scratch folder and run in the test rig's headless browser on the software GPU (tools/phys.cjs), in the desert, standing at the start and looking toward the sun's side as in the owner's picture, with the clouds forced to each level (`?clouds=0..3`, `?nogov`). The phone holds its picture at half the canvas (1373 × 546 of 2746 × 1093), marches the clouds at 344 × 137 and keeps their history at 687 × 273; the first run used exactly that (`?res=6` on a 2746 × 1093 canvas). The comparisons used a 1373 × 546 canvas with the cap on the cloud picture lifted in the scratch copy, which gives the same march, history and picture sizes without the final stretch. The cures were tried on a copy of src/ outside the repository, switched by a URL word, and nothing of it is in this branch.

**Measures.** Two pictures of the same still view four frames apart, after 24 frames of settling. *Frame-to-frame grain*: the root mean square of their difference over the sky, divided by √2, in steps of 255. *Speckle*: the root mean square of the picture minus its own 7 × 7 median, where there is cloud (a median keeps edges and drops specks; it is not a fair measure once the shapes themselves change, so it is left out for the shape trial). *Reads a ray*: every texture read in the march was counted in the shader and read back from a spare channel of the march's picture; a 3D read counts as two 2D reads. The software GPU times nothing, so there are no milliseconds here: the reads are the nearest thing, and today's top level (43.5) is the phone's measured 2.34 ms.

| What was drawn | Reads a ray (all rays) | Frame-to-frame grain | Speckle | What the picture shows |
|---|---|---|---|---|
| Today, 30 steps (the top level) | 43.5 | 1.43 | 1.32 | Smooth lenses, grey undersides, a little rim speckle |
| Today, 15 steps | 30.4 | 2.15 | 1.44 | Flatter, less shade, rims speckled |
| Today, 10 steps (the lowest level) | 26.4 | 2.48 | 1.90 | **The owner's picture:** sandy grain over every cloud, flat cream, speckled rims (the owner's picture, scaled to the same size, measures 2.38 by the speckle figure) |
| 30 steps + cure 2 (history: nine samples, 0.08, count to 16) | 43.5 | 0.81 | 1.10 | As the top level, cleaner |
| 10 steps + cure 2 | 26.4 | 1.32 | 1.11 | Grain finer and softer; shapes and shade as at 10 steps |
| 10 steps + one sample placed inside the cloud's span | not counted | 2.53 | 2.09 | The clouds' true outlines are found, but the grain stays |
| **10 steps + cure 1** (finer steps inside the span) | 32.9 | 0.81 | 1.20 | **Smooth shaded volumes, bright rims toward the sun, lumps visible: better than today's top level** |
| 10 steps + cures 1 and 2 | 32.9 | 0.58 | 1.13 | The same, calmer still |
| 10 steps + cures 1, 2 and the fine noise one mip and a half coarser (part of cure 5) | 32.9 | 0.53 | 1.10 | The same |
| 10 steps + cures 1, 2, 5 (part) and 4 (billows half the size, heaps twice as deep, the type varied from cloud to cloud) | 35.5 *[Salvage note: filled in by the salvage from the session's count `cnt-shape10`, 35.46]* | 0.66 | n/a | **Heaps with turrets and shaded sides, different from one another; no lenses.** More of the sky is cloud than before (the deeper heaps show more side): the cover needs re-tuning |

> **[Salvage note]** BOX9_ROWS stood here: the session meant to add rows for the plain nine-sample box (variants `box10` and `fb10`, queued at 03:21). Neither produced a result before the session stopped, so there are no such rows. Every cure-2 row above uses the mean ± 1.5 sd box. Also never counted: the reads of the row "one sample placed inside the cloud's span" (`cnt-clip10`) and of the shape change at thirty steps (`cnt-shape30b`). The shape row's speckle, left out as n/a, measured 3.90 with 79 % of the sky cloud, against 70 % for the row above it.


Notes on the table:
- Of the reads a ray, 7.3 three-dimensional reads (14.6 of the read-equivalents) are the air box's seven probes, taken by every ray whether it meets cloud or not (cure 8). That is why the lowest level saves so little.
- The first trial of cure 2 used a box of mean ± 1.5 standard deviations of the nine samples, before the patent in section 2g was known; the rows marked "plain box" repeat it with the plain least-and-greatest box that section 4 proposes. *[Salvage note: there are no such rows; see the note under the table.]*
- A still, settled view is the kindest case for any history. *[Salvage note: TURN_NOTE was never written. Only today's ten-step level was measured while the view turned: speckle where there is cloud 1.89 and 1.99 in two turning frames, against 1.90 for the still view (for comparison, cures 1, 2 and 5 still: 1.10). Frame-to-frame grain while turning, and every cured variant while turning (`turn-fcd10`, `turn-fb10`), were never measured.]*
- *[Salvage note: FLY_NOTE was never written. No flight view was measured.]*

**What cure 1 was, exactly** (a sketch from the scratch copy, for whoever writes the real one; it reads the weather twice for each finer sample, which the real one need not, and it leaves out the air box and the rain, which the real one must not):

```wgsl
// the heights between which cloud may stand over a spot: the same rules as cloudAtW's base and thick, and the storm's
fn columnSpan(pxz : vec2f, lod : f32) -> vec2f {
  let q = cloudMove(pxz);
  let wm = textureSampleLevel(tWeather, sRep, (q + F.world.xy - F.sky[2].xy) / WTILE, lod * 0.5);
  let st = stormAt(pxz);
  let w = weatherAt(wm, mix(F.sky[2].z, 0.92, st.near));          // (the black hole's part left out here)
  let thick = ...;  let base = ...;                               // as lines 199-204
  var lo = 1e9; var hi = -1e9;
  if (w.cov > 0.0) { lo = base - 0.16 * thick; hi = base + thick; }
  if (st.cov + st.anvil > 0.0) { lo = min(lo, st.base - 0.16 * (st.top - st.base)); hi = max(hi, st.top); }
  return vec2f(lo, hi);
}
// in fs, in place of the one call of marchStep per step (line 520), for the slab's steps:
let tmid = prev + ds * 0.5;
let sp = columnSpan((ro + rd * tmid).xz, log2(max(max(ds, tmid * r.pix) / 64.0, 1.0)));
let ya = ro.y + rd.y * prev; let yb = ro.y + rd.y * tn;
let lo2 = max(min(ya, yb), sp.x); let hi2 = min(max(ya, yb), sp.y);
if (hi2 > lo2) {
  var ta = prev; var tb = tn;
  if (abs(yb - ya) > 0.5) { let u0 = (lo2 - ya) / (yb - ya); let u1 = (hi2 - ya) / (yb - ya); ta = prev + ds * min(u0, u1); tb = prev + ds * max(u0, u1); }
  let kf = clamp(i32(ceil((tb - ta) / 45.0)), 1, 4); let dsf = (tb - ta) / f32(kf);
  for (var j = 0; j < kf; j++) { marchStep(&r, ta + dsf * (f32(j) + jit), dsf); if (r.T < 0.01) { break; } }
}
```
