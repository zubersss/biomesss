# Biomesss performance plan for build 1236

## Goal and scope

Target 30 displayed frames per second on a warm Galaxy S23 Ultra through movement, storms and repeated casts. The budget is 33.33 ms per frame. Check real frame intervals alongside GPU timestamps because work can queue behind a frame that is still running. Treat a comfortable standing view as the starting point.

The play URL uses `?performance=1&v=1236`. It opens the five playable choices. Phone check carries the same profile across the four biomes. Omitting `performance=1` restores the ordinary rendering budget. The two modes remember quality separately. The performance setting trades some resolution, distant detail and background particle capacity for headroom. Dawn, dark grading, spell lighting, the original animal models, cloud history and physical interactions remain enabled on WebGPU. Ordinary play still uses the million-grain pool.

## Initial review

Build 1235 ran on an Intel Gen12LP adapter using Chrome WebGPU, an 880 × 414 touch viewport at DPR 1 and a seeded prairie. The fixed replay used readback presentation with the governor disabled, 30 Hz game steps, and a wait for each submission to finish. It sampled 24 frames per section, 20 for the orb. The first two views were at night, then the character flew just above the ground in daylight. This measures individual GPU passes. It cannot establish the actual phone frame rate.

The main picture accounted for 22.56 ms on average during Whirl and 25.41 ms during the final climb. Particle simulation averaged 2.64 ms and 2.27 ms in those sections. The cloud march was under half a millisecond. The first priority is the amount of scene shading and overdraw, followed by idle particle work and intermittent CPU or memory stalls.

| Prairie replay | 1235 GPU median / p95 ms | 1236 prototype, matched size | 1236 prototype, performance start |
|---|---:|---:|---:|
| Ground | 16.08 / 18.21 | 11.43 / 15.67 | 13.24 / 15.10 |
| Orb | 18.43 / 20.95 | 15.70 / 16.24 | 17.95 / 20.67 |
| Whirl | 33.35 / 35.49 | 21.63 / 22.34 | 40.25 / 41.67 |
| Gather | 25.01 / 28.96 | 22.88 / 23.34 | 19.63 / 20.05 |
| Growth | 22.12 / 22.73 | 33.41 / 37.79 | 41.83 / 46.25 |
| 300 m | 35.38 / 44.60 | 23.45 / 25.02 | 21.69 / 22.02 |

The first two columns rendered at 808 × 380 and the last at 660 × 310. The fixed capture bypasses the adaptive response. Times for unrelated passes also moved together across runs, including the water depth pass at 0.51, 0.34 and 0.67 ms during Whirl. Single runs cannot separate GPU clock changes and host contention from code changes. Whirl, the release tail and Growth remain important stress cases. Repeat on the target phone before drawing conclusions about sustained FPS.

## Changes and verification

1. **Picture budget.** Cap the base render target at roughly 750,000 pixels for the performance profile. Start at 75% per axis. Use 68% under pressure and allow recovery to 82% with headroom. These limits keep the starting scene near or below 422,000 pixels even on a wide screen. Preserve sharpening and the independent sky resolution. Check direct canvas sizing and explicit resolution overrides.
2. **Stable detail.** Use the existing economical plant, far-land, cloud and simulation schedules. Keep real physics active. Avoid using a quiet patch of ground to justify expensive cloud or terrain changes just before a flight. Verify that other profiles keep their previous limits.
3. **Adaptive response.** With a GPU timer, consider both the 16- and 32-frame utilization windows. Reduce resolution when sustained work approaches the deadline. A second path reacts to at least three missed deadlines in 15 frames. Respect page time, settling, cooldowns, benchmark overrides and measured recovery. Exercise a long quiet tail after a synthetic overload.
4. **Pacing and input.** Track the nearest refresh for each 30 Hz deadline. Cancel pending callbacks on a restart. Keep elapsed time during deferred submissions. Defer before consuming input if a performance frame would queue behind two submissions, or one while loading deferred pipelines. Validate 48, 60, 72, 80, 90, 120, 144 and 165 Hz. Use the same late-frame rule in the meter and reports.
5. **Particles.** The performance profile uses 500,000 secondary grains plus 65,536 primary slots. An idle bank needs 821 workgroups and a full bank needs 1,954. Ordinary play uses 1,641 and 3,907 respectively. A source reopens the whole bank immediately. Keep it open through the maximum release lifetime with a margin and suspend aging during local time effects. Retain the four independent draw lists, their 28,672 visible points per bank on mobile, stable rank fades and material history. Test cold starts, overlapping sources, pauses, throws, Whirl, Gather and Growth.
6. **GPU shading.** Remove redundant sampling, skip invisible ranks before particle fetch and reuse projected coordinates in the main view. Verify the indirect draw bound, active brush order, shader compilation, physical contact and release trajectories.
7. **CPU and garbage collection.** Reuse movement and collision results, cache body lengths, compact fog and bolt lists in place. A seeded 6,400-frame Node simulation with 15 people and 28 animals retained the same tracked state digest. The diagnostic run allocated about 348 MB versus 786 MB previously. Allocation totals vary by runtime.
8. **Asset loading and lifetime.** Share pending downloads, overlap independent texture uploads and keep compressed source bytes available for rehydration after collection. Weak references allow about 64 MiB of potential savings across the four biomes based on asset sizes. Actual memory depends on the browser and live references. Release the world and collision worker on return to the picker. Test recovery after a missing asset, a slow asset and an evicted decode.
9. **Access and diagnostics.** Show the active target on the picker. Use static silhouettes and put playable choices first, without any new downloads. Include the profile in the performance report. Check short landscape layouts and the transition back to the menu.

## Live check and limits

The prototype fixed replay above preceded the final safety checks. On a separate live canvas run, Chrome lost the Intel D3D12 device during the power sequence. The cause is unresolved. The final solver keeps an explicit eight-slot brush loop, initializes the visibility masks and bounds both indirect counts and offsets. Shader checks covered six flag combinations.

The subsequent million-grain live run completed the route and released the world on quit with zero GPU errors. Ground, Gather, Growth and flight showed p95 intervals of 33.5, 33.6, 33.8 and 33.8 ms over the final 60 frames in each section. Whirl stalled severely during this run on the 8 GB shared-memory PC. Only six frames completed during that section before the test's time limit. The process ran under memory pressure.

The lighter reserve completed all five 85-frame sections without device loss or a timeout. This became the performance default. Append `&million=1` to compare the larger reserve. A smaller simulated pool can change the mix and distribution of visible particles even with the same draw budget.

| Live prairie, 500k secondary grains | Wall FPS | Late frames | GPU mean, final 60 frames |
|---|---:|---:|---:|
| Ground | 29.56 | 2 | 12.87 ms |
| Whirl | 27.80 | 3 | 19.44 ms |
| Gather | 25.68 | 2 | 20.10 ms |
| Growth | 29.23 | 5 | 17.19 ms |
| 300 m | 28.37 | 9 | 19.05 ms |

The governor stepped from 660 × 310 to 598 × 280 during Growth. Several long intervals pulled down the averages. These are short local samples. Sustained 30 FPS remains a target and no Galaxy S23 Ultra was connected for validation.

## Phone validation and next decisions

- Run Phone check with the same orientation, browser, screen mode and power state for both profiles. Repeat after at least ten minutes of play. Compare median cadence, p95 interval, late count, hitches above 50 ms, resolution, picture time and particle time by biome. Record cold and warm results separately.
- On the prairie, start on the ground, fly through 300 m and enter a storm. Hold Whirl, sweep through flowers, release, then Gather, throw and cast Growth at the same field. Watch for gaps as the drawing budget changes. Repeat after the reserve has gone idle.
- In the jungle, turn quickly under the canopy and cast an orb at night. Check trunks, foliage, village shadows and water for flicker or a bright edge. Verify that paths remain visible with the darker grade.
- In desert and snow, lift loose ground, release it over water and fly away before it lands. Check collisions, material identity and the frame interval during the release. Change places repeatedly, hide and resume the tab, then return to the picker.
- If the picture dominates misses on the phone, isolate terrain, cutout trees, flowers and transparent particles using Costs before changing any art. If GPU time is low while the page stalls, profile streaming, collision work and shader compilation. If a regression appears only after heating, compare the same scenes at the same quality levels and reduce sustained load first. Keep the ordinary profile as a control.
