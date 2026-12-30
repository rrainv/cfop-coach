"""Exact 3D sticker-vector cube simulator (port of the v4 trainer's Sim3D).

Coordinates: x right(+)/left(-), y up(+)/down(-), z front(+)/back(-).
Each sticker is (position, normal, colour). Yellow is U, white D, green F,
blue B, orange R, red L in the solved state (the standard scheme, turned yellow side up).

U-layer mask order (21 chars), matching the seed dataset:
  0-8   U face, rows back->front (z=-1..1), cols left->right (x=-1..1)
  9-11  B-side stickers of the U layer, x=-1..1
  12-14 R-side, z=-1..1
  15-17 F-side, x=-1..1
  18-20 L-side, z=-1..1
"""
from __future__ import annotations

import re
from typing import Callable

Vec = tuple[int, int, int]
Sticker = tuple[Vec, Vec, str]


def _rx(v: Vec) -> Vec: return (v[0], v[2], -v[1])
def _rxi(v: Vec) -> Vec: return (v[0], -v[2], v[1])
def _ry(v: Vec) -> Vec: return (-v[2], v[1], v[0])
def _ryi(v: Vec) -> Vec: return (v[2], v[1], -v[0])
def _rz(v: Vec) -> Vec: return (v[1], -v[0], v[2])
def _rzi(v: Vec) -> Vec: return (-v[1], v[0], v[2])


_MOVES: dict[str, tuple[Callable[[Vec], bool], Callable[[Vec], Vec]]] = {
    "R": (lambda p: p[0] == 1, _rx), "L": (lambda p: p[0] == -1, _rxi),
    "U": (lambda p: p[1] == 1, _ry), "D": (lambda p: p[1] == -1, _ryi),
    "F": (lambda p: p[2] == 1, _rz), "B": (lambda p: p[2] == -1, _rzi),
    "r": (lambda p: p[0] >= 0, _rx), "l": (lambda p: p[0] <= 0, _rxi),
    "u": (lambda p: p[1] >= 0, _ry), "d": (lambda p: p[1] <= 0, _ryi),
    "f": (lambda p: p[2] >= 0, _rz), "b": (lambda p: p[2] <= 0, _rzi),
    "M": (lambda p: p[0] == 0, _rxi), "E": (lambda p: p[1] == 0, _ryi),
    "S": (lambda p: p[2] == 0, _rz),
    "x": (lambda p: True, _rx), "y": (lambda p: True, _ry), "z": (lambda p: True, _rz),
}

_TOKEN = re.compile(r"([RLUDFBMESxyzrludfb])(w)?(2'|2|3|')?")


def parse_moves(s: str) -> list[str]:
    """Tokenise an alg into canonical tokens like ``R``, ``U'``, ``r2``.

    ``Rw`` is normalised to ``r``; ``2'`` and ``''`` forms collapse to ``2`` / ``'``.
    """
    clean = re.sub(r"[()\[\]]", " ", s)
    out: list[str] = []
    for m in _TOKEN.finditer(clean):
        base, wide, mod = m.group(1), m.group(2), m.group(3) or ""
        if wide:
            base = base.lower()
        if mod == "2'":
            mod = "2"
        elif mod == "3":
            mod = "'"
        out.append(base + mod)
    return out


def straight(text: str) -> str:
    """The curly apostrophes that web pages and phones write, as the plain one a move has."""
    return re.sub("[\u2018\u2019\u02bc\u2032\u00b4`]", "'", text)


def typed_moves(text: str) -> str:
    """Moves that somebody typed. ``parse_moves`` skips what it does not know; here that is a ValueError, so nothing is dropped in silence."""
    clean = re.sub(r"[()\[\]]", " ", straight(text))
    odd = [w for w in clean.split() if _TOKEN.sub("", w)]
    if odd:
        raise ValueError(f"The app cannot read \u201c{odd[0][:20]}\u201d. Write moves like R U R' U', with small letters or Rw for two layers.")
    return " ".join(parse_moves(clean))


def _split(tok: str) -> tuple[str, int]:
    base, mod = tok[0], tok[1:]
    return base, {"": 1, "2": 2, "'": 3}[mod]


class Cube:
    __slots__ = ("stickers",)

    def __init__(self, stickers: list[Sticker]):
        self.stickers = stickers

    @classmethod
    def solved(cls) -> "Cube":
        out: list[Sticker] = []
        faces = [((0, 1, 0), "Y"), ((0, -1, 0), "W"), ((0, 0, 1), "G"),
                 ((0, 0, -1), "B"), ((1, 0, 0), "O"), ((-1, 0, 0), "R")]
        for n, col in faces:
            for x in (-1, 0, 1):
                for y in (-1, 0, 1):
                    for z in (-1, 0, 1):
                        if (n[0] and x == n[0]) or (n[1] and y == n[1]) or (n[2] and z == n[2]):
                            out.append(((x, y, z), n, col))
        return cls(out)

    def apply(self, moves: list[str] | str) -> "Cube":
        toks = parse_moves(moves) if isinstance(moves, str) else moves
        cur = self.stickers
        for tok in toks:
            base, reps = _split(tok)
            pred, fn = _MOVES[base]
            for _ in range(reps):
                cur = [(fn(p), fn(n), c) if pred(p) else (p, n, c) for p, n, c in cur]
        return Cube(cur)

    # -- orientation helpers -------------------------------------------------
    def _centre_normal(self, colour: str) -> Vec:
        for p, n, c in self.stickers:
            if p == n and c == colour:
                return n
        raise ValueError(colour)

    def normalised(self) -> "Cube":
        """Rotate so the yellow centre is on U (green F is handled in is_solved)."""
        table = {(0, 1, 0): [], (0, -1, 0): ["x2"], (0, 0, 1): ["x"], (0, 0, -1): ["x'"],
                 (1, 0, 0): ["z'"], (-1, 0, 0): ["z"]}
        return self.apply(table[self._centre_normal("Y")])

    def is_solved(self) -> bool:
        """Solved up to whole-cube rotation (centres define the colours)."""
        s = self.normalised()
        table = {(0, 0, 1): [], (-1, 0, 0): ["y'"], (1, 0, 0): ["y"], (0, 0, -1): ["y2"]}
        s = s.apply(table[s._centre_normal("G")])
        face = {(0, -1, 0): "W", (0, 0, 1): "G", (0, 0, -1): "B", (1, 0, 0): "O", (-1, 0, 0): "R",
                (0, 1, 0): "Y"}
        return all(c == face[n] for p, n, c in s.stickers)

    def u_layer_solved_below(self) -> bool:
        """Yellow on top and the two bottom layers solved (what an OLL alg must leave)."""
        s = self.normalised()
        table = {(0, 0, 1): [], (-1, 0, 0): ["y'"], (1, 0, 0): ["y"], (0, 0, -1): ["y2"]}
        s = s.apply(table[s._centre_normal("G")])
        face = {(0, -1, 0): "W", (0, 0, 1): "G", (0, 0, -1): "B", (1, 0, 0): "O", (-1, 0, 0): "R"}
        for p, n, c in s.stickers:
            if n[1] == 1 and p[1] == 1 and c != "Y":
                return False
            if p[1] <= 0 and c != face[n]:
                return False
        return True

    def u_layer_mask(self) -> str:
        s = self.normalised()
        m = {(p, n): c for p, n, c in s.stickers}
        bit = lambda p, n: "1" if m.get((p, n)) == "Y" else "0"
        out = ""
        for z in (-1, 0, 1):
            for x in (-1, 0, 1):
                out += bit((x, 1, z), (0, 1, 0))
        for x in (-1, 0, 1):
            out += bit((x, 1, -1), (0, 0, -1))
        for z in (-1, 0, 1):
            out += bit((1, 1, z), (1, 0, 0))
        for x in (-1, 0, 1):
            out += bit((x, 1, 1), (0, 0, 1))
        for z in (-1, 0, 1):
            out += bit((-1, 1, z), (-1, 0, 0))
        return out

    def f2l_solved(self) -> bool:
        """Cross + all four F2L slots solved (U layer unconstrained)."""
        s = self.normalised()
        table = {(0, 0, 1): [], (-1, 0, 0): ["y'"], (1, 0, 0): ["y"], (0, 0, -1): ["y2"]}
        s = s.apply(table[s._centre_normal("G")])
        face = {(0, -1, 0): "W", (0, 0, 1): "G", (0, 0, -1): "B", (1, 0, 0): "O", (-1, 0, 0): "R"}
        return all(c == face[n] for p, n, c in s.stickers if p[1] <= 0)

    def held(self) -> "Cube":
        """The same cube turned as you hold it: yellow up, green front."""
        s = self.normalised()
        table = {(0, 0, 1): [], (-1, 0, 0): ["y'"], (1, 0, 0): ["y"], (0, 0, -1): ["y2"]}
        return s.apply(table[s._centre_normal("G")])

    def view27(self) -> str:
        """U, F, R faces (9 colours each) with yellow up / green front. Faces read as seen from outside:
        U rows back->front, F and R rows top->bottom; F cols left->right, R cols front->back."""
        m = {(p, n): c for p, n, c in self.held().stickers}
        out = ""
        for z in (-1, 0, 1):
            out += "".join(m[((x, 1, z), (0, 1, 0))] for x in (-1, 0, 1))
        for y in (1, 0, -1):
            out += "".join(m[((x, y, 1), (0, 0, 1))] for x in (-1, 0, 1))
        for y in (1, 0, -1):
            out += "".join(m[((1, y, z), (1, 0, 0))] for z in (1, 0, -1))
        return out

    def facelets(self) -> str:
        """Kociemba facelet string (URFDLB order) of the yellow-up / green-front orientation."""
        s = self.normalised()
        table = {(0, 0, 1): [], (-1, 0, 0): ["y'"], (1, 0, 0): ["y"], (0, 0, -1): ["y2"]}
        s = s.apply(table[s._centre_normal("G")])
        m = {(p, n): c for p, n, c in s.stickers}
        letter = {"Y": "U", "O": "R", "G": "F", "W": "D", "R": "L", "B": "B"}
        rng = (-1, 0, 1)
        out = []
        out += [m[((x, 1, z), (0, 1, 0))] for z in rng for x in rng]                       # U
        out += [m[((1, y, z), (1, 0, 0))] for y in (1, 0, -1) for z in (1, 0, -1)]          # R
        out += [m[((x, y, 1), (0, 0, 1))] for y in (1, 0, -1) for x in rng]                 # F
        out += [m[((x, -1, z), (0, -1, 0))] for z in (1, 0, -1) for x in rng]               # D
        out += [m[((-1, y, z), (-1, 0, 0))] for y in (1, 0, -1) for z in rng]               # L
        out += [m[((x, y, -1), (0, 0, -1))] for y in (1, 0, -1) for x in (1, 0, -1)]        # B
        return "".join(letter[c] for c in out)

    def back_left(self) -> str:
        """U-layer side stickers the 27-view cannot see: Back (x=-1..1) then Left (z=-1..1)."""
        m = {(p, n): c for p, n, c in self.held().stickers}
        return ("".join(m[((x, 1, -1), (0, 0, -1))] for x in (-1, 0, 1))
                + "".join(m[((-1, 1, z), (-1, 0, 0))] for z in (-1, 0, 1)))

    def without_last_layer(self) -> "Cube":
        """Copy with every last-layer piece blanked to 'X' (centres kept), so F2L diagrams show only what matters."""
        colours: dict = {}
        for p, _n, c in self.stickers:
            colours.setdefault(p, set()).add(c)
        return Cube([(p, n, "X" if "Y" in colours[p] and sum(map(abs, p)) > 1 else c) for p, n, c in self.stickers])

    def net(self) -> dict:
        """Every face as 9 colour letters (read as seen from outside), in the cube's current orientation."""
        m = {(p, n): c for p, n, c in self.stickers}
        r, d = (-1, 0, 1), (1, 0, -1)
        faces = {"U": [((x, 1, z), (0, 1, 0)) for z in r for x in r], "D": [((x, -1, z), (0, -1, 0)) for z in d for x in r],
                 "F": [((x, y, 1), (0, 0, 1)) for y in d for x in r], "B": [((x, y, -1), (0, 0, -1)) for y in d for x in d],
                 "R": [((1, y, z), (1, 0, 0)) for y in d for z in d], "L": [((-1, y, z), (-1, 0, 0)) for y in d for z in r]}
        return {f: "".join(m[k] for k in keys) for f, keys in faces.items()}

    @classmethod
    def from_facelets(cls, facelets: str, colours: dict) -> "Cube":
        """Inverse of ``facelets``: a URFDLB string, with ``colours`` mapping each face letter to a sticker colour."""
        r, d = (-1, 0, 1), (1, 0, -1)
        order = ([((x, 1, z), (0, 1, 0)) for z in r for x in r] + [((1, y, z), (1, 0, 0)) for y in d for z in d]
                 + [((x, y, 1), (0, 0, 1)) for y in d for x in r] + [((x, -1, z), (0, -1, 0)) for z in d for x in r]
                 + [((-1, y, z), (-1, 0, 0)) for y in d for z in r] + [((x, y, -1), (0, 0, -1)) for y in d for x in d])
        return cls([(p, n, colours[ch]) for (p, n), ch in zip(order, facelets)])

    def back_left_full(self) -> str:
        """All three layers of Back (rows top->bottom, x=-1..1) then Left (z=-1..1), for unfolded F2L diagrams."""
        net = self.net()
        back, left = net["B"], net["L"]                      # net reads each face as seen from outside
        return "".join(back[r * 3:r * 3 + 3][::-1] for r in range(3)) + left
