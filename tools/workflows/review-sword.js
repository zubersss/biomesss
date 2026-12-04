export const meta = {
  name: 'review-sword',
  description: 'Adversarial review of the combined Sword (four packages) before merge: a code reader per package, the merge, the owner\'s asks, behaviour and look; each lens has its own sceptic',
  phases: [
    { title: 'Review', detail: 'per-package code readers, integration, spec, behaviour, look' },
    { title: 'Verify', detail: 'a sceptic per lens tries to refute each finding' },
  ],
}

// args: { branch, worktree, head, base_sha, base_port, branch_port, scratch, only: [lens keys], notes }
const A = args || {}
const SCR = `${A.scratch}/review-sword`

const CTX = `
PROJECT: biomesss, a WebGPU physics sandbox for one phone (Samsung S23 Ultra, Adreno 740, Chrome for Android, landscape, 30 fps,
tile-based GPU; rules in BRIEF.md "Rules of this kind of phone"). The owner is not a programmer and plays only on that phone.
The coordinator is about to merge the Sword (the Dao of the Sword), an eleventh power built as four packages (sword-core,
sword-ground, sword-show, sword-things) and combined on ${A.branch} at ${A.head}. It is checked out, with the development branch
${A.base_sha} merged in, in the worktree ${A.worktree} (built into ${A.worktree}/dist, served on localhost:${A.branch_port}).
The development branch before it is ${A.base_sha} (in /home/user/biomesss, built into dist/, served on localhost:${A.base_port}).
See the change: cd ${A.worktree} && git diff ${A.base_sha} HEAD (and --stat). About 5000 lines of src across src/game/sword.js,
src/game/folkcut.js, src/gpu/cuts.js, src/gpu/wgsl/cuts.js, src/gpu/plants.js, src/gpu/figure.js, src/gpu/swordfx.js,
src/gpu/wgsl/swordfx.js, src/gpu/folk.js, src/gpu/wgsl/folk.js, src/gpu/engine.js, src/gpu/wgsl/post.js, src/ui/touch.js,
src/main.js, src/game/powers.js, src/game/folk.js, src/game/camera.js, src/audio/sound.js, src/core/knobs.js, src/core/bench.js.
THE DESIGN (exact, whole): ${A.worktree}/tools/workflows/sword/DESIGN.md (1947 lines; read the sections your lens names, and
section 1 for the owner's words). The shared brief: ${A.worktree}/tools/workflows/r5-prompts/sword-common.txt and the package
briefs sword-core.txt, sword-ground.txt, sword-show.txt, sword-things.txt in the same folder. Session notes: ${A.worktree}/notes/
sword-core.md (if present), sword-ground.md, sword-show.md, sword-things.md, and the integration's notes. ${A.notes || ''}

THE INTEGRATION SESSION REPORTS (verify, do not trust): unit tests all pass (sword, powers, folk-blame, storm, flight, governor, lod,
makerect, cloud-forms, sword-show, bench-costs, move-harness --check); rehearsals check, &benchplace=snow, &benchplace=desert and
&benchsword end "errors: none" with 16/16 textures; costs check ok 12/12; no-compile with the 'sword' knob at every level 0
creations; still-ab vs dev: draws equal, triangles +36 in every view (thought to be the figure's sword, unmeasured), the world
pixel-identical; whole-map tree search findMs 0.3 ms, first stroke 6 ms; carve 0.01 ms at 60 m, 0.3 ms at 1500 m, 0.8 ms for one
frame for a whole-map line; the Leveller spread over 8 frames at about 1.2 ms each (frameTiles 2048). Open on the packages' side:
LOD over cuts (a later package), 30 s sand untested, the main-pass phone cost unmeasured. There is no engine.cloudCut call in src
(the new clouds, which provide it, are not merged yet).

RULES: READ-ONLY: change nothing in either checkout, no git commands that change anything, no builds, no publishing. Scratch files
only under your own directory (below). Tools: node tools/phys.cjs <test> --port <port> --url "..." --out <file>.png --w 1204 --h 540
(software GPU, about one simulation step a second: keep tests short, add &nofolk where folk are not needed, a short preamble and a
time budget in the script, timeout 900 s, never more than ONE browser at a time from you; another review shares this 4-core box);
PORT=<port> node tools/bench-dry.cjs check ["&benchplace=snow"|"&benchplace=desert"|"&benchsword"] (a few minutes each; must end
"errors: none"); unit tests: node tools/tests/<name>.test.mjs (run them from the worktree). Report each command and its outcome.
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

const CODE_RULES = `Look for: logic errors (a value read before it is set on some path, a weight applied twice or not at all, an
off-by-one, a stale buffer, a race between frames, state not reset on Reset/rewind/place change/window shift); WGSL validity and the
phone's limits (16 sampled textures and 16 samplers per stage, 8 storage buffers per stage, 16 inter-stage variables, vertex
attributes 16, maxBindGroups 4, uniform layout offsets matching between JS and WGSL); pipelines, textures or buffers created during
play instead of while loading; garbage per frame in hot loops (new arrays/objects/closures per frame); uploads of unchanged data
every frame; work the governor cannot turn down; unbounded loops or searches; NaN/Inf paths (zero-length cuts, a cut exactly along
an axis, a cut through the player, a cut at the window edge); where the code departs from DESIGN.md without saying so in the notes.
Do not run browsers. Give each finding an id prefixed with your lens key.`

const LENSES = [
  { key: 'core', browser: false, prompt: `LENS core: try to BREAK sword-core by reading it: src/game/sword.js (records, events, the
shared geometry of DESIGN 3.1-3.4, the gesture and input of section 4, the ten abilities of section 5 and 6, the realm switch,
cooldowns), src/ui/touch.js (section 7: the interface changes while the Sword is chosen; realm buttons; ability buttons; does every
ability reach a button and back; can the player get stuck in the Sword's UI or lose the normal powers), src/main.js, src/game/powers.js,
src/game/camera.js (8.4), src/audio/sound.js (8.7), src/core/knobs.js, src/core/bench.js, src/game/benchscript.js. Check precision:
both ends of a cut exactly where the crosshair is (DESIGN section 1 and 4): any frame lag, smoothing or a ray that misses people,
trunks, roofs or carved ground. Check Reset, rewind (Time Cut and the Time power), place change and window shift (11).
${CODE_RULES}` },
  { key: 'ground', browser: false, prompt: `LENS ground: try to BREAK sword-ground by reading it: src/gpu/cuts.js, src/gpu/wgsl/cuts.js,
the carve pass and the faces (DESIGN 3.5, 3.6, 3.7, 3.8, 3.9, 3.11, 10), the engine.js and sim.js hooks, the frameTiles knob that
spreads the Leveller. "Perfect" cuts: flat walls, sharp rims, exact faces seen from outside and inside, level cuts included; nothing
crumbles at the cut; sand and snow pour in afterwards; water fills carved chasms. Look for seams between carved tiles, a carve that
runs twice or not at all across a window shift, a face drawn where no cut is, depth fighting, a carve that the physics then undoes,
a pending carve lost on Reset/place change, the 8-frame Leveller interacting badly with a second cut or a window shift mid-way.
${CODE_RULES}` },
  { key: 'show', browser: false, prompt: `LENS show: try to BREAK sword-show by reading it: src/gpu/figure.js (8.1 the sword in the
figure), src/gpu/swordfx.js and src/gpu/wgsl/swordfx.js (8.2 sword light), src/gpu/wgsl/post.js (8.3 the post seam), the realm-II
signature (8.5), anything it adds to engine.js. Check the extra pass costs (draws, overdraw of full-screen effects on a tile GPU,
blending), that effects are skipped entirely when the Sword is idle (no draw, no upload), that the post seam costs nothing when no
seam shows, that the +36 triangles seen in every view are only the figure's sword, and that nothing draws when the player is not
holding the Sword. ${CODE_RULES}` },
  { key: 'things', browser: false, prompt: `LENS things: try to BREAK sword-things by reading it: src/game/folkcut.js, src/game/folk.js
changes, src/gpu/folk.js and src/gpu/wgsl/folk.js (9.1, 9.2: folk, animals and houses cut cleanly: "No cut them" means the owner wants
people cut too), src/gpu/plants.js (9.5 trees: stumps and falling tops; the search capped at 1500 plants/chunks and 64 hits a frame,
the time boxes and warm-up), shots in flight, mist, bolts, the black hole, portals (9.3), fire and water (9.4). Check that cut folk
stay consistent with folk-blame (a cut is aimed and visible, so it is blamed when seen), that halves are freed and never leak across
Reset/place change/window shift, that the caps can never drop a cut silently in a way the player sees (a tree that should fall
standing), and that per-frame searches are bounded. ${CODE_RULES}` },
  { key: 'integration', browser: false, prompt: `LENS integration: try to BREAK the merge. Read git log ${A.base_sha}..HEAD and the merge
commits; check that every "stand-in, drop at merge" line is gone (grep for stand-in, TODO merge, stub); that the four packages agree
on the fixed interfaces of DESIGN 3.3 and 3.4 (exact signatures exported from src/game/sword.js, brush slots, event names, uniform
offsets) and each package calls the others the way the design says; that brush slots and pulse slots the Sword takes do not collide
with the Storm power's gust pulses (dev 8f2a079: storms hold up to 3 of the 7 pulse slots, gusts take the highest free slot), the
Water's wide rain in storm slot 3, or folk-weather's GUST-mode rule; that the sampled-texture count per stage stays at most 16 in
every pipeline the Sword touches (count them); that no new pipeline is created lazily on first use; that Reset clears every Sword
record; that the bundle growth (1182 kB to 1471 kB) has no accidental duplicate or debug code shipped (look for leftover console.log
in hot paths, test hooks reachable in play, large tables built at load that are never used). ${CODE_RULES}` },
  { key: 'spec', browser: false, prompt: `LENS spec: does the combined Sword do what the owner asked? Read DESIGN.md section 1 (the owner's
words and how we read them) and sections 5, 6, 7, then the code, and list every ask that is missing, only partly built, or built
differently without the owner being told: an eleventh power, the most powerful; precise cuts exactly where the crosshair is; perfect
cut faces; cuts of anything (ground, rock, sand, snow, ice, water, fire, trees, grass, people, animals, houses, shots in flight,
mist, bolts, the black hole, portals, the clouds in realm II, space, time); two realms of five abilities each, realm II's 1-3 super
versions of realm I's 1-3 and 4-5 unlike each other; the UI changes while the Sword is chosen to reach the extra abilities; the
animation and effects show the power. Also read the session notes' "not done" lists and judge which of them the owner would notice
in play. A missing ask is a finding (major if the owner would notice it in the first minutes, minor otherwise). Do not run browsers.` },
  { key: 'behaviour', browser: true, prompt: `LENS behaviour: try to BREAK the Sword by running it on port ${A.branch_port}. Run the unit
tests sword.test.mjs, sword-show.test.mjs, powers.test.mjs, flight.test.mjs, governor.test.mjs, folk-blame.test.mjs (if present) and
storm.test.mjs from the worktree; run PORT=${A.branch_port} node tools/bench-dry.cjs check "&benchsword" (must end "errors: none").
Then probe with short phys.cjs runs (read the headers of tools/tests/sword-cuts.js, sword-things.js, sword-show.js, sword-cost.js,
sword-core-ui.js, tools/touch-test.cjs for helpers): each of the ten abilities once, a cut at the window edge, a cut then a window
shift (fly >1.5 km away and back), a cut then Reset, a cut then a place change, a cut then the Time power's rewind, the Leveller then
a second cut before it finishes, cutting a person and a house in a village (do halves fall and stay; do the folk react as the folk-
blame rules say), cutting a tree, cutting the ground and watching sand and water pour in. Re-count what the sessions claim (draws,
triangles, findMs, carve ms) where a harness exists. Report each command and its outcome.` },
  { key: 'look', browser: true, prompt: `LENS look: does the Sword look the way the owner asked ("make sure the places that are cut are
perfect", "the animation and the effects should show it")? Take pictures on port ${A.branch_port} at 1204 x 540, one browser at a time,
at most 8 views: a realm I line cut through the ground seen from the rim and from inside the cleft; the same over sand and over
snow after 10 s; a realm II strike (the gold signature) mid-swing; the Sword's interface (both realms' buttons); a cut person or house;
a felled tree; a cut over water. Use the sessions' picture scripts where they exist (tools/tests/sword-*.js) and compare with their
pictures in notes/sword-*/. Also take one picture of the same normal view (no Sword) on port ${A.base_port} and ${A.branch_port} to
confirm nothing changed when the Sword is not used. Read every picture: jagged or crumbling rims, seams between tiles, faces floating
or missing, z-fighting, effects that hide the cut, effects too faint to read on a phone, colours that clash. Report each visible
problem with its picture path; say plainly what looks good.` },
]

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

const only = Array.isArray(A.only) && A.only.length ? A.only : LENSES.map(L => L.key)
const chosen = LENSES.filter(L => only.includes(L.key))
log(`sword review: lenses ${chosen.map(L => L.key).join(', ')}`)

const results = await pipeline(chosen,
  L => agent(`${CTX}\nYOUR SCRATCH DIRECTORY: ${SCR}/${L.key} (create it).\n\n${L.prompt}\n\nReturn findings (only real defects, each with a concrete failing case), the checks you ran, and a short summary.`,
    { label: `review:sword:${L.key}`, phase: 'Review', schema: FINDINGS }),
  async (r, L) => {
    if (!r) return { lens: L.key, review: null, verdicts: [] }
    if (!r.findings.length) return { lens: L.key, review: r, verdicts: [] }
    const v = await agent(`${CTX}\nYOUR SCRATCH DIRECTORY: ${SCR}/verify-${L.key} (create it). Do not run browsers; you may read the pictures and outputs cited.\n\nYou are a SCEPTIC. The ${L.key} reviewer reported the findings below on the combined Sword. For EACH, check it yourself in the code (and the cited pictures or command output): is it real, is it caused by this branch (not already present at ${A.base_sha}), is the failing case right, is the severity fair (blocker: breaks play or the phone's limits; major: the owner would notice in play or it costs real phone time; minor: the rest), is the fix right and minimal? Default to refuted=true when you cannot confirm it.\n\nFINDINGS:\n${JSON.stringify(r.findings, null, 1)}`,
      { label: `verify:sword:${L.key}`, phase: 'Verify', schema: VERD })
    return { lens: L.key, review: r, verdicts: v ? v.verdicts : [] }
  })

const confirmed = [], refuted = [], checks = []
for (const res of results.filter(Boolean)) {
  const byId = new Map(res.verdicts.map(v => [v.id, v]))
  checks.push({ lens: res.lens, summary: res.review ? res.review.summary : 'no result', checks_run: res.review ? res.review.checks_run : [] })
  if (!res.review) continue
  for (const f of res.review.findings) {
    const v = byId.get(f.id)
    if (v && v.refuted) refuted.push({ id: f.id, lens: res.lens, title: f.title, reason: v.reason })
    else confirmed.push({ ...f, lens: res.lens, severity: v ? v.severity : f.severity, fix: v && v.fix ? v.fix : f.fix, sceptic: v ? v.reason : 'not verified' })
  }
}
const rank = { blocker: 0, major: 1, minor: 2 }
confirmed.sort((a, b) => rank[a.severity] - rank[b.severity])
return {
  branch: A.branch, head: A.head, lenses: chosen.map(L => L.key),
  verdict: confirmed.some(f => f.severity !== 'minor') ? 'fix-first' : 'merge',
  confirmed, refuted, checks,
}
