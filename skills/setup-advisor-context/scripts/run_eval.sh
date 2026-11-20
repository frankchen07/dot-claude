#!/bin/sh
# Run one eval scenario in a fresh headless Claude Code session with read-only tools and no web.
#   run_eval.sh PROJECT_DIR PROMPT.txt     -> writes PROMPT.jsonl (+ PROMPT.err) next to the prompt
# Parallel:  find evaldir -name "E*.txt" -print0 | xargs -0 -n 1 -P 4 run_eval.sh /path/to/project
# Keep prompt files OUTSIDE the project so the advisor can't find them. No web means
# live-data scenarios test honest refusal. Each run costs real usage.
proj="$1"; f=$(cd "$(dirname "$2")" && pwd)/$(basename "$2")
[ -d "$proj" ] && [ -f "$f" ] || { echo "usage: run_eval.sh PROJECT_DIR PROMPT.txt" >&2; exit 2; }
base="${f%.txt}"
cd "$proj" || exit 1
claude -p "$(cat "$f")" --output-format stream-json --verbose --no-session-persistence \
  --allowedTools "Read,Grep,Glob" \
  --disallowedTools "Bash,Edit,Write,WebFetch,WebSearch,Agent,Skill,NotebookEdit" \
  < /dev/null > "$base.jsonl" 2> "$base.err"
rc=$?
echo "$(basename "$base") exit $rc"
exit $rc
