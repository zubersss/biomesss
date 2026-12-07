# A villager's day: errands with a purpose (2026-12-07)

The owner: "give the villagers better tasks and daily things to do make them seem alive".

Before, a villager with nothing the matter walked to a random spot near the middle of its village and stood there at
a chore pose for a few seconds, again and again. Now each one goes about one errand after another, each a few steps
with a purpose (`src/game/errands.js` plans them, `Folk._day` in `src/game/folk.js` follows them, and drops the plan
at once when anything frightens them).

| errand | who | what it does |
| --- | --- | --- |
| water | grown-ups, now and then a child | to the well (or the nearest bank of open water, within 140 m), stoops at it a few seconds, carries the bucket (a jar in the desert and the jungle) home and stands at the door |
| field | grown-ups | out to one of the village's fields or gardens, hoes along a row, a few metres between bouts, two to four bouts |
| wood | grown-ups | to a tree near (within 80 m), chops at it, carries the firewood home |
| talk | anyone | meets another of the village halfway; the two face each other and talk with their hands, taking turns (both are given the meeting) |
| home | grown-ups, the armed | back to the door of its own house, stands there a while |
| visit | grown-ups | to a neighbour's door, then back to the middle |
| stock | grown-ups | out to the village's animals, stands watching over them |
| watch | the armed | walks the village's edge, three or four stops, each looking out over the land |
| play, follow, hop | children | dashes from spot to spot round the middle, hopping; trails after a grown-up; hops where it stands |

How often each is chosen: `ERRAND_W` in `errands.js`. If nothing of what was chosen can be done (no well and no
water near, no field, no one to talk with) it tries again twice, then strolls near the middle.

The test: `tools/tests/errands.test.mjs` (plans for each kind of villager in a made-up village, and that each step is
on dry land and leads somewhere sensible).
