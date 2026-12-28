"""What an intuitive solver does with an F2L pair: take pieces out and put them in, three moves at a time, turning the
cube when the other side is easier. The search finds the cheapest solution made only of those, so an alg can be compared
with a real alternative instead of with a guess."""
from __future__ import annotations

import heapq
from functools import lru_cache
from itertools import count

from .cube import Cube, parse_moves

TOPS = ("U", "U'", "U2")
# what the hands do -> the same turns seen from the front-right slot; the second set is done after y'
_RIGHT = {f"R {u} R'": f"R {u} R'" for u in TOPS}
_LEFTWARD = {f"R' {u} R": f"F' {u} F" for u in TOPS}
ROTATION = 1.5                      # a rotation costs about as much as a turn, plus finding the pieces again


@lru_cache(maxsize=None)
def _effect(moves: str) -> tuple:
    """Where each sticker of the top layer and the slot goes. Read off the simulator once, then reused."""
    out = {}
    for (p, n, c), (q, m, d) in zip(Cube.solved().stickers, Cube.solved().apply(moves).stickers):
        assert c == d
        out[(p, n)] = (q, m)
    return out


def _pair(state: Cube) -> tuple:
    """The white, green and orange stickers of the corner, then the green and orange ones of the edge."""
    pieces: dict = {}
    for p, n, c in state.stickers:
        pieces.setdefault(p, {})[c] = (p, n)
    corner = next(m for m in pieces.values() if set(m) == {"W", "G", "O"})
    edge = next(m for m in pieces.values() if set(m) == {"G", "O"})
    return corner["W"], corner["G"], corner["O"], edge["G"], edge["O"]


_DONE = _pair(Cube.solved())


def solve(setup: str) -> dict:
    """{"alg", "moves", "rotations", "steps"} for the case ``setup`` makes, held as in its picture."""
    start = (_pair(Cube.solved().apply(setup).normalised()), 0)
    tick, heap, seen = count(), [(0, 0, start, ())], set()
    while heap:
        cost, _, node, path = heapq.heappop(heap)
        if node in seen:
            continue
        seen.add(node)
        state, turned = node
        if state == _DONE:
            alg = " ".join(path)
            toks = parse_moves(alg)
            rot = sum(t[0] == "y" for t in toks)
            return {"alg": alg, "moves": len(toks) - rot, "rotations": rot,
                    "steps": sum(t[0] == "R" for t in toks) // 2}
        go = lambda seq: tuple(_effect(seq)[s] for s in state)
        if not path or path[-1][0] != "U":
            for u in TOPS:
                heapq.heappush(heap, (cost + 1, next(tick), (go(u), turned), path + (u,)))
        for side, table in enumerate((_RIGHT, _LEFTWARD)):
            turn = () if side == turned else ("y'",) if side else ("y",)
            for hands, seq in table.items():
                heapq.heappush(heap, (cost + 3 + ROTATION * len(turn), next(tick), (go(seq), side), path + turn + tuple(hands.split())))
    raise ValueError(f"no solution by hand for {setup}")
