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
