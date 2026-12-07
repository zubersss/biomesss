# Trees, round one (2026-12-07, build 921)

The owner, on build 916: "the trees still look bad from above make it look better even 200 meters above the tree
crowns are very thin and sparse make it thicker and trunk lines and different trunks and leaves really upgrade on the
plants make it look 10x more beautiful and detailed and 10x more interactive with the physics and powers". Their
pictures: the desert wadi's thorn trees from 10 to 20 m up, each a stick under a small flat disc.

## The thorn tree (acacia), `thorn()` in `src/gpu/plants.js`

- **Trunk:** a six-sided tube that leans a little and forks at 2.3 m.
- **Limbs:** five limbs, each rising and then spreading to its own height under the crown, tapering, with two twigs
  forking from each limb's end.
- **Crown:** ten flattened leaf clusters (`clump`), seven in a ring over the limbs' ends and three higher in the
  middle. It is some 9 m across at size 1 (until build 920: three flat cones 5 m across).
- **Far form, beyond 110 m:** five broad clusters round one, the limbs as plain spikes, about 100 triangles (the near
  one is about 440).
- **Each tree its own:** height 0.84 to 1.2 of the next, spread the inverse, leaning up to 0.17 to one side (as the
  jungle's trees do).

Cost: in the wadi view (`views-desert.js`, wadi) the plants came to 252,000 triangles before and 271,000 after, before
the far form was lightened. Most of it is the palms and the scrub.

## The pine, `pine()`

Seven tiers instead of five. Near, each tier arches out from the trunk to a ring of bough tips, each its own length,
drooping at the ends. Far, the plain cones as before.

## Leaves

A crown within about 35 to 140 m (thorn trees, pines, the jungle's trees) is drawn leaf by leaf in the fragment stage:
two value noises that do not line up give clusters that catch the light and dark gaps between them (`leafC`). Beyond
that the crown keeps its plain colour.

## How crowns answer the weather and the powers

These come from the simulation's state at the tree's foot (S: wetness, temperature):

- **Heat** (40 to 110 °C) wilts a crown before it burns: the leaves hang, the outer ones most, and it spreads as it
  sags. From 45 to 120 °C they scorch brown.
- **Cold** (below -0.5 °C, fully at -7) rimes a crown white, more on the upper sides of the leaves (pines and junipers
  keep their own snow).
- **Rain** or soaking darkens the leaves by up to a fifth.

These come on top of what was there: wind and the powers' winds lean them; heavy gravity flattens them; a lift pulls
them out to hang; a black hole tears them away; fire burns them to stumps; the Sword cuts them.

## Also

The trees' shade on the ground was held cell by cell (3 m squares) and read in place, so a sparse wood's shade lay as
a checkerboard. It is now read a metre or so off at random (`painted.js`).

## Next

- Look again from 200 m.
- Shapes of trunk: twin-stemmed and bent trees.
- The jungle's crowns and the palms from above.
- Grass.
