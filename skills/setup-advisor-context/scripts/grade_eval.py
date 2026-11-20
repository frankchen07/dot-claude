#!/usr/bin/env python3
"""Summarize headless eval runs (stream-json from run_eval.sh) for grading.

Usage: python3 grade_eval.py [--eval-file NAME] RUN.jsonl [...]
  --eval-file  basename of the eval/answer-key file (default: advisor-evaluation.md)

Per run prints: model, every tool call, LEAKAGE, cost/turns/error, and the final answer.
LEAKAGE counts eval-file content the advisor saw: any non-Glob tool call aimed at the
eval file (Read, or Grep with path= it), plus "<eval-file>:" / "<eval-file>:<line>:" hits
inside tool results (Grep output). A bare filename in a Glob listing and an exclusion
glob ("!**/<eval-file>") are harmless and not counted. Any leakage > 0 means the run is
contaminated: discard it and rerun, however good the answer looks.
A run with no final result event (crashed, cut off, empty) counts as errored.
Exit status is 1 if any run leaked or errored.
"""
import json
import re
import sys


def text_of(content):
    if isinstance(content, str):
        return content
    return "\n".join(c.get("text", "") for c in content or [] if isinstance(c, dict))


def grade(path, eval_file):
    hit = re.compile(re.escape(eval_file) + r"(?:[:-]\d+)?[:-]")
    leaks, bad, finished = [], False, False
    print("=====", path.rsplit("/", 1)[-1])
    with open(path, encoding="utf-8") as f:
        for line in f:
            try:
                e = json.loads(line)
            except json.JSONDecodeError:
                continue
            t = e.get("type")
            if t == "system" and e.get("subtype") == "init":
                print("model:", e.get("model"))
            elif t == "assistant":
                for c in e["message"]["content"]:
                    if c.get("type") == "tool_use":
                        args = json.dumps(c["input"])
                        print("TOOL", c["name"], args[:160])
                        aimed = [v for k, v in c["input"].items() if k in ("file_path", "path")
                                 and isinstance(v, str) and v.endswith(eval_file)]
                        if aimed and c["name"] != "Glob":
                            leaks.append(f"{c['name']} of eval file")
            elif t == "user":
                for c in e.get("message", {}).get("content", []):
                    if isinstance(c, dict) and c.get("type") == "tool_result":
                        n = len(hit.findall(text_of(c.get("content"))))
                        if n:
                            leaks.append(f"{n} eval lines in tool result")
            elif t == "result":
                finished, bad = True, bool(e.get("is_error"))
                print("RESULT cost", e.get("total_cost_usd"), "turns", e.get("num_turns"), "error", bad)
                print(e.get("result", ""))
    if not finished:
        bad = True
        print("NO RESULT EVENT: run crashed or was cut off; see the .err file")
    print("LEAKAGE:", "; ".join(leaks) if leaks else 0)
    return bool(leaks) or bad


def main(argv):
    eval_file = "advisor-evaluation.md"
    if argv[:1] == ["--eval-file"]:
        eval_file, argv = argv[1], argv[2:]
    if not argv:
        print(__doc__.strip())
        return 2
    failed = [p for p in argv if grade(p, eval_file)]
    print(f"\n{len(argv)} runs, {len(failed)} leaked or errored", *failed, sep="\n" if failed else "")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
