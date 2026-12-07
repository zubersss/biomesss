# Water hit again and again: spikes and mountains (2026-12-07)

The owner: "when a lot of water is present it often turns spiky and mountainy if I use powers on it repetitively".

## The measure

`tools/tests/water-spikes.js`: a pond topped up by a wide pour, then fifteen casts on it one after another with ten
frames between them (gather, crush, slam, whirl, lift, stream, gather, slam, crush, surge, gather, slam, freeze,
gather, slam), and after each the water's surface in 110 m round it:

- **spikes**: wet cells whose surface stands over all four wet neighbours' by more than half a metre;
- **spike**: the most a surface stands over the mean of its four neighbours;
- **step**: the steepest step between two wet neighbours (cells are 3 m);
- **over**: how high the highest surface stands over the mean surface.

It runs in the lab (`?place=lab`, its pond at 420, 620): twelve minutes there against more than an hour in the
prairie, where the first run was stopped at its time limit before it gave a number. `LIVE=1` before `node` prints
each row as it comes.

## What was found

| cast | before: spikes / spike / step / over | after the first two fixes |
| --- | --- | --- |
| filled | 0 / 0.01 / 1.04 / 4.9 | the same |
| gather | 0 / 2.42 / **6.89** / **9.7** | 0 / 0.35 / 1.54 / 5.01 |
| crush | **7** / 1.69 / 2.36 / 4.83 | 4 / 1.39 / 2.12 / 4.84 |
| slam | **8** / 1.60 / 2.20 / 4.76 | 6 / 1.35 / 1.89 / 4.80 |
| whirl | 0 / 0.75 / 1.30 / 4.51 | 1 / 0.64 / 1.73 / 4.54 |
| lift | 0 / 0.43 / 0.70 / 4.28 | 0 / 0.58 / 0.76 / 4.29 |
| stream | 0 / 0.36 / 1.24 / 3.74 | 0 / 0.63 / 1.03 / 3.74 |
| gather 2 | 1 / **4.80** / **7.67** / 7.40 | 0 / 0.96 / 2.15 / 3.38 |
| slam 2 | 4 / 2.28 / 3.11 / 3.60 | 0 / 0.59 / 1.66 / 3.47 |
| crush 2 | 0 / 0.74 / 2.20 / 3.53 | 0 / 0.74 / 1.50 / 3.23 |
| surge | 0 / 0.61 / 1.73 / 2.53 | 0 / 0.72 / 1.94 / 2.48 |
| gather 3 | 1 / 1.18 / 2.97 / 2.39 | 0 / 0.48 / 1.25 / 2.44 |
| slam 3 | 1 / 1.59 / 2.47 / 2.41 | 0 / 0.46 / 1.23 / 2.45 |
| freeze | 2 / 0.64 / 1.45 / 4.12 | 0 / 0.46 / 1.31 / 3.96 |
| gather 4 | 2 / 2.23 / 4.55 / 3.97 | 0 / 1.03 / 1.71 / 3.96 |
| slam 4 | 1 / 1.85 / 2.23 / 4.20 | 0 / 0.60 / 1.65 / 4.13 |
| ten seconds later | 0 / 0.31 / 1.39 / 3.71 | 0 / 0.22 / 1.53 / 3.52 |
| worst of the run | 8 / 4.80 / 7.67 / 9.70 | 6 / 1.39 / 2.15 / 5.01 |

The mountains were the gather's; the spikes the crush's and the slam's.

## The fixes (`src/gpu/wgsl/sim.js`, the water flux stage)

1. **The gather's pull on water is bounded** (`WATER_PULL`, 2.5 m/s2). Water stands at the slope its sideways pull
   makes (pull over gravity), and a gather pulls at tens of m/s2: a pond stood up in a mound with cliffs of 7 m a
   cell. Now it leans into a low swell (no steeper than a quarter) and runs in as a whirl.
2. **Heavy gravity no heavier than the step can carry.** A wave on water d deep runs at the square root of g d; one
   that crosses much more than half a cell a step overshoots, each cell over and under its neighbours in turn. The
   gravity the water feels is held under (0.6 cell / step)^2 / depth. Normal gravity is under it in water up to some
   70 m deep when the water runs every other frame.
3. **A crush or a slam presses water out no harder than a third of its weight's way** (the push held under 0.35 g d
   a cell). A bound only: in the measure it never came into play (the crush's rows came out the same to the last
   figure with it and without), so it is there for harder casts than the test's.
4. **Reversed gravity no longer makes water run uphill.** Under a lift the water ran toward the highest water round
   it, which feeds every bump from its neighbours, the smallest fastest. The lift takes the water up into the air
   fast enough that it never showed in the measure, but it is the same instability; now the water keeps a tenth of
   its weight and stays one sheet.

The black hole pulls water through the same bounded pull as the gather: it still drags a pond in, more slowly.

## What is left: the crush's rim

The few lone spikes after a crush or a slam (four to six, 1.4 m at most) stand at its rim, some 25 m out
(`?why=1`): columns of 1.6 to 2.5 m of water on cells whose neighbours hold a tenth to half a metre, over ground that
the crush itself has pressed down and heaved up by half a metre to a metre round its edge. The water pressed out of
the middle meets the heaved rim and the gravity falling back to normal there (water runs from heavy gravity to light),
and stands in a broken ring for a moment. They are gone within the ten seconds after (the rested row: none). Not
changed here: a smoother ring would want the heave of the ground and the heavy gravity's edge eased together.
