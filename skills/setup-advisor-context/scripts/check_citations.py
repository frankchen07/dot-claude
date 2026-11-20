#!/usr/bin/env python3
"""Check source citations in an advisor's context files.

Catches fabricated or broken locators: unknown source keys, line ranges
outside the cited source, ranges outside the cited chapter, bad PDF pages,
missing files. It does NOT check that the cited lines say what the claim says.

Config: scripts/sources.json next to this file (paths relative to project root):
  {"sources": {"KEY": {"file": "references/x.txt", "first": 1, "last": null,
                       "chapters": {"1": 338, "2": 359}}},
   "pdfs":    {"KEY": {"file": "references/y.pdf", "pages": 27}},
   "check":   ["AGENTS.md", "context/*.md", "references/README.md"]}
  last=null means end of file; chapters map chapter number -> first body line.

Usage: python3 scripts/check_citations.py [files...]   (defaults to "check" globs)
Citation format: [KEY chN Lstart-end] (chN optional) or [KEY p.N] / [KEY p.N-M] for PDFs
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CONFIG = json.loads((Path(__file__).resolve().parent / "sources.json").read_text(encoding="utf-8"))
SOURCES = {k: (v["file"], v.get("first", 1), v.get("last"),
               {int(c): s for c, s in v.get("chapters", {}).items()})
           for k, v in CONFIG.get("sources", {}).items()}
PDFS = {k: (v["file"], v["pages"]) for k, v in CONFIG.get("pdfs", {}).items()}

BAD_KEYS = [k for k in [*SOURCES, *PDFS] if not re.fullmatch(r"[A-Z][A-Z0-9-]*", k)]
# key families: "MM" for MM-TLSMW and MM-TTLC, so a typo like [MM-TLSM pg 40] is still caught
FAMILIES = "|".join(sorted({re.escape(k.split("-")[0]) for k in [*SOURCES, *PDFS]}, key=len, reverse=True)) or "(?!)"
# known-family brackets (catches malformed/typo'd ones) or any KEY-looking locator (catches unknown keys)
CANDIDATE = re.compile(rf"\[(?:(?:{FAMILIES})[A-Z0-9-]*(?=[ \]])[^\]\n]*|[A-Z][A-Z0-9-]+ (?:ch\d+ )?(?:L\d|p\.)[^\]\n]*)\]")
LINE_CITE = re.compile(r"\[([A-Z][A-Z0-9-]*)(?: ch(\d+))? L(\d+)(?:-(\d+))?\]")
PAGE_CITE = re.compile(r"\[([A-Z][A-Z0-9-]*) p\.(\d+)(?:-(\d+))?\]")
INLINE_CODE = re.compile(r"`[^`]*`")  # format examples live in code spans


def line_count(name, cache={}):
    if name not in cache:
        with open(ROOT / name, encoding="utf-8") as f:
            cache[name] = sum(1 for _ in f)
    return cache[name]


def check(cite):
    m = PAGE_CITE.fullmatch(cite)
    if m:
        key, a, b = m[1], int(m[2]), int(m[3] or m[2])
        if key not in PDFS:
            return f"unknown PDF key {key!r}"
        name, pages = PDFS[key]
        if not (ROOT / name).exists():
            return f"source file not found: {name}"
        if not 1 <= a <= b <= pages:
            return f"page out of range ({key} has {pages} pages)"
        return None
    m = LINE_CITE.fullmatch(cite)
    if not m:
        return "malformed; expected [KEY chN Lstart-end] or [KEY p.N]"
    key, ch, a, b = m[1], m[2], int(m[3]), int(m[4] or m[3])
    if key not in SOURCES:
        return f"unknown source key {key!r}"
    name, first, last, chapters = SOURCES[key]
    if not (ROOT / name).exists():
        return f"source file not found: {name}"
    last = last or line_count(name)
    if a > b:
        return "reversed range"
    if not first <= a <= b <= last:
        return f"lines outside {key} (valid L{first}-{last})"
    if ch:
        ch = int(ch)
        if ch not in chapters:
            return f"{key} has no chapter {ch}"
        start = chapters[ch]
        end = min([s for s in chapters.values() if s > start], default=last + 1) - 1
        if not start <= a <= b <= end:
            return f"lines outside {key} ch{ch} (L{start}-{end})"
    return None


def main(argv):
    total = errors = 0
    if BAD_KEYS:
        print(f"sources.json: invalid key name(s) {BAD_KEYS}; use [A-Z][A-Z0-9-]*")
        return 1
    files = [Path(p) for p in argv]
    if not files:
        for pattern in CONFIG.get("check", []):
            matched = sorted(ROOT.glob(pattern))
            if not matched:
                errors += 1
                print(f"{pattern}: no files match")
            files += matched
        if not files and not errors:
            errors += 1
            print("nothing to check: pass files or set \"check\" in sources.json")
    for path in files:
        if not path.exists():
            errors += 1
            print(f"{path}: file not found")
            continue
        for lineno, text in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
            for cite in CANDIDATE.findall(INLINE_CODE.sub("", text)):
                total += 1
                err = check(cite)
                if err:
                    errors += 1
                    print(f"{path}:{lineno}: {cite} -> {err}")
    print(f"{total} citations checked, {errors} errors")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
