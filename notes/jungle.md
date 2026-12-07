# The Jungle: a fifth place, with monkeys in its trees (2026-12-07)

The owner: "add different trees of different shapes have monkeys that climb some of the trees call this biome the
jungle with a lot of trees of different kinds and animals and natives as well".

Pictures: `notes/jungle/` (`start.jpg` the clearing at the start, `village.jpg` the home village, `up250.jpg` from
250 m up, `monkeys.jpg` a troop at a broadleaf: one sitting out on a bough under the crown, one on the trunk, one on
the ground; `monkeys-first.jpg` the same before the fix below, its tree drawn dying, the jaguar at the left;
`forest.jpg`, `forest-up.jpg` inside the forest, looking out and up). The test that takes them: `tools/tests/jungle-look.js` (from the start
toward the lake, inside the forest looking out and up, the home village, the monkeys, from 60 m and 250 m up).

## The land (`src/world/places/jungle.js`)

A world like the others (the coarse whole and the fine window round the player), 3 km home map. Steep rounded hills
(fbm swells with ridged crests), lakes in the hollows (one chance in each 1100 m square, none within 700 m of the
start, and one placed 460 m from the start in the way the player first looks). Each lake has a bowl carved into the
land and a low bank round it; the bank eases back to the land as it goes out, and the water lies only in the bowl.
(The first version raised all lower land within 390 m to the lake's level and flooded it: a grey cliff 11 m high
stood 90 m from the start.)

Open ground: glades where a slow noise says so, a clearing round the start, and a meadow round each lake shore.
Everything else is forest.

What grows (`scatter` kinds, spacing in metres):

| kind | spacing | where |
| --- | --- | --- |
| broadleaf (the canopy tree, 14 m) | 8 | all the forest |
| kapok (the giant emergent, 28 m) | 46 | through the forest, thicker where the noise says |
| fern (tree fern, 5 m) | 6 | the understorey, glade edges |
| banana | 9 | the understorey |
| palm | 8 | lake shores, glade edges |
| scrub | 3.6 | the understorey |
| grass | 1.6 | glades and meadows |

The ground is dark leaf litter on red earth under the trees, wet dark rock on the steep faces. The sky is hazy and
warm, the clouds low (base 1100 m).

## The trees (`src/gpu/plants.js`)

Four new kinds, each with a near and a far mesh (parts 10 to 17; `TREE_TALL` gives each its height, so the "let a
tree go below 2.5 px" rule measures the giant as a giant):

- **broadleaf**: a dark mossy trunk to a fork at 7 m, four limbs, a deep crown of nine lumpy clumps, and four woody
  lianas hanging from the limbs that sway in the wind.
- **kapok**: a pale trunk to 24 m on five buttress fins, five level limbs, a wide flat layered crown over the roof.
- **fern**: a thin dark stem under arching fronds.
- **banana**: big paddle leaves on a short green stem.

## The natives (`src/game/villages.js`, `src/game/folk.js`, `src/gpu/folk.js`)

Villages of round thatched huts (house style 6: mud walls, a thatch cone, a grass knot on top, a dark doorway), with
gardens, no well (they fetch water from the lake in jars). Their clothes: the men a wrap to the knee with a sash, the
women a dress, long or braided hair, a headband on some and on the guards. Their day is the errands every villager
now has (see `notes/villager-day.md`).

Trees with crowns (broadleaf, kapok, fern, banana, palm) stand only where the canopy field keeps a crown alive
(`live` in `jungle.js`): the plants' shader draws a crown by the canopy under it, and under 0.29 shrinks and browns it
as a dying tree's. Following the weights straight, the few trees at a glade's edge stood there dead (the first monkey
picture). A palm alone at a glade's edge gives its spot a canopy of 0.34, so its crown lives and the spot stays open
enough to build on.

## The animals

- **Monkeys** (`src/game/monkeys.js`, a new kind 20): a troop keeps together in the forest. Now and then one walks to
  a tree near it (a real broadleaf or kapok from the map's plants), climbs the trunk hand over hand, pulls itself onto
  the fork, turns and goes out along a bough, sits there 14 to 42 s, then goes back and climbs down. Frightened, one
  with a tree within 24 m runs to it and up it, fast, and stays up until it is calm. Knocked by a storm or set alight
  it falls out of the tree. Drawn by the four-legged body with its own shape (long arms, a curled tail, a bare face);
  on the trunk the whole body is turned nose up so that its feet grip the trunk's face.
- **Jaguar**: in the Jungle the hunter (the wolf's place) is a big cat: a rounder head, small round ears, a long thin
  tail, a golden coat with dark rosettes drawn in the fragment shader (rings on the body, solid spots on the head,
  legs and tail).
- **Parrots**: the birds are scarlet, green with a yellow head, or blue and gold.
- Deer, goats (as wild pigs' stand-in), rabbits.

Every place's herds now also have young that keep to their mother's side (and run with her), and now and then a
herd walks to the nearest water to drink.
