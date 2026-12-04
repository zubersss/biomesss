# Recovered report: cloud-search-3 (round 5 research session stopped by the usage limit)

Written by the coordinator from the recovery agent's returned text (the agent could not write files itself).
Everything below is the agent's text, verbatim. The session's own files it found are beside this one.

## What the session did and found

Session cloud-search-3 (session_01R5BrhzA5WfGLyiiLpCGCRG) ran read-only from 03:05:37 to 03:39:04 UTC, when it hit its usage limit. Branch ccr-b27f577a-uc4k9k-cloud-search-3, made from e0f4655.
- Searches: 3 rounds of GitHub search over 22 angles, about 90 repositories in what it printed. 21 angles reported; splat-clipmap's result is unknown. Round 4 (5 angles) failed at once on the limit.
- Checks: it launched 23 sceptic checks and read 12: cs2smoke, cumulus, cloudrenderer, weatherbox, lattice, cesium, paintedclouds, sdfclouds, meshcloud, fovea, pmndrs-clouds, stormlab. It also read Cesium's cloud shader, newb-x's clouds.h, the lattice's weather.wgsl and incendium's licence and shaders itself.
- Messages: it sent the coordinator the first shortlist (03:14) and Update 2 (03:26); both are already in tools/workflows/cloud-shortlist-3.md.
- Report: it wrote a draft of tools/workflows/cloud-repos-3.md (head plus candidate groups A-E) in its working tree. It never committed it.
- Design panel: it launched four sceptics on its design (wf_d05dbb87-52f) at 03:29. None reported.
- Recommended design: one cloud volume that follows the player, 128x128x32 cells of 48x48x30 m from the ground to about 960 m. Light is kept in the volume (sun and upward optical depth, by column sweeps). The picture is a 16-step march with one read a step plus a rim noise read. Seeds come from the weather, the air box's rules plus latent heat and rain cooling, and the powers write into it. A storm is a cell painted by a life-cycle function. The far sky is a coarse volume or a column map. Second choice: opaque lit lobes drawn into the quarter-size cloud picture, then blurred.
- Sources it meant to port by hand (MIT or Apache): pmndrs/clouds (light grid only), weatherbox, incendium, StormLab, newb-x, weather3d, CloudRenderer, fovea, MobSky, and Cesium for the second choice.

## What it had left

What the session had left: read the design panel and the remaining checks; finish round 4 (the second round in a row with nothing better, the brief's stop point); write the design, ranking, per-power, ruled-out and "State of this report" sections; then commit, push and send the final summary. The builders' first step it named: measure on the phone the new march through a stand-in volume (16 steps x 2 reads at 344x137), then the 131k-cell step.

REPORT.md WAS NOT WRITTEN TO THE REPO. The harness refused my Write of tools/workflows/salvage/cloud-search-3/REPORT.md ("Subagents should return findings as text, not write report files"), and I did not work around that refusal. The full text (87,485 characters, sections 0-12) survives as the input of that refused Write call, line 364 of my transcript /root/.claude/projects/-home-user-biomesss/df24bade-d383-53b9-9c15-348dcb98f7db/subagents/workflows/wf_480ede32-f7c/agent-af75c9b5a2f365b55.jsonl. The coordinator can put it in place with:
python3 -I -c "import json; p='/root/.claude/projects/-home-user-biomesss/df24bade-d383-53b9-9c15-348dcb98f7db/subagents/workflows/wf_480ede32-f7c/agent-af75c9b5a2f365b55.jsonl'; [open(c['input']['file_path'],'w').write(c['input']['content']) for l in open(p) for c in (json.loads(l).get('message',{}).get('content') or []) if isinstance(c,dict) and c.get('name')=='Write' and c.get('input',{}).get('file_path','').endswith('cloud-search-3/REPORT.md')]"
One typo to fix after extracting: "joshbrew/webpgu_realtime_clouds" should be "joshbrew/webgpu_realtime_clouds".

What REPORT.md contains: a status table; a plain-words summary; the method and engine facts; the draft's candidates A-E verbatim plus everything the draft lacks (the partial Nightscape check, the round-3 finds, about 40 more repositories condensed from the agents' fields); an index table of every reported repository (commit, licence, whether the licence file was read and by whom, fit, categories, status); a table of all 23 checks; the session's three ranking statements plus a salvage-ordered top 10, marked; the DESIGN text verbatim with the source of each part, the light plan, the risk notes, the cost estimates and the look; a per-power table; the ruled-out list with reasons; plans next; the not-checked list; AI-addressed text found in repositories; and a list of the files.

## How faithful this is

High for what survived. All facts come from the session's transcript. No new searches were made and no gh api call was needed.
- Verbatim: the draft (head plus candidates A-E), the working notes (03:33 file plus the 03:39 append, which I found in the list_events data in my own transcript), the design-panel script, the arguments of every unfinished check and sweep, and the 24 printed agent-result blocks.
- Salvage text: the plain-words summary, the ordered top 10, the per-power source mapping and the index table. Each is marked "(salvage)".

Missing, and lost for good:
- the design panel's four verdicts;
- the dliflow and fableflight checks (both finished, but the results are lost);
- Nightscape's technique claims (its result was cut after the licence and risk parts);
- the weather3d, newb, huamo and mobsky checks (outcome unknown);
- the realfire, bakedvol, gtl-voxelclouds and conetrace checks (failed on the usage limit);
- the splat-clipmap angle and all 5 round-4 angles;
- every field the session itself printed cut short (its dump.py limits and greps). The workflow journals were on the stopped container.

The session never wrote a final ranking or the per-power section; both are rebuilt from its messages, notes and DESIGN item 7. Raw third-party shader source it printed is left out on purpose.

Never done by the session: phone measurements, per-candidate power mapping, picture comparisons with the owner's photo.

Memory: nothing new to save, and nothing in memory bore on this task.

## Files

- /home/user/biomesss/tools/workflows/salvage/cloud-search-3/transcript-extracts.md
- /home/user/biomesss/tools/workflows/salvage/cloud-search-3/recovered-draft-cloud-repos-3.md
- /home/user/biomesss/tools/workflows/salvage/cloud-search-3/recovered-notes-search3.md
- /home/user/biomesss/tools/workflows/salvage/cloud-search-3/recovered-workflow-design-panel.js
- /home/user/biomesss/tools/workflows/salvage/cloud-search-3/recovered-workflow-args.md
