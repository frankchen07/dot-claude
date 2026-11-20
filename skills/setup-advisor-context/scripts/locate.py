#!/usr/bin/env python3
"""Find where phrases occur in a cited source, to re-anchor line numbers before citing.

Usage: python3 scripts/locate.py KEY "phrase" ["more phrases" ...]
         Prints the line (and chapter, if configured) of up to 8 hits per phrase.
       python3 scripts/locate.py --verify FILE [...]
         Checks every citation that sits right next to a quoted phrase, either
         `[KEY chN Lx-y] "anchor phrase"` or `"anchor phrase" [KEY chN Lx-y]`:
         the phrase must occur in the cited lines (+-2). Misses print where the
         phrase really is. Exit 1 on any miss.
Matching ignores case, whitespace runs, quote marks, */_ emphasis and curly dashes;
"..." or "…" in a phrase matches any gap. A phrase hard-wrapped
across lines is found by --verify but not by lookup; search a shorter piece of it.
Reads scripts/sources.json (same config as check_citations.py).
"""
import json
import re
import sys
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CONFIG = json.loads((Path(__file__).resolve().parent / "sources.json").read_text(encoding="utf-8"))
SOURCES = CONFIG.get("sources", {})
CITE = r"\[(?P<key>[A-Z][A-Z0-9-]*)(?: ch\d+)? L(?P<a>\d+)(?:-(?P<b>\d+))?\]"
QUOTE = r"[\"“](?P<q>[^\"”\n]{4,})[\"”]"
# a citation and a quoted phrase count as a pair only when adjacent, in either order
ANCHORS = (re.compile(CITE + r"\s*" + QUOTE), re.compile(QUOTE + r"\s*" + CITE))
INLINE_CODE = re.compile(r"`[^`]*`")
SLACK = 2


def norm(s):
    s = unicodedata.normalize("NFKC", s)
    for a, b in (("’", "'"), ("‘", "'"), ("“", '"'), ("”", '"'), ("–", "-"), ("—", "-")):
        s = s.replace(a, b)
    s = re.sub(r"[\"*_]", "", s)  # quote marks and markdown emphasis don't count
    return re.sub(r"\s+", " ", s).strip().lower()


def contains(hay, phrase):
    """phrase in hay, where an ellipsis in the phrase matches any gap (parts in order)."""
    pos = 0
    for part in filter(None, (x.strip() for x in re.split(r"…|\.\.\.", norm(phrase)))):
        pos = hay.find(part, pos)
        if pos < 0:
            return False
        pos += len(part)
    return True


def load(key, cache={}):
    if key not in cache:
        src = SOURCES[key]
        lines = (ROOT / src["file"]).read_text(encoding="utf-8").splitlines()
        chapters = {int(c): s for c, s in src.get("chapters", {}).items()}
        cache[key] = (lines, src.get("first", 1), src.get("last") or len(lines), chapters)
    return cache[key]


def find(key, phrase):
    lines, first, last, chapters = load(key)
    hits = []
    for i in range(first - 1, last):
        if contains(norm(lines[i]), phrase):
            n = i + 1
            ch = max([c for c, s in chapters.items() if s <= n], default=None)
            hits.append(f"ch{ch} L{n}" if ch else f"L{n}")
    return hits


def verify(paths):
    total = ok = 0
    for path in paths:
        for lineno, row in enumerate(Path(path).read_text(encoding="utf-8").splitlines(), 1):
            text = INLINE_CODE.sub("", row)
            for m in (m for rx in ANCHORS for m in rx.finditer(text)):
                key, a, b, phrase = m["key"], m["a"], m["b"], m["q"]
                total += 1
                if key not in SOURCES:
                    print(f"{path}:{lineno}: unknown key {key!r}")
                    continue
                lines = load(key)[0]
                a, b = int(a), int(b or a)
                if contains(norm(" ".join(lines[max(0, a - 1 - SLACK):b + SLACK])), phrase):
                    ok += 1
                    continue
                hits = find(key, phrase)
                where = f"found at {', '.join(hits[:4])}" if hits else f"not found anywhere in {key}"
                print(f"{path}:{lineno}: [{key} L{a}-{b}] {phrase[:60]!r} -> {where}")
    print(f"{ok}/{total} anchors verified")
    return 0 if ok == total else 1


def main(argv):
    if argv[:1] == ["--verify"] and argv[1:]:
        return verify(argv[1:])
    if len(argv) < 2 or argv[0] not in SOURCES:
        print(__doc__.strip())
        print("keys:", ", ".join(SOURCES) or "(none configured)")
        return 2
    for phrase in argv[1:]:
        print(f"{phrase[:60]!r}: {', '.join(find(argv[0], phrase)[:8]) or 'NOT FOUND'}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
