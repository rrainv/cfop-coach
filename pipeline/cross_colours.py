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


# a wide turn, a slice or a rotation as turns of sides and a turn of the whole cube after them
_SAME = {"r": (("L", 1), "x"), "l": (("R", 1), "x'"), "u": (("D", 1), "y"), "d": (("U", 1), "y'"), "f": (("B", 1), "z"), "b": (("F", 1), "z'"),
         "M": (("R", 1), ("L", -1), "x'"), "E": (("U", 1), ("D", -1), "y'"), "S": (("F", -1), ("B", 1), "z"), "x": ("x",), "y": ("y",), "z": ("z",)}
_ENDS = ("", "", "2", "'")


def sides_only(scramble: str) -> list[str]:
    """The scramble in turns of the six sides. The cube may end up held another way, which is no matter to a solver."""
    now, out = {f: f for f in "URFDLB"}, []                    # which side stands where at the moment
    for t in parse_moves(scramble):
        times = {"": 1, "2": 2, "'": 3}[t[1:]]
        parts = _SAME.get(t[0], ((t[0], 1),))
        out += [now[p[0]] + _ENDS[times * p[1] % 4] for p in parts if isinstance(p, tuple)]
        for p in parts:
            if isinstance(p, str):
                goes = _sides(p)
                for _ in range(times):
                    now = {goes[f]: now[f] for f in now}
    return out


def renamed(scramble: str, f: dict) -> str:
    """The scramble as the solvers see it."""
    return " ".join(f["sides"][t[0]] + t[1:] for t in sides_only(scramble))
