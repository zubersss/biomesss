# Handover (2026-12-03, from the session that built builds 1-222)

Read this first, then NOTES.md (the full design record). This file says what is in flight and what to do next.

## LATEST (2026-12-23): builds 1239 to 1247 on branch claude/quirky-gauss-qj6qi5, on top of atlas-station 1238
Solid rubble, trunks and walls, softer clouds, new leaves, fur on the animals, surfaces on the guardians. See the last
section of NOTES.md for the switches and figures. Not published and not timed on the phone yet: Costs in the jungle first.

## THE PLAN NOW (2026-12-06 ~21:30 UTC): build 904, the clouds as bodies, flowers from the air, denser grass
- THE BUTTON IS WITHDRAWN (the owner: "Nvm for the sub abilities button just keep it how it was before hand with the
  master control being the one that does all the abilities"). Build 902 (6b4443a): every ability from the one pad by
  a grammar: a tap / a still hold / a slide at once are the power's own forms; `send` = hold 450 ms then slide;
  `double` = tap, then press again within 0.35 s and hold; the smallest size held = the black hole. The `ABILITIES`
  table and notes/powers-new.md still describe the button in places: the grammar wins.
- THE BUILDERS ARE GONE: both builder subagents stopped on the usage limit (it resets 2026-12-12 23:00 UTC), and a new
  builder was refused by the permission check. Do not work round that: the coordinator does the work itself until
  the owner asks for builders again. Old patches for the powers still to do: the coordinator's scratchpad
  powers/b2/{space,wind,water}.patch and i-all.py (not merged; read before reusing).
- THE OWNER, 19:15 on build 899: the clouds "still aren't dense enough", the Gather turned the whole sky white; "a lot
  more particle style physics"; pull clouds apart with wind; a storm poured in makes a storm cloud; the Gather makes
  a ball of water; "all the other powers doing something unique with the clouds"; "the flowers look horrible flying
  above them they dont render till im close to them they should render and look good at least 200 meters to 300
  meters above them and the grass should be denser as well".
- BUILD 904 answers it (its two commits, 903 and 904, published together): notes/clouds-small.md ("Step B in the game", its table of every power's reaction, and
  "Denser"): clouds as bodies the powers push, tear, shed puffs, charge, soak, freeze, stop and cut; the Gather's one
  compact thunderhead, squeezed into a ball of water that falls and floods; taller heaps and heavy cloud dark through.
  Flowers (notes/flowers-air.md): the giants drawn one by one up to 25-45 m over the ground (was 8-22 m), and above
  that painted standing up (read at their heads' height along the line of sight), lit, with dark leaves between, a
  sunflower's face or green back as the sun has it; the sunflower's dark middle smaller. Grass: the far rings' tufts
  9 and 6 blades (were 6 and 4), the ground between them in the grass's shade.
- NEXT, in the owner's order: the rest of the powers (Space bending, Wind Updraft, Water Wave/Spring, Ice
  Spikes/Ramp, Lightning ball lightning/live water, Mist Cloak/Drizzle, Time modes), then the Sword's three things
  (scratchpad sword/brief-sword-2.md), the Bloom, the city's steps 2 to 4, grass as far as the eye can see.

## THE PLAN NOW (2026-12-06 ~18:00 UTC, the owner's corrections after builds 891 to 894): SUB-ABILITIES, POWERS FIRST, THEN THE CLOUDS
- The owner turned down "hold past full" (builds 891, 892): "the greater thing where the circle just gets bigger is
  not what I want ... add unique sub abilities to all of them while still focusing on the physics based aspect of
  these powers they're supposed to be very interactive with each other". It is REMOVED (build 894).
- THE LAYOUT, in their words over three messages: every power is used from its single button and the single pad,
  always. ONE "sub-abilities" button that belongs to the chosen power; "once you click sub abilities it should replace
  the regular powers with the sub abilities while still using the singular pad ... to go back to regular you just
  click regular". Built so in build 894 (354baae): the `ABILITIES` table in src/game/powers.js, `touch.sub`,
  notes/powers-new.md. A strip of always-shown buttons and a fan were both turned down: do not bring them back.
- THE LIST, in their words: Space: "Get rid of the portals ... make it a bending ability where you shrink the distance
  between two areas or you can increase it". Fire: "the regular heat but make it get 10x hotter and fireball and a
  fire out ability". Gravity: "the ability to change different levels of gravity in different fields keep crush and
  lift and make the blackhole more powerful alot more"; the Gather: "gather more particles ... a stronger pull ...
  effect more particles around it". Sword: "a side slash ability that cuts everything and keep refining on what cut
  parts look like and the Iaido Dash should let me dash up to 100 meters". "the rest of the abilities look cool
  though" (Wind: Tornado, Updraft; Water: Wave, Spring; Ice: Spikes, Ramp; Lightning: Ball lightning, Live water;
  Mist: Cloak, Drizzle; Time: its modes as buttons, walking the stopped world; Bloom: Grow, Giant, Revive, its own
  job after the others).
- THE ORDER, in their words: "continue working on the powers first then the clouds the clouds get pulled all over the
  sky by the gravity one rn fix that and finish the new clouds after the powers". So: the powers' builder (a
  worktree; brief: the coordinator's scratchpad powers/brief-powers-3.md with its corrections) goes power by power:
  Gravity, Fire, Space, Wind, Water, Ice, Lightning, Mist, Time; each is published on its own. The clouds' builder
  finishes step A (the small clouds, merged here as 2ea3670) and A2 (the Gather and the black hole no longer drag the
  clouds across the sky), then STOPS; its steps B and C (clouds as bodies, cloud particles, the Gather's dark
  thundercloud, every power's reaction) come after the powers. The Sword's three things are a job of their own for
  the Sword's builder (brief: scratchpad sword/brief-sword-2.md) in the slot the clouds' builder frees. Then the
  Bloom (powers/brief-bloom-1.md, on the sub-abilities button: Grow, Giant, Revive), the city's steps 2 to 4, the
  grass as far as the eye can see.
- Readings told to the owner, not objected to: Shrink = whatever travels between the two areas crosses many times
  faster, Stretch = it crawls; Throw stays as a Gravity sub-ability; the moon patch is one level of the gravity
  fields; entering the sub-abilities arms the first; the other powers are out of reach until "Regular".

## THE PLAN BEFORE THAT (2026-12-06 ~15:40 UTC, after the owner's verdict on build 885): the powers and the new clouds first
- The owner on build 885, with a screenshot (the desert, flying low, camera level: the whole sky one flat beige-grey
  sheet from the horizon to the top of the screen): "The clouds are too large and massive now just make them fly 80
  meters to 60 meters off the ground make them slow down and make them denser with a lot more particle physics like
  10x I want them to interact with the wind if pushed against or pulled with I want gravity to gather them and turn
  them into a dark thunder cloud and all the other powers to interact with them in some way and did you change up the
  powers yet ... put the powers and the new clouds published first".
- So the order is now: (1) THE CLOUDS, in the main folder, one builder, three steps each published on its own:
  A the look (small separate dense bodies, bases 60-80 m over their own land, one level, low tops, blue between,
  drift a third of before), B clouds as physical bodies (the wind pushes and pulls them, the Gather pulls them down
  into one dark thundercloud with lightning and rain, the black hole, Slam, Crush, Lift), C every other power does
  one clear thing of its own to a cloud. Brief: the coordinator's scratchpad, clouds/brief-clouds-3.md over
  brief-react.md. (2) THE POWERS, in a worktree: the design's batch 2 (a new thing for every power, no shader
  touched, one power a commit, published in parts), then the Bloom (batch 1a, 1b). Design: scratchpad
  powers/design.md (to be copied to notes/powers-design.md by that builder). (3) After those: the city's steps 2 to 4
  (step 1 is built and merged: its section below), grass as far as the eye can see.
- Why the last look failed, for whoever touches the clouds: the play camera (pitch +0.22 looks DOWN, 62 degrees) shows
  only the lowest 18 degrees of sky, so the owner sees clouds 200 m to 3 km off from the SIDE; tall wide bodies on
  two levels with low bases close every sight line whatever the cover's lanes do. Judge every sky at that camera and
  flying low with a level camera, at `&clouds=3`.
- Integration: the coordinator merges in a worktree on branch `integ` (the main folder is the cloud builder's and is
  mostly mid-edit), publishes from there with `tools/publish.sh`, and pushes to `ccr-d59877e4-vnyh0i`.

## THE PLAN BEFORE BOTH (2026-12-06 ~12:00 UTC, after the owner's verdict on build 872)
- The owner on build 872, with a screenshot (flying in the prairie: an empty blue sky overhead, a row of grainy
  heaps on the horizon): "The clouds still look horrible make them denser and closer to the ground and make them more
  interactive with the powers by a lot change up the clouds if you have to ... the sword cuts are a square make it
  realistic to a cut and also make the area being cut react better ... add a city with a lot more people in it deeper
  in the map, plan out the city and the interactive nature of it, make it seem alive ... make the grass load in as far
  as the eye can see ... make the grass growing ability more powerful, revive the dead, grow trees beyond normal
  height and taller grass ... make every power more unique, they are very stale: more abilities or uses or physics
  playarounds". And: "2 total sessions including you" (so no helper sessions; work is done by builders inside the
  coordinator's session).
- RULE FOUND: at most TWO builders at once (a third is refused by the permission system, and the rig is 4 CPUs with a
  software GPU: with two builders a picture test takes 5 to 8 minutes). Planners that only read are fine beside them.
  One builder works in the main folder, the other in a git worktree with its own test port; the coordinator merges,
  checks the pictures, pushes and publishes (from a worktree when the main folder is busy: `tools/publish.sh` works
  there).
- ORDER (the owner's): 1 the clouds' look redone (in the main folder now: grain gone, low cover everywhere, shapes;
  brief and pictures in the coordinator's scratchpad, the builder writes NOTES.md and a NOW section here), published
  on its own; 2 the clouds' reactions to every power "by a lot" (the old workflow's design, to be updated for the new
  look and for the stronger Gather, which must also draw clouds down); 3 the Sword's cuts (built: next section);
  4 the city (plan accepted, `notes/city-plan.md` once step 1 lands: prairie, 4.1 km south of the start where the
  creek meets the river, about 110 buildings, about 200 people in the streets; steps: it stands, it lives, it
  answers the powers, its own shapes; step 1 is being built in a worktree); 5 grass as far as the eye can see;
  6 the Bloom far stronger (overgrowth to 4 m grass, trees to three times, revival of people and houses), then one new
  thing for every power, with no new button ("hold past full", "hold, then slide", "at your own feet", "cast in the
  air"). The powers' design is in the coordinator's scratchpad (powers/design.md); copy it to notes/ when its first
  batch is built.
- Told to the owner as defaults, no objection so far: the city is friendly until wronged and mends itself; Bloom may
  bring back the killed; grass over the player's head and trees at three times.
- The first cloud workflow was stopped (its builder had spent five hours polishing a look the owner then rejected);
  its last round is commit 3289a71. The two helper sessions (grass, Gather) are idle and are not to be used.

## NOW (2026-12-06, clouds, after build 885's "too large and massive"): small separate clouds 60 to 80 m up, slow; the powers' reactions wait
- The owner on build 885: "The clouds are too large and massive now just make them fly 80 meters to 60 meters off
  the ground make them slow down and make them denser with a lot more particle physics like 10x I want them to
  interact with the wind if pushed against or pulled with I want gravity to gather them and turn them into a dark
  thunder cloud and all the other powers to interact with them in some way". Then (17:50): "continue working on the
  powers first then the clouds the clouds get pulled all over the sky by the gravity one rn fix that and finish the
  new clouds after the powers".
- STEP A, done (the look; record `notes/clouds-small.md`, pictures `notes/clouds-small/`): 9216 seeds in cells of
  224 m, seven in ten holding a cloud, puffs and heaps mixed (the solid body 110 to 240 m across, 60 to 130 m
  thick), one level, bases 60 to 80 m over each cloud's own land in every place, firmer and denser, drifting at
  three tenths of the old speed. Every figure and where it lives is in the record's table.
- STEP A2, done (the fault "the clouds get pulled all over the sky by the gravity one"): it was the engine's mark
  for a gather (cloud grown over up to 800 m round the point, 840 m tall, for five minutes). Now the cloud within
  the Gather's reach goes and ONE clump stands over the point, and the place heals after the hold; the black
  hole's reach on the clouds is 900 m, was 2400. `notes/clouds-small.md` "Step A2", `tools/tests/cloud-gather.js`.
- STEPS B AND C WAIT until the powers are done (the owner's order). B: the clouds as bodies the powers push, the
  Gather's dark thundercloud, cloud stuff as particles. C: one clear thing of its own for every other power. What
  they start from is in `notes/clouds-small/steps-b-c/` (the bodies' physics with its unit test passing, the
  reader of the powers' brushes, the wisps' motion, two scripts that put them into the tree, the earlier
  reactions mechanism as a patch against build 885); the design is in `notes/clouds-small.md` under "Steps B and
  C". Nothing there is read by the build.
- Do not undo: the grid's size is read by the seed map's shader and by the air aim's mirror from `cloudseeds.js`
  (one place); `ROUND` stays 128 seeds a step; a cloud under about 150 m across is a faint blot at this volume's
  cells, so "smaller" stops here; the share of cells that hold a cloud must stay nearly flat across places.

## NOW (2026-12-06, clouds' look): another sky after "still horrible" on build 872 (published as build 881; its finish round as the build after it, see the main link's version.json)
- What it is: no grain at the phone's lowest cloud level (a solid body is lit at its skin, a small blur before the
  history); streets of big low heaps on two levels with lanes between, the lanes along the sun's bearing (bases
  25-50 m over each cloud's OWN land, half of them 80-140 m higher); light that goes into a body (white lit sides,
  grey bases); the prairie's sky opens at an hour that shows it (`clock0`). Steps per cloud level 15/12/10/8, far
  steps 6/5/4/3. NOTES "Clouds: the look after the owner's verdict on build 872" has the figures and the faults;
  its last bullet is the finish round.
- The finish round (after 881): (1) SUN ON THE LAND: the lanes are kept open to the sun (heaps beside a lane pushed
  back and low, few heaps in a lane, gentle bends, lanes that swell and pinch): prairie 19-30 % of the near land in
  direct sun by the hour (it was 2-16 %), cover 56-70 % (floor 55). (2) COST: looked into, NOT brought down: at the phone's level the march and
  the history still cost about a quarter to a third more on the rig than before the fuller sky. One cause found
  and mended (rays going down from the ground spent all the band's steps under the land: the band's floor now lies
  under the eye), far steps 6/5/4/3; NOTES has the figures, what else was tried and what was not.
- Not done, in order: (1) the phone has not seen any of it: look at it there first, and its cost; (2) the snow and
  the desert were not measured in the game after the finish round (cover and sun by the estimate from the seeds
  only: NOTES); (3) a flyer inside a body sees white mist; (4) small dark specks on some outlines against the sky,
  smudges on some lit faces; (5) the streets are still 2.7 km apart and one way: from far above they read as rows.
- NOT checked after the finish round: the storm (`storm.js`, ten minutes on this rig) and the powers' marks
  (`cloud-react.js`, over twenty) ran to their ends on build 881, not since; the water's reflection in a picture;
  the Sword's slit (no caller in the game today). The march's change of step counts for rays going down from the
  ground (NOTES) was pictured in the prairie only.
- For whoever builds the powers' reactions and the storm's look next, the hooks: the seeds' fields and `stamp` /
  `setStorms` / `edgeAt` in `gpu/cloudseeds.js` (the marks burn and gather, each cloud's own base at `d[o+5]`,
  `engine.cloudBaseHere`), the skin's light in the march (`skinLit`, `skinAcc`, `skinP` in `wgsl/clouds.js`), the
  ground's shade (`SHADE_FLOOR`). Do not disturb: `LIGHT_THIN` (the units of every stored depth), the skin search
  and the history's blur (the grain comes back), the seed map's column formula (mirrored in `game/airaim.js`), a
  seed's width against its cell (the cap at the end of `one()`), whole numbers for `street` and `slowL`.
- Tools: `tools/tests/cloud-sweep.js` (shots oNNN/nNNN flying in clear air, iNNN inside a cloud, mNNN turning,
  aNNN looking down; `levels=1` the cost per cloud level; the seeds' fields from the address: least, fill, deck,
  wide, deckup, swing; sets with the sky's clock).

## NOW (2026-12-06, the Sword's cuts): a blade's cut, and the cut place reacts
- Built in a builder's worktree (branch `worktree-agent-aff853ff903a6218e`), merged as 375ac43 and published in build 881. The Heaven Splitter's
  cut is a lens in plan and a V in section (`taperAt` in `game/sword.js`, the carve and the faces in
  `gpu/wgsl/cuts.js`), its verge runs clean across the grid, and the place answers within a second or two (the
  blade's wake, loose lips giving way, water closing, a fresh glow). Record: `notes/sword-cut.md`, NOTES.md's last
  section; pictures `notes/sword-cut/`; test `tools/tests/sword-cut-look.js`.
- Left: in deep sand the wake's blown sand lies as a pale patch over the first stretch of the cut for seconds (the
  weakest part: try a weaker or narrower wake, judged on the phone), and for the first second a dune's crest shows
  through the cut as dark teeth; a mark on the ground for the Iaido Dash; the look of cut trees, houses and pieces;
  the phone (see the note's last part).
- The Sword's release now comes 1 s after the strike (R_HOLD; it was 3 s and 20 s): whatever reads the Sword's events
  for the clouds' slit gets its E_RELEASE that much sooner; records and E_CUT are as before.


## NOW (2026-12-06, the city): step 1 of four stands; steps 2 to 4 are to do
- The owner: "add a city with a lot more people in it deeper in the map make sure you plan out the city and the
  interactive nature of it make it seem alive". The plan is `notes/city-plan.md`, the record `notes/city.md` (and
  NOTES.md's last section). Step 1 (the city stands: the site, 126 pieces in village shapes, streets, fields, a road
  from the start, up to about 200 people, most of them a cheap crowd) is built; open `?place=prairie&at=city` (the
  bluff above it) or `&at=square`. Its code is `src/game/city.js`; each quarter is a village to the folk's code.
- Next: step 2 (it lives: clock, jobs, scenes, sound), 3 (it answers the powers as a town), 4 (its own buildings: the
  one new shader, last). Nothing of it has run on the phone yet: the crowd's size is the valve (`CityLife`'s ladder).

## HISTORY (2026-12-06 ~02:50 UTC, done and published as builds 860, 865, 872): clouds here, grass and Gather in two helper sessions
- The owner: "Keep working on the grass there's a tuft of grass that follows you around ... visible ... up to 200
  meters ... work on the gather it should gather more things ... pull down and gather clouds as well ... keep working
  on the clouds ... increase the density ... and lower them ... I want the clouds published and done first ... make sure
  they react to all the powers ... use up to 2 cloud sessions and ultracode for the hard parts only".
- Clouds (first, published first): workflow `clouds-react` in the coordinator session (run wf_bc8341d9-29c; script
  under ~/.claude/projects/.../workflows/scripts/): two maps, a design, a critique, three builders one after another
  (1 denser and lower, 2 and 3 a reaction for every power, the Gather drawing clouds down in 3), a check, a fix. The
  builders commit on this branch and do not push; the coordinator looks at the pictures, pushes and publishes.
- Grass to 200 m: session_01XG1DZ54DkZqNogsEnrCo8s, branch `ccr-d59877e4-vnyh0i-grass` (the tall grass's square in
  gpu/flowers.js is 77 m, and its circle shrinks to 14-28 m at the plants knob's low levels: the "tuft").
- A stronger Gather (everything but the clouds): session_01XG1DZ4nP1M94uEL5FSbJeW, branch
  `ccr-d59877e4-vnyh0i-gather`. Told to keep out of the cloud files and to keep what powers.js hands over.
- Both report to the coordinator by message when done; merge each after the clouds are published, test, publish.
- PUBLISHED SO FAR (2026-12-06 ~05:50 UTC), both while the workflow's builders 2 and 3 still work in the main folder:
  build 860 (c81d4da): the clouds denser and lower (step 1 of the workflow: base 70 m, extinction 0.10, more cover);
  build 865 (dbf2628, live, version.json checked): that plus the grass branch merged (8a23a1f: two rings of tufts out
  to about 200 m). Both were built, tested (unit tests, prairie rehearsal "errors: none", bare device 0 errors,
  pictures) and published from a SIDE WORKTREE (scratchpad/side, local branch `integration`), because the builders
  keep the main folder busy; `integration` was pushed onto `origin/ccr-d59877e4-vnyh0i`, so the main folder's local
  branch is BEHIND the remote until the workflow ends: then `git merge origin/ccr-d59877e4-vnyh0i` there (NOTES.md
  and HANDOVER.md may conflict: keep both sides), test, push, publish the reactions.
- ALSO PUBLISHED (2026-12-06 ~06:20 UTC): the stronger Gather, merged on `integration` (fe2c7b9 = 320b777 of
  `ccr-d59877e4-vnyh0i-gather` on top of the clouds and the grass; conflicts: NOTES.md, and the grass stage's lean
  line in wgsl/sim.js, which is the far grass's shared text with the Gather's capped `pullLean`). Tested on the merged
  tree: unit tests, prairie rehearsal "errors: none", bare device 0 errors, a picture of a Gather held in the prairie.
  What the Gather now hands the cloud code (notes/gather.md): brush strength 4..74.8 (was 4..34), b[k*12+11] = might
  0..1, powers.hole.reach 140 (was 46). The cloud builders work from the OLD numbers: after the final merge, picture
  the Gather and the black hole under a cloud and retune the cloud funnel's reach if it is off.
  Open: its cost on the phone (rig: a held gather is 13-16 % of a simulation step, was 6 %); a 50 m gather held to
  the full strips grass out to about 100 m (raise 45 m/s2 at `dragged` in the FLOWERS stage if the owner minds).
- Grass helper's open points: the picture pass's cost on the phone is not measured (Quick check 'pass: picture' and
  the Costs line 'flowers and grass squares' will say); +14 draw calls on the ground in tall grass; the painted
  ground near by is warmer and lighter in a low sun (it hides the join). Details: notes/grass-far.md.
- Desert: after step 1 only about 4 % of the near sky holds cloud there (prairie 23 %): raise its cover if the owner
  wants cloud everywhere (CLOUDS table in main.js).

## NOW (2026-12-06, later): the iPhone without "the share thing": one swipe up (build 857 in the main link, f4c1ca4)
- The owner, on build 855: "Your doing too much for the iPhone just make it full screen without the share thing".
  Keep iPhone work small and say little about it. The Share / Add to Home Screen tip is gone (the home-screen meta tags
  stay, silently: opened from an icon it is still truly full screen).
- Checked again (2026-12-06): an iPhone page still cannot ask for full screen (WebKit bug 206854 open; iOS 26 probes
  show requestFullscreen undefined on elements). The only other lever is that Safari puts its bars away when the page
  scrolls. So `html.swipe` (index.html's first script: iOS, no Fullscreen API, not opened from the home screen): html
  and body are not pinned, the body is 260 px taller than the tallest viewport, touch-action pan-y; every game layer
  is position: fixed so nothing moves. A swipe up on the start screen or the pause menu scrolls the page and Safari's
  bars go. "↑ Swipe up for full screen" shows there (#fsTip, #menuTip) while shell.barsShowing() (page not
  scrolled yet, or shorter than 100lvh). In play nothing scrolls (#touch swallows touchstart and touchmove).
  In this mode the top 36 px hold nothing to press (--sat at least 36 px: a tap at the top edge brings Safari's bar
  back), and the controls' scale no longer shrinks with the top inset (touch.js: (H - iB) / 330).
- Checked here (Chromium playing an iPhone): the page can scroll 260 px, the tip shows and goes after a scroll, the
  layers stay put; the Samsung run has no swipe class, html still fixed, the same button positions as before.
  NOT checked on an iPhone: whether today's Safari puts its bars fully away in landscape after the swipe, and whether
  they stay away during play.

## EARLIER (2026-12-06): build 855 in the main link (269e924): the iPhone 18 Pro, and full screen always (development is back on `ccr-d59877e4-vnyh0i`)
- The owner: "Optimize it also for the iPhone 18 pro as well and the Samsung don't ignore it and make it full screen
  always". The coordinator and child sessions of 12-04 are gone (get_session: not found). Their branch
  `ccr-b27f577a-uc4k9k` (build 851, b999411: air aim stages 1-2) is merged into `ccr-d59877e4-vnyh0i` (390d955) and work
  continues here. Air-aim stage 3 is still unmerged on `origin/ccr-b27f577a-uc4k9k-air-aim` (7 commits, last b536ddd,
  stopped mid-test); water-look is still WIP as described below.
- **Nothing here was run on an iPhone or in Safari** (this container has Chromium only, and no WebKit build with WebGPU
  exists for Linux). What was proved is in "checks" below; the rest is reasoning. The first iPhone report decides.
- Full screen always (ui/shell.js): the "Full screen: on/off" pill is gone and an old kept "off" (localStorage
  biomes.fs) is removed at start. Every tap (pointerup, touchend, click) asks again when the page is not full screen;
  enterPlay waits for the ask already in flight. Off only for ?fs=0 and navigator.webdriver (the test rigs).
  Prefixed Safari forms are used where they exist (webkitRequestFullscreen, webkitFullscreenElement).
- The iPhone cannot be asked for full screen by a page (canFullscreen() false: fullscreenEnabled is false or missing).
  There the whole screen comes from the home-screen app: apple-mobile-web-app-capable, black-translucent status bar,
  apple-touch-icon (site/icon-180.png), and a tip on the start screen (#fsTip, only when it is needed) saying how to add
  it. The "turn the phone sideways" card names the rotation lock on the iPhone.
- Safe area (index.html): `html.ios` (set by the first script in body, from the user agent; iPad counts) turns
  --sal/--sat/--sar/--sab into env(safe-area-inset-*); elsewhere they are 0, so the Samsung's layout is exactly as
  before (proved: phone-layout.cjs samsung equals the old formula). #start, #loading, #message, #report pad by them;
  #menuBtn, #ver, #meter, #toast shift by them. ui/touch.js layout() reads the #safe probe's padding (touch.safe) and
  keeps the pad, the arc, jump, fly and the size slider inside it; the Sword's edge-turn zones use the safe edges.
  Laid out again on resize and orientationchange (and 350 ms later: Safari reports the new safe area late).
- The iPhone's own gestures (index.html): gesturestart/change/end and dblclick swallowed; touchmove swallowed except in
  #start, #reportText, #msgDetail (the things that scroll); on html.ios a touchstart on #touch is swallowed (the "back"
  swipe from the left edge). html and body are position: fixed (no rubber band).
- Pacing (core/pacer.js): with a whole-millisecond clock (Safari) the refresh is the mean of the intervals near the
  median, snapped to a usual rate within 3 %; Chrome's fine clock is untouched (bit-identical path).
- Sound (audio/sound.js): resume/suspend never leave an unhandled refusal (_run); sound.nudge() at every tap restarts
  a context the iPhone stopped (held = the game's own pause).
- gpu/device.js: ?bare (no optional features, only the guaranteed limits) and ?without=a,b for tests; the no-WebGPU
  message says what to do on an iPhone. The report's header has a new line: "screen: <full screen | home-screen app |
  browser page ...>   safe area l t r b; GPU stopwatch yes/no". The error screen has a "Copy this text" button.
- Checks run: unit tests all pass; rehearsals (check) prairie, desert, snow "errors: none"; the same on ?bare for
  prairie and snow "errors: none", and a drawn prairie on ?bare with 0 GPU errors (so the game needs neither
  float32-filterable, which many iPhones lack, nor the stopwatch, nor rg11b10ufloat); tools/tests/phone-layout.cjs at
  874x402 with safe area 62,0,62,21 (pictures looked at) and at 823x384; tools/tests/fullscreen.cjs (tap -> full
  screen, left, next tap -> full screen again); the pacer at 30/60/90/120 Hz with a coarse clock.
- NOT checkable here: Safari's shader compiler on the game's WGSL (the likeliest place for a first failure: the message
  names the shader and the line), the bgra8unorm canvas (the straight-to-canvas path dies on the software GPU; the
  post pass uses gpu.format), memory on iOS, the governor on Safari's clock, sound after an interruption.
- Waiting on the owner: an iPhone Quick check (or the error text / the Phone probe's text if it does not start), and
  that the Samsung is as before. Still open from before: air-aim stage 3, water-look, the skipped long checks for
  builds 674-851, the Sword's forms on the phone, cloud height/density.

## EARLIER (2026-12-04 ~21:45 UTC): build 847 in the main link (b908778; deployment 8299626423 success): air aim stage 1
- The owner: "Give me better control of where i am my abilities even in the air ... use it on the clouds as well or just
  in the air", then "Merge what you have now and give me a link skip everything tests and all". Merged air-aim 48907f6
  (stage 1: game/airaim.js, the centre ray against the clouds' seeds, else the cloud base plane; the flyer keeps an air
  aim) and water-look d6c7e18 (WIP: ports 1, 3, 4; port 2 puddles' ship gate NOT run; port 5 not started) untested.
  Only a load check after publishing: every pipeline, no notes, 16/16.
- The child is on -air-aim stages 2 (each power on a cloud / in the air) and 3 (Heaven Splitter lane without the ground
  cut, Iaido 3D dash); brief in this session's send to session_01R5BrhzAt8gpaN9QZSziWuL (21:25 UTC).

## EARLIER (2026-12-04 ~21:20 UTC): build 821 in the main link (246fee7; deployment 8298409290 success): Sword cut to two
- The owner: "for the sword powers get rid of everything besides laido and the heaven splitter". touch.js SWORD_KEPT
  [[1,3],[2,0]]: two ability buttons (Iaido Dash, realm I colour; Heaven Splitter, gold with the halo), the other three
  and the realm (page) button hidden and untouchable (_hide, _hit skips el._off); setAbility(i) takes a button slot and
  sets realm + ability; Tab swaps the two; the toast reads "Sword · <name> · <size>". The other abilities' code and the
  shafts / caps-arcs-edges pipelines are still built (unreachable; candidates to strip later for load time). Tests that
  call setRealm + setAbility(ability index) (sword-play.js, place-change ?cut) need updating. flight.test.mjs updated.
- The child (session_01R5BrhzAt8gpaN9QZSziWuL) is finishing water-look (ports 2-5 from a8b5c2f).

## EARLIER (2026-12-04 ~20:45 UTC): build 819 in the main link (a515dad; deployment 8296790371 success): clouds lower and denser
- Merged -sword-checks 2a3d389 (the 'sword light' buffer freed per place change; lid liners without bool select or sign;
  facesCode throws on an edit that finds nothing) and -clouds-thin 941e3e0: CLOUD_BASE 110 (was 190), CLOUD_EXT 0.07
  (was 0.03), CLOUD_NEAR 0.5 (the in-cloud sigma cap divided by 1 - near; nearThin's eye share times 1 - near).
  Sweeps: thin/sw-*.png (ext), thin/s2/ (near, base 105), thin/s3/ (flying into a cloud: at 0.5 a translucent body,
  the figure still seen; not a grey screen), thin/snow/ (base 110 in the snow: low grey-bellied heaps between the
  mountains, no clipping seen). Unit tests pass; load checks prairie and snow: every pipeline, no notes, 16/16.
- Not checked: the cost under the new base on the phone (denser clouds end the march sooner, so likely cheaper), storms,
  cloud-react. Up close the clouds read beige-grey rather than white (the light, not this change).
- Waiting on the owner: the phone's note on the lines' forms (since 810) and whether the clouds are dense/low enough.

## EARLIER (2026-12-04 ~19:50 UTC): build 810 in the main link (3d98545; deployment 8295321124 success); clouds being swept
- The phone (build 801) refused the Sword's cut faces and lids, vertex stage only. Build 808 (e9c487e, split by kind)
  showed only the LINES group refused ("faces vs: F- L- S+ C+ A+ b- v- f+ | lids vs: F- L- S+ C+ b- v- f+"): shafts,
  caps, arcs and edges build. Build 810 merges -sword-checks a7d6627: the lines' faces and lids each try L0 (as 808) ->
  L1 (no struct Line) -> L2 (nearest-cell heights) -> L3 (no mitres or liners) at load and keep the first that builds;
  the note names the forms ("lines faces: L0- L1+ | lids: ..."). Load check on 8107: every pipeline built, no notes,
  16/16. Waiting on the owner's phone note. Looks (child, software GPU): L1 = 801; L2 moves the lip outline a few px up
  close; L3 loses the liners inside a cleft (plainer but clearly a cut).
- Research wf_9a5d0678-d89 (SPIR-V of every face form vs six vertex shaders that build on the phone): the colour line
  stage has no unique instruction form, so likely a size/combination limit in the line branch (the L chain bisects it);
  the lid's liner block alone had bool OpSelect and FSign. -sword-checks cfd4298 rewrites those exactly and makes
  facesCode throw on any edit that finds nothing: NOT merged yet (waiting on the phone's 810 note). Next forms if L0-L3
  all fail: a fused surf (4 taps not 8), flip helpers returning f32. Dumps and tools: scratchpad/spv/.
- Clouds (-clouds-thin, scratchpad/wt-thin, 8105): sweep 1 (thin/sw-*.png): 190 vs 140 barely differs from the ground;
  extinction 0.07 makes the overhead cloud a solid body with a grey underside (0.03 a ghost). Near the eye the clouds
  read as see-through smoke: the in-cloud thinning (eyeIn: nearThin and the sigma cap). New knob CLOUD_NEAR (0..1, R.slab.y,
  engine.cloudNear, ?cloudnear=): 0 = the old ghost, 1 = full density. Sweep 2 (thin/s2/) runs 140:0.07 at near 0, 0.5,
  0.85 and 105:0.07:0.5. Then pick, commit, merge dev in, check, publish.
- The child (session_01R5BrhzAt8gpaN9QZSziWuL, -sword-checks) runs: ?cutsrefuse=L0, sword-play, desert rehearsal,
  place-change ?cut, idle cost.

## EARLIER (2026-12-04 ~18:50 UTC): THE SWORD IS IN THE MAIN LINK (build 774, dc14e80; deployment 8294520429 success)
- **19:06 UTC: portals published too: build 801 (717d999; deployment 8294878786 success).** space-portals 8a05940
  merged (conflicts: knobs both, stopwatch slots sword nS+8 / portal nS+9, main.js both). Load check: faces, lids,
  light, portal built, no notes. The portals session now runs the Sword's skipped checks on -sword-checks (from 717d999).
- The owner: "Forget the long checks once its done put it in the main link". The sword-finish workflow was stopped after
  the house fix (look-1, ee82b5c) and the minors agent's look-5 (831f8eb) and look-4 (ff05443) and notes (66a3980).
  Merged -sword-house into dev (dc14e80); all unit tests pass; a load check on 8107 builds the faces, lids and light
  with no gpuNotes. The /sword/ test copy is removed.
- NOT run (owner skipped): no-compile with cuts, sword-cost, place-change with a cut, rehearsals x3, costs, every
  ability through the real input, the sceptic. Partial check outputs in scratchpad/sword-final/checks/. Unknown: whether
  the phone still refuses 'cut lids' (it now shows a 30 s note instead of stopping) or the bigger house cut shader.
- Next: the clouds (-clouds-thin 59e01b9: base 140, extinction 0.045; sweep, verify, publish); portals report.

## EARLIER (2026-12-04 ~17:30 UTC): SWORD FIRST (the owner), clouds paused
- The owner: "just focus on finishing up the sword first before the clouds give me the link when its done then continue
  working on everything else". The Sword test copy crashed on the phone ('cut lids' VK_ERROR_UNKNOWN on Adreno 740):
  42c4e4f leaves a refused face pipeline out (allSettled + per-stage diagnosis to engine.gpuNotes, shown 30 s) and
  works the dither out by bits; republished as /sword/ build 764 (deployment 8292576482). Unknown yet whether the phone
  still refuses it.
- Workflow wf_1753f372-754 (sword-finish): house (look-1) then minors (look-5, 4, 2, 3) in scratchpad/wt-sw-house
  (-sword-house, 8106); checks (no-compile with cuts, sword-cost, place-change, rehearsals x3, costs, every ability) on
  wt-swmerge 42c4e4f (8104); sceptic. Then: merge -sword-house -> -sword-all -> dev, publish, owner gets the main link.
- Clouds paused: -clouds-thin 59e01b9 (base 140, extinction 0.045); the sweep was stopped before pictures.

## EARLIER (2026-12-04 ~17:05 UTC): the clouds are back with the coordinator (handover withdrawn)
- **Sword test copy published (17:25 UTC):** https://zubersss.github.io/biomesss/sword/ = sword-all e4e5595 (build 763),
  via tools/publish-preview.sh (publish.sh now keeps gh-pages folders the build has not). Deployment 8292386925 success.
  The ground checks on e4e5595 (sword-cuts.js scn=checks, 8104): allOk (lakeCut 5.87 m, raised liner 0 near/30 far,
  deep cleft 13 pieces, cap tiles 0.2 ms, LOD over cuts 121 -> 302 -> 121 pieces), 16/16 textures.
- **Clouds, corrected by the owner:** "I didn't ask for thinner clouds ... they need to be more dense ... just lower on
  the map". -clouds-thin 59e01b9: base 140, extinction 0.045 (provisional); sweep 190:0.03, 140:0.03, 140:0.045,
  140:0.065, 110:0.045 running; then scratchpad/thin/verify-workflow.js.
- The owner: "Forget the handover actually you continue working on the clouds they are still very opaque and they
  should sit a little closer to the ground". CLOUDS-HANDOVER.md is marked WITHDRAWN.
- Branch -clouds-thin (scratchpad/wt-thin, served on 8105): CLOUD_BASE 190 -> 140 m; CLOUD_EXT (new, was a bare 0.03 in
  engine) -> 0.014 (WRONG way: see below); ?cloudbase= / ?cloudext= and engine.cloudBaseM / cloudExt for tuning. Sweep running
  (scratchpad/thin/sweep.js: 190:0.03, 140:0.03, 140:0.02, 140:0.014, 140:0.009 x ground, up, 300 m, 600 m).

## EARLIER (2026-12-04 ~16:55 UTC): the CLOUDS are handed to another agent (Gemini in Antigravity, on the owner's computer)
- **Sword integrated (17:00 UTC):** -sword-all e4e5595 = sword-all 6386222 + sword-fix-ground 6039f38 + sword-fix-things
  fc09895 + dev (build 674); 13 conflicts resolved (none in cloud files); cloudbody.js guard: a half-plane time brush (the
  Time Cut) is no time bubble; all unit tests pass; the Sword's cloud burn reaches the new clouds through the marks map.
  Served on 8104 (scratchpad/wt-swmerge). Build 674 no-compile (prairie) clean: 0 creations. Left for the Sword: look-1
  (a real-Sword house cut draws as a grey slab: folkcut.js _cutHouse / wgsl/folk.js cutHouses), the ground checks never
  run (no-compile with cuts, sword-cost swc=main, place-change, rehearsals), costs, pictures. Brief for the child after the
  portals report: scratchpad/sword-finish-brief.txt (copied in the session message).
- The owner: "give a handover for what gemni antigravity will need to finish and upgrade the clouds make sure it doesnt
  touch anything else besides cloud stuff while you finish up the powers". Written: CLOUDS-HANDOVER.md (scope,
  interfaces, phone rules, what to do, tests, git). It works on branch `clouds-antigravity` from dev and never pushes
  dev/gh-pages or publishes; the coordinator reviews (review-branch.js) and merges it. The clouds-new Claude session
  is retired (idle). The coordinator keeps the powers: portals (child session), then the Sword (needs porting onto
  the new clouds: sword-all was built on the old ones: flowers.js cloudHist/sCloudPic air frame, common.js F.sky
  reads, painted.js cloud base reads), then bloom/ground-grass/water-look leftovers.
- Told the portals session (16:50): dev moved; mist owns frame 432-459, move picVP to 460-475 (FRAME_FLOATS 476).

## EARLIER (2026-12-04 ~16:40 UTC): build 674 PUBLISHED: new clouds + bloom grass fix + whole-map range (all but fire, gravity, space)
- The owner ("I dont have 2 hours of usage left implement it faster", 16:32 UTC): the two reviews (clouds r3, bloom r3)
  were STOPPED part way and build 674 (dev 51ae95b = -merge-r6 7a1ddef) published after unit tests, a GPU smoke run
  (no errors) and one rehearsal (prairie: errors none). Deployment 8291380072 success (gh-pages f914cf3).
- Not done before publishing: the clouds look lens (pictures so far in scratchpad/review-clouds-new-r3/look: at
  600 m the old build is a grey screen, the new one soft heaps; from high up heaps can still read as domes), the
  bloom look/bloomchecks lenses (snow, bloom-cost, window move, knoll), no-compile on the merged head (the clouds
  behaviour lens ran no-compile-marks on the clouds branch: 0), snow/desert rehearsals. Run these next and fix.

## EARLIER (2026-12-04 ~14:45 UTC): build 583 published (ground-grass); owner's round 6 asks; one child at work (portals)
- **Published:** build 583 (23ab1aa): ground-grass (grass gusts, footprint/trail fade, parted trails, smooth shores,
  water cuts rock).
- **The owner's words (~14:05 UTC, with two phone pictures, build 583):** "Are the new clouds implemented make sure
  thats done thats an important one for me but first fix this grass glitch whenever I use bloom a tuff of grass
  follows my screen around the circle of power and also bloom still doesnt bloom anything and make its range the
  whole map same for all abilities besides fire and gravity and space and change spaces portals up make them vertical
  and let me see through what's on the otherside before going in"
- **The grass glitch, found:** the tall clumps are drawn one by one only in a square near the eye (flowers.js GRASS,
  on the phone ~30 m, since the governor sheds plantReach, and kept 22 m ahead, so it began in front of the feet);
  beyond it the painted grass is multiplied by (1 - sandCover) (and the snow is laid over it), so on sand or snow the
  grass bloom grew showed only inside that square, which moved with the view. Fix on branch
  ccr-b27f577a-uc4k9k-bloom-fix (worktree wt-bloomfix, port 8100): bloom 47bf938 + dev 23ab1aa merged + grown grass
  painted over sand and through snow (`grown`), round rims for the three near squares (sim.js both near stages,
  painted.js rim3 and the flowers' rim, flowers.js tile cull), and the square drawn smaller comes back toward the eye
  (q.back). tools/tests/grass-square.js shows it (reach 1 and 0.4, two headings).
- **Range:** WIDE after wide-mist-time and bloom merge = all but fire, gravity, space (exactly the owner's ask).
  Trial merge dev + wide-mist-time + bloom-fix: two one-line conflicts (WIDE: all true but 1, 3, 9; the test line).
- **Grass glitch verified (14:20-14:45 UTC):** grass-square.js desert at=764,2276, base 8101 vs branch 8100
  (scratchpad gs/before-*.png, after-*.png): base = a square of tall grass ahead of the player on bare sand (the
  owner's picture); branch = one meadow from the feet out. Left: the near blades (yellow-green) give way to a paler
  painted ground with lavender drifts at ~15-35 m; judged by the bloom review's look lens.
- **Trial merge pushed:** ccr-b27f577a-uc4k9k-merge-r6 9812bb0 = dev + wide-mist-time-fix 1d8fffb (fast-forward) +
  bloom-fix 4478693 (WIDE = all but 1, 3, 9; one test line). Unit tests flight 59, powers 223, governor 72,
  folk-blame 106, storm 15 all pass; build 604. Worktree scratchpad/wt-merge (not served yet).
- **15:25-15:45 UTC fixes and full trial merge:** bloom code lens (4 findings) fixed in wt-bloom2 -> -bloom-fix bc9a4e3
  (grown read filtered like the field: no grass bands on rock at cell edges; frost outruns the thaw on snowfields;
  growth dithered; restored pieces mark only 12 m squares grown past the map's own). clouds code lens F1 major (wind,
  whirl, time moved clouds only inside the brush) fixed in wt-clouds3 -> -clouds-new 0cdb2a6 (old reaches: push 1.5x
  /600 m, strong whirl 2.5x/900 m, time 6x/320 m). Still open from clouds code lens: F2 reset-storm slot 55 + empty
  seed check (test), F3 rain shafts behind the band near a storm, F4 wrapped strip after a window move, F5
  cloud-react's fresh flag (test). -merge-r6 44567ab = dev + mist/time fix + bloom-fix bc9a4e3 + clouds-new 0cdb2a6:
  conflicts resolved by hand (FRAME_FLOATS 460 = clouds' slots to 431 + mist 432-459; drift and the body's frame
  motion at world.pace; old whirl/push/lag gone). Unit tests all pass; served on 8103 (wt-merge).
- **Reviews running here:** clouds-new r3 wf_6489f29c-2b3 (task w0pa7kj6x; args scratchpad/clouds-r3-args.json);
  bloom-fix r3 wf_b2268922-cd6 (task wvg755a7r; lenses code, look, bloomchecks; args scratchpad/bloomfix-review-args.json).
- **Portals (the one child):** create_session was refused by the permission check, so the idle Storm session
  (session_01R5BrhzAt8gpaN9QZSziWuL) took the brief tools/workflows/r6-prompts/space-portals.txt on
  ccr-b27f577a-uc4k9k-space-portals; it sends a design note first. Then the Sword (sword-ground first), bloom
  follow-ups, ground-grass minors, water-look.
- **clouds-new:** session idle at 1d24fda (dev 8331d09 merged in at 2b41a29); under review here (above). Merge only if
  clearly better than build 583 from the ground, 300 m, 600 m in prairie, desert, snow and no dearer on the phone.

## EARLIER (2026-12-04 ~13:25 UTC): the owner cut cloud sessions to TWO COUNTING THE COORDINATOR: one child at work
- **The owner's words (13:20 UTC):** "Down to 2 total cloud sessions". Two child sessions at work at once (the
  coordinator not counted). Every other session was told to commit (WIP marked "WIP, paused"), write "Where I
  stopped" in its notes, push and wait. Nothing is lost; pick each up from its branch and notes.
- **"Counting you" (13:22 UTC):** the cap counts the coordinator, so ONE child session at work: clouds-new
  (closest to shipping). sword-ground was paused too (WIP pushed, "Where I stopped" in notes/sword-ground.md); it
  resumes first after clouds-new. When it resumes: its ground fixes (incl. LOD over cuts), then it integrates onto -sword-all 6386222 (core 9776bf8 + things f5aa9fb already merged), takes the two open
  things items (folk.js snaps y before pushOut; a stroke frame up to 8 ms in desert/snow) and runs the full checks.
- **At work (the one):** clouds-new (session_01R5Bri291aY9bhnojAzJoJp): the 10 review findings
  (reviews/clouds-new-cec64a7.json).
- **Paused:** bloom (fixing reviews/bloom-9854026.json), ground-grass (creek flow-gate major + house rock-cut
  minor), water-look (ports 1-4 built, port 2's storm gate, port 5 waits for bloom), sword-things, sword-all
  (integrator), storm (idle), wide-mist-time session (was running the Sword's behaviour/look review: partial
  results to -review-sword-run), sword-show session (was reviewing wide-mist-time: partial results to
  -review-wide-mist-time).
- **In this box:** wide-mist-time review wf_18df03a8-6a6 (task wjn9jl3ox). Next here: the Sword's behaviour/look
  lenses on the integrated head; water-look ports 1-4 review; small fixes for paused packages myself.
- **Paused heads (13:20-13:22 UTC), each with "Where I stopped" in its notes:** water-look a8b5c2f (ports 1, 4 done;
  3 built, needs storm/rain pictures; 2's ship gate tools/tests/puddle-gate.js not run: don't ship 2 before it; 5 not
  started), bloom 47bf938 (all 12 fixes in code, dev df8c047 merged; code-F2 half; no pictures/rehearsals/no-compile
  on the fixes yet), partial reviews: -review-wide-mist-time d038c5f (no blockers/majors; minors L2 far-land specks,
  C3 early whole-map rewind freezes world.time at 0, C2 wasted bankPath; C1 idle +8 % not reproduced on GPU),
  -review-sword-run 114839c (notes/review-sword-run.md, 47 pictures, no sceptic: MAJOR look-1 a cut house renders
  as a flat grey slab (folk.js cutHouses face test?); minors: rim saw-teeth at 50 m from the air, walls short from
  inside a cleft (ground-4?), faint realm-II intent blade, ordered dither on sand walls; not run: no-Sword A/B,
  window shift/place change/rewind after a cut, village blame, pour, water/snow, Leveller + second cut).
- **Restart order when the place frees:** sword-ground (Sword fixes + integration), then bloom, ground-grass, water-look.

## EARLIER (2026-12-04 ~11:25 UTC): build 551 published; reviews of clouds-new, bloom and the combined Sword running
- **Published:** build 551 (9f24196): storm, wide-water-ice, folk-weather (build 547) + storm-snow ca7c9ba.
- **Reviews running** (one browser per agent; the 4-core box is the limit, so at most two browser-heavy reviews):
  bloom wf_88c063ba-761 (wt-bloom 8095, base f0df5ae on 8093); clouds-new wf_5484828e-cbf (wt-clouds cec64a7 on 8096,
  base 8f2a079 on 8097); the combined Sword wf_be4b2d39-5c0 (tools/workflows/review-sword.js, code lenses only:
  core, ground, show, things, integration, spec; wt-sword fd9fc66 on 8099). Next: the Sword's behaviour and look
  lenses (same script, only: ["behaviour","look"]), then wide-mist-time (wt-mist f5dd173 on 8098, base 8097).
- **Port 8097** now serves the scratchpad worktree wt-dev547 (8f2a079), so building or publishing in the main tree
  no longer changes a running review's base. Don't rebuild a served worktree while a review uses it.
- **Done, waiting on review:** sword-all fd9fc66 (all four packages, stand-ins dropped, all checks green),
  wide-mist-time f5dd173 (dev merged; asks the phone to compare 'pass: picture' with no mist against 507's 8.99 ms:
  +8 % on the software GPU with no shader cause found), ground-grass e620632 (all five ports built; its own checks
  and adversarial review running), water-look c3aff0e (port 1; caustics next; told to merge dev for ports 2/3).
- **Update ~12:45 UTC:** the Sword's code lenses are done: 57 confirmed (18 major), split by package in
  tools/workflows/sword/review-1/{core,ground,things}.json. Fixing: sword-all session (core + show items, then
  integrates) on -sword-fix-core, sword-ground on -sword-fix-ground (incl. LOD over cuts, now in scope), sword-things
  on -sword-fix-things; all cut from fd9fc66. The Sword's behaviour/look lenses run in the wide-mist-time session's
  container (notes to -review-sword-run). Reviews in sessions: storm session reviews ground-grass 4af7c0f; sword-show
  session reviews wide-mist-time f5dd173. water-look e9fc7c3 (ports 1-4 built; told three times that storm landed).
- **Update ~13:10 UTC:** clouds-new review done (tools/workflows/reviews/clouds-new-cec64a7.json: 10 confirmed,
  4 major) and bloom review done (reviews/bloom-9854026.json: 12 confirmed, 5 major; ids rebuilt by hand because
  two lenses reused F1..F3: review-branch.js now prefixes ids with the lens). Both sessions are fixing. sword-fix-core
  is done at 9776bf8 (all 26); sword-all waits to integrate ground and things. Eight sessions at work; this box idle.
- **For later (storm, notes/storm.md "For later"):** small storms reach about half a tower against the old
  thunderstorm's full one; decide after clouds-new merges.

## EARLIER (2026-12-04 ~09:35 UTC): eight sessions at work; storm and wide-water-ice fixed and waiting on the last review lens
- **Published:** build 507 (folk-blame).
- **Done, waiting to merge (merge order):** storm 568a9e2 (all 7 code-lens findings fixed; review wf_bf4786a1-59f's
  behaviour/look lenses still running), wide-water-ice dc0e0f5 (storm merged), folk-weather 5bc39de (folk gusts,
  freeze at every size, kind-7 rain; merges after both), bloom 9854026 (review next), clouds-new 51a9fcd (old
  clouds removed whole; 4 code findings sent at 09:28; fresh review after storm lands; resolve engine._skyPowers:
  keep storm's list and tower, drop whirl/push/lag).
- **The Sword:** sword-core a3a7a64 (+ swing fix 29f1346), sword-things 6c177c5 (first-frame 7.2 ms tree search
  sent back), sword-show a0faef0 (merging a3a7a64), sword-ground still building. Integration on -sword-all
  (9a946d7) by the core session.
- **Physics ports** (wf_d031f5aa-5f2, tools/workflows/physics-ports-plan.json): ten survivors in two briefs,
  r5-prompts/water-look.txt and ground-grass.txt. Open taste question for the owner: keep footprints for good?
  (default: they heal over minutes).

| place | session | package | branch |
|---|---|---|---|
| 1 | session_01R5Bri291aY9bhnojAzJoJp | clouds-new (fixing 4 findings) | -clouds-new |
| 2 | session_01R5Bri3CXBqwoFmYJKAnL6N | sword-core, integration | -sword-core, -sword-all |
| 3 | session_01R5BrhzmkcfwXqo9wL726aq | sword-ground | -sword-ground |
| 4 | session_01R5Bri2syUoTkqumH6x997c | sword-show | -sword-show |
| 5 | session_01R5Bri1uuHQ5uUpPVHs9NZY | sword-things | -sword-things |
| 6 | session_01R5Bri21GEyirKUymvQJPBE | wide-mist-time | -wide-mist-time |
| 7 | session_01R5Bri1Zj5jeHzsUqiESnuk | water-look | -water-look |
| 8 | session_01R5Bri2edoCXnPtJDZq2V7a | ground-grass | -ground-grass |
| idle | session_01R5BrhzAt8gpaN9QZSziWuL | storm, wide-water-ice (fixes on request) | |
| idle | session_01R5BrhzuzxaLRpfEcb5tH5Q | bloom, folk-weather (fixes on request) | |

- With eight at work, small review fixes for idle packages: do them here (the coordinator isn't counted) or wait
  for a place.
- Worktrees in the scratchpad: wt-storm (8094), wt-bloom, wt-clouds (8096, stale); dev dist on 8093.

## EARLIER (2026-12-04 ~06:56 UTC): four sessions at work; folk-blame merged (build 505), waiting on its village test to publish
- **folk-blame merged** on dev (b64f733; branch head d75540f, review fixes with tests). Built as 505. The browser
  village test (tools/tests/folk-blame.js on prairie) runs before publishing; then publish.sh and verify the deployment.
- **Sword design finished** (wf_3d108d24-650; final revision ae457a8): tools/workflows/sword/DESIGN.md and
  r5-prompts/sword-*.txt. The Sword build runs in place 4: session_01R5Bri3CXBqwoFmYJKAnL6N builds sword-core,
  sword-ground, sword-show, sword-things in that order, each branch from the previous head (no stand-ins), and
  sends a line when each is pushed; review and merge them in that order, after the round-5 packages that edit
  powers.js/main.js/touch.js/sound.js. Tell it when something lands on dev so it merges.
- Session 3 (folk-blame) moved on to bloom.

## EARLIER (2026-12-04 ~04:50 UTC): build 479 published; three restarted sessions at work; Sword design and salvage running
- **Build 479 (28004c4) published** on the owner's "Give me playable link with everything done now" (deployment
  8276937976 success): build 439 + cloud-marks (box painting, heaped gathered cloud, lumpy rims) with two review
  fixes (review workflow wf_bb914016-d14: the gathered heap's cap made continuous in ed.y, a seam at a lift's rim;
  ed.has dropped when the map is known empty). Smoke-checked on snow with heat and a lift: marks live, no errors.
  Regression (8fa2f88) and cloud-marks merged; both sessions archived.
- **Restarted sessions (Opus, at most 4 at work; 3 now, the 4th place kept for the Sword build):**

| place | session | packages, in order | branches |
|---|---|---|---|
| 1 | session_01R5Bri291aY9bhnojAzJoJp | clouds-new (carries clouds-volume on; owns the far sky; may use clouds-puffs' recovered puffs) | ccr-b27f577a-uc4k9k-clouds-new |
| 2 | session_01R5BrhzAt8gpaN9QZSziWuL | storm, then wide-water-ice | -storm, -wide-water-ice |
| 3 | session_01R5BrhzuzxaLRpfEcb5tH5Q | folk-blame, then bloom, then wide-mist-time | -folk-blame, -bloom, -wide-mist-time |
| 4 | session_01R5Bri3CXBqwoFmYJKAnL6N | sword-core, sword-ground, sword-show, sword-things | -sword-core, -sword-ground, -sword-show, -sword-things |

- **Briefs for restarts:** tools/workflows/r5-prompts/restart.txt (apply the recovered patch first, push within half
  an hour, push work in progress every 20-30 min, no new sessions) and clouds-new.txt.
- **Still running here:** salvage workflow wf_480ede32-f7c (recovered so far: clouds-volume, storm, folk-blame,
  wide-water-ice, wide-mist-time, bloom, clouds-puffs; the searches' REPORT.md and every patch's independent check
  still to come; when cloud-search-2/3 REPORT.md land, tell the clouds-new session); Sword design workflow
  wf_3d108d24-650 resumed (writes tools/workflows/sword/DESIGN.md and the sword-*.txt briefs).
- Archive the stopped Fable sessions only after the salvage checks have read their transcripts.
- Review notes for the clouds-new session (test gaps found in cloud-marks, none a bug today) are in clouds-new.txt.

## EARLIER (2026-12-04 ~04:05 UTC): the Fable limit stopped every round-5 session; recovering their work; max 4 sessions from here
- **What happened:** at about 03:39-03:53 UTC the account hit its Fable weekly limit (resets 2026-12-11 01:00 UTC).
  Every child made on Fable stopped mid-turn with unpushed work (get_session: unpushed_work true): clouds-volume,
  clouds-puffs, storm, folk-blame, wide-water-ice (its branch has a partial push, 6b1662a), wide-mist-time, bloom,
  cloud search 2 and 3, physics search 1 and 2. They cannot be woken (their model is refused) and children cannot
  read transcripts, so the coordinator recovers them from their transcripts (list_events). The Sword design
  workflow wf_3d108d24-650 also died after its four map agents (their results are cached in its journal).
- **The owner then (04:00 UTC), after switching this session to Opus 5.5:** "Resume work but max 4 total cloud
  sessions though now make sure you dont lose the work the others were working on". Read as: at most 4 child
  sessions at work at once (this coordinator not counted); every stopped session's work is recovered before its
  package goes on. New children: model claude-opus-5-5, effort not set (the owner's "extra high" was asked with
  Fable). The account's Opus 7-day limit shows "allowed_warning": spend carefully.
- **Recovery** (workflow `salvage-r5`): for each stopped session, its file changes replayed from the transcript onto
  its start commit, written as tools/workflows/salvage/<package>/<package>.patch + base.txt + NOTES.md (what it did,
  decided, measured, had left); for the searches tools/workflows/salvage/<name>/REPORT.md. Nothing of theirs is
  merged into the game until a new session has built on it and it is reviewed.
- **Still on Opus and alive:** cloud-marks (session_01R5BrhzACD31DCFTKirbZAS) and regression
  (session_01R5Bri2hZujvNvXw5MqNKeA): told to finish what they have running, push and report, and stop, so that
  the 4 places go to the round's work.
- **Plan for the 4 places** once recovered: (1) clouds (continue clouds-volume from its patch; puffs only as far sky
  if needed); (2) storm, then wide-water-ice; (3) folk-blame, then bloom, then wide-mist-time; (4) the Sword build
  (its design finished here first by resuming the design workflow). Searches are not restarted: their reports are
  recovered from transcripts.
- Regression's finding on build 439 (03:38): flying at about 600 m over the prairie the eye is inside the cloud deck
  and the screen is flat grey; at 300 m the cloud pass costs 2x on the software GPU (camera just under the base).
  The new clouds replace these, but the first new-clouds build must be checked for both.

## EARLIER (2026-12-04 ~03:05 UTC): round 5 started on the owner's word: new clouds, a Storm power, wide powers, stronger growth
The owner, after build 439 (whole): "Yea get rid of these clouds as a whole keep looking through github till you
find a better match closer to the ground with actual density and reactions I also do want it to react to the powers
as well make a storm power option that you can make storms with and besides gravity and fire make all the other
powers full map and the growth should be more powerful full bloom even where plants shouldn't grow and it looks
weird when its full sized make it better".
- **Read as:** (1) the present clouds are replaced entirely (they stay in the link until the new ones are ready; a
  bare sky is worse); the replacement comes from GitHub ideas, sits low, has a body (density) and reacts to the
  world and to every power; (2) the Lightning power becomes a Storm power that makes lasting storms; (3) Water, Ice,
  Storm, Mist, Bloom and Time reach the whole map as the Wind does (Gravity and Fire stay, the owner's word; Space
  stays too: a whole-map portal means nothing; said to the owner); (4) Bloom grows everything fully, anywhere, and
  must look right at full size.
- **Done here first:** `WIDE` in src/game/powers.js (which powers' slider runs on to the whole map; only the wind
  yet). Each package turns its own on: expect one-line clashes there and in powers.test.mjs's "4 m to 50 m" line.
- **Briefs:** tools/workflows/r5-prompts/ (common.txt has the owner's words, who owns what and the rules).
- **Round-5 sessions** (children of this session; newest model, extra-high effort, workflows allowed):

| package | session | branch | job |
|---|---|---|---|
| wide-water-ice | session_01R5Bri2m9hbbW1MKhdJhCqw | ccr-b27f577a-uc4k9k-wide-water-ice | Water and Ice to the whole map |
| wide-mist-time | session_01R5BrhzGS17bVu2nF3vSP6G | ccr-b27f577a-uc4k9k-wide-mist-time | Mist and Time to the whole map |
| storm | session_01R5Bri3KcaC2gQ9FY66FErk | ccr-b27f577a-uc4k9k-storm | Lightning becomes Storm: lasting storms of any size |
| bloom | session_01R5Bri1pBz57nn2YgCEmmG1 | ccr-b27f577a-uc4k9k-bloom | growth: full, anywhere, whole map, right at full size |
| folk-blame | session_01R5BrhzKL8m1t8f3HaJC4v3 | ccr-b27f577a-uc4k9k-folk-blame | the folk blame the player only for what they can perceive to be the player's doing (flying is proof); brief r5-prompts/folk-blame.txt |
| cloud search 3 | session_01R5BrhzA5WfGLyiiLpCGCRG | ccr-b27f577a-uc4k9k-cloud-search-3 | GitHub: clouds as a simulated, reacting body near the ground; report tools/workflows/cloud-repos-3.md |
| cloud search 2 | session_01R5BrhzNE1DjzLSBfuiRrpf | ccr-b27f577a-uc4k9k-cloud-search-2 | told the owner's new words: rank for low, dense, reacting; shortlist first |
| clouds-volume | session_01R5Bri3mGS1UtNiZjhMPXCF | ccr-b27f577a-uc4k9k-clouds-volume | THE NEW CLOUDS, first choice (decided 03:20 on search 3's shortlist, tools/workflows/cloud-shortlist-3.md): the simulation's air box becomes the clouds: a finer simulated cloud volume low over the ground with the light baked in, marched in the quarter-size pass; reacts to every power as physics; then the old noise clouds are removed. Brief r5-prompts/clouds-volume.txt |
| clouds-puffs | session_01R5Bri1W5KRiiHdJQJYCaUF | ccr-b27f577a-uc4k9k-clouds-puffs | second choice built at the same time, and the likely far sky: lit ellipsoid puffs (Cesium's idea, Apache-2.0). Whichever looks and runs better wins. Brief r5-prompts/clouds-puffs.txt |

- **The Sword (asked 2026-12-04 ~03:10 UTC, in the owner's words, whole):** "Also add a day of sword power make sure
  the places that are cut are perfect and this one should be the most powerful one let me get precise cuts where I
  want it and of anything from portals to sand to the ground for the strong strongest move give the dao of sword 2
  places one where your just a powerful sword cultviator and one where your abilities can cut everything from time
  and space change the ui when im on those special powers to allow me to access more abilities cause these ones
  should each have 5 different abilities each one not like the other at least when it comes to the latter 2 the
  first 3 should just be super versions for the more powerful one the animation and the effects should show it
  though continue working on everything else as well use as many sessions as you need I have alot of usage so you
  can start cloud sessions ultracode allowed as well".
  Read as: an eleventh power, the Sword (Dao of the Sword), the strongest; exact cuts placed where wanted with
  perfect faces, of anything (ground, sand, trees, water, portals ...); two realms (a sword cultivator; the Dao of
  the Sword, which cuts time and space too); five unlike abilities in each; in realm II, 1-3 are super versions of
  realm I's 1-3 (animation and effects must show it), 4-5 are new; the interface changes while the Sword is chosen.
  Asked whether the folk should be spared, the owner answered (03:15 UTC): "No cut them and they are highly
  aggressive to alot of powers make the only react to powers that can forsure be blamed to me from there field of
  awareness things like mist and other stuff are not mine same for lighting and stuff unless I start flying which
  proves I have powers". So the Sword cuts people and animals too (cleanly, no gore), and a new package folk-blame
  reworks whom the folk blame. The first design run (wf_1f498b10-778) was stopped five minutes in and restarted
  with this.
  **Design workflow wf_3d108d24-650** (map the code, three designs, judges, spec, sceptics, revision) writes
  tools/workflows/sword/DESIGN.md and the briefs tools/workflows/r5-prompts/sword-common.txt, sword-<package>.txt.
  When it ends: read them, commit, start one session per package (branches ccr-b27f577a-uc4k9k-sword-<package>).
- **Then:** review each branch (tools/workflows/review-branch.js), merge (storm and the wide packages touch
  powers.js in different branches of one if-chain), regression, publish, tell the owner in plain words.

## EARLIER (2026-12-04 ~02:40 UTC): build 439 published (the clouds brought down); checks and three repo searches run on
The full record is NOTES.md, "Sand and snow back to 5 ms, the powers mark the clouds, full screen by itself".
- **Published: build 439 (efeda4b).** The owner, on build 434 in the desert (picture:
  tools/workflows/owner-434-desert-clouds.jpg): "The clouds are way too high bring them down relative to the ground
  also maybe look for different clouds on github that fit this better". Done: the base stands 370-490 m over the
  ground (was 730-1090 m); the figures are CLOUD_LIFT, CLOUD_BASE_K and the three dips in wgsl/common.js, so
  "higher" or "lower" is one figure. Pictures before the publish: desert (start, toward the sun, from 500 m up),
  prairie (start, a storm held: the storm's cloud hangs low and dark, the ground is not fogged). The plain cloud
  shaders are no longer build 426's to the letter (four figures differ), their shape is the same.
  The second half of the ask is the cloud search 2 session below.
- **Before it: build 434 (f36d6f3).** The owner asked for the link as soon as the cloud reactions worked, said the
  checks may go on in the background, and wants the link to go full screen by itself from now on. In it:
  the sand-and-snow fix (GRANULAR back to build 222's text; 30 ms a run on the phone at 426, 5.1 at 222), the
  powers' marks on the clouds, full screen at the first touch plus a home-screen manifest.
- **Asked of the owner:** a new Quick check. To read in it: 'sim: sand and snow' near 5 ms a run; 'sim: water
  depth' a run against 1.06 at 426; 'pass: clouds' (marks will be live for most of the route: the marked shaders'
  cost is in that number; with no marks it should be near 426's 2.34 ms: the plain shaders have 426's shape, and
  lower clouds fill a little more of the screen).
- **Cloud marks as published** (reworked at f36d6f3 after the review workflow's findings): two shader forms, marks
  last minutes (EDIT_TAU 300, EDIT_LIN 1200), fading on a 2 s tick, 12 stamps (heat, crush, slam, lift, gather,
  gale, great whirl, wide rain, wide freeze, black hole, called storm, time back and fast). cloud-edits.js's
  pictures show a hole burnt in a grey deck 600 m ahead.
- **Not yet done from the reviews** (none blocks play; the sim.js nits went at f146be3, 'sand and snow' stays in
  `restOk` and `seen` on purpose, diagnostic only): the 1 MB copy after a painting is
  untimed; a heal does not lower the bound (the marked shaders stay on until the bound fades); paint and copy only
  the stamps' rectangle; warm the paint pipeline in a load frame. Review run: wf_caff9782-7ab (its journal is under
  this session's subagents/workflows folder; the lens results are quoted in NOTES.md where they changed the code).
- **In flight** (all children of this session; message them, or read their branch):

| package | session | branch | job |
|---|---|---|---|
| sand-verify | session_01R5Brhzhvw5vkJBjHV8VupT | ccr-b27f577a-uc4k9k-sand-verify | DONE, merged (notes/sand-verify.md): the fix is right, no source change. GRANULAR is byte-identical to 222's; rest-ab bit-identical everywhere; rehearsals clean. Two things to remember: the software GPU's timestamps DID show sand +38 % at 426 (so time stages here before and after); 'ground state' is about 60 % slower than 222 on the software GPU at 426 and now, though the phone showed 2.4 -> 2.51 ms: watch it in the next phone report. If the phone still shows sand slow: try ?tex16 |
| cloud-marks | session_01R5BrhzACD31DCFTKirbZAS | ccr-b27f577a-uc4k9k-cloud-marks | told to merge f36d6f3, then: no-compile and place-change with a power stamping, pictures at 1/3/5 min and from flight, marked-vs-plain cost ratio, rectangle painting if the ratio is over 1.1 |
| regression | session_01R5Bri2hZujvNvXw5MqNKeA | ccr-b27f577a-uc4k9k-regression | still-ab vs 426, no-compile, place-change, rehearsals, costs (on 43c405f: rerun the cloud parts on f36d6f3) |
| cloud-light | session_01R5Bri1nfxds7WtanPg7eJA | ccr-b27f577a-uc4k9k-cloud-light | DONE, nothing shipped: no cheaper sunlight met the bar (>= 0.1 ms, no visible change). Its counts and pictures are in notes/cloud-light.md (merged). Where the reads go: the weather read at every step in the slab, 10-30 a ray; skipping empty sky would be its own package |
| physics search 1 | session_01R5Bri4Sw8iG13TGFRxdYsR | ccr-b27f577a-uc4k9k-physics-water-wind | the owner asked for two sessions searching GitHub for physics ideas, with the security checks: water, wind, air, weather; report tools/workflows/physics-repos-water-wind.md |
| physics search 2 | session_01R5Bri1pZKMeskogUE3mkiG | ccr-b27f577a-uc4k9k-physics-ground | the same for the ground and everything else; report tools/workflows/physics-repos-ground.md |
| cloud search 2 | session_01R5BrhzNE1DjzLSBfuiRrpf | ccr-b27f577a-uc4k9k-cloud-search-2 | the owner asked for different clouds from GitHub that fit the game better (their picture: flat, lens-shaped, grainy-rimmed, evenly white); same security rules; report tools/workflows/cloud-repos-2.md |

- **Next:** fold the sessions' results as they arrive (merge the three reports, tell the owner the top picks in
  plain words; third-party code is never copied or run, ideas only); do the review nits; merge cloud-light if it
  earns it; regression on the merged head; republish; read the owner's Quick check.
- **sand-rest (d9b6afb) must not be merged as it is**: it builds on the granCell + barrier form that cost 6x on the
  phone; a redesign would decide rest in a separate small pass.
- New child sessions: the owner asked for the newest model at extra-high effort and allowed multi-agent workflows.

## EARLIER (2026-12-03, late): the owner stopped the rounds; build 426 published
The owner asked to compile everything finished into a playable link and stop everything else. Done:
- **Stopped**: the round-3 plan workflow (it had not finished), the branch monitor, and the sessions still at work
  (sand-rest, its two reviewers, the look-far sceptic) were interrupted. Rounds 3 and 4 did not run.
- **Merged and published**: round 1, plus eight of the nine round-2 packages (far-flight, air-flowers, gov-knobs,
  sharpen, village-grass, villages-look, snow-valley, and lifecycle, merged as 02fc32d after its reviewer said merge).
  Regression on build 425 (the same game code as the published 426, which only adds this file and saved workflow
  inputs): unit tests, `move-harness --check`, the three rehearsals, place-change, no-compile. No
  integration review or look panel was run on this merge (step 6 below was skipped at the owner's request).
- **Not merged**: sand-rest (`ccr-b27f577a-uc4k9k-sand-rest`): its two reviews had not reported. After the stop the
  session finished the runs it had queued (head d9b6afb: rest-ab all same at levels 0 and 1, `?rest=0` runs, still-ab
  pixel-identical in 13 views) and waits for review. Reviewer session_01R5Brhz2JCASax89wVqEhZV reported
  after the stop: verdict merge, no findings (reviewed 53c9f65; d9b6afb adds only notes). The second reviewer
  (session_01R5Bri1ScDUCTkikVuWpdqt) had not reported. Not merged: the owner stopped the work; merge only if they ask.
- **Ready for whoever resumes**: round-3 audits (`AUDIT-R3.md`, `tools/workflows/r3-audit/`), seven of eight
  sceptic verdicts (`tools/workflows/r3-sceptic/sceptic-<lens>.json`; look-far had not reported), the coordinator's
  round-3 instructions for the plan workflow's `extra` arg (`tools/workflows/r3-coordinator.txt`: about 12
  packages, an owner's-experience package, the page-1/page-2 rulings, cloud height untouched), `tools/workflows/postmerge-brief.md`. The round-2 notes are not
  yet folded into NOTES.md (`notes/<package>.md` hold them).
- The owner was given the link to build 426 with a short checkpoint message. The cloud-height question is still theirs.

## EARLIER (2026-12-03 17:20 UTC): round 1 done and published (build 324), round 2 starting
- **Round 1** (performance first, then the worst-looking things): nine packages, each built by its own cloud session,
  reviewed by a reviewer session, fixed, merged here: land-lod, measure, governor, ground-shader, villages-life,
  window-move, plants-folk, sim-tiles, clouds. What each did, and the merge notes that matter later, are in NOTES.md
  "Round 1: performance first ...". Regression before the publish: all unit tests, `move-harness --check`, the three
  Quick check rehearsals (errors: none, 0 hitches) and the Costs run; pictures at 30 and 300 m in the prairie,
  desert, snow and the grey test place look right. Published as **build 324**. The owner has not been messaged:
  the checkpoint comes after round 4.
- **Round 2**: audited by four auditor sessions on dev + the then-pending packages (`AUDIT-R2.md`). Planned by
  `tools/workflows/round-plan.js` (a sceptic per lens, then planner -> critic -> final), rendered into `PLAN-R2.md`
  with `tools/workflows/render-plan.py`. Sessions, reviewers and merges are listed below as they start.
- **Round 2 sessions** (started 17:23 UTC from 92593f4; each read `tools/workflows/r2-prompts/<package>.txt`). Merge
  order: far-flight -> air-flowers -> sand-rest -> gov-knobs -> snow-valley -> sharpen -> village-grass ->
  villages-look -> lifecycle.

| package | session | branch | reviewer |
|---|---|---|---|
| sand-rest | session_01R5Bri1x4kZLNXB4ghHP2V8 | ccr-b27f577a-uc4k9k-sand-rest | session_01R5Brhz2JCASax89wVqEhZV, session_01R5Bri1ScDUCTkikVuWpdqt |
| far-flight | session_01R5Bri1YjZ4ThrUiWE7En3A | ccr-b27f577a-uc4k9k-far-flight | session_01R5Bri2zPwN3JFDmhHcaghd, session_01R5Bri3UDFrM4fBzawBPsPY; MERGED 72f1e6e |
| air-flowers | session_01R5Brhyy6iRPLXBAU4JSLN8 | ccr-b27f577a-uc4k9k-air-flowers | session_01R5Bri4fPzVWJq7Y6WVxBQZ, session_01R5Bri3bptsns6HaASKG3Pi; MERGED 19683fb |
| gov-knobs | session_01R5Bri44Ag32STfZDSqtNVg | ccr-b27f577a-uc4k9k-gov-knobs | session_01R5Bri1icPXHT4iXCccYSgd, session_01R5Bri49wgZND8XvKc41Dxu; MERGED fae31d0 |
| sharpen | session_01R5Bri3zcMh6Yo2XaMDFQgn | ccr-b27f577a-uc4k9k-sharpen | session_01R5Bri2mr88vyZaDD2xednt; MERGED 70315c9 |
| village-grass | session_01R5Bri1ihLKPB7GMfJWrWvn | ccr-b27f577a-uc4k9k-village-grass | session_01R5BrhzYqjatjmKAprYVaGv; MERGED cf8858a |
| villages-look | session_01R5BrhzLQ7kVgmiDtEKqsSq | ccr-b27f577a-uc4k9k-villages-look | session_01R5BrhzTUXfbnTJUXS8w2jj, session_01R5BrhzVBiYsi96RJrTQ1Nh; MERGED 5b31046 |
| snow-valley | session_01R5Bri2wQLrSxdgSH9FHxv4 | ccr-b27f577a-uc4k9k-snow-valley | session_01R5Bri3rNWRs3Ns1kijNqMF, session_01R5Bri3gs1xtbFBnaGwaidL; MERGED 98ad05d |
| lifecycle | session_01R5Bri24KYCxKMtAZKbGdrc | ccr-b27f577a-uc4k9k-lifecycle | session_01R5Bri3GwbdTG7o27JiuDYb; MERGED 02fc32d |
- **Round 3 audit** (started 19:27 UTC, early, on `ccr-b27f577a-uc4k9k-preview-r3` = dev + the seven round-2
  packages still in review, merged locally; prompts `tools/workflows/r3-prompts/audit-<lens>.txt`, leads
  `tools/workflows/r3-leads.md`): gpu session_01R5Bri3Tjjo2zWBBYJfPaZz, sim session_01R5Bri1ymSq9Q92Wtx5ZSo5,
  look-near session_01R5Bri4DYjeaknUSvw8MHLk, look-far session_01R5BrhzkUxzivrzLcJ7woZ6, integration
  session_01R5Bri2zcKsSzkbKHULLdVh, phone session_01R5Bri3SmSY8AiBw8oXaEg5, page session_01R5Bri3Uc5WhBAmc2sj1eZX,
  owner session_01R5Bri1RyFq8UUsf1LosibU. Reports are kept as they arrive in `tools/workflows/r3-audit/<lens>.md` and
  put together in `AUDIT-R3.md`; the plan is made once round 2 is merged. Each report gets a SCEPTIC cloud session
  (`tools/workflows/sceptic-brief.md`, prompts `r3-prompts/sceptic-<lens>.txt`) that tries to refute every finding by
  measurement; its JSON verdicts replace the plan workflow's own read-only sceptics: gpu session_01R5Brhz2NvAgnYgXHQWCyxv,
  phone session_01R5Bri1QoZxrgrBBWmUWbXG, owner session_01R5Bri1vdgPpwWAtH7yRzwC, sim session_01R5Brhzq4oHfm7MdqheZiqo,
  integration session_01R5Bri3e6aH94Fu7Q56f7uY, look-near session_01R5Bri27otPTqgXpMD7tG6J, look-far
  session_01R5BrhzAbmGtixad5JeF1uP, page session_01R5Bri2NQitNPR9W1uhJbMh. All eight reports are in `AUDIT-R3.md`.
- **How a round runs** (from round 2's middle on; the owner asked for the best quality whatever the token cost):
  1. Audit: eight auditor cloud sessions from round 3 (lenses gpu, sim, look near, look far and air, integration,
     phone rules and robustness, page and CPU work, owner's experience), each told to follow
     `tools/workflows/auditor-brief.md` and send its report. Collect the reports into `AUDIT-R<n>.md`.
  2. Plan: Workflow `tools/workflows/round-plan.js` with args {round, sha, audit, prior, leads, scratch, code}
     (a sceptic per lens, then planner -> critic -> final; about 12 packages from round 3).
     Render it: `python3 tools/workflows/render-plan.py <output json> <n> <sha> > PLAN-R<n>.md`. Commit both.
  3. Implement: one cloud session per package (`create_session`, branch `ccr-b27f577a-uc4k9k-<package>`), each told
     to follow `tools/workflows/session-brief.md`, its section of the plan, and to report with send_message.
  4. Review: two independent reviewer cloud sessions per branch, following `tools/workflows/reviewer-brief.md`
     (`r<n>-prompts/review-<package>.txt` and `review2-<package>.txt`, the second with its own focus). Send the
     confirmed findings to the implementing session; it verifies, fixes or rebuts each one.
  5. Merge here one at a time, by readiness within the plan's order constraints. After each merge: build, unit
     tests, a rehearsal.
  6. After the last merge: an integration-review session (how the merged packages interact) and a look-panel
     session (pictures of the published build against the new one, every place). Fix what they confirm.
  7. Regression, fold `notes/*.md` into NOTES.md (as round 1's were), update this file, publish.
- The cloud height (afar-1): answered by the owner on 2026-12-04 ("way too high, bring them down relative to the
  ground"): the base came down to 370-490 m over the ground (`CLOUD_LIFT`, `CLOUD_BASE_K` in wgsl/common.js). Higher
  or lower from here is one figure; ask the owner how it looks.

## Coordinator changed (2026-12-03 10:40 UTC)
A new coordinating session, `session_01R5Bri2bX21ZErPTnAC9z8G`, took over from `session_01XG1DZ5MJv2pKy4j7GKba5H`
(that one is gone). **The development branch is now `ccr-b27f577a-uc4k9k`** (it started equal to
`ccr-d59877e4-vnyh0i` at ee8f974; the old branch is left as it was). Parallel sessions branch from it with
`outcome_branch` `ccr-b27f577a-uc4k9k-<package>`. The audit-and-plan run never returned (no AUDIT-222.md), so it
was split: `perf-plan` (planner -> critic -> final, from the verified phone-report findings, condensed in
`tools/workflows/phone-findings.md`) and `quality-audit` (5 lenses: afar and near with pictures, sky cost,
integration/limits, merge correctness; a sceptic each). The performance packages start first; the quality packages
are planned from the audit once the performance packages' files are known. The plan is in `PLAN-227.md` once
written. Note: a fresh clone is shallow; run `git fetch --unshallow origin` before building or the build number
is wrong.

The owner then asked (11:00 UTC): "after you're done do 3 rounds of reviews and implementations and fixes or pretty
much what you just did with the same agent usage and cloud session usage allowed for all then come back to me". So:
round 1 (this one) + three more rounds of audit -> plan -> parallel sessions -> adversarial review -> merge -> fix,
then the checkpoint to the owner. Don't message the owner between rounds.

Round 1 performance sessions (started 11:50 UTC from 08a1da8; plan in PLAN-227.md; each told to read
tools/workflows/session-brief.md, report with send_message and wait for its review):

| package | session | branch |
|---|---|---|
| governor | session_01R5Bri2iKnco7sAYLimu8zu | ccr-b27f577a-uc4k9k-governor |
| sim-tiles | session_01R5Bri2MmXnd8xGpufEJDVn | ccr-b27f577a-uc4k9k-sim-tiles |
| land-lod | session_01R5Bri1a8eo97HSYUzUbFEc | ccr-b27f577a-uc4k9k-land-lod |
| ground-shader | session_01R5Bri1J3GQXL1jfb82LPhq | ccr-b27f577a-uc4k9k-ground-shader |
| plants-folk | session_01R5Bri3ftyisB97xFZWREVa | ccr-b27f577a-uc4k9k-plants-folk |
| window-move | session_01R5Bri4g5Qwi7PL9FDBxCfQ | ccr-b27f577a-uc4k9k-window-move |
| measure | session_01R5BrhzRTy7bDyMGwBBjrwa | ccr-b27f577a-uc4k9k-measure |
| clouds (quality, 12:28) | session_01R5Bri2tdAV4FaHPmQVquSx | ccr-b27f577a-uc4k9k-clouds-r1 |
| villages-life (quality, 12:28) | session_01R5Bri1uroGjJqQs6eHBNNx | ccr-b27f577a-uc4k9k-villages-life |

Add-ons sent: merge-1 (far light mirrored at the rim) to ground-shader; near-3 (houses cut on horizontal distance) to
plants-folk. The quality audit is AUDIT-227.md; round 1's quality packages and what waits for round 2 are at the end
of PLAN-227.md.

Round 1 progress (13:35 UTC): merged into the dev branch after review and fixes: land-lod (bf61dd4), measure
(52f8172), governor (f3275b1). Reviews now run in reviewer cloud sessions (tools/workflows/reviewer-brief.md; this
container's two local review workflows overloaded it to a load of 20); the implementing session checks each finding
itself and fixes or rebuts it, which replaces a separate sceptic. Reviewer sessions: land-lod
session_01R5Bri22Z8bbb54hZiPR8hX, measure session_01R5Bri36BT3x5rNW69p8p1h, ground-shader
session_01R5Bri4UfphLST9uNTvrBat (verdict merge, one small fix asked), villages-life session_01R5Bri3bVJXjrbUHVRedh4u.
Merged since: ground-shader (b936c84), governor's follow-up (b5ce7d2 + ce0b9de), villages-life (1aab087),
window-move (6c5cdeb + c020d1b). plants-folk reviewer: session_01R5Bri1W8JL7QeK3iL3kGhM. Clouds pushed to
ccr-b27f577a-uc4k9k-clouds-r1 (not -clouds). Reviewers: clouds session_01R5Bri1Pgqp4PvZuEnXFFyU, sim-tiles
session_01R5Bri2YKHWR6hcc87T1EFS (started while sim-tiles still runs its A/B matrix).
Round 2 audit started early (15:08) on dev + the three packages under review merged locally (auditor brief
tools/workflows/auditor-brief.md, leads tools/workflows/r2-leads.md): gpu session_01R5Bri1cJrnLuMzTp8gFaMD, look
session_01R5Bri4VzhA6iS9vnjdiRKL, sim session_01R5BrhytdaFRaUjFVik2LRz, integration session_01R5Brhz4MEEgm5PK8g33hZT. sim-tiles' destroy must sweep this.scratch, this._moveRes and shiftUBO (window-move makes them at load on worlds).

Review before merge (local variant): `tools/workflows/review-branch.js` (args: name, branch, worktree, base_sha, base_port,
branch_port, scratch, spec, notes, round): check the branch out in a worktree with the dev branch merged in, build
it into its own dist, serve it on another port, run the workflow, send the confirmed findings to the session to fix.

## The project and the owner
- biomesss: a WebGPU physics sandbox (powers acting on living worlds), played by the owner on a Samsung S23 Ultra,
  Chrome for Android, landscape, touch, 30 fps target. Live at https://zubersss.github.io/biomesss/ (build number
  on screen). Latest published: **build 324** (round 1: performance first, see NOW above). Before it, build 222 (the ten sessions' work: the view from afar and from high up, dense
  clouds you can fly into, villages placed across the world and seen from afar, better people and animals; on top of
  build 134's villages, people and animals that react to the powers).
- The owner is not a programmer. Decide technical things yourself; ask the owner only about money, accounts,
  asset rights or taste. Never spend money or create accounts without asking.
- After each publish, send the owner a short checkpoint: the link; what's new; three things to try; what to paste
  back (the Quick check report from the in-game menu); known problems. Plain words, no jargon.

## Branches and publishing
- Development branch: `ccr-b27f577a-uc4k9k` (everything is merged here; the older `ccr-d59877e4-vnyh0i` is left as it was). Commit and push there.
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
