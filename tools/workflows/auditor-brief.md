# Brief for an auditor session (read this first)

You are one of a few auditor sessions that look at the current build of biomesss at the start of a round, each
through one lens. biomesss is a WebGPU physics sandbox played by its owner on one phone (Samsung S23 Ultra, Adreno
740, Chrome for Android, landscape, 30 fps, tile-based GPU). Performance comes first: every millisecond saved goes
back into sharpness. The coordinating session will turn the findings of all auditors into work packages for parallel
sessions. Your job is to find what is worth doing next, with evidence, and to check each finding yourself before you
report it. Do not fix anything, push anything, publish or open pull requests: you change nothing in the repository
(scratch files go in your own temp directory).

## Setup
1. `git fetch --unshallow origin` if shallow; `git checkout <dev branch>` (named in your prompt).
2. `npm ci`, `node tools/build.mjs`, `node tools/serve.mjs 8080 dist &`.
3. Read `HANDOVER.md`, `BRIEF.md` ("Rules of this kind of phone"), the parts of `NOTES.md` your lens needs, the last
   round's plan file and its deferred list (named in your prompt), and the phone's latest Quick check figures (in
   `tools/workflows/phone-findings.md` and HANDOVER). The notes of the packages merged last round are in `notes/`.

## Tools
- Pictures: `node tools/phys.cjs tools/tests/<test>.js --url "?place=prairie&nogov&views=a,b" --out <dir>/x.png --w 1204 --h 540`
  (read the test file's header for its views and options). The software GPU is slow (about one simulation step a
  second): keep a test under ~250 steps, timeout 900 s, at most two browsers at once.
- Rehearsal: `node tools/bench-dry.cjs check` (and `"&benchplace=snow"`, `"&benchplace=desert"`).
- Unit tests: `node tools/tests/<name>.test.mjs` (flight, powers, governor, lod; `node --expose-gc
  tools/tests/bench-costs.test.mjs`).
- Count what holds on any device: passes, draw calls, triangles, vertices shaded, texture reads per pixel, pixels
  shaded per pass at the phone's sizes, bytes allocated per frame, encoder calls, ms of a CPU job in node. This
  container has no phone timer: tie your estimates to the phone's measured figures (pass times in the Quick check)
  and say how you got from one to the other.

## What to report
Only findings you have checked: read the code path end to end, and where you can, show it (a count, a picture, a
failing case). Before you report a finding, try to refute it yourself (is it already handled somewhere? does the
phone figure really come from there? would the fix change the look or the physics?). Leave out what you refuted,
or list it at the end in one line each. For each finding:

```
## <lens>-<n> [perf|quality|robustness] <title>
- severity: high | medium | low; effort: S | M | L
- files: <file:line, function>
- evidence: <count, picture path, command and output, failing case>
- fix: <the smallest change that gets the gain; name the knob the governor turns if it costs anything>
- gain: <ms on the phone with how you estimated it, or what looks better>
- phone cost / risk: <what it could break, which other areas it touches>
```

Write the findings to a file in your scratch directory, then send the whole report to the coordinator (session id in
your prompt) with `send_message`, starting with one line `AUDIT <lens> of <dev branch> at <sha>` and a short
paragraph on the overall picture. If it is longer than the tool allows, send it in parts numbered 1/n, 2/n. Then you
are done.
