"""One cost of an alg for two hands, and the order it gives the algs of a case. Lower is better; the first one is what a new
user gets.

It counts the moves, turns of the whole cube, awkward turns, changes between the right and the left hand and regrips, and it
charges less for moves that are part of a trigger the hands already know. The weights are a judgement, set so that the first
algs of OLL and PLL, which were picked by hand, come out well (`agreement`). Those lists are not reordered.

The builders of 2x2, COLL, OLLCP and CLS order their lists with `reorder` as their last step. Run on the data files that are
there, without building them again: python -m pipeline.handcost"""
from __future__ import annotations

import json
import sys
from functools import lru_cache
from pathlib import Path

from .algs import mirror_alg
from .cube import parse_moves

ROOT = Path(__file__).resolve().parent.parent
FILES = ("two_cases", "two_packs", "leg1_cases", "coll_cases", "ollcp_cases", "cls_cases", "hls_cases")

# what a turn costs on top of being a move, by its letter
FACE = {"R": 0, "U": 0, "r": .2, "F": .3, "f": 1.0, "D": .5, "d": .9, "u": .8, "L": .45, "l": .55, "M": .6, "B": 1.4, "b": 1.7,
        "S": 1.6, "E": 1.8}
HALF = {"U": .1, "R": .25, "r": .3, "M": .1, "L": .35, "l": .35, "F": .9, "D": .8, "B": .8}     # a half turn, on top
ROTATION = {"x": 1.2, "y": 1.6, "z": 1.5}                    # in the middle of an alg
HOLDING = .5                                                 # a turn of the whole cube before or after: only how you hold it
SWITCH = .6                                                  # the turning hand changes from right to left or back
REGRIP = 1.0
KNOWN = .55                                                  # a move inside a trigger costs this share of its price
SHORT_KNOWN = .8                                             # a trigger of three moves is a smaller saving
LEFT_KNOWN = .75                                             # the same for a trigger of the left hand

# sequences the hands do as one, for the right hand; wide turns count as the same (r U R' U' is a sexy move)
TRIGGERS = tuple(t.split() for t in (
    "R U R' U R U2 R'", "R U2 R' U' R U' R'", "R' U' R U' R' U2 R", "R' U2 R U R' U R",       # Sune and Anti-Sune
    "R U R' U'", "R' U' R U", "U R U' R'", "R U' R' U",                                        # sexy and its ways round
    "R' F R F'", "F R' F' R",                                                                  # sledge and hedge
    "F R U R' U' F'", "F U R U' R' F'", "f R U R' U' f'",                              # in and out with F
    "R U R'", "R U' R'", "R U2 R'", "R' U R", "R' U' R", "R' U2 R"))


@lru_cache(None)
def _triggers() -> tuple:
    """Every trigger as (moves, share of the price), the longest first."""
    share = lambda t, long: long if len(t) > 3 else max(long, SHORT_KNOWN)
    out = [(tuple(t), share(t, KNOWN)) for t in TRIGGERS]
    out += [(tuple(mirror_alg(" ".join(t)).split()), share(t, LEFT_KNOWN)) for t in TRIGGERS]
    return tuple(sorted(out, key=lambda x: -len(x[0])))


def _turn(token: str) -> float:
    base, half = token[0], token.endswith("2")
    return 1 + FACE[base] + (HALF.get(base, .5) if half else 0)


def _shares(moves: list[str]) -> list[float]:
    """For each move the share of its price: less when it is part of a trigger. A move counts for one trigger only."""
    plain = [{"r": "R", "l": "L"}.get(m[0], m[0]) + m[1:] for m in moves]
    share = [1.0] * len(moves)
    for seq, got in _triggers():
        n = len(seq)
        i = 0
        while i + n <= len(plain):
            if tuple(plain[i:i + n]) == seq and all(s == 1.0 for s in share[i:i + n]):
                share[i:i + n] = [got] * n
                i += n
            else:
                i += 1
    return share


def regrips(moves: list[str], side: str = "Rr") -> int:
    """How often the hand has to let go: each quarter turn of its own face moves the wrist one step, and it reaches two steps
    either way. A half turn goes whichever way there is room. The fewest over every way to take hold at the start."""
    at = {-1: 0, 0: 0, 1: 0}                                 # where the wrist is -> the regrips it took
    for m in moves:
        if m[0] not in side:
            continue
        ways = (2, -2) if m.endswith("2") else (-1,) if m.endswith("'") else (1,)
        new: dict = {}
        for where, n in at.items():
            for d in ways:
                to = where + d
                if -2 <= to <= 2:
                    new[to] = min(n, new.get(to, n))
                else:                                        # let go, take hold again anywhere, and turn
                    for again in (-1, 0, 1):
                        to = max(-2, min(2, again + d))
                        new[to] = min(n + 1, new.get(to, n + 1))
        at = new
    return min(at.values())


def cost(alg: str) -> float:
    tokens = parse_moves(alg)
    real = [i for i, t in enumerate(tokens) if t[0] not in "xyz"]
    if not real:
        return 0.0
    first, last = real[0], real[-1]
    total = sum(ROTATION[t[0]] if first < i < last else HOLDING for i, t in enumerate(tokens) if t[0] in "xyz")
    moves = [tokens[i] for i in real]
    total += sum(_turn(m) * s for m, s in zip(moves, _shares(moves)))
    hands = ["left" if m[0] in "Ll" else "right" for m in moves if m[0] in "RrLl"]
    total += SWITCH * sum(a != b for a, b in zip(hands, hands[1:]))
    total += REGRIP * (regrips(moves) + regrips(moves, "Ll"))
    return round(total, 3)


def order(algs: list[dict]) -> list[dict]:
    """The same algs, the cheapest first. Equal ones stay as they were, so ordering twice changes nothing."""
    return sorted(algs, key=lambda a: cost(a["alg"]))


def reorder(data: dict) -> dict:
    """The data of a builder with the algs of every case in this order. Nothing else is touched."""
    for c in data["cases"]:
        c["algs"] = order(c["algs"])
    return data


def agreement(stage: str) -> tuple[int, int, list[tuple]]:
    """How well the cost agrees with the first alg of OLL or PLL: (cases where it picks the same, cases, the rest as
    (case, first alg, its cost, the cheapest alg, its cost))."""
    cases = json.loads((ROOT / "data" / "cfop_dataset.json").read_text("utf-8"))["stages"][stage]
    rest = []
    for c in cases:
        first, best = c["algs"][0]["alg"], order(c["algs"])[0]["alg"]
        if cost(best) < cost(first):
            rest.append((c["id"], first, cost(first), best, cost(best)))
    return len(cases) - len(rest), len(cases), rest


def main() -> None:
    for name in FILES:
        path = ROOT / "data" / f"{name}.json"
        data = json.loads(path.read_text("utf-8"))
        firsts = [c["algs"][0]["alg"] for c in data["cases"]]
        reorder(data)
        path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        changed = sum(a != c["algs"][0]["alg"] for a, c in zip(firsts, data["cases"]))
        print(f"{name}: {changed} of {len(data['cases'])} cases have another first alg", file=sys.stderr)


if __name__ == "__main__":
    main()
