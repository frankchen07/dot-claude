#!/usr/bin/env bash
# Is ~/.claude safe to carry to another computer? Read-only; run on both machines.
# Exit 1 on a hardcoded home path or a private path that is (or would be) tracked.
# Uncommitted or unpushed work is reported but doesn't fail.
set -uo pipefail

cd "$(git -C "$(dirname "$0")" rev-parse --show-toplevel)" || exit 1
fail=0

# 1. Hardcoded home directories. /Users/Shared is a system folder, not a home.
hits=$(git grep -nI --untracked -E '/(Users|home)/[A-Za-z0-9._-]+/' -- . \
  | grep -vE '/Users/Shared/' || true)
if [ -n "$hits" ]; then
  echo "FAIL hardcoded home paths (use ~ or \$HOME):"
  echo "$hits" | sed 's/^/  /'
  fail=1
fi

# 2. Machine-local and private paths: never tracked, and still ignored if created.
for p in plans projects agent-memory sessions .mcp.json settings.local.json; do
  tracked=$(git ls-files -- "$p")
  if [ -n "$tracked" ]; then
    echo "FAIL private path is tracked (git rm --cached it):"
    echo "$tracked" | sed 's/^/  /'
    fail=1
  fi
  probe=$p; [[ $p == *.json ]] || probe="$p/probe"
  if ! git check-ignore -q --no-index "$probe"; then
    echo "FAIL $p is not gitignored"
    fail=1
  fi
done

# 3. Work that hasn't reached the remote (warning only).
dirty=$(git status --porcelain)
[ -n "$dirty" ] && { echo "WARN uncommitted or untracked:"; echo "$dirty" | sed 's/^/  /'; }
if git rev-parse -q --verify '@{u}' >/dev/null; then
  ahead=$(git rev-list --count '@{u}..HEAD')
  [ "$ahead" -gt 0 ] && echo "WARN $ahead commit(s) not pushed"
else
  echo "WARN no upstream branch set"
fi

[ "$fail" = 0 ] && echo "OK portable: no hardcoded home paths, private paths untracked"
exit "$fail"
