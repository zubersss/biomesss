#!/usr/bin/env bash
# Builds the site and publishes dist/ as the root of the gh-pages branch (the owner's one link:
# https://zubersss.github.io/biomesss/). The owner approved pushing to gh-pages for publishing on 2026-11-30.
# Usage: tools/publish.sh   (commit your changes first, so the build number matches the commit)
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
if [ -n "$(git status --porcelain -- src site tools)" ]; then echo "uncommitted changes: commit first" >&2; exit 1; fi
node tools/build.mjs
export GIT_INDEX_FILE="$(mktemp -u)"
git --work-tree=dist add -A -f .
tree=$(git write-tree)
rm -f "$GIT_INDEX_FILE"; unset GIT_INDEX_FILE
parent=""
if git fetch -q origin gh-pages 2>/dev/null; then parent=$(git rev-parse FETCH_HEAD); fi
if [ -n "$parent" ] && [ "$(git rev-parse "$parent^{tree}")" = "$tree" ]; then echo "gh-pages is already up to date"; exit 0; fi
msg="Publish build $(git rev-list --count HEAD) ($(git rev-parse --short HEAD)): $(git log -1 --format=%s)"
commit=$(git commit-tree "$tree" ${parent:+-p "$parent"} -m "$msg")
for i in 1 2 3 4; do
  if git push -q origin "$commit:refs/heads/gh-pages" 2>/dev/null; then echo "published: $msg"; exit 0; fi
  sleep $((i * 3))
done
echo "push to gh-pages failed" >&2; exit 1
