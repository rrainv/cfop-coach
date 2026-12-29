"""Multi-blind scoring as in the WCA regulations. Pure functions."""
from __future__ import annotations

MINUTE = 60_000


def limit_ms(n: int) -> int:
    """H1b: ten minutes a cube below six cubes, an hour from six cubes on."""
    if n < 2:
        raise ValueError("a multi-blind attempt has two cubes or more")
    return n * 10 * MINUTE if n < 6 else 60 * MINUTE


def result(cubes: list[dict], ms: float) -> dict:
    """``cubes``: one dict a cube with ``ok`` (solved, also with a +2) and ``plus2``. ``ms``: the clock when it stopped.
    At the limit the limit is the time; each +2 is added after that and may pass it; the time is cut to whole seconds."""
    tried = len(cubes)
    limit = limit_ms(tried)
    solved = sum(1 for c in cubes if c.get("ok"))
    plus2 = sum(1 for c in cubes if c.get("ok") and c.get("plus2"))
    points = solved - (tried - solved)
    time = int(min(max(ms, 0), limit) + 2000 * plus2) // 1000 * 1000
    return {"attempted": tried, "solved": solved, "unsolved": tried - solved, "points": points, "plus2": plus2,
            "time_ms": time, "limit_ms": limit, "dnf": points < 0 or solved < 2}


def rank_key(r: dict) -> tuple:
    """Smallest is best: a DNF last, then more points, shorter time, fewer unsolved cubes (9f12c)."""
    return (bool(r["dnf"]), -r["points"], r["time_ms"], r["unsolved"])
