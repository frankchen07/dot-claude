#!/usr/bin/env python3
"""Tests for check_citations.py against a throwaway fixture project. Run: python3 test_check_citations.py"""
import json
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
CONFIG = {
    "sources": {
        "BK": {"file": "references/book.txt", "first": 1, "last": 60, "chapters": {"1": 5, "2": 30}},
        "BK-B": {"file": "references/book.txt", "first": 61, "last": None, "chapters": {}},
        "CHAT": {"file": "sources/chat.md", "first": 1, "last": None, "chapters": {}},
    },
    "pdfs": {"NOTES": {"file": "references/notes.pdf", "pages": 27}},
    "check": ["AGENTS.md", "context/*.md"],
}


def make_project():
    root = Path(tempfile.mkdtemp())
    (root / "scripts").mkdir()
    shutil.copy(HERE / "check_citations.py", root / "scripts")
    (root / "scripts" / "sources.json").write_text(json.dumps(CONFIG))
    for d in ("references", "sources", "context"):
        (root / d).mkdir()
    (root / "references" / "book.txt").write_text("line\n" * 100)
    (root / "sources" / "chat.md").write_text("msg\n" * 10)
    (root / "references" / "notes.pdf").write_bytes(b"%PDF-1.4")
    (root / "AGENTS.md").write_text("[BK ch1 L5-10]\n")
    (root / "context" / "a.md").write_text("[NOTES p.3]\n")
    return root


def run(root, *args):
    r = subprocess.run([sys.executable, str(root / "scripts" / "check_citations.py"), *args],
                       capture_output=True, text=True, cwd=root)
    return r.returncode, r.stdout + r.stderr


def check_text(root, text):
    f = root / "answer.md"
    f.write_text(text)
    return run(root, str(f))


CASES = [
    ("valid chapter cite", "x [BK ch2 L30-40] y", 0),
    ("valid no chapter", "[BK L3]", 0),
    ("valid second key in same file", "[BK-B L61-99]", 0),
    ("valid source outside references/", "[CHAT L1-10]", 0),
    ("valid pdf page range", "[NOTES p.2-4]", 0),
    ("outside key bounds", "[BK-B L10-20]", 1),
    ("wrong chapter", "[BK ch1 L30-40]", 1),
    ("past EOF", "[CHAT L11]", 1),
    ("reversed range", "[BK L20-10]", 1),
    ("pdf page past end", "[NOTES p.28]", 1),
    ("line cite on pdf key", "[NOTES L3]", 1),
    ("page cite on text key", "[BK p.3]", 1),
    ("nonexistent chapter", "[BK ch9 L5]", 1),
    ("unknown key", "[XYZ L10]", 1),
    ("lookalike key", "[BK-C ch1 L5]", 1),
    ("malformed known key", "[BK chapter 2 line 30]", 1),
    ("bare known key", "[NOTES]", 1),
    ("typo'd key in a known family, odd locator", "[BK-C pg 40]", 1),
    ("markdown link and tag ignored", "see [the doc](x.md) and [S] tag", 0),
    ("format example in inline code ignored", "use `[KEY chN Lstart-end]` like this", 0),
    ("bad cite outside code still caught", "`ok` then [CHAT L99]", 1),
]


def main():
    root = make_project()
    fails = 0

    def expect(name, got, want, out):
        nonlocal fails
        ok = got == want
        fails += not ok
        print("PASS" if ok else "FAIL", name, "->", got, (out.strip().splitlines() or [""])[-1])

    for name, text, want in CASES:
        code, out = check_text(root, text)
        expect(name, code, want, out)
    code, out = run(root)
    expect("defaults from sources.json pass", code, 0, out)
    expect("defaults count both files", "2 citations checked" in out, True, out)
    code, out = run(root, str(root / "nope.md"))
    expect("missing input file errors", code, 1, out)
    cfg = json.loads((root / "scripts" / "sources.json").read_text())
    cfg["check"] = ["AGENTS.md", "context/missing-*.md"]
    (root / "scripts" / "sources.json").write_text(json.dumps(cfg))
    code, out = run(root)
    expect("default glob matching nothing errors", code == 1 and "no files match" in out, True, out)
    del cfg["check"]
    (root / "scripts" / "sources.json").write_text(json.dumps(cfg))
    code, out = run(root)
    expect("no files and no check list errors", code, 1, out)
    bad = dict(cfg, sources=dict(cfg["sources"], bk_lower={"file": "references/book.txt"}))
    (root / "scripts" / "sources.json").write_text(json.dumps(bad))
    code, out = check_text(root, "[BK L3]")
    expect("invalid key name in config errors", code == 1 and "bk_lower" in out, True, out)
    (root / "scripts" / "sources.json").write_text(json.dumps(cfg))
    (root / "sources" / "chat.md").unlink()
    code, out = check_text(root, "[CHAT L1]")
    expect("missing source file errors", code, 1, out)
    (root / "references" / "notes.pdf").unlink()
    code, out = check_text(root, "[NOTES p.1]")
    expect("missing pdf errors", code, 1, out)
    shutil.rmtree(root)
    print("FAILURES:", fails)
    return 1 if fails else 0


if __name__ == "__main__":
    sys.exit(main())
