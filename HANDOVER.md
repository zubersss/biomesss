# Handover (2026-12-03, from the session that built builds 1-222)

Read this first, then NOTES.md (the full design record). This file says what is in flight and what to do next.

## The project and the owner
- biomesss: a WebGPU physics sandbox (powers acting on living worlds), played by the owner on a Samsung S23 Ultra,
  Chrome for Android, landscape, touch, 30 fps target. Live at https://zubersss.github.io/biomesss/ (build number
  on screen). Latest published: **build 222** (the ten sessions' work: the view from afar and from high up, dense
  clouds you can fly into, villages placed across the world and seen from afar, better people and animals; on top of
  build 134's villages, people and animals that react to the powers).
- The owner is not a programmer. Decide technical things yourself; ask the owner only about money, accounts,
  asset rights or taste. Never spend money or create accounts without asking.
- After each publish, send the owner a short checkpoint: the link; what's new; three things to try; what to paste
  back (the Quick check report from the in-game menu); known problems. Plain words, no jargon.

## Branches and publishing
- Development branch: `ccr-d59877e4-vnyh0i` (everything is merged here). Commit and push there.
- Publish with `bash tools/publish.sh` (builds and pushes dist/ to gh-pages; the owner approved this for
  publishing). Commit first: it refuses a dirty tree. Pages takes a minute or two; check the live page shows the
  new build number.
- No pull requests unless the owner asks. Don't push to other branches (except gh-pages through publish.sh).

## IN FLIGHT: make room on the phone, then better looks (owner, 2026-12-03 ~08:40 UTC)
The owner asked: "Use ultracode to run 10 agents or whatever the perfect order and architecture setup that
optimizes the performance and quality to the best". Then they pasted the phone's Quick check of build 222 (now in
NOTES.md "Quick check, build 222"; raw text in `tools/workflows/phone-222.txt`), and then said: **"After the agents
are done pause, don't start the cloud sessions; the work will be transferred to another session; pass a handover
to it."** So the next session (you) starts the implementation.

What the phone says, in one line: 30 fps only with everything at its floor (sharpness 0.75 MP of a 3 MP screen 92 %
of the time), **17.4 ms of work at full clock against a ceiling of 8-11** (build 44: 10.8), picture pass 11.2 ms at
full clock (build 44: 6.9 at the same size), simulation ~4.2, 43 hitches (the window moving while flying: 57-104 ms
of page work; the far view while flying at 300 m; the start view). **Performance comes first**: every ms saved goes
straight back into sharpness. The Quick check's per-part table is broken (it times finish time, which moves with
the clock: negative savings) and leaves out clouds, far land, far light, far groves, folk and villages.

The architecture chosen (ultracode, so multi-agent):
1. **Audit -> verify -> plan** as two Workflow runs in the old container (read-only agents; at most 2 at a time
   there, 4 CPUs): `tools/workflows/audit-and-plan.js` (8 lenses: ground cost, vegetation cost, sky cost, folk CPU/GPU,
   governor/limits/integration, merge correctness, quality from afar with pictures, quality near with pictures;
   a sceptic per lens tries to refute each finding; then planner -> critic -> final plan of up to 10 work packages
   with disjoint files, acceptance checks and a merge order) and `tools/workflows/phone-report.js` (4 lenses from
   the phone report: picture pass attribution since build 44, page work and window-move hitches, simulation cost,
   measuring and the governor; each with a sceptic). The planner gets the phone report and the phone lenses'
   findings (`args: {phone, extra}`).
   **DONE (11:40 UTC): the results and the final plan are in `AUDIT-222.md`** (readable) and `tools/workflows/*.json`
   (full text of every finding by id). 127 findings, 11 refuted by the sceptics; 10 packages: measure, governor,
   window-move, terrain-mesh, ground-far, ground-paint, sky, folk, vegetation, sim-cost; 33 deferred with reasons.
   The planner's honest outcome: this round ends the overload and the flight hitches (work at the floor from ~14.5 to
   ~7.6-11 ms); sharpness rises to ~1.0-1.4 MP on the ground at best and stays near the floor flying high at worst; a
   second wave is planned from the first trustworthy Quick check (package `measure`). Tell the owner exactly that.
   Three taste questions went to the owner with the handover message (warmer phone for sharper picture; what to give
   up first when flying high; cloud height): look for their answers in the conversation; `governor` keeps CAP_COOL
   at 11 until they answer.
2. **NEXT: implement in 10 parallel cloud sessions** (their own containers, so real parallelism; a container
   can only run 2 workflow agents and 2 browsers): `create_session` from `ccr-d59877e4-vnyh0i` with `outcome_branch`
   `ccr-d59877e4-vnyh0i-<package>`, one per package of AUDIT-222.md. Prompt each with: the project in two lines; "read
   HANDOVER.md, NOTES.md 'Quick check, build 222', and AUDIT-222.md: your package `<name>` and the contracts C1-C7 in
   the rationale; the full text of your findings is in tools/workflows/*.json by id (use the sceptic's better_fix where
   given)"; change only the files/lines your package owns; keep the look unless the package says otherwise; run its
   acceptance checks plus the unit tests and `bench-dry check` on all three places (must end "errors: none"); take
   before/after pictures of what you touch; write `notes/<name>.md` (what changed, before/after numbers and pictures,
   risks, what the owner should look for); commit and push only to your branch; never publish or touch gh-pages; no
   pull requests; ask the owner nothing (put taste questions in the notes); before reporting merge
   `ccr-d59877e4-vnyh0i` into your branch, rebuild and rerun the tests; then `send_message` the coordinating session
   (give your session id) with branch, head commit, summary, numbers and risks. The `depends_on` lists are merge order
   and contracts, so all ten can start at once; the coordinator merges in the plan's order.
3. **Before each merge, an adversarial review** of the branch diff (a Workflow: reviewers try to break it: shader
   validity, other places, the grey test place, window shifts, governor, phone limits). Merge one at a time in the
   plan's order, build, unit tests.
4. **Full regression** (Testing, below), fold the notes files into NOTES.md, publish, checkpoint the owner, and ask
   for a new Quick check (it should now show sharpness above the floor).

Since build 222 (not yet published): `cb36f30` the phone notes; `d121e83` the clouds session's last commit
(98f45ab: no bands round the eye on near clouds, finer near steps; cost-neutral), which build 222 lacked.

## Done: ten cloud sessions (2026-12-03 ~06:00-08:40 UTC), all merged
The owner asked: "Spend 10 agents to refine how things look from further up in the sky and adding dense clouds
and better village placement and characters and animations but mostly how much better things look from a distance"
(and to use other sessions). Ten Claude cloud sessions were started from `ccr-d59877e4-vnyh0i` at 9e521b3, one
area each. Each pushes only to its own branch, writes `notes/<area>.md`, does not publish, and was told to
message the coordinating session `session_01XG1DZ5MJv2pKy4j7GKba5H` when done (if that session is gone, rely on
the branches and notes files instead).

| area | session | branch | files it owns |
|---|---|---|---|
| far-land (**merged** 895a44b) | session_01XG1DZ35AFpeT5y3Df6mJh8 | ccr-d59877e4-vnyh0i-far-land | painted.js far functions (farHeight, worldAt, landAt, worldBlend, far materials), terrainlod.js, wgsl/terrain.js |
| far-light (**merged** 64ffd8a) | session_01XG1DZ3cXA1PdanwXoQdtrF | ccr-d59877e4-vnyh0i-far-light | new src/gpu/farlight.js + WGSL, engine.js hook-up, a few lines of far light in painted.js |
| air (**merged** e95c2a3) | session_01XG1DZ7d4G87FyNTi9M3Jug | ccr-d59877e4-vnyh0i-air | common.js air functions (skyBase, skyColor, timeTint, airAmt, airColor, airBetween, fogBanks), post.js |
| clouds (**merged** 8587507) | session_01XG1DZ4E6obH3HuhwuyEdRd | ccr-d59877e4-vnyh0i-clouds | wgsl/clouds.js, cloudnoise.js, common.js cloud functions, engine.js sky uniforms/cloud passes |
| forests (**merged**) | session_01XG1DZ6bdR9RKwbEwTX7nCq | ccr-d59877e4-vnyh0i-forests | plants.js (+ shaders), painted.js crown wash and grass/flower-from-afar |
| water (**merged** b0178fc) | session_01XG1DZ3CM7K8WrQBEo3YPF4 | ccr-d59877e4-vnyh0i-water | painted.js "---- water" section, far water colour |
| places (**merged** ff594e9) | session_01XG1DZ5GiM4UJFofzusUDRD | ccr-d59877e4-vnyh0i-places | src/world/places/*-world.js, snow world parts, stream.js packWorld, region.js |
| villages (**merged** 13f1b56) | session_01XG1DZ36FjUX3qC3aFpLAbo | ccr-d59877e4-vnyh0i-villages | game/folk.js planning/layout (_plan, _homeSpot, _flatDry, _villages, _wake, _sleep), HOUSES + far villages in gpu/folk.js, wgsl/folk.js |
| people (**merged** 2df956a) | session_01XG1DZ35gm4sVgWFhDxGNcX | ccr-d59877e4-vnyh0i-people | PEOPLE/MARKS + people tables in gpu/folk.js, wgsl/folk.js; people animation in game/folk.js |
| animals (**merged**) | session_01XG1DZ5arFwxfu13VjY1RBD | ccr-d59877e4-vnyh0i-animals | BEASTS/SMALL + animal tables; _herd/_roam/_bird/gait in game/folk.js |

All ten are merged into `ccr-d59877e4-vnyh0i` and published (see the top of this file for the build). Their notes
are folded into NOTES.md ("The view from afar, dense clouds, villages, people and animals"), with the merge notes
that matter later (the coarse world's water number is now a shore code; far land has made-up relief, so things
standing on it use `landAt`/`LAND_WGSL`; terrain binding 21 is far light's). The session branches can be left as
they are. To start more parallel sessions the same way: create_session from this branch with an `outcome_branch`
of its own per area, each told which files it owns and to merge this branch into its own before reporting.

## Testing (this cloud container)
- Build: `node tools/build.mjs`. Serve: `node tools/serve.mjs 8080 dist &` (the rig expects a server on 8080).
- Pictures: `node tools/phys.cjs tools/tests/<test>.js --url "?place=prairie&nogov" --out <dir>/x.png --w 1204 --h 540`.
  The software GPU is slow (about one simulation step a second): keep tests under ~250 steps, timeout 900 s, at
  most two browsers at once on this 4-core machine.
- Unit: `node tools/tests/flight.test.mjs`, `node tools/tests/powers.test.mjs`, `node tools/tests/governor.test.mjs`.
- Regression pictures/behaviour: `world-keep.js` (?place=prairie), `folk-act.js`, `folk-scene.js` (?views=calm,mist,fire,fight,storm,above),
  `views-high.js`, `views-clouds.js`, `views-<place>.js`.
- Quick check rehearsal: `node tools/bench-dry.cjs check` (and `"&benchplace=snow"` / `desert`): must end "errors: none".

## Not yet known / backlog
- The phone measured build 222 (see IN FLIGHT above and NOTES.md): far over budget, sharpness at its floor. In this
  container's rehearsal triangles rose ~25% over build 134 (prairie 656k -> 820k, far groves and far land).
- Taste question put to the owner with build 222: clouds are now low enough to fly into (prairie base ~860 m, snow
  decks over the start), so from ~1000 m you can be inside a cloud. If they want clearer high views, raise the base in
  engine.js `_skyUniforms` (see NOTES.md, Dense clouds).
- The desert's home village is by the oasis (190 m from the start); its nearest other village is ~8 km off, so the
  desert Quick check can end with "0 villages awake".
- The owner said the 21.5 km world size was "cool"; an offer to double it is open (they haven't answered).
- Older backlog: snow slope scallops, the desert plateau's plainness, sound/polish, a 15-minute soak test.
