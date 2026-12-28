"""The fewest moves library: every way three corners or three edges can be left, every set of bad edges, the short cases of
domino reduction and of the step to half turns, and the endings with half turns. Counted out on the simulator, one case for
everything that is the same when you turn the cube or look at it in a mirror.

``python -m pipeline.fmc_library`` writes data/fmc_library.json. Ids are made from the shortest alg, so they stay the same."""
from __future__ import annotations

import json
from functools import lru_cache
from itertools import permutations, product

from . import fmc as f
from .commutator import _ALL
from .cube import Cube
from .paths import bundle_root

_FILE = bundle_root() / "data" / "fmc_library.json"
SETS = ("corner", "edge", "eo", "dr", "htr", "end")
KEEP = {"corner": 24, "edge": 24, "eo": 12, "dr": 10, "htr": 10, "end": 6}
_COST = {"R": 1, "U": 1, "F": 1.15, "L": 1.2, "D": 1.2, "B": 1.6}


def effort(moves) -> float:
    """How easy the turns are, for choosing which of the same cases to show."""
    return round(sum(_COST[m[0]] + (.1 if m[1:] == "2" else 0) for m in moves), 3)


# ---------------- the 48 ways to turn or mirror a cube ----------------
def _symmetries() -> list[tuple[dict, bool]]:
    out = []
    for p in permutations(range(3)):
        for s in product((1, -1), repeat=3):
            faces = {}
            for x, n in f._NORMAL.items():
                v = [0] * 3
                for a in range(3):
                    v[p[a]] = n[a] * s[a]
                faces[x] = f._FACE[tuple(v)]
            even = p in ((0, 1, 2), (1, 2, 0), (2, 0, 1))
            out.append((faces, s[0] * s[1] * s[2] * (1 if even else -1) > 0))
    return out


ALL48 = _symmetries()
KEEP_FB = [s for s in ALL48 if s[0]["F"] in "FB"]                    # edges stay good or bad
KEEP_UD = [s for s in ALL48 if s[0]["U"] in "UD"]
KEEP_BOTH = [s for s in KEEP_FB if s[0]["U"] in "UD"]


def look(moves, sym) -> list[str]:
    """The same moves on the turned or mirrored cube."""
    faces, turned = sym
    return [faces[m[0]] + (m[1:] if turned or m[1:] == "2" else "" if m[1:] == "'" else "'") for m in moves]


# ---------------- what counts as the same, and what counts as done ----------------
def _dr_key(s):
    return f._eo(s[3]), f._co(s[1]), f._sl(s[2])


def _htr_key(s):
    return f._coset(tuple(s[0])), f._belt(s[2])


def is_done(kind: str, s) -> bool:
    """Has this state reached the goal of its set?"""
    if kind == "eo":
        return not any(s[3])
    good = _dr_key(s) == (0, 0, f._sl(range(12)))
    if kind == "dr":
        return good
    if kind == "htr":
        return good and f._htr_far()[_htr_key(s)] == 0
    return s == f._cubies([])


def _once(algs: list[list[str]]) -> list[list[str]]:
    """A last quarter turn that works one way works the other way too. One of the two is enough."""
    have, out = set(), []
    for a in sorted(algs, key=lambda a: (len(a), effort(a), a)):
        key = (*a[:-1], a[-1][0]) if a and a[-1][1:] != "2" else tuple(a)
        if key not in have:
            have.add(key)
            out.append(a)
    return out


def ways(kind: str, s) -> list[list[str]]:
    """The shortest moves from this state to the goal, then some that need one more."""
    find = {"eo": f.eos, "dr": f.drs, "htr": f.htrs}.get(kind)
    if not find:
        return sorted(f.ends(s, 60), key=lambda a: (effort(a), a))[:KEEP[kind]]
    short = _once(find(s, 0, 400))
    more = [a for a in find(s, 1, 400) if len(a) > len(short[0]) and not any(is_done(kind, f._run(s, a[:i])) for i in range(len(a)))]
    return [*short[:KEEP[kind] - 3], *_once(more)[:KEEP[kind] - min(len(short), KEEP[kind] - 3)]]


# ---------------- finding all cases ----------------
def _reach(key, moves, depth: int, syms) -> list[list[str]]:
    """One way to make each case that is at most ``depth`` turns from the goal."""
    seen, line, out = {key(f._cubies([]))}, [[]], []
    for _ in range(depth):
        new = []
        for w in line:
            for m in moves:
                s = [*w, m]
                if key(f._cubies(s)) in seen:
                    continue
                out.append(s)
                for sym in syms:
                    k = key(f._cubies(look(s, sym)))
                    if k not in seen or sym is syms[0]:
                        new.append(look(s, sym))
                    seen.add(k)
        line = list({key(f._cubies(w)): w for w in new}.values())
    return out


def _best(kind: str, setup: list[str], syms) -> list[list[str]]:
    """The algs of the friendliest looking member of a case."""
    first = ways(kind, f._cubies(setup))
    aim = len(first[0])
    alg = min((look(a, s) for a in first if len(a) == aim for s in syms), key=lambda a: (effort(a), a))
    return ways(kind, f._cubies(f.undo(alg)))


def _threes() -> dict[str, list]:
    algs, seen, out = f.three_cycles(), set(), {"corner": [], "edge": []}
    for state, found in algs.items():
        if state in seen:
            continue
        family = {f._effect(x) for s in ALL48 for x in (look(found[0], s), f.undo(look(found[0], s)))}
        seen |= family
        short = min(len(algs[k][0]) for k in family)
        pick = min((a for k in family for a in algs[k] if len(a) == short), key=lambda a: (effort(a), a))
        kind = "corner" if len(f._moved(state)) == 9 else "edge"
        out[kind].append(sorted((list(a) for a in algs[f._effect(pick)]), key=lambda a: (len(a), effort(a), a))[:KEEP[kind]])
    return out


def _bad_edges() -> list:
    def key(s):
        return f._eo(s[3])
    return [_best("eo", w, KEEP_FB) for w in _reach(key, f.TURNS, 7, KEEP_FB)]


def _endings() -> list:
    """What half turns alone can solve, with at most four pieces out of place."""
    corners, edges, _, _ = f._end_index()
    out, seen = [], set()
    few = lambda t: sum(i != v for i, v in enumerate(t))
    for c in corners:
        for e in edges:
            if not 0 < few(c) + few(e) <= 4 or (c, e) in seen:
                continue
            algs = f.ends((list(c), [0] * 8, list(e), [0] * 12), 1)
            for s in ALL48:
                for x in (look(algs[0], s), f.undo(look(algs[0], s))):
                    t = f._cubies(f.undo(x))
                    seen.add((tuple(t[0]), tuple(t[2])))
            out.append(_best("end", f.undo(algs[0]), ALL48))
    return out


def build() -> dict:
    data = {**_threes(), "eo": _bad_edges(),
            "dr": [_best("dr", w, KEEP_BOTH) for w in _reach(_dr_key, f._EO_KEEP, 4, KEEP_BOTH)],
            "htr": [_best("htr", w, KEEP_UD) for w in _reach(_htr_key, f._DR_KEEP, 5, KEEP_UD)], "end": _endings()}
    return {k: [[" ".join(a) for a in algs] for algs in data[k]] for k in SETS}


# ---------------- describing a case ----------------
_RANGE = (-1, 0, 1)
_CELLS = {**{((x, 1, z), (0, 1, 0)): f"U{(z + 1) * 3 + x + 1}" for z in _RANGE for x in _RANGE},
          **{((1, y, z), (1, 0, 0)): f"R{(1 - y) * 3 + 1 - z}" for y in _RANGE for z in _RANGE},
          **{((x, y, 1), (0, 0, 1)): f"F{(1 - y) * 3 + x + 1}" for y in _RANGE for x in _RANGE},
          **{((x, -1, z), (0, -1, 0)): f"D{(1 - z) * 3 + x + 1}" for z in _RANGE for x in _RANGE},
          **{((-1, y, z), (-1, 0, 0)): f"L{(1 - y) * 3 + z + 1}" for y in _RANGE for z in _RANGE},
          **{((x, y, -1), (0, 0, -1)): f"B{(1 - y) * 3 + 1 - x}" for y in _RANGE for x in _RANGE}}
_HOME = {"W": "U", "Y": "D", "G": "F", "B": "B", "R": "R", "O": "L"}


def cell(sticker) -> str:
    """Where a sticker is on the unfolded cube: U0 to B8."""
    return _CELLS[sticker]


def place(p) -> str:
    """UFR, UR: the sides a piece touches."""
    return "".join(f._FACE[tuple(v if i == a else 0 for i, v in enumerate(p))] for a in (1, 2, 0) if p[a])


def name_of(sticker) -> str:
    """A sticker with its own side first, so FU is the front of the edge UF."""
    p, n = sticker
    side = f._FACE[n]
    return side + place(p).replace(side, "")


def edge_sticker(p) -> tuple:
    """The sticker to look at when you ask whether an edge is good: top or bottom, or front or back between them."""
    a = f._main(p)
    return p, tuple(v if i == a else 0 for i, v in enumerate(p))


def bad_places(moves) -> list[str]:
    s = f._cubies(moves)
    return [place(p) for p, x in zip(f._EDGE, s[3]) if x]


EDGE_AT = {frozenset(place(p)): p for p in f._EDGE}


def edges_state(bad: list[str]):
    """A cube with these edges bad for front and back. ValueError when it can't be."""
    at = [EDGE_AT.get(frozenset(x)) for x in bad]
    if None in at or len(set(at)) != len(at):
        raise ValueError("Name places such as UF or DR, each one once.")
    if len(at) % 2:
        raise ValueError("The number of bad edges is always even. Look once more.")
    s = f._cubies([])
    return s[0], s[1], s[2], [int(p in at) for p in f._EDGE]


def _shape(kind: str, places: list[tuple]) -> str:
    flat = [a for a in range(3) if len({p[a] for p in places}) == 1]
    if kind == "corner":
        if flat:
            return "In one layer"
        near = sum(sum(x != y for x, y in zip(places[i], places[j])) == 1 for i, j in ((0, 1), (1, 2), (0, 2)))
        return "Two next to each other, one far away" if near else "None next to each other"
    if flat:
        return "In one layer" if places[0][flat[0]] else "In a middle layer"
    return "Spread out"


def _net(kind: str, setup: str, pieces: set) -> dict[str, str]:
    """The unfolded cube, with grey for what does not matter in this step."""
    cube = Cube.solved().apply("z2")
    cube = cube.apply(setup) if setup else cube
    side, home = {}, {}
    for p, n, c in cube.stickers:
        home[p] = home.get(p, "") + _HOME[c]
    out = {x: ["X"] * 9 for x in "URFDLB"}
    for p, n, c in cube.stickers:
        h = frozenset(home[p])
        show = (len(h) == 1 or (kind in ("corner", "edge", "end") and h in pieces) or (kind == "eo" and len(h) == 2) or kind == "htr"
                or (kind == "dr" and (c in "WY" if len(h) == 3 else not h & {"U", "D"})))
        if show:
            at = cell((p, n))
            out[at[0]][int(at[1])] = c
    return {k: "".join(v) for k, v in out.items()}


def _describe(kind: str, no: int, algs: list[str]) -> dict:
    first = algs[0].split()
    setup = f.undo(first)
    s, effect = f._cubies(setup), f._effect(first)
    places = [f._CORNER[i] for i in range(8) if s[0][i] != i or s[1][i]] + [f._EDGE[i] for i in range(12) if s[2][i] != i or s[3][i]]
    out = {"id": f"{kind}-{algs[0].replace(' ', '').replace(chr(39), 'i')}", "set": kind, "setup": " ".join(setup), "moves": len(first),
           "algs": [{"alg": a, "length": len(a.split())} for a in algs], "marks": {}, "pieces": []}
    if kind in ("corner", "edge"):
        start = min((x for x in f._moved(effect)), key=lambda i: (-_ALL[i][1][1], -_ALL[i][0][1], -_ALL[i][0][2], -_ALL[i][0][0]))
        ring = [start, effect[start], effect[effect[start]]]
        names = [name_of(_ALL[i]) for i in ring]
        out.update(name=" ".join(names), cycle=names, marks={cell(_ALL[i]): str(k + 1) for k, i in enumerate(ring)}, group=_shape(kind, places),
                   clue=f"{names[0]} goes to {names[1]}, {names[1]} to {names[2]}, and {names[2]} to {names[0]}.")
    elif kind == "eo":
        bad = [p for p, x in zip(f._EDGE, s[3]) if x]
        front, back = sum(p[2] == 1 for p in bad), sum(p[2] == -1 for p in bad)
        rest = len(bad) - front - back
        out.update(name=" ".join(sorted((place(p) for p in bad), key=lambda x: ("F" not in x, "B" in x, x))), group=f"{len(bad)} bad edges",
                   marks={cell(edge_sticker(p)): "" for p in bad}, clue=f"{front} in front, {back} at the back, {rest} between them.", bad=[place(p) for p in bad])
    elif kind == "dr":
        c, e = sum(v > 0 for v in s[1]), sum(x < 8 for x in s[2][8:])
        out.update(name=f"{c}c{e}e", group=f"{c} corners and {e} edge{'s' * (e > 1)}" if c else f"{e} edges only",
                   clue=f"{c or 'No'} corners show white or yellow at the side, and {e} of the four middle edges {'is' if e == 1 else 'are'} outside the middle layer.")
    elif kind == "htr":
        hand = [p[0] * p[1] * p[2] for p in f._CORNER]
        c, e = sum(hand[i] != hand[x] for i, x in enumerate(s[0])), sum(x % 2 != i % 2 for i, x in enumerate(s[2][:8]))
        out.update(name=f"{c}c{e}e", group=f"{c} corners and {e} edges" if c else f"{e} edges only",
                   clue=f"{c or 'No'} corners and {e} edges need a quarter turn before half turns can bring them home.")
    else:
        left = f._left("corner", *f._cycles(s[0], s[1])) or f._left("edge", *f._cycles(s[2], s[3]))
        out.update(name=" ".join(place(p) for p in places), group=left[0].upper() + left[1:], clue=f"{len(places)} pieces are left, and half turns are enough.")
    if kind in ("corner", "edge", "end"):
        out["pieces"] = [place(p) for p in places]
    out["net"] = _net(kind, out["setup"], {frozenset(x) for x in out["pieces"]})
    return out


@lru_cache(maxsize=1)
def cases() -> list[dict]:
    data, out = json.loads(_FILE.read_text("utf-8")), []
    for kind in SETS:
        rows = [_describe(kind, i, algs) for i, algs in enumerate(data[kind])]
        order = {"corner": lambda r: (r["moves"],), "edge": lambda r: (r["moves"],), "eo": lambda r: (len(r["marks"]), r["moves"]),
                 "end": lambda r: (r["moves"],)}.get(kind, lambda r: (r["moves"], r["name"]))
        rows.sort(key=lambda r: (*order(r), effort(r["algs"][0]["alg"].split()), r["id"]))
        if kind in ("dr", "htr"):                                    # the same numbers mean several cases, so count them
            count: dict[str, int] = {}
            for r in rows:
                count[r["name"]] = n = count.get(r["name"], 0) + 1
                r["name"] += f" {n}"
        out += rows
    return out


@lru_cache(maxsize=1)
def by_id() -> dict[str, dict]:
    return {c["id"]: c for c in cases()}


def case(case_id: str) -> dict:
    return by_id()[case_id]


def own(case_id: str, text: str) -> str:
    """The moves of an alg somebody typed, if it reaches the goal of the case. ValueError otherwise."""
    c = by_id()[case_id]
    moves = f.cancel(f.plain(f.read(text)))
    if not moves:
        raise ValueError("Type an alg first.")
    if len(moves) > 30:
        raise ValueError("That is longer than 30 moves.")
    after = f._cubies([*c["setup"].split(), *moves])
    if not is_done(c["set"], after):
        raise ValueError({"eo": "Some edges are still bad after that.", "dr": "That does not end in a domino.", "htr": "Half turns are not enough after that."}
                         .get(c["set"], "That does not solve this case."))
    return " ".join(moves)


# ---------------- looking up what is on your own cube ----------------
def for_edges(bad: list[str]) -> list[dict]:
    """The shortest ways to make all edges good for front and back, when these are bad."""
    return [{"alg": " ".join(a), "length": len(a)} for a in ways("eo", edges_state(bad)) if a] if bad else []


_STICKER = {name_of(x): i for i, x in enumerate(_ALL[:48])}


def sticker(name: str) -> int:
    n = name.upper()
    i = next((v for k, v in _STICKER.items() if k[0] == n[:1] and sorted(k) == sorted(n)), None)
    if i is None:
        raise ValueError(f"{name} is not a place. Write one like UFR or FU, with the side of the sticker first.")
    return i


def for_cycle(names: list[str]) -> list[dict]:
    """Algs that bring the sticker at the first place to the second, that to the third, and that to the first."""
    if len(names) != 3:
        raise ValueError("Three places are needed.")
    ids = [sticker(x) for x in names]
    if len({_ALL[i][0] for i in ids}) != 3 or len({i < 24 for i in ids}) != 1:
        raise ValueError("Choose three different corners, or three different edges.")
    for state, algs in f.three_cycles().items():
        if state[ids[0]] == ids[1] and state[ids[1]] == ids[2] and state[ids[2]] == ids[0]:
            return [{"alg": " ".join(a), "length": len(a)} for a in sorted(algs, key=lambda a: (len(a), effort(a), a))[:24]]
    return []


def main() -> None:
    data = build()
    _FILE.write_text(json.dumps(data, separators=(",", ":")), "utf-8")
    print({k: len(v) for k, v in data.items()})


if __name__ == "__main__":
    main()
