export const meta = {
  name: 'round-plan',
  description: 'Start-of-round plan: a sceptic checks each audit lens, then planner -> critic -> final plan of parallel work packages with disjoint files',
  phases: [
    { title: 'Verify', detail: 'one sceptic per audit lens re-checks its findings in the code' },
    { title: 'Plan', detail: 'planner -> critic -> final plan' },
  ],
}

// args: { round, sha, audit, prior, leads, scratch, packages, lenses: ['gpu','sim','look','integration'] }
//   audit: path of the file holding every auditor's report, one '# AUDIT <lens>' section each
const A = args || {}
const SCR = `${A.scratch}/plan-r${A.round}`
const N = A.packages || '8 to 10'

const CTX = `
PROJECT: biomesss, a WebGPU physics sandbox (powers acting on living worlds) for one phone: Samsung S23 Ultra
(Adreno 740), Chrome for Android, landscape, 30 fps, tile-based GPU (rules in BRIEF.md "Rules of this kind of phone"). The owner is not
a programmer. PERFORMANCE COMES FIRST: every ms saved goes back into sharpness (the phone sat at its 0.75 MP sharpness floor 92 % of the
time with 17.4 ms of work at full clock against a ceiling of 8-11 ms, build 222; round 1 aimed to bring the ground to about 13.5-15.5).
THE CODE TO READ is the checkout ${A.code || '/home/user/biomesss'} (${A.codeNote || 'the development branch'}); all paths
and line numbers below refer to it. Read HANDOVER.md there first, then the parts of NOTES.md you need, BRIEF.md, and the previous plan
${A.prior} (what was done, what was deferred and why). The notes of the packages merged last round are in notes/. Development branch
ccr-b27f577a-uc4k9k at ${A.sha} (round ${A.round} starts from it).

THE AUDIT OF THIS BUILD: ${A.audit} holds the reports of the auditors (lenses ${(A.lenses || []).join(', ')}), each finding checked by
its auditor. Leads gathered from the last round's reviews: ${A.leads}.

RULES FOR YOU: READ-ONLY on the repository (no edits, no git commands that change anything, no builds). Do NOT run browsers. Read code as
much as you need. Scratch files only under ${SCR}/<your role>.
`

const VERD = {
  type: 'object',
  properties: {
    verdicts: { type: 'array', items: { type: 'object', properties: {
      id: { type: 'string' }, refuted: { type: 'boolean' }, reason: { type: 'string' },
      severity: { type: 'string', enum: ['high', 'medium', 'low'] }, better_fix: { type: 'string' },
      phone_gain: { type: 'string', description: 'your estimate of the gain on the phone, or what looks better' } },
      required: ['id', 'refuted', 'reason', 'severity', 'better_fix', 'phone_gain'] } },
    summary: { type: 'string' },
  },
  required: ['verdicts', 'summary'],
}

phase('Verify')
const checks = await parallel((A.lenses || []).map(L => () => agent(`${CTX}
You are a SCEPTIC for the auditor of lens "${L}". Read its section ("# AUDIT ${L}") in ${A.audit}. For EACH finding, check it yourself in
the code (and in the evidence it cites, where you can read it): is it real on ${A.sha}, is the cause right, is the phone estimate fair
(say how you would estimate it), would the fix keep the look and the physics, is there a smaller or safer fix, is it already handled
somewhere? Default to refuted=true when you cannot confirm it from the code. Give every finding a verdict, by its id.`,
  { label: `verify:${L}`, phase: 'Verify', schema: VERD })))
const verified = (A.lenses || []).map((L, i) => ({ lens: L, ...(checks[i] || { verdicts: [], summary: 'sceptic failed: use the auditor\'s findings as they are, marked unverified' }) }))
log(`verified: ${verified.map(v => `${v.lens} ${v.verdicts.filter(x => !x.refuted).length}/${v.verdicts.length}`).join(', ')}`)

const PLAN = {
  type: 'object',
  properties: {
    packages: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string', description: 'short kebab-case name, used as a branch suffix' },
          kind: { type: 'string', enum: ['perf', 'quality', 'robustness', 'mixed'] },
          goal: { type: 'string' },
          finding_ids: { type: 'array', items: { type: 'string' } },
          tasks: { type: 'array', items: { type: 'string' }, description: 'ordered, concrete steps, each naming files/functions' },
          files_owned: { type: 'array', items: { type: 'string' }, description: 'files, and named functions/sections when a file is shared, this package may change' },
          must_not_touch: { type: 'array', items: { type: 'string' } },
          interfaces: { type: 'string', description: 'any hook/uniform/API this package adds or consumes that another package relies on, with exact names' },
          depends_on: { type: 'array', items: { type: 'string' } },
          acceptance: { type: 'array', items: { type: 'string' }, description: 'commands runnable in a cloud container (build, unit tests, bench-dry check x3, picture A/B, node harness, counts) and what must be seen' },
          expected_gain: { type: 'string', description: 'ms of work at full clock per frame on the phone, or hitch ms removed, or what looks better' },
          risks: { type: 'string' },
          size: { type: 'string', enum: ['S', 'M', 'L'] },
        },
        required: ['name', 'kind', 'goal', 'finding_ids', 'tasks', 'files_owned', 'must_not_touch', 'interfaces', 'depends_on', 'acceptance', 'expected_gain', 'risks', 'size'],
      },
    },
    merge_order: { type: 'array', items: { type: 'string' } },
    deferred: { type: 'array', items: { type: 'object', properties: { id: { type: 'string' }, why: { type: 'string' } }, required: ['id', 'why'] } },
    rationale: { type: 'string' },
  },
  required: ['packages', 'merge_order', 'deferred', 'rationale'],
}

const planPrompt = (extra) => `${CTX}
THE SCEPTICS' VERDICTS ON THE AUDIT (use the sceptic's severity and better fix; do not plan refuted findings):
${JSON.stringify(verified, null, 1)}

You are planning ROUND ${A.round}. ${N} work packages will each be implemented by a separate Claude cloud session started now, in
parallel (its own container: 4 CPUs, a software GPU that renders correctly but measures no phone timings, about one simulation step per
second in pictures; ~1.5-2.5 hours of work each), branching from ccr-b27f577a-uc4k9k. A reviewer session then tries to break each
branch, the implementing session fixes what is confirmed, and the coordinator merges them one at a time in your merge order.

What the plan must achieve, in order: (1) cut the biggest remaining costs on the phone while keeping the look (the picture pass on the
ground and in flight, the simulation, hitches, page work), each proven with counts and before/after pictures at 1204x540; (2) fix the
most visible quality defects at no phone cost (or behind a knob); (3) fix real robustness defects (memory after a place change, broken
edge cases) and the clean-ups worth doing. Prefer a few packages with large, well-evidenced gains over many small ones; it is fine to
fold small related fixes into a package that owns the same files.

Constraints: disjoint file ownership. When two packages must share a file (likely src/main.js, src/gpu/engine.js, src/gpu/sim.js,
src/gpu/wgsl/painted.js, src/gpu/wgsl/clouds.js, src/game/folk.js), name exactly which functions/sections each owns (with line ranges
at ${A.sha}) and give the exact interface between them. Read the files to be sure the split is real. No package may raise phone cost
without a governor knob; a simulation may get coarser, it may not freeze; the physics must not change unless the package says so; the
cloud height must not change (a taste question waits on the owner). Each package carries acceptance checks runnable in such a
container: node tools/build.mjs; the unit tests (node tools/tests/flight.test.mjs, powers.test.mjs, governor.test.mjs, lod.test.mjs,
makerect.test.mjs, node --expose-gc tools/tests/bench-costs.test.mjs); node tools/bench-dry.cjs check (and "&benchplace=snow",
"&benchplace=desert") ends "errors: none"; picture A/B with node tools/phys.cjs (tools/tests/still-ab.js draws identical stills for two
builds); counts; for simulation skips a bit-exact A/B of fields (tools/tests/rest-ab.js). Each package writes notes/<name>.md and must
not publish. Put low-value or risky findings in deferred with a reason.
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
THE SCEPTICS' VERDICTS ON THE AUDIT:
${JSON.stringify(verified, null, 1)}

You are a CRITIC of the round ${A.round} work plan below. Read the files it names. Check: is file ownership really disjoint (do two
packages need the same function? give file:line), are the interfaces exact enough for parallel work, are packages too big or too vague
for one session, can each acceptance check really run in a cloud container and would it catch a regression (look, physics, the other
places: prairie, desert, snow and the grey test place ?place=test; window shifts; place changes; reset; the governor), is the merge
order risky, were verified high/medium findings left out without reason, would anything raise phone cost without a knob, and does the
plan go after the biggest remaining costs? Be specific.

PLAN:
${JSON.stringify(draft, null, 1)}`, { label: 'plan:critic', phase: 'Plan', schema: CRIT })

const finalPlan = await agent(planPrompt(`
YOUR EARLIER DRAFT:
${JSON.stringify(draft, null, 1)}

A CRITIC'S REVIEW (address every point, or say in rationale why not):
${JSON.stringify(critique, null, 1)}

Produce the FINAL plan.`), { label: 'plan:final', phase: 'Plan', schema: PLAN })

return { plan: finalPlan || draft, draft, critique, verified }
