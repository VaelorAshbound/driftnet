#!/usr/bin/env bash
# GitHub Actions security: zizmor, medium and above block (CONSTRAINTS.md,
# "Security"). Online audits (impostor commits, known-vulnerable actions)
# need a token: CI runs this as its own step with the read-only
# GITHUB_TOKEN as GH_TOKEN, so nothing else in CI (Lighthouse, Chrome,
# their dependencies) sees it (DN-6 security review). Without a token
# (check:full via security.sh, laptops) it runs offline.
# Exit 0: clean. 1: findings. 2: zizmor could not run.
set -uo pipefail
cd "$(git rev-parse --show-toplevel)" || exit 2
mode=(--offline)
[ -n "${GH_TOKEN:-}" ] && mode=()
uvx zizmor@1.33.1 "${mode[@]}" --min-severity medium --no-progress .github
case $? in
  0) exit 0 ;;
  1[0-4]) exit 1 ;;
  *) echo "zizmor could not run" >&2; exit 2 ;;
esac
