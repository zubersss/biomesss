# Leads for round 3's audit (from round 2's sessions and reviews, as of 2026-12-03 19:30 UTC)
Check each against the build you audit; some may be fixed by the time you read this.
- far-flight: the comb on the snow valley walls seen from 250-300 m is NOT the ripples or the rock bands: a diagnosis
  build shows it is the snow's fall-line streaks (the streak term in snowCover / the 9 m diagonal noise in painted.js).
  look-4's ripple fade did not remove it. Not yet fixed by any package.
- far-flight: the optional 3D let-go of plants was dropped (after the tight box nothing measurable was left).
- air-flowers (notes/air-flowers.md): flower instances drawn but dead (scale 0 or other kind): 21-38 % of flower vertex
  invocations on the prairie (start 37.7 %, daisies 22.7 %, dandelions 20.8 %); the waste is in the sparse small-flower
  field's far mesh and near giant tiles of a kind barely present (whole mid dandelion tiles dead, 36,864 invocations).
  Cheaper than full compaction: skip a giant tile's kind draw when that kind's share is tiny (CPU knows bits, not counts).
- air-flowers: the haze gate (skip airTint when its share is under 1/255) was tried and dropped: the uniform bound is 2.5x
  loose and the gate never fired on the ground. Flowers now get their air per instance from a compute pass
  ('pass: flowers air', timer slot nS+6).
- snow-valley (session summary): proposes raising the snow share in painted.js meanC (the crown wash, look-9: today
  cold*0.12) to about 0.3, so far forests on the snow floor do not read as a dark moss smear.
- snow-valley review (in progress): the snow home village moved to the other side of the start
  ((1298,1931) -> (1696,1277)); check its ground and how it reads.
- gov-knobs: clouds level 3 (new) shows grainier cloud edges; the governor's clock now reads 0.955-1.009 of true (was
  0.77-0.96). no-compile.js must be re-run on the merged tree.
- sharpen: the owner's next Quick check should cover the phone's display path and grass shimmer; if the floor looks too
  sharp, lower the default.
- village-grass review: setVillageRows re-uploaded unchanged rows each frame (fixed before merge: 0 uploads when still).
- lifecycle: the window-move warm-up was taken out of the game's load path (about 2 ms saved once against 0.1-0.5 s added
  to every load on the phone); WorldStream.warm and Sim.warmMove stay for move-harness only.
- sand-rest: its census measures the share of truly bit-static snow tiles: the number the snow calm-tile class (deferred
  from round 2) is sized from.
- PLAN-R2.md "Deferred": snow calm-tile class; gpu-5(b) flower compaction; far groves on the ground (0.63 M index-verts per
  prairie ground frame); sim-5 (4th sim level); sim-3 flip; sim-4 slicing; textureGather on tWorld/tH; look-9 fix;
  look-7 cloud holes (measure first); sky-1, sky-10; far-light leftovers and round 1's low look items.
- The critic of round 2's plan: the round saved an estimated 0.45-1.1 ms against a 3-5 ms gap on the phone. Round 3
  should go after the biggest remaining costs.
- Far roads at 600-900 m show as dashes at every far level and on both field grids: the road decal looks to dip under
  the terrain's coarser far LOD mesh (villages-look session, pre-existing; not changed in round 2).
- villages-look's near-smoke tint `mix(col, airColor(view), 0.25*t*t)` (wgsl/folk.js SMOKE fs) is not gated by `near`, so
  far plumes' tops are slightly tinted where they were not before (second reviewer, minor; barely visible at 3 km).
- Low sun backlights near chimney plumes into fairly solid dark-grey columns (villages-look re-check, lighting).
