"""Builds data/zbls_cases.json: ZBLS, the last F2L pair put in so that all four top edges show yellow.

Before: everything below the top is solved but the front right slot (its corner DFR and its edge FR). After: the first two
layers are solved and every top edge shows yellow on top. The top corners do not count at all, nor where the top edges go.

What counts in a case is therefore where the slot's corner is and how it is twisted (5 places, 3 ways), where its edge is
and how it lies (5 places, 2 ways), and which of the other four edges show yellow the right way (8 ways, as edges flip in
pairs): 1200 positions. Turns of the top being free, that is 306 cases. Not in the pack are
- the one that is solved already,
- the 41 that the app's first alg of each F2L case does anyway, edges and all,
- the 7 left with the pair joined where R U' R' puts it in: Winter Variation and VLS have those, and more.
That leaves 257. The algs are our own search's (pair_cases.py), R U F and others, also after a turn of the whole cube.
Run: python -m pipeline.zbls_cases"""
from __future__ import annotations

import json
import sys
import time
from collections import Counter
from itertools import product
from pathlib import Path

from . import coll_cases as coll
from .cls_cases import PLACES, SPOTS
from .more_sets import VLS_GOAL, Set, apply, join, strip, undo
from .pair_cases import (CORNER, ON_TOP, corner_words, edge, edge_words, faces, find, group_of, listing, orbits, pair_places,
                         rows, shown)

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "zbls_cases.json"
TOTAL = 1200
CASES = 306
PACK = 257
SPOT = ("slot", *ON_TOP)                                 # the places the slot's edge, or a top edge, can be


def labels() -> bytes:
    """The goal: all below the top home, of the top edges only which sticker is yellow, the top corners blank."""
    return bytes(ord("x") if p[1] == 1 and all(p) else VLS_GOAL[i] for i, (p, _, _) in enumerate(coll._STICKERS))


GOAL = labels()
# green front, orange right
PAIR_EDGE = (ord("G"), ord("O"))
PAIR_CORNER = tuple(GOAL[i] for i in CORNER)


def state(cp: int, co: int, ep: str, eo: int, flips: tuple) -> bytes:
    """The slot's corner at PLACES[cp] twisted ``co``, its edge at ``ep`` turned ``eo``, and the other four edges in the
    other places (slot first, then front, right, back, left), 0 when yellow shows on the first sticker."""
    out = bytearray(GOAL)
    for i, spots in enumerate(SPOTS):
        if i == cp:
            for k in range(3):
                out[spots[(co + k) % 3]] = PAIR_CORNER[k]
        else:
            for x in spots:
                out[x] = ord("x")
    rest = iter(flips)
    for name in SPOT:
        first, second = edge(name)
        if name == ep:
            pair = PAIR_EDGE if not eo else PAIR_EDGE[::-1]
        else:
            flip = next(rest)
            pair = (ord("x"), ord("Y")) if flip else (ord("Y"), ord("x"))
        out[first], out[second] = pair
    return bytes(out)


def every() -> list[bytes]:
    out = [state(cp, co, ep, eo, f) for cp in range(5) for co in range(3) for ep in SPOT for eo in range(2)
           for f in product(range(2), repeat=4) if (eo + sum(f)) % 2 == 0]
    assert len(out) == TOTAL == len(set(out))
    return out


def up(s: bytes) -> list[str]:
    """The top places whose edge shows yellow on top."""
    return [name for name in ON_TOP if s[edge(name)[0]] == ord("Y")]


def clue_of(s: bytes) -> str:
    text = f"{corner_words(s)} {edge_words(s)} "
    if pair_places(s)[1][0] != "slot":
        first, _ = edge("slot")
        text += f"The edge in the slot shows yellow {'in front' if s[first] == ord('Y') else 'on the right'}. "
    top = up(s)
    text += f"Yellow edges on top: {listing(top) if top else 'none'}."
    return text if pair_places(s)[0][0] != "slot" else text + " Turn the top until this fits."


def pair_of(s: bytes) -> frozenset:
    """Where the two pieces of the pair are, up to turns of the top."""
    return frozenset(pair_places(apply(s, t)) for t in ("", "U", "U2", "U'"))


def cases() -> tuple[list[dict], dict]:
    """The cases of the pack, and how many of the 306 are left out and why."""
    held = lambda s: tuple(n in up(s) for n in ON_TOP)
    found = []
    for n, members in enumerate(orbits(every())):
        found.append({"id": str(n), "state": shown(members, held), "odds": [len(members), TOTAL]})
    assert len(found) == CASES
    s = Set(GOAL, {c["id"]: c["state"] for c in found})
    solved = {c["id"] for c in found if GOAL in {apply(c["state"], t) for t in ("", "U", "U2", "U'")}}
    f2l = json.loads((ROOT / "data" / "cfop_dataset.json").read_text("utf-8"))["stages"]["f2l"]
    plain = set()
    for c in f2l:
        got = s.match(strip(c["algs"][0]["alg"]))
        if not got:
            raise ValueError(f"the first alg of F2L {c['id']} is no case of ours")
        plain.add(got[0])
    assert len(plain) == len(f2l) == 41 and not plain & solved
    joined = pair_of(apply(GOAL, undo("R U' R'")))
    winter = {c["id"] for c in found if pair_of(c["state"]) == joined} - plain - solved
    assert len(solved) == 1 and len(winter) == 7
    mine = [c for c in found if c["id"] not in solved | plain | winter]
    assert len(mine) == PACK
    return mine, {"solved": 1, "plain F2L": len(plain), "Winter Variation and VLS": len(winter)}


# group key: name, short name
GROUPS = {"u": ("Both on top, white on top", "White on top"), "f": ("Both on top, white in front", "White in front"),
          "r": ("Both on top, white on the right", "White on the right"), "es": ("Corner on top, edge in the slot", "Edge in slot"),
          "cs": ("Corner in the slot, edge on top", "Corner in slot"), "ss": ("Both in the slot", "Both in slot")}
SEARCHES = (("RU", 9, 9), ("RUF", 7, 7), ("RUr", 7, 7), ("RUL", 7, 6), ("RUD", 7, 6), ("RUFL", 6, 6), ("RUFr", 6, 6))


def setup_of(s: Set, a: dict) -> str:
    """The moves that bring the case from a solved cube. An alg said after a turn of the whole cube ends turned round, so
    the setup begins by undoing that turn too."""
    _, turn, _, rot = s.match(a["alg"])
    return undo(join(turn, a["alg"], rot))


def build(say=lambda text: None, searches: tuple = SEARCHES) -> dict:
    started = time.time()
    tell = lambda text: say(f"{text}, {time.time() - started:.0f}s")
    every_case, _ = cases()
    order = list(GROUPS)
    for c in every_case:
        c["key"] = group_of(c["state"])
    # within a group by where the pair is, then the most yellow edges first
    every_case.sort(key=lambda c: (order.index(c["key"]), pair_places(c["state"]), -len(up(c["state"])), c["state"]))
    number: Counter = Counter()
    for c in every_case:
        number[c["key"]] += 1
        c["id"] = f"zbls-{c['key']}-{number[c['key']]}"
    s = Set(GOAL, {c["id"]: c["state"] for c in every_case})
    found = find(GOAL, s.states, searches, tell)
    out = []
    for c in every_case:
        algs = rows(s, c["id"], found[c["id"]], True)
        if not algs:
            raise ValueError(f"no alg for {c['id']}: {clue_of(c['state'])}")
        setup = setup_of(s, algs[0])
        group, short = GROUPS[c["key"]]
        out.append({"id": c["id"], "set": "zbls", "group": group, "name": f"ZBLS {short} {c['id'].rsplit('-', 1)[1]}",
                    "clue": clue_of(c["state"]), "odds": c["odds"], "setup": setup, "algs": algs})
    return {"source": "the app's own search", "cases": out}


if __name__ == "__main__":
    data = build(lambda text: print(text, file=sys.stderr, flush=True))
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    firsts = [c["algs"][0] for c in data["cases"]]
    print(len(data["cases"]), "cases,", sum(len(c["algs"]) for c in data["cases"]), "algs,", OUT.stat().st_size // 1024, "KB", file=sys.stderr)
    print("first algs by length", sorted(Counter(a["moves"] for a in firsts).items()), file=sys.stderr)
