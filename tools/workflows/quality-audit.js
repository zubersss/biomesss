export const meta = {
  name: 'quality-audit-227',
  description: 'Audit build 227 for visual quality from afar and near (with pictures), sky cost, integration/limits and merge correctness; a sceptic verifies each lens',
  phases: [
    { title: 'Audit', detail: '5 lenses: quality afar (pictures), merge correctness, sky cost, integration/limits, quality near (pictures)' },
    { title: 'Verify', detail: 'one sceptic per lens tries to refute each finding' },
  ],
}

const SCR = '/tmp/claude-0/s/755881504675/scratchpad/audit'

const CTX = `
PROJECT: biomesss at /home/user/biomesss, a WebGPU physics sandbox (powers acting on living worlds). Read HANDOVER.md first,
then the parts of NOTES.md you need (the big section "The view from afar, dense clouds, villages, people and animals" describes the
ten areas merged between build 134 and 222, each with its own cost notes and known problems; "Quick check, build 222" is the phone's
newest report). HEAD ee8f974 = build 227 on branch ccr-b27f577a-uc4k9k; dist/ is build 227 (build 222 = 761d1ae, what the phone
ran, plus notes and the clouds session's last commit 98f45ab: no bands round the eye on near clouds, finer near steps, softer cirrus
glow). Target device: Samsung S23 Ultra (Adreno 740), Chrome for Android, landscape, touch, 30 fps; the owner flies up to ~1400 m and
looks far. The phone measured build 222: 17.4 ms of work at full clock against a ceiling of 8-11 and sharpness at its 0.75 MP floor
92 % of the time; picture pass 11.18 ms, clouds pass 1.30, cloud history 0.28, to screen 0.67 at full clock. A separate performance
round is being planned from that report (terrain shader, far land texture, terrain LOD, sim tile classes, window move, governor and
bench, draw joining); your job is what that round does not cover. This container's software GPU measures NO timings: judge cost from
the code (texture reads, ALU, passes, pixels, vertices, draw calls, CPU work per frame).

RULES FOR YOU: READ-ONLY on the repository. Do not edit, create or delete anything under /home/user/biomesss; do not run git commands
that change anything; do not run tools/build.mjs or tools/publish.sh. Scratch files only under your own scratch directory (below).

PICTURE RIG (only if your lens says you may take pictures): a server on localhost:8080 serves dist/. Run
  node tools/phys.cjs tools/tests/<test>.js --url "?place=prairie&nogov&views=a,b" --out <your dir>/name.png --w 1204 --h 540
(timeout 900 s; the software GPU is slow, about one simulation step a second, so pick few views per run; never more than ONE browser
at a time from you). Look at the PNGs with the Read tool. Tests and their views are described in each test file's header:
views-high.js, views-sky.js, views-air.js, views-clouds.js, far-land.js, far-light.js, views-forest.js, views-water.js,
villages-view.js, folk-scene.js, folk-anim.js, beasts-look.js, views-far.js, world-walk.js. Places: prairie, desert, snow.

ISSUES ALREADY REPORTED (verify and rank them; do not just repeat them):
- Clouds are now low (prairie base ~860 m over sea): at 1000 m above the prairie start the view is solid grey (inside a cloud); the
  snow world has an overcast deck right over the start. Storm rain shafts/lightning sparkle while the half-size cloud history settles;
  cloud edges within a few hundred metres are soft; near clouds at 300 m looked blocky/stair-stepped (98f45ab may have helped).
- A grey streaky band along the horizon near the cloud base (snow, 1000 m); faint vertical light stripes near the prairie horizon.
- Far land: silhouettes 5-15 km drawn by 60-130 m pieces; desert plateau plain from close above; shape change ~1.2 km off when the
  window moves; near snow patches with jagged 3 m edges; even wind-ripple lines on near snow; 3 m steps on the desert canyon rim;
  window shorelines follow 3 m cells (stairs from the air).
- Far light: 21 m-cell shadow sharpness. Forests: a forest seen along the ground km away is flat inside its outline; giant flower
  fields cast no shadow.
- Villages: a house can drop out when a village wakes; far fields on slopes may float/sink slightly; grass and flowers stand on paths
  and fields; desert has few villages (nearest other ~8 km).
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
          id: { type: 'string', description: 'short unique id, lens prefix + number, e.g. afar-3' },
          title: { type: 'string' },
          kind: { type: 'string', enum: ['perf', 'quality', 'bug'] },
          severity: { type: 'string', enum: ['high', 'medium', 'low'] },
          files: { type: 'array', items: { type: 'string' }, description: 'repo-relative paths (and functions) involved' },
          evidence: { type: 'string', description: 'what you read, counted or saw (file:line, numbers, picture paths)' },
          fix: { type: 'string', description: 'the concrete change you propose, specific enough to implement' },
          gain: { type: 'string', description: 'estimated phone ms saved per frame, or the visible improvement' },
          phone_cost: { type: 'string', description: 'for quality fixes: the phone cost the fix adds (ms at full clock) and how to pay for it' },
          risk: { type: 'string', description: 'what could break or look different' },
          effort: { type: 'string', enum: ['S', 'M', 'L'] },
        },
        required: ['id', 'title', 'kind', 'severity', 'files', 'evidence', 'fix', 'gain', 'phone_cost', 'risk', 'effort'],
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
You MAY take pictures (one browser at a time, about 15 views in total across the three places). Cover prairie, desert and snow at
300 m and 1000 m looking out and looking down, plus a ground view looking far; the window edge (far-land.js / views-far.js), sunward
and away from the sun. Look for: hard seams or bands, stripes, shimmer-prone patterns, flat or blotchy areas, things floating/sinking,
wrong colours, cloud artefacts (blocky/stair-stepped near clouds, streaky horizon bands, inside-cloud whiteout), anything that looks
worse than a real landscape would. For each defect give the picture path, where in the picture, and the likely code cause (find it in
the shaders). Rank by how much the owner would notice on a phone. Prefer fixes that cost nothing or save cost on the phone.` },
  { key: 'merge', pictures: false, prompt: `LENS: correctness of the merges. Review the merge commits since 9e521b3 (git log --merges 9e521b3..HEAD; git show <merge>
with -m or --cc, and git diff 9e521b3 HEAD -- <file>) with special care for the hand-resolved conflicts: painted.js (water x far-land x
far-light x forests: struct Far, worldCell mirroring, worldAt, reliefAmp/shoreK, the coarse-world material block with wk/wkM/fw/farShore/
Vw, the tall-grass dry line), src/game/folk.js and src/gpu/folk.js (people x animals x villages: imports, _pipes, _loadVillages, destroy,
fill(), drawSolid families, shown counts, slot use rows 10/11/14/15/22/23), farlight.js waterOn, and d121e83 (clouds 98f45ab merged
after notes). Look for real logic errors: a variable read before it is set on some path, a blend weight applied twice or not at all, a
row slot written by two features, a family index off by one, a buffer sized for 3 families used for 4, a shader include duplicated,
dead code left by a resolution. Give file:line and a concrete failing case for each.` },
  { key: 'sky', pictures: false, prompt: `LENS: GPU cost of sky, clouds, air and post (phone: clouds pass 1.30 ms, cloud history 0.28, to screen 0.67 at full clock at the
0.75 MP floor; sky colour also evaluated per pixel in the picture pass): src/gpu/wgsl/clouds.js (march at quarter size, resolve at half
size with reprojection, high layers, shadow map 256x256), src/gpu/cloudnoise.js, src/gpu/engine.js (cloud passes, _skyUniforms,
SUB_ORDER), src/gpu/wgsl/common.js (skyBase, airColor, airAmt, airTau, hazeThrough, hazeOver, airBetween, cloudsBetween,
cloudShadow), src/gpu/post.js, src/gpu/wgsl/particles.js, src/game/air.js. Count per-pixel work for the full-screen passes and the
march; check what the governor's clouds knob actually steps down; find wasted work (march or resolve running while the sky is fully
hidden, high layers read when looking down, the shadow map rebuilt when nothing moved, march steps spent inside opaque cloud, early
exits). Estimate phone ms per fix. Do not cover the terrain shader's own skyBase calls (the performance round owns painted.js).` },
  { key: 'integration', pictures: false, prompt: `LENS: device limits and integration bugs after ten branches were merged.
(1) WebGPU limits on an Adreno 740 in Chrome (core WebGPU defaults: maxSampledTexturesPerShaderStage 16, maxSamplersPerShaderStage 16,
maxStorageBuffersPerShaderStage 8, maxUniformBuffersPerShaderStage 12, maxBindGroups 4, maxStorageBufferBindingSize 128 MB,
maxBufferSize 256 MB, maxVertexBuffers 8, maxVertexAttributes 16, maxInterStageShaderVariables 16, maxColorAttachmentBytesPerSample 32;
check whether engine.js/device.js requests higher limits and what it falls back to, and whether there is an automatic checker). Count per
pipeline/stage the bindings actually used, vertex attributes and inter-stage variables, especially the terrain (textures + farL storage),
villages (LAND_WGSL in the vertex stage), folk pipelines (people instance attributes + mesh attributes).
(2) Shared state: frame uniform slots in engine.js (u[94], u[99], farView[3], F.sky, F.farLand, F.world) written by two different areas;
the coarse world's water code consumers; window shifts (far groves, far villages, far light, far animals, haze floor) and place changes
(setPlace resets, destroy/free of new buffers: leaks across place changes).
(3) The grey test place (?place=test, no coarse world, F.world.z == 0): do the new paths still work there?
(4) Errors shown on screen in plain words (never a black screen) for the new pipelines.` },
  { key: 'near', pictures: true, prompt: `LENS: visual quality near the ground and with the powers: villages, people, animals and the land under them.
You MAY take pictures (one browser at a time, about 12 views in total). Use folk-scene.js (calm, mist, fire, fight, storm, above),
villages-view.js (ground, home60, near), folk-anim.js, beasts-look.js, in the prairie, desert and snow. Look for: grass/flowers through
paths and fields, houses dropping out or floating, people/animals clipping into the ground or each other, poses that look broken,
z-fighting of field decals, fences floating, smoke wrong, fire/flood/ice/snow not showing on fields and roads, far-to-near pop when a
village wakes, how the clouds' shadows and haze read from the ground. For each defect give the picture path and the likely code cause.` },
]

phase('Audit')
const results = await pipeline(
  LENSES,
  (L) => agent(`${CTX}\nYOUR SCRATCH DIRECTORY: ${SCR}/${L.key} (create it).\n${L.pictures ? '' : 'Do NOT take pictures or run browsers: this lens is code reading and counting only (other agents use the browsers).\n'}\n${L.prompt}\n\nReturn findings (aim for the 5-12 that matter most, each concrete and implementable, with evidence). Prefer fixes that keep the look while costing less, and quality fixes that are cheap on the phone.`,
    { label: `audit:${L.key}`, phase: 'Audit', schema: FINDINGS }),
  (r, L) => {
    if (!r || !r.findings || !r.findings.length) return { lens: L.key, summary: r ? r.summary : 'no result', findings: [], verdicts: [] }
    return agent(`${CTX}\nYOUR SCRATCH DIRECTORY: ${SCR}/verify-${L.key} (create it).\nDo NOT run browsers (code reading only)${L.pictures ? '; you may Read the picture files the findings cite' : ''}.\n\nYou are a SCEPTIC. Another agent audited the "${L.key}" area and reported the findings below. For EACH finding, check it yourself in the code (and cited pictures): is the problem real and correctly located? Is the cost/gain estimate plausible (not inflated)? Would the proposed fix keep the look and not break something else (other places, the test place, window shifts, the governor)? Does a quality fix's phone cost look honest? Is there a simpler or safer fix? Default to refuted=true when you cannot confirm it. Adjust severity to what you believe.\n\nFINDINGS:\n${JSON.stringify(r.findings, null, 1)}`,
      { label: `verify:${L.key}`, phase: 'Verify', schema: VERDICTS })
      .then(v => ({ lens: L.key, summary: r.summary, findings: r.findings, verdicts: v ? v.verdicts : [] }))
  },
)

const lensOut = results.filter(Boolean)
const surviving = []
const refuted = []
for (const R of lensOut) {
  const byId = new Map((R.verdicts || []).map(v => [v.id, v]))
  for (const f of R.findings) {
    const v = byId.get(f.id)
    if (v && v.refuted) { refuted.push({ id: f.id, title: f.title, reason: v.reason }); continue }
    surviving.push({ ...f, lens: R.lens, severity: v ? v.severity : f.severity, verify_note: v ? v.reason : 'not verified', better_fix: v ? v.better_fix : '' })
  }
}
log(`${surviving.length} findings survived verification, ${refuted.length} refuted`)
return { lenses: lensOut, surviving, refuted, summaries: lensOut.map(R => ({ lens: R.lens, summary: R.summary, n: R.findings.length })) }
