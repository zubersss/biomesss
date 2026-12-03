#!/usr/bin/env python3
# render-plan.py <workflow output json> <round> <sha> > PLAN-R<round>.md
# Turns a round-plan workflow result ({plan, draft, critique, verified}) into the plan file the sessions read.
import json, sys

src, rnd, sha = sys.argv[1], sys.argv[2], sys.argv[3]
d = json.load(open(src))
r = d.get('result', d)
if isinstance(r, str):
    r = json.loads(r)
plan, ver = r['plan'], r.get('verified') or []
if r.get('verifiedFile'):
    ver = json.load(open(r['verifiedFile'])) + ver
crits = r.get('critiques') or ([r['critique']] if r.get('critique') else [])
ledger = (r.get('ledger') or {}).get('items') or []
out = []
w = out.append
w(f'# Plan for round {rnd} (from build at {sha})\n')
w('Made by the round-plan workflow (`tools/workflows/round-plan.js`): a sceptic per audit lens checked the auditors\' findings,')
w('a judge merged them into one ledger (from round 3), then planner(s) -> critic(s) -> final. Each package is worked by its own cloud session on branch `ccr-b27f577a-uc4k9k-<name>`,')
w('reviewed adversarially by a reviewer session and merged by the coordinator in the merge order. The audit itself is in')
w(f'`AUDIT-R{rnd}.md`.\n')
w('**Merge order:** ' + ' -> '.join(plan['merge_order']) + '\n')
w('## Why this split\n')
w(plan['rationale'].strip() + '\n')
for p in plan['packages']:
    w(f"## Package `{p['name']}` ({p['kind']}, size {p['size']})\n")
    w(f"**Goal.** {p['goal']}\n")
    w(f"**Findings:** {', '.join(p['finding_ids'])}  ")
    w(f"**Depends on (merge order):** {', '.join(p['depends_on']) or 'none'}\n")
    w('**Tasks**\n')
    for i, t in enumerate(p['tasks'], 1):
        w(f'{i}. {t}')
    w('\n**Files owned**\n')
    for f in p['files_owned']:
        w(f'- {f}')
    w('\n**Must not touch**\n')
    for f in p['must_not_touch']:
        w(f'- {f}')
    w(f"\n**Interfaces.** {p['interfaces']}\n")
    w('**Acceptance**\n')
    for a in p['acceptance']:
        w(f'- {a}')
    w(f"\n**Expected gain.** {p['expected_gain']}\n")
    w(f"**Risks.** {p['risks']}\n")
w('## Deferred\n')
for x in plan['deferred']:
    w(f"- {x['id']}: {x['why']}")
w('\n## The critics\' reviews of the draft (addressed in the final plan above)\n')
for crit in crits:
    for k in ('issues', 'missing_findings', 'overlaps'):
        for x in crit.get(k, []):
            w(f'- ({k}) {x}')
    if crit.get('verdict'):
        w(f"\nVerdict: {crit['verdict']}\n")
if ledger:
    w('## The judge\'s ledger (findings merged across lenses)\n')
    for x in ledger:
        w(f"- **{', '.join(x['ids'])}** [{x['status']}, {x['severity']}, {x['kind']}] {x['title']}. {x['ruling']}"
          + (f" Fix: {x['best_fix']}. Gain: {x['phone_gain']}" if x['status'] != 'refuted' else ''))
    w('')
w('## The sceptics\' verdicts on the audit\n')
for v in ver:
    w(f"### Lens `{v['lens']}`\n")
    w(v.get('summary', '').strip() + '\n')
    for x in v.get('verdicts', []):
        tag = 'REFUTED' if x['refuted'] else x['severity']
        w(f"- **{x['id']}** [{tag}] {x['reason']}" + (f" Better fix: {x['better_fix']}" if x.get('better_fix') and not x['refuted'] else '') + (f" Gain: {x['phone_gain']}" if not x['refuted'] else ''))
    w('')
print('\n'.join(out))
