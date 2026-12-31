"""Builds data/sq_packs.json: two more sets for the Square-1, both found by our own search and played on the simulator.
"ori"    from the square shape, all corners and all edges of the top colour go to the top in one alg. Which cases there
         are is counted: what lies wrong in each layer, up to turns of that layer. The ones with corners alone or edges
         alone are in the sets co and eo and are left out. Turning the whole puzzle over is not counted as the same.
"layer"  one layer is solved and the other has its corners and edges to move, without parity: one alg brings both home.
         These are the PLL cases of the 3x3 on one layer, for the top and for the bottom. The four that move edges only are
         in the set ep. Cases where both layers are unsolved are not in it.
The file also has, under "more", a second alg for cases of sq_cases.json that had one. load() of sq1_cases puts it at the
end of the list of its case, so the place of every alg stays what it was.
Run: python -m pipeline.sq1_packs"""
from __future__ import annotations

import json
import sys
import time
from collections import Counter
from concurrent.futures import ProcessPoolExecutor
from functools import lru_cache
from itertools import permutations
from pathlib import Path

from . import sq1, sq1_solver as solver
from . import sq1_cases as sc
from .cube import Cube
from .sq1 import BOTTOM, SOLVED, TOP, play, slices, turn, turns, undo, write

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "sq_packs.json"
KEEP, AHEAD = 4, 3
DEEPEST = 10                       # slices searched forward for one layer, before the table round the solved puzzle
FOUND = 120                        # ways collected for one layer before we stop looking for better ones
HOME = (0, 1, 2, 3)


# ---------------- orientation in one ----------------
def _spin(c: tuple, e: tuple) -> tuple:
    """What lies wrong in a layer (1) at its corner and edge places, up to turns of the layer."""
    return min((c[k:] + c[:k], e[k:] + e[:k]) for k in range(4))


def ori_key(s: tuple) -> tuple | None:
    """What lies in the wrong layer, for a position with square layers. None when a layer is not square."""
    at = sc._square(s)
    if at is None:
        return None
    s = turn(s, *at)
    (te, tc), (be, bc) = sc._places(s[0], 0), sc._places(s[1], 1)
    wrong = lambda p: tuple(int(x > 3) for x in p)
    return _spin(wrong(tc), wrong(te)), _spin(wrong(bc), wrong(be))


def ori_all() -> dict[tuple, tuple[int, tuple]]:
    """Every case: how many of the 4900 positions of this step show it, and one of them."""
    bits = [tuple(int(n >> i & 1) for i in range(4)) for n in range(16)]
    count, sample = Counter(), {}
    for tc in bits:
        for te in bits:
            for bc in bits:
                for be in bits:
                    if sum(tc) != sum(bc) or sum(te) != sum(be):
                        continue
                    k = _spin(tc, te), _spin(bc, be)
                    count[k] += 1
                    sample.setdefault(k, (tc, te, bc, be))
    return {k: (n, _ori_state(*sample[k])) for k, n in count.items() if sum(k[0][0]) and sum(k[0][1])}


def _ori_state(tc: tuple, te: tuple, bc: tuple, be: tuple) -> tuple:
    out = [list(TOP), list(BOTTOM)]
    for a, b, offs in ((tc, bc, (1, 2)), (te, be, (0,))):
        for i, j in zip([i for i in range(4) if a[i]], [j for j in range(4) if b[j]]):
            for o in offs:
                x, y = 3 * i + o, 3 * j + (3 - o if o else 0)
                out[0][x], out[1][y] = 12 + y, x
    return tuple(out[0]), tuple(out[1]), 0


def _marks() -> list[str]:
    """Only the colour counts: the two halves of a corner and an edge, of the top or of the bottom."""
    return [("Cc" if u < 12 else "Dd")[u % 3 - 1] if u % 3 else "u" if u < 12 else "v" for u in range(24)]


@lru_cache(None)
def _ends() -> list[dict]:
    return sc._reach(SOLVED, _marks(), sc.BACK)


def _search_ori(s: tuple) -> set[str]:
    return sc._meet("ori", s, _ends(), _marks(), AHEAD)


# ---------------- one layer ----------------
def _canon(c: tuple, e: tuple) -> tuple:
    """A layer's permutation up to a turn of the layer before and after. c[i]: which corner lies at place i."""
    return min((tuple((c[(i + a) % 4] + b) % 4 for i in range(4)), tuple((e[(i + a) % 4] + b) % 4 for i in range(4)))
               for a in range(4) for b in range(4))


def pll_names() -> dict[tuple, str]:
    """The 3x3 PLL names by what each does to the top layer, played on the 3x3 simulator."""
    side = {(0, 0, 1): "G", (1, 0, 0): "O", (0, 0, -1): "B", (-1, 0, 0): "R"}
    normals, colours = list(side), list(side.values())
    out = {}
    for c in json.loads((ROOT / "data" / "cfop_dataset.json").read_text("utf-8"))["stages"]["pll"]:
        cube = Cube.solved().apply(c["setup"]).held()
        at = {(p, n): col for p, n, col in cube.stickers}
        corners, edges = [], []
        for i in range(4):
            a, b = normals[i], normals[(i + 1) % 4]
            edges.append(colours.index(at[(a[0], 1, a[2]), a]))
            p = (a[0] + b[0], 1, a[2] + b[2])
            h = {colours.index(at[p, a]), colours.index(at[p, b])}
            corners.append(next(q for q in range(4) if h == {q, (q + 1) % 4}))
        out[_canon(tuple(corners), tuple(edges))] = c["name"]
    return out


def _mirror(c: tuple, e: tuple) -> tuple:
    """The bottom layer as it is seen from below, told like a top layer."""
    return tuple((-1 - c[(-1 - i) % 4]) % 4 for i in range(4)), tuple((-e[-i % 4]) % 4 for i in range(4))


def _odd(p: tuple) -> bool:
    return sc._odd(p)


def layer_all() -> dict[tuple, tuple]:
    """(layer, PLL name) -> a position: that layer permuted, the other solved."""
    names = pll_names()
    want = {}
    for c in permutations(range(4)):
        for e in permutations(range(4)):
            if _odd(c) != _odd(e) or c == HOME or _canon(c, HOME)[0] == HOME:      # parity, or edges alone
                continue
            for layer in (0, 1):
                name = names[_canon(c, e) if layer == 0 else _canon(*_mirror(c, e))]
                want.setdefault((layer, name), (c, e))
    out = {}
    for (layer, name), (c, e) in want.items():
        s = [list(TOP), list(BOTTOM)]
        for i in range(4):
            for o, p in ((0, e), (1, c), (2, c)):
                s[layer][3 * i + o] = 12 * layer + 3 * p[i] + o
        out[layer, name] = tuple(s[0]), tuple(s[1]), 0
    return out


def square_ways(s: tuple) -> set[str]:
    """Ways home that keep both layers square at every slice, the fewest slices first, with our own scramble solver."""
    T = solver.tables()
    c, e, at, ab = solver._square_of(T, s)
    found: list = []

    def go(c, e, at, ab, middle, depth, moves):
        if len(found) >= FOUND:
            return
        if at != ab and solver._key(c, e, at, middle) in T.near:
            if depth == 0:
                found.append(moves + solver._tail(T, c, e, at, middle))
            return
        if depth == 0:
            return
        most, m = depth - 1 + solver.BACK, middle ^ 1
        for r, a, corners in solver._MOVES[at, ab]:
            e2 = T.after[r][e]
            if T.one[2 * e2 + m] > most:
                continue
            c2 = T.after[corners][c]
            if T.one[2 * c2 + m] > most:
                continue
            go(c2, e2, a, 1 - a, m, depth - 1, moves + [solver._move(r, a, at, ab), "/"])

    first = None
    for depth in range(1, DEEPEST):
        for middle in (0, 1):                       # the middle may come out turned over
            go(c, e, at, ab, middle, depth, [])
        if found and first is None:
            first = depth
        if first is not None and (depth > first or len(found) >= FOUND):
            break
    return {write(sc._core(sq1.parse(write(w)))) for w in found}


# ---------------- choosing and words ----------------
def _show(alg: str, is_it) -> tuple:
    """The position this alg solves without a turn before it, its layers square to the front."""
    for m in [(0, 0), *turns(SOLVED)]:
        for middle in (0, 1):
            try:
                s = play(undo(alg), turn((TOP, BOTTOM, middle), *m))
            except ValueError:
                continue
            if (at := sc._square(s)) is not None and is_it(turn(s, *at)):
                return turn(s, *at)
    raise AssertionError(alg)


def choose(name: str, ways: set[str], is_it, sure_to: int) -> tuple[tuple, list]:
    first = sorted(ways, key=lambda a: (sc.cost(a), a))
    least = min(map(slices, first))
    s, out, kinds = None, [], set()
    for alg in first:
        pattern = tuple(m == "/" or (m[0] != 0, m[1] != 0) for m in sq1.parse(alg))
        if len(out) >= KEEP or pattern in kinds or slices(alg) > least + 1:
            continue
        if s is None:
            s = _show(alg, is_it)
        got = sc.fits(name, s, alg)
        if got is None:
            continue
        kinds.add(pattern)
        out.append({**got, "shortest": slices(alg) == least and least <= sure_to, "from": "app"})
    return s, out


_N = sc._N
_AT = ("front", "right", "back", "left")


def _ori_clue(s: tuple) -> str:
    (te, tc), (be, bc) = sc._places(s[0], 0), sc._places(s[1], 1)

    def say(c, e, colour, other):
        out = []
        for p, at, what in ((c, [x.removeprefix("at the ") for x in sc.C_AT], "corner"), (e, _AT, "edge")):
            ok = [at[i] for i in range(4) if p[i] < 4]
            if not ok:
                out.append(f"all {what}s {other}")
            elif len(ok) == 4:
                out.append(f"all {what}s {colour}")
            else:
                out.append(f"{colour} {what}{'s' if len(ok) > 1 else ''} {sc._list(ok)}")
        return "; ".join(out) + "."

    return f"Top: {say(tc, te, 'yellow', 'white')} Bottom: {say(bc, be, 'white', 'yellow')}"


def _side(c: tuple, e: tuple, side: int) -> str:
    """One side of a layer whose pieces are all of this layer: do the two corners agree, and where does the edge fit."""
    before, after = (c[(side - 1) % 4] + 1) % 4, c[side]                  # the colours the two corners show here
    pair = "matching corners" if before == after else "opposite corners" if (after - before) % 4 == 2 else "neighbouring corners"
    x = e[side]
    like = [w for w, col in (("left", before), ("right", after)) if col == x]
    if len(like) == 2:
        edge = "edge matches both"
    elif like:
        edge = f"edge matches the {like[0]} one"
        other = after if like[0] == "left" else before
        if before != after and (x - other) % 4 == 2:
            edge += " only"
    else:
        far = [w for w, col in (("left", before), ("right", after)) if (x - col) % 4 == 2]
        edge = "edge opposite both" if len(far) == 2 else f"edge opposite the {far[0]} one" if far else "edge a new colour"
    return f"{pair}, {edge}"


def _layer_clue(s: tuple) -> str:
    said = []
    for n, word in enumerate(("Top", "Bottom")):
        e, c = sc._places(s[n], n)
        if e == HOME and c == HOME:
            said.append(f"{word}: solved.")
        else:
            front = _side(c, e, 0)
            said.append(f"{word}, front: {front}. Right: {_side(c, e, 1)}.")
            if front == "opposite corners, edge a new colour":          # two cases read alike from these two sides
                said.append(f"Left: {_side(c, e, 3)}.")
    return " ".join(said)


def clue(c: dict) -> str:
    return (_ori_clue if c["set"] == "ori" else _layer_clue)(play(c["setup"]))


def wrong_counts(c: dict) -> tuple[int, int]:
    """How many corners and edges of the top lie in the wrong layer. The bottom has as many."""
    top = ori_key(play(c["setup"]))[0]
    return sum(top[0]), sum(top[1])


def arrange(cases: list[dict]) -> list[dict]:
    """Words for the cases of "ori", by what lies in the wrong layer: a group for each count of corners and edges, the
    cases that come up most and then the shortest first, numbered in that order. The ids stay as they were given."""
    ori = [c for c in cases if c["set"] == "ori"]
    ori.sort(key=lambda c: (wrong_counts(c), -c["odds"][0], c["algs"][0]["moves"], sc.cost(c["algs"][0]["alg"]), int(c["id"].split("-")[1])))
    number: Counter = Counter()
    for c in ori:
        k, e = wrong_counts(c)
        corners, edges = f"{k} corner{'s' if k > 1 else ''}", f"{e} edge{'s' if e > 1 else ''}"
        number[k, e] += 1
        c["group"] = f"{corners} and {edges} in the wrong layer"
        c["top"] = c["bottom"] = f"{corners}, {edges}"                  # what the filter for a layer offers
        c["name"] = f"{corners}, {edges}: {number[k, e]}"
    return ori + [c for c in cases if c["set"] != "ori"]


def _layer_names(keys) -> dict[tuple, str]:
    """A short name for every way a layer can have wrong pieces: how many corners and edges, and a letter."""
    out, seen = {}, Counter()
    all_of: dict = {}
    for k in sorted(keys):
        all_of.setdefault((sum(k[0]), sum(k[1])), []).append(k)
    for (nc, ne), ks in all_of.items():
        for i, k in enumerate(ks):
            out[k] = f"{nc}c {ne}e{' ' + 'abcdefghij'[i] if len(ks) > 1 else ''}"
    return out


def build() -> dict:
    began = time.time()
    ori, layer = ori_all(), layer_all()
    with ProcessPoolExecutor(3) as pool:
        found = list(pool.map(_search_ori, [s for _, s in ori.values()], chunksize=3))
    print("orientation searched", round(time.time() - began), "s", file=sys.stderr, flush=True)
    rows = []
    names = _layer_names({k for pair in ori for k in pair})
    for (k, (n, _)), ways in zip(ori.items(), found):
        assert ways, k
        s, out = choose("ori", ways, lambda t: ori_key(t) == k, AHEAD + sc.BACK + 1)
        assert out, k
        rows.append(("ori", f"{_N[sum(k[0][0])].capitalize()} corner{'s' if sum(k[0][0]) > 1 else ''} from each layer", f"{names[k[0]]} / {names[k[1]]}",
                     names[k[0]], names[k[1]], [n, 4900], s, out))
    print("chosen", round(time.time() - began), "s", file=sys.stderr, flush=True)
    for (side, pll), pos in layer.items():
        ways = square_ways(pos)
        assert ways, (side, pll)
        want = [sc._places(pos[i], i) for i in (0, 1)]
        canon = lambda t: [_canon(c, e) for e, c in (sc._places(t[i], i) for i in (0, 1))]
        ok = [_canon(c, e) for e, c in want]
        s, out = choose("layer", ways, lambda t: all(x < 4 for i in (0, 1) for p in sc._places(t[i], i) for x in p) and canon(t) == ok, -1)
        top, bottom = (pll, "Solved") if side == 0 else ("Solved", pll)
        rows.append(("layer", "Top layer" if side == 0 else "Bottom layer", f"{top} / {bottom}", top, bottom, [0, 0], s, out))
        print(" ", pll, side, [a["moves"] for a in out], round(time.time() - began), "s", file=sys.stderr, flush=True)
    order = lambda r: (r[0] != "ori", r[1] not in ("Top layer",), int(r[1].startswith(("Two", "Three", "Four")) and 1 + ("Two", "Three", "Four").index(r[1].split()[0])),
                       r[7][0]["moves"], sc.cost(r[7][0]["alg"]), r[2])
    cases, number = [], Counter()
    for set_, group, name, top, bottom, odds, s, out in sorted(rows, key=order):
        number[set_] += 1
        c = {"id": f"{set_}-{number[set_]}", "set": set_, "group": group, "name": name, "top": top, "bottom": bottom, "odds": odds,
             "setup": sc._setup(out[0]), "clue": "", "algs": out}
        c["clue"] = clue(c)
        cases.append(c)
    data = {"source": "app", "cases": arrange(cases), "more": second_algs()}
    print("done", round(time.time() - began), "s", file=sys.stderr)
    return data


# ---------------- a second alg ----------------
def _other_ways(alg: str) -> set[str]:
    """The alg backwards, with the layers changed over, and in the mirror, with a turn or two to make the cut fit."""
    out = set()
    for text in (alg, undo(alg)):
        core = sc._core(sq1.parse(text))
        for swap in (False, True):
            for sign in (1, -1):
                w = [m if m == "/" else (sign * m[1], sign * m[0]) if swap else (sign * m[0], sign * m[1]) for m in core]
                out.add(write(sc._core(w)))
    return {a for a in out if a}


def second_algs() -> dict[str, list]:
    base = json.loads((ROOT / "data" / "sq_cases.json").read_text("utf-8"))["cases"]
    out = {}
    for c in base:
        if len(c["algs"]) > 1:
            continue
        had, least = c["algs"][0]["alg"], c["algs"][0]["moves"]
        s = play(c["setup"])
        ways = set().union(*(_other_ways(a["alg"]) for x in base if x["set"] == c["set"] for a in x["algs"]))
        if c["set"] == "co":
            ways |= sc._search((c["set"], s))
        for alg in sorted(ways, key=lambda a: (sc.cost(a), a)):
            if alg == write(sc._core(sq1.parse(had))) or slices(alg) > least + 2:
                continue
            got = sc.fits(c["set"], s, alg)
            if got and got["alg"] != had:
                out[c["id"]] = [{**got, "shortest": slices(alg) == least and c["algs"][0]["shortest"], "from": "app"}]
                break
    print("second algs for", sorted(out), file=sys.stderr)
    return out


if __name__ == "__main__":
    data = build()
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    cases = data["cases"]
    for s in ("ori", "layer"):
        mine = [c for c in cases if c["set"] == s]
        print(s, len(mine), "cases,", sum(len(c["algs"]) for c in mine), "algs, slices of the first alg",
              round(sum(c["algs"][0]["moves"] for c in mine) / len(mine), 2), Counter(c["algs"][0]["moves"] for c in mine),
              "longest clue", max(len(c["clue"].split()) for c in mine), "clues unique", len({c["clue"] for c in mine}) == len(mine), file=sys.stderr)
    print(OUT.stat().st_size // 1024, "KB", file=sys.stderr)
