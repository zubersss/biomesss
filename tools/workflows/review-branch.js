export const meta = {
  name: 'review-branch',
  description: 'Adversarial review of one work-package branch before merge: code and phone limits, behaviour and rehearsals, look A/B; a sceptic confirms each finding',
  phases: [
    { title: 'Review', detail: 'code + limits, behaviour + rehearsals, look A/B with pictures' },
    { title: 'Verify', detail: 'a sceptic tries to refute each finding' },
  ],
}

// args: { name, branch, worktree, base_sha, base_port, branch_port, scratch, spec, notes, round, extra_lenses, only }
const A = args || {}
const SCR = `${A.scratch}/review-${A.name}`

const CTX = `
PROJECT: biomesss, a WebGPU physics sandbox for one phone (Samsung S23 Ultra, Adreno 740, Chrome for Android, landscape, 30 fps,
tile-based GPU; rules in BRIEF.md "Rules of this kind of phone"). The coordinator is about to merge the branch ${A.branch} (work
package "${A.name}", round ${A.round || 1}). It is checked out, with the development branch already merged in, in the worktree
${A.worktree} (built into ${A.worktree}/dist and served on localhost:${A.branch_port}). The development branch before it is
${A.base_sha} (in /home/user/biomesss, built into dist/ and served on localhost:${A.base_port}).
See the change: cd ${A.worktree} && git diff ${A.base_sha} HEAD (and --stat). The session's notes: ${A.worktree}/${A.notes}.

THE PACKAGE'S SPEC (what it was asked to do and which files it owns):
${JSON.stringify(A.spec, null, 1)}

RULES: READ-ONLY: change nothing in either checkout, no git commands that change anything, no builds, no publishing. Scratch files
only under your own directory (below). Tools: node tools/phys.cjs <test> --port <port> --url "..." --out <file>.png --w 1204 --h 540
(software GPU, about one simulation step a second: keep tests short, timeout 900 s, never more than ONE browser at a time from you);
PORT=<port> node tools/bench-dry.cjs check ["&benchplace=snow"|"&benchplace=desert"] (a few minutes each; must end "errors: none");
unit tests: node tools/tests/flight.test.mjs, powers.test.mjs, governor.test.mjs (run them from the worktree).
`

const FINDINGS = {
  type: 'object',
  properties: {
    findings: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          title: { type: 'string' },
          severity: { type: 'string', enum: ['blocker', 'major', 'minor'] },
          where: { type: 'string', description: 'file:line or picture path' },
          failing_case: { type: 'string', description: 'concrete input/state -> wrong result (or the picture showing it)' },
          fix: { type: 'string' },
        },
        required: ['id', 'title', 'severity', 'where', 'failing_case', 'fix'],
      },
    },
    checks_run: { type: 'array', items: { type: 'string' }, description: 'each command run and its outcome' },
    summary: { type: 'string' },
  },
  required: ['findings', 'checks_run', 'summary'],
}

const LENSES = [
  { key: 'code', browser: false, prompt: `LENS: try to BREAK the change by reading it. Logic errors (a value read before it is set on some path, a weight applied
twice or not at all, an off-by-one, a stale buffer, a race between frames, a resource not freed on place change, a window shift or
reset not handled); WGSL validity and the phone's limits (16 sampled textures and 16 samplers per stage, 8 storage buffers per stage,
16 inter-stage variables, vertex attributes 16, maxBindGroups 4; uniform layout offsets matching between JS and WGSL); pipelines or
textures created during play instead of while loading; garbage per frame in hot loops; uploads of unchanged data every frame; work
the governor cannot turn down; changes outside the files the spec says it owns; anything that changes the physics when the spec says
it must not. Do not run browsers.` },
  { key: 'behaviour', browser: true, prompt: `LENS: try to BREAK the change by running it. Run the three unit tests from the worktree and the three rehearsals against
port ${A.branch_port}. Then probe what the change could break with short phys.cjs runs on port ${A.branch_port} (one browser at a time):
the grey test place (?place=test&nogov), a place change, a window shift (fly or jump far: h.look to a spot >1.5 km away), the menu's
reset, and the package's own claims (re-count what it says it saved: triangles, draw calls, pieces, tile census, page-work ms in its
harness, bit-exact fields). Read the test files' headers (tools/tests/*.js) to find tests and helpers that fit. Report each command and
its outcome in checks_run.` },
  { key: 'look', browser: true, prompt: `LENS: does it still look the same (or better, if it is a quality package)? Take before/after pictures of the SAME views on
port ${A.base_port} (before) and port ${A.branch_port} (after), at 1204 x 540, one browser at a time, at most 6 views in total, chosen
where the change acts (read the diff and the spec): e.g. views-high.js, views-far.js, far-land.js, views-sky.js, views-clouds.js,
views-forest.js, views-water.js, villages-view.js, folk-scene.js, world-keep.js; places prairie, desert, snow. Read the pictures and
compare them: seams, bands, stripes, missing things, wrong colours, shimmer-prone patterns, things floating or sunk, pop-in. Report
every visible difference with both picture paths; say plainly if they look the same.` },
]

// args.extra_lenses: [{ key, browser, prompt }] more lenses for this package (e.g. its own leftover checks)
for (const L of (A.extra_lenses || [])) LENSES.push(L)
// args.only: run only these lenses (keys)
if (A.only) { const keep = LENSES.filter(L => A.only.includes(L.key)); LENSES.length = 0; LENSES.push(...keep) }

phase('Review')
const reviews = await parallel(LENSES.map(L => () => agent(`${CTX}\nYOUR SCRATCH DIRECTORY: ${SCR}/${L.key} (create it).\n\n${L.prompt}\n\nReturn findings (only real defects, each with a concrete failing case), the checks you ran, and a short summary.`,
  { label: `review:${A.name}:${L.key}`, phase: 'Review', schema: FINDINGS })))

const all = []
// ids are made unique per lens (two lenses both said F1 once, and the sceptic's verdicts were matched to the wrong finding)
reviews.forEach((r, i) => { if (r) for (const f of r.findings) all.push({ ...f, id: `${LENSES[i].key}-${f.id}`, lens: LENSES[i].key }) })
log(`${A.name}: ${all.length} findings from review`)

const VERD = {
  type: 'object',
  properties: {
    verdicts: { type: 'array', items: { type: 'object', properties: {
      id: { type: 'string' }, refuted: { type: 'boolean' }, reason: { type: 'string' },
      severity: { type: 'string', enum: ['blocker', 'major', 'minor'] }, fix: { type: 'string' } },
      required: ['id', 'refuted', 'reason', 'severity', 'fix'] } },
  },
  required: ['verdicts'],
}
let verdicts = []
if (all.length) {
  phase('Verify')
  const v = await agent(`${CTX}\nYOUR SCRATCH DIRECTORY: ${SCR}/verify (create it). Do not run browsers; you may read the pictures cited.\n\nYou are a SCEPTIC. Reviewers reported the findings below on this branch. For EACH, check it yourself in the code (and the cited pictures or command output): is it real, is it caused by this branch (not already present at ${A.base_sha}), is the failing case right, is the severity fair, is the fix right and minimal? Default to refuted=true when you cannot confirm it.\n\nFINDINGS:\n${JSON.stringify(all, null, 1)}`,
    { label: `verify:${A.name}`, phase: 'Verify', schema: VERD })
  verdicts = v ? v.verdicts : []
}
const byId = new Map(verdicts.map(v => [v.id, v]))
const confirmed = all.filter(f => { const v = byId.get(f.id); return !v || !v.refuted })
  .map(f => { const v = byId.get(f.id); return { ...f, severity: v ? v.severity : f.severity, fix: v && v.fix ? v.fix : f.fix, sceptic: v ? v.reason : 'not verified' } })
const refuted = all.filter(f => { const v = byId.get(f.id); return v && v.refuted }).map(f => ({ id: f.id, title: f.title, reason: byId.get(f.id).reason }))
return {
  name: A.name, branch: A.branch,
  verdict: confirmed.some(f => f.severity !== 'minor') ? 'fix-first' : 'merge',
  confirmed, refuted,
  checks: reviews.map((r, i) => ({ lens: LENSES[i].key, summary: r ? r.summary : 'no result', checks_run: r ? r.checks_run : [] })),
}
