"""How many cases and different algs the whole app holds. `python -m pipeline.counts` writes web/counts.json, which Statistics shows.

A case that several events share is counted once. Two algs are the same only when they are the same turns on the same puzzle,
so an alg that solves three cases counts once, and two algs for one case count as two. Turning the whole puzzle first does not make a new alg."""
from __future__ import annotations

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "web" / "counts.json"
ORDER = ["3x3", "More sets of the 3x3", "One-handed", "Blindfolded", "Fewest moves", "2x2", "4x4", "5x5", "6x6", "7x7", "4x4 and 5x5 blindfolded",
         "Pyraminx", "Skewb", "Megaminx", "Square-1", "FTO"]
SETS = ("coll", "slot", "cls", "zbll", "vls", "hls", "ell", "roux", "ollcp", "zbls", "sbls")
EVENTS = {"2x2": ("two_cases", "leg1_cases", "two_packs"), "Pyraminx": ("pyra_cases", "pyra_packs"), "Skewb": ("skewb_cases", "skewb_packs"),
          "Megaminx": ("mega_cases", "mega_packs"), "Square-1": ("sq_cases", "sq_packs"), "FTO": ("fto_cases", "fto_packs")}
PUZZLE = {"More sets of the 3x3": "3x3", "One-handed": "3x3", "Blindfolded": "3x3", "Fewest moves": "3x3", "4x4 and 5x5 blindfolded": "big"}


def _load(name: str):
    return json.loads((ROOT / "data" / f"{name}.json").read_text(encoding="utf-8"))


def norm(alg: str) -> str:
    """The turns alone: no brackets, one spelling of a double turn, no turn of the whole cube at the start."""
    s = " ".join(re.sub(r"[()\[\]]", " ", alg).replace("2'", "2").split())
    return re.sub(r"^(?:[xyz][2']? )+", "", s)


def _back(moves: str) -> str:
    return " ".join(m if m.endswith("2") else m[:-1] if m.endswith("'") else m + "'" for m in reversed(moves.split()))


def played(setup: str, first: str, second: str = "") -> str:
    """[setup: [first, second]] written out."""
    return " ".join(x for x in (setup, first, second, _back(first), _back(second), _back(setup)) if x)


def collect() -> dict[str, tuple[int, set[str]]]:
    """For each part of the app: its cases, and the turns of its algs."""
    out: dict[str, tuple[int, set[str]]] = {}
    algs_of = lambda cases: {norm(a["alg"]) for c in cases for a in c["algs"]}

    stages = _load("cfop_dataset")["stages"]
    finder = [p["solutions"] for slot in _load("f2l_finder")["slots"].values() for p in slot.values()]
    pairs = [p["alg"] for side in _load("f2l_pairs")["sides"].values() for kind in side.values() for p in kind]
    out["3x3"] = (sum(map(len, stages.values())),
                  set().union(*(algs_of(s) for s in stages.values())) | {norm(a["alg"]) for s in finder for a in s} | set(map(norm, pairs)))

    packs = [c for name in SETS for c in _load(f"{name}_cases")["cases"]]
    lll = _load("lll_cases")["cases"]
    out["More sets of the 3x3"] = (len(packs) + len(lll), algs_of(packs) | {norm(a[0]) for c in lll for a in c[5]})

    out["One-handed"] = (0, {norm(a["alg"]) for c in _load("oh_cases").values() for hand in ("left", "right") for a in c.get(hand, {}).get("algs", [])}
                         | {norm(a["alg"]) for c in _load("oh_sets").values() for hand in ("left", "right") for a in c[hand]})

    lib, moves, three = _load("bld_library"), _load("bld_moves"), _load("three_style")
    out["Blindfolded"] = (sum(map(len, lib.values())),
                          {norm(played(*a)) for kind in lib.values() for algs in kind.values() for a in algs}
                          | {norm(x["alg"]) for m in moves.values() for k in ("corner", "edge") for x in m[k].values()}
                          | {norm(a["m"]) for k in ("edge", "corner") for t in (three[k], *(m["cases"] for m in three["more"][k].values())) for c in t.values() for a in c["algs"]})

    fmc = _load("fmc_library")
    out["Fewest moves"] = (sum(map(len, fmc.values())), {norm(a) for groups in fmc.values() for g in groups for a in g})

    for event, names in EVENTS.items():
        cases = [c for n in names for c in _load(n)["cases"]]
        out[event] = (len(cases), algs_of(cases))
    big = _load("big_cases")
    for key, event in (("four", "4x4"), ("five", "5x5"), ("six", "6x6"), ("seven", "7x7")):
        out[event] = (len(big[key]), algs_of(big[key]))

    blind = _load("bigbld_library")
    parts = [blind[k] for k in ("wing", "x", "t", "midge", "wpar")]
    flat = {norm(blind["cpar4"])} | {norm(f"{x['setup']} 2R2 {_back(x['setup'])}") for x in blind["r2"].values() if x["setup"]}
    for part in parts:
        for algs in part.values():
            for a in ([algs] if isinstance(algs, str) else algs):
                flat.add(norm(a) if isinstance(a, str) else norm(played(*a)) if len(a) == 3 else norm(" ".join(a)))
    out["4x4 and 5x5 blindfolded"] = (sum(map(len, parts)) + len(blind["r2"]), flat)
    return out


def totals() -> dict:
    found = collect()
    all_algs = {(PUZZLE.get(e, e), a) for e, (_, algs) in found.items() for a in algs}
    return {"cases": sum(n for n, _ in found.values()), "algs": len(all_algs),
            "events": [[e, found[e][0], len(found[e][1])] for e in ORDER]}


if __name__ == "__main__":
    t = totals()
    OUT.write_text(json.dumps(t) + "\n", encoding="utf-8", newline="\n")
    print(json.dumps(t, indent=1))
