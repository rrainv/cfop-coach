"""The shortest way to finish the cross and two pairs, searched within a time limit.

It reuses the one-pair tables of xcross.py: each of the two pairs is followed in the frame that brings its slot to the
front right, so both get the same exact cuts. All six choices of two pairs are searched one length at a time, so the
first answer is the shortest there is."""
from __future__ import annotations

import time
from typing import Callable

from . import cross, xcross
from .cube import Cube, parse_moves

SLOTS = ("FR", "FL", "BL", "BR")
CHOICES = [(a, b) for i, a in enumerate(SLOTS) for b in SLOTS[i + 1:]]
MOVES = xcross.MOVES


def _upright(state: Cube, face: str) -> Cube:
    """The cube as held for the moves shown: cross colour at the bottom, green in front (as xcross.solve does)."""
    cube = state.normalised()
    cube = cube.apply({(0, 0, 1): [], (-1, 0, 0): ["y'"], (1, 0, 0): ["y"], (0, 0, -1): ["y2"]}[cube._centre_normal("G")])
    return cube.apply("z2") if face == "U" else cube


def _view(cube: Cube, slot: str) -> tuple[tuple, list[int]]:
    """One pair seen from the front right: (corner, edge, four cross edges), and the move each held move is there."""
    frame = parse_moves(xcross._TURN[slot])
    names = xcross._relabel(frame)
    there = {held: face for face, held in names.items()}
    turned = [MOVES.index(there[m[0]] + m[1:]) for m in MOVES]
    corner, edge, edges = xcross._locate(cube.apply(frame) if frame else cube)
    return (corner, edge, *edges), turned


def solve(state: Cube, face: str = "D", seconds: float = 10.0, limit: int = 2, max_length: int = 16,
          stop: Callable[[], bool] = lambda: False) -> dict:
    """Up to ``limit`` shortest solutions. ``length`` is None when nothing was found before the time ran out;
    ``searched`` then says that no solution has that many moves or fewer."""
    cube = _upright(state, face)
    cross_d, near, far = cross._table(), xcross._table("near"), xcross._table("far")
    views = {s: _view(cube, s) for s in SLOTS}
    deadline, ticks, out_of_time = time.monotonic() + seconds, 0, False
    found: list[tuple] = []

    def bound(c, e, x, y, z, w) -> int:
        k = c * 13824 + e * 576
        a, b = near[k + x * 24 + y], far[k + z * 24 + w]
        return a if a > b else b

    def search(p, q, tp, tq, left, last, path, choice) -> bool:
        nonlocal ticks, out_of_time
        for i in xcross._NEXT[last]:
            j = tp[i]
            ct, et = xcross._C[j], xcross._E[j]
            np_ = (ct[p[0]], et[p[1]], et[p[2]], et[p[3]], et[p[4]], et[p[5]])
            if cross_d[np_[2] * 13824 + np_[3] * 576 + np_[4] * 24 + np_[5]] >= left or bound(*np_) >= left:
                continue
            j = tq[i]
            ct, et = xcross._C[j], xcross._E[j]
            nq = (ct[q[0]], et[q[1]], et[q[2]], et[q[3]], et[q[4]], et[q[5]])
            if bound(*nq) >= left:
                continue
            path.append(i)
            if left == 1:
                found.append((choice, path[:]))
            elif search(np_, nq, tp, tq, left - 1, xcross._FACE[i], path, choice):
                return True
            path.pop()
            if len(found) >= limit:
                return True
        ticks += 1
        if not ticks % 500 and (time.monotonic() > deadline or stop()):
            out_of_time = True
        return out_of_time

    need = {(a, b): max(cross_d[_index(views[a][0])], bound(*views[a][0]), bound(*views[b][0])) for a, b in CHOICES}
    length = min(need.values())
    if length == 0:
        a, b = next(c for c in CHOICES if not need[c])
        return {"length": 0, "searched": 0, "solutions": [{"slots": [a, b], "moves": ""}]}
    order = sorted(CHOICES, key=need.get)
    while length <= max_length and not found and not out_of_time:
        for a, b in order:
            if need[a, b] <= length and not out_of_time and len(found) < limit:
                search(views[a][0], views[b][0], views[a][1], views[b][1], length, "", [], (a, b))
        if not found and not out_of_time:
            length += 1
    words = [{"slots": list(c), "moves": " ".join(MOVES[i] for i in p)} for c, p in found]
    return {"length": length if found else None, "searched": length - 1, "stopped": bool(stop()), "solutions": words}


def _index(s: tuple) -> int:
    return s[2] * 13824 + s[3] * 576 + s[4] * 24 + s[5]
