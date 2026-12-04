# clouds-new (round 5, restarted): the new clouds

Branch ccr-b27f577a-uc4k9k-clouds-new. Carries on clouds-volume (salvage: tools/workflows/salvage/clouds-volume/) and
owns the near and the far sky. Brief: tools/workflows/r5-prompts/clouds-new.txt.

## Log
- 04:5x Recovered patch applied on fdfcb2b (fbf7c15), dev merged (50ca838), build 482, unit tests pass, pushed.
- Fact sheet brought up to date: notes/clouds-new/FACTS.md. Design panel (3 designers) launched; judges wait for the
  cloud-search-2/3 reports.
- Storm interface fixed by the storm session (notes/storm.md on its branch @ 4c984ee): engine.skyFx.storms, 4 slots
  x 12 floats, world metres: x, z, radius (1e5 whole), strength (0 empty), grown, age, life left, life left s, held,
  whole, rain, kind (0 storm, 1 rain only; slot 3 = Water's wide rain). Storms stamp gather into the marks map; gust
  brushes (mode 0.25) do not push clouds. The new clouds read this list (cloudseeds' own storm format goes).

## Before (build 482 = dev 49168de + the unused seeds module; software GPU, ms a run, median of 24 frames)
Prairie, 1204 x 540, march 241 x 108, 30 steps (tools/tests/cloud-time.js, port 8081 = the old build kept in the
scratchpad):

| view | sim: clouds | sim: rain and shadow | pass: clouds | pass: cloud history |
|---|---|---|---|---|
| ground | 18.7 | 7.3 | 311.6 | 44.5 |
| up (pitch -0.6) | 18.4 | 6.9 | 418.9 | 44.3 |
| 300 m | 18.5 | 9.1 | 454.2 | 47.7 |
| inside (520 m) | 20.4 | 9.5 | 234.9 | 49.3 |
| down from 1000 m | 18.6 | 7.4 | 310.1 | 45.2 |

Phone at build 426 for scale: pass clouds 2.34 ms, history 0.24, sim clouds 0.06. Before pictures: the salvage's
before-prairie-*.jpg and notes/regression-439/*.jpg (prairie and snow, ground/up/300/600 m).

## Design (chosen; the panel's three designs are in notes/clouds-new/design-*.md)
All three designs agree on the core, and that is what is built:
- **The cloud body CV**: rgba8unorm 3D, 128 x 128 x 32 cells of 48 m (6144 m, the air box's span), laid in a frame that
  drifts with the wind aloft (engine.cloudDrift) and wraps: the mean wind moves the clouds for nothing, the window's
  moves copy nothing (CV and CM are skipped by Sim.shift). Layers uneven: y = Y0 + 1600 (0.3 w + 0.7 w^2), 15 m thick
  at the floor, ~40 m at the base, 85 m at the lid; Y0 = the clouds' ground - 120 m (cloudground.js), so the volume
  reaches from below the ground to ~1480 m over it. Channels: cloud water/2, murk (smoke), optical depth toward the
  sun, optical depth from above (both /8: filters linearly; pmndrs/clouds' light grid, as idea).
- **The one height figure**: CLOUD_BASE (wgsl/cloudbody.js) = 190 m over the clouds' ground (was 370-490 m).
- **Seeds** (src/gpu/cloudseeds.js, from the stopped session): 32 x 32 seeds of 672 m in the drifting frame; a GPU stage
  'cloud seeds' paints the seed map CM (256^2 rgba16f over the 21.5 km period, every 4th frame) from 9 seeds a texel:
  strength, base, top (a heap = a cluster of a middle dome and three shoulders placed by the seed's own number; a
  deck flat-topped), flatness. Storms come from the storm package's list (engine.skyFx.storms, 4 x 12) through
  CloudSeeds.setStorms (or the one tower skyFx.storm until the storm branch is merged).
- **'cloud body'** (sim stage, a quarter of the volume a frame like the air box): step 1's rule is "the cloud is what
  the seeds want, and what the air box holds (steam, cloud a power made, smoke as murk)"; the light is carried from
  the copy before: from above by the three layers over each cell, toward the sun by one read 72 m that way (so it
  settles in about a second and the march takes no light steps).
- **The march** (VOL_MARCH in wgsl/clouds.js): three stretches, each a fixed number of steps whatever the eye's height
  (no dearer under the base or inside): the band the clouds stand in, inside the volume (N = the governor's steps),
  one volume read a step plus one noise read only at rims (the inside is solid: no grain; bases flat); the murk under
  the band (4 steps, smoke and fog); beyond the volume the far sky from the seed map alone (8 steps, a column from base
  to top, lit by its depth), cross-faded with the volume over 2640-2960 m from the box's middle. High layers (cirrus,
  altocumulus) kept as they were. Inside a cloud: thinned near the eye and carved into lumps there, so flying through
  shows lit and shaded lumps over a few hundred metres, not a grey screen.
- **Shadow**: one read a texel (the volume's optical depth to the sun at the band's floor; far columns beyond), the
  whole map each frame; cloudShadow and every reader unchanged.
- Old clouds stay behind `?oldclouds` until step 5 removes them.
Open (to decide in step 2, after the judges and the search reports): replace the air box C by the body or keep it
beside (now: beside, C feeds the body); keep the marks map as source/sink or move the marks onto seeds (now: kept);
far sky: the seed-map columns (now) or the puffs.
