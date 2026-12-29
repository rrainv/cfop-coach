"""Builds data/old_algs.json: the alg lists of the 3x3 as they were before one alg in two spellings was listed once.

The app saves the alg you chose for a case as its place in the list. With this the app finds that alg again in the shorter list
(app/alg_moves.py). Only the cases whose list changed are kept. The old lists are read from git, from the last commit before.
1LLL came later: its old lists are those of the commit that added it, before they were made from the cleaned lists.
Later the lists of 2x2, COLL, OLLCP and CLS were put in another order (pipeline/handcost.py). data/old_order.json holds them as
they were just before; data/old_algs.json is about the lists up to then.
Run after the builders of the 3x3 data: python -m pipeline.old_lists"""
from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "old_algs.json"
BEFORE = "a50576c"                              # its data/cfop_dataset.json lists the same algs as the release 0.9.0
BEFORE_1LLL = "24c6f92"                         # data/lll_cases.json as it was first built
BEFORE_ORDER = "22cc3f9"                        # the last commit with 2x2, COLL, OLLCP and CLS in their first order
REORDERED = {"two_cases": "two", "two_packs": "two", "coll_cases": "sets", "ollcp_cases": "sets", "cls_cases": "sets"}
ORDER_OUT = ROOT / "data" / "old_order.json"
SETS = ("coll_cases", "zbll_cases", "slot_cases", "vls_cases", "ell_cases", "roux_cases", "ollcp_cases", "cls_cases")


def lists(read) -> dict:
    """{"stage:case": [[alg, hand or ""], ...]} of the 3x3 data that ``read(name)`` gives."""
    out = {}
    for stage, cases in read("cfop_dataset")["stages"].items():
        for c in cases:
            out[f"{stage}:{c['id']}"] = [[a["alg"], ""] for a in c["algs"]]
    for name in SETS:
        for c in read(name)["cases"]:
            out[f"sets:{c['id']}"] = [[a["alg"], ""] for a in c["algs"]]
    for oll, _, n, _, _, algs in read("lll_cases")["cases"]:         # rows, not objects: see pipeline/sets.py
        out[f"sets:1lll-{oll}-{n}"] = [[a[0], ""] for a in algs]
    for cid, c in read("oh_cases").items():
        out[f"oh:{cid}"] = [[a["alg"], hand] for hand in ("left", "right") for a in c[hand]["algs"]]     # as oh_cases.library lists them
    return out


def now(name: str) -> dict:
    return json.loads((ROOT / "data" / f"{name}.json").read_text("utf-8"))


def before(name: str, ref: str = "") -> dict:
    ref = ref or (BEFORE_1LLL if name == "lll_cases" else BEFORE)
    got = subprocess.run(["git", "show", f"{ref}:data/{name}.json"], cwd=ROOT, capture_output=True, check=True)
    return json.loads(got.stdout.decode("utf-8"))


def between(name: str) -> dict:
    """The data as it was after the shorter lists and before the new order."""
    return before(name, BEFORE_ORDER) if name in REORDERED else now(name)


def build() -> dict:
    new = lists(between)
    return {key: algs for key, algs in lists(before).items() if new.get(key) != algs}


def orders(read) -> dict:
    """{"stage:case": [[alg, ""], ...]} of the data whose order changed, from what ``read(name)`` gives."""
    return {f"{stage}:{c['id']}": [[a["alg"], ""] for a in c["algs"]] for name, stage in REORDERED.items() for c in read(name)["cases"]}


def build_order() -> dict:
    new = orders(now)
    return {key: algs for key, algs in orders(between).items() if new.get(key) != algs}


if __name__ == "__main__":
    for path, data in ((OUT, build()), (ORDER_OUT, build_order())):
        path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        print(path.name, len(data), "cases,", path.stat().st_size // 1024, "KB", file=sys.stderr)
