#!/usr/bin/env bash
# Fails if any staged (pre-commit) or outgoing (pre-push) content matches private/denylist.txt.
# Usage: privacy-scan.sh staged | privacy-scan.sh range <rev-range> | privacy-scan.sh tree
set -euo pipefail
root=$(git rev-parse --show-toplevel)
list="$root/private/denylist.txt"
if [[ ! -f "$list" ]]; then
  echo "privacy-scan: $list is missing; refusing (fail closed)." >&2
  exit 1
fi
patterns=$(mktemp)
trap 'rm -f "$patterns"' EXIT
grep -vE '^\s*(#|$)' "$list" > "$patterns" || true
if [[ ! -s "$patterns" ]]; then
  echo "privacy-scan: denylist has no terms; refusing." >&2
  exit 1
fi
mode=${1:-staged}
case "$mode" in
  staged) content=$(git diff --cached -U0 --no-color | grep -E '^\+' || true)
          names=$(git diff --cached --name-only) ;;
  range)  content=$(git log -p --no-color "${2:?rev range}" | grep -E '^\+' || true)
          names=$(git log --format=%B --name-only "${2}") ;;
  tree)   content=$(git grep -I -h -e '' -- . ':!private' || true)
          names=$(git ls-files) ;;
  *) echo "usage: $0 staged|range <revs>|tree" >&2; exit 2 ;;
esac
hits=$(printf '%s\n%s\n' "$content" "$names" | grep -i -n -F -f "$patterns" || true)
if [[ -n "$hits" ]]; then
  echo "privacy-scan: blocked. Denylisted terms found (line numbers within the scanned text):" >&2
  printf '%s\n' "$hits" | cut -c1-160 >&2
  exit 1
fi
echo "privacy-scan: clean ($mode)."
