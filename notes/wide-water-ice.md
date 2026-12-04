# Wide Water and Ice (round 5)

Branch `ccr-b27f577a-uc4k9k-wide-water-ice`. Carried on from the stopped session's work (its pushed 6b1662a plus the
recovered patch, tools/workflows/salvage/wide-water-ice/), merged with the development branch (build 479) and with
the storm package (ccr-b27f577a-uc4k9k-storm), as restart.txt asks. Its decisions stand unless named below.

## One way for the sky to rain (changed from the recovered work)

The stopped session made the Water's wide rain a brush of kind 7 that SKY2D added to the sky map's rain by looping
over the eight brushes (four areaOf per brush and column), beside the storm package's rain call through the storm
list. Two ways for the sky to rain. Now there is one: the storm list (world.sky.storms, notes/storm.md "Interface for
the clouds") has a slot 3 for the powers' own weather, written by `Powers._skyFall` each frame:
- the Water's rain (a kind-7 brush: held 'Rain', the tapped 'Cloudburst', the three seconds it eases off after being
  let go) or a wide freeze's snow (a still kind-5 brush wider than 50 m, ICE_SNOW), whichever falls faster;
- x, z, radius, strength, held, whole as for a storm, kind 1 (rain only: no bolts, no gusts), its rain call = how
  much of the power is used (a freeze's snow cloud: 0.3 of it);
- and `Powers.falls[3]` (world.sky.falls): what falls straight down besides, m of water a second (the brush's rate).
The simulation gets all four slots alike: the call loads the air over it in the CLOUDS stage (cloud gathers,
darkens and rains out, as under a storm) and SKY2D adds each slot's fall over the inner half of its rain radius (a
new uniform `falls : vec4f` after `storms`; a fall spread over the air's 96 m minimum is thinned to keep its volume).
SKY2D has no loop over the brushes any more: four flat areaOf instead of up to 32. The light is dimmed by the call,
the same rule as under a storm. The brush of kind 7 stays (the cloud marks, the aim ring and the folk read it); the
storm loop of the marks skips slot 3 so a rain is not marked twice. world.sky.rainCall is left as it was (nothing
sets it now).

## Progress
- Recovered work applied on 6b1662a, the development branch merged (one areaFor kept: the development branch's,
  capped below the whole map for the benchmark; the session's test line changed to match), the storm branch merged.
- Pictures and numbers (software GPU, 1204 x 540, held at full 3 s, then 30-60 steps; tools/tests/wide-water-ice.js):
  - Water held 300 m, prairie: 'Rain', 24.7 mm/s brush; 25 mm/s at the aim through the sky map; 72 mm of water over
    the area after the hold, 122 mm 60 steps later, all of it under water, deepest 14 cm; light 0.5; 25k rain drops.
    Picture: heavy rain, the grass standing in a sheet of water.
  - Water held over the whole map: 6.0 mm/s brush, 6.5 mm/s at the aim; 21 then 34 mm over the area, 99 % of it under
    water; light 0.01 (dark); the ground wet everywhere.
  - Water tapped 300 m, desert ('Cloudburst', 4 s): 46 mm/s at the aim, 70 then 118 mm of water. Whole map: 11.5 mm/s,
    12 then 24 mm. Slid 300 m ('Surge'): a flood driven across, 73 mm, deepest 27 cm after.
  - Ice held 300 m, prairie: 'Freeze', ice cap 0.17 m: 172 mm of ice over the area, all of it iced, 10 mm of snow
    (water), ground at 0 C, snow falling (20k flakes), light 0.7. Whole map: cap 0.04 m, 41 mm of ice, all iced,
    10 mm of snow, snowing over the whole view, light 0.004.
- Rehearsals on this branch: `bench-dry check` prairie, desert, snow: errors none; `bench-dry costs`: ok. Unit tests:
  powers, storm, flight, governor, lod, cloud-forms, makerect, bench-costs (27 bytes a frame), move-harness: pass.

## What the Water and the Ice do now (for the owner)

- Both sliders run from 4 m to 1500 m, then the whole map.
- **Water held still**: up to 50 m it pours as before. Wider, it is rain from the sky over the area: a drizzle that
  only wets the ground if you barely hold it, and a cloudburst at full. At full that is about 25 mm a second over
  300 m, so the ground stands in water within seconds and hollows fill; over the whole map it is about 6 mm a second,
  so low ground floods within a minute. Let go, the rain eases off over three seconds. The sky darkens and cloud
  gathers over it, you see rain streaks, the light dims and the ground gets wet. It falls exactly the way a storm's
  rain does: one way for the sky to rain.
- **Water slid**: a surge as before. Wider, a flood of water poured over the area and driven across it.
- **Water tapped**: a burst as before. Wider, a short cloudburst (up to 4 s).
- **Ice held still**: up to 50 m it freezes as before. Wider, the cold spreads over the area. Water ices over (thick
  on water, thin on land: about 17 cm of ice at 300 m and a few centimetres from about 500 m up), the ground frosts
  to 0 C (plants frost, as the recovered work has it: not checked in a picture), and snow falls (from about 200 m wide at full).
- **Ice slid**: an ice wall. Wider, a long wall as long as the area (1500 m at most), 30 m thick and 12 m high.
- **Ice tapped**: a burst of ice. Wider, a cold snap of a couple of seconds.

## Costs

Counted:
| | before | now |
|---|---|---|
| SKY2D per column (96 x 96, every 4th frame) | the recovered work: a loop over the 8 brushes, 4 areaOf each for kind 7 and 5 | 4 flat areaOf (the four slots), no loop |
| Sim uniforms | storms (16) | + falls (4 floats) |
| CPU per frame | | `_skyFall`: one pass over the 8 brushes, no allocation |
| water stages | a 50 m pour wakes the tiles under it | a whole-map rain wakes every water tile while it falls and the water runs (as the weather's own rain over the whole map would); 300 m: only the tiles under it |
| particles | the rain streaks follow the sky map | the same, up to the particle budget (25k drops seen in view) |

Risks for the phone: a whole-map rain or freeze makes the water, ground and particle stages work everywhere for as
long as it is held and the water runs on afterwards; the governor's simulation and particle knobs shed this as for
the weather's rain. No shader was restructured: SKY2D lost a loop.

## Review of the diff (one adversarial reviewer, code only)

- Fixed: wide rain beyond 50 m (kind 7) did not feed a storm let go (the storm still looked for kind 3): it does now
  (tested). Footprints could flip sign under a cloudburst (`tread *= 1 - dt (... + rain 300)` below zero past
  ~0.1 m/s): clamped at 0.
- For folk-blame (not changed here): src/game/folk.js skips only brushes wider than 400 m, and a kind-5 brush is harm,
  so a freeze or cold snap of 50..400 m freezes every house and person in it, while one wider than 400 m freezes
  nobody. Before, ice stopped at 50 m.
- Left: wet-weather particles weigh the sky map's rain by 1300, so wide rain hits the particle budget (it is capped
  by the budget); the cold snap's snow stays full until its 2.5 s are up instead of fading with the pulse (cosmetic).
- rest A/B (tools/tests/rest-ab.js, prairie: rain over 300 m and the whole map through slot 3, a 300 m flood, a
  400 m freeze with its snow): every field bit for bit the same with tiles resting and not ("allSame": true).
  no-compile.js on this branch: PASS, 0 creations at every level.

## What the owner's Quick check should show

No change from the Water and the Ice: the benchmark's casts keep their old sizes (benchArea maps the old slider
places, all 50 m or under, so they pour and freeze as before). The storm's changes are in notes/storm.md.

## Not finished

- Pictures of the snow place (water and ice), 1500 m, slid ice wall and tapped ice beyond 50 m, and the desert's ice
  were not taken; a minute-long whole-map cloudburst (the flooding of low ground) was not run (12 s runs only).
- Plants frosting under a wide freeze not checked in a picture.
