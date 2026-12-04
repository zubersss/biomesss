# ground-grass (round-5 physics ports 1-5)

Branch ccr-b27f577a-uc4k9k-ground-grass, from the development branch at 78de92f (build 509). Plan:
tools/workflows/r5-prompts/ground-grass.txt. No salvage folder exists for this package (it is new), so restart.txt's
recovery steps do not apply.

Timing method: tools/tests/stage-times.js (new, committed) hooks the game's own GPU timestamp timer and reports the
median and minimum ms of every stage and pass over N drawn frames, on the software GPU. Old build served from a copy
on port 8081, new on 8080; same URL, run one after the other.

## Port 1. Grass gusts near the eye
Built as written: floraLeanNear in FLORA after floraLean; flowersNear (so FLOWERS_NEAR and GIANTS_NEAR) and
GRASS_NEAR use it; painted.js keeps floraLean.

My own check of the recipe's numbers (value noise as flNoise, numpy, 4000^2 samples): old factor mean 0.860, sd 0.216,
calm 3.2 %, gust 3.2 %; new mean 0.845 (-1.7 %), sd 0.515, calm 37.7 %, gust 26.3 %, p5-p95 0.35-1.82. The 0.95 cap
lowers the mean lean by 0.6 % at 13 m/s, 3.9 % at 16, 11.9 % at 25. Agrees with the plan.

## Port 4. Smooth shores (unit test first)
tools/tests/shore.test.mjs ports shoreLevel and the vertex/fragment combination to JS and pushes the edge through
real triangles (each square split on its rising diagonal) of 0.5, 1, 2 and 4 m over 3 m cells, with D stored as f16.
The edge is where the drawn depth falls to 2 mm (the outermost trace that smoothstep(0.002, 0.025) draws); measuring
at 1 cm instead shifts it 0.33 m down a 3 % bank by itself, which is the threshold, not the method. Two truths:
where the drawn ground (the triangles) meets the level, and where the cells' bilinear ground does.

| case | old: mean / max / peak-to-peak (m) | new, vs drawn ground | new, vs bilinear ground (2 m / 4 m pieces) |
|---|---|---|---|
| ponds r 22, 40, 58 | 1.37-1.57 / 2.5-2.9 / 2.4-2.8 | within 0.03 | 0.20, 0.07, 0.05 / 0.69, 0.34, 0.19 |
| banks 20 and 37 deg, slope 0.03 | 1.33-1.43 / 2.1-2.2 / 2.0-2.1 | 0.07 | 0.07 |
| banks, slope 0.1 | 1.65-1.82 / 2.7-2.9 / 2.6 | 0.03 | 0.03 |
| banks, slope 0.2 | 1.74-1.93 / 2.9-3.1 / 2.8-2.9 | 0.02 | 0.02 |

On 4 m pieces round a small pond the water meets the drawn ground exactly; the drawn ground itself is up to 0.7 m off
the bilinear ground's contour there (the triangles' own error, the same today), so that row is reported, not asserted.

Correction to the plan's test line "a sheet sloping 2 cm per cell gives plain bilinear": with the recipe's 2-4 cm
window it does not. A sheet sloping 2 or 4 cm per cell along x still reads as level (y = 1), and the drawn depth then
differs from the bilinear one by at most 0.63 / 1.25 cm, which nobody can see; from 8 cm per cell it is plain
bilinear (y = 0). I kept the recipe and assert those figures instead. A dry cell below the level gives y = 0, and
bone-dry corners (0, 0, 1), as designed.
