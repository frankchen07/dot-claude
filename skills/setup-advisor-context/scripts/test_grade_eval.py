#!/usr/bin/env python3
"""Tests for grade_eval.py with synthetic stream-json runs. Run: python3 test_grade_eval.py"""
import json
import subprocess
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
EV = "advisor-evaluation.md"


def tool(name, **inp):
    return {"type": "assistant", "message": {"content": [{"type": "tool_use", "name": name, "input": inp}]}}


def result_of(text):
    return {"type": "user", "message": {"content": [{"type": "tool_result", "content": text}]}}


DONE = {"type": "result", "is_error": False, "total_cost_usd": 0.1, "num_turns": 2, "result": "answer"}
RUNS = {
    "clean": ([tool("Grep", pattern="stop", glob=f"!**/{EV}"), result_of("context/risk.md:12:stop rule"),
               tool("Glob", pattern="context/*"), result_of(f"context/risk.md\ncontext/{EV}"), DONE], 0),
    "grep lines with numbers": ([tool("Grep", pattern="x"), result_of(f"context/{EV}:40:expected answer"), DONE], 1),
    "grep lines without numbers": ([tool("Grep", pattern="x", **{"-n": False}),
                                    result_of(f"context/{EV}:expected answer"), DONE], 1),
    "grep aimed at the eval file": ([tool("Grep", pattern="x", path=f"context/{EV}"), result_of("40:expected"), DONE], 1),
    "read of eval file": ([tool("Read", file_path=f"/p/context/{EV}"), result_of("..."), DONE], 1),
    "no result event (crashed)": ([tool("Grep", pattern="x"), result_of("ok")], 1),
    "empty file": ([], 1),
    "error result": ([dict(DONE, is_error=True)], 1),
}


def grade(events):
    f = Path(tempfile.mkdtemp()) / "run.jsonl"
    f.write_text("".join(json.dumps(e) + "\n" for e in events))
    r = subprocess.run([sys.executable, str(HERE / "grade_eval.py"), str(f)], capture_output=True, text=True)
    return r.returncode, r.stdout + r.stderr


def main():
    fails = 0
    for name, (events, want) in RUNS.items():
        code, out = grade(events)
        ok = code == want
        fails += not ok
        print("PASS" if ok else "FAIL", name, "->", code, [l for l in out.splitlines() if l.startswith(("LEAK", "RESULT", "NO RESULT"))])
    print("FAILURES:", fails)
    return 1 if fails else 0


if __name__ == "__main__":
    sys.exit(main())
