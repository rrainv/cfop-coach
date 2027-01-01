"""Step times of a solve: how long each part usually takes, and how much it varies. Every event has its own kinds of steps."""
from __future__ import annotations

from statistics import median, quantiles

KINDS = {
    "halves": ["Cross and F2L", "Last layer"],
    "cfop": ["Cross", "F2L", "OLL", "PLL"],
    "pairs": ["Cross", "1st pair", "2nd pair", "3rd pair", "4th pair", "OLL", "PLL"],
    "roux": ["First block", "Second block", "Corners", "Last six edges"],
    "yau": ["First two centres", "Three cross edges", "Last centres", "Edges", "Cross and F2L", "OLL", "PLL"],
    "big": ["First two centres", "Last four centres", "Edges", "3x3"],
    "bigshort": ["Centres", "Edges", "3x3"],
    "two": ["First side", "Rest"],
    "pyra": ["V or layer", "Last edges"],
    "skewb": ["First layer", "Rest"],
    "mega": ["Star", "First layer", "Middle", "Last pairs", "Last layer"],
    "megashort": ["Star", "Pairs", "Last layer"],
    "square1": ["Shape", "Corners up", "Edges up", "Places and parity"],
    "fto": ["First centre", "First triples", "Other centres", "Last bottom triple", "Corners", "Top triples"],
    "memo": ["Memo", "Execution"],
}
CFOP = ["halves", "cfop", "pairs"]
BLIND = ("3bld", "4bld", "5bld")     # memo and execution are saved as two times, without the name of a kind
EVENTS = {                           # the kinds each event can be timed in, as in web/steps.js
    "3x3": [*CFOP, "roux"], "3x3-oh": [*CFOP, "roux"],
    "4x4": ["yau", "bigshort"], "5x5": ["big", "bigshort"], "6x6": ["big", "bigshort"], "7x7": ["big", "bigshort"],
    "2x2": ["two"], "pyra": ["pyra"], "skewb": ["skewb"], "megaminx": ["mega", "megashort"], "square1": ["square1"], "fto": ["fto"],
    **{e: ["memo"] for e in BLIND},
}
# a finer kind added up into a coarser one: for each of its steps, the steps of the finer one
MERGE = {
    ("pairs", "cfop"): [[0], [1, 2, 3, 4], [5], [6]],
    ("yau", "bigshort"): [[0, 2], [1, 3], [4, 5, 6]],
    ("big", "bigshort"): [[0, 1], [2], [3]],
    ("mega", "megashort"): [[0], [1, 2, 3], [4]],
}
SKIP = 300                   # ms: nobody does a step this fast, so it was pressed away because there was nothing to do
RECENT = 100                 # solves looked at
BLOCK = 12                   # solves in each half of the "change" column, and the fewest for a remark


def problem(kind, splits, time_ms: float, event: str = "3x3") -> str | None:
    """Why these steps can't belong to this solve, or None."""
    if kind not in KINDS:
        return "unknown kind of steps"
    if kind not in EVENTS.get(event, []):
        return "this event has no such steps"
    if not isinstance(splits, list) or not all(isinstance(s, (int, float)) and s >= 0 for s in splits):
        return "steps are times in milliseconds"
    if len(splits) != len(KINDS[kind]):
        return "wrong number of steps"
    return None if abs(sum(splits) - time_ms) <= 10 else "the steps do not add up to the time"


def _row(name: str, times: list[float]) -> dict:
    done = [t for t in times if t >= SKIP]
    out = {"name": name, "n": len(done), "skips": len(times) - len(done), "usual": None, "quick": None, "slow": None, "best": None, "change": None}
    if done:
        quick, _, slow = quantiles(done, n=4, method="inclusive") if len(done) > 1 else (done[0],) * 3
        out.update(usual=median(done), quick=quick, slow=slow, best=min(done))
    if len(done) >= 2 * BLOCK:
        out["change"] = median(done[-BLOCK:]) - median(done[-2 * BLOCK:-BLOCK])
    return out


def analyse(solves: list[dict], event: str = "3x3", most: int = RECENT) -> dict:
    """``solves`` oldest first: {time_ms, penalty, splits, kind}. DNFs and solves without steps are left out.

    The newest solve says which steps are shown. Solves in a finer kind are added up into it; others are counted as ``other``.
    ``most``: how many of the newest solves are used."""
    kinds = EVENTS.get(event, [])
    if event in BLIND:
        solves = [{**s, "kind": "memo"} if not s["kind"] and len(s["splits"]) == 2 else s for s in solves]
    rows = [s for s in solves if s["kind"] in kinds and len(s["splits"]) == len(KINDS[s["kind"]]) and s["penalty"] != "DNF"][-most:]
    level = rows[-1]["kind"] if rows else None
    if level in CFOP:                # halves are used only when there is nothing finer
        level = "cfop" if any(s["kind"] in ("cfop", "pairs") for s in rows) else "halves"
    used = [s["splits"] if s["kind"] == level else [sum(s["splits"][i] for i in part) for part in MERGE[s["kind"], level]]
            for s in rows if s["kind"] == level or (s["kind"], level) in MERGE]
    each = lambda names, table: [_row(n, [t[i] for t in table]) for i, n in enumerate(names)] if table else []
    steps = each(KINDS.get(level, []), used)
    whole = sum(s["usual"] or 0 for s in steps)
    for s in steps:
        s["share"] = (s["usual"] or 0) / whole if whole else 0
    pairs = [s["splits"][1:5] for s in rows if s["kind"] == "pairs"] if level == "cfop" else []
    swing = max(steps, key=lambda s: (s["slow"] or 0) - (s["usual"] or 0), default=None)
    return {
        "count": len(used), "other": len(rows) - len(used), "kind": level, "steps": steps, "pairs": each(KINDS["pairs"][1:5], pairs),
        "best_total": sum(s["best"] or 0 for s in steps) or None,
        "varies": swing["name"] if swing and swing["n"] >= BLOCK and swing["slow"] > swing["usual"] else None,
        # what a new solve is compared with, step by step
        "usual": {k: [r["usual"] for r in each(KINDS[k], t)] for k in kinds if (t := [s["splits"] for s in rows if s["kind"] == k])},
    }
