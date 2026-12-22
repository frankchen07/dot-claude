#!/usr/bin/env bash
# Does README.md mention every skill and agent? Read-only.
# Exit 1 and list the names when a skill dir or agent file has no `name` in the README.
set -uo pipefail

cd "$(git -C "$(dirname "$0")" rev-parse --show-toplevel)" || exit 1
missing=()
for d in skills/*/; do
  n=$(basename "$d"); [ "$n" = synced ] && continue
  grep -qF "\`$n\`" README.md || missing+=("skill $n")
done
for f in agents/*.md; do
  n=$(basename "$f" .md)
  grep -qF "\`$n\`" README.md || missing+=("agent $n")
done

[ ${#missing[@]} = 0 ] && { echo "OK README lists every skill and agent"; exit 0; }
echo "FAIL not in README.md:"
printf '  %s\n' "${missing[@]}"
exit 1
