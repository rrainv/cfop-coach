"""Builds data/sbls_cases.json: SBLS, the last pair of the second block in Roux.

Before: the first block is solved, and of the second block the bottom edge, the back pair and the centre. What is left is
the front right pair (corner DFR and edge FR). The middle slice and the top layer are free: nothing of them counts, before
or after. After: both blocks are complete.

So a case is where the corner is (the slot or one of four places on top, 3 ways) and where the edge is (the slot, four
places on top or two underneath on the middle slice, 2 ways): 210 positions, 66 cases up to turns of the top, one of
them solved, so 65. The algs are our own search's (pair_cases.py) with R, r, U and M only, which leave the first block,
the bottom edge and the back pair where they are when the alg ends. Run: python -m pipeline.sbls_cases"""
from __future__ import annotations

import json
import sys
import time
from collections import Counter
from pathlib import Path

from . import coll_cases as coll
from .cls_cases import PLACES, SPOTS
from .more_sets import Set, apply, join, undo
from .pair_cases import CORNER, EDGES, corner_words, edge, edge_words, find, group_of, orbits, pair_places, rows, shown

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "sbls_cases.json"
TOTAL = 210
CASES = 65


def labels() -> bytes:
    """The goal: the two blocks with their centres, everything else blank."""
    return bytes(ord(c) if p[0] and p[1] <= 0 else ord(".") for p, _, c in coll._STICKERS)


GOAL = labels()
PAIR_EDGE = (ord("G"), ord("O"))
PAIR_CORNER = tuple(GOAL[i] for i in CORNER)


def state(cp: int, co: int, ep: str, eo: int) -> bytes:
    out = bytearray(GOAL)
    for i in (*CORNER, *edge("slot")):
        out[i] = ord(".")
    for k in range(3):
        out[SPOTS[cp][(co + k) % 3]] = PAIR_CORNER[k]
    first, second = edge(ep)
    out[first], out[second] = PAIR_EDGE if not eo else PAIR_EDGE[::-1]
    return bytes(out)


def every() -> list[bytes]:
    out = [state(cp, co, ep, eo) for cp in range(len(PLACES)) for co in range(3) for ep in EDGES for eo in range(2)]
    assert len(out) == TOTAL == len(set(out))
    return out


def clue_of(s: bytes) -> str:
    (corner, _), (place, _) = pair_places(s)
    text = f"{corner_words(s)} {edge_words(s)}"
    return text + " Turn the top until this fits." if corner == "slot" and place in ("front", "right", "back", "left") else text


GROUPS = {"u": ("Both on top, white on top", "White on top"), "f": ("Both on top, white in front", "White in front"),
          "r": ("Both on top, white on the right", "White on the right"), "es": ("Corner on top, edge in the slot", "Edge in slot"),
          "e": ("Corner on top, edge underneath", "Edge underneath"), "cs": ("Corner in the slot, edge on top", "Corner in slot"),
          "ce": ("Corner in the slot, edge underneath", "Corner in, edge underneath"), "ss": ("Both in the slot", "Both in slot")}
SEARCHES = (("RU", 9, 9), ("RUr", 7, 7), ("RUM", 7, 7), ("RrUM", 6, 6))


def cases() -> list[dict]:
    found = [{"state": shown(m), "odds": [len(m), TOTAL]} for m in orbits(every())]
    assert len(found) == CASES + 1
    out = [c for c in found if GOAL not in {apply(c["state"], t) for t in ("", "U", "U2", "U'")}]
    assert len(out) == CASES
    return out


def build(say=lambda text: None, searches: tuple = SEARCHES) -> dict:
    started = time.time()
    tell = lambda text: say(f"{text}, {time.time() - started:.0f}s")
    every_case, order, number = cases(), list(GROUPS), Counter()
    for c in every_case:
        c["key"] = group_of(c["state"])
    every_case.sort(key=lambda c: (order.index(c["key"]), pair_places(c["state"]), c["state"]))
    for c in every_case:
        number[c["key"]] += 1
        c["id"] = f"sbls-{c['key']}-{number[c['key']]}"
    s = Set(GOAL, {c["id"]: c["state"] for c in every_case})
    found = find(GOAL, s.states, searches, tell)
    out = []
    for c in every_case:
        algs = rows(s, c["id"], found[c["id"]], False)
        if not algs:
            raise ValueError(f"no alg for {c['id']}: {clue_of(c['state'])}")
        setup = " ".join(undo(join(algs[0]["turn"], algs[0]["alg"])).split())
        group, short = GROUPS[c["key"]]
        out.append({"id": c["id"], "set": "sbls", "group": group, "name": f"SBLS {short} {c['id'].rsplit('-', 1)[1]}",
                    "clue": clue_of(c["state"]), "odds": c["odds"], "setup": setup, "algs": algs})
    return {"source": "the app's own search", "cases": out}


if __name__ == "__main__":
    data = build(lambda text: print(text, file=sys.stderr, flush=True))
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    firsts = [c["algs"][0] for c in data["cases"]]
    print(len(data["cases"]), "cases,", sum(len(c["algs"]) for c in data["cases"]), "algs,", OUT.stat().st_size // 1024, "KB", file=sys.stderr)
    print("first algs by length", sorted(Counter(a["moves"] for a in firsts).items()), file=sys.stderr)
