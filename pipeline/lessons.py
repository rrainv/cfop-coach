"""F2L lessons. Cases are grouped by what you see, and each alg is split where the two pieces join, both worked out
by the simulator from the verified catalogue (front-right slot, yellow on top, green in front)."""
from __future__ import annotations

from .cube import Cube, parse_moves
from .scrambles import dataset

LESSONS = [
    {"id": "basic", "title": "The four inserts", "cases": range(1, 5),
     "how": [
        'Look at the colour on top of the corner and of the edge.',
        'The same colour: the two are already joined. Turn the top so the pair is out of the way, open the slot, bring the pair back over it and close.',
        'Different colours: they sit apart, placed so that opening the slot joins them. Open, turn the top, close.'],
     "look": "Corner above its slot with white on a side, and the edge placed so three or four moves finish it."},
    {"id": "side-apart", "title": "White on a side, pieces apart", "cases": range(5, 11),
     "how": [
        'Compare the two top colours. Four of these cases show the same colour, two show different colours.',
        'In most of them, turn the top so the corner is over the back right and take it down with a side turn. Now the top moves only the edge: set it, then bring the corner back.',
        'Then put the pair in with one of the four inserts. With different colours on top, the last three moves join the pieces and put them in together.'],
     "look": "White faces sideways and the edge is not next to the corner."},
    {"id": "side-touching", "title": "White on a side, pieces touching", "cases": range(11, 17),
     "how": [
        'They touch, but a colour they share does not match, so turning the top alone would never fix it.',
        'Take one of them out of the top layer with a side turn and turn the top, so that the two no longer touch.',
        'Bring it back. Now they are apart or joined the right way, and you finish with an insert.'],
     "look": "White faces sideways and the edge sits right next to the corner."},
    {"id": "white-up", "title": "White facing up", "cases": range(17, 25),
     "how": [
        'No insert takes the corner in while white faces up, so the first moves turn white to a side.',
        'Open the slot, turn the top and close it again. White comes to a side either when the slot opens or when it closes.',
        'Now compare the two top colours as you would for any white-on-side case, and finish.'],
     "look": "White is on top of the corner."},
    {"id": "corner-in", "title": "Corner already in the slot", "cases": range(25, 31),
     "how": [
        'Note which way white faces on the corner in the slot: down, front or right.',
        'Lift the corner into the top with a side turn, at a moment when the edge is where the corner will meet it.',
        'Finish with an insert. If they do not meet yet, pair them first as above.'],
     "look": "The corner is down in the slot, the edge is in the top layer."},
    {"id": "edge-in", "title": "Edge already in the slot", "cases": range(31, 37),
     "how": [
        'The edge is in the slot, either the right way round or flipped. Compare its colours with the centres.',
        "The corner is above the slot, so turn the top first: U' takes it to the back, out of the way. Then open the slot, turn the top once and close it, with R U R' or R U' R'. The edge comes up and the corner stays on top.",
        'Now both pieces are on top. Finish as a case you know.'],
     "look": "The edge is in the middle layer, the corner is on top."},
    {"id": "both-in", "title": "Both in the slot, not solved", "cases": range(37, 42),
     "how": [
        "Open the slot, turn the top once and close it, for example R U' R'. Both pieces are now in the top layer.",
        'Look at them again: it is now a case from one of the groups above.',
        'Solve that case.'],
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
