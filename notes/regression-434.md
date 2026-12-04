# Regression: dev head 3024031 (build 437 here) against build 426 (bfeaca4)

Published build 434 is f36d6f3. Dev's head 3024031 adds only a notes commit and f146be3 (a list of resting stages
that was no longer used, plus a comment) on top of it. Testing was on the merge of 3024031 into this branch, which
builds the same bundle (main.KEXG5DBT.js; the label reads 439 · ae4fcaf). SwiftShader, 1204 x 540. src/ was not
changed. Verdict: **pass**.

| check | result |
|---|---|
| unit tests: flight, powers, governor, lod, makerect, **cloud-forms** (new), bench-costs, move-harness --check | all pass. cloud-forms: march 44261/45967 chars, shadow 18007/19515, 3 and 2 lines swapped |
| plain cloud shaders against 426 (module strings compared in node) | CLOUD_FIELD, CLOUD_MARCH, CLOUD_RESOLVE, CLOUD_SHADOW, CLOUD_RU and CLOUD_SAMPLE are **byte-identical**; common.js unchanged |
| still-ab against bfeaca4, `&nogov&nofolk`, 15 views (prairie 7, desert 2, snow 4, test 2) | **pixel-identical** in every view apart from the build label (x 0-110, y 515-540). Draw calls and triangles the same |
| no-compile.js, prairie | PASS: 0 creations in all 28 steps |
| no-compile.js copy with powers (below) | PASS: 0 pipelines, modules or layouts in all 35 steps |
| place-change.js `govmem=1` | ok: true; 4 changes, leaked 0 (0 MB) each |
| cloud-edits.js (the new one) | ok: true (818 s). Burn 0.696 over 310 texels, gather 0.318, rewound burn 0.25, Reset clears all to 0 with flag 0, gale burn 0.1 |
| reset-storm.js `&clouds=2` | ok: true; full re-march flag 1 then 0 |
| views-clouds `views=hole` | ran, 591 s, no errors |
| bench-dry check: prairie, snow, desert | `errors: none` each; 30.00 fps, 0 late frames, 0 hitches over 50 ms. Started and ended without an error with full screen now on by default (it stays off under the test rig) |
| bench-dry costs | `errors: none`; costs check ok (legs 2, 12/12 parts per leg, sweep yes, 6749 frames) |

No `[error]` or page error lines in any log.

## The no-compile copy with powers
This is tools/tests/no-compile.js with a block added after its start step. Heat at full is held 150 m ahead for 10
frames, and the first mark switches the march and shadow to the marked pair. A crush follows for 8 frames. Then each
cloud level 0-3 is drawn with the marks live, Reset is pressed, and 6 frames are drawn with the plain pair back. The
rest of the knob walk follows. While that block runs, `createTexture`, `createBindGroup` and `createBuffer` are listed
too.
- live: false before, true after heat, true after crush, false after Reset (as designed).
- 0 pipeline, module or layout creations in any step.
- Textures, bind groups and buffers: none while the marks appear or at any cloud level. **Two unlabelled
  createBindGroup calls on the frame after Reset.** These are `Sim.addFuel` (src/gpu/sim.js, one for S and one for L):
  the village lays fuel on the house floors again after Reset. They are unchanged since 426, not the marks, and not a
  compile. The coordinator's own no-compile-marks.js counts createBindGroup as a failure but runs with `&nofolk`, so it
  never meets this. It is a small item for whoever owns sim.js: two bind groups and four views made each time houses
  get fuel.
