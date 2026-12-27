"""The study order: stages of cases, learned top to bottom. Every stage and case can be moved."""
from __future__ import annotations

# For someone who starts from nothing: 2-look first, then families of cases that share a technique, easiest first
# (what app/builder.py gives with nothing ticked, written out so that an update never reshuffles it).
DEFAULT = [
    ("2-look OLL: make the cross", ["oll:45", "oll:44", "oll:2"]),
    ("2-look OLL: finish the top", ["oll:27", "oll:26", "oll:21", "oll:23", "oll:24", "oll:25", "oll:22"]),
    ("2-look PLL", ["pll:T", "pll:Y", "pll:Ua", "pll:Ub", "pll:H", "pll:Z"]),
    ("PLL: A and E", ["pll:Aa", "pll:Ab", "pll:E"]),
    ("PLL: Neighbours swap (T, J, R, F)", ["pll:Ja", "pll:Jb", "pll:Rb", "pll:Ra", "pll:F"]),
    ("PLL: G perms", ["pll:Ga", "pll:Gb", "pll:Gc", "pll:Gd"]),
    ("PLL: Diagonal swaps (Y, V, N)", ["pll:V", "pll:Nb", "pll:Na"]),
    ("OLL: R, U and F only", ["oll:39", "oll:35", "oll:52", "oll:43"]),
    ("OLL: M slices", ["oll:57", "oll:18", "oll:15"]),
    ("OLL: Sunes", ["oll:41", "oll:50", "oll:7", "oll:11", "oll:6"]),
    ("OLL: Sexy move and inserts", ["oll:40", "oll:34", "oll:9", "oll:31", "oll:36"]),
    ("OLL: Sledgehammers (1)", ["oll:29", "oll:46", "oll:19", "oll:17", "oll:1", "oll:10"]),
    ("OLL: Sledgehammers (2)", ["oll:55", "oll:49", "oll:47", "oll:8", "oll:33", "oll:38"]),
    ("OLL: Wide moves (1)", ["oll:28", "oll:20", "oll:16", "oll:14"]),
    ("OLL: Wide moves (2)", ["oll:56", "oll:53", "oll:54", "oll:5"]),
    ("OLL: Wraps with F, f or S (1)", ["oll:30", "oll:42", "oll:3", "oll:4", "oll:37"]),
    ("OLL: Wraps with F, f or S (2)", ["oll:13", "oll:51", "oll:32", "oll:48", "oll:12"]),
]

# The plan versions up to 0.7 gave everyone. It was made for one person; profiles that had it keep it.
FIRST_PLAN = [("Finish PLL", ["pll:Gc", "pll:Nb", "pll:Gd", "pll:Ga", "pll:Gb", "pll:E"])] + [(name, [f"oll:{i}" for i in ids]) for name, ids in [
    ("Sunes and wide moves", [7, 6, 8, 5, 11, 35]),
    ("Sexy inside wraps", [40, 31, 3, 4, 12, 43]),
    ("S and F wraps", [29, 30, 20, 10, 42, 41]),
    ("Openings of your PLLs", [9, 36, 46, 13, 38, 34]),
    ("Small L shapes", [48, 50, 47, 49, 53, 54]),
    ("Dots, 39 and 14", [1, 19, 39, 14, 18, 17]),
    ("Lines and r sandwiches", [52, 16, 56, 15, 55]),
]]


def _plannable(key: str) -> bool:
    puzzle, _, cid = key.partition(":")
    return puzzle in ("oll", "pll") and bool(cid)


def current(saved: list | None, unknown: list[str] = (), base: list | None = None) -> list[dict]:
    """The saved order over the default one (or over ``base``, a program built for you, as [(name, keys)]). A case a
    newer version adds goes to the end of its default stage, and a case outside the plan that you do not know
    (``unknown``) to the end of the first stage of its puzzle."""
    base = DEFAULT if base is None else base
    planned = {k for _, cases in base for k in cases}
    if saved:
        out = [{"name": s["name"], "cases": [k for k in s["cases"] if _plannable(k)]} for s in saved]
    else:
        out = [{"name": n, "cases": list(c)} for n, c in base]
    placed = {k for s in out for k in s["cases"]}
    by_name = {s["name"]: s for s in out}
    for name, cases in base:
        stage = by_name.get(name)
        if stage is None:
            stage = by_name[name] = {"name": name, "cases": []}
            out.append(stage)
        stage["cases"] += [k for k in cases if k not in placed]
    placed |= planned
    for key in unknown:
        if key not in placed and _plannable(key):
            puzzle = key.split(":")[0] + ":"
            home = next((s for s in out if any(k.startswith(puzzle) for k in s["cases"])), None)
            if home is None:                                    # nothing of this puzzle was left to learn
                home = next((s for s in out if s["name"] == "Added later"), None)
                if home is None:
                    home = {"name": "Added later", "cases": []}
                    out.append(home)
            home["cases"].append(key)
    return out


def check(body: list, cases_that_exist, base: list | None = None) -> list[dict]:
    """A reorder keeps the same stages and every planned case once; it may include other cases you were shown."""
    base = DEFAULT if base is None else base
    names = [n for n, _ in base]
    planned = {k for _, cases in base for k in cases}
    try:
        out = [{"name": str(s["name"]), "cases": [str(k) for k in s["cases"]]} for s in body]
    except (KeyError, TypeError):
        raise ValueError("each stage has a name and a list of cases")
    given = [k for s in out for k in s["cases"]]
    got = [s["name"] for s in out if not (s["name"] == "Added later" and "Added later" not in names)]
    if (sorted(got) != sorted(names) or len(given) != len(set(given)) or not planned <= set(given)
            or not all(_plannable(k) and k in cases_that_exist for k in given)):
        raise ValueError("a new order must keep every stage and case exactly once")
    return out


def place(plan: list[dict], states: dict[str, dict]) -> None:
    """Gives every state its stage number (``tier``; 0 = not in the plan) and its place in line (``rank``)."""
    at, puzzles, rank = {}, set(), 0
    for n, stage in enumerate(plan, 1):
        for key in stage["cases"]:
            puzzles.add(key.split(":")[0])
            at[key] = (n, rank)
            rank += 1
    for key, st in states.items():
        if key.split(":")[0] not in puzzles:                # F2L has no plan: it neither queues nor holds anything up
            st["tier"], st["rank"] = 1, None
        else:
            st["tier"], st["rank"] = at.get(key, (0, rank))
