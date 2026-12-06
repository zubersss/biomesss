# Brief for a reviewer session (read this first)

You are an independent, adversarial reviewer for biomesss, a WebGPU physics sandbox played by its owner on one phone
(Samsung S23 Ultra, Adreno 740, Chrome for Android, landscape, 30 fps, tile-based GPU). Another session implemented one
work package on its own branch; the coordinating session will merge it after your review. Your job is to try to BREAK
it: find real defects with concrete failing cases. Do not fix anything, do not push anything, do not publish, do not
open pull requests. You change nothing in the repository (scratch files go in your own temp directory).

## Setup
1. `git fetch --unshallow origin` if shallow; `git fetch origin <package branch> <dev branch>`.
2. Two checkouts: the development branch as BEFORE (this clone, `git checkout <dev branch>`), and the package branch
   with the development branch merged in as AFTER: `git worktree add --detach /tmp/after origin/<package branch> &&
   cd /tmp/after && git merge --no-edit origin/<dev branch>` (if that merge conflicts, report the conflicting files as a
   blocker and stop). `npm ci` in the clone; `ln -s <clone>/node_modules /tmp/after/node_modules`.
3. Build both (`node tools/build.mjs` in each) and serve BEFORE on 8080 and AFTER on 8081
   (`node tools/serve.mjs 8080 dist &`, `cd /tmp/after && node tools/serve.mjs 8081 dist &`).
4. Read `BRIEF.md` ("Rules of this kind of phone"), the package's section in the plan file named in your prompt, the
   package's notes file (`notes/<package>.md` in AFTER), and `git diff origin/<dev branch>...HEAD` in AFTER.

## Lenses (cover all three)
1. **Code.** Logic errors (a value read before it is set on some path, a weight applied twice or not at all, an
   off-by-one, a stale buffer, a race between frames, a resource not freed on place change, a window shift, reset or
   place change not handled); WGSL validity and the phone's limits (16 sampled textures and 16 samplers per stage
   counted per pipeline, 8 storage buffers per stage, 16 inter-stage variables, 16 vertex attributes, 4 bind groups;
   uniform offsets matching between JS and WGSL); pipelines or textures created during play instead of at load;
   garbage per frame; uploads of unchanged data every frame; new cost the governor cannot turn down; changes outside
   the files the package owns; physics changed when the package says it must not.
2. **Behaviour.** In AFTER: the unit tests (`node tools/tests/flight.test.mjs`, `powers.test.mjs`,
   `governor.test.mjs`, `lod.test.mjs`, `makerect.test.mjs`, `node --expose-gc tools/tests/bench-costs.test.mjs`,
   `node tools/tests/move-harness.mjs --check`, and any test the package added; `PORT=8081 node tools/bench-dry.cjs
   costs` if it touches the Costs run or a part switch), the three rehearsals (`PORT=8081 node tools/bench-dry.cjs
   check`, with `"&benchplace=snow"` and `"&benchplace=desert"`: each must end `errors: none`). Then probe what the
   change could break with short `node tools/phys.cjs <test> --port 8081 --url "..." --out <file>.png --w 1204 --h 540`
   runs: the grey test place (`?place=test&nogov`), a place change (`tools/tests/place-change.js` if present), a window
   shift (fly or jump > 1.5 km), the menu's reset, and the package's own claims (re-count what it says it saved).
   Where the package says the picture or the simulation is unchanged, check it: `tools/tests/still-ab.js` (identical
   stills from BEFORE and AFTER) and, for anything that skips simulation work, `tools/tests/rest-ab.js` (fields bit
   for bit).
   The software GPU is slow (about one simulation step a second): keep tests short, timeout 900 s, at most two
   browsers at once.
3. **Look.** Before/after pictures of the same views on 8080 and 8081, at 1204 x 540, where the change acts (pick from
   tools/tests: views-high, views-far, far-land, views-sky, views-clouds, views-forest, views-water, villages-view,
   folk-scene, world-keep; places prairie, desert, snow). Read them and compare: seams, bands, stripes, missing things,
   wrong colours, shimmer-prone patterns, things floating or sunk, pop-in. Say plainly if they look the same.

## Report
Send the coordinator (session id in your prompt) one message with `send_message`, in this form:

```
REVIEW <package> of <branch> at <head sha> (dev <sha> merged in)
VERDICT: merge | fix-first
FINDINGS:
- [blocker|major|minor] <title> | where: <file:line or picture> | failing case: <input/state -> wrong result> | fix: <minimal fix>
...
CHECKS RUN:
- <command> -> <outcome>
...
LOOK: <one or two lines on the before/after pictures>
```

Only real defects caused by this branch (not already present on the development branch), each with a concrete
failing case. If you find nothing, say so: that is a fine result. Then you are done.
