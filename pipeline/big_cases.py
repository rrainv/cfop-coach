"""The cases of the 4x4, 5x5, 6x6 and 7x7: last two centres, last two edges, and the parities.

    python -m pipeline.big_cases          writes data/big_cases.json

Names and listed algs come from SpeedCubeDB pages saved by fetch_raw.py. The last centres and last edges of the 4x4 are found
here by search. Bigger cubes take algs over from smaller ones by turning thicker blocks. Every alg is checked on the
simulator, and every clue is written from the stickers in front, on the right and on top.
"""
from __future__ import annotations

import html
import json
import re
import sys
from functools import lru_cache
from pathlib import Path

from . import nxn, own_puzzles
from .handcost import cost
from .nxn import SIDES, WORD, faces, invert, play

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "big_cases.json"
EVENTS = {"four": 4, "five": 5, "six": 6, "seven": 7}
TOP = ("", "U", "U2", "U'")
OPPOSITE = {frozenset("YW"), frozenset("GB"), frozenset("OR")}


# ---- the pages
def _page(raw: Path, name: str) -> list[dict]:
    text, out = (raw / f"big_{name}.html").read_text("utf-8"), []
    for block in re.split(r'<div class="[^"]*singlealgorithm', text)[1:]:
        algs = []
        for x in re.findall(r'formatted-alg">(.*?)</div>', block, re.S):
            x = " ".join(html.unescape(re.sub(r"<[^>]+>", " ", x)).split())
            if "Parity Alg" in x:                                            # written twice: in short, and then in full
                before, after = re.split(r"\s*Parity Alg \(2R2\)\s*", x, maxsplit=1)
                x = x[len(before):] if before else after
                x = f"{before} {x[x.index('2R2 U2 2R2 Uw2'):]}" if before else x[x.index("2R2 U2 2R2 Uw2"):]
            algs.append(x)
        group = re.search(r'data-subgroup="([^"]*)"', block)[1]
        out.append({"name": html.unescape(re.search(r'data-alg="([^"]*)"', block)[1]), "group": group, "algs": algs})
    return out


# ---- when a case is done
def _yellow_top(s: str, n: int) -> bool:
    f = faces(s)
    return nxn.reduced(s, n) and set(f["U"]) == {"Y"} and set(f["D"]) == {"W"} and all(len(set(f[k][n:])) == 1 for k in "FRBL")


def _solved_top(s: str, n: int) -> bool:
    return _yellow_top(s, n) and nxn.is_solved(s)


GOAL = {"centres": nxn.centres_done, "edges": nxn.reduced, "oll": _yellow_top, "ollp": _yellow_top, "pll": _solved_top}
BEFORE = {"centres": [f"{a} {b}".strip() for b in ("", "F", "F2", "F'") for a in TOP], "edges": ["", "y2"], "oll": list(TOP), "ollp": list(TOP), "pll": list(TOP)}
AFTER = {"pll": TOP}


def fits(state: str, alg: str, n: int, kind: str) -> tuple[str, str] | None:
    """The turn to make first and the one to make last, or None when the alg does not do the case."""
    for before in BEFORE[kind]:
        s = play(f"{before} {alg}", n, state)
        for after in AFTER.get(kind, ("",)):
            t = play(after, n, s) if after else s
            if GOAL[kind](t, n):
                return before, after
    return None


def held(alg: str, n: int) -> str | None:
    """The setup that leaves this case with yellow on top and green in front, as far as centres show it."""
    back, best = invert(alg, n), None
    for r in nxn.rotations():
        setup = f"{r} {back}".strip()
        f = faces(play(setup, n))
        inner = {k: {f[k][i * n + j] for i in range(1, n - 1) for j in range(1, n - 1)} for k in SIDES}
        if all(inner[k] == {nxn.COLOUR[k]} for k in "RDLB") and (best is None or len(setup) < len(best)):
            best = setup
    return best


# ---- words
def _grid(state: str, n: int, side: str) -> list[str]:
    f = faces(state)[side]
    return [f[i * n + 1:i * n + n - 1] for i in range(1, n - 1)]


COUNT = {1: "one", 2: "two", 3: "three", 4: "four", 5: "five", 6: "six", 7: "seven", 8: "eight", 9: "nine", 10: "ten"}


def _spots(wrong: set, m: int, side: str) -> list[str]:
    """Where the wrong pieces of a centre are, in words, group by group."""
    rows = {0: "back" if side == "U" else "top", m - 1: "front" if side == "U" else "bottom"}
    cols = {0: "left", m - 1: "right"}
    if len(wrong) == m * m:
        return ["the whole centre"]
    left, groups = set(wrong), []
    while left:
        todo, group = [min(left)], set()
        while todo:
            p = todo.pop()
            if p in left:
                left.discard(p)
                group.add(p)
                todo += [(p[0] + a, p[1] + b) for a, b in ((0, 1), (1, 0), (0, -1), (-1, 0))]
        groups.append(sorted(group))
    out = []
    for g in groups:
        rs, cs = {r for r, _ in g}, {c for _, c in g}
        if len(g) == 1:
            r, c = g[0]
            if r in rows and c in cols:
                out.append(f"the {rows[r]} {cols[c]} corner")
            elif r in rows:
                out.append(f"the middle of the {rows[r]} row" if m == 3 else f"the piece beside the {rows[r]} {'left' if c < m / 2 else 'right'} corner in the {rows[r]} row")
            elif c in cols:
                out.append(f"the middle of the {cols[c]} column" if m == 3 else f"the piece beside the {rows[0] if r < m / 2 else rows[m - 1]} {cols[c]} corner in the {cols[c]} column")
            else:
                out.append(f"one inner piece, {rows[0] if r < m / 2 else rows[m - 1]} {'left' if c < m / 2 else 'right'}")
        elif len(rs) == 1 or len(cs) == 1:
            line = f"{rows[g[0][0]]} row" if len(rs) == 1 and g[0][0] in rows else f"{cols[g[0][1]]} column" if len(cs) == 1 and g[0][1] in cols else "an inner line"
            if len(g) == m:
                out.append(f"the whole {line}")
            else:
                at = [c for _, c in g] if len(rs) == 1 else [r for r, _ in g]
                names = cols if len(rs) == 1 else rows
                where = names[0] if at[0] == 0 else names[m - 1] if at[-1] == m - 1 else "middle"
                out.append(f"{COUNT[len(g)]} side by side " + (f"in the middle of the {line}" if where == "middle" else f"in the {line} from the {where}"))
        else:
            r, c = (0 if 0 in rs else m - 1), (0 if 0 in cs else m - 1)
            out.append(f"{COUNT[len(g)]} around the {rows[r]} {cols[c]} corner")
    return out


def _join(parts: list[str]) -> str:
    if len(parts) == 1:
        return parts[0]
    return f"{', '.join(parts[:-1])}{',' if any(',' in p for p in parts) else ''} and {parts[-1]}"


def _centre_clue(state: str, n: int) -> str:
    m, out = n - 2, []
    for side, colour, word in (("F", "G", "In front"), ("U", "Y", "On top")):
        g = _grid(state, n, side)
        wrong = {(r, c) for r in range(m) for c in range(m) if g[r][c] != colour}
        spots = _spots(wrong, m, side)
        one = len(spots) == 1 and not spots[0].startswith(tuple(COUNT.values())[1:])
        out.append(f"{word}, {_join(spots)} {'is' if one else 'are'} the other colour.")
    return " ".join(out)


def _edge(state: str, n: int, side: str) -> list[str]:
    """The pieces of the front (or back) top edge from left to right, as the pair of colours: on top, then outside."""
    f, row = faces(state), n * (n - 1)
    top = f["U"][row:] if side == "F" else f["U"][:n]
    out = f["F"][:n] if side == "F" else f["B"][:n][::-1]
    return [top[i] + out[i] for i in range(1, n - 1)]


def _called(names: list[str]) -> str:
    """The pieces of an edge by their place, short: the two left pieces, all but the middle one."""
    short = {"outer left, inner left": "the two left pieces", "inner right, outer right": "the two right pieces", "outer left, outer right": "the two outer pieces",
             "inner left, inner right": "the two inner pieces", "left, right": "the two outer pieces", "outer left, inner left, inner right, outer right": "all four pieces beside the middle"}
    return short.get(", ".join(names)) or f"the {_join(names)} piece{'s' if len(names) > 1 else ''}"


def _edge_clue(state: str, n: int) -> str:
    """What is wrong at the front and the back edge, against the piece in the middle (or the left one on an even cube)."""
    m, out = n - 2, []
    names = {2: ["left", "right"], 3: ["left", None, "right"], 4: ["outer left", "inner left", "inner right", "outer right"], 5: ["outer left", "inner left", None, "inner right", "outer right"]}[m]
    for side, word in (("F", "In front"), ("B", "At the back")):
        e = _edge(state, n, side)
        base = e[m // 2] if m % 2 else max((p for p in e if p[0] == "Y"), key=e.count)
        flip, other = [names[i] for i, p in enumerate(e) if p == base[::-1]], [names[i] for i, p in enumerate(e) if set(p) != set(base)]
        if not flip and not other:
            out.append(f"{word}, the edge is done.")
            continue
        parts = []
        if other:
            up = {e[names.index(x)][0] for x in other} == {"Y"}
            parts.append(f"{_called(other)} belong{'s' if len(other) == 1 else ''} to the other edge, with yellow {'on top' if up else 'facing out'}")
        if flip:
            parts.append(f"{_called(flip)} {'has' if len(flip) == 1 else 'have'} the right colours the wrong way round")
        out.append(f"{word}, {'; '.join(parts)}.")
    return " ".join(out)


def _side(a: str, b: str, c: str) -> str:
    if a == b == c:
        return "a full bar"
    if a == c:
        return "headlights around " + ("the opposite colour" if frozenset(a + b) in OPPOSITE else "a neighbouring colour")
    if a == b:
        return "a block on the left half, then " + ("the opposite colour" if frozenset(b + c) in OPPOSITE else "a neighbouring colour")
    if b == c:
        return "a block on the right half, after " + ("the opposite colour" if frozenset(a + b) in OPPOSITE else "a neighbouring colour")
    pair = "the two corners" if frozenset(a + c) in OPPOSITE else "the left corner and the edge" if frozenset(a + b) in OPPOSITE else "the edge and the right corner"
    return f"three colours, {pair} opposite"


def _pll_clue(state: str, n: int) -> str:
    f = faces(nxn.as_three(state, n))
    a, b = f["F"][:3], f["R"][:3]
    match = [f"the {x} edge matches the {y}" for e, x, side, ends in ((a[1], "front", b, ("front corner on the right", "back corner on the right")), (b[1], "right", a, ("left corner in front", "right corner in front")))
             for c, y in ((side[0], ends[0]), (side[2], ends[1])) if e == c]
    for x, side, where in (("front", b, "on the right"), ("right", a, "in front")):
        both = [m for m in match if m.startswith(f"the {x} ")]
        if len(both) == 2:                                                   # the two corners show one colour
            match = [m for m in match if m not in both] + [f"the {x} edge matches the headlights {where}"]
    more = f"{_join(match)}.".capitalize() if match else ""
    if not match or frozenset(a[1] + b[1]) in OPPOSITE:
        more = f"{more} The two edges in the middle are {'opposite' if frozenset(a[1] + b[1]) in OPPOSITE else 'neighbouring'} colours.".strip()
    return f"In front, {_side(*a)}. On the right, {_side(*b)}. {more}".strip()


_OLL_CLUE = {"front": "The whole front row of the top looks forward: one flipped edge between two corners.",
             "edge": "Everything on top is yellow except the front edge.",
             "split": "The two front corners look forward, and the flipped edge is at the back."}


def _net(state: str) -> dict:
    return faces(state)


def _case(cid: str, n: int, kind: str, group: str, name: str, algs: list[str], also=(), source: str = "", clue=None, setup: str | None = None) -> dict:
    parsed = []
    for alg in algs:
        if alg.strip():
            moves = nxn.parse(alg, n)
            while kind == "centres" and moves[0][0] in "UF":                  # the page shows the turn to make first on its own
                moves.pop(0)
            while kind == "centres" and moves[-1][0] == "U":
                moves.pop()
            text = " ".join(moves)
            if text not in parsed:
                parsed.append(text)
    setup = setup or held(parsed[0], n)
    if setup is None:
        raise ValueError(f"{cid}: no way to hold it for {parsed[0]}")
    state, good, left = play(setup, n), [], []
    for alg in parsed:
        t = fits(state, alg, n, kind)
        if t is None:
            left.append(alg)
            continue
        good.append({"alg": alg, "turn": t[0], "last": t[1], "moves": nxn.length(alg, n), "shortest": False, "from": source})
    if not good:
        raise ValueError(f"{cid}: no alg fits")
    if left:
        print(f"{cid}: left out {left}", file=sys.stderr)
    words = clue or {"centres": _centre_clue, "edges": _edge_clue, "pll": _pll_clue}[kind](state, n)
    c = {"id": cid, "set": kind, "group": group, "name": name, "also": list(also), "clue": words, "setup": " ".join(nxn.parse(setup, n)), "net": _net(state), "algs": good}
    if kind == "pll":
        c["angles"] = [{"turn": t, "net": _net(play(t, n, state)), "clue": _pll_clue(play(t, n, state), n)} for t in TOP[1:]]
    return c


# ---- found here: the last two centres and the last two edges of the 4x4
def _centres4() -> list[dict]:
    """Every way the last two centres can be mixed, up to turning them, with the shortest algs of Rw, Lw and top turns."""
    n, names = 4, [f"{a}{k}" for a in ("Rw", "Lw", "U") for k in ("", "2", "'")]
    ids = [i for (i,) in nxn.pieces(n)["centre"]]
    spot = {i: k for k, i in enumerate(ids)}
    turns = {t: tuple(spot[nxn.move(n, t)[i]] for i in ids) for t in names + ["F", "F2", "F'"]}
    go = lambda s, t: "".join(map(s.__getitem__, turns[t]))
    goal = "".join(nxn.solved(n)[i] for i in ids)
    rest = [k for k, i in enumerate(ids) if SIDES[i // 16] in "RDLB"]
    free = lambda s: min(_turned(s, go))
    found, seen, now = {}, {goal}, [(goal, ())]
    for _ in range(8):
        new = []
        for s, back in now:
            for t in names:
                if back and back[0][0] == t[0]:
                    continue
                v, way = go(s, t), (t,) + back
                if t[0] != "U" and all(v[k] == goal[k] for k in rest) and v != goal:
                    algs = found.setdefault(free(v), [])
                    if len(algs) < 6 and (not algs or len(way) <= len(algs[0]) + 1):
                        algs.append(way)
                if v not in seen:
                    seen.add(v)
                    new.append((v, way))
        now = new
    return [[_undo(w) for w in ways] for ways in found.values()]


def _undo(way: tuple) -> str:
    """The moves that lead back: `way` was collected from the solved side, newest first."""
    return " ".join(t if t.endswith("2") else t[:-1] if t.endswith("'") else t + "'" for t in way)


def _turned(s: str, go) -> list[str]:
    out = []
    for a in ("", "U", "U2", "U'"):
        for b in ("", "F", "F2", "F'"):
            v = go(s, a) if a else s
            out.append(go(v, b) if b else v)
    return out


def _edges4() -> dict:
    """The last two edges, held in front on the left and on the right: a wide turn, a few outer turns, and the wide turn back."""
    n, found = 4, {}
    outer = [f"{a}{k}" for a in "RUFL" for k in ("", "2", "'")]
    walks = [()]
    for _ in range(5):
        walks = [w + (t,) for w in walks for t in outer if not w or w[-1][0] != t[0]]
        for w in walks:
            for a, b in (("Uw'", "Uw"), ("Uw", "Uw'")):
                alg = " ".join((a, *w, b))
                s = play(list((a, *w, b)), n)
                if nxn.edges_done(s, n) != 10 or not nxn.centres_done(s, n):
                    continue
                back = play(invert(alg, n), n)
                bad = [k for k, g in enumerate(nxn.edge_groups(n)) if len({(back[x], back[y]) for x, y in g}) > 1]
                sides = [frozenset(SIDES[i // 16] for i in nxn.edge_groups(n)[k][0]) for k in bad]
                if sorted(map(sorted, sides)) == [["F", "L"], ["F", "R"]]:
                    left = next(g for g in nxn.edge_groups(n) if {SIDES[i // 16] for i in g[0]} == {"F", "L"})
                    right = next(g for g in nxn.edge_groups(n) if {SIDES[i // 16] for i in g[0]} == {"F", "R"})
                    pair = lambda g: [frozenset((back[x], back[y])) for x, y in g]                  # from the bottom to the top
                    key = "crossed" if pair(left)[0] == pair(right)[1] and pair(left)[1] == pair(right)[0] else "level"
                    found.setdefault(key, []).append(alg)
        if found:
            break
    # The other case turns into this one once the right edge is flipped.
    first, walks = found["level"][0], [()]
    for _ in range(5):
        walks = [w + (t,) for w in walks for t in outer if not w or w[-1][0] != t[0]]
        for w in walks:
            s = play(first, n, play(list(w), n, _crossed(first, n)))
            if nxn.reduced(s, n):
                found.setdefault("crossed", []).append(" ".join(w) + " " + first)
        if "crossed" in found:
            break
    return found


def _crossed(level: str, n: int) -> str:
    """The case where the two pieces of an edge are at different heights: swap the two pieces on the right by their colours."""
    s = play(invert(level, n), n)
    (a, b), (c, d) = next(g for g in nxn.edge_groups(n) if {SIDES[i // 16] for i in g[0]} == {"F", "R"})
    out = list(s)
    out[a], out[b], out[c], out[d] = s[d], s[c], s[b], s[a]                    # turned over: what faced front now faces right
    return "".join(out)


# ---- from a smaller cube to a bigger one
def lift(alg: str, small: int, big: int) -> str:
    """The same alg with thicker layers: the middle block of the bigger cube acts as the inner layers of the smaller one."""
    depth = {(4, 6): {1: 1, 2: 3, 3: 5}, (5, 7): {1: 1, 2: 3, 3: 4, 4: 6}}[small, big]
    out = []
    for t in nxn.parse(alg, small):
        m = re.fullmatch(r"(\d+)?([RLUDFB])(w)?([2']?)", t)
        if not m:
            out.append(t)
            continue
        num, side, wide, k = m.groups()
        layers = int(num or (2 if wide else 1))
        name = lambda d: f"{'' if d < 3 else d}{side}{'w' if d > 1 else ''}"
        if wide or layers == 1:
            out.append(name(depth[layers]) + k)
        else:                                                                # one inner layer: the block, less what lies outside it
            out += [name(depth[layers]) + k, name(depth[layers - 1]) + (k if k == "2" else "" if k == "'" else "'")]
    return " ".join(out)


# ---- everything together
_NICE = {"Pair And Split": "Pair and Split", "Split and a bar": "Split and a Bar", "Pair and a bad Bar": "Pair and a Bad Bar", "Split and a bad Bar": "Split and a Bad Bar",
         "Pair and a Nice 3 Ba": "Pair and a Nice Bar", "Outer center": "Outer Centre", "Inner Center": "Inner Centre", "OPP Parity": "Opposite edges", "Adj Parity": "Neighbour edges",
         "CwO": "O clockwise", "CcwO": "O counterclockwise", "Diag C": "Diagonal C"}
_GROUP = {"Edge Swap": "Only edges", "Adj Corner Swap": "Two corners side by side", "Diag Corner Swap": "Two corners across"}
slug = lambda s: re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")


def _sized(cases: list[tuple], n: int) -> list[dict]:
    """The last centres, in groups by how many pieces are on the wrong side."""
    for c in cases:
        c["count"] = sum(x != "G" for row in _grid(play(c["setup"], n), n, "F") for x in row)
        c["group"] = f"{COUNT.get(c['count'], c['count'])} to swap".capitalize()
    cases.sort(key=lambda c: c["count"])
    for c in cases:
        del c["count"]
    return cases


def _numbered(cases: list[dict]) -> list[dict]:
    """A number behind a name that comes back, and the ids."""
    names, seen = [c["name"] for c in cases], {}
    for c, name in zip(cases, names):
        seen[name] = seen.get(name, 0) + 1
        c["name"] = f"{name} {seen[name]}" if names.count(name) > 1 else name
        c["id"] = "centres-" + slug(c["name"])
    return cases


def _oll(n: int, raw: Path) -> list[dict]:
    pages = {p["name"]: p["algs"] for p in _page(raw, "4x4_OLLParity")}
    rows = [("front", "Front row", "Basic", ["Basic parity"]), ("edge", "One edge", "Pure", ["Pure parity"]), ("split", "Edge at the back", "M", ["M parity"])]
    out = []
    for key, name, page, also in rows:
        algs = pages[page] if n == 4 else [lift(a, 4, n) for a in pages[page]]
        out.append(_case(f"oll-{key}", n, "oll", "One flipped edge", name, algs, also, "scdb", _OLL_CLUE[key]))
    return out


def build(raw: Path = ROOT / "data" / "raw") -> dict:
    four = []
    for ways in _centres4():
        four.append(_case("x", 4, "centres", "", "x", ways, source="app"))
    names = {(1, 1): "One and one", (2, "bb"): "Bar and bar", (2, "bd"): "Bar on top, diagonal in front", (2, "db"): "Diagonal on top, bar in front", (2, "dd"): "Diagonal and diagonal", (3, 3): "Three and three", (4, 4): "All four"}
    for c in four:
        s = play(c["setup"], 4)
        top, front = (sum(x != k for row in _grid(s, 4, f) for x in row) for f, k in (("U", "Y"), ("F", "G")))
        shape = "".join("d" if (lambda g: g[0] == g[3])("".join(_grid(s, 4, f))) else "b" for f in "UF")
        c["name"] = names[(2, shape) if top == 2 else (top, front)]
        c["id"] = "centres-" + slug(c["name"])
        for a in c["algs"]:
            a["shortest"] = a["moves"] == min(x["moves"] for x in c["algs"])
    four = _sized(four, 4)
    edges = _edges4()
    clue = {"crossed": "The two pieces of one edge are at different heights, one on the left and one on the right. Flip the right edge first, and it is the other case.",
            "level": "The two pieces of one edge are at the same height, one on the left and one on the right. Turn wide, flip the right edge, and turn back."}
    for key, name in (("crossed", "At different heights"), ("level", "At the same height")):
        if key in edges:
            four.append(_case(f"edges-{key}", 4, "edges", "In front, left and right", name, edges[key][:5], source="app", clue=clue[key]))
    four += _oll(4, raw)
    for p in _page(raw, "4x4_PLLParity"):
        name = _NICE.get(p["name"], p["name"])
        four.append(_case("pll-" + slug(name), 4, "pll", _GROUP[p["group"]], name, p["algs"], [p["name"]] if name != p["name"] else [], "scdb"))
    swap = next(c for c in four if c["id"] == "pll-opposite-edges")

    listed = {p["name"]: p["algs"] for p in _page(raw, "5x5_L2C")}
    same = {"L2C 1": "L2C 15"}                                                # one case, listed from two sides
    five = _sized([_case(f"centres-{k.split()[1]}", 5, "centres", "", k.replace("L2C", "Centres"), algs + listed.get(same.get(k), []), [k] + ([same[k]] if k in same else []), "scdb")
                   for k, algs in listed.items() if k not in same.values()], 5)
    last = _page(raw, "5x5_L2E")
    for p in last:
        five.append(_case(f"edges-{p['name'].split()[1]}", 5, "edges", "", p["name"].replace("L2E", "Edges"), p["algs"], [p["name"]], "scdb"))
    _edge_groups(five, 5)

    six, seen = [], {}
    for p in _page(raw, "6x6_6x6L2C"):
        c = _case("x", 6, "centres", "", _NICE.get(p["name"], p["name"]), p["algs"], source="scdb")
        s = play(c["setup"], 6)
        key = "".join(row for f in "UF" for row in _grid(s, 6, f))
        if key in seen:
            seen[key]["also"].append(c["name"])
            continue
        seen[key] = c
        six.append(c)
    six = _numbered(_sized(six, 6))
    wing = {"Wing Parity": ("Outer wings flipped", "One edge"), "Middle Parity": ("Inner wings flipped", "One edge"), "Swap single piece": ("One piece each", "Both edges")}
    pages = {p["name"]: p["algs"] for p in _page(raw, "6x6_6x6L2E")}
    for name, (ours, group) in wing.items():
        six.append(_case("edges-" + slug(ours), 6, "edges", group, ours, pages[name], [name], "scdb"))
    six += _oll(6, raw)
    six.append(_case(swap["id"], 6, "pll", swap["group"], swap["name"], [lift(a["alg"], 4, 6) for a in swap["algs"]], swap["also"], "scdb"))

    seven = [_case(c["id"], 7, "centres", c["group"], c["name"], [lift(a["alg"], 5, 7) for a in c["algs"]], source="scdb", clue=c["clue"]) for c in five if c["set"] == "centres"]
    for p in last:
        n = p["name"].split()[1]
        seven.append(_case(f"edges-{n}", 7, "edges", "", f"Edges {n}", [lift(a, 5, 7) for a in p["algs"]], source="scdb"))
    _edge_groups(seven, 7)
    for name, ours in (("Wing Parity", "Outer wings flipped"), ("Middle Parity", "Inner wings flipped")):
        seven.append(_case("edges-" + slug(ours), 7, "edges", "One edge", ours, pages[name], [name], "scdb"))
    for cases, n in ((five, 5), (six, 6), (seven, 7)):
        _other_hand(cases, n)
    _second_way(five, seven)
    return {"source": "speedcubedb.com", "four": four, "five": five, "six": six, "seven": seven}


# ---- the other hand: listed algs seen in a mirror, done backwards, or both, when that solves a listed case too
def mirrored(alg: str) -> str:
    """The same alg for the other hand. M turns the same way in a mirror."""
    out = []
    for t in alg.split():
        layers, side, wide, two, back = re.fullmatch(r"(\d*)([A-Za-z])(w?)(2?)('?)", t).groups()
        out.append(f"{layers}{side.translate(str.maketrans('LR', 'RL'))}{wide}{two}" + ("" if two or (back != "") == (side not in "Mx") else "'"))
    return " ".join(out)


def _other_hand(cases: list[dict], n: int) -> None:
    """Adds to every case of centres and edges the shortest alg for the left hand, and one that is as short as the listed ones.
    They come last, and `was` says how many algs there were before (app/alg_moves.py)."""
    for kind in ("centres", "edges"):
        mine = [c for c in cases if c["set"] == kind]
        ids = [i for (i,) in nxn.pieces(n)["centre"]] if kind == "centres" else range(6 * n * n)
        look = lambda s: min("".join(map((play(b, n, s) if b else s).__getitem__, ids)) for b in BEFORE[kind])
        case_of, more = {look(play(c["setup"], n)): c for c in mine}, {}
        for c in mine:
            for a in c["algs"]:
                back = invert(a["alg"], n)
                for alg in (mirrored(a["alg"]), back, mirrored(back)):
                    to = case_of.get(look(play(invert(alg, n), n)))
                    turn = to and fits(play(to["setup"], n), alg, n, kind)
                    if turn and alg not in [x["alg"] for x in to["algs"]]:
                        more.setdefault(to["id"], {})[alg] = {"alg": alg, "turn": turn[0], "last": turn[1], "moves": nxn.length(alg, n), "shortest": False, "from": "app"}
        for c in mine:
            found = sorted(more.get(c["id"], {}).values(), key=lambda a: (a["moves"], a["alg"]))
            left = lambda a: "L" in a["alg"] and "R" not in a["alg"]
            new = [] if any(map(left, c["algs"])) else [a for a in found if left(a)][:1] or [a for a in found if "L" in a["alg"].split()[0]][:1]
            new += [a for a in found if a not in new and a["moves"] <= min(x["moves"] for x in c["algs"])][:1]
            if new:
                c["was"] = len(c["algs"])
                c["algs"] += new


# ---- a second way for the last edges that have only one
def _flips(c: dict, n: int, longest: int = 5) -> list[str]:
    """Algs for the last edges of the 5x5 made of one wide turn, up to `longest` outer turns of R, U and F, and the wide
    turn back. The shortest of them, the easiest to turn first."""
    wide, start = "Rw'", play(c["setup"], n)
    back, found = invert(wide, n), []

    def go(path, states):
        if path and any(nxn.reduced(play(back, n, s), n) for s in states):
            found.append(" ".join([wide, *path, back]))
            return
        if len(path) < longest:
            for f in "RUF":
                if not path or path[-1][0] != f:
                    for m in ("", "'", "2"):
                        go([*path, f + m], [play(f + m, n, s) for s in states])
    go([], [play(wide, n, play(x, n, start) if x else start) for x in BEFORE["edges"]])
    return sorted(found, key=lambda a: (nxn.length(a, n), cost(a), a))


def _second_way(five: list[dict], seven: list[dict]) -> None:
    """Appends one alg to each case of the last edges with a single alg: found on the 5x5, and on the 7x7 the same turns."""
    for c in [c for c in five if c["set"] == "edges" and len(c["algs"]) == 1]:
        alg = next(a for a in _flips(c, 5) if a != c["algs"][0]["alg"])
        for cases, n, text in ((five, 5, alg), (seven, 7, lift(alg, 5, 7))):
            to = next(x for x in cases if x["id"] == c["id"])
            turn = fits(play(to["setup"], n), text, n, "edges")
            assert turn, (to["id"], text)
            to["algs"].append({"alg": text, "turn": turn[0], "last": turn[1], "moves": nxn.length(text, n), "shortest": False, "from": "app"})


def _edge_groups(cases: list[dict], n: int) -> None:
    for c in cases:
        if c["set"] == "edges":
            c["group"] = "One edge" if "the edge is done" in c["clue"] else "Both edges"


@lru_cache(None)
def load() -> dict:
    from .paths import bundle_root
    return json.loads((bundle_root() / "data" / "big_cases.json").read_text("utf-8"))


@lru_cache(None)
def _fixed(event: str) -> dict[str, dict]:
    return {c["id"]: c for c in load()[event]}


def by_id(event: str) -> dict[str, dict]:
    """Every case of the library, and the ones you made yourself."""
    return own_puzzles.with_own(event, _fixed(event))


def check(event: str, cid: str, alg: str) -> dict | None:
    """The turns an alg of your own needs, or None when it does not do the case."""
    n, c = EVENTS[event], by_id(event)[cid]
    if c["set"] == own_puzzles.SET:
        return own_puzzles.check(event, c, alg)
    t = fits(play(c["setup"], n), alg, n, c["set"])
    return None if t is None else {"turn": t[0], "last": t[1], "moves": nxn.length(alg, n)}


def drill(event: str, cid: str, rng) -> dict:
    """Moves that lead from a solved cube, yellow on top and green in front, to this case. Not always the same ones."""
    n, c = EVENTS[event], by_id(event)[cid]
    if c["set"] == own_puzzles.SET:
        return own_puzzles.drill(event, c, rng)
    a = rng.choice(c["algs"])
    return {"case": cid, "scramble": invert(f"{a['turn']} {a['alg']} {a['last']}", n)}


if __name__ == "__main__":
    from . import parity_join
    data = parity_join.add(build())
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    for e in EVENTS:
        print(e, len(data[e]), "cases,", sum(len(c["algs"]) for c in data[e]), "algs", file=sys.stderr)
