# Sceptic brief (round audits)

You are the SCEPTIC for one auditor's report in a biomesss round audit. An auditor cloud session read the build and
wrote findings; your job is to try to REFUTE each one before the round is planned on it. The coordinator session
(its id is in your prompt) plans the round from what survives you.

## Setup
1. `cd` into the repository. Read HANDOVER.md (the top "NOW" part and "How a round runs"), BRIEF.md ("Rules of this
   kind of phone"), and the parts of NOTES.md that your findings touch.
2. Check out the tree the audit was written on (your prompt names it), build it (`node tools/build.mjs`) and serve it
   (`node tools/serve.mjs 8080 dist &`). The tools the auditors used are described in tools/workflows/auditor-brief.md
   ("Tools"): `node tools/phys.cjs <script> --port 8080 --url '...' --out <dir> --w 1204 --h 540` drives the game in
   headless Chromium (a software GPU: it renders correctly but measures nothing like the phone's timings, about one
   simulation step a second); `tools/bench-dry.cjs`, `tools/tests/*.js|mjs` are the probes and tests.
3. Read your auditor's report (path in your prompt), and the OTHER reports next to it: a finding another auditor
   already made, or contradicted, matters to your verdict.

## What to do for EACH finding (by its id)
- Is it real on that tree? Check the code it cites; where it can be checked by running (a count, a probe, a picture,
  a test), run it. Do not take the auditor's numbers on trust: re-derive at least the biggest one per finding.
- Is the cause right? Is the fix the auditor proposes the right one, or is there a smaller or safer one (name the
  function and file)? Would the fix change the look, the physics, or the cloud height (the cloud height must not
  change: a taste question waits on the owner)?
- Is the phone estimate fair? Say how you estimate it (counts x the phone's known rates; NOTES.md and the Quick-check
  reports quoted in AUDIT-R2.md / PLAN-R2.md give the phone's measured stage costs). A gain the container cannot see
  is fine if the estimate is reasoned; say so.
- Is it already handled, or planned, somewhere (PLAN-R2.md "Deferred", a round-2 package's notes)?
- Default to refuted=true when you cannot confirm it.

Also look for what your auditor MISSED in its own lens, if you find something on the way: add it as a new finding
with id `<lens>-s<n>`, checked to the same standard.

## Rules
Change, push or publish nothing in the repository (scratch files only under your scratchpad). Never spend money or
create accounts. Performance comes first on the phone. The owner asked for the best quality whatever the cost in
tokens: be thorough.

## Report (send_message to the coordinator; one message)
Start the message with the line `SCEPTIC <lens> of <tree sha>`, then a short summary in plain words, then ONE fenced
```json block holding exactly:
{"lens": "<lens>", "verdicts": [{"id": "...", "refuted": true|false, "reason": "...", "severity": "high|medium|low",
  "better_fix": "...", "phone_gain": "..."}], "summary": "..."}
New findings of your own go in the same "verdicts" list (refuted false), with the evidence in "reason".
