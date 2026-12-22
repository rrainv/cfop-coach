"""Short commutators for blindfolded three-cycles, found by search on the simulator (none are typed in).

A commutator [A, B] is A B A' B'. Here A is up to three turns (the insertion) and B a single turn (the interchange),
slices included. Every such commutator is run once, and those that move exactly three corners or three edges are kept,
indexed by the stickers they cycle. A case that none of them handles directly takes a setup S: [S: [A, B]] = S [A, B] S'
cycles whatever S carries into the places the commutator works on. Each answer is replayed on the full sticker model
before it is returned.

A case is named like a memo: ``buffer``, ``first``, ``second`` are Speffz sticker letters, and the piece in the buffer
goes to ``first``, the piece there to ``second``, and that one back to the buffer."""
from __future__ import annotations

import re
from functools import lru_cache

from .bld import CORNER_LOC, EDGE_LOC, Memo, execute
from .bld_moves import invert
from .cross import _move_loc
from .cube import Cube, parse_moves

MOVES = [f + m for f in "UDRLFBMES" for m in ("", "'", "2")]
LOCS = {"corner": CORNER_LOC, "edge": EDGE_LOC}
_AXIS = {f: i for i, faces in enumerate(("RLM", "UDE", "FBS")) for f in faces}
_SLICES = "MES"

# every sticker location (24 corner, 24 edge, 6 centre) gets a number; a move sequence is then a byte string saying where
# the sticker from each location ends up, and doing one sequence after another is a single ``bytes.translate``
_ALL = [*CORNER_LOC.values(), *EDGE_LOC.values(),
        *((n, n) for n in ((1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1)))]
_NUM = {loc: i for i, loc in enumerate(_ALL)}
_SIZE = len(_ALL)
_IDENT = bytes(range(_SIZE))
_PAD = bytes(range(_SIZE, 256))
_STEP = {m: bytes(_NUM[_move_loc(loc, m)] for loc in _ALL) + _PAD for m in MOVES}
_NUMBER = {kind: {letter: _NUM[loc] for letter, loc in locs.items()} for kind, locs in LOCS.items()}
_KEEP = 12                  # commutators remembered for each cycle
_MAX_SETUP = 3


def cancel(moves: list[str]) -> list[str]:
    """Merge turns of the same layer, also across turns of parallel layers in between (R L R -> R2 L)."""
    out: list[tuple[str, int]] = []
    for tok in moves:
        face, turns = tok[0], {"": 1, "2": 2, "'": 3}[tok[1:]]
        i = len(out) - 1
        while i >= 0 and out[i][0] != face and _AXIS.get(out[i][0]) == _AXIS.get(face, -1):
            i -= 1
        if i >= 0 and out[i][0] == face:
            total = (out[i][1] + turns) % 4
            if total:
                out[i] = (face, total)
            else:
                del out[i]
        else:
            out.append((face, turns))
    return [f + {1: "", 2: "2", 3: "'"}[t] for f, t in out]


def _cost(moves: list[str]) -> tuple[int, int]:
    return len(moves), sum(m[0] in _SLICES for m in moves)


def _sequences(length: int) -> list[list[str]]:
    """Every sequence of up to ``length`` turns in which no turn could be merged with the one before."""
    out, last = [], [[]]
    for _ in range(length):
        last = [s + [m] for s in last for m in MOVES if not s or len(cancel(s + [m])) == len(s) + 1]
        out += last
    return out


def _run(moves: list[str]) -> bytes:
    state = _IDENT
    for m in moves:
        state = state.translate(_STEP[m])
    return state


@lru_cache(maxsize=None)
def _index() -> dict[tuple, list[tuple]]:
    """{(a, b, c): [(A, B), ...]} for every pure three-cycle a -> b -> c -> a among the commutators, shortest first."""
    same_piece = [[_ALL[a][0] == _ALL[b][0] for b in range(_SIZE)] for a in range(_SIZE)]
    kind_of = [0 if i < 24 else 1 if i < 48 else 2 for i in range(_SIZE)]
    ident = int.from_bytes(_IDENT, "big")
    turns = [([m], _STEP[m], _STEP[invert([m])[0]]) for m in MOVES]
    found: dict[tuple, list] = {}
    for x in _sequences(3):
        there, back = _run(x), _run(invert(x))
        for y, y_there, y_back in turns:
            # [X, Y] = X Y X' Y'   and   [Y, X] = Y X Y' X'
            for a, b, state in ((x, y, there.translate(y_there).translate(back + _PAD).translate(y_back)),
                                (y, x, y_there[:_SIZE].translate(there + _PAD).translate(y_back).translate(back + _PAD))):
                still = (int.from_bytes(state, "big") ^ ident).to_bytes(_SIZE, "big").count(0)
                if still not in (_SIZE - 9, _SIZE - 6):           # three corners or three edges
                    continue
                moved = [i for i in range(_SIZE) if state[i] != i]
                kind = kind_of[moved[0]]
                if kind == 2 or still != _SIZE - (9, 6)[kind] or any(
                        kind_of[i] != kind or same_piece[i][state[i]] or state[state[state[i]]] != i for i in moved):
                    continue
                entry = (_cost(cancel([*a, *b, *invert(a), *invert(b)])), a, b)
                for i in moved:
                    found.setdefault((i, state[i], state[state[i]]), []).append(entry)
    return {key: [(a, b) for _, a, b in sorted(entries)[:_KEEP]] for key, entries in found.items()}


@lru_cache(maxsize=None)
def _setups(length: int) -> list[tuple[list[str], bytes]]:
    """Setups of exactly ``length`` turns, one for each different effect."""
    if length == 0:
        return [([], _IDENT)]
    seen = {state for n in range(length) for _, state in _setups(n)}
    out = []
    for moves, state in _setups(length - 1):
        for m in MOVES:
            after = state.translate(_STEP[m])
            if after not in seen:
                seen.add(after)
                out.append(([*moves, m], after))
    return out


def warm() -> None:
    _index()


_NOTATION = re.compile(r"\s*(?:((?:[RLUDFB]w?|[rludfbMESxyz])(?:2'|2|')?)|([\[\](),:])|(\S))")


def expand(text: str) -> list[str]:
    """The turns meant by notation such as ``[S: [A, B]]``, ``[A, B]``, ``S: A, B`` or a plain move sequence.
    Anything that cannot be read raises ValueError: a skipped character could quietly turn a wrong entry into a right one."""
    tokens = []
    for move, mark, junk in _NOTATION.findall(text.replace("\u2019", "'").replace("\u2032", "'")):
        if junk:
            raise ValueError(f"cannot read {junk!r} in {text!r}")
        tokens.append(mark or parse_moves(move))
    pos = 0

    def take(mark: str) -> bool:
        nonlocal pos
        if pos < len(tokens) and tokens[pos] == mark:
            pos += 1
            return True
        return False

    def need(mark: str) -> None:
        if not take(mark):
            raise ValueError(f"expected {mark!r} in {text!r}")

    def sequence() -> list[str]:
        nonlocal pos
        out, started = [], pos
        while pos < len(tokens):
            if take("["):
                inner, is_commutator = expression()
                need("]")
                if not is_commutator:
                    raise ValueError(f"brackets without ':' or ',' in {text!r}")
                out += inner
            elif take("("):
                out += sequence()
                need(")")
            elif isinstance(tokens[pos], list):
                out += tokens[pos]
                pos += 1
            else:
                break
        if pos == started:
            raise ValueError(f"moves are missing in {text!r}")
        return out

    def commutated() -> tuple[list[str], bool]:
        a = sequence()
        if not take(","):
            return a, False
        b = sequence()
        return [*a, *b, *invert(a), *invert(b)], True

    def expression() -> tuple[list[str], bool]:
        nonlocal pos
        start = pos
        setup = sequence()
        if take(":"):
            inner, _ = commutated()
            return [*setup, *inner, *invert(setup)], True
        pos = start
        return commutated()

    moves, _ = expression()
    if pos != len(tokens):
        raise ValueError(f"cannot read all of {text!r}")
    return moves


def verify(kind: str, cycle: list[str], alg: str) -> bool:
    """Run ``alg`` (moves or commutator notation, from anywhere) on the sticker simulator. True only if it gives exactly
    what shooting the two targets from the buffer gives: those three pieces are cycled and everything else, centres
    included, stays solved. ValueError if the case or the notation cannot be read."""
    _check(kind, cycle)
    buffer, first, second = cycle
    targets = [first, second]
    memo = Memo(targets if kind == "corner" else [], targets if kind == "edge" else [], [], [], False, [], [])
    held = Cube.solved().apply("z2")                    # white top, green front
    want = execute(held, memo, buffers={kind: buffer})
    return {(p, n): c for p, n, c in held.apply(expand(alg)).stickers} == want


def _check(kind: str, cycle: list[str]) -> None:
    if kind not in LOCS:
        raise ValueError("kind is corner or edge")
    if any(x not in LOCS[kind] for x in cycle) or len({LOCS[kind][x][0] for x in cycle}) != 3:
        raise ValueError(f"the buffer and both targets must be three different {kind}s")


def find(kind: str, buffer: str, first: str, second: str, limit: int = 5) -> list[dict]:
    """Up to ``limit`` commutators for the case, shortest first (fewer slice turns, then shorter setup, on a tie)."""
    cycle = [buffer, first, second]
    _check(kind, cycle)
    index, start = _index(), [_NUMBER[kind][x] for x in cycle]
    found: dict[str, tuple] = {}
    for n in range(_MAX_SETUP + 1):
        # a longer setup only competes through turns that cancel, so one length past the first answer is enough
        last = bool(found)
        for setup, state in _setups(n):
            for a, b in index.get(tuple(state[i] for i in start), ()):
                alg = cancel([*setup, *a, *b, *invert(a), *invert(b), *invert(setup)])
                text = " ".join(alg)
                rank = (*_cost(alg), n, len(a) + len(b), text)
                if text not in found or rank < found[text][0]:
                    found[text] = (rank, setup, a, b)
        if last:
            break
    out = []
    for text, (rank, setup, a, b) in sorted(found.items(), key=lambda kv: kv[1][0]):
        if not verify(kind, cycle, text):
            continue
        s, a, b = (" ".join(x) for x in (setup, a, b))
        out.append({"notation": f"[{s}: [{a}, {b}]]" if s else f"[{a}, {b}]", "setup": s, "a": a, "b": b,
                    "alg": text, "length": rank[0]})
        if len(out) == limit:
            break
    return out
