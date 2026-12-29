"""Builds data/old_algs.json: the alg lists of the 3x3 as they were before one alg in two spellings was listed once.

The app saves the alg you chose for a case as its place in the list. With this the app finds that alg again in the shorter list
(app/alg_moves.py). Only the cases whose list changed are kept. The old lists are read from git, from the last commit before.
Run after the builders of the 3x3 data: python -m pipeline.old_lists"""
from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "old_algs.json"
BEFORE = "a50576c"                              # its data/cfop_dataset.json lists the same algs as the release 0.9.0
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
    for cid, c in read("oh_cases").items():
        out[f"oh:{cid}"] = [[a["alg"], hand] for hand in ("left", "right") for a in c[hand]["algs"]]     # as oh_cases.library lists them
    return out


def now(name: str) -> dict:
    return json.loads((ROOT / "data" / f"{name}.json").read_text("utf-8"))


def before(name: str) -> dict:
    got = subprocess.run(["git", "show", f"{BEFORE}:data/{name}.json"], cwd=ROOT, capture_output=True, check=True)
    return json.loads(got.stdout.decode("utf-8"))


def build() -> dict:
    new = lists(now)
    return {key: algs for key, algs in lists(before).items() if new.get(key) != algs}


if __name__ == "__main__":
    data = build()
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(len(data), "cases,", OUT.stat().st_size // 1024, "KB", file=sys.stderr)
