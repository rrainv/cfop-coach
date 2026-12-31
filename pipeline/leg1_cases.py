"""Builds data/leg1_cases.json: LEG-1, the 40 cases of EG-1 with the bar of the bottom layer held on the left.

The positions are those of EG-1 (two_cases.py): one finished side at the bottom with a single bar. EG-1 holds the bar at the
back, so meeting it on the left means turning the whole cube first. Each alg here starts from the bar on the left and turns
only the right, top and front sides, so that turn of the cube is gone.

Nothing here comes from another site: the algs are found by our own search of every way to solve a case with R, U and F.
The app reads these cases along with the other 2x2 sets. Run: python -m pipeline.leg1_cases"""
from __future__ import annotations

import json
import sys
from functools import lru_cache
from itertools import product

from . import clue_words, handcost, two, two_cases as tc
from .two_packs import turning

OUT = tc.ROOT / "data" / "leg1_cases.json"
SPIN = tc.SPIN
KEEP = 4


def held(eg1: dict) -> str:
    """The setup of an EG-1 case with its bar moved to the left, and its top seen from the same side as before."""
    want = two._twists(eg1["net"])
    for y in tc.WHOLE:
        for u in SPIN:
            net = two.net(tc.join(eg1["setup"], y, u))
            if two.bars(net, 1) == ["L"] and two._twists(net) == want:
                return tc.written(net)
    raise ValueError(f"{eg1['id']} cannot be held with its bar on the left")


def search(setup: str, spare: int = 2) -> tuple[int, list[str]]:
    """The fewest moves with the cube left as it is held, and every alg up to ``spare`` moves longer, none beginning or ending
    on the top."""
    far = two._far()
    at = {two._at(two.net(tc.join(before, setup, u))) for before, u in product(SPIN, SPIN)}
    least = min(far[p * 729 + o] for p, o in at)
    found: set = set()
    for n in range(least, least + spare + 1):
        for start in at:
            found |= {" ".join(s) for s in two._ways(start, n, 10 ** 6) if s[0][0] != "U" and s[-1][0] != "U"}
        if n > least and len(found) >= 40:                                   # plenty to choose from
            break
    return least, sorted(found)


def algs_for(setup: str) -> list[dict]:
    least, found = search(setup)
    ranked = sorted(found, key=lambda a: (handcost.cost(a), turning(a), a))
    # the two best of the shortest, then whatever turns best
    chosen = [a for a in ranked if len(a.split()) == least][:2]
    chosen += [a for a in ranked if a not in chosen][:KEEP - len(chosen)]
    out = []
    for alg in chosen:
        turn, last = tc.fits(setup, alg)
        n = len(alg.split())
        out.append({"alg": alg, "turn": turn, "last": last, "moves": n, "shortest": n == least, "from": "solver"})
    # a long one is only there when there is nothing near the best
    out = handcost.order(out)
    best = handcost.cost(out[0]["alg"])
    return [a for i, a in enumerate(out) if i < 2 or a["shortest"] or handcost.cost(a["alg"]) <= best * 1.6 + 1]


def write_clues(cases: list[dict]) -> None:
    """The holds, clues and other angles, from the nets: what tells a case from the others with its shape."""
    words = {c["id"]: c["hold"] for c in two.cases()}
    for c in cases:
        others = [o for o in cases if o["shape"] == c["shape"] and o is not c]
        c["clue"] = tc.clue(c["net"], [n for o in others for n in tc._twins(c["net"], o["net"])])
        c["angles"] = tc.angles(c, others)
        c["hold"] = f"{words[c['shape']]} {tc.bar_text(c['net'])}"


def build(say=lambda text: None) -> dict:
    eg1 = [c for c in json.loads((tc.ROOT / "data" / "two_cases.json").read_text("utf-8"))["cases"] if c["set"] == "eg1"]
    cases = []
    for c in eg1:
        setup = held(c)
        cases.append({"id": c["id"].replace("eg1-", "leg1-"), "set": "leg1", "group": c["group"], "shape": c["shape"], "kind": "both",
                      "name": c["name"], "clue": "", "hold": "", "setup": setup, "net": two.net(setup), "odds": c["odds"],
                      "algs": algs_for(setup)})
        say(f"{cases[-1]['id']}: {cases[-1]['algs'][0]['alg']}")
    write_clues(cases)
    return {"source": "our own search", "cases": cases}


@lru_cache(None)
def load() -> dict:
    from .paths import bundle_root
    return json.loads((bundle_root() / "data" / "leg1_cases.json").read_text("utf-8"))


if __name__ == "__main__":
    if "--clues" in sys.argv:                                                # only the words, from the file as it is
        clue_words.rewrite(OUT, write_clues)
        sys.exit()
    data = build(lambda text: print(text, file=sys.stderr, flush=True))
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(len(data["cases"]), "cases,", sum(len(c["algs"]) for c in data["cases"]), "algs,", OUT.stat().st_size // 1024, "KB", file=sys.stderr)
