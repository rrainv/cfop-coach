"""F2L from all four slots. Each catalogue alg was verified from a turned copy of its case; here they are grouped by the
slot they solve, with the diagram state and recognition text for that slot."""
from __future__ import annotations

from .cube import Cube
from .pll import _conj
from .recognition import f2l_text

TURNS = ["", "U", "U2", "U'"]
SLOT_COLOURS = {"FR": ("green", "orange"), "FL": ("red", "green"), "BL": ("blue", "red"), "BR": ("orange", "blue")}
_CORNER_AT = {(1, -1, 1): "FR", (-1, -1, 1): "FL", (-1, -1, -1): "BL", (1, -1, -1): "BR"}


def slot_of_turn(k: int) -> str:
    """Which slot a case sits in after it is turned k times (found by probing, not assumed)."""
    state = _conj("R U R'", k)
    solved = {(p, n): c for p, n, c in Cube.solved().stickers}
    wrong = {p for p, n, c in state.stickers if solved[(p, n)] != c}
    return next(name for pos, name in _CORNER_AT.items() if pos in wrong)


_MOVES = [f + s for f in "RLUDFBrludfbMES" for s in ("", "'", "2")]


def setup_for_slot(setup: str, k: int, turn: str) -> str:
    """The setup written for another slot: each move relabelled (checked on the simulator) instead of wrapped in
    rotations, then the U turn that shows the case at its usual angle."""
    def relabel(token: str) -> str:
        want = _conj(token, k).stickers
        return next(m for m in _MOVES if Cube.solved().apply(m).stickers == want)

    moves = [relabel(t) for t in setup.split()]
    if turn and moves and moves[-1][0] == "U":                      # join it with a U turn the setup already ends on
        total = (TURNS.index(moves.pop()) + TURNS.index(turn)) % 4
        turn = TURNS[total]
    out = " ".join(moves + ([turn] if turn else []))
    return out


# outward normal -> (face index clockwise from the front, column of a sticker as you face that side)
_SIDES = {(0, 0, 1): (0, lambda p: p[0] + 1), (1, 0, 0): (1, lambda p: 1 - p[2]),
          (0, 0, -1): (2, lambda p: 1 - p[0]), (-1, 0, 0): (3, lambda p: p[2] + 1)}


def pair_corner(state: Cube) -> dict:
    """A front-right F2L case stays viewed from the front-right: no other corner that keeps the slot in sight ever
    shows more of the pair (checked over all 41). ``flaps`` lists the pair's stickers hidden there, as (side, column)."""
    pieces: dict = {}
    for p, _, c in state.stickers:
        pieces.setdefault(p, set()).add(c)
    pair = {p for p, cols in pieces.items() if cols in ({"W", "G", "O"}, {"G", "O"})}
    sides = [(p, *_SIDES[n]) for p, n, _ in state.stickers if p in pair and n in _SIDES]
    hidden = [(face, col(p), p[1]) for p, face, col in sides if face > 1]
    assert len(pair) == 2 and all(y == 1 for _, _, y in hidden), "a hidden pair sticker below the top layer"
    return {"turn": 0, "flaps": sorted([face, col] for face, col, _ in hidden)}


def build_slots(setup: str, algs: list[dict]) -> dict:
    out = {}
    for k in range(4):
        idx = [i for i, a in enumerate(algs) if a["slot_rot"] == k]
        if not idx:
            continue
        name = slot_of_turn(k)
        base = TURNS.index(algs[idx[0]]["pre_auf"])
        state = _conj(setup, k).apply(TURNS[base] or []).without_last_layer()
        front = Cube.solved().apply(setup).apply(TURNS[base] or []).without_last_layer()      # same case, front-right
        out[name] = {"k": k, "setup": setup_for_slot(setup, k, TURNS[base]), "view": state.view27(), "sides": state.back_left_full(), "algs": idx,
                     "turn": {str(i): TURNS[(TURNS.index(algs[i]["pre_auf"]) - base) % 4] for i in idx},
                     "recog": f2l_text(front.view27(), front.back_left(), SLOT_COLOURS[name])}
        if name == "FR":                     # the only slot drawn in 3D; the others unfold every side
            out[name]["best"] = pair_corner(state)
    return out
