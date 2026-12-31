"""COLL and ZBLL for one hand: which algs of a case suit the left hand best, and which the right hand.

Nothing is searched for. The algs of the two sets and their mirror images are sorted by what a turn costs one hand (`COST` in
oh_cases.py), and each one is checked on the simulator for the case it is listed under.
Run `python -m pipeline.oh_sets` after coll_cases and zbll_cases to rebuild data/oh_sets.json."""
from __future__ import annotations

import json
import sys
from functools import lru_cache
from pathlib import Path

from . import normal, sets
from .algs import mirror_alg
from .oh_cases import HANDS, cost

OUT = Path(__file__).resolve().parent.parent / "data" / "oh_sets.json"
PACKS = ("coll", "zbll")
KEEP = 4


def build() -> dict:
    out: dict = {}
    for pack in PACKS:
        cases = {c["id"]: c for c in sets.packs()[pack]}
        mirrored = _mirrors(cases)
        for cid, c in cases.items():
            pool = {}
            for alg, source in [(a["alg"], a["from"]) for a in c["algs"]] + [(mirror_alg(a["alg"]), a["from"]) for a in cases[mirrored[cid]]["algs"]]:
                pool.setdefault(normal.clean(alg), source)
            out[cid] = {}
            for hand in HANDS:
                algs, seen = [], set()
                for alg in sorted(pool, key=lambda a: (cost(a, hand), a)):
                    if normal.key(alg) in seen or len(algs) == KEEP:
                        continue
                    fit = sets.check(cid, alg)
                    if not fit:
                        raise ValueError(f"{cid}: {alg} does not solve it")
                    seen.add(normal.key(alg))
                    algs.append({"alg": alg, **fit, "from": pool[alg]})
                out[cid][hand] = algs
    return out


def _mirrors(cases: dict) -> dict:
    """{case: the case its mirror image is}. A mirror image keeps how often a case comes up and turns the shape over."""
    out: dict = {}
    for cid, c in cases.items():
        if cid in out:
            continue
        alg = mirror_alg(c["algs"][0]["alg"])
        other = next((o for o in cases if o not in out and cases[o]["odds"] == c["odds"] and sets.check(o, alg)), None)
        if other is None:
            raise ValueError(f"{cid}: no mirror image")
        out[cid], out[other] = other, cid
    return out


@lru_cache(None)
def load() -> dict:
    from .paths import bundle_root
    return json.loads((bundle_root() / "data" / "oh_sets.json").read_text("utf-8"))


def main() -> None:
    data = build()
    OUT.write_text(json.dumps(data, separators=(",", ":")) + "\n", "utf-8")
    print(len(data), "cases,", OUT.stat().st_size // 1024, "KB")


if __name__ == "__main__":
    sys.exit(main())
