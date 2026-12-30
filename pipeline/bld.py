"""3BLD memo engine: Speffz lettering, corner/edge cycle tracing, twists/flips and parity.

Semantics (Old Pochmann style 'swap with buffer'): a memo letter T means 'send the piece in the buffer to the
cubie of sticker location T' (swap). ``execute`` replays a memo on a sticker model so every memo is machine-checked:
after the corner and edge memos are executed the cube is solved except for the in-place twisted/flipped pieces we report."""
from __future__ import annotations

from dataclasses import dataclass, field

from .cube import Cube

Vec = tuple[int, int, int]
Loc = tuple[Vec, Vec]

# Speffz, per face: normal, then 4 corner positions (TL, TR, BR, BL as seen from outside) and 4 edge positions (T, R, B, L)
_FACES = {
    "U": ((0, 1, 0), "ABCD", [(-1, 1, -1), (1, 1, -1), (1, 1, 1), (-1, 1, 1)], [(0, 1, -1), (1, 1, 0), (0, 1, 1), (-1, 1, 0)]),
    "L": ((-1, 0, 0), "EFGH", [(-1, 1, -1), (-1, 1, 1), (-1, -1, 1), (-1, -1, -1)], [(-1, 1, 0), (-1, 0, 1), (-1, -1, 0), (-1, 0, -1)]),
    "F": ((0, 0, 1), "IJKL", [(-1, 1, 1), (1, 1, 1), (1, -1, 1), (-1, -1, 1)], [(0, 1, 1), (1, 0, 1), (0, -1, 1), (-1, 0, 1)]),
    "R": ((1, 0, 0), "MNOP", [(1, 1, 1), (1, 1, -1), (1, -1, -1), (1, -1, 1)], [(1, 1, 0), (1, 0, -1), (1, -1, 0), (1, 0, 1)]),
    "B": ((0, 0, -1), "QRST", [(1, 1, -1), (-1, 1, -1), (-1, -1, -1), (1, -1, -1)], [(0, 1, -1), (-1, 0, -1), (0, -1, -1), (1, 0, -1)]),
    "D": ((0, -1, 0), "UVWX", [(-1, -1, 1), (1, -1, 1), (1, -1, -1), (-1, -1, -1)], [(0, -1, 1), (1, -1, 0), (0, -1, -1), (-1, -1, 0)]),
}
CORNER_LOC: dict[str, Loc] = {}
EDGE_LOC: dict[str, Loc] = {}
for _f, (_n, _letters, _cs, _es) in _FACES.items():
    for _l, _p in zip(_letters, _cs):
        CORNER_LOC[_l] = (_p, _n)
    for _l, _p in zip(_letters, _es):
        EDGE_LOC[_l] = (_p, _n)
LETTER = {"corner": {v: k for k, v in CORNER_LOC.items()}, "edge": {v: k for k, v in EDGE_LOC.items()}}
LOCS = {"corner": CORNER_LOC, "edge": EDGE_LOC}
PRESETS = {
    "op": {"name": "Old Pochmann (corners LUB, edges UR)", "corner": "E", "edge": "B"},
    "m2": {"name": "M2 edges (buffer DF) + Old Pochmann corners (LUB)", "corner": "E", "edge": "U"},
    "3style": {"name": "3-style (corners UFR, edges UF)", "corner": "C", "edge": "C"},
}
BUFFER = {"corner": "C", "edge": "C"}          # default buffers (3-style); override per call with ``method``

# every way of holding a cube: each of the six faces brought to the top, then turned about that axis
_ROT_SEQS = [up + [spin] if spin else up for up in ([], ["x"], ["x2"], ["x'"], ["z"], ["z'"]) for spin in ("", "y", "y2", "y'")]


def _centre(c: Cube, n: Vec) -> str:
    return next(col for p, nn, col in c.stickers if p == n and nn == n)


def oriented(c: Cube, top: str = "W", front: str = "G") -> Cube:
    """Rotate the whole cube so ``top`` centre is on U and ``front`` centre on F."""
    for seq in _ROT_SEQS:
        r = c.apply(seq) if seq else c
        if _centre(r, (0, 1, 0)) == top and _centre(r, (0, 0, 1)) == front:
            return r
    raise ValueError("no such orientation")


def bld_cube(scramble: str, top: str = "W", front: str = "G") -> Cube:
    """The cube a BLD solver holds: white-top/green-front solved, then the scramble is applied."""
    return oriented(Cube.solved().apply("z2").apply(scramble), top, front)


def _kind_of(pos: Vec) -> str:
    return "corner" if all(pos) else "edge"


def _solved_maps(top: str, front: str):
    s = oriented(Cube.solved().apply("z2"), top, front)
    col = {(p, n): c for p, n, c in s.stickers}
    home: dict[tuple, Loc] = {}
    for (p, n), c in col.items():
        if any(p) and sum(map(bool, p)) >= 2:
            cs = frozenset(col[(p, nn)] for (pp, nn) in col if pp == p)
            home[(cs, c)] = (p, n)
    return col, home


@dataclass
class Memo:
    corners: list[str]
    edges: list[str]
    corner_twists: list[dict]
    edge_flips: list[dict]
    parity: bool
    corner_cycles: list[list[str]]
    edge_cycles: list[list[str]]
    # a twisted or flipped piece away from the buffer: two more letters, shot like any other
    corner_fixes: list[list[str]] = field(default_factory=list)
    edge_fixes: list[list[str]] = field(default_factory=list)

    def to_dict(self) -> dict:
        return self.__dict__.copy()


def _trace(state: dict, kind: str, solved_home: dict, buffer: str):
    locs = LOCS[kind]
    bloc = locs[buffer]
    pos_of = {l: p for l, (p, n) in locs.items()}
    normals_at: dict[Vec, list[Vec]] = {}
    for p, n in locs.values():
        normals_at.setdefault(p, []).append(n)
    # every cubie position has normals_at via any location; build full from LOCS
    cubie_locs: dict[Vec, list[Loc]] = {}
    for l, (p, n) in locs.items():
        cubie_locs.setdefault(p, []).append((p, n))

    def home_of(loc: Loc) -> Loc:
        p, _ = loc
        cs = frozenset(state[x] for x in cubie_locs[p])
        return solved_home[(cs, state[loc])]

    cycles: list[list[str]] = []
    visited = {bloc[0]}
    cur, cyc = bloc, []
    while True:
        t = home_of(cur)
        if t[0] == bloc[0]:
            break
        cyc.append(LETTER[kind][t])
        visited.add(t[0])
        cur = t
    cycles.append(cyc)
    for p in sorted(cubie_locs, key=lambda q: min(LETTER[kind][l] for l in cubie_locs[q])):
        if p in visited:
            continue
        if all(home_of(l)[0] == p for l in cubie_locs[p]):
            continue                                   # solved or twisted in place: handled separately
        start = min(cubie_locs[p], key=lambda l: LETTER[kind][l])
        cyc, cur = [LETTER[kind][start]], start
        visited.add(p)
        while True:
            t = home_of(cur)
            cyc.append(LETTER[kind][t])
            visited.add(t[0])
            if t[0] == p:
                break
            cur = t
        cycles.append(cyc)
    return cycles, cubie_locs, home_of


def _buf(method: str, buffers: dict | None) -> dict:
    return buffers if buffers else PRESETS[method]


def memo_for(cube: Cube, top: str = "W", front: str = "G", method: str = "3style", buffers: dict | None = None) -> Memo:
    """``buffers`` = {"corner": speffz letter, "edge": speffz letter} overrides the preset (any of the 24 letters)."""
    buf = _buf(method, buffers)
    c = oriented(cube, top, front)
    solved_col, solved_home = _solved_maps(top, front)
    state_all = {(p, n): col for p, n, col in c.stickers}
    res = {}
    for kind in ("corner", "edge"):
        locs = LOCS[kind]
        state = {l: state_all[l] for l in locs.values()}
        cycles, cubie_locs, home_of = _trace(state, kind, solved_home, buf[kind])
        res[kind] = ([x for cy in cycles for x in cy], cycles)
    memo = Memo(res["corner"][0], res["edge"][0], [], [], (len(res["corner"][0]) % 2) == 1, res["corner"][1], res["edge"][1])
    # whatever is still wrong after replaying the memo is exactly the set of in-place twisted/flipped pieces
    final = execute(cube, memo, top, front, method, buffers)
    for p in sorted(mismatches(final, top, front)):
        if not all(p):
            if sum(map(bool, p)) == 2:
                names = "".join(sorted(LETTER["edge"][(p, n)] for (pp, n) in LOCS["edge"].values() if pp == p))
                memo.edge_flips.append({"cubie": names, "sticker_at": names[0]})
            continue
        locs_here = [(pp, n) for (pp, n) in LOCS["corner"].values() if pp == p]
        names = "".join(sorted(LETTER["corner"][l] for l in locs_here))
        ref = next((l for l in locs_here if final[l] in "WY"), locs_here[0])
        memo.corner_twists.append({"cubie": names, "sticker_at": LETTER["corner"][ref]})
    for kind, fixes in (("corner", memo.corner_fixes), ("edge", memo.edge_fixes)):
        locs = LOCS[kind]
        home = _home_fn(final, kind, _solved_maps(top, front)[1])
        buffer_at = locs[buf[kind]][0]
        for p in sorted(mismatches(final, top, front), key=lambda q: min((x for x, l in locs.items() if l[0] == q), default="")):
            here = sorted(x for x, l in locs.items() if l[0] == p)
            if here and p != buffer_at:
                fixes.append([here[0], LETTER[kind][home(locs[here[0]])]])
    return memo


def floats(cube: Cube, buffers: dict, others: dict[str, list[str]], top: str = "W", front: str = "G") -> list[dict]:
    """Cycles that cost two letters less from another buffer: {"kind", "buffer", "letters", "instead"}, all in Speffz.
    ``others`` are the stickers you may start from, the best one first. Only cycles of an odd number of pieces, none of them left
    twisted or flipped at the end: they take whole pairs of letters, so nothing else in the memo changes."""
    c = oriented(cube, top, front)
    _, solved_home = _solved_maps(top, front)
    colours = {(p, n): col for p, n, col in c.stickers}
    out = []
    for kind in ("corner", "edge"):
        locs = LOCS[kind]
        state = {l: colours[l] for l in locs.values()}
        for cycle in _trace(state, kind, solved_home, buffers[kind])[0][1:]:
            if len(cycle) < 4 or len(cycle) % 2 or cycle[0] != cycle[-1]:
                continue
            places = {locs[x][0] for x in cycle}
            start = next((x for x in others[kind] if locs[x][0] in places), None)
            if start:
                out.append({"kind": kind, "buffer": start, "letters": _trace(state, kind, solved_home, start)[0][0], "instead": cycle})
    return out


def _home_fn(state: dict, kind: str, solved_home: dict):
    """Where the sticker now at a location belongs."""
    cubie: dict[Vec, list[Loc]] = {}
    for loc in LOCS[kind].values():
        cubie.setdefault(loc[0], []).append(loc)
    return lambda loc: solved_home[(frozenset(state[x] for x in cubie[loc[0]]), state[loc])]


def trace(cube: Cube, kind: str, letters: list[str], buffers: dict, top: str = "W", front: str = "G") -> dict:
    """Follow a memo letter by letter. While the buffer holds another piece there is one right letter; once the buffer's
    own piece is back the cycle is closed and any unsolved piece starts the next one. Returns the index of the first
    wrong letter (or None), the situation after the right ones ("follow", "new cycle" or "done") and the letters that
    are right next."""
    state = {(p, n): col for p, n, col in oriented(cube, top, front).stickers}
    solved_col, solved_home = _solved_maps(top, front)
    locs, home = LOCS[kind], _home_fn(state, kind, solved_home)
    bloc = locs[buffers[kind]]

    def step() -> tuple[str, list[str]]:
        target = home(bloc)
        if target[0] != bloc[0]:
            return "follow", [LETTER[kind][target]]
        unsolved = {p for p, n in locs.values() if state[(p, n)] != solved_col[(p, n)] and p != bloc[0]}
        nexts = sorted(x for x, l in locs.items() if l[0] in unsolved)
        return ("new cycle" if nexts else "done"), nexts

    wrong = None
    for i, letter in enumerate(letters):
        if letter not in step()[1]:
            wrong = i
            break
        _shoot(state, kind, buffers[kind], letter)
    situation, nexts = step()
    return {"wrong": wrong, "state": situation, "next": nexts}


def _shoot(state: dict, kind: str, buffer: str, target: str) -> None:
    b = LOCS[kind][buffer]
    t = LOCS[kind][target]
    bn = [n for n in {nn for (pp, nn) in LOCS[kind].values() if pp == b[0]}]
    tn = [n for n in {nn for (pp, nn) in LOCS[kind].values() if pp == t[0]}]
    bn.remove(b[1]); tn.remove(t[1])
    pairs = [(b, t)]
    if kind == "edge":
        pairs.append(((b[0], bn[0]), (t[0], tn[0])))
    else:
        def det(a, b2, c2):
            return (a[0] * (b2[1] * c2[2] - b2[2] * c2[1]) - a[1] * (b2[0] * c2[2] - b2[2] * c2[0]) + a[2] * (b2[0] * c2[1] - b2[1] * c2[0]))
        want = det(b[1], bn[0], bn[1])
        m1, m2 = tn if det(t[1], tn[0], tn[1]) == want else tn[::-1]
        pairs += [((b[0], bn[0]), (t[0], m1)), ((b[0], bn[1]), (t[0], m2))]
    for x, y in pairs:
        state[x], state[y] = state[y], state[x]


def execute(cube: Cube, memo: Memo, top: str = "W", front: str = "G", method: str = "3style", buffers: dict | None = None) -> dict:
    """Replay the memo as buffer swaps on a sticker model; returns the final sticker state."""
    c = oriented(cube, top, front)
    state = {(p, n): col for p, n, col in c.stickers}

    for l in memo.corners:
        _shoot(state, "corner", _buf(method, buffers)["corner"], l)
    for l in memo.edges:
        _shoot(state, "edge", _buf(method, buffers)["edge"], l)
    return state


def mismatches(state: dict, top: str = "W", front: str = "G") -> set[Vec]:
    """Cubie positions that are not solved in ``state`` (compared with the solved cube)."""
    col, _ = _solved_maps(top, front)
    return {p for (p, n), c in state.items() if c != col[(p, n)] and any(p)}


DEFAULT_SCHEME = "ABCDEFGHIJKLMNOPQRSTUVWX"
ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"


def valid_scheme(s: str) -> bool:
    return len(s) == 24 and len(set(s)) == 24 and all(ch in ALPHABET for ch in s)


class Scheme:
    """Your own lettering: character i of ``corners`` / ``edges`` is the letter you use for Speffz location ALPHA[i]."""
    def __init__(self, corners: str = DEFAULT_SCHEME, edges: str = DEFAULT_SCHEME):
        if not (valid_scheme(corners) and valid_scheme(edges)):
            raise ValueError("a letter scheme needs 24 distinct letters A-Z")
        self.corners, self.edges = corners, edges
        self._c = dict(zip(DEFAULT_SCHEME, corners)); self._e = dict(zip(DEFAULT_SCHEME, edges))
        self._ci = {v: k for k, v in self._c.items()}; self._ei = {v: k for k, v in self._e.items()}

    def to_speffz(self, kind: str, user_letter: str) -> str:
        return (self._ci if kind == "corner" else self._ei)[user_letter]

    def to_user(self, kind: str, speffz_letters: list[str]) -> list[str]:
        m = self._c if kind == "corner" else self._e
        return [m[x] for x in speffz_letters]

    def memo_to_user(self, m: Memo) -> dict:
        d = m.to_dict()
        d["corners"], d["edges"] = self.to_user("corner", m.corners), self.to_user("edge", m.edges)
        d["corner_cycles"] = [self.to_user("corner", c) for c in m.corner_cycles]
        d["edge_cycles"] = [self.to_user("edge", c) for c in m.edge_cycles]
        for t in d["corner_twists"]:
            t["cubie"] = "".join(sorted(self.to_user("corner", list(t["cubie"])))); t["sticker_at"] = self.to_user("corner", [t["sticker_at"]])[0]
        for t in d["edge_flips"]:
            t["cubie"] = "".join(sorted(self.to_user("edge", list(t["cubie"])))); t["sticker_at"] = self.to_user("edge", [t["sticker_at"]])[0]
        d["corner_fixes"] = [self.to_user("corner", f) for f in m.corner_fixes]
        d["edge_fixes"] = [self.to_user("edge", f) for f in m.edge_fixes]
        return d


def piece_names() -> dict:
    """Human names for the 24+24 sticker locations, e.g. corner A = 'UBL (U sticker)'."""
    face = {(0, 1, 0): "U", (0, -1, 0): "D", (0, 0, 1): "F", (0, 0, -1): "B", (1, 0, 0): "R", (-1, 0, 0): "L"}
    def cubie(p):
        return ("U" if p[1] > 0 else "D" if p[1] < 0 else "") + ("F" if p[2] > 0 else "B" if p[2] < 0 else "") + ("R" if p[0] > 0 else "L" if p[0] < 0 else "")
    return {"corner": {l: f"{cubie(p)} ({face[n]} sticker)" for l, (p, n) in CORNER_LOC.items()},
            "edge": {l: f"{cubie(p)} ({face[n]} sticker)" for l, (p, n) in EDGE_LOC.items()}}
