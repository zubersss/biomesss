# The Sword's cuts: a blade's cut, and the cut place reacts (2026-12-06)

The owner: "the sword cuts are a square make it realistic to a cut and also make the area being cut react better to
the environment look wise and physics wise".

Pictures: `notes/sword-cut/` (before and after, from the ground and from 30 m up). The test that takes them:
`tools/tests/sword-cut-look.js` (a real cast through the touch pad and the frame loop).

## What was square

The Sword was cut down to two abilities in build 821: the Iaido Dash and the Heaven Splitter. Only the Heaven
Splitter cuts the ground, and what it drew was a box: 15 m wide, 60 m deep, 600 m long at the slider's own length,
with upright walls, a flat floor and a blunt wall across each end. Along its rims lay toothed grey patches: the marks
of the cut (grass laid, grass taken, nothing to burn) were written cell by cell inside a band with a hard edge, and
the picture reads those fields smoothly between the 3 m cells, so every cut that crossed the grid at an angle got a
row of square teeth (`before-prairie-up.jpg`, `before-snow-up.jpg`, `before-prairie-end.jpg`).

## The shape now

One sum, `taperAt(u, L, half, flags)`, in three places that must agree: `src/game/sword.js` (the floor and the
push-out a body feels), the carve and the faces in `src/gpu/wgsl/cuts.js`.

- **In plan a lens.** A line keeps its full width along its middle and runs out to a point at each closed end, over a
  quarter of its length (at least 8 half-widths, at most half the length), eased (`s (2 - s)`). An end joined to
  another cut, an open end and an endless line keep their width. The 600 m Heaven Splitter starts as a hair at the
  feet, is 3.7 m wide 20 m on, and reaches its 15 m 150 m on.
- **In section a V.** Each face leans from its rim down to a bottom line under the middle; the depth takes the same
  taper as the width, so the bottom line rises to the surface at the points. There are no end walls and no floor: the
  third quad of a piece is the surface of what stands in the V (water, sand or snow that has run in), as wide as the
  V is at that height, and nothing when it is dry.
- **Carved where it is 13 m wide.** The ground's fields are cut (to the tapered depth) only where the lens is at least
  13 m wide, 4.25 m inside each rim as before; the thin ends are drawn faces over whole ground, as thin cuts always
  were. The Sword's own floor follows the V: for the eye and the aim the face itself, for a body the bottom line, with
  the push-out keeping the body between the faces at its own height, so it slides to the bottom and walks out along
  the cut where the bottom rises to a point.
- **Smooth at any angle to the grid.** The verge is written as slopes of the distance from the middle line, not as
  bands: grass laid out to 4.5 m, grass taken inside the cut and for up to 1.5 m beside its lip (bare earth), then
  mown shorter and shorter over 3 m, nothing to burn where it is bare. Sampled on the 3 m grid and read smoothly, a
  slope comes out as a clean line beside the cut where an edge came out as teeth. Toward a point the verge fades, so
  there is no bald round spot at the tip.
- **Fresh faces show what they cut.** The layers are read smoothly along a face (no 3 m steps): water, snow (white at
  its surface, blue inside), sand, ice, glass, soil, banded rock. A face in the shade is lit by the face opposite, so
  the inside is no longer a black slot; the lip keeps its one-pixel line (gold cooling to steel in realm II).
- **Over the brow of a hill** a line of sight can go in through the opening and come out of it again without meeting
  a face. The lid had closed those pixels to the land and the sky, so they showed nothing (black teeth at the brow:
  it was so before too). A fourth quad, the opening seen from below, shows the sky's colour that way.
- **The slash light** (the Iaido Dash's and every stroke's streak) is thickest along its middle and runs out to a
  point at both ends: it was a band with blunt ends.
- A piece of a cut is at most 16 m long (24 before) and its lid stands 0.3 m and 1.2 % of the distance nearer the eye
  (0.4 % before): the swell of a dune inside one piece came up through the lid as spikes of sand.

## How the place answers

All of it through what already ran: no simulation stage added, none widened.

- **The blade's wake** (`Sword._wake`): a gust of the Wind's own kind, 25 m wide, sets out along the cut right after
  the strike, 80 m/s for at most 220 m (under 3 s), with a small fan of force where it sets out (19 m). So everything
  the wind already moves answers a cut: grass bows along it and torn blades and petals fly, sand and snow rise along
  the lips, flames, embers, smoke and mist lean and stream that way. The Iaido Dash has a smaller one along its
  path, dying 6 m short of where the dash ends.
- **The wake bears an eighth of the dust the Wind's gust does.** A wind brush's last value is how thickly dust is
  born under it; the Wind's gust passes 1 (a chance of one in two a step). Under a wake that laid one flat pale
  sheet over the dunes, wider than the cut and hiding it from the ground for seconds (taking the fan out changed
  nothing, so it was the gust's own). The wake passes 0.12: the wind is as strong, the sheet is thinner at once.
  **It is still there in deep sand, and it is the weakest part of this work**: a pale round patch where the wake
  sets out, which the cut shows through at once (`after-desert-ground.jpg`, `after-desert-up.jpg`) and which 2 s
  later has thickened and hides some 60 m of the cut (`after-desert-up-2s.jpg`). The sand a 40 m/s wind lifts by
  itself is the simulation's own and was left alone. In the test the gust stands where it sets out while the first
  pictures are taken; in the game it runs, so the patch should be a fainter band along the cut over deep sand. Not
  seen in motion. Next to try: a weaker wake (25 m/s) or one no wider than the cut, judged on the phone.
- **Loose ground gives way within a second.** The carve cuts sand and snow with the ground under them at the strike
  (it used to wait 3 s in realm I and 20 s in realm II), so a dune's shoulders start running into the cut by the
  simulation's own slipping from the first step; what has run in shows in the bottom of the V. One second after the
  strike (the release) the cover within the cut and up to 2 m beyond its lips is taken down a slope of 0.6 toward the
  middle: a bevelled shoulder of sand or snow along each lip, at any angle to the grid.
- **Water** runs into the carved middle as before and stands in the V at its own level; over the thin ends it closes
  1 to 1.5 s after the cut (it was 1.5 and 4 s).
- **Plants**: the taken strip and the mown verge above; crowns are cleared inside a cut from 1.2 m as before.
- **A fresh cut glows and cools**: for a second and a half its faces carry the blade's light (gold in realm II), most
  at the lips.
- **Faces in loose ground no longer melt away.** They used to fade out where the lip was loose, leaving the carved
  cells of the ground to show: in the dunes that was a toothed black pit, and it is the one place where a first
  version of this work looked worse than before (a cut that vanished, then a flat slab). The faces now stand in any
  ground, and their tops follow the lips down, since they are read from the ground.

## Costs

- **No cut alive: nothing.** No stage, no pass and no draw was added; the cuts' drawing still does nothing with no
  record, and the wake is two of the powers' pulses (the gust under 3.2 s, its fan 0.7 s) after a strike.
- **A cut alive:** the same two instanced draws a kind of piece as before (36 vertices a piece in colour, 72 in
  depth). Counted in the prairie from the same eye 30 m up (`sword-cut-look.js &base`): before the cut 48 draw calls
  in 4 passes and no cut pieces; right after it 49 draw calls in 5 passes (the fifth is the Sword's own light, as
  before) and 102 pieces; 2 s later, with the wake's petals in the air, 55 draw calls and 101 pieces. The box of the
  build before drew the same 102 pieces from the same eye in the snow (27 draw calls then, 26 now).
- **A frame's time was not measured**, with a fresh cut or without: the rig is a software GPU shared with another
  builder's runs, and its milliseconds say nothing of a phone's. The counts are what is known.
- The carve is still the one-shot pass on the frames that have cut work (two dispatches over the tiles the cut
  touches); it reads nothing more than before.
- A face's vertex stage reads less than before (three smooth heights and two plain cells; it was three smooth heights
  and two more smooth reads) and adds the taper's few sums; a face's fragment reads the sand, snow and built ground
  smoothly (8 loads where there were 2) on the pixels of a cut's faces only.
- Phone limits: nothing sampled with a filter that was not before, no texture added to any stage (the carve's two
  stages keep their 4 storage textures), no optional feature. The plainer forms of the
  lines' shaders that a phone falls back to (`facesCode`'s L1 to L3) were rewritten with the branch: L1 was built and
  pictured (`?cutsline=1`, the water pictures), L3 was built (`?cutsline=3`), all 34 combinations still assemble.
  A tapped Heaven Splitter in the desert on the bare device (`sword-cut-look.js` with `&bare`: no optional feature)
  drew with no GPU error and the full form of the lines' shader.

## Not done, or not proven

- **The Iaido Dash leaves no mark on the ground.** It cuts trees, people and houses as before and now has a tapered
  light and a wake, but the grass it passes through is only bowed by the wake, not mown: a scar without a record
  needs its own event (a ground cut's event would cut everything on the line a second time).
- **Cut trees, houses and the pieces of people** (`src/game/folkcut.js`, the plants' cut) are not changed, and their
  look is not checked: the one try (an Iaido Dash through a tree in the snow, `&scn=iaido`) shows the tapered light
  and the snow the wake lifts, but the tree still stands in the stills. A cut tree's fall is paced by real frames,
  which the test hardly draws, so that says nothing either way about the game.
- **From inside a cut** (the eye below the rim) one picture only: the old test's eye 3 m under the rim
  (`tools/tests/sword-cuts.js &scn=splitter`) sees two leaning faces with their layers meeting at the bottom line
  and the sky between them, nothing black. Deeper down, and the liners that hide the land between the carved middle
  and the drawn faces (the old ones moved to the tapered width), were not looked at.
- **Joined cuts** (a path of records joined end to end: the Flying Sword's groove, the Ten-Thousand Swords' swath)
  cannot be cast since build 821, but their code is still there and now draws the V: `sword-cuts.js &scn=path` shows
  a small black wedge at each bend of the wide one, where the two V's meet. Not mended; not compared with the build
  before. The same test's compare of two crossing cuts in one frame against two frames is still 0 cells apart.
- **A dune's crest in the first second.** Where a cut crosses a sharp crest of sand, the swell still comes up through
  the lid for the second before the release: dark teeth along both lips and pale bars across, some 20 m of the cut
  (`after-desert-up.jpg`, 80 to 100 m on). After the release, when the lips are bevelled, it is clean
  (`after-desert-up-2s.jpg`, `after-desert-dune-2s.jpg`). Bevelling the lips at the strike would mend it; not tried.
- **A cut in wet sand or under glass** is as on firm ground (as it was).
- **On the phone**: none of this has run on the Samsung or the iPhone. The rig is a software GPU; what was checked
  here is that the shaders build, the counts, the limits and the pictures. Whether the wake's petals and sand read
  well at the phone's sharpness, and the frame time of a fresh 600 m cut there, are not known.
- The rig's own limits: every picture is a still drawn by hand after stepping the simulation without drawing; the
  wake was stepped by the test as the frame loop steps it.

## Files

`src/game/sword.js` (taperAt, the V floor and push-out, the wake, the 1 s release), `src/gpu/wgsl/cuts.js` (carve and
faces), `src/gpu/cuts.js` (pieces: hairlines by the local width, 16 m, the groove's measure), `src/gpu/wgsl/swordfx.js`
(the slash light), `tools/tests/sword.test.mjs` (the new shape's sums), `tools/tests/sword-cut-look.js` (new).
