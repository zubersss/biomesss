#!/usr/bin/env bash
# Publishes the committed contents of docs/ as the root of the gh-pages branch (the owner's one link).
# The owner approved pushing to gh-pages for publishing on 2026-11-30.
# Usage: tools/publish.sh   (commit your changes first; it publishes HEAD:docs)
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
if ! git diff --quiet HEAD -- docs; then echo "docs/ has uncommitted changes: commit first" >&2; exit 1; fi
tree=$(git rev-parse HEAD:docs)
parent=""
if git fetch -q origin gh-pages 2>/dev/null; then parent=$(git rev-parse FETCH_HEAD); fi
if [ -n "$parent" ] && [ "$(git rev-parse "$parent^{tree}")" = "$tree" ]; then echo "gh-pages is already up to date"; exit 0; fi
msg="Publish $(git rev-parse --short HEAD): $(git log -1 --format=%s)"
commit=$(git commit-tree "$tree" ${parent:+-p "$parent"} -m "$msg")
for i in 1 2 3 4; do
  if git push -q origin "$commit:refs/heads/gh-pages"; then echo "published $commit"; exit 0; fi
  sleep $((i * 3))
done
echo "push to gh-pages failed" >&2; exit 1
