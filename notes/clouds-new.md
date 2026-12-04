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

## Step 1: the march of the volume (stand-in rule: the cloud is what the seeds want), measured
Prairie, software GPU, ms a run (median of 24 frames), same views as Before; the band took 30 steps here (the new
table VOL_STEPS = 24/18/14/10 came after):

| view | pass: clouds old -> new | cloud history old -> new | sim: cloud body (new, every frame) | sim: cloud seeds (new, every 4th) |
|---|---|---|---|---|
| ground | 311.6 -> 59.8 | 44.5 -> 21.5 | 16.3 | 16.4 |
| up | 418.9 -> 89.3 | 44.3 -> 22.1 | 16.5 | 15.7 |
| 300 m | 454.2 -> 86.0 | 47.7 -> 22.6 | 16.6 | 16.9 |
| inside | 234.9 -> 82.0 | 49.3 -> 20.9 | 16.5 | 16.3 |
| down from 1000 m | 310.1 -> 72.4 | 45.2 -> 20.2 | 16.4 | 16.1 |

The march costs a fifth to a quarter of the old one in every view, and no more under the base than elsewhere. The
shadow (inside the history pass) is one read a texel now. The old air box stage still runs (it feeds the body).
Pictures: notes/clouds-new/step1-prairie-ground.jpg, -a300.jpg, -above.jpg (heaps with flat grey bases and lit tops,
the far sky from the seed map beyond 3 km).

## Judges (notes/clouds-new/judge-*.md) and what was taken
Both judges: (a) keep the air box C beside the body, feeding it (rain, K and its readers depend on C; replacing it buys
nothing visible); (b) keep the marks map as source and sink, with a FAST rate (step 1's relaxation made a heat hole
take ~a minute to open: fixed, tau ~1.5 s where a mark is); (c) far sky: the seed-map columns (CM already is the 2.5D
column map); the puffs rejected for now (never compiled, new instanced pipeline, CPU sort, hand-matched light).
Bugs they found in step 1, all fixed in step 2: odK counted layer k+3 twice; Reset did not restore the new sky (now
seeds.reset() and every cell set afresh for 4 frames); the fresh flag lasted 1 frame of 4; cells brought in by a window
move held wrapped content from 3 km behind (now set to the target for the 4 frames after a move); CloudSeeds.region()
made a closure per call (garbage each frame: now a method); C's cloud shadowed the ground twice (SKY2D's K.y is now the
smoke's shade alone with the new clouds); one extinction (0.03/m) for light and march; the seed map's work spread over
4 frames (slabs) instead of a spike every 4th; VOL_STEPS 18/14/12/10 (the phone judge's read budget).
Taken for later steps: first-contact refinement and steps placed inside each column's span (search-2's cure 1, grain
2.48 -> 0.81) if the grain shows; the history's plain 9-sample min/max box with a count to 16 (never the mean +- k sd
form); rain shafts from the storm list; storm tops above the lid; marks in the far sky (CM reads the map).

## Step 2: the body's own rules
'cloud body' now: carried by the air (only what moves unlike the drifting frame: the ground wind near the land, the
powers' winds and whirls at three times their strength at cloud height, the black hole's spiral; rising over heat,
in growing cloud, up a lift, over a mountainside; sinking where gravity is heavy; rewound time runs it back); forms
inside the seeds (tau 18 s) and fades outside them (40-70 s, faster in dry air); the marks map's burnt and gathered
cloud as target, at a fast rate where marked; cells at the box's rim and cells a window move brought in take the
target at once; C's steam and cloud taken in full under the base and only beyond the weather's own above it; heavy
cloud (f > 1.4) rains out; direct sinks: heat and flame burn the column over them (strong heat all of it), a wide
freeze makes it fall out, the black hole's core swallows it, the flyer parts it (70 m round the eye). 8 bits a
channel, dithered before storing.

### Step 2 measured
- Reactions counted (tools/tests/cloud-react.js: the cloud in a column of 300 m (the hole's 600 m) round the power,
  read back from the volume; prairie; the steps run mostly undrawn, so the marks map is painted on only a few frames
  and its share is understated): no power (the drift alone) 200 -> 197 -> 186 at 0, 1, 5 s; heat 205 -> 180 -> 160;
  black hole 243 -> 233 -> 172; a lift 195 -> 195 -> 192 (gathered cloud then only filled empty cells: changed so that
  gathered cloud heaps what stands taller, up to 620 m more).
- Pictures (prairie, ground, 300 m, above): varied heaps, merged masses, small ragged bits; ground shadows under the
  clouds (the shadow map from the body); no speckle after the rim-light fix.
- Unit tests pass (flight, powers, governor, lod, cloud-forms, bench-costs, move-harness --check: every move's arrays
  byte-identical); new node test tools/tests/cloud-box.test.mjs (the marks' box at the wrap) passes.
- Marks map test gaps (the cloud-marks review) fixed: no-compile.js and place-change.js ?marks fail when no mark was
  ever live; cloud-edits.js checks the box's one-texel margin holds no mark; cloud-box.test.mjs covers the box's growth
  and spans at the map's wrap. The gap in cloud-forms.test.mjs (marked and plain forms of the OLD march) goes with the
  old march in step 5.

## Step 5: the old clouds removed, whole
Gone: the weather-noise march and its shadow (CLOUD_MARCH/CLOUD_SHADOW and their marked forms, cloudField, weatherAt,
stormAt, cloudMove), their pipelines and bind groups, the skyFx whirl/push/lag warps and the shadow map's band logic,
F.sky slots 5-7, ?oldclouds, CLOUD_LIFT/CLOUD_BASE_K, CLOUD_STEPS (now VOL_STEPS 18/14/12/10 and FAR_STEPS 8/6/5/4
on the same 'clouds' knob), and the tests that only they used: cloud-forms.test.mjs (the marked/plain forms: its
review gap goes with them), cloud-map.js (a copy of weatherAt), cloud-marks-cost.js (marked vs plain shaders). Kept:
the noise textures (the high layers and the rim noise read them), the air box C (it feeds the body; rain and K), the
marks map (read by the body), CLOUD_RESOLVE (now a 9-sample box, count to 16), CLOUD_EDIT.
Bundle 1180 -> 1148 kB.
(K.y, sunlight reaching the ground through the air box: first made the smoke's shade alone, put back after the
coordinator's review: the ground state's warming, snow melt and drying read it. To keep the box's cloud from shadowing
the ground twice, the body's light leaves out each cell's own share of the box's cloud (it still counts in the
neighbours' hops: under power-made cloud the ground is a little darker than the box alone made it).)

## Checks after step 5 (head f862e51 and later)
- Rehearsals: `bench-dry check` prairie, snow, desert: each `errors: none`. `bench-dry costs`: "costs check: ok (legs 2,
  parts per leg 12/12, sweep yes)" (the dry run measures no GPU ms; the phone's Costs run reads 'clouds (march and
  history)' at the ground and hovering 300 m up).
- no-compile-marks.js: 0 creations (no power, heat held with marks live, after Reset). Unit tests: flight, powers,
  governor (knob table clouds 18/14/12/10), lod, cloud-box, bench-costs (27 bytes a frame), move-harness --check.
- Step 3 look (deck tops lumpy with thinning rims and gaps; more erosion at the tops): notes/clouds-new/step3-*.jpg.

## Review of the diff (one independent reviewer) and what was fixed
Checked correct by the reviewer: bindings vs Sim.build's order, struct layouts (CP 16 floats, RU 84), slab quarters,
the wrapped addressing and offsets, the window move's sign, nothing left of the old clouds, 6 textures in the march's
group, no new passes. Fixed from its findings: Reset and the first load left the near sky empty for 20-60 s (the fresh
flag now lasts 14 drawn frames: the seed map's latency + the body's quarters; tools/tests/cloud-reset.js: 6355 cloudy
cells before Reset, 8456 20 frames after); the band's top cut gathered towers and stormy cloud flat (now it takes the
gathering bound and the whole volume under a storm or called rain); the map's edge height was carried outward and cut
cloud in streaks (outside the map the ground is the sea); the aloft wind differed from the drift (now the frame's own
motion: no resampling aloft); a closure per frame in _cloudBody (gone); the drift was stepped after the body's numbers
(order swapped); two window moves within 4 frames (now added up); murk from above; the place's base figure wired
(0.08 x (figure - 1150): desert +48 m, snow -8 m); the dead sigma removed; the water reflection's plane put back at the
clouds' bases; stale comments.

## Report
**Branch** ccr-b27f577a-uc4k9k-clouds-new, merged with dev f0df5ae (2835bef and after).

**What the owner sees, in plain words.** The old clouds are gone. The sky's clouds are now one simulated body of
cloud, low over the land (their flat bases about 190 m over the ground; the desert's a little higher, the snow's
decks lie in its valleys between the peaks): heaps of many sizes, small ragged bits round big ones, masses where
neighbours merge, flat grey undersides, lit tops, lumpy rims, decks with gaps; their shadows on the ground. They drift
with the wind, are born, grow and die over 7-15 minutes. Flying into one is a soft, lit fog of lumps and gaps, never a
grey screen; at 600 m over the snow the land and the valley clouds show. From above they are seen as heaps over the
land. Beyond 3 km the same clouds are drawn from the weather's seeds, so the horizon is one sky with the near one.
- The powers, at any size: heat and fire burn a hole in the cloud over them within a second, which heals in about 5
  minutes; a lift heaps the cloud over it up to ~600 m taller; gravity gather gathers; the black hole winds the clouds
  round into it and swallows them; a wide freeze makes cloud fall out; the wind's powers push and tear the clouds
  (three times harder at cloud height, so a push shows within a second or two), whirls turn them; time slows, stops,
  speeds and rewinds them (rewind heals); the storms (the storm power's list) stack the seeds under them into a dark,
  heavy, taller mass with grey rain curtains beneath; a bolt lights the cloud from inside; flying through parts it.
  Wide and whole-map powers act wherever their area reaches (the marks map and the brushes carry their radius).
- Reset restores the sky at once.

**Counts and costs** (software GPU, prairie, ms a run, medians of 24 frames: compare ratios only; final build, 18
band steps):

| view | pass: clouds old -> new | history + shadow old -> new | sim: cloud body (new) | sim: cloud seeds (new) |
|---|---|---|---|---|
| ground | 311.6 -> 52.3 | 44.5 -> 25.8 | 56.9 | 4.6 |
| up | 418.9 -> 77.8 | 44.3 -> 30.1 | 61.1 | 4.8 |
| 300 m (just under the base) | 454.2 -> 62.9 | 47.7 -> 28.1 | 58.1 | 5.3 |
| inside | 234.9 -> 61.9 | 49.3 -> 26.0 | 53.6 | 4.3 |
| down from 1000 m | 310.1 -> 58.4 | 45.2 -> 26.5 | 56.6 | 5.0 |

The air box (sim: clouds, ~19) is kept. All the clouds' work together: about 376 -> 140 on the ground. The body stage
grew from 16.5 (step 1) to ~57 with its rules (the powers' loops, wind, marks, the air box, advection, light): by the
air box's ratio (19 here, 0.06 ms on the phone) about 0.18 ms on the phone; the march by the old pass's ratio (312 =
2.34 ms) about 0.4 ms. Estimates: the phone's Costs run is the judge. Reads per pixel: one volume read a step (+1 noise read only at rims), 18/14/12/10 band steps by the 'clouds'
knob, 4 murk steps, 8/6/5/4 far steps; no light steps. Memory +4.5 MB (the body twice, the seed map twice). Passes:
none added; compute stages +2. Nothing compiled or created in play (no-compile-marks: 0).

**Quick check for the owner**: stand in the prairie and look out (heaps low over the horizon, flat bases); fly up to
300 m and 600 m (between and through the clouds; no grey screen, the frame rate holds); hold heat under a cloud (a
hole within a second); hold a lift (a heap rises); make a black hole (the cloud winds in); look at the snow from a
ridge (decks in the valleys); Reset (the sky comes back at once).

**Risks for the phone**: the body stage is the heaviest new piece (about three times the air box here); the body writes an rgba8unorm 3D storage texture, never measured on the Adreno (fallback:
rgba16float, twice the memory); the new march is one loop with a texture read and a conditional noise read (flat, no
nested loops) - its phone cost is estimated, not measured: read 'clouds (march and history)' in the Costs run at the
ground and 300 m; the seed map's 9-seed loop (compute, spread over 4 frames). Knobs: band and far steps on 'clouds';
the body's share (4 frames) is fixed (not made a knob).

**Not finished**: storm towers above the volume's lid (a storm's mass is capped at ~1.5 km over the ground; its rain
and darkness are there); first-contact refinement / steps placed inside each cloud's span (search-2's cure 1: the
grain at 10 steps was not measured on the new march); the Sword's cut (the Sword is being built: a segment sink in the
body is the way in); the body's update share as a governor knob; from above the heaps still read a little like domes
(the coordinator's note), and the high altocumulus/cirrus layer is kept as it was.

**For the merge**: src/gpu/engine.js _skyPowers lost the whirl/push/lag warps (the storm branch changes this function
too: keep its storm list and tower, drop the warps); the storm list is read from engine.skyFx.storms when present
(the fallback is skyFx.storm); src/gpu/sim.js SKY2D unchanged; Sim.declare gained `reps`
(repeating samplers) and fields can be `wraps` (skipped by shift).

## Interface for the Sword (sword-show's request: a narrow line stamp)
Decided: cheap, done. `engine.cloudCut(x0, z0, x1, z1, hw = 6, burn = 2, life = 20)`: a straight cut through the
clouds along the segment (window metres at the call), half width hw m. The body burns a lane along it at `burn` a
second over its first 3 s (as narrow as its 48 m cells let it be: about a cell wide); the march carves the exact slit
(hw + a 6 m soft edge) while the cut lives, closing over the last 30 % of `life`; then the body's lane heals as any hole
does (cloud re-forms in its seeds, tau ~18 s). Two cuts at once; a new one replaces the older; Reset clears them. Cost:
none while no cut lives (a uniform branch in the march, a skipped loop in the body); with one, a few ALU a step.
`engine.cloudBase` (window y of the clouds' base) is set every drawn frame, as sword-show asks. The Sword's round burn
stamps through the marks map (sword-show's _cloudEdits lines) still work: the body reads the marks map.

## The coordinator's code review (of 7302d6f), checked at 51a9fcd and fixed
- F2: the murk stretch was marched before the band even for an eye in or over the band looking down (murk behind a
  cloud drawn in front of it, first contact taken from it): the stretches now go in the order the ray meets them.
- F4: K.y put back with the box's cloud in it (the ground's warming, melt and drying read it; see step 5's note).
- F5: under a rewind the clouds aloft moved downwind faster: now mv = (horiz TS back - frame) dt.
- Sword cut counted (cloud-react.js powers=cut, a 60 m column across the cut): 24 -> 23.9 -> 14.5 at 0, 1, 5 s (the drift
  alone 199 -> 195 -> 183 in its 300 m column): the lane opens.
- F6: the rim lumps' tile (760 m) did not divide the frame's wrap (6144 m): now 768 m.
- The other four (Reset refill, band top and gather, closures, ?oldclouds) were already fixed by my own review.
- Picture after these fixes: notes/clouds-new/final-prairie-a600.jpg (600 m over the prairie: the land and the heaps round it, no grey screen; regression-439's case).

## Merge of dev 8f2a079 (storm, wide-water-ice, folk-weather)
- engine._skyPowers: the storm's list (fx.storms, 4 x 12, world m) and its one tower (fx.storm) kept; the whirl, push
  and lag warps dropped (the body carries those powers). endStorms clears the list and the tower.
- A storm's gusts (wind brushes of mode 0.25) must not carry the clouds (notes/storm.md): Sim.writeUniforms now sets
  the stream's spare slot 6 to 1 for them and the body skips such streams. storm.test.mjs's two push checks (on the
  removed warps) became checks of the gust mark; all its checks pass.
- The whole-map storm with the body (tools/tests/storm.js size=whole, prairie): the seeds under it stack and grow heavy
  everywhere (cover 0.95), the band's top opens to the whole volume, rain curtains everywhere (the rain shafts read the
  list's radius 1e5); the sky map rains in 8100 of 9216 columns, the light at the player 0; picture:
  notes/clouds-new/merge-whole-storm.jpg (a dark grey overcast, rain). The tower's 2600 m / 0.6 is only read by the
  shadow readers' floor dip now.
- On the merge: every node test passes (bench-costs, cloud-box, flight, folk-blame, governor, lod, makerect, powers,
  storm); no-compile-marks 0 creations; prairie rehearsal errors: none.

## The coordinator's fresh review of cec64a7 (tools/workflows/reviews/clouds-new-cec64a7.json): fixes
Merged dev 7c4585a first (no src conflicts).
- N1 (major) a lift over a tall heap had its gathered top cut flat: the band's top is now the tallest seed (at least
  220 m) + 620 x the gathering bound + 60 m while a gather mark lives.
- N3 (major) storm rain curtains past 2.5 km and down to the ground: the rain is now one analytic sample per live shaft
  (rainShafts in VOL_MARCH): where the ray passes nearest the shaft's middle, the whole of its stretch inside the
  column from the ground up to the base (the clouds' base - 20 m), out to maxd, with the streak noise there; the murk
  stretch (smoke, steam) reaches the box's edge. Pictures from 1, 3 and 6 km at 150 m up
  (notes/clouds-new/fix2-storm-*.jpg): the storm a tall darker mass at 3 km, its top in the far sky at 6 km.
- Heavy (storm) cloud now shades dark (its stored light depths deepened by up to 4 and 6 where the cloud water is over
  1), near and far; a storm lowers its base by 50 m (was 90).
- Inside a cloud (a storm's above all) the near few hundred metres are capped thin (0.004/m to 250 m, rising to
  0.064/m at 900 m): the ground below and ~300 m of cloud show; inside a storm's base it is still a dark fog (as it
  should be).
- B1 (major) and L1 (major) after a load or place change a quarter of the near body stayed empty and the seeds were
  worked out at cloudiness 0.5: the body is now set afresh counted in steps of the simulation (VOL_FRESH = 20 steps:
  the seeds sent, two rounds of the seed map, a round of the body, slack) whenever the seeds are made, or the weather's
  cloudiness jumps by more than 0.05 (squall 0.1), with every seed worked out at the world's weather first; Reset the
  same. cloud-reset.js now checks per quarter at load+24 against Reset+24: prairie [1, 1, 1, 1.02], test place
  [1, 1, 1, 1], both ok.
- N2 the sun's light hop wrapped across the box's edge: a hop that would leave the box takes the seed map's column
  there (as the far sky lights it).
- N4 the powers' wind blend went over 1 (clouds moved against the wind): now mix(horiz, power wind x (1 + 2 aloft),
  min(F, 1) low).
- N5 Reset blinked the clouds out: Sim.reset no longer clears the body and its seed map after the load (the fresh
  steps retarget every cell; the old light stays until the new replaces it).
- B2 reset-storm.js rewritten for the body (the storm's tower and list and the seeds' storms gone at once; the shadow is
  drawn whole every frame).
- L2 grain and sparkle: the rim erosion fades out where a step is longer than the lumps (90-420 m) and the inset remap
  is widened by the step (prefiltered), in the band and the far sky.
- L3 a darker flat underside (deep bodies' sky light 0.6 of the low sky's, the many-times-scattered sun weighted more to
  the tops): notes/clouds-new/fix2-prairie-a300.jpg, -a600.jpg against final-prairie-a600.jpg (before).
Timings after (prairie, software GPU, ms a run; this run's air box 15 against 19 before: the machine was less loaded,
compare ratios): pass clouds ground 35.4, 300 m 41.2, 600 m 49.6; history 16.5/16.1/18.4; cloud body 46.8/43.9/49.7;
seed map 3.4. Against the air box of the same run, as before (body ~3x the air box, the march ~2.4-3.3x).
no-compile-marks: 0 creations. Unit tests: all nine pass.

## What changed since cec64a7, in plain words
- A lift held under a tall cloud now heaps it up fully (its top is no longer cut flat).
- A storm's rain curtains show from far off and reach down to the ground; a storm's cloud is dark grey, near and far.
- After loading or changing place the near sky is full of cloud at once (no empty quarter growing back for a minute),
  built from the world's own weather; the menu's Reset no longer blinks the clouds out.
- Ground shadows toward the sun come from the right clouds; pushed clouds move the way the wind power sends them;
  cloud rims sparkle less; cloud undersides are a darker flat grey; inside a cloud one sees a few hundred metres.
Checks on the final head: rehearsals prairie, snow, desert: errors none, 30.00 fps, late frames 0, hitches over 50 ms
0; no-compile-marks 0 creations (on the build before the last, which changed only a CPU figure: the storm's base
drop); the load test (cloud-reset.js) ok in the prairie and the test place; all nine node tests pass.
Not fully fixed: L3 (from above the heaps still read somewhat as domes; darker undersides only) and L2 (prefiltered,
not the first-contact refinement; the grain at the phone's 10-step level is not measured). The other eight are fixed.
