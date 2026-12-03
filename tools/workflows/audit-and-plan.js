export const meta = {
  name: 'audit-and-plan-build-222',
  description: 'Audit build 222 for phone cost and visual quality across 8 lenses, adversarially verify each finding, then plan up to 10 parallel work packages',
  phases: [
    { title: 'Audit', detail: '8 lenses: ground cost, vegetation cost, sky cost, folk CPU/GPU, governor/limits/integration, merge correctness, quality afar (pictures), quality near (pictures)' },
    { title: 'Verify', detail: 'one sceptic per lens tries to refute each finding' },
    { title: 'Plan', detail: 'planner -> critic -> final plan of up to 10 disjoint work packages' },
  ],
}

const SCR = '/tmp/claude-0/-home-user-biomesss/22cbe42f-854d-5311-bf03-016206abf1db/scratchpad/audit'

const CTX = `
PROJECT: biomesss at /home/user/biomesss, a WebGPU physics sandbox (powers acting on living worlds). Read HANDOVER.md first,
then the parts of NOTES.md you need (the last big section, "The view from afar, dense clouds, villages, people and animals",
describes the ten areas just merged, each with its own cost notes and known problems). Live build 222 = HEAD 761d1ae on
branch ccr-d59877e4-vnyh0i. Target device: Samsung S23 Ultra (Adreno 740), Chrome for Android, landscape, touch, 30 fps
target, picture about 2 MP; the owner flies up to ~1400 m and looks far. Nothing since build 120 has been measured on the
phone; this container's software GPU measures NO timings, so cost must be judged from the code (texture reads, ALU,
passes, pixels, vertices, draw calls, CPU work per frame, allocations) and from the rehearsal's counts.

RULES FOR YOU: READ-ONLY on the repository. Do not edit, create or delete anything under /home/user/biomesss; do not run git
commands that change anything; do not run tools/build.mjs or tools/publish.sh (dist/ is already build 222). Put any scratch
files only under your own scratch directory (given below).

PICTURE RIG (only if your lens says you may take pictures): a server on localhost:8080 serves dist/. Run
  node tools/phys.cjs tools/tests/<test>.js --url "?place=prairie&nogov&views=a,b" --out <your dir>/name.png --w 1204 --h 540
(timeout 900 s; the software GPU is slow, about one simulation step a second, so pick few views per run; never more than
ONE browser at a time). Look at the PNGs with the Read tool. Tests and their views are described in each test file's header:
views-high.js, views-sky.js, views-air.js, far-land.js, far-light.js, views-forest.js, views-water.js, villages-view.js,
folk-scene.js, folk-anim.js, beasts-look.js, views-far.js, world-walk.js. Places: prairie, desert, snow.
Rehearsal (counts, errors): node tools/bench-dry.cjs check ["&benchplace=snow" | "&benchplace=desert"] (~4 min, one browser).

KNOWN NUMBERS (rehearsal, this container, end-of-route frame): prairie triangles 820k (build 134: 640k), draw calls 469 (451);
snow 610k / 75 (513k / 62); desert 747k / 162 (682k / 147). All three end "errors: none", 30 fps (meaningless here).
The Quick check's per-part cost table ("ms saved with each part switched off") only lists grass, flowers, terrain, plants,
particles and the simulation; clouds, folk, far groves, far light are not in it.

ISSUES ALREADY REPORTED (verify and rank them; do not just repeat them):
- Clouds are now low (prairie base ~860 m over sea): at 1000 m above the prairie start the view is solid grey (inside a
  cloud); the snow world has an overcast deck right over the start. Storm rain shafts/lightning sparkle while the half-size
  cloud history settles; cloud edges within a few hundred metres are soft; near clouds at 300 m looked blocky/stair-stepped.
- A grey streaky band along the horizon near the cloud base (snow, 1000 m); faint vertical light stripes near the prairie
  horizon (far-land.js prairie 1000).
- Far land: silhouettes 5-15 km drawn by 60-130 m pieces; desert plateau plain from close above; shape change ~1.2 km off
  when the window moves; near snow patches with jagged 3 m edges; even wind-ripple lines on near snow; 3 m steps on the
  desert canyon rim; window shorelines follow 3 m cells (stairs from the air).
- Far light: 21 m-cell shadow sharpness; 24 MB of buffers.
- Forests: a forest seen along the ground km away is flat inside its outline; giant flower fields cast no shadow.
- Villages: a house can drop out when a village wakes; far fields on slopes may float/sink slightly; grass and flowers
  stand on paths and fields; desert has few villages (nearest other ~8 km); prairie has ~104 settlements.
- People: idle clock ignores slowed time; walk->run can slip a stance foot; archer's feet don't step when turning.
- Animals: feet don't reach down slopes; no lean in turns; walk (not swim) in water; village livestock don't herd.
`

const FINDINGS = {
  type: 'object',
  properties: {
    findings: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'short unique id, lens prefix + number, e.g. ground-3' },
          title: { type: 'string' },
          kind: { type: 'string', enum: ['perf', 'quality', 'bug'] },
          severity: { type: 'string', enum: ['high', 'medium', 'low'] },
          files: { type: 'array', items: { type: 'string' }, description: 'repo-relative paths (and functions) involved' },
          evidence: { type: 'string', description: 'what you read, counted or saw (file:line, numbers, picture paths)' },
          fix: { type: 'string', description: 'the concrete change you propose, specific enough to implement' },
          gain: { type: 'string', description: 'estimated phone ms saved per frame, or the visible improvement' },
          risk: { type: 'string', description: 'what could break or look different' },
          effort: { type: 'string', enum: ['S', 'M', 'L'] },
        },
        required: ['id', 'title', 'kind', 'severity', 'files', 'evidence', 'fix', 'gain', 'risk', 'effort'],
      },
    },
    summary: { type: 'string', description: 'two or three sentences: the state of this area' },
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
          reason: { type: 'string', description: 'what you checked and found' },
          severity: { type: 'string', enum: ['high', 'medium', 'low'] },
          better_fix: { type: 'string', description: 'a corrected or safer fix, or empty if the proposed one stands' },
        },
        required: ['id', 'refuted', 'reason', 'severity', 'better_fix'],
      },
    },
  },
  required: ['verdicts'],
}

const LENSES = [
  { key: 'afar', pictures: true, prompt: `LENS: visual quality from high up and far away (the owner's main ask: "mostly how much better things look from a distance").
You MAY take pictures (one browser at a time, about 15 views in total across the three places; reuse views across runs sparingly).
Cover: prairie, desert and snow at 300 m and 1000 m looking out and looking down, plus a ground view looking far; the window
edge (far-land.js / views-far.js), sunward and away from the sun. Look for: hard seams or bands, stripes, shimmer-prone
patterns, flat or blotchy areas, things floating/sinking, wrong colours, cloud artefacts (blocky/stair-stepped near clouds,
streaky horizon bands, inside-cloud whiteout), anything that looks worse than a real landscape would. For each defect give
the picture path, where in the picture, and the likely code cause (find it in the shaders). Rank by how much the owner
would notice on a phone.` },
  { key: 'ground', pictures: false, prompt: `LENS: GPU cost of the ground and terrain: src/gpu/wgsl/painted.js (vs and fs, LAND_WGSL, worldAt/landAt/reliefHeight/
reliefSlope/duneAt/cragAt, far materials, water section, crowns, grass), src/gpu/wgsl/terrain.js, src/gpu/terrainlod.js,
src/gpu/farlight.js. Count, per common pixel path (near ground inside the window; far land beyond it; water; forest), the
texture loads/samples, noise reads and rough ALU; per vertex the same (landAt is called 5 times per vertex: h and 4
neighbours, each doing worldAt and possibly reliefHeight). Count mesh pieces/triangles per LOD level and the 65 km reach.
Find waste: repeated identical reads, work done where its result is faded to zero, branches that could exit early,
derivative/fwidth use, cheaper equivalents that keep the look. Estimate phone ms for each fix at ~2 MP.` },
  { key: 'vegetation', pictures: false, prompt: `LENS: GPU/CPU cost of vegetation: src/gpu/plants.js (far groves: buildGroves, GROVES shader, loadGroves/drawGroves,
12-14k cards, 15-19 draws), grass and flower drawing, giant flowers, the governor's plant reach, and the 656k -> 820k
triangle rise in the prairie (attribute it: which parts added how many). Check culling, chunking, overdraw of cards
(alpha-tested or blended?), vertex work per card, and whether far groves keep drawing where they cannot be seen (behind
hills, beyond haze, under the fog/cloud). Estimate phone ms per fix.` },
  { key: 'sky', pictures: false, prompt: `LENS: GPU cost of sky, clouds, air and post: src/gpu/wgsl/clouds.js (march at quarter size, resolve at half size with
reprojection, high layers, shadow map 256x256), src/gpu/cloudnoise.js, src/gpu/engine.js (cloud passes, _skyUniforms,
SUB_ORDER), src/gpu/wgsl/common.js (skyBase, airColor, airAmt, airTau, hazeThrough, hazeOver, airBetween, cloudsBetween,
cloudShadow), src/gpu/post.js, src/gpu/wgsl/particles.js, src/game/air.js. Count per-pixel work for the full-screen passes
at ~2 MP and the march at quarter size; check what the governor's clouds knob actually steps down; find wasted passes
(e.g. the march or resolve running while the sky is fully hidden, high layers read when looking down, the shadow map
rebuilt when nothing moved). Estimate phone ms per fix.` },
  { key: 'folk', pictures: false, prompt: `LENS: CPU and GPU cost of people, animals and villages: src/gpu/folkpose.js (CPU poser, per person per frame),
src/game/folk.js (update, think, fill, _fillVillages), src/game/villages.js (planning at load), src/gpu/folk.js
(FolkDraw.prepare/drawSolid/drawFar/drawGround/drawSmoke, buffer uploads per frame, far animals to 1300 m),
src/gpu/wgsl/folk.js (PEOPLE ~700 tris/person, BEASTS, SMALL, HOUSES, FAR_HOUSES, FIELDS, FENCES, SMOKE). Look for per-frame
allocations (garbage in hot loops), uploads of unchanged data every frame, work for things off screen or too small to
see, quadratic loops, load-time spikes (planning 104 settlements, buildGroves) that would hitch on a phone CPU (~3-4x slower
than this container). Estimate phone ms per fix.` },
  { key: 'integration', pictures: false, prompt: `LENS: governor coverage, device limits and integration bugs after ten branches were merged.
(1) src/gpu/governor (or wherever the quality governor lives) and src/main.js: does each new cost (far groves, far light
passes, clouds resolve at half size, high cloud layers, far land relief/extra LOD level, folk poser, far villages/smoke,
far animals) have a knob the governor turns down under load? Which do not?
(2) WebGPU limits on an Adreno 740 in Chrome (core WebGPU defaults: maxSampledTexturesPerShaderStage 16,
maxSamplersPerShaderStage 16, maxStorageBuffersPerShaderStage 8, maxUniformBuffersPerShaderStage 12,
maxBindingsPerBindGroup 1000, maxBindGroups 4, maxStorageBufferBindingSize 128 MB, maxBufferSize 256 MB,
maxVertexBuffers 8, maxVertexAttributes 16, maxInterStageShaderVariables 16, maxColorAttachmentBytesPerSample 32;
check whether engine.js requests higher limits and what it falls back to). Count per pipeline/stage the bindings actually
used, vertex attributes and inter-stage variables (VOut structs), especially the terrain (15 textures + farL storage),
villages (LAND_WGSL in the vertex stage), folk pipelines (people now 12 instance vec4 attributes + mesh attributes).
(3) Shared state: frame uniform slots in engine.js (u[94], u[99], farView[3], F.sky, F.farLand, F.world) written by
two different areas; the coarse world's water code consumers; window shifts (far groves, far villages, far light,
far animals, haze floor) and place changes (setPlace resets, destroy/free of new buffers: leaks across place changes).
(4) The grey test place (?place=test, no coarse world, F.world.z == 0): do the new paths still work there?` },
  { key: 'merge', pictures: false, prompt: `LENS: correctness of the merges. Review the merge commits since 9e521b3 (git log --merges 9e521b3..HEAD; git show <merge>
with -m or --cc, and git diff 9e521b3 HEAD -- <file>) with special care for the hand-resolved conflicts: painted.js
(water x far-land x far-light x forests: struct Far, worldCell mirroring, worldAt, reliefAmp/shoreK, the coarse-world material
block with wk/wkM/fw/farShore/Vw, the tall-grass dry line), src/game/folk.js and src/gpu/folk.js (people x animals x villages:
imports, _pipes, _loadVillages, destroy, fill(), drawSolid families, shown counts, slot use rows 10/11/14/15/22/23), farlight.js
waterOn. Look for real logic errors: a variable read before it is set on some path, a blend weight applied twice or not at
all, a row slot written by two features, a family index off by one, a buffer sized for 3 families used for 4, a shader
include duplicated, dead code left by a resolution. Give file:line and a concrete failing case for each.` },
  { key: 'near', pictures: true, prompt: `LENS: visual quality near the ground and with the powers: villages, people, animals and the land under them.
You MAY take pictures (one browser at a time, about 12 views in total). Use folk-scene.js (calm, mist, fire, fight, storm, above),
villages-view.js (ground, home60, near), folk-anim.js, beasts-look.js, in the prairie, desert and snow. Look for: grass/flowers
through paths and fields, houses dropping out or floating, people/animals clipping into the ground or each other, poses that
look broken, z-fighting of field decals, fences floating, smoke wrong, fire/flood/ice/snow not showing on fields and roads,
far-to-near pop when a village wakes, how the new clouds' shadows and haze read from the ground. For each defect give the
picture path and the likely code cause.` },
]

phase('Audit')
const results = await pipeline(
  LENSES,
  (L) => agent(`${CTX}\nYOUR SCRATCH DIRECTORY: ${SCR}/${L.key} (create it).\n${L.pictures ? '' : 'Do NOT take pictures or run browsers: this lens is code reading and counting only (other agents use the browsers).\n'}\n${L.prompt}\n\nReturn findings (aim for the 5-12 that matter most, each concrete and implementable, with evidence). Prefer fixes that keep the look while costing less, and quality fixes that are cheap on the phone.`,
    { label: `audit:${L.key}`, phase: 'Audit', schema: FINDINGS }),
  (r, L) => {
    if (!r || !r.findings || !r.findings.length) return { lens: L.key, summary: r ? r.summary : 'no result', findings: [], verdicts: [] }
    return agent(`${CTX}\nYOUR SCRATCH DIRECTORY: ${SCR}/verify-${L.key} (create it).\nDo NOT run browsers (code reading only)${L.pictures ? '; you may Read the picture files the findings cite' : ''}.\n\nYou are a SCEPTIC. Another agent audited the "${L.key}" area and reported the findings below. For EACH finding, check it yourself in the code (and cited pictures): is the problem real and correctly located? Is the cost/gain estimate plausible (not inflated)? Would the proposed fix keep the look and not break something else (other places, the test place, window shifts, the governor)? Is there a simpler or safer fix? Default to refuted=true when you cannot confirm it. Adjust severity to what you believe.\n\nFINDINGS:\n${JSON.stringify(r.findings, null, 1)}`,
      { label: `verify:${L.key}`, phase: 'Verify', schema: VERDICTS })
      .then(v => ({ lens: L.key, summary: r.summary, findings: r.findings, verdicts: v ? v.verdicts : [] }))
  },
)

const lensOut = results.filter(Boolean)
const PHONE = `The raw report is /home/user/biomesss/tools/workflows/phone-222.txt (read it). Its summary: 29.75 fps, 1.05 % late, 43 hitches over 50 ms; work at full clock 17.4 ms per frame against a ceiling of 11, lowered to 8.1 by the end (build 44: 10.8); sharpness 0.75 MP 92 % of the time, particles a quarter 93 %, simulation in turns of 4 91 %, phone clock 66-85 %. At full clock: picture pass 11.18 ms (build 44: 6.9 at the same 0.8 MP), clouds pass 1.30, cloud history 0.28, to screen 0.67, simulation ~4.2 (sand and snow 1.40, water depth 0.75, ground state 0.65). Hitches: window moves while flying 57-104 ms of page work; the far view at 300 m (GPU 33-39 ms, picture 25-30 as it ran); the start view. Page work mean 4.0 ms (build 25: 1.3). The per-part table is unusable (negative savings).
A SECOND WORKFLOW ALREADY ANALYSED THIS REPORT against the code, with a sceptic per lens: its results are in /home/user/biomesss/tools/workflows/phone-report-result.json (READ IT: {lenses:[{lens, summary, findings[], verdicts[]}]} for lenses phone-pic (picture pass attribution since build 44), phone-cpu (page work, window-move hitches, start-up), phone-sim (simulation cost), phone-gov (measuring and the governor)). Plan its findings like the ones below: only those whose verdict has refuted=false, using the sceptic's better_fix where given and its severity. Their ids start with phone-. Where a phone- finding and a finding below are the same thing, merge them.`
const surviving = []
const refuted = []
for (const R of lensOut) {
  const byId = new Map((R.verdicts || []).map(v => [v.id, v]))
  for (const f of R.findings) {
    const v = byId.get(f.id)
    if (v && v.refuted) { refuted.push({ id: f.id, title: f.title, reason: v.reason }); continue }
    surviving.push({ ...f, evidence: String(f.evidence || '').slice(0, 900), lens: R.lens, severity: v ? v.severity : f.severity, verify_note: v ? String(v.reason || '').slice(0, 700) : 'not verified', better_fix: v ? v.better_fix : '' })
  }
}
log(`${surviving.length} findings survived verification, ${refuted.length} refuted`)

phase('Plan')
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
          tasks: { type: 'array', items: { type: 'string' }, description: 'ordered, concrete steps' },
          files_owned: { type: 'array', items: { type: 'string' }, description: 'files (and named functions/sections when a file is shared) this package may change' },
          must_not_touch: { type: 'array', items: { type: 'string' } },
          depends_on: { type: 'array', items: { type: 'string' } },
          acceptance: { type: 'array', items: { type: 'string' }, description: 'commands to run and what must be seen' },
          expected_gain: { type: 'string' },
          size: { type: 'string', enum: ['S', 'M', 'L'] },
        },
        required: ['name', 'goal', 'finding_ids', 'tasks', 'files_owned', 'must_not_touch', 'depends_on', 'acceptance', 'expected_gain', 'size'],
      },
    },
    merge_order: { type: 'array', items: { type: 'string' } },
    deferred: { type: 'array', items: { type: 'object', properties: { id: { type: 'string' }, why: { type: 'string' } }, required: ['id', 'why'] } },
    owner_questions: { type: 'array', items: { type: 'string' }, description: 'only taste questions the owner must decide' },
    rationale: { type: 'string' },
  },
  required: ['packages', 'merge_order', 'deferred', 'owner_questions', 'rationale'],
}

const planPrompt = (extra) => `${CTX}\nDo NOT run browsers; read code as needed.\n\nYou are planning the next round of work on build 222. Up to 10 work packages will each be implemented by a separate Claude cloud session (its own container and branch, ~1-2 hours each, able to build and take pictures but not to measure phone timings), then merged one at a time by a coordinator who resolves conflicts. THE OWNER'S PHONE HAS NOW MEASURED BUILD 222 (see PHONE REPORT below and NOTES.md 'Quick check, build 222'): it holds 30 fps only with every quality knob at its floor (sharpness 0.75 MP of a 3 MP screen 92 % of the time) and 17.4 ms of work at full clock against a ceiling of 8-11 ms, plus 43 hitches (window moves while flying, the far view at 300 m). So the plan's first job is to make room: every millisecond saved goes straight back into sharpness, which the owner sees everywhere. Priorities, in order: (1) cut the measured costs (the picture pass 11.2 ms at full clock at 0.8 MP: aim for about 6-7; the simulation 4.2; the window-move page work 57-104 ms: spread it so no frame does more than a few ms; the far view while flying) while keeping the look; make every remaining new cost governable, in an order that gives up the least visible things before sharpness; fix the Quick check's per-part table (it times finish time, which moves with the clock: it reports negative savings) and add the missing parts so the owner's next report attributes everything; (2) fix the defects most visible from high up and far away (the owner's main ask); (3) near-ground quality. A quality fix that adds phone cost must pay for itself within its own package or come with a knob. Packages must have disjoint file ownership (when two must share a file, name the functions/sections each owns), be sized for one session, and carry concrete acceptance checks runnable in this container. Group related findings; drop low-value or risky ones into deferred with a reason. Put only genuine taste decisions in owner_questions (e.g. how low the clouds should be).\n\nPHONE REPORT (build 222, prairie):\n${PHONE}\n\nPER-AREA SUMMARIES:\n${JSON.stringify(lensOut.map(R => ({ lens: R.lens, summary: R.summary })), null, 1)}\n\nVERIFIED FINDINGS (with the sceptic's note and any better fix):\n${JSON.stringify(surviving, null, 1)}\n\nREFUTED (for reference, do not plan these):\n${JSON.stringify(refuted, null, 1)}\n${extra || ''}`

const draft = await agent(planPrompt(''), { label: 'plan:draft', phase: 'Plan', schema: PLAN })

const CRIT = {
  type: 'object',
  properties: {
    issues: { type: 'array', items: { type: 'string' } },
    missing_findings: { type: 'array', items: { type: 'string' }, description: 'ids of verified high/medium findings left out without good reason' },
    overlaps: { type: 'array', items: { type: 'string' } },
    verdict: { type: 'string' },
  },
  required: ['issues', 'missing_findings', 'overlaps', 'verdict'],
}
const critique = await agent(`${CTX}\nDo NOT run browsers.\n\nYou are a CRITIC of the work plan below. Check: file ownership really disjoint (read the files: do two packages need the same function?), packages that are too big or too vague for one session, acceptance checks that cannot run here or would not catch a regression, risky ordering (a package that depends on another's output), verified high/medium findings left out without reason, anything that would raise phone cost without a governor knob, and whether the plan actually serves the owner's ask and the phone's numbers (the phone sits at its sharpness floor with 17.4 ms of work at full clock against 8-11: does the plan free enough to lift sharpness, and are the measured big costs - picture pass, simulation, window-move hitches, far view in flight - each owned by a package?). Be specific.\n\nPHONE REPORT:\n${PHONE}\n\nVERIFIED FINDINGS:\n${JSON.stringify(surviving.map(f => ({ id: f.id, title: f.title, kind: f.kind, severity: f.severity, files: f.files })), null, 1)}\n\nPLAN:\n${JSON.stringify(draft, null, 1)}`,
  { label: 'plan:critic', phase: 'Plan', schema: CRIT })

const finalPlan = await agent(planPrompt(`\nYOUR EARLIER DRAFT:\n${JSON.stringify(draft, null, 1)}\n\nA CRITIC'S REVIEW (address every point or say in rationale why not):\n${JSON.stringify(critique, null, 1)}\n\nProduce the FINAL plan.`),
  { label: 'plan:final', phase: 'Plan', schema: PLAN })

return { plan: finalPlan || draft, critique, surviving, refuted, summaries: lensOut.map(R => ({ lens: R.lens, summary: R.summary, n: R.findings.length })) }
