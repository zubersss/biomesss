# People: their bodies, clothes and how they move (2026-12-03)

Owner's request (shared): "refine how things look from further up in the sky ... characters and animations but
mostly how much better things look from a distance". This part: the villagers, children, spearmen and archers.

## What changed

**Poses are worked out on the CPU now** (`src/gpu/folkpose.js`, new). Before, every vertex of every person worked
out the whole pose again (dozens of sines per vertex) and could only swing limbs by fixed angles. Now `PeoplePoser`
works out one set of joint angles per person per frame, and the PEOPLE shader only bends the mesh to it. That made
possible:
- **Feet planted.** Walking and running place each foot on the ground and move it back under the body exactly as fast
  as the body goes while it bears weight (checked numerically: each twelfth of a cycle the stance foot moves L/12),
  then swing it forward lifted (the heel kicked up when running). Heel strike and toe-off pitch the foot; the hips
  bob, sway over the bearing foot, roll and turn; the shoulders turn against the hips; the arms swing against the
  legs (elbows bent more as it runs); the head steadies and looks where it goes. `folkPhaseRate` for people is now
  L = 0.8 + 0.45 v per cycle (closer to real step lengths); the poser uses the same.
- **Hands where they belong** (two-bone arm IK with an elbow hint, wrists that turn and bend so a held shaft points
  where it should): hands on a hoe's shaft, an axe, the spear in a thrust, the bow and the drawing hand at the cheek,
  scratching the head, on the hips, folded, behind the back, a jar steadied on the head, firewood on the shoulder.
- **Blends, no snapping.** Each person (by its slot) remembers what it was doing; a new action blends in over 0.15 to
  0.4 s while the old one goes on being worked out. Arms blend by where they point (even-paced turning; opposite
  directions pass in front of the body), never by raw angles, which could whirl an arm through the body.
  Checked numerically (`snapcheck`, see below): no joint moves more than about 0.5 m in a frame except in fast swings.
- **Standing about:** weight shifts from foot to foot (the free knee eases), breathing (faster after running),
  looking about; turning on the spot takes small steps; turning while walking leans into the turn, head first.
- **Actions:** panic run with arms up and glances back over the shoulder (hopping on the spot when not moving);
  flailing and beating at itself when burning; cowering (crouched, hands over the head, trembling); puzzled (looks
  about, scratches its head, shrugs, in a cycle of its own); spear thrust with a lunge; javelin throw; bow (turned
  side-on, arrow from the quiver, nocked, drawn to the cheek, held, loosed, the string and a drawn arrow follow the
  hand); overarm stone throw with a step; a flinch when struck; knocked over (topples like a body under gravity,
  knees buckling, arms flung) and sprawled (breathing when out cold); **getting up** (sits up, onto a knee, up);
  tumbling limp through the air (limbs trailing more the faster it spins); treading water in deep water.
- **Chores** (new, in the game): hoeing (prairie), chopping wood (snow), gathering from the ground (all), arms
  folded / hands on hips / behind the back, children hopping about; walking villagers often carry a bucket
  (prairie), a jar on the head (desert) or firewood on the shoulder (snow); people wave at a stranger walking up.

**A new body** (`buildPeople` in `src/gpu/folk.js`): sturdier, a slightly large head (reads at a distance), round
head with a narrower jaw, a nose, ears, fists, shoes along the ground, hips/waist/chest/shoulders shaped, build varied
by person (broad or slight, stout or lean). Hair down the back (long, bun, braid). Props: hoe, axe, jar/bucket,
firewood, arrow.

**Clothes and faces by place** (chosen on the CPU, `outfit()` in folkpose.js, packed for the shader):
- prairie: women in long dresses with aprons and bonnets or hair in a bun or braid; men in shirts and trousers,
  vests or braces, belts, straw or felt hats, some beards or moustaches; guards in helmets and hoods.
- desert: long robes with a coloured sash; men in head cloths with a dark cord or turbans (wound stripes), beards;
  women in coloured head scarves.
- snow: fur-trimmed coats to the knee (trim down the front and round the hem), tall fur hats with ear flaps down or
  up, or hoods with a fur rim, scarves, fur boots, rosy cheeks.
- faces (drawn in the fragment shader, near only): eyes, brows, a mouth, cheeks, beards.

**From a distance** (the main ask):
- people are drawn larger the smaller a pixel is there: 1x up close, about 1.5x at 150 m, 2x at about 300 m (by
  metres per pixel, so it follows the resolution the governor picks). Their shadows and the marks over their heads
  grow to match.
- every part is pushed out along its normal by about 0.4 of a pixel (each limb stays about a pixel wide, so figures
  do not break up or flicker); thin shafts (spears, bows, arrows) stay at least a pixel wide; colours are a little
  stronger far off; parts smaller than a pixel (nose, ears, bowstring) are left out.
- see `tools/tests/folk-anim.js` (sets far) and `tools/tests/folk-far.js` (the real village from 60, 150, 300 m up).

## Files touched
- `src/gpu/folkpose.js` (new): the poser, outfits.
- `src/gpu/folk.js`: `buildPeople` (rewritten), `folkPhaseRate` (people's line), FolkDraw: a people-only instance
  buffer (`bPeople`, 12 vec4 a person) filled by the poser in `prepare()`, the people pipeline reads it; the people's
  shadow and mark sizes in `prepare()`; `shown[0]` (triangle count for the meter). Nothing of the animals or houses.
- `src/gpu/wgsl/folk.js`: PEOPLE rewritten (its own output struct `PVOut`; HEAD, CREATURE_OUT and the other shaders
  untouched).
- `src/game/folk.js`: people only: chores and carrying when calm (`CHORES`, `_chore`, also at spawn), waving at a
  stranger, cowering in `flee`, getting up as action 5 in `_still` (and knocked down again while rising), a person's
  fall rate in `_creature` (the line that eases `tilt`: people topple, animals as before), the people's two extra
  numbers in `fill()` (row 15: chore, throw or 20 swimming; row 23: slot + 1). The row layout is unchanged in size.
- tests: `tools/tests/folk-anim.js` (line-ups of every pose: idle, walk, run, acts, puzzle, chores, fight, down,
  faces, far), `tools/tests/folk-far.js` (the real village living a while, from the ground and 60/150/300 m up).

## What it costs
- GPU, per person: the mesh is 699 vertices, 1133 triangles in all parts; a person shows about 620 (body) + 60-180
  (hat, skirt, hair, scarf, held things), so about 700 triangles drawn (the old one showed about 280-380). Each
  vertex now does much less work (no pose maths: about 10-16 sin/cos for its joints instead of the whole pose); the
  outfit is decoded from one packed number and hidden parts return before any hashing. Fragment: the head part
  checks a few distances for the face (near only), the torso a few bands for vest/braces/apron/sash; no extra
  texture reads. For a village of 10-40 people that is 7k-28k triangles; estimate well under 0.1 ms on the phone.
  No new passes, no new draw calls (still one draw for all people).
- CPU: the poser takes about 0.14 ms a frame for 64 people on this machine (perhaps 0.4-0.6 ms on the phone's
  CPU; a village of 10-16 people a quarter of that). It allocates small arrays; if the phone shows GC hitches, the
  first thing to do is reuse scratch vectors in folkpose.js.
- Upload: 192 bytes a person a frame (was 96 for the shared row, which is still sent too).

## Tests that show it
- `node tools/phys.cjs tools/tests/folk-anim.js --url "?place=prairie&nogov&sets=idle,walk,run,acts,puzzle,chores,fight,down,faces,far" --out shots/anim.png --w 1204 --h 540`
  (also `?place=desert`, `?place=snow`)
- `node tools/phys.cjs tools/tests/folk-far.js --url "?place=prairie&nogov" --out shots/far.png --w 1204 --h 540`
- `tools/tests/folk-look.js`, `folk-scene.js`, `folk-act.js` still run (behaviour test: fire → flee/hide/fight, hits).
- Unit tests pass; `node tools/bench-dry.cjs check` ends "errors: none".
- Numerical checks I used (not kept in the repo): FK of the poser's angles against its IK targets (hands and feet
  within a millimetre), stance feet moving exactly at the body's speed, and the biggest per-frame joint move through
  a scripted sequence of every action.

## Left to do / known
- Time bent by the powers slows the game's people but not their idle animation clock (they breathe at normal pace in
  slowed time); stopped time holds them only through the game's own speed. Frozen holds the pose exactly.
- Panic's arm-raise when the alarm comes is quick (0.2 s), by design, but at walking speed the change of gait (walk
  to run) can make a stance foot slip a little for a few frames.
- Villagers in the game never carry the pitchfork/club (weapon 3); the shader and poser still support it.
- The archer's turn side-on uses the pelvis and spine; the feet do not step round (they stay planted).
- Far-off growth is a trick: at 300 m a person is drawn about twice life size (still smaller than a house).
