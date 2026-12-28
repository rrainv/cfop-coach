"""Step times of a solve: how long the cross, F2L, OLL and PLL usually take, and how much they vary."""
from __future__ import annotations

from statistics import median, quantiles

KINDS = {
    "halves": ["Cross and F2L", "Last layer"],
    "cfop": ["Cross", "F2L", "OLL", "PLL"],
    "pairs": ["Cross", "1st pair", "2nd pair", "3rd pair", "4th pair", "OLL", "PLL"],
}
SKIP = 300                   # ms: nobody does a step this fast, so it was pressed away because there was nothing to do
RECENT = 100                 # solves looked at
BLOCK = 12                   # solves in each half of the "change" column, and the fewest for a remark


def problem(kind, splits, time_ms: float) -> str | None:
    """Why these steps can't belong to this solve, or None."""
    if kind not in KINDS:
        return "unknown kind of steps"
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


def analyse(solves: list[dict]) -> dict:
    """``solves`` oldest first: {time_ms, penalty, splits, kind}. DNFs and solves without steps are left out."""
    rows = [s for s in solves if s["kind"] in KINDS and s["penalty"] != "DNF"][-RECENT:]
    fine = [s["splits"] if s["kind"] == "cfop" else [s["splits"][0], sum(s["splits"][1:5]), *s["splits"][5:]]
            for s in rows if s["kind"] != "halves"]
    level = "cfop" if fine else "halves"
    used = fine or [s["splits"] for s in rows]
    each = lambda names, table: [_row(n, [t[i] for t in table]) for i, n in enumerate(names)] if table else []
    steps = each(KINDS[level], used)
    whole = sum(s["usual"] or 0 for s in steps)
    for s in steps:
        s["share"] = (s["usual"] or 0) / whole if whole else 0
    pairs = [s["splits"][1:5] for s in rows if s["kind"] == "pairs"]
    swing = max(steps, key=lambda s: (s["slow"] or 0) - (s["usual"] or 0), default=None)
    return {
        "count": len(used), "kind": level, "steps": steps, "pairs": each(KINDS["pairs"][1:5], pairs),
        "best_total": sum(s["best"] or 0 for s in steps) or None,
        "varies": swing["name"] if swing and swing["n"] >= BLOCK and swing["slow"] > swing["usual"] else None,
        # what a new solve is compared with, step by step
        "usual": {k: [r["usual"] for r in each(KINDS[k], t)] for k in KINDS if (t := [s["splits"] for s in rows if s["kind"] == k])},
    }
