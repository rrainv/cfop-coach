"""Builds data/pyra_cases.json: the last three edges, the last four edges, the last edge of a layer, and the two
steps after a finished top: its three corners, then the three edges of the bottom side. Each case with algs, a clue and how often it comes up.

The algs for the last edges come from SpeedCubeDB pages saved by fetch_raw.py, each checked here. The other sets
and the shortest algs are found by our own search. Run: python -m pipeline.pyra_cases"""
from __future__ import annotations

import json
import sys
from functools import lru_cache
from itertools import combinations, product
from pathlib import Path

from . import own_puzzles, pyra
from .pyra import undo

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "pyra_cases.json"
SPIN, WHOLE = ("", "U", "U'"), ("", "y", "y'")
SETS = ("insert", "l3e", "l4e", "turn", "base", "flip", "vleft", "vfront", "vright", "vtop")
EXTRA = ("flip", "vleft", "vfront", "vright", "vtop")                                       # one bottom edge is right, see small_packs.py
WHOLE_SOLVE = ("l3e", "l4e", "base", *EXTRA)                                     # one alg finishes the puzzle
TOPS = ("UL", "UR", "UB")


def join(*parts: str) -> str:
    return " ".join(p for p in parts if p)


def bare(alg: str) -> str:
    """The alg without turns of the top or of the whole puzzle before and after it."""
    t = pyra.parse(alg)
    while t and t[0][0] in "Uy":
        t.pop(0)
    while t and t[-1][0] in "Uy":
        t.pop()
    return " ".join(t)


# ---------------- which case it is ----------------
def at(moves: str) -> tuple[int, int]:
    return pyra._read(pyra.play(moves))[:2]


def _recolour(s: dict) -> dict:
    """The same position with the top solved one turn further: the three upper sides swap their colours on the top's pieces."""
    go = {"G": "R", "R": "B", "B": "G"}
    out = {}
    for piece in pyra.AT:
        keys = pyra.SLOTS[piece]
        got = [s[k] for k in keys]
        top = "Y" not in got or piece == "U"
        out.update({k: go.get(c, c) if top else c for k, c in zip(keys, got)})
    return out


def _back(w: tuple[int, int]) -> str:
    """Moves that make this position from a solved one."""
    return undo(" ".join(pyra._ways(w, pyra._far()[w[0] * 81 + w[1]], 1)[0]))


def _state_of(w: tuple[int, int]) -> dict:
    return pyra.play(_back(w))


def key(w: tuple[int, int]) -> tuple[int, int]:
    """One name for a last edges case, whatever way the top is turned before and after."""
    s, out = _state_of(w), []
    for _ in range(3):
        for u in SPIN:
            out.append(pyra._read(pyra.play(u, s))[:2])
        s = _recolour(s)
    return min(out)


def held(sides: dict, up: str, front: str) -> dict:
    """The same puzzle, held with this corner on top and this edge at the bottom in front."""
    for a, i, b, j in product("ULRB", range(3), "ULRB", range(3)):
        s = pyra.state(sides)
        spot = lambda p: _spun(_spun(p, a, i), b, j)
        if spot(pyra.AT[up]) == pyra.AT["U"] and spot(pyra.AT[front]) == pyra.AT["LR"]:
            return pyra.faces({(spot(p), spot(n)): c for (p, n), c in s.items()})
    raise ValueError((up, front))


def _spun(p, corner, times):
    for _ in range(times):
        p = pyra._spin(corner, p)
    return p


def _twists(sides: dict) -> tuple:
    """How the left, right and back corner are turned, by the side that shows the colour of the bottom."""
    a = pyra._read(pyra._plain(sides))[1]
    return tuple((a // 3 ** (3 - "ULRB".index(c))) % 3 for c in "LRB")


def _corners_right(sides: dict) -> dict:
    """With the top done but turned, the lower corners are read against the top: turn it back first."""
    return next(n for u in SPIN if (n := pyra.after(sides, u)) and pyra._read(pyra._plain(n))[1] // 27 == 0)


def does(c: dict, end: dict) -> bool:
    """Is the job of this set done? The last edge finishes a layer, turning corners keeps the top."""
    if c["set"] == "insert":
        return ("U", "") in pyra.done(end, "layer")
    if c["set"] == "turn":
        return ("U", "") in pyra.done(end, "top") and ("U", "") in pyra.done(end, "corners")
    return pyra.solved(pyra.state(end))


def fits(start: str | dict, alg: str, c: dict | None = None) -> tuple[str, str] | None:
    """The turn that brings the picture to where the alg starts, and the turn of the top that is left afterwards."""
    s = pyra.play(start) if isinstance(start, str) else start
    for y, u in sorted(product(WHOLE, SPIN), key=lambda p: (bool(p[0]) + bool(p[1]), bool(p[0]))):
        end = pyra.play(join(y, u, alg), s)
        if c and c["set"] not in WHOLE_SOLVE:
            if does(c, pyra.faces(end)):
                return join(y, u), ""
            continue
        for last in SPIN:
            if pyra.solved(pyra.play(last, end) if last else end):
                return join(y, u), last
    return None


# ---------------- the clue ----------------
# You hold it with the front and the right side in view, so no clue asks for the left side or the back.
SPOT = {("UL", "F"): "on the left", ("UR", "F"): "on the right", ("LR", "F"): "at the bottom", ("UR", "R"): "at the near end", ("UB", "R"): "at the far end"}
HUE = {"F": "the front's colour", "R": "the right side's colour", "L": "the third colour", "Y": "yellow"}
YELLOW = {("LR", "D"): "The layer is done.",
          ("UL", "L"): "The yellow edge is in front on the left and shows its other colour.", ("UB", "L"): "The yellow edge is at the far end of the right side and shows its other colour."}


def _by_side(seen: list[tuple]) -> str:
    """(side, what, where) in words, the front first. The same thing in two places is said once."""
    out = []
    for side, start in (("F", "In front, "), ("R", "On the right side, ")):
        things: dict[str, list] = {}
        for f, what, where in seen:
            if f == side:
                things.setdefault(what, []).append(where)
        both = {"on the left and on the right": "on both sides of the top corner", "at the near end and at the far end": "at both ends"}
        said = [join(what, both.get(w := _and([w for w in where if w] or [""]), w)) for what, where in things.items()]
        if said:
            out.append(start + _and(said) + ".")
    return " ".join(out)


def _and(parts: list[str]) -> str:
    return " and ".join([", ".join(parts[:-1]), parts[-1]] if parts[1:] else parts)


def _colour(s: dict, piece: str, side: str) -> str:
    return s[pyra.AT[piece], pyra._N[side]]


def _spots() -> list[tuple]:
    return [(e, f) for e in ("LR", *TOPS) for f in "FLR" if e in pyra.FACES[f]]


def facts(s: dict) -> dict:
    """Every sticker of the last four edges, by the side on which the top corner shows the same colour. Y is the bottom's."""
    where = {_colour(s, "U", f): f for f in "FLR"} | {"Y": "Y"}
    return {(e, f): where[_colour(s, e, f)] for e, f in _spots()} | {("LR", "D"): where[_colour(s, "LR", "D")]}


def yellow(s: dict) -> tuple[str, str]:
    """Where the edge of the bottom layer is, and the side that shows its yellow."""
    return next(k for k, v in facts(s).items() if v == "Y")


def _shapes(s: dict) -> list[tuple]:
    """What there is to see in front and on the right: (how hard it is to see, the stickers it is made of).
    A bar is an edge with the colour of the top corner beside it, a block matches it on both sides."""
    f, here = facts(s), yellow(s)[0]
    v = {k: f[k] for k in SPOT if k[0] != here}
    ul, ur, near, far = ("UL", "F"), ("UR", "F"), ("UR", "R"), ("UB", "R")
    out = [(1 if g == k[1] else 2.3 if g == "L" else 2, {k: g}) for k, g in v.items()]
    if v.get(ur) == "F" and v.get(near) == "R":
        out.append((.9, BLOCK))
    for one, two in ((ul, ur), (near, far)):
        if one in v and v[one] == v.get(two):
            out.append((.9 if v[one] == one[1] else 1.7, {one: v[one], two: v[one]}))
    return out


BLOCK = {("UR", "F"): "F", ("UR", "R"): "R"}


def _say(see: dict, here: tuple) -> str:
    """The stickers of a clue in words, and the yellow one."""
    text, see = "", dict(see)
    if BLOCK.items() <= see.items():
        text, see = "A block at the front right.", {k: g for k, g in see.items() if k not in BLOCK}
    seen = [(here[1], HUE["Y"], SPOT[here])] if here in SPOT else []
    for f, one, two in (("F", "UL", "UR"), ("R", "UR", "UB")):
        if see.get((one, f)) == see.get((two, f)) == f:
            seen.append((f, "a full row", ""))
            see = {k: g for k, g in see.items() if k not in ((one, f), (two, f))}
    for k in SPOT:
        if k in see:
            bar = see[k] == k[1]
            seen.append((k[1], "a bar pointing down", "") if bar and k[0] == "LR" else (k[1], "a bar" if bar else HUE[see[k]], SPOT[k]))
    return join(YELLOW.get(here, ""), text, _by_side(seen))


def clue(s: dict, others: list[dict]) -> str:
    """The least you have to see to know this case among those with the yellow in the same place."""
    here = yellow(s)
    rest = [facts(o) for o in others if yellow(o) == here]
    found = [c for n in range(4) for c in combinations(_shapes(s), n) if not any(all(o[k] == g for x in c for k, g in x[1].items()) for o in rest)]
    if not found:
        raise ValueError("nothing in front and on the right tells this case apart")
    best = min(found, key=lambda c: (sum(x[0] for x in c), len(c)))
    return _say({k: g for x in best for k, g in x[1].items()}, here)


def _views(s: dict) -> list[dict]:
    """The three ways the top can be turned."""
    return [pyra.play(u, s) if u else s for u in SPIN]


# ---------------- all of it ----------------
GROUPS = {"L3E": "Three edges", "Flipped Edges": "Flips", "Polish Flip": "Polish flips", "Separated Bar": "Separated bar",
          "Connected Bar": "Connected bar", "No Bar": "Without a bar", "Last Layer": "Last three edges"}
NAMES = {"AntiSune": "Anti-Sune", "SUS": "SUS", "Anti SUS": "Anti-SUS", "DR Flip": "Bottom Flip"}


def _solver(start: str, most: int = 2) -> tuple[int, list[str]]:
    best, algs = 99, []
    for before, u, y in product(SPIN, SPIN, WHOLE):
        got = pyra.solve(pyra.net(join(before, start, u, y)), 30)
        if got["moves"] < best:
            best, algs = got["moves"], []
        if got["moves"] == best:
            algs += [a for a in got["solutions"] if a not in algs]
    return best, sorted(algs, key=_ease)


def _ease(alg: str) -> tuple:
    """Rather R, L and U than B, and few changes of corner."""
    t = alg.split()
    return sum(m[0] == "B" for m in t), len({m[0] for m in t}), t[0][0] == "U", alg


def _algs(c: dict, listed: list[str]) -> list[dict]:
    least, quick = _solver(c["setup"])
    out = []
    for source, algs in (("scdb", listed), ("solver", quick)):
        kept = 0
        for alg in algs:
            alg = bare(alg)
            if any(a["alg"] == alg for a in out) or (source == "solver" and (kept == 2 or any(a["shortest"] for a in out if a["from"] == "scdb"))):
                continue
            got = fits(c["setup"], alg)
            if not got:
                print("left out, solves another case:", c["name"], alg)
                continue
            n = pyra.length(alg)
            out.append({"alg": alg, "turn": got[0], "last": got[1], "moves": n, "shortest": n == least, "from": source})
            kept += 1
    return out


def _reach(goal: list[int], most: int) -> dict:
    """Moves to the nearest of these positions, for every position within `most` moves of one."""
    edges, corners = pyra._tables()
    far, front = {g: 0 for g in goal}, list(goal)
    for d in range(1, most + 1):
        new = []
        for n in front:
            e, a = divmod(n, 81)
            for eg, ag in zip(edges, corners):
                m = eg[e] * 81 + ag[a]
                if m not in far:
                    far[m] = d
                    new.append(m)
        front = new
    return far


def _find(start: str, far: dict, more: int = 0) -> list[str]:
    edges, corners = pyra._tables()
    e, a = at(start)
    out = []

    def go(e, a, left, last, path):
        if not left:
            out.append(" ".join(path))
            return
        for t in range(8):
            if t // 2 != last:
                x, y = edges[t][e], corners[t][a]
                if far.get(x * 81 + y, 99) < left:
                    go(x, y, left - 1, t // 2, path + [pyra.TURNS[t]])
    go(e, a, far[e * 81 + a] + more, -1, [])
    return sorted(out, key=_ease)


# the last edge of a layer. The setup of each is the way back from its alg
INSERT = [("insert-right", "From the right", "R U' R'"), ("insert-left", "From the left", "L' U L"), ("insert-flip", "Flipped in place", "L' U L U' R U' R'")]
INSERT_CLUE = {"insert-right": "The yellow edge is in front on the left and shows its other colour, the same as the front below it.",
               "insert-left": "In front on the right, an edge with the same colour as the front below it. On the right side it shows yellow.",
               "insert-flip": "The edge is in its place and shows yellow in front."}


def _corner_words(tw: tuple) -> tuple[str, str]:
    """A name and a clue for the way the three lower corners are turned. 1: the corner itself has turned clockwise."""
    s = pyra.play("")
    side = {}
    for c in "LRB":
        for t in (1, 2):
            n = pyra.play(c + ("" if t == 1 else "'"))
            side[c, t] = next(f for f in "FLR" if c in pyra.FACES[f] and n[pyra.AT[c], pyra._N[f]] == "Y")
    n = [t for t in tw if t]
    way = {1: "clockwise", 2: "anticlockwise"}
    if len(n) == 1:
        name = f"One corner, {way[n[0]]}"
    elif len(set(n)) == 1:
        name = f"{'Two' if len(n) == 2 else 'Three'} corners, {way[n[0]]}"
    elif len(n) == 2:
        name = f"Two corners, {'away from' if side['L', tw[0]] == 'L' else 'towards'} each other"
    else:
        name = f"Three corners, two {way[max(set(n), key=n.count)]}"
    return name, _corner_clue(tw)


def _corner_clue(tw: tuple) -> str:
    """The three lower corners by what they show in front and on the right."""
    s = pyra.play(" ".join(c + ("" if t == 1 else "'") for c, t in zip("LRB", tw) if t))
    seen, fit = [], []
    for c, t in zip("LRB", tw):
        name = {"L": "left", "R": "right", "B": "far"}[c]
        if not t:
            fit.append(name)
            continue
        f = next((f for f in "FR" if c in pyra.FACES[f] and _colour(s, c, f) == "Y"), None)
        seen.append((f or ("F" if c == "L" else "R"), HUE["Y" if f else "L"], f"on the {'near' if c + (f or '') == 'RR' else name} corner"))
    return join(_by_side(seen), "The other two corners fit." if len(fit) == 2 else f"The {fit[0]} corner fits." if fit else "")


def _turn_cases() -> list[dict]:
    good = pyra._good("top")[("U", "")]
    es = [e for e in good[0][0]]
    far = _reach([e * 81 for e in es], 9)
    out, seen = [], set()
    solved_edges = pyra._PNO[tuple(range(6))] * 32
    order = sorted(product(range(3), repeat=3), key=lambda t: (sum(x > 0 for x in t), len(set(t) - {0}), t[2] > 0, t))
    for tw in order:
        ring = [tw]                                                          # going around the top: left, back, right
        for _ in range(2):
            l, r, b = ring[-1]
            ring.append((b, l, r))
        if not any(tw) or min(ring) in seen:
            continue
        seen.add(min(ring))
        a = tw[0] * 9 + tw[1] * 3 + tw[2]
        # the edges below do not matter, so take the position that is closest to a finished top and corners
        e = min(es, key=lambda e: far.get(e * 81 + a, 99))
        way = pyra._ways((e, a), pyra._far()[e * 81 + a], 1)[0]
        setup = undo(" ".join(way))
        name, text = _corner_words(tw)
        algs = _find(setup, far)
        c = {"id": f"turn-{len(out) + 1}", "set": "turn", "group": {1: "One corner", 2: "Two corners", 3: "Three corners"}[sum(x > 0 for x in tw)],
             "name": name, "clue": text, "setup": setup, "net": pyra.net(setup), "odds": len(set(ring)), "also": [], "angles": []}
        least = pyra.length(algs[0])
        c["algs"] = [{"alg": x, "turn": "", "last": "", "moves": least, "shortest": True, "from": "solver"} for x in algs[:4]]
        out.append(c)
    return out


LOWER = (("LR", "F"), ("LB", "L"), ("RB", "R"))


def _base_words(s: dict) -> tuple[str, str]:
    """A name and a clue for the three edges of the bottom side, everything else being solved."""
    own = {"G": "F", "R": "L", "B": "R", "Y": "Y"}
    shows = {f: own[s[pyra.AT[e], pyra._N[f]]] for e, f in LOWER}
    flips = sum(v == "Y" for v in shows.values())
    same = sum(v == f for f, v in shows.items())
    # which way the pieces have to go around, as you look at the bottom
    piece = {e: next(i for i, x in enumerate(pyra.EDGES) if frozenset(s[k] for k in pyra.SLOTS[e]) == frozenset(pyra._HOME[x])) for e, _ in LOWER}
    way = "" if same else "clockwise" if pyra.EDGES[piece["LR"]] == "RB" else "anticlockwise"
    name = "Two flipped" if same else f"Three go around {way}" + (", two flipped" if flips else "")
    front, right = shows["F"], shows["R"]
    if right == "R":
        return name, f"At the bottom, {HUE[front]} in front. The edge on the right side fits."
    return name, f"At the bottom, {HUE[front]} in front and {'' if front == right else HUE[right] + ' '}on the right side."


def _base_cases() -> list[dict]:
    goal = pyra._good("top")[("U", "")][0][0]
    out, seen = [], set()
    for e in sorted(goal):
        ring = [pyra._read(pyra._plain(pyra.net(join(_back((e, 0)), y))))[0] for y in WHOLE] if e != pyra._PNO[tuple(range(6))] * 32 else [None]
        if ring[0] is None or min(ring) in seen:
            continue
        seen.add(min(ring))
        best = min(((alg, y) for y in WHOLE for alg in pyra.solve(pyra.net(join(_back((e, 0)), y)), 60)["solutions"]), key=lambda p: _ease(p[0]))
        setup = undo(best[0])
        s = pyra.play(setup)
        name, text = _base_words(s)
        c = {"id": "", "set": "base", "group": "The bottom side", "name": name, "clue": text, "setup": setup, "net": pyra.net(setup), "odds": len(set(ring)), "also": [], "angles": [], "algs": []}
        n = pyra.length(best[0])
        for alg in sorted({a for y in WHOLE for a in pyra.solve(pyra.net(join(setup, y)), 60)["solutions"]}, key=lambda a: (a != best[0], _ease(a)))[:5]:
            got = fits(setup, alg)
            c["algs"].append({"alg": alg, "turn": got[0], "last": got[1], "moves": n, "shortest": True, "from": "solver"})
        out.append(c)
    out.sort(key=lambda c: (c["name"].count("flipped"), c["name"]))
    for i, c in enumerate(out):
        c["id"] = f"base-{i + 1}"
    return out


def _insert_cases() -> list[dict]:
    es, as_ = pyra._good("layer")[("U", "")][0]
    far = _reach([e * 81 + a for e in es for a in as_], 7)
    out = []
    for cid, name, alg in INSERT:
        setup = undo(alg)
        algs = [alg] + [a for a in _find(setup, far) if a != alg and a.split()[-1][0] != "U"][:3]
        for more in (1, 2):                                  # no other way as short: the next shortest one
            if len(algs) == 1:
                algs += [a for a in _find(setup, far, more) if a.split()[-1][0] != "U"][:1]
        out.append({"id": cid, "set": "insert", "group": "The last edge of a layer", "name": name, "clue": INSERT_CLUE[cid], "setup": setup, "net": pyra.net(setup),
                    "odds": {"insert-flip": 1}.get(cid, 3), "also": [], "angles": [],
                    "algs": [{"alg": a, "turn": "", "last": "", "moves": pyra.length(a), "shortest": pyra.length(a) == far[at(setup)[0] * 81 + at(setup)[1]], "from": "app" if a == alg else "solver"} for a in algs]})
    return out


def build(raw: Path = ROOT / "data" / "raw") -> dict:
    from .ingest import parse_page
    page = lambda n: parse_page((raw / f"pyra_{n}.html").read_text("utf-8"))
    found: dict[tuple, dict] = {}
    for sid in ("L3E", "L4E"):
        for p in page(sid):
            algs = [a for v in p.algs.values() for a in v]
            first = next(a for a in algs if ("U", "LR") in pyra.done(pyra.net(undo(bare(a))), "v"))
            setup = undo(bare(first))
            k = key(at(setup))
            if k in found:
                c = found[k]
                if p.name not in (c["source"], *c["also"]):
                    c["also"].append(p.name)
                c["listed"] += algs
                continue
            name = NAMES.get(p.name, p.name)
            found[k] = {"id": f"{'l3e' if sid == 'L3E' else 'l4e'}-{name.lower().replace(' ', '-')}", "set": sid.lower(), "group": GROUPS.get(p.subgroup, "Last three edges"),
                        "name": name, "setup": setup, "net": pyra.net(setup), "also": [] if name == p.name or p.name == "AntiSune" else [p.name], "source": p.name, "listed": [bare(first), *algs]}
    size: dict[tuple, int] = {}
    es, as_ = pyra._good("v")[("U", "LR")][0]
    for e in es:
        for a in as_:
            if a // 27 == 0:
                size[k] = size.get(k := key((e, a)), 0) + 1
    cases = list(found.values())
    states = {c["id"]: pyra.play(c["setup"]) for c in cases}
    done = pyra.play("")
    for k, c in found.items():
        c["odds"] = size[k]
        others = [v for i, s in states.items() if i != c["id"] for v in _views(s)] + [done]
        s = states[c["id"]]
        c["clue"] = clue(s, others)
        c["angles"] = [{"turn": u, "net": pyra.faces(v), "clue": clue(v, others)} for u, v in zip(SPIN[1:], _views(s)[1:])]
        e, f = yellow(s)
        c["yellow"] = ("done" if f == "D" else "flipped") if e == "LR" else "left" if (e, f) in (("UL", "F"), ("UR", "R"), ("UB", "L")) else "right"
        c["algs"] = _algs(c, c.pop("listed"))
        c.pop("source")
    order = list(GROUPS.values())
    cases.sort(key=lambda c: (c["set"], order.index(c["group"])))
    return {"source": "speedcubedb.com/a/Pyraminx", "cases": _insert_cases() + cases + _turn_cases() + _base_cases()}


@lru_cache(None)
def load() -> dict:
    from .paths import bundle_root
    read = lambda name: json.loads((bundle_root() / "data" / name).read_text("utf-8"))
    main = read("pyra_cases.json")
    return {**main, "cases": main["cases"] + read("pyra_packs.json")["cases"]}        # the extra sets of small_packs.py


@lru_cache(None)
def _fixed() -> dict[str, dict]:
    return {c["id"]: c for c in load()["cases"]}


def by_id() -> dict[str, dict]:
    """Every case of the library, and the ones you made yourself."""
    return own_puzzles.with_own("pyra", _fixed())


@lru_cache(None)
def _keys() -> dict:
    return {key(at(c["setup"])): c["id"] for c in load()["cases"] if c["set"] in ("l3e", "l4e")}


@lru_cache(None)
def _turns() -> dict:
    out = {}
    for c in load()["cases"]:
        if c["set"] == "turn":
            n = c["net"]
            for y in WHOLE:
                out[_twists(_corners_right(pyra.after(n, y)))] = c["id"]
    return out


@lru_cache(None)
def _bases() -> dict:
    return {pyra._read(pyra._plain(pyra.after(c["net"], y)))[0]: c["id"] for c in load()["cases"] if c["set"] == "base" for y in WHOLE}


NAME = {"G": "green", "R": "red", "B": "blue", "Y": "yellow"}


@lru_cache(None)
def _packs() -> dict:
    return {key(at(c["setup"])): c["id"] for c in load()["cases"] if c["set"] in EXTRA}


def which(sides: dict) -> list[dict]:
    """The cases on this puzzle, however it is held: which side goes to the bottom and which in front, and the first alg."""
    out = []
    if pyra.solve(sides, 1)["moves"] <= 1:
        return out
    layers = {c for c, _ in pyra.done(sides, "layer")}
    for corner, open_edge in pyra.done(sides, "v"):
        if corner in layers and any(w["corner"] == corner for w in out):
            continue
        n = held(sides, corner, open_edge)
        c = by_id()[_keys()[key(pyra._read(pyra._plain(n))[:2])]]
        out.append({"corner": corner, **_first(n, c)})
    for corner, _ in pyra.done(sides, "top"):
        n = held(sides, corner, next(e for e in pyra.EDGES if corner not in e))
        flat = _corners_right(n)
        cid = _turns().get(_twists(flat)) or _bases().get(pyra._read(pyra._plain(flat))[0])
        if cid:
            out.append({"corner": corner, **_first(n, by_id()[cid])})
    return out + _which_packs(sides, {w["corner"] for w in out})


def _which_packs(sides: dict, taken: set) -> list[dict]:
    """Holdings with all corners right and one edge of the V still wrong, one for each corner that has nothing better."""
    out = []
    for corner, front in product("ULRB", pyra.EDGES):
        if corner in taken or corner in front:
            continue
        n = held(sides, corner, front)
        for u in SPIN:
            flat = pyra.after(n, u) if u else n
            e, a = pyra._read(pyra._plain(flat))[:2]
            if a == 0 and (cid := _packs().get(key((e, 0)))):
                out.append({"corner": corner, **_first(n, by_id()[cid])})
                taken = taken | {corner}
                break
    return out


def _first(n: dict, c: dict) -> dict:
    # the colour of a side is the one its solved pieces show: for the bottom and the front the two lower corners, or the top
    s = pyra.state(n)
    bottom = NAME[next(iter(set("GRBY") - {s[k] for k in pyra.SLOTS["U"]}))]
    a = c["algs"][0]
    got = fits(_state_of(pyra._read(pyra._plain(n))[:2]), a["alg"], c)                                   # a tip that is not turned yet changes nothing
    front = NAME[s[pyra.AT["L"], pyra._N["F"]]] if c["set"] not in ("turn", "base") else NAME[s[pyra.AT["U"], pyra._N["F"]]]
    return {"case": c["id"], "set": c["set"], "bottom": bottom, "front": front, "net": n, "alg": a["alg"], "turn": got[0], "last": got[1], "angle": angle(c, n)}


def angle(c: dict, n: dict) -> int | None:
    """Which of the other pictures (`angles`) this is once the top corner fits, or None for the main one."""
    if "then" not in (c.get("angles") or [{}])[0]:
        return None                                                          # sets that are read with the top turned any way
    tips = lambda x: pyra._read(pyra._plain(x))[:2]
    ways = [tips(pyra.after(n, u) if u else n) for u in SPIN]
    return next((i for i, x in enumerate(c["angles"]) if tips(x["net"]) in ways), None)


def check(cid: str, alg: str) -> dict | None:
    """The turns an alg of your own needs from the picture, or None when it does not solve the case."""
    c = by_id()[cid]
    if c["set"] == own_puzzles.SET:
        return own_puzzles.check("pyra", c, alg)
    got = fits(c["setup"], alg, c)
    return got and {"turn": got[0], "last": got[1], "moves": pyra.length(alg)}


def drill(cid: str, rng) -> dict:
    """A scramble that leaves this case, from a solved puzzle, at any angle."""
    c = by_id()[cid]
    if c["set"] == own_puzzles.SET:
        return own_puzzles.drill("pyra", c, rng)
    first = rng.choice(SPIN) if c["set"] != "base" else ""
    if c["set"] in ("insert", "turn"):                                       # what these sets leave open is mixed up as well
        es, as_ = pyra._good("layer" if c["set"] == "insert" else "top")[("U", "")][0]
        first = _back((rng.choice(sorted(es)), rng.choice(sorted(as_)) if c["set"] == "insert" else 0))
    s = pyra.play(join(first, c["setup"], rng.choice(WHOLE), rng.choice(SPIN)))
    return {"case": cid, "scramble": pyra.written(pyra.faces(s), rng, 9), "angle": angle(c, pyra.net(join(first, c["setup"])))}


if __name__ == "__main__":
    data = build()
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(len(data["cases"]), "cases,", sum(len(c["algs"]) for c in data["cases"]), "algs,", OUT.stat().st_size // 1024, "KB", file=sys.stderr)
