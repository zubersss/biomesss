export const meta = {
  name: 'perf-plan-227',
  description: 'Plan the performance round from the verified phone-report findings: planner, critic, final plan of parallel work packages with disjoint files',
  phases: [
    { title: 'Plan', detail: 'planner -> critic -> final plan of 5-7 performance packages' },
  ],
}

const SCR = '/tmp/claude-0/s/755881504675/scratchpad/perfplan'

const CTX = `
PROJECT: biomesss at /home/user/biomesss, a WebGPU physics sandbox (powers acting on living worlds). Read HANDOVER.md first, then
NOTES.md "What the phone measured" (its last subsection "Quick check, build 222" is the owner's newest phone report; the raw report is
tools/workflows/phone-222.txt). HEAD ee8f974 = build 227 on branch ccr-b27f577a-uc4k9k (build 222 = 761d1ae, what the phone ran;
227 adds notes and the clouds session's last cost-neutral commit 98f45ab). Target: Samsung S23 Ultra (Adreno 740), Chrome for
Android, page 2746x1093 at dpr 3.75, 30 fps, tile-based GPU (rules in BRIEF.md "Rules of this kind of phone").

THE PHONE SAID (build 222, prairie): work at full clock 17.4 ms per frame against a governor ceiling of 11 (then 8.1); resolution at its
0.75 MP floor 92 % of the time; picture pass 11.18 ms (build 44: 6.9 at the same size), clouds 1.30, cloud history 0.28, to screen 0.67,
simulation ~4.2 (sand and snow 1.40, water depth 0.75, ground state 0.65, wind 0.25); flight at 300 m: 25-30 ms picture as it ran;
43 hitches (window moves while flying: 57-104 ms of page work; far view while flying; the start view 41 ms GPU); page work mean 4.01 ms
(build 25: 1.27). The Quick check's per-part table is broken (negative savings). PERFORMANCE COMES FIRST: every ms saved goes straight
back into sharpness.

A FOUR-LENS ANALYSIS OF THAT REPORT, EACH FINDING CHECKED BY A SCEPTIC, is in ${SCR}/phone-findings.md (read all of it; use the
sceptic's severity and better fix; refuted findings are listed at the end and must not be planned). The raw JSON is
tools/workflows/phone-report-result.json.

RULES FOR YOU: READ-ONLY on the repository (no edits, no git commands that change anything, no builds). Do NOT run browsers. Read code
as much as you need to make file/function ownership exact. Scratch files only under ${SCR}/<your role>.
`

const PLAN = {
  type: 'object',
  properties: {
    packages: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string', description: 'short kebab-case name, used as a branch suffix' },
          goal: { type: 'string' },
          finding_ids: { type: 'array', items: { type: 'string' } },
          tasks: { type: 'array', items: { type: 'string' }, description: 'ordered, concrete steps, each naming files/functions' },
          files_owned: { type: 'array', items: { type: 'string' }, description: 'files, and named functions/sections when a file is shared, this package may change' },
          must_not_touch: { type: 'array', items: { type: 'string' }, description: 'files/functions owned by other packages that this one must leave alone' },
          interfaces: { type: 'string', description: 'any hook/uniform/API this package adds or consumes that another package relies on, with exact names, so parallel work fits together' },
          depends_on: { type: 'array', items: { type: 'string' } },
          acceptance: { type: 'array', items: { type: 'string' }, description: 'commands runnable in a cloud container like this one (build, unit tests, bench-dry check, picture A/B, node mock-GPU timing harness, counts) and what must be seen' },
          expected_gain: { type: 'string', description: 'ms of work at full clock per frame on the phone, or hitch ms removed' },
          risks: { type: 'string' },
          size: { type: 'string', enum: ['S', 'M', 'L'] },
        },
        required: ['name', 'goal', 'finding_ids', 'tasks', 'files_owned', 'must_not_touch', 'interfaces', 'depends_on', 'acceptance', 'expected_gain', 'risks', 'size'],
      },
    },
    merge_order: { type: 'array', items: { type: 'string' } },
    deferred: { type: 'array', items: { type: 'object', properties: { id: { type: 'string' }, why: { type: 'string' } }, required: ['id', 'why'] } },
    rationale: { type: 'string' },
  },
  required: ['packages', 'merge_order', 'deferred', 'rationale'],
}

const planPrompt = (extra) => `${CTX}
You are planning the PERFORMANCE round on build 227. Between 5 and 7 work packages will each be implemented by a separate Claude cloud
session started now, in parallel (its own container like this one: 4 CPUs, a software GPU that renders correctly but measures no
phone timings, about one simulation step per second in pictures; ~1.5-2.5 hours of work each), branching from ccr-b27f577a-uc4k9k.
Then a coordinator reviews each branch adversarially and merges them one at a time in your merge order, resolving conflicts. A separate
quality round (visual defects from afar and near) is being audited now and will follow; do NOT plan visual-quality work here, except
that every performance change must keep the look (prove it with before/after pictures at the phone's shape, 1204x540).

What the plan must achieve, in order: (1) cut the measured costs while keeping the look: the picture pass (11.2 ms at full clock at
0.8 MP: aim for about 6-7; flight at 300 m far less), the simulation (~4.2 ms: tile classes so dry/empty tiles cost almost nothing,
proven bit-exact or equivalent), the window-move page work (57-104 ms: no frame over a few ms), the start view and first-frame hitches,
page work per frame (encoder calls, garbage, per-frame folk work); (2) make every remaining big cost governable (knobs for far land
detail, trees/groves reach, far folk, terrain LOD tied to sharpness and height), with the governor picking the least visible loss per
ms saved, and fix the clock-reference and time-power bugs; (3) fix measuring so the owner's next Quick check attributes everything: a
per-part table timed by the GPU stopwatch in alternating on/off blocks (including clouds, far land, far light, far groves, folk,
villages), a page-work split, per-run simulation ms and the tile census.

Constraints: disjoint file ownership. When two packages must share a file (likely src/main.js, src/gpu/engine.js, src/gpu/sim.js,
src/gpu/wgsl/painted.js, src/core/bench.js), name exactly which functions/sections each owns, and give the exact interface between them
(e.g. the governor package defines a knob API; the plants package exposes setReach(x)). Read the files to be sure the split is real.
No package may raise phone cost without a governor knob. Each package must be sized for one session and carry acceptance checks
runnable in such a container: node tools/build.mjs; node tools/tests/flight.test.mjs, powers.test.mjs, governor.test.mjs; node
tools/bench-dry.cjs check (and "&benchplace=snow", "&benchplace=desert") ends "errors: none"; picture A/B with node tools/phys.cjs
(server on 8080 serving dist/); counts (triangles, draw calls, ground pieces, encoder calls, bytes of garbage per frame, texture reads
per pixel); for CPU work a node harness with a mock GPU timing the window move; for simulation tile skipping a bit-exact A/B of fields.
Group related findings; put low-value or risky ones in deferred with a reason. Each package also writes notes/<name>.md (what changed,
before/after counts and pictures, risks) and must not publish.
${extra || ''}`

phase('Plan')
const draft = await agent(planPrompt(''), { label: 'plan:draft', phase: 'Plan', schema: PLAN })

const CRIT = {
  type: 'object',
  properties: {
    issues: { type: 'array', items: { type: 'string' } },
    missing_findings: { type: 'array', items: { type: 'string' }, description: 'ids of verified high/medium findings left out without good reason' },
    overlaps: { type: 'array', items: { type: 'string' }, description: 'functions/sections two packages would both need to change, with file:line' },
    verdict: { type: 'string' },
  },
  required: ['issues', 'missing_findings', 'overlaps', 'verdict'],
}
const critique = await agent(`${CTX}
You are a CRITIC of the performance work plan below. Read the files it names. Check: is file ownership really disjoint (do two packages
need the same function? give file:line), are the interfaces between packages exact enough for parallel work, are packages too big or too
vague for one session, can each acceptance check really run in a cloud container and would it catch a regression (look, physics,
other places: prairie, desert, snow and the grey test place ?place=test; window shifts; place changes; the governor), is the ordering
risky, were verified high/medium findings left out without reason, would anything raise phone cost without a knob, and does the plan
free enough (the phone sits at its sharpness floor with 17.4 ms of work at full clock against 8-11) - is each measured big cost
(picture pass on the ground and in flight, simulation, window-move hitches, start view, page work) owned by a package? Be specific.

PLAN:
${JSON.stringify(draft, null, 1)}`, { label: 'plan:critic', phase: 'Plan', schema: CRIT })

const finalPlan = await agent(planPrompt(`
YOUR EARLIER DRAFT:
${JSON.stringify(draft, null, 1)}

A CRITIC'S REVIEW (address every point, or say in rationale why not):
${JSON.stringify(critique, null, 1)}

Produce the FINAL plan.`), { label: 'plan:final', phase: 'Plan', schema: PLAN })

return { plan: finalPlan || draft, draft, critique }
