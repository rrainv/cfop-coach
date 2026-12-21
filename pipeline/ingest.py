"""Parse a saved SpeedCubeDB category page into raw case records.

The pages were fetched once for personal, local use (robots.txt: search=yes,
ai-train=no, use=reference). We only parse the saved HTML; nothing is redistributed.
"""
from __future__ import annotations

import html as _html
import re
from dataclasses import dataclass, field


@dataclass
class RawCase:
    name: str
    subgroup: str
    setup: str
    standard: str
    algs: dict[int, list[str]] = field(default_factory=dict)  # orientation tab -> algs
    tabs: dict[int, str] = field(default_factory=dict)


_BLOCK = re.compile(r'<div class="row singlealgorithm[^>]*?data-subgroup="([^"]*)" data-alg="([^"]*)"')
_SETUP = re.compile(r'<div class="setup-case[^>]*>\s*<div>setup:</div>(.*?)</div>', re.S)
_STD = re.compile(r'Standard Alg:</div>(.*?)</div>', re.S)
_ORI = re.compile(r"<div data-ori='(\d+)'>")
_TAB = re.compile(r"data-ori='(\d+)' href='#'><div class='subcatname'>([^<]*)<")
_ALG = re.compile(r'<div class="formatted-alg">(.*?)</div>', re.S)


def _clean(s: str) -> str:
    s = re.sub(r"<[^>]+>", " ", s)
    s = _html.unescape(s).replace("\u2019", "'").replace("’", "'")
    s = re.sub(r"[()]", " ", s)
    return re.sub(r"\s+", " ", s).strip()


def parse_page(text: str) -> list[RawCase]:
    starts = [(m.start(), m.group(1), m.group(2)) for m in _BLOCK.finditer(text)]
    cases: list[RawCase] = []
    for i, (pos, sub, name) in enumerate(starts):
        end = starts[i + 1][0] if i + 1 < len(starts) else len(text)
        blk = text[pos:end]
        setup = _SETUP.search(blk)
        std = _STD.search(blk)
        rc = RawCase(_html.unescape(name), _html.unescape(sub), _clean(setup.group(1)) if setup else "",
                     _clean(std.group(1)) if std else "")
        for tm in _TAB.finditer(blk):
            rc.tabs[int(tm.group(1))] = tm.group(2).strip()
        oris = list(_ORI.finditer(blk))
        if not oris:
            oris = [None]
        for j, om in enumerate(oris):
            ori = int(om.group(1)) if om else 0
            seg_end = oris[j + 1].start() if j + 1 < len(oris) else len(blk)
            seg = blk[(om.start() if om else 0):seg_end]
            algs = [_clean(a) for a in _ALG.findall(seg)]
            rc.algs.setdefault(ori, []).extend(a for a in algs if a)
        cases.append(rc)
    return cases
