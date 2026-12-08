# Clouds that keep their shape (2026-12-08, build 951)

The owner, on build 950: "I dont like how they dont keep a consistent shape whenever im flying around them they
change shape by themselves not the the natural changing of clouds keep that always this just changes rapidly like a
glitch its also still pretty blotchy and static looking".

So: the slow natural change stays (the seeds' own growing and thinning, the drift, the volume's minute-long
fades); the quick changes that come from flying near a cloud, or from looking at it from another side, go; and thin
cloud is no longer holed like lace.

## What made a cloud change shape as he flew

1. **Flying moved clouds he was not in** (`src/gpu/cloudbodies.js`, `F_BODY`). Flying 35 to 280 m over the ground
   at more than 6 m/s woke every cloud whose middle was within 30 m + 0.5 of its radius, at any height: flying over
   its top or under its base shoved it aside at 0.6 of the flying speed, dragged it along, split it above 22 m/s and
   blew puffs off it. At 250 m/s a cloud was thrown 377 m (build 950, the investigator "stable": 40 m/s through a
   cloud left 14 bodies, 3 halves and 8 puffs, the fastest at 27 m/s).
2. **A touched cloud never went home.** It stood where it was left for 75 s and then thinned out; its seed's place
   stayed empty for minutes.
3. **While any cloud moved, every cloud in the near box lost its shape.** The volume follows the seed map within
   0.6 s while the powers move clouds (so a pushed cloud is where it is pushed to). Until build 950 that was the
   whole box: touch one cloud and every cloud in view relaxed to its seed's smooth shape at once, then grew its own
   shape back over a minute. From a distance that is a cloud changing shape by itself.
4. **The march carved a cloud by its step length, not by where it is** (`src/gpu/wgsl/clouds.js`, `carved`). The
   steps are laid over the ray's stretch through the near box, which changes with the heading, the eye's place in
   the window and each move of the window. The same cloud at the same distance was carved deep at one heading and
   hardly at another (the investigator: 0.43 of the carve on a cloud 550 m off at one heading, 0.15 at another),
   and its fine noise was read finer or coarser the same way. Its outline changed as he flew round it.

## What made it blotchy

5. **Thin cloud holed through.** The noise could eat up to 0.68 of a cell's cloud anywhere but deep inside a body,
   so a thin heap (one forming or thinning, a body's rim) came out holed wherever the noise dipped: lace, each hole a
   march pixel on the phone (his shot1).
6. **Hard dents.** A carved dent ended at a march pixel's hard edge.

## What was changed

| | until build 950 | build 951 |
|---|---|---|
| who flying touches | any cloud whose middle is near, any height | only a cloud he is in: from 20 m under its base to 25 m over its top, narrower toward the top (`FLYER`, `flyReach`) |
| how hard | 0.6 x any speed sideways, 0.15 drag | 0.35 x speed up to 40 m/s, 0.15 drag; a cloud over 125 m in radius moves less (to 0.4) |
| splits, puffs | split above 22 m/s (halves at 22 m/s), puffs | one split at most per cloud (halves at 8 m/s), no puffs |
| afterwards | stands 75 s, thins out | glides back to its place over about 15 s and is its seed again |
| fast follow | the whole near box | round the clouds that move: two circles, the cloud's radius + 150 m + 3 s of its travel, held 3 s after it stops (`HOT`, `CP.qk`) |
| carve fades | with the step length (90 to 420 m) | with the distance (full to 250 m, none past 900 m) |
| fine noise read over | the step length | 0.4 of the distance (`STEP_SPAN`, `?cl_span=`) |
| carve depth | up to 0.68 anywhere | at most 0.7 of what the cloud holds over the skin, + 0.14 (`CARVE_CAP`, `CARVE_RIM`, `?cl_cap=`, `?cl_rimcut=`) |
| outline softness | step / 1600 | distance / 3200, + 0.06 where the noise carves (`?cl_soft=`) |

The flyer's height comes from the engine (`bd.flyY` = the player's height over the layer's base); without it (the
unit tests) the old height-blind reach is kept.

## Numbers

CPU (the investigator's flyer test, `cloud-bodies.test.mjs` checks):

| flight | build 950 | build 951 |
|---|---|---|
| 40 m/s through the middle | fastest 27 m/s, moved 145 m, 3 halves, 8 puffs, 14 bodies | fastest 15 m/s, moved 92 m with its one split, no puffs |
| 150 m/s | fastest 94 m/s, moved 238 to 298 m | 12 m/s, 30 to 38 m |
| 250 m/s | 138 m/s, 377 m | 10 m/s, 17 to 27 m |
| 60 m off its middle | shoved | 13 m/s, 40 m, then back home |
| over its top, under its base, 120 m off | shoved | untouched |

The rig (software browser, desert, `?place=desert&nogov&clouds=3`, the same cloud B: 135 m in radius, 170 m tall).
Scripts in the implementer's scratch: `look.js` (still views, the pushes off), `fly.js` (a pass through B),
`orbit2.js` (the investigator's).

Flying straight through B's middle at its middle height at 80 m/s, then hovering 20 frames (`fly.js pass=M`):

| | build 950 | build 952 |
|---|---|---|
| clouds moving, fastest | 3 bodies (B and 2 puffs), 52 m/s | B alone, 14 m/s |
| B's middle moved | 500 m | 20 m (with the drift) |
| B's volume changed during the pass / after it | 23 % / 34 % | 6 % / 9 % |
| B's skin cells that flipped, during / after | 25 % / 31 % | 5 % / 8 % |

Pictures: `clouds-steady/flown-950.jpg` (B thrown aside, a wall where there was none) and `flown-952.jpg` (B still
round the flyer).

A cloud far behind the eye moving as a body while one looks at B, still (`orbit2.js` phase Q): B's volume changed
5.0 % and 3.8 % of its skin flipped in 16 frames on build 950 (every cloud relaxing to its seed); 0.8 % and none on
build 951, as with nothing moving.

Still views, the pushes off (`look.js`; change: the picture between two reads 8 frames apart; specks: points that
changed by more than a quarter of the mean):

| view | build 950: cloud, change, specks | build 952 |
|---|---|---|
| a: the start, 170 m up | 28.3 %, 4.1 %, 0.6 % | 30.2 %, 4.1 %, 0.4 % |
| t: 35 m over a heap (his shot1) | 42.8 %, 5.7 %, 2.0 % | 51.0 %, 4.8 %, 0.9 % |
| f: 300 m up, looking out | 22.0 %, 6.4 %, 2.6 % | 25.3 %, 6.1 %, 1.8 % |

More of the picture is cloud: thin cloud that was holed away is now whole. Pictures: `over-heap-950.jpg` and
`over-heap-952.jpg` (the same heaps from 35 m over: the stepped, speckled outlines are smoother and the fringes no
longer lace), `over-heap-rim006.jpg` and `over-heap-rim025.jpg` (the rim allowance at 0.06 and 0.25, see
`CARVE_RIM`), `far-950.jpg` and `far-952.jpg`.

## Phone cost

- CPU: a few multiplies per cloud body a frame while bodies move; nothing at rest. No allocations.
- GPU, the volume pass: about ten sums per cell, only while clouds move (the two follow circles); nothing at rest.
- GPU, the march: the carve's cap is two more operations a step; the noise foot and softness are the same work as
  before. No new texture reads, no new steps.

## Not done

- **The step layout.** The march's steps are still laid over the ray's stretch through the near box. The carve and
  the noise no longer depend on it, but where a step lands on a cloud still does; laying the steps by distance alone
  would make a diagonal ray through the box take longer steps. Left for a round with the phone in hand.
- **Inside a cloud** (the eye in it): the investigator's "should" (the near-eye lumps over 60 to 250 m, was 150 to
  600 m; a different test for being inside) is not done: it risks the white cave the owner disliked before, and his
  complaint was about flying round clouds.
- **The rest of "static"**: a still view's picture changes about 4 to 6 % between frames 8 apart, before and after
  (the march's own noise, settled by the history). The specks along outlines are fewer, not gone.
- The flyer's heights (`FLYER.below` 20 m, `above` 25 m) are over the layer's base as the engine has it: if the
  base moves (the shape round), they move with it.
