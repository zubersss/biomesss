# Package plants-folk (round 1, performance)

Branch `ccr-b27f577a-uc4k9k-plants-folk`. Findings: pic-8, cpu-5, cpu-6, cpu-7 (cheap part), cpu-8 (posing part),
gov-3 / pic-10 (the knobs' far costs: trees, groves, far folk).

## What changed and why

**Trees (pic-8), src/gpu/plants.js.**
- The plants' vertex shader now reads the ground height first, works out the distance, the size on the screen and
  whether the plant is let go, and returns before the other 8 reads (S, X, Sh, wind, E, paint, the stream and whirl
  loops). The test and its result are the same as before, only earlier, so the picture cannot change.
- The let-go size for trees (kinds 0-1 in the shader: palms, pines, thorn trees) is scaled by `max(F.fine.w, 1)`,
  which is u[87] = the trees' let-go scale. The ground's crown wash (ground-shader, painted.js) reads the same lane the
  same way, so drawn trees and painted crowns move together. The grove cards' let-go (`7 / (dist0 * misc.w)`) is
  scaled the same way.
- CPU cull in `Plants.draw`: for each tree chunk, the biggest tree in it is known (`_chunkSizes`, worked out at load
  and on every window move). A chunk is not drawn when even its biggest tree is let go at the chunk's nearest corner:
  `dist(centre) > 7 * biggest / (2.5 * misc.w * letGo) + half * 1.42`. This is exact, because the shader lets go at
  `toCam >= 7 * size / (2.5 * misc.w * letGo)`, and toCam (3D) is at least the horizontal distance. There is no
  `above` term for trees (the sceptic's warning about trees on a hill).

**Joined draws (cpu-6).**
- `Plants.draw`: consecutive visible chunks of one kind with the same mesh (near or far mesh) whose instances follow
  on are drawn as one `drawIndexed`. The order and the state are the same, so the picture is the same.
- `Plants.drawGroves`: the same for the grove chunks.
- `Flowers._square`: the tiles are now ordered by detail band (near, mid, far: the bands are distance rings), then kind,
  then instance offset, instead of by exact distance. `Flowers.draw` then joins neighbouring tiles of one mesh. The
  sort is now an insertion sort into the preallocated arrays (no comparator closure, no garbage). The pixel A/B below
  shows the same picture; the sceptic's overdraw worry (losing front-to-back order inside a band) is not measurable
  here: check the picture pass on the phone's Costs run.

**Grove reach (gov-3), plants.js and the engine line.**
- `drawGroves` draws chunks out to `groveR + half * 1.42`. groveR = 16000 * min(1, plantReach * groveReach * 1.2),
  eased (`Plants.glide`, about 0.3 s time constant), so a knob step is never a pop.
- The grove vertex shader shrinks cards into the ground over the last 15 % of the reach, using u[83] (camUp.w) = groveR.
  This is a geometry fade, not alpha. At the default levels the reach is 16000 m, where the cards are already under a
  pixel, so nothing changes.
- The tree let-go scale is eased the same way (u[87] = the eased `treeLetGo`), so the painted crown wash also moves smoothly.

**Part switches.** (Costs run: 'villages afar', parts.folkFar, now also switches off the village ground (fields, paths,
roads) and the chimney smoke, near villages' as well as far ones, as these have no Costs part of their own; folkGround
and smoke still switch them alone.) `parts.trees` (kinds with reach > 1000) and `parts.groves` in plants.js. Inside FolkDraw:
`folkNear` (drawSolid, drawShadows, drawMarks), `folkFar` (drawFar: far houses and fences), `folkGround`
(drawGround), `smoke` (drawSmoke). All are read with `!== false`, so they are on unless measure sets them false.

**Far folk (gov-3), src/gpu/folk.js, src/game/folk.js, src/gpu/wgsl/folk.js.** engine.farFolk 0/1/2 sets these reaches:

| reach | farFolk 0 | 1 | 2 |
|---|---|---|---|
| people | 600 | 450 | 300 |
| animals | 1300 | 900 | 600 |
| far houses | 9000 | 5000 | 3000 |
| fields, paths, roads | 7000 | 4500 | 3000 |
| villages (and their smoke) | 14000 | 8000 | 5000 |

- `FolkDraw._glide` eases each reach toward its step by a tenth per frame (about 1 s).
- Over the last 15 % of each reach, things go away gradually:
  - People shrink: the pose's scale is multiplied after posing, so the gait is unchanged.
  - Animals shrink through their size.
  - Far houses shrink into the ground: the free lane h2.w = Fa[11] multiplies `grow` in FAR_HOUSES.
  - Smoke shrinks.
  - Fields and roads thin through their strength. They are blended decals already, so this costs nothing. It is not an
    alpha fade on an opaque object.
- Birds (the one creature whose shader grows it to a constant size on screen far off) cannot shrink through their size
  and still drop out at the reach edge, as before. They are a pixel or two there.

**Folk warm-up (cpu-5).** `Folk.warm(draw, ctx)` runs `update` and `fill` twice. It is called from one new line in
main.js, just before the calibration frames, so `engine.frame` in those frames also prepares and draws the folk rows.
What it does stays: every village's layout and check, the woken home village with its people, animals and fuel, the
first herds, and the JIT. Only that frame's toasts and blows are dropped. There is no RNG state to restore: the village
life's chance is `Math.random`, and village waking uses its own seeded rngOf(v.seed). The world clock is not touched.

**Garbage and JS (cpu-7 cheap part, cpu-8).**
- `Math.hypot` is replaced by module helpers `hyp(a, b)` / `hyp3(a, b, c)` (`Math.sqrt` of the sum of squares, fixed
  arity, so no arguments list) in game/folk.js (48 calls), game/powers.js (19) and gpu/folk.js (3). Flowers' per-frame
  ones are written out with sqrt or squared compares. One load-time spread call is left.
- The literal arrays in `flowers._square` are now module constants.
- The roads loop in `_fillVillages` no longer builds 5 arrays per road per frame.
- (After review: a kept pose also takes frozen, wet and hurt from this frame's row, and a slot's cache is used only
  if it was posed in the last 2 frames, so a person who left the reach and came back is posed afresh.)
- People beyond 150 m are posed every other frame, half of them each frame by their slot's parity. In between, they
  keep their cached pose (by slot) at their current position, yaw, heat and char. They are posed afresh whenever their
  seed, action, chore/throw or weapon changes. The poser's clock integrates over the skipped frame (dt = 2 frames).

## Numbers (container, prairie start view, 1204x540, ?nogov)

`node tools/phys.cjs tools/tests/plants-draws.js --url "?place=prairie&nogov" --w 1204 --h 540`. Before = development
branch at 08a1da8; after = this branch (before the dev merge; the merged run gives the same counts).

| | before 0 m | after 0 m | before 300 m | after 300 m |
|---|---|---|---|---|
| pass/encoder calls per frame | 604 | 227 | 442 | 176 |
| draw calls | 454 | 77 | 313 | 47 |
| plant chunk draws | 270 | 26 | 279 | 26 |
| grove draws | 18 | 5 | 18 | 5 |
| flower draws | 150 | 30 | 0 | 0 |
| tree instances sent | 616 | 299 | 636 | 305 |
| of which let go where they stand | 410 | 93 | 444 | 113 |
| tree instances shown | 206 | 206 | 192 | 192 |

On the shown trees: no chunk is drawn whose every tree is let go. The 93-113 let-go instances left are in boundary
chunks, and they now exit after one field read instead of about 10.

Bytes allocated per frame: `node tools/tests/plants-alloc.cjs --frames 40 --warm 100` (CDP sampling heap profiler,
standing at the start, JIT warmed by 100 frames):
- before: 472 kB/frame. Top: _fillVillages 62, subarray 33, _creature 29, _square 29, gait 25, pose 22, Math.hypot
  20, path 19.
- after: 306 kB/frame. Top: subarray 35 (not ours), _fillVillages 29, _creature 24, mapAsync callback 20 (sim
  readback, not ours), _square 15, _keepOut 10, folkpose helpers.
- Without the JIT warm-up (40 frames): 548 to 415 kB/frame.

First play frame, JS as the page timed it (`firstFramesJs`), three runs each:
- before: 58, 62 and 94 ms.
- after: 8, 16 and 27 ms.

The plan's "at most 10 ms" is met in one run of three. The rest is noisy in this container (first use of the main
loop's other paths, GC).

Pictures (repeated after the dev merge against the dev head c020d1b, with the same result): `tools/tests/still-ab.js` (new) holds the game, resets the simulation and draws a fixed number of frames by
hand, so two builds draw exactly alike. Two runs of the same build are identical to the pixel.

Before/after at default levels, `&nofolk`, 13 views:
- prairie: start, daisies, dandelions, sunward, 60 m, 300 m out and down.
- snow: start (a dense pine wood), 60 m, two views at 300 m.
- desert: start, 300 m.

All are identical, apart from the build-number label in the corner (about 500 px). The game-loop pictures
(views-prairie, -forest, -high, -desert, folk-scene, villages-view) cannot be compared to the pixel: the weather,
herds and village life differ between runs. Looked at side by side, they show the same villages, houses, people,
woods and flowers.

Forced cheap levels while flying at 300 m (`tools/tests/far-knobs.js`: plantReach 0.36, treeLetGo 2, groveReach 0.35,
farFolk 2, then back):
- The grove reach eases 16000 → 8265 → 5871 → … → 2566 m over about 40 frames.
- The far-house reach eases 9000 → 5583 → … → 3065 m.
- Grove cards drawn: 18196 → 2764.
- Far houses drawn: 168 → 19.
- Village ground pieces drawn: 389 → 103.
- Draw calls: 49 → 26.
- Back at full, everything returns to the same counts.

Tests passed: folk-act.js, folk-anim.js, beasts-act.js, flight / powers / governor / bench-costs / lod / makerect unit
tests, and the bench-dry check plus the snow and desert rehearsals (`errors: none`).

## Unowned costs the critic named

- **Flowers' fixed vertex cost (about 395 draws: 100 small + 64 x 3 giant + 121 grass tiles at most).** Joining takes
  the draws from 150 to 30 here. The vertex work remains: every tile draws all tile x tile instance slots, and in the
  giants' square each of the 3 kinds draws them all again, with the shader dropping slots of other kinds. The only
  exact saving left is compacting each kind's flowers on the GPU (the sim's 'flowers near' stage would write an
  indirect count). That is sim work, outside this package. Not done.
- **Grove cards (12-14k cards x 13 vertices).** Now joined into 5 draws and owned by groveReach (2764 cards at the
  cheapest step). No further exact CPU cull pays: the size cull (`px < 0.6`) only bites beyond about 15 km at the
  phone's sharpness floor, inside the 16 km reach.

## What the owner's next Quick check should show

- Page work a little lower. The phone's page-work split (measure) should show fewer encoder calls in the picture pass:
  about 600 → 230 per frame on the ground.
- No hitch on the first frame of play.
- In flight, the governor's plants and far knobs now save GPU time: trees, groves, far houses, fields, far
  people/animals.

## Risks

- The flower band order loses exact front-to-back order inside a band. It is identical in the pictures, but early-z
  could lose a little on the phone. Check the flowers' part in Costs.
- The half-rate posing of far people: a cached pose is reused for one frame at the new position. It is posed afresh on
  any change of action, chore, weapon or seed.
- Far houses now read FAR_HOUSES' h2.w as a size factor. Any other writer of far rows must write Fa[11] = 1 (only
  game/folk.js writes them).
- `Folk.warm` runs two village-life frames behind the loading screen (the home village wakes there). A
  test that counts village life from frame 0 sees it two frames older.

## For the coordinator when merging

- engine.js:
  - One line after the camera rows (the `u[76] = cam.view…` line): `plants.glide(...)` and the u[83] / u[87] writes.
  - The plants draw call site passes `this.parts`.
  - Nothing else.
- main.js: one line before the calibration loop (`folk.warm(...)`).
- painted.js is not touched. It already reads `max(F.fine.w, 1.0)` (ground-shader), which now receives the eased
  treeLetGo.
- knobs.js (governor) sets engine.treeLetGo, groveReach and farFolk. They are read here with `??` defaults.
- flowers.js shift() (window-move) is not touched. The merge of window-move's flowers.js changes was clean.
- game/folk.js: the dev merge had one conflict, in `_herd`'s step (`_stockApart` from villages-life against hyp). It
  is resolved as `hyp(...)` with the new `c.herd ? _apart : _stockApart`.
- The C[o+23] slot now carries a fraction (villages-life's slow time). The pose cache uses `Math.floor` like folkpose.
- New tools:
  - tools/tests/plants-draws.js: counts.
  - tools/tests/plants-alloc.cjs: bytes per frame.
  - tools/tests/far-knobs.js: forced reaches.
  - tools/tests/still-ab.js: deterministic pixel A/B.

## Add-on: near-3 (awake villages' houses vanished from high up)

The HOUSES vertex stage (wgsl/folk.js) hid an awake village's house when the eye was more than 1500 m from it in 3D.
But villages wake and sleep by distance across the land (1100 / 1500 m from the player to the village middle), and an
awake village is never drawn as far houses. So flying high over a ring of villages left a hole where the awake ones
stood. The cut is now across the land (`length(h0.xz - F.cam.xz) > 1800`). The extra 300 m allows for a house standing
off its village's middle and for the eye behind the player. Awake houses are not swapped to FAR_HOUSES, as the
sceptic advised. This is consistent with the farFolk fades: those act only on far (asleep) houses and on creatures.

Picture: `notes/plants-folk/near3-before-after.png` (top before, bottom after). It is a crop of the home village seen
from 1000 m up and 1300 m off (3D distance about 1640 m, the village awake). Before, only its smoke shows; after, its
houses are there.
