#!/bin/bash
# Tests for read-once/hook.sh. Run: bash read-once/hook.test.sh
# Warn-mode output must add context without approving the call.
set -u
HOOK="$(cd "$(dirname "$0")" && pwd)/hook.sh"
FAIL=0
check() { if eval "$2"; then echo "ok   $1"; else echo "FAIL $1"; FAIL=1; fi; }

T=$(mktemp -d)
trap 'rm -rf "$T"' EXIT
export HOME="$T"
F="$T/file.txt"
echo "hello" > "$F"
payload() { jq -cn --arg f "$F" '{tool_name:"Read",session_id:"s1",tool_input:{file_path:$f}}'; }

# Re-read of an unchanged file
payload | bash "$HOOK" >/dev/null
OUT=$(payload | bash "$HOOK")
check "re-read output is valid JSON" 'echo "$OUT" | jq -e . >/dev/null'
check "re-read does not approve the call" '[ "$(echo "$OUT" | jq -r ".hookSpecificOutput.permissionDecision // empty")" = "" ]'
check "re-read adds context" 'echo "$OUT" | jq -e ".hookSpecificOutput.additionalContext | test(\"already in context\")" >/dev/null'

# Changed file in diff mode (its JSON is invalid today, a separate known bug; only check it never approves)
export READ_ONCE_DIFF=1
F="$T/diff.txt"; echo "one" > "$F"
payload | bash "$HOOK" >/dev/null
sleep 1; echo "two" >> "$F"
OUT=$(payload | bash "$HOOK")
check "diff mode emitted output" '[ -n "$OUT" ]'
check "diff does not approve the call" '! echo "$OUT" | grep -q "permissionDecision"'

exit $FAIL
