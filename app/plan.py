"""The study order: stages of cases, learned top to bottom. The default was built around chunks that stick (sunes and
wide moves, triggers inside wraps, openings of known PLLs); every stage and case can be moved."""
from __future__ import annotations

from .queue import KNOWN

_OLL = [
    ("Sunes and wide moves", [7, 6, 8, 5, 11, 35]),
    ("Sexy inside wraps", [40, 31, 3, 4, 12, 43]),
    ("S and F wraps", [29, 30, 20, 10, 42, 41]),
    ("Openings of your PLLs", [9, 36, 46, 13, 38, 34]),
    ("Small L shapes", [48, 50, 47, 49, 53, 54]),
    ("Dots, 39 and 14", [1, 19, 39, 14, 18, 17]),
    ("Lines and r sandwiches", [52, 16, 56, 15, 55]),
]
DEFAULT = [("Finish PLL", [f"pll:{c}" for c in ("Gc", "Nb", "Gd", "Ga", "Gb", "E")])] + \
          [(name, [f"oll:{i}" for i in ids]) for name, ids in _OLL]


def current(saved: list | None) -> list[dict]:
    """The saved order over the default one. A case a newer version adds goes to the end of its default stage."""
    if not saved:
        return [{"name": n, "cases": list(c)} for n, c in DEFAULT]
    everything = {k for _, cases in DEFAULT for k in cases}
    out = [{"name": s["name"], "cases": [k for k in s["cases"] if k in everything]} for s in saved]
    placed = {k for s in out for k in s["cases"]}
    by_name = {s["name"]: s for s in out}
    for name, cases in DEFAULT:
        stage = by_name.get(name)
        if stage is None:
            stage = by_name[name] = {"name": name, "cases": []}
            out.append(stage)
        stage["cases"] += [k for k in cases if k not in placed]
    return out


def check(body: list) -> list[dict]:
    """A reorder must keep exactly the same stages and cases."""
    names = {n for n, _ in DEFAULT}
    everything = sorted(k for _, cases in DEFAULT for k in cases)
    try:
        out = [{"name": str(s["name"]), "cases": [str(k) for k in s["cases"]]} for s in body]
    except (KeyError, TypeError):
        raise ValueError("each stage has a name and a list of cases")
    if sorted(s["name"] for s in out) != sorted(names) or sorted(k for s in out for k in s["cases"]) != everything:
        raise ValueError("a new order must keep every stage and case exactly once")
    return out


def place(plan: list[dict], states: dict[str, dict]) -> None:
    """Gives every state its stage number (``tier``; 0 = already known and not in the plan) and its place in line
    (``rank``). A case outside the plan that you turn out not to know joins the start of its puzzle's first stage."""
    at, first, rank = {}, {}, 0
    for n, stage in enumerate(plan, 1):
        for key in stage["cases"]:
            puzzle = key.split(":")[0]
            if puzzle not in first:
                first[puzzle] = (n, rank - 0.5)
            at[key] = (n, rank)
            rank += 1
    for key, st in states.items():
        puzzle = key.split(":")[0]
        if puzzle not in first:                             # F2L has no plan: it neither queues nor holds anything up
            st["tier"], st["rank"] = 1, None
            continue
        outside = (0, rank) if st["status"] in KNOWN else first[puzzle]
        st["tier"], st["rank"] = at.get(key, outside)
