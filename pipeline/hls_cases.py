"""Builds data/hls_cases.json: HLS (Hessler last slot), the last pair and the whole top yellow in one alg.

Before: everything below the last layer is solved but the front right slot, and its pair sits joined on top, where R U R'
would put it in (VLS starts from the other join, the one R U' R' puts in). After: the pair is in and all of the last layer
shows yellow on top. Counted: 27 ways the corners can lie times 8 ways the edges can, 216. The 27 with every edge already
yellow on top are Summer Variation, which data/slot_cases.json has, so this file has the other 189.

Every alg comes from our own search or from algs the app already has, and is filed by what it does on the simulator.
Run: python -m pipeline.hls_cases"""
from __future__ import annotations

import json
import sys
import time
from concurrent.futures import ProcessPoolExecutor
from itertools import product

from . import clue_words, coll_cases as coll, handcost, normal
from . import more_sets as m

OUT = m.ROOT / "data" / "hls_cases.json"
INSERT = "R U R'"
KEEP, WANT = 4, 3                              # algs of a case at most, and how many the search tries for
ORDER = ("uf", "ur", "ub", "ul")               # the letters of the top edges that show yellow
# sides, how deep from the solved end and how deep from the case; the wider ones only for cases still short
STAGES = (("RUF", 6, 6, WANT), ("RUF", 7, 7, WANT), ("RUr", 6, 6, 2), ("RUL", 6, 6, 2), ("RUFr", 6, 6, 2), ("RUFD", 6, 6, 2), ("RUFL", 7, 6, 2))
GROUPS = ("front", "right", "under")
GROUP = {"front": "Slot corner yellow in front", "right": "Slot corner yellow on the right", "under": "Slot corner yellow underneath"}


def state(co: tuple, eo: tuple) -> bytes:
    """The last layer twisted and flipped as said, as it lies after the plain insert, then the insert taken back."""
    s = bytearray(m.VLS_GOAL)
    for spots, t in zip(m.CORNERS, co):
        s[spots[0]], s[spots[t]] = s[spots[t]], s[spots[0]]
    for (a, b), f in zip(m.UP_EDGES, eo):
        if f:
            m.flip(s, a, b)
    return m.apply(bytes(s), m.undo(INSERT))


def every() -> dict:
    """All 216 positions, by how the corners and the edges lie."""
    twists = [(*t, -sum(t) % 3) for t in product(range(3), repeat=3)]
    flips = [(*t, sum(t) % 2) for t in product(range(2), repeat=3)]
    return {(co, eo): state(co, eo) for co in twists for eo in flips}


def cases() -> dict:
    """The ones with an edge to turn: the rest is Summer Variation."""
    return {k: v for k, v in every().items() if any(k[1])}


def _app_algs() -> list[tuple[str, str]]:
    out = []
    for name in ("slot_cases", "vls_cases", "cls_cases", "zbls_cases", "ollcp_cases", "coll_cases"):
        for c in json.loads((m.ROOT / "data" / f"{name}.json").read_text("utf-8"))["cases"]:
            out += [(c["id"], a["alg"]) for a in c["algs"]]
    return out


def _part(args: tuple) -> dict:
    faces, deep, near, want, ids, found = args
    all_states = cases()
    s = m.Set(m.VLS_GOAL, all_states)
    # search() looks at every case of the set, so it is handed only this part's
    s.states = {c: all_states[c] for c in ids}
    m.search(s, found, faces, deep, near, want)
    return found


def rows(s: m.Set, cid, algs: dict) -> list[dict]:
    out, seen = [], set()
    for alg in sorted(algs, key=lambda a: (handcost.cost(a), len(a.split()), a)):
        keys = {m.shape(alg), normal.key(alg)}
        if keys & seen:
            continue
        _, turn, last, rot = s.match(alg)
        seen |= keys
        out.append({"alg": m.join(alg, rot), "turn": turn, "last": last, "moves": sum(t[0] not in "xyz" for t in alg.split()),
                    "shortest": False, "from": algs[alg]})
    # a long one is only there when there is nothing near the best
    best = handcost.cost(out[0]["alg"])
    return out[:2] + [a for a in out[2:KEEP] if handcost.cost(a["alg"]) <= best * 1.6 + 1]


def build(say=lambda text: None) -> dict:
    began = time.time()
    states = cases()
    if len(every()) != 216 or len(set(every().values())) != 216 or len(states) != 189:
        raise ValueError("HLS is not 216 cases, 189 of them with an edge to turn")
    s = m.Set(m.VLS_GOAL, states)
    found: dict = {c: {} for c in states}
    m.file(s, _app_algs(), "app", found)
    say(f"app algs filed, {sum(m.different(found[c]) < 2 for c in states)} cases short, {time.time() - began:.0f}s")
    with ProcessPoolExecutor(2) as pool:
        for faces, deep, near, want in STAGES:
            need = [c for c in states if m.different(found[c]) < want]
            if need:
                parts = [need[i:i + 24] for i in range(0, len(need), 24)]
                for got in pool.map(_part, [(faces, deep, near, want, p, {c: found[c] for c in p}) for p in parts]):
                    found.update(got)
            say(f"<{faces}> {len(need)} looked at, {sum(m.different(found[c]) < 2 for c in states)} short of 2, "
                f"{sum(m.different(found[c]) < WANT for c in states)} short of {WANT}, {time.time() - began:.0f}s")
    # where each case goes: its edges, then where the yellow of the corner in the slot points
    meta = []
    for (co, eo), st in states.items():
        algs = rows(s, (co, eo), found[co, eo])
        if len(algs) < 2:
            raise ValueError(f"{co} {eo} has {len(algs)} algs")
        algs = handcost.order(algs)
        a = algs[0]
        setup = m.undo(m.join(a["turn"], a["alg"], a["last"]))
        seen = clue_words.of_state(m.apply(m.VLS_GOAL, setup))
        key = "".join(k for k in ORDER if seen[clue_words.SPOT["U" + k[1]]] == "Y") or "ne"
        slot = next(m._spot(i) for p, ii in m._loose(st) if p[1] < 1 and len(ii) == 3 for i in ii if st[i] == ord("Y"))
        meta.append({"key": key, "slot": GROUPS.index(slot), "co": co, "setup": setup, "algs": algs})
    if len({c["key"] for c in meta}) != 7:
        raise ValueError("not seven edge patterns")
    meta.sort(key=lambda c: (len(c["key"]) % 3, c["key"], c["slot"], handcost.cost(c["algs"][0]["alg"]), c["co"]))
    number: dict = {}
    out = []
    for c in meta:
        k = c["key"]
        n = number[k] = number.get(k, 0) + 1
        out.append({"id": f"hls-{k}-{n}", "set": f"hls-{k}", "group": GROUP[GROUPS[c["slot"]]], "name": f"HLS {k.upper()} {n}",
                    "clue": "", "odds": [1, 216], "setup": c["setup"], "algs": c["algs"]})
    write_clues(out)
    return {"source": "our own search", "cases": out}


def write_clues(cases_: list[dict]) -> None:
    """Said the way VLS says them: the yellow top edges, then the corners."""
    m.vls_clues(cases_)


if __name__ == "__main__":
    if "--clues" in sys.argv:                                                # only the words, from the file as it is
        clue_words.rewrite(OUT, write_clues)
        sys.exit()
    data = build(lambda text: print(text, file=sys.stderr, flush=True))
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(len(data["cases"]), "cases,", sum(len(c["algs"]) for c in data["cases"]), "algs,", OUT.stat().st_size // 1024, "KB", file=sys.stderr)
