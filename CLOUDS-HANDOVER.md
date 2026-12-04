> **WITHDRAWN (2026-12-04 ~17:05 UTC).** The owner took this handover back: "Forget the handover actually you continue
> working on the clouds". Claude (the coordinator) keeps the clouds. Any other agent: do not work from this file, and do
> not push a `clouds-antigravity` branch. Kept only as a record of the cloud system's layout.

# Clouds handover (for the agent taking over the clouds: Gemini in Antigravity)

Written 2026-12-04 by the coordinator, the agent that runs this project and merges and publishes it. Read the whole
file before you change anything. Then read BRIEF.md (the project brief), notes/clouds-new.md (how the new clouds
were built and measured) and the headers at the top of src/gpu/wgsl/clouds.js and src/gpu/wgsl/cloudbody.js.

## 1. Your job, in one paragraph

biomesss is a WebGPU physics sandbox. The owner plays it on one phone: a Samsung S23 Ultra (Adreno 740), Chrome for
Android, in landscape, at 30 fps. The new cloud system was published today in build 674
(https://zubersss.github.io/biomesss/). Your job is to **finish and upgrade the clouds, and nothing else**. Another
agent (the coordinator) is working at the same time on the powers (the Space portals, the Sword and others) in other
files, so staying inside your scope is what keeps the two of you from breaking each other's work. The owner is not a
programmer. Decide technical things yourself. Ask the owner only about money, accounts, asset rights or taste (how
something should look).

The owner's own words about the clouds:
- "get rid of these clouds as a whole ... find a better match closer to the ground with actual density and reactions
  I also do want it to react to the powers as well"
- Today: the clouds are "my main focus atm", and they are "an important one for me".

## 2. Scope: what you may touch

**Yours (change freely):**
- `src/gpu/wgsl/clouds.js`: the march, the history (resolve), the shadow map and the marks pass.
- `src/gpu/wgsl/cloudbody.js`: the seed map and the cloud body volume.
- `src/gpu/cloudseeds.js`, `src/gpu/cloudground.js`, `src/gpu/cloudnoise.js`.
- `tools/tests/cloud-*.js`, `tools/tests/views-clouds.js`, `tools/tests/reset-storm.js`, `tools/tests/cloud-box.test.mjs`,
  and new tests of your own named `tools/tests/cloud-*.js`.
- `notes/clouds-antigravity.md` (your notes) and `notes/clouds-antigravity/` (a handful of small .jpg pictures).

**Shared files: only the cloud parts named here, nothing else in them:**
- `src/gpu/engine.js`:
  - the methods `_skyUniforms`, `_cloudBody`, `cloudCut`, `resetSky`, `_cloudEdits`, `_cloudGroundAt` and `_skyPowers`;
  - the cloud lines in the constructor and in `load` (fields named `cloud*`, `_cloud*`, `skyFx`, `_driftV`, `_volShift`,
    `_volFresh`);
  - the cloud passes where the frame is drawn (the passes labelled 'clouds', 'cloud history', 'cloud body march',
    'cloud body shadow', 'cloud edits').
- `src/gpu/sim.js`: the 'cloud seeds' and 'cloud body' stage declarations, the `CV`/`CM` fields and `cloudParamBuf`,
  `cloudSeedBuf`, `cloudEditTex`.
- `src/gpu/wgsl/common.js`: only the functions `skyPicSmooth`, `cloudsBetween`, `cloudsOver`, `cloudShadow` and
  `cloudSky`, the constants `CLOUD_DIP`, `CLOUD_STORM_DIP`, `CLOUD_HOLE_DIP`, and the `sky` entry of the Frame struct.
- `src/main.js`: only the `CLOUDS` table (each place's cloud settings) and the `clouds` URL option.
- `src/core/knobs.js`: only the `clouds` knob.

**Not yours: do not edit, even to "tidy":**
- Everything else, in particular:
  - `src/game/*` (powers, folk, player, camera, the Sword);
  - `src/gpu/wgsl/painted.js`, `terrain.js`, `sim.js` (the WGSL one), `streaks.js`, `particles.js`, `post.js`, `folk.js`,
    `devils.js`;
  - any portal file (`src/gpu/portal.js`, `src/gpu/wgsl/portal.js`);
  - `flowers.js`, `plants.js`, `terrainlod.js`;
  - the build and publish tools, BRIEF.md and HANDOVER.md.
- The simulation stages 'clouds' (the low air box of steam and smoke) and 'rain and shadow' belong to the physics:
  rain falls from them onto the ground and fills the water. Treat them as read-only. If an upgrade truly needs them,
  write down why in your notes first, keep the rain exactly as it is, and list each changed line.

If a fix seems to need a file outside your scope, stop. Write it in your notes under "Needs from the coordinator", and
work around it inside your scope or leave it.

## 3. Interfaces other code relies on (keep them working exactly)

- **The Sword** cuts clouds. It calls `engine.cloudCut(x0, z0, x1, z1, halfWidth, burn, life)` (world metres) and reads
  `engine.cloudBase` (the clouds' base, window y).
  - The body burns a cut's lane, and the march closes the slit: `cutLane`, `R.cut`, `R.shd`, and CP slots 16-39.
  - Keep the call, its arguments and its effect.
- **The Space portals** (being built now) draw the world seen through a doorway, with the clouds read from the clouds'
  picture.
  - In common.js, the portals branch makes `cloudsBetween`/`skyPicSmooth` project with `F.picVP` (a matrix added at
    the end of the Frame struct) instead of `F.viewProj`, and return 0 outside the picture.
  - Keep that lookup a single projection through one matrix, so the merge stays a one-line change.
- **The Storm power**: the storm list `engine.skyFx.storms` (STORMS x STORM_FLOATS, world metres), the one tower
  `skyFx.storm`, and `engine.endStorms()`. Storms darken the sky, drop rain curtains and dim the light at the player.
- **Every other power's reactions**: the marks map, painted by `_cloudEdits` from the powers' brushes. Also the sim
  uniforms `U.streams`, `U.whirls`, `U.brushes` (time is brush kind 16) and `U.extra` (the black hole), which the
  body reads.
- **The ground, water, plants and folk** dim under clouds through `cloudShadow(world)` in common.js. Keep its name,
  signature and meaning: 1 is lit, lower is shaded.
- **Frame slots** (the Frame struct in common.js, FRAME_FLOATS = 460):
  - `sky` is 384-415: yours, listed at the top of clouds.js.
  - `worldx` is 416-431: not yours. Slots 420 and 421 are the portals'.
  - `mist` is 432-459: not yours (the Mist power).
  - The portals will add `picVP` after that.
  - If you need more slots, take them inside `sky`, or ask in your notes. Never move another entry.
- **The governor knob** `clouds` (4 levels: VOL_STEPS 18, 14, 12, 10) must keep shedding cost in that order. The phone
  runs at level 0-3 depending on heat.
- **Reset and place changes**: `engine.resetSky()` restores the sky at once, without blinking it empty. A new place
  builds a new Engine. The window moves in 384 m tiles; the body wraps in a drifting frame.

## 4. Hard rules for the phone (break one and the game breaks on the owner's phone)

These come from BRIEF.md "Rules of this kind of phone". Every one cost days to find, and none shows on a desktop.

1. **Nothing is created during play.** No pipeline, shader module, bind group layout, texture or buffer after
   loading, and no texture uploads or mip-maps during play. Everything is made at load. A shader first used during
   play is a ~200 ms hitch. Check with `tools/tests/no-compile.js` and `tools/tests/no-compile-marks.js`: 0 creations.
2. **At most 16 sampled textures per shader stage.** One over and the phone silently draws nothing. util.js checks
   each pipeline at load and stops with a message.
3. **No garbage per frame.** Use typed arrays made once and reused. No new arrays or objects in per-frame code.
4. **Tile-based GPU.**
   - Never leave the main picture's pass and come back to it within a frame.
   - Never sample the depth of the picture being drawn.
   - Bind targets that keep their content between frames as seldom as possible.
5. **Fixed cost.**
   - The march takes a fixed number of steps whatever the eye's height. The clouds must cost no more just under
     their base than elsewhere (build 439 cost twice as much there; see notes/regression-439.md).
   - The body does a quarter of its volume a step (slab stage).
6. **Half floats** lose precision below about 0.00006. State precision explicitly. Do not name a WGSL variable
   `patch`, `sample`, `filter`, `input`, `output`, `common`, `active` or `half`.
7. **Any GPU error must show on screen in plain words**, never a black screen. The engine already does this; do not
   swallow errors.
8. **Performance comes first.** The governor's ceiling is about 11 ms of GPU work per frame on the phone, and the
   clouds are one of the largest costs. Time the cloud passes before and after every change (section 7). Treat any
   rise as a warning, and say in your notes what it buys.

## 5. How the clouds work now (build 674)

- **Seeds** (`cloudseeds.js`, CPU): the world's weather as a grid of cloud seeds, 32 x 32 cells of 672 m (one period
  is 21504 m, the world's width). Each place's settings come from `CLOUDS` in main.js (cover, type, base, thick), and
  the weather's cloudiness turns over time.
- **Seed map** (GPU stage 'cloud seeds', 256 x 256): what the weather wants at each spot (amount, base, thickness),
  worked out from the seeds a quarter at a time.
- **Body** (GPU stage 'cloud body', `CLOUD_BODY` in cloudbody.js):
  - a 3D volume `CV` (rgba8) of 128 x 128 x 32 cells, 48 m across, about 6 km square, in a frame that drifts with the
    wind aloft;
  - layers spaced unevenly over 1600 m, from 120 m under the ground mean;
  - the base is the ground under the clouds (cloudground.js) + `CLOUD_BASE` = 190 m;
  - each cell holds cloud, murk (smoke, fog), and light from above and toward the sun, carried from step to step;
  - the cells move with the wind, the powers' winds and whirls (wider for clouds than at the ground) and the black
    hole;
  - time bends their pace (`cloudTimeAt`); the marks map burns or gathers cloud; heavy cloud rains out.
- **Marks map** (`CLOUD_EDIT`, 512 x 512 of 64 m): heat burns a hole that heals in about 5 minutes; a lift gathers and
  heaps cloud. It is painted from the powers' brushes by `_cloudEdits`.
- **March** (`VOL_MARCH`, at half the screen's resolution, drawn into `cloudMarch`; then the history `CLOUD_RESOLVE`
  reprojects and blends into `cloudHist`). Each ray has three stretches, each with a fixed step count:
  - the band the clouds stand in, inside the volume: N steps (the knob: 18, 14, 12 or 10), finer near;
  - under the band, the murk: 4 steps;
  - beyond the volume, the far sky from the seed map alone: 4-8 steps;
  - then the high thin layers;
  - storms add rain curtains (`rainShafts`).
- **Shadow map** (`VOL_SHADOW`, 256 x 256 of 90 m): how much the clouds shade the ground toward the sun. It is read by
  `cloudShadow` in common.js.
- **Uniform blocks:**
  - `CLOUD_RU`: 92 floats, the march's uniforms, filled in `_skyUniforms`;
  - `CP`: 40 floats, the body's, filled in `_cloudBody`;
  - `F.sky`: frame slots 384-415.
  - The lists of what each slot holds are at the top of clouds.js and cloudbody.js. Keep them true when you change a
    slot.

## 6. What to do, in order

### A. Finish (open items from the reviews; the details are in notes/clouds-new.md)

1. **Domes (the biggest look problem).** From above and from far off, the heaps read as white cotton domes sitting on
   the land. Make them read as clouds that float. Ideas:
   - a flat base at the condensation height, with the density profile changing with height: soft rounded
     "cauliflower" tops eroded by finer noise high up, little erosion low down;
   - varied sizes and heights, gaps between cells;
   - darker, flat undersides lit from below by the ground's colour;
   - ground shadows visibly offset toward the sun from the cloud (shown from above, so the eye sees the gap).
   - Check from the ground, 300 m and 600 m up, in the prairie, the desert and the snow, at two sun heights.
2. **Grain and shimmer** at the phone's lowest step count (10 steps, `?clouds=3`): rims sparkle as the eye moves.
   Ideas:
   - first-contact refinement (a few binary-search steps where the ray first enters cloud);
   - density prefiltered by step length;
   - blue-noise jitter that the history averages out.
   - Measure it: pictures of short runs of frames at `?clouds=3`.
3. **Inside a storm's base** the view is a dark, flat fog. A storm should feel heavy and wet, not blind: about
   300-600 m of view, with rain streaks.
4. **Phone cost.** Measure the cloud passes ('pass: clouds', 'pass: cloud history', 'sim: cloud body', 'sim: cloud
   seeds') at the ground, 300 m and 600 m over the prairie and the snow, against build 674 (section 7).

### B. Upgrade (after A; only if it holds the cost)

- **Light:**
  - a two-lobe phase function, so cloud rims glow when the sun is behind them (a silver lining);
  - the "powder" darkening of thin edges facing the sun;
  - a cheap multiple-scattering term, so thick clouds are not grey inside;
  - warm colours at a low sun (main.js `setSun` lowers the sun for tests).
- **Variety by place:** sparse, high fair-weather heaps over the desert; low grey decks in the snow valleys; tall
  heaped cumulus over the prairie on a cloudy day. Use the `CLOUDS` table in main.js and the seeds.
- **The weather's changes** (cloudiness rising and falling, squalls) should show as clouds building and thinning,
  never popping.
- **Reactions to the powers**, each clearly visible from the ground:
  - Wind pushes clouds;
  - a whirl turns them;
  - Fire's heat burns a hole that heals;
  - a lift heaps them;
  - the black hole swallows them in a spiral;
  - Time slows, speeds or rewinds them;
  - Storm darkens and rains.
  - Don't make any of these weaker than they are now. tools/tests/cloud-react.js, cloud-edits.js and
    cloud-marks-powers.js measure them.

### Must hold, whatever you change

- The base stays near the ground: `CLOUD_BASE` 190 m over the ground under them. The owner asked for clouds close to
  the ground.
- Reset restores the sky at once, with no blink. A place change and a window move leave no empty or wrapped strips.
- A whole-map storm darkens the whole sky and rains about 0.5-0.75 mm/s. Distant bolts released far away do not flash
  the screen.
- The rehearsals end "errors: none". no-compile and no-compile-marks make 0 objects. The node tests pass.

## 7. How to run and test

```
npm install                       # esbuild only
node tools/build.mjs              # builds into dist/ (prints "build N (commit)")
node tools/serve.mjs 8080 dist    # then open http://localhost:8080/?place=prairie in Chrome (WebGPU)
```

**URL options** (combine with &):
- `place=prairie|desert|snow|test`;
- `nogov` (the governor off, for steady pictures);
- `nofolk` (no villagers: faster tests);
- `clouds=0..3` (force the clouds knob: 3 is the phone at its hottest);
- `at=x,z` (start there, in window metres).

In the game, fly with the round button beside the jump button (tap to take off, again to stop; holding jump rises)
and pick a power from the buttons on the right. The size slider on the right sets a power's
size.

**Node tests** (fast, no browser), each prints PASS/FAIL lines:
```
node tools/tests/cloud-box.test.mjs
node tools/tests/storm.test.mjs
node tools/tests/flight.test.mjs
node tools/tests/powers.test.mjs
node tools/tests/governor.test.mjs
```

**Browser tests:** `tools/phys.cjs` runs a test script inside the page, headless, with a software GPU. It needs
Playwright: `npm install --no-save playwright && npx playwright install chromium`. Do not add Playwright to
package.json.
```
node tools/phys.cjs tools/tests/no-compile.js --port 8080 --url "?place=prairie&nogov&nofolk" --out shots/nc.png --w 1204 --h 540
node tools/phys.cjs tools/tests/no-compile-marks.js --port 8080 --url "?place=prairie&nogov&nofolk" --w 1204 --h 540
node tools/phys.cjs tools/tests/cloud-react.js --port 8080 --url "?place=prairie&nogov&nofolk" --w 1204 --h 540
node tools/phys.cjs tools/tests/views-clouds.js --port 8080 --url "?place=prairie&nogov&nofolk" --w 1204 --h 540
PORT=8080 node tools/bench-dry.cjs check                    # the rehearsal; also "&benchplace=snow" and "&benchplace=desert"
```
- Software-GPU runs are slow (about one step a second): keep test scripts short.
- 1204 x 540 is the phone's picture shape. Judge looks from pictures at that size, and in a real Chrome on your own
  GPU.
- To measure cost, follow notes/regression-439.md. Put build 674 and your branch side by side on two ports and
  compare the GPU timestamps of the cloud passes at the same views. Report ratios, not software milliseconds.
- **The owner's phone benchmark:** the in-game benchmark (menu) is the only true phone measure. Ask the owner to run
  it once, at the end, when your branch is ready. Not after every change.

## 8. Git: where to work and how to hand back

- Work on your own branch **`clouds-antigravity`**, created from **`ccr-b27f577a-uc4k9k`** (the development branch, at
  build 674 or later).
- **Never** push to `ccr-b27f577a-uc4k9k`, `gh-pages` or any other branch, never force-push, and never run
  `tools/publish.sh`. The coordinator reviews, merges and publishes. The owner can override this, but only in plain
  words.
- To stay current, merge the development branch into yours now and then (`git merge`, not rebase). Re-run the checks
  after each merge.
- Commit in small steps with clear messages. Never commit `node_modules/`, `dist/`, test pictures outside
  `notes/clouds-antigravity/` (write them to a `shots/` folder and leave it uncommitted), secrets, or any file over 200 kB.
- **Other people's code:** you may read public projects for ideas and port the ideas by hand. Copy code only from a
  project whose LICENSE file is permissive (MIT, BSD, Apache-2.0, zlib), keep its notice, and credit it in NOTES.md.
  Never download, install or run other people's code or binaries in this project.
- **When a step is done:**
  1. Push your branch.
  2. Write in `notes/clouds-antigravity.md`:
     - what changed and why, in plain words the owner could read;
     - every check you ran, with its command and result;
     - the cost table, before and after;
     - pictures (small .jpg under `notes/clouds-antigravity/`) at the views in section 6A;
     - "Interface changes" (should be none);
     - "Needs from the coordinator";
     - "Not done".
  3. Tell the owner: "the clouds branch is ready for the coordinator to merge".

## 9. Things that will go wrong if you are not careful

- Editing a shared file outside the cloud parts makes a merge conflict with the portals or the Sword. Keep your diff
  to the files and functions in section 2.
- Adding a texture to a pass already at 16 sampled textures silently blanks it on the phone. Count before you add.
- A new pipeline created lazily (on the first storm, at the first cut) is a hitch on the phone. Make everything at
  load.
- A cost that looks fine on a desktop GPU can double on the phone's tile-based GPU: extra passes, read-backs, depth
  reads.
- The owner sees only the phone. A change that looks good on a desktop at 60 fps but stutters at 30 fps on the phone
  is a failure.
