"""WCA-style solve statistics. A solve is (time_ms, penalty) with penalty in {'', '+2', 'DNF'}."""
from __future__ import annotations

import math
from bisect import bisect_left, insort

DNF = None


def effective(time_ms: float, penalty: str = ""):
    if penalty == "DNF":
        return DNF
    return time_ms + (2000 if penalty == "+2" else 0)


def mean(vals: list):
    """Plain mean; any DNF makes it DNF. Empty -> None."""
    if not vals or any(v is DNF for v in vals):
        return DNF
    return sum(vals) / len(vals)


def ao(vals: list):
    """Trimmed average: drop best and worst ceil(5%) (at least 1); >trim DNFs -> DNF. Needs n >= 3."""
    n = len(vals)
    if n < 3:
        return DNF
    trim = max(1, math.ceil(n * 0.05))
    dnfs = sum(v is DNF for v in vals)
    if dnfs > trim:
        return DNF
    key = sorted(vals, key=lambda v: math.inf if v is DNF else v)
    kept = key[trim:n - trim]
    return sum(kept) / len(kept)


def rolling(vals: list, n: int) -> list:
    """``ao`` of every window of n. The window is kept sorted as it moves, not sorted again for each solve."""
    if n < 3:
        return [DNF] * len(vals)
    trim = max(1, math.ceil(n * 0.05))
    key = [math.inf if v is DNF else v for v in vals]
    window, out = [], []
    for i, v in enumerate(key):
        insort(window, v)
        if i >= n:
            del window[bisect_left(window, key[i - n])]
        if i < n - 1 or n - bisect_left(window, math.inf) > trim:
            out.append(DNF)
        else:
            out.append(sum(window[trim:n - trim]) / (n - 2 * trim))
    return out


def summary(solves: list[tuple[float, str]]) -> dict:
    eff = [effective(t, p) for t, p in solves]
    ok = [v for v in eff if v is not DNF]
    out = {"count": len(eff), "dnf": len(eff) - len(ok), "best": min(ok) if ok else None,
           "worst": max(ok) if ok else None, "mean": mean(ok) if ok else None}
    for n in (5, 12, 50, 100):
        out[f"ao{n}"] = ao(eff[-n:]) if len(eff) >= n else None
        r = [v for v in rolling(eff, n) if v is not DNF]
        out[f"best_ao{n}"] = min(r) if r else None
    out["mo3"] = mean(eff[-3:]) if len(eff) >= 3 else None
    return out
