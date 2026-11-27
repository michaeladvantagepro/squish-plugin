#!/usr/bin/env bash
# Publish to the PRIVATE repo: push main to michaeladvantagepro/squish-plugin. With "Sync automatically" on, this push
# releases the plugin to the whole organization library. Creates the private repo on the first run.
# Target is pinned here, not taken from whichever GitHub account is active.
set -euo pipefail
REPO="michaeladvantagepro/squish-plugin"
REPO_URL="https://github.com/$REPO.git"
GH_USER="michaeladvantagepro"
cd "$(dirname "$0")/.."
[ "$(git rev-parse --abbrev-ref HEAD)" = "main" ] || { echo "Not on main; stopping."; exit 1; }
[ -z "$(git status --porcelain --untracked-files=no)" ] || { echo "Uncommitted changes; stopping."; exit 1; }
GHT="$(gh auth token --user "$GH_USER")"
export GHT
GH_TOKEN="$GHT" gh repo view "$REPO" >/dev/null 2>&1 || GH_TOKEN="$GHT" gh repo create "$REPO" --private
git -c credential.helper= -c credential.helper='!f(){ echo username=x-access-token; echo "password=$GHT"; };f' \
  push "$REPO_URL" main:main
git -c credential.helper= -c credential.helper='!f(){ echo username=x-access-token; echo "password=$GHT"; };f' \
  fetch -q "$REPO_URL" main:refs/remotes/origin/main
git status -sb | head -1
