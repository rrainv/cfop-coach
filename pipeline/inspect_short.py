"""Inspection for the two shortest events: every start within one move of the shortest, and the case that each one leaves.

A start is the V or the layer of the Pyraminx, or the first side or layer of the 2x2. What follows it is taken from the
library, and every alg that is shown has been played on the simulator here. Nothing is stored."""
from __future__ import annotations

import random
import re
from functools import lru_cache
from itertools import product
from operator import itemgetter

from . import pyra, two, two_cases
from . import pyra_cases as pc
from .cube import parse_moves

METHODS = {"pyra": ("v", "layer"), "two": ("ortega", "cll", "eg")}
MOST_TYPED = 16


class Problem(ValueError):
    """Why a start that was typed cannot be used, in plain words."""


# ---------------- Pyraminx ----------------
# a puzzle as 36 letters, side after side, so that any run of moves or a new hold is one pick of the letters
_PSIDES = "FLRD"
_PLABELS = "".join(chr(0x100 + i) for i in range(36))


def _pflat(sides: dict) -> str:
    return "".join(sides[f] for f in _PSIDES)


def _pfaces(s: str) -> dict:
    return {f: s[9 * i:9 * i + 9] for i, f in enumerate(_PSIDES)}


def _pick(labelled: str):
    return itemgetter(*[_PLABELS.index(x) for x in labelled])


@lru_cache(4096)
def _pmoves(moves: str):
    return _pick(_pflat(pyra.after(_pfaces(_PLABELS), moves)))


def _turned(s: str, moves: str) -> str:
    return "".join(_pmoves(moves)(s))


@lru_cache(None)
def _hold(corner: str, edge: str):
    """The pick that brings this corner to the top and this edge to the front of the bottom."""
    return _pick(_pflat(pc.held(_pfaces(_PLABELS), corner, edge)))


@lru_cache(None)
def _read(s: str) -> tuple:
    """Edges, corners and tips of a puzzle."""
    return pyra._read(pyra._plain(_pfaces(s)))


@lru_cache(None)
def _last_edges() -> dict:
    """(edges, corners) -> the case of the last edges, for every turn of the top and every way the colours can go round."""
    out = {}
    for c in pc.load()["cases"]:
        if c["set"] in ("l3e", "l4e"):
            s = pc._state_of(pc.at(c["setup"]))
            for _ in range(3):
                for u in pc.SPIN:
                    out[pyra._read(pyra.play(u, s))[:2]] = c["id"]
                s = pc._recolour(s)
    return out


@lru_cache(None)
def _pfits(at: tuple, cid: str, alg: str) -> tuple | None:
    try:
        return pc.fits(pc._state_of(at), alg, pc.by_id()[cid])
    except ValueError:
        return None


@lru_cache(None)
def _goal(kind: str) -> tuple[bytearray, dict]:
    """A mark for every position that has a V (or a layer), and for its edges which corners it is done around."""
    mark, ends = bytearray(pyra.SIZE), pyra._ends(kind)
    for e, sets in ends.items():
        for _, corners in sets:
            for a in corners:
                mark[e * 81 + a] = 1
    return mark, ends


def _search(at: int, kind: str) -> list[tuple[str, str, str]]:
    """The same starts as pyra.starts with one move to spare, several times as fast: (moves, corner, open edge)."""
    mark, ends = _goal(kind)
    edges, corners = pyra._tables()
    seen = bytearray(pyra.SIZE)
    seen[at] = 1
    front, had, out, depth, until = [(at, ())], set(), [], 0, 9
    turns = [(t, edges[t], corners[t]) for t in range(8)]
    after = [[x for x in turns if x[0] // 2 != c] for c in range(5)]
    while front and depth <= until:
        for n, path in front:
            if not mark[n]:
                continue
            for (corner, open_edge), ok in ends[n // 81]:
                if n % 81 not in ok or (path, corner) in had:
                    continue
                first = (path[:-1], corner) not in had                       # not there a move ago already
                had.add((path, corner))
                if first:
                    out.append((" ".join(pyra.TURNS[t] for t in path), corner, open_edge))
                    until = min(until, depth + 1)
        new = []
        if depth < until:
            add, last = new.append, depth + 1 == until                        # the last level is only looked at
            for n, path in front:
                e, a = divmod(n, 81)
                for t, eg, ag in after[path[-1] // 2 if path else 4]:
                    m = eg[e] * 81 + ag[a]
                    if not seen[m]:
                        seen[m] = 1
                        if not last or mark[m]:
                            add((m, path + (t,)))
        front, depth = new, depth + 1
    return out


def _colour_across(s: str, corner: str) -> str:
    sides = pyra.state(_pfaces(s))
    return pc.NAME[next(iter(set("GRBY") - {sides[k] for k in pyra.SLOTS[corner]}))]


def _pyra_entry(net: str, alg: str, corner: str, open_edge: str, algs: dict) -> dict:
    end = _turned(net, alg)
    e, a, _ = _read(end)
    held, case = end, {"case": None, "name": "Solved", "turn": "", "alg": "", "last": ""}
    if pyra._far()[e * 81 + a] <= 1:                                         # nothing, or one turn: no case to name
        if e * 81 + a:
            case.update(name="One turn", last=next(t for t in pyra.TURNS if _read(_turned(end, t))[:2] == (0, 0)))
    else:
        held = "".join(_hold(corner, open_edge)(end))
        at = _read(held)[:2]
        cid = _last_edges()[at]
        mine = algs.get(cid)
        got = _pfits(at, cid, mine) if mine else None
        use = mine if got else pc.by_id()[cid]["algs"][0]["alg"]
        turn, last = got or _pfits(at, cid, use)
        case = {"case": cid, "name": pc.by_id()[cid]["name"], "turn": turn, "alg": use, "last": last}
    # every start and alg shown is played here: all but the tips is solved, and the tips do the rest
    done = _turned(held, pc.join(case["turn"], case["alg"], case["last"]))
    e, a, tips = _read(done)
    tips = pyra._tips(tips)
    final = _turned(done, tips)
    if e or a or any(len(set(v)) != 1 for v in _pfaces(final).values()):
        raise AssertionError(f"{alg} and {case['alg']} do not solve the puzzle")
    moves = pyra.length(alg)
    rest = sum(pyra.length(case[k]) for k in ("turn", "alg", "last"))
    s = pyra.state(_pfaces(held))
    top = case["case"] is None or pc.by_id()[case["case"]]["set"] in ("turn", "base")
    hold = {"bottom": _colour_across(held, "U"), "front": pc.NAME[s[pyra.AT["U" if top else "L"], pyra._N["F"]]]}
    return {"start": alg, "over": "", "moves": moves, "colour": _colour_across(end, corner), **case, **hold, "tips": tips,
            "held": _pfaces(held), "end": _pfaces(end), "then": None, "after": rest, "total": moves + rest}


def _open(corner: str) -> str:
    return next(e for e in pyra.EDGES if corner not in e)


def _pyra_starts(net: str, kind: str, algs: dict) -> list[dict]:
    e, a, _ = _read(net)
    seen, out = set(), []
    for alg, corner, open_edge in _search(e * 81 + a, kind):
        if (alg, corner) not in seen:                                        # a whole layer counts as three Vs
            seen.add((alg, corner))
            out.append(_pyra_entry(net, alg, corner, open_edge or _open(corner), algs))
    return out


def _pyra_typed(net: str, kind: str, text: str, algs: dict) -> dict:
    try:
        moves = " ".join(pyra.parse(text))
    except ValueError as e:
        raise Problem(str(e))
    if len(moves.split()) > MOST_TYPED:
        raise Problem("That is too long for a start.")
    done = pyra.done(_pfaces(_turned(net, moves)), kind)
    if not done:
        raise Problem("There is no V after these moves." if kind == "v" else "There is no finished layer after these moves.")
    return min((_pyra_entry(net, moves, c, e or _open(c), algs) for c, e in dict(done).items()), key=lambda x: x["total"])


# ---------------- 2x2 ----------------
# a cube as 24 letters, side after side, so that a turn is one pick of the letters
_SIDES = "UDFBRL"
_LABELS = "ABCDEFGHIJKLMNOPQRSTUVWX"
ONE = [f + k for f in "UDFBRL" for k in ("", "2", "'")]
SPIN, WHOLE = ("", "U", "U2", "U'"), ("", "y", "y2", "y'")
DOWN = ("", "D", "D2", "D'")


def _flat(faces: dict) -> str:
    return "".join(faces[f] for f in _SIDES)


def _faces(s: str) -> dict:
    return {f: s[4 * i:4 * i + 4] for i, f in enumerate(_SIDES)}


@lru_cache(20000)
def _perm(moves: str):
    labels = {f: _LABELS[4 * i:4 * i + 4] for i, f in enumerate(_SIDES)}
    return itemgetter(*[_LABELS.index(x) for x in _flat(two._faces(two.play(labels, moves)))])


def _apply(s: str, moves: str) -> str:
    return "".join(_perm(moves)(s))


def _count(moves: str) -> int:
    """Turns of a side. Turns of the whole cube cost nothing."""
    return sum(m[0] not in "xyz" for m in moves.split())


def _solved(s: str) -> bool:
    return all(s[i] == s[i + 1] == s[i + 2] == s[i + 3] for i in range(0, 24, 4))


def _topped(s: str) -> bool:
    return s[0] == s[1] == s[2] == s[3] and s[4] == s[5] == s[6] == s[7]


def _join(*parts: str) -> str:
    return " ".join(p for p in parts if p)


@lru_cache(None)
def _choices(kind: str) -> tuple[list, list]:
    """The turns that may come before and after an alg, cheapest first, each with its number of turns."""
    if kind == "bars":
        befores = [_join(*p) for p in product(("", "x2"), WHOLE, SPIN, DOWN)]
        afters = [_join(*p) for p in product(SPIN, DOWN)]
    else:
        befores = [_join(*p) for p in product(WHOLE, SPIN)]
        afters = [""] if kind == "top" else ["", *ONE]
    ranked = lambda words: sorted(((w, _count(w), _perm(w)) for w in words), key=itemgetter(1))
    return ranked(befores), ranked(afters)


@lru_cache(20000)
def _fit(s: str, alg: str, kind: str) -> tuple[str, str] | None:
    """The cheapest turns before the alg and the turn after it: for a top until it is one colour, else until solved."""
    befores, afters = _choices(kind)
    run, goal = _perm(alg), _topped if kind == "top" else _solved
    best, cost = None, 99
    for before, first, turn in befores:
        if first >= cost:
            break
        end = "".join(run("".join(turn(s))))
        for after, then, go in afters:
            if first + then >= cost:
                break
            if goal("".join(go(end))):
                best, cost = (before, after), first + then
                break
    return best


def _step(s: str, cid: str, algs: dict) -> dict:
    """One case of the library on this cube, with its finished side at the bottom."""
    c = two_cases.by_id()[cid]
    kind = {"top": "top", "bars": "bars"}.get(c["kind"], "one")
    mine, got = algs.get(cid), None
    if mine:
        try:
            got = _fit(s, mine, kind)
        except ValueError:
            got = None
    alg = mine if got else c["algs"][0]["alg"]
    got = got or _fit(s, alg, kind)
    if not got:
        raise AssertionError(f"{alg} does not fit {cid}")
    before, after = got
    name = c["name"] if c.get("set") == "ortega" else f"{two_cases.SETS[c['set']][0].replace('EG', 'EG-')} {c['name']}"
    return {"case": cid, "name": name, "turn": before, "alg": alg, "last": after, "cost": _count(_join(before, alg, after))}


def _one_turn(s: str) -> str | None:
    if _solved(s):
        return ""
    return next((m for m in ONE if _solved(_apply(s, m))), None)


def _follow(s: str, method: str, algs: dict) -> dict:
    """What comes after the first side, on a cube that has it at the bottom."""
    faces = _faces(s)
    done = {"case": None, "name": "Solved", "turn": "", "alg": "", "last": "", "then": None}
    first = None
    if method == "ortega":
        shape = two.shape(faces)
        if shape:
            first = _step(s, shape, algs)
            s = _apply(s, _join(first["turn"], first["alg"]))
            faces = _faces(s)
    last = _one_turn(s)
    if last is not None:
        then = {**done, "name": "One turn" if last else "Solved", "last": last, "cost": _count(last)}
    elif len(set(faces["U"])) == 1:
        then = _step(s, two.layers_of(two.layer(faces, 0), two.layer(faces, 1)), algs)
    else:
        kind = {"solved": "cll", "bar": "eg1", "none": "eg2"}[two.layer(faces, 1)]
        then = _step(s, two_cases._tops()[kind, two_cases.top_key(faces)], algs)
    if first:
        return {**first, "then": then, "after": first["cost"] + then["cost"]}
    return {**then, "then": None, "after": then["cost"]}


@lru_cache(None)
def _marks() -> tuple:
    """For every side: its four stickers, and the four pairs beside it that have to match for a whole layer."""
    out = []
    for i, side in enumerate(_SIDES):
        where = _apply(_LABELS, two._OVER[side]) if two._OVER[side] else _LABELS   # which sticker lies where once it is down
        pairs = [tuple(_LABELS.index(where[4 * _SIDES.index(f) + k]) for k in (2, 3)) for f in "FRBL"]
        out.append((side, 4 * i, pairs))
    return tuple(out)


def _done_sides(s: str, method: str) -> list[str]:
    """The sides that are one colour. For CLL the layer has to be right all around as well."""
    out = []
    for side, i, pairs in _marks():
        if s[i] == s[i + 1] == s[i + 2] == s[i + 3] and (method != "cll" or all(s[a] == s[b] for a, b in pairs)):
            out.append(side)
    return out


def _down(s: str, side: str) -> str:
    return _apply(s, two._OVER[side]) if two._OVER[side] else s


def _two_entry(start: str, s: str, side: str, method: str, algs: dict) -> dict:
    """``s`` is the cube after the start, and ``side`` where its finished side is."""
    over = two._OVER[side]
    down = _down(s, side)
    follow = _follow(down, method, algs)
    moves, rest = _count(start), follow.pop("after")
    follow.pop("cost", None)
    end = down
    for step in (follow, follow["then"]):
        if step:
            end = _apply(end, _join(step["turn"], step["alg"], step["last"]))
    if not _solved(end):
        raise AssertionError(f"{start} {over} does not lead to a solved cube")
    return {"start": start, "over": over, "end": _faces(s), "moves": moves, "colour": {"W": "white", "Y": "yellow", "G": "green", "B": "blue", "R": "red", "O": "orange"}[down[4]],
            **follow, "after": rest, "total": moves + rest}


def _two_starts(s: str, method: str, algs: dict) -> list[dict]:
    """Every first side (for CLL: layer) within one move of the shortest, each position once."""
    moves = [(m, _perm(m)) for m in two.TURNS]
    front, seen, had, out, depth, until = [(s, ())], {s}, set(), [], 0, 9
    while front and depth <= until:
        for t, path in front:
            for side in _done_sides(t, method):
                first = (path[:-1], side) not in had                          # not there a move ago already
                had.add((path, side))
                if first:
                    out.append(_two_entry(" ".join(path), t, side, method, algs))
                    until = min(until, depth + 1)
        new = []
        if depth < until:
            last = depth + 1 == until                                         # the last level is only looked at
            for t, path in front:
                for m, go in moves:
                    if path and path[-1][0] == m[0]:
                        continue
                    u = "".join(go(t))
                    if u not in seen:
                        seen.add(u)
                        if not last or _done_sides(u, method):
                            new.append((u, path + (m,)))
        front, depth = new, depth + 1
    return out


def _two_typed(s: str, method: str, text: str, algs: dict) -> dict:
    words = str(text).replace("’", "'").split()
    if any(not re.fullmatch(r"[UDFBRLxyz](2'|2|')?", w) for w in words):
        raise Problem("A start has only turns of the six sides, and x, y and z for the whole cube.")
    if len(words) > MOST_TYPED:
        raise Problem("That is too long for a start.")
    moves = " ".join(w.replace("2'", "2") for w in words)
    t = _apply(s, moves)
    found = [_two_entry(moves, t, side, method, algs) for side in _done_sides(t, method)]
    if not found:
        raise Problem("There is no finished first layer after these moves." if method == "cll" else "No side has only one colour after these moves.")
    return min(found, key=lambda x: x["total"])


# ---------------- both ----------------
def _ids(entry: dict) -> list[str]:
    return [x["case"] for x in (entry, entry["then"]) if x and x["case"]]


def analyse(event: str, method: str, scramble: str = "", text: str = "", algs: dict | None = None,
            known: list | None = None, rng: random.Random | None = None) -> dict:
    """The starts of a scramble, shortest solve first. ``algs``: {case: the alg you use}. ``known``: only these cases count."""
    if method not in METHODS.get(event, ()):
        raise KeyError(method)
    algs, rng = algs or {}, rng or random.Random()
    if event == "pyra":
        scramble = scramble or pyra.scramble(rng)
        words = pyra.parse(scramble)
        sides = pyra.net(scramble)
        net = _pflat(sides)
        out = {"scramble": scramble, "tips": sum(m[0] in "ulrb" for m in words), "net": sides}
        starts = _pyra_starts(net, method, algs)
        mine = _pyra_typed(net, method, text, algs) if text.strip() else None
    else:
        scramble = scramble or two.scramble(rng)
        if any(not re.fullmatch(r"[UDFBRL](2'|2|')?", w) for w in scramble.split()):
            raise ValueError(scramble)
        s = _flat(two.net(f"z2 {scramble}"))
        out = {"scramble": scramble, "tips": 0, "net": _faces(s)}
        starts = _two_starts(s, method, algs)
        mine = _two_typed(s, method, text, algs) if text.strip() else None
    for e in [*starts, *([mine] if mine else [])]:
        e["known"] = known is None or all(c in known for c in _ids(e))
    starts.sort(key=lambda e: (e["total"], e["moves"], e["start"]))
    counted = [e for e in starts if e["known"]]
    best = min((e["total"] for e in counted or starts), default=None)
    return {**out, "event": event, "method": method, "starts": starts, "mine": mine, "best": best, "none_known": not counted and bool(starts)}
