# Build 906: the owner's list of 2026-12-07

The owner's message (on build 904), in parts, and what was done for each. The Jungle has its own note
(`notes/jungle.md`), the villagers' day too (`notes/villager-day.md`).

## The Gather on the clouds: only the aimed ones, and a ball of water

"when I use gather to gather the clouds the clouds should all gather to that point and turn into a waterball that I
can control and send out or expand back into clouds ... rn the entire sky gets filled with clouds not just the area
im collecting".

- Only the clouds inside the Gather's ring are drawn in (`src/gpu/cloudbodies.js`, `src/game/cloudpush.js`); the rest
  of the sky stays as it was.
- The clouds drawn in merge into one dark cloud at the aim, and held on it is squeezed into a ball of water. Before,
  the squeeze waited for clouds to stop arriving, and with a wide ring they never did: now it starts after 5 s at
  most (`HEAD.wait`), whatever is still coming.
- The ball (`src/game/waterball.js`, drawn by `src/gpu/waterball.js`): held, it hangs at the aim and follows it, and
  swells as more clouds come; slid like any send, it flies off that way (steered while the thumb stays down), falls in
  an arc and bursts where it lands (a flood and a ring of force); let go, it breaks back into clouds where it is.
- Test: `tools/tests/cloud-bodies.test.mjs` (the "wide ring" case: clouds keep arriving and a ball still forms in
  time), `tools/tests/gather-probe.js` (tick by tick in the browser).

## The robe, the landing and flight, fast flight

"change up the charac model give me a flowly robe make it dark blue make sure it sways in the wind and cover my
characters head ... better animations when it comes to landing and flight and let me have a faster flight option
where im 6x faster to do it I have to press the flight button again".

- The figure (`src/gpu/figure.js`) wears a long dark blue robe with a deep hood over its head, the face in shadow
  under it, and wide sleeves. The skirt's hem trails back from the way it goes (more running than walking), swings
  forward when it stops, and blows with the wind standing still (`ROBE`, the `Robe` class).
- A landing crouches it as deep as the fall was hard; it is up again within a second. In flight it banks into turns.
- Fast flight (`src/game/player.js`, `FLY.fast` 6): the fly button in flight makes it six times as fast; pressed again
  it lands. In fast flight the arms sweep back along the sides, the legs together, the robe streams.
- Test: `tools/tests/robe.test.mjs`; pictures `tools/tests/robe-look.js`, in `notes/robe/` (front: the face black under
  the hood; side: the hem blown aside by a 9 m/s wind; land: the crouch; fly, bank, fast).

## The Sword's cuts: a depth to choose, and they fill

"if a place is near water it should fill up with water or whatever element is most abundant thats near it and dont
make the cut infinitely deep let me decide from 1 meter to 100 meters".

- A depth slider for the Heaven Splitter's cut, 1 to 100 m (`CUT_DEPTH` in `src/game/sword.js`, shown by the touch
  pad as "depth N m"; 30 m when untouched). The cut's floor lies that far under its rim all along.
- A cut too narrow to carve fills with what lies most beside it (`src/gpu/wgsl/cuts.js`): water standing near runs in
  up to its own level, else sand or snow lying on its lips slides in over 4 s. A wide cut fills from the simulation
  as before (water flows in where there is water).
- Pictures: `tools/tests/sword-cut-look.js` (`&scn=split&on=water`), in `notes/sword-depth/`: a 600 m Heaven Splitter
  from dry land into the prairie's pond, depth 30 m. Its floor measured 30 m under the rim (46.6 m ground, 16 m
  floor). In the few seconds the test waits, no water had yet run into the stretch it measures (70 m short of the
  pond); the fill of a narrow cut is not yet seen in a picture.

## Animals

Herds have young that keep to their mother's side and run with her; now and then a herd walks to the nearest water
to drink. In the Jungle: monkeys that climb the trees, a jaguar, parrots (see `notes/jungle.md`).

## Still to come (not in this build)

- The clouds' patchy blocks and more density (being looked into).
- Water turning spiky under repeated powers (a long test is measuring it first).
- The look from 200-300 m up, and the land and trees drawn out to the horizon.
