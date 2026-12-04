# Recovered report: physics-ground (round 5 research session stopped by the usage limit)

Written by the coordinator from the recovery agent's returned text (the agent could not write files itself).
Everything below is the agent's text, verbatim. The session's own files it found are beside this one.

## What the session did and found

REPORT.md WAS NOT WRITTEN. The harness refused the write ("Subagents should return findings as text, not write report files") and I did not work around it. The full report text the brief asked for is below in this field and in 'left' and 'faithful'. It is meant for /home/user/biomesss/tools/workflows/salvage/physics-ground/REPORT.md, so the coordinator can save it there. Before the refusal I had already copied the session's recovered work, unchanged, into /home/user/biomesss/tools/workflows/salvage/physics-ground/raw/ (the list is in files_changed).

== Where the session stopped ==
- Session session_01R5Bri1pZKMeskogUE3mkiG, "GitHub physics search 2 (ground, sand, snow, fire, everything else)". Started 01:38:34 UTC. Last useful step 03:37:54. Stopped 03:47:24 on the usage limit ("You've hit your Fable limit · resets Dec 11, 1am (UTC)"); three more turns at 03:57 failed on the same limit. Status: failed. Context used 555,980 of 1M tokens; cost 105.23 USD.
- Nothing was committed or pushed. Branch ccr-b27f577a-uc4k9k-physics-ground does not hold tools/workflows/physics-repos-ground.md. The parent was never messaged.
- At 03:06:37 it set a one-shot send_later fallback check-in for about 03:56. The check-in was to fold results into the report, commit, push and message the parent. The transcript cannot tell whether it fired into the failed 03:57 turns.

== Work done ==
1. Search sweeps: 251 queries, 3,015 repositories listed, 934 with 10 or more stars.
2. Eight read-only topic readers, all finished: sand-dunes, snow, erosion, fire-heat-lava-plants, falling-sand, mpm-debris, perf-structure, render-ground. Together: 276 more searches, 89 repositories read in source, 182 set aside.
3. Second-look workflow wf_3ebf7261-73c, eight agents.
   - Finished, all "weakened": sand-rest-mask, rock-to-sand, fire-shape, wet-sand.
   - Failed on the usage limit: tracks-snow, late-seeds, provenance-audit, completeness.
4. Its own numpy check of a 16-bit fault in our FINE stage.
5. Drafts of report section 2 (candidate table, 03:35:37), section 4 (searched and rejects) and section 5 (for the water and wind session). These are saved verbatim in raw/. My copy of section 2 matches its last write byte for byte.
6. Never written: section 1 (for the owner), section 3 (top-pick details), the owner questions.

== Top picks after the second look ==
My ordering, built from its verdicts and the four sceptics; the session never ranked them. Phone: S23 Ultra, Adreno 740, WebGPU, 30 fps, about 11 ms GPU a frame. Measured stage costs: GRANULAR 5.1 ms a run, GROUND 2.4, picture 9, FINE 0.09.
1. Grass parts to both sides of a trail (Bonkahe/DetailEnviromentInteractions, MIT; LICENSE re-read by the fire sceptic, 2024 David House; source GrassShader.gdshader 35-54).
   - In GRASS_NEAR (wgsl/sim.js 2233-2236): two more tFi.w loads at fc+(1,0) and fc+(0,1); g = (thatX-tr, thatZ-tr); then lean -= g/max(gl,0.001)*smoothstep(0.02,0.15,gl)*tr*k, with k about 0.5.
   - About 0.003-0.006 ms; 2-3 hours. The sceptic: "do it first". Serves walking and trails.
2. Fix the 16-bit fade in FINE and add a snow-track rim (Noniv/snowflow_demo, MIT, commit 5450397; kirbycope/snow-deformation, MIT, commit 1fd29fb).
   - FINE stores tread*(1-dt*0.004) and brushed*exp(-dt/90) to rgba16float without dither. The session's numpy check: tread from 1.0 is still 1.0000 after 300 s (exact 0.3012); brushed from 1.0 stops at 0.6592 at both 90 s and 600 s (exact 0.3679 at 90 s).
   - Fix with dither16 or banked time (snowflow deformSim.fragment.wgsl 149-177; kirbycope README 381-392).
   - Rim: a signed tread, refilled by diffusion and from up wind with FINE's existing 4 loads; under 0.05 ms.
   - Not second-checked: tracks-snow failed.
3. Wet-sand bell grip: the wet-sand sceptic's "(b) alone, in GROUND" (SamG-Coder/SandDune src/terrain.js:277-279, beach-sandbox, tidewright; all MIT, LICENSE files read).
   - Replace 'wet * (1.0 - underWater)' with 'min(4.0*wet*(1.0-wet),1.0)*(1.0-underWater)' at wgsl/sim.js 1302 and 1318, and in the twins at tools/tests/maps-stats.mjs 142 and 253. About 0 ms.
   - Then, as a separate build, (e) from aparis69/Desertscapes (desert-simulation.cpp:124,131): 'ds *= mix(0.67,1.0,smoothstep(0.005,0.02,sand))' at GRANULAR 1019. Visible effect "small".
4. The water power cuts bare rock: design B (Clocktown/CUDA-3D-Hydraulic-Erosion-Simulation-with-Layered-Stacks erosion.cu:120-208, MIT (c) 2023 Max Nilles; joshbrew/webgpu_hydraulic_thermal_erosion_Jako2011 erosionCompute.wgsl:590-678, MIT, commit 9416629).
   - In GROUND, before the neighbour clamp, while a water brush is active and v0.w > 0.05:
     cut = min(KR*max(|v|-0.7,0)^2*dt*max(1-l0.x/0.3,0)*step(l0.y,0.02)*step(v0.z,0.02), 0.5*max(h0-lowest hN4,0), v0.w, max(1.5-down,0)); down += cut.
   - KR is about 0.003, so 30 s of a 3 m/s flood cuts about half a metre.
   - Round with dither16 on the absolute value. Add '|| anyWater === 1' at src/gpu/sim.js:796.
   - No new stage, field, read or store. Idle cost nothing; while pouring, 0.10-0.15 ms a frame (the marks stay awake).
5. Sand-stage tile rest: only a measuring build (FallingSandEngine, BSD-3; dirty rectangles after Purho, GDC 2019).
   - A gated copy of GRANULAR with a 128x128 mask texture, behind ?sandgate=1. Arms: mask all 1 (within 5 % of 5.1 ms, bit-identical fields) and all 0 (expected 0.1-0.2 ms).
   - Add build 426's sand text from commit 045acd2 as a positive control (about 30 ms), plus dither16c-alone and rain-branch-alone arms.
   - If built in full: only 0.1-0.3 ms a frame on prairie and desert, and a loss on the snow mountain and in storms.
6. Drawing the ground, all 0 reads, all "later":
   - wetness in three states with puddles (Lagarde, read through an unlicensed gist): the render reader's best idea;
   - a Mikkelsen screen-derivative bump for cracks, plates and pebbles (mmikk/hextile-demo, MIT);
   - Journey contrast diffuse (siliconjungle/inkwell-webgpu-sand, MIT, commit 462b2ff);
   - snowflow's snow light terms.
   - Each about 0.05-0.2 ms.

Dropped by the second look:
- the elliptical fire (wildfire-env, ELMFIRE): fires go one cell wide and die off the grid axis;
- the upwind norm, the smoulder floor, the moisture cut-off, the latent-heat band;
- negative grip; reptation; always-on scree and always-on carving;
- '0.25 instead of 5.1 ms';
- alternating diagonal runs.
The Alexandridis weight (XC-Li, MIT) survives as an optional look for the owner to choose: same head speed at every grid angle, but no back fire, flanks about half of today's, a wind clamp of about 25 m/s, and a retune to keep 1.1 m/s.

== Every repository worth a line ==
Each line: commit read | licence (LICENSE file read? by whom) | risk | what is taken | fit and cost | verdict, then the second-look outcome.

SAND
- kanaworksai-hue/beach-sandbox (15 stars): c2c4607 | MIT, read by the reader and the sceptic; brand art not MIT; REBOOT16 water MIT | one AI-co-authored commit; not indexed by code search | angle-by-wetness (beach.compute 133-140) and ±15 % per-frame jitter (545) | GROUND grip, 0 reads | now (angle rules). Then: soaked/negative branch dropped; jitter only static, world-keyed, one-sided; bell (b) kept.
- Clocktown/CUDA-Dune-Simulation (4 stars): 301daa3 | MIT (c) 2023 Max Nilles, read | 92 MB scenes not fetched | reptation (continuous_reptation.cu:41), echo-dune gap, bedrock avalanche (bedrock_avalancing.cu:24-86) | now (two rules). Then: reptation dropped (reptationStrength 0.0 by default; would flatten lee faces); scree dropped. The echo gap was not re-checked.
- aparis69/Desertscapes-Simulation (30): no hash, push 2022-08-11 | MIT-style (c) 2019 Axel Paris, read | clean | drop preference 0.6/0.4 | about 0 ms | now (one line). Then: kept as a later separate build.
- winchxyz/tidewright (80): ebf06be | MIT, read | "built in one prompt" | 8-neighbour slide limits (js/sim.js:29-41,147,157) | +0.8-1.8 ms | later. Then: too dear confirmed, +2-2.5 ms a run.
- OddlyMethodical/a-sea-of-sand (0): no hash | no licence (API and README only) | carried shelter height (Werner 1995) | 0.1-0.15 ms a run | later.
- scottstts/Sandboard (43) and guzhezao/sandcove (113): GPL-3.0 (Sandboard LICENSE read by the sceptic; sandcove README only) | atomics; .codex folder | push term (shaders.ts:104-140) | later (owner's call on digging). Then: the push already exists as gravity's lean (wgsl/sim.js:897-901).
- SamG-Coder/SandDune (7): no hash | MIT (c) 2026, read by the sceptic | ships a 6 MB model | the bell curve | later. Then: the first step.
- Reference only: WangYu0611/babylon-sand (no licence); SeaMira/SandMovementSimulation (MIT by API).

EROSION
- Clocktown layered erosion (0 stars): no hash, push 2026-03-01 | MIT, read by the sceptic | 339 MB archives not fetched; a comment links an online Python runner (not opened) | in-place rock-to-sand rule (VMV 2024, DOI 10.2312/vmv.20241211; paper not read) | now (small form). Then: design B.
- joshbrew (0 stars): 9416629 | MIT (c) 2026 Joshua Brewster, read | young; dist and vendor folders not read | half-drop and water-depth cut limits; the exponential adds nothing; max-cut is per step | now. Kept inside B.
- SebLague/Solar-System (1,386): no hash | MIT, read | crater bowl and rim (Craters.cginc:18-33) | black hole, crush | later.
- alinaemoe/aquaforge (0): LICENSE 404 | analytic strata | later. Then: moot at safe depths.
- Ono-Sendai/terraingen (58, MIT unverified, Windows binary release): later.
- Reference only: bshishov, LanLou123 (cd7dc4b), Scrawk, H-Schott, GPU-Gang, simonmeister.

SNOW
- Noniv/snowflow_demo (633): 5450397 | MIT; the render reader says the licence file was read | single-day repository; essay comments; numbers unverified | tracks and light terms | now (tracks), light later.
- kirbycope (0): 1fd29fb | MIT; file-read status not stated | README asks to run an add-on downloader (not done) | coarse world map of trails | later.
- llnl/Rescal-snow: GPL; sintering; source not read | later.
- XianwuXue-Hydro/Snow_Model_Fortran_Glen: no licence; curvature wind term | later.
- ZGeng/DeepSnowFootprint (238, MIT): nearest-print map | later.
- Resolution caveat: our fine cell is 0.25 m against 2.3-4.7 cm in these repositories.
- Reference only: MatinEsmaeili00/SnowDeformation, TylerDodds, Cryszzz/CIS-5650, Londopy.

FIRE AND HEAT
- aisystems-lab/wildfire-env (11) with concord-consortium/wildfire-model: MIT (both LICENSE files read; the holder is misattributed) | Rothermel ellipse | now. Then: dropped. Reach at 0/14.5/45 degrees: today 54/55/53 m; ellipse with cap 42/27/out.
- XC-Li (65): MIT, read | Alexandridis | now. Then: optional, medium work.
- herewegoblueno/team-wildfire: no LICENSE | fourth-power cooling | later. Then: only gated slow cooling on burnt-out ground. The smoulder floor re-lit a put-out fire: 302 cells at 30 s, 2,267 at 120 s.
- pyregence/gridfire: EPL-2.0 | later.
- lautenberger/elmfire: AGPL plus Commons Clause, read | avoid.
- Bonkahe: now, kept ("do it first").
- matthew-kissinger/threejs-field-grass (MIT): later.
- cesaramr314/Stefan: no LICENSE | later. Then: latent band dropped.
- thisismyusernameongithub/Sandbox: no licence; compiled output; README asks to disable web security | lava | later if lava returns.
- IMEX_LavaFlow and MOLASSES: GPL | later.
- Reference only: SaFiM (BSD-3 by API); Cell2Fire (treat as GPL).

SANDBOXES AND COST
- FallingSandEngine (76): BSD-3 (c) 2021- David Mahany, read | later (one measuring run). Readers disagreed: now, value 8 against reference, value 2.
- electronicarts/pbmpm (283): 61749b6 | BSD-3, read | CLA through a short link (not followed); atomics and barriers | later (busy-tile list); particle sand avoid (about 1.4 ms for 4,096 grains).
- Bowserinator/TPTBox (27): GPL v3, read by the sceptic | builds its list on the CPU from a read-back | later.
- DeckardGer/Powder-Sim (7): MIT, read | @vercel/analytics in its web app | 2x2 block pass | later ("could save 1.5 ms or cost 25").
- dli/fluid (1,220): ac3ee55 | MIT | additive splat (Harada 2007) | later. The reader's first choice for crater ejecta is an (r/R)^-3 blanket by rule (McGetchin 1973), from no repository.
- prakash-aryan/newton-terrain: no licence; ships .pt model files | Bekker sinkage | later.
- Glass-Break and breakable.js (MIT): crack patterns | later.
- KieranK07/swarf (MIT): reference; its README claim does not match its code.
- google/dawn: BSD-3 | a check-list of Adreno work-arounds and the hidden validation dispatch per indirect dispatch.
- linebender/vello #83 (Apache-2.0 or MIT): 6 against 38 ms on an Adreno 640. The sceptic: "as stated it does not apply".
- wgsparkl and slosh: custom licence / Apache-2.0; avoid / reference.

DRAWING
- mmikk/hextile-demo (1,040, MIT, read): the bump, later; hex tiling, no (+0.3-0.5 ms).
- Lagarde gist: no licence; constants from memory (the blog was unreachable) | later.
- inkwell-webgpu-sand: later.
- Zylann/godot_heightmap_plugin (2,305): LICENSE.md read but NOASSERTION | height-blended borders; per-vertex coarse reads | later.
- jensnt/TerrainHeightBlend-Shader: MIT by header only | one-step parallax | later.
- Reference only: JourneySand (CC-BY-SA, never copy), unity-stylized-sand, Terrain3D, TheodorKnab.

== Ruled out ==
The session's Avoid table:
- Su et al. 2023 (Tencent patent application US 2024/0338503; claims not read);
- the MPM repositories (Disney US 10,019,827 and US 10,210,287 by title; cost);
- matsuoka-601/Particles4All (NVIDIA US 9,589,383 and US 9,613,449);
- Ameobea/three-hex-tiling (Shadertoy origin, non-commercial);
- rajveersinh-is-dev/terrain-erosion-engine (not conserving; licence names another holder);
- joaquin-ortiz-4/world-creator-2026 (looks like a lure; never opened).
Also: elmfire, and pbmpm as particle sand. Its section-4 reject list is saved verbatim in raw/draft-section4-searched.md, and the readers' ~160 reject lines are in raw/readers/*.txt.

## What it had left

What it had planned next (from its last commands, its narration and the send_later text):
1. Wait for the four remaining second-look results: tracks-snow, late-seeds, provenance-audit and completeness. All four failed on the usage limit, so they never arrived. They can be re-run from raw/sceptic-workflow-script.js, which holds their exact prompts.
2. Fold the fire-shape and wet-sand verdicts into the table. They arrived after it wrote section 2, so the wildfire-env, XC-Li and beach-sandbox rows still show first-round verdicts.
3. Write section 1 (about ten plain lines for the owner), section 3 (three to six top picks: file and stage, change, test, work, phone risks) and section 5 (owner questions).
4. Assemble tools/workflows/physics-repos-ground.md in the format of tools/workflows/cloud-repos.md. Commit only that file to ccr-b27f577a-uc4k9k-physics-ground and push. No PR; no model names except the harness trailer.
5. Message parent session_01R5Bri2bX21ZErPTnAC9z8G with the top three picks, two lines each, and the commit hash.

Owner questions it would have needed (collected from its table and the sceptics; it wrote none):
- Should there be a digging or bulldozing tool?
- Should creeks and rain cut rock by themselves, or only the player's water? Should cut rock vanish (B) or become sand (C)? Keep the 1.5 m cap, or allow real canyons?
- Should wind-driven fires become narrow tongues with no back fire?
- Should flood-cut banks stay steep after the water leaves, or relax and firm up?
- Should lava come back?
- Is it acceptable to clear airborne amounts below about a millionth of a millimetre so sand tiles can rest?
- A proper patent read of US 2024/0338503 is needed before any sand-and-water mixture layer.

What it had NOT checked:
- tracks-snow never ran: the rim, the refill, the packed value, the snow shading and the 16-bit fault have no second look.
- late-seeds never ran, so these were never read:
  - nxrobins/state-space, which claims to skip about 98 % of tile passes (the script marked it "matters most"; only one shader was skimmed);
  - guzhezao/sandcove, skeelogy/skulpt.js;
  - TheBeach54/SnowSimulation, michaelsgamelab/Snow-Tutorial, bneukom/UnrealSnow;
  - TarasShyn/moon-surface, MatinEsmaeili00/SandDeformation;
  - WonderYard/vivarium, dawidgorny/webgpu-cca, Helron1977/Hypercube-gpu, webgpu-eco/webgpu-biome-sim, benjamon/FallingSandWebgpu;
  - Exyde/Journey-Sand-Shader, spacejack/terra, ColinLeung-NiloCat/UnityURP-MobileDrawMeshInstancedIndirectExample;
  - pyalot/craftscape, SebLague/Hydraulic-Erosion;
  - SahilK-027/Elemental-Serenity, kS222138/TCA_Weather_System.
- provenance-audit never ran: no independent licence, commits-page, owner-profile or binary/install-script/network scan of the 24 repositories; joaquin-ortiz-4 was never examined; the patents (Disney, NVIDIA US 9,589,383, 9,613,449, 9,940,689, US 11,164,476, US 12,651,098) rest on titles and snippets only.
- completeness never ran:
  - no gap check of gravity effects, cracks and collapse, mud, soil and gravel, Unreal, Shadertoy mirrors, heat in the ground, regrowth, scatter, 3D falling-sand timings, From-Dust sandboxes;
  - reader disagreements unresolved: FallingSandEngine, beach-sandbox, CUDA-Dune, pbmpm, tidewright, sandcove.
- Commit hashes were read for only 12 repositories: beach-sandbox c2c4607, CUDA-Dune 301daa3, tidewright ebf06be, snowflow 5450397, kirbycope 1fd29fb, inkwell-sand 462b2ff, joshbrew 9416629, LanLou123 cd7dc4b, dli/fluid ac3ee55, pbmpm 61749b6, harri665/MPM c8db826, wgsparkl d857579. Every other date is the search API's pushed_at, because the repos API was refused.
- Many licences come from the search API or a README only (a-sea-of-sand, SeaMira, kirbycope, Rescal, DeepSnowFootprint, gridfire, IMEX, MOLASSES, threejs-field-grass, SaFiM, VSand, jensnt, unity-stylized-sand, TheodorKnab, Dawn and others).
- Unreachable hosts, so primary sources were not read: diglib.eg.org, scitepress.org, arxiv.org, seblagarde.wordpress.com, GDC Vault, 80.lv, ea.com, Qualcomm and Arm guides, developer.chrome.com, itch.io, d10.nrfirescience.org, patents.justia.com and patents.google.com, cs.purdue.edu, vbn.aau.dk.
- Nothing was measured on the phone. All costs are scaled estimates. The sceptics' numbers come from their own re-statements (the fire numbers from a numpy model on flat ground) and from project files (AUDIT-R2/R3, PLAN-R2, NOTES.md) that I did not re-check.
- Their line numbers refer to code at branch ccr-b27f577a-uc4k9k and may be stale now.
- The 16-bit fault is shown only by the numpy check under round-to-nearest; the phone's rounding mode is unknown.
- Many repositories were read only one or two files deep.

## How faithful this is

High for what the transcript holds; parts of the session's own work are gone.

How I recovered it:
- I read the whole transcript, from the brief at 01:38:34 to the last failed turns at 03:57:34.
- I extracted all four finished second-look verdicts in full, all eight readers' results, the three drafts (section 2 matches its final 03:35:37 write byte for byte), the second-look workflow script, the numpy fault check and the late metadata.
- These are saved verbatim, with only line-number prefixes stripped, in /home/user/biomesss/tools/workflows/salvage/physics-ground/raw/.
- No new searches were run, and no gh api call was made.

What is missing or uncertain:
1. REPORT.md itself was refused by the harness. Its content is in the done and left fields of this output, and the coordinator should save it as tools/workflows/salvage/physics-ground/REPORT.md. The raw/ copies were written through Bash before the refusal. They are copies of the session's work, not new reports, but the coordinator may prefer to keep or drop them.
2. Never existed, so not recoverable: the session's section 1, section 3, its owner questions, and its own ranking of top picks. The ranking above is mine, built from its verdicts and the sceptics' verdicts.
3. The sand-dunes reader's notes, rejects and queries were never printed into the transcript. They lived only in that session's container, which I cannot reach, and are lost. Its ideas survive only in its candidate entries and in the wet-sand sceptic's (a)-(f) list.
4. Some reader fields were cut mid-sentence by the session's own printing.
5. The workflow journals and the kept source copies under /tmp/claude-0/s/581765383683/ were in that session's container and are not reachable.
6. The session's draft section 4 claims the second round "read 20 late finds, audited 24 repositories ... looked for gaps". That was written before those agents ran, and it is false: only four of the five sceptics finished.
7. The start commit hash is not recorded; only the branch ccr-b27f577a-uc4k9k is.
8. One more item a new session should know: the user's memory was not used for this task, and nothing in memory bore on it.

## Files

- tools/workflows/salvage/physics-ground/raw/draft-section2-candidates.md
- tools/workflows/salvage/physics-ground/raw/draft-section4-searched.md
- tools/workflows/salvage/physics-ground/raw/draft-section5-other-session.md
- tools/workflows/salvage/physics-ground/raw/f16-decay-test.txt
- tools/workflows/salvage/physics-ground/raw/late-metadata.txt
- tools/workflows/salvage/physics-ground/raw/sceptic-workflow-script.js
- tools/workflows/salvage/physics-ground/raw/sceptics/fire-shape.txt
- tools/workflows/salvage/physics-ground/raw/sceptics/rock-to-sand.txt
- tools/workflows/salvage/physics-ground/raw/sceptics/sand-rest-mask.txt
- tools/workflows/salvage/physics-ground/raw/sceptics/wet-sand.txt
- tools/workflows/salvage/physics-ground/raw/readers/erosion.txt
- tools/workflows/salvage/physics-ground/raw/readers/falling-sand.txt
- tools/workflows/salvage/physics-ground/raw/readers/fire-heat-lava-plants.txt
- tools/workflows/salvage/physics-ground/raw/readers/mpm-debris.txt
- tools/workflows/salvage/physics-ground/raw/readers/perf-structure.txt
- tools/workflows/salvage/physics-ground/raw/readers/render-ground.txt
- tools/workflows/salvage/physics-ground/raw/readers/sand-dunes.txt
- tools/workflows/salvage/physics-ground/raw/readers/snow.txt
