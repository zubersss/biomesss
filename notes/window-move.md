# Package `window-move` (round 1, performance): notes

Branch `ccr-b27f577a-uc4k9k-window-move`, from `ccr-b27f577a-uc4k9k` at 08a1da8. Findings cpu-1, cpu-2, cpu-3
(`tools/workflows/phone-findings.md`, phone-cpu-1..3).

## What changed, and why

The phone's report showed window moves of 57-104 ms of page work on one frame. In node with a mock GPU the move
frame cost 45-57 ms warm and 65-110 ms cold here, with makeRect's per-cell closures about 70% of it and
stream.move's 50 MB of memmove most of the rest. All of that work is now either faster or done ahead of the move,
a couple of ms per frame. The move frame itself only swaps array references and uploads bytes that are already
built.

1. **`sim.makeRect`: one plain loop per field** (`src/gpu/sim.js`, `_rect`). There are no closures, the arrays are
   hoisted, and the 32-bit floats are read as their bits through a cached `Uint32Array` view. They are turned into
   16-bit floats by `h16`, the same integer code as `toHalf`. `b / 255` comes from a 256-entry table, and
   `Math.round(255 * Math.min(1, x))` becomes `x >= 1 ? 255 : x > 0 ? (x * 255 + 0.5) | 0 : Math.round(255 * x)`
   (it is exact, see the test). The `makeRect(name, fn, depth, r)` and `writeRect` signatures are unchanged.
   `makeRect` calls `_rect(this.map, ...)`, and `_rect` can also read another map of the window's size.
   `tools/tests/makerect.test.mjs` compares it byte for byte against the old code (embedded verbatim) and passes:
   756 cases, 239 MB. It covers every field and picture, whole-window and strip rectangles in both directions on
   both axes, odd rectangles, the prairie and snow home windows, and made-up data with NaN, -0, negatives, values
   above 1, tiny values, huge values and missing optional arrays. A deliberately wrong rounding makes it fail.
2. **Everything a move needs is made at load** (`sim._loadMove()`, called from one new line right after
   `this.reset()` in `load`). This covers the 'particles move', 'changes' and 'house fuel' pipelines, made with
   `createComputePipelineAsync` in parallel and awaited before load returns ('house fuel' keeps layout 'auto' and
   still uses `getBindGroupLayout(0)` when its bind group is made). It also makes the three scratch pictures, one per
   format of the stills, in `this.scratch` (so `engine.shift`'s `sim.scratch['rgba8unorm']` still works), and
   shiftUBO plus the census and fuel buffers and atlases in `this._moveRes`. The same objects keep their old names on
   the Sim, so today's `destroy()` still frees the fuel and census ones. `grep -n 'createComputePipeline(' src/gpu/sim.js`
   finds nothing. In a browser run on the prairie, `sim.scratch` = [r32float, rgba8unorm, rgba16float] and
   `sim._moveRes` = [shiftUBO, cBuf, cRead, cUBO, fuelTex, fuelTexL, fuelBuf, fuelBufL], with all three pipelines
   present, at 0 moves.
3. **The work is spread over the frames before the move** (cpu-2 and the plan's task 7). The harness showed that the
   plain loops alone still leave about 26-29 ms on the move frame, far above "a few ms". So after `stream.prepare`,
   `followWindow` now spends up to `AHEAD_MS = 2` ms of page work per frame on two jobs before it moves. The order is
   ready, prepare, the jobs, then one frame that does nothing more, then keepReady (the census and the copy of the
   changed pieces about to leave), then the move. So the snapshot of what the player changed is still taken a
   frame or two before the move, as before, and the move never shares a frame with ahead work:
   - `stream.ahead(map, x0, z0, until)` builds the window's arrays as they will be after the move, in back buffers
     (`stream.next`): ground, layers, soil, paint, ice, bloom, bloomKind, tall, damp, then cover. Each band of rows
     is about 0.5 MB: the rows that stay are copied shifted from the map, and the incoming cells are copied from the
     tiles. Cover comes last, worked out from the new layers and ice where the tiles come in, exactly as move() did.
     On the move frame, `stream.move` swaps the references in `map`, and the old arrays become the spares for the
     next move. If no finished job matches, it moves the arrays the old way. Every reader fetches `map.X` afresh
     (I grepped `src/`: folk, flowers, engine, main and sim only keep local copies inside a call), so swapping is
     safe.
   - `sim.shiftAhead(stream.next, dx, dz, until)` works out the bytes of every strip the move brings in, in pieces
     of at most 32k cells, from `stream.next`. `sim.shift` uses them only if the map then holds exactly those arrays
     (identity check), the move is the same, and the world was not reset since. Otherwise it calls makeRect as
     before. Writes go in the same order as before, and `_restore` (KEEP) still writes after the strips.
   `tools/tests/move-harness.mjs --check` compares every move with the old way, all at once, byte for byte: every
   map array, every strip written to the GPU, and flowers' grown blocks. Every other move also abandons a job first
   and reuses its half-built arrays. Result: identical.
4. **`this.wake?.()`** at the end of `shift`, `_restore`, `writeRect` and `addFuel`.
5. **`flowers.shift` moves the blocks in place**: rows with `copyWithin`, in the order that never reads a row already
   written, and no new array. It goes from 0.47 to 0.05 ms, checked identical by the harness.

`engine.shift` is unchanged. The ground-kinds strips are 0.5 MB and cost little.

## Review round 1 (code lens), fixed

1. The kept-piece snapshot was taken 15-40 frames before the move, because keepReady came before the jobs. Changes
   made in that gap to leaving pieces would have been lost. keepReady now comes last (see 3 above).
2. The last ahead slice could run on the move frame. The frame that finishes the jobs now returns
   (`followWindow.ahead` holds the finished move's key), so the move is always on a later frame.
3. The scratch pictures (16 MB) are now made at load only for a world. Elsewhere the window never moves, and
   `shift()` still makes any missing one itself. On `?place=test`, `sim.scratch` is empty after load. I chose
   **not** to free them in my own code: freeing needs `destroy()`, which sim-tiles owns. sim-tiles' sweep must cover
   `this.scratch`, `this._moveRes` and `shiftUBO` (16 bytes, still made everywhere: it is tiny, and the census and
   fuel objects are needed on any place with folk).
4. Nothing of mine is at module scope any more in sim.js or main.js. The helpers are statics next to `_rect`
   (`Sim._bitsOf`, `Sim._h16`, `Sim._byteHalves`, with their caches `Sim._bits` and `Sim._b255`). The array list is
   inside `_isMap`. `AHEAD_MS` is a local of `followWindow`. Speed is unchanged: best-of-40 per strip, the sum over
   L, H, S, orig, L0 and V was 8.4-8.6 ms both ways.

The container was restarted between the rounds and the new one is slower and noisier. On it, the base build
measured 55-57 ms on a warm move frame (max 84-86) and 66-71 ms on the first move. This branch measured 4.3-5.1 ms
warm (max 8.6-10.9) and 8-14 ms cold. Frames ahead: median 2.1 ms, 99th percentile 4.2-5.5. The table below is from
the first container.

## Numbers (node, mock GPU, prairie, 12 moves E/W/S/N, `node tools/tests/move-harness.mjs`)

The mock's writeTexture copies the bytes, as Chrome's page does into shared memory. This container's CPU is about
2-4x faster than the phone's page thread.

| | before (08a1da8) | after |
|---|---|---|
| move frame, warm mean (max) | 45-57 ms (71-87) | **3.4-3.5 ms (5.3)** |
| move frame, cold first move | 65-110 ms | **6.5-10 ms** |
| makeRect on the move frame | 31-40 ms | 0 (done ahead) |
| makeRect for one move, all of it (`--noahead`) | 31-40 ms | 13-15 ms |
| stream.move | 11-15 ms | 0.05 ms (swap) |
| flowers.shift | 0.47 ms | 0.05 ms |
| writeRect (the 15.78 MB copy) | 1-1.6 ms | 1.5 ms (unchanged) |
| frames ahead of the move | none | about 14 frames: median 2.1 ms, 90% 2.6, 99% 4.0, max 4.5 |
| prepare frame (movePlants, not touched) | mean 3.1, max 6-8 ms | mean 2.6-2.9, max 7-8 ms |
| textures made / sync pipelines on the first move | 3 scratch, 'particles move' | none, none |
| sync pipelines in play | 'particles move', 'changes', 'house fuel' | none |
| move frame GPU calls | 24 writeTexture, 15.78 MB, 48 copies, 4 submits | 75 writeTexture (pieces), 15.78 MB, 48 copies, 4 submits |

With `--noahead` (nothing worked out ahead: the fallback) the move frame is 26-29 ms warm.

## Pictures

`world-walk.js` and `world-keep.js` on the prairie, at 1204x540, were run with the commit before and with this branch.
- world-keep: the same result before and after. The burnt patch and the pond are kept and restored (char 230.32,
  water 427.9 both times, restored 2, ok).
- world-walk: the fields agree with the map exactly after the move (`most: 0`) before and after. The picture before
  the move matches a second run of the old build pixel for pixel. The pictures after the moves differ from the old
  build by less than two runs of the old build differ from each other (the clouds and the moment of the move depend
  on wall-clock time). Ground area, mean per-pixel difference: old vs old 1.02 / 2.73, old vs new 0.18 / 1.23.
  `notes/window-move/walk-after2-before-vs-after.jpg` (top: old build, bottom: this branch) shows the same view.

## What the owner's next Quick check should show

The "window moved to ... (N ms)" events (main.js times stream.move + engine.shift and the rest of the move frame)
should fall from 57-104 ms to roughly 7-15 ms. There should be no page-work hitch near a move over about 15 ms
beyond the GPU's own. A move happens about 1 s later than before (20-40 frames of about 2-4 ms each on the phone),
which a player cannot see: the window moves when the player is a step (384 m) from its middle, 1.1 km from its edge.

## Not done, and why

- **The prepare frame** (2.6-2.9 ms mean, up to 8 ms here, perhaps 5-25 ms on the phone) is `movePlants`, which
  the plan says not to touch. It is now the largest single frame of a move. Slicing movePlants by kind across
  frames would be the next step (the plants owner's call).
- **Staging the strips on the GPU ahead of the move** (cpu-1's full fix) would remove the last 1.5 ms (15.78 MB
  writeTexture copy, of which about 4 MB is zeros for A, F, E, M, cover) from the move frame. It costs about 16 MB of
  GPU memory for staging. I left it out: the copy is small next to what is left.
- **makeRect's total** is 13-15 ms per move in node, not the plan's "at most 7". It no longer lands on the move frame
  (0 ms there), and each piece is about 0.3-0.7 ms. The remaining cost is the float to half conversion itself
  (S, with its temperature per cell, and L0 are the largest).
- **rest-ab.js** (the plan's window-shift scenario) does not exist on this branch: sim-tiles adds it. Run it after
  merging.

## Risks

- **Memory:** the spare set of map arrays holds about 48 MB more CPU memory for good on the prairie, from the first
  move. The strip bytes (about 16 MB) are held for the frames between the jobs and the move. The scratch pictures
  (16 MB GPU) now exist from load instead of from the first move.
- **Latency:** a move waits for the jobs (about 14 frames in node, perhaps 20-40 on the phone). A change of target
  mid-job restarts it, and the half-built arrays are reused. `keepReady`, `ready` and `prepare` still gate first,
  as before.
- **Byte-exactness** is proven by the two tests above. One deliberate difference: if a tile ever lacked an array
  the window has, the ahead path writes zeros where the old path left whatever was there. That never happens
  today: all views of a place have the same arrays.
- `AHEAD_MS` is a fixed constant (2 ms), not a governor knob. It adds no cost: it is the move frame's own work,
  spread out and reduced.

## For the coordinator when merging

- **sim.js, conflict-prone with sim-tiles:** the one new line `await this._loadMove();` right after `this.reset();`
  at the end of `load`. The new `_loadMove()` sits just before `shift()`. Inside my ranges are makeRect/_rect,
  writeRect (wake), shift, `_strips`, `_shiftList`, `_aheadKey`, `_isMap`, `shiftAhead`, `_shiftParticles`,
  `_census1`, `_restore` (wake) and `addFuel`, plus the statics `_bitsOf`, `_h16` and `_byteHalves` next to `_rect`.
  Nothing is added at module scope. sim-tiles' new `destroy()` should sweep `this.scratch`,
  `this._moveRes` and `shiftUBO` as the plan says. Until then today's destroy frees the census and fuel objects (old
  names kept) but, as before, not the scratch pictures or shiftUBO.
- **wake:** called as `this.wake?.()`, so it works with or without sim-tiles.
- **main.js:** only `followWindow` (its comment above it changed too).
- **stream.js:** `move` (swap or old path), new `ahead`, `_jobKey`, `_newJob` and `_aheadBand`. `prepare` and
  `movePlants` are untouched.
- **flowers.js:** only `shift()`. engine.js: untouched.
- After merging, run `node tools/tests/makerect.test.mjs`, `node tools/tests/move-harness.mjs --check` and
  world-walk / world-keep on the prairie. If sim-tiles changes which fields exist, `--check` still covers them: it
  takes the list from `sim._shiftList`.
