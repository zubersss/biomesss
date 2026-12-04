# Space portals (round 6): upright doorways you can see through

Branch `ccr-b27f577a-uc4k9k-space-portals`, from the development branch at build 583 (082e237).

The owner's words: "change spaces portals up make them vertical and let me see through what's on the otherside before
going in".

## Design (draft, before the panel)

### The portals
- Each end gets a facing (yaw, radians: the way its front looks) besides x, z, radius, open. One held: it faces the
  player as it opens (the yaw from the portal to the player, fixed when it starts). A pair (slid): the entrance faces
  the player, the exit faces the way it was sent (so the exit's front looks along the slide), the exit 15-150 m off.
  One by one: each faces the player as they stood when it was made.
- The doorway: an upright oval, half-width r (as today's radius, up to 12 m), height 2 r * 0.9 (a little taller
  than wide), its foot on the ground at its middle. A ring of light round it (the streak pass, rings turned upright).
- The pair's transform T: entrance A, exit B. Going in at A's front (moving along -nA) comes out of B's front (moving
  along +nB): a rotation about y by dYaw = yawB - yawA + pi, the place carried as p' = B + R(dYaw)(p - A), the height
  as y' = y - groundA + groundB. Through the back of A: out of the back of B (the same T; symmetric, and what the
  water does too). A second end the other way: T inverse (B -> A).
- Passage: whatever crosses the doorway's plane between two frames, inside the oval (|along| < r, 0 < height over the
  foot < oval height): the player (main.js; position, velocity and yaw turned by dYaw; the camera's place and yaw
  carried by the same T so the view does not jerk), the folk (folk.js, portal part), thrown things where they are
  stepped on the CPU, bolts (a strike aimed into the doorway's foot strikes out of the other: throughPortal kept for
  points), particles (sim's particle stage, if they use portalIn today).
- The simulation's carrying (water, sand, air): kept as it is, cell for cell from a disk round the entrance's foot
  to the exit's (the exit a whole number of cells off), the disk made a little smaller (0.7 r) and centred on the
  foot. A turn cannot be carried cell for cell exactly; water and sand come out round the exit's foot (they spread
  anyway). For a slid pair the facings agree and the carrying is exact.

### The view through (candidate (a), with the clouds borrowed)
- When a linked pair is open and the entrance's oval is in view (front side, on screen, not too small), a second
  picture is drawn before the main pass: from the carried eye T(eye) with the carried view direction, through an
  off-axis projection that crops to the oval's screen bounding box (so the picture's pixels all land in the oval),
  near plane at the exit's plane (oblique near plane, so nothing behind the exit shows), into a fixed texture made at
  load (knob: 480 x 270, 320 x 180, 0 = swirl only) with its own depth.
- What it draws: the terrain (with its water, the far land) through a second TerrainLOD (its own instance buffer,
  made at load) selected with the cropped matrix (few pieces when the oval is small) and a coarser detail (range0 x 2),
  and the sky pass. Plants, folk, particles: not at first (later if it affords).
- A second frame-uniform buffer (made at load): a copy of this frame's uniforms with the camera (viewProj, invViewProj,
  cam, camRight/Up, viewport, lod) replaced, written only on frames that draw it.
- Clouds: the cloud picture is the main eye's (screen-space). The portal picture reads it through a new frame field
  `picVP` (the main camera's viewProj; in the main frame it equals viewProj): cloudsBetween and the sky pass project
  with picVP instead of viewProj. For a slid pair (same facing) the portal eye looks the same way as the main eye, so
  the clouds match; where the portal eye looks outside the main view, the sky shows without its clouds (faded at the
  picture's edge).
- The oval in the main pass: a new pipeline drawing the upright oval (a fan or a quad with an oval mask) at the
  entrance, sampling the portal texture at (fragment position - box corner) / box size; when the second picture is
  not drawn (unlinked, back side, knob 0), a swirl. The exit's oval from its front shows the entrance's side (the same
  machinery with T inverse) only if cheap; else a swirl. The rim ring drawn over it.

### Costs to count
Passes +1 (portal picture) when in view; draws +2 (terrain, sky) +1 (oval); terrain pieces in the cropped frustum;
pixels: the texture's (0.13 MP / 0.06 MP) against the picture's; the second frame UBO upload (1.8 KB) on frames
that draw it; CPU: a second LOD select. Knob `portals` in src/core/knobs.js: full, low, swirl.

## Design chosen (after the panel, two agents: the view through; passage and physics)

Changed from the draft, by the panel:
- Facing from the eye's way, not from portal-to-player: yawA = camYaw + pi (faces the eye); a slid exit faces the
  slide's way (from camYaw too), so a straight-away flick gives dYaw = 0 exactly; a sideways one +-90 deg. A held
  portal follows the aim and its facing each frame; fixed when let go.
- Oval: half-width r, height 2.2 r (taller than wide), foot at the ground under its middle (gA, gB kept in the data).
- Back side: nothing passes (the ring and a dim swirl from behind). Water and sand ignore sides (a disk at the foot).
- Passage by signed distance to each portal's plane (unchanged by window moves), crossing front-to-back inside the
  oval; carried exactly (x, z by T, velocity and yaw turned by dYaw, y by gB - gA, kept above ground), no push and no
  leap; no passage while the portal is held. The camera carried by the same T (its yaw, soft-follow point, height),
  then rebuilt at once (no one-frame pop); the camera crossing on its own is carried when it crosses (the figure is
  drawn in the portal view meanwhile).
- No garbage: throughPortal's per-hit arrays replaced by a cross/carry API writing into one scratch object.
- Folk keep one signed distance each; GPU particles cross the plane in the particle stage; bolts strike out of the
  other if aimed into a band at the doorway's foot; mist puffs by the crossing test.
- The simulation's carrying stays a cell-for-cell translation of a disk (0.6 r) centred on the foot (exact, rest
  gating and window moves unchanged); its uniform's second vec4 becomes (yawA, yawB, di, dj).
- The old hole painted on the ground (painted.js) and the ground ring glints go (shared file painted.js: listed).

The view through: (a) a second render from the carried eye, with these must-haves:
- the portal picture sized each frame to the oval's box on screen x 0.75, capped at half the picture (so the
  resolution knob sheds it too), via the viewport, into colour (hdr) and depth targets made at load;
- an off-axis projection cropped to that box, with the near plane slanted onto the exit's plane in reversed depth
  (row2' = row3 - a C, a chosen so the far land stays in front of the slanted far plane);
- a second TerrainLOD (heights, window and detail kept in step with the main one), range0 x 2, selected with the
  cropped matrix (few pieces for a small oval);
- a second frame-uniform buffer: a copy with the camera, viewport, lod.x/z, misc.w, camRight/camUp xyz replaced,
  and the forest let-go raised so forests are painted as crowns (trees nearly free), written only on frames that draw;
- draws: terrain (water, far land), a portal sky pipeline (made at load), the player's figure;
- clouds: from the main cloud picture through three rows of the main camera's projection stored in reserved frame
  slots (420..431), zero outside it; elsewhere the flat cloud layer from the world-space shadow map, blended;
- the oval drawn FIRST in the main pass (a fan, no discard, depth written) so what lies behind it is not shaded;
- a swirl when unlinked, from behind, under ~32 px or past ~300 m, and at the knob's last step;
- knob `portals`: full (x0.75) -> low (x0.5, range0 x 3) -> swirl; ranked only while a portal is in view.
Rejected: a height-field march in the oval (about 200 loads a pixel, cannot reuse the ground's look, pops on
stepping through), a blend (no gain), a cube or panorama (no parallax, dearer), half-rate reprojection (uneven frames).
Estimate (to measure): +1 pass, +3 draws and the oval; 60-150 pieces at 40 m; pixels at most 0.56 of the oval's,
capped at 0.16 MP; about 0.3-0.8 ms on the phone at 40 m, near break-even at 10 m (the main pass skips what the
oval hides).

## Report (branch ccr-b27f577a-uc4k9k-space-portals)

### What it does, in plain words
- **Upright doorways.** A Space portal is now an upright oval, 2.2 times as tall as it is wide, its foot a little
  sunk into the ground. A held one faces you. A slid pair: the way in faces you, the way out faces the way you slid
  (straight away: the same way, so walking through keeps your heading; sideways: turned a quarter). Made one by one,
  each faces you as you stood when you made it.
- **Passing through.** Walk or fly into the front of either oval and you come out of the front of the other, turned
  by the difference in their facings, at your speed, at your height over the ground. Nothing passes through the back
  (from behind it is a dim swirl inside the ring) and nothing while you are still holding the portal. A jump that
  lands past the plane (a blink, a throw: more than 6 m in a frame) is not a passage. The same holds for folk and
  animals (each keeps its side of each doorway), thrown things, blown particles, bolts aimed at a doorway's foot and
  mist puffs. Water and sand still go through a disk at the way in's foot and come out at the way out's.
- **The camera** follows without a jump. Close behind you, it is carried with you. Further back, it keeps following
  where you would be on its side until its own eye crosses the doorway's plane, and is carried then (meanwhile you
  are seen through the oval). If the doorways change, close, or you blink meanwhile, it snaps behind you, facing
  your way.
- **Seeing through.** Inside the oval you see what is on the other side from the eye carried through the pair, with
  parallax, lit and fogged as there: the land and water (coarser), far land, sky, the sun, bent-time's tint, mist
  banks, and the clouds (from the main eye's cloud picture where it reaches; elsewhere, for a turned pair, a flat
  cloud layer from the clouds' shadow map), and your own figure. Not drawn through it: grass, flowers, trees (forests
  as painted crowns only), houses, folk, animals and particles. A single unlinked portal shows a swirl; the rim stays
  a ring of light. A doorway under ~32 px tall or over 300 m away shows the swirl.
- **The folk** see you step through ("They saw you step through a doorway in the air") or vanish and reappear far off.

### How the view is made, and what it costs
One more render pass, before the main picture: the land (its own level-of-detail choice, half the main picture's
first range), the player's figure, and a sky, into a texture made at load (half the picture's size), at 0.75 of the
oval's on-screen size and cropped to its box, with the near plane slanted onto the way out. The ovals are drawn first
in the main pass and write depth, so nothing behind them is shaded.

Counts on the software GPU, prairie, 1204 x 540, a pair with 12 m half-width, after the merge with build 674 (desert
and snow alike: 67 / 51 pieces at 10 / 40 m in the desert, 67 / 48 in the snow):

| | passes | draws | triangles | view (px) | land pieces in view |
|---|---|---|---|---|---|
| no doorway | 4 | 69 | 654k | - | - |
| way in at 10 m | 5 | 74 | 684k | 482 x 216 | 55 |
| way in at 40 m | 5 | 73 | 657k | 169 x 163 | 47 |
| oval filling the screen | 5 | 79 | 771k | 482 x 216 | 112 |
| filling, governor step 1 (x0.5, land coarser) | 5 | 79 | - | 321 x 144 | 80 |
| filling, governor step 2 (swirl) | 4 | 76 | - | - | 0 |

Milliseconds: the software GPU takes 4.5 to 12 s a frame and swings more between runs than the doorway adds, so it
cannot give ms; the view has its own GPU stopwatch slot ('pass: portal view', counted with the picture in the
benchmark) for the phone to read. Estimate for the phone: the extra pass draws at most 0.10 MP (half the picture's
pixels or less) with 50-110 land pieces and no plants: about 0.3-0.8 ms with an oval in view, partly paid back by
the main pass skipping what the oval hides.

The governor's knob `portals` (src/core/knobs.js): smaller view (x0.5) with coarser land, then a plain swirl. It is
ranked only while a view is actually seen, and then as the cheapest loss of all, so the view through is shed before
anything else visible (tools/tests/governor.test.mjs checks that the first step kept is the portals').

### Checks (after the merge with dev 6830553, build 674)
- Unit tests: flight, powers (new Space tests: facings, a walker through, not beside / over / from behind, no jump
  past the plane, no bolt through the back, the round trip, a puff drifting through, no passage while held),
  governor (new: a doorway in view sheds the view first; none in view leaves it alone; the knob table), folk-blame:
  all pass.
- Rehearsals: bench-dry check, &benchplace=snow, &benchplace=desert: errors: none each.
- no-compile.js: 0 creations; no-compile-marks.js: ok, 0 creations.
- bench-dry costs: costs check ok, 0 frames over 50 ms (the route has no doorway: 4 passes, 67 draws, 695k
  triangles).
- tools/tests/portals.js now also counts GPU creations while the pair is made, opened, looked through and walked
  through: none from the portals. (In the desert the window census, Sim._census1 in sim.js, makes a bind group
  'changes' each time the window moves; that is dev's own and not the portals', but it breaks "nothing created in
  play" and is worth a look by its owner.)
- The view through beside the carried eye's own picture (desert, the eye pinned): they match (notes/space-portals/
  through-vs-carried-eye-desert.jpg). The game's camera alone may stand a little nearer than the carried eye (it
  pulls in when a dune stands behind it), which is the camera's way, not the doorway's.

### Pictures (notes/space-portals/, 1204 x 540 shrunk to half)
front-10m-desert, front-40m-desert, up-100m-desert, front-10m-snow, front-40m-snow, side-snow, behind-snow,
front-40m-prairie, front-10m-prairie-turned, side-prairie, behind-prairie, up-100m-prairie, single-10m-prairie,
single-40m-prairie, walk-through-prairie / -desert / -snow (before, in the doorway, after),
through-vs-carried-eye-desert. Run them again with tools/tests/portals.js (views=front:10,front:40,side:20,
behind:20,up; walk=1; view=exit for the carried eye) and the counts with tools/tests/portals-cost.js.

### Phone risks
- The extra pass: up to ~0.10 MP and 50-110 land pieces with an oval in view; not measured in ms here (the software
  GPU cannot). The governor sheds it first, but a phone that is already at the edge will see the view drop to the
  smaller size or the swirl as soon as a doorway is in view. Worth a look on the phone: 'pass: portal view' in the
  benchmark's stopwatch.
- The oval drawn first with depth write: what lies behind it is not shaded, which should pay back part of the pass
  at 10 m; not measured either.
- The clouds through a turned pair come from the shadow map's flat layer: near overhead they show, toward the
  horizon (beyond the map, past ~5-11 km) the sky through the oval is clear while the sky outside has clouds.
- The frame grew by 16 floats (picVP at 460..475; FRAME_FLOATS 476). Uniforms only; nothing sampled was added to
  any shader that had 16 (the portal shaders sample the cloud picture and their own view: 2 and 3 textures).

### Unfinished, known
- Not drawn through the oval: grass and flowers, trees one by one (forests as painted crowns, which reads mottled in
  the snow at 10 m), houses, folk, animals, particles. The land through it is coarser than outside (half the first
  range), so the grassy prairie reads flat and smooth through the oval.
- GPU particles cross a doorway while it is still being held (the simulation does not know the hold); the rest wait
  for the let-go.
- The simulation still carries water and sand through a disk at the way in's foot (0.6 x half-width): in sand
  country that leaves a bare patch at the way in and a heap at the way out. Fine for water; for sand the owner may
  prefer it gone or smaller now that the doorways stand up.
- Folk stepped through a turned pair are carried as the player is; their reactions unchanged otherwise.
- The Space reticle while casting is still the old ring on the ground.

### Shared files changed (beyond the Space branch of powers.js, portal.js, wgsl/portal.js, the portal parts of
main.js and folk.js, the sim's portal carrying, camera.js's carry and doorway wall, and own tests)
- src/gpu/wgsl/common.js: FRAME_FLOATS 476; `picVP` after `mist`; the worldx comment (yaws at 420/421);
  cloudsBetween reads through F.picVP and returns nothing outside the picture (one line and the edge return).
- src/gpu/engine.js: the PortalView made, prepared, encoded and its ovals drawn first; picVP written at 460, the
  yaws at 420/421; its GPU objects destroyed; a stopwatch slot 'pass: portal view'.
- src/gpu/wgsl/painted.js: the old ground hole gone (nothing else).
- src/gpu/sim.js and wgsl/sim.js: the portal uniform's second vec4 (yaws, cells), the disk at the foot, particles
  crossing the plane; the old ground-ring glints gone (one comment touched in the conflict).
- src/gpu/wgsl/streaks.js: the rings stand upright.
- src/core/knobs.js: the `portals` knob. src/core/bench.js: the portal pass counted with the picture.
- tools/tests/governor.test.mjs, powers.test.mjs, folk-blame.test.mjs (the folk's words).
- Not touched: clouds.js, cloudbody.js, cloudseeds.js, cloudground.js, cloudnoise.js, terrain.js (its timeSky is
  read out of SKY_PASS's text), the Sword's files, the other powers.
