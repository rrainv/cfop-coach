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


def trim_of(n: int) -> int:
    """Solves left out at each end: 5% rounded up, at least one."""
    return max(1, math.ceil(n * 0.05))


def trimmed(vals: list, trim: int):
    """The average with `trim` solves left out at each end; 0 is a plain mean. More DNFs than that make it a DNF."""
    if len(vals) <= 2 * trim or sum(v is DNF for v in vals) > trim:
        return DNF
    kept = sorted(math.inf if v is DNF else v for v in vals)[trim:len(vals) - trim]
    return sum(kept) / len(kept)


def deviation(vals: list):
    """How far the solves lie from their mean (the standard deviation of a sample). DNFs are left out; None under two solves."""
    ok = [v for v in vals if v is not DNF]
    if len(ok) < 2:
        return None
    m = sum(ok) / len(ok)
    return math.sqrt(sum((v - m) ** 2 for v in ok) / (len(ok) - 1))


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


def _num(v: float) -> float:
    return 0 if v == math.inf else v


def best_window(vals: list, n: int, trim: int | None = None):
    """Where the best single (n=1), mean of 3 or ``ao`` of n ends, or None. The sum runs along, so long windows stay quick.
    ``trim``: another number of solves left out at each end."""
    if n == 1:
        solved = [i for i, v in enumerate(vals) if v is not DNF]
        return min(solved, key=vals.__getitem__) if solved else None           # min keeps the first of equals
    if trim is None:
        trim = 0 if n == 3 else trim_of(n)
    inf = math.inf
    key = [inf if v is DNF else v for v in vals]
    window, total, dnf, best, at = [], 0, 0, inf, None
    low = high = 0                                              # the sums of the times left out at each end, DNFs as 0
    for i, v in enumerate(key):
        p = bisect_left(window, v)
        if trim and i >= n:                                     # the window holds n and gets one more
            if p < trim:
                low += _num(v) - _num(window[trim - 1])
            if p > n - trim:
                high += _num(v) - _num(window[n - trim])
        window.insert(p, v)
        if v == inf:
            dnf += 1
        else:
            total += v
        if i >= n:
            old = key[i - n]
            q = bisect_left(window, old)
            if trim and q < trim:
                low += _num(window[trim]) - _num(old)
            if trim and q > n - trim:
                high += _num(window[n - trim]) - _num(old)
            del window[q]
            if old == inf:
                dnf -= 1
            else:
                total -= old
        if trim and i == n - 1:
            low, high = sum(map(_num, window[:trim])), sum(map(_num, window[n - trim:]))
        if dnf <= trim and i >= n - 1:                          # total leaves the DNFs out, so they come off with the top
            kept = total - low - high
            if kept < best - 1e-6:                              # the first of equals keeps the record
                best, at = kept, i
    return at


def summary(solves: list[tuple[float, str]]) -> dict:
    eff = [effective(t, p) for t, p in solves]
    ok = [v for v in eff if v is not DNF]
    out = {"count": len(eff), "dnf": len(eff) - len(ok), "best": min(ok) if ok else None,
           "worst": max(ok) if ok else None, "mean": mean(ok) if ok else None, "sd": deviation(eff)}
    for n in (5, 12, 50, 100):
        out[f"ao{n}"] = ao(eff[-n:]) if len(eff) >= n else None
        r = [v for v in rolling(eff, n) if v is not DNF]
        out[f"best_ao{n}"] = min(r) if r else None
    out["mo3"] = mean(eff[-3:]) if len(eff) >= 3 else None
    for n in (25, 1000):                                   # shown under the clock when chosen
        out[f"ao{n}"] = ao(eff[-n:]) if len(eff) >= n else None
    return out
