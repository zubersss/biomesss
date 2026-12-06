#!/usr/bin/env bash
# Publishes a built dist folder as a TEST COPY at https://zubersss.github.io/biomesss/<name>/ on gh-pages, leaving the
# root (the owner's main link) and the other test copies as they are. tools/publish.sh keeps the test copies too.
# Usage: tools/publish-preview.sh <name> <dist-dir>       (e.g. sword ../wt-sword/dist, built with node tools/build.mjs)
#        tools/publish-preview.sh --remove <name>
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
gitdir="$(cd "$(git rev-parse --git-common-dir)" && pwd)"
rm_only=0; if [ "${1:-}" = "--remove" ]; then rm_only=1; shift; fi
name="${1:-}"; dir="${2:-}"
case "$name" in ''|*/*|.*|probe|*' '*) echo "bad name: '$name'" >&2; exit 1;; esac
git fetch -q origin gh-pages; parent=$(git rev-parse FETCH_HEAD)
idx="$(mktemp -u)"
GIT_INDEX_FILE="$idx" git read-tree "$parent"
GIT_INDEX_FILE="$idx" git rm -r -q --cached --ignore-unmatch -- "$name"
what="removed"
if [ $rm_only = 0 ]; then
  [ -f "$dir/index.html" ] || { echo "no index.html in '$dir'" >&2; exit 1; }
  sidx="$(mktemp -u)"
  sub=$(cd "$dir" && GIT_INDEX_FILE="$sidx" git --git-dir="$gitdir" --work-tree=. add -A -f . && GIT_INDEX_FILE="$sidx" git --git-dir="$gitdir" write-tree)
  rm -f "$sidx"
  GIT_INDEX_FILE="$idx" git read-tree --prefix="$name/" "$sub"
  what="$(cat "$dir/version.json" 2>/dev/null | tr -d '\n' | cut -c1-120)"
fi
tree=$(GIT_INDEX_FILE="$idx" git write-tree); rm -f "$idx"
if [ "$(git rev-parse "$parent^{tree}")" = "$tree" ]; then echo "gh-pages is already up to date"; exit 0; fi
msg="Test copy $name/: $what"
commit=$(git commit-tree "$tree" -p "$parent" -m "$msg")
for i in 1 2 3 4; do
  if git push -q origin "$commit:refs/heads/gh-pages" 2>/dev/null; then echo "published: $msg"; exit 0; fi
  sleep $((i * 3))
done
echo "push to gh-pages failed" >&2; exit 1
