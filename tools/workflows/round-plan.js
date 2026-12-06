export const meta = {
  name: 'round-plan',
  description: 'Start-of-round plan: a sceptic checks each audit lens, then planner -> critic -> final plan of parallel work packages with disjoint files',
  phases: [
    { title: 'Verify', detail: 'one sceptic per audit lens re-checks its findings in the code (skipped for lenses whose verdicts come in args.verified)' },
    { title: 'Resolve', detail: 'one judge merges duplicate findings across lenses and settles contradictions' },
    { title: 'Plan', detail: 'a panel of planners (perf-first, look-first, robustness-first) -> synthesis -> two critics -> final plan' },
  ],
}

// args: { round, sha, audit, prior, leads, scratch, packages, lenses: ['gpu','sim','look','integration'],
//         verified?: [{lens, verdicts, summary}] (verdicts already made by sceptic cloud sessions; their lenses skip Verify),
//         panel?: true (three planners with different emphasis, then a synthesis; default one planner), extra?: string }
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
const given = new Map((A.verified || []).map(v => [v.lens, v]))
for (const L of (A.verifiedLenses || [])) given.set(L, { lens: L, file: A.verifiedPath })   // verdicts in a file the agents read
const todo = (A.lenses || []).filter(L => !given.has(L))
if (given.size) log(`verdicts from sceptic sessions: ${[...given.keys()].join(', ')}; read-only sceptics for: ${todo.join(', ') || 'none'}`)
const checks = await parallel(todo.map(L => () => agent(`${CTX}
You are a SCEPTIC for the auditor of lens "${L}". Read its section ("# AUDIT ${L}") in ${A.audit}. For EACH finding, check it yourself in
the code (and in the evidence it cites, where you can read it): is it real on ${A.sha}, is the cause right, is the phone estimate fair
(say how you would estimate it), would the fix keep the look and the physics, is there a smaller or safer fix, is it already handled
somewhere? Default to refuted=true when you cannot confirm it from the code. Give every finding a verdict, by its id.`,
  { label: `verify:${L}`, phase: 'Verify', schema: VERD })))
const verifiedRaw = (A.lenses || []).map(L => given.has(L) ? given.get(L)
  : { lens: L, ...(checks[todo.indexOf(L)] || { verdicts: [], summary: 'sceptic failed: use the auditor\'s findings as they are, marked unverified' }) })
const inFile = verifiedRaw.filter(v => v.file).map(v => v.lens)
const verified = verifiedRaw.filter(v => !v.file)
log(`verified: ${verified.map(v => `${v.lens} ${v.verdicts.filter(x => !x.refuted).length}/${v.verdicts.length}`).join(', ')}${inFile.length ? `; in ${A.verifiedPath}: ${inFile.join(', ')}` : ''}`)
const VERIFIED_TEXT = (inFile.length ? `For lenses ${inFile.join(', ')}: the verdicts of sceptic CLOUD SESSIONS (each re-ran the numbers and pictures) are in the JSON file ${A.verifiedPath} (an array of {lens, verdicts, summary}); READ THAT FILE IN FULL before anything else.\n` : '')
  + (verified.length ? `For the other lenses, the read-only sceptics' verdicts:\n${JSON.stringify(verified, null, 1)}` : '')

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


phase('Resolve')
const LEDGER = {
  type: 'object',
  properties: {
    items: { type: 'array', items: { type: 'object', properties: {
      ids: { type: 'array', items: { type: 'string' }, description: 'every finding id (across lenses) this item stands for' },
      title: { type: 'string' }, kind: { type: 'string', enum: ['perf', 'quality', 'robustness', 'owner', 'cleanup'] },
      status: { type: 'string', enum: ['confirmed', 'partly', 'refuted', 'contested'] },
      severity: { type: 'string', enum: ['high', 'medium', 'low'] },
      phone_gain: { type: 'string' }, best_fix: { type: 'string', description: 'files and functions' },
      ruling: { type: 'string', description: 'why, especially where sceptics or auditors disagreed' } },
      required: ['ids', 'title', 'kind', 'status', 'severity', 'phone_gain', 'best_fix', 'ruling'] } },
    summary: { type: 'string' },
  },
  required: ['items', 'summary'],
}
const ledger = await agent(`${CTX}
THE SCEPTICS' VERDICTS ON THE AUDIT, lens by lens:
${VERIFIED_TEXT}

You are the JUDGE between lenses. Several auditors looked at the same build from different sides, so the same defect can appear under
two ids, and two lenses can contradict each other (one says a cost is real, another refuted it). Build one ledger: merge duplicates
(list every id), settle every contradiction by reading the code and the evidence both sides cite (say which side is right and why; if
it cannot be settled from the code, mark it contested and say what measurement would settle it), and keep each sceptic's severity
unless the merged evidence changes it. Keep refuted findings in the ledger, marked refuted, so the planner sees them.`,
  { label: 'resolve:judge', phase: 'Resolve', schema: LEDGER })
log(`ledger: ${ledger ? ledger.items.length + ' items, ' + ledger.items.filter(x => x.status !== 'refuted').length + ' standing' : 'judge failed'}`)

const planPrompt = (extra) => `${CTX}
THE SCEPTICS' VERDICTS ON THE AUDIT (use the sceptic's severity and better fix; do not plan refuted findings):
${VERIFIED_TEXT}

THE JUDGE'S LEDGER (duplicates across lenses merged, contradictions settled; where it differs from a single sceptic, follow it):
${JSON.stringify(ledger, null, 1)}
${A.extra || ''}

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
const EMPH = A.panel ? [
  ['perf', 'Your emphasis: PERFORMANCE FIRST. Plan so the phone gains the most ms of work at full clock (and hitch ms) with the look kept; quality and robustness items ride along where they share files.'],
  ['look', 'Your emphasis: WHAT THE OWNER SEES. Plan so the most visible defects at the phone\'s real levels are fixed at no phone cost (or behind a knob), with the biggest cheap perf items still in.'],
  ['sound', 'Your emphasis: ROBUSTNESS AND THE OWNER\'S EXPERIENCE. Plan so nothing breaks on the real phone (device loss, memory, limits, long sessions, place changes, the menus and messages a non-programmer meets), with the biggest perf items still in.'],
] : [['one', '']]
const drafts = (await parallel(EMPH.map(([k, e]) => () =>
  agent(planPrompt(e), { label: `plan:${k}`, phase: 'Plan', schema: PLAN })))).filter(Boolean)
let draft = drafts[0]
if (drafts.length > 1) {
  draft = await agent(planPrompt(`
THREE INDEPENDENT DRAFT PLANS, each made with a different emphasis (perf-first, look-first, robustness-first):
${drafts.map((d, i) => `--- DRAFT ${i + 1} (${EMPH[i] ? EMPH[i][0] : ''}) ---\n${JSON.stringify(d, null, 1)}`).join('\n')}

You are the SYNTHESIZER. Score each draft for phone gain, visible quality, robustness, and how cleanly it splits into parallel work
with disjoint files. Build ONE plan: take the best draft as its spine and graft the best packages and ideas from the others, without
breaking file ownership. Say in rationale what you took from which draft and what you dropped.`), { label: 'plan:synth', phase: 'Plan', schema: PLAN }) || drafts[0]
}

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
const CRITICS = [
  ['split', `Check above all: is file ownership really disjoint (do two packages need the same function? read the files and give file:line),
are the interfaces exact enough for parallel work, are packages too big or too vague for one session, is the merge order risky, and can
each acceptance check really run in a cloud container and catch a regression (look, physics, the other places: prairie, desert, snow and
the grey test place ?place=test; window shifts; place changes; reset; the governor)?`],
  ['value', `Check above all: does the plan go after the biggest remaining costs on the phone, were standing high/medium ledger items left
out without reason, would anything raise phone cost without a knob or change the physics or the cloud height, are the gain estimates
fair, and is there a package whose value is too small for its risk?`],
]
const critiques = (await parallel(CRITICS.map(([k, focus]) => () => agent(`${CTX}
THE JUDGE'S LEDGER OF THE AUDIT:
${JSON.stringify(ledger, null, 1)}

You are a CRITIC of the round ${A.round} work plan below. Read the files it names. ${focus} Be specific.

PLAN:
${JSON.stringify(draft, null, 1)}`, { label: `plan:critic-${k}`, phase: 'Plan', schema: CRIT })))).filter(Boolean)

const finalPlan = await agent(planPrompt(`
YOUR EARLIER DRAFT:
${JSON.stringify(draft, null, 1)}

THE CRITICS' REVIEWS (address every point, or say in rationale why not):
${JSON.stringify(critiques, null, 1)}

Produce the FINAL plan.`), { label: 'plan:final', phase: 'Plan', schema: PLAN })

return { plan: finalPlan || draft, draft, drafts, critiques, critique: critiques[0], ledger, verified, verifiedFile: inFile.length ? A.verifiedPath : null }
