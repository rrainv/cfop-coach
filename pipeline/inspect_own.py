"""The inspection trainer: you get fifteen seconds and no moves. You make your own plan, the picture is covered, you write the plan down
and say where some pieces end up. Everything is judged on the simulator, by your own moves and not by ours."""
from __future__ import annotations

import random
from functools import lru_cache

from . import cross, eo
from .cube import Cube
from .openings import CORNERS, EDGES, _FACE_WORD, _cross_solution, _pieces, hold, place_name, scramble

LEVELS = ("one", "two", "cross", "corner", "pair")
_SIDES = [(0, 0, 1), (1, 0, 0), (0, 0, -1), (-1, 0, 0)]                    # the side of each of the four cross edges, as in cross._TARGETS


@lru_cache(maxsize=None)
def _ways(which: tuple) -> dict:
    """How far every position of these cross edges is from home."""
    home = tuple(cross._SOLVED[i] for i in which)
    dist, now, d = {home: 0}, [home], 0
    while now:
        d, later = d + 1, []
        for s in now:
            for m in cross.MOVES:
                t = tuple(cross._T[m][x] for x in s)
                if t not in dist:
                    dist[t] = d
                    later.append(t)
        now = later
    return dist


def _shortest(start: tuple, which: tuple, rng: random.Random) -> str:
    if len(which) == 4:
        return _cross_solution(start, rng)
    dist, s, path = _ways(which), tuple(start[i] for i in which), []
    while dist[s]:
        m = rng.choice([m for m in cross.MOVES if dist[tuple(cross._T[m][x] for x in s)] == dist[s] - 1])
        path.append(m)
        s = tuple(cross._T[m][x] for x in s)
    return " ".join(path)


def _length(start: tuple, which: tuple) -> int:
    return cross._table()[cross._index(start)] if len(which) == 4 else _ways(which)[tuple(start[i] for i in which)]


def _centres(cube: Cube) -> dict:
    return {n: c for p, n, c in cube.stickers if sum(map(abs, p)) == 1}


def _named(colours) -> dict:
    row = sorted(colours, key="WYGBRO".index)
    return {"colours": row, "name": ", ".join(_FACE_WORD[c] for c in row)}


def task(rng: random.Random, color: str, level: str, n: int) -> dict:
    """A scramble for this level. ``n`` is how many moves the cross takes, from level "cross" on."""
    for _ in range(100000):
        text = scramble(rng)
        cube = eo.held(text, color)
        start = tuple(eo.state(cube)[1:])
        which = {"one": (rng.randrange(4),), "two": tuple(sorted(rng.sample(range(4), 2)))}.get(level, (0, 1, 2, 3))
        far = _length(start, which)
        if far == n if len(which) == 4 else far >= (2 if level == "one" else 3):
            break
    else:
        raise RuntimeError("no scramble found")
    centre = _centres(cube)
    down = centre[(0, -1, 0)]
    edges = [_named({down, centre[_SIDES[i]]}) for i in which]
    ask = []
    if level in ("corner", "pair"):
        i = rng.randrange(4)
        a, b = centre[_SIDES[i]], centre[_SIDES[(i + 1) % 4]]
        ask = [{"kind": "corner", **_named({down, a, b})}] + ([{"kind": "edge", **_named({a, b})}] if level == "pair" else [])
    return {"scramble": text, "color": color, "level": level, "hold": hold(color), "net": cube.net(), "down": down,
            "setup": f"z2 {text} z2" if color == "white" else f"z2 {text}", "edges": edges, "ask": ask, "corners": CORNERS, "places": EDGES}


def judge(scrambled: str, color: str, moves: list[str], edges: list, ask: list, rng: random.Random) -> dict:
    """What your moves did: which of the cross edges are home, where the pieces you were asked about are, and a shortest way."""
    cube = eo.held(scrambled, color)
    start, centre = tuple(eo.state(cube)[1:]), _centres(cube)
    down = centre[(0, -1, 0)]
    mine = {frozenset({down, centre[s]}): i for i, s in enumerate(_SIDES)}
    try:
        which = tuple(sorted({mine[frozenset(e)] for e in edges}))
    except KeyError:
        raise ValueError("these are not edges of the cross")
    after = cube.apply(moves)
    faces, then, before = eo._at(after), _pieces(after), _pieces(cube)
    home = lambda i: (faces[(_SIDES[i][0], -1, _SIDES[i][2])][(0, -1, 0)], faces[(_SIDES[i][0], -1, _SIDES[i][2])][_SIDES[i]]) == (down, centre[_SIDES[i]])
    asked = []
    for a in ask:
        key = frozenset(a)
        if key not in then or len(key) < 2:
            raise ValueError("there is no such piece")
        asked.append({**_named(key), "from": place_name(before[key]), "at": place_name(then[key])})
    return {"edges": [{**_named({down, centre[_SIDES[i]]}), "home": home(i)} for i in which], "ask": asked, "moves": len(moves),
            "length": _length(start, which), "shortest": _shortest(start, which, rng)}
