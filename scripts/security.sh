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
git -c core.quotePath=false ls-files -- ':(icase)*.ts' ':(icase)*.tsx' \
  ':(icase)*.[mc]ts' ':(icase)*.js' ':(icase)*.jsx' ':(icase)*.[mc]js' \
  >"$out/code.txt" || exit 2
if semgrep scan --metrics=off --quiet --json --output "$out/semgrep.json" \
  --config p/default --config p/typescript --config p/react \
  --config .semgrep/ .; then
  node scripts/quality-gate.ts semgrep "$out/semgrep.json" "$out/code.txt" || status=1
else
  echo "semgrep could not run" >&2
  exit 2
fi

echo "== workflows and Dependabot: zizmor (GitHub Actions security, medium and above block)"
# Offline here: CI runs the online audits as their own job, the only place
# third-party tooling gets the token (scripts/zizmor.sh --online).
scripts/zizmor.sh
case $? in
  0) ;;
  1) status=1 ;;
  *) exit 2 ;;
esac

exit "$status"
