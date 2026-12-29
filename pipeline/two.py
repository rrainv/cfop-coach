"""The 2x2: every position solved, scrambles, and the cases of the methods the app teaches.

The corner at the back, bottom and left never moves with R, U and F, so it tells how the cube is held. The other
seven corners give 7! x 3^6 = 3,674,160 positions. The table holds how far each one is from solved."""
from __future__ import annotations

import random
import threading
import zlib
from functools import lru_cache
from itertools import permutations
from operator import itemgetter

from .cube import Cube, parse_moves
from .paths import user_dir

TURNS = [f + k for f in "RUF" for k in ("", "2", "'")]
NORMAL = {"U": (0, 1, 0), "D": (0, -1, 0), "F": (0, 0, 1), "B": (0, 0, -1), "R": (1, 0, 0), "L": (-1, 0, 0)}
FACE = {n: f for f, n in NORMAL.items()}
# each corner by its faces, up or down first, then clockwise
CORNERS = ["URF", "UFL", "ULB", "UBR", "DFR", "DLF", "DRB", "DBL"]
OPPOSITE = {"Y": "W", "W": "Y", "G": "B", "B": "G", "O": "R", "R": "O"}
COLOUR = {"U": "Y", "D": "W", "F": "G", "B": "B", "R": "O", "L": "R"}


class Problem(ValueError):
    """What is wrong with the colours that were entered."""


def _spot(corner: str) -> tuple:
    return tuple(sum(NORMAL[f][i] for f in corner) for i in range(3))


SPOTS = [_spot(c) for c in CORNERS]
# the four stickers of a side, row by row, as you look straight at it: (corner, face)
_ROWS = {"U": ("ULB", "UBR", "UFL", "URF"), "D": ("DLF", "DFR", "DBL", "DRB"), "F": ("UFL", "URF", "DLF", "DFR"),
         "B": ("UBR", "ULB", "DRB", "DBL"), "R": ("URF", "UBR", "DFR", "DRB"), "L": ("ULB", "UFL", "DBL", "DLF")}


def _faces(cube: Cube) -> dict[str, str]:
    at = {(p, n): c for p, n, c in cube.stickers if 0 not in p}
    return {f: "".join(at[_spot(c), NORMAL[f]] for c in rows) for f, rows in _ROWS.items()}


def net(moves: str) -> dict[str, str]:
    """The six sides after these moves, four letters each."""
    return _faces(Cube.solved().apply(moves))


def solved(cube: Cube) -> bool:
    return all(len(set(v)) == 1 for v in _faces(cube).values())


def play(faces: dict[str, str], moves: str) -> Cube:
    """A cube with these sides, after the moves. Edges and centres are filled with the solved cube and mean nothing."""
    put = {(_spot(c), NORMAL[f]): faces[f][i] for f, rows in _ROWS.items() for i, c in enumerate(rows)}
    return Cube([(p, n, put.get((p, n), c)) for p, n, c in Cube.solved().stickers]).apply(moves)


# ---------------- reading a cube ----------------
def _state(faces: dict[str, str]) -> tuple[tuple, tuple]:
    """Which corner sits where, and how it is turned, seen from the corner at the back, bottom and left."""
    at = {c: [faces[f][_ROWS[f].index(c)] for f in c] for c in CORNERS}
    if any(x not in OPPOSITE for v in at.values() for x in v):
        raise Problem("Some stickers have no colour yet.")
    d, b, l = at["DBL"]
    home = {d: "D", b: "B", l: "L", OPPOSITE[d]: "U", OPPOSITE[b]: "F", OPPOSITE[l]: "R"}
    if len(home) != 6:
        raise Problem("The corner at the back, bottom and left has two colours that never meet.")
    perm, turn = [], []
    names = {frozenset(c): i for i, c in enumerate(CORNERS)}
    for c in CORNERS:
        here = [home[x] for x in at[c]]
        i = names.get(frozenset(here))
        if i is None:
            raise Problem(f"The corner {_where(c)} has two colours that never meet.")
        k = here.index(CORNERS[i][0])
        if here[k:] + here[:k] != list(CORNERS[i]):
            raise Problem(f"The corner {_where(c)} has its colours the wrong way round.")
        perm.append(i), turn.append(k)
    if len(set(perm)) != 8:
        twice = next(i for i in perm if perm.count(i) > 1)
        raise Problem(f"Two corners have the same three colours, one of them {_where(CORNERS[perm.index(twice)])}.")
    if sum(turn) % 3:
        raise Problem("One corner is turned in its place, which no turn of the cube can do. Check the colours, or twist a corner back.")
    return tuple(perm[:7]), tuple(turn[:6])


def _where(c: str) -> str:
    words = {"U": "top", "D": "bottom", "F": "front", "B": "back", "R": "right", "L": "left"}
    return " ".join(["at the", words[c[0]], words[next(f for f in c if f in "FB")], words[next(f for f in c if f in "RL")]])


# ---------------- every position ----------------
_PERMS = list(permutations(range(7)))
_PNO = {p: i for i, p in enumerate(_PERMS)}


def _ono(t) -> int:
    n = 0
    for x in t[:6]:
        n = n * 3 + x
    return n


def _turns_of(n: int) -> list[int]:
    out = []
    for _ in range(6):
        n, x = divmod(n, 3)
        out.insert(0, x)
    return out + [-sum(out) % 3]


@lru_cache(None)
def _tables():
    """For every turn: where each arrangement goes, and where each set of twists goes."""
    perm, twist = [], []
    twists = [_turns_of(n) for n in range(729)]
    for m in TURNS:
        p, t = _state(net(m))
        t = list(t) + [-sum(t) % 3]
        perm.append([_PNO[tuple(q[i] for i in p)] for q in _PERMS])
        twist.append([_ono([(o[p[i]] + t[i]) % 3 for i in range(7)]) for o in twists])
    return perm, twist


_building = threading.Lock()


def _far() -> bytes:
    with _building:                                                         # two pages asking at once must not both build it
        return _table()


@lru_cache(None)
def _table() -> bytes:
    """How many moves each position needs, one byte each. Worked out once and kept with the user's data."""
    path = user_dir() / "two_distances.bin"
    if path.exists():
        try:
            raw = zlib.decompress(path.read_bytes())
            if len(raw) == 5040 * 729:
                return raw
        except zlib.error:
            pass
    perm, twist = _tables()
    # a whole row of 729 twists is moved at once; a row is a number with one byte per position
    moved = []
    for t in twist:
        source = [0] * 729
        for a, b in enumerate(t):
            source[b] = a
        moved.append(itemgetter(*source))
    seen, far = [0] * 5040, [0] * 5040
    front = {0: bytes([1] + [0] * 728)}
    seen[0], depth = int.from_bytes(front[0], "big"), 0
    while front:
        depth += 1
        new: dict[int, int] = {}
        for p, row in front.items():
            for go, pick in zip(perm, moved):
                q = go[p]
                new[q] = new.get(q, 0) | int.from_bytes(bytes(pick(row)), "big")
        front = {}
        for q, row in new.items():
            row &= ~seen[q]
            if row:
                seen[q] |= row
                far[q] += row * depth
                front[q] = row.to_bytes(729, "big")
    raw = b"".join(x.to_bytes(729, "big") for x in far)
    tmp = path.with_suffix(".tmp")
    tmp.write_bytes(zlib.compress(raw, 6))
    tmp.replace(path)
    return raw


def counts() -> list[int]:
    raw = _far()
    return [raw.count(bytes([d])) for d in range(max(raw) + 1)]


def _ways(at: tuple[int, int], moves: int, most: int, rng: random.Random | None = None) -> list[list[str]]:
    """Ways to solve a position in exactly this many moves, never the same side twice in a row."""
    far, (perm, twist), out = _far(), _tables(), []

    def go(p, o, left, last, path):
        if len(out) >= most:
            return
        if not left:
            out.append(path)
            return
        order = list(range(9))
        if rng:
            rng.shuffle(order)
        for m in order:
            q, r = perm[m][p], twist[m][o]
            if m // 3 != last and far[q * 729 + r] < left:
                go(q, r, left - 1, m // 3, path + [TURNS[m]])

    if far[at[0] * 729 + at[1]] <= moves:
        go(*at, moves, -1, [])
    return [p for p in out]


def _at(faces: dict[str, str]) -> tuple[int, int]:
    p, t = _state(faces)
    return _PNO[p], _ono(t)


def solve_faces(faces: dict[str, str], most: int = 12) -> dict:
    """The shortest solutions, with R, U and F only, for a cube held as the colours were given."""
    if set(faces) != set(_ROWS) or any(len(v) != 4 for v in faces.values()):
        raise Problem("Some stickers have no colour yet.")
    at = _at(faces)
    n = _far()[at[0] * 729 + at[1]]
    return {"moves": n, "solutions": [" ".join(s) for s in _ways(at, n, most)]}


def solve(moves: str, most: int = 12) -> dict:
    return solve_faces(net(moves), most)


def invert(moves: list[str]) -> list[str]:
    return [m[0] + {"": "'", "'": "", "2": "2"}[m[1:]] for m in reversed(moves)]


def scramble(rng: random.Random, least: int = 4) -> str:
    """A random position that needs at least four moves, always written in eleven, so the length gives nothing away."""
    while True:
        at = rng.randrange(5040), rng.randrange(729)
        if _far()[at[0] * 729 + at[1]] < least:
            continue
        way = _ways(at, 11, 1, rng)
        if way:
            return " ".join(invert(way[0]))


# ---------------- the cases of Ortega ----------------
# The alg that comes first is the one the picture and the words are held for.
_CASES = [
    ("sune", "top", "Sune", "One yellow corner on top. The next corner to its right shows yellow in front.",
     "Hold the yellow corner at the front left. The front right corner shows yellow in front.", ["R U R' U R U2 R'"]),
    ("antisune", "top", "Anti-Sune", "One yellow corner on top. Held at the front left, the corner to its right shows yellow on the right side.",
     "Hold the yellow corner at the back right. The front left corner shows yellow in front.", ["R U2 R' U' R U' R'"]),
    ("u", "top", "U", "Two yellow corners on top, at the right. The front shows two side colours.",
     "Hold the two yellow corners on top at the right.", ["F R U R' U' F'"]),
    ("t", "top", "T", "Two yellow corners on top, at the right. Yellow in front, at the left end.",
     "Hold the two yellow corners on top at the right. In front, the left sticker is yellow.", ["R U R' U' R' F R F'"]),
    ("l", "top", "L", "Two yellow corners straight across from each other.",
     "Hold them at the back left and the front right, so that the front left corner shows yellow in front.", ["F R' F' R U R U' R'", "F R U' R' U' R U R' F'"]),
    ("pi", "top", "Pi", "One yellow sticker in front, at the right end. Every top sticker is a side colour.",
     "Hold it with one yellow sticker in front, at the right end.", ["R U2 R2 U' R2 U' R2 U2 R", "F R U R' U' R U R' U' F'"]),
    ("h", "top", "H", "Yellow headlights in front. Every top sticker is a side colour.",
     "Hold the yellow headlights in front.", ["R2 U2 R U2 R2"]),
    ("both-bar", "bars", "A bar in both layers", "One bar on top and one at the bottom.",
     "Turn the top until both bars are on the same side, and hold them in front.", ["R2 U' F2 U2 R2 U' F2", "R2 U' B2 U2 R2 U' R2"]),
    ("both-none", "bars", "No bar at all", "Opposite colours next to each other on every side, on top and at the bottom.",
     "Hold it any way you like.", ["R2 F2 R2"]),
    ("bar-none", "bars", "A bar in one layer, none in the other", "One layer has a single bar. The other one has opposite colours on every side.",
     "Turn the cube over if you have to, so that the layer with the bar is on top. Hold the bar in front.", ["R U' R F2 R' U R'", "R' F R' F2 R U' R"]),
    ("one-bar", "bars", "One layer done, a bar in the other", "One layer has bars all around. The other one has a single bar.",
     "Hold the finished layer at the bottom, and the bar in front.", ["R' U R' F2 R F' R' F2 R2", "R U R' F' R U R' U' R' F R2 U' R'"]),
    ("one-none", "bars", "One layer done, no bar in the other", "One layer has bars all around. The other one has opposite colours on every side.",
     "Hold the finished layer at the bottom.", ["R U' R' U' F2 U' R U R' U F2", "F R U' R' U' R U R' F' R U R' U' R' F R F'"]),
]
_AROUND = ("UFL", "ULB", "UBR", "URF")


def bars(faces: dict[str, str], row: int) -> list[str]:
    """The sides where the two corners of the top (0) or the bottom (1) layer have the same colour."""
    return [f for f in "FRBL" if faces[f][2 * row] == faces[f][2 * row + 1]]


def layer(faces: dict[str, str], row: int) -> str:
    return {4: "solved", 1: "bar", 0: "none"}[len(bars(faces, row))]


def layers_of(a: str, b: str) -> str | None:
    """The case for these two layers, whichever of them is on top. None when both are finished."""
    return {("bar", "bar"): "both-bar", ("none", "none"): "both-none", ("bar", "none"): "bar-none",
            ("bar", "solved"): "one-bar", ("none", "solved"): "one-none"}.get(tuple(sorted((a, b))))


def _twists(faces: dict[str, str]) -> tuple[int, ...]:
    """How the four top corners are turned, going around the top. 0: its yellow (or whatever belongs there) is on top."""
    up = OPPOSITE[faces["D"][0]]
    return tuple([faces[f][_ROWS[f].index(c)] for f in c].index(up) for c in _AROUND)


@lru_cache(None)
def _shapes() -> dict[tuple, str]:
    out = {}
    for cid, kind, _, _, _, algs in _CASES:
        if kind == "top":
            t = _twists(net(" ".join(invert(parse_moves(algs[0])))))
            out.update({t[i:] + t[:i]: cid for i in range(4)})
    return out


def shape_of(twists: tuple) -> str | None:
    return _shapes().get(tuple(twists))


def shape(faces: dict[str, str]) -> str | None:
    """Which of the seven tops this is. The bottom has to be one colour. None when the top is done."""
    return shape_of(_twists(faces))


@lru_cache(None)
def _cases() -> tuple:
    out, words = [], {"F": "front", "R": "right", "B": "back", "L": "left"}
    for cid, kind, name, clue, hold, algs in _CASES:
        setup = " ".join(invert(parse_moves(algs[0])))
        listed = []
        for alg in algs:
            for turn in ("", "U", "U2", "U'", "y", "y2", "y'"):
                end = net(f"{setup} {turn} {alg}")
                if len(set(end["U"])) > 1 or len(set(end["D"])) > 1 or (kind == "bars" and {layer(end, 0), layer(end, 1)} != {"solved"}):
                    continue
                last = next((u for u in ("", "U", "U2", "U'") if solved(Cube.solved().apply(f"{setup} {turn} {alg} {u}"))), "")
                listed.append({"alg": alg, "turn": turn, "last": last, "moves": len(parse_moves(alg))})
                break
            else:
                raise ValueError(f"{alg} does not solve {cid}")
        case = {"id": cid, "kind": kind, "name": name, "clue": clue, "hold": hold, "setup": setup, "algs": listed}
        if kind == "bars":
            n = net(setup)
            case["bars"] = [{4: "all", 0: "none"}.get(len(b)) or words[b[0]] for b in (bars(n, 0), bars(n, 1))]
        out.append(case)
    return tuple(out)


def cases() -> list[dict]:
    return [dict(c) for c in _cases()]


def written(faces: dict[str, str], rng: random.Random) -> str:
    """Eleven moves with R, U and F that bring a solved cube to these sides."""
    way = _ways(_at(faces), 11, 1, rng)
    return " ".join(invert(way[0])) if way else " ".join(invert(parse_moves(solve_faces(faces, 1)["solutions"][0])))


def drill(cid: str, rng: random.Random) -> dict:
    """A scramble that leaves this case, from a solved cube with yellow on top. What comes after the alg is random too."""
    case = next((c for c in _cases() if c["id"] == cid), None)
    if not case:
        raise KeyError(cid)
    spin = lambda f: rng.choice(["", f, f + "2", f + "'"])
    before = []
    if case["kind"] == "top":
        for _ in range(2):
            before += [rng.choice([c for c in _cases() if c["kind"] == "bars"])["setup"], spin("U"), spin("D")]
    else:
        flip = rng.choice(["", "x2"])                                       # the two layers can come either way up
        return {"case": cid, "scramble": written(_white_down(net(_clean([case["setup"], flip, spin("y"), spin("U"), spin("D")]))), rng)}
    return {"case": cid, "scramble": written(net(_clean([*before, case["setup"], spin("U")])), rng)}


def _clean(parts: list[str]) -> str:
    return " ".join(p for p in parts if p)


def _white_down(faces: dict[str, str]) -> dict[str, str]:
    """The same case in the colours of a cube with white at the bottom, after it was turned over."""
    if faces["D"][0] == "W":
        return faces
    swap = {"Y": "W", "W": "Y", "G": "B", "B": "G", "O": "O", "R": "R"}       # the colours of a cube turned half round
    return {f: "".join(swap[c] for c in v) for f, v in faces.items()}


# ---------------- the first face ----------------
_OVER = {"D": "", "U": "x2", "F": "x'", "B": "x", "R": "z", "L": "z'"}
_STICKERS = {f: [(CORNERS.index(c), c.index(f)) for c in rows] for f, rows in _ROWS.items()}


def _whole(p: int, o: int) -> list[str]:
    """The sides of a position that are one colour."""
    piece, turn = _PERMS[p] + (7,), _turns_of(o) + [0]
    return [f for f, at in _STICKERS.items() if len({CORNERS[piece[i]][(k - turn[i]) % 3] for i, k in at}) == 1]


def has_layer(faces: dict[str, str], side: str) -> bool:
    """Is this whole layer solved, with its neighbours matching?"""
    end = _faces(play(faces, _OVER[side])) if _OVER[side] else faces
    return len(set(end["D"])) == 1 and layer_done(end)


def layer_done(faces: dict[str, str]) -> bool:
    return len(bars(faces, 1)) == 4


def first_faces(faces: dict[str, str], most: int = 6, deep: int = 5, layers: bool = False) -> list[dict]:
    """The shortest ways to a side of one colour, and the top that each of them leaves. ``layers``: the neighbours have to match too."""
    perm, twist = _tables()
    front, seen, out = [(*_at(faces), -1, [])], set(), []
    for n in range(deep + 1):
        for p, o, _, path in front:
            for f in _whole(p, o):
                alg = " ".join(path)
                end = _faces(play(faces, _clean([alg, _OVER[f]])))
                if layers and not layer_done(end):
                    continue
                top = shape(end)
                if not any(x["colour"] == end["D"][0] and x["top"] == top for x in out):
                    out.append({"alg": alg, "moves": n, "over": _OVER[f], "colour": end["D"][0], "top": top})
        if len(out) >= most or n == deep:
            break
        step = []
        for p, o, last, path in front:
            for m in range(9):
                if m // 3 != last:
                    at = perm[m][p], twist[m][o]
                    if at not in seen:
                        seen.add(at)
                        step.append((*at, m // 3, path + [TURNS[m]]))
        front = step
    return out[:most]
