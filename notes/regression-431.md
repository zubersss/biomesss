# Regression: build 431 (43c405f) against build 426 (bfeaca4, published)

Tested in the container (SwiftShader), 1204 x 540 unless said. Nothing in src/ was changed.
Verdict: **pass**, with one test-threshold failure in cloud-edits.js that is not a bug (see 6). That test was rewritten in
3024031; see notes/regression-434.md for the new head.

| # | check | result |
|---|---|---|
| 1 | still-ab, HEAD against bfeaca4 (on 8081), prairie/desert/snow/test, `&nogov&nofolk` | **pass**: 15 of 15 views are pixel-identical apart from the build label |
| 2 | no-compile.js, prairie | **pass**: 0 calls in all 28 knob steps, and the wrapper sees the call made on purpose (663 s) |
| 3 | place-change.js, `govmem=1` | **pass**: 4 place changes, leaked 0 (0 MB) each, heap 131 MB before/after, ok: true |
| 4 | bench-dry check: prairie, snow, desert; costs | **pass**: each ends `errors: none`. The costs check is ok (legs 2, 12/12 parts per leg, sweep yes, 6749 frames). `pass: cloud edits` is not listed anywhere, because the dry runs have no GPU timer |
| 5 | unit tests | **pass**: flight, powers, governor (72 PASS), lod, makerect, bench-costs (ALL PASS), move-harness --check |
| 6 | reset-storm.js (default clouds, and `&clouds=2`) | **pass**: ok: true both times |
| 6 | cloud-edits.js (new) | **ok: false**, on its rewind threshold only (below). Nothing created during play |

## 1. Still pictures
Views: prairie start, daisies, dandelions, sunward, h300out, h300down, h60; desert start, h300; snow start, h60, h300,
h300b; test start, h300. Every channel has a maximum difference of 0 outside the build label (x 0-110, y 515-540, about
650 pixels per view reading "431 · 43c405f" vs "426 · bfeaca4"). Draw calls and triangles are the same in every view.
This fits the code: the clouds read the marks only while `r[51]` is 1, and the sand-and-snow and water-depth rewrite
gives the same numbers. dither16 and dither16c are the same formula. Snowfall is now unconditional but multiplied by
the same step. Water depth's rest check looks at the same Lf.y, M.w and warm-ground bits that sand and snow used to
set in its tile word.
Limit: still-ab resets the simulation and draws 6 frames, so it shows the picture is identical but hardly runs the
simulation. rest-ab.js was not run across builds.

## 6. Tests that touch clouds or powers
Under tools/tests/, these mention clouds or powers: cloud-base, cloud-edits, cloud-history, cloud-map, views-clouds,
views-sky, views-air, reset-storm, powers-phys, powers-views, prairie-powers, desert-powers, lab-powers3, lab-storm,
no-compile, place-change, and about 30 more that use brushes (fire, water, sand, folk...).
Run: reset-storm (twice), cloud-edits, and a copy of cloud-edits that wraps every create call.
views-clouds with `views=storm,hole,fire` passed 900 s with another browser running and was stopped. The others were
not run in this round; they move to the 434 round.

cloud-edits.js (copy with every `createRenderPipeline*`/`createComputePipeline*`/`createShaderModule`/
`createBindGroupLayout`/`createTexture` wrapped):
- empty map, clouds flag 0,0,0: ok. Heat at full: burnMax 0.625 over 210 texels, live, flag 1,1,1, bound 0.983 ≥ max: ok.
- lift: gatherMax 0.243: ok. Reset: everything 0, not live, flag 0,0: ok. **Created during play: none.**
- rewind over 40 frames: burnMax 0.427 → 0.225 (test needs < 0.214), gatherMax 0.243 → 0.137 (needs < 0.122): **fails**.
  A rerun with counters gives 40 paintings in 40 frames at dt 1/30, and 0.416 → 0.222 → 0.127 (burn) and
  0.243 → 0.139 → 0.086 (gather) after 40 and 80 frames. Healing works and keeps going. The maximum over the map heals
  more slowly than the 0.6/s at a stamp's middle, because it moves to texels farther from the rewind's centre. The
  test's 50 % in 40 frames is too tight; this is not a bug.
