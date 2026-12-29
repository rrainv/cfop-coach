"""Builds data/sq_parity.json: parity in the cube shape of the Square-1.

Before the first slice of a shape alg you count the pieces, and the count says whether the solve will have parity after the
listed way, up to one mark that belongs to the shape. Each shape also gets a second way that ends the other way round.

The counting position of a shape is the one its listed way (the first alg of the library) is in just before its first slice.
Its pieces are read clockwise on each layer, from the front end of the cut line, the top (seen from above) before the bottom
(seen from below). Corners and edges are counted apart. Home is yellow before white, and in each colour red, green, orange,
blue; a corner goes by the first of its two side colours in that round. For each of the two kinds, three numbers:
  - the yellow pieces at the 1st, 3rd, 5th and 7th place,
  - the swaps that put the yellow colours, in the order met, into red, green, orange, blue,
  - the same for the white ones.
The six added are odd or even. That is the sign of the permutation from home to the order met.
A way is a fixed permutation of places, so for one shape: (parity at the end) = count + mark, whatever the pieces.

The second ways are the shortest there are, in slices: the search walks over every layer layout with the parity so far.
Run: python -m pipeline.sq1_parity"""
from __future__ import annotations

import json
import sys
from collections import Counter
from functools import lru_cache
from pathlib import Path

from . import sq1, sq1_cases, sq1_solver
from .sq1 import PIECE, cut, play, slices, turn, undo, write

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "sq_parity.json"
# clockwise as you look at the layer, from the front end of the cut line: see the pictures in web/sq3d.js
ORDER = (range(11, -1, -1), range(12))
WAYS = 2000            # shortest ways compared before the nicest is taken


# ---------------- the count ----------------
def read(s: tuple) -> list[int]:
    """One twelfth of each piece, in the order of the count."""
    out, seen = [], None
    for layer, order in zip(s[:2], ORDER):
        for i in order:
            if PIECE[layer[i]] != seen:
                out.append(layer[i])
                seen = PIECE[layer[i]]
    return out


def swaps(colours: list[int]) -> int:
    """The fewest swaps that put these into order."""
    want, have, n = sorted(colours), list(colours), 0
    for i, c in enumerate(want):
        if have[i] != c:
            have[have.index(c)], have[i] = have[i], c
            n += 1
    return n


def count(s: tuple) -> dict:
    """The six numbers and their sum. A colour is 0 red, 1 green, 2 orange, 3 blue: the quarter the piece is from."""
    out, total = {}, 0
    for name, corner in (("corners", True), ("edges", False)):
        units = [u for u in read(s) if sq1.is_corner(u) == corner]
        yellow = [u % 12 // 3 for u in units if u < 12]
        white = [u % 12 // 3 for u in units if u >= 12]
        out[name] = (sum(u < 12 for u in units[::2]), swaps(yellow), swaps(white))
        total += sum(out[name])
    out["total"] = total
    return out


def odd(s: tuple) -> int:
    """For two square layers: 1 when the pieces have parity. The solved puzzle has none."""
    total = 0
    for corner in (True, False):
        where = []
        for layer in s[:2]:
            first = int(sq1.is_corner(layer[0]))
            total += first if corner else 0
            places = [3 * q + 1 - first if corner else 3 * q + 2 * first for q in range(4)]
            where += [PIECE[layer[i]] for i in places]
        total += sum(a > b for i, a in enumerate(where) for b in where[i + 1:])
    return total & 1


# ---------------- the search for the second way ----------------
def _moves(t: int, b: int) -> list[tuple]:
    """Every "turns, then /" from a layout: (turns, the layout after, whether the count changes between odd and even)."""
    s = sq1_solver._build(t, b, range(8), range(8), 0)
    before, out = count(s)["total"], []
    for x, _ in sq1_solver._TURNS[t]:
        for y, _ in sq1_solver._TURNS[b]:
            m = (sq1.small(x), sq1.small(-y))
            n = cut(turn(s, *m))
            out.append((m, sq1_solver.layout(n), (count(n)["total"] - before) & 1))
    return out


def _ends() -> list[list[tuple]]:
    """[h]: the (top, bottom, count so far) in cube shape from which the solve has parity h."""
    out: list = [[], []]
    for t in sq1_solver._SQUARE:
        for b in sq1_solver._SQUARE:
            s = sq1_solver._build(t, b, range(8), range(8), 0)
            flip = odd(s) ^ count(s)["total"] & 1
            for h in (0, 1):
                out[h].append((t, b, flip ^ h))
    return out


def _search() -> tuple[dict, list[dict]]:
    moves = {k: _moves(*k) for k in sq1_solver.LAYOUTS}
    back: dict = {}
    for (t, b), ways in moves.items():
        for _, (t2, b2), d in ways:
            for p in (0, 1):
                back.setdefault((t2, b2, p ^ d), set()).add((t, b, p))
    far = []
    for front in _ends():
        dist, d = {k: 0 for k in front}, 0
        while front:
            d, new = d + 1, []
            for k in front:
                for n in back.get(k, ()):
                    if n not in dist:
                        dist[n] = d
                        new.append(n)
            front = new
        far.append(dist)
    return moves, far


def _shortest(node: tuple, moves: dict, dist: dict) -> list[list]:
    out: list = []

    def go(node, way):
        if len(out) >= WAYS:
            return
        if not dist[node]:
            out.append(way)
            return
        t, b, p = node
        for m, (t2, b2), d in moves[t, b]:
            n = (t2, b2, p ^ d)
            if dist.get(n) == dist[node] - 1:
                go(n, way + [m, "/"])

    go(node, [])
    return out


def _finish(alg: list, hold: tuple) -> str:
    """The alg with its last turn, which brings both layers square to the front."""
    return write([*alg, sq1_cases._square(play(alg, hold))])


def build() -> dict:
    moves, far = _search()
    weight = Counter(sq1_cases.key_shape(sq1_solver._build(t, b, range(8), range(8), 0)) for t, b in sq1_solver.LAYOUTS)
    shapes = []
    for case in sq1_cases.load()["cases"]:
        if case["set"] != "cs":
            continue
        picture = play(case["setup"])
        listed = [sq1.parse(write([*sq1.parse(a["turn"]), *sq1.parse(a["alg"])])) for a in case["algs"]]
        lead = listed[0][0] if listed[0][0] != "/" else (0, 0)
        hold = turn(picture, *lead)
        first = write(listed[0][1:] if listed[0][0] != "/" else listed[0])
        mark = odd(play(first, hold)) ^ count(hold)["total"] & 1
        node = (*sq1_solver.layout(hold), count(hold)["total"] & 1)
        want = 1 - odd(play(first, hold))
        least = far[want][node]
        ways = {_finish(w, hold) for w in _shortest(node, moves, far[want])}
        for alg in listed[1:]:                                    # a way from the library, where one does it as well
            own = write([(-lead[0], -lead[1]), *alg])
            if slices(own) == least and odd(play(own, hold)) == want and own.startswith(("/", *"-0123456789")):
                ways.add(own)
        other = min(ways, key=lambda a: (sq1_cases.cost(a), a))
        for alg, end in ((first, 1 - want), (other, want)):
            got = play(alg, hold)
            assert sq1_cases.done("cs", got) and sq1_cases._square(got) == (0, 0) and odd(got) == end, (case["id"], alg)
        shapes.append({"id": case["id"], "name": case["name"], "weight": weight[sq1_cases.key_shape(picture)],
                       "setup": write([*sq1.parse(case["setup"]), lead]), "mark": mark, "first": first, "other": other,
                       "slices": [slices(first), slices(other)]})
    # the shape to teach on: the commonest of those with no mark and the fewest slices
    example = min((s for s in shapes if not s["mark"]), key=lambda s: (s["slices"][0], -s["weight"], s["id"]))["id"]
    return {"layouts": len(sq1_solver.LAYOUTS), "example": example, "shapes": shapes}


@lru_cache(None)
def load() -> dict:
    from .paths import bundle_root
    return json.loads((bundle_root() / "data" / "sq_parity.json").read_text("utf-8"))


if __name__ == "__main__":
    data = build()
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    rows = data["shapes"]
    print(len(rows), "shapes,", sum(r["mark"] for r in rows), "with a mark, second ways by slices:", sorted(Counter(r["slices"][1] for r in rows).items()),
          "listed:", sorted(Counter(r["slices"][0] for r in rows).items()), "example", data["example"], OUT.stat().st_size // 1024, "KB", file=sys.stderr)
