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
