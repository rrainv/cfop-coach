"""Letters to memorise and the check of what came back. The letters are memos of real scrambles, so the exercise has the
same pairs, repeats and odd endings as a solve."""
from __future__ import annotations

import random

from .bld import bld_cube, memo_for
from .cross import random_scramble

SIZES = (2, 4, 5, 6)                                # pairs; the other choice is "whole"


def pairs(letters: list[str]) -> list[str]:
    return ["".join(letters[i:i + 2]) for i in range(0, len(letters), 2)]


def build(size: int | str, buffers: dict, top: str, front: str, rng: random.Random) -> list[dict]:
    """``size`` pairs of edges, or a whole scramble: corners first, then edges, the order they are memorised in."""
    while True:
        m = memo_for(bld_cube(random_scramble(rng, 25), top, front), top, front, buffers=buffers)
        edges = [*m.edges, *(x for f in m.edge_fixes for x in f)]
        if size == "whole":
            return [{"kind": "corner", "letters": [*m.corners, *(x for f in m.corner_fixes for x in f)]}, {"kind": "edge", "letters": edges}]
        if len(edges) >= 2 * size:
            return [{"kind": "edge", "letters": edges[:2 * size]}]


def compare(want: list[str], got: list[str]) -> list[dict]:
    """What became of each pair: ``right``, ``turned`` (its letters swapped), ``moved`` (another pair of this memo that was
    not recalled in its own place), ``missing`` or ``wrong``."""
    want, got = [w.upper() for w in want], [g.strip().upper() for g in got]
    got = (got + [""] * len(want))[:len(want)]
    elsewhere = {w for w, g in zip(want, got) if w != g}
    out = []
    for w, g in zip(want, got):
        status = "right" if g == w else "missing" if not g else "turned" if g == w[::-1] else "moved" if g in elsewhere else "wrong"
        out.append({"pair": w, "got": g, "status": status})
    return out
