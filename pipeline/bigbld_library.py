"""What a 4x4 or 5x5 blindfolded solver looks up. Built by this file into data/bigbld_library.json from searches on the
simulator (nothing is typed in but the two parity sequences, and every entry is replayed before it is written):

  every three-cycle of wings, x-centres and t-centres for every buffer, as short commutators;
  the middle-edge cycles for which no 3x3 alg of ``bld_library`` is clean on a 5x5;
  the r2 table for wings, and the parity algs.

Algs are searched on the 5x5 with outer and second-layer turns only (and M, E, S for t-centres and middle edges). The
ones without M, E, S do the same to corners, wings and x-centres on the 4x4, and are replayed there as well.

Case ids: ``wing-CIB``, ``x-...``, ``t-...``, ``midge-...`` (buffer, first and second target), ``r2-B``, ``wpar-B``,
``cpar-4``. Corners and middle edges keep their 3x3 ids (``corner-EBD``, ``edge-BCD``).

What is exact and what is only clean to the eye: the searched commutators move their three pieces and nothing else at
all. 3x3 algs and the parity algs may move centres about on their own side, so they belong after the centres.

The cost used to rank algs (``effort``) is our own judgement, not a measurement.

Run ``python -m pipeline.bigbld_library`` to build the file."""
from __future__ import annotations

import json
import sys
from functools import lru_cache

from . import bigbld as bb
from . import bld_library, bld_moves, commutator, nxn
from .paths import bundle_root

FILE = bundle_root() / "data" / "bigbld_library.json"
ALPHA = bb.ALPHA
KEEP = 4                                                      # algs kept for each case
POOL = 30                                                     # commutators remembered for each cycle
R2, R2_BUFFER = "2R2", "K"
WING_PARITY = "2R' U2 2L F2 2L' F2 2R2 U2 2R U2 2R' U2 F2 2R2 F2"       # swaps two wings (the case oll-edge)
CORNER_PARITY_4 = "2R2 U2 2R2 Uw2 2R2 2U2"                              # swaps two whole edges
TURNS = [f + m for base in "URFDLB" for f in (base, "2" + base) for m in ("", "'", "2")]
ALL_TURNS = TURNS + [f + m for f in "MES" for m in ("", "'", "2")]
OUTER = [f + m for f in "URFDLB" for m in ("", "'", "2")]
# what a turn costs the hands on top of being a move
HARD = {"B": .7, "D": .1, "L": .1, "F": .2, "2B": .8, "2D": .5, "2L": .3, "2F": .35, "2U": .15, "2R": .1, "M": .5, "E": .8, "S": .9}
_PAD = bytes(range(150, 256))


# ---------------- moves as byte strings: state[i] = where the sticker from place i is now ----------------
@lru_cache(None)
def _step(n: int, token: str) -> bytes:
    to = bytearray(range(256))
    for new, old in enumerate(nxn.move(n, token)):
        to[old] = new
    return bytes(to)


def _ident(n: int) -> bytes:
    return bytes(range(6 * n * n))


def _run(n: int, moves, state: bytes | None = None) -> bytes:
    state = _ident(n) if state is None else state
    for m in moves:
        state = state.translate(_step(n, m))
    return state


def _then(a: bytes, b: bytes) -> bytes:
    return a.translate(b + bytes(range(len(b), 256)))


def _inverse(state: bytes) -> bytes:
    out = bytearray(len(state))
    for i, j in enumerate(state):
        out[j] = i
    return bytes(out)


def _sequences(moves: list[str], length: int):
    """Canonical sequences of each length up to ``length``: one layer once, turns about one axis in one order."""
    info = [(m, bb.split(m)[0], bb.axis(m)) for m in moves]
    order = {}
    for _, base, _ in info:
        order.setdefault(base, len(order))
    follows = {m: [x for x, b, a in info if b != base and (a != ax or order[b] > order[base])] for m, base, ax in info}
    last = [[m] for m in moves]
    for depth in range(1, length + 1):
        yield from last
        if depth < length:
            last = [s + [m] for s in last for m in follows[s[-1]]]


def effort(alg: str) -> float:
    total, last = 0.0, ""
    for m in alg.split():
        base = bb.split(m)[0]
        total += 1 + HARD.get(base, 0) + (.1 if m.endswith("2") else 0)
        if {base, last} == {"2R", "2L"} or {base, last} == {"2U", "2D"} or {base, last} == {"2F", "2B"}:
            total += .3                                       # regrip between the two far slices
        last = base
    return round(total, 2)


def _alg(setup: str, a: str, b: str) -> list[str]:
    s, x, y = setup.split(), a.split(), b.split()
    return bb.cancel([*s, *x, *y, *bb.invert(x), *bb.invert(y), *bb.invert(s)])


def _entry(setup: str, a: str, b: str) -> dict:
    alg = _alg(setup, a, b)
    return {"notation": f"[{setup}: [{a}, {b}]]" if setup else f"[{a}, {b}]", "setup": setup, "a": a, "b": b,
            "alg": " ".join(alg), "length": len(alg)}


def choose(rows: list[dict]) -> list[dict]:
    """The easiest ones to turn, and always one of the shortest."""
    best = sorted(rows, key=lambda r: (effort(r["alg"]), len(r["setup"].split()), r["alg"]))[:KEEP]
    short = min(rows, key=lambda r: (r["length"], effort(r["alg"])))
    return best if any(r["length"] == short["length"] for r in best) else [*best[:-1], short]


# ---------------- checking ----------------
def _wanted(orbit: str, n: int, cycle: str) -> bytes:
    st = bb.stickers("midge" if orbit == "edge" else orbit, n)
    out = bytearray(_ident(n))
    for a, b in zip(cycle, cycle[1:] + cycle[0]):
        for i, j in zip(st[a], st[b]):
            out[i] = j
    return bytes(out)


@lru_cache(None)
def _centre_places(n: int) -> frozenset:
    return frozenset(i for o in bb.CENTRES if o in bb.ORBITS[n] for i in bb.index(o, n).values())


def _same_to_the_eye(n: int, got: bytes, want: bytes) -> bool:
    """Equal, except that centres may have traded places with others on the side they belong on."""
    centres, k = _centre_places(n), n * n
    return all(g == w or (i in centres and g in centres and g // k == w // k) for i, (g, w) in enumerate(zip(got, want)))


def sizes(orbit: str, alg: str) -> tuple[int, ...]:
    """The cubes an alg of this orbit has to work on."""
    if orbit in ("t", "midge", "edge"):
        return (5,)
    return (5,) if any(m[0] in "MES" for m in alg.split()) else (4, 5)


def verify(orbit: str, cycle: str, alg: str) -> bool:
    """Replay with numbered stickers: exactly these three pieces go round and nothing else moves."""
    return all(_run(n, alg.split()) == _wanted(orbit, n, cycle) for n in sizes(orbit, alg))


def clean(orbit: str, cycle: str, alg: str) -> bool:
    """For a 3x3 corner or middle-edge alg: does it do the same on the big cubes, to the eye? M means the middle layer."""
    moves = alg.split()
    if any(m[0] in "rludfbxyz" for m in moves) or (orbit == "corner" and any(m[0] in "MES" for m in moves)):
        return False
    cubes = (4, 5) if orbit == "corner" else (5,)
    return all(_same_to_the_eye(n, _run(n, moves), _wanted(orbit, n, cycle)) for n in cubes)


# ---------------- reading the file ----------------
@lru_cache(maxsize=1)
def _data() -> dict:
    return json.loads(FILE.read_text("utf-8"))


def _key(cycle: str) -> str:
    i = cycle.index(min(cycle))
    return cycle[i:] + cycle[:i]


@lru_cache(None)
def cycle_ids(orbit: str, buffer: str) -> tuple[str, ...]:
    """Every case of one buffer, as three letters, by first and then second target."""
    n = 5
    at = {x: bb.piece(orbit, n, x) for x in ALPHA}
    return tuple(buffer + x + y for x in ALPHA for y in ALPHA if len({at[buffer], at[x], at[y]}) == 3)


def _three_by_three(kind: str, cycle: str) -> list[dict]:
    """The 3x3 algs of ``bld_library`` that are clean on the big cubes; for the few middle-edge cycles without one, ours."""
    orbit = "corner" if kind == "corner" else "midge"
    rows = [a for a in bld_library.case(f"{kind}-{cycle}")["algs"] if clean(orbit, cycle, a["alg"])]
    return rows or [_entry(*x) for x in _data().get("midge", {}).get(_key(cycle), [])]


def _cycle(orbit: str, cycle: str) -> dict:
    algs = [_entry(*x) for x in _data()[orbit][_key(cycle)]] if orbit in ("wing", "x", "t") else \
        _three_by_three("corner" if orbit == "corner" else "edge", cycle)
    name = "edge" if orbit == "midge" else orbit
    return {"id": f"{name}-{cycle}", "kind": orbit, "buffer": cycle[0], "first": cycle[1], "second": cycle[2], "algs": algs,
            "direct": any(not a["setup"] for a in algs)}


def cycles(orbit: str, buffer: str) -> list[dict]:
    """All cases for one buffer. ``orbit``: wing, x, t, corner or midge."""
    return [_cycle(orbit, c) for c in cycle_ids(orbit, buffer)]


def clean_midges(buffer: str = "B") -> list[dict]:
    return cycles("midge", buffer)


def r2_table() -> dict:
    """{target letter: row} for the r2 method, buffer K (the wing at DFr). ``alg`` is right after an even number of r2
    letters; after an odd number use the row of ``trade`` instead. An odd memo ends with ``wpar``."""
    out = {}
    for x, row in _data()["r2"].items():
        if row["cycle"]:
            comm = _entry(*_data()["wing"][_key(row["cycle"])][0])
            alg = " ".join(bb.cancel([*comm["alg"].split(), R2]))
            notation = f"{comm['notation']} {R2}"
        else:
            s = row["setup"].split()
            alg = " ".join(bb.cancel([*s, R2, *bb.invert(s)]))
            notation = f"[{row['setup']}: {R2}]" if s else R2
        out[x] = {"id": f"r2-{x}", "letter": x, "setup": row["setup"], "cycle": row["cycle"], "notation": notation,
                  "alg": alg, "length": len(alg.split()), "trade": _trade(x)}
    return out


@lru_cache(None)
def _r2_side(n: int) -> bytes:
    """What 2R2 does besides swapping the buffer with its partner."""
    swap = _swap_state(n, R2_BUFFER, _partner())
    return _then(swap, _run(n, [R2]))


def _swap_state(n: int, a: str, b: str) -> bytes:
    st = bb.stickers("wing", n)
    out = bytearray(_ident(n))
    for i, j in zip(st[a], st[b]):
        out[i], out[j] = j, i
    return bytes(out)


@lru_cache(None)
def _partner() -> str:
    at = bb.index("wing", 5)
    return bb.letter_of(_run(5, [R2])[at[R2_BUFFER]], "wing", 5)


def _trade(x: str) -> str:
    at = bb.index("wing", 5)
    return bb.letter_of(_r2_side(5)[at[x]], "wing", 5)


def wing_parity(buffer: str = R2_BUFFER) -> dict:
    """{last target: row}: the 15-turn swap with a setup, swapping the buffer wing and that one."""
    out = {}
    for x in ALPHA:
        setup = _data()["wpar"].get(buffer + x)
        if setup is not None:
            s = setup.split()
            alg = " ".join(bb.cancel([*s, *WING_PARITY.split(), *bb.invert(s)]))
            out[x] = {"id": f"wpar-{x}", "letter": x, "setup": setup, "alg": alg, "length": len(alg.split()),
                      "notation": f"[{setup}: {WING_PARITY}]" if setup else WING_PARITY}
    return out


def corner_parity_4() -> dict:
    """4x4, after the last corner was shot with its Old Pochmann alg (``bld_moves``): put the two whole edges back."""
    setup = _data()["cpar4"]
    s = setup.split()
    alg = " ".join(bb.cancel([*s, *CORNER_PARITY_4.split(), *bb.invert(s)]))
    return {"id": "cpar-4", "setup": setup, "alg": alg, "length": len(alg.split()),
            "notation": f"[{setup}: {CORNER_PARITY_4}]" if setup else CORNER_PARITY_4}


def parity_table(wing_buffer: str = R2_BUFFER) -> dict:
    """``wing``: by the last wing letter. ``corner4``: odd corners on the 4x4. Odd corners and middle edges on the 5x5
    depend on both letters, so ask ``parity_5`` for them."""
    return {"wing": wing_parity(wing_buffer), "corner4": corner_parity_4()}


# the 5x5 with odd middle edges and corners: one swap alg, set up with outer turns, so that whole edges stay together
_SWAPPERS = ("R U R' U' R' F R2 U' R' U' R U R' F'", "R U R' F' R U R' U' R' F R2 U' R' U'",
             "R' U L' U2 R U' R' U2 R L U'", "F R U' R' U' R U R' F' R U R' U' R' F R F'")      # T, Ja, Jb, Y


@lru_cache(maxsize=None)
def parity_5(midge_buffer: str, midge: str, corner_buffer: str, corner: str) -> dict:
    """The last middle edge and the last corner together: swap each with its buffer. Do it before the wings, which
    ``bigbld.memo_all`` traces as they will be afterwards."""
    n = 5
    mid, cor = bb.stickers("midge", n), bb.stickers("corner", n)
    start = (mid[midge_buffer][0], mid[midge][0], cor[corner_buffer][0], cor[corner][0])
    goals: dict = {}
    for swapper in _SWAPPERS:
        state = _run(n, swapper.split())
        pairs = []
        for st in (mid, cor):
            moved = [(s[0], state[s[0]]) for s in st.values() if state[s[0]] != s[0]]
            # a swap: there and back again
            pairs.append([(a, b) for a, b in moved if state[b] == a])
        if len(pairs[0]) not in (2, 4) or not pairs[1]:
            continue
        for a, b in pairs[0]:
            for c, d in pairs[1]:
                goals.setdefault((a, b, c, d), swapper)
    steps = [(m, _step(n, m)) for m in OUTER]
    seen, layer = {start}, [(start, [])]
    while layer:
        for at, setup in layer:
            swapper = goals.get(at)
            if swapper:
                alg = bb.cancel([*setup, *swapper.split(), *bb.invert(setup)])
                got = _run(n, alg)
                wings = bytearray(_ident(n))
                for st, a, b in ((mid, midge_buffer, midge), (cor, corner_buffer, corner)):
                    for i, j in zip(st[a], st[b]):
                        wings[i], wings[j] = j, i
                wing_places = {i for s in bb.stickers("wing", n).values() for i in s}
                if all(got[i] == wings[i] for i in range(150) if i not in wing_places and i not in _centre_places(n)):
                    text = " ".join(setup)
                    return {"id": f"par5-{midge}{corner}", "setup": text, "alg": " ".join(alg), "length": len(alg),
                            "notation": f"[{text}: {swapper}]" if text else swapper}
        nxt = []
        for at, setup in layer:
            for m, step in steps:
                if setup and bb.split(setup[-1])[0] == m[0]:
                    continue
                to = (step[at[0]], step[at[1]], step[at[2]], step[at[3]])
                if to not in seen:
                    seen.add(to)
                    nxt.append((to, [*setup, m]))
        layer = nxt
    raise ValueError("no parity alg for these letters")


def exists(case_id: str) -> bool:
    head, _, tail = case_id.rpartition("-")
    if head in ("wing", "x", "t"):
        return len(tail) == 3 and set(tail) <= set(ALPHA) and _key(tail) in _data()[head]
    if head == "r2":
        return tail in _data()["r2"]
    if head == "wpar":
        return R2_BUFFER + tail in _data()["wpar"]
    return case_id == "cpar-4" or (head in ("corner", "edge") and bld_library.exists(case_id))


def case(case_id: str, wing_buffer: str = R2_BUFFER) -> dict:
    head, _, tail = case_id.rpartition("-")
    if head in ("wing", "x", "t"):
        return _cycle(head, tail)
    if head in ("corner", "edge"):
        return _cycle("corner" if head == "corner" else "midge", tail)
    if head == "r2":
        row = r2_table()[tail]
    elif head == "wpar":
        row = wing_parity(wing_buffer)[tail]
    elif case_id == "cpar-4":
        row = corner_parity_4()
    else:
        raise KeyError(case_id)
    return {"id": case_id, "kind": head, "first": tail, "algs": [{"a": "", "b": "", **row}]}


# ---------------- building the file ----------------
def _index(moves: list[str], orbits: tuple) -> dict:
    """{orbit: {bytes(a, b, c): [(effort, A, B)]}} for every commutator [A, B] (A up to three turns, B one, either
    order) that moves exactly three pieces of one orbit and nothing else."""
    n, size = 5, 150
    ident = int.from_bytes(_ident(n), "big")
    marks = {}                                                # orbit: (stickers moved, lettered places, all places)
    for o in orbits:
        st = bb.stickers(o, n)
        marks[o] = (3 * len(st["A"]), frozenset(bb.index(o, n).values()), frozenset(i for s in st.values() for i in s))
    counts = {m[0] for m in marks.values()}
    piece_of = {i: p for o in orbits for p, s in enumerate(bb.stickers(o, n).values()) for i in s}
    turns = [([m], _step(n, m), _step(n, bb.invert([m])[0])) for m in moves]
    found: dict = {o: {} for o in orbits}
    for x in _sequences(moves, 3):
        there, back = _run(n, x), _run(n, bb.invert(x))
        back_pad = back + _PAD
        for y, y_there, y_back in turns:
            for a, b, state in ((x, y, there.translate(y_there).translate(back_pad).translate(y_back)),
                                (y, x, y_there[:size].translate(there + _PAD).translate(y_back).translate(back_pad))):
                still = (int.from_bytes(state, "big") ^ ident).to_bytes(size, "big").count(0)
                if size - still not in counts:
                    continue
                moved = [i for i in range(size) if state[i] != i]
                for o, (number, lettered, places) in marks.items():
                    if number == len(moved) and moved[0] in places:
                        break
                else:
                    continue
                if any(i not in places or state[state[state[i]]] != i or (number > 3 and piece_of[i] == piece_of[state[i]])
                       or state[i] == i for i in moved):
                    continue
                entry = (effort(" ".join(bb.cancel([*a, *b, *bb.invert(a), *bb.invert(b)]))), " ".join(a), " ".join(b))
                for i in moved:
                    if i in lettered:
                        rows = found[o].setdefault(bytes((i, state[i], state[state[i]])), [])
                        rows.append(entry)
                        if len(rows) > 4 * POOL:
                            rows.sort()
                            del rows[POOL:]
    for table in found.values():
        for key, rows in table.items():
            table[key] = sorted(set(rows))[:POOL]
    return found


def _setups(moves: list[str]):
    """``setups(k)``: the setups of k turns as [(text, state)], one for each different effect, made when first wanted."""
    layers = [[("", _ident(5))]]
    seen = {_ident(5)}

    def of(length: int) -> list:
        while len(layers) <= length:
            nxt = []
            for text, state in layers[-1]:
                for m in moves:
                    after = state.translate(_step(5, m))
                    if after not in seen:
                        seen.add(after)
                        nxt.append((f"{text} {m}".strip(), after))
            layers.append(nxt)
        return layers[length]
    return of


def _find(orbit: str, cycle: str, index: dict, setups) -> list[dict]:
    """Candidates for one cycle: the shortest setup that works and, while that stays cheap, one turn longer.
    ``setups(k)``: the setups of k turns."""
    at = bb.index(orbit, 5)
    a, b, c = (at[x] for x in cycle)
    found: dict = {}
    for k in range(4):
        if found and k > 2:
            break
        first = not found
        per = 30 if k == 0 else 8 if k == 1 else 3
        for setup, state in setups(k):
            rows = index.get(bytes((state[a], state[b], state[c])))
            if rows:
                for _, x, y in rows[:per]:
                    r = _entry(setup, x, y)
                    found.setdefault(r["alg"], r)
                # enough to choose from: the setups are in the order of their length, so nothing shorter is left out
                if len(found) >= (60 if k == 2 else 200):
                    break
        if found and not first:
            break
    return list(found.values())


def _build_cycles(orbit: str, index: dict, setups, wanted=None) -> dict:
    out = {}
    for first in ALPHA:
        for cycle in cycle_ids(orbit, first):
            if _key(cycle) != cycle or (wanted is not None and cycle not in wanted):
                continue
            rows = _find(orbit, cycle, index, setups)
            if not rows:
                sys.exit(f"no alg for {orbit}-{cycle}")
            keep = choose(rows)
            for r in keep:
                if not verify(orbit, cycle, r["alg"]):
                    sys.exit(f"{orbit}-{cycle}: {r['alg']} fails")
            out[cycle] = [[r[k] for k in ("setup", "a", "b")] for r in keep]
    return out


def _missing_midges() -> set:
    out = set()
    for buffer in ALPHA:
        for cycle in cycle_ids("midge", buffer):
            if _key(cycle) == cycle and not any(clean("midge", cycle, a["alg"]) for a in bld_library.case(f"edge-{cycle}")["algs"]):
                out.add(cycle)
    return out


def _part(job: str) -> dict:
    if job == "wing x":
        index, layers = _index(TURNS, ("wing", "x")), _setups(TURNS)
        return {o: _build_cycles(o, index[o], layers) for o in ("wing", "x")}
    index, layers = _index(ALL_TURNS, ("t", "midge")), _setups(ALL_TURNS)
    return {"t": _build_cycles("t", index["t"], layers),
            "midge": _build_cycles("midge", index["midge"], layers, _missing_midges())}


def _build_r2() -> dict:
    """Setups of up to four turns for which S 2R2 S' is exactly: swap buffer and target, then 2R2's side effect.
    The targets without one are a commutator followed by 2R2."""
    n = 5
    at = bb.index("wing", n)
    home = bb.stickers("wing", n)[R2_BUFFER]
    side, turn = _r2_side(n), _step(n, R2)
    wanted = {_then(_swap_state(n, R2_BUFFER, x), side): x for x in ALPHA if x != R2_BUFFER}
    found: dict = {}
    for setup in ([], *_sequences(TURNS, 4)):
        state = _ident(n)
        for m in setup:
            state = state.translate(_step(n, m))
        if any(state[i] != i for i in home):
            continue
        x = wanted.get(_then(state.translate(turn), _inverse(state)))
        if x:
            alg = " ".join(bb.cancel([*setup, R2, *bb.invert(setup)]))
            rank = (len(alg.split()), effort(alg), " ".join(setup))
            if x not in found or rank < found[x]:
                found[x] = rank
    out = {}
    for x in ALPHA:
        if x == R2_BUFFER:
            continue
        if x in found:
            out[x] = {"setup": found[x][2], "cycle": ""}
        else:                                                 # buffer to x, x to the partner, then 2R2
            out[x] = {"setup": "", "cycle": R2_BUFFER + x + _partner()}
    return out


def _four() -> list:
    """Every setup of up to four turns as (turns, state), shortest first."""
    yield [], _ident(5)
    for head in ([], *_sequences(TURNS, 3)):
        state = _run(5, head)
        if not head:
            for m in TURNS:
                yield [m], _step(5, m)[:150]
            continue
        base, ax = bb.split(head[-1])[0], bb.axis(head[-1])
        for m in TURNS:
            b = bb.split(m)[0]
            if b != base and (bb.axis(m) != ax or TURNS.index(m) // 3 > TURNS.index(head[-1]) // 3):
                yield [*head, m], state.translate(_step(5, m))


def _build_wing_parity() -> dict:
    n = 5
    at = bb.index("wing", n)
    p = _run(n, WING_PARITY.split())
    moved = [x for x, i in at.items() if p[i] != i]
    if len(moved) != 2:
        sys.exit("the wing parity alg does not swap two wings")
    a, b = (at[x] for x in moved)
    letters = {i: x for x, i in at.items()}
    todo = {x + y for x in ALPHA for y in ALPHA if x != y}
    out: dict = {}
    for setup, state in _four():
        x, y = letters[state.index(a)], letters[state.index(b)]
        if x + y not in todo and y + x not in todo:
            continue
        undo = _inverse(state)
        four = _run(4, setup)
        ok = _same_to_the_eye(5, _then(state, _then(p, undo)), _swap_state(5, x, y)) and \
            _same_to_the_eye(4, _then(four, _then(_run(4, WING_PARITY.split()), _inverse(four))), _swap_state(4, x, y))
        if ok:
            for key in (x + y, y + x):
                if key in todo:
                    todo.discard(key)
                    out[key] = " ".join(setup)
        if not todo:
            break
    if todo:
        sys.exit(f"no wing parity setup for {sorted(todo)[:10]}")
    return dict(sorted(out.items()))


def _build_corner_parity() -> str:
    """Which two whole edges the Old Pochmann corner algs leave swapped on a 4x4, and the setup that swaps them back."""
    n = 4
    cor = bb.stickers("corner", n)
    rows = bld_moves.tables("op")["corner"]
    buffer = bld_moves.BUFFERS["op"]["corner"]
    wing_places = {i for s in bb.stickers("wing", n).values() for i in s}
    left = set()
    for x, row in rows.items():
        got = _run(n, nxn.parse(row["alg"], n))
        swap = bytearray(_ident(n))
        for i, j in zip(cor[buffer], cor[x]):
            swap[i], swap[j] = j, i
        rest = bytes(swap[i] if i in wing_places else got[i] for i in range(96))
        if not _same_to_the_eye(n, rest, bytes(swap)):
            sys.exit(f"corner alg {x} does more than a swap on the 4x4")
        left.add(bytes(got[i] if i in wing_places else i for i in range(96)))
    if len(left) != 1:
        sys.exit("the corner algs do not all leave the same edges")
    want = left.pop()
    for setup in ([], *_sequences(TURNS, 3)):
        state = _run(n, setup)
        got = _then(state, _then(_run(n, CORNER_PARITY_4.split()), _inverse(state)))
        if _same_to_the_eye(n, got, want):
            return " ".join(setup)
    sys.exit("no setup for the corner parity")


def _say(text: str) -> None:
    print(text, file=sys.stderr, flush=True)


def build(workers: int = 2) -> dict:
    from concurrent.futures import ProcessPoolExecutor
    data: dict = {}
    with ProcessPoolExecutor(workers) as ex:
        for part in ex.map(_part, ["wing x", "t midge"]):
            data.update(part)
            _say(f"built {', '.join(part)}")
    _say("r2")
    data["r2"] = _build_r2()
    _say("wing parity")
    data["wpar"] = _build_wing_parity()
    data["cpar4"] = _build_corner_parity()
    return data


def check_r2(table: dict) -> None:
    for n in (4, 5):
        side = _r2_side(n)
        for x, row in table.items():
            if _run(n, row["alg"].split()) != _then(_swap_state(n, R2_BUFFER, x), side):
                sys.exit(f"r2-{x} fails on the {n}x{n}")


if __name__ == "__main__":
    import time
    start = time.time()
    FILE.write_text(json.dumps(build(), separators=(",", ":")), "utf-8")
    check_r2(r2_table())
    d = _data()
    print({k: len(v) for k, v in d.items() if k != "cpar4"}, "cpar4", repr(d["cpar4"]),
          "r2 by commutator", [x for x, r in d["r2"].items() if r["cycle"]],
          FILE.stat().st_size // 1024, "KB", round(time.time() - start), "s")
