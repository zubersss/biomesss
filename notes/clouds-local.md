# Clouds: they react where the power is, and hard; and the patchy edges (builds 947-949)

The owner on build 946 (two pictures from the phone, the desert, Time in hand at 10 m and 30 m): "The clouds still
look patchy and aren't reacting as well as I like to the powers while also reacting where they only need to be".

## Where the powers reach the clouds

Until build 946 a power moved the clouds over a far wider circle than its own: the clouds' bodies (CPU,
`gpu/cloudbodies.js`) took a wind, a whirl or bent time 150 to 300 m round any power, and the cloud volume on the GPU
(`wgsl/cloudbody.js`) had its own, wider still: a driven wind at least 600 m round, a whirl 900 m, bent time 320 m and
six times its area, a heat's burn three times its area and at least 140 m. A power the size of a field moved the sky
over the whole view.

Now each takes the clouds over its own circle and a margin (`REACH` in cloudbodies.js; the same figures in the volume):

| power | reach (r: the power's radius, m) |
|---|---|
| a driven wind (stream) | 1.2 r, at least 40 (the volume: all of it within 0.4 of that) |
| a whirl | 1.4 r + 30, 40 to 900 |
| bent time, wet, cold, heat | r + 30, 40 to 1500 |
| a burst | 1.3 r + 30, at least 40 |
| a charge (storm) | r + 30, 80 to 1800 |
| the marks painted on the clouds (burn, gather, heal) | 1.6 r + 40, 70 to 7500 (`MARK` in engine.js) |

And harder inside it: faster streams (45 + 90 k m/s), whirls, slams and lifts; heat now boils a cloud up (it rises and
grows taller, `F_HEAT`); flying through a cloud shoves it aside, and at 40 m/s splits it (`F_BODY`, from
`game/cloudpush.js`); bent time moves a cloud against the drifting sky (a fast forward races it ahead, a stop holds it
back). Tests: `tools/tests/cloud-bodies.test.mjs` (a 10 m power far from the clouds takes none; heat lifts; a slow pass
shoves, a fast one splits; x12 races ahead, a stop lags).

## The patchy edges

The owner's pictures show see-through holes along the clouds' tops and dark freckles inside them, a march pixel to a
few across; the build-933 picture (Water in hand) has the same specks along the storm deck's rim. On the test rig a
still or turning view is smooth. Three things were found that make such specks, and each is changed:

1. **Hurried time ran the cloud volume up to 512 times as fast.** The ground's simulation caps a hurried spot at x12
   (`RUSH.sim`); the volume took the fast forward's whole factor (to x512 since the rush of build 946), over at least
   320 m round the cast. Each round of the volume then dragged cloud in from hundreds of metres off (its cells take
   what the air carried to them), and the clouds came out torn into holes and specks that took a minute or more to
   heal. Now capped at x12 as the ground is, and no cell takes its cloud from more than two cells (96 m) off in one
   round, whatever winds, whirls and time add up to.
2. **The crisp curve punched holes.** Since build ~930 the near clouds' share of the sky they hide goes through a
   curve where it is read (`cloudCrisp` in wgsl/common.js) so their outlines are narrow, not a fuzzy fringe. The
   curve steepens whatever the rim holds: where the history is young (a turn, a fresh view) or the cloud moves on its
   own (a pushed body), the march's grain and its pixels' steps came out as holes and specks, and a thin rim (under
   0.08) was taken to nothing. Now the curve is used only where the history is settled (12+ frames) and the cloud
   still, and it fades a wisp instead of punching it out. Seen on the rig: a cloud the wind pushes overhead had a
   staircase edge a march pixel per step; now soft. A still view is as before (0.7% RMS difference).
3. **The powers' wide reach** (above) made far more of the sky into moving bodies than the power touched, and moving
   cloud is where the history helps least.

## A check on the phone itself

The rig cannot show the phone's specks, so the Costs run now reads the clouds' history twice while each leg settles
(held still, every part on), 8 frames apart (`Engine.cloudProbe`, `cloudCheck` in core/bench.js), and reports, under
each leg: how much of the view is cloud, how much of it holds 12+ frames, how much it changes in 8 frames, and how much
of it changes by over a quarter (specks). On the rig (desert start, the cheapest clouds, resolution 6): 100% held,
4.2% change, 0.9% specks. A phone far above that says its history does not settle the grain, which is the next thing
to chase.
