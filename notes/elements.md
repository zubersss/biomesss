# The elements on the land and on each other (round 2 of 5, team B)

The owner on build 950, the words this answers: "do a 5 round review and implementing on how to improve the physics
and interactions of all the powers and the maps and the clouds then implement them". Round 2's part for this team:
Wind (and the Tornado), Fire (Fireball, Fire out), Water, Ice, Storm (its strikes on the land) and Mist, on every map
and on each other. Not the clouds' look (team A), not the Gather, Bloom, Time, Space and Sword (round 3), not the
maps' own physics apart from how these powers act on them (round 4).

BEFORE is build 981 (round 1, live). The investigator played it on the rig in the desert, the snow world and the
prairie and ranked what the owner would notice; each point below was checked in the code before it was changed.
Rig numbers are from the software-GPU browser (tools/phys.cjs), my script SCRATCH/r2/impl-r2-b/b2.js (a copy of the
investigator's el3.js with a temperature census, the Ice check, a short steam case and a Mist-on-fire case, fm).
All of them with ?nostream from the desert's tornado on (see the note at the end of 2).

## 1. The snow never blew, and the Ice power's cold did not last (a real bug)

The spring rule in the ground step (wgsl/sim.js, groundCell) was

    T = max(T, 4 * falloff(distance to the spring, its ring))

which outside every spring's ring is T = max(T, 0). Every map with springs (snow, desert, prairie) has them, so no
ground anywhere could be colder than 0 degrees. Three things hung on that:

- the snow's lift in the wind is multiplied by (1 - smoothstep(-1.5, 0, T)), exactly 0 at T = 0: no wind and no
  Tornado ever moved snow (the notes' "the prevailing wind smokes the snow off the ridges" never happened);
- the Ice power's ground cold (down to -45) runs earlier in the same step and was undone at once;
- the snow world's pines and junipers carry snow on their boughs "where it is cold" (gpu/plants.js) and never did.

Now a spring pulls the ground up to 4 degrees inside its own ring only: T = mix(T, max(T, 4), falloff).

| on the rig, snow world | build 981 | now |
| --- | --- | --- |
| ground temperature by height (10 steps in) | 0.0 everywhere | -0.7 at the foot, -5 at 100 m, -20 at 300 m, -40 at 600 m (the air there) |
| a 41 m/s Wind on the snow, 2 s: snow moved | 0 m3 | 2065 m3 (120 m round) |
| powder particles in the air in that wind | 0 (6300 tan dust) | 48 000 (and no tan dust, see 3) |
| the Tornado (50 m/s) on snow: powder lifted | 3 | 29 500; 3370 m3 of snow taken from 80 m round it |
| ground under the Ice power, just after / 2 s later | 0 / 0 | -29 / -17 (it warms back toward the air over a few seconds) |

What else now sees sub-zero ground (all of it the code's own intent): fog rimes cold ground with snow; rain on
frozen ground falls as snow; still water on the snow world can freeze (running water hardly does); snow does not melt
(it did not at 0 either). The desert's and the prairie's air is above 0, so they are unchanged. The tile word
"some cell above 0" (rain is rain, snow can melt) now lets cold tiles rest, which only saves work.

## 2. The Tornado: a funnel that hangs from the cloud, the colour of what it stands on

Before (gpu/wgsl/devils.js): the column was clamp(R x 2.6, 16, 260) x (0.6 + 0.4 strength) high, about 100-126 m,
under clouds whose base stood 120 m (desert) to 245 m (snow) over the ground; it faded over its whole top half, was
at most 0.6 opaque, and was tan over sand, snow and earth alike (main.js knew only dust, water and fire).

Now, for a whirl of 40 m/s and more (the Tornado; dust devils and light whirls are drawn as they were):

- it reaches the clouds' base over it (F.sky[3].z, the base near the eye, at most 700 m up), as a real funnel hangs
  from its cloud, and widens into it (width R x 0.41 x (0.6 + 1.3 t^1.6 + 1.2 t^8));
- its foot is a debris cloud 1.2 R wider than the funnel, thinner (x0.6); its 13 levels are packed toward the ground
  (t = k^1.6) so the skirt is drawn with the same strip;
- it thins only where it meets the cloud (from 0.86 of its height), up to 0.8 opaque (0.6 before);
- its noise keeps the size it had on a dust devil (it is not stretched into one smear up a tall column);
- colour by what it stands on (main.js whirlGround, from the probe at the aim or at the walking whirl): tan over sand,
  white powder over snow or ice, brown-grey over earth, grass and rock, spray over water, the glow over fire; the
  upper part takes the grey of a condensation funnel.
- blown sand far off is a haze, not flakes (to a half by 60 m), and a close grain's streak is at most 1.8 % of the
  picture's height (3.5 % before).

The simulation's own funnel (sim.js funnel()) is unchanged: the debris rides up to about the old height, as debris
does round a real funnel; the drawn column above it is the cloud's.

On the rig (desert, the same spot and view as the investigator's): the column stands narrower and streaked where it
was one wide pink-brown smear (SCRATCH/r2/impl-r2-b/cmp-wt2-zoom.png, BEFORE left); the sand census and the wind's
numbers are the same as before (48 700 grains in the air, 18 m3 moved by the wind). On a mesa top (a run where the
window had moved, below) the funnel is brown-grey and reaches the clouds (A2-wt-2-tornado-far.png); on the snow it is
white (SCRATCH/r2/impl-r2-b/A1-st-2-tornado-on-snow.png, the BEFORE tan strip beside it in cmp-st2-zoom.png).

A note for whoever uses the rig next: near the desert's start the player is more than a step (384 m) from the middle
of the simulation's window, so the window moves a step once the tiles coming in are built, which is a matter of
timing. A script that keeps fixed window coordinates (as el3.js and b2.js do) then aims 384 m off: on my first run
the "Tornado on sand" stood on a mesa and the sand census looked like a glitch mountain (43 000 m3 lost, 86 000
gained: two different windows compared). With ?nostream the window stays put and the numbers match the investigator's
to the grain. Use ?nostream for any script that works at fixed spots.

## 3. Wind over frozen ground raises powder, not the place's dust

The Wind power's own "windy" particles were always the place's dust (tan); now over ground at or below freezing they
are powder (white), as the Gather's already were. On the snow world in a 41 m/s wind: 0 tan dust (6300 before).

## 4. Fire: orange flames, white-grey smoke that climbs, steam that rises

Before (wgsl/particles.js, wgsl/sim.js PARTICLES): flames yellow-white (2.0, 1.0, 0.22) x 0.16, a crowd adding up to
one flat glowing sheet; smoke (0.05, 0.05, 0.055): near-black blobs over every fire; few of them (0.12 of the fire),
living 3-6 s, so they died before they climbed. Grass smoke is white to grey (mostly water and fine ash); only a crown
fire's is dark.

Most of the "flat yellow glow" was the ground itself, not the flames: the painted ground (wgsl/painted.js) added
(4.0, 1.3, 0.25) x the fire (x 0.72..1.22 flicker), which the tone curve turns yellow-white over the whole burning
patch. Now the burning ground glows orange-red, (2.8, 0.7, 0.1), in patches of about 5 m (the near noise: 0.45 to 1.35
of it, x 0.5..1 flicker), as embers and burning stems do; the flames standing over it are the bright yellow part.
wgsl/terrain.js (the plain ground) the same, without the patches.

| what | build 981 | now |
| --- | --- | --- |
| burning ground's glow | (4.0, 1.3, 0.25), flat | (2.8, 0.7, 0.1) in patches |
| a new flame's colour | (2.0, 1.0, 0.22) x 0.16 | (1.95, 0.78, 0.15) x 0.13: orange with a yellow heart where thick |
| flames' height at birth / speed up | 0.05-0.55 m / 1.6-3.8 m/s | 0.08-0.83 m / 2.1-4.6 m/s |
| smoke | (0.05, 0.05, 0.055), 0.30 | grass fire (0.56, 0.56, 0.55), 0.42; crown fire (crown over 0.2, fire over 0.5) (0.17, 0.16, 0.16), 0.45 |
| smoke born | 0.12 x fire | 0.3 x fire |
| smoke life / rise | 3-6 s / -1.7 | 5-9 s / -2.6, a little faster up at birth (+2.5) |
| smoke size | 4.6 - 0.65 life (1 to 4.6 m) | 5.0 - 0.45 life (1 to 5 m) |
| steam born | boiling 2, simmering 0.3, heat on ice 1.5 | 4, 0.6, 3 |
| steam life / speed up / size | 2-4 s / +1.5 / 3.4 - 0.7 life | 4-7 s / +3 / 4.0 - 0.5 life |

On the rig (prairie, the calm fire from 40 m: SCRATCH/r2/impl-r2-b/cmp5-fx-2-fire-calm.png, BEFORE left): an
orange-red burning core with yellow flames standing over it and a grey wisp of smoke above, where it was one flat
yellow sheet. The smoke is still thin at that size of fire; a bigger fire makes more.

All of it stays inside the big soft particles' pool (the first 512) and its gate, which closes as they cover more of
the picture, so the cost on the phone is bounded as before.

## 5. Steam off the Fire held on water rises as a plume

Before (game/powers.js STEAM): the heat held on water boiled puffs of fog off just outside the heated area, which
crept outward along the ground at 1.5 m/s for 14 s, sinking as mist does: a few low banks spreading out.

Now a puff is born over the heated water (within 0.4 of its radius), 6 m up, and rises at 3 m/s for 9 s, carried down
wind as any fog; the heat that makes it does not burn it off (it burns ordinary mist off as before). Once it has risen
past 10 m it no longer wets or chills the ground. The unit test (tools/tests/powers2.test.mjs) was changed to this,
which is what the owner asked for (the powers' meetings made natural).

On the rig (the desert pond frozen, then the Fire held on the ice, as the investigator did): the two steam puffs stand
9 and 7 m up while the heat is held and 11 and 9 m two thirds of a second after; they lay on the ground and spread
before. The picture (SCRATCH/r2/impl-r2-b/cmp-wi-3-after-fire-on-ice.png, BEFORE above) shows a taller column over the
hot spot and less spread at its foot. The small steam particles in view hardly changed (87 where there were 85): they
are held by the big particles' gate there, not by how many are born. The puffs are still tan, which is the clouds'
team's part:

For the clouds' team: the fog puffs are coloured by common.js fogBanks with the mist's colour (sun x 0.30 + horizon
x 0.55 + top x 0.15, tan in the desert). Steam should be white (0.93, 0.94, 0.96). powers.js now marks a steam puff
(p.steam); to draw it white the puff list needs one more number in the frame (or a sign on the radius) and fogBanks a
second colour. Not done here: common.js is team A's.

## 6. Fire runs with the wind and up the slope

Before (sim.js groundCell): heat in from a burning neighbour = 140 + 16 x (wind toward me) + 160 x climb. At 22 m/s
the head ran only 3.5 times the calm rate and the back as fast as in a calm (on the rig: 27 m ahead, 7 behind, 7-9 to
the sides, 2.1 times as long as wide); a 20 degree slope gave x1.4 (real fires about double every 10 degrees up).

Now: 125 x fireWind(along, u) x slope:

- straight down the wind (1 + 0.07 u)^2, at most 6 times, falling off as cos^8 away from it (a corner at 45 degrees
  gets a sixteenth of the extra); against the wind 1 / (1 + 0.1 u cos): the back creeps;
- the corners (45 heat each, when the cell is already warm) are weighted the same way, else the back crept on through
  them;
- uphill 2^(5.7 x rise per metre) (x2 at 10 degrees, x4 at 20, at most 8); downhill 2^(-2.9 x fall), at least a third;
- the base 140 became 125, meant to keep a calm fire's spread about as it was (on the rig it is about a seventh
  slower, below); the patchiness 0.6-1.4 became 0.75-1.25 so the shape reads through it.

A CPU copy of the rule (SCRATCH/r2/impl-r2-b/fire-model.js, the investigator's model with this rule), 12 s from a
small fire: at 22 m/s 45 m ahead, 3 behind, 6 to each side (4 times as long as wide; it was 33/3/12 before); at
16 m/s 2.2 (1.5); on a 20 degree slope 27 m up, 3 down (12/9 before).

On the rig (prairie, two fires lit alike, one under the Wind power's 22 m/s blast; the wind at the fire itself is
less, it is the edge of the blast), burning and burnt ground, metres from where it was lit:

| | build 981: ahead / behind / each side | now |
| --- | --- | --- |
| burning, 4 s after the Wind | 12 / 7 / 6-7 | 15 / 4 / 4-6 |
| burning, 9 s after | 27 / 7 / 7-9 | 30 / 4 / 6-7 |
| burnt (char), 9 s after | 15 / 7 / 6-7 | 21 / 4 / 6-7 |

The back no longer creeps against the wind, and the head runs further: 2.6 times as long as wide where it was 2.1.
The calm fire beside it spreads a little slower than before, about a seventh (225 m2 where it was 252, char 162 m2
where it was 189): the narrower patchiness takes away the hottest spots. Left so: a calm grass fire still takes the
whole patch within a few seconds.

## 7. A bolt into water reaches whoever is in it

Before (game/folk.js): a bolt hurt only within 0.75 of its 6 m event, 4.5 m, whether it struck rock or a lake.

Now powers.js marks a strike on standing water deeper than 0.3 m (thunder.wet), and folk.js WET_BOLT strikes a
swimmer within 25 m and a wader (0.1 m deep or more) within 12 m, by (1 - d / reach)^2: hurt up to 0.6, and knocked
down and crackling (as ball lightning's stun) where that is over 0.12 (about two thirds of the reach). On land it is
4.5 m as before. A new unit test in tools/tests/folk-blame.test.mjs: a swimmer 15 m from a bolt into the water is
struck, a person on dry land 15 m off is not, a swimmer 30 m off is not, and a bolt on land does nothing to a swimmer
15 m off.

## 8. A Mist laid on a fire checks it

Before: under fog the ground got damp at 0.35 x fog a second and the flames died at 1.2 x fog a second, and a bank
(any Mist wider than 50 m) was felt by the ground at 0.3 at most (BANK.felt, so that a thin mist over the whole map
does not put out every fire). On the rig a full Mist held on a grass fire let it grow from 171 to 252 m2.

Now (sim.js, the fog's part of the ground step; powers.js BANK.feltNear): thick fog (over about a half) soaks at up to
0.9 and quenches at up to 2.5; a bank laid over less than the whole map is felt up to 0.7, easing to 0.3 by 1200 m
round (the Mist at three quarters of its area lays a bank 430 m round, felt at 0.6); the whole map's bank keeps 0.3, so
whole-map mist is as it was. Fire burning mist off from below was not done (it would fight the Mist cast to put the
fire out).

On the rig (prairie, one grass fire, then the Mist at three quarters held on it for five seconds; the bank thickens
0.36, 0.62, 0.88 over 1, 3 and 5 s):

| burning (m2) | lit | 1 s | 3 s | 5 s | ground under it at 5 s |
| --- | --- | --- | --- | --- | --- |
| build 981 | 72 | 108 | 189 | 225 | 0.04 wet |
| now | 72 | 81 | 126 | 126 | 0.20 wet |

The fire stops spreading after about three seconds and dies down under the fog
(SCRATCH/r2/impl-r2-b/cmp-fm-mist-held-5s.png: BEFORE left, its glow still through the fog).

## Cost on the phone

- Spring rule: one mix in place of a max, 0 ms. Sub-zero tiles rest more (rain falls as snow, no melt).
- Fire spread: about 15 more ALU per ground cell that has a burning neighbour; the branch is per cell but the work is a
  few multiplies: well under 0.05 ms.
- Tornado: the same 13 levels; more pixels covered while one is on screen (a taller column): about 0.1-0.2 ms then,
  nothing otherwise. Two more noise lookups were not added (the noise coordinate is only rescaled).
- Burning ground's glow (painted.js): one more smoothstep per ground pixel, under 0.01 ms.
- Smoke and steam: more births and longer lives inside the 512 big-puff pool and its coverage gate; about 0.05-0.1 ms
  on a big fire. Flames: same count, lower glow.
- Snow drift on the snow world: more powder particles in a hard wind (inside the small particles' gate); the
  prevailing wind now smokes snow off the ridges, as the notes always said it should.
- CPU: one water lookup per bolt; a few distance checks per bolt in the water; one smoothstep per bank per frame.

## Review (round 2, team B)

The review read every change since 3d7558d and ran the desert, the snow world and the prairie on the rig against
build 981. It fixed these in this worktree:

- The Tornado flared out into a clear sky. Its column reached the cloud base wherever the whirl was, and with no cloud
  over it the top stood flat and wide in the blue (SCRATCH/r2/review-r2-b/A-d-dt-2-tornado-up.png). main.js now asks
  the cloud seeds (airaim.js inCloud, as the aim in the air does) whether five points 60 m above the base, over the
  whirl and 0.8 of its reach to each side (about where the widened top meets the cloud), lie in a cloud; the share of
  them, eased over a second or so, is scene.whirlRoof, which engine.js packs into the fraction of whirlOn at upload (a
  quarter of it: the frame's layout is unchanged, and scene.whirlOn stays the whole number that the fire whirl and the
  tests read). The funnel hangs from the base and widens into it only as far as there is cloud; under a clear sky it
  is drawn to a dust devil's height and thins away over its upper half, as before. Two tries came first: the clouds'
  shadow map read in the vertex stage (it tells whether the sun's ray is shaded, which a cloud off toward the sun does
  too; build 995 drew the same flare), and one seed point over the middle (a seed's dome is wider than the cloud drawn
  in it; beside a small heap the top still flared out, A-dc-dc-2-tornado-under-cloud-up.png). Held in the same spot
  beside a small heap, the one point read a roof of 0.86 and the five read 0.52: the column now stands about half way
  up and does not spread out at the top (cmp-dc-2.png). It still stands taller than a dust devil there, in blue sky
  just off the heap, because the seed domes are wider than the drawn clouds; a later round could test a smaller
  dome. Cost: at most ten looks at nine seeds a frame on the CPU, no garbage; nothing on the GPU.
- The fire spread's new wind and slope work ran for every ground cell, not only beside a fire, as the cost note
  said. It is now inside the branch on a burning neighbour (sim.js), so the note's figure holds.
- The slope factor's exp2 could overflow on a cliff. It is now clamped before the power: between 0.33x and 8x.
- The Tornado's colour (main.js whirlGround) could flicker between sand and other ground while it scoured its foot
  down to bare rock. The thresholds now hold on to the last answer (sand 0.02 to 0.1 m, snow 0.005 to 0.03 m).
- A wader's water depth (folk.js c.depth, read by WET_BOLT) was set only where the simulation had an answer, so it
  went stale. It is now set every frame, 0 where there is no answer.
- A steam puff cut by the Sword (or split by its ward) gave a new half born on the ground as plain mist, which then
  dropped 6 m or more at once and was burnt off by the heat. The new half now keeps the height and the steam flag.
- A stale comment on F.whirlOn (common.js) now lists the five kinds it carries.

Side effects seen and left as they are (they follow from the physics asked for):

- The spring rule lets ground above about 70 m on the snow world stay below freezing, so lakes up there freeze,
  pines carry snow, and Bloom on frozen ground dies back.
- The far fade on blown sand applies to all blown sand, the Wind's included, not only the Tornado's.
- A burning house's smoke is white-grey like a grass fire's (only a crown fire's is dark).
- A grass fire in a near calm spreads about a seventh slower than before; in a wind or up a slope it runs faster.
- Steam is drawn tan; its colour is team A's part.
- BANK.feltNear also wets and rimes more under a Mist laid over a small area, not only on a fire.

On the rig (BEFORE build 981 on 8121, AFTER this worktree on 8132; SCRATCH/r2/review-r2-b, script rv.js):

- Snow world (B-EL-1, 2): the ground's temperature now falls with height (about 1 degree at 0-100 m, -5 at 100-200 m,
  -28 at 400-500 m, on average; BEFORE nothing was below 0 anywhere, and every band from 100 m up read 0 to 0.6); the
  Wind moved 1483 m3 of snow (0 BEFORE) and raised 51 000 powder grains (BEFORE 12 000 tan dust motes); the Tornado
  stands on snow (whirlOn 3; 0, sand, BEFORE) and is drawn white where it was tan (cmp-snow-tornado-3.png); the Ice's
  cold reads -26.7 degrees when let go and -17.8 1.5 s later (0 and 0 BEFORE).
- Desert (B-EL-2, 4, 6): under a clear sky the Tornado is now a narrow streaked column thinning away at a dust
  devil's height (cmp-d3-dt-2.png), where the round's first build flared it out flat-topped into the blue
  (cmp-d-dt-2.png); the final build reads a roof of 0 there and draws it the same (cmp-d5-dt-2.png, beside BEFORE);
  the sand it lifts is the same (44 806 grains in view, both builds). Steam off the Fire held on
  the oasis pond is born over the water (3 and 7 m from the middle; 11 and 17 m BEFORE) and climbs (9.2 and 7 m up,
  11 and 8.8 m after letting go; 0 BEFORE) (cmp-d-dp-1.png, cmp-d-dp-2.png). A bolt tapped into the pond is marked
  wet (water 3.2 m).
- The lab regression (tools/tests/lab-powers3.js, run in three parts to fit the rig's time limit: lp3.js): Bloom,
  the Wind's mowing, stopped time, rewind, fast-forward, the portals and the Mist pass alike on both builds. Two
  checks fail on both builds with the same numbers (Bloom's tall grass 0.48 against 0.6 wanted; mist on ground the
  Ice has touched does not snow, the lab's ground staying at 0.4 degrees), so they are older than this round. The
  calm fire in the lab burnt 40 cells (49 BEFORE) and 31 (40) in the Mist part; under the Mist 0 (4 BEFORE), and the
  Mist wets the ground to 0.98 (0.88).
- Prairie (B-EL-3, 5, 7): two grass fires lit alike. In a near calm the fire is a seventh or so slower (189 m2
  burning at 3.5 s against 216) and reads orange-red with patches where it was a flat yellow-white sheet
  (cmp-p-fx-2.png). Under an east wind it runs down wind and hardly backs: 24 m east and 4 m west of where it was lit
  (21 and 7 BEFORE). A Mist laid on the calm fire checks it: it grew by 81 m2 in the next 2.5 s (171 BEFORE), and the
  black smoke blobs in the fog are gone (cmp-p-fx-3.png).
- Desert Ice (B-EL-1): the Ice's cold reads -15.5 degrees when let go (0 BEFORE: the old spring rule held every
  cell at 0 or over); the desert sun takes it back to 1.5 degrees in 1.5 s (2.6 BEFORE).
  The oasis has no grass fuel round the pond to light, so the fire's look was judged in the prairie and the lab.
