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
