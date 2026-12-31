"""A cross on any of the six colours. The solvers know the white cross at the bottom with green in front; for another colour the
moves of the scramble are renamed, as if that colour were white, and the answer says how to turn the cube first."""
from __future__ import annotations

from .cube import Cube, parse_moves

COLOURS = {"white": "W", "yellow": "Y", "green": "G", "blue": "B", "red": "R", "orange": "O"}
NAME = {v: k for k, v in COLOURS.items()}
# where each side goes when the whole cube is turned like this; green stays in front where it can
_TURNS = ("", "z2", "z", "z'", "x", "x'")
_START = {"W": "z2", "Y": ""}                             # the cube as it is scrambled: white on top or yellow on top, green in front


def _sides(turn: str) -> dict[str, str]:
    """Which side each side comes to."""
    before, after = Cube.solved().net(), Cube.solved().apply(turn).net()
    at = {after[f][4]: f for f in "URFDLB"}
    return {f: at[before[f][4]] for f in "URFDLB"}


def frame(color: str, held: str = "W") -> dict:
    """{turn, sides, hold, slots: which pair belongs in each slot} for a cross of this colour."""
    if color not in COLOURS or held not in _START:
        raise ValueError("no such colour")
    for turn in _TURNS:
        net = Cube.solved().apply(f"{_START[held]} {turn}".strip()).net()
        if net["D"][4] == COLOURS[color]:
            break
    mid = {f: NAME[net[f][4]] for f in "FRBL"}
    front = f"{color} on the bottom, {mid['F']} in front"
    return {"turn": turn, "sides": _sides(turn), "hold": f"Turn it with {turn} ({front})" if turn else f"Hold it as you scrambled it ({front})",
            "slots": {a + b: "-".join(sorted((mid[a], mid[b]), key=["green", "blue", "white", "yellow", "red", "orange"].index)) for a, b in ("FR", "FL", "BL", "BR")}}


def renamed(scramble: str, f: dict) -> str:
    """The scramble as the solvers see it."""
    return " ".join(f["sides"][t[0]] + t[1:] for t in parse_moves(scramble))
