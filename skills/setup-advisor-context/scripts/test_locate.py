#!/usr/bin/env python3
"""Tests for locate.py (lookup and --verify) against a throwaway fixture. Run: python3 test_locate.py"""
import json
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
BOOK = [f"filler line {i}" for i in range(1, 41)]
BOOK[9] = "Cut every loss at seven to eight percent"   # L10
BOOK[19] = "Buy only when the market is in a confirmed"  # L20, wrapped onto L21
BOOK[20] = "uptrend with volume rising"
BOOK[29] = "It\u2019s no good having a \u201cmental stop\u201d if you ignore it"  # L30
BOOK[34] = "Netflix 27W 31/3 3T was the classic"  # L35


def make_project():
    root = Path(tempfile.mkdtemp())
    (root / "scripts").mkdir()
    (root / "references").mkdir()
    shutil.copy(HERE / "locate.py", root / "scripts")
    (root / "references" / "book.txt").write_text("\n".join(BOOK) + "\n")
    (root / "scripts" / "sources.json").write_text(json.dumps(
        {"sources": {"BK": {"file": "references/book.txt", "first": 1, "last": None, "chapters": {"1": 1, "2": 15}}}}))
    return root


def run(root, *args):
    r = subprocess.run([sys.executable, str(root / "scripts" / "locate.py"), *args],
                       capture_output=True, text=True, cwd=root)
    return r.returncode, r.stdout + r.stderr


def main():
    root = make_project()
    fails = 0

    def expect(name, ok, out):
        nonlocal fails
        fails += not ok
        print("PASS" if ok else "FAIL", name, "|", " / ".join(out.strip().splitlines()[-2:]))

    code, out = run(root, "BK", "seven to EIGHT percent")
    expect("lookup finds line and chapter", code == 0 and "ch1 L10" in out, out)
    code, out = run(root, "BK", "not in the book")
    expect("lookup reports NOT FOUND", "NOT FOUND" in out, out)

    ex = root / "extract.md"
    ex.write_text(
        '- Loss cap [BK ch1 L10] "cut every loss at seven"\n'
        '- Regime [BK ch2 L20-21] “confirmed uptrend with volume”\n'
        '- No anchor here [BK L5]\n'
        '- Inline code ignored `[BK L1] "nothing like this"`\n')
    code, out = run(root, "--verify", str(ex))
    expect("verify passes good anchors (incl. wrapped, curly quotes)", code == 0 and "2/2 anchors verified" in out, out)

    ex.write_text('- Quote first "cut every loss at seven" [BK ch1 L10]\n'
                  '- Neighbours [BK L30] says x; "cut every loss" [BK L10] says y\n'
                  '- Unpaired: [BK L30] then prose, later "a quote with no citation"\n')
    code, out = run(root, "--verify", str(ex))
    expect("quote-before-cite verified; only adjacent pairs count", code == 0 and "2/2 anchors verified" in out, out)

    ex.write_text('- Inner quotes in source "no good having a mental stop" [BK L30]\n'
                  '- Ellipsis elides "27W \u2026 3T" [BK L35] and "Netflix ... classic" [BK L35]\n')
    code, out = run(root, "--verify", str(ex))
    expect("ignores quote marks in source; ellipsis matches gap", code == 0 and "3/3 anchors verified" in out, out)

    ex.write_text('- Drifted [BK ch2 L24-26] "cut every loss at seven"\n'
                  '- Invented [BK L5] "always buy the dip"\n'
                  '- Unknown key [ZZ L5] "cut every loss"\n')
    code, out = run(root, "--verify", str(ex))
    expect("verify fails on drift/invented/unknown", code == 1 and "0/3 anchors verified" in out, out)
    expect("verify suggests the real line for drift", "found at ch1 L10" in out, out)
    expect("verify says NOT FOUND for invented quote", "not found anywhere in BK" in out, out)
    expect("verify flags unknown key", "unknown key 'ZZ'" in out, out)

    shutil.rmtree(root)
    print("FAILURES:", fails)
    return 1 if fails else 0


if __name__ == "__main__":
    sys.exit(main())
