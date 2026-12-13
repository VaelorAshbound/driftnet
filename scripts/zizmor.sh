#!/usr/bin/env bash
# GitHub Actions security: zizmor, medium and above block (CONSTRAINTS.md,
# "Security"). Online audits (impostor commits, known-vulnerable actions)
# need a token: CI runs `scripts/zizmor.sh --online` as its own job with the
# read-only GITHUB_TOKEN as GH_TOKEN, where nothing from check:full
# (Lighthouse, Chrome, their dependencies) runs (DN-6 security review).
# Without --online it always runs offline (check:full via security.sh).
# Exit 0: clean. 1: findings. 2: zizmor could not run (or --online with no
# token: an online audit never quietly turns offline).
set -uo pipefail
cd "$(git rev-parse --show-toplevel)" || exit 2
mode=(--offline)
if [ "${1:-}" = --online ]; then
  [ -n "${GH_TOKEN:-}" ] || { echo "zizmor --online needs GH_TOKEN" >&2; exit 2; }
  mode=()
fi
uvx zizmor@1.33.1 "${mode[@]}" --min-severity medium --no-progress .github
case $? in
  0) exit 0 ;;
  1[0-4]) exit 1 ;;
  *) echo "zizmor could not run" >&2; exit 2 ;;
esac
