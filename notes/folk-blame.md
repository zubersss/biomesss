# folk-blame (round 5): the folk blame the player only for what they can perceive is theirs

Branch ccr-b27f577a-uc4k9k-folk-blame. Restarted package: the stopped session's work (recovered patch,
tools/workflows/salvage/folk-blame/) was applied as is, then finished here. Its design and decisions stand except
where "Changed from the recovered work" says otherwise.

## What the owner will see (plain words)

- Lightning, storms (the new Storm power too), mist, rain, wind, cold, growth: the villagers run from them, take
  shelter, stare at the strange. They do not turn on you, however much it hurts them, as long as they have no proof
  that you have powers.
- Proof is what they see you do with their own eyes: fly (about a second in their view), blink or step through a
  portal in front of them, or throw a power from where you stand (a tap of Flame, Burst of water, Ice burst or Slam
  aimed close by; Driven fire, Surge, Ice wall, Crush or Pull sent from where you stand, held half a second), seen from
  within 35 m. A stroke of the Sword (when it comes) seen by them is proof and blame at once.
- They see ahead of them (people about 80 degrees each side, 70-100 m; a flyer against the sky further), hear close
  by all round (about 12 m), and not through a hill, a house or thick wood. Mist takes most of their sight and muffles
  their hearing; heavy rain halves sight. Someone with their back turned 60 m off, or behind a hill, sees nothing.
- Who saw tells the others nearby; once a third of the village knows, all of it does and the game says once
  "They saw you fly. This village knows what you are." (or "vanish into thin air", "step through a hole in the air",
  "it come from your hands", "your blade cut"). A village remembers this until Reset.
- Once they know, harm done to them while you are in their view (someone of theirs hurt, a house broken or set
  alight, an aimed power on top of them) is yours: then "The villagers are fighting back!" and the armed come at you.
  A storm over the whole map is never "on top of" anyone: it is blamed only when it hurts someone or a house with you
  in view.
- Lose them (behind a hill, in thick mist) and fighters go to where they last saw you, look about, and give up.
- Animals never "know": they run from what hurts them, turn on you only when you plainly strike them (or hurt them
  right beside them), and forget. Wolves and bears still come at you if you walk up to them.
- Knowing alone changes little: they stare once; they greet you as before. Only a village you have wronged (it fought
  you) stops waving, watches you, and its timid keep away.

## Interface for the Sword and the powers

Sent to the coordinator at 34933c7. In src/game/folk.js:

```
folk.happened(what) -> { seen, learned, blamed }     (one reused object; zeros when the folk are off)
what: {
  x, z        the middle of it, window metres (as player.x, player.z)
  r           radius on the ground, m (default 0); with x0, z0: the half-width of the stroke
  kind        a word: 'sword', or any other; it only picks the words of the news line
  harm        0 (default): only strange, those who see it stare; > 0 (to 1): it frightens (people run and hide, herds bolt)
  fromPlayer  true when it plainly starts at the player's body (a stroke of the Sword): people who perceive it and the
              player know at once; an animal it struck turns on the player (no view needed)
  hurt        the creatures and houses it hurt (members of folk.creatures and folk.houses), or nothing. The door harms
              no one itself: the Sword's own function cuts first, then calls the door
  x0, z0      where a stroke starts when that is not (x, z): it runs from (x0, z0) to (x, z)
}
```
Call once for a thing that happens at once, or every frame while it lasts; at any time (news is queued, not lost).
The powers' own brushes, bolts, mist puffs, portals and the black hole go through the same working every frame
(`_sense` -> `_react`).

main.js: `folk.update` and `folk.warm` take `ctx.leap = { how: '' | 'blink' | 'portal', x, y, z }`, set by
`moveTo(x, z, how)` on the frame of a leap (the first one, if a blink lands in a portal) and cleared after the
folk's update.

What folk.js reads from the powers each frame (other packages, keep these or tell folk-blame): `powers.b` slot
layout (x, z, r, kind, dx, dz, s, mode, x0, z0, y, last; 8 slots), `powers.tapped`, `powers.reticle {x, z, r}`,
`powers.charge`, `powers.thunder [{x, z}]`, `powers.fogs` (x, z, r, thickness by 4), `powers.fogRise`,
`powers.sky {rain, rainX, rainZ, radius}`, `powers.storms` (the Storm package's list, notes/storm.md on its branch: 4 slots x 12
floats; read if present: empty slots (strength [3] 0) skipped; x, z, radius [2] (whole [9]) and rain [10] dull sight;
slot 3, rain only, is rain like the rest), `world.sky {rainCall, rainX, rainZ, rainRadius}`, `powers.portals`, `powers.hole`,
`world.sunDir`; imports `FIRE, WATER, GRAVITY, ICE` from powers.js.

The Storm: weather. Its bolts (thunder) and its wind brushes frighten; it is never proof by itself (the owner:
"lighting and stuff [are not mine] unless I start flying"). If the Storm package wants a form that is plainly from
the player's body, it calls the door with `fromPlayer: true`.

## Changed from the recovered work (and why)

- The four "sent" forms never proved anything: the witnesses fled from the fire and turned their backs before 0.4 s
  of seeing it. People running or fighting now look back all round (no arc test in 'flee' or 'hostile').
- An animal plainly struck knows where the blow came from (no view needed): a bison cut by the Sword charges.
- "On top of it" blames only for an aimed happening (r <= 60 m): a whole-map storm would otherwise have made every
  knowing village fight (critic A, 2).
- A village whose people turn on the player knows at once (its "knows" line is said before "fighting back"), and is
  marked wronged (`this.state`): only a wronged village drops the waving (critic A, 1 and 5).
- Whole-map harm: people take shelter in the house nearest them (not run from the map's middle), fear 10 s after it
  ends (critic B, 3).
- Fighters out of their senses go to where they last perceived the player and look about; no strikes at the unseen;
  give up after 8 s as before (critic A, 4).
- Thick mist muffles hearing to half; rain from the Storm power's storms and the Water's wide rain dulls sight (powers.storms, 12-float slots, if present).
- Figures: flight proof 1 s (was 0.4: a mis-tap take-off), a sent form 0.5 s, cast witnesses within 35 m (was 50),
  an animal's "close" 6 m (was 10: wider than the default aim) (critic A, smaller points).
- main.js: a blink that lands in a portal keeps the first leap (critic B, 7).
- After the review (the reviewer found no path to blame without knowledge; four defects, all fixed): fighters start
  from their own place and, never having perceived the player, go to their village's last sighting; the door rejects
  a happening without finite x, z; a creature in stopped time is not struck by a bolt (as before); no closure per
  frame; a pack turns with the struck one only if it saw the blow, and an animal's foe counts while it perceives the
  player (and in the first second after the blow).
- Found in the village pictures: a house (or a person, or livestock) set alight before anyone knew, burning on after
  the player is seen flying, made the village fight at once. Now a fire is blamed as it was judged when it caught,
  not again each moment it burns.
- Also from the pictures: a village hiding from a fire could never see the player again, so once it knew a second
  fire before its eyes was still not blamed. People hiding in a house now look out of it, all round, about 30 m
  (critic B, 9); and one villager who knows watching a house of theirs catch fire is enough (the village need not
  know as a whole yet; it learns at once when its people turn on the player).
- The coordinator's review (four bugs, each reproduced; each now a scenario in the node test that fails on fdf51ae
  and passes now): (1) getting up no longer re-judges blame: it is judged at the harm (`downBlamed`), so one knocked
  out unseen does not fight on getting up with the player in view; (2) a bolt is never "on top of" anyone (the strike,
  its heat brush and its ring of force at the bolt's spot): lightning is blamed only through what it hurts; (3) under
  a whole-land storm people make for the nearest house whichever way it lies (or crouch where there is none), they no
  longer stand frozen in the open; (4) the shelter is over when the fright is (and wherever a local danger sets the
  fright), so a later house fire is fled from where it is. Also: a fire is out only after 1.5 s below a tenth, and one
  that spreads from an unblamed neighbour (to a house or a person) is unblamed too; a fresh blow from an aimed power
  to a house still burning from an unblamed fire is judged now; a person running out of a burning house carries the
  house's blame; for a house or livestock, the village must know, or one who knows must perceive that place as well
  as the player; the frame's own happenings no longer overwrite the door's result object; Reset forgets the lines said
  once.
- Not taken: counting floating in one's own Lift as flight (left out on purpose: `player.flying` only).

## Tests

- tools/tests/folk-blame.test.mjs (node, made-up creatures): 101 checks, all pass. Awareness (street, back turned,
  hill, house, mist, knocked out, frozen, dark), flight seen and unseen, word spreading and lasting while away, Reset,
  blink, portal, 13 cast forms with the real powers, lightning without and after proof, house fire, animals, the door,
  losing the player, greeting, whole-map weather.
- tools/tests/folk-blame.js (pictures in a village, 1204 x 540): see Pictures. Its states: before proof, after a
  house fire: 15 fleeing or hiding, 3 calm, angry 0, no shots, no news; after the flight: 2 know, 0 hostile; after a
  second fire before them: 8 hostile, angry 43, 2 spears thrown, "They saw you fly. This village knows what you
  are." (then "The villagers are fighting back!", queued 3.5 s later).
- tools/tests/folk-cost.mjs (node, CPU of folk.update): see Costs.
- folk-scene.js: the village now sees the player fly before its fire/fight views. folk-act.js asserts nothing; its
  armed no longer come at the player for a fire with no proof (as intended).

## Costs

CPU only: no pass, draw, shader, texture or upload is added or changed.
- folk.update in node (tools/tests/folk-cost.mjs: 15 people, 36 animals, 9 houses, a scripted storm, mist and
  flight; repeatable random): before (25e0df7) calm 0.040-0.045 ms a frame, under the powers 0.110-0.130 ms; after,
  on an idle machine, calm 0.039-0.052 ms, under the powers 0.094-0.116 ms. (Later runs with a browser busy beside
  them: 0.06-0.10 / 0.18-0.27 ms for both the previous commit and the head, alternating: noise.) At the end of the
  scripted powers: before 8 hostile, after 0 hostile (15 fleeing): nobody blames the player for a storm and mist.
- bench-dry costs (build 485): page work mean 0.26 ms, p95 0.50 ms; folk 0.15 / 0.20 ms, folk fill 0.07 / 0.10 ms;
  frames 6748, none over 50 ms; drawing passes 4, draw calls 68, triangles 705k; errors: none; "costs check: ok".
- Rehearsals: build 488 (7785881) prairie, snow, desert: each "errors: none"; final build 499 (7e3449d, the development branch merged) prairie, snow, desert: each "errors: none".
- no-compile.js (prairie, build 488): "PASS: 0 creations at every level".
- No garbage per frame: happenings are pooled (32), the door's result object is reused, no closures in update
  (the review caught one; fixed).

## Pictures

tools/tests/folk-blame.js, prairie, 1204 x 540 (small copies in notes/folk-blame/):
- unknown.jpg: the player stands 40 m off a village in plain view; the nearest house is set alight. People run and
  hide (the white "!" of fright); nobody turns on the player, no news line.
- flew.jpg: the player flies up 7 m before them (the first fire still burning: the white marks of fright, no red);
  those who see it know.
- known.jpg: down again, another house set alight before one who knows: the red marks of the angry, spears in the
  air.

## Risks

- CPU only (no GPU, shader or upload change). One sight test per creature within 220 m a frame (range and arc reject
  most before the line of sight; the line of sight is 2-8 ground samples plus a pass over the houses).
- Other packages renaming what folk.js reads (above) silently changes sight in mist and rain or the cast proof.

## Not finished

- Pictures only in the prairie and only of the village scene (the package changes no drawing; the desert and snow
  villages run the same code).
- The Sword's own cut function (the Sword packages): the door is ready for it.

## What the owner's Quick check should show

1. Near a village, on foot, call a storm or mist or lightning on it: people run and hide; nobody comes at you; no
   "fighting back".
2. Fly up in front of them (a second or so in their view): they stop and stare; soon "They saw you fly. This village
   knows what you are."
3. Now set a house alight with them watching: "The villagers are fighting back!", the armed come at you.
4. Fly off behind a hill or into thick mist: after some seconds they stop looking and give up.
5. Another village that never saw you: lightning on it again brings no fight.

## For the coordinator when merging

- Conflict-prone: src/main.js (`leap`, `moveTo(x, z, how)`, the folk's ctx, toast length) near the blink/portal code
  the Sword's DESIGN.md also touches (it sets `leap.how = 'portal'` through moveTo: keep the third argument).
- folk.js reads the Storm package's `powers.storms` (12-float slots) if present; nothing breaks without it.
- tools/tests/folk-scene.js changed (the village sees the player fly before its fire/fight views).

## Weather from the storm and the wide powers (follow-up, branch ccr-b27f577a-uc4k9k-folk-weather)

Built on the development branch with the storm (9cf9561) and wide-water-ice (0a7d450) branches merged in.
- A storm's gusts (its wind brush of mode GUST, 0.25: 1.5 x max(r, 12) wide, up to 25 m/s) are weather: they
  still blow the folk about and frighten them as any harmful wind does, but are never "on top of" anyone for blame.
  Before, a 30 m storm's gusts (under 60 m, over 22 m/s at their peaks) made a knowing village with the player in
  view attack at every gust.
- Freezing at every size goes by what happens where each one stands: a person is frozen in place where the
  simulation's ice at its spot is growing (over 3 cm and rising within the last 1.2 s), or in deep cold (under
  -28 C), as before; a house is glazed where the ice at the house grows. No longer by distance to an ice brush
  (which froze everyone within 0.9 r of a 50-400 m freeze even where it only made frost, and nobody at all under one
  over 400 m). Walking onto a frozen lake or a glacier still freezes nobody (its ice does not grow). Wet and
  sheltering follow from the water and the fright as before. Blame: a freeze over 60 m is weather (never "on top
  of"); it is blamed only through the perception rules (a village that knows, the player perceived, someone hurt).
- The Water's rain from the sky (kind 7: held Rain, tapped Cloudburst): people under it make for the nearest house
  of theirs while it falls (the village's shelter, as under a whole-land storm); animals pay it no mind; it is never
  proof and never blamed.
- Tests (each fails on the folk.js before this and passes now): a storm's gust over a knowing village; a whole-map
  freeze freezing the one whose spot grows ice and not the one whose spot does not; a 100 m frost making no ice;
  wide rain sending a villager into a house with nobody learning anything. folk-blame.test.mjs: all pass.
