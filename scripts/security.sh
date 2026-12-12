#!/usr/bin/env bash
# Security checks (CONSTRAINTS.md, "Security"), run in CI by check:full.
# Any scanner that fails to run fails this script: an unreadable scan is
# never a clean one. Needs gitleaks, osv-scanner and semgrep on PATH.
set -uo pipefail
cd "$(git rev-parse --show-toplevel)" || exit 2
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
status=0

echo "== secrets: gitleaks, every commit (values redacted)"
gitleaks git --redact --no-banner --log-level warn . || status=1

echo "== dependencies: osv-scanner on pnpm-lock.yaml"
osv-scanner scan source --lockfile pnpm-lock.yaml --format json \
  >"$out/osv.json" 2>"$out/osv.log"
case $? in
  0 | 1) node scripts/quality-gate.ts osv "$out/osv.json" || status=1 ;;
  *) cat "$out/osv.log" >&2; echo "osv-scanner could not run" >&2; exit 2 ;;
esac

echo "== code: Semgrep (registry default, TypeScript, React + .semgrep/)"
if semgrep scan --metrics=off --quiet --json --output "$out/semgrep.json" \
  --config p/default --config p/typescript --config p/react \
  --config .semgrep/ src scripts test; then
  node scripts/quality-gate.ts semgrep "$out/semgrep.json" || status=1
else
  echo "semgrep could not run" >&2
  exit 2
fi

echo "== workflows and Dependabot: zizmor (GitHub Actions security, medium and above block)"
# Online audits (impostor commits, known-vulnerable actions) need a token;
# CI passes its read-only GITHUB_TOKEN as GH_TOKEN.
mode=(--offline)
[ -n "${GH_TOKEN:-}" ] && mode=()
uvx zizmor@1.33.1 "${mode[@]}" --min-severity medium --no-progress .github
case $? in
  0) ;;
  1[0-4]) status=1 ;;
  *) echo "zizmor could not run" >&2; exit 2 ;;
esac

exit "$status"
