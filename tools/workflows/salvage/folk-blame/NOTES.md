# folk-blame: what the stopped session had done (recovered from its transcript)

Session session_01R5BrhzKL8m1t8f3HaJC4v3, branch ccr-b27f577a-uc4k9k-folk-blame (never pushed), brief
tools/workflows/r5-prompts/folk-blame.txt. It ran from 03:18:03 to 03:39:28 UTC on 2026-12-04 (about 21 minutes)
and stopped on the usage limit ("You've hit your Fable limit") right after its node test failed to load. Start
commit 25e0df7 (see base.txt). The patch (folk-blame.patch) holds everything it changed in the repository: four
files, nothing committed.

Read for these notes: every assistant event (3 pages) and every user event (4 pages) of the transcript. The main
thread was read in full. The two critic subagents' steps were only looked through (they were read-only and changed
nothing); their final reports are copied whole below.

## Job

As the session understood it (its design file and its task list): the folk turn on the player only for what they
can be sure is the player's doing, judged from what each creature perceives. Concretely: give every creature a
field of awareness (sight range, arc ahead, hearing all round, blocked by land, houses and wood, dulled by mist,
rain, dark, fire, hiding, being down or knocked out or frozen or in stopped time); make proof (flying, a blink or
portal step in view, a thrown power that starts where the player stands, a plain act told through the door such as
a stroke of the Sword); make knowledge spread through a village and last for the whole game (`this.state`, Reset
forgets); blame only when the creature or its village knows, perceives the player now, and harm is done to them,
or at once for a plain act seen; keep what the folk feel from the simulation unchanged; news lines once; and one
door function for the Sword and the powers, whose signature it was to send to the coordinator before finishing.
It owned the awareness, proof and blame logic in src/game/folk.js, how src/main.js tells the folk what the player
does, the header of folk.js, and the tests. It was not to touch src/gpu/folk.js, src/gpu/wgsl/folk.js,
src/game/powers.js or the simulation (it did not).

## Design

Its design, written at 03:29:56 to a file outside the repository (/tmp/.../scratchpad/design.md) for the two
critics, copied here whole:

````markdown
# folk-blame: design before building (for critics)

Repository: /home/user/biomesss (branch ccr-b27f577a-uc4k9k-folk-blame). The brief: tools/workflows/r5-prompts/common.txt
and tools/workflows/r5-prompts/folk-blame.txt (read both: they hold the owner's words). The code: src/game/folk.js
(creatures, villages; `_sense`, `_see`, `_hurt`, `_house`, `_hidden`, `_still`, `_fight`), src/game/powers.js (what a
power writes: brushes `powers.b`, `powers.thunder`, `powers.fogs`, `powers.portals`, `powers.blink`, `powers.hole`,
`powers.tapped`, `powers.reticle`), src/main.js (frame(): `moveTo` for a blink or a step through a portal, the call
`folk.update({ dt, player, cam, powers, sim, world })`), src/game/camera.js (default: 6.2 m behind, pitch 0.22: the
aim is about 8 m ahead of the player on flat ground).

## Today
Any harmful power event within r + 55 m of a person alarms it; within r + 70 m it sets `village.angry = 40`, and the
armed, the brave (and hunting animals within r + 30 m) turn on the player. Any hurt (`_hurt`) or house damage angers
the village. No notion of who did it.

## Planned

### 1. Awareness (every creature)
Per kind (in KINDS): `see` (m, how far it sees a person plainly), `arc` (cos of the half-angle ahead), `hear` (m, all
round). People: 80 m, +-80 deg, 12 m. Prey (deer, horse, goat, camel, bison, sheep, rabbit): 50-80 m, +-150 deg,
12-24 m. Hunters (wolf, bear): 60-80 m, +-100 deg, 26-28 m. Birds: 110 m, all round, 12 m.
`_aware(c, x, y, z, big)` -> 0 not perceived, 1 heard (within `hear`, all round), 2 seen:
- nothing at all: knocked out, frozen hard, held in stopped time;
- hearing only, at half range: hiding in a house, lying knocked down, an animal lying to rest;
- sight range = see x big (a flyer against the sky: 1.6) x light (dusk/night by the sun's height; the game has no
  night today) x 0.3 when on fire; x (1 - 0.9 x the thickest mist puff the line of sight crosses); x (1 - 0.5 x rain)
  inside a called storm's rain;
- must be within the arc ahead (facing = c.yaw);
- line of sight `_clear`: 2-8 samples of the land between (blocked when the ground is above the line), blocked by 3+
  samples under dense tree crowns (map.soil canopy > 0.6), blocked by a standing house whose round footprint
  (0.7 x rad) the line crosses below its roof.
Each frame, for creatures within 220 m of the player: `c.eye` = _aware(player), `c.sawT` = seconds since it last
perceived the player; `village.seesT` = seconds since any conscious villager did.
Used for: proof, blame, the shy animals' moving off, the stare, hunters attacking a player within 7-9 m, people
turning to greet, and a fighter gives up when it has not perceived the player for 8 s (so mist or a hill ends a fight).

### 2. Proof (people only; animals never "know")
A person comes to know the player has powers when it SEES (eye = 2) the player:
- fly: player.flying and more than 1.5 m off the ground, seen for 0.4 s;
- blink / step through a portal: it saw the player the frame before they vanished, or sees them appear;
- a "thrown" power let loose where the player stands, seen from within 50 m: a tap (Flame, Burst of water, Ice burst,
  Slam) or a form sent one way (Driven fire, Surge, Ice wall, Crush, Pull) whose start is within 12 m of the player
  (or its rim within 4 m and its start within 18 m), area radius 60 m at most, charge > 0.15. With the default camera
  the aim is about 8 m ahead of the player, so a normal close cast counts; aiming far off does not.
- a plain act through the door (`fromPlayer: true`: a stroke of the Sword): whoever perceives the event and the player.
NOT proof in any form (the owner named them): mist, lightning/storm, rain, wind, held heat, held freeze, pour,
bloom, time, a portal standing open, gather, lift, the black hole.
On learning: the person is astonished (the puzzled "?" stare, turned to the player). No hostility by itself.

### 3. Knowing spreads and lasts
`c.knows`; `village.knows` + `this.state.get(v.id).knows` (kept as long as the game runs; forgotten by Reset).
Twice a second: a conscious person who knows tells those of its village within 25 m (or hiding in the same house);
1.5 s of that and they know. When max(2, a third) of the conscious people know (all, if fewer), the village knows:
everyone in it knows, and the news line says once: "They saw you fly. This village knows what you are." (or "vanish
into thin air" / "step through the hole in the air" / "They saw it come from your hands" / "They saw your blade").
A village put away (player > 1.5 km) with a witness in it knows when it wakes; the line then is "Word has gone round
this village: they know what you are.", said when the player is within 150 m.
People who know do not wave at the player; they turn and watch; the unarmed step back from a player within 5 m.

### 4. Blame
`_blames(c)`: a person: (c.knows or village.knows) and (c.sawT < 3 s or village.seesT < 3 s). An animal: it was hurt
by a plain act of the player it perceived (c.foeT, 20 s), or the player is within 10 m and perceived.
The village's anger at the player (`village.angry`, which sends the armed and brave) is raised only with blame, and
only for harm DONE to them: (a) one of its people or livestock hurt (`_hurt`), (b) one of its houses damaged or set
alight, (c) a harmful power whose area covers a person (within r + 6 m). A harmful power merely near (r + 55 m)
frightens as today (run, hide in houses, herds bolt, `village.fear`) and angers no one. (Today: r + 70 m angers.)
Without blame: fighters hurt run like the rest; nothing is remembered against the player.
A plain act (door, fromPlayer) that hurt someone of theirs, or is on top of them, is blamed at once by whoever
perceives it and the player, with no earlier proof.
Animals: hurt without a plain author, they run from where it hurt (wolves, bears, bison too). Hunters still attack
a player who walks within 7-9 m (their nature), now only if they perceive them.

### 5. Wide powers (other packages make Water, Ice, Storm, Mist, Bloom, Time reach the whole map)
A harmful event wider than 400 m: people take shelter (alarm, hide in houses); animals do not bolt from it (they
answer what the simulation does to them, as today for the whole-map wind). A harmless event wider than 60 m: no
reaction (weather). Blame rules as above (covers them, knows, player perceived).

### 6. The one door
```
folk.happened(what) -> { seen, learned, blamed }
what: { x, z, r = 0, kind: 'sword' | 'fire' | ..., harm = 0 (0: strange, they stare; > 0: they run),
        fromPlayer = false, hurt: [creatures and houses it hurt] | undefined, x0, z0 (where a stroke starts) }
```
Synchronous: loops over the creatures, applies the reactions. The existing powers go through it every frame from
`_sense` (brushes, strikes, mist, portals, the black hole). The Sword's own cut function will call it.
main.js adds `ctx.leap = { how: '' | 'blink' | 'portal', x, y, z }` (where the player left from).

### 7. Cost
One `_aware` per creature within 220 m per frame (range and arc reject most before the line of sight), a 2 Hz
pass per awake village, pooled event objects (no garbage per frame; today `_sense` allocates arrays and objects).
````

What the code it then wrote fixed (the figures as built; a few differ from the design file):

- Senses per kind, added to `KINDS` in folk.js as `see` (m), `arc` (cosine of the half-angle ahead) and `hear` (m):
  villager 80 / 0.17 / 12, child 70 / 0.17 / 12, spearman 90 / 0.17 / 12, archer 100 / 0.17 / 12, deer 80 / -0.87 /
  24, wolf 80 / -0.17 / 28, goat 60 / -0.87 / 16, camel 70 / -0.87 / 16, bison 60 / -0.87 / 16, horse 80 / -0.87 /
  22, rabbit 50 / -0.94 / 18, bear 60 / -0.17 / 26, bird 110 / -1.01 (all round) / 12, sheep 50 / -0.87 / 12.
  (Arc 0.17 is about 80 degrees each side; -0.87 about 150; -0.17 about 100.)
- Figures, as constants in folk.js:
  `SENSE = { near: 220, flyer: 1.6, mist: 0.9, rain: 0.5, burning: 0.3, muffled: 0.5, crowns: 9, canopy: 0.6, wood: 3 }`
  `PROOF = { off: 1.5, notice: 0.4, far: 50, near: 12, rim: 4, most: 18, widest: 60, charge: 0.15 }`
  `WORD = { every: 0.5, reach: 25, takes: 1.5, said: 150, apart: 3.5 }`
  `BLAME = { memory: 3, on: 6, foe: 20, close: 10, lost: 8 }`
  `WEATHER = { wide: 60, whole: 400 }`
- News lines (`SAW`): fly "They saw you fly.", blink "They saw you vanish into thin air.", portal "They saw you step
  through a hole in the air.", cast "They saw it come from your hands.", sword "They saw your blade cut.", act "They
  saw what you did." Each followed by " This village knows what you are." For a village that came to know while the
  player was away: "Word has gone round this village: they know what you are." (said within 150 m). "The villagers
  are fighting back!" kept, now queued. Lines go through a queue (`_told`), one every 3.5 s; main.js shows lines
  longer than 40 characters for 4.2 s instead of 2.6 s.
- The game has no night: the dark is read from `world.sunDir[1]` (light 0.3 + 0.7 x smoothstep(-0.05, 0.15, y)),
  so it is ready should the sun ever set.
- Proof by a cast reads `powers.tapped` + `powers.reticle` for a tap (fire, water, ice, gravity), and slot 0 of
  `powers.b` (kind b[3], strength b[6], direction b[4], b[5], mode b[7], b[11], stroke start b[8], b[9]) with
  `powers.charge > 0.15` for a held form sent one way (kinds 2, 3, 5 sent; kind 4 with mode > 2.5 and b[11] >= -0.05).
  folk.js now imports `FIRE, WATER, GRAVITY, ICE` from ./powers.js.
- Never proof: mist, lightning and storms, rain, wind, held heat, freeze, pour, growth, bent time, a portal standing
  open, gather, lift, the black hole.
- main.js tells the folk of a leap: `ctx.leap = { how: '' | 'blink' | 'portal', x, y, z }` (where the player left
  from), set inside `moveTo` and cleared after the folk's update each frame. Flying and casts are read from the
  player and the powers.

### Interface for the Sword and the powers

As written in src/game/folk.js (comment and code, verbatim). The session had not yet sent it to the coordinator.

```js
  // ---- THE ONE DOOR for the powers and the Sword: something happened that the folk may perceive.
  //   folk.happened(what) -> { seen, learned, blamed }
  // what: {
  //   x, z          where: the middle of it, in the window's metres (as player.x, player.z)
  //   r             how big: its radius on the ground, m (default 0). With x0, z0: the half-width of the stroke
  //   kind          what kind, a word: 'sword', or any other ('fire', 'ice', 'storm', ...). It only chooses the
  //                 words of the news line; who perceives, learns and blames does not go by it
  //   harm          0 (default): only strange: those who see it stop and stare. Over 0 (up to 1): it frightens:
  //                 whoever is near runs from it (people to their houses), herds bolt
  //   fromPlayer    true when it plainly starts at the player's body (a stroke of the Sword); default false.
  //                 People who perceive it and the player then know what the player is, at once
  //   hurt          the creatures and houses it hurt (members of folk.creatures and folk.houses), or nothing.
  //                 The door harms no one itself: do that first (the Sword's own function), then call the door
  //   x0, z0        where a stroke starts when that is not (x, z): it then runs from (x0, z0) to (x, z)
  // }
  // Returns how many creatures perceived it, how many came to know the player by it, how many blame the player for it
  // (one object, used again by the next call: read it at once).
  // Who blames: see the header. In short: a person who knows (or learns here) and perceives the player, when it is
  // on top of it or hurt one of its village; an animal the player plainly struck (its pack with it).
  // Call it once for a thing that happens at once (a stroke, a burst), or every frame for as long as a thing lasts;
  // at any time: during a frame or between two.
  happened(what) { ... return this._react(e); }
```

## Built

All uncommitted, all in the patch.

src/game/folk.js (543 lines in the diff stat; with main.js: 461 lines added, 102 removed):
- Header comment rewritten: WHAT THEY FEEL, WHAT THEY PERCEIVE, WHAT THEY TAKE THE PLAYER FOR, WHOM THEY BLAME,
  THE ONE DOOR.
- `KINDS`: `see`, `arc`, `hear` for every kind; the constants `SENSE`, `PROOF`, `WORD`, `BLAME`, `WEATHER`, `SAW`,
  and `newEvent()` (a pooled happening: x, z, r, kind, s, harm, fromPlayer, strike, inside, hurt, x0, z0, dx, dz, why).
- constructor: `_told`, `_sayT` (news queue); `_pl` (the player as last seen: x, y, z, alt, flying); `_air` (light,
  fogs, fogRise, rain and its centre and radius); `_evs` (a pool of 32 happenings), `_nEv`, `_evId`; `_door`, `_res`
  (the door's happening and its one reused result object); `_wordT`, `_hole`.
- `warm()`: also clears `_told` and `_sayT`.
- `update()`: now calls `_airNow`, `_watch`, `_sense` (no return value), `_house`, `_herd`, `_creature` (no `sense`
  argument), shots, then `_word` and pops one news line from the queue every `WORD.apart` s.
- `_airNow(ctx)`: light from `world.sunDir`, mist puffs from `powers.fogs`/`fogRise`, rain from `world.sky.rainCall`
  (or `powers.sky.rain`), and the player's place and height over the ground.
- `_thin(x0, z0, x1, z1)`: the part of sight left along a line: mist puffs the line crosses (not puffs risen over
  3 m) take up to 0.9; a called storm's rain at either end takes 0.5.
- `_clear(x0, y0, z0, x1, y1, z1)`: line of sight: 2, 5 or 8 ground samples (blocked where the ground is 0.2 m over
  the line), wood (3 samples under canopy > 0.6 within 9 m of the ground; only when `map.soil` exists), and standing
  houses (damage <= 0.7) whose 0.7 x rad circle the line crosses below the roof.
- `_aware(c, x, y, z, big)`: 0 / 1 heard / 2 seen. Nothing when gone, out, frozen > 0.6 or slow < 0.05; hearing at
  half range and no sight when hidden, down, or an animal at rest (action 5); sight = see x big x light x 0.3 when on
  fire, within the arc (not needed within 2 m), x `_thin`, then `_clear`.
- `_watch(ctx, dt)`: for every creature: ages `sawT` and `foeT`, sets `eye` (only within 220 m), `sawT = 0` and the
  village's `seesT = 0` when perceived; for a person who does not know: a leap seen before or after (`was === 2 ||
  e === 2`) teaches at once; flying (alt > 1.5 m) seen builds `notice` until 0.4 s; an own cast seen within 50 m
  (a tap at once, a held form over 0.4 s); `notice` decays otherwise.
- `_ownCast(pw)` and `_atHand(x, z, r)`: the cast proof described under Design (0 none, 1 held, 2 tap).
- `_learn(c, why)`: the person knows; the village's first `why` is kept; a calm person stares ("?", 3-6 s) toward
  the player.
- `_word(dt)`: twice a second, per awake village: a village that knows says the "Word has gone round" line once when
  the player is within 150 m; else each conscious person within 25 m of a knower (or hiding in the same house) gains
  0.5 s of telling, and knows at 1.5 s; when at least one knows and the knowers reach min(conscious, max(2, ceil a
  third)), `_villageKnows`.
- `_villageKnows(v, st)`: village and state know, all its people know, the news line.
- `_say(text)`: pushes on the queue (an earlier version that dropped repeats was replaced in the next step).
- `_blames(c)`: a person: knows (or its village does) and perceived the player within 3 s (or its village did);
  an animal: `foeT > 0`, or it perceives the player within 10 m. `_villageBlames(v)`: the village knows and saw the
  player within 3 s.
- `happened(what)`: the door (above).
- `_react(e)`: for every creature not gone or hidden: distance to the happening (or to the stroke's line);
  a bolt within 4.5 m hurts, may set alight and knocks down (moved here from `_see`); out of range (r + 55 m for
  people, r + max(35, shy + 20) for animals) skipped; out, frozen or stopped skipped. Harmful: animals ignore
  happenings wider than 400 m; counts seen; `fromPlayer` seen with the player perceived teaches a person (or gives
  an animal it hurt, or of a pack it hurt, its foe for 20 s); blame when it was hurt, or within r + 6 m, or its
  village had someone hurt, and `_blames`; the village is afraid always and angry (40) only on a person's blame;
  herds scared; it runs from the player when it saw the act, along a wide happening sent one way, else from the
  happening; an animal that fights (or one struck that charges) and blames turns on the player. Harmless: wider
  than 60 m ignored (weather); else must be within r + 4 (mist, all about) or r + 30 m and, beyond hearing, seen
  (a sight test to the nearest edge); a `fromPlayer` one seen teaches; else a calm one stares. Houses it hurt: the
  village is afraid, and angry (45) when `_villageBlames`.
- `_ev(...)` and `_sense(ctx)`: the frame's brushes, bolts, mist puffs, portals and the black hole as pooled
  happenings put through `_react`. The base dropped brushes over 400 m; now they go in (as weather). The base's
  'blink' and 'flyer' odd sights are gone (a blink and flight now go through `_watch`).
- `_wake`: state gains `knows, why, said`; the village gets `knows`, `why`, `seesT = 99`, `hitBy = 0`; each spawned
  person gets `knows = v.knows`.
- `_sleep`: if anyone of the village knows, the state knows (with `said = false`, so the "Word has gone round" line
  is said on the player's return).
- `_clearAll`: also clears `_told`.
- `_spawn`: new fields `eye: 0, sawT: 999, notice: 0, knows: false, told: 0, foeT: 0, hitBy: 0, wary: false`.
- `_house(h, dt, ctx)`: reads the pooled happenings; the folk's own ice glaze only for ice brushes up to 400 m; a
  house damaged or set alight frightens its village always, angers it (45) only when `_villageBlames`.
- `_creature(c, dt0, ctx)`: the ice freeze test only for ice brushes up to 400 m; the black hole from `this._hole`;
  `_see` replaced by `_nearPlayer`.
- `_hidden`: the armed and brave come out to fight only while `village.seesT < 8`.
- `_see` removed; `_nearPlayer(c, player)`: the shy move off, a herd stares, hunters come at a player within reach,
  all only when the creature perceives the player (`eye > 0`); the armed and brave of an angry village fight while
  they perceived the player within 8 s or their village within 3 s.
- `_anger`: "The villagers are fighting back!" goes through `_say`.
- `_hurt`: the village is afraid always; angry only when the hurt person blames (for livestock: when the village
  blames); a fighter, charger or brave one turns on the player only with blame, else runs.
- `_think` (people): a stranger is turned to only when perceived; one who knows does not wave, hoe, chop, gather or
  hop at the player, turns and watches, and a child or the timid half (seed < 0.5) of the unarmed step back from a
  player within 5 m (until 8 m).
- `_still`: getting up, a fighter turns on the player only with blame.
- `_fight`: a fighter that has not perceived the player for 8 s (and whose village has not for 3 s) becomes
  confused for 3-5 s and the village's anger drops to 5.
- `shift`: moves `_pl` with the window. `tick`: ages `seesT`. `count()`: adds `know`, `see`, `villagesKnow`.

src/main.js (20 lines): the `leap` object; `moveTo(x, z, how)` records how and from where; blink and portal calls
pass 'blink' and 'portal'; `folk.update` and `folk.warm` get `leap`; `leap.how = ''` after the folk's update; long
news lines toast for 4.2 s.

tools/tests/folk-cost.mjs (new, 37 lines): times `folk.update` in node on a made-up hilly map with a village and
herds, calm and under a scripted storm (sel 5), mist (sel 6) and flying; replaces `Math.random` before importing
folk.js so runs repeat.

tools/tests/folk-blame.test.mjs (new, 369 lines): the node test of the logic with made-up creatures on a flat map with
a ridge at x = 1800: awareness (across a street, back turned at 60 m and 8 m, side on, deer, 100 m walker and flyer,
mist, knocked out, frozen, dark), hill and house, proof by flying and spreading, unseen flight, word while away,
blink, portal, casts with the real powers (13 forms), lightning without and after proof, behind the hill, a house
on fire with and without knowing, animals (wolves, bison, the door, a hunter, forgetting), the door (a stroke in
front of a spearman, from 80 m, a harmless flourish), losing the player behind a hill, the wary, weather over all
the land. It does not load: line 13 is a SyntaxError (see Left to do).

## Measured

- 03:24:59, a scratch script (outside the repository): `new Folk(map)` on a flat mock map in node took 22 ms; one
  village 'home' at (1500, 1350), size 2, plan 'road'; after 30 updates 15 people, 10 animals, 9 houses, all calm.
- folk-cost.mjs on the unchanged code, first version (Math.random replaced after the import, so not repeatable),
  3 runs: calm 0.0388 / 0.0555 / 0.0601 ms a frame, under the powers 0.1040 / 0.1147 / 0.1159 ms; at the end 8-9
  hostile.
- folk-cost.mjs made repeatable, unchanged code, 4 runs: 15 people, 36 animals, 9 houses; calm 0.0446 / 0.0401 /
  0.0411 / 0.0400 ms, under the powers 0.1195 / 0.1103 / 0.1295 / 0.1138 ms; at the end
  {"hostile":8,"flee":5,"down":2,"calm":36}.
- After the change (03:36:36, one run): calm 0.0386 ms, under the powers 0.0940 ms; at the end
  {"flee":15,"calm":36}: nobody hostile under the scripted storm, mist and flying. (The session did not comment on
  this number before it stopped.)
- Build before the change: "build 455 (25e0df7+) main.3SH6A2YQ.js 1132 kB" (copied to its scratch as dist-before
  for before pictures).
- No pictures were taken. The node test never ran.

## Messages

None. The session sent nothing to the coordinator or to any other session (no send_message in the transcript). Its
only words were progress lines to itself: "Design is written down; now starting two critics on it in the background
(one for how it plays for the owner, one hunting holes in the code paths) while I build." (03:30:00), "Writing the
code now: the senses, the awareness test, proof, the spreading of knowledge, blame and the one door in `folk.js`."
(03:33:42), "Core is in; now rewiring the old paths (`_see`, `_hurt`, `_house`, `_still`, `_fight`, greeting,
wake/sleep) to go by awareness and blame." (03:35:53).

## Left to do

Its own task list (03:30, verbatim subjects and descriptions), with where each stood:

1. "Build awareness, proof, knowing and blame in src/game/folk.js :: Senses per kind, _aware/_clear/_thin, _watch
   (player awareness, proof), _learn, _word (spreading), _blames, the door happened()/_react, _sense rewrite with
   pooled events, _hurt/_house/_still/_fight/_think changes, state persistence, shift, header. main.js: ctx.leap,
   toast length." In progress; every item named is in the code. Its last edit (03:39:28) made `warm` and
   `_clearAll` clear the news queue.
2. "Send the door's signature to the coordinator :: send_message to session_01R5Bri2bX21ZErPTnAC9z8G with the exact
   signature of folk.happened(what) as soon as it is fixed in code." Not done. The signature is above, under
   "Interface for the Sword and the powers".
3. "Tests: node logic test, picture test in a village, update folk-act and folk-scene :: tools/tests/folk-blame.test.mjs
   (...) and tools/tests/folk-blame.js (pictures at 1204x540). Fix folk-act.js / folk-scene.js expectations." The
   node test is written but does not load; the picture test is not written; folk-act.js and folk-scene.js not
   touched.
4. "Counts, rehearsals, notes, merge dev, adversarial review, report :: CPU cost of folk.update before/after in node;
   unit tests; bench-dry costs + three rehearsals; no-compile; notes/folk-blame.md with pictures; merge the
   development branch; adversarial review workflow of the diff; fix; push; report to the coordinator." Only the CPU
   cost was measured (above). Nothing else done.

The step it was on when it stopped: it had just written tools/tests/folk-blame.test.mjs and run it; node refused it
at line 13: `const height = (x, z) => 20 + 14 * Math.exp(-((x - RIDGE) / 14) ** 2);` ("Unary operator used
immediately before exponentiation expression"). The fix is parentheses: `Math.exp(-(((x - RIDGE) / 14) ** 2))`.
Then run the test and fix what fails.

What that run would show (done here on a scratch copy only, NOT in the patch): with only that one fix, the test runs
in node and gives 74 PASS, 8 FAIL:
- FAIL a fire driven away from where the player stands: they know  {"knows":false,"news":[],"form":"Driven fire"}
- FAIL a crush let loose from where the player stands: they know  {"knows":false,"news":[],"form":"Crush"}
- FAIL an ice wall sent from where the player stands: they know  {"knows":false,"news":[],"form":"Ice wall"}
- FAIL a surge of water sent from where the player stands: they know  {"knows":false,"news":[],"form":"Surge"}
- FAIL a bison the player plainly strikes charges them  {"state":"flee","res":{"seen":1,"learned":0,"blamed":0},"eye":0}
- FAIL ... the spearman comes at the player; the game says what they saw, then that they fight
  {"st":"hostile","news":["The villagers are fighting back!"]}
- FAIL rain over the whole map: weather, nobody stares at it  "flee"
- FAIL time bent beside them: the strange is stared at  "flee"
All the awareness, flying, spreading, lasting, Reset, blink, portal, tap, lightning-without-proof,
lightning-after-proof, behind-the-hill, house-fire, wolf, door-stroke, losing-the-player and greeting checks
passed. Whether the 8 are faults of the code or of the test was not judged by the session (or here). The four held
"sent" forms failing is what the code-path critic predicted (its point 1, below: slot 0's x, z and the stroke
start do not mean what `_ownCast` reads for held forms).

The two critics' reports arrived after the stop (03:39:28 and 03:40:54) and were never read by the session. They
are copied below; their line numbers are those of the base folk.js (25e0df7) and main.js. Reading the patched code
here (not the session's judgement): several points are already met by what it built before they arrived: taps no
longer need `charge`; `_still` (base 1008), the armed re-angering each frame (base 629) and the hidden coming out
(base 589) are gated by blame or by `sawT`/`seesT`; the door's news goes through a queue that `update` does not
clear; a village needs at least one conscious knower; `_watch` reads last frame's `eye` before overwriting it;
the new fields are set in `_spawn` and `_wake`; `sawT` is aged in a pre-pass. Not met as far as can be seen: the
held-form proof (above), people under a whole-map harmful happening still `_alarm` toward its centre (the map's
middle), a blink into a portal overwrites the leap's origin in the second `moveTo`, the fight give-up still cuts
the village's anger to 5 for all, the cold manner of a knowing village lasts for good (critic A, point 5), the
one-slot toast (critic A, point 1), and the figures the play critic wants changed (notice 1 s, cast witnesses within
30 m, animal "close" 6 m, sight in mist vs hearing).

### Critic A (03:39:28): "Critic: owner's play experience", final report

**Five problems, most important first**

1. **The owner will still see just "The villagers are fighting back!"** One witness who knows is enough to blame, and blame raises `village.angry` for all the armed at once; the "knows" line waits for a third of the village. With a thrown power or the Sword, proof and harm come together, so the fight line comes first. The toast is one slot (main.js:498, 2.6 s): a later line replaces the earlier, and so do the size toast and the first-flight help. Fix: at a village's first blame show one line for 5 s that carries the reason ("They saw it start at your feet. The villagers are fighting back!"); never two lines in one frame.

2. **After proof it is today's aggression again for powers that touch nobody.** The owner travels by flying and is seen at 128 m, so nearly every village will know. Then 4(c) with 5: a whole-map storm, gale or freeze "covers" everyone, so every knowing village in sight fights for as long as it lasts (storms will live on after release). Fix: (c) only for aimed events (r up to 60 m); wider ones are blamed only through (a) someone hurt or (b) a house damaged.

3. **The 12 m rule is a knife-edge, and held or sent cannot be seen.** On flat ground the aim is 1.72 / tan(pitch) ahead: 7.7 m at the default 0.22, 12 m at 0.14. That is 15 px of thumb drag, or a 5 degree downslope. The same Flame tap proves or does not, with nothing on screen to say why. And a thumb drifting out of the still zone turns Heat, Pour, Freeze or Gather (no proof) into Driven fire, Surge, Ice wall or Pull (proof) in mid-hold. Fix: test what the owner sees, the ring reaching their feet: the player within r + 5 m of where it starts (at r = 15 m, any aim up to 20 m); a sent form counts only after 0.5 s; witnesses within 30 m, not 50 (at 50 m about four in ten of those in range see the first tap, so the spreading never plays).

4. **Mist will not get the owner out of a fight.** Hearing (12 m, all round, not dulled) beats sight in thick mist (8 m). And for 8 s `_fight`, as it stands, keeps unseeing fighters running and shooting at the player's true place: arrows through fog read as "mist does nothing". Fix: unperceived, they stop attacking at once and go to where they last perceived the player; give up 4 s later; hearing 6 m in thick mist. Gate `_see` line 629 too, or `village.angry` (left at 5) re-angers them the next frame.

5. **Knowing makes every village cold for good.** "Do not wave, turn and watch, step back" will hold for every village that saw a flyer, which is every village the owner visits, until Reset. No harm was done: it is a reaction with nothing to blame, and the waving goes out of the game. Fix: knowing alone changes nothing after the one astonished stare; the cold manner only for a village that has blamed the player (a `wronged` flag in `this.state`).

**Smaller**
- Flyer: take-off (7.5 m/s) passes 1.5 m in 0.2 s, so 0.4 s is shorter than undoing a mis-tap, and the cost lasts until Reset. Use 1 s. Within 40 m ignore the arc (a bearing to someone overhead means nothing; today's 'flyer' event reaches 40 m).
- Animals: "player within 10 m" is wider than the default aim, so every default bolt on a bison is a charge "for lightning". Use 6 m.
- `_still` line 1008 (a fighter or wolf getting up calls `_anger`) is not in the design: gate it.
- The first witness's "?" is the same mark as mist puzzlement. Say once: "Someone saw you fly. Word will spread."
- Wording: "knows what you are" is cryptic; "now knows the powers are yours" is the owner's own "proves I have powers". "Come from your hands": nothing leaves the hands on screen (the player has no casting pose).
- Floating in one's own Lift or whirl is not `player.flying`; the owner would call it flying. Count it, or leave it out on purpose.
- Right as designed: mist, lightning, storm, whirl, rain never proof; no blame from behind a house or hill, nor for fire from 40 m; unknowing fighters and herds run; 80 m, +-80 degrees, 12 m; 25 m, 1.5 s, a third; r + 6 m for aimed events; Reset forgets.

Files read: /home/user/biomesss/src/game/folk.js, /home/user/biomesss/src/game/powers.js, /home/user/biomesss/src/game/camera.js, /home/user/biomesss/src/game/player.js, /home/user/biomesss/src/main.js, /home/user/biomesss/src/ui/shell.js. Nothing was edited, built or run.

### Critic B (03:40:54): "Critic: code-path sceptic", final report

Critique of the folk-blame design: holes in the code paths, most serious first. Line numbers are folk.js unless another file is named.

1. **The "thrown power" test reads the wrong things** (powers.js 381, 387-391, 414, 436, 513, 563, 568-579, 621).
   - On a tap frame slot 0 is cleared (513), the tap's brush is in a pulse slot 1-7, and `charge` is 0 (never grown under TAP_MS, zeroed at 563). With "charge > 0.15", no tap is ever proof.
   - `reticle.x/z` is always the aim. `reticle.r` is 0 for a whole-map cast (381) while the brush is r = 1e5 at mid-map. A test of "r ≤ 60" on the reticle makes a whole-map Ice burst "from your hands".
   - Held: the Ice wall's slot-0 x,z is its far end and r its width (436); a straight Crush has dir 0,0 (414).
   - Read instead:
     - where: `reticle.x/z` (the start of every sent form, the middle of every tap);
     - size: `reticle.r`, requiring 0 < r ≤ 60;
     - which power: `tapped` on the tap frame, else `active`;
     - sent: slot 0 `b[4]` or `b[5]` non-zero, or kind 4, mode 3, `b[11] > 0` (Crush);
     - `charge`: held forms only.
   - Use no `powers.form` strings and no imports from powers.js: a renamed export stops the module loading.
   - Sound: `tapped` is set in the same update that writes the pulse, before folk.update.

2. **Anger paths the design leaves open.** The full list:
   - Covered: 496 `_house` (needs a village-level blame; keep fear unconditional); 607 and 609 `_see`; 626 hunters; 662/663 `_hurt`, reached from 520, 522, 543, 605 and `_knock` 655 (from 542, 543, 605, 690).
   - **1008 `_still`, not covered:** any wolf, bear, spearman, archer or brave villager knocked down by anything gets up hostile, at any distance, and spends the one "fighting back" line (651).
   - **629:** re-angers every armed or brave person within 110 m each frame while `v.angry > 0`, sight or not. The 8 s give-up is undone the next frame.
   - **1020:** one fighter giving up cuts `v.angry` to 5 for all.
   - **1022:** holds `c.t ≥ 4` within 70 m regardless of sight.
   - **589-590:** hidden fighters come out at 60 m through the wall.
   - Fix: gate 1008 with `_blames`, gate 629 and 589 with `c.sawT` / `v.seesT`, and let the give-up bypass 1020-1022.

3. **Wide events put in the harm list** (§5; 254, 490, 526, 643, 803-815, 591).
   - Lines 526 and 490 read that list. Today 254 drops anything over 400 m. Once a wide ice brush is in it, every creature within 0.9 r is frozen and every house iced, at any charge. That changes what they feel.
   - `_alarm(c, e.x, e.z)` gets the map's middle: people flee the map centre. The houseless are re-alarmed every frame (643) and collect at the window's rim. The hidden stay in while `v.fear` is refreshed, so villages stay empty under a storm that lives on.
   - Fix: a `wide` flag that 526 and 490 skip; no per-creature alarm, only `v.fear` with no fx/fz, capped at about 40 s.

4. **The door called outside `update` loses its news** (230; main.js 498). The Sword calls `happened()` before folk.update; "They saw your blade" is pushed, wiped at 230, and its said-once flag stays set.
   - Fix: main.js empties `news` after toasting; `update` stops clearing it (warm, 224, still does).
   - Return one shared result object, and zeros when `!enabled`.

5. **A village with nobody conscious "knows".** "All, if fewer" with 0 conscious gives 0 ≥ 0. A held Freeze does this (526 freezes everyone): the village knows, with no witness. `v.people` also holds livestock and the swallowed (668).
   - Fix: count `K.person && !gone`; require one conscious knower.

6. **Livestock route** (662). If (a) uses the hurt creature's `_blames`, the animal rule (player within 10 m) lets a sheep struck by a storm's bolt anger the village without proof.
   - Fix: raise `v.angry` only by the village rule or a plain act.

7. **Leap** (main.js 428-450).
   - "Saw them the frame before" needs last frame's `c.eye`: test the leap before the awareness pass overwrites it or zeroes creatures now beyond 220 m.
   - A blink into a portal runs moveTo twice (435, 446): keep the first origin.
   - Capture the origin before `place` (431), which puts a flyer on the ground; fly-proof pauses until they rise.
   - Clear `how` every frame. warm (236) and the tests (folk-act.js 11, folk-scene.js 10) pass no `leap`: guard.
   - Sound: taking the leap from main.js is safe against the window move (345-349) and the bench teleport (591).

8. **Order, state, persistence.**
   - `_creature` returns early at 505, 507, 530. Age `sawT` and the learning timers in a pre-pass with dt0; scaled by `c.slow`, fast forward ends a fight in 1 s.
   - Initialise the new fields in `_spawn` (432-437); otherwise `sawT` is NaN.
   - In `_wake` (302) set `v.seesT` and `v.knows = !!st.knows`. `v` outlives `state.clear()` (357), so Reset forgets only if wake assigns it.
   - `_sleep` (342-345) writes `st.knows`; the said-once flag lives on `st`.
   - `_roam` (366) leaves `gone` creatures listed until 242: skip them.
   - The strike's hurt (605) sits inside `_see`: keep it.
   - `_sense` must still hand `_house`, 526 and 530 their list.

9. **Blame window against fleeing.** Alarmed people turn their backs within 0.3 s (566) and hide (800; hearing 6 m). `v.seesT` passes 3 s before a lit house falls, and hidden fighters never come out (589).
   - Fix: no arc test in flee or hostile; hidden people see about 25 m all round.

10. **Cost.** Do line of sight only for the player, cached in `c.eye` and staggered by slot. Judge events by distance; a line-of-sight test per event is up to 20 × 256 × 96 house tests a frame.

11. **Other packages.**
    - Mist may stop being puffs (`powers.fogs`); the storm changes `powers.sky` and `thunder`. Guard, and report what is read.
    - Put see/arc/hear in a table of their own, like BEAST (59): the Sword may edit KINDS too.

Sound: the weather's wind (main.js 57-63) stays under every knock threshold; `st.angry` is always 0 (345).

## For other packages

- Sword packages: the door `folk.happened(what)` above. Do the cut first (the Sword's own function in folk.js), then
  call the door with `hurt`, `fromPlayer: true`, `kind: 'sword'`, and `x0, z0` for a stroke. It may be called at any
  time, inside or between frames; its result object is reused.
- main.js now passes `leap` in the folk's ctx (`folk.update` and `folk.warm`); `moveTo` takes a third argument.
  Anyone editing the blink or portal code in main.js should keep passing 'blink' / 'portal'.
- folk.js now reads, every frame: `powers.b` slot layout (b[o..o+11]: x, z, r, kind, dx, dz, s, mode, x0, z0, -,
  b[11]), `powers.tapped`, `powers.reticle {x, z, r}`, `powers.charge`, `powers.thunder [{x, z}]`, `powers.fogs`
  (x, z, r, thickness by 4) and `powers.fogRise`, `powers.sky {rain, rainX, rainZ, radius}`, `world.sky {rainCall,
  rainX, rainZ, rainRadius}`, `powers.portals`, `powers.hole`, `world.sunDir`, and imports `FIRE, WATER, GRAVITY,
  ICE` from powers.js. wide-water-ice, wide-mist-time and storm change some of these; a renamed export or a changed
  slot meaning breaks the folk's proof or their sight in mist and rain.
- Whole-map brushes (r > 400 m): the base folk.js ignored them; now harmful ones make people take shelter (animals
  ignore them) and harmless ones over 60 m are weather. The folk's own ice tests (freezing a creature, glazing a
  house) still apply only to ice brushes up to 400 m, as before; deep cold from the simulation (temp < -28) still
  freezes.
- `folk.count()` gains `know`, `see`, `villagesKnow` (for tests and the meter).

## Replay

- How it was rebuilt: a detached worktree at 25e0df7; the session's seven repository-changing steps run again in
  time order, each from the transcript exactly as it was, with the worktree as the working directory (the session's
  cwd was the repository root; none of the steps names an absolute path):
  1. 03:30:56 Write tools/tests/folk-cost.mjs (whole file).
  2. 03:31:09 python rewrite of folk-cost.mjs (Math.random replaced before a dynamic import). Only its python part
     was run; the four timing runs after it were skipped.
  3. 03:34:24 python edit of folk.js: header, import from powers.js, senses in KINDS, the constants and `newEvent`.
     Printed the same three grep lines (113, 121, 125) as in the transcript.
  4. 03:35:46 python edit of folk.js: constructor, `update`, the whole awareness / proof / word / blame / door /
     `_sense` block. Every `assert s.count(old) == 1` held; printed the same twelve grep lines as the transcript.
  5. 03:36:36 python edit of folk.js: `_say`, `_house`, `_creature`, `_see` -> `_nearPlayer`, `_anger`, `_hurt`,
     `_still`, `_hidden`, `_fight`, `_think`, wake / sleep / spawn, `shift`, `tick`, `count`; then the cost script.
     All asserts held; the cost script ended in {"flee":15,"calm":36} as in the transcript.
  6. 03:36:54 python edit of src/main.js (leap, moveTo, toasts, warm). All asserts held; printed the same `warm`
     lines.
  7. 03:39:28 python edit of folk.js (`warm` and `_clearAll` clear the queue), then `cat > tools/tests/folk-blame.test.mjs`
     and its run: the same SyntaxError at line 13 as in the transcript.
- No edit failed to apply, nothing drifted, and the patch applied to a clean 25e0df7 gives byte-identical files
  (sha256 checked).
- Not redone (they only read, built, installed, measured or wrote outside the repository): the reads, `git fetch
  --unshallow`, `npm ci`, the build to dist/ and its copy to the session's scratch (dist-before), the scratch
  try.mjs, the timing runs, the TaskCreate/TaskUpdate calls.
- Subagent work: two read-only critics (Agent calls at 03:30:21 and 03:30:38); they changed no files (their tools:
  Read, Grep, two `wc -l`). Their reports are copied above. Nothing is missing from the patch on their account.
- Files outside the repository that held findings: the design file (copied whole under Design) and the scratch
  try.mjs (an experiment; its output is under Measured).
- Not in the patch: the one-character test fix and the scratch run with it (described under Left to do).

## Checked

In the worktree (node_modules linked from the repository; the link was removed before the patch was made):
- `DIST=.../folk-blame-dist node tools/build.mjs`: "build 455 (25e0df7+) main.MMG7CRSC.js 1151 kB
  mapgen.worker.GB7HF6SI.js 215 kB" (no errors; main grew from 1132 kB).
- `node --check` on src/game/folk.js and src/main.js: no syntax errors.
- flight.test.mjs: exit 0, 59 PASS, 0 FAIL ("all passed").
- powers.test.mjs: exit 0, 141 PASS, 0 FAIL ("all passed").
- governor.test.mjs: exit 0, 72 PASS, 0 FAIL.
- lod.test.mjs: exit 0 ("all passed").
- makerect.test.mjs: exit 0 ("byte-identical for every field", 756 cases).
- cloud-forms.test.mjs: exit 0 ("all passed").
- The session's tests: tools/tests/folk-blame.test.mjs exits 1 with the SyntaxError at line 13 (as in the
  transcript; with the precedence fixed on a scratch copy: 74 PASS, 8 FAIL, listed under Left to do).
  tools/tests/folk-cost.mjs: exit 0; "15 people, 36 animals, 9 houses; calm 0.0714 ms a frame; under the powers
  0.1478 ms a frame; at the end {"flee":15,"calm":36}" (times on this machine; the states match the session's run).

## Check

A second, independent check (2026-12-04).

- Applies: yes. In a fresh worktree detached at 25e0df7, `git apply --index folk-blame.patch` applied with no
  errors or warnings. It changes src/game/folk.js and src/main.js and adds tools/tests/folk-blame.test.mjs and
  tools/tests/folk-cost.mjs.
- Builds: yes. The build printed "build 455 (25e0df7+)  main.MMG7CRSC.js 1151 kB  mapgen.worker.GB7HF6SI.js 215 kB".
- Tests: flight (59 PASS), powers (141 PASS), governor (72 PASS), lod, makerect and cloud-forms all exit 0 with no
  FAIL. The session's own tools/tests/folk-blame.test.mjs still fails to load with the SyntaxError at line 13
  (`-((x - RIDGE) / 14) ** 2`), as it did in the transcript. That is the session's state when it stopped, not a
  fault of the recovery.
- Confirmed against the transcript: I read the newest page of assistant events (44 events, 03:31 to 03:40) and the
  two pages before it (03:18 to 03:31). The session changed repository files in seven steps: the Write of
  tools/tests/folk-cost.mjs (03:30:56), a python edit to it (03:31:09), python edits to folk.js at 03:34:24,
  03:35:46 and 03:36:36, the python edit to main.js at 03:36:54, and the last command at 03:39:28 (a small folk.js
  edit followed by the heredoc that wrote folk-blame.test.mjs and then ran it). I extracted those commands from the
  transcript and replayed them, in order, on a clean export of 25e0df7. Every assert held, and all four resulting
  files are byte-identical to the patched worktree. The five changes I checked in particular:
  1. the last folk.js edit: `this._told.length = 0; this._sayT = 0;` in warm() and `this._told.length = 0;` in the
     reset path. Present.
  2. tools/tests/folk-blame.test.mjs: identical to the heredoc in the 03:39:28 command (369 lines).
  3. main.js: the `leap` object, `moveTo(x, z, how)` setting it, 'blink' and 'portal' passed in, `leap` passed to
     folk.update and folk.warm, and `leap.how = ''` cleared each frame. Present.
  4. main.js: toasts of news lines longer than 40 characters last 4200 ms. Present.
  5. the 03:34-03:36 folk.js rewrite (header, senses, awareness, proof, word, blame, happened(), _say changes and
     the rewired anger paths). Present: the replayed file is byte-identical.
- Files the patch lacks: none in the repository. The session's other Writes went to its own scratch folder
  (try.mjs, design.md); design.md is in NOTES.md whole (checked its start and end). The two critics were
  read-only.
- Corrected: nothing. The patch was not changed.
- Still missing: nothing recoverable. The work left to do is as listed above under "Left to do". It starts with
  fixing line 13 of the test.
- The worktree used for this check has been removed.
