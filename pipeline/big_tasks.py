"""Exercises and the case finder for the 4x4 to 7x7: finish a centre, join edge pieces, tell whether a parity is there, and
look up the last centres, the last edges and the last layer from what you see."""
from __future__ import annotations

import heapq
import json
import random
from functools import lru_cache
from itertools import product

from . import big_cases as bc
from . import nxn
from .nxn import COLOUR, SIDES, WORD, play

KINDS = {"four": ("first", "two", "edge", "parity"), "five": ("first", "two", "edge", "last"),
         "six": ("first", "edge", "last", "parity"), "seven": ("first", "edge", "last")}
TYPED = ("first", "two", "edge", "last")
OUTER = tuple(f"{s}{k}" for s in SIDES for k in ("", "2", "'"))
FACE_OF = {c: s for s, c in COLOUR.items()}
ACROSS = {"U": "D", "D": "U", "R": "L", "L": "R", "F": "B", "B": "F"}


# ---- what is done
def centres(state: str, n: int) -> list[tuple[str, str]]:
    """The finished centres: (side, colour)."""
    f = nxn.faces(state)
    return [(s, f[s][n + 1]) for s in SIDES if len({f[s][r * n + c] for r in range(1, n - 1) for c in range(1, n - 1)}) == 1]


def opposite(state: str, n: int) -> list[tuple[str, str]]:
    """Two finished centres that lie across from each other and belong there."""
    done = dict(centres(state, n))
    return [(s, done[s]) for s in "URF" if s in done and ACROSS[s] in done and FACE_OF[done[ACROSS[s]]] == ACROSS[FACE_OF[done[s]]]]


def joined(state: str, n: int) -> int:
    """How many edge pieces sit next to their own kind the right way round. 12 on a finished 4x4, 24 on a 5x5."""
    out = 0
    for g in nxn.edge_groups(n):
        look = [(state[a], state[b]) for a, b in g]
        out += max(map(look.count, look)) - 1
    return out


# ---- the first two centres of the 4x4, by search
@lru_cache(None)
def _spots() -> tuple:
    """The 24 centre places of the 4x4, and what each move does to them."""
    ids = [i for (i,) in nxn.pieces(4)["centre"]]
    at = {i: k for k, i in enumerate(ids)}
    names = [f"{s}{w}{k}" for s in SIDES for w in ("", "w") for k in ("", "2", "'")]
    goes = {}
    for t in names:
        new = [0] * 24
        table = nxn.move(4, t)
        for i in ids:
            new[at[table[i]]] = at[i]                                       # the piece from table[i] comes to i
        goes[t] = tuple(new)
    return ids, {s: frozenset(at[i] for i in ids if SIDES[i // 16] == s) for s in SIDES}, goes


def _table(goal: frozenset, steps: list[tuple]) -> dict:
    """For every way four pieces can lie: the cost to the goal, the step that brings them closer, and where that leads.
    There are only 10,626 ways, so this is quicker than a search for each question."""
    _, _, goes = _spots()
    back = []
    for step in steps:
        come = list(range(24))
        for t in step:
            come = [goes[t][x] for x in come]
        back.append((len(step), step, [1 << come.index(k) for k in range(24)]))
    key = sum(1 << x for x in goal)
    out, lines = {key: (0, None, None)}, {0: [(key, tuple(goal))]}
    cost = 0
    while cost <= max(lines):
        for s, (a, b, c, d) in lines.get(cost, ()):
            if out[s][0] < cost:
                continue
            for more, step, come in back:
                v = come[a] | come[b] | come[c] | come[d]
                if v not in out or out[v][0] > cost + more:
                    out[v] = (cost + more, step, s)
                    lines.setdefault(cost + more, []).append((v, tuple(k for k in range(24) if v >> k & 1)))
        cost += 1
    return out


def _follow(table: dict, spots) -> list[str]:
    s, way = sum(1 << x for x in spots), []
    while table[s][1]:
        way += table[s][1]
        s = table[s][2]
    return way


@lru_cache(None)
def _first(side: str) -> dict:
    return _table(_spots()[1][side], [(t,) for t in _spots()[2]])


@lru_cache(None)
def _second(side: str) -> dict:
    """The way to the centre across from this side, with moves that leave the finished centre on this side whole."""
    other = ACROSS[side]
    axis = {side, other}
    steps = [(t,) for t in _spots()[2] if t[1:2] != "w" or t[0] in axis]
    steps += [(f"{s}w{k}", f"{other}{q}", f"{s}w{b}") for s in SIDES if s not in axis for k, b in (("", "'"), ("'", "")) for q in ("", "2", "'")]
    return _table(_spots()[1][other], steps)


def first_centres(state: str) -> list[dict]:
    """The shortest first centre in each colour, best one first."""
    ids, home, _ = _spots()
    out = []
    for colour in "WYGBRO":
        s = [k for k, i in enumerate(ids) if state[i] == colour]
        side = min(home, key=lambda f: _first(f)[sum(1 << x for x in s)][0])
        way = _follow(_first(side), s)
        out.append({"alg": " ".join(way), "moves": len(way), "colour": colour, "side": side})
    return sorted(out, key=lambda w: w["moves"])


def second_centre(state: str, side: str) -> str:
    """Moves that finish the centre across from this finished one and leave the first one whole."""
    ids, home, _ = _spots()
    colour = COLOUR[ACROSS[FACE_OF[state[ids[min(home[side])]]]]]
    return " ".join(_follow(_second(side), [k for k, i in enumerate(ids) if state[i] == colour]))


def _wides(n: int) -> list[tuple[str, str]]:
    names = [f"{'' if w == 2 else w}{s}w" for s in "UD" for w in range(2, n // 2 + 1)]
    return [(a, b) for w in names for a, b in ((w, f"{w}'"), (f"{w}'", w))]


@lru_cache(None)
def _trips() -> dict[int, list[tuple]]:
    """Outer moves for between two wide turns, by their number. Every side but the top is turned back in the end: while the wide
    turn is open, its centre has two colours."""
    out, walks = {}, [()]
    for depth in range(1, 6):
        walks = [w + (t,) for w in walks for t in OUTER if t[0] in "RULF" and (not w or w[-1][0] != t[0])]
        size = {"": 1, "2": 2, "'": 3}
        out[depth] = [w for w in walks if len({t[0] for t in w}) > 1 and w[0][0] != "U" != w[-1][0] and all(sum(size[t[1:]] for t in w if t[0] == s) % 4 == 0 for s in "RLF")]
    return out


def joins(state: str, n: int, most: int = 6) -> list[dict]:
    """Short ways that join more edge pieces and leave the centres finished: a wide turn, a few outer turns, and back."""
    have, out = joined(state, n), []
    for depth, walks in _trips().items():
        for a, b in _wides(n):
            s = play([a], n, state)
            for w in walks:
                got = joined(play([*w, b], n, s), n) - have
                if got > 0:
                    out.append({"alg": " ".join((a, *w, b)), "moves": depth + 2, "more": got})
        if out:
            break
    return sorted(out, key=lambda x: (-x["more"], x["moves"]))[:most]


def _mixed_edges(n: int, rng) -> str:
    """Moves that leave the centres finished and the edges in pieces."""
    out = []
    for _ in range(4 + 2 * (n // 2 - 1)):
        a, b = rng.choice(_wides(n))
        out += [a, *rng.choice(_trips()[rng.choice([3, 5])]), b, *_walk(rng, 2)]
    return " ".join(out)


def _walk(rng, length: int, sides: str = SIDES) -> list[str]:
    out: list[str] = []
    while len(out) < length:
        t = rng.choice(sides) + rng.choice(["", "2", "'"])
        if not out or out[-1][0] != t[0]:
            out.append(t)
    return out


# ---- is there a parity?
def from3(alg: str, n: int) -> str:
    """An alg of the 3x3 on a bigger cube: r turns everything but the left side, M everything in the middle."""
    out = []
    for t in nxn.parse(alg, 3):
        out.append(f"{n - 1}{t}" if t[1:2] == "w" else t)
    return " ".join(out)


@lru_cache(None)
def _last_layer() -> dict:
    from .paths import bundle_root
    data = json.loads((bundle_root() / "data" / "cfop_dataset.json").read_text("utf-8"))["stages"]
    return {stage: [(str(c["name"]), c["fixed_setup"]) for c in data[stage]] for stage in ("oll", "pll")}


def _parity(n: int, rng) -> dict:
    stage = rng.choice(["oll", "pll"])
    name, setup = rng.choice(_last_layer()[stage])
    there = rng.random() < .5
    moves = from3(setup, n)
    if there:
        event = next(e for e, k in bc.EVENTS.items() if k == n)
        fix = next(c for c in bc.load()[event] if c["id"] == ("oll-front" if stage == "oll" else "pll-opposite-edges"))
        moves = f"{fix['setup']} {rng.choice(bc.TOP)} {moves}"
    state = play(moves, n)
    out = {"stage": stage, "setup": " ".join(nxn.parse(moves, n)), "answer": "yes" if there else "no", "case": None, "name": "" if there else name}
    f = nxn.faces(nxn.as_three(state, n))
    out["up"] = sum(f["U"][i] == "Y" for i in (1, 3, 5, 7))
    if there and stage == "pll":
        found = find_top(n, "".join(f[s][:3] for s in "FRBL"))
        out["case"] = found and found["case"]
    return out


# ---- the case finder
def _with_centres(n: int, front: set, top: set) -> str:
    s, m = list(nxn.solved(n)), n - 2
    for side, wrong, colour in (("F", front, "Y"), ("U", top, "G")):
        for k in wrong:
            s[SIDES.index(side) * n * n + (k // m + 1) * n + k % m + 1] = colour
    return "".join(s)


@lru_cache(None)
def _inserts(n: int) -> tuple:
    """Turns of the two sides, and the short trips that swap pieces between front and top and leave the other centres alone."""
    ups = [f"{'' if w == 2 else w}{s}w{k}" for s in "RL" for w in range(2, n // 2 + 2 if n % 2 else n // 2 + 1) for k in ("", "'")]
    out = [(t, (t,)) for t in ("U", "U2", "U'", "F", "F2", "F'")]
    out += [("trip", (a, u, nxn.invert(a, n))) for a in ups for u in ("U", "U2", "U'")]
    out += [("trip", (a, u, b)) for a in ups for u in ("F", "F2", "F'") for b in (nxn.invert(a, n),)]
    return tuple(out)


@lru_cache(None)
def _centre_ways(n: int) -> dict:
    """For every way the last two centres of a 4x4 or 5x5 can lie: the steps that finish them in the fewest moves."""
    ids = [s * n * n + r * n + c for s in (SIDES.index("F"), SIDES.index("U")) for r in range(1, n - 1) for c in range(1, n - 1)]
    at, rest = {i: k for k, i in enumerate(ids)}, [i for (i,) in nxn.pieces(n)["centre"] if SIDES[i // (n * n)] in "RDLB"]
    steps = []
    for name, moves in _inserts(n):
        now = list(range(6 * n * n))
        for t in moves:
            now = [now[i] for i in nxn.move(n, t)]
        if all(now[i] in rest and now[i] // (n * n) == i // (n * n) for i in rest) and all(now[i] in at for i in ids):
            steps.append((moves, tuple(at[now[i]] for i in ids)))
    back = [(m, tuple(sorted(range(len(p)), key=p.__getitem__))) for m, p in steps]
    m2 = (n - 2) ** 2
    goal = "G" * m2 + "Y" * m2
    best, line, count = {goal: (0, ())}, [(0, 0, goal, ())], 0
    while line:
        cost, _, s, way = heapq.heappop(line)
        if cost > best[s][0]:
            continue
        for moves, p in back:
            if way and len(moves) == 1 == len(way[0]) and moves[0][0] == way[0][0][0]:
                continue
            v, c = "".join(map(s.__getitem__, p)), cost + len(moves)
            if v not in best or c < best[v][0]:
                best[v] = (c, (moves, *way))
                count += 1
                heapq.heappush(line, (c, count, v, best[v][1]))
    return best


def find_centres(n: int, front: list[int], top: list[int]) -> dict:
    """The case for these pieces of the other colour, and for the 4x4 and 5x5 always a shortest way of short trips."""
    m = n - 2
    a, b = set(front), set(top)
    if not all(0 <= x < m * m for x in a | b):
        raise nxn.Problem("That is not a place on the centre.")
    if len(a) != len(b):
        raise nxn.Problem(f"In front {len(a)} pieces have the other colour, on top {len(b)}. The two numbers have to be the same.")
    ring = lambda k: tuple(sorted((min(k // m, m - 1 - k // m), min(k % m, m - 1 - k % m)))) if m < 4 else _orbit(k, m)
    if sorted(map(ring, a)) != sorted(map(ring, b)):
        raise nxn.Problem("Corner pieces of a centre stay corner pieces, and the ones between them stay between them. Count each kind again: front and top need the same number of both.")
    event = next(e for e, k in bc.EVENTS.items() if k == n)
    state = _with_centres(n, a, b)
    out = {"cases": [], "way": None, "done": not a, "state": state}
    if not a:
        return out
    for c in bc.load()[event]:
        if c["set"] == "centres":
            for x in c["algs"][:1]:
                t = bc.fits(state, x["alg"], n, "centres")
                if t:
                    out["cases"].append({"case": c["id"], "turn": t[0], "alg": x["alg"], "moves": x["moves"]})
    if n in (4, 5):
        look = nxn.faces(state)
        key = "".join(look[s][r * n + c] for s in "FU" for r in range(1, n - 1) for c in range(1, n - 1))
        cost, way = _centre_ways(n)[key]
        out["way"] = {"alg": " ".join(t for step in way for t in step), "moves": cost}
    return out


def _orbit(k: int, m: int) -> int:
    """Which kind of centre piece this is: the ones that can take its place."""
    r, c = k // m, k % m
    spots = set()
    for _ in range(4):
        spots.add(r * m + c)
        r, c = c, m - 1 - r
    return min(spots)


@lru_cache(None)
def _turnovers(n: int) -> tuple:
    """Outer moves that bring the front and the back edge home again, turned over or swapped, in every combination."""
    groups = nxn.edge_groups(n)
    pick = lambda pair: next(k for k, g in enumerate(groups) if {SIDES[i // (n * n)] for i in g[0]} == set(pair))
    spot = {frozenset(SIDES[i // (n * n)] for i in g[0]): k for k, g in enumerate(groups)}
    mids = {k: g[len(g) // 2] for k, g in enumerate(groups)}
    where = {i: (k, side) for k, g in enumerate(groups) for pair in g for side, i in enumerate(pair)}
    go = {}
    for t in OUTER:
        table = nxn.move(n, t)
        new = {}
        for i in where:
            new[where[table[i]]] = where[i]
        go[t] = new
    uf, ub = pick("UF"), pick("UB")
    first = lambda k: (k, 0)
    start = (first(uf), first(ub))
    found, now, seen = {}, [(start, ())], {start}
    while now and len(found) < 8:
        new = []
        for s, way in now:
            if {s[0][0], s[1][0]} == {uf, ub} and s not in found:
                found[s] = " ".join(way)
            for t in OUTER:
                v = tuple(go[t][x] for x in s)
                if v not in seen:
                    seen.add(v)
                    new.append((v, way + (t,)))
        now = new
    return tuple(sorted(found.values(), key=len))


def _named_by_middle(front: list[str], back: list[str]) -> str | None:
    """Both edges with the middle piece as the measure: in front it counts as yellow and green, at the back as yellow and blue.
    None when another edge is mixed up in them."""
    a, b = front[len(front) // 2], back[len(back) // 2]
    name = {a: "YG", a[::-1]: "GY", b: "YB", b[::-1]: "BY"}
    return "".join(name[x] for x in front + back) if len(name) == 4 and all(x in name for x in front + back) else None


@lru_cache(None)
def _edge_ways(n: int) -> dict:
    """The look of the front and the back edge, for every position the listed cases can solve from any side."""
    event, out = next(e for e, k in bc.EVENTS.items() if k == n), {}
    for c in bc.load()[event]:
        if c["set"] != "edges" or n == 7 and c["also"]:
            continue
        a = c["algs"][0]
        for before in _turnovers(n):
            state = play(nxn.invert(f"{before} {a['turn']} {a['alg']}", n), n)
            for r in nxn.rotations():                                       # the alg may end with the cube held another way
                s = play(r, n, state)
                front, back = bc._edge(s, n, "F"), bc._edge(s, n, "B")
                here = (len(set(front)) > 1) + (len(set(back)) > 1)
                key = _named_by_middle(front, back) if here == 12 - nxn.edges_done(s, n) else None        # nothing is left elsewhere
                if key and (key not in out or len(f"{before} {a['turn']}") < len(out[key]["turn"])):
                    out[key] = {"case": c["id"], "turn": " ".join(f"{before} {a['turn']}".split()), "alg": a["alg"], "moves": a["moves"], "setup": s, "hold": nxn.invert(r, n)}
    return out


def find_edges(n: int, front: list[str], back: list[str]) -> dict:
    """The case for two edges given as pairs of colours from left to right: on top first, then outside. The middle piece of
    each is the measure: yellow and green in front, yellow and blue at the back."""
    m = n - 2
    look = [str(x) for x in (*front, *back)]
    if len(front) != m or len(back) != m or any(x not in ("YG", "GY", "YB", "BY") for x in look):
        raise nxn.Problem("Fill in every piece of both edges.")
    done = ["YG"] * m + ["YB"] * m
    if look == done:
        return {"cases": [], "done": True}
    got = _edge_ways(n).get("".join(look))
    if not got:
        raise nxn.Problem("No cube can look like this. Every colour pair is there twice, and on a cube the two are mirror images. Look at each piece again.")
    return {"cases": [{k: v for k, v in got.items() if k != "setup"}], "done": False, "state": got["setup"]}


@lru_cache(None)
def _tops() -> dict:
    """The upper row of the four sides for every last layer with yellow on top: with a parity, and without one."""
    out = {}
    look = lambda s, n: "".join(nxn.faces(nxn.as_three(s, n))[k][:3] for k in "FRBL")
    for name, setup in _last_layer()["pll"]:
        for u in bc.TOP:
            out.setdefault(_plain(look(play(f"{setup} {u}", 3), 3)), {"case": None, "name": name, "turn": nxn.invert(u, 3)})
    for c in bc.load()["four"]:
        if c["set"] == "pll":
            for u in bc.TOP:
                out.setdefault(_plain(look(play(f"{c['setup']} {u}", 4), 4)), {"case": c["id"], "name": c["name"], "turn": nxn.invert(u, 4)})
    return out


def _plain(row: str) -> str:
    """The same row whichever side colour is in front: the first corner counts as green."""
    ring = "GOBR"
    if row[0] not in ring:
        return row
    k = ring.index(row[0])
    return "".join(ring[(ring.index(c) - k) % 4] if c in ring else c for c in row)


def find_top(n: int, row: str) -> dict | None:
    row = row.upper()
    if len(row) != 12 or set(row) - set("GOBR"):
        raise nxn.Problem("Fill in the upper row of all four sides with the four side colours.")
    got = _tops().get(_plain(row))
    solved = _plain(row) == _plain("GGGOOOBBBRRR")
    if not got and not solved and not any(_plain(row) == _plain("GGGOOOBBBRRR"[3 * k:] + "GGGOOOBBBRRR"[:3 * k]) for k in range(4)):
        raise nxn.Problem("No cube can look like this. Every side colour is there three times: look at the corners again, and check that the top is all yellow.")
    return got


# ---- the exercises
def make(event: str, kind: str, rng: random.Random) -> dict:
    n = bc.EVENTS[event]
    if kind == "parity":
        return {"kind": kind, **_parity(n, rng)}
    if kind == "last":
        from . import big_last
        moves = big_last.make(n, rng)
        return {"kind": kind, "setup": moves, "scramble": moves}
    scramble = nxn.scramble(n, rng) if kind != "edge" else _mixed_edges(n, rng)
    start = "z2 " if kind != "edge" else ""
    return {"kind": kind, "setup": start + scramble, "scramble": scramble}


def ways(event: str, kind: str, setup: str) -> list[dict]:
    """Ways that the app can show. Only where a search finds short ones."""
    n = bc.EVENTS[event]
    state = play(setup, n)
    if kind == "edge":
        return joins(state, n)
    if kind == "last":
        from . import big_last
        return big_last.ways(state, n)
    if n != 4:
        return []
    one = first_centres(state)
    if kind == "first":
        return one
    out = []
    for w in one[:4]:
        s = play(w["alg"], n, state)
        more = second_centre(s, w["side"])
        alg = f"{w['alg']} {more}".strip()
        out.append({"alg": alg, "moves": len(alg.split()), "colour": w["colour"]})
    return sorted(out, key=lambda w: w["moves"])


def finish(event: str, setup: str, text: str) -> dict:
    """The algs that finish the last two edges after these moves, each with the moves that lead to it."""
    from . import big_last
    n = bc.EVENTS[event]
    state = play(f"{setup} {text}", n)
    if not nxn.centres_done(state, n) or nxn.edges_done(state, n) < 10:
        raise nxn.Problem("At least ten edges have to be whole first")
    done, steps = f"{setup} {text}", []
    for s in big_last.finish(state, n):
        steps.append({**s, "setup": done})
        done = f"{done} {s['turn']} {s['alg']}"
    return {"steps": steps}


WHY = {"first": "No centre is finished yet. All of its pieces have to show one colour.",
       "two": "There are no two finished centres across from each other yet. They also have to belong together: white and yellow, green and blue, or red and orange."}


def check(event: str, kind: str, setup: str, text: str) -> dict:
    """{ok, moves, why, best}. Without moves it only shows ways."""
    n = bc.EVENTS[event]
    if not text:
        return {"ok": False, "moves": None, "why": "", "best": ways(event, kind, setup)}
    before, moves = play(setup, n), nxn.length(text, n)
    after = play(text, n, before)
    if kind == "edge":
        more = joined(after, n) - joined(before, n)
        why = "" if more > 0 and nxn.centres_done(after, n) else "The centres are not finished any more. The wide turn has to go back at the end." if not nxn.centres_done(after, n) else \
            "No more pieces are joined than before." if more == 0 else "Fewer pieces are joined than before."
        return {"ok": not why, "moves": moves, "why": why, "more": more, "best": ways(event, kind, setup) if not why else None}
    if kind == "last":
        whole, centred = nxn.edges_done(after, n), nxn.centres_done(after, n)
        why = "The centres are not finished any more. The slide has to go back at the end." if not centred else \
            f"{whole} of the 12 edges are whole now. At least ten have to be." if whole < 10 else ""
        return {"ok": not why, "moves": moves, "why": why, "whole": whole, "go": centred and whole < 10, "text": text, "best": None}
    good = centres(after, n) if kind == "first" else opposite(after, n)
    if not good:
        return {"ok": False, "moves": moves, "why": WHY[kind], "best": None}
    return {"ok": True, "moves": moves, "why": "", "colour": good[0][1], "best": ways(event, kind, setup)}
