# Brief for a parallel work session (read this first)

You are one of several Claude cloud sessions working at the same time on biomesss, a WebGPU physics sandbox played
by its owner on one phone (Samsung S23 Ultra, Chrome for Android, landscape, touch, 30 fps). A coordinating session
started you, gave you one work package, and will review and merge your branch. The owner is not a programmer and is
not watching you: decide every technical question yourself, and do not ask the owner anything.

## Start
1. `git fetch --unshallow origin` if the clone is shallow (the build number counts commits).
2. Read `HANDOVER.md`, `BRIEF.md` (the phone's rules: "Rules of this kind of phone"), the plan file named in your
   prompt (your package and everyone else's, so you know who owns what), and the parts of `NOTES.md` your package
   needs. The findings your package addresses are described in full in the file your prompt names
   (`tools/workflows/phone-findings.md` for the phone report's findings; the audit file for the others).
3. `npm ci`, `node tools/build.mjs`, `node tools/serve.mjs 8080 dist &`.

## Rules
- **Push only to your own branch** (the one in your prompt). Never push to the development branch or any other
  branch, never run `tools/publish.sh`, never open a pull request.
- **Change only the files and functions your package owns.** If you find you must change something another package
  owns, make the smallest change possible, say so prominently in your notes file and in your report, and keep it
  separate in its own commit.
- **Keep the look**, unless your package is a quality fix: take before/after pictures at the phone's shape (1204 x 540)
  of the views your change touches, in the places it touches (prairie, desert, snow, and the grey test place
  `?place=test` if it is affected), and look at them.
- **No phone cost without a governor knob** (knobs in `src/core/knobs.js`). Phone rules from BRIEF.md: at most 16
  textures per fragment shader (the terrain already reads 16 of 16: new ground data goes in a storage buffer or a
  texture already bound);
  no shader compiles, texture uploads or mip generation during play (create pipelines and textures while loading);
  no garbage per frame in hot loops; never leave the main picture and come back within a frame; never sample the depth
  of the picture being drawn; no reserved GLSL words as names; explicit precision. Errors are shown on screen in plain
  words.
- The physics must not change unless your package says so; a simulation may get coarser, it may not freeze.

## Testing (in your container; it measures no phone timings)
- Build: `node tools/build.mjs`. Serve: `node tools/serve.mjs 8080 dist &` (another port for a second copy:
  `node tools/serve.mjs 8081 <dir>`; `tools/phys.cjs --port 8081`, `PORT=8081 node tools/bench-dry.cjs check`).
- Pictures: `node tools/phys.cjs tools/tests/<test>.js --url "?place=prairie&nogov&views=a,b" --out <dir>/x.png --w 1204 --h 540`.
  The software GPU is slow (about one simulation step a second): keep a test under ~250 steps, timeout 900 s, at most
  two browsers at once.
- Unit: `node tools/tests/flight.test.mjs`, `powers.test.mjs`, `governor.test.mjs`, `lod.test.mjs`, `makerect.test.mjs`,
  `node --expose-gc tools/tests/bench-costs.test.mjs`, `node tools/tests/move-harness.mjs --check` (window moves).
- A/B: `tools/tests/still-ab.js` draws identical still pictures from two builds (serve the old one on another port);
  `tools/tests/rest-ab.js` compares the simulation's fields bit for bit (for anything that skips simulation work).
- Costs: `node tools/bench-dry.cjs costs` runs the Costs run's part switches; every part line must be there.
- Rehearsal: `node tools/bench-dry.cjs check`, and with `"&benchplace=snow"` and `"&benchplace=desert"`: each must end
  `errors: none`.
- Count what is true on any device: passes, draw calls, triangles, ground pieces, texture reads per pixel, encoder
  calls, bytes allocated per frame, ms of a CPU job in node with a mock GPU. Report before/after numbers.

## Finish
1. Write `notes/<package>.md`: what changed and why, before/after counts and pictures (keep any committed pictures
   few and small, under `notes/<package>/`), what the owner's next Quick check should show, risks, and exactly what
   the coordinator must check when merging (conflict-prone spots, interfaces with other packages).
2. Merge the development branch into yours (`git fetch origin <dev branch> && git merge FETCH_HEAD`), resolve any
   conflicts, rebuild, re-run the unit tests and the three rehearsals, push.
3. Report to the coordinating session with the `send_message` tool (session id in your prompt): your branch, head
   commit, a few lines on what changed with the numbers, what you could not finish, and the risks. If the message
   cannot be sent, the coordinator watches the branches; make sure everything is pushed.
4. Stay available: the coordinator will send you an adversarial review of your branch; fix what it confirms, push,
   and report again. Then you are done.
