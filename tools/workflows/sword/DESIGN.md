# The Sword (the Dao of the Sword): the design to build

Written 2026-12-04 by the synthesis step of the Sword design workflow. It draws on three designs (A "precision
first", B "the cultivator", C "the engine"), the owner's judge and the phone's judge. This is the one design. Every
open question is decided here. Section 16 says where each idea came from. Section 17 answers each "must fix".

Revised the same day after two sceptics attacked it: one read it against the owner's words (findings o1-o15), one
read it as the builders will (findings b1-b22). Section 18 answers every finding: what changed and where, or why
nothing changed. The biggest changes: the faces are real geometry with no `frag_depth` (3.6); the Sword's every-frame
work runs whether or not the Sword is chosen (`tick`, 4); Heaven Splitter cuts exactly from A to B and never under
the player's feet (5); the level cuts draw an exact cap and walls (3.6); realm II has its own poses and its own
icons for abilities 4 and 5 (7, 8).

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
  II reaches the whole map: it splits mountains down to the lowest ground its line crosses, sinks shafts 150 m deep,
  planes mountains flat over up to 1500 m or the whole map, tears space and stops time.
- **Precise.** The player puts both ends of a cut exactly where the crosshair is, and the cut runs exactly between
  them. The crosshair now hits people, trunks, roofs and carved ground, not only the ground as it was built. The view
  turns under the drawing thumb in every direction, edges of the screen included (4).
- **Perfect.** A cut shows flat walls, sharp rims and exact faces on every thing it cuts: slots, shafts and the flat
  face of a level cut alike, seen from outside or from inside. Nothing crumbles at the moment of the cut. Afterwards
  the world still answers by its own physics: dry sand and snow pour in after a hold and leave a trough, water flows
  into carved chasms, and cut things fall.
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
    in gold with a halo, the same swing made bigger, and the same light made gold and bigger. They are far bigger in
    what they cut, and carry one shared realm-II signature in their animation and effects.
  - Realm II's abilities 4 and 5 are new, unlike the others and unlike each other: cutting space and cutting time.
    They have their own icons (no halo), their own swings and their own light.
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
   - A scar line on every cut: a firebreak, grass laid down (and taken inside the slot), crowns cleared under wide
     cuts, and an outward push on water. After the hold, dry sand and snow along a narrow cut sink into a trough.
   - For cuts at least 13 m wide, the real carve: the ground lowered to the floor, sand, snow and ice removed. Water
     pours in, and the player and the folk fall in.
   - For level cuts, the exact plane: the ground and its layers trimmed to the plane.

   The pass follows the window-move pattern: it reads the current copies, writes the other copies, copies those back
   and wakes the simulation (sim.js:486-521). Hot shaders gain nothing.
2. **The faces.** An instanced draw in the main pass draws every record's flat walls, floor, end caps and level caps
   as real geometry, shaped in the vertex shader from the fields. A second, depth-only draw closes the cut's opening
   (and, inside a carved cleft, the field's own soft trench) so the land is not drawn there. Everything drawn before
   (the player, the folk, the halves, the trees) shows inside a cut. Nothing writes `frag_depth`.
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
- `gen` goes up by one whenever any float of any record changes, including a removal, except R_HEAL: R_HEAL is the
  CPU's alone (floorAt reads it from the record; no GPU code reads it), so a heal step does not move `gen` and the
  copy on the GPU may keep an old R_HEAL (review-1 integration-02). The GPU uploads the records when `gen` differs
  from what it last saw.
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
| 11 | `R_A0` | the floor's cap (window y): the floor is min(lower rim − depth, R_A0); 1e4 when none (all but Heaven Splitter and the Time Cut's severing strokes, 5) | start bearing (radians, `atan2(z, x)` about the centre) | the floor's cap, as LINE | 1e4 |
| 12 | `R_A1` | 0 | sweep (radians, signed; 2π is a full circle) | 0 | 0 |
| 13 | `R_GOLD` | 0 steel, 1 gold (realm II) | same | same | same |
| 14 | `R_HEAL` | 0..1, how far rewind has closed it (CPU, 3.9) | same | same | same |
| 15 | `R_ID` | a running number, unique until Reset | same | same | same |

Flags in `R_FLAGS` are whole numbers stored as a float; read them with `f | 0`:

| bit | name | meaning |
|---|---|---|
| 1 | `F_CARVED` | the field carve has been written for its firm cells (half ≥ 6.5 m, or a level cut, or a carved shaft) |
| 2 | `F_RELEASED` | the hold is over: its loose cells have been carved (a carved record) or lowered into a trough (a drawn-only LINE or SHAFT), and its loose faces fade. The core emits `E_RELEASE` at `born + hold` for every LINE and SHAFT |
| 4 | `F_REALM2` | made in realm II |
| 8 | `F_INFINITE` | a whole-map line: it runs on through A and B to the window's edges and beyond |
| 16 | `F_PENDING` | made into stopped time (section 6.2): drawn as a pale hairline only; no carve, nothing cut yet |
| 32 | `F_JOIN_A` | joined at end A to the previous record of one path: no end cap is drawn there (a mitre) |
| 64 | `F_JOIN_B` | joined at end B to the next record of one path |
| 128 | `F_SEAM` | a sealed rift's seam (6.1): drawn as a gold hairline slot |
| 256 | `F_RAY` | a whole-map line that starts at A: it runs from A through B and on to the window's edge, never back past A (5, II-1) |
| 512 | `F_FOLDED` | no longer drawn: the list was full, and it lives in the fields only (3.10) |

Whether a rim is loose is never a flag: the CPU never sees the fields, so it is decided per cell on the GPU (3.5,
3.6).

**Mitres.** `sword.mitre = new Float32Array(MAX_RECORDS × 2)` holds, for each record, the mitre at end A and at end
B: the tangent of half the turn from this record to the record joined there (signed, positive turning left as seen
from above), 0 where not joined. The core sets both records' mitres when it joins a new record to a path, keeps them
with their records when records move (removal, merge), and counts any change in `gen`. The faces use them so the
walls of a path meet on the bisector (3.6).

The kinds:
- **LINE.** A vertical slot between two parallel vertical walls, `2 × half` apart, from A to B. Its floor is at the
  lower of the two rims less `depth`, and never above `R_A0`.
- **LEVEL.** A horizontal plane at `y` over a disc sector about (x0, z0). It is drawn as a flat cap where the ground
  was cut, and walls at the sector's edge where ground stands above the plane (3.6).
- **SHAFT.** A vertical round hole of radius `half`, `depth` deep.
- **VOID.** A space rift, drawn as a bottomless black slit (section 6.1). When it seals it becomes a LINE.

No new simulation brush kind is used. Kinds 8, 10 to 14 and 17 up stay free; kind 7 belongs to wide-water-ice.

### 3.2 Events

`sword.events = new Float32Array(MAX_EVENTS * EV)`, with `MAX_EVENTS = 16` and `EV = 24`. `sword.nEvents` is how
many there are this frame. The list is emptied by `sword.tick` (4), which runs at the start of every
`Powers.update` whether or not the Sword is chosen, next to `thunder.length = 0` (powers.js:383-384). So every event
is read in exactly one frame, even after the player has left the Sword. An event left over, beyond 16 in a frame,
waits in a CPU queue and `tick` moves it in on the next frame.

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
  F_JOIN_B = 64, F_SEAM = 128, F_RAY = 256, F_FOLDED = 512;
export const E_CUT = 1, E_RELEASE = 2, E_SEAL = 3, E_THING = 4;
export const R_X0 = 0, R_Z0 = 1, R_X1 = 2, R_Z1 = 3, R_HALF = 4, R_DEPTH = 5, R_Y = 6, R_KIND = 7, R_FLAGS = 8,
  R_BORN = 9, R_HOLD = 10, R_A0 = 11, R_A1 = 12, R_GOLD = 13, R_HEAL = 14, R_ID = 15;
export const V_TYPE = 0, V_REC = 1, V_KIND = 2, V_REALM = 3, V_X0 = 4, V_Z0 = 5, V_X1 = 6, V_Z1 = 7, V_HALF = 8,
  V_DEPTH = 9, V_Y = 10, V_REACH = 11, V_PX = 12, V_PY = 13, V_PZ = 14, V_DELAY = 15, V_NX = 16, V_NY = 17,
  V_NZ = 18, V_A0 = 19, V_A1 = 20, V_OX = 21, V_OZ = 22, V_FLAGS = 23;
export const FX_SLASH = 0, FX_PHANTOM = 1, FX_RING = 2, FX_FLYING = 3, FX_RIFT = 4, FX_TIME = 5, FX_HALFRIM = 6,
  FX_TRAIL = 7, FX_SPARKS = 8, FX_ARC = 9;                                    // sword light (8.2)
export const SWING_NONE = 0, SWING_CHOP = 1, SWING_SWEEP = 2, SWING_THRUST = 3, SWING_DASH = 4, SWING_SHEATHE = 5,
  SWING_GUARD = 6, SWING_GUIDE = 7, SWING_FLOAT = 8, SWING_TEAR = 9, SWING_STILL = 10;   // the figure (8.1)
export const ABILITY_NAMES = [
  ['One Line', 'Crescent', 'Flying Sword', 'Iaido Dash', 'Sword Ward'],
  ['Heaven Splitter', 'Mountain Leveller', 'Ten-Thousand Swords', 'Space Cut', 'Time Cut']];
// The sliders (SLIDERS, SWORD_WHOLE = 0.95) are in the head: sword-common.txt has the exact text.
// The size slider's meaning for an ability: value in metres (Infinity for the whole map), its label for the slider
// ('length 600 m', 'whole map') and its short form for the toast ('600 m', 'whole map'). One object, reused.
export function swordSlider(realm, ability, area) -> { value, label, short }
// The slider's place that gives a value (the inverse; for the defaults)
export function swordAreaFor(realm, ability, value) -> area
// How a line's ends are read from its flags: 0 the segment A-B, 1 the whole line (F_INFINITE), 2 the ray from A (F_RAY)
export const endsOf = f => ((f | 0) & F_INFINITE) ? 1 : ((f | 0) & F_RAY) ? 2 : 0;
// Does event k cut a thing standing from y0 to y1 at (x, z) with radius r (window m)? No allocation.
export function eventHits(ev, k, x, y0, y1, z, r) -> boolean
// The plane event k cuts a thing at (x, y, z) by, into out[0..3] = nx, ny, nz, d (world: n·p + d = 0, unit n).
// Returns out. seed: a number of the thing's own (0..1), which turns the plane inside wide kerfs (rule below).
export function eventPlane(ev, k, x, y, z, seed, out) -> out
```

Plane rules for `eventPlane`. The first rule that applies is used.

1. The event has an explicit normal (n ≠ 0, as Iaido and a SHAFT have): that plane through (px, py, pz).
2. LINE or VOID, and the thing's centre (x, z) lies inside a kerf at least 2.4 m wide: a vertical plane through the
   thing's middle. Its normal is the cut's across-direction turned by `(seed - 0.5) × 120°`. This is "a sword's way"
   in Ten-Thousand Swords and a cleft's edge. (The head's code tests the centre; the code is the rule.)
3. LINE or VOID otherwise: the vertical plane through the centreline, normal `(-dz, 0, dx) / |d|`.
4. LEVEL: horizontal, `y = V_Y`, normal (0, 1, 0). For a thing whose foot is at or above `V_Y` the plane lies under
   it: the whole thing is the upper part. sword-things drops such a thing whole onto the shelf (9.1).

The distance to a segment is to A-B clamped to its ends; with `F_INFINITE` to the whole line through A and B; with
`F_RAY` to the ray from A through B (clamped at A only).

`eventHits` is true when these hold:
- **LINE and VOID.** The horizontal distance from (x, z) to the segment is at most `half + r`. And `y0 < V_Y`.
- **LEVEL.** (x, z) is within `radius + r` of the centre, its bearing is within the sweep (padded by `r / dist`),
  and `y1 > V_Y`: the plane crosses the thing, or the thing stands wholly above it, on ground the cut takes away.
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
- CPU, `Powers.timeAt` (powers.js:179), through one exported helper next to `areaOf` (powers.js:87). Both lines
  belong to sword-core.

  ```js
  // A time brush whose direction is set acts only on the side it points to (the Time Cut, sword.js): 1 there, 0 behind.
  export const timeSide = (b, o, x, z) => (b[o + 4] !== 0 || b[o + 5] !== 0) && (x - b[o]) * b[o + 4] + (z - b[o + 1]) * b[o + 5] < 0 ? 0 : 1;
  // in timeAt:
  const f = areaOf(hyp(x - b[o], z - b[o + 1]), b[o + 2]) * timeSide(b, o, x, z);
  ```

It is one flat multiply with no new loop and no branchy helper. Still, SIM_COMMON is in every stage, so time the
stages before and after (section 12).

The folk read `powers.timeAt` (folk.js:493, 503), so they stop on the frozen side with no further change.

**Everything else that reads the time brushes** must follow the side too, or a stop beyond a line would stop the
whole world:
- The picture's time bubbles skip half-plane brushes (engine.js:431: add `&& b[k + 4] === 0 && b[k + 5] === 0`,
  sword-ground). The Sword greys its own side through the post seam (8.3).
- **wide-mist-time's world clock.** Its `Powers._clock(player.x, player.z)` (salvage/wide-mist-time patch, lines
  106-122, called at 415) reads every kind-16 brush as a disc and writes `clock.pace` and `clock.look`, which drive
  the weather's turning (patch 742-743), the picture's shown time for sway, ripples and flicker (447) and the clouds'
  drift (518-530). Its `f` gets the same factor: `* timeSide(b, o, x, z)`. Then the eye on the running side keeps
  `pace` 1 and `look` 0 under a whole-map Time Cut, and the sky's tint follows the same side. sword-core adds this
  factor in `_clock` when it merges after wide-mist-time (one hook line in powers.js); the coordinator tells
  wide-mist-time the same, in case it lands later.
- The clouds' marks: `_cloudEdits`' kind-16 branch (engine.js:726) skips half-plane brushes (sword-show, 8.6).
- The Sword's own reads (the heal, 3.9) use `timeInto` in sword.js, which applies `timeSide` too.

### 3.5 The carve pass (GPU): when, where, what

**When.** The pass runs once per frame, right after `sim.step` is encoded (engine.js:470), into the same encoder. It
runs only when at least one of these holds:
- the frame carries an `E_CUT` or `E_RELEASE` event for a record that writes the fields (every LINE, SHAFT and VOID
  writes its scar; LEVEL its bake)
- work is waiting in the queue: rects of an earlier event, a fold, re-bakes after a window move (3.8)
- the warm-up (10)

On other frames it costs nothing.

**Where: rects.** Each rule's record becomes **rects** of cells, each snapped outward to whole 8 × 8-cell tiles:
- A segment is split into pieces at most 192 m long (64 cells). Each piece becomes the axis-aligned box of the piece
  widened by max(half, 1.6 m) + 6 m. An `F_INFINITE` or `F_RAY` line is first clipped to the window.
- A level sector's box (widened by 2.2 m + 3 m, see the level rule, and clipped to the window) or a shaft's box
  becomes rows at most 64 cells deep and 512 cells wide.
- Rects wait in a queue **in window metres** (they move with the window, 3.8). They become cells only when a frame
  takes them.
- Each frame takes rects from the queue, in order, until it holds 64 rules or 4096 tiles. A rect is never split
  between frames.
- A whole-map line across the 3072 m window is about 23 rects: one frame. A whole-window Leveller is 16384 tiles:
  four frames.

**The frame's tiles are unique.** The CPU marks the tiles of all the frame's rects in a bitset over the window's
128 × 128 tiles, made once, with a 64-bit mask per tile of the rules (0..63) whose rects touch it. Only the touched
entries are cleared after use. The tile buffer, `tiles: array<vec4u, 4096>` (64 KB, storage, read), then holds each
touched tile **once**: (i0, j0, mask bits 0-31, mask bits 32-63). The pass makes **one dispatch per pipeline** of
`nTiles` workgroups of 8 × 8, the FOLK_FUEL pattern (wgsl/sim.js:2643-2650).

Each invocation reads its cell's current values once, applies every rule in its tile's mask in rule order (lowest
first), and writes each output once. So every texel is written exactly once a frame: two cuts that cross in one frame
give the same fields as the same two cuts in two frames. The rules are made to compose in any order: depths by max,
flags by OR, things set to 0, trims down to a bound. The loop over the mask is in this cold one-shot pass only, never
in a hot stage.

**Rules buffer.** `rules: array<vec4f, 4 * 64>` is a uniform buffer of 64 rules × 4 vec4 (4 KB). One rule per event
this frame, per re-bake and per fold:
- vec4 0: x0, z0, x1, z1
- vec4 1: half, depth, y, kind
- vec4 2: a0, a1, flags, mode (0 a fresh cut, 1 the release, 2 a re-bake, 3 a fold)
- vec4 3: water push (m/s; 0 unless mode 0), the trough's depth (m; mode 1 of a drawn-only record, below), 0, 0

For a LINE or SHAFT, a0 is the floor's cap (`R_A0`, window y).

**Pipelines.** There are two compute pipelines in `src/gpu/wgsl/cuts.js`, compiled at load. Both read the
**current** copies of the same ten textures with textureLoad: H, G, E, L, V, S, X, D, F and tGround (the still built
ground, sim.js:181). That is 10 sampled textures of the 16 allowed (util.js:40), plus `tiles` and `rules`. Each
writes the **other** copies of its own four fields as storage textures:

| pipeline | writes (storage, other copies) | storage count |
|---|---|---|
| `CUT_GROUND` | E (rgba16float), G (r32float), H (r32float), L (rgba16float) | 4 (the limit, util.js:40) |
| `CUT_STATE` | S (rgba16float), X (rgba16float), V (rgba16float), F (rgba16float) | 4 |

Every invocation writes every output for its cell: the changed value, or the current value unchanged. After both
dispatches, each rect is copied from the other copy to the current copy for the 8 fields, with
`copyTextureToTexture`. A rect is whole tiles, all written this frame, so nothing stale is copied; where rects overlap
the same final values are copied twice. Then `sim.wake()` is called (sim.js:409). This is what a window move does
(sim.js:486-521). The warm-up's carve does not wake the simulation (10).

Bind groups for every (schedule, cycle) pair of current and other copies are built at load, as plants does
(plants.js:640-641). Nothing is created during play.

**Distances per cell.** u runs along the record from A (0 to its length L), v across it.
- `d` is the distance from the cell's centre to the segment, clamped to its ends (`F_INFINITE`: to the whole line;
  `F_RAY`: clamped at A only), or to the centre for a SHAFT.
- **The core** is a box, not a capsule: |v| ≤ half − 4.25 m, and at each end that has an end cap (neither joined,
  `F_JOIN_*`, nor open, `F_INFINITE` or `F_RAY` beyond B) u at least 4.25 m in from that end. At a joined end the core
  is round (d ≤ half − 4.25 m), so the records of a path overlap at their joints. A SHAFT's core is round:
  d ≤ radius − 4.25 m.
- `rim` is the lower of H read at ±(half + 1.5 m) square to the record from the nearest point, or the lowest of 4
  points at radius + 1.5 m for a SHAFT.
- `floor` = min(rim − depth, a0).

**Loose** means L.x + L.y > 0.3 m and S.x < 0.25 (dry) and X.z < 0.5 (not glass), at that cell.

| cells | what is written | which cuts |
|---|---|---|
| **Scar band**: d ≤ max(half, 1.6 m) | E.y = max(E.y, 0.016) (a marker 1.6 cm deep: rewind fades it, bloom does not); E.z = max(E.z, 0.45) (grass laid down; trees stand, as they topple only over 0.5, plants.js:328-338); S.z = 0 and S.w = 0 (fuel and fire: a firebreak); **mode 0 only**, where D > 0.05 m, the water is pushed outward: each of F's four outflows (x to −x, y to +x, z to −z, w to +z, wgsl/sim.js:575-592) whose direction leans away from the line gains push × min(D, 1.5 m) × cell × that lean, in m³/s (water parts) | every LINE, SHAFT and VOID cut, and its re-bake |
| **The kerf**: d ≤ half, when half ≥ 0.6 m | E.w = 1 (taken: no grass stands in the slot, as the grass multiplies by 1 − E.w, wgsl/sim.js:2224). When half ≥ 1.2 m, also X.y = 0 (the crowns' far paint, for trees beyond the plants' reach). A thin One Line clears no crown | same |
| **Carved core**: half ≥ 6.5 m, inside the core box, not loose (mode 1: loose too) | E.y = max(E.y, tGround − floor); then G = tGround − E.y; L = 0 (sand, snow, leaves, ash); V.z = 0 (ice); H = G; S.z = S.w = 0 | LINE with half ≥ 6.5 m, SHAFT with radius ≥ 6.5 m |
| **Loose cells of a carved core** | nothing at the cut; carved as above by the `E_RELEASE` event at `born + hold` (3 s in realm I, 20 s in realm II). A re-bake (mode 2) never carves loose cells, so sand that has poured in since stays | as above |
| **The trough**: loose cells of a drawn-only LINE or SHAFT (half < 6.5 m) with d ≤ max(half, 1.6 m), at its `E_RELEASE` (mode 1) | the loose layers are lowered, snow (L.y) first, then sand (L.x), by min(L.x + L.y, the trough's depth), and H by the same. The trough's depth is half × depth / max(half, 1.6 m), at most 2 m: the slit's volume spread over the band (1.1 m for a default One Line). GRANULAR then pours the walls into a trough that stays until Reset or rewind | drawn-only LINE and SHAFT, in mode 1 only |
| **Level**: within 2.2 m of the sector (the disc of radius + 2.2 m; when \|sweep\| < 2π also cells within 2.2 m of its two radial edges) and H > y | if G > y: E.y = max(E.y, tGround − y), G = y, L = 0, V.z = 0, H = y; else trim from the top, ice (V.z), then snow (L.y), then sand (L.x), until H = y; L.z = L.w = 0 where trimmed; S.w = 0 where trimmed; X.y = 0 where y < G + 12 m | LEVEL |
| **Fold** (mode 3, 3.10) | E.y = max(E.y, tGround − max(floor, rim − 6 m)) on cells with d ≤ 1.5 m, plus the scar band | a folded LINE or SHAFT |

- **Why 1.6 m.** The band is 1.6 m and not the kerf. A point on the line always has at least one of the four
  surrounding cell centres within 1.5 m of the line: half a cell, the worst case being a line parallel to the grid
  through the middle. So the faces' heal test (3.6) always finds the marker.
- **Why 13 m.** A row of cells at least 4.25 m inside the kerf with no gaps needs a kerf of 8.5 + 4.24 = 12.75 m:
  4.24 m is the bilinear reach on the diagonal. Carving only cells that far inside keeps the bilinear dip under the
  drawn opening.
- **Why the core is a box.** A capsule would carve 3.25 m past each end cap, and the land beyond the cut's end would
  sag where no opening is drawn.
- **Why 2.2 m past the sector.** A cell's bilinear reach is 2.12 m on the diagonal. Trimming every cell whose centre
  lies within 2.2 m of the sector makes the field exactly flat at y inside the sector, right up to its edge. The
  field's own 3 m step then lies outside the edge, behind the wall the faces draw there (3.6).
- **The push.** It is 4 m/s in realm I and 8 m/s in realm II, outward from the line on both sides. It goes into the
  flux F, not V.xy. The water's way lives in F, carried from step to step (wgsl/sim.js:583). V.xy is made again from
  F each step (wgsl/sim.js:716), so a push written into V would be lost. Only a fresh cut pushes (mode 0), and each
  cell once a frame (the unique tiles): a re-bake, a rect queued twice or two crossing cuts never jet a lake out.
- **The level cut is flat** to within E's half-float step: 0.016 m below 32 m, 0.03 m from 32 to 64 m, 0.06 m from 64
  to 128 m, 0.125 m from 128 to 256 m, 0.25 m to 512 m. The faces draw its exact cap and walls over it (3.6).
- **A narrow cut.** A cut narrower than 13 m is drawn only. The field bridges it: no water enters it, and nothing
  lies below H in it except what `floorAt` lets stand there (3.7).
- **What the field never feels from a narrow cut.** Water cannot flow into it. This is the honest limit of a 3 m
  field. The faces close over it where water stands (3.6). Dry sand and snow do pour into it after the hold, as the
  trough.

**Checked in the code.**
- An E.y raised once is never clamped again. The clamp runs only when `down != e0.y` (wgsl/sim.js:1350-1354).
- G = tGround0 − down (1368).
- Rewind fades down, taken and glass (1358-1363).
- Bloom eases crack, flat and taken, but not down (1347).
- The grass: `tall *= 1 − smoothstep(1.5, 3, |e.y|)` and `tall *= 1 − e.w` (wgsl/sim.js:2223-2224), so no blade
  stands in a carved core or a taken kerf.
- The plants read E.w as taken and fold flat at taken ≥ 0.999 (plants.js:291, 363), and X.y as a tree's crown
  (plants.js:303-309).
- KEEP carries L, D, H, V, S, X, G, E, B and Gr over window moves (sim.js:16).
- The marks rest until a wake (sim.js:794-799).
- GRANULAR's text is not touched. It already rides layers on G and lets glass hold sand.

### 3.6 The faces (GPU): walls, floors, caps, openings

`src/gpu/cuts.js` (CPU side) and `src/gpu/wgsl/cuts.js` (the FACES shaders) are sword-ground's.

**Every face of a cut is real geometry**, made in the vertex shader from the record, its piece and the fields read
there. Nothing writes `frag_depth`. On the Adreno, a draw whose shader writes its own depth turns off the early depth
test (LRZ) for the rest of the render pass, and the land, the dearest shader, is drawn after the faces (finding b10,
section 18). Discard is used only for the dithered fades and the level cap's test, as the plants' cut-outs already
use it.

**Buffers.** All are created at load.

| buffer | layout | written |
|---|---|---|
| `recBuf` | storage, read-only, 512 × 16 f32 (32 KB): the records exactly as 3.1 | the changed range, when `sword.gen` changed |
| `pieceBuf` | storage, read-only, 4096 × 2 vec4f (128 KB): [record index, t0, t1, piece kind and flags] [mitre at the start, mitre at the end, the eye's liner offset, 0] | when the piece list changed (below) |
| `facesU` | uniform, 16 f32: [0] `sword.clock` (s, the same clock as `R_BORN`), [1] piece count, [2] hairline px (1.5), [3] detail level (the knob), [4..7] the gold glow's colour, [8..11] the steel colour, [12..15] 0 | each frame a face is drawn |

Storage buffers read in the vertex stage are already used on the phone (particles.js:9, painted.js:248). The shaders
read H and D in the vertex stage (FIELD_READ, common.js) and H, D, L, V, S, X, E and tGround in the fragment stage:
8 sampled textures.

**The piece list (CPU, each frame while records are in view).**
1. Each record not `F_FOLDED` whose box is in view becomes pieces:
   - **LINE and VOID:** pieces along its length, each `clamp(dist × 0.03, 1.5, 24) m` long, where `dist` is the
     distance from the eye to the piece. At the knob's level 1 the factor is 0.06, and at level 2 it is 0.06 with
     records beyond 1200 m drawn as hairlines only. An `F_INFINITE` or `F_RAY` line is clipped to the window first.
   - **SHAFT:** four pieces, one for each quarter round.
   - **LEVEL:** cap pieces, one for each 64 m × 64 m tile of the sector's box that the sector touches; and wall
     pieces along its arc (split by distance as a LINE is) and, when |sweep| < 2π, along its two radial edges.
2. A piece at a joined end carries the record's mitre there (`sword.mitre`, 3.1). Its walls, floor and lid end on
   the bisector, so the records of a path meet with no gap and no overlap.
3. At most 4096 pieces. Past that, the farthest pieces become hairline-only, drawn 4 times longer.
4. The list is rebuilt only when the eye moved more than 1 m, turned more than 0.5°, or `gen` changed. Otherwise
   last frame's list stands.
5. The work uses arrays made once. No garbage.

**The draws.** Two instanced draws, both depthCompare 'greater' with depth write, cullMode 'back': a face is drawn
only from the side it faces.
- **`FACES_COLOR`**: colour and depth. 36 vertices an instance; the faces a piece does not have collapse to a point.
- **`FACES_LID`**: depth only, colour writeMask 0. 72 vertices an instance.

In the words below, u runs along the record, v across it, y up. `rim−(u)` and `rim+(u)` are H + D read at (u, −half)
and (u, +half), the ground or water at the lip, read in the vertex shader at the piece's two ends. A face is straight
between its piece's ends, and pieces are 1.5 m long close up.

| piece | FACES_COLOR: colour, at its true place | FACES_LID: depth only |
|---|---|---|
| LINE or VOID | the two **walls** at v = ±half, each facing inward, from the floor up to its own rim; the **floor**; an **end cap** at u = 0 and at u = L where the record is neither joined nor open there, facing inward | the **lid**; for a carved record, the **liners** |
| SHAFT quarter | four wall quads of the cylinder (16 round the whole), facing inward; a quarter of the floor | a quarter of the lid; for a carved shaft, its liners |
| LEVEL cap tile | the **cap**: a flat face at y over the tile, facing up | the cap's lid |
| LEVEL wall | a **level wall** at the sector's edge, facing inward | nothing |
| hairline: a LINE or VOID piece whose kerf is under 2 px across at its distance | a dark strip along the opening, widened to `facesU[2]` px, pulled toward the eye as the lid is | the lid, widened the same |

- **The floor.** Carved record: H at the centreline (the field's truth, so sand that pours in, water and rewind show
  in it). Drawn-only LINE or SHAFT: min(lower rim − depth, `R_A0`). VOID: 400 m below the rim, black.
- **The lid** closes the opening for the land. It is the slanted face between the two rims, raised by any bulge of
  the field over the slot:
  y = mix(rim−, rim+, (v + half) / (2 × half)) + max(0, Hc − (rim− + rim+) / 2), for |v| ≤ half,
  where Hc is H + D at the centreline (on a ridge the field bulges over a drawn-only slot, and the land must still
  fail there). It faces up. Its vertices are moved toward the eye along the eye's ray by 0.3 m + 0.004 × dist: the
  same place on the screen, a nearer depth.
  - Seen from above, the land behind it fails across the whole opening, on any slope and from any side. A ray from
    the downhill side that passes over the low rim and enters the slot below the high rim still meets the uphill
    wall, because the lid there is the slanted line, not the higher rim (finding o5).
  - Seen from below, with the eye inside the slot, it is culled, so the sky and the land beyond show through the
    opening. The land bridging a drawn-only slot is culled from below too (the terrain draws with cullMode 'back',
    engine.js:209).
- **The liners** (carved records only, for an eye inside a carved cleft). The field carves only cells 4.25 m inside
  the walls (3.5), so inside a carved cleft the land has a soft trench wall of its own, standing 0 to 4.25 m in front
  of the exact walls, and a floor that coincides with the drawn floor. The liners hide both from the land's draw:
  - depth-only quads on the inner side of that band: the two long sides at |v| = half − 4.25 m, and the ends at
    4.25 m in from each end that has an end cap, from the floor up to the rim; and the floor at floor + 0.05 m
  - each side is two quads back to back, so they act from both sides under cullMode 'back'
  - when the eye itself stands in the band (|v_eye| > half − 4.25 m, below the rim), the liner on its side stands at
    |v_eye| + 0.3 m instead, at most half − 0.05 m (the CPU writes it into the piece, `pieceBuf` [1].z)
  - from above they lie behind the lid and change nothing
  - things drawn before keep their colour: a depth-only face never paints. Particles, smoke and sword light drawn
    later behind a liner are hidden, as in a slot (accepted as minor)
  - a carved shaft's liners are the cylinder at radius − 4.25 m and the floor
- **The cap** (LEVEL). The cap's fragment is kept where the sector holds it and where the cut happened: tGround >
  y + 0.1 m and H ≤ y + 0.1 m. So sand blown onto the shelf later, snow fallen on it, or a rewind that lifts the
  ground again show the land, not the cap.
  - Its colour is what lies at y: ice where V.z > 0.05 m; snow where L.y > 0.05 m; sand where L.x > 0.05 m; soil
    where y is within 1.5 m below the built surface (tGround − y < 1.5 m); else rock, in the strata's colour of
    floor(y / 2.5), with fine planing lines along the sweep (a hash, no texture).
  - Its rim, within 1 px of the sector's edge, is the one-pixel line: steel, or gold fading to steel in realm II.
  - The cap's colour stands at y, unpulled, so anything standing on the shelf, drawn before, keeps its feet. The
    cap's lid is the same face with the same test, pulled toward the eye as a slot's lid is, so the land fails under
    the cap.
- **The level walls** stand at the sector's edge, facing inward, from y up to the ground 4.5 m outside the edge (H
  read there), discarded where that ground stands less than 0.3 m above y. They carry the strata as a LINE's walls
  do. The field's own 3 m step lies outside the edge (the bake reaches 2.2 m past it, 3.5), behind the wall: from the
  shelf, the edge is exact. Seen from high above, a narrow groove of that step shows behind the wall's top: the honest
  limit of a 3 m field.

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
- The lid (and, inside a carved cleft, the liners) then writes a nearer depth over the opening, but no colour.
- The land, drawn after, fails across the whole opening, with its early depth test still on. The land's pixels
  under the cut are not painted at all, which saves the dearest shader.
- Land in front of a cut, nearer to the eye, still passes and covers it.
- The sky (depth 'equal' to the cleared 0) is not drawn into the opening seen from above. From inside, where the lid
  is culled, it is.
- Particles, smoke and folk shadows inside a slot are hidden. This is accepted and was checked as minor.
- There is no stencil, no change of the depth format (literal 'depth32float' in engine.js and folk.js:818), and the
  picture's depth is never sampled (BRIEF.md:110).

**Shading (FACES_COLOR).**
- **Light.** The sun from the Frame, Lambert on the face's normal, the sky's ambient. The far rim's exact shadow: a
  point h below the rim is in shadow when h > (2 × half) × tan(the sun's elevation) / |cos(the sun's bearing to the
  wall)|.
- **Strata, from the rim down, read from the fields at the rim cell:**
  - water: the top D metres, blue-green and darkened
  - snow: L.y metres, white
  - sand: L.x metres, tan
  - ice: V.z metres, pale blue
  - glass: dark green and glossy where X.z > 0.5
  - soil: 1.5 m of the ground's paint colour × 0.6
  - rock: grey-brown bands from a hash of floor(y / 2.5) in absolute height, so the bands line up across both walls,
    along the cut and on a level cap
- **Floor.** The same, darkened by exp(−(rim − floor) / (4 × half + 2)). A 60 m cleft 15 m wide reads near-black
  from its rim, so it looks bottomless.
- **Rim.** A one-pixel bright line at the lip: the top pixel of each wall (from the screen-space rate of the height
  below its rim). Steel white (`facesU[8..11]`). Realm II is gold (`facesU[4..7]`) and fades over 10 s from `R_BORN`
  to steel.
- **Pending (`F_PENDING`).** Only the hairline, pale blue-grey.

**Fades.** These are per pixel, by ordered dithering (4 × 4) and discard, so the face stays opaque. Both draws use
the same test, so the lid goes where the walls go.

| fade | when | over |
|---|---|---|
| heal | max(E.y) over the 4 cells round the centreline point at that u < 0.012 m: alpha = smoothstep(0.002, 0.012, that) | at once |
| water closes | drawn-only, D at the centreline > 0.05 m, and age > 1.5 s (realm I) or 4 s (realm II) | 1 s |
| loose pours | the rim cell is loose and age > `R_HOLD` (a drawn-only cut leaves its trough, 3.5) | 2.5 s |
| filled | drawn-only, and H at the centreline > the higher rim + 0.2 m (sand, snow or a heave piled into it) | at once |
| void | VOID: no fade during its 6 s | — |

- **The heal test.** Rewind lowers E.y everywhere it reaches, so a cut closes pixel by pixel where it is rewound.
  A carved cut's floor rises with it. A level cap goes by its own test when the ground rises again.

### 3.7 Floors, walls and the aim on the CPU

`sword.floorAt(x, z, ground, all = false)` returns the ground at (x, z). It is the lower of `ground` and the floors
of the live records it counts there. With no records it returns `ground` at once.

A record's floor at (x, z), as the CPU knows it: min(`map.solidAt(x, z)` − depth, `R_A0`). The built ground there
stands for the GPU's rim (the CPU never sees the fields). A VOID's floor is the ground − 1e4. A healed record's:
`ground − (ground − floor) × (1 − heal)`.

- **LINE, SHAFT and VOID records with half ≥ 1.2 m**, not pending, at a point inside the slot as the faces draw it
  (the band of a carved record included): |v| ≤ half and 0 ≤ u ≤ L, unbounded past an open end (`F_INFINITE`, or
  `F_RAY` past B), and d ≤ half round a joined end; for a SHAFT, d ≤ radius. Never past an end cap, where nothing is
  drawn open:
  - In the **core** of a carved record (inside the core box of 3.5), when `all` is false and more than 2 s after the
    strike: `ground` itself. The GPU probe there carries the truth, sand that pours in included; the 2 s are the
    field's lag (sim.js:58-59).
  - Everywhere else in the slot: min(`ground`, the record's floor). This covers drawn-only slots, the 4.25 m band of
    a carved record (which the field never carves: the field's carve inset is for the simulation only, never for what
    stands), any point while `all` is true, and the first 2 s.
- **LEVEL records**, inside the sector: min(`ground`, y). Counted always when `all` is true. When `all` is false, only
  for 2 s after the strike; the probe carries it after.
- **Narrower slots** (half < 1.2 m) are never counted: a body is wider.

Who passes `all`:
- `all = true`: the aim and the camera (`heightAt`), the haze (main.js:503), and the halves of cut bodies, which have
  no probe.
- `all = false`: the player's ground (on the GPU probe, main.js:375) and the creatures' ground (on `c.fix`, the GPU
  probe, folk.js:515-517).

**Buckets.** `floorAt` and `pushOut` look only at the records listed for the point's bucket: a grid of 32 m buckets
over the window (96 × 96), each listing the records whose box, widened by 2 m, touches it. The lists live in one
Int16Array pool of 65536 entries made once; when the pool is full, the buckets past it say "all" and fall back to the
whole list. The grid is rebuilt at most once a frame, only when `gen` changed or the window moved. A point in an
empty bucket returns `ground` after one read.

`sword.pushOut(x, z, y, r) -> 0 or 1` writes the push into `sword.push[0..1]`. A body more than 0.5 m below the rim
(the built ground there, as the CPU knows it) and inside a LINE or SHAFT kerf with half ≥ 1.2 m is kept `r` inside
the walls. It is called for the player beside `folk.pushOut` (main.js:400), and by the folk (sword-things).

`sword.aimAt(cam, map, folk, plants) -> aim` is the refined aim, used only while the Sword is chosen.
1. It marches the same ray as `camera._findAim` (camera.js:90-106). Ground heights come from a heightAt that is
   `floorAt(x, z, map.solidAt(x, z), true)`, so the aim falls into carved canyons and onto levelled shelves.
2. Along the ray, up to the ground hit, it tests:
   - folk capsules: `folk.creatures`, from feet y to y + height × size (`folkBody`, gpu/folk.js:187-195)
   - house boxes: `folk.houses`; width, depth and wall height + roof, turned by yaw
   - trees near the ray: trunk capsules from `map.plants.data` of tree kinds, chunk-culled as plants.js:697-703
     does; trunk radius 0.12 × size, height 6 × size. Cut trees have size 0 there (9.5) and are skipped.
3. It returns the first hit as `{ x, y, z, hit, dist, what }`, where `what` is 0 ground, 1 creature, 2 house or
   3 tree. One object, made once.

**main.js wiring (sword-core).**
- `heightAt` (main.js:141) becomes `(x, z) => powers.sword.floorAt(x, z, map.solidAt(x, z), true)`. The camera's
  aim, its collision and the haze then see carved ground.
- The player's ground under the GPU probe (main.js:375) becomes `floorAt(x, z, probe ground, false)`.
- The folk's ground (folk.js:515-517, 559) becomes `sword.floorAt(x, z, map.solidAt(x, z) + c.fix, false)`
  (sword-things).

**What it costs.** `camera._findAim` calls heightAt 72 to 110 times plus 6 to 9 halvings, and the camera's collision
and the haze a few more (camera.js:73-106): about 300 calls a frame. With the creatures (up to 256), the halves (48)
and the player, about 600 calls a frame, each one bucket read and a few record tests. Counted in section 10.

### 3.8 Window moves

Records are in window metres. `Powers.shift` (powers.js:126-138) calls `this.sword.shift(dx, dz)`, which moves every
record, path point, pending point and queued rect of the core. That happens after `engine.shift` (main.js:344-346).

`engine.shift` → `cuts.shift(di, dj)` moves the carve queue's rects by (−dx, −dz) (they are kept in window metres and
become cells only when a frame takes them), drops any rect that has left the window, and notes the incoming strips.
On the next frame's cut pass, every record with `F_CARVED` or a scar that crosses an incoming strip is re-baked there
(mode 2):
- the same rules, which compose by max, so a re-bake is harmless; no water push and no trough in a re-bake
- `F_INFINITE` and `F_RAY` lines carve their continuation into the new strip, and a whole-map Leveller its plane
- **strips restored from kept data** (sim.js:676, `got.data`) already hold what was cut there before they left, and
  are skipped, **except for records made after the strip was kept**: a line made while that strip was outside the
  window, which now runs on into it, is re-baked there too. sword-ground adds one line in `Sim._restore`
  (sim.js:667-679) that records each restored rect with its keep time, `this.lastKept.push(r.i0, r.j0, got.at)`
  (`got.at` is `performance.now()` when the piece was kept, sim.js:655). Cuts converts that time to the Sword's
  clock (the clock less the wall-clock seconds since; a pause only makes more records count as newer, which is
  harmless) and re-bakes the strip for every record whose `R_BORN` is later.

Where a carve has been lost (a strip beyond KEEP_MOST and not re-baked), the marker is gone, so the faces fade by the
heal test. Nothing shows that is not in the fields.

### 3.9 Rewind and heal

The CPU tracks each record's heal so that `floorAt` and removal follow the GPU. It runs only on frames where a time
brush in rewind (kind 16, mode 2) is live. Each such frame, for each record:
- r = the rewind at the record's middle (and its ends for long records), read by `timeInto(powers.b, x, z, out)`:
  sword.js's own copy of `Powers.timeAt`'s rules, with `timeSide`, writing into one scratch object.
  `Powers.timeAt` itself returns a new object on every call (powers.js:186) and is not used per record.
- heal = 1 − (1 − heal) × exp(−1.2 × r × dt), the same rate as the GROUND stage's k = dt × tq.y × 1.2
  (wgsl/sim.js:1359)
- a record whose heal passes 0.97 is removed (`gen++`)

`sword.timeAt(x, z)` gives others the same reading (scale and rewind, half-planes included) in the same kind of
scratch object; the halves of cut bodies use it (9.1).

A long record rewound only in part keeps its record. The faces close per pixel where it was rewound, and the rest
stays. This is the known limit, and it is correct on screen.

### 3.10 A full list

When a 513th record is made:
1. Joined path records whose directions differ by less than 2° are merged first. A Flying Sword path is sampled
   every 4 m, Ten-Thousand Swords every 8 m, and straight runs collapse into one record.
2. If the list is still full, the oldest record that is not a live VOID is **folded**:
   - A LINE or SHAFT gets one last cut-pass rule (mode 3, 3.5) that writes it into the fields as a groove up to 6 m
     deep: E.y = max(E.y, tGround − max(floor, rim − 6 m)) on cells with d ≤ 1.5 m, with floor = min(rim − depth,
     `R_A0`) as in 3.5, plus its scar band.
   - A LEVEL record needs no rule: its plane is already in the field. Only its cap and walls stop being drawn.
3. It is then marked `F_FOLDED` (no longer drawn, no longer counted by `floorAt`) and, at the next fold, removed from
   the list.

A cut never heals before Reset unless it is rewound (BRIEF.md:137). Thin cuts become coarse grooves when the list
overflows.

### 3.11 New uniforms, buffers and textures

No new texture. No growth of the Frame: floats 417-431 stay free for wide-mist-time, storm and clouds-new.

| what | where | size | indices |
|---|---|---|---|
| Fig UBO | engine.js:286 (`uniformBuffer(device, 'figure', 8)` becomes 12) | 12 f32 | [0..7] as today; [8] drawn 0..1; [9] swing phase 0..1; [10] swing kind (0 none, 1 chop, 2 level sweep, 3 thrust, 4 dash, 5 sheathe, 6 guard spin, 7 guide (pointing), 8 float at the shoulder, 9 tear, 10 still); [11] realm (1, 2) |
| Post UBO | engine.js:327 and post.js `struct P` | 16 f32 (was 8) | [0..3] scale as today; [4] exposure × flash × `sword.post[0]`; [5] hurt; [6] sharpen; **[7] grey 0..1**; **[8] seam normal x, [9] seam normal y (screen, unit; 0, 0 is the whole screen), [10] seam offset c (n·uv = c), [11] seam shift (uv units, along the line); [12] t0, [13] t1 (the rift's two ends, as coordinates along the line on screen), [14] the band's half-width (uv), [15] 0** (8.3) |
| recBuf, pieceBuf, facesU | gpu/cuts.js | 32 KB storage, 128 KB storage, 64 B uniform | 3.6 |
| tiles, rules | gpu/cuts.js | 64 KB storage, 4 KB uniform | 3.5 |
| swordfx instances | gpu/swordfx.js | 64 × 16 f32 (4 KB), storage, read-only, vertex and fragment | 8.2 |
| folk cut instances | gpu/folk.js | people halves 48 × (PERSON_FLOATS × 4 + 16) B; animals and small 48 × 128 B; houses 32 × 96 B; shots 64 × 64 B (one plane for people, two for the rest, 9.2) | 9.1 |
| tree pieces | gpu/plants.js | 1024 instances × 64 B (512 cut trees × 2 pieces) + 4096 stumps × 32 B | 9.5 |

CPU arrays, made once: `sword.mitre` (512 × 2 f32), the floor buckets (96 × 96 offsets and an Int16Array pool of
65536, 3.7), the tile bitset and masks (128 × 128 tiles × 64 bits, 3.5), the plants' size shadow (9.5).

---------------------------------------------------------------------------------------------------------------------

## 4. The thumb: gesture and input

**The Sword gesture.** It is the same for all ten abilities, with each ability's own meaning.
- **Press** on the cast pad sets end **A** at the refined aim (3.7).
- **While held,** the pad's thumb **turns the view**, not the pad's direction. In `_castMove` (touch.js:195), while
  `touch.sword` is on, the move adds `dx × gain` and `dy × gain` to `lookDX` and `lookDY`.
  - gain = 0.3 + 0.7 × smoothstep(150, 900, thumb speed in px/s)
  - `hasDir` stays false, and `mag` is the line's length over the slider's figure (for the meter)
  - The aim now is end **B**
- **Edge turn.** The pad sits near the bottom right corner (touch.js:110-112: its centre about 66 s px from the
  right edge and 62 s px from the bottom), so a thumb on it has little room to move right or down. While a stroke is
  held and the thumb has moved more than 0.32 pad radii from where it pressed, a thumb within 32 × s px of any edge
  of the page keeps turning the view toward that edge, at 40°/s × its depth into that zone (0 at the zone's inner
  side, 1 at the edge). The pad's own right and bottom parts lie inside that zone, so the zone's inner side is the
  press point itself when that is nearer the edge: pressing near the edge never turns the view by itself. It is added
  in `take()` (touch.js:176), on top of the thumb's own moves: `lookDX += side × depth × 0.698 × dt / 0.0052` (0.698 rad/s is 40°/s; 0.0052 rad per px is
  the camera's turn, camera.js:18), and the same for `lookDY`. The FOV ease stays. So a cut can be drawn to the
  right of A, and B pulled back toward the player, as freely as left and away.
- **Release** strikes along A→B.
- **Tap** (under TAP_MS = 240 ms, powers.js:55) makes the ability's quick form, along the view.

**Steadier aim.** While a line is drawn and the thumb has moved more than 0.32 pad radii, the field of view eases to
0.6 × over 0.25 s. It eases back over 0.2 s at release. This doubles precision at range. It never happens on taps.

**Cancel.** A cancelled stroke does nothing. There are three ways:
- bring the aim back within 1.5 m of A and let go, on a hold of more than 240 ms (a tap is never a cancel)
- rest the thumb on the lit Sword button for 0.3 s and let go there. The button turns red (class `cancel`) while a
  release would cancel. A thumb that only passes over it on a long drag does nothing.
- any `releaseAll` (touch.js:169): the menu (main.js:622), a blur (touch.js:80), `setEnabled(false)`

`releaseAll` sets a new `cast.cancelled = true` before it fires `_castEnd` (touch.js:203). `take()` clears it the
next frame. `Sword.cast` never strikes on a released cast that is cancelled.

The "back to A" rule applies to the abilities that strike at release: I-1, I-2, I-4, II-1, II-2, II-4 and II-5. The
held abilities act while held: I-3 Flying Sword, I-5 Sword Ward, II-3 Ten-Thousand Swords. For them, letting go
anywhere simply ends them, and what they cut stays cut.

**The preview** while held. The core writes it into the reticle (powers.js:619-625) through `sword.mark(m)`:
- `m.kind` = 5 (ice white, realm I) or 6 (pale gold, realm II). Both are known colours in the mark (common.js
  MARK), so no shader changes. (Without this, the reticle's own line would set kind `SWORD + 1` = 11.)
- (`m.x`, `m.z`) = A
- `m.dx`, `m.dz` = the unit direction A→B, and `m.arrow` = |AB|, not capped at 30 m for the Sword
- `m.r` = the slider's radius for Crescent, Leveller and the Ward; 0 otherwise

The meter above the pad shows the length ("38 m"), the depth ("depth 12 m"), the height ("at 1.1 m") or a refusal
("beyond the line", II-5).

**Input fields.** These are new on `touch` and on the bench driver (bench.js:63-75):
- `sword` (bool): the Sword is chosen
- `realm` (1 or 2)
- `ability` (0..4)
- `cast.cancelled`
- `swordAreas = new Float32Array(10)`: each ability's own slider place. The defaults give the default figures in
  section 5. While the Sword is chosen, `area` is `swordAreas[(realm − 1) × 5 + ability]`.
- `input.sel` is 10 while the Sword is chosen. `touch._lastSel` and `_lastPage` keep the power to return to.

**The Sword's two calls from `Powers.update`.**
- `sword.tick(dt, player, cam)` runs **every frame, whether or not the Sword is chosen**. It empties the events and
  the sword-light list (nEvents = 0, nFx = 0), moves queued events in, and advances everything that lives on its
  own: the clock, the releases at `born + hold`, the heal under rewind (3.9), a rift's life and seal, a time stop
  and the landing of pending cuts, the stamps, the fx ages, the pose and the post and camera values, and `warm`.
- `sword.cast(dt, input, player, aim, cam, mapSize) -> hint` runs only while the Sword is chosen or its stroke is
  held. It reads the gesture and makes strokes: records, events, pulses, fx, sounds.

So a cut made just before the player leaves the Sword still releases, heals, seals and lands, and its events are
read in exactly one frame.

**The hooks in `powers.js`.** These are the only Sword lines in that file.
- 53: `SWORD = 10`. 54: NAMES gains `'Sword'`. 63: WIDE gains an eleventh `false`.
- 87: `export const timeSide = ...` next to `areaOf` (3.4). 179: the half-plane factor in `timeAt` (3.4).
- Constructor (89-122): `this.sword = new Sword(this);`
- `shift` (126-138): `this.sword.shift(dx, dz);`. `reset` (139-144): `this.sword.reset();`
- `update(dt, input, player, aim, camYaw, mapSize, cam)`: an optional 7th argument, the camera. Calls without it
  stand (powers.test.mjs).
- 383-384, next to `this.tapped = -1; ...` and `this.thunder.length = 0;`: `this.sword.tick(dt, player, cam);`
- 389: the held chain's guard gains `&& i !== SWORD`.
- After 511 (`if (!gathering) hole.charge = 0;`), two lines:

  ```js
  if (i === SWORD || (i < 0 && sel === SWORD)) hint = this.sword.cast(dt, input, player, aim, cam, mapSize) || hint;
  if (c.released && i === SWORD) { this.active = -1; this.charge = 0; }
  ```
- 512: the release guard gains `&& i !== SWORD`. (Its block ends with `this.active = -1; this.charge = 0;` at 563,
  which the second line above does for the Sword. Without it, `active` would stay 10 after a Sword stroke, the
  reticle would keep the Sword's mark after the player leaves, and `cast` would keep reading a released stroke.)
- 548: the bare `else` (the blink) becomes `else if (i === SPACE)`. The 512 guard already keeps the Sword out of
  that block; this line makes sure that nothing but the Space power can ever fall into the blink.
- 619: after the reticle is set: `if (shown === SWORD) this.sword.mark(m);`
- wide-mist-time's `_clock` (when it has landed): its `f` gains `* timeSide(b, o, x, z)` (3.4).

---------------------------------------------------------------------------------------------------------------------

## 5. The ten abilities

**Common rules.**
- **Reach.** In realm I, A and B are kept within 150 m of the player along the ground, as REACH does (powers.js:57).
  In realm II, A and B are wherever the aim lands: 420 m on foot, up to 4000 m flying (camera.js:92).
- **Exactly where drawn.** A drag's cut runs exactly from A to B. Nothing a drag makes is lengthened past the
  player's own ends, except a whole-map line, which the player chose on the slider.
- **Never under the player by itself.** Every tap that cuts along the view starts ahead of the feet (half + 4 m for
  realm II, 1 m for One Line), so no tap carves the ground the player stands on.
- **Realm-II signature** on every realm-II strike, abilities 1 to 5 (section 8.5; the Time Cut's severing strokes
  and its taps strike at once, with no intent):
  - 0.3 s of intent before the strike: exposure dimmed, a slow-time pulse, the camera pulled back. Heaven Splitter
    uses 0.4 s of stopped time instead.
  - a gold-white phantom blade with a black edge and three afterimages
  - a bell and a thunder roll
  - gold rims that glow for 10 s
- **Super versions show it.** Realm II's abilities 1 to 3 play the same swing as their realm-I ability, with the
  arm's arc and the trunk twist 1.5 × realm I's, across the 0.3 s intent and the strike. The floating blade flies to
  the hand for the swing and back to the shoulder after it (8.1). Their light is realm I's light made gold and bigger.
  Abilities 4 and 5 have swings of their own, unlike any other (`SWING_TEAR`, `SWING_STILL`).
- **What every cut does** to each kind of thing is in 5.11. The tables below give each ability's numbers.

### Realm I: the sword cultivator. The sword is in the hand, steel white.

**I-1 One Line.** An exact vertical cut.
- **Thumb.** Press for A, turn the view to B, let go: a cut from A to B. Tap: a cut 12 m long straight along the
  view, starting 1 m ahead of the feet.
- **Slider.** Depth, 2 to 40 m. Default 12 m. Label "depth 12 m".
- **Size.** Kerf 0.3 m (half 0.15). Length |AB|, 1.5 to 150 m. Top: rim + 40 m. LINE, drawn only. Scar band 1.6 m.
- **Effect.** A razor-thin slit with flat walls, 12 m deep by default. Everything on the line is split along it
  (5.11). In dry sand or snow, the slit's walls pour in after 3 s and leave a trough (3.5).
- **Look.** A chop pose (`SWING_CHOP`). A steel-white slash of light along A→B (`FX_SLASH`, 0.25 s) and the
  blade-tip trail.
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
  - houses: the roof or the top slides off (9.1)
  - hillocks and drifts above the plane, planed exactly flat, with an exact flat face and a sharp wall where the
    sector's edge meets the ground left standing (3.6)
- **Look.** A sweep pose (`SWING_SWEEP`) with a 40° trunk twist. A white crescent of light swept over the sector in
  0.2 s (`FX_ARC`).
- **Sound.** `sword('cut', 0.8)` with a long whoosh.

**I-3 Flying Sword.** A guided blade. Its tap is the Piercing Bore.
- **Thumb.** Hold: a sword leaves the hand for A, then follows the aim as you turn the view, at up to 45 m/s, for up
  to 6 s, cutting a groove where it passes. Let go: it flies back. Tap: the **Piercing Bore**, a thrust straight down
  at the aim that makes a round shaft.
- **Slider.** Depth, 2 to 40 m. Default 6 m. It sets both the groove and the bore.
- **Size.**
  - Groove: LINE records, kerf 0.6 m (half 0.3), depth as the slider, sampled every 4 m, joined (`F_JOIN_*`, with
    mitres, 3.1), straight runs merged, top: rim + 3 m.
  - Bore: SHAFT, radius 1.2 m, depth as the slider. Drawn only; the player and the folk can fall in, because the
    radius is at least 1.2 m. The plane for things is vertical through the centre, its normal the camera's right.
  - The sword stays within 150 m of the player.
- **Look.** A guide pose (`SWING_GUIDE`): the arm points. One flying sword (`FX_FLYING`) with a white trail. Bore: a
  thrust pose (`SWING_THRUST`) and a downward streak.
- **Sound.** `sword('fly')` loop while flying, a soft tick at each 4 m segment. Bore: `sword('thrust')`, a deep ring
  and a thud.

**I-4 Iaido Dash.** Draw, cross, sheathe, and then everything falls.
- **Thumb.** Tap: dash along the view by the slider's length. Hold and turn: B is the aim, capped at the slider's
  length. Let go to dash.
- **Slider.** Dash length, 6 to 40 m. Default 20 m.
- **What happens.**
  1. The player crosses to B in 0.15 s, in a straight line at the ground + 1.1 m, ignoring collisions (the push-out
     after it keeps them out of houses). sword-core's main.js line moves the player.
  2. Everything within 2 m of the path is cut on one slash plane: through the path at 1.1 m above the ground at its
     middle, tilted 25° about the path, rising to the player's right. That covers folk, trees, houses, shots, mist
     puffs, a portal's end and bolts.
  3. This is one `E_THING` event with `V_DELAY = 0.6`. **Nothing moves** for 0.6 s; a steel hairline hangs in the
     air along the path.
  4. Then the sheath clicks and everything falls together.
  5. The ground is not cut. It makes no records.
- **Look.** A dash pose (`SWING_DASH`), then a sheathe pose (`SWING_SHEATHE`). A single hairline of light
  (`FX_SLASH`, thin, 0.6 s).
- **Sound.** `whoosh(1)` at the dash, silence, `sword('sheath')` (a click) at 0.6 s, then `sword('cut', 1)`.

**I-5 Sword Ward.** Orbiting blades.
- **Thumb.** Hold: three blades orbit the player, one turn a second, while held, up to 20 s. Tap: one 360° parry.
- **Slider.** Radius, 3 to 12 m. Default 6 m.
- **Held.** The core publishes `sword.ward = [x, z, radius, mode]`: mode 1 held, 2 parry this frame, 0 off.
  - Every arrow, spear or stone entering the radius is cut in two and falls (sword-things).
  - Every creature whose `state === 'hostile'` (folk.js:649-653) coming within the radius is severed. Its plane is
    vertical through its middle, normal along the orbit's tangent. The door is told (9.1).
  - Mist puffs entering are split.
  - A bolt striking within the radius is snuffed.
- **Tap.** The parry does the same once, to everything inside, and adds a small ring of force (kind 15, strength
  0.3, radius as the slider). That is one pulse.
- **Look.** A guard-spin pose (`SWING_GUARD`). Three steel blades orbiting (`FX_FLYING` × 3) with a faint ring
  (`FX_RING`).
- **Sound.** `sword('ward')` loop, `sword('parry')` (a clang) for each thing cut.

### Realm II: the Dao of the Sword. The sword floats at the shoulder, white-gold.

**II-1 Heaven Splitter.** The super One Line.
- **Thumb.** As One Line: press for A, turn to B, let go. Tap: straight along the view, ahead of the player.
- **Slider.** Length, 4 m to 1500 m, then the whole map (from WHOLE = 0.95 up, as for the wide powers,
  powers.js:60). Default 600 m. Label "length 600 m" or "whole map". It sets the tap's length, and whether a drag
  runs on to the window's edges ("whole map"). A drag's length is its own.
- **Size.**
  - **Drag:** the cleft runs exactly from A to B, the player's own ends. Kerf = clamp(|AB| / 10, 1.5, 15) m.
  - **Tap:** the cleft starts half + 4 m ahead of the feet along the view and runs the slider's length. Kerf =
    clamp(length / 10, 1.5, 15) m.
  - **Whole map, drag:** `F_INFINITE`, on through A and B to the window's edges, kerf 15 m. If its run past the end
    nearer the player would pass within half + 3 m of the player's feet, it runs on past the far end only:
    `F_RAY`, stored with the near end as A and the far end as B.
  - **Whole map, tap:** `F_RAY` from half + 4 m ahead of the feet, along the view; kerf 15 m.
  - **Depth.** The floor is min(rim − 60 m, Ylow − 20 m), where Ylow is the lowest built ground (`map.solidAt`) on
    the line inside the window, sampled every 24 m by the core at the strike. It is carried as `R_A0` = Ylow − 20 m
    (3.1). A mountain on the line is cut through to below the lowest ground the line crosses: the mountain is split
    to its foot. A whole-map line's continuation into new ground after a window move keeps the same `R_A0`.
  - It is carved where the kerf is 13 m or more (strokes from 130 m), and drawn only below that, with the same
    floor.
  - Top: 1e4 (everything, up to the sky).
  - 0.4 s of stopped time before the split.
- **Effect.**
  - A cleft up to 15 m wide, at least 60 m deep, across the map if asked, splitting the mountains it crosses.
  - Rivers and lakes drain into it. Sand and snow pour in after 20 s.
  - Everything on the line is split; whatever stands inside the cleft falls in.
  - The clouds over it burn open in a lane (8.6).
- **Look.** The realm-II signature. The chop pose (`SWING_CHOP`) at 1.5 ×. The phantom blade (`FX_PHANTOM`) comes
  down along the whole line in 0.3 s, and One Line's slash (`FX_SLASH`, in gold) flashes along the cleft under it.
  The cleft appears with it.
- **Sound.** `sword('heavy', 1)`: a bell, plus `thunder(0, 1, 1)`.

**II-2 Mountain Leveller.** The super Crescent.
- **Thumb.** As Crescent. Tap: a full circle at the aim's height.
- **Slider.** Radius, 10 m to 1500 m, then the whole map. Default 60 m. Label "radius 60 m" or "whole map".
- **Size.** LEVEL about the player, y = A.y (drag) or the aim's y (tap). The whole map: radius 1e5, so the whole
  window, re-baked into new ground after window moves (3.8). The bake is spread over frames by the queue (64 rules
  or 4096 tiles a frame; the whole window is 16384 tiles, four frames).
- **Effect.** Everything above the plane in the sector is cut off at that height, exactly:
  - hills and mountains, planed flat, with an exact flat cap and sharp walls where the sector's edge meets the ground
    left above the plane (3.6)
  - sand, snow and ice above it, trimmed
  - trees, folk and houses crossing it, cut level; those standing wholly above it drop onto the shelf (9.1)
  - fire above it, put out
  - at cloud height, the clouds over its disc (8.6)

  A ring of force runs out at the plane's height (kind 15, strength 0.5, radius min(the slider's, 1500 m)). That is
  one pulse, plus the intent pulse.
- **Look.** The signature. The sweep pose (`SWING_SWEEP`) at 1.5 ×, with a 60° trunk twist. A gold crescent of light
  (`FX_ARC`) sweeps over the same sector the player drew, at the slider's radius (at most 1500 m), for 0.35 s, with
  sparks along its rim (`FX_SPARKS`); then the ring of force (`FX_RING`).
- **Sound.** `sword('heavy', 1)` and `whoosh(1)`.

**II-3 Ten-Thousand Swords.** The super Flying Sword. Its tap is the Sky Piercer.
- **Thumb.** Hold: twelve gold swords in a turning ring (radius 12 m, 1.5 turns a second) go to A and follow the aim
  at up to 90 m/s, for up to 10 s, cutting a swath 24 m wide. Tap: the **Sky Piercer**, all twelve fall as one on
  the aim.
- **Slider.** Swath depth, 4 to 60 m. Default 12 m. The Sky Piercer is always 150 m.
- **Size.**
  - Swath: LINE records, half 12 m (carved: kerf 24 m), depth as the slider, sampled every 8 m, joined, straight
    runs merged. Top: 1e4.
  - Sky Piercer: SHAFT, radius 15 m, depth 150 m, carved. The plane for things is vertical, normal the camera's
    right.
  - The ring stays within 1500 m of the player.
- **Effect.** Everything in the swath is cut, each thing by its own vertical plane (3.3, rule 2), and falls into the
  trench. The clouds over the path burn (8.6). The Sky Piercer drains lakes into a shaft 150 m deep.
- **Look.**
  - The signature at the start. The guide pose (`SWING_GUIDE`) at 1.5 × while held; the thrust pose
    (`SWING_THRUST`) at 1.5 × for the Sky Piercer.
  - Twelve gold swords (`FX_FLYING` × 12), each with a short trail.
  - Sky Piercer: the twelve dive out of the sky together in 0.3 s, then a gold flash and a ring (`FX_RING`).
- **Sound.** `sword('swarm')` loop (detuned rings). Sky Piercer: `sword('heavy', 1)`.

**II-4 Space Cut (the Void Rift).** Space itself is torn (section 6.1). Not a super version of anything.
- **Thumb.** Press for A, turn to B, let go: a rift exactly on A-B (at least 8 m). Tap: a rift that starts half + 4 m
  (6.5 m) ahead of the feet along the view, the slider's length.
- **Slider.** Length (for the tap), 40 to 600 m. Default 120 m.
- **Look.** Its own swing (`SWING_TEAR`): both arms crossed before the chest, then flung wide apart along the rift.
  The rift sheet (`FX_RIFT`). The picture shears in a band along the rift, between its ends (8.3).
- **Its own icon** (7).

**II-5 Time Cut (Severing the Moment).** Time itself is cut (section 6.2). Not a super version of anything.
- **Thumb.**
  - A stroke (press, turn, let go) with no stop alive: time stops beyond the line through A and B, on the side away
    from the player, for 8 s.
  - A stroke while a stop lives: a **severing stroke**, a cut exactly A→B into the frozen world. It hangs there,
    pending, until time resumes. A stroke whose middle lies on the running side is refused, and the meter says
    "beyond the line".
  - A tap while a stop lives: time resumes at once, and every pending cut lands in the same frame.
  - A tap with no stop alive: beyond a line through the aim, square to the view, the world is drawn back toward how
    it was built for 3 s. Cuts there heal.
- **Slider.** Reach beyond the line, 50 m to 1500 m, then the whole map. Default: **the whole map**, so the half of
  the picture that turns grey is truly stopped all the way out.
- **Look.** Its own swing (`SWING_STILL`): the blade raised upright before the face, held still, then drawn level in
  one slow stroke. The time sheet (`FX_TIME`) and the grey half. Each severing stroke leaves a gold slash
  (`FX_SLASH`) hanging still in the air.
- **Hint.** "stroke: stop time beyond the line · stroke again: cut the frozen world · tap: let it fall".
- **Its own icon** (7).

### 5.11 What a cut does to each kind of thing

These are the same for every ability that makes a cut. "The plane" is `eventPlane` (3.3).

| thing | what happens | who |
|---|---|---|
| ground: soil, rock, glass | Under 13 m: a drawn slot with exact walls and floor; the field gets the scar. At 13 m and over: the field is carved for real (3.5), and walls and floor are drawn exactly over it. A level cut planes the field exactly and draws an exact cap and walls (3.6). Stands until rewind or Reset. | ground |
| sand, snow (dry) | Exact walls for 3 s (realm I) or 20 s (realm II), then the faces fade over 2.5 s. A carved cut then carves its loose cells; a drawn-only cut lowers the loose layers along it into a trough (3.5). The field's own slump pours the walls in, and the trough stays until rewind or Reset. Wet sand (S.x ≥ 0.25) stands like soil. | ground |
| ice (V.z) | Ice-blue strata in the walls; a carved core removes it; a level cut trims it. | ground |
| water | The scar band pushes the water apart through its flux (4 or 8 m/s); a drawn slot shows parted water for 1.5 s (I) or 4 s (II), then closes over it; a carved cut drains the water into it by the field's own flow. | ground |
| fire | The scar band puts the fire out and takes its fuel: a firebreak until bloom brings fuel back. A level cut puts out what it trims. | ground |
| grass, flowers | The scar band lays the grass down (E.z 0.45). In a kerf of half ≥ 0.6 m the grass is taken (E.w = 1): no blade stands in the slot. Both stay until bloom or rewind (wgsl/sim.js:1347, 1358-1363). Flowers and bushes standing in a kerf are hidden (9.5). | ground, things |
| trees | A tree whose trunk the plane crosses is cut by that plane: a level or tilted cut leaves a stump with rings while the top falls; an upright cut fells both halves away from the plane (9.5). A tree standing wholly above a level cut rides the planed ground down (plants stand on the field, plants.js:258). Beyond the plants' tree reach, a kerf of half ≥ 1.2 m clears the crown paint (X.y). | things, ground |
| people, animals | Two halves, cut by the plane, flat bloodless faces; still for 0.25 s (plus `V_DELAY`), then they come apart by the plane's lie (9.1): a level cut slides the top off, an upright cut topples both halves apart. Inside a carved kerf they fall in. The creature is gone. Folk standing wholly above a level cut are not cut: they drop onto the shelf. | things |
| houses | A level cut slides the roof and upper walls 3 m off along the stroke and drops them; an upright or tilted cut parts the halves 0.5 m and sinks them 1 m. Rubble (damage 1) after 8 s. A house wholly above a level cut drops onto the shelf as rubble. | things |
| arrows, spears, stones in flight | Any shot crossing a cut on its frame, inside a held ward, or in a parry: two pieces that drop and lie for 10 s. | things |
| pieces already cut | A stroke through a half, a fallen top, a stump, a house half or a shot piece knocks it apart: thrown 2 m along the stroke's normal, tumbling, with `sword('parry')`. Animals' halves, house halves, shot pieces and tree pieces carry a second plane and split once more; people's halves are cut once (9.1, 9.2). | things |
| mist | A puff whose disc the cut crosses becomes two puffs, each 0.7 × the radius, drifting apart at 2 m/s on either side. `Powers._puff`, powers.js:240. | core |
| bolts | A bolt within 3 m of a cut: snuffed (`age = 1`). | core |
| the black hole | A cut within its radius: `hole.age = max(hole.age, HOLE.life − 0.5)`. It collapses with its flash (powers.js:600-609). | core |
| portals | A cut across a portal's disc: both half rims slide apart along the cut and fold shut over 0.5 s (`FX_HALFRIM`), then `_ends.length = 0` (powers.js:351). A cut through only one end: that end dies and the other closes with it (one pair only). | core, show |
| dust devils | A cut through a devil's core (radius 4 m) ends it: `life = 0` and a new wait, as when it dies (main.js:52, 277). sword-core's line in main.js, with `sword.cuts(x, y0, y1, z, r)`. | core |
| clouds | Realm-II cuts up to the sky (Heaven Splitter, the Ten-Thousand Swords' swath, the rift) burn a lane of stamps; a Leveller at cloud height burns its disc (8.6). Realm I's cuts stay below the clouds (One Line's top is rim + 40 m). | core, show |
| time, space | Section 6. | all |

---------------------------------------------------------------------------------------------------------------------

## 6. Cutting space and cutting time

### 6.1 Space Cut: the Void Rift

1. **The tear.** After 0.3 s of intent, a VOID record stands on A-B: half 2.5 m, depth 1e4, top (`R_Y`) 1e4, life
   6 s.
   - It is drawn as a bottomless black slit: its walls run 400 m down to a black floor (3.6), dark all the way.
   - Above it stands a black-cored rift sheet 40 m tall, with violet-gold rims (`FX_RIFT`). Its core is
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
   - A creature or half that falls more than 8 m below the rim is gone, as swallowed (folk.js:666-669). The door is
     told once per event with what fell.
   - The player who falls 8 m in comes out at the far end of the rift, 10 m above the ground there, through main.js
     `moveTo`, with `leap.how = 'portal'` for folk-blame.
5. **The picture shears along it.** The post seam is set on the rift's screen line (8.3).
   - On the far side of the line, within a band about the rift (the 40 m sheet's height, projected) and between the
     rift's two ends, the picture is shifted along the line by up to 24 px. The sky and the land beyond the rift's
     ends, and the player's side, do not move.
   - The shift eases in over 0.3 s and out over the last 0.3 s.
   - The clouds over the rift burn in a lane (8.6).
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
  - R is the slider's reach (1e5 for the whole map, the default)
- Time stops in the half-disc beyond the line (3.4) and runs on the player's side.
- Everything that already obeys time stops: water, sand, fire, mist, particles, the folk, shots, halves, falling
  tops, bolts, the black hole and portals.
- While the stop lives, `mTime` keeps water and the marks from resting (sim.js:794-799). That cost is counted (10).

**The look.**
- The post seam greys the whole far half of the screen: the grey (Post [7]) up to 0.65, eased over 0.3 s. At the
  default reach, the whole map, everything greyed is truly stopped.
- A pale shimmering time sheet 30 m tall stands on the line (`FX_TIME`).
- The picture's time bubbles skip it (3.4).

**Severing strokes.** This is the Time Cut's own act, done with the Time Cut itself.
- While a stop lives, a press-turn-release with the Time Cut draws a pending LINE exactly A→B on the stopped side:
  kerf clamp(|AB| / 10, 1.5, 15) m, the floor as Heaven Splitter's (min(rim − 60 m, Ylow − 20 m)), top 1e4,
  `F_PENDING | F_REALM2`. At most 8 a stop.
- Each shows as the pale hairline and a gold slash (`FX_SLASH`) that hangs still in the air.
- A stroke whose middle lies on the running side is refused; the meter says "beyond the line".

**Cuts into stopped time wait.**
- Any Sword cut whose segment or centre lies more than half beyond the line while the stop lives is made with
  `F_PENDING`: the severing strokes, and the cuts of any other ability the player switches to during the stop.
- It is drawn as a pale hairline only. No carve, no cut things, no events.
- When time resumes (8 s, or a tap), every pending record loses `F_PENDING` and emits its `E_CUT` in the same frame.
  They all land together (past 16 in a frame, the rest follow on the next frames). `sword.tick` does this, so it
  happens even if the player has left the Sword.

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
- It sits about the pad's centre at **214°**, radius `142 × s`, size `15 × s` (the page button is at 236°, radius
  `138 × s`, the same size, touch.js:123). With s ≥ 0.8 (touch.js: s = min(1.25, max(0.8, H / 330))), its rim is
  12.9 s clear of the arc button at 224° (10.3 px at s = 0.8), 17.1 s clear of the one at 200° (13.7 px; the arc
  buttons are at radius 100 s, size 19 s), and 23.6 s clear of the page button (18.9 px). flight.test checks it against every button on its eight page sizes.
- It lights while chosen: class `on-sword`, styled like `.tc-fly.flying` (site/index.html:89), white with a steel
  glow; gold in realm II.
- Tapping it while it is not chosen enters the Sword:
  - `_lastSel = sel`, `_lastPage = page`
  - `sword = true`, `sel = 10`
  - `area` swaps to that ability's place
- Tapping it while chosen leaves: the last power and page come back. A drawing thumb that rests on it for 0.3 s
  turns it red (class `cancel`), and letting go there cancels the stroke (4).

**While the Sword is chosen.**
- **The five arc buttons** (`elSel[0..4]`, the same places, touch.js:121) become the realm's five abilities.
  - className `tc-btn tc-sel tc-ab tc-r1` or `tc-r2`, plus `sel` on the chosen one.
  - `data-ability` 0..4, and the ability's icon.
  - Realm II's abilities 1 to 3 show realm I's icons 1 to 3 in gold with the halo ring (class `tc-super`,
    `.tc-ab.tc-r2.tc-super::after`): the super versions. Abilities 4 and 5 have their own icons, in gold, without
    the halo: they are not super versions of anything.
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
- **The meter** (`elMeter`) shows the stroke's length, depth or height while drawing, or "beyond the line" (4).
- **Hidden:** the ten power buttons' icons (replaced) and the page dots (`.tc-dots`).
- **The toast** on choosing (main.js:423) reads `'Sword ' + ['I', 'II'][realm − 1] + ' · ' + name + ' · ' + short`,
  for example "Sword II · Heaven Splitter · 600 m".
- **Hints.** The first three uses of each ability show a one-line hint through `shell.hint`, counted in
  localStorage key `swordHints`. Examples: "hold and turn to draw the cut, let go to strike · tap cuts straight
  ahead"; "hold: the sword follows your aim · tap: a bore straight down"; "stroke: stop time beyond the line ·
  stroke again: cut the frozen world · tap: let it fall". The first realm-I hint adds "realm I cuts stay below the
  clouds".

**The icons** follow the style of touch.js:20-34: 24 × 24 viewBox, `currentColor`, strokes 1.8 to 2.
- sword (the Sword button): a straight blade at 45° with a guard
- one line: a blade over a single straight cut line
- crescent: a level arc with a blade
- flying sword: a small blade with a motion trail
- iaido: a blade half in its sheath
- ward: three blades in a ring
- space cut: a jagged vertical tear, filled black inside, its two lips drawn apart
- time cut: an hourglass cut through by a straight diagonal blade, its upper half offset along the cut

Realm II uses icons 1 to 3 with the halo and its own icons 4 and 5, without it.

**Keyboard** (touch.js `_key`):
- `g` enters and leaves the Sword.
- While chosen, `1` to `5` choose the ability, and `tab` or `p` switches the realm.
- `e` casts as today. While the Sword is chosen, the arrow keys turn the view while `e` is held, at 90° a second.

**CSS** (site/index.html, next to lines 90-91):
- `.tc-sword { --pc: #f2f6ff; }`
- `.tc-sword.on-sword { background: var(--pc); color: #10131a; box-shadow: 0 0 12px #f2f6ffaa; }`
- `.tc-r1 { --pc: #e8f0ff; }`, `.tc-r2 { --pc: #ffd56a; }`
- `.tc-ab.tc-r2.tc-super::after` (a dashed gold halo ring; abilities 1 to 3 of realm II only)
- `.tc-sword.cancel { background: #ff5a4a; }` (a release now would cancel)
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
- **Swing kinds** (`SWING_*` in the head):
  - 1 chop: the arm from overhead down through 160°
  - 2 level sweep: the arm out level, through 200°, with a 40° trunk twist
  - 3 thrust: the arm forward and down
  - 4 dash: the arm back, low
  - 5 sheathe: the blade drawn to the left hip
  - 6 guard spin: the arm out and the body turning
  - 7 guide: the arm out, pointing
  - 8 float: realm II idle, the blade hanging upright 0.4 m off the right shoulder, bobbing 3 cm at 0.5 Hz
  - 9 tear (II-4): both arms crossed before the chest, then flung wide apart along the rift
  - 10 still (II-5): the blade raised upright before the face, held still, then drawn level in one slow stroke
- **Realm II's super swings.** With realm 2 and kinds 1, 2, 3 or 7, the arm's arc and the trunk twist are 1.5 × realm
  I's (a 60° twist for the sweep), played across the 0.3 s intent and the strike. In realm II the floating blade
  flies to the hand for every swing (drawn 1) and back to the shoulder after it. Kinds 9 and 10 belong to realm II
  only and are unlike every realm-I swing.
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
- **Kinds** (`FX_*` in the head):

| kind | name | what |
|---|---|---|
| 0 | slash | a straight core and a wide dim glow from p0 to p1, fading over its age (also the Iaido hairline, and a severing stroke's slash, which hangs still while time is stopped there) |
| 1 | phantom | the realm-II phantom blade: a long blade shape along p0→p1, gold-white, black edge, three afterimages at 0.06 s steps |
| 2 | ring | a ring on the ground at p0, radius growing to p1.x (the force rings, the Sky Piercer, the ward's rim) |
| 3 | flying sword | a small blade at p0 pointing along p1−p0, with a trail of 8 past places folded into the ribbon |
| 4 | rift | a vertical sheet over p0→p1, height p2.y: black core (alpha 1 under premultiplied blend), violet-gold rims, ragged edge |
| 5 | time sheet | a vertical pale sheet over p0→p1, height 30 m, a slow frozen ripple |
| 6 | half rim | a portal's half rim: an arc of radius p2.x, sliding apart along p1−p0 and folding shut |
| 7 | tip trail | the blade tip's last 12 places, the ribbon tapering |
| 8 | sparks | procedural sparks scattered along p0→p1 in the fragment shader (no particle-stage change) |
| 9 | arc | a level band of light at height p0.y about the centre p0.xz: radius p1.x, start bearing p1.y, signed sweep p1.z (up to 2π), width p2.x; swept on over the first 40 % of its age, fading after (Crescent white, Leveller gold) |

- **Fed by:** the core writes kinds 0 to 6, 8 and 9 into `sword.fx` and `nFx`. The show writes kind 7 from the
  figure's tip, which it computes on the CPU from the same pose floats.

### 8.3 The post seam (src/gpu/wgsl/post.js)

`struct P { scale : vec4f, grade : vec4f, seam : vec4f, band : vec4f }` (3.11; the uniform is `U`, post.js:5-6).
`seam` = (n.x, n.y, c, shift): the line n·uv = c on the screen and the shift along it. `band` = (t0, t1, half-width,
0): the rift's two ends as coordinates along the line, and the half-width of the band that shears. In the fragment
shader, in place of `let uv = min(v.uv * U.scale.xy, U.scale.zw);` (post.js:15):

```wgsl
// (v.uv is the screen's 0..1; s across the seam's line, t along it)
let tg = vec2f(-U.seam.y, U.seam.x);
let s = dot(v.uv, U.seam.xy) - U.seam.z;
let t = dot(v.uv, tg);
let side = select(step(0.0, s), 1.0, dot(U.seam.xy, U.seam.xy) == 0.0);              // no line: the whole screen
let past = max(max(U.band.x - t, t - U.band.y), 0.0);                                   // beyond the rift's ends
let shear = side * U.seam.w * (1.0 - smoothstep(0.7, 1.0, abs(s) / max(U.band.z, 1e-4))) * (1.0 - smoothstep(0.0, 0.05, past));
let uv = min((v.uv + shear * tg) * U.scale.xy, U.scale.zw);                            // the rift: its band slides along it
// ... the one read and the sharpen, as today ...
o = mix(o, vec3f(dot(o, vec3f(0.2126, 0.7152, 0.0722))), U.grade.w * side);              // stopped time: grey
```

These are flat lines with no branch, and still one texture read. With everything 0 (no Sword), `shear` is 0 and the
grey's weight is 0, so the picture is as today.
- The show projects the core's seam line (`sword.post[2..5]`, at height `sword.post[7]`) to the screen each frame.
  When the shift (`post[6]`) is above 0 (a rift), t0 and t1 are the projected ends of that segment, and the band's
  half-width is the 40 m sheet's projected height at the rift's middle, in uv. Otherwise (a time stop) t0 = −1e3,
  t1 = 1e3.
- The rift's shear is a band along the rift, between its ends. The sky and the land beyond its ends do not move, nor
  does anything outside the band, such as the player's figure on the near side.
- The grey keeps the whole half of the screen beyond the line. At the Time Cut's default reach, the whole map, all of
  it is truly stopped.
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
| −0.3 → 0 | intent: exposure × 0.55 (`sword.post[0]`) and grey 0.25 over the whole screen; the slow-time pulse (3.4); camera pull +3 m; the floating blade flies to the hand and the ability's own swing winds up (8.1). Heaven Splitter: 0.4 s of stopped time |
| 0 | the strike: the swing lands; the phantom blade along the cut (`FX_PHANTOM`) with three afterimages, over the ability's own light (5); flash 0.8; FOV punch; shake 0.6; `sword('heavy')` with a bell and `thunder(dist, 1, 1)`; the records and events are made |
| 0 → 0.6 | the blade returns to the shoulder |
| 0 → 10 | the rims glow gold, fading to steel (facesU, `R_BORN`) |

Realm I strikes have no intent: steel slash light, flash 0.2, shake 0.25, FOV punch 0.92 ×. So the owner sees at
once which is the super version, and by the swing and the light, which realm-I ability it is the super version of.

### 8.6 The clouds

The core lists burn stamps for realm-II cuts that reach the clouds:
- `sword.stamps = Float32Array(MAX_STAMPS × 4)`: x, z, R, burn per second; `nStamps`. Each lives 2 s.
- **Lines up to the sky** (top 1e4: Heaven Splitter, the Ten-Thousand Swords' path, the rift): a stamp every 120 m
  along the line inside the window, R 160 m, burn 1.5 /s.
- **A Leveller at cloud height:** when its plane y ≥ `sword.cloudBase` − 280 m (the lowest a cloud base dips,
  wgsl/clouds.js:60-62), stamps round its rim every 120 m and over its disc on a 240 m grid, nearest the player first,
  at most 64 (`MAX_STAMPS`).
- `sword.cloudBase` is copied each frame by main.js (sword-core) from `engine.cloudBase`, which sword-show sets in
  `_skyUniforms` from its `base` (engine.js:610): `this.cloudBase = base;`. Before that lands it is undefined, the
  copy is Infinity, and a Leveller lists no stamps.
- Realm I's cuts stay below the clouds (One Line's top is rim + 40 m), and its hint says so (7).

In `engine._cloudEdits` (engine.js:695-760), the show:
- calls `this._editStampAt(x, z, R, burn, 0, 0)` for up to 4 of the Sword's stamps on each frame that paints (the
  clouds paint only on frames with `tick` or an accumulated 0.06 s), starting where the last painting frame stopped.
  The round robin advances only on painting frames, so no stamp is skipped.
- leaves at least 8 of the 12 places (`EDIT_STAMPS`, wgsl/clouds.js:36) to the other powers' brushes.
- skips half-plane time brushes in the kind-16 branch (engine.js:726 becomes `else if (kind === 16 && still)`, with
  the `still` of engine.js:705), so a Time Cut's stop never heals or speeds the clouds as a whole disc (3.4).

This is the only way the Sword reaches the clouds, so clouds-new keeps it: "Interface for the clouds" in
notes/sword-show.md says what the Sword stamps, how big and how often. It also asks clouds-new for a narrow line
stamp: with 64 m texels (`EDIT_TEXEL`, wgsl/clouds.js:35) a burnt lane cannot be cleaner than about two texels.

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
salvage/folk-blame/NOTES.md:421). It reads `ctx.powers.sword` (events, nEvents, ward, clock). One more line is
allowed at the top of the creature loop (folk.js:242): `if (c.gone) { this._remove(c, i); continue; }`, so a
creature cut this frame does not run `_creature` once more.

For each `E_CUT` or `E_THING` event, and the ward:

1. **Creatures.** Test each one's capsule (feet y to y + height × size, radius width / 2 × size, `folkBody`,
   gpu/folk.js:187-195) with `eventHits`.
   - **Wholly above a level cut** (a LEVEL event, feet at or above `V_Y`): not cut. Its ground drops away under it
     (`floorAt` counts the LEVEL record at once, then the probe), and it falls onto the shelf as from any drop.
   - Otherwise it gets `eventPlane(ev, k, x, y + middle, z, c.seed, plane)`, and it is removed as a swallowed one
     is: `this._swallowed(c)` (folk.js:666-669: `c.gone`, and the village's count goes down); the loop removes it
     with `_remove` (folk.js:443).
   - Two **halves** go into the body pool:
     - `MAX_BODIES = 24`, that is 48 halves
     - each half is its frozen draw row (the 24 floats `fill` writes, gpu/folk.js:21-37) and, for people, the frozen
       pose row, plus the plane in **body space**: the world plane carried into the creature's own frame before its
       whole-body turn, with the sign flipped for the second half; animals' halves keep a second plane, 0 until cut
       again
     - When the pool is full, a new body takes the oldest body's slot at once. When one frame cuts more than 24
       creatures, the 24 nearest the eye get bodies and the rest are removed with no halves (they are the farthest).
2. **Houses.** House boxes are tested the same way.
   - **Wholly above a level cut:** the house drops onto the shelf, `h.y = V_Y`, as rubble at once (`h.damage = 1`).
   - Otherwise a hit hides the house (`h.cut = true`; `_fillVillages` skips it) and puts two halves into the house
     pool (`MAX_HOUSE_HALVES = 32`). They move by the plane's lie (below). After 8 s the house is shown again with
     `h.damage = 1` (rubble, wgsl/folk.js:1111-1130) and `h.cut = false`. Its village keeps that damage (folk.js:344).
3. **Shots** (`folk.shots`): a shot whose segment over this frame crosses a cut's plane within its extent, or lies
   inside the ward's radius (held or parried).
   - It becomes two pieces in the shot-halves pool (`MAX_SHOT_HALVES = 64`). Its flight ends: no hit is dealt.
   - The pieces fall, tumbling, and lie for 10 s.
4. **The ward** severs creatures with `state === 'hostile'` inside its radius (5, I-5).
5. **Pieces already cut.** A stroke whose event hits a half, a house half or a shot piece (its bounds, by
   `eventHits`) knocks it apart: it is thrown 2 m along the stroke's normal, tumbling. An animal's half, a house half
   or a shot piece whose second plane is still 0 is also split once more: it takes the event's plane as its second
   plane, and its other side goes into a new pool entry with the plane flipped. People's halves have no attribute
   left for a second plane (9.2): they are knocked, not cut again. Trees: 9.5.
6. **The door.** After the cut, once per event that touched anything or passed within 120 m of a creature:

   ```js
   this.happened?.({ kind: 'sword', fromPlayer: true, harm: hurt.length ? 1 : 0.4, hurt, x, z, r, x0, z0 });
   ```

   - LINE and VOID: x0, z0 = A; x, z = B; r = max(half, 1). With `F_INFINITE` or `F_RAY`, x0, z0 and x, z are the
     ends of the line clipped to the window, not A and B (the door clamps to the segment, folk-blame.patch:407).
   - SHAFT: x, z = the centre; r = the radius; no x0, z0.
   - LEVEL with |sweep| < π: a stroke from the centre to the rim along the sector's bisector (x0, z0 = the centre;
     x, z = the rim point), r = radius × sin(|sweep| / 2). With |sweep| ≥ π: x, z = the centre, r = the radius, no
     x0, z0. (A 30° Leveller is not a full disc to the folk.)
   - THING: the path, r = 2.
   - The ward and the parry: once in each frame in which they severed anything,
     `{ kind: 'sword', fromPlayer: true, harm: 1, hurt, x: ward.x, z: ward.z, r: ward radius }`.
   - `hurt` is one array reused per call: the creatures cut and the houses cut, as members of `folk.creatures` and
     `folk.houses`, taken before removal.
   - The door's interface is folk-blame's (salvage/folk-blame/NOTES.md:157-184). The Sword never decides blame,
     never calls `_anger`, `_alarm` or `_hurt` for a cut, and never touches `village.angry`. If the door does not
     exist yet, nothing is called.

**Halves' life** (`_bodies(dt)`, called in update after `_sever`):
- They stay still for 0.25 s plus `V_DELAY`, longer if time is stopped there: they age by `sword.timeAt(x, z).scale`
  (one scratch object, no garbage; `powers.timeAt` makes a new object on every call, powers.js:186).
- Then they come apart by the plane's lie:
  - **Level** (|ny| ≥ 0.7): the upper part slides off along the stroke's direction at that point (a LEVEL's sweep
    tangent; a THING's path) at 2 m/s, tips over the edge and falls under gravity. The lower part stands 0.4 s, then
    topples.
  - **Upright** (|ny| ≤ 0.3): both halves topple away from the plane, each about its outer foot edge, over 0.6 s.
  - **Between:** the half on the plane's upper side slides along the plane's downhill direction at 2 m/s² and falls
    under gravity; the other half topples over 0.6 s.
- A half moves only through its row's own x, y, z, yaw, knocked-over (8) and tumble (9) floats. The pose shaders need
  nothing new but the plane.
- Halves rest on `sword.floorAt(x, z, map.solidAt(x, z), true)`, so they fall into cuts, carved or drawn. A half that
  falls 8 m into a live VOID is gone.
- They lie until their body is recycled, or for 10 minutes. They fade over 1 s if a rewind of 0.5 or more reaches
  them.

**House halves' life**, by the plane's lie:
- **Level:** the roof and upper walls slide 3 m off along the stroke's direction over 1 s and drop to the ground;
  the lower walls stand.
- **Upright or tilted:** the halves slide 0.5 m apart along the normal over 1 s and sink 1 m over 8 s.
- Then rubble, as above.

**The folk's ground.** The ground lookup (folk.js:515-517, 559) becomes
`ctx.powers.sword.floorAt(x, z, map.solidAt(x, z) + c.fix, false)`. The folk walk into and fall into drawn slots at
once, and into carved cuts by the probe after its lag. `sword.pushOut` keeps them inside a trench's walls.

### 9.2 Drawing cut folk and houses (src/gpu/folk.js, src/gpu/wgsl/folk.js)

There are five **cut twin** pipelines, made with the others at load (gpu/folk.js:819-825):

| twin | instance layout |
|---|---|
| `pPeopleCut` | the people layout (locations 3..14, stride PERSON_FLOATS × 4) plus **location 15 = the plane** (one more vec4 at the end of a row) |
| `pBeastsCut`, `pSmallCut` | locations 3..8, plus location 9 = the plane and location 10 = the second plane |
| `pHousesCut` | locations 2..5, plus location 6 = the plane and location 7 = the second plane, in the house's own frame before its yaw |
| `pShotsCut` | locations 3..4, plus location 5 = the plane and location 6 = the second plane |

- **The shaders** are the same text, with the cut test added after the body-local position is posed and before the
  whole-body turn (wgsl/folk.js:324, ~808, ~1044):
  - the vertex shader passes the posed body-space position
  - the fragment shader discards where dot(plane.xyz, p) + plane.w > 0, and the same for the second plane when it
    is not 0
  - back faces (`front_facing` false) are painted flat in the cut face's colour: cloth, coat or wood, pale and
    bloodless, lit by the plane's normal
  - cullMode 'none'
- People use locations 0 to 14 today (gpu/folk.js:814-820), so the plane is the 16th and last attribute (the phone's
  limit). People's halves carry one plane only.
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
  the event hits. For a level cut, only trees the plane crosses: a tree standing wholly above it rides the planed
  ground down, because plants stand on the field (plants.js:258).
- It also hides the bushes and small plants whose centre lies inside a kerf of half ≥ 0.6 m (d ≤ half), so nothing
  stands across an open slot.
- It searches only the chunks the event's box crosses (`k.chunks`, plants.js:697-703).
- **The size shadow.** A CPU copy of every instance's size, made at load and refreshed by `reload`, is where hits
  are marked (size 0). Then one `writeBuffer` per changed chunk uploads that chunk's changed range. At most 256 new
  hits a frame; the rest wait in a queue for the next frames. A whole-map line or a whole-map Leveller is spread over
  frames this way (counted in sword-cost.js).
- A hit tree gets an entry in `cutTrees`, at most `MAX_CUT_TREES = 512`: world x, z, the instance's own size and own
  number, its kind, the plane in tree space, a second plane (0 until cut again), the fall axis, the time, and its
  crown's life at the cut (`alive`, from X.y there, plants.js:303). A hidden bush gets an entry in a list of hidden
  instances (8192, made once).

**Drawing.** The plants cut twin `pPlantsCut` is the PLANTS shader text with these additions:
- the plane at location 4, the fall at location 5 (axis angle, fall angle now, drop, piece: 0 stump, 1 top), the
  second plane at location 6
- the discard on the far side of each plane
- flat caps painted as wood with rings: rings from the distance to the trunk's axis, bark colour at the rim
- the crown drawn with the `alive` stored at the cut, never X.y sampled where the falling top now is

It draws two instances per cut tree, grouped by kind (one draw per kind with cuts).
- **A level or tilted cut** leaves a stump. The top falls about the cut's low edge from 0° to 85° over 1.6 s (eased
  like gravity), then lies there.
- **An upright cut** (|ny| ≤ 0.3) leaves no stump: both halves of the trunk fall away from the plane, each about its
  own outer foot edge (piece 0 gets a fall angle too).
- A stroke through a lying top or a stump knocks it 2 m along the stroke's normal and, if its second plane is free,
  splits it once more.
- When `MAX_CUT_TREES` is full, the oldest top fades away and its stump moves to the stump list (`MAX_STUMPS = 4096`,
  piece 0 only). Past that, the oldest stump goes.

**Window moves.** `plants.reload(pl)` (plants.js:653-664) rewrites every instance. sword-things then re-applies the
zeroes (`plants.reapplyCuts()`, called at the end of `reload`): it tests each chunk's bounds against the cut trees'
and hidden plants' boxes first, then matches each one's position, shifted, to the new data within 0.5 m, through
the size shadow.

**Coming back.** Reset clears all cut trees, stumps and hidden plants and restores the sizes from the map's data. A
tree or bush whose foot gets rewind ≥ 0.5 for 1 s, or a bloom brush (kind 9) for 2 s, stands whole again: its entry
goes and its size is written back.

**Beyond the drawn trees' reach,** a kerf of half ≥ 1.2 m clears the crowns' paint from afar (X.y = 0, 3.5). A thin
One Line clears no crown, so uncut trees beside it keep theirs.

---------------------------------------------------------------------------------------------------------------------

## 10. Cost, and how the governor sheds it

**Targets** (the phone's judge):
- nothing added while idle
- at most 0.3 ms of GPU while cuts are alive and in view, measured over the **whole main pass**, not the faces alone
- at most 2 ms on the frame of a cut

| part | when it runs | what it costs |
|---|---|---|
| carve pass | frames with cut, release, re-bake, fold or warm work | 2 dispatches over the frame's unique tiles (at most 4096 groups of 8 × 8) + 8 rect copies per rect + one wake; one 60 m cut ≈ 2 rects, a 1500 m line ≈ 12, a whole-map line ≈ 23 (one frame), a whole-window Leveller 16384 tiles (four frames) |
| faces | while pieces are in view | 2 instanced draws (36 and 72 vertices an instance); pixels of slots and caps only; no `frag_depth`, so the early depth test stays on for the whole pass; the land, drawn after, skips the pixels under the lids |
| piece list (CPU) | when the eye moved or the records changed | about 0.1 ms for 100 records (to measure) |
| `floorAt`, `pushOut` (CPU) | every frame while records exist | about 600 calls (3.7), each one bucket read and the few records listed there; the grid is rebuilt only when `gen` changed or the window moved |
| the heal (CPU) | only while a rewind time brush is live | one `timeInto` per record, no garbage (3.9) |
| cut twins | while halves or tree pieces exist | 1 draw per twin with halves; 720-760 triangles a half |
| tree cuts (CPU) | frames with events | chunk-culled; at most 256 new hits a frame; one writeBuffer per changed chunk |
| sword light | while instances live | 1 draw, at most 64 × 64 triangles |
| figure | always | +40 triangles in the existing draw, +4 floats |
| post seam | always | flat lines and no new read (time it with `still-ab.js`) |
| half-plane time | always, in every stage's timeAt | one select and multiply per time brush, only where a time brush exists (`U.more.x`, wgsl/sim.js:260) |
| a time stop alive | 8 s | `mTime` keeps water and marks from resting (sim.js:794-799): count it in the rehearsal, with the default whole-map reach |

If the carve frame passes 2 ms, the queue takes fewer rules or tiles a frame (say so in the notes, with the
numbers).

**The governor's knob** is `'sword'`, in src/core/knobs.js and owned by sword-ground:
- kind `'work'`, 3 levels, level 0, loss [0.6, 2], gain 0.3
- `apply: l => { engine.swordDetail = l; }`
  - level 1: piece length × 2; sword-light afterimages and sparks off; the tip trail every other frame
  - level 2: also every record beyond 1200 m drawn as a hairline only; the flying swords' trails off

It sheds only what is drawn. Cuts themselves, the carve and the things never change with it. no-compile.js walks it
like every knob.

**Measuring** (before the merge; numbers in each package's notes):
- time the whole main pass with 0, 1, 10 and 100 records in view, and with the eye 3 m below the rim inside a 600 m
  Heaven Splitter
- time the carve pass for strokes of 60, 300 and 1500 m, a whole-map line and a whole-window Leveller
- time the stages with and without the half-plane line
- time `floorAt` and the tree cuts on the CPU for a whole-map line
- each through the engine's timer in `tools/tests/sword-cost.js` (phys.cjs)

**The benchmark.**
- The Quick check stays as it is, so builds stay comparable.
- `&benchsword` appends one segment, "the Sword", at the end of the chosen script:
  - 10 realm-I cuts and 2 realm-II cuts are made
  - then a Costs block with parts `['sword']`
- `engine.parts.sword` (default true) switches off faces, sword light and cut twins together. It is **not** added to
  `COST_PARTS` (benchscript.js:207), so the Costs run's lines stay the same.

**Warm-up.** main.js sets `powers.sword.warm = 3` after `powers.reset()` (main.js:224), before the warm-up frames.
`sword.reset` never touches `warm`. Only `engine.frame` runs in those frames (main.js:236), never `powers.update`,
so main.js also counts it down there, after each `engine.frame`:
`powers.sword.warm = Math.max(0, powers.sword.warm - 1);`. In play, `sword.tick` counts it down.
- While it is above 0:
  - the faces draw one piece far away that discards every pixel
  - sword light draws one transparent instance
  - the cut twins and the tree twin draw one discarded instance
  - the carve pass runs once over a rect of 8 × 8 cells, writing its cells unchanged, and does **not** call
    `sim.wake()`, so the warm-up's calibration is not disturbed

Nothing is compiled or created after load. Bind groups are built at load for every schedule and cycle.

---------------------------------------------------------------------------------------------------------------------

## 11. Reset, rewind, bloom and window moves

- **Reset** (the menu, main.js:625):
  - `sim.reset` rewrites every field: carves, scars, troughs and levels are gone.
  - `powers.reset` → `sword.reset`: records, events, pending cuts, stamps, sword-light instances, the ward and
    paths are cleared, and an open rift or stop ends. The chosen realm and ability are kept: they are a choice in the
    interface. `warm` is not touched.
  - `folk.reset` clears bodies, house halves and shot halves; cut houses come back whole.
  - `engine.cuts.reset()` clears the piece list and queued rects.
  - `plants.clearCuts()` restores every instance's size from the map's data and empties `cutTrees`, stumps and the
    hidden plants.
  - main.js calls the last two next to `powers.reset()` (sword-core's line, with optional chaining).
- **Rewind** (the Time power's rewind, or the Time Cut's rewind tap):
  - It fades E.y where it reaches, so the marker and carves go, faces close pixel by pixel, and carved floors rise.
    It draws the layers back toward the built map, so a trough fills again. A level cap goes by its own test when
    the ground rises above it (3.6).
  - The CPU heal (3.9) removes records at 0.97.
  - Cut trees and hidden bushes stand whole again (9.5). Halves fade.
  - Houses already rubble stay rubble, as folk.js keeps damage.
- **Bloom** brings back fuel, and laid and taken grass, on the scar (wgsl/sim.js:1347), and stands cut trees up whole
  (9.5). It does not lower E.y, so slots stay.
- **Window moves:** 3.8 (records and queued rects shift, re-bake over incoming strips) and 9.5 (trees re-zeroed
  after reload).

---------------------------------------------------------------------------------------------------------------------

## 12. The tests that prove it

**Unit (node, no GPU)**

- **`tools/tests/sword.test.mjs`** (new, sword-core):
  - The record layout and flags (`F_RAY` included), `swordSlider` labels at the ends and the middle of each slider,
    and "whole map" from 0.95 (the Leveller's and the Time Cut's too; the Time Cut's default is the whole map).
  - `eventHits` and `eventPlane` on known cases: a vertical line through a capsule, a level plane at 1.1 m, a thing
    standing wholly above a level plane (a hit, with the plane under its feet), a sector edge, an infinite line, an
    `F_RAY` line (no hit behind A), rule 2 inside a wide kerf.
  - `floorAt` inside and outside each kind: in the 4.25 m band of a carved record (the record's floor, never the
    rim), past an end cap (not counted), with heal and with the loose release. The buckets give the same answers as
    the plain loop over all records on 10000 random points. `pushOut`.
  - A press-turn-release with a mock camera makes one record A→B exactly, to 1 cm, for every ability that draws a
    line (Heaven Splitter included: no stretch past A or B). A tap of One Line starts 1 m ahead of the feet; a tap of
    Heaven Splitter or Space Cut, half + 4 m ahead. Bringing the aim back to A cancels. `cancelled` never cuts. The
    realm switch is refused mid-cast.
  - **Never under the feet:** a tap, a whole-map tap, and a whole-map drag whose two ends both lie more than half +
    3 m from the feet but whose line runs through the feet never leave the player's feet within half + 3 m of a
    carved record's slot. (A drag the player starts at their own feet is their own choice, and is not tested.)
  - **The floor's cap:** on a mock map with a 400 m range across the line, Heaven Splitter's `R_A0` is the lowest
    ground on the line less 20 m, and `floorAt` there gives min(rim − 60 m, `R_A0`).
  - **tick runs without the Sword chosen:** make a cut, switch to FIRE, run 60 updates. nEvents is 0 after the first,
    the release event arrives at `born + hold`, a stop ends at 8 s and its pending cuts land.
  - **Time Cut:** two severing strokes during a stop make two pending records; a tap lands both in one frame; a stroke
    on the running side is refused. The stop brush's dx, dz is the normal away from the player.
  - Merge and fold at 512 records (a LEVEL folds with no rule). `shift` moves records and queued rects. `reset`
    empties, and keeps `warm`, the realm and the ability.
  - No allocation per frame, with `--expose-gc`: 600 frames of a held Flying Sword, and 600 frames with 100 records
    under a rewind brush (the heal).
  - After wide-mist-time has merged: a whole-map Time Cut with the player on the running side leaves
    `P.clock.pace` at 1 and `P.clock.look` at 0.
- **`tools/tests/powers.test.mjs`** (sword-core changes these lines only):
  - 3: the import
  - 100: the size line keeps `[1..9]`; the Sword uses its own slider
  - 118: NAMES now has 11
  - 416: `p < 11` where it walks powers
  - 418: the known kinds list stays (no new kind)
  - new: a tapped Sword never blinks (`powers.blink === null`)
  - new: the CPU half-plane time (`timeSide`)
  - new: release a Sword stroke, then select FIRE: `P.active` is −1 and `P.reticle.kind` is FIRE + 1
- **`tools/tests/flight.test.mjs:230-241`**: the Sword button joins the buttons checked 2 px apart on the eight page
  sizes.
- **`tools/touch-test.cjs`**: a new run that taps the Sword button; checks the five ability icons, that realm II's
  buttons 1 to 3 carry the halo, and that its buttons 4 and 5 differ from realm I's 4 and 5 and carry none; checks the
  realm switch; draws a stroke with the pad thumb (the view turns, `hasDir` stays false); draws a stroke whose B lies
  60° right of A with the thumb held at the right edge (the edge turn); rests on the Sword button 0.3 s and lets go
  (no record), passes over it on a long drag (a record); lets go (one record); and leaves (the last power comes
  back).
- **`tools/tests/governor.test.mjs`**, **`lod.test.mjs`**, **`makerect.test.mjs`**, `node --expose-gc
  tools/tests/bench-costs.test.mjs` and `node tools/tests/move-harness.mjs --check` still pass.

**Pictures** (`tools/phys.cjs`, 1204 × 540, prairie, desert and snow; kept small under `notes/sword-<package>/`)

- **`tools/tests/sword-cuts.js`** (sword-ground):
  - A realm-I One Line in grass: close, at 50 m and at 300 m. The hairline from afar.
  - A Heaven Splitter at 600 m and the whole map: the cleft from its rim, from 300 m up, and after a window move.
  - A whole-map line across the desert's north-west range: the range split to its foot, and water pouring in
    without the water step blowing up.
  - A 10 m drawn-only line and a 300 m carved Heaven Splitter across a 30° slope, each seen from the downhill side:
    the uphill wall shows exact.
  - A Crescent through a hillock and a Leveller over a hill, close up: a flat face and a sharp wall.
  - A Bore and a Sky Piercer.
  - A slot under standing water: parted, then closed.
  - A slot in dry sand at 0, 2, 6 and 30 s: the trough is still there at 30 s.
  - The player standing in a carved cleft, seen from the rim: the figure must show.
  - The camera 3 m below the rim inside a 600 m Heaven Splitter, looking along it and up: exact walls, the sky and
    far land through the opening, no black.
  - Two crossing One Lines in the same frame give fields bit-equal to the same two cut in two frames (a field
    compare, not a picture).
  - Rewind closing a cut.
- **`tools/tests/sword-things.js`** (sword-things):
  - A person, a wolf and a house cut by One Line: at the cut, at 0.5 s and at 3 s, with the faces flat and pale.
  - A Crescent through a group of 20 creatures (20 bodies, the tops sliding off) and through a house (the roof slides
    off).
  - A spearman's spear cut by the Ward.
  - Trees cut by a Crescent (stumps with rings, tops falling) and by an upright One Line (both halves fall).
  - A Leveller under a hilltop house and its folk: the house drops onto the shelf as rubble, the folk fall onto it.
  - Folk walking into a cleft and falling in.
  - Iaido: still at 0.4 s, falling at 1 s.
  - A second stroke through a wolf's halves splits them again; through a person's halves it knocks them.
  - `happened` is called once per event and once per ward frame, with the clipped ends for a whole-map line and the
    bisector stroke for a 30° Leveller.
- **`tools/tests/sword-show.js`** (sword-show):
  - Realm I and realm II idle (the sword in the hand, then floating).
  - Each swing kind at its middle, tear and still included, and the super swings at 1.5 ×.
  - The realm-II signature at −0.2 s, 0 and 0.3 s.
  - The Crescent's white arc and the Leveller's gold arc.
  - The rift at 1 s with its seam: the band shears, the sky beyond its ends does not.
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
| 1 | sword-core | ccr-b27f577a-uc4k9k-sword-core | src/game/sword.js (all of it); in src/game/powers.js the Sword hook lines (4), the `timeSide` export and the half-plane factor in `timeAt` (179) and in wide-mist-time's `_clock`; src/ui/touch.js changes; site/index.html Sword CSS; every Sword line in src/main.js (the wiring, the warm-up count, the dust devils' line, the `cloudBase` copy); src/game/camera.js (fovScale, pull); src/audio/sound.js (voices, `sword()`, tap(10)); src/core/bench.js and src/game/benchscript.js (Sword casts, `&benchsword`); tools/tests/sword.test.mjs; the Sword lines of powers.test.mjs, flight.test.mjs, touch-test.cjs |
| 2 | sword-ground | ccr-b27f577a-uc4k9k-sword-ground | src/gpu/cuts.js, src/gpu/wgsl/cuts.js (carve pass, faces); engine.js: cuts construction and load, the cut call after `sim.step`, `cuts.prepare` and `plants.cutTrees` before the main pass, the main-pass order block (515-548) with every Sword hook line in it, `cuts.shift` in `engine.shift`, the `_times` exclusion (431), `sword: true` in engine.parts (56); the GPU half-plane line (wgsl/sim.js:264); one line in `Sim._restore` (`lastKept`, sim.js:667-679); the knob 'sword' in knobs.js; tools/tests/sword-cuts.js, sword-cost.js |
| 3 | sword-show | ccr-b27f577a-uc4k9k-sword-show | src/gpu/figure.js; src/gpu/swordfx.js, src/gpu/wgsl/swordfx.js; src/gpu/wgsl/post.js; engine.js: figUBO (286, 457-459), postUBO (327, 451-455), swordfx construction, load and prepare, the Sword stamps and the half-plane skip in `_cloudEdits` (695-760), `this.cloudBase = base` in `_skyUniforms` (610); tools/tests/sword-show.js |
| 4 | sword-things | ccr-b27f577a-uc4k9k-sword-things | src/game/folk.js: `_sever`, `_bodies`, the floor hook, the `c.gone` line at the top of the creature loop (242), shots cut, cut-house flag, reset of its pools (not the blame logic); src/gpu/folk.js and src/gpu/wgsl/folk.js cut twins (with second planes) and `drawCut`; src/gpu/plants.js cut trees, the size shadow, hidden plants, cut twin, `reapplyCuts`, `clearCuts`, `drawCut`; tools/tests/sword-things.js. Merges after folk-blame. |

**Merge order:** core → ground → show → things, after the round-5 packages that edit the same files (storm,
wide-water-ice, wide-mist-time, bloom, folk-blame).

---------------------------------------------------------------------------------------------------------------------

## 14. Risks for the phone, and what to watch

1. **The half-plane line is in every stage's `timeAt`.** It is flat, but it changes the shape of every hot shader by
   one select. Time the stages before and after. If any stage rises by more than 3 %, move the test so it runs once
   per brush per stage, not per cell.
2. **The faces' discard.** The faces discard only for the dithered fades and the level cap's test. A draw with
   discard may lose its own early depth on some GPUs, but not the rest of the pass, and nothing writes `frag_depth`.
   Measure the whole main pass with 0, 1, 10 and 100 records.
3. **Deep clefts.** A whole-map Heaven Splitter across a range drops E.y by 400-650 m (half-float step 0.5 m there:
   fine for a floor) and pours a lake into a deep slot. Watch the water step (the picture test across the
   north-west range, 12).
4. **The carve frame:** 23 rects × 8 copies for a whole-map line; four frames of 4096 tiles for a whole-window
   Leveller. Target 2 ms. If over, the queue takes fewer rules or tiles a frame.
5. **mTime during a time stop** keeps water and marks awake for 8 s, over the whole map at the default reach.
6. **Pulse slots.** The intent pulse and a ring per strike can take the slot with the least time left from a storm's
   slot (powers.js:155).
7. **wide-mist-time's world clock** must follow the half-plane (3.4): the `timeSide` factor in `_clock`. sword-core
   adds it when it merges after wide-mist-time; the coordinator tells wide-mist-time too.
8. **The cut twins of the folk shaders** are copies of long shaders, so they compile at load (load time, not play).
   Check no-compile.
9. **Inside a carved cleft,** particles, smoke and sword light drawn behind a liner are hidden (3.6). Accepted as
   minor; look at the inside picture.

---------------------------------------------------------------------------------------------------------------------

## 15. Decisions taken against a judge's or a sceptic's proposed answer

- **Compositing.**
  - The owner's judge asked for a stencil test. This design needs none: the faces are drawn before the land as real
    geometry with their own depth, and a depth-only pass (the lids, and the liners inside a carved cleft) closes the
    opening for the land. It handles the player, folk, halves and trees in cuts without redrawing anything and
    without changing the depth format, which is written literally in many pipelines.
  - The phone's judge asked for faces after the land with no depth write and the folk redrawn after them. That
    paints over the player and keeps physical things out of drawn slots.
  - Both judges' requirements are met: everything in a cut shows, there is no stencil, the picture's depth is never
    sampled, and nothing is redrawn.
- **No `frag_depth`** (the build sceptic's b10). Of its two answers, this design takes the first: walls, floors,
  caps and lids are real geometry. Its second, faces at the end of the pass, would shade the land under every cut and
  still hide what stands in it.
- **The eye inside a cleft** (b3). The sceptic proposed front-face culling and a ray started at the eye. With
  geometry faces neither is needed: the walls face inward and so are seen from inside, the lid is culled from below,
  and the liners (3.6) hide the field's own soft trench, which the sceptic did not raise.
- **The loose wall hold.** The owner's judge asked for a hold through X.w. That cannot work: X.w is recomputed every
  run (wgsl/sim.js:1302, 1318). Instead, the loose cells are carved, or lowered into a trough, only when the hold
  ends, and the faces fade then. The rule is the owner's judge's: 3 s and 20 s, the same for drawn and carved cuts.
- **The space cut's world shear** is dropped (6.1). Both judges doubted it, and the phone's judge dropped it.
- **"Rewinds 3 s"** becomes "drawn back toward how it was built for 3 s". The game keeps no history.
- **Water parting** is done by the carve pass's one-shot push into the water's flux F, not by B's two kind-3 pulses.
  It takes no pulse slots and adds no hot-shader line.

---------------------------------------------------------------------------------------------------------------------

## 16. Where each idea came from

| idea | source |
|---|---|
| the Sword, its two realms, five abilities each, super versions, space and time, the interface change, cutting folk | the owner (section 1) |
| CPU records and a per-frame event list, never brushes; records in window metres, shifted and reset with powers | design A; the phone's judge (data); the owner's judge (data) |
| the one-shot carve pass over tiles, other copy then copy back then wake | design A; the ground map (sim.js:486-521); the phone's judge |
| carve only cells ≥ 4.25 m inside, from a kerf of 13 m | design A (4.25 m); the phone's judge (12.75 m) |
| the level bake, exact to the plane | design B; both judges |
| exact faces: walls, mitred ends, floor, strata, the far rim's shadow, strips ≥ 1.5 px (first ray-cast, now real geometry) | design A; the ground map; both judges; the build sceptic (b10) |
| faces before the land as geometry, with a depth-only lid (slanted between the rims) and liners | this synthesis (answering both judges' compositing must-fix); the sceptics (o5, b3, b10) |
| faces fade where water stands, where loose rims pour in, by E.y under rewind | the phone's judge; design A (E.y fade) |
| `floorAt` for the player, the folk and halves; `pushOut` | design A; the owner's judge (folk too) |
| the refined aim at folk, houses, trees and carved ground | the owner's judge (must fix 1); the phone's judge (must fix 6) |
| the gesture: press A, the pad thumb turns the view, release; tap along the view; drag gain by speed; FOV 0.6 ×; cancel back to A or by resting on the button; `cancelled`; the edge turn | the input map; designs A, B, C; the owner's judge (must fix 5); the owner-words sceptic (o8) |
| One Line, Crescent (with B's arc drag), Flying Sword with the Piercing Bore, Iaido Dash | design A; design B (arc drag); the owner's judge |
| Sword Ward cutting shots and charging creatures | design B; the owner's judge (must fixes 5, 7) |
| Heaven Splitter to the whole map, exactly A to B, down to the lowest ground, with a 0.4 s stopped-time hold | design A; design C (the hold); the owner's judge (must fix 4); the owner-words sceptic (o1, o7) |
| Mountain Leveller, its gold ring and dust burst | design A; design B (bake); the owner's judge |
| Ten-Thousand Swords with the Sky Piercer, 150 m | design B; design A (shaft); the owner's judge |
| the Void Rift: black core, post shear, ends as the portal pair, ring at the seal | design C; the show map; both judges |
| the half-plane time stop, pending hairlines landing together, a tap resumes, grey half | all three designs; design C (pending, tap, grey); the things map; the phone's judge |
| the rewind tap healing cuts beyond the aim | design B, corrected (no history) by the phone's judge |
| the realm-II signature: intent, phantom blade, afterimages, bell and thunder, gold rims, the floating sword | design B; the owner's judge |
| the Sword button at 214°, abilities on the arc, the page button as realm switch, hidden dots, slider label, toast | the input map; all three designs; the owner's judge; the build sceptic (b21) |
| realm-II icons 1-3 in gold with a halo, their own icons for 4 and 5; hints for the first three uses | the owner's judge (must fix 10); the owner-words sceptic (o2) |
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
| `tick` and `cast`; the release line; unique tiles; S, X and L bound; the push only in a fresh cut; `floorAt` over the whole slot; taken grass in the kerf; crowns cleared only from 1.2 m; the queue in window metres; buckets and `timeInto`; the size shadow; LEVEL hits `y1 > V_Y`; the warm-up counted in main.js; newer records re-baked into kept strips | the build sceptic (b1, b4, b2, b6, b7, b8, b9, b11, b12, b13, b14, b20, b22) |
| the level cap and walls; the slanted lid; the trough; the floor's cap; the edge turn and the resting cancel; severing strokes; `FX_ARC` and realm-II poses; the folk door's true shapes; halves by the plane's lie; clouds and dust devils; the Leveller to the whole map; the seam's band; pieces cut again | the owner-words sceptic (o4, o5, o6, o7, o8, o9, o3, o10, o11, o12, o13, o14, o15) |

---------------------------------------------------------------------------------------------------------------------

## 17. Every "must fix", answered

**The owner's judge**

| # | must fix | answer |
|---|---|---|
| 1 | the cut misses what the crosshair is on | `sword.aimAt` tests folk capsules, house boxes, trunks and carved ground (3.7) |
| 2 | the player, folk and halves must show inside a cut | geometry faces before the land, a depth-only lid and liners; the land fails in the opening; it holds with the eye inside a cleft too (3.6, 15) |
| 3 | folk fall in too | the folk's ground and the halves use `sword.floorAt`; `pushOut` (3.7, 9.1) |
| 4 | the strongest move reaches the whole map | Heaven Splitter: 4 m → 1500 m → the whole map, infinite line, split down to the lowest ground it crosses, re-baked after moves (5, 3.8) |
| 5 | holding the cut steady | drag gain 0.3 to 1 by speed; the edge turn; FOV 0.6 ×; preview of length, depth and height; cancel back to A or by resting on the button; `cancelled` (4) |
| 6 | portals only close | two half rims slide apart and fold shut; one end cut kills that end (5.11) |
| 7 | shots in flight | cut by any stroke, the ward and the parry (9.1) |
| 8 | one rule for loose faces | 3 s and 20 s, then pour in; wet sand, glass, rock and ice hold; drawn and carved alike (3.5, 3.6) |
| 9 | nothing heals before Reset unless rewound | paths merged, then the oldest folded into the fields (3.10) |
| 10 | learnable on the phone | ten icons; realm-II icons 1-3 in gold with a halo, 4 and 5 their own; the same gestures; hints for the first three uses (7) |
| 11 | the swing must read on the stand-in figure | a pose per ability, the trunk twist, the tip trail (8.1, 8.2) |

**The phone's judge**

| # | must fix | answer |
|---|---|---|
| 1 | compositing | 3.6, 15 |
| 2 | carve threshold | carve from 13 m, cells ≥ 4.25 m inside; narrower cuts are drawn only (3.5) |
| 3 | brush kinds and slots | no new kind; at most 2 pulses per stroke; cuts never as brushes (3.4) |
| 4 | window moves | re-bake over incoming strips, except kept ones that hold no newer record; faces fade where the carve is lost (3.8) |
| 5 | trees on reset and reload | re-zeroed after reload; restored on Reset, rewind and bloom (9.5) |
| 6 | aim | min(solidAt, floorAt) and object hits (3.7) |
| 7 | time-cut tint and cost | excluded from `_times`, `_cloudEdits` and wide-mist-time's world clock and tint (`timeSide`); post-seam grey; mTime counted (3.4, 10) |
| 8 | costs | targets, timings, warm-up, knob (10) |
| 9 | half-float E | tolerances in tests (3.5, 12) |
| 10 | merges | hook lines only in shared files; merge after the round-5 packages (13) |
| 11 | folk door timing | `_sever` is inside `folk.update` (9.1) |

---------------------------------------------------------------------------------------------------------------------

## 18. Every sceptic's finding, answered

Each finding was checked against the code and the owner's words. All were right in substance. Two (b3, b10) are
answered by a different fix from the one proposed, for the reasons in section 15. "Head" means the shared head in
sword-common.txt.

**The owner-words sceptic**

| # | finding | answer, and where |
|---|---|---|
| o1 | Heaven Splitter stretched past A and B; its taps ran under the player's feet | A drag cuts exactly A→B; taps start half + 4 m ahead; a whole-map tap is `F_RAY`; a whole-map drag whose run would pass the feet is `F_RAY` from the near end; tested (3.1, 3.3, 3.5, 5, 12; head: `F_RAY`, `segDist` ends) |
| o2 | Space Cut and Time Cut showed realm I's icons with the "super" halo | their own icons; the halo (`tc-super`) only on realm II's 1 to 3; touch-test checks it (1, 7, 12) |
| o3 | realm II had no poses; Crescent's arc could not be drawn | realm II plays its realm-I swing at 1.5 ×, the blade flies to the hand; `SWING_TEAR` and `SWING_STILL` for 4 and 5; `FX_ARC` for Crescent and Leveller; One Line's slash under the phantom blade (5, 8.1, 8.2, 8.5; head) |
| o4 | level cuts drew no exact face or wall | LEVEL records draw an exact cap and walls; the bake reaches 2.2 m past the edge; pictures close up (3.5, 3.6, 12) |
| o5 | the flat lid at the higher rim lost the uphill wall on slopes | the lid is the slanted face between the two rims, raised by any bulge; a slope picture (3.6, 12) |
| o6 | a realm-I cut in dry sand or snow left no trace | at its release a drawn-only LINE or SHAFT lowers the loose layers along it into a trough that stays; sword-core emits `E_RELEASE` for every LINE and SHAFT, drawn-only ones included (3.5, 3.6, 5.11, 12) |
| o7 | the cleft followed the terrain and did not split a mountain | floor = min(rim − 60 m, Ylow − 20 m), carried in `R_A0`; a picture across the north-west range (3.1, 3.5, 3.6, 3.7, 5, 12, 14) |
| o8 | the pad thumb could hardly turn right or down; the button cancel lay on the drag's path | the edge turn; the cancel needs a 0.3 s rest on the button, which turns red (4, 7, 12) |
| o9 | Time Cut was the Time power's stop and rewind again | severing strokes: with a stop alive, the Time Cut's own strokes make pending cuts that a tap lands together (5, 6.2, 12) |
| o10 | the door got A-B for infinite lines, a full disc for a sector, nothing for the ward | the clipped line; a bisector stroke for a sector under 180°; once per ward frame (9.1, 12) |
| o11 | how halves come apart was defined only for a tilted plane | by the plane's lie: level slides the top off, upright topples both apart; houses' roofs slide off a level cut; an upright cut fells both halves of a tree (9.1, 9.5, 5.11) |
| o12 | only Heaven Splitter reached the clouds; dust devils were not cut | the swath, the rift and a Leveller at cloud height burn too; a narrow line stamp asked of clouds-new; a cut ends a dust devil (5.11, 8.6) |
| o13 | the Leveller stopped at 400 m while page-1 powers reach the whole map | 10 m to 1500 m, then the whole map, spread over frames by the queue (5, 10; head `SLIDERS`). The slider table is a fixed number (sword-common.txt 7), so it is changed here, before any package starts |
| o14 | the seam sheared and greyed the whole screen | the shear is a band along the rift between its ends; the grey keeps the half, and the Time Cut's default reach is the whole map so all of it is stopped (3.11, 6.1, 6.2, 8.3; head `SLIDERS`) |
| o15 | a second stroke through a piece did nothing | a stroke knocks any piece apart; animals' halves, house halves, shot pieces and tree pieces carry a second plane and split once more; people's halves cannot (all 16 attributes used), and the notes tell the owner (5.11, 9.1, 9.2, 9.5, 3.11) |

**The build sceptic**

| # | finding | answer, and where |
|---|---|---|
| b1 | events were emptied only while the Sword was chosen | `sword.tick` runs every frame at powers.js:383-384; `sword.cast` reads the gesture; tested (3.2, 4, 12; sword-common.txt 2) |
| b2 | overlapping rects raced on the same texels | the frame's tiles are unique, each with a 64-bit mask of its rules, applied in order in one invocation; a crossing test (3.5, 12) |
| b3 | the faces failed with the eye inside a cleft | answered with geometry: walls face inward and are seen from inside, the lid is culled from below, and liners hide the field's own soft trench (which the sceptic did not raise); a picture and a timing from inside (3.6, 10, 12, 15) |
| b4 | the release guard left `active` at 10 | `if (c.released && i === SWORD) { this.active = -1; this.charge = 0; }` beside the guard; tested (4, 12) |
| b5 | wide-mist-time's `_clock` would freeze the whole world's clock | `timeSide` in `_clock` too; the coordinator's line is changed (3.4, 4, 14; sword-common.txt 6) |
| b6 | the carve read fields it did not bind; the push was not idempotent | both pipelines read H, G, E, L, V, S, X, D, F and tGround (10 of 16); the push only in a fresh cut, once a cell a frame (3.5) |
| b7 | `floorAt` stood bodies at rim height in the uncarved band | anywhere in the slot `floorAt` gives the record's floor; the carve's inset is for the simulation only. Also corrected: the slot ends at its end caps, not in a round end (3.7) |
| b8 | grass and bushes stood across drawn slots | E.w = 1 (taken) in a kerf of half ≥ 0.6 m; bushes in a kerf are hidden (3.5, 9.5) |
| b9 | zeroing X.y stripped uncut crowns; the falling top drew shrunken | X.y = 0 only in a kerf of half ≥ 1.2 m; the twin uses the crown life stored at the cut (3.5, 9.5) |
| b10 | `frag_depth` turns off the Adreno's early depth for the rest of the pass | no `frag_depth`: the faces are real geometry (2, 3.6, 10, 14, 15) |
| b11 | the queue did not move with the window | rects wait in window metres, moved and dropped by `shift`, made cells only when taken (3.5, 3.8) |
| b12 | `floorAt` cost about 150 000 tests a frame; the heal made garbage | 32 m buckets rebuilt on `gen`; `timeInto` with one scratch object, only while a rewind brush is live; `sword.timeAt` for the halves; counted (3.7, 3.9, 9.1, 10) |
| b13 | one writeBuffer per tree flooded the queue | a CPU size shadow, one upload per changed chunk, at most 256 new hits a frame, bounds-first reapply (9.5, 10) |
| b14 | things wholly above a level shelf were not hit | head: LEVEL hits when `y1 > V_Y`, and the plane lies under such a thing; creatures fall onto the shelf, houses drop as rubble, trees ride the field down. They are dropped, not removed, because what is cut away is the ground under them (3.3, 9.1, 9.5) |
| b15 | "wholly inside" in the text, "centre inside" in the head | the text says the head's rule (3.3) |
| b16 | laid grass does not stand up by itself | corrected: it stays laid until bloom or rewind (5.11) |
| b17 | the cloud stamps' round robin skipped stamps, and kind 16 ignored the half-plane | the round robin advances only on painting frames; at most 4 of the 12 places; the kind-16 branch skips half-plane brushes (8.6) |
| b18 | a creature cut this frame ran `_creature` once more | one line at the top of the creature loop (9.1, 13) |
| b19 | the 24-body pool had no overflow rule | a new body takes the oldest slot; past 24 in a frame, the nearest 24 get bodies; a test with 20 creatures (9.1, 12) |
| b20 | `warm` never counted down in the warm-up frames; the warm carve woke the simulation | main.js counts it down after each warm-up frame; the warm carve does not wake (3.5, 10; sword-common.txt 2, 5) |
| b21 | the Sword button's gap was 9.0 px, not 9.9 | moved to 214°, radius 142 s: at least 10.3 px from every arc button at s = 0.8 (7) |
| b22 | kept strips skipped records made after they were kept | a kept strip is re-baked for every record born after its keep time, from one line in `Sim._restore` (3.8) |

**Found in the revision, raised by neither sceptic**
- Inside a carved cleft, the field's own soft trench (4.25 m inside the walls) stood in front of the exact walls, and
  its floor fought the drawn floor: the liners (3.6).
- A round core would carve 3.25 m past each end cap: the core is a box (3.5).
- The walls of a joined path left gaps or overlaps at the joints: mitres (3.1, 3.6).
- A re-bake must never carve loose cells (sand that poured in since would vanish), and the trough is made only at
  the release, so a re-bake cannot deepen it (3.5).
