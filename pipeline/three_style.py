"""Full 3-style for the buffers most people use: edges from UR (Speffz B) and UF (C), corners from LUB (E) and UFR (C),
and for every other place, so that any cycle can start from one of its own: edges from UB (A), UL (D), DF (U), DR (V), DB (W),
DL (X), FR (J), FL (L), BR (T) and BL (R), corners from UBR (B), UFL (D), DFR (V), DFL (U), DBR (W) and DBL (X).

``bld_library`` has short commutators for every buffer. This file goes further for these buffers: edge commutators
may use wide turns, the choice is made by how well an alg turns, and every alg says what kind it is and which part is the
insert and which the interchange, so the app can explain why it works. Nothing is typed in: every alg comes from a search
on the simulator and is replayed on it before it is written to data/three_style.json.

Run ``python -m pipeline.three_style`` to build the file.

A case is ``first + second`` in Speffz sticker letters: the piece in the buffer goes to ``first``, the piece there to
``second``, and that one back to the buffer. The case with the two letters swapped is its inverse: same setup, same two
parts, in the other order, so the two are always listed as inverses of each other.

The file: {"buffers", "edge": {case: row}, "corner": {case: row}, "lessons": {"edge": [...], "corner": [...]}} for UR and LUB, the
buffers the app begins with, and {"more": {"edge": {buffer: {"cases", "lessons"}}, "corner": ...}} for the others. A row is {"inv": case, "algs": [alg]} and an alg is
  m    the moves            n    notation, [setup: [A, B]]     l  number of moves
  k    "pure", "shift" (the setup cancels into the commutator: a cyclic shift), "setup1", "setup2" or "setup3"
  ins  the insert           int  the interchange
  link two of the three letters (buffer and targets): after the setup, one turn of the interchange takes the first of
       these stickers to the place of the second."""
from __future__ import annotations

import json
from functools import lru_cache

from . import commutator as cm
from .bld import LOCS
from .cube import Cube
from .paths import bundle_root

FILE = bundle_root() / "data" / "three_style.json"
BUFFERS = {"edge": "B", "corner": "E"}                       # UR (U sticker) and LUB (L sticker)
MORE = {"edge": ("C", "A", "D", "U", "J", "L", "V", "X", "W", "T", "R"), "corner": ("C", "D", "B", "V", "U", "W", "X")}      # UF, UB, UL, DF, FR, FL and UFR, UFL, UBR, DFR, DFL, then the places at the bottom and at the back
KEEP = 4                                                     # algs kept for each case
POOL = 12                                                    # commutators remembered for each cycle
MAX_SETUP = 3
_OUTER = "UDRLFB"
_SLICES = "MES"
_WIDE = "rludfb"
# moves a commutator may be made of, and the moves a setup may use
CORE = {"corner": [f + m for f in _OUTER + _SLICES for m in ("", "'", "2")],
        "edge": [f + m for f in _OUTER + _SLICES + _WIDE for m in ("", "'", "2")]}
SETUP = CORE["corner"]
_ORDER = "UEDudRMLrlFSBfb"                                      # how turns about one axis are written
_AXIS = {f: i for i, faces in enumerate(("RLMrl", "UDEud", "FBSfb")) for f in faces}
# what one turn costs the hands: R, U, D and M are the easy ones, B, S and the rare wide turns are not
_HAND = {"R": 1.0, "U": 1.0, "D": 1.05, "M": 1.1, "L": 1.2, "F": 1.35, "r": 1.15, "l": 1.4, "E": 1.65, "S": 1.8,
         "B": 1.85, "u": 1.45, "d": 1.55, "f": 1.65, "b": 2.1}
KINDS = ("pure", "shift", "setup1", "setup2", "setup3")
KIND_TITLES = {"pure": "Pure commutators", "shift": "Cyclic shifts", "setup1": "One setup move",
               "setup2": "Two setup moves", "setup3": "Three setup moves"}
_LOC_NUM = {kind: {x: cm._NUM[loc] for x, loc in locs.items()} for kind, locs in LOCS.items()}


def cancel(moves: list[str]) -> list[str]:
    """Merge turns of the same layer, also across other turns about the same axis."""
    out: list[tuple[str, int]] = []
    for tok in moves:
        face, turns = tok[0], {"": 1, "2": 2, "'": 3}[tok[1:]]
        i = len(out) - 1
        while i >= 0 and out[i][0] != face and _AXIS[out[i][0]] == _AXIS[face]:
            i -= 1
        if i >= 0 and out[i][0] == face:
            total = (out[i][1] + turns) % 4
            if total:
                out[i] = (face, total)
            else:
                del out[i]
        else:
            out.append((face, turns))
    # turns about one axis commute: write them in one order, so that the same alg is always the same text
    start = 0
    for i in range(1, len(out) + 1):
        if i == len(out) or _AXIS[out[i][0]] != _AXIS[out[start][0]]:
            out[start:i] = sorted(out[start:i], key=lambda t: _ORDER.index(t[0]))
            start = i
    return [f + {1: "", 2: "2", 3: "'"}[t] for f, t in out]


def invert(moves: list[str]) -> list[str]:
    return [m[0] + {"": "'", "'": "", "2": "2"}[m[1:]] for m in reversed(moves)]


def effort(moves: list[str]) -> float:
    """How hard the sequence is to turn: the cost of each turn, plus a little for going from the right hand to the left."""
    total, side = 0.0, ""
    for m in moves:
        total += _HAND[m[0]] + (.1 if m.endswith("2") else 0)
        now = "R" if m[0] in "Rr" else "L" if m[0] in "Ll" else ""
        if now and side and now != side:
            total += .25
        side = now or side
    return round(total, 3)


@lru_cache(maxsize=None)
def _step(move: str) -> bytes:
    """Where the sticker at each location goes, taken from the cube simulator."""
    turned = Cube([(p, n, i) for i, (p, n) in enumerate(cm._ALL)]).apply([move])
    to = bytearray(cm._SIZE)
    for p, n, i in turned.stickers:
        to[i] = cm._NUM[(p, n)]
    return bytes(to) + cm._PAD


def _run(moves: list[str]) -> bytes:
    state = cm._IDENT
    for m in moves:
        state = state.translate(_step(m))
    return state


def _index(kind: str) -> dict[bytes, list[tuple]]:
    """{bytes(a, b, c): [(X, Y)]} for every pure three-cycle a -> b -> c -> a of this kind of piece among the
    commutators [X, Y] with one part of up to three turns and the other of one turn."""
    moves = CORE[kind]
    size, ident = cm._SIZE, int.from_bytes(cm._IDENT, "big")
    low, high, stickers = (0, 24, 9) if kind == "corner" else (24, 48, 6)
    same_piece = [[cm._ALL[a][0] == cm._ALL[b][0] for b in range(size)] for a in range(size)]
    sequences, last = [], [[]]
    for _ in range(3):
        last = [s + [m] for s in last for m in moves if not s or len(cancel(s + [m])) == len(s) + 1]
        sequences += last
    turns = [([m], _step(m), _step(invert([m])[0])) for m in moves]
    found: dict[bytes, list] = {}
    for x in sequences:
        there, back = _run(x), _run(invert(x))
        back_pad = back + cm._PAD
        for y, y_there, y_back in turns:
            for first, second, state in ((x, y, there.translate(y_there).translate(back_pad).translate(y_back)),
                                         (y, x, y_there[:size].translate(there + cm._PAD).translate(y_back).translate(back_pad))):
                if (int.from_bytes(state, "big") ^ ident).to_bytes(size, "big").count(0) != size - stickers:
                    continue
                moved = [i for i in range(size) if state[i] != i]
                if any(not low <= i < high or same_piece[i][state[i]] or state[state[state[i]]] != i for i in moved):
                    continue
                alg = cancel([*first, *second, *invert(first), *invert(second)])
                entry = (effort(alg), len(alg), " ".join(first), " ".join(second))
                for i in moved:
                    found.setdefault(bytes((i, state[i], state[state[i]])), []).append(entry)
    def pool(entries: list[tuple]) -> list[tuple]:
        """The easiest ones to turn. One alg can be split in many ways, so the plainest split of the first alg is always in."""
        ranked = sorted(set(entries))
        parts = [(a.split(), b.split()) for _, _, a, b in ranked[:POOL]]
        alg = lambda a, b: cancel([*a, *b, *invert(a), *invert(b)])
        same = [p for p in ((a.split(), b.split()) for e, n, a, b in ranked if (e, n) == ranked[0][:2]) if alg(*p) == alg(*parts[0])]
        plain = min(same, key=lambda p: len(p[0]) + len(p[1]))
        return parts if plain in parts else [*parts, plain]
    return {key: pool(entries) for key, entries in found.items()}


@lru_cache(maxsize=None)
def _setups(length: int) -> tuple[tuple[list[str], bytes], ...]:
    """Setups of exactly ``length`` turns, one for each different effect, easiest to turn first."""
    if length == 0:
        return (([], cm._IDENT),)
    seen = {state for n in range(length) for _, state in _setups(n)}
    out = []
    for moves, state in sorted(_setups(length - 1), key=lambda s: effort(s[0])):
        for m in sorted(SETUP, key=lambda m: _HAND[m[0]]):
            after = state.translate(_step(m))
            if after not in seen:
                seen.add(after)
                out.append(([*moves, m], after))
    return tuple(out)


def _kind(setup: list[str], a: list[str], b: list[str], alg: list[str]) -> str:
    if not setup:
        return "pure"
    core = cancel([*a, *b, *invert(a), *invert(b)])
    return "shift" if len(alg) <= len(core) else f"setup{len(setup)}"


def _parted(kind: str, letters: tuple, setup: list[str], a: list[str], b: list[str]) -> tuple[list[str], list[str], str]:
    """(insert, interchange, link). The interchange is the single turn; with two single turns, the one that is not a slice."""
    state = _run(setup)
    where = {letter: state[_LOC_NUM[kind][letter]] for letter in letters}

    def link(turn: list[str]) -> str:
        if len(turn) != 1:
            return ""
        step = _step(turn[0])
        return next((p + q for p in where for q in where if p != q and step[where[p]] == where[q]), "")

    insert, change = min(((a, b), (b, a)), key=lambda t: (len(t[1]), not link(t[1]), t[1][0][0] not in "UD"))
    return insert, change, link(change)


def _links(kind: str, letters: tuple, setup: list[str], a: list[str], b: list[str]) -> bool:
    return bool(_parted(kind, letters, setup, a, b)[2])


def _search(kind: str, index: dict, buffer: str, first: str, second: str) -> list[tuple]:
    """Up to KEEP answers (setup, X, Y) for the case [setup: [X, Y]], best to turn first."""
    letters = (buffer, first, second)
    start = bytes(_LOC_NUM[kind][x] for x in letters)
    found: dict[str, tuple] = {}
    enough = None
    for n in range(MAX_SETUP + 1):
        for setup, state in _setups(n):
            hits = index.get(start.translate(state + cm._PAD))
            if not hits:
                continue
            for a, b in hits:
                alg = cancel([*setup, *a, *b, *invert(a), *invert(b), *invert(setup)])
                text = " ".join(alg)
                # setup turns count a little extra: of two that turn alike, the plainer idea is easier to learn
                rank = (effort(alg) + .3 * n, len(alg), n, text)
                # the same alg can be split in several ways; one that can be explained goes before one that can not
                if text not in found or rank < found[text][0] or rank == found[text][0] and not _links(kind, letters, *found[text][1:]) and _links(kind, letters, setup, a, b):
                    found[text] = (rank, setup, a, b)
        if found and enough is None:
            enough = n + 1                  # one length more can still win through turns that cancel
        if enough is not None and n >= enough and len(found) >= KEEP:
            break
    if not found:
        raise ValueError(f"no commutator for {kind} {buffer}{first}{second}")
    ranked = sorted(found.values())
    best = ranked[:KEEP]
    short = min(ranked, key=lambda r: (r[0][1], r[0][0]))
    if all(r[0][1] > short[0][1] for r in best):
        best[-1] = short
    return [r[1:] for r in best]


def _row(kind: str, buffer: str, case: str, setup: list[str], a: list[str], b: list[str]) -> dict:
    """One alg as stored, after it has been replayed on the simulator."""
    alg = cancel([*setup, *a, *b, *invert(a), *invert(b), *invert(setup)])
    s, x, y = (" ".join(p) for p in (setup, a, b))
    notation = f"[{s}: [{x}, {y}]]" if s else f"[{x}, {y}]"
    moves = " ".join(alg)
    if cancel(cm.expand(notation)) != alg or not cm.verify(kind, [buffer, case[0], case[1]], moves):
        raise ValueError(f"{kind} {buffer}{case}: {notation} does not do the case")
    insert, change, link = _parted(kind, (buffer, *case), setup, a, b)
    row = {"m": moves, "n": notation, "l": len(alg), "k": _kind(setup, a, b, alg), "ins": " ".join(insert), "int": " ".join(change)}
    if link:
        row["link"] = link
    return row


def cases(kind: str, buffer: str = "") -> list[str]:
    """Every ordered pair of targets: two different pieces, neither of them the buffer's."""
    at = {x: loc[0] for x, loc in LOCS[kind].items()}
    buf = at[buffer or BUFFERS[kind]]
    letters = [x for x in sorted(at) if at[x] != buf]
    return [a + b for a in letters for b in letters if at[a] != at[b]]


def _table(kind: str, buffer: str, index: dict) -> dict:
    out = {}
    for case in cases(kind, buffer):
        if case[0] > case[1]:
            continue
        inverse = case[::-1]
        answers = _search(kind, index, buffer, case[0], case[1])
        out[case] = {"inv": inverse, "algs": [_row(kind, buffer, case, s, a, b) for s, a, b in answers]}
        # [S: [A, B]] undone is [S: [B, A]]
        out[inverse] = {"inv": case, "algs": [_row(kind, buffer, inverse, s, b, a) for s, a, b in answers]}
    return dict(sorted(out.items()))


def build_kind(kind: str) -> tuple[dict, dict[str, dict]]:
    index = _index(kind)
    return _table(kind, BUFFERS[kind], index), {buffer: _table(kind, buffer, index) for buffer in MORE[kind]}


def lessons(table: dict) -> list[dict]:
    """A learning order: by kind, simplest first, then by the face of the first target sticker. A case is followed at once
    by its inverse."""
    faces = "URFLDB"
    face = {x: "ULFRBD"[(ord(x) - 65) // 4] for x in "ABCDEFGHIJKLMNOPQRSTUVWX"}
    groups: dict[tuple, list] = {}
    for case, row in table.items():
        if case < row["inv"]:
            best = row["algs"][0]
            groups.setdefault((KINDS.index(best["k"]), faces.index(face[case[0]])), []).append((best["l"], best["int"], case))
    return [{"title": f"{KIND_TITLES[KINDS[k]]}: first target on {faces[f]}", "kind": KINDS[k], "face": faces[f],
             "cases": [c for _, _, case in sorted(found) for c in (case, case[::-1])]}
            for (k, f), found in sorted(groups.items())]


@lru_cache(maxsize=1)
def load() -> dict:
    return json.loads(FILE.read_text("utf-8"))


def of(kind: str, buffer: str) -> tuple[dict, list]:
    """(cases, lessons) for this buffer; both are empty for one without 3-style algs."""
    if buffer == BUFFERS[kind]:
        return load()[kind], load()["lessons"][kind]
    more = load()["more"][kind].get(buffer)
    return (more["cases"], more["lessons"]) if more else ({}, [])


def buffers_of(kind: str) -> list[str]:
    """Every buffer with 3-style algs, in the order people float: the top layer first, then the places below it."""
    return sorted((BUFFERS[kind], *MORE[kind]), key="CABDUVXWJLTR".index if kind == "edge" else "CDBEVUWX".index)


def build() -> dict:
    from concurrent.futures import ProcessPoolExecutor
    kinds = ("edge", "corner")
    with ProcessPoolExecutor(2) as ex:
        tables = dict(zip(kinds, ex.map(build_kind, kinds)))
    return {"buffers": BUFFERS, **{kind: tables[kind][0] for kind in kinds}, "lessons": {kind: lessons(tables[kind][0]) for kind in kinds},
            "more": {kind: {b: {"cases": t, "lessons": lessons(t)} for b, t in tables[kind][1].items()} for kind in kinds}}


if __name__ == "__main__":
    data = build()
    FILE.write_text(json.dumps(data, separators=(",", ":")), "utf-8")
    print({k: len(data[k]) for k in ("edge", "corner")}, FILE.stat().st_size // 1024, "KB")
