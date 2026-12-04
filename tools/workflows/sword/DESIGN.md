# The Sword (the Dao of the Sword): the design to build

Written 2026-12-04 by the synthesis step of the Sword design workflow. It draws on three designs (A "precision
first", B "the cultivator", C "the engine"), the owner's judge and the phone's judge. This is the one design. Every
open question is decided here. Section 16 says where each idea came from. Section 17 answers each "must fix".

Line numbers are for the development branch as it stood on 2026-12-04, at build 479. Read them as "near here":
other round-5 packages are editing the same files.

---------------------------------------------------------------------------------------------------------------------

## 1. The owner's words

The owner's words (2026-12-04), whole and unedited ("day of sword" is a slip for "dao of sword"):

> "Also add a day of sword power make sure the places that are cut are perfect and this one should be the most
> powerful one let me get precise cuts where I want it and of anything from portals to sand to the ground for the
> strong strongest move give the dao of sword 2 places one where your just a powerful sword cultviator and one where
> your abilities can cut everything from time and space change the ui when im on those special powers to allow me to
> access more abilities cause these ones should each have 5 different abilities each one not like the other at least
> when it comes to the latter 2 the first 3 should just be super versions for the more powerful one the animation and
> the effects should show it though"

On the folk, the owner said (2026-12-04):

> "No cut them and they are highly aggressive to alot of powers make the only react to powers that can forsure be
> blamed to me from there field of awareness things like mist and other stuff are not mine same for lighting and
> stuff unless I start flying which proves I have powers"

How this design reads them:

- **An eleventh power.** Its name is "Sword", index `SWORD = 10`. It is the most powerful power in the game. Realm
  II reaches the whole map, carves chasms 60 m deep and shafts 150 m deep, planes mountains flat over 400 m, tears
  space and stops time.
- **Precise.** The player puts both ends of a cut exactly where the crosshair is. The crosshair now hits people,
  trunks, roofs and carved ground, not only the ground as it was built.
- **Perfect.** A cut shows flat walls, sharp rims and exact faces on every thing it cuts. Nothing crumbles at the
  moment of the cut. Afterwards the world still answers by its own physics: dry sand and snow pour in after a hold,
  water flows into carved chasms, and cut things fall.
- **Of anything.** It cuts:
  - ground, rock, soil, sand, snow, ice and glass
  - water and fire
  - trees and grass
  - people and animals (cleanly, no blood), houses, and arrows, spears and stones in flight
  - mist, bolts, the black hole and portals
  - the clouds (realm II)
  - space (realm II, ability 4) and time (realm II, ability 5)
- **Two places.** There are two realms of five abilities each.
  - Realm I is the sword cultivator.
  - Realm II is the Dao of the Sword.
  - Realm II's abilities 1 to 3 are super versions of realm I's 1 to 3. They use the same gesture and the same icon,
    in gold with a halo. They are far bigger and carry one shared realm-II signature in their animation and effects.
  - Realm II's abilities 4 and 5 are new, unlike the others and unlike each other: cutting space and cutting time.
- **The interface changes.** While the Sword is chosen, the five power buttons become the realm's five abilities,
  the page button becomes the realm switch, and the ten powers are hidden.
- **The folk.**
  - The Sword cuts people and animals into two clean halves with flat, painted faces.
  - Who blames whom belongs to the `folk-blame` package. The Sword does the cut, then calls folk-blame's one door,
    `folk.happened(what)`, with `kind: 'sword'` and `fromPlayer: true`. It decides nothing about blame itself.

## 2. The whole thing in short

The core of the Sword is a CPU list of exact cut **records**. A record is a straight segment, a level disc sector or
a round shaft, kept in window metres. The core also publishes a per-frame list of cut **events**. Cuts are never
simulation brushes, so they take none of the 8 brush slots.

A cut acts on the world in four ways.

1. **The fields.** A one-shot compute pass runs only on frames that carry events. It writes the simulation's fields
   under the cut:
   - A scar line on every cut: a firebreak, mown grass, crowns cleared, and an outward push on water.
   - For cuts at least 13 m wide, the real carve: the ground lowered to the floor, sand, snow and ice removed. Water
     pours in, and the player and the folk fall in.
   - For level cuts, the exact plane: the ground and its layers trimmed to the plane.

   The pass follows the window-move pattern: it reads the current copies, writes the other copies, copies those back
   and wakes the simulation (sim.js:486-521). Hot shaders gain nothing.
2. **The faces.** An instanced draw in the main pass ray-casts every record's flat walls, floor and end caps per
   pixel, and writes their depth. A second draw writes the depth of the cut's opening, so the land is not drawn
   across it. Everything drawn before (the player, the folk, the halves, the trees) shows inside a cut.
3. **The things.** Each of these reads the same events:
   - Folk, houses and thrown things come apart along the cut plane, drawn by "cut twin" pipelines compiled at load.
   - Trees are cut into a stump and a falling top.
   - Mist, bolts, the black hole and portals are cut on the CPU.
   - The clouds get burn stamps through `engine._cloudEdits`.
4. **The show.** It has these parts:
   - A sword in the figure's hand, which floats at the shoulder in realm II.
   - A sword-light pipeline: blade light, afterimages, rings, flying swords, the rift's black core and the time sheet.
   - A seam in the post pass, which shears or greys one side of the picture.
   - Camera punch and shake.
   - Ringing voices in the sound.

Idle cost is zero. Each new GPU piece runs only while it has something to draw.

---------------------------------------------------------------------------------------------------------------------

## 3. The cut

### 3.1 Records

`src/game/sword.js` keeps `records = new Float32Array(MAX_RECORDS * REC)`, with `MAX_RECORDS = 512` and
`REC = 16`.

- Records are packed: indices 0 to `count - 1` are live. To remove one, the last record is moved into its place.
- `gen` goes up by one whenever any float of any record changes, including a removal. The GPU uploads the records
  when `gen` differs from what it last saw.
- Record coordinates are **window metres**, the same as `player.x` and `player.z`. Heights are window y.

| float | name | LINE (0) | LEVEL (1) | SHAFT (2) | VOID (3) |
|---|---|---|---|---|---|
| 0 | `R_X0` | end A x | centre x | centre x | end A x |
| 1 | `R_Z0` | end A z | centre z | centre z | end A z |
| 2 | `R_X1` | end B x | 0 | 0 | end B x |
| 3 | `R_Z1` | end B z | 0 | 0 | end B z |
| 4 | `R_HALF` | half the kerf, m | radius, m | radius, m | half the slit, m (2.5) |
| 5 | `R_DEPTH` | depth below the lower rim, m | 0 | depth below the rim, m | 1e4 (bottomless) |
| 6 | `R_Y` | top: the height things are cut up to (y) | the plane's height (y) | top (y) | top (y) |
| 7 | `R_KIND` | 0 | 1 | 2 | 3 |
| 8 | `R_FLAGS` | bits, below | bits | bits | bits |
| 9 | `R_BORN` | `sword.clock` when it struck (s) | same | same | same |
| 10 | `R_HOLD` | how long loose faces stand (s): 3 in realm I, 20 in realm II | 0 | same as LINE | 6 (its life) |
| 11 | `R_A0` | 0 | start bearing (radians, `atan2(z, x)` about the centre) | 0 | 0 |
| 12 | `R_A1` | 0 | sweep (radians, signed; 2π is a full circle) | 0 | 0 |
| 13 | `R_GOLD` | 0 steel, 1 gold (realm II) | same | same | same |
| 14 | `R_HEAL` | 0..1, how far rewind has closed it (CPU, 3.9) | same | same | same |
| 15 | `R_ID` | a running number, unique until Reset | same | same | same |

Flags in `R_FLAGS` are whole numbers stored as a float; read them with `f | 0`:

| bit | name | meaning |
|---|---|---|
| 1 | `F_CARVED` | the field carve has been written for its firm cells (half ≥ 6.5 m, or a level cut, or a carved shaft) |
| 2 | `F_RELEASED` | the hold is over: its loose cells have been carved, and its loose faces fade |
| 4 | `F_REALM2` | made in realm II |
| 8 | `F_INFINITE` | a whole-map line: it runs on through A and B to the window's edges and beyond |
| 16 | `F_PENDING` | made into stopped time (section 6.2): drawn as a pale hairline only; no carve, nothing cut yet |
| 32 | `F_JOIN_A` | joined at end A to the previous record of one path: no end cap is drawn there (a mitre) |
| 64 | `F_JOIN_B` | joined at end B to the next record of one path |
| 128 | `F_SEAM` | a sealed rift's seam (6.1): drawn as a gold hairline slot |
| 256 | (spare) | always 0. The CPU never sees the fields, so whether a rim is loose is decided per cell on the GPU (3.5, 3.6) |
| 512 | `F_FOLDED` | no longer drawn: the list was full, and it lives in the fields only (3.10) |

The kinds:
- **LINE.** A vertical slot between two parallel vertical walls, `2 × half` apart, from A to B. Its floor is at the
  lower of the two rims less `depth`.
- **LEVEL.** A horizontal plane at `y` over a disc sector about (x0, z0). It has no walls.
- **SHAFT.** A vertical round hole of radius `half`, `depth` deep.
- **VOID.** A space rift, drawn as a bottomless black slit (section 6.1). When it seals it becomes a LINE.

No new simulation brush kind is used. Kinds 8, 10 to 14 and 17 up stay free; kind 7 belongs to wide-water-ice.

### 3.2 Events

`sword.events = new Float32Array(MAX_EVENTS * EV)`, with `MAX_EVENTS = 16` and `EV = 24`. `sword.nEvents` is how
many there are this frame. The list is emptied at the start of every `Powers.update`, as `thunder` is
(powers.js:384). An event left over, beyond 16 in a frame, waits in a CPU queue for the next frame.

| float | name | meaning |
|---|---|---|
| 0 | `V_TYPE` | 1 `E_CUT` (a record struck), 2 `E_RELEASE` (a record's hold ended), 3 `E_SEAL` (a rift closed), 4 `E_THING` (a cut of things only, along an explicit plane: the Iaido slash) |
| 1 | `V_REC` | the record's index this frame, or -1 |
| 2 | `V_KIND` | the record's kind (0..3); 0 for `E_THING` |
| 3 | `V_REALM` | 1 or 2 |
| 4..7 | `V_X0, V_Z0, V_X1, V_Z1` | the segment (LEVEL and SHAFT: centre in x0, z0; THING: the slash's path) |
| 8 | `V_HALF` | as `R_HALF` |
| 9 | `V_DEPTH` | as `R_DEPTH` |
| 10 | `V_Y` | as `R_Y` (the top, or the plane's height) |
| 11 | `V_REACH` | THING: how far from the path things are cut (2 m); others: 0 |
| 12..14 | `V_PX, V_PY, V_PZ` | a point on the explicit plane (when n ≠ 0) |
| 15 | `V_DELAY` | seconds the cut things stay still before they move (Iaido 0.6; otherwise 0) |
| 16..18 | `V_NX, V_NY, V_NZ` | the explicit plane's unit normal, or 0, 0, 0 for the kind's own plane (3.3) |
| 19 | `V_A0` | as `R_A0` |
| 20 | `V_A1` | as `R_A1` |
| 21, 22 | `V_OX, V_OZ` | where the stroke came from: the player's feet when it was made |
| 23 | `V_FLAGS` | the record's flags (THING: 0) |

Who reads the events:
- the cut pass (sword-ground): `E_CUT` and `E_RELEASE`
- folk, houses, shots and trees (sword-things): `E_CUT` and `E_THING`
- the show (sword-show): all four
- the core itself: mist, bolts, the black hole, portals and sound

### 3.3 Shared geometry: exact signatures, exported from `src/game/sword.js`

```js
export const REC = 16, MAX_RECORDS = 512, EV = 24, MAX_EVENTS = 16, MAX_STAMPS = 64, FX = 16, MAX_FX = 64;
export const K_LINE = 0, K_LEVEL = 1, K_SHAFT = 2, K_VOID = 3;
export const F_CARVED = 1, F_RELEASED = 2, F_REALM2 = 4, F_INFINITE = 8, F_PENDING = 16, F_JOIN_A = 32,
  F_JOIN_B = 64, F_SEAM = 128, F_FOLDED = 512;
export const E_CUT = 1, E_RELEASE = 2, E_SEAL = 3, E_THING = 4;
export const R_X0 = 0, R_Z0 = 1, R_X1 = 2, R_Z1 = 3, R_HALF = 4, R_DEPTH = 5, R_Y = 6, R_KIND = 7, R_FLAGS = 8,
  R_BORN = 9, R_HOLD = 10, R_A0 = 11, R_A1 = 12, R_GOLD = 13, R_HEAL = 14, R_ID = 15;
export const V_TYPE = 0, V_REC = 1, V_KIND = 2, V_REALM = 3, V_X0 = 4, V_Z0 = 5, V_X1 = 6, V_Z1 = 7, V_HALF = 8,
  V_DEPTH = 9, V_Y = 10, V_REACH = 11, V_PX = 12, V_PY = 13, V_PZ = 14, V_DELAY = 15, V_NX = 16, V_NY = 17,
  V_NZ = 18, V_A0 = 19, V_A1 = 20, V_OX = 21, V_OZ = 22, V_FLAGS = 23;
export const ABILITY_NAMES = [
  ['One Line', 'Crescent', 'Flying Sword', 'Iaido Dash', 'Sword Ward'],
  ['Heaven Splitter', 'Mountain Leveller', 'Ten-Thousand Swords', 'Space Cut', 'Time Cut']];
// The size slider's meaning for an ability: value in metres (Infinity for the whole map), its label for the slider
// ('length 600 m', 'whole map') and its short form for the toast ('600 m', 'whole map'). One object, reused.
export function swordSlider(realm, ability, area) -> { value, label, short }
// The slider's place that gives a value (the inverse; for the defaults)
export function swordAreaFor(realm, ability, value) -> area
// Does event k cut a thing standing from y0 to y1 at (x, z) with radius r (window m)? No allocation.
export function eventHits(ev, k, x, y0, y1, z, r) -> boolean
// The plane event k cuts a thing at (x, y, z) by, into out[0..3] = nx, ny, nz, d (world: n·p + d = 0, unit n).
// Returns out. seed: a number of the thing's own (0..1), which turns the plane inside wide kerfs (rule below).
export function eventPlane(ev, k, x, y, z, seed, out) -> out
```

Plane rules for `eventPlane`. The first rule that applies is used.

1. The event has an explicit normal (n ≠ 0, as Iaido and a SHAFT have): that plane through (px, py, pz).
2. LINE or VOID, and the thing lies wholly inside a kerf at least 2.4 m wide: a vertical plane through the thing's
   middle. Its normal is the cut's across-direction turned by `(seed - 0.5) × 120°`. This is "a sword's way" in
   Ten-Thousand Swords and a cleft's edge.
3. LINE or VOID otherwise: the vertical plane through the centreline, normal `(-dz, 0, dx) / |d|`.
4. LEVEL: horizontal, `y = V_Y`, normal (0, 1, 0).

`eventHits` is true when these hold:
- **LINE and VOID.** The horizontal distance from (x, z) to the segment is at most `half + r`. With `F_INFINITE`,
  the distance is to the whole line. And `y0 < V_Y`.
- **LEVEL.** (x, z) is within `radius + r` of the centre, its bearing is within the sweep (padded by `r / dist`),
  and `y0 < V_Y < y1`.
- **SHAFT.** Within `radius + r` of the centre, and `y0 < V_Y`.
- **THING.** Within `V_REACH + r` of the path, and the plane passes between y0 and y1 at (x, z).

### 3.4 Brush slots the Sword uses

Brushes are pulses through `Powers._pulse` (powers.js:154-160). There are never more than 2 per stroke, because
storms may hold 3 of the 7 pulse slots each.

| use | kind | mode | strength | radius | life | args |
|---|---|---|---|---|---|---|
| Realm-II intent (all realm-II strikes but Heaven Splitter) | 16 time | 0 slow | 0.6 | 120 m about the player | 0.5 s | dx = dz = 0 |
| Heaven Splitter's hold before the split | 16 | 3 stopped | 0.98 | min(L/2 + 60, 1500) m about the line's middle | 0.4 s | dx = dz = 0 |
| Time Cut stop | 16 | 3 stopped | 0.98 | the slider's reach (1e5 for the whole map) about A-B's middle | 8 s, `keep` | **dx, dz = the unit normal pointing away from the player** |
| Time Cut rewind tap | 16 | 2 rewind | 1.0 | the slider's reach about the aim | 3 s, `keep` | dx, dz = the view's ground direction |
| Mountain Leveller's ring, a rift's seal, Sword Ward's parry | 15 ring of force | grows at RING_SPEED | 0.5 / 0.6 / 0.3 | as each ability says | as `_pulse` for rings | as the blink's ring (powers.js:551) |

**The half-plane time brush.** Every time brush in the game today leaves dx = dz = 0 (all `_pulse(…, 16, 0, 0, …)` in
powers.js). A kind-16 brush whose direction is not zero acts only on the side its direction points to. Two one-line
changes do this.

- GPU, `timeAt` in SIM_COMMON (wgsl/sim.js:264). This line belongs to sword-ground.

  ```wgsl
  let f = areaOf(distance(q, b.p.xy), b.p.z) * select(1.0, step(0.0, dot(q - b.p.xy, b.d.xy)), dot(b.d.xy, b.d.xy) > 0.0);
  ```
- CPU, `Powers.timeAt` (powers.js:179). This line belongs to sword-core.

  ```js
  const f = areaOf(hyp(x - b[o], z - b[o + 1]), b[o + 2]) * ((b[o + 4] !== 0 || b[o + 5] !== 0) && (x - b[o]) * b[o + 4] + (z - b[o + 1]) * b[o + 5] < 0 ? 0 : 1);
  ```

It is one flat multiply with no new loop and no branchy helper. Still, SIM_COMMON is in every stage, so time the
stages before and after (section 12).

The folk read `powers.timeAt` (folk.js:493, 503), so they stop on the frozen side with no further change.

Half-plane brushes are skipped by the picture's time bubbles (engine.js:431: add `&& b[k + 4] === 0 &&
b[k + 5] === 0`, sword-ground) and by wide-mist-time's wide-time sky tint (F.mist[6]). The interface asks
wide-mist-time to skip kind-16 brushes whose dx or dz is not zero. Until it lands, nothing is needed: that tint does
not exist on the development branch. The Sword greys its own side through the post seam (8.3).

### 3.5 The carve pass (GPU): when, where, what

**When.** The pass runs once per frame, right after `sim.step` is encoded (engine.js:470), into the same encoder. It
runs only when at least one of these holds:
- the frame carries an `E_CUT` or `E_RELEASE` event for a record that writes the fields
- re-bakes are queued after a window move (3.8)
- a level cut is queued

On other frames it costs nothing.

**Where.** Each event becomes **rects** of cells:
- A segment is split into pieces at most 192 m long (64 cells). Each piece becomes the axis-aligned box of the piece
  widened by `half + 6 m`.
- A level disc or shaft becomes 64 × 64-cell tiles of its bounding box.
- At most 64 rects per frame. The rest wait in a queue for the next frames, in order.
- A whole-map line across the 3072 m window needs about 23 rects.

Each rect is cut into 8 × 8-cell **tiles** in one buffer, `tiles: array<vec4u>` (i0, j0, rule index, 0). Its size is
`MAX_TILES = 4096` (64 KB). The pass makes **one dispatch per pipeline** of `nTiles` workgroups of 8 × 8, the
FOLK_FUEL pattern (wgsl/sim.js:2643-2650).

**Rules buffer.** `rules: array<vec4f, 4 * 16>` is a uniform buffer of 16 rules × 4 vec4. One rule per event this
frame:
- vec4 0: x0, z0, x1, z1
- vec4 1: half, depth, y, kind
- vec4 2: a0, a1, flags, mode (0 cut, 1 release, 2 re-bake)
- vec4 3: water push (m/s), 0, 0, 0

**Pipelines.** There are two compute pipelines in `src/gpu/wgsl/cuts.js`, compiled at load. Each reads the **current**
copies as sampled textures (textureLoad) and writes the **other** copies of the rects as storage textures.

| pipeline | reads (textureLoad, current copies) | writes (storage, other copies) | storage count |
|---|---|---|---|
| `CUT_GROUND` | H, G, E, L, V, tGround (still), tiles, rules | E (rgba16float), G (r32float), H (r32float), L (rgba16float) | 4 (the limit, util.js:40) |
| `CUT_STATE` | S, X, V, D, F, H, tiles, rules | S (rgba16float), X (rgba16float), V (rgba16float), F (rgba16float) | 4 |

Every invocation writes every output for its cell: the changed value, or the current value unchanged. After both
dispatches, each rect is copied from the other copy to the current copy for the 8 fields, with
`copyTextureToTexture`. Then `sim.wake()` is called (sim.js:409). This is what a window move does (sim.js:486-521).

Bind groups for every (schedule, cycle) pair of current and other copies are built at load, as plants does
(plants.js:640-641). Nothing is created during play.

**Rules per cell.** `d` is the distance from the cell's centre to the segment: to the line when infinite, to the
centre for a SHAFT. `rim` is the lower of H read at ±(half + 1.5 m) square to the segment from the nearest point, or
the lowest of 4 points at radius + 1.5 m for a SHAFT.

**Loose** means L.x + L.y > 0.3 m and S.x < 0.25 (dry) and X.z < 0.5 (not glass), at that cell.

| cells | what is written | which cuts |
|---|---|---|
| **Scar band**: d ≤ max(half, 1.6 m) | E.y = max(E.y, 0.016) (a marker 1.6 cm deep: rewind fades it, bloom does not); E.z = max(E.z, 0.45) (grass laid down; trees stand, as they topple only over 0.5, plants.js:328-338); S.z = 0 and S.w = 0 (fuel and fire: a firebreak); X.y = 0 (crowns, so the far paint agrees); where D > 0.05 m, the water is pushed outward: each of F's four outflows (x to −x, y to +x, z to −z, w to +z, wgsl/sim.js:575-592) whose direction leans away from the line gains push × min(D, 1.5 m) × cell × that lean, in m³/s (water parts) | every LINE, SHAFT and VOID cut, and its re-bake |
| **Carved core**: half ≥ 6.5 m (kerf ≥ 13 m) and d ≤ half − 4.25 m, not loose (or mode 1 release) | E.y = max(E.y, tGround − (rim − depth)); then G = tGround − E.y; L = 0 (sand, snow, leaves, ash); V.z = 0 (ice); H = G; S.z = S.w = 0 | LINE with half ≥ 6.5 m, SHAFT with radius ≥ 6.5 m |
| **Loose cells of a carved core** | nothing at the cut; carved as above by the `E_RELEASE` event at `born + hold` (3 s in realm I, 20 s in realm II) | as above |
| **Level**: inside the sector (d ≤ radius, bearing within the sweep) and H > y | if G > y: E.y = max(E.y, tGround − y), G = y, L = 0, V.z = 0, H = y; else trim from the top, ice (V.z) then snow (L.y) then sand (L.x), until H = y; L.z = L.w = 0 where trimmed; S.w = 0 where trimmed; X.y = 0 where y < G + 12 m | LEVEL |

- **Why 1.6 m.** The band is 1.6 m and not the kerf. A point on the line always has at least one of the four
  surrounding cell centres within 1.5 m of the line: half a cell, the worst case being a line parallel to the grid
  through the middle. So the faces' heal test (3.6) always finds the marker.
- **Why 13 m.** A row of cells at least 4.25 m inside the kerf with no gaps needs a kerf of 8.5 + 4.24 = 12.75 m:
  4.24 m is the bilinear reach on the diagonal. Carving only cells that far inside keeps the bilinear dip under the
  drawn opening.
- **The push.** It is 4 m/s in realm I and 8 m/s in realm II, outward from the line on both sides. It goes into the
  flux F, not V.xy. The water's way lives in F, carried from step to step (wgsl/sim.js:583). V.xy is made again from
  F each step (wgsl/sim.js:716), so a push written into V would be lost.
- **The level edge.** It stays soft over one cell. No wall is drawn there. E is half-float, so a level cut is flat
  to within E's step: 0.016 m below 32 m, 0.03 m from 32 to 64 m, 0.06 m from 64 to 128 m, 0.125 m beyond.
- **A narrow cut.** A cut narrower than 13 m is drawn only. The field bridges it: no water enters it, and nothing
  lies below H in it except what `floorAt` lets stand there (3.7).
- **What the field never feels from a narrow cut.** Water cannot flow into it. This is the honest limit of a 3 m
  field. The faces close over it where water stands (3.6).

**Checked in the code.**
- An E.y raised once is never clamped again. The clamp runs only when `down != e0.y` (wgsl/sim.js:1350-1354).
- G = tGround0 − down (1368).
- Rewind fades down and glass (1358-1363).
- Bloom eases crack, flat and taken, but not down (1347).
- KEEP carries L, D, H, V, S, X, G, E, B and Gr over window moves (sim.js:16).
- The marks rest until a wake (sim.js:794-799).
- GRANULAR's text is not touched. It already rides layers on G and lets glass hold sand.

### 3.6 The faces (GPU): walls, floors, openings

`src/gpu/cuts.js` (CPU side) and `src/gpu/wgsl/cuts.js` (FACES shader) are sword-ground's.

**Buffers.** Both are created at load.

| buffer | layout | written |
|---|---|---|
| `recBuf` | storage, read-only, 512 × 16 f32 (32 KB): the records exactly as 3.1 | the changed range, when `sword.gen` changed |
| `pieceBuf` | storage, read-only, 4096 × vec4f (64 KB): record index, t0, t1, piece flags (1 the record's start, 2 its end, 4 hairline only) | when the piece list changed (below) |
| `facesU` | uniform, 16 f32: [0] `sword.clock` (s, the same clock as `R_BORN`), [1] piece count, [2] hairline px (1.5), [3] detail level (the knob), [4..7] the gold glow's colour, [8..11] the steel colour, [12..15] 0 | each frame a face is drawn |

Storage buffers read in the vertex stage are already used on the phone (particles.js:9, painted.js:248).

**The piece list (CPU, each frame while records are in view).**
1. Each record not `F_FOLDED` whose box is in view is split along its length into pieces of length
   `clamp(dist × 0.03, 1.5, 24) m`. `dist` is the distance from the eye to the piece. At the knob's level 1 the factor
   is 0.06, and at level 2 it is 0.06 with records beyond 1200 m drawn as hairlines only.
2. LEVEL records draw nothing; their cut is the field.
3. A SHAFT is one piece. A VOID has pieces like a LINE.
4. At most 4096 pieces. Past that, the farthest pieces become hairline-only, drawn 4 times longer.
5. The list is rebuilt only when the eye moved more than 1 m, turned more than 0.5°, or `gen` changed. Otherwise
   last frame's list stands.
6. The work uses arrays made once. No garbage.

**The draws.** Both are instanced boxes: 36 vertices × pieces, cullMode 'back' (front faces of the box).
- The box spans the piece along the cut, the kerf plus a pad across it, and in height from its lowest floor to its
  highest rim + 0.5 m.
- The pad widens a thin slot to at least `facesU[2]` pixels at its distance (the hairline).

The vertex shader reads the record and the piece, and H bilinearly at the rims (FIELD_READ, common.js). The fragment
shader ray-casts the slot's volume:

1. The slot's local frame: u along A→B, v across, y up.
2. The **opening**: the ray must enter the slot through its top, where y = lid(u) and |v| ≤ half.
   - lid(u) = max(H + D at (u, −half − 1.5 m), H + D at (u, +half + 1.5 m)). This is the rims' water or ground,
     read per pixel.
   - Or the ray enters through an end where the record is joined (`F_JOIN_*`, open there).
   - If it does neither, the pixel is discarded, except in the hairline pad, which paints a dark rim line.
3. The **hit** is the first of these:
   - the far wall (|v| = half)
   - the floor
   - an end cap (u = 0 or u = L, unless joined there)
4. The **floor**:
   - carved record: H at the centreline (the field's truth, so sand, water and rewind show in it)
   - drawn-only LINE or SHAFT: lower rim − depth
   - VOID: none (the hit is black, depth 400 m down)
5. **Pass 1, `FACES_COLOR`.** Colour and `frag_depth` = the hit's depth. depthCompare 'greater', depth write on.
6. **Pass 2, `FACES_LID`.** The same vertices and instances. `frag_depth` = the depth of the ray's crossing of the
   opening, pulled toward the eye by `0.3 m + 0.004 × dist`. Colour writeMask 0. depthCompare 'greater', depth write
   on.

**The new main-pass order** (engine.js:515-548) belongs to sword-ground. Steps 2 to 4 and the moved figure are new;
the rest is today's order.
1. plants, flowers, `folk.drawSolid`, `folk.drawFar` (520-526, unchanged)
2. **cut bodies and tree pieces:** `this.folk.drawCut?.(mp, c)` and `this.plants.drawCut?.(mp)` (sword-things
   provides them; the optional calls cost nothing before it lands)
3. **the figure**, moved up from after the land (532-535)
4. **FACES_COLOR** then **FACES_LID**, only while any piece is in view
5. the land (527-531)
6. `folk.drawGround`, shadows, sky, particles, streaks, then **`this.swordfx?.draw(mp, c)`** (sword-show provides
   it), then hole, devils, smoke, marks (536-547)

**Why this order.**
- Everything that stands in a cut is drawn before the faces: the player, folk, halves, trees and flowers. A wall's
  fragment behind it fails the depth test, so it keeps its colour.
- The lid then writes the opening's depth over those pixels, but not their colour.
- The land, drawn after, fails across the whole opening. The land's pixels under the cut are not painted at all,
  which saves the dearest shader.
- Land in front of a cut, nearer to the eye, still passes and covers it.
- The sky (depth 'equal' to the cleared 0) is not drawn into the opening.
- Particles, smoke and folk shadows inside a slot are hidden. This is accepted and was checked as minor.
- There is no stencil, no change of the depth format (literal 'depth32float' in engine.js and folk.js:818), and the
  picture's depth is never sampled (BRIEF.md:110).

**Shading (pass 1).**
- **Light.** The sun from the Frame, Lambert on the wall's normal, the sky's ambient. The far rim's exact shadow: a
  point h below the rim is in shadow when h > (2 × half) × tan(the sun's elevation) / |cos(the sun's bearing to the
  wall)|.
- **Strata, from the rim down, read from the fields at the rim cell:**
  - water: the top D metres, blue-green and darkened
  - snow: L.y metres, white
  - sand: L.x metres, tan
  - ice: V.z metres, pale blue
  - glass: dark green and glossy where X.z > 0.5
  - soil: 1.5 m of the ground's paint colour × 0.6
  - rock: grey-brown bands from a hash of floor(y / 2.5) in absolute height, so the bands line up across both walls
    and along the cut
- **Floor.** The same, darkened by exp(−(rim − floor) / (4 × half + 2)). A 60 m cleft 15 m wide reads near-black
  from its rim, so it looks bottomless.
- **Rim.** A one-pixel bright line at the lip: steel white (`facesU[8..11]`). Realm II is gold (`facesU[4..7]`) and
  fades over 10 s from `R_BORN` to steel.
- **Pending (`F_PENDING`).** Only the hairline, pale blue-grey.

**Fades.** These are per pixel, by ordered dithering (4 × 4), so the face stays opaque and is the same in both
passes.

| fade | when | over |
|---|---|---|
| heal | max(E.y) over the 4 cells round the lid point < 0.012 m: alpha = smoothstep(0.002, 0.012, that) | at once |
| water closes | drawn-only, D at the centreline > 0.05 m, and age > 1.5 s (realm I) or 4 s (realm II) | 1 s |
| loose pours | the rim cell is loose and age > `R_HOLD` | 2.5 s |
| filled | drawn-only, and H at the centreline > the higher rim + 0.2 m (sand, snow or a heave piled into it) | at once |
| void | VOID: no fade during its 6 s | — |

- **The heal test.** Rewind lowers E.y everywhere it reaches, so a cut closes pixel by pixel where it is rewound.
  A carved cut's floor rises with it.

### 3.7 Floors, walls and the aim on the CPU

`sword.floorAt(x, z, ground, all = false)` returns the ground at (x, z). It is the lower of `ground` and the floors
of the live records it counts there. With no records it returns `ground` at once.
- **Drawn-only LINE, SHAFT and VOID records with half ≥ 1.2 m.** Always counted. Inside the kerf: the drawn floor
  (3.6; VOID: ground − 1e4). Healed records: `ground − (ground − floor) × (1 − heal)`. Pending records are not
  counted.
- **Carved records and LEVEL records.** Counted always when `all` is true. When `all` is false, they are counted only
  for 2 s after they strike: the field's lag (sim.js:58-59). After that, the GPU probes carry the truth, including
  sand that slumps in.
  - The floor of a carved record is its rim − depth. The floor of a LEVEL record, inside the sector, is
    min(ground, y).
- **Narrower slots** are never counted: a body is wider.

Who passes `all`:
- `all = true`: the aim and the camera (`heightAt`), and the halves of cut bodies, which have no probe.
- `all = false`: the player's ground (on the GPU probe, main.js:375) and the creatures' ground (on `c.fix`, the GPU
  probe, folk.js:515-517).

`sword.pushOut(x, z, y, r) -> 0 or 1` writes the push into `sword.push[0..1]`. A body below its rim − 0.5 m and
inside a LINE or SHAFT kerf is kept `r` inside the walls. It is called for the player beside `folk.pushOut`
(main.js:400), and by the folk (sword-things).

`sword.aimAt(cam, map, folk, plants) -> aim` is the refined aim, used only while the Sword is chosen.
1. It marches the same ray as `camera._findAim` (camera.js:90-106). Ground heights come from a heightAt that is
   `floorAt(x, z, map.solidAt(x, z))`, so the aim falls into carved canyons and onto levelled shelves.
2. Along the ray, up to the ground hit, it tests:
   - folk capsules: `folk.creatures`, from feet y to y + height × size (`folkBody`, gpu/folk.js:187-195)
   - house boxes: `folk.houses`; width, depth and wall height + roof, turned by yaw
   - trees near the ray: trunk capsules from `map.plants.data` of tree kinds, chunk-culled as plants.js:697-703
     does; trunk radius 0.12 × size, height 6 × size
3. It returns the first hit as `{ x, y, z, hit, dist, what }`, where `what` is 0 ground, 1 creature, 2 house or
   3 tree.

**main.js wiring (sword-core).**
- `heightAt` (main.js:141) becomes `(x, z) => powers.sword.floorAt(x, z, map.solidAt(x, z), true)`. The camera's
  aim and the haze then see carved ground.
- The player's ground under the GPU probe (main.js:375) becomes `floorAt(x, z, probe ground, false)`.
- The folk's ground (folk.js:515-517, 559) becomes `sword.floorAt(x, z, map.solidAt(x, z) + c.fix, false)`
  (sword-things).

### 3.8 Window moves

Records are in window metres. `Powers.shift` (powers.js:126-138) calls `this.sword.shift(dx, dz)`, which moves every
record, path point and pending point. That happens after `engine.shift` (main.js:344-346).

`engine.shift` → `cuts.shift(di, dj)` notes the incoming strips. On the next frame's cut pass, every record with
`F_CARVED` or a scar that crosses an incoming strip is re-baked there (mode 2):
- the same rules, with max semantics, so a re-bake is harmless
- `F_INFINITE` lines carve their continuation into the new strip
- strips restored from kept data (sim.js:676, `got.data`) are skipped: sword-ground adds one line in `Sim.shift`
  that records them, `this.lastKept = [...]` of rects

Where a carve has been lost (a strip beyond KEEP_MOST and not re-baked), the marker is gone, so the faces fade by the
heal test. Nothing shows that is not in the fields.

### 3.9 Rewind and heal

The CPU tracks each record's heal so that `floorAt` and removal follow the GPU. Each frame, for each record:
- r = `powers.timeAt(mid).rewind`, where mid is the record's middle (and its ends for long records)
- heal = 1 − (1 − heal) × exp(−1.2 × r × dt), the same rate as the GROUND stage's k = dt × tq.y × 1.2
  (wgsl/sim.js:1359)
- a record whose heal passes 0.97 is removed (`gen++`)

A long record rewound only in part keeps its record. The faces close per pixel where it was rewound, and the rest
stays. This is the known limit, and it is correct on screen.

### 3.10 A full list

When a 513th record is made:
1. Joined path records whose directions differ by less than 2° are merged first. A Flying Sword path is sampled
   every 4 m, Ten-Thousand Swords every 8 m, and straight runs collapse into one record.
2. If the list is still full, the oldest record is **folded**. One last cut-pass rule writes it into the fields as a
   3 m groove: E.y = max(E.y, tGround − (rim − min(depth, 6 m))) on cells with d ≤ 1.5 m, plus its scar.
3. It is then marked `F_FOLDED` and, at the next fold, removed from the list.

A cut never heals before Reset unless it is rewound (BRIEF.md:137). Thin cuts become coarse grooves when the list
overflows.

### 3.11 New uniforms, buffers and textures

No new texture. No growth of the Frame: floats 417-431 stay free for wide-mist-time, storm and clouds-new.

| what | where | size | indices |
|---|---|---|---|
| Fig UBO | engine.js:286 (`uniformBuffer(device, 'figure', 8)` becomes 12) | 12 f32 | [0..7] as today; [8] drawn 0..1; [9] swing phase 0..1; [10] swing kind (0 none, 1 chop, 2 level sweep, 3 thrust, 4 dash, 5 sheathe, 6 guard spin, 7 guide (pointing), 8 float at the shoulder); [11] realm (1, 2) |
| Post UBO | engine.js:327 and post.js `struct P` | 12 f32 (was 8) | [0..3] scale as today; [4] exposure × flash × `sword.post[0]`; [5] hurt; [6] sharpen; **[7] grey 0..1**; **[8] seam normal x, [9] seam normal y (screen, unit; 0, 0 is the whole screen), [10] seam offset c (n·uv = c), [11] seam shift (uv units, along the line)** |
| recBuf, pieceBuf, facesU | gpu/cuts.js | 32 KB, 64 KB, 64 B | 3.6 |
| tiles, rules | gpu/cuts.js | 64 KB storage, 1 KB uniform | 3.5 |
| swordfx instances | gpu/swordfx.js | 64 × 16 f32 (4 KB), storage, read-only, vertex and fragment | 8.2 |
| folk cut instances | gpu/folk.js | people halves 48 × (PERSON_FLOATS × 4 + 16) B; animals and small 48 × 112 B; houses 32 × 80 B; shots 64 × 48 B | 9.1 |
| tree pieces | gpu/plants.js | 1024 instances × 48 B (512 cut trees × 2 pieces) + 4096 stumps × 32 B | 9.5 |

---------------------------------------------------------------------------------------------------------------------

## 4. The thumb: gesture and input

**The Sword gesture.** It is the same for all ten abilities, with each ability's own meaning.
- **Press** on the cast pad sets end **A** at the refined aim (3.7).
- **While held,** the pad's thumb **turns the view**, not the pad's direction. In `_castMove`, while `touch.sword` is
  on, the move adds `dx × gain` and `dy × gain` to `lookDX` and `lookDY`.
  - gain = 0.3 + 0.7 × smoothstep(150, 900, thumb speed in px/s)
  - `hasDir` stays false, and `mag` is the line's length over the slider's figure (for the meter)
  - The aim now is end **B**
- **Release** strikes along A→B.
- **Tap** (under TAP_MS = 240 ms, powers.js:55) makes the ability's quick form, straight along the view.

**Steadier aim.** While a line is drawn and the thumb has moved more than 0.32 pad radii, the field of view eases to
0.6 × over 0.25 s. It eases back over 0.2 s at release. This doubles precision at range. It never happens on taps.

**Cancel.** A cancelled stroke does nothing. There are three ways:
- bring the aim back within 1.5 m of A and let go, on a hold of more than 240 ms (a tap is never a cancel)
- slide the thumb onto the lit Sword button and let go
- any `releaseAll`: the menu (main.js:622), a blur (touch.js:80), `setEnabled(false)`

`releaseAll` sets a new `cast.cancelled = true` before it fires `_castEnd`. `take()` clears it the next frame.
`Sword.update` never strikes on a released cast that is cancelled.

The "back to A" rule applies to the abilities that strike at release: I-1, I-2, I-4, II-1, II-2, II-4 and II-5. The
held abilities act while held: I-3 Flying Sword, I-5 Sword Ward, II-3 Ten-Thousand Swords. For them, letting go
anywhere simply ends them, and what they cut stays cut.

**The preview** while held. The core writes it into the reticle (powers.js:619-625) through `sword.mark(m)`:
- `m.kind` = 5 (ice white, realm I) or 6 (pale gold, realm II). Both are known colours in the mark (common.js
  MARK), so no shader changes.
- (`m.x`, `m.z`) = A
- `m.dx`, `m.dz` = the unit direction A→B, and `m.arrow` = |AB|, not capped at 30 m for the Sword
- `m.r` = the slider's radius for Crescent, Leveller and the Ward; 0 otherwise

The meter above the pad shows the length ("38 m"), the depth ("depth 12 m") or the height ("at 1.1 m").

**Input fields.** These are new on `touch` and on the bench driver (bench.js:63-75):
- `sword` (bool): the Sword is chosen
- `realm` (1 or 2)
- `ability` (0..4)
- `cast.cancelled`
- `swordAreas = new Float32Array(10)`: each ability's own slider place. The defaults give the default figures in
  section 5. While the Sword is chosen, `area` is `swordAreas[(realm − 1) × 5 + ability]`.
- `input.sel` is 10 while the Sword is chosen. `touch._lastSel` and `_lastPage` keep the power to return to.

**The hooks in `powers.js`.** These are the only Sword lines in that file.
- 53: `SWORD = 10`. 54: NAMES gains `'Sword'`. 63: WIDE gains an eleventh `false`.
- Constructor (89-122): `this.sword = new Sword(this);`
- `shift` (126-138): `this.sword.shift(dx, dz);`. `reset` (139-144): `this.sword.reset();`
- `update(dt, input, player, aim, camYaw, mapSize, cam)`: an optional 7th argument, the camera. Calls without it
  stand (powers.test.mjs).
- 389: the held chain's guard gains `&& i !== SWORD`. 512: the release guard gains `&& i !== SWORD`.
- 548: the bare `else` (the blink) becomes `else if (i === SPACE)`. Without this, a tapped Sword would blink.
- After 511 (the hole's charge reset): `if (i === SWORD || (i < 0 && sel === SWORD)) hint = this.sword.update(dt,
  input, player, aim, cam, mapSize) || hint;`
- 619: after the reticle is set: `if (shown === SWORD) this.sword.mark(m);`
- 179: the half-plane line (3.4).

---------------------------------------------------------------------------------------------------------------------

## 5. The ten abilities

**Common rules.**
- **Reach.** In realm I, A and B are kept within 150 m of the player along the ground, as REACH does (powers.js:57).
  In realm II, A and B are wherever the aim lands: 420 m on foot, up to 4000 m flying (camera.js:92).
- **Realm-II signature** on every realm-II strike, abilities 1 to 5 (section 8.5):
  - 0.3 s of intent before the strike: exposure dimmed, a slow-time pulse, the camera pulled back. Heaven Splitter
    uses 0.4 s of stopped time instead.
  - a gold-white phantom blade with a black edge and three afterimages
  - a bell and a thunder roll
  - gold rims that glow for 10 s
- **What every cut does** to each kind of thing is in 5.11. The tables below give each ability's numbers.

### Realm I: the sword cultivator. The sword is in the hand, steel white.

**I-1 One Line.** An exact vertical cut.
- **Thumb.** Press for A, turn the view to B, let go: a cut from A to B. Tap: a cut 12 m straight ahead from the
  feet along the view.
- **Slider.** Depth, 2 to 40 m. Default 12 m. Label "depth 12 m".
- **Size.** Kerf 0.3 m (half 0.15). Length |AB|, 1.5 to 150 m. Top: rim + 40 m. LINE, drawn only. Scar band 1.6 m.
- **Effect.** A razor-thin slit with flat walls, 12 m deep by default. Everything on the line is split along it
  (5.11).
- **Look.** A chop pose. A steel-white slash of light along A→B (sword light, kind 0, 0.25 s) and the blade-tip trail.
- **Sound.** `sword('cut', 0.6)`: a bright ring and a whoosh.

**I-2 Crescent.** A level sweep.
- **Thumb.** Press for A (its bearing from the player and its height: what the crosshair is on), turn to B (the end
  bearing), let go: a level cut over that sector about the player, at A's height. Tap: a full circle at waist height
  (feet + 1.1 m).
- **Slider.** Radius, 2 to 30 m. Default 8 m. Label "radius 8 m".
- **Size.** LEVEL, radius as the slider, y = A.y (drag) or feet + 1.1 m (tap).
- **Effect.** It cuts level everything that crosses the plane in the sector:
  - trunks, leaving a stump while the top falls
  - folk at that height
  - houses: the roof or the top slides off
  - hillocks and drifts above the plane, planed exactly flat
- **Look.** A sweep pose with a trunk twist. A white crescent of light swept over the sector in 0.2 s.
- **Sound.** `sword('cut', 0.8)` with a long whoosh.

**I-3 Flying Sword.** A guided blade. Its tap is the Piercing Bore.
- **Thumb.** Hold: a sword leaves the hand for A, then follows the aim as you turn the view, at up to 45 m/s, for up
  to 6 s, cutting a groove where it passes. Let go: it flies back. Tap: the **Piercing Bore**, a thrust straight down
  at the aim that makes a round shaft.
- **Slider.** Depth, 2 to 40 m. Default 6 m. It sets both the groove and the bore.
- **Size.**
  - Groove: LINE records, kerf 0.6 m (half 0.3), depth as the slider, sampled every 4 m, joined (`F_JOIN_*`),
    straight runs merged, top: rim + 3 m.
  - Bore: SHAFT, radius 1.2 m, depth as the slider. Drawn only; the player and the folk can fall in, because the
    radius is at least 1.2 m. The plane for things is vertical through the centre, its normal the camera's right.
  - The sword stays within 150 m of the player.
- **Look.** A guide pose: the arm points. One flying sword (sword light, kind 3) with a white trail. Bore: a thrust
  pose and a downward streak.
- **Sound.** `sword('fly')` loop while flying, a soft tick at each 4 m segment. Bore: `sword('thrust')`, a deep ring
  and a thud.

**I-4 Iaido Dash.** Draw, cross, sheathe, and then everything falls.
- **Thumb.** Tap: dash along the view by the slider's length. Hold and turn: B is the aim, capped at the slider's
  length. Let go to dash.
- **Slider.** Dash length, 6 to 40 m. Default 20 m.
- **What happens.**
  1. The player crosses to B in 0.15 s, in a straight line at the ground + 1.1 m, ignoring collisions (the push-out
     after it keeps them out of houses).
  2. Everything within 2 m of the path is cut on one slash plane: through the path at 1.1 m above the ground at its
     middle, tilted 25° about the path, rising to the player's right. That covers folk, trees, houses, shots, mist
     puffs, a portal's end and bolts.
  3. This is one `E_THING` event with `V_DELAY = 0.6`. **Nothing moves** for 0.6 s; a steel hairline hangs in the
     air along the path.
  4. Then the sheath clicks and everything falls together.
  5. The ground is not cut. It makes no records.
- **Look.** A dash pose, then a sheathe pose. A single hairline of light (sword light, kind 0, thin, 0.6 s).
- **Sound.** `whoosh(1)` at the dash, silence, `sword('sheath')` (a click) at 0.6 s, then `sword('cut', 1)`.

**I-5 Sword Ward.** Orbiting blades.
- **Thumb.** Hold: three blades orbit the player, one turn a second, while held, up to 20 s. Tap: one 360° parry.
- **Slider.** Radius, 3 to 12 m. Default 6 m.
- **Held.** The core publishes `sword.ward = [x, z, radius, mode]`: mode 1 held, 2 parry this frame, 0 off.
  - Every arrow, spear or stone entering the radius is cut in two and falls (sword-things).
  - Every creature whose `state === 'hostile'` (folk.js:649-653) coming within the radius is severed. Its plane is
    vertical through its middle, normal along the orbit's tangent.
  - Mist puffs entering are split.
  - A bolt striking within the radius is snuffed.
- **Tap.** The parry does the same once, to everything inside, and adds a small ring of force (kind 15, strength
  0.3, radius as the slider). That is one pulse.
- **Look.** A guard-spin pose. Three steel blades orbiting (sword light, kind 3 × 3) with a faint ring (kind 2).
- **Sound.** `sword('ward')` loop, `sword('parry')` (a clang) for each thing cut.

### Realm II: the Dao of the Sword. The sword floats at the shoulder, white-gold.

**II-1 Heaven Splitter.** The super One Line.
- **Thumb.** As One Line. Tap: straight ahead from the player.
- **Slider.** Length, 4 m to 1500 m, then the whole map (from WHOLE = 0.95 up, as for the wide powers,
  powers.js:60). Default 600 m. Label "length 600 m" or "whole map".
- **Size.**
  - The line goes through A and B, centred on their middle. Its length is max(|AB|, the slider's).
  - Tap: from the player along the view, the slider's length.
  - Whole map: `F_INFINITE`, through A and B, or through the player along the view for a tap.
  - Kerf = clamp(length / 10, 1.5, 15) m; the whole map: 15 m.
  - Depth 60 m. It is carved where the kerf is 13 m or more (lengths from 130 m), and drawn only below that.
  - Top: 1e4 (everything, up to the sky).
  - 0.4 s of stopped time before the split.
- **Effect.**
  - A cleft up to 15 m wide and 60 m deep, across the map if asked.
  - Rivers and lakes drain into it. Sand and snow pour in after 20 s.
  - Everything on the line is split; whatever stands inside the cleft falls in.
  - The clouds over it burn open in a lane: stamps every 120 m, R 160 m, burn 1.5 /s for 2 s.
- **Look.** The realm-II signature. The phantom blade comes down along the whole line in 0.3 s, and the cleft
  appears with it.
- **Sound.** `sword('heavy', 1)`: a bell, plus `thunder(0, 1, 1)`.

**II-2 Mountain Leveller.** The super Crescent.
- **Thumb.** As Crescent. Tap: a full circle at the aim's height.
- **Slider.** Radius, 10 to 400 m. Default 60 m.
- **Size.** LEVEL about the player, y = A.y (drag) or the aim's y (tap).
- **Effect.** Everything above the plane in the sector is cut off at that height, exactly:
  - hills and mountains, planed flat
  - sand, snow and ice above it, trimmed
  - trees, folk and houses crossing it, cut level
  - fire above it, put out

  A ring of force runs out at the plane's height (kind 15, strength 0.5, radius as the slider). That is one pulse,
  plus the intent pulse.
- **Look.** The signature. A gold ring of light races out over the radius in 0.5 s. A dust burst of procedural
  sparks along the ring.
- **Sound.** `sword('heavy', 1)` and `whoosh(1)`.

**II-3 Ten-Thousand Swords.** The super Flying Sword. Its tap is the Sky Piercer.
- **Thumb.** Hold: twelve gold swords in a turning ring (radius 12 m, 1.5 turns a second) go to A and follow the aim
  at up to 90 m/s, for up to 10 s, cutting a swath 24 m wide. Tap: the **Sky Piercer**, all twelve fall as one on
  the aim.
- **Slider.** Swath depth, 4 to 60 m. Default 12 m. The Sky Piercer is always 150 m.
- **Size.**
  - Swath: LINE records, half 12 m (carved: kerf 24 m), depth as the slider, sampled every 8 m, joined, straight
    runs merged.
  - Sky Piercer: SHAFT, radius 15 m, depth 150 m, carved. The plane for things is vertical, normal the camera's
    right.
  - The ring stays within 1500 m of the player.
- **Effect.** Everything in the swath is cut, each thing by its own vertical plane (3.3, rule 2), and falls into the
  trench. The Sky Piercer drains lakes into a shaft 150 m deep.
- **Look.**
  - The signature at the start.
  - Twelve gold swords (sword light, kind 3 × 12), each with a short trail.
  - Sky Piercer: the twelve dive out of the sky together in 0.3 s, then a gold flash and a ring (sword light,
    kind 2).
- **Sound.** `sword('swarm')` loop (detuned rings). Sky Piercer: `sword('heavy', 1)`.

**II-4 Space Cut (the Void Rift).** Space itself is torn (section 6.1).
- **Thumb.** Press for A, turn to B, let go: a rift on A-B. Tap: a rift straight ahead from the player, the slider's
  length.
- **Slider.** Length, 40 to 600 m. Default 120 m.

**II-5 Time Cut (Severing the Moment).** Time itself is cut (section 6.2).
- **Thumb.** Press for A, turn to B, let go: time stops beyond the line through A and B, on the side away from the
  player, for 8 s.
  - Tap while a stop lives: time resumes at once.
  - Tap with none alive: beyond a line through the aim, square to the view, the world is drawn back toward how it
    was built for 3 s. Cuts there heal.
- **Slider.** Reach beyond the line, 50 m to 1500 m, then the whole map. Default 300 m.

### 5.11 What a cut does to each kind of thing

These are the same for every ability that makes a cut. "The plane" is `eventPlane` (3.3).

| thing | what happens | who |
|---|---|---|
| ground: soil, rock, glass | Under 13 m: a drawn slot with exact walls and floor; the field gets the scar. At 13 m and over: the field is carved for real (3.5), and walls and floor are drawn exactly over it. Stands until rewind or Reset. | ground |
| sand, snow (dry) | Exact walls for 3 s (realm I) or 20 s (realm II), then the faces fade over 2.5 s and the field's own slump shows; carved cuts carve the loose cells at that moment (`E_RELEASE`). Wet sand (S.x ≥ 0.25) stands like soil. | ground |
| ice (V.z) | Ice-blue strata in the walls; a carved core removes it. | ground |
| water | The scar band pushes the water apart through its flux (4 or 8 m/s); a drawn slot shows parted water for 1.5 s (I) or 4 s (II), then closes over it; a carved cut drains the water into it by the field's own flow. | ground |
| fire | The scar band puts the fire out and takes its fuel: a firebreak until bloom brings fuel back. A level cut puts out what it trims. | ground |
| grass, flowers | The scar band lays the grass down (E.z 0.45); it stands again by itself. | ground |
| trees | A tree whose trunk the plane crosses is cut by that plane. The original is hidden (instance size 0); a stump and a falling top are drawn with exact faces and wood rings. Beyond the plants' tree reach: the crown paint is cleared (X.y). | things |
| people, animals | Two halves, cut by the plane, flat bloodless faces; still for 0.25 s (plus `V_DELAY`), then the top slides along the plane and falls. Inside a carved kerf they fall in. The creature is gone. | things |
| houses | Split by the plane; the halves slide 0.5 m apart and sink 1 m; after 8 s the house is rubble (damage 1). | things |
| arrows, spears, stones in flight | Any shot crossing a cut on its frame, inside a held ward, or in a parry: two pieces that drop and lie for 10 s. | things |
| mist | A puff whose disc the cut crosses becomes two puffs, each 0.7 × the radius, drifting apart at 2 m/s on either side. `Powers._puff`, powers.js:240. | core |
| bolts | A bolt within 3 m of a cut: snuffed (`age = 1`). | core |
| the black hole | A cut within its radius: `hole.age = max(hole.age, HOLE.life − 0.5)`. It collapses with its flash (powers.js:600-609). | core |
| portals | A cut across a portal's disc: both half rims slide apart along the cut and fold shut over 0.5 s (sword light, kind 6), then `_ends.length = 0` (powers.js:351). A cut through only one end: that end dies and the other closes with it (one pair only). | core, show |
| clouds | Realm II lines only, up to the sky: burn stamps along the line through `engine._cloudEdits` (8.6). | core, show |
| time, space | Section 6. | all |

---------------------------------------------------------------------------------------------------------------------

## 6. Cutting space and cutting time

### 6.1 Space Cut: the Void Rift

1. **The tear.** After 0.3 s of intent, a VOID record stands on A-B: half 2.5 m, depth 1e4, life 6 s.
   - It is drawn as a bottomless black slit. The faces have no floor; the hit is black at 400 m down.
   - Above it stands a black-cored rift sheet 40 m tall, with violet-gold rims (sword light, kind 4). Its core is
     black under the premultiplied blend, as the black hole's is (devils.js:79-80).
2. **What it crosses** at the moment it opens is cut, by the normal `E_CUT` rules: things split, and the ground gets
   its scar.
3. **Its two ends become one place.** The core takes over the Space power's portal pair.
   - `powers._ends` = [an end at A, an end at B, snapped by `_exit` to a whole number of cells], `_pr` =
     min(8, 0.45 × |AB|), `_plife` = 6, `_hold` = null.
   - Any portals the player had are closed first.
   - Water, sand and the player then pass from one end to the other by the existing portal code: the GPU portal
     functions (wgsl/sim.js:274-309) and `throughPortal` (powers.js:190; main.js moveTo).
4. **Falling in.**
   - While the rift lives, `floorAt` inside the slit is ground − 1e4.
   - A creature or half that falls more than 8 m below the rim is gone, as swallowed (folk.js:667-670). The door is
     told once per event with what fell.
   - The player who falls 8 m in comes out at the far end of the rift, 10 m above the ground there, through main.js
     `moveTo`, with `leap.how = 'portal'` for folk-blame.
5. **The picture shears along it.** The post seam is set on the rift's screen line.
   - Everything on the far side of the line is shifted along it by up to 24 px.
   - The shift eases in over 0.3 s and out over the last 0.3 s.
6. **It seals at 6 s.**
   - A white flash (`powers.flash = 1`) and a ring of force (kind 15, strength 0.6, radius 0.5 × |AB| about the
     middle). That is the second pulse.
   - An `E_SEAL` event.
   - The record becomes a LINE with `F_SEAM`: half 0.15 m (a hairline seam), depth 20 m, gold glow for 10 s.
     Space closes, but what it cut stays cut.
7. **Sound.** `sword('rift')` (a low tearing sub and a high held ring for 6 s), then `sword('seal')` (a thud and a
   bell).

**What was dropped.** A world shear was proposed: everything beyond the line slides along it for 20 s. It is
dropped. It would rewrite 13 fields over half the window at the cut and again at the heal, with 5 to 10 ms guessed
and never timed. The CPU world (the aim, the folk's heights, `powers._height`), the kept pieces and tOrig would stay
unsheared, so rewind would pull toward a world that no longer matches. The post seam gives the shear's look at no
cost.

### 6.2 Time Cut: Severing the Moment

**The stop.**
- `_pulse(8, mx, mz, R, 16, nx, nz, 0.98, 3, ay, 1, undefined, undefined, 0, true)`:
  - (mx, mz) is A-B's middle
  - (nx, nz) is the unit normal of A-B pointing away from the player
  - R is the slider's reach (1e5 for the whole map)
- Time stops in the half-disc beyond the line (3.4) and runs on the player's side.
- Everything that already obeys time stops: water, sand, fire, mist, particles, the folk, shots, halves, falling
  tops, bolts, the black hole and portals.
- While the stop lives, `mTime` keeps water and the marks from resting (sim.js:794-799). That cost is counted (10).

**The look.**
- The post seam greys that side of the screen: grade.w up to 0.65, eased over 0.3 s.
- A pale shimmering time sheet 30 m tall stands on the line (sword light, kind 5).
- The picture's time bubbles skip it (3.4).

**Cuts into stopped time wait.**
- Any Sword cut whose segment or centre lies more than half beyond the line while the stop lives is made with
  `F_PENDING`.
- It is drawn as a pale hairline only. No carve, no cut things, no events.
- When time resumes (8 s, or a tap), every pending record loses `F_PENDING` and emits its `E_CUT` in the same frame,
  queued over frames past 16. They all land together.

**The end.** At 8 s, or a tap with the Time Cut chosen while a stop lives, the stop's pulse is ended and the grey
eases out over 0.3 s.
- Sound: `sword('stop')` at the start (a falling glassy tone), `sword('resume')` at the end (a rising tone).

**The rewind tap.** A tap with no stop alive:
- `_pulse(3, ax, az, R, 16, vx, vz, 1, 2, ay, 1, undefined, undefined, 0, true)`, where (vx, vz) is the view's ground
  direction.
- Beyond a line through the aim, square to the view, the world is drawn back toward how it was built for 3 s (the
  GROUND, GRANULAR and WATER rewind, wgsl/sim.js:1358-1363). Cut records there heal and go (3.9).
- Cut trees there stand whole again (9.5). Halves there fade away.
- It does not run back 3 seconds. The game keeps no history, so rewind always pulls toward the map as built.

---------------------------------------------------------------------------------------------------------------------

## 7. The interface

**The Sword button.**
- `touch.elSword`, `<div class="tc-btn tc-sword" id="tc-sword">` with a sword icon.
- It sits on the page button's ring at **212°**, radius `138 × s`, size `15 × s`, the same as the page button at
  236° (touch.js:123). This keeps it at least 9.9 px clear of every button on flight.test's eight page sizes.
- It lights while chosen: class `on-sword`, styled like `.tc-fly.flying` (site/index.html:89), white with a steel
  glow; gold in realm II.
- Tapping it while it is not chosen enters the Sword:
  - `_lastSel = sel`, `_lastPage = page`
  - `sword = true`, `sel = 10`
  - `area` swaps to that ability's place
- Tapping it while chosen leaves: the last power and page come back. A thumb that slides onto it while drawing
  cancels the stroke (4).

**While the Sword is chosen.**
- **The five arc buttons** (`elSel[0..4]`, the same places, touch.js:121) become the realm's five abilities.
  - className `tc-btn tc-sel tc-ab tc-r1` or `tc-r2`, plus `sel` on the chosen one.
  - `data-ability` 0..4, and the ability's icon.
  - Realm II's icons are realm I's in gold with a halo ring (`.tc-ab.tc-r2::after`).
  - A tap chooses the ability. It is refused while a cast is held.
- **The page button** (`elPage`) becomes the realm switch.
  - Its content is `<b class="tc-realm">I</b>` or `II`, and it gains class `tc-realmbtn`.
  - A tap switches the realm. It is refused while a cast is held or a ward, flying sword or swarm lives.
  - Realm II recolours the pad, the buttons and the slider's knob gold: `--pc: #ffd56a`. Realm I is steel
    `#e8f0ff`.
- **The pad** (`elPad`) gets className `tc-pad tc-swordpad tc-r1` or `tc-r2`, and the ability's icon in its knob.
- **The slider** stays where it is. Its label comes from `swordSlider(realm, ability, area).label` (5), for example
  "length 600 m". The class
  `whole` is set at "whole map". Every ability uses it; it is never hidden.
- **The meter** (`elMeter`) shows the stroke's length, depth or height while drawing (4).
- **Hidden:** the ten power buttons' icons (replaced) and the page dots (`.tc-dots`).
- **The toast** on choosing (main.js:423) reads `'Sword ' + ['I', 'II'][realm − 1] + ' · ' + name + ' · ' + short`,
  for example "Sword II · Heaven Splitter · 600 m".
- **Hints.** The first three uses of each ability show a one-line hint through `shell.hint`, counted in
  localStorage key `swordHints`. Examples: "hold and turn to draw the cut, let go to strike · tap cuts straight
  ahead"; "hold: the sword follows your aim · tap: a bore straight down".

**The icons** follow the style of touch.js:20-34: 24 × 24 viewBox, `currentColor`, strokes 1.8 to 2.
- sword (the Sword button): a straight blade at 45° with a guard
- one line: a blade over a single straight cut line
- crescent: a level arc with a blade
- flying sword: a small blade with a motion trail
- iaido: a blade half in its sheath
- ward: three blades in a ring

Realm II uses the same five with the halo.

**Keyboard** (touch.js `_key`):
- `g` enters and leaves the Sword.
- While chosen, `1` to `5` choose the ability, and `tab` or `p` switches the realm.
- `e` casts as today. While the Sword is chosen, the arrow keys turn the view while `e` is held, at 90° a second.

**CSS** (site/index.html, next to lines 90-91):
- `.tc-sword { --pc: #f2f6ff; }`
- `.tc-sword.on-sword { background: var(--pc); color: #10131a; box-shadow: 0 0 12px #f2f6ffaa; }`
- `.tc-r1 { --pc: #e8f0ff; }`, `.tc-r2 { --pc: #ffd56a; }`
- `.tc-ab.tc-r2::after` (a dashed gold halo ring)
- `.tc-realm { font: 700 13px system-ui; }`

`POWERS` (touch.js:17) stays at ten, so `PAGES` stays at 2 and touch-test's "two pages" check stands.

---------------------------------------------------------------------------------------------------------------------

## 8. The show

### 8.1 The sword in the figure (src/gpu/figure.js)

- **Parts.** Part 6 is the blade: a flat tapered box 1.0 m long, 0.05 m wide, 0.012 m thick, its tip a wedge. Part 7
  is the guard: a small box. About 40 triangles are added to `buildFigure`, with the vertex layout unchanged (stride
  28).
- **Carried** at the right hand, by the right arm's turn (part 5).
- **The pose** comes from `Fig.sword` (floats 8..11, 3.11). Fig gains a `rotY` and a `rotZ` helper next to `rotX`
  (figure.js:40), and the trunk twists about Y by the swing.
- **Swing kinds:**
  - 1 chop: the arm from overhead down through 160°
  - 2 level sweep: the arm out level, through 200°, with a 40° trunk twist
  - 3 thrust: the arm forward and down
  - 4 dash: the arm back, low
  - 5 sheathe: the blade drawn to the left hip
  - 6 guard spin: the arm out and the body turning
  - 7 guide: the arm out, pointing
  - 8 float: realm II idle, the blade hanging upright 0.4 m off the right shoulder, bobbing 3 cm at 0.5 Hz
- `drawn` 0 hides parts 6 and 7 (sheathed). In realm II the blade floats at the shoulder whenever the Sword is chosen
  and nothing is swinging.
- **Glow.** The blade glows in its fragment shader: steel white, gold in realm II, brightest along the edge. No
  texture.

### 8.2 Sword light (src/gpu/swordfx.js, src/gpu/wgsl/swordfx.js)

- **One pipeline,** compiled at load: premultiplied blend, depth 'greater', no depth write, as the streaks
  (engine.js:313-317).
- **One draw** after the streaks: `draw(6 × 33, nFx)`, a ribbon of 32 segments, only while `nFx > 0` or warming.
- **Instances** come from `sword.fx`, a Float32Array of 64 × 16. Each is 4 vec4:
  - vec4 0: kind, age 0..1, realm, width
  - vec4 1: p0
  - vec4 2: p1
  - vec4 3: p2 (an arc's middle, or a sheet's height), seed, spare
- **Kinds:**

| kind | name | what |
|---|---|---|
| 0 | slash | a straight core and a wide dim glow from p0 to p1, fading over its age (also the Iaido hairline) |
| 1 | phantom | the realm-II phantom blade: a long blade shape along p0→p1, gold-white, black edge, three afterimages at 0.06 s steps |
| 2 | ring | a ring on the ground at p0, radius growing to p1.x (Leveller, Sky Piercer, ward rim) |
| 3 | flying sword | a small blade at p0 pointing along p1−p0, with a trail of 8 past places folded into the ribbon |
| 4 | rift | a vertical sheet over p0→p1, height p2.y: black core (alpha 1 under premultiplied blend), violet-gold rims, ragged edge |
| 5 | time sheet | a vertical pale sheet over p0→p1, height 30 m, a slow frozen ripple |
| 6 | half rim | a portal's half rim: an arc of radius p2.x, sliding apart along p1−p0 and folding shut |
| 7 | tip trail | the blade tip's last 12 places, the ribbon tapering |
| 8 | sparks | procedural sparks scattered along p0→p1 in the fragment shader (no particle-stage change) |

- **Fed by:** the core writes kinds 0 to 6 and 8 into `sword.fx` and `nFx`. The show writes kind 7 from the figure's
  tip, which it computes on the CPU from the same pose floats.

### 8.3 The post seam (src/gpu/wgsl/post.js)

`struct P { scale : vec4f, grade : vec4f, seam : vec4f }` (3.11; the uniform is `U`, post.js:5-6). In the fragment
shader, in place of `let uv = min(v.uv * U.scale.xy, U.scale.zw);` (post.js:15):

```wgsl
// (v.uv is the screen's 0..1; the seam is a line n·uv = c on it)
let side = select(0.0, 1.0, dot(v.uv, U.seam.xy) > U.seam.z || dot(U.seam.xy, U.seam.xy) == 0.0);
let uv = min((v.uv + side * U.seam.w * vec2f(-U.seam.y, U.seam.x)) * U.scale.xy, U.scale.zw);   // the rift: the far side slides along the line
// ... the one read and the sharpen, as today ...
o = mix(o, vec3f(dot(o, vec3f(0.2126, 0.7152, 0.0722))), U.grade.w * side);                     // stopped time: grey
```

These are two flat lines and still one texture read.
- The show projects the core's seam line (`sword.post[2..5]`, at height `sword.post[7]`) to the screen each frame.
- seam = (0, 0, 0, 0) with grade.w > 0 greys the whole screen. The realm-II intent uses that.

### 8.4 Camera (src/game/camera.js, sword-core)

- `camera.fovScale` (default 1) multiplies `fov` where the projection is built.
- `camera.pull` (m, default 0) adds to the distance.
- The Sword's own shake decays on its own: `sword.cam[2]` × exp(−6 t). main.js sets
  `camera.shake = max(powers.shake, hurt, sword.cam[2])`. Today `powers.shake` is zeroed every update
  (powers.js:383).
- `sword.cam` = [fov scale, pull, shake, 0]. It holds the draw-time FOV ease (0.6 ×) and the FOV punch at a strike
  (0.85 ×, then back over 0.4 s). Realm II adds the pull-back during intent: +3 m.

### 8.5 The realm-II signature (one timeline for every realm-II strike)

| t (s) | what |
|---|---|
| −0.3 → 0 | intent: exposure × 0.55 (`sword.post[0]`) and grey 0.25 over the whole screen; the slow-time pulse (3.4); camera pull +3 m; the floating sword rises 0.5 m (Heaven Splitter: 0.4 s of stopped time) |
| 0 | the strike: the phantom blade along the cut (kind 1) with three afterimages; flash 0.8; FOV punch; shake 0.6; `sword('heavy')` with a bell and `thunder(dist, 1, 1)`; the records and events are made |
| 0 → 10 | the rims glow gold, fading to steel (facesU, `R_BORN`) |

Realm I strikes have no intent: steel slash light, flash 0.2, shake 0.25, FOV punch 0.92 ×. So the owner sees at
once which is the super version.

### 8.6 The clouds

The core lists stamps for realm-II cuts that reach the sky:
- `sword.stamps = Float32Array(MAX_STAMPS × 4)`: x, z, R, burn per second; `nStamps`
- each lives 2 s: every 120 m along a line, R 160 m, burn 1.5 /s
- a Leveller lists none

In `engine._cloudEdits` (engine.js:695-760), the show calls `this._editStampAt(x, z, R, burn, 0, 0)` for up to 4 of
them per frame, starting where the last frame stopped. The clouds paint at most 12 stamps (`EDIT_STAMPS`,
clouds.js:36) shared with the other powers, so the stamps are spread over frames.

This is the only way the Sword reaches the clouds, so clouds-new keeps it: "Interface for the clouds" in
notes/sword-show.md.

### 8.7 Sound (src/audio/sound.js, sword-core)

- **New voices** in `Sound.start` (sound.js:44-71): two ringing oscillators (a bell: partials at 1, 2.76 and 5.4 ×
  the base frequency) and a sub oscillator, each with its own gain.
- **One method,** `sword(what, power = 1)`, with these values for `what`:
  - `'draw'`, `'cut'`, `'heavy'`, `'thrust'`, `'sheath'`, `'parry'`
  - `'fly'`, `'ward'`, `'swarm'` (loops; `power` 0 stops)
  - `'rift'`, `'seal'`, `'stop'`, `'resume'`
- `tap(10)` calls `sword('cut', 0.6)` instead of falling into gravity's slam (sound.js:141).
- `'heavy'` also calls `thunder(0, power, 1)` (sound.js:121).
- No allocation per call: the voices are reused.

---------------------------------------------------------------------------------------------------------------------

## 9. The things (sword-things)

### 9.1 Folk: how a cut reaches them

**The one function** is `Folk._sever(ctx)`, added in src/game/folk.js and called in `update` right after
`this._sense(...)` (folk.js:239), inside update. There, folk-blame's door news is not wiped (folk.js:230;
salvage/folk-blame/NOTES.md:421). It reads `ctx.powers.sword` (events, nEvents, ward, clock).

For each `E_CUT` or `E_THING` event, and the ward:

1. **Creatures.** Test each one's capsule (feet y to y + height × size, radius width / 2 × size, `folkBody`) with
   `eventHits`.
   - A hit gets `eventPlane(ev, k, x, y + middle, z, c.seed, plane)`.
   - The creature is removed as a swallowed one is: `c.gone = true`, the village's count goes down (folk.js:667-670),
     and the loop removes it with `_remove` (folk.js:443).
   - Two **halves** go into the body pool:
     - `MAX_BODIES = 24`, that is 48 halves
     - each half is its frozen draw row (the 24 floats `fill` writes, gpu/folk.js:21-37) and, for people, the frozen
       pose row, plus the plane in **body space**: the world plane carried into the creature's own frame before its
       whole-body turn, with the sign flipped for the second half
   - The oldest bodies fade out over 1 s when the pool is full.
2. **Houses.** House boxes are tested the same way.
   - A hit hides the house (`h.cut = true`; `_fillVillages` skips it) and puts two halves into the house pool
     (`MAX_HOUSE_HALVES = 32`).
   - The halves slide 0.5 m apart along the normal over 1 s and sink 1 m over 8 s.
   - Then the house is shown again with `h.damage = 1` (rubble, wgsl/folk.js:1111-1130) and `h.cut = false`. Its
     village keeps that damage (folk.js:344).
3. **Shots** (`folk.shots`): a shot whose segment over this frame crosses a cut's plane within its extent, or lies
   inside the ward's radius (held or parried).
   - It becomes two pieces in the shot-halves pool (`MAX_SHOT_HALVES = 64`). Its flight ends: no hit is dealt.
   - The pieces fall, tumbling, and lie for 10 s.
4. **The ward** severs creatures with `state === 'hostile'` inside its radius (5, I-5).
5. **The door.** After the cut, once per event that touched anything or passed within 120 m of a creature:

   ```js
   this.happened?.({ kind: 'sword', fromPlayer: true, harm: hurt.length ? 1 : 0.4, hurt, x, z, r, x0, z0 });
   ```

   - LINE and VOID: x0, z0 = A; x, z = B; r = max(half, 1).
   - LEVEL and SHAFT: x, z = the centre; r = the radius; no x0, z0.
   - THING: the path, r = 2.
   - `hurt` is one array reused per call: the creatures cut and the houses cut, as members of `folk.creatures` and
     `folk.houses`, taken before removal.
   - The door's interface is folk-blame's (salvage/folk-blame/NOTES.md:157-184). The Sword never decides blame,
     never calls `_anger`, `_alarm` or `_hurt` for a cut, and never touches `village.angry`. If the door does not
     exist yet, nothing is called.

**Halves' life** (`_bodies(dt)`, called in update after `_sever`):
- They stay still for 0.25 s plus `V_DELAY`, longer if time is stopped there: they age by `powers.timeAt(x, z).scale`.
- Then the half on the plane's upper side slides along the plane's downhill direction at 2 m/s² and falls under
  gravity. The other half topples over 0.6 s.
- A half moves only through its row's own x, y, z, yaw, knocked-over (8) and tumble (9) floats. The pose shaders need
  nothing new but the plane.
- Halves rest on `sword.floorAt(x, z, map.solidAt(x, z), true)`, so they fall into cuts, carved or drawn.
- They lie until their body is recycled, or for 10 minutes. They fade over 1 s if a rewind of 0.5 or more reaches
  them.

**The folk's ground.** The ground lookup (folk.js:515-517, 559) becomes
`ctx.powers.sword.floorAt(x, z, map.solidAt(x, z) + c.fix, false)`. The folk walk into and fall into drawn slots at
once, and into carved cuts by the probe after its lag. `sword.pushOut` keeps them inside a trench's walls.

### 9.2 Drawing cut folk and houses (src/gpu/folk.js, src/gpu/wgsl/folk.js)

There are five **cut twin** pipelines, made with the others at load (gpu/folk.js:819-825):

| twin | instance layout |
|---|---|
| `pPeopleCut` | the people layout (locations 3..14, stride PERSON_FLOATS × 4) plus **location 15 = the plane** (one more vec4 at the end of a row) |
| `pBeastsCut`, `pSmallCut` | locations 3..8, plus location 9 = the plane |
| `pHousesCut` | locations 2..5, plus location 6 = the plane, in the house's own frame before its yaw |
| `pShotsCut` | locations 3..4, plus location 5 = the plane |

- **The shaders** are the same text, with the cut test added after the body-local position is posed and before the
  whole-body turn (wgsl/folk.js:324, ~808, ~1044):
  - the vertex shader passes the posed body-space position
  - the fragment shader discards where dot(plane.xyz, p) + plane.w > 0
  - back faces (`front_facing` false) are painted flat in the cut face's colour: cloth, coat or wood, pale and
    bloodless, lit by the plane's normal
  - cullMode 'none'
- People use locations 0 to 14 today (gpu/folk.js:814-820), so the plane is the 16th and last attribute.
- **Drawn** by `folk.drawCut(pass, c)` (called by sword-ground's main-pass hook, 3.6). It is one draw per twin with
  halves, and none when there are none.
- **Warm-up.** It is drawn once while `sword.warm > 0`, with one instance whose plane discards everything.
- **The buffers** are made at load (3.11) and written only when halves exist.

### 9.3 Mist, bolts, the black hole and portals

These are done by the core in sword.js, on the event's frame (5.11). They use `powers._fogs` and `_puff`, `_bolts`,
`hole`, `_ends` and `_plife`.

### 9.4 Fire and water

Fire and water are the cut pass's (3.5), not the things package's.

### 9.5 Trees (src/gpu/plants.js)

**Finding trees.** sword-things adds `plants.cutTrees(sword, map)`. engine.js calls it once per frame, before the main
pass, through sword-ground's hook line `this.plants.cutTrees?.(scene.world.sword, this.map)`.
- For each `E_CUT` or `E_THING` event, it finds the instances of tree kinds (`k.reach > 1000`) whose trunk capsule
  the event hits.
- It searches only the chunks the event's box crosses (`k.chunks`, plants.js:697-703).
- A hit tree gets:
  - an entry in `cutTrees`, at most `MAX_CUT_TREES = 512`: world x, z, the instance's own size and own number, its
    kind, the plane in tree space, the fall axis, and the time
  - its instance's size written to 0: `device.queue.writeBuffer(plants.inst, i × 16 + 8, zero)`, with `zero` made
    once

**Drawing.** The plants cut twin `pPlantsCut` is the PLANTS shader text with these additions:
- the plane at location 4
- the fall at location 5: axis angle, fall angle now, drop, piece (0 stump, 1 top)
- the discard on the plane's far side
- flat caps painted as wood with rings: rings from the distance to the trunk's axis, bark colour at the rim

It draws two instances per cut tree, grouped by kind (one draw per kind with cuts).
- The top falls about the cut's low edge from 0° to 85° over 1.6 s (eased like gravity), then lies there.
- When `MAX_CUT_TREES` is full, the oldest top fades away and its stump moves to the stump list (`MAX_STUMPS = 4096`,
  piece 0 only). Past that, the oldest stump goes.

**Window moves.** `plants.reload(pl)` (plants.js:653-664) rewrites every instance. sword-things then re-applies the
zeroes by matching each cut tree's position, shifted, to the new data within 0.5 m (`plants.reapplyCuts()`, called
at the end of `reload`).

**Coming back.** Reset clears all cut trees and stumps; the instances come back with the map's data on the next
reload, or are rewritten at once. A tree whose foot gets rewind ≥ 0.5 for 1 s, or a bloom brush (kind 9) for 2 s,
stands whole again: its entry goes and its size is written back.

**Beyond the drawn trees' reach,** the scar band's X.y = 0 clears the crowns' paint from afar.

---------------------------------------------------------------------------------------------------------------------

## 10. Cost, and how the governor sheds it

**Targets** (the phone's judge):
- nothing added while idle
- at most 0.3 ms of GPU while cuts are alive and in view
- at most 2 ms on the frame of a cut

| part | when it runs | what it costs |
|---|---|---|
| carve pass | frames with cut, release or re-bake events | 2 dispatches of nTiles 8 × 8 groups + 8 rect copies per rect + one wake; one 60 m cut ≈ 2 rects, a 1500 m line ≈ 12, the whole map ≈ 23 |
| faces | while pieces are in view | 2 instanced draws; pixels of slots only; frag_depth stops early depth for those pixels only; the land skips them |
| piece list (CPU) | when the eye moved or the records changed | about 0.1 ms for 100 records (to measure) |
| cut twins | while halves or tree pieces exist | 1 draw per twin with halves; 720-760 triangles a half |
| sword light | while instances live | 1 draw, at most 64 × 64 triangles |
| figure | always | +40 triangles in the existing draw, +4 floats |
| post seam | always | two flat lines and no new read (time it with `still-ab.js`) |
| half-plane time | always, in every stage's timeAt | one select and multiply per time brush, only where a time brush exists (`U.more.x`, wgsl/sim.js:260) |
| a time stop alive | 8 s | `mTime` keeps water and marks from resting (sim.js:794-799): count it in the rehearsal |

**The governor's knob** is `'sword'`, in src/core/knobs.js and owned by sword-ground:
- kind `'work'`, 3 levels, level 0, loss [0.6, 2], gain 0.3
- `apply: l => { engine.swordDetail = l; }`
  - level 1: piece length × 2; sword-light afterimages and sparks off; the tip trail every other frame
  - level 2: also every record beyond 1200 m drawn as a hairline only; the flying swords' trails off

It sheds only what is drawn. Cuts themselves, the carve and the things never change with it. no-compile.js walks it
like every knob.

**Measuring** (before the merge; numbers in each package's notes):
- time the faces with 0, 10 and 100 records in view
- time the carve pass for strokes of 60, 300 and 1500 m, and a whole-map line
- time the stages with and without the half-plane line
- each through the engine's timer in `tools/tests/sword-cost.js` (phys.cjs)

**The benchmark.**
- The Quick check stays as it is, so builds stay comparable.
- `&benchsword` appends one segment, "the Sword", at the end of the chosen script:
  - 10 realm-I cuts and 2 realm-II cuts are made
  - then a Costs block with parts `['sword']`
- `engine.parts.sword` (default true) switches off faces, sword light and cut twins together. It is **not** added to
  `COST_PARTS` (benchscript.js:207), so the Costs run's lines stay the same.

**Warm-up.** main.js sets `powers.sword.warm = 3` before the warm-up frames (main.js:222-237).
- While it is above 0:
  - the faces draw one piece far away that discards every pixel
  - sword light draws one transparent instance
  - the cut twins and the tree twin draw one discarded instance
  - the carve pass runs once over a rect of 8 × 8 cells, writing its cells unchanged
- It counts down once per frame.

Nothing is compiled or created after load. Bind groups are built at load for every schedule and cycle.

---------------------------------------------------------------------------------------------------------------------

## 11. Reset, rewind, bloom and window moves

- **Reset** (the menu, main.js:625):
  - `sim.reset` rewrites every field: carves, scars and levels are gone.
  - `powers.reset` → `sword.reset`: records, events, pending cuts, stamps, sword-light instances, the ward and
    paths are cleared, and an open rift or stop ends. The chosen realm and ability are kept: they are a choice in the
    interface.
  - `folk.reset` clears bodies, house halves and shot halves; cut houses come back whole.
  - `engine.cuts.reset()` clears the piece list and queued rects.
  - `plants.clearCuts()` restores every instance's size and empties `cutTrees` and stumps.
  - main.js calls the last two next to `powers.reset()` (sword-core's line, with optional chaining).
- **Rewind** (the Time power's rewind, or the Time Cut's rewind tap):
  - It fades E.y where it reaches, so the marker and carves go, faces close pixel by pixel, and carved floors rise.
  - The CPU heal (3.9) removes records at 0.97.
  - Cut trees stand whole again (9.5). Halves fade.
  - Houses already rubble stay rubble, as folk.js keeps damage.
- **Bloom** brings back fuel and grass on the scar and stands cut trees up whole (9.5). It does not lower E.y, so
  slots stay.
- **Window moves:** 3.8 (records shift, re-bake over incoming strips) and 9.5 (trees re-zeroed after reload).

---------------------------------------------------------------------------------------------------------------------

## 12. The tests that prove it

**Unit (node, no GPU)**

- **`tools/tests/sword.test.mjs`** (new, sword-core):
  - The record layout and flags, `swordSlider` labels at the ends and the middle of each slider, and "whole map"
    from 0.95.
  - `eventHits` and `eventPlane` on known cases: a vertical line through a capsule, a level plane at 1.1 m, a sector
    edge, an infinite line, rule 2 inside a wide kerf.
  - `floorAt` inside and outside each kind, with heal and with the loose release. `pushOut`.
  - A press-turn-release with a mock camera makes one record A→B exactly, to 1 cm. A tap makes 12 m along the view.
    Bringing the aim back to A cancels. `cancelled` never cuts. The realm switch is refused mid-cast.
  - Pending cuts land together when the stop ends. The stop brush's dx, dz is the normal away from the player.
  - Merge and fold at 512 records. `shift` moves records. `reset` empties.
  - No allocation per frame: run 600 frames of a held Flying Sword with `--expose-gc` and check the heap.
- **`tools/tests/powers.test.mjs`** (sword-core changes these lines only):
  - 3: the import
  - 100: the size line keeps `[1..9]`; the Sword uses its own slider
  - 118: NAMES now has 11
  - 416: `p < 11` where it walks powers
  - 418: the known kinds list stays (no new kind)
  - one new line: a tapped Sword never blinks (`powers.blink === null`)
  - one new line: the CPU half-plane time
- **`tools/tests/flight.test.mjs:230-241`**: the Sword button joins the buttons checked 2 px apart on the eight page
  sizes.
- **`tools/touch-test.cjs`**: a new run that taps the Sword button, checks the five ability icons and the realm
  switch, draws a stroke with the pad thumb (the view turns, `hasDir` stays false), lets go (one record), and leaves
  (the last power comes back).
- **`tools/tests/governor.test.mjs`**, **`lod.test.mjs`**, **`makerect.test.mjs`**, `node --expose-gc
  tools/tests/bench-costs.test.mjs` and `node tools/tests/move-harness.mjs --check` still pass.

**Pictures** (`tools/phys.cjs`, 1204 × 540, prairie, desert and snow; kept small under `notes/sword-<package>/`)

- **`tools/tests/sword-cuts.js`** (sword-ground):
  - A realm-I One Line in grass: close, at 50 m and at 300 m. The hairline from afar.
  - A Heaven Splitter at 600 m and the whole map: the cleft from its rim, from 300 m up, and after a window move.
  - A Crescent through a hillock, and a Leveller over a hill.
  - A Bore and a Sky Piercer.
  - A slot under standing water: parted, then closed.
  - A slot in dry sand: at 0 s, 2 s and 6 s.
  - The player standing in a carved cleft, seen from the rim: the figure must show.
  - Rewind closing a cut.
- **`tools/tests/sword-things.js`** (sword-things):
  - A person, a wolf and a house cut by One Line: at the cut, at 0.5 s and at 3 s, with the faces flat and pale.
  - A spearman's spear cut by the Ward.
  - Trees cut by a Crescent: stumps with rings, tops falling.
  - Folk walking into a cleft and falling in.
  - Iaido: still at 0.4 s, falling at 1 s.
- **`tools/tests/sword-show.js`** (sword-show):
  - Realm I and realm II idle (the sword in the hand, then floating).
  - Each swing kind at its middle.
  - The realm-II signature at −0.2 s, 0 and 0.3 s.
  - The rift at 1 s with its seam.
  - The time cut at 2 s with the grey half.
  - A portal cut in two.
  - Ten-Thousand Swords.
- **`tools/tests/sword-cost.js`** (sword-ground): the timings of section 10.

**No compiles.** `node tools/phys.cjs tools/tests/no-compile.js --url "?place=prairie&nogov" --out shots/nc.png --w
1204 --h 540`, on each branch and on the merged tree. It must list no call. The new knob 'sword' is walked like the
others. Add a step that makes a cut of each kind before the walk, so the faces, cut twins and sword light draw during
the walk.

**Rehearsals.** `node tools/bench-dry.cjs costs`, and `node tools/bench-dry.cjs check` three times: the default,
`"&benchplace=snow"` and `"&benchplace=desert"`. Each must end `errors: none`. Once more with `&benchsword` for the
Sword's own segment.

**A/B.**
- `tools/tests/still-ab.js`: with no cut, the picture must be bit-identical to the development branch, except the
  figure's new parts while the Sword is chosen.
- `tools/tests/rest-ab.js`: with no cut, the fields must be bit for bit as before (the half-plane line must not change
  a round brush).

---------------------------------------------------------------------------------------------------------------------

## 13. Packages

There are four packages, built at the same time from one commit by separate sessions, or in order by one session. At
most four sessions run in total, and three are at work. The briefs are in tools/workflows/r5-prompts/sword-*.txt.

| merge | package | branch | owns |
|---|---|---|---|
| 1 | sword-core | ccr-b27f577a-uc4k9k-sword-core | src/game/sword.js (all of it); the Sword hook lines in src/game/powers.js (4); the CPU half-plane line (powers.js:179); src/ui/touch.js changes; site/index.html Sword CSS; src/main.js Sword wiring; src/game/camera.js (fovScale, pull); src/audio/sound.js (voices, `sword()`, tap(10)); src/core/bench.js and src/game/benchscript.js (Sword casts, `&benchsword`); tools/tests/sword.test.mjs; the Sword lines of powers.test.mjs, flight.test.mjs, touch-test.cjs |
| 2 | sword-ground | ccr-b27f577a-uc4k9k-sword-ground | src/gpu/cuts.js, src/gpu/wgsl/cuts.js (carve pass, faces); engine.js: cuts construction and load, the cut call after `sim.step`, the main-pass order block (515-548) with every Sword hook line in it, `cuts.shift` in `engine.shift`, the `_times` exclusion (431); the GPU half-plane line (wgsl/sim.js:264); one line in `Sim.shift` (`lastKept`); the knob 'sword' in knobs.js; tools/tests/sword-cuts.js, sword-cost.js |
| 3 | sword-show | ccr-b27f577a-uc4k9k-sword-show | src/gpu/figure.js; src/gpu/swordfx.js, src/gpu/wgsl/swordfx.js; src/gpu/wgsl/post.js; engine.js: figUBO (286, 457-459), postUBO (327, 451-455), swordfx construction and load, the Sword stamps in `_cloudEdits`; tools/tests/sword-show.js |
| 4 | sword-things | ccr-b27f577a-uc4k9k-sword-things | src/game/folk.js: `_sever`, `_bodies`, the floor hook, shots cut, cut-house flag, reset of its pools (not the blame logic); src/gpu/folk.js and src/gpu/wgsl/folk.js cut twins and `drawCut`; src/gpu/plants.js cut trees, cut twin, `reapplyCuts`, `clearCuts`, `drawCut`; tools/tests/sword-things.js. Merges after folk-blame. |

**Merge order:** core → ground → show → things, after the round-5 packages that edit the same files (storm,
wide-water-ice, wide-mist-time, bloom, folk-blame).

---------------------------------------------------------------------------------------------------------------------

## 14. Risks for the phone, and what to watch

1. **The half-plane line is in every stage's `timeAt`.** It is flat, but it changes the shape of every hot shader by
   one select. Time the stages before and after. If any stage rises by more than 3 %, move the test so it runs once
   per brush per stage, not per cell.
2. **`frag_depth` in the faces** turns off early depth for slot pixels. Wide realm-II clefts close to the eye cover
   much of the screen. The cost is bounded by those pixels and saved again by the land they hide; measure with 10
   and 100 records.
3. **The carve frame:** 23 rects × 8 copies for a whole-map line. Target 2 ms. If over, spread the rects of one event
   over two frames. The queue already allows it.
4. **mTime during a time stop** keeps water and marks awake for 8 s.
5. **Pulse slots.** The intent pulse and a ring per strike can take the slot with the least time left from a storm's
   slot (powers.js:155).
6. **wide-mist-time** must skip half-plane brushes in its wide-time sky tint (F.mist[6]). This is in
   sword-common.txt's interface list for the coordinator to pass on.
7. **The cut twins of the folk shaders** are copies of long shaders, so they compile at load (load time, not play).
   Check no-compile.

---------------------------------------------------------------------------------------------------------------------

## 15. Decisions taken against a judge's proposed answer

- **Compositing.**
  - The owner's judge asked for a stencil test. This design needs none: the faces are drawn before the land and
    write their depth, and a lid pass writes the opening's depth. It handles the player, folk, halves and trees in
    cuts without redrawing anything and without changing the depth format, which is written literally in many
    pipelines.
  - The phone's judge asked for faces after the land with no depth write and the folk redrawn after them. That
    paints over the player and keeps physical things out of drawn slots.
  - Both judges' requirements are met: everything in a cut shows, there is no stencil, the picture's depth is never
    sampled, and nothing is redrawn.
- **The loose wall hold.** The owner's judge asked for a hold through X.w. That cannot work: X.w is recomputed every
  run (wgsl/sim.js:1302, 1318). Instead, the loose cells are carved only when the hold ends, and the faces fade then.
  The rule is the owner's judge's: 3 s and 20 s, the same for drawn and carved cuts.
- **The space cut's world shear** is dropped (6.1). Both judges doubted it, and the phone's judge dropped it.
- **"Rewinds 3 s"** becomes "drawn back toward how it was built for 3 s". The game keeps no history.
- **Water parting** is done by the carve pass's one-shot push into the water's flux F, not by B's two kind-3 pulses. It takes no
  pulse slots and adds no hot-shader line.

---------------------------------------------------------------------------------------------------------------------

## 16. Where each idea came from

| idea | source |
|---|---|
| the Sword, its two realms, five abilities each, super versions, space and time, the interface change, cutting folk | the owner (section 1) |
| CPU records and a per-frame event list, never brushes; records in window metres, shifted and reset with powers | design A; the phone's judge (data); the owner's judge (data) |
| the one-shot carve pass over tiles, other copy then copy back then wake | design A; the ground map (sim.js:486-521); the phone's judge |
| carve only cells ≥ 4.25 m inside, from a kerf of 13 m | design A (4.25 m); the phone's judge (12.75 m) |
| the level bake, exact to the plane | design B; both judges |
| ray-cast faces: walls, mitred ends, floor, strata, the far rim's shadow, strips ≥ 1.5 px | design A; the ground map; both judges |
| faces before the land with a frag_depth wall pass and a lid depth pass | this synthesis (answering both judges' compositing must-fix) |
| faces fade where water stands, where loose rims pour in, by E.y under rewind | the phone's judge; design A (E.y fade) |
| `floorAt` for the player, the folk and halves; `pushOut` | design A; the owner's judge (folk too) |
| the refined aim at folk, houses, trees and carved ground | the owner's judge (must fix 1); the phone's judge (must fix 6) |
| the gesture: press A, the pad thumb turns the view, release; tap along the view; drag gain by speed; FOV 0.6 ×; cancel back to A or on the button; `cancelled` | the input map; designs A, B, C; the owner's judge (must fix 5) |
| One Line, Crescent (with B's arc drag), Flying Sword with the Piercing Bore, Iaido Dash | design A; design B (arc drag); the owner's judge |
| Sword Ward cutting shots and charging creatures | design B; the owner's judge (must fixes 5, 7) |
| Heaven Splitter to the whole map, 60 m, with a 0.4 s stopped-time hold | design A; design C (the hold); the owner's judge (must fix 4) |
| Mountain Leveller, its gold ring and dust burst | design A; design B (bake); the owner's judge |
| Ten-Thousand Swords with the Sky Piercer, 150 m | design B; design A (shaft); the owner's judge |
| the Void Rift: black core, post shear, ends as the portal pair, ring at the seal | design C; the show map; both judges |
| the half-plane time stop, pending hairlines landing together, a tap resumes, grey half | all three designs; design C (pending, tap, grey); the things map; the phone's judge |
| the rewind tap healing cuts beyond the aim | design B, corrected (no history) by the phone's judge |
| the realm-II signature: intent, phantom blade, afterimages, bell and thunder, gold rims, the floating sword | design B; the owner's judge |
| the Sword button at 212°, abilities on the arc, the page button as realm switch, hidden dots, slider label, toast | the input map; all three designs; the owner's judge |
| realm-II icons in gold with a halo; hints for the first three uses | the owner's judge (must fix 10) |
| figure parts 6-7 and a vec4 in Fig; poses per ability; the tip trail | the show map; design A; the owner's judge (must fix 11) |
| the sword-light pipeline, one draw after the streaks | the show map; designs A, C |
| the post seam, +4 floats, two flat lines | the show map; design C |
| cloud burn stamps through `_cloudEdits`, spread over frames | the things map; the show map |
| `folk._sever` inside update after `_sense`; halves as swallowed creatures; cut twins with the plane as the last attribute; the door call | the things map; design C (the door words); design B (the 16th attribute); the phone's judge (timing) |
| houses split then rubble; shots cut | the things map; the owner's judge (must fix 7) |
| trees: size-0 instance, a cut twin with stump and rings, re-zeroed after reload, restored on Reset, rewind and bloom | designs A, C; the phone's judge (must fix 5) |
| portals cut in two half rims that fold shut | the owner's judge (must fix 6) |
| mist split, bolts snuffed, the hole collapsed early | the things map |
| water parted by an outward push | design B (the idea); this synthesis (as a one-shot push into the flux F in the carve pass) |
| a fold into the fields when the list is full | the owner's judge (must fix 9) |
| costs: targets, timings at 0, 10 and 100 records and 60, 300 and 1500 m, warm every pipeline | the phone's judge (must fix 8) |
| half-float tolerances | the phone's judge (must fix 9) |
| `else if (i === SPACE)` at powers.js:548 | design A; the input map |
| the four packages and their order | designs A, B, C; both judges |

---------------------------------------------------------------------------------------------------------------------

## 17. Every "must fix", answered

**The owner's judge**

| # | must fix | answer |
|---|---|---|
| 1 | the cut misses what the crosshair is on | `sword.aimAt` tests folk capsules, house boxes, trunks and carved ground (3.7) |
| 2 | the player, folk and halves must show inside a cut | faces before the land, frag_depth walls, a lid depth pass; the land fails in the opening (3.6, 15) |
| 3 | folk fall in too | the folk's ground and the halves use `sword.floorAt`; `pushOut` (3.7, 9.1) |
| 4 | the strongest move reaches the whole map | Heaven Splitter: 4 m → 1500 m → the whole map, infinite line, re-baked after moves (5, 3.8) |
| 5 | holding the cut steady | drag gain 0.3 to 1 by speed; FOV 0.6 ×; preview of length, depth and height; cancel back to A or on the button; `cancelled` (4) |
| 6 | portals only close | two half rims slide apart and fold shut; one end cut kills that end (5.11) |
| 7 | shots in flight | cut by any stroke, the ward and the parry (9.1) |
| 8 | one rule for loose faces | 3 s and 20 s, then pour in; wet sand, glass, rock and ice hold; drawn and carved alike (3.5, 3.6) |
| 9 | nothing heals before Reset unless rewound | paths merged, then the oldest folded into the fields (3.10) |
| 10 | learnable on the phone | ten icons; realm-II icons in gold with a halo; the same gestures; hints for the first three uses (7) |
| 11 | the swing must read on the stand-in figure | a pose per ability, the trunk twist, the tip trail (8.1, 8.2) |

**The phone's judge**

| # | must fix | answer |
|---|---|---|
| 1 | compositing | 3.6, 15 |
| 2 | carve threshold | carve from 13 m, cells ≥ 4.25 m inside; narrower cuts are drawn only (3.5) |
| 3 | brush kinds and slots | no new kind; at most 2 pulses per stroke; cuts never as brushes (3.4) |
| 4 | window moves | re-bake over incoming strips except kept ones; faces fade where the carve is lost (3.8) |
| 5 | trees on reset and reload | re-zeroed after reload; restored on Reset, rewind and bloom (9.5) |
| 6 | aim | min(solidAt, floorAt) and object hits (3.7) |
| 7 | time-cut tint and cost | excluded from `_times` and from wide-mist-time's tint; post-seam grey; mTime counted (3.4, 10) |
| 8 | costs | targets, timings, warm-up, knob (10) |
| 9 | half-float E | tolerances in tests (3.5, 12) |
| 10 | merges | hook lines only in shared files; merge after the round-5 packages (13) |
| 11 | folk door timing | `_sever` is inside `folk.update` (9.1) |
