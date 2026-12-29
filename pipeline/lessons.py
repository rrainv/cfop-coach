"""F2L lessons. Cases are grouped by what you see, and each alg is split where the two pieces join, both worked out
by the simulator from the verified catalogue (front-right slot, yellow on top, green in front)."""
from __future__ import annotations

from .cube import Cube, parse_moves
from .scrambles import dataset

LESSONS = [
    {"id": "basic", "title": "The four inserts", "cases": range(1, 5),
     "idea": "Almost everything else in F2L ends in one of these. The slot is opened, the pair goes over it, the slot closes.",
     "look": "Corner above its slot with white on a side, and the edge placed so three or four moves finish it."},
    {"id": "side-apart", "title": "White on a side, pieces apart", "cases": range(5, 11),
     "idea": "First bring the two pieces together in the top layer, then use an insert you already know.",
     "look": "White faces sideways and the edge is not next to the corner."},
    {"id": "side-touching", "title": "White on a side, pieces touching", "cases": range(11, 17),
     "idea": "They touch but the colours clash. Split them, then join them the right way round.",
     "look": "White faces sideways and the edge sits right next to the corner."},
    {"id": "white-up", "title": "White facing up", "cases": range(17, 25),
     "idea": "White on top cannot be inserted directly. The first moves turn the corner so white faces a side.",
     "look": "White is on top of the corner."},
    {"id": "corner-in", "title": "Corner already in the slot", "cases": range(25, 31),
     "idea": "Take the corner out while bringing the edge to meet it, or work the edge in around it.",
     "look": "The corner is down in the slot, the edge is in the top layer."},
    {"id": "edge-in", "title": "Edge already in the slot", "cases": range(31, 37),
     "idea": "Lift the edge out so that it comes up beside the corner.",
     "look": "The edge is in the middle layer, the corner is on top."},
    {"id": "both-in", "title": "Both in the slot, not solved", "cases": range(37, 42),
     "idea": "Take the pair apart once, and it becomes a case you have already learned.",
     "look": "Corner and edge are both down in the slot but twisted, flipped or both."},
]
_BY_ID = {l["id"]: l for l in LESSONS}


def cases_of(lesson_id: str) -> list[str]:
    return [str(i) for i in _BY_ID[lesson_id]["cases"]]


def _pieces(state: Cube) -> tuple:
    """The front-right pair: (corner position, {normal: colour}), (edge position, {normal: colour}), found by colour."""
    found: dict = {}
    for p, n, c in state.stickers:
        found.setdefault(p, {})[n] = c
    slot = ["W", "G", "O"]
    corner = next((p, m) for p, m in found.items() if sorted(m.values()) == sorted(slot))
    edge = next((p, m) for p, m in found.items() if sorted(m.values()) == ["G", "O"])
    return corner, edge


def joined(state: Cube) -> bool:
    """The two pieces are neighbours and their colours agree on both faces they share."""
    (cp, cm), (ep, em) = _pieces(state)
    return sum(abs(a - b) for a, b in zip(cp, ep)) == 1 and all(cm.get(n) == c for n, c in em.items())


def situation(setup: str) -> dict:
    """What the solver sees before starting."""
    state = Cube.solved().apply(setup).normalised()
    (cp, cm), (ep, _) = _pieces(state)
    white = next(n for n, c in cm.items() if c == "W")
    return {"corner": "top" if cp[1] == 1 else "slot", "edge": "top" if ep[1] == 1 else "slot",
            "white": "up" if white == (0, 1, 0) else "down" if white == (0, -1, 0) else "side",
            "touching": sum(abs(a - b) for a, b in zip(cp, ep)) == 1}


def split(setup: str, alg: str, pre_auf: str = "") -> dict | None:
    """Where the pieces join: {"pair": moves until they are together for good, "insert": the rest}.
    None if the alg does not solve the case from the front-right."""
    moves = parse_moves(alg)
    start = Cube.solved().apply(setup)
    if pre_auf:
        start = start.apply(pre_auf)
    states = [start]
    for m in moves:
        states.append(states[-1].apply([m]))
    if not states[-1].f2l_solved():
        return None
    k = len(states) - 1
    while k > 0 and joined(states[k - 1].normalised()):
        k -= 1
    return {"pair": " ".join(moves[:k]), "insert": " ".join(moves[k:])}
