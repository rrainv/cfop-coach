"""The last four edges of a 5x5 to 7x7: make a position, find short ways down to the last two, and finish those with algs of the library."""
from __future__ import annotations

import random
import re
from functools import lru_cache
from operator import itemgetter

from . import big_cases as bc
from . import nxn
from .big_tasks import OUTER, _trips, _wides

LEFT = 4                # open edges at the start
KEEP = (12, 60)         # positions kept after each round of the search, and in the second try


@lru_cache(None)
def _stickers(n: int) -> tuple:
    """The edge stickers, side by side for every edge: all of its first side, then all of its second."""
    return tuple(i for g in nxn.edge_groups(n) for k in (0, 1) for i in (p[k] for p in g))


def _cut(n: int, moves):
    """What some moves do to the edge stickers alone."""
    ids = _stickers(n)
    at = {i: k for k, i in enumerate(ids)}
    now = range(6 * n * n)
    for t in moves:
        now = itemgetter(*nxn.move(n, t))(now)
    return itemgetter(*(at[now[i]] for i in ids))


def slides(n: int) -> list[tuple[str, str]]:
    one = [f"{k}{s}" for s in "UD" for k in range(3, n // 2 + 1)]
    return _wides(n) + [(a, b) for w in one for a, b in ((w, f"{w}'"), (f"{w}'", w))]


@lru_cache(None)
def _rounds(n: int) -> list[tuple]:
    """Every round of five turns, slide, swap, slide back, and the same after one outer turn."""
    out = []
    for before in ((), *((t,) for t in OUTER)):
        for a, b in slides(n):
            for w in _trips()[3]:
                way = (*before, a, *w, b)
                out.append((way, _cut(n, way)))
    return out


def edges(state: str, n: int) -> str:
    return "".join(state[i] for i in _stickers(n))


class _Edge(dict):
    """How many pieces of an edge agree, and whether all do. Every look is worked out once."""

    def __missing__(self, e: str) -> tuple[int, int]:
        look = list(zip(e[:len(e) // 2], e[len(e) // 2:]))
        most = max(map(look.count, look))
        self[e] = out = (int(most == len(look)), most)
        return out


_EDGE = _Edge()


def _score(s: str, m: int) -> tuple[int, int]:
    """How many edges are whole, and how many pieces are joined."""
    whole = pieces = 0
    for i in range(0, len(s), 2 * m):
        w, p = _EDGE[s[i:i + 2 * m]]
        whole += w
        pieces += p
    return whole, pieces


def tidy(moves, n: int) -> list[str]:
    """The same moves, with turns of the same layers one after the other written as one."""
    out: list[tuple[str, int]] = []
    for t in moves:
        name, k = (t[:-1], {"2": 2, "'": 3}[t[-1]]) if t[-1] in "2'" else (t, 1)
        if out and out[-1][0] == name:
            k = (out.pop()[1] + k) % 4
        if k:
            out.append((name, k))
    return [name + ("", "", "2", "'")[k] for name, k in out]


def _flips(n: int) -> list[str]:
    """For every kind of edge piece an alg that turns the two of one edge over: the parity of that kind."""
    ids = {5: ("edges-6",), 6: ("edges-outer-wings-flipped", "edges-inner-wings-flipped"), 7: ("edges-outer-wings-flipped", "edges-inner-wings-flipped")}[n]
    return [bc.by_id(_event(n))[i]["algs"][0]["alg"] for i in ids]


def _event(n: int) -> str:
    return next(e for e, k in bc.EVENTS.items() if k == n)


def make(n: int, rng: random.Random) -> str:
    """Moves from a solved cube that leave the centres and eight edges whole and mix the other four. Each kind of piece has a
    parity in half of the positions, as in a solve. One round is never enough."""
    m, turns = n - 2, [(t, _cut(n, (t,))) for t in OUTER]
    while True:
        s, out = edges(nxn.solved(n), n), []
        for alg in _flips(n):
            if rng.random() < .5:
                s, out = "".join(_cut(n, alg.split())(s)), [*out, *alg.split()]
        done, want = 0, rng.randint(5, 8)
        for _ in range(3000):
            if done < want:
                way, go = rng.choice(_rounds(n))
                t = "".join(go(s))
                if t != s and _score(t, m)[0] >= 12 - LEFT:
                    s, done = t, done + 1
                    out += way
                else:
                    continue
            for t, go in rng.sample(turns, 2 if done < want else 6):
                s = "".join(go(s))
                out.append(t)
            if done >= want:
                break
        whole, pieces = _score(s, m)
        out = tidy(out, n)
        if whole == 12 - LEFT and pieces <= whole * m + LEFT * (m + 1) // 2 and len(out) <= 110 and not any(_score("".join(go(s)), m)[0] >= 10 for _, go in _rounds(n)):
            return " ".join(out)


def _alike(s: str, m: int) -> tuple:
    """The open edges without their places: positions that need the same work have the same."""
    out = []
    for i in range(0, len(s), 2 * m):
        if not _EDGE[s[i:i + 2 * m]][0]:
            a, b = s[i:i + m], s[i + m:i + 2 * m]
            out.append(min(a + b, b[::-1] + a[::-1]))
    return tuple(sorted(out))


def ways(state: str, n: int, most: int = 3) -> list[dict]:
    """Short ways from here to ten whole edges, round by round."""
    for keep in KEEP:
        found = _search(edges(state, n), n, keep)
        if found:
            break
    out, first = [], set()
    for moves, rounds, way in sorted(found, key=lambda x: x[:2]):
        if way[0] not in first and len(out) < most:
            first.add(way[0])
            out.append({"alg": " ".join(tidy([t for r in way for t in r], n)), "moves": moves, "rounds": rounds})
    return out


def _search(start: str, n: int, keep: int) -> list[tuple]:
    m, seen, line = n - 2, {start}, [((), start)]
    for _ in range(6):
        found, new = [], []
        for way, s in line:
            for more, go in _rounds(n):
                t = "".join(go(s))
                if t in seen:
                    continue
                seen.add(t)
                whole, pieces = _score(t, m)
                if whole >= 10:
                    w = (*way, more)
                    found.append((len(tidy([x for r in w for x in r], n)), len(w), w))
                elif not found:
                    new.append((pieces + whole, len(more), (*way, more), t))
        if found:
            return found
        line, kinds = [], set()
        for _, _, w, t in sorted(new, key=lambda x: (-x[0], x[1])):
            kind = _alike(t, m)
            if kind not in kinds:
                kinds.add(kind)
                line.append((w, t))
                if len(line) == keep:
                    break
    return []


# ---- the last two
def thick(alg: str, n: int) -> str:
    """An alg of the 5x5 that moves only the outer pieces of a bigger cube: everything between them acts as the middle layer."""
    alg = re.sub(r"\b3([RLUDFB]w)", lambda x: f"{n - 2}{x[1]}", alg)
    back = {"": "'", "'": "", "2": "2"}
    return re.sub(r"\bM([2']?)", lambda x: f"{n - 2}Lw{x[1]} Lw{back[x[1]]}", alg)


def _open(s: str, m: int, look: range) -> frozenset:
    """The places of the edges whose pieces do not agree, among the pieces looked at."""
    return frozenset(i // (2 * m) for i in range(0, len(s), 2 * m) if len({(s[i + k], s[i + m + k]) for k in look}) > 1)


@lru_cache(None)
def _finishes(n: int) -> list[tuple]:
    """The steps for the last two edges: (the pieces looked at, their places, [(name, event, alg, what it does)])."""
    at = {frozenset(nxn.SIDES[i // (n * n)] for i in g[0]): k for k, g in enumerate(nxn.edge_groups(n))}
    top, front = frozenset((at[frozenset("UF")], at[frozenset("UB")])), frozenset((at[frozenset("FL")], at[frozenset("FR")]))
    five = [(c["name"], "five", c["algs"][0]["alg"]) for c in bc.load()["five"] if c["set"] == "edges"]
    algs = lambda rows, change: [(name, event, f"{y}{change(alg)}", _cut(n, nxn.parse(f"{y}{change(alg)}", n))) for name, event, alg in rows for y in ("", "y2 ")]
    out = []
    if n == 6:
        four = [(c["name"], "four", c["algs"][0]["alg"]) for c in bc.load()["four"] if c["set"] == "edges"]
        out.append((range(1, 3), front, algs(four, lambda a: bc.lift(a, 4, 6))))
    if n == 7:
        out.append((range(1, 4), top, algs(five, lambda a: bc.lift(a.replace("M'", "3Lw' Lw").replace("M", "3Lw Lw'"), 5, 7))))
    out.append((range(n - 2), top, algs(five, lambda a: thick(a, n))))
    return out


def finish(state: str, n: int) -> list[dict]:
    """The last two edges, one kind of piece after the other from the inside out. Every step is an alg of the 4x4 or 5x5."""
    m, s, out = n - 2, edges(state, n), []
    turns = [(t, _cut(n, (t,))) for t in OUTER]
    for look, places, algs in _finishes(n):
        if not _open(s, m, look):
            continue
        line, seen, best = [((), s)], {s}, None
        for depth in range(5):
            for way, t in line:
                if _open(t, m, look) <= places:
                    for name, event, alg, go in algs:
                        if best and len(alg.split()) + len(way) >= best[0]:
                            continue
                        e = "".join(go(t))
                        if not _open(e, m, look):
                            best = (len(alg.split()) + len(way), way, name, event, alg, e)
            if best or depth == 4:
                break
            line = [((*way, t), x) for way, a in line for t, go in turns if not way or way[-1][0] != t[0]
                    for x in ("".join(go(a)),) if x not in seen and not seen.add(x)]
        if not best:
            return []
        _, way, name, event, alg, s = best
        out.append({"turn": " ".join(way), "alg": alg, "name": name, "from": event, "inner": len(look) < m})
    return out
