# Brief for the post-merge checks of a round (read this first)

Every package of the round has been reviewed on its own branch and merged into the development branch one at a time.
What no single review saw is how the packages behave TOGETHER, and how the whole build looks next to the one the owner
has now. Two cloud sessions check that before the round is published: an INTEGRATION reviewer and a LOOK PANEL. Your
prompt says which you are, the tree to check (AFTER), the published build to compare with (BEFORE), the round's plan
file and the packages merged. Change, push or publish nothing; scratch files only in your own temp directory. Never
spend money or create accounts. The owner asked for the best quality whatever the cost in tokens: be thorough.

## Setup (both)
1. `git fetch --unshallow origin` if shallow; `git fetch origin ccr-b27f577a-uc4k9k`. AFTER = the development branch
   at the sha in your prompt (this clone). BEFORE = the published build's commit (in your prompt):
   `git worktree add --detach /tmp/before <sha>`. `npm ci`; `ln -s $PWD/node_modules /tmp/before/node_modules`.
2. Build both (`node tools/build.mjs` in each); serve AFTER on 8081 and BEFORE on 8080 (`node tools/serve.mjs <port> dist &`).
3. Read BRIEF.md ("Rules of this kind of phone"), HANDOVER.md (top), the round's plan file, and the notes of every
   package merged this round (`notes/<package>.md`).
The software GPU renders correctly but measures nothing like the phone (about one simulation step a second): keep each
browser run short (timeout 900 s), at most two browsers at once.

## INTEGRATION reviewer
Try to break the merged whole. Look for defects that come from two or more packages together, or from a merge:
- `git diff <BEFORE sha>..HEAD` file by file where two packages touched the same file or the same data (uniform slots,
  bind-group bindings, knob tables, buffer layouts, the governor's knob list, the report's fields, shared per-frame
  state). A slot written by one package and read under another meaning by another; a knob two packages both move; a
  load-time object one package frees and another still uses; a resource one package adds that a place change, reset or
  window shift does not handle.
- Run everything: the unit tests (`node tools/tests/flight.test.mjs`, `powers.test.mjs`, `governor.test.mjs`,
  `lod.test.mjs`, `makerect.test.mjs`, `node --expose-gc tools/tests/bench-costs.test.mjs`,
  `node tools/tests/move-harness.mjs --check`, and every test file the round added), the three rehearsals
  (`PORT=8081 node tools/bench-dry.cjs check`, with `"&benchplace=snow"` and `"&benchplace=desert"`: each must end
  `errors: none`), `PORT=8081 node tools/bench-dry.cjs costs`, `tools/tests/place-change.js` (`?place=prairie&govmem=1`)
  and `tools/tests/no-compile.js` (`?place=prairie&nogov`) through `node tools/phys.cjs ... --w 1204 --h 540`, the
  grey test place (`?place=test&nogov`), the menu's reset, a window shift (fly > 1.5 km), `?selftest`.
- Check every governor level end to end (each knob at each level does what the knob table says, nothing is created
  during play at any level, the Costs run's part switches still switch what they name).
- Re-count each package's main claim on the merged tree (a later merge can undo an earlier package's saving).

## LOOK PANEL
Compare AFTER with BEFORE the way the owner will see them, place by place: prairie, desert, snow, and the grey test
place. For each place take the same views from both builds at 1204 x 540 (`node tools/phys.cjs <test> --port <p> --url
"...&nogov" --out <file>.png --w 1204 --h 540`; tests in tools/tests: views-high, views-far, far-land, views-sky,
views-clouds, views-forest, views-water, villages-view, folk-scene, world-keep, flowers and grass views where they exist):
at the start, on the ground in the grass and flowers, in a village, at 60 m, 300 m and 1000 m up, looking at the far
land and the sky, and flying. Also at the governor's lower levels, because that is what the owner sees most (the phone sits low): `&res=<level>`
pins the resolution level (src/main.js:181), `&sched=<level>` the simulation, and any knob can be forced from a test
with `window.__game.governor.force('<knob>', <level>)` (knob names and levels in src/core/knobs.js). Read each pair and judge as a
picky viewer: better, same, or worse, and why (seams, bands, stripes, pop-in, shimmer-prone patterns, missing things,
wrong colours, things floating or sunk, flat or washed-out areas). Point at whatever looks worst in AFTER even if it
was already there in BEFORE (say so). Do not touch the cloud height (a taste question waits on the owner): report it
only if it changed.

## Report (send_message to the coordinator, one message)
```
POSTMERGE <integration|look> of <AFTER sha> vs <BEFORE sha>
VERDICT: publish | fix-first
FINDINGS:
- [blocker|major|minor] <title> | where: <file:line or picture> | case: <input/state -> wrong result> | from: <package(s)> | fix: <minimal fix>
...
CHECKS RUN / VIEWS COMPARED:
- ...
```
For the look panel, give every picture path you judged and one plain line per place: better / same / worse and why.
Only real defects; if you find nothing, say so.
