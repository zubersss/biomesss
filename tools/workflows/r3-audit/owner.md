AUDIT owner of ccr-b27f577a-uc4k9k-preview-r3 at d8a0992 (build 386)

Overall: the game itself reads well to a first-time player on the phone. The world loads, the HUD is clean, the menu works, and the Quick check and Costs flows end on a clear "Copy results" screen ("Copy this text and paste it back to Claude"). The rehearsals (check, costs) end "errors: none". The owner's experience is let down by small things around the game:
- one real bug: since Dec 2, every world sound except wind is silent (fire, water, rain, slides, storm, steam);
- the Quick check tells the owner to "choose a power" while the controls are hidden, and nothing says it plays itself;
- the menu, a rotation or leaving the app can quietly spoil or abort a check;
- the start screen at the phone's real size (748x298 CSS, from phone-222.txt) has titles spilling out of the cards and an out-of-date subtitle;
- the error screen asks the owner to send its text but has no Copy button;
- nobody knows how long loading takes on the phone, because the report does not say.
Every fix below is text, CSS or a few lines of page code: no GPU cost and no per-frame cost. None of the findings sits in a round-2 package. The sound bug is older: it is in published builds 222 and 324.

Pictures (in this auditor's scratch, /tmp/claude-0/s/591838420823/scratchpad/shots/, 748x298 CSS at dpr 2 or 3.75): phone-1-start.png, phone-3-first.png, phone-4-menu.png, phone-8-report.png, phone-9-error.png, qc-start.png, plus rig-1-start.png (1204x540) and s23-1-start.png (914x411, a 2400x1080 canvas). Each picture is described in words below.

## owner-1 [quality] Fire, water, rain, slides, storm and steam make no sound: a line comment swallowed their assignments
- severity: high; effort: S
- files: src/main.js:476, frame()
- evidence: the line reads `heard.wind = Math.max(...);   // (flying fast, the air rushes past) heard.fire = pr[48]; heard.water = pr[49]; heard.slide = pr[50]; heard.storm = pr[51]; heard.rain = pr[52]; heard.boil = pr[53];`. Everything after `//` is a comment. `git log -L` shows commit 9013d63 ("Rushing air while flying", Dec 2) turning the working line from 201a113 into this. grep finds no other assignment of heard.fire, water, rain, slide, storm or boil anywhere in src. So they stay at their initial 0, and Sound.update (src/audio/sound.js:85-90) sets the gain of fire, crackle, water, waterLow, rain, slide and steam to 0 every frame. Only the wind, footsteps, thunder, taps and the held-power tones still play. The commit is in published builds 222 and 324.
- fix: put the six assignments back on their own line, after the comment.
- gain: the owner hears fire crackle, water, rain, sand and snow slides, the storm and steam again, as designed.
- phone cost / risk: none. These are six stores; the audio nodes already exist and are already updated every frame (to 0).

## owner-2 [quality] The Quick check and the Costs run open with "Choose a power ..." while the controls are hidden, and nothing says the check plays itself
- severity: medium; effort: S
- files: src/main.js:248 (play: `if (!bench && ...) shell.toast('Choose a power · ...', 7000)`), src/main.js:279-283 (startBenchmark awaits play() and only then makes `bench`), src/main.js:509 (the progress hint)
- evidence: play() sets bench = null at its start, and startBenchmark only creates bench after play() returns, so the toast condition is always true during a check. Run on the rig (the Quick check button tapped at 748x298): toast = "Choose a power · set its size on the right · hold the big button and slide your thumb to send it", opacity 1; touch layer visibility hidden; menu button shown. qc-start.png shows that tip over the prairie with no controls on screen. The only sign of the check afterwards is the small 12 px uppercase hint under the aim mark, "measuring 0:30 of about 3:42".
- fix: give play() a flag (play(id, { bench: true })) and skip the toast when it is set. In startBenchmark, after bench.start(), toast for about 8 s: "The check plays by itself for about 4 minutes. Please don't touch the screen. The results come up at the end." Change the hint to "Quick check: 1:30 of 3:42 · hands off" (and "Costs: ..." for the Costs run).
- gain: the owner knows what is happening and what to do: wait, then copy.
- phone cost / risk: none (one toast). The bench-dry rehearsal is unaffected.

## owner-3 [robustness] The menu, Reset, "Choose another place" or leaving the app can spoil or abort a check without a word
- severity: medium; effort: S
- files: src/main.js:619-628 (shell.onMenu), src/core/bench.js:306-307 (interrupted() returns at once unless it is a Costs run in its parts or sweep phase), src/main.js:625-627 (visibilitychange), site/index.html (#menu)
- evidence: during a check the menu button stays visible (computed display flex, checked on the rig).
  - Opening the menu pauses the run. For the Quick check, bench.interrupted() returns at once, so the report does not mention the pause.
  - "Reset the world" during a check resets the world mid-route, and nothing records it.
  - "Choose another place" drops the run with no message.
  - Leaving the app adds "the page was hidden during the run: timings after that are not to be trusted" to the errors, but the run carries on, so the owner only learns at the end that the 4 minutes were wasted.
  - The menu already fills the phone's 298 CSS px height exactly (phone-4-menu.png: 5 pills from top 26 to bottom 570 of 596 device px). Any new entry would fall off the screen, because #menu has no scroll.
- fix: while a bench runs, the menu shows two pills: "Carry on with the check" and "Stop the check" (which goes back to the start screen). If the page was hidden during a check, toast on return: "The check was interrupted when you left the page. Its numbers may be off: start it again when you can." For the Quick check, add "paused N s" to the errors (the Costs run already re-measures). Give #menu .box `max-height: 100%; overflow: auto`.
- gain: no wasted 4-minute runs, and no untrustworthy numbers pasted without the owner knowing.
- phone cost / risk: none. Touches the menu handler only.

## owner-4 [quality] Start screen at the phone's real size: titles spill over the card tops, SOON covers two titles, two dead cards, and the subtitle is out of date
- severity: medium; effort: S
- files: site/index.html (#start CSS, .card, `<p class="sub">`), src/ui/shell.js:5-12 (PLACES), src/ui/shell.js:46-58 (showStart)
- evidence: phone-1-start.png (748x298 CSS at dpr 3.75, the phone's own size).
  - The six cards are 110x124 CSS px. The "Snow mountain" title plus its 4-line description is taller than that, so the title runs off the top edge.
  - The SOON badges sit on top of the "Autumn" and "Tropical" titles.
  - Forest and coast are not in AVAILABLE, so they show as dimmed SOON cards that do nothing when tapped.
  - The buttons wrap onto a second line, taking 85 px of the 298.
  - The subtitle still says "Five small places. Wind, fire, water, gravity and ice are yours to play with." There are three 21.5 km worlds plus the test ground, and ten powers.
  - At 1204x540 and 914x411 everything fits.
- fix:
  - Leave out the places that are not available (in showStart: `if (!ok) continue;`), which gives 4 cards of about 170 px.
  - Add `@media (max-height: 340px) { .card span { display: none } }`, or give the cards a smaller font there.
  - New subtitle: "Big worlds to walk and fly across. Ten powers to play with: wind, fire, water, gravity, ice, lightning, mist, bloom, time and space."
- gain: the first screen the owner sees looks finished and tells the truth.
- phone cost / risk: none.

## owner-5 [quality] Developer buttons on the start screen sit beside the two the owner is asked to use
- severity: low; effort: S
- files: site/index.html (#startRow: benchBtn "Full benchmark (10 min)", the "Phone probe" link)
- evidence: phone-1-start.png. The owner is asked for Quick check and Costs only. The 10-minute full benchmark runs on the test ground, and the phone probe is a developer page. These two make the button row wrap at phone size.
- fix: show Full benchmark and Phone probe only with ?dev (the full benchmark stays reachable with ?bench=full). Relabel the two kept buttons "Quick check (about 4 min)" and "Costs (about 4 min)" (the rehearsals: the check route is 3.70 min and the Costs run 3.75 min, before loading).
- gain: fewer wrong taps, and one row of buttons on the phone.
- phone cost / risk: none.

## owner-6 [robustness] The error screen asks the owner to send its text but offers only Reload
- severity: medium; effort: S
- files: site/index.html (#message, window.showProblem, the msgBtn handler); the same copy code as src/ui/shell.js:96-104 (_copy)
- evidence: phone-9-error.png. It reads "The graphics chip reported an error. Please send the text below to Claude." Under it is the detail in a small pre block (11 px) and one gold button, Reload. Copying means a long press, a selection drag and Copy on a 298 px-tall screen. Reload throws the text away. The same holds for "Something went wrong ... Please copy the text below and send it to Claude."
- fix: add a gold "Copy the text" button, shown when there is detail text. It calls navigator.clipboard.writeText(detail), falls back to select plus execCommand('copy'), and then shows "Copied. Now paste it into the chat." Make Reload the plain (non-gold) button.
- gain: when something breaks on the phone, the error actually reaches the coordinator.
- phone cost / risk: none.

## owner-7 [quality] The results screen is titled "Benchmark finished" for every run, and Close loses the results for good
- severity: low-medium; effort: S
- files: src/main.js:612-618 (finishBenchmark: `shell.report('Benchmark finished', text)`), src/ui/shell.js:91-95, site/index.html (#report)
- evidence: phone-8-report.png. The title is "Benchmark finished" for the Quick check and Costs too. The text lives only in memory (window.__benchReport). One tap on Close, a reload, or Android killing the tab in the background, and the 4-minute run is gone. Nothing in src saves it (grep localStorage: only the governor's levels).
- fix: title it by kind ("Quick check finished", "Costs run finished"). In finishBenchmark, save the text with localStorage.setItem('biomes.lastReport', ...) of about 5-8 kB, inside try/catch. On the start screen, show a "Last results" pill when a saved report exists; it reopens the report screen.
- gain: a run the owner forgot to copy can still be sent.
- phone cost / risk: none (one write per run).

## owner-8 [quality] Loading: stage names are developer words, the bar sits at 99 % through the warm-up, and no report says how long loading took
- severity: medium; effort: S
- files: src/gpu/sim.js:148 (`'Preparing the world: ' + sp.name`), src/main.js:207-245 (the warm-up: 48 settle steps and 40 calibration frames under 'Warming up' at 0.99), src/main.js:556-569 (the report info lines)
- evidence: load texts sampled every 50 ms on the rig (prairie, 748x298):
  - Starting the graphics 2 % → Building the land 8-48 % → Sending the land to the graphics chip → Preparing the world: gravity / wind / water flux / water depth / sand and snow / ground state / rain and shadow / fine detail / cover / light / flowers / flowers near / giants near / grass near / particles / probe / folk probe → Preparing the picture 80 % → Preparing the sky 90 % → Warming up 99 %.
  - The bar sat at 99 % from 25.6 s to 73.2 s, 65 % of the load. That share is the software GPU's; on the phone it is the 48 settle steps plus 40 frames with a 160-unit load burst, which I estimate at a few seconds stuck at 99 %. That estimate is not measured.
  - Neither the Quick check nor the Costs report has a load time, so the owner's wait has never been measured.
- fix: show "Preparing the world" with no stage name ("probe", "folk probe", "water flux", "ground state" mean nothing to the owner). Move the bar from 0.90 to 1.00 across the settle steps and the calibration frames (one shell.loading call each). Keep timestamps in play() (start, land built, engine loaded, warm-up done) and add one line to the bench info: "loading took 6.2 s (land 1.9, graphics 2.8, warm-up 1.5)".
- gain: the bar never looks frozen, and the next Quick check tells us how long the owner waits. That is the first fact needed to shorten it.
- phone cost / risk: none per frame. About 40 extra DOM text writes during loading.

## owner-9 [quality] The first tip does not say how to walk, look or fly
- severity: low-medium; effort: S
- files: src/main.js:248 (the first toast), src/main.js:396 (the flight tip, shown only after the first take-off)
- evidence: phone-3-first.png. The only first-play text is "Choose a power · set its size on the right · hold the big button and slide your thumb to send it" (7 s). Nothing says that the left thumb walks (the stick only appears where the thumb lands, so it is invisible until touched), that dragging the right side looks around, or that the wing button flies. The page-turn button (two dots) has no label either.
- fix: two tips in turn. First, 5 s: "Left thumb: walk · right thumb: look around · wing button: fly". Then, 6 s: "Choose a power (the two dots show five more) · set its size on the right · hold the big button and slide to send it".
- gain: a new player, or the owner after a break, finds every control in the first 15 seconds.
- phone cost / risk: none.

## owner-10 [robustness] Turned to portrait, the game keeps running behind the "Turn the phone sideways" cover
- severity: low; effort: S
- files: site/index.html (#rotate is shown by `@media (orientation: portrait)` only), src/main.js (nothing pauses)
- evidence: on the rig I switched the viewport from 748x298 to 298x748 mid-play. #rotate covered the page, and pacer.running stayed true: frames, the simulation and the governor all kept going. During a check that silently feeds the run frames that nobody sees. When the viewport went back to landscape, the canvas (1496x596) and the controls came back right.
- fix: add a matchMedia('(orientation: portrait)') listener that pauses like the menu does and resumes on landscape. During a check, treat it like leaving the page (owner-3).
- gain: no heat or battery spent on a hidden picture.
- phone cost / risk: none.

## owner-11 [quality] The build label is a hidden button inside the walking-stick area
- severity: low; effort: S
- files: site/index.html (#ver: `pointer-events: auto`, in #hud, which comes after #touch in the page, so it lies on top of it), src/ui/shell.js:31 (a tap on it toggles the frame meter)
- evidence: #ver sits at the bottom left, about 120x18 CSS px, inside the left 42 % of the screen where the walking stick starts. A thumb landing on it toggles the frame meter instead of walking. The meter is already in the menu.
- fix: set `#ver { pointer-events: none }` and drop its click handler. Keep the label itself.
- gain: no surprise meter, and no lost stick touch.
- phone cost / risk: none.

## Three things for the owner to try after round 3 (plain words)
1. Light a fire in the tall grass of the prairie, then pour water on it: you should now hear the crackle, the hiss of steam and the water. Tell us if any sound is too loud or missing.
2. Run the Quick check without touching the phone until the results screen comes up, then tap "Copy results" and paste. Also tell us roughly how long the loading screen took before the game appeared.
3. Fly up to about 300 m over the snow valley and the prairie and look down and around: tell us if anything flickers, looks striped, or turns into a blur when you move.

## Checked and left out
- Switching places, Reset and the Copy results button work as written (code read; Close goes back to the start screen).
- The menu and the controls fit at 748x298 and at 914x411.
- Rotating back to landscape restores the canvas and the controls.
- The version check reloads a page left over from an older build.
- The Quick check (3.70 min) and the Costs run (3.75 min, "costs check: ok") rehearse cleanly.
- The power names and size labels ("Fire · 15 m", "whole map") are plain words.
- The frame meter is developer text, but the owner has to ask for it ("Show frame meter").
- Sound on/off, full screen and the meter are not remembered between visits. Low value; I left it out.
