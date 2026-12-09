# Bloom, Time, Space and the Sword: round 3 (team B, from build 1016)

What the owner asked, in their words, and what was done for it. Old numbers are kept so any of it can be put back.

## Bloom: three new abilities on the pad

The owner: "make the grass growing ability more powerful make it be able to revive the dead and grow trees beyond
normal height and taller grass". The round's goal added: growth that spreads over seconds, not a switch.

Bloom had no abilities of its own (its row in ABILITIES held only itself). It now has three, reached the way the other
powers' are (game/powers.js ABILITIES, BLOOM_GROW, OVERGROW, REVIVE, GIANTS):

- **Overgrowth** (hold still at least 0.45 s, then slide): a front leaves the hand and runs the way the thumb went, at
  6 m/s (a short slide) to 14 m/s (a long one), for 7 s, steered while the thumb stays down. It is 0.6 times the area
  across (8 to 36 m). Behind it the grass rises past anything a map grows: a new number in the grass field (Gr.y,
  "overgrowth", 0 to 1) adds up to 2.6 to the grass's height (the tallest prairie grass is 1.65), thickens it, makes it
  dark green and takes away the pale seed heads. A grass fire it runs over is smothered; burnt ground greens. It stays
  until it is burnt, mown, frozen or rewound. (gpu/wgsl/sim.js: overAt, the ground, flowers and grass stages.)
- **Revive** (double tap, then hold; a double tap let go is a 1.5 s pulse): over the area the knocked out come to within
  0.6 s and get up as anyone does (on their feet within 3 s of the double tap, on the rig) and heal; burns and frost go; the halves of one the Sword cut fade after 1.2 s and the one they were stands up
  whole between them; those the black hole swallowed, birds that fell and those lost in a rift walk back in, one every
  half second, from where they were lost or from the edge of the area (the game remembers the last 64); they return to
  their village or herd. A burnt or broken house mends a quarter of the way a second at full strength (on the rig: from wrecked to a third
  mended in 3 s of the hold, as the hold's strength builds). A cut tree grows back out of its stump
  over 1.5 s, twice as soon as before (it used to pop up whole). (game/folk.js _mend, _lose, revive, _reviveLost;
  game/folkcut.js _rejoin; gpu/plants.js _restore, _regrowTick.)
- **Giant trees** (smallest size, held on trees): the trees within 14 m grow toward three times their size, those
  nearest the aim most, a quarter of their size a second at full strength (on the rig an acacia went from 0.81 to 1.43 in 4 s of the hold). The grove is remembered by
  its place and stays when you walk away and back; rewind shrinks it. Only the trees' sizes change, so their shapes,
  shadows, sway and the Sword's cut pieces follow with no new drawing work. (gpu/plants.js _giantTick, _giantWrite.)
  (Fixed after build 1043: each move of the window grew the giants 3x again, see NOTES.md; the map's size of a tree
  standing at other than it is now kept by its place, _keep.)

The plain Bloom also spreads now: held, its growth runs out from a fifth of the area to all of it over 1.6 s (it greened
the whole disc at once); a tap rolls out from a third of the area to 2.2 times it over 1.5 s (it was a 0.7 s puff the
size of the area).

## Time

- **A rewound fire lit again.** The ground stage put the fuel back as it rewound while the ground was still hot, and
  the hot ground set the fuel alight the moment the rewind let go. Rewind now cools the ground, puts the fire out four
  times as fast as it takes back char, and gives fuel back only as the ground cools under ignition; nothing new lights
  on cells still being rewound. Burnt grass comes back under rewind. On the rig (A-t pictures): a ring of fire 40 m
  ahead, fast forward held 1.5 s, rewind held 2 s: the flames are gone with only smoke left, and 1.5 s after letting go
  there is still no flame (the 4 s picture and the field numbers were lost: that run hit the rig's 900 s limit).
- **Fast forward's number.** The label climbs x16, x32 ... x512 while the land never runs faster than x12 and the sky
  x24. This round capped it at x24 (RUSH.most 512 -> 24); the coordinator put it back at the merge, because the owner
  asked that holding forward "keeps speeding up" and had not asked for the cap. People and animals ran at most x8
  beside a fire running x12: they now run at the land's pace, x12 (folk.js, folkcut.js).
- **Rewind and the fallen.** A hard rewind (0.5 or more) revives as Revive does (people, cut halves, houses, trees).
  Until now a rewind faded cut halves away, the opposite of undoing.

## Space: the Bend

In a fold of 10 the player's own figure, standing on the bend's knee, was drawn a tenth as thick along the lane (a
flat dark blob), and trees, people and houses were sheared across it. Bodies are now moved whole by the bend at their
root (wgsl/common.js toClipWhole): the player, people, animals, birds, thrown things, houses, trees and the far
groves. The land, fields, fences and smoke still bend point by point. No cost: the same sums, taken at the root.
On the rig (a Fold of 10 times, 62 m wide and 176 m long, across a pond; A-bs-b* beside the investigator's
inv-b/bend2-*): from the side, the acacia in the middle of the fold leaned over with its crown dragged out sideways on
build 1016; now it stands up straight with a round crown. The grass blades are still drawn point by point, so near the
camera inside a fold they are stretched wide (grass.js is not ours; left as it was).

## The Sword

- **Side Slash** (the owner: "a side slash ability that cuts everything"): realm I's second ability (the Crescent's
  place) is back on the pad as the third Sword button. A tap sweeps a 200 degree fan, ahead and to both sides, at chest
  height, through everything in it out to its reach; its reach runs 3 to 150 m (it was 25 m at most). On the rig
  (A-bs-s0, s1: the third button, slider at 0.75 = reach 55 m, one tap on the pad): one cut, a 55 m fan round the
  player, its line seen across the whole view ahead and the ground carved in a crescent from above.
- **Wide cuts fill as narrow ones do** (the owner, 2026-12-07: "if a place is near water it should fill up with water
  or whatever element is most abundant thats near it"). A carved cut now fills with water standing within 20 m of its
  lips, over 4 s, up to that water's level (never over the lower rim); with the sand or snow on its lips, two fifths of
  the way up over 8 s (a wide cut filled to the brim would be gone). Narrow cuts are as before. On the rig (a 300 m
  Splitter, 30 m deep, across a pond; A-cutw-1-up-* beside inv-b/cutw-1-up-*): on build 1016 the cut ran through the
  pond as a dry grey road with a black V at its near end; 6 s after the cut, the stretch by the pond and the V are
  full of water to the pond's level, and the cut away from the pond stays a dry road. The water stops at a straight
  edge about 20 m past the shore rather than running on down the trench (the fill is judged from the lips; see below).
- **The black V by a pond.** A cut face painted the whole depth of the water at its lip as water, nearly black down to
  3 m. It now shows only a 0.4 m wet line; below, the face shows what it is cut through.
- **Deep is dark.** From 30 m up a 30 m deep Splitter read as a flat dark road, its floor as lit as the land. A cut's
  walls and floor now get less light the deeper they are below the rim: from 2 m down to 40 m, to 0.45 of it (shallow
  cuts as they were; on top of the darkening the faces already had).
- **The Splitter's wake** is 25 (was 40): at 40 a 300 m Splitter by a pond laid a sheet of torn grass and petals over
  the water.

## Cost on the phone

- Overgrowth: one more number in the grass field (it had a spare channel: no new texture), a few more operations in the
  flowers and grass stages per cell, read from the sample the grass already took. No new pass.
- Giant trees: up to 48 instance writes a frame while held, uploaded with the chunk writes already made. No GPU work.
- Revive: per creature and per cut half, eight brushes looked at each frame; nothing made in the frame.
- Bend whole: no cost (the same two bend sums per vertex).
- Wide cut fill: 2 more water reads per cut vertex; the cuts' vertex count is small. Deep darkening: a few
  operations a cut pixel.

## Pictures

BEFORE (build 1016) and AFTER pictures are in SCRATCH/r3/impl-r3-b (B-* and A-*): A-o-* and B-bloom-o* (overgrowth),
A-gr-* and B-gr-* (g: giant trees, r: revive), A-t-* (time on a grass fire), A-bs-* (b: the bend, s: the side slash),
A-cutw-* (a Splitter across a pond). The BEFORE pictures of the bend and the pond cut are the investigator's, in
SCRATCH/r3/inv-b (bend2-*, cutw-*).

## Left for later

- **Water down the whole trench.** A wide cut by a pond fills only where water stands within 20 m of its lips; the
  rest of the trench, though as deep, stays dry, and the water ends at a straight edge. Running it on down the trench
  needs the fill carried along the cut (a number per cut, worked out once when it is made), not judged at each vertex.
- **Iaido's mark** (a cut line left where the dash went) was not added: the dash already cuts what it passes, and a
  second cut along the same line risks cutting twice.
- **Fast forward and the water.** Giving the water the land's faster pace under fast forward (more water steps a
  frame, as the investigator suggested) was not done: it is a cost on the phone every frame fast forward is held.
- **A patch of tall clumps round the player** in the overgrowth picture from high up (A-o-o4-high) was not traced: most
  likely the plain Bloom's short hold at the start of the run raising the grass, not the overgrowth front.

