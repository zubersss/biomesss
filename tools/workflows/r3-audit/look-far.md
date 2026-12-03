AUDIT look-far of ccr-b27f577a-uc4k9k-preview-r3 at d8a0992 (build 262)

Overall: from the air the merged build holds together well in all three worlds. The desert at 300 m, 1000 m and the ceiling looked right. Sunset from the ground looked right. Far villages at 3-5 km read as specks with smoke. At the world's rim, from 1400 m with clouds off, there were no stripes. I found no seam at the window edge on the prairie at 300 m, before or after a move. What the owner will notice most when flying:
1. In the snow world, the "comb" on the valley walls from 250-300 m. It is confirmed as the snow's share of the fall-line streaks, and a one-line change removes it (pictured below).
2. On the prairie, the creek stops dead at the window edge. Beyond it the coarse world has the creek's bed and its line of trees, but no water.
Two round-2 proposals did not hold up when I measured them:
- snow-valley's look-9 change (snow share in meanC from cold*0.12 to 0.3) changes nothing measurable from 300 m.
- look-7's cloud holes are not lost history: every pixel holds 8 marches at clouds levels 2 and 3. At level 2 I counted 0 pinholes.
The prairie start sits under a cloud, so 3 of 5 spots I sampled at 1000 m are inside it (flat grey). That is the cloud-height question, which waits on the owner; I left it alone.

All pictures are 1204x540 on the software GPU. Most are ?nogov&clouds=2 (the phone's clouds level). The A/B stills hold the game and draw a fixed number of frames by hand: my scratch copy of still-ab.js takes views from the URL. A/B variants were built in a scratch worktree, served on 8081, against dev on 8080. The worktree also has debug output modes on the reserved slot F.worldx[0].y. Picture paths are in my container, under /tmp/claude-0/s/206109732826/scratchpad/p/. The full report is /tmp/claude-0/s/206109732826/scratchpad/audit-look-far.md.

## look-far-1 [quality] Snow valley walls from 250-300 m: the comb is the snow's share of the fall-line streaks. Fading it by pixel size removes it
- severity: high (the first thing seen on taking off in the snow world, on both walls); effort: S
- files: src/gpu/wgsl/painted.js:675, `snowCover`. The term is `(streak - 0.5) * 0.32 * faceS`. `streak` is read at 626-632: two textureSampleLevel calls, 9 m across, 70 m along the fall line.
- evidence:
  - A/B, same still, snow start, 250 m up, looking down (pitch 0.85), and two 300 m views. Base: p/comb/base-*.png. Variant with only this term faded: p/comb/var-*.png. 2.6 % of pixels change, all on the walls.
  - Crops at 2x: p/comb/crops-d250.png (top: right wall, base on the left, variant on the right).
    - In base, every snow patch on the walls has a combed, scratched edge: rows of thin white teeth about 2 m apart, running down the slope.
    - In the variant the same patches have clean, soft-edged outlines.
  - The 300 m look-out view shows the same on the right wall: p/comb/cmp-o300.png, base on top.
  - This confirms far-flight's diagnosis (streak = 0.5 removed the comb) and narrows it to the snow's share.
  - Fading the rock's share as well (rock *= 0.62 + 0.6 * streak, line 656) made no visible difference at 250 m (p/comb/crops2-d250.png). Leave the rock streaks alone.
- fix: line 675: `(streak - 0.5) * 0.32 * faceS` -> `(streak - 0.5) * 0.32 * faceS * (1.0 - smoothstep(0.2, 0.5, px))`.
  - From the ground and up to about 100 m, px is under 0.2, so the gullies are kept where they read as gullies.
  - Optional free saving, exact because the weight is 0: at line 627, `(L.y > 0.0 && slope > 0.6)` -> `(L.y > 0.0 && slope > 0.6 && px < 0.5)`. Snow-only steep pixels beyond 0.5 m/px then skip the two streak reads; rock pixels still take them.
- gain: the walls read as patchy snow on rock, not combed. Both edits cost nothing.
  - The optional gate saves 2 of about 27-46 texture reads on far snowy steep pixels (the snow terrain at 300 m is 27 reads/px in the window: far-flight's ground-gates table). That is about 5 % of the terrain fragment's reads there. On a 300 m snow view, where walls are a large share of the screen, I estimate 0.03-0.1 ms on the phone. This is an estimate from read counts, not measured.
- phone cost / risk: none. Snow patch edges on walls far off become a little rounder and blob-like, as the variant crops show.

## look-far-2 [quality, seam] The prairie creek ends at the window edge; beyond it the coarse world has its bed and its trees, but no water
- severity: medium (seen whenever one flies along the creek at 200-400 m, about 400 m from the start); effort: M
- files: src/world/stream.js `packWorld`/`shoreCode` (300-339) read `d.layers[k*4+3]` of the coarse world as built (map.js:67). The coarse world's own build (the prairie world generator) has no water along the creek.
- evidence:
  - views-water creekedge (prairie, 250 m): p/water/w-creekedge.png and its crop p/water/crop-edge.png.
    - The creek is a thin cyan zig-zag line (3 m cells) that stops abruptly about 400 m ahead.
    - Past that point the row of trees that lines it carries on toward the horizon, along a dry groove.
  - Debug still of the same view (red = beyond the window, green = water depth read by the shader): p/water/cmp-edge.png. The green line ends exactly where the red begins. Beyond, Vw.w = fw.water = 0 along the creek's line.
  - The coarse world map (node tools/mapview.mjs prairie out.png world, crop p/water/world-home.png) shows why: the creek's channel runs south out of the home map as a grey groove with no blue in it. Only ponds and lakes have water in the coarse world.
- fix: give the coarse world the creek's water at load time, so shoreCode's 1-cell stream path ("a stream one cell wide keeps about the width it has", painted.js:84) draws it beyond the window. Two possible ways:
  - (a) in the prairie world generator, lay a shallow depth (about 0.2-0.5 m) in the coarse cells along each kind:'creek' source's channel down to where it joins a river or pond;
  - (b) in the coarse build, mark a coarse cell wet when the channel's carved depth there passes a threshold.
  - Check with views-water creekedge and creek300, and tools/coarse-match.mjs (the window and the coarse world must still agree at the edge band). Check the snow world's home stream the same way: snow-rivers.js has a separate point ground.
- gain: rivers and creeks run on past the window edge instead of stopping, while flying.
- phone cost / risk: 0 ms per frame (load-time data). Risks:
  - The coarse world's water feeds the far land's shore darkening and the shapes' shoreK (painted.js:126-129), so the banks change a little beyond the window.
  - The villages read the coarse world (villages.js:39) for dry spots, so check that village placement does not change, or update home-hash on purpose.

## look-far-3 [quality] look-9: snow-valley's proposed meanC change (snow share cold*0.12 -> 0.3) does nothing measurable. The dark-mat gap lies elsewhere
- severity: low; effort: S (to drop the proposal) / M (a real fix, if wanted)
- files: src/gpu/wgsl/painted.js:984 (meanC), 978-983 (gapC/aslant, covMeanA)
- evidence: far-forest.js (snow start, 300 m, look out, views all/nocrown/noplants), dev against the variant with 0.3. My scratch analysis (t/ffstat.py) measures luminance on the pixels the wash changes by more than 30.
  - dev (0.12): 35,543 wash pixels; with wash 99.1; trees only 142.9; wash only 100.3; the drawn trees' own pixels 118.0.
  - 0.3: 37,055 wash pixels; with wash 100.4; trees only 142.7; wash only 102.9; drawn trees 117.6.
  - The forest gets 1.3 lum lighter, against a gap of 19 lum to the trees drawn one by one. The pictures cannot be told apart: p/ff/cmp.png, dev on top, 0.3 below.
  - Why: snowy pine crowns near the eye carry only about 6 % snow on average. Their tops take snowy*0.75 at most, and over a dome crown the smoothstep on n.y averages 0.13 (my Monte Carlo), so 0.45 x 0.13 = 0.06. The far mean's 0.12 is already above that.
  - The darkness from 300 m comes from two things: covMeanA's aslant term turns the gaps into crown colour seen side-on (F.crown*0.75), and the leaf colour is multiplied by 0.85.
  - Note: in this view the forest below the start reads as a forest of dark pines, not a smear (p/ff/base-all.png).
- fix: do not ship the 0.3 change. If the owner finds the forest too dark, the lever is the aslant gap colour in cold places: the sides of snowy pines, like hiC's mix(1.0, 1.4, cold*...), instead of F.crown*0.75. Match it against the drawn trees' 118 with ffstat. I did not test this.
- gain / phone cost: none / none.

## look-far-4 [quality] look-7 cloud holes, measured as PLAN-R2 asked: the history is kept everywhere and the pinholes are gone at level 2. Level 3 is grainier
- severity: low; effort: none (close look-7)
- files: src/gpu/wgsl/clouds.js CLOUD_RESOLVE / CLOUD_MARCH
- evidence:
  - cloud-history.js, prairie, 300 m, after 40 frames:
    - ?clouds=2: counts [0,0,0,0,0,0,0,0,100,0] (100 % of 480x216 history pixels hold 8 marches, meanDyn 0).
    - ?clouds=3: the same.
  - Pinholes, counted on its picture (sky region 1000x250: pixels inside cloud, 7x7 mean blueness under 25, with blueness more than 30 above that mean): 0 at level 2, 3 at level 3.
  - Crops at 3x: p/hist/c2-crop.png and p/hist/c3-crop.png.
    - Level 3's big cloud has a mottled, cauliflower-grained body, a ragged edge, and two single sky-blue dots near its top.
    - Level 2 is smooth.
  - So whatever made the audit's holes is not lost history. On this build they show only at level 3, which the governor takes last (loss 5).
- fix: close look-7. If level 3's grain is to be worked on, it is a march-step question (10 steps): measure it with this same pair, not with a resolve change.
- gain / phone cost: none / none.

## look-far-5 [quality] What is left on the snow walls after look-far-1: a fine diagonal hatch on bare rock at the sun's terminator, from the rock's crag normal
- severity: low; effort: S; verdict: plausible (diagnosed, fix not tried)
- files: src/gpu/wgsl/painted.js:660 (craggy: n += (nNear ... ) * 0.5 + (nMid ...) * 0.5) * rockAmt * (0.25 + 0.75 * face)), 1033-1035 (nl, direct)
- evidence:
  - Debug stills of the 250 m snow view with clouds off (p/dbgs/crops-l.png):
    - The hatch, short dark diagonal dashes about 2 m apart, is in `direct` and in `nl`.
    - It is not in `lit` (shadows only), not in the albedo, and too faint to see in the normal output (p/dbgs/crops.png).
    - It is not the clouds: with clouds off it is stronger (p/csh/crops.png).
    - It is not the snow ripples: a faster ripple fade, smoothstep(0.12, 0.35, px), left it (p/dbgs/crops-r.png).
  - A small normal noise on a face lit at a grazing angle swings nl around 0, so the 4.7 m noise octave shows as hatching.
- fix (untested): fade the nNear half of the crag term with pixel size: * (1.0 - smoothstep(0.3, 1.0, px)) on the nNear vector only, keeping nMid. Check with the 250 m view and a ground view of a rock face.
- gain / phone cost: calmer bare rock walls from the air / 0.

## look-far-6 [quality, open question] The prairie ground from 60-300 m reads soft and streaked toward the vanishing point, like a zoom blur
- severity: medium as something the owner sees (the default world, every flight at 300 m); effort: unknown; no fix proposed
- evidence:
  - p/ab1/cmp300.png (300 m, look out: clouds on above, clouds off below) and its crop p/ab1/crop-smear.png. The grass is long blurry strokes radiating from the eye.
  - It is in the albedo (debug mode 1, p/dbg/grid.png top right). It is not in the lighting, not the clouds, and not temporal: the stills are drawn with a still camera.
  - Taking out each of these grass factors alone left it: floraLean, grassPatch, nNear/nMid (p/dbg2/grid.png).
  - The rotated view (+90°) still converges on the screen centre.
  - The colour's structure there is only value noise at 31 m and 173 m, the 64 m patches and a weak 7 m octave. The 31 m noise alone (p/dbg4/grid.png) already looks streaked in this lens.
  - The camera's lens is 62° high, about 107° wide at the phone's 2.2:1, so blobs in the lower corners are stretched along the rays.
  - Tried, and neither visibly changes it: maxAnisotropy 8 on sTri (p/aniso/cmp.png); a 7 m octave at twice the strength plus a 15 m octave (p/fine/cmp-o300.png).
- fix: none to propose with evidence. Leave it for the look panel / owner's taste. The wide lens is the main amplifier.

## Checked and left out (one line each)
- Window-edge seam before/after a move (prairie, 300 m, clouds off, 4 directions, move 9216 -> 9600): nothing visible. The pairs differ only by camera settling (p/seam/cmp*.png). A weak test.
- World rim and mirror band from 1400 m, clouds off (far-edge.js): no stripes. The land fades into a flat haze band before the rim (p/edge/e.png).
- Desert at 300 m, 1000 m and the ceiling: right (p/desert/grid.png). The grey oval is the playa.
- Sunset from the ground and looking away: right (p/sun/grid.png).
- Inside the cloud layer:
  - In the prairie (base 860 m, 1250 m thick, cover 0.54), at 1000 m, 3 of 5 spots 700 m apart are inside cloud (100 % grey). The start is one of them, so views-high, villages-view air1000 and sunset-high at 900 m are all flat grey.
  - At 1300 m the eye is above most tops (p/inl/grid.png).
  - In the snow world, from 1000 m the deck (base 1187 m) is a flat grey lid with a straight lower edge (p/snow/t-1000-out.png).
  - All of this is the cloud-height taste question. Not changed.
- Clouds level 3 grain: see look-far-4. gov-knobs notes the same.
- Far villages at 3-5 km (villages-view far): read as specks with chimney smoke (p/vil/v-far.png).
- views-water lake300 and lakesun show no lake in view (p/water/grid.png). The standpoints are likely stale: a test lead only, not checked further.
- The snow walls' grey and white "cow print" from 300-1000 m is the snow lying on rock (snow sim), not a render fault.
