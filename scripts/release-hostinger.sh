#!/usr/bin/env bash
# Build the website and publish only the built files to the "hostinger" branch.
# Usage (from a clean checkout):  npm run release:hostinger
set -euo pipefail
cd "$(dirname "$0")/.."
npm run build
src=$(git rev-parse --short HEAD)
tree=$(mktemp -d)
trap 'git worktree remove --force "$tree" 2>/dev/null; git branch -qD hostinger-build 2>/dev/null; true' EXIT
git fetch origin +refs/heads/hostinger:refs/remotes/origin/hostinger 2>/dev/null || true
if git rev-parse --verify -q origin/hostinger >/dev/null; then
  git worktree add --detach "$tree" origin/hostinger
else
  git worktree add --detach "$tree"
  git -C "$tree" checkout --orphan hostinger-build
fi
git -C "$tree" rm -rfq --ignore-unmatch . 
cp -R dist/. "$tree"/
git -C "$tree" add -A
if git -C "$tree" diff --cached --quiet; then echo "Nothing new to publish."; exit 0; fi
git -C "$tree" commit -qm "Build from $src" ${RELEASE_TRAILER:+-m "$RELEASE_TRAILER"}
git -C "$tree" push origin HEAD:refs/heads/hostinger
echo "Published to the hostinger branch."
