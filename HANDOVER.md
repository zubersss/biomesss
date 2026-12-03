# Handover (2026-12-03, from the session that built builds 1-134)

Read this first, then NOTES.md (the full design record). This file says what is in flight and what to do next.

## The project and the owner
- biomesss: a WebGPU physics sandbox (powers acting on living worlds), played by the owner on a Samsung S23 Ultra,
  Chrome for Android, landscape, touch, 30 fps target. Live at https://zubersss.github.io/biomesss/ (build number
  on screen). Latest published: **build 134** (villages, people and animals that react to the powers; the new
  clouds and sky; 21.5 km worlds).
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

## In flight: ten cloud sessions (started 2026-12-03 ~06:00 UTC)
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

**How to tell which are done:** `git ls-remote origin 'refs/heads/ccr-d59877e4-vnyh0i-*'` lists pushed branches;
a finished one has `notes/<area>.md` (`git fetch origin <branch> && git show FETCH_HEAD:notes/<area>.md`). The
get_session tool (status_bucket) works with the IDs above; send_message can nudge a session that stalled.

**How to merge** (into `ccr-d59877e4-vnyh0i`, one at a time, as each finishes):
1. `git fetch origin <branch> && git merge --no-edit FETCH_HEAD`. Read its notes file first.
2. Conflict hotspots: `src/gpu/wgsl/painted.js` (far-land, far-light, water, forests), `src/gpu/wgsl/common.js`
   (air vs clouds), `src/gpu/engine.js` (clouds, far-light, villages), `src/gpu/folk.js`, `src/gpu/wgsl/folk.js`,
   `src/game/folk.js` (villages, people, animals: fill() especially). Keep both sides' intent.
3. After each merge: `node tools/build.mjs`, the unit tests below, and a picture or two of what it changed.
4. A sensible order: places, far-land, far-light, air, clouds, water, forests, villages, people, animals (the
   world data first, then what shades it, then what stands on it).
5. When all are in: fold the `notes/*.md` files into NOTES.md as a new section ("The view from afar, dense clouds,
   villages, people and animals (2026-12-03 ...)") and remove `notes/`; full regression; publish; checkpoint the
   owner (mention: ten sessions worked on it; what to try from high up and at distance; dense clouds; villages
   seen from afar; better people and animals).
If a session's work makes things worse or costs too much, leave it out (or take the good part) and say so.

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
- Nothing of builds 120-134 has been measured on the phone yet (villages, people, animals, new clouds). Ask the
  owner for the Quick check report; it now has a "folk at the end" line.
- The owner said the 21.5 km world size was "cool"; an offer to double it is open (they haven't answered).
- Older backlog: snow slope scallops, the desert plateau's plainness, sound/polish, a 15-minute soak test.
