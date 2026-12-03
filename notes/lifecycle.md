# Package `lifecycle` (round 2, robustness): notes

Findings: sim-8, integration-1, integration-5, integration-7, sim-4, sim-3 (step 1), integration-4, integration-6.
Frame time: unchanged. Look: unchanged (still-ab, 13 views on prairie, desert and snow: pixel-identical to base except
the build-number label).

## What changed

1. **Place change frees the old place first** (sim-8; `src/main.js` play, the place-change block). Before
   `loadMap`: the frame loop stops (`playing = false`), the governor saves its levels (moved up from just before
   `new Governor`), the stream is destroyed, `engine.destroy()` runs, and `engine`, `map`, `folk`, `governor` are
   set to null, `powers.setMap(null)`. I checked every use between there and the new objects: `setPlace`, `around`
   and `camera` read only the new map; the GPU error handler already tolerates null `engine`/`governor`; the frame
   loop checks `playing`; the old engine's read-backs (timer, probe, census, cover, folk) map buffers that
   `destroy()` has destroyed, so they reject and do nothing. The menu's Reset now does nothing while no engine
   exists (`act === 'reset' && engine`).
2. **Engine.destroy** (integration-1): the cloud textures part was already done on the dev branch; added dropping
   the CPU references (`map`, `sim`, `plants`, `flowers`, `folk` = null).
3. **Sim.destroy** (sim-8): destroys its own query set by name (the sweep only catches textures and buffers), clears
   `kept`, `_keep`, `_ahead` and `map`. **WorldStream.destroy** drops `spare` (the 48 MB double buffer), `job`,
   `next` and `prepared`.
4. **Leak check** (integration-5; `tools/tests/place-change.js`): wraps `createTexture`, `createBuffer`,
   `createQuerySet` and each object's `destroy`, tags each with a generation bumped at each `g.play`, and fails on
   any object of an older generation still alive after a change, except an explicit allow-list (an unlabelled
   MAP_READ buffer: the software presenter's read-back in device.js). Now visits prairie -> desert -> test -> snow
   -> prairie (the 5th visit so snow's engine is checked too; the first engine was made before the wrap). Reports,
   per change, whether the old map/engine/governor were still held while "Building the land" showed, the old place's
   array bytes, and live GPU MB; then one real window move and what it made. `?selftest` puts back the old
   Engine.destroy (cloud textures left alive) and passes only if the leak is caught.
5. **Reset under a storm** (integration-7): `Engine.resetSky()` (the coordinator added it) is called from the reset
   branch. I took pictures with and without its `cloudPrev = null` and **removed that line**: started afresh, the
   history shows the start-up grain on the first frames after Reset; kept, the frame is smooth and the old storm
   left in it fades within about 4 frames (mean luminance difference between the two in the sky: 4.1, 2.6, 1.6, 0.9
   over frames 1-4). Pictures: `notes/lifecycle/reset-history.jpg` (first frame after Reset; top: fresh history,
   bottom: kept), `notes/lifecycle/reset-storm.jpg` (storm, then frames 1, 2, 4 after Reset, history kept). New test
   `tools/tests/reset-storm.js` (`?freshhist` for the other variant).
6. **Warm-up** (sim-4): `WorldStream.warm(map)` runs `movePlants` three times (a step along x, z, back x) on the
   home window's plants, the window's plants standing in for a tile (movePlants only reads its inputs);
   `Sim.warmMove()` builds one `_rect` strip piece per field and still for a move along x and one along z, from the
   live map, never written to the GPU. 40-140 ms in node. **The game does not call them** (coordinator's decision
   after review): by the numbers below they save about 2 ms once (the first move's prepare frame) and would add
   roughly 0.1-0.5 s to every world's loading on the phone. Only move-harness.mjs calls them, after `sim.load`
   (`--nowarm` skips them), where they steady the first moves' numbers.
7. **Move copy timing** (sim-3 step 1): where the device has `timestamp-query`, `_loadMove` makes a 4-stamp query set
   with a resolve and a read buffer (worlds only). `Sim.shift` stamps an empty compute pass before and after enc1's
   copies (shifted) and enc2's copies (back), resolves in enc2 and maps the result after submit into
   `sim.moveCopyMs = [shifted, back]` (ms), `sim.moveCopySeq++`. A move whose last read-back is still pending is not
   timed. `followWindow` marks `move copies: X ms shifted, Y ms back` when the sequence changes. The copies are
   unchanged. The harness's mock offers the feature, makes up stamps (3 and 5 ms) and checks the path.
8. **util.js comment** (integration-6): says the device asks for 10 storage buffers, 8 storage textures, up to 24
   sampled, while layouts are held to 8 and 4.
9. **NOTES.md** (integration-4): already corrected by the coordinator (line 104 clock, 16 of 16 textures, cloud base,
   resolve weight, sizes, inline "round 1:" notes); nothing left to do.

## Numbers

**Old place held while the new land is built** (place-change.js, 1204x540, software GPU):

| change | old place's map arrays | base: old map / engine / governor held | this branch |
|---|---|---|---|
| prairie -> desert | 50.8 MB | yes / yes / yes | no / no / no |
| desert -> test | 48.4 MB | yes / yes / yes | no / no / no |
| test -> snow | 42.2 MB | yes / yes / yes | no / no / no |
| snow -> prairie | 52.8 MB | yes / yes / yes | no / no / no |

On top of the map, base kept the stream's 48 MB spare set (after a window move) and up to 53 MB of kept pieces
reachable during the build; this branch frees them too. `performance.memory` in the test browser is rounded to a
constant (131 MB every reading), so the peak itself cannot be measured here: the table is reachability.

**GPU objects**: 0 leaked over 4 changes on this branch, 0 on base too (the coordinator's integration-1 fix is
already on the dev branch, so the "fails on base" acceptance item no longer applies as written; the self-test shows
the check catches that very leak: 6 objects, 7.37 MB: clouds a/b, cloud shape/detail/weather/blue noise). The GPU
peak does not overlap either way (the old engine was destroyed before `new Engine` already), so the "25 MB lower GPU
peak" of the plan came from integration-1 and is already in build 324. One real window move makes 0 textures, 0
query sets and 1 buffer ('plants places', 0.35 MB, the plants' reload; it replaces the old one).

**Reset under a storm** (reset-storm.js): storm[3] 0.988 before, 0 on the first frame after Reset; the full-shadow
flag r[55] is 1 on that frame and 0 on every later one. ok.

**Move harness** (`node tools/tests/move-harness.mjs`, quiet container, prairie, medians of 8 runs of 4 moves):

| | first move's prepare frame | 2nd | 3rd | first move frame |
|---|---|---|---|---|
| no warm-up | 6.8 ms | 4.4 | 5.1 | 6.6 |
| warm-up | 4.6 ms | 4.5 | 4.7 | 7.8 |

So the warm-up (harness only; not in the game) takes about 2 ms off the first prepare frame and nothing measurable elsewhere; the first move frame
is no better (within noise, possibly the warm-up's garbage collected then). It does not remove all of sim-4: what
is left of the prepare frame's first-call cost (about 3 ms over the warm 1.2 ms of `movePlants` in node) comes back
**on every move with new tiles** (`--trace-deopt`: V8 recompiles `movePlants`' per-call closures each time new
sources arrive), so it is not a cold start and no warm-up can remove it. I tried `movePlants` with the closures
written as plain loops (byte-identical output): it was slower (4 ms on every call), so not done. That stays with the
deferred sim-4 slicing. `--check`: byte-exact over 12 moves; 12 of 12 moves read back their copy timing; 4 time
stamps and 1 resolve per move frame; 0 textures and 0 sync pipelines made during moves.

## For the owner's next Quick check

Nothing to see in the picture. In the report's hitch list a window move now has a second line a few frames later,
`move copies: X ms shifted, Y ms back`: the phone's own GPU time for the move's copies. That number decides the
deferred sim-3 flip (worth it if X + Y is several ms). After Reset during a storm the storm's tower and shadow are
gone at once.

## Risks

- A late callback of the old engine touching `engine`/`map` while they are null: checked (all read-backs map
  destroyed buffers and reject). The menu's Reset is guarded.
- The timestamp passes add two empty compute passes per encoder on a move frame (only then), and one 32-byte map.
  Without `timestamp-query` nothing changes.

## For the coordinator when merging

- main.js: my hunks are the place-change block (around old 163-191; it removes the old `if (engine)
  engine.destroy()` line and the `if (governor) governor.saveLevels()` line next to `governor = new Governor(`, which
  gov-knobs' line 199 edit sits near), 6 lines at the top of `followWindow`, and the reset line (`&& engine`). (The
  warm-up block after `jumpTo` was removed after review.)
- engine.js: `destroy()` and one line out of `resetSky()` (the coordinator allowed it).
- sim.js: `_loadMove` (query set, after `_moveRes`), `warmMove` right after `_loadMove`, `shift` (stamps), `destroy`.
- Interfaces: `WorldStream.warm(map)`, `Sim.warmMove()`, `sim.moveCopyMs` / `sim.moveCopySeq`, event `move copies`.
- On the merged tree: run place-change.js (must be ok with leaked 0: any package's object left alive after a change
  fails it, by label), `?selftest`, reset-storm.js, and gov-knobs' no-compile.js (not on the dev branch when I
  merged; see the report).
