# Animals: their models, gaits and behaviour (2026-12-03)

Owner's request (shared): "refine how things look from further up in the sky ... characters and animations but
mostly how much better things look from a distance". This part: the four-legged animals, rabbits and birds.

Files: the animal parts of `src/gpu/folk.js` (ANIMALS table, `buildBeasts`, `folkPhaseRate`/`beastStride`, the far
mesh and the drawing distance in `FolkDraw`), `BEASTS` and the bird and rabbit parts of `SMALL` in
`src/gpu/wgsl/folk.js`, and the animal behaviour in `src/game/folk.js` (`BEAST` table, `_herd`, `_beast`, `_apart`,
`_blendAct`, `_bird`, the animal lines of `fill()`). New tests: `tools/tests/beasts-look.js`, `tools/tests/beasts-act.js`.

## What changed

**Legs and gaits (BEASTS).** Legs were stiff sticks swung by a sine. Now each leg is a jointed column (upper leg,
cannon, pastern and hoof, or a paw, a bear's flat foot, a camel's pad) and the shader works out where its foot is,
then bends the leg to reach it with a two-bone solve (`joint2`): a knee that folds forward on the fore legs, a hock
that points back on the hind. A foot on the ground stays where it was put down while the body goes over it, so feet do
not slide: the stride is worked out the same way in the game (`beastStride`, feeding `folkPhaseRate`) and in the
shader (a horse's runs from 1.8 m a cycle walking to about 5 m galloping). Footfalls per gait, by kind:
- walk: lateral sequence (left hind, left fore, right hind, right fore), every kind;
- trot: diagonal pairs (horse, deer, goat, sheep, bison, wolf); a camel paces (the pairs on each side); a bear ambles;
- canter (three beats with a leading fore) for the hoofed; a wolf, bear and camel lope into a rotary gallop with the
  back flexing (the spine bends: `bodyPose`);
- gallop: transverse for horses, bison, goats and sheep; rotary for wolves, bears and camels; a deer bounds (the
  hinds together, then the fores).
The body bobs twice a cycle at a walk and trot, rocks once a cycle at a canter and gallop; the head nods at a walk and
a gallop and not at a trot; the neck reaches out at speed; a horse carries its tail high at a gallop and a deer raises
its white tail as it flees. Lifts, duty factors and offsets blend by speed for the animal's size.

**Shapes and coats.** The body barrel has more rings and each kind gets an outline (table row 14: a deeper chest, the
belly tucked up before the hind legs, withers, rump): deer and wolves are slim-waisted, bison humped at the shoulder
and sloping behind. Thighs and forearms are thick, cannons slim, hooves flared. Proportions were redone for wolves
(bigger, thicker neck and ruff, longer head, upright ears), goats (stockier, longer horns), bears (rounder head,
bigger round ears), horses (deeper body, stouter legs), and bison darker. Markings (row 15): a deer's pale rump and
white tail underside; a wolf's dark saddle, pale cheeks, muzzle and lower legs, dark tail tip; horses' socks and
blazes by seed (as well as the six coats); a bison's paler cape; goats black, brown, white or patched (patches from a
hash of the mesh, per facet); a bear's grizzled back and pale muzzle; coats by place as before (grey snow wolves,
golden jackals, white mountain goats).

**What they do.**
- Grazing really shows now: before, the game never advanced the action's time, so the head never went down. Animals
  graze for 8-24 s (a fore foot forward, chewing, lifting the head now and then), lie down to rest with the legs folded
  under (kinds that do: bison, sheep, camels, wolves...), or wander within the herd.
- Someone walking up (or flying low over): at 1.6-2.5 times its shyness an animal stops, lifts its head and stares,
  turning to face them; one by one the rest of the herd looks up too. Closer, it starts: a horse or a bear rears up
  where it stands, a deer springs up on all four legs with its tail raised, the others fling up their heads; then they
  run.
- A herd bolts together: each runs mostly the way the herd runs (away from the threat from the herd's middle), pulled
  back toward the others when it strays, the ones behind hurrying; they keep a little apart (`_apart`).
- Herds now travel: after grazing a while the herd sets off 60-170 m together, each member keeping its own place in a
  loose band (horses and deer sometimes at a trot), then spreads out to graze again.
- Knocked down: on its side, legs stiff (twitching as it struggles). Getting up: it rolls onto its chest with the legs
  folded, straightens the fore legs first, then the hind (`rise`, 1.6 s). Thrown hard or out cold it hangs limp in the
  air (`limp`), otherwise it kicks.
- Actions blend: what is drawn (`dAct`, `dAt`) eases the held pose out before the next begins, so a grazing head does
  not pop up when it looks round or bolts.
- Birds: the flock circles keeping a little apart and flying the way the others fly; a bird flaps to climb or catch
  up and glides when it can (vultures and hawks mostly soar); every half minute or so the flock glides down together to
  a dry spot, flares (wings forward and up, tail fanned, legs down), pecks and hops about, and goes up again together,
  at once if frightened (beating hard). The drawing takes its gliding and flare from the game (row 15 and 23).
  The wing's downstroke is quicker than its upstroke and the outer wing trails.
- Rabbits bound: the hind legs push off, it flies stretched out, lands on its fore feet, swings the hinds past them;
  the white tail flashes.

**From a distance.**
- Animals are drawn to 1.3 km (people still 600 m): a herd shows from 1000 m up when it is under the flyer.
- Far off an animal is drawn a little bigger (at least about 7 pixels long, at most 3.2 times its size), and its
  shadow with it, so herds read as animals at 150-500 m and as clusters of dark shapes from the air.
- Far off they are drawn a little darker (to 0.62 at 600 m), so they stand out of the hazed grass as dark shapes do.
- A coarse mesh is used beyond 70 m (about 250 vertices and under 250 triangles shown against 700 and about 750 near):
  far animals cost less than before, near ones more.

## Cost
- GPU: no new passes, no texture reads, no per-pixel work added (fragment shader unchanged but for the eyes as before).
  One more draw call (the far animals). Vertex work: the fine mesh (699 vertices, 1224 triangles of which about 750
  show for one kind) only within 70 m, the coarse one (250 vertices) beyond; per vertex a two-bone solve for leg
  vertices and a few rotations. With 60 animals in view, mostly far, the vertex count is below what it was (391 for
  every animal before). Far animals cover a few more pixels (grown), a few thousand pixels at most. Estimate: well
  under 0.1 ms a frame on the phone, likely a saving when many animals are far.
- CPU: per herd an O(n^2) spacing check (at most 12 members), per flock the same (at most 8); negligible.

## Tests
- `node tools/phys.cjs tools/tests/beasts-look.js --url "?place=prairie&nogov&sets=kinds,gaits,acts,small,herd,air" --out /tmp/b.png --w 1204 --h 540`
  (`&kind=11` for another kind's gaits and actions, `&phases=0.5,2.4`; `?place=desert` or `snow` for those animals).
  Pictures: every kind close from the side; one kind in stand, walk, trot, canter, gallop; grazing, alert, startled,
  attack, resting; lying, getting up (twice), thrown limp and kicking; birds and rabbits; herds from the ground, 60 m,
  300 m and 1000 m.
- `node tools/phys.cjs tools/tests/beasts-act.js --url "?place=prairie&nogov" --out /tmp/a.png --w 1204 --h 540`
  (about 9 minutes here): horses and bison near the player graze and rest; the player walks up (`near`: all staring,
  `calm:4`), closer (`startle`: all `flee:3`), they bolt (`together`: 1 means all run one way; it was 1.0); a storm
  over the bison (down, thrown), later getting up (`(rising)`).
- `tools/tests/folk-act.js` and `folk-look.js` still run as before; `node tools/bench-dry.cjs check` ends "errors: none";
  the three unit tests pass.

## Left to do
- A leg's foot stands on level ground in the animal's own frame: on a slope the downhill feet do not reach down.
- Animals turn by yawing the whole body; a turning gallop does not lean into the turn.
- Swimming animals walk in the water rather than paddle.
- Rabbits and birds still use their old meshes (only their motion changed); birds' kinds (crow, hawk, raven,
  vulture) are told apart only by colour and size.
- Village livestock graze and rest but do not travel as herds.
- Fire: a burning animal runs about as before (no rolling).
