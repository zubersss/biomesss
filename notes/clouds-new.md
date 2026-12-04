# clouds-new (round 5, restarted): the new clouds

Branch ccr-b27f577a-uc4k9k-clouds-new. Carries on clouds-volume (salvage: tools/workflows/salvage/clouds-volume/) and
owns the near and the far sky. Brief: tools/workflows/r5-prompts/clouds-new.txt.

## Log
- 04:5x Recovered patch applied on fdfcb2b (fbf7c15), dev merged (50ca838), build 482, unit tests pass, pushed.
- Fact sheet brought up to date: notes/clouds-new/FACTS.md. Design panel (3 designers) launched; judges wait for the
  cloud-search-2/3 reports.
- Storm interface fixed by the storm session (notes/storm.md on its branch @ 4c984ee): engine.skyFx.storms, 4 slots
  x 12 floats, world metres: x, z, radius (1e5 whole), strength (0 empty), grown, age, life left, life left s, held,
  whole, rain, kind (0 storm, 1 rain only; slot 3 = Water's wide rain). Storms stamp gather into the marks map; gust
  brushes (mode 0.25) do not push clouds. The new clouds read this list (cloudseeds' own storm format goes).

## Before (build 482 = dev 49168de + the unused seeds module; software GPU, ms a run, median of 24 frames)
Prairie, 1204 x 540, march 241 x 108, 30 steps (tools/tests/cloud-time.js, port 8081 = the old build kept in the
scratchpad):

| view | sim: clouds | sim: rain and shadow | pass: clouds | pass: cloud history |
|---|---|---|---|---|
| ground | 18.7 | 7.3 | 311.6 | 44.5 |
| up (pitch -0.6) | 18.4 | 6.9 | 418.9 | 44.3 |
| 300 m | 18.5 | 9.1 | 454.2 | 47.7 |
| inside (520 m) | 20.4 | 9.5 | 234.9 | 49.3 |
| down from 1000 m | 18.6 | 7.4 | 310.1 | 45.2 |

Phone at build 426 for scale: pass clouds 2.34 ms, history 0.24, sim clouds 0.06. Before pictures: the salvage's
before-prairie-*.jpg and notes/regression-439/*.jpg (prairie and snow, ground/up/300/600 m).
