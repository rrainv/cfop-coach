"""F2L from all four slots. Each catalogue alg was verified from a turned copy of its case; here they are grouped by the
slot they solve, with the diagram state and recognition text for that slot."""
from __future__ import annotations

from .cube import Cube
from .pll import _conj
from .recognition import f2l_text

TURNS = ["", "U", "U2", "U'"]
SLOT_COLOURS = {"FR": ("green", "red"), "FL": ("orange", "green"), "BL": ("blue", "orange"), "BR": ("red", "blue")}
_CORNER_AT = {(1, -1, 1): "FR", (-1, -1, 1): "FL", (-1, -1, -1): "BL", (1, -1, -1): "BR"}


def slot_of_turn(k: int) -> str:
    """Which slot a case sits in after it is turned k times (found by probing, not assumed)."""
    state = _conj("R U R'", k)
    solved = {(p, n): c for p, n, c in Cube.solved().stickers}
    wrong = {p for p, n, c in state.stickers if solved[(p, n)] != c}
    return next(name for pos, name in _CORNER_AT.items() if pos in wrong)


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
        out[name] = {"k": k, "view": state.view27(), "sides": state.back_left_full(), "algs": idx,
                     "turn": {str(i): TURNS[(TURNS.index(algs[i]["pre_auf"]) - base) % 4] for i in idx},
                     "recog": f2l_text(front.view27(), front.back_left(), SLOT_COLOURS[name])}
    return out
