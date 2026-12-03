export const meta = {
  name: 'phone-report-222',
  description: 'Read the owner\'s phone quick check of build 222 against the code: what makes the picture pass, the simulation and the window move cost what they do, and how to measure and govern it; each finding checked by a sceptic',
  phases: [
    { title: 'Analyse', detail: '4 lenses from the phone report: picture pass, page work and hitches, simulation, measuring and the governor' },
    { title: 'Verify', detail: 'a sceptic per lens' },
  ],
}

const SCR = '/tmp/claude-0/-home-user-biomesss/22cbe42f-854d-5311-bf03-016206abf1db/scratchpad/audit'

const CTX = `
PROJECT: biomesss at /home/user/biomesss, a WebGPU physics sandbox (powers acting on living worlds). Read HANDOVER.md first,
then NOTES.md "What the phone measured" (the last subsection, "Quick check, build 222", is the owner's newest phone report;
the raw report is ${SCR}/phone-222.txt) and the parts of NOTES.md your lens needs (the big section "The view from afar,
dense clouds, villages, people and animals" describes the ten areas merged between build 134 and 222).
Target: Samsung S23 Ultra (Adreno 740), Chrome for Android, page 2746x1093 at dpr 3.75, 30 fps. The quality governor
(src/gpu/governor* or wherever it lives) steers on "work at full clock" (GPU stopwatch ms x clock) against a ceiling of
11 ms, learned lower when the phone heats (8.1 at the end of this run).
Commits: build N = the Nth commit (git rev-list --reverse HEAD | sed -n Np). Build 44 = 22244cd (last phone report before
this one: picture pass 6.9 ms at full clock at 0.79 MP, total work 10.8), build 134 = 9e521b3 (before the ten sessions),
build 222 = 761d1ae (what the phone ran). HEAD is a notes commit on top of 222.

RULES: READ-ONLY on the repository: no edits, no git commands that change anything, no builds, no publishing. Do NOT run
browsers (other agents are using the two this machine can afford). Node scripts that only read files are fine. Scratch files
only under your own directory given below.

THE PHONE SAID (build 222, prairie quick check): work at full clock 17.4 ms per frame (ceiling 11, then 8.1); resolution at its
floor 0.75 MP 92 % of the time, particles at a quarter 93 %, simulation in turns of 4 91 %; 30 fps held only because the phone
clocked up (66-85 %). Per part at full clock: picture pass 11.18 ms (build 44: 6.9 at the same size), clouds pass 1.30, cloud
history 0.28, to screen 0.67, simulation ~4.2 (sand and snow 1.40, water depth 0.75, ground state 0.65, wind 0.25, light 0.16,
flowers 0.16, water flux 0.16). 43 hitches over 50 ms: page work 104/80/57 ms when the streaming window moved during the flight
across the map; many 50-83 ms frames while flying at 300 m across the map (GPU at work 33-39 ms, picture 25-30 ms as it ran);
41 ms of GPU work in the first two seconds at the start view. Page work mean 4.01 ms (build 25: 1.27). Draw calls 395,
triangles 684k, ground pieces 438 at the end. The per-part "ms saved" table is unusable (negative values: grass -44, plants -28).
`

const FINDINGS = {
  type: 'object',
  properties: {
    findings: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'short unique id, lens prefix + number, e.g. phone-pic-3' },
          title: { type: 'string' },
          kind: { type: 'string', enum: ['perf', 'quality', 'bug'] },
          severity: { type: 'string', enum: ['high', 'medium', 'low'] },
          files: { type: 'array', items: { type: 'string' } },
          evidence: { type: 'string', description: 'file:line, counts, git history, numbers from the report' },
          fix: { type: 'string', description: 'concrete change, specific enough to implement' },
          gain: { type: 'string', description: 'estimated ms of work at full clock saved per frame on the phone, or the hitch removed' },
          risk: { type: 'string' },
          effort: { type: 'string', enum: ['S', 'M', 'L'] },
        },
        required: ['id', 'title', 'kind', 'severity', 'files', 'evidence', 'fix', 'gain', 'risk', 'effort'],
      },
    },
    summary: { type: 'string', description: 'three to five sentences: where the cost goes in this area, with numbers' },
  },
  required: ['findings', 'summary'],
}

const VERDICTS = {
  type: 'object',
  properties: {
    verdicts: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          refuted: { type: 'boolean' },
          reason: { type: 'string' },
          severity: { type: 'string', enum: ['high', 'medium', 'low'] },
          better_fix: { type: 'string' },
        },
        required: ['id', 'refuted', 'reason', 'severity', 'better_fix'],
      },
    },
  },
  required: ['verdicts'],
}

const LENSES = [
  { key: 'phone-pic', prompt: `LENS: the picture pass grew from 6.9 to 11.2 ms of work at full clock at ~0.8 MP between build 44 and build 222, and
reaches 25-30 ms as it ran while flying at 300 m across the map. Attribute it. (1) List every draw in the picture pass in
build 222 in order (src/gpu/engine.js render loop; terrain/painted ground with its LOD pieces to 65 km, water, grass, flowers,
giant flowers, plants and far groves, crowns, people/animals/small/far animals, houses/far houses/fields/fences/smoke,
particles, sky, air/haze) with, for each, the per-pixel and per-vertex work (texture reads, noise calls, loops) and rough
coverage at the quick check's start view and at 300 m looking across. (2) Use git (git diff 22244cd 761d1ae -- <file>,
git log --oneline 22244cd..761d1ae -- <file>) to say what each added since build 44 and roughly what it costs. (3) Give a
ranked list of cuts that would bring the picture pass back to about 6-7 ms at 0.8 MP (so the governor can raise sharpness)
while keeping the look as far as possible: early exits, work skipped where faded out, cheaper far paths, LOD reach, shared
reads, vertex work moved to textures, halving work per pixel at distance, fewer pieces. Name which governor knob should own
each remaining cost.` },
  { key: 'phone-cpu', prompt: `LENS: page (CPU) work and hitches. (1) The window move while flying costs 57-104 ms of page work on the phone in one frame.
Find everything that runs when the streaming window shifts (stream.js / region.js / world code, terrain uploads, far groves
rebuild in plants.js, far villages and fields in folk/villages, far animals, far light rebuild in farlight.js, coarse world
re-reads, writeBuffer/writeTexture sizes, JS allocations) and estimate each one's cost (this container's CPU is about 3-4x
faster than the phone's for JS). Propose how to spread it over frames (time-sliced jobs, precomputing ahead of the move,
a worker, smaller uploads, reusing buffers) so no frame does more than ~4 ms of page work. (2) Mean page work grew from
1.27 ms (build 25) to 4.01 ms: find the per-frame CPU costs (folk poser in src/gpu/folkpose.js, folk think/fill, villages,
far animals, uniform packing, governor, particles bookkeeping, per-frame allocations and garbage) and the cuts. (3) The first
two seconds at the start view cost 41 ms of GPU work and hitches: pipelines created lazily on first use (45-120 ms each on the
phone per NOTES), textures uploaded late, first-frame builds; propose warming them up behind the loading screen.` },
  { key: 'phone-sim', prompt: `LENS: the simulation's GPU cost on the phone, ~4.2 ms of work at full clock per frame on average even with most stages
in turns of 4: sand and snow 1.40 (on a prairie with little sand or snow), water depth 0.75, ground state 0.65, wind 0.25,
light 0.16, flowers 0.16, water flux 0.16 (src/gpu/wgsl/sim.js and the stage list/schedule in the engine; NOTES.md "The
simulation", "The powers in the simulation", "The world's own physics, refined", "The big world"). Find what each stage does per
cell that could be skipped: cells where nothing can change (no sand/snow/water/fire/power nearby), tiles at rest (an activity
mask or dirty-tile list), loops over powers when none are active, reads of fields the stage only needs when something is
there, stages that could run at a coarser grid or less often without visible change. Keep the physics behaviour identical
where it matters: say which tests prove it (tools/tests/*: world-keep.js, powers.test.mjs, folk-act.js, the physics tests
named in NOTES.md, and running them at every schedule level with ?sched=N).` },
  { key: 'phone-gov', prompt: `LENS: measuring and governing. (1) The Quick check's "what each part of the picture costs" table times start-of-frame to
GPU-finished with each part switched off; the phone changes its clock, so the numbers are nonsense (negative). Read the bench
code (src/bench* or wherever the quick check and its report live) and design a method that is trustworthy on a phone that
changes its clock: the GPU stopwatch (timestamp queries per pass) scaled to full clock with the learned reference stage,
on/off interleaved over many frames, medians, and the picture pass split into sub-passes or timestamped groups if the
device allows; and add the missing parts: clouds march and resolve, high layers, far land (beyond the window), far light,
far groves, people/animals/far animals, villages/far houses/fields/smoke, water, air/haze/post. Add a short leg flying at
~1000 m looking far, and say how long the check may grow (it is ~3.5 min now). (2) The governor: read it fully and check
what it does with the new costs: which knobs exist (resolution, particles, simulation schedule, plants, clouds, ...), their
order, whether far land reach/LOD, far groves, far light, folk/far animals, high cloud layers have knobs; why sharpness ends
at its floor while "plants" trials "saved nothing" (is the plants knob reaching the costs that matter now?); propose new knobs
and an order that gives up the least visible things before sharpness. (3) Check tools/tests/governor.test.mjs covers it.` },
]

phase('Analyse')
const results = await pipeline(
  LENSES,
  (L) => agent(`${CTX}\nYOUR SCRATCH DIRECTORY: ${SCR}/${L.key} (create it).\n\n${L.prompt}\n\nReturn the findings that matter most (5-12), each concrete, implementable and backed by evidence, with honest estimates.`,
    { label: `analyse:${L.key}`, phase: 'Analyse', schema: FINDINGS }),
  (r, L) => {
    if (!r || !r.findings || !r.findings.length) return { lens: L.key, summary: r ? r.summary : 'no result', findings: [], verdicts: [] }
    return agent(`${CTX}\nYOUR SCRATCH DIRECTORY: ${SCR}/verify-${L.key} (create it).\n\nYou are a SCEPTIC. Another agent analysed "${L.key}" and reported the findings below. For EACH, check it yourself in the code: is the problem real and correctly located; is the estimate plausible (not inflated); would the fix keep the look and the physics and not break other places, the grey test place (?place=test), window shifts or the governor; is there a simpler or safer fix? Default to refuted=true when you cannot confirm it.\n\nFINDINGS:\n${JSON.stringify(r.findings, null, 1)}`,
      { label: `verify:${L.key}`, phase: 'Verify', schema: VERDICTS })
      .then(v => ({ lens: L.key, summary: r.summary, findings: r.findings, verdicts: v ? v.verdicts : [] }))
  },
)
return { lenses: results.filter(Boolean) }
