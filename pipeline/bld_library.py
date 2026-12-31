"""Everything a blindfolded solver can look up: each three-cycle for each buffer, and each pair of flipped edges or
twisted corners. Built once by this file into data/bld_library.json, from searches on the simulator; nothing is typed in.

A case id is ``corner-EBD`` (buffer, first and second target as Speffz stickers), ``flip-AB`` or ``twist-AB`` (one letter
of each piece; the first corner turns clockwise, the second the other way), or ``op-corner-B`` for a single letter.

Two endings for the last corner target, both of which also swap the edges UB and UL (the pair the parity alg of the app
swaps), for the buffers UFR and LUB: ``parity-CA`` (buffer and target) and ``ltct-CAF`` (buffer, target, and the sticker
on which the top or bottom colour of one more, twisted, corner shows). Their rows are [setup, alg]: the alg is one of the
PLL, ZBLL or COLL algs of the other data files, as it is, mirrored, backwards or from another side. They are rebuilt on
their own with ``python -m pipeline.bld_library last``.

For the buffers of data/three_style.json (one for each of the twelve edges and eight corners) the listing also holds its full 3-style algs, see ``_merged``.
Which alg somebody uses is saved as a number, the ``key`` of the alg: the stored ones keep their place (the first of
them is ``STORED_FIRST`` once the list is sorted anew), your own follow them, the 3-style ones start at ``EXTRA``, and 0
means none was chosen, which is the first of the list."""
from __future__ import annotations

import json
import random
import re
from functools import lru_cache

from . import commutator as cm
from . import three_style as ts
from .bld import LOCS, piece_names
from .bld_moves import _moved as effect, invert, tables
from .cross import _move_loc
from .paths import bundle_root

FILE = bundle_root() / "data" / "bld_library.json"
ALPHA = "ABCDEFGHIJKLMNOPQRSTUVWX"
KEEP = 4                                                        # algs kept for each case
STORED_FIRST, EXTRA = 999, 1000                                 # keys of algs in a merged list, see above
_NOTATION = re.compile(r"^(?:\[(.*?): )?\[(.*?), (.*?)\]\]?$")
# what a turn costs the hands, on top of being a move: turns at the back and the two rarer slices are awkward
HARD = {"B": .7, "S": .7, "E": .5, "F": .2, "L": .1, "D": .1}
_PLACE = {kind: {x: loc[0] for x, loc in locs.items()} for kind, locs in LOCS.items()}
# one letter stands for a whole piece: the first in the alphabet
FIRST = {kind: [x for x in ALPHA if not any(place[y] == place[x] for y in ALPHA[:ALPHA.index(x)])] for kind, place in _PLACE.items()}


def _entry(setup: str, a: str, b: str) -> dict:
    s, x, y = setup.split(), a.split(), b.split()
    alg = cm.cancel([*s, *x, *y, *invert(x), *invert(y), *invert(s)])
    return {"notation": f"[{setup}: [{a}, {b}]]" if setup else f"[{a}, {b}]", "setup": setup, "a": a, "b": b, "alg": " ".join(alg), "length": len(alg)}


def effort(alg: str) -> float:
    return round(sum(1 + HARD.get(m[0], 0) + (.1 if m.endswith("2") else 0) for m in alg.split()), 2)


def choose(rows: list[dict]) -> list[dict]:
    """The easiest ones to turn, and always one of the shortest."""
    best = sorted(rows, key=lambda r: (effort(r["alg"]), len(r["setup"].split()), r["alg"]))[:KEEP]
    short = min(rows, key=lambda r: (r["length"], effort(r["alg"])))
    return best if any(r["length"] == short["length"] for r in best) else [*best[:-1], short]


@lru_cache(maxsize=1)
def _data() -> dict:
    return json.loads(FILE.read_text("utf-8"))


def _key(cycle: str) -> str:
    """B to D to E is the same cycle as D to E to B, so it is stored once."""
    i = cycle.index(min(cycle))
    return cycle[i:] + cycle[:i]


def _swapped(setup: str, core: str) -> dict:
    """A swap alg between a setup and its undoing."""
    s = setup.split()
    alg = cm.cancel([*s, *core.split(), *invert(s)])
    return {"notation": f"[{setup}: {core}]" if setup else "", "setup": setup, "core": core, "alg": " ".join(alg), "length": len(alg)}


LAST = ("parity", "ltct")                                       # the endings, see above
LAST_BUFFERS = "CE"                                             # UFR and LUB
LAST_EDGES = ("A", "D")                                         # UB and UL, which both endings swap


@lru_cache(maxsize=None)
def _algs(group: str, key: str) -> tuple[dict, ...]:
    make = _swapped if group in LAST else _entry
    return tuple(make(*x) for x in _data()[group][key])


def _ending(kind: str, tail: str) -> dict:
    return {"id": f"{kind}-{tail}", "kind": kind, "buffer": tail[0], "first": tail[1], "second": tail[2:], "algs": [dict(a) for a in _algs(kind, tail)]}


@lru_cache(maxsize=4)
def endings(buffer: str) -> list[dict]:
    """Every parity and LTCT case of one buffer. None for a buffer other than UFR and LUB."""
    return [_ending(kind, tail) for kind in LAST for tail in _data().get(kind, {}) if tail[0] == buffer]


def _cycle(kind: str, cycle: str, algs: list[dict] | None = None) -> dict:
    algs = [dict(a) for a in _algs(kind, _key(cycle))] if algs is None else algs
    return {"id": f"{kind}-{cycle}", "kind": kind, "buffer": cycle[0], "first": cycle[1], "second": cycle[2], "algs": algs, "direct": any(not a["setup"] for a in algs)}


@lru_cache(maxsize=None)
def _learning(kind: str, buffer: str) -> dict[str, list]:
    """{case: [lesson, place in it, title of the lesson]} in the learning order of the 3-style file."""
    return {case: [n, i, lesson["title"]] for n, lesson in enumerate(ts.of(kind, buffer)[1]) for i, case in enumerate(lesson["cases"])}


def _extras(kind: str, cycle: str) -> list[dict]:
    """The 3-style algs of this case, in the shape of the library's own. None for another buffer."""
    table, out = ts.of(kind, cycle[0])[0], []
    if not table:
        return out
    for x in table[cycle[1:]]["algs"]:
        setup, a, b = _NOTATION.match(x["n"]).groups()
        out.append({"notation": x["n"], "setup": setup or "", "a": a, "b": b, "alg": x["m"], "length": x["l"],
                    **{k: x[k] for k in ("k", "ins", "int", "link") if k in x}})
    return out


def _rank(a: dict) -> tuple:
    """Easiest to turn first, ranked as the 3-style file ranks: a setup turn counts a little extra."""
    return ts.effort(a["alg"].split()) + .3 * len(a["setup"].split()), a["length"], a["alg"]


def _merged(kind: str, cycle: str) -> dict:
    """The case with the 3-style algs added where the buffer has them: no alg twice, easiest first. An alg both have takes
    the 3-style wording, so that it can be explained, and keeps its key. The first one says where the case is learned."""
    extras = _extras(kind, cycle)
    if not extras:
        return _cycle(kind, cycle)
    out = [{**a, "key": i or STORED_FIRST} for i, a in enumerate(_algs(kind, _key(cycle)))]
    at: dict[str, int] = {}
    for i, a in enumerate(out):
        at.setdefault(" ".join(ts.cancel(a["alg"].split())), i)        # turns on one axis in either order are one alg
    for e, x in enumerate(extras):
        if x["alg"] in at:
            out[at[x["alg"]]] = {**x, "key": out[at[x["alg"]]]["key"]}
        else:
            out.append({**x, "key": EXTRA + e})
    out.sort(key=_rank)
    out[0]["learn"] = _learning(kind, cycle[0])[cycle[1:]]
    return _cycle(kind, cycle, out)


@lru_cache(maxsize=8)
def cycles(kind: str, buffer: str) -> list[dict]:
    """All cases for one buffer, by first and then second target."""
    at = _PLACE[kind]
    return [_merged(kind, buffer + x + y) for x in ALPHA for y in ALPHA if len({at[buffer], at[x], at[y]}) == 3]


def _turned(kind: str, pair: str) -> dict:
    return {"id": f"{kind}-{pair}", "kind": kind, "first": pair[0], "second": pair[1], "algs": [dict(a) for a in _algs(kind, pair)]}


@lru_cache(maxsize=1)
def turned() -> list[dict]:
    return [_turned(kind, pair) for kind in ("flip", "twist") for pair in _data()[kind]]


def exists(case_id: str) -> bool:
    head, _, tail = case_id.rpartition("-")
    if head in LOCS:
        return len(tail) == 3 and set(tail) <= set(ALPHA) and _key(tail) in _data()[head]
    if head in ("flip", "twist", *LAST):
        return tail in _data().get(head, {})
    method, _, kind = head.partition("-")
    return method in ("op", "m2") and kind in LOCS and tail in tables(method)[kind]


def case(case_id: str) -> dict:
    """One case. Of a three-cycle, ``algs`` are the stored ones only, which your own algs are counted after; the moves of
    the 3-style ones are in ``also``."""
    head, _, tail = case_id.rpartition("-")
    if head in LOCS:
        return {**_cycle(head, tail), "also": [a["alg"] for a in _extras(head, tail)]}
    if head in ("flip", "twist"):
        return _turned(head, tail)
    if head in LAST:
        return _ending(head, tail)
    method, _, kind = head.partition("-")
    row = tables(method)[kind][tail]
    return {"id": case_id, "kind": kind, "first": tail, "algs": [{**row, "notation": "", "length": len(row["alg"].split())}]}


def twist_of(moved: dict, place: tuple) -> int:
    """1: that corner turned clockwise, seen from outside. -1: the other way. 0: it did not turn in place."""
    x, y, z = place
    clock = {(0, y, 0): (x, 0, 0), (x, 0, 0): (0, 0, z), (0, 0, z): (0, y, 0)}       # top, right, front
    if x * y * z < 0:
        clock = {b: a for a, b in clock.items()}
    to = moved.get((place, (0, y, 0)))
    return 0 if to is None or to[0] != place else 1 if to[1] == clock[(0, y, 0)] else -1


def own(case_id: str, text: str) -> str:
    """The moves of an alg somebody typed, if it does exactly what the case needs. ValueError otherwise."""
    moves = cm.expand(text)
    if not moves:
        raise ValueError("Type an alg first.")
    if len(moves) > 60:
        raise ValueError("That is longer than 60 moves.")
    from .cube import Cube
    held = Cube.solved().apply("z2")
    want, got = ({(p, n): c for p, n, c in held.apply(x).stickers} for x in (case(case_id)["algs"][0]["alg"], " ".join(moves)))
    if want != got:
        raise ValueError("That moves other pieces, or the same ones another way.")
    return " ".join(cm.cancel(moves)) if all(m[0] in "UDRLFBMES" and "w" not in m for m in moves) else " ".join(moves)


def question(kind: str, buffer: str, rng: random.Random) -> dict:
    """For the lesson: which single turn brings one of the three stickers to the place of another?"""
    rows = [r for r in cycles(kind, buffer) if r["direct"]]
    while True:
        r = rng.choice(rows)
        locs = {x: LOCS[kind][x] for x in (r["buffer"], r["first"], r["second"])}
        links = {m: next(((x, y) for x in locs for y in locs if x != y and _move_loc(locs[x], m) == locs[y]), None) for m in cm.MOVES}
        right = [m for m, link in links.items() if link]
        alg = next((a for a in r["algs"] if not a["setup"] and {a["a"], a["b"]} & set(right)), None)
        wrong = [m for m in links if not links[m] and any(_move_loc(x, m) != x for x in locs.values())]
        if not alg or len(wrong) < 3:
            continue
        turn = next(t for t in (alg["b"], alg["a"]) if t in right)
        options = [turn, *rng.sample(wrong, 3)]
        rng.shuffle(options)
        return {**{k: r[k] for k in ("id", "kind", "buffer", "first", "second")}, "options": options, "right": right,
                "links": {m: list(links[m]) for m in options if links[m]}, "alg": alg}


# ---------------- building the file ----------------
def _spins() -> list[dict]:
    """The 24 ways to hold a cube, each as {turn: the turn it becomes}."""
    by_effect = {frozenset(effect(m).items()): m for m in cm.MOVES}
    out = []
    for up in ("", "x", "x2", "x'", "z", "z'"):
        for spin in ("", "y", "y2", "y'"):
            hold = [t for t in (up, spin) if t]

            def carry(loc):
                for t in hold:
                    loc = _move_loc(loc, t)
                return loc
            out.append({m: by_effect[frozenset((carry(a), carry(b)) for a, b in effect(m).items())] for m in cm.MOVES})
    return out


def _turn_words() -> list[tuple[list[str], list[str]]]:
    """[A, U] pairs where A turns exactly one piece of the top layer in place and leaves the rest of that layer alone."""
    top = [i for i, loc in enumerate(cm._ALL) if loc[0][1] == 1]
    found, best = [], {}
    for faces, length in ((("R", "F", "D"), 6), (("R", "F", "D", "E", "S", "M"), 4), (("F", "E"), 6), (("R", "F", "E"), 5), (("F", "D", "S"), 5), (("F", "D", "M"), 5)):
        layer = [([], cm._IDENT)]
        for _ in range(length):
            layer = [([*w, f + m], s.translate(cm._STEP[f + m])) for w, s in layer for f in faces if not w or w[-1][0] != f for m in ("", "'", "2")]
            for w, s in layer:
                off = [i for i in top if s[i] != i]
                if len(off) in (2, 3) and all(cm._ALL[s[i]][0] == cm._ALL[off[0]][0] for i in off) and len({cm._ALL[i][0] for i in off}) == 1:
                    best.setdefault(len(off), []).append(w)
    for words in best.values():
        words.sort(key=len)
        found += [(w, [u]) for w in words[:60] for u in ("U", "U'", "U2")]
    return found


def _build_turned() -> dict:
    names = {(kind, frozenset((_PLACE[kind][x], _PLACE[kind][y]))): (x, y) for kind in LOCS for x in FIRST[kind] for y in FIRST[kind] if x < y}
    pool: dict[tuple, dict] = {}
    words, spins = _turn_words(), _spins()
    for a, b in words:
        for x, y in ((a, b), (b, a)):
            for spin in spins:
                p, q = [spin[m] for m in x], [spin[m] for m in y]
                core = cm._run([*p, *q, *invert(p), *invert(q)])
                moved = [i for i in range(cm._SIZE) if core[i] != i]
                if len(moved) not in (4, 6):
                    continue
                for n in range(3):
                    for setup, state in cm._setups(n):
                        # S X S' turns the piece whose place S empties: look where S takes each sticker
                        kind = "corner" if len(moved) == 6 else "edge"
                        to = {i: state[i] for i in range(cm._SIZE) if state[i] in moved}
                        places = {cm._ALL[i][0] for i in to}
                        pair = names[(kind, frozenset(places))]
                        if kind == "corner":
                            back = {v: k for k, v in to.items()}
                            moves = {cm._ALL[i]: cm._ALL[back[core[to[i]]]] for i in to}
                            if twist_of(moves, _PLACE[kind][pair[0]]) < 0:
                                pair = pair[::-1]
                        entry = _entry(" ".join(setup), " ".join(p), " ".join(q))
                        have = pool.setdefault(("twist" if kind == "corner" else "flip", "".join(pair)), {})
                        rank = (*cm._cost(entry["alg"].split()), n, entry["alg"])
                        if entry["alg"] not in have or rank < have[entry["alg"]][0]:
                            have[entry["alg"]] = (rank, [entry["setup"], entry["a"], entry["b"]])
                        if len(have) > 200:
                            for k in sorted(have, key=lambda k: have[k][0])[40:]:
                                del have[k]
    out = {"flip": {}, "twist": {}}
    for (kind, pair), have in sorted(pool.items()):
        out[kind][pair] = [[r[k] for k in ("setup", "a", "b")] for r in choose([_entry(*e) for _, e in have.values()])]
    return out


def _build_cycles(kind: str, starts: str) -> dict:
    at, out = _PLACE[kind], {}
    for a in starts:
        for b in ALPHA[ALPHA.index(a) + 1:]:
            for c in ALPHA[ALPHA.index(a) + 1:]:
                if len({at[a], at[b], at[c]}) == 3:
                    out[a + b + c] = [[r["setup"], r["a"], r["b"]] for r in choose(cm.find(kind, a, b, c, POOL))]
    return out


POOL = 30                                                       # how many of the shortest to choose from


# ---------------- the two endings ----------------
def _sources() -> list[str]:
    """The algs of the other data files that move the last layer about: PLL, ZBLL and COLL."""
    read = lambda name: json.loads((bundle_root() / "data" / name).read_text("utf-8"))
    rows = [*read("cfop_dataset.json")["stages"]["pll"], *read("zbll_cases.json")["cases"], *read("coll_cases.json")["cases"]]
    return sorted({a["alg"] for row in rows for a in row["algs"]})


def _build_last() -> dict:
    """Every setup of up to three turns around every source alg, mirrored, backwards, from all four sides and with any top
    turn before and after. Kept are those that swap the buffer with one corner and UB with UL, and leave everything else
    as it was, but for at most one more corner twisted in place."""
    from .algs import mirror_alg
    from .cube import _MOVES, parse_moves
    num, pad = cm._NUM, cm._PAD
    tokens = [f + m for f in _MOVES for m in ("", "'", "2")]
    step = {t: bytes(num[_move_loc(loc, t)] for loc in cm._ALL) + pad for t in tokens}

    def run(moves):
        state = cm._IDENT
        for m in moves:
            state = state.translate(step[m])
        return state
    named = {}
    for t in tokens:
        named.setdefault(run([t]), t)
    spins = [{t: named[run([*y, t, *invert(y)])] for t in tokens} for y in ([], ["y"], ["y2"], ["y'"])]
    aufs = [[], ["U"], ["U2"], ["U'"]]
    corners, edges, centres = range(24), range(24, 48), range(48, 54)

    pool: dict[bytes, list] = {}
    seen: set[tuple] = set()
    for source in _sources():
        plain = parse_moves(source)
        mirrored = parse_moves(mirror_alg(source))
        for form in (plain, mirrored, invert(plain), invert(mirrored)):
            for spin in spins:
                turned = tuple(spin[m] for m in form)
                if turned in seen:
                    continue
                seen.add(turned)
                core = run(turned)
                for pre in aufs:
                    for post in aufs:
                        state = run(pre)[:cm._SIZE].translate(core + pad).translate(run(post) + pad)
                        if any(state[i] != i for i in centres):
                            continue
                        moved = [i for i in edges if state[i] != i]
                        if len(moved) != 4 or any(state[state[i]] != i for i in moved) or sum(state[i] != i for i in corners) not in (6, 9):
                            continue
                        alg = cm.cancel([*pre, *turned, *post])
                        have = pool.setdefault(state, [])
                        rank = (effort(" ".join(alg)), len(alg), " ".join(alg))
                        if rank not in have:
                            have.append(rank)
                            have.sort()
                            del have[3:]

    ub, ul = (num[LOCS["edge"][x]] for x in LAST_EDGES)
    setups: dict[tuple, list] = {}
    for n in range(4):
        for moves, state in cm._setups(n):
            setups.setdefault((state[ub], state[ul]), []).append((moves, state, run(invert(moves))))
    number = {x: num[loc] for x, loc in LOCS["corner"].items()}
    letter = {i: x for x, i in number.items()}
    out: dict[str, dict] = {k: {} for k in LAST}
    for core_state, cores in pool.items():
        for p in [i for i in edges if core_state[i] != i]:
            for moves, state, back in setups.get((p, core_state[p]), ()):
                got = state.translate(core_state + pad).translate(back + pad)
                moved = [i for i in corners if got[i] != i]
                pieces = {cm._ALL[i][0] for i in moved}
                twisted = [x for x in pieces if all(cm._ALL[got[i]][0] == x for i in moved if cm._ALL[i][0] == x)]
                if (len(pieces), len(twisted)) not in ((2, 0), (3, 1)):
                    continue
                for buffer in LAST_BUFFERS:
                    b = number[buffer]
                    if got[b] == b or cm._ALL[b][0] in twisted:
                        continue
                    kind, tail = "parity", buffer + letter[got[b]]
                    if twisted:
                        # the sticker on which the top or bottom colour of the twisted piece shows now
                        s = next(i for i in moved if cm._ALL[i][0] == twisted[0] and cm._ALL[got[i]][1][1])
                        kind, tail = "ltct", tail + letter[s]
                    have = out[kind].setdefault(tail, {})
                    for _, _, core in cores:
                        row = _swapped(" ".join(moves), core)
                        rank = (effort(row["alg"]), len(moves), row["alg"])
                        if row["alg"] not in have or rank < have[row["alg"]][0]:
                            have[row["alg"]] = (rank, row)
                    if len(have) > 200:
                        for k in sorted(have, key=lambda k: have[k][0])[40:]:
                            del have[k]
    return {kind: {tail: [[r["setup"], r["core"]] for r in choose([row for _, row in have.values()])]
                   for tail, have in sorted(out[kind].items())} for kind in LAST}


def _part(job: tuple) -> dict:
    return _build_turned() if job[0] == "turned" else {job[0]: _build_cycles(*job)}


if __name__ == "__main__":
    import sys
    from concurrent.futures import ProcessPoolExecutor
    if sys.argv[1:] == ["last"]:                                # the endings alone, the rest of the file stays
        data = {**json.loads(FILE.read_text("utf-8")), **_build_last()}
        FILE.write_text(json.dumps(data, separators=(",", ":")), "utf-8")
        print({k: len(v) for k, v in data.items()}, FILE.stat().st_size // 1024, "KB")
        sys.exit()
    # cycles are stored under their first letter, so the early letters have by far the most: one job each
    jobs = [("turned",), *((kind, part) for part in ("A", "B", "C", "D", "E", "F", "GH", "IJ", "KLM", "NOPQRSTUVWX") for kind in LOCS)]
    data: dict[str, dict] = {"corner": {}, "edge": {}}
    with ProcessPoolExecutor(6) as ex:
        for part in ex.map(_part, jobs):
            for k, v in part.items():
                data.setdefault(k, {}).update(v)
    data.update(_build_last())
    FILE.write_text(json.dumps(data, separators=(",", ":")), "utf-8")
    print({k: len(v) for k, v in data.items()}, "missing", [k for v in data.values() for k, x in v.items() if not x][:5], FILE.stat().st_size // 1024, "KB")
