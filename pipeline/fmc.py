"""Fewest moves: counting, checking, reading a draft, insertions, and short ways into a solve. Everything is searched on
the simulator's own turns, nothing is typed in.

Two directions. A solver may also work on the inverse scramble. Moves found there are written in brackets, and the finished
solution is: the normal moves, then the bracket moves undone. While drafting, the cube to look at is therefore
``undo(brackets) scramble normal``.

The modern method is a chain of smaller and smaller groups. In the frame used here:
  EO    every edge can be solved without quarter turns of F and B
  DR    also: corners show U or D colours on U and D, and the four middle edges are in the middle. Left: U D R2 L2 F2 B2
  HTR   half turns alone finish it
For each step there is a table of exact distances, so the next moves are read off instead of searched. The other axes are the
same problem on a cube held differently (``FRAMES``)."""
from __future__ import annotations

import re
from collections import deque
from functools import lru_cache
from itertools import combinations

from .commutator import _ALL, _IDENT, _PAD, _SIZE, _STEP, cancel
from .cube import Cube, parse_moves
from .paths import user_dir

FACES = "URFDLB"
TURNS = [f + m for f in FACES for m in ("", "2", "'")]
LIMIT = 80                       # WCA E2d1: longest solution, turns of the whole cube included


def undo(moves: list[str]) -> list[str]:
    return [m if m[1:] == "2" else m[0] if m[1:] == "'" else m + "'" for m in reversed(moves)]


# ---------------- reading what somebody wrote ----------------
_WORD = re.compile(r"(?:([RLUDFB])w|([RLUDFBrludfbxyzMES]))(2'|'2|2|3|')?")


class Unreadable(ValueError):
    pass


def read(text: str) -> list[str]:
    """Moves as the rules allow them: face turns, wide turns and turns of the whole cube. Raises Unreadable with the reason."""
    clean = re.sub(r"[\s().,*\[\]]+", " ", str(text).replace("’", "'").replace("‘", "'").replace("`", "'").replace("´", "'"))
    out, i = [], 0
    while i < len(clean):
        if clean[i] == " ":
            i += 1
            continue
        m = _WORD.match(clean, i)
        if not m:
            raise Unreadable(f"“{clean[i:].split(' ')[0][:12]}” is not a move.")
        wide, plain, mod = m.groups()
        if plain and plain in "MES":
            raise Unreadable(f"{m.group(0)} is not allowed in fewest moves. Write a middle layer turn as two turns, for example M as R L' x'.")
        if mod == "3":
            raise Unreadable(f"{m.group(0)} is not a move. Write {m.group(0)[0]}' for three quarter turns.")
        out.append((wide.lower() if wide else plain) + {"2'": "2", "'2": "2", None: ""}.get(mod, mod))
        i = m.end()
    return out


_NORMAL = {"U": (0, 1, 0), "D": (0, -1, 0), "F": (0, 0, 1), "B": (0, 0, -1), "R": (1, 0, 0), "L": (-1, 0, 0)}
_FACE = {n: f for f, n in _NORMAL.items()}
_WIDE = {"r": ("L", "x"), "l": ("R", "x'"), "u": ("D", "y"), "d": ("U", "y'"), "f": ("B", "z"), "b": ("F", "z'")}


@lru_cache(maxsize=None)
def _spin(rotation: str) -> dict[str, str]:
    """After this turn of the whole cube: which face of the cube as it was held before sits at U, R, F..."""
    colour = {n: c for p, n, c in Cube.solved().stickers if p == n}
    back = {c: _FACE[n] for n, c in colour.items()}
    return {_FACE[n]: back[c] for p, n, c in Cube.solved().apply(rotation).stickers if p == n}


def plain(moves: list[str]) -> list[str]:
    """The same turns without wide moves and without turning the cube: what happens to a cube that stays put."""
    return follow(moves, {f: f for f in FACES})[0]


def follow(moves: list[str], at: dict) -> tuple[list[str], dict]:
    """plain() for a cube that is held as ``at`` says, and how it is held afterwards."""
    out = []
    for m in moves:
        rotation = None
        if m[0] in _WIDE:
            face, rotation = _WIDE[m[0]]
            out.append(at[face] + m[1:])
            rotation = rotation[0] + {"": "", "2": "2", "'": "'"}[m[1:]] if len(rotation) == 1 else rotation[0] + {"": "'", "2": "2", "'": ""}[m[1:]]
        elif m[0] in "xyz":
            rotation = m
        else:
            out.append(at[m[0]] + m[1:])
        if rotation:
            turn = _spin(rotation)
            at = {f: at[turn[f]] for f in FACES}
    return out, at


def count(moves: list[str]) -> int:
    """Outer block turns: a wide turn is one, turning the whole cube is none."""
    return sum(m[0] not in "xyz" for m in moves)


def check(scramble: str, solution: str) -> dict:
    """{"ok", "moves"} or {"ok": False, "why"}; and ``shorter`` when turns next to each other cancel."""
    try:
        moves = read(solution)
    except Unreadable as e:
        return {"ok": False, "why": str(e), "moves": None}
    n = count(moves)
    if not moves:
        return {"ok": False, "why": "There are no moves yet.", "moves": 0}
    if len(moves) > LIMIT:
        return {"ok": False, "why": f"That is {len(moves)} moves with turns of the whole cube. The rules allow {LIMIT}.", "moves": n, "kind": "long"}
    short = cancel(plain(moves))
    out = {"ok": Cube.solved().apply(scramble).apply(moves).is_solved(), "moves": n}
    if not out["ok"]:
        left = describe(plain(parse_moves(scramble)) + plain(moves))
        out["why"] = "The cube is not solved after this." + (f" {left['left']}." if left["left"] else "")
    if len(short) < n:
        out["shorter"] = {"moves": len(short), "solution": " ".join(short)}
    back = cancel(undo(plain(parse_moves(scramble))))
    if out["ok"] and len(back) >= 15 and short == back:      # on a few moves, undoing them is simply the solution
        return {"ok": False, "why": "This is the scramble undone. The rules do not allow that, so it does not count.", "moves": n, "kind": "copied"}
    if copied(scramble, moves):
        out["warning"] = "It starts with the scramble undone. A judge may not accept that."
    return out


def copied(scramble: str, moves: list[str]) -> bool:
    """E2e: not derived from the scramble; four or more moves of the inverse scramble at the start are the example given."""
    back = undo(plain(parse_moves(scramble)))
    return len(moves) >= 4 and plain(moves)[:4] == back[:4]


# ---------------- pieces ----------------
_CORNER = [(1, 1, 1), (-1, 1, 1), (-1, 1, -1), (1, 1, -1), (1, -1, 1), (-1, -1, 1), (-1, -1, -1), (1, -1, -1)]
_EDGE = [(1, 1, 0), (0, 1, 1), (-1, 1, 0), (0, 1, -1), (1, -1, 0), (0, -1, 1), (-1, -1, 0), (0, -1, -1),
         (1, 0, 1), (-1, 0, 1), (-1, 0, -1), (1, 0, -1)]


def _main(p) -> int:
    """The side of an edge place that counts for EO: U or D, and F or B for the middle ones."""
    return 1 if p[1] else 2


def _cubies(moves: list[str]):
    """(cp, co, ep, eo): which piece is at each place, and how it is turned, after these face turns on a solved cube."""
    state = _IDENT
    for m in moves:
        state = state.translate(_STEP[m])
    cp, co, ep, eo = [0] * 8, [0] * 8, [0] * 12, [0] * 12
    for i, (p, n) in enumerate(_ALL[:48]):
        q, k = _ALL[state[i]]
        if i < 24 and n[1]:                                         # the U or D sticker of a corner
            j = _CORNER.index(q)
            axis = next(a for a in range(3) if k[a])
            hand = q[0] * q[1] * q[2]
            cp[j], co[j] = _CORNER.index(p), 0 if axis == 1 else (1 if (axis == 0) == (hand > 0) else 2)
        elif i >= 24 and n[_main(p)]:
            j = _EDGE.index(q)
            ep[j], eo[j] = _EDGE.index(p), 0 if k[_main(q)] else 1
    return cp, co, ep, eo


_ONE = {m: _cubies([m]) for m in TURNS}


def _then(s, m):
    """The state one turn later."""
    cp, co, ep, eo = s
    p, q, r, t = _ONE[m]
    return ([cp[i] for i in p], [(co[i] + q[j]) % 3 for j, i in enumerate(p)], [ep[i] for i in r], [eo[i] ^ t[j] for j, i in enumerate(r)])


# ---------------- frames: the same cube held another way ----------------
def _frame(rotation: str) -> dict[str, str]:
    turn = _spin(rotation) if rotation else {f: f for f in FACES}
    return {turn[f]: f for f in FACES}                              # a face of the cube -> what it is called when held like this


# name -> (EO axis, DR axis) and the letters. The first letter pair is the axis whose quarter turns flip edges.
FRAMES = {(eo, dr): _frame(r) for (eo, dr), r in {("FB", "UD"): "", ("RL", "UD"): "y", ("FB", "RL"): "z", ("UD", "RL"): "z y",
                                                   ("RL", "FB"): "x y", ("UD", "FB"): "x"}.items()}


def rename(moves: list[str], names: dict[str, str]) -> list[str]:
    return [names[m[0]] + m[1:] for m in moves]


def _back(names: dict[str, str]) -> dict[str, str]:
    return {v: k for k, v in names.items()}


# ---------------- EO, DR, HTR, finish: exact distances ----------------
_EO_KEEP = [m for m in TURNS if m[0] not in "FB" or m[1:] == "2"]
_DR_KEEP = [m for m in TURNS if m[0] in "UD" or m[1:] == "2"]
_HALF = [f + "2" for f in FACES]
_SLICES = {c: i for i, c in enumerate(combinations(range(12), 4))}
_PLACES = list(_SLICES)


def _co(co) -> int:
    n = 0
    for v in co[:7]:
        n = n * 3 + v
    return n


def _eo(eo) -> int:
    n = 0
    for v in eo[:11]:
        n = n * 2 + v
    return n


def _sl(ep) -> int:
    return _SLICES[tuple(j for j, e in enumerate(ep) if e >= 8)]


@lru_cache(maxsize=None)
def _steps():
    """How every turn moves the three coordinates."""
    co, eo, sl = {}, {}, {}
    for m in TURNS:
        p, q, r, t = _ONE[m]
        rows = []
        for n in range(2187):
            v, k = [0] * 8, n
            for i in range(6, -1, -1):
                k, v[i] = divmod(k, 3)
            v[7] = -sum(v[:7]) % 3
            rows.append(_co([(v[i] + q[j]) % 3 for j, i in enumerate(p)]))
        co[m] = rows
        rows = []
        for n in range(2048):
            v = [(n >> (10 - i)) & 1 for i in range(11)]
            v.append(sum(v) % 2)
            rows.append(_eo([v[i] ^ t[j] for j, i in enumerate(r)]))
        eo[m] = rows
        sl[m] = [_SLICES[tuple(j for j, i in enumerate(r) if i in c)] for c in _PLACES]
    return co, eo, sl


def _cached(name: str, size: int, build) -> bytes:
    path = user_dir() / f"fmc_{name}.bin"
    try:
        raw = path.read_bytes()
        if len(raw) == size:
            return raw
    except OSError:
        pass
    raw = bytes(build())
    try:
        path.write_bytes(raw)
    except OSError:
        pass
    return raw


@lru_cache(maxsize=None)
def _eo_far() -> list[int]:
    _, eo, _ = _steps()
    far, line = [99] * 2048, [0]
    far[0] = 0
    for n in line:
        for m in TURNS:
            if far[eo[m][n]] == 99:
                far[eo[m][n]] = far[n] + 1
                line.append(eo[m][n])
    return far


@lru_cache(maxsize=None)
def _dr_far() -> bytes:
    def build():
        co, _, sl = _steps()
        pairs = [(co[m], [v for v in sl[m]]) for m in _EO_KEEP]
        far = bytearray(b"\xff") * (2187 * 495)
        home = _sl(list(range(12)))
        far[home], line, d = 0, [home], 0
        while line:
            d, new = d + 1, []
            for n in line:
                c, s = divmod(n, 495)
                for tc, ts in pairs:
                    k = tc[c] * 495 + ts[s]
                    if far[k] == 255:
                        far[k] = d
                        new.append(k)
            line = new
        return far
    return _cached("dr", 2187 * 495, build)


def _orbit(start: tuple, moves, act) -> dict:
    """{state: distance} for everything these moves reach."""
    far, line = {start: 0}, deque([start])
    while line:
        s = line.popleft()
        for m in moves:
            t = act(s, m)
            if t not in far:
                far[t] = far[s] + 1
                line.append(t)
    return far


def _corners_after(s, m):
    return tuple(s[i] for i in _ONE[m][0])


def _edges_after(s, m):
    return tuple(s[i] for i in _ONE[m][2])


@lru_cache(maxsize=None)
def _half_corners() -> list:
    return sorted(_orbit(tuple(range(8)), _HALF, _corners_after))


@lru_cache(maxsize=None)
def _coset(cp: tuple) -> tuple:
    """A name shared by all corner states that half turns of a finished cube can't tell apart."""
    return min(tuple(h[i] for i in cp) for h in _half_corners())


def _belt(ep) -> tuple:
    """For the eight edges of U and D: does it belong to the M or to the S layer?"""
    return tuple(e % 2 for e in ep[:8])


@lru_cache(maxsize=None)
def _htr_far() -> dict:
    start = (_coset(tuple(range(8))), _belt(range(12)))
    return _orbit(start, _DR_KEEP, lambda s, m: (_coset(_corners_after(s[0], m)), tuple(s[1][i] for i in _ONE[m][2][:8])))


@lru_cache(maxsize=None)
def _end_index():
    corners = {c: i for i, c in enumerate(_half_corners())}
    edges = {e: i for i, e in enumerate(sorted(_orbit(tuple(range(12)), _HALF, _edges_after)))}
    ct = [[corners[_corners_after(c, m)] for c in corners] for m in _HALF]
    et = [[edges[_edges_after(e, m)] for e in edges] for m in _HALF]
    return corners, edges, ct, et


@lru_cache(maxsize=None)
def _end_far() -> bytes:
    corners, edges, ct, et = _end_index()

    def build():
        size = len(edges)
        far = bytearray(b"\xff") * (len(corners) * size)
        home = corners[tuple(range(8))] * size + edges[tuple(range(12))]
        far[home], line, d = 0, [home], 0
        while line:
            d, new = d + 1, []
            for n in line:
                c, e = divmod(n, size)
                for tc, te in zip(ct, et):
                    k = tc[c] * size + te[e]
                    if far[k] == 255:
                        far[k] = d
                        new.append(k)
            line = new
        return far
    return _cached("end", len(corners) * len(edges), build)


def warm() -> None:
    _steps(), _eo_far(), _dr_far(), _htr_far(), _end_far(), _block_far(), three_cycles()


def _downhill(state, far, act, moves, extra: int, most: int):
    """Move lists that reach distance 0 in at most ``extra`` more turns than needed, shortest first."""
    out = []
    for length in range(far(state), far(state) + extra + 1):
        def go(s, left, path):
            if len(out) >= most:
                return
            d = far(s)
            if d > left:
                return
            if left == 0:
                out.append(path)
                return
            for m in moves:
                if path and (m[0] == path[-1][0] or (m[0] + path[-1][0]) in ("UD", "RL", "FB")):
                    continue                                        # one order for turns of opposite sides
                go(act(s, m), left - 1, [*path, m])
        go(state, length, [])
    return out


def eos(state, extra: int = 1, most: int = 60) -> list[list[str]]:
    _, eo, _ = _steps()
    return _downhill(_eo(state[3]), _eo_far().__getitem__, lambda s, m: eo[m][s], TURNS, extra, most)


def drs(state, extra: int = 0, most: int = 12) -> list[list[str]]:
    co, _, sl = _steps()
    far = _dr_far()
    return _downhill((_co(state[1]), _sl(state[2])), lambda s: far[s[0] * 495 + s[1]], lambda s, m: (co[m][s[0]], sl[m][s[1]]), _EO_KEEP, extra, most)


def htrs(state, extra: int = 0, most: int = 12) -> list[list[str]]:
    far = _htr_far()
    return _downhill((_coset(tuple(state[0])), _belt(state[2])), far.__getitem__,
                     lambda s, m: (_coset(_corners_after(s[0], m)), tuple(s[1][i] for i in _ONE[m][2][:8])), _DR_KEEP, extra, most)


def ends(state, most: int = 1) -> list[list[str]]:
    corners, edges, ct, et = _end_index()
    far, size, no = _end_far(), len(edges), {m: i for i, m in enumerate(_HALF)}
    return _downhill((corners[tuple(state[0])], edges[tuple(state[2])]), lambda s: far[s[0] * size + s[1]],
                     lambda s, m: (ct[no[m]][s[0]], et[no[m]][s[1]]), _HALF, 0, most)


def _run(state, moves):
    for m in moves:
        state = _then(state, m)
    return state


def chain(scramble: str, normal=(), inverse_side=()) -> dict:
    """A whole solution through EO, DR and HTR: the best one over six ways to hold the cube and both directions. ``normal`` and
    ``inverse_side`` are moves that are done already: they stay, and what cancels with them is not counted."""
    best = None
    base = [*undo(inverse_side), *plain(parse_moves(scramble)), *normal]
    dr_far = _dr_far()
    for inverse in (False, True):
        start = undo(base) if inverse else base
        for (axis, target), names in FRAMES.items():
            s0 = _cubies(rename(start, names))
            done = rename([*inverse_side] if inverse else [*normal], names)               # what the new moves follow
            other = rename(undo(normal) if inverse else undo(inverse_side), names)         # and what comes after them
            tries = []
            for a in eos(s0, 1, 80):
                s1 = _run(s0, a)
                tries.append((len(a) + dr_far[_co(s1[1]) * 495 + _sl(s1[2])], a, s1))
            for _, a, s1 in sorted(tries, key=lambda t: t[0])[:14]:
                for b in drs(s1, 0, 20):
                    s2 = _run(s1, b)
                    for c in htrs(s2, 0, 4):
                        s3 = _run(s2, c)
                        d = ends(s3)[0]
                        total = len(cancel([*done, *a, *b, *c, *d, *other]))
                        if best is None or total < best[0]:
                            back = _back(names)
                            best = total, inverse, axis, target, [rename(x, back) for x in (a, b, c, d)]
    total, inverse, axis, target, parts = best
    whole = cancel([m for p in parts for m in p])
    return {"moves": total, "inverse": inverse, "eo": axis, "dr": target, "steps": [" ".join(p) for p in parts],
            "solution": " ".join(cancel([*normal, *(undo(whole) if inverse else whole), *undo(inverse_side)]))}


# ---------------- 2x2x2 blocks: exact distances ----------------
_CORNER_FRAMES = {}
for _r in ("", "y", "y2", "y'", "x2", "x2 y", "x2 y2", "x2 y'"):
    _names = _frame(_r)
    _CORNER_FRAMES[frozenset(f for f, held in _names.items() if held in "DBL")] = _names
_NUM = {loc: i for i, loc in enumerate(_ALL)}
_BLOCK = (_NUM[(-1, -1, -1), (0, -1, 0)], _NUM[(0, -1, -1), (0, -1, 0)] - 24, _NUM[(-1, -1, 0), (0, -1, 0)] - 24, _NUM[(-1, 0, -1), (0, 0, -1)] - 24)


@lru_cache(maxsize=None)
def _block_far() -> bytes:
    """How many turns the block at the bottom, back and left needs, for every place its four pieces can be."""
    def build():
        turns = [([_STEP[m][i] for i in range(24)], [_STEP[m][i] - 24 for i in range(24, 48)]) for m in TURNS]
        far = bytearray(b"\xff") * 24 ** 4
        line = [_BLOCK]
        far[_block_at(_BLOCK)] = 0
        for s in line:
            d = far[_block_at(s)] + 1
            c, x, y, z = s
            for ct, et in turns:
                n = ct[c], et[x], et[y], et[z]
                k = _block_at(n)
                if far[k] == 255:
                    far[k] = d
                    line.append(n)
        return far
    return _cached("block", 24 ** 4, build)


def _block_at(s) -> int:
    return ((s[0] * 24 + s[1]) * 24 + s[2]) * 24 + s[3]


def _block_step(s, m):
    t = _STEP[m]
    return t[s[0]], t[s[1] + 24] - 24, t[s[2] + 24] - 24, t[s[3] + 24] - 24


def blocks(scramble: str) -> list[dict]:
    """The shortest 2x2x2 blocks: {at: "DBL", alg, moves, inverse}, for all eight corners and both directions."""
    base, far, out = plain(parse_moves(scramble)), _block_far(), []
    for inverse in (False, True):
        for corner, names in _CORNER_FRAMES.items():
            s = _BLOCK
            for m in rename(undo(base) if inverse else base, names):
                s = _block_step(s, m)
            for alg in _downhill(s, lambda x: far[_block_at(x)], _block_step, TURNS, 0, 4):
                out.append({"at": "".join(f for f in "UDFBRL" if f in corner), "alg": " ".join(rename(alg, _back(names))), "moves": len(alg), "inverse": inverse})
    return sorted(out, key=lambda x: (x["moves"], x["inverse"], x["at"]))


def starts(scramble: str) -> list[dict]:
    """The shortest EO for each axis and direction, and how far the nearest DR is from the best of them."""
    base, out, far = plain(parse_moves(scramble)), [], _dr_far()
    for inverse in (False, True):
        for axis in ("FB", "RL", "UD"):
            found: dict = {}
            for (eo, target), names in FRAMES.items():
                if eo != axis:
                    continue
                s0 = _cubies(rename(undo(base) if inverse else base, names))
                back = _back(names)
                for a in eos(s0, 0, 40):
                    s1 = _run(s0, a)
                    alg = " ".join(rename(a, back))
                    d = far[_co(s1[1]) * 495 + _sl(s1[2])]
                    if alg not in found or d < found[alg]["dr"]:
                        found[alg] = {"alg": alg, "dr": d, "target": target}
            best = sorted(found.values(), key=lambda x: (x["dr"], x["alg"]))[:3]
            out.append({"axis": axis, "inverse": inverse, "moves": len(best[0]["alg"].split()), "found": len(found), "best": best})
    return out


FRAME_MOVES = ["R'", "U'", "F"]           # an official fewest moves scramble begins and ends with these


def scramble(rng, tables: bool) -> dict:
    """A scramble between R' U' F and R' U' F, so that turns at its ends can't cancel into a solution. The position itself is
    random when the solver's tables are ready."""
    from . import randstate
    while True:
        if tables:
            aim = randstate.random_state_scramble()["scramble"]
            strip = undo(FRAME_MOVES)
            body = randstate.scramble_for(Cube.solved().apply([*strip, *parse_moves(aim), *strip]).facelets()).split()
        else:
            body = cancel([rng.choice(TURNS) for _ in range(24)])
        whole = [*FRAME_MOVES, *body, *FRAME_MOVES]
        if len(cancel(whole)) == len(whole):
            return {"scramble": " ".join(whole), "random_state": tables}


# ---------------- what is finished on a cube ----------------
_CN = {p: "".join(_FACE[tuple(v if i == a else 0 for i, v in enumerate(p))] for a in (1, 2, 0)) for p in _CORNER}
_EN = {p: "".join(_FACE[tuple(v if i == a else 0 for i, v in enumerate(p))] for a in (1, 2, 0) if p[a]) for p in _EDGE}


def _cycles(perm, turned) -> tuple[list[int], int]:
    """Lengths of the cycles, and how many pieces are in place but turned."""
    seen, out = set(), []
    for i in range(len(perm)):
        n, j = 0, i
        while j not in seen:
            seen.add(j)
            j, n = perm[j], n + 1
        if n > 1:
            out.append(n)
    return sorted(out, reverse=True), sum(perm[i] == i and bool(t) for i, t in enumerate(turned))


def _left(kind: str, cycles: list[int], turned: int) -> str:
    n = sum(cycles) + turned
    if not n:
        return ""
    if cycles == [3] and not turned:
        return f"3 {kind}s in a cycle"
    if cycles == [5] and not turned:
        return f"5 {kind}s in a cycle"
    if cycles == [2, 2] and not turned:
        return f"2 pairs of {kind}s swapped"
    if cycles == [2] and not turned:
        return f"2 {kind}s swapped"
    if not cycles:
        return f"{n} {kind}s {'twisted' if kind == 'corner' else 'flipped'}"
    return f"{n} {kind}s"


def describe(moves: list[str]) -> dict:
    """What a cube has after these face turns: {solved, blocks, best, eo: {axis: bad edges}, dr: [axes], htr, left}."""
    state = _cubies(moves)
    cp, co, ep, eo = state
    home_c = {_CORNER[i] for i in range(8) if cp[i] == i and not co[i]}
    home_e = {_EDGE[i] for i in range(12) if ep[i] == i and not eo[i]}
    small = [c for c in _CORNER if c in home_c and all(tuple(0 if i == a else v for i, v in enumerate(c)) in home_e for a in range(3))]
    pair = [(a, b) for a, b in combinations(small, 2) if sum(x != y for x, y in zip(a, b)) == 1]
    best = ""
    for up in _NORMAL.values():                                     # finished except a last layer (and one slot)
        axis, side = next((a, v) for a, v in enumerate(up) if v)
        low = [c for c in _CORNER if c[axis] != side]
        flat = [e for e in _EDGE if e[axis] == -side]
        belt = [e for e in _EDGE if e[axis] == 0]
        if all(e in home_e for e in flat):
            ready = sum(c in home_c and tuple(0 if i == axis else v for i, v in enumerate(c)) in home_e for c in low)
            if ready == 4 and all(e in home_e for e in belt):
                best = "Everything but one layer"
            elif ready == 3 and not best:
                best = "Everything but one layer and one pair"
    n = 8 - len(home_c) + 12 - len(home_e)
    if not best and pair:
        best = "2x2x3 block"
    if not best and small:
        best = "2x2x2 block" if len(small) == 1 else f"{len(small)} separate 2x2x2 blocks"
    bad, dr, htr = {}, [], False
    for (axis, target), names in FRAMES.items():
        s = _cubies(rename(moves, names))
        bad[axis] = sum(s[3])
        if not any(s[1]) and not any(s[3]) and _sl(s[2]) == _sl(range(12)) and target not in dr:
            dr.append(target)
            htr = htr or _htr_far()[_coset(tuple(s[0])), _belt(s[2])] == 0
    c, e = _left("corner", *_cycles(cp, co)), _left("edge", *_cycles(ep, eo))
    return {"solved": n == 0, "best": "" if n == 0 else best, "eo": bad, "dr": dr, "htr": htr, "pieces": n,
            "left": ("Left: " + " and ".join(x for x in (c, e) if x)) if 0 < n <= 8 else ""}


def split(line: str) -> tuple[str, list[str]]:
    """What a line of a draft says: (words after //, [(moves, on the inverse)])."""
    code, _, note = str(line).partition("//")
    parts, depth, word = [], 0, ""
    for ch in code + "\0":
        if ch in "()\0":
            if word.strip():
                parts.append((word, bool(depth)))
            word = ""
            if ch == "(" and depth or ch == ")" and not depth or ch == "\0" and depth:
                raise Unreadable("A bracket is missing.")
            depth = {"(": 1, ")": 0}.get(ch, depth)
        else:
            word += ch
    return note.strip(), [(read(p), inv) for p, inv in parts]


def draft(scramble: str, lines: list[str]) -> dict:
    """Follows a draft line by line. Each line: {normal, inverse, total, cube: moves to that state, ...describe}."""
    base, normal, inverse, rows = plain(parse_moves(scramble)), [], [], []
    held = {False: {f: f for f in FACES}, True: {f: f for f in FACES}}          # a turn of the whole cube holds for the lines below, on each side
    for line in lines:
        try:
            note, parts = split(line)
        except Unreadable as e:
            rows.append({"error": str(e)})
            break
        if not parts:
            rows.append({"note": note, "empty": True})
            continue
        for moves, inv in parts:
            turned, held[inv] = follow(moves, held[inv])
            (inverse if inv else normal).extend(turned)
        cube = [*undo(inverse), *base, *normal]
        rows.append({"note": note, "normal": " ".join(normal), "inverse": " ".join(inverse), "total": len(cancel([*normal, *undo(inverse)])),
                     "cube": " ".join(cube), **describe(cube)})
    whole = cancel([*normal, *undo(inverse)])
    return {"lines": rows, "solution": " ".join(whole), "moves": len(whole)}


# ---------------- insertions ----------------
def _effect(moves) -> bytes:
    state = _IDENT
    for m in moves:
        state = state.translate(_STEP[m])
    return state


def _moved(state: bytes) -> list[int]:
    return [i for i in range(48) if state[i] != i]


@lru_cache(maxsize=None)
def three_cycles() -> dict[bytes, list[tuple]]:
    """{what it does: [algs]} for short algs that cycle three corners or three edges and nothing else.

    A B A' B' with A up to three turns and B one, the same with a middle layer (written as face turns), and one turn before
    and undone after. An insertion wants many ways to do the same thing, because it is the turns at its ends that cancel."""
    found: dict[bytes, dict] = {}

    def keep(alg):
        alg = tuple(cancel(alg))
        state = _effect(alg)
        moved = _moved(state)
        if len(moved) not in (6, 9) or any(state[state[state[i]]] != i for i in moved) or len({_ALL[i][0] for i in moved}) != 3:
            return
        found.setdefault(state, {})[alg] = None

    singles = [[m] for m in TURNS]
    middle = [plain([m]) for m in ("r", "r2", "r'", "u", "u2", "u'", "f", "f2", "f'")]
    def grow(length):
        last = [[]]
        for _ in range(length):
            last = [[*s, m] for s in last for m in TURNS if not s or (m[0] != s[-1][0] and m[0] + s[-1][0] not in ("UD", "RL", "FB"))]
            yield from last
    for a in grow(3):
        back = undo(a)
        there = _effect(a)
        for b in singles:
            # quick look before the slow one: A must bring exactly one corner, or one edge, into the layer B turns
            state = there.translate(_STEP[b[0]]).translate(_effect_pad(tuple(back))).translate(_STEP[undo(b)[0]])
            if len(_moved(state)) in (6, 9):
                keep([*a, *b, *back, *undo(b)])
                keep([*b, *a, *undo(b), *back])
    for s in ("RL'", "UD'", "FB'"):                                 # M' U2 M U2 and its kind: the slice is two turns
        x, y = s[0], s[1]
        for q in ((x, y + "'"), (x + "'", y), (x + "2", y + "2")):
            for other in TURNS:
                if other[0] in (x, y):
                    continue
                for k in ("", "2", "'"):
                    # undoing the slice after the cube has moved under it: the second turn is on another face
                    turn = _spin({"R": "x", "U": "y", "F": "z"}[x] + {"": "'", "'": "", "2": "2"}[q[0][1:]])
                    keep([*q, turn[other[0]] + other[1:], *undo(list(q)), other[0] + k])
    fresh = list(found)
    for _ in range(3):                                              # more turns before, until nothing new turns up
        known = set(found)
        for state in fresh:
            for m in TURNS:
                new = _inverse_turn(state, m) not in known
                for alg in list(found[state])[:10 if new else 40]:
                    if new or m[0] in (alg[0][0], alg[-1][0]):      # an old effect again: only worth it when a turn cancels
                        keep([m, *alg, *undo([m])])
        fresh = [k for k in found if k not in known]
    return {k: sorted(v, key=len)[:60] for k, v in found.items()}


def _inverse_turn(state: bytes, m: str) -> bytes:
    """What ``m alg m'`` does, from what ``alg`` does."""
    return _STEP[m][:_SIZE].translate(state[:_SIZE] + _PAD).translate(_STEP[undo([m])[0]])


@lru_cache(maxsize=None)
def _effect_pad(moves: tuple) -> bytes:
    return _effect(moves)[:_SIZE] + _PAD


def _orders(moves: list[str]):
    """Every place to insert: (before, after). Two turns of opposite sides can be written either way round."""
    for i in range(len(moves) + 1):
        yield moves[:i], moves[i:]
        if 0 < i < len(moves) and moves[i - 1][0] + moves[i][0] in ("UD", "DU", "RL", "LR", "FB", "BF"):
            yield [*moves[:i - 1], moves[i]], [moves[i - 1], *moves[i + 1:]]


def _single(base: bytes, moves: list[str], most: int = 5) -> list[dict]:
    """Best ways to finish with one insertion. ``base`` is what the scramble does."""
    algs, out = three_cycles(), {}
    for before, after in _orders(moves):
        # scramble before X after = nothing, so X undoes (after scramble before)
        need = _inverse(_mul(_effect(after), _mul(base, _effect(before))))
        for alg in algs.get(need, ()):
            whole = cancel([*before, *alg, *after])
            key = " ".join(whole)
            if key not in out:
                out[key] = {"solution": key, "moves": len(whole), "alg": " ".join(alg), "after": len(before), "cancelled": len(moves) + len(alg) - len(whole),
                            "before": " ".join(before), "rest": " ".join(after)}
    return sorted(out.values(), key=lambda x: (x["moves"], x["after"]))[:most]


def _mul(a: bytes, b: bytes) -> bytes:
    """First a, then b."""
    return a[:_SIZE].translate(b[:_SIZE] + _PAD)


def _inverse(a: bytes) -> bytes:
    out = bytearray(_SIZE)
    for i, v in enumerate(a[:_SIZE]):
        out[v] = i
    return bytes(out)


def insertions(scramble: str, skeleton: str) -> dict:
    """The best insertions into a skeleton that leaves three or a few more pieces: {left, found: [...]} or {why}."""
    base_moves, moves = plain(parse_moves(scramble)), cancel(plain(read(skeleton)))
    base = _effect(base_moves)
    state = describe([*base_moves, *moves])
    if state["solved"]:
        return {"why": "This already solves the cube, so there is nothing to insert.", "left": ""}
    done = _single(base, moves)
    if done:
        return {"left": state["left"], "skeleton": len(moves), "found": [{"steps": [x], "moves": x["moves"], "solution": x["solution"]} for x in done]}
    if state["pieces"] > 6:
        return {"why": "Too much is left for insertions. Get to six pieces or fewer first. Three corners is the best end.", "left": state["left"]}
    algs, first = three_cycles(), []
    for before, after in _orders(moves):
        need = _inverse(_mul(_effect(after), _mul(base, _effect(before))))
        for what, ways in algs.items():                             # a first insertion that leaves exactly three pieces
            rest = _mul(need, _inverse(what))
            if rest in algs:
                alg = min(ways, key=lambda a: len(cancel([*before, *a, *after])))
                whole = cancel([*before, *alg, *after])
                first.append((len(whole), whole, {"alg": " ".join(alg), "after": len(before), "before": " ".join(before), "rest": " ".join(after),
                                                  "moves": len(whole), "solution": " ".join(whole), "cancelled": len(moves) + len(alg) - len(whole)}))
    out = {}
    for _, whole, step in sorted(first, key=lambda x: x[0])[:40]:
        for x in _single(base, whole, 1):
            if x["solution"] not in out:
                out[x["solution"]] = {"steps": [step, x], "moves": x["moves"], "solution": x["solution"]}
    if not out:
        return {"why": "No short insertion fits. Two or three twisted corners, or a swap, need a longer way.", "left": state["left"]}
    return {"left": state["left"], "skeleton": len(moves), "found": sorted(out.values(), key=lambda x: x["moves"])[:5]}
