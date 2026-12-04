# cloud-marks: the powers leave lasting marks on the clouds

Branch `ccr-b27f577a-uc4k9k-cloud-marks`, from 43c405f (the first version, on the development branch).

The idea comes from **[Bonkahe/SunshineClouds2](https://github.com/Bonkahe/SunshineClouds2)** (MIT,
(c) 2025 David House): its signed effectors and its painted mask, made lasting. **Only the ideas were used.** Nothing
from that repository was downloaded, run or copied; the code is our own WGSL (see `tools/workflows/cloud-repos.md`).

## What the player sees
- **Heat** held at full burns a hole in the clouds over it: an obvious gap of 1-1.5 km, lumpy and billowy at the
  rim (the shape noise carves the edge as the cover thins). It forms in 1-3 s of full heat (0.8 a second at the
  middle). A crush or a slam clears the cloud the same way; the black hole swallows 1.6 km round it.
- **A lift** (and a gather, wide rain, a called storm) heaps cloud up: in clear sky a white cumulus grows, taller
  than the fair-weather heaps (up to about 1.5 km); over a deck the deck's flat top breaks into heaps. The cloud's
  **base does not move** (the deck's own base is kept: `deckB`), so the cloud-height question (afar-1) is untouched.
- **Time turned back** heals marks fast (1.5 a second at the middle: a full hole is gone in about 2 s).
- Marks drift with the clouds (they are laid in world metres after the clouds' drift), stay where they are in the
  world when the window moves, heal by themselves over about two minutes (a full mark: 131 s to nothing; a half one
  98 s), and the clouds' shadow on the land follows them (the shadow pass reads the same map). The menu's Reset
  clears them.
- Nothing shows of a mark's copy (the map repeats every 32768 m, as the weather map does): marks fade out between
  13 and 15.5 km from the eye.

Pictures (top: before, bottom: after; 1204 x 540, shrunk), `notes/cloud-marks/`:
`prairie-heat-hole-from-ground.jpg`, `prairie-heat-hole-300m.jpg`, `prairie-lift-heap-300m.jpg` (a lift 3.5 km
ahead, seen from 300 m: a new white heap), `desert-heat.jpg` (the small heaps over the heat are gone),
`snow-heat.jpg` (the gap in the valley's cloud widens).

## What changed (on top of 43c405f)
- **The painting pass paints only the box marked since the map was last empty** (`cloudEdit.box`, map metres,
  unwrapped about its middle; split where the map wraps into at most 2 x 2 scissored rectangles), and copies only
  those back. Outside the box the map is empty and stays so; when a painting leaves the map empty the box is
  dropped. `tools/tests/cloud-edits.js` checks that nothing is marked outside it.
- **The march's two nearer light steps reuse the sample's own mark read** (`cloudEdHold`, `cloudEdReuse`): they
  are within about 130 m of the sample, and a mark's rim ramps over hundreds of metres. The third (about 500 m out)
  reads its own.
- **Gathered cloud heaps up** (`cloudAtW`): its thickness rises toward 1500 m x (0.4 + 0.6 cover), the deck share is
  cut by 0.85 x gather, kept within the layer's top (only where gathered: elsewhere every number is as before).
  The base uses the deck share before the cut.
- **Lumpy rims**: the paint pass stretches each stamp's radius by 0.75-1.25 from value noise fixed to the map
  (cells of 420 and 170 m, which repeat with it), so a hole is not a round disc and two holes are not alike.
- Heat burns at 0.8 a second (was 0.5: a hole took about 5 s), rewind heals at 1.5 x strength (was 0.6: it could
  not undo a hole in reasonable time; the test's rewind check failed).
- Tests: `tools/tests/cloud-edits.js` (box checks added), `tools/tests/cloud-marks-view.js` (new: before/after
  pictures of a burn, gather or slam, from the ground and at 300 m; the stamp is moved where wanted and painted
  faster so the test is short), `tools/tests/no-compile.js` (heat and a lift mark the clouds before the knob walk,
  so the painting pass and the marked march run at every level).

## Costs (true on any device)
| | before (43c405f) | now |
|---|---|---|
| idle (no marks) | 0 reads, no pass, no copy | the same: the march and the shadow test a uniform flag before any read; the CPU loops over 8 brushes and returns |
| extra reads per march sample, marks live | 1 + one per light step (up to 3) = up to 4 | 1 + 1 (the third light step) = 2; 1 at the phone's 2 light steps |
| shadow pass, marks live | +1 read per sample (8 per re-marched texel) | the same |
| painting pass fragments | 262 144 per painting | the box: a 40 m heat ~ 24 x 24 = 576; a lift beside it ~ 28 x 28; the black hole ~ 56 x 56 |
| copy | 1 MiB per painting | the box: 2.3 KB for one heat mark |
| how often | every frame while a power acts on the clouds, every other frame while marks only heal, never while empty | the same |
Draw calls: 1 per painted rectangle (1, at most 4 at the map's wrap). Garbage: none per frame (spans in preallocated
Int32Arrays, the four copy descriptors made at load).

## Checks run
- `tools/tests/cloud-edits.js` (prairie, 1204 x 540): see the report.
- `tools/tests/cloud-marks-view.js`: prairie burn (two directions) and gather (near and 3.5 km), desert burn, snow
  burn; looked at.
- Unit tests, `move-harness --check`, place-change, no-compile with powers, the three rehearsals: see the report.

## Not done
- Optional task 5 (steam or smoke reaching the cloud base leaving a lasting puff): the simulation's air box lives on
  the GPU and the CPU does not know when vapour reaches the base, so a stamp from it would need either a read-back
  (the folk probe could carry it) or the painting pass running every frame (a cost at idle). Left for later.

## Risks and what to check when merging
- `src/gpu/wgsl/clouds.js` `cloudAtW`: `deck` now means the deck share after gathering; `deckB` is the one for the
  base. Anyone touching the base line must keep `deckB` there (the cloud-height rule).
- `src/gpu/engine.js`: `_cloudEdits`, `_editStampAt`, `_editSpans`, the painting in the frame's encoder, `resetSky`.
  Conflict-prone with any package touching the clouds' encode block or `_skyUniforms` (r[51]).
- The software GPU shows the pictures; the phone's cost of the march while marks are live is only estimated (one 2D
  read of an rg16float texture per sample, two for lit samples at 3 light steps).
