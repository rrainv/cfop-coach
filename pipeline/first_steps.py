"""The solver for the first steps: the shortest ways to put each F2L pair in from any point, the crosses before that,
EOCross from the scramble and the two Roux blocks.

A pair is searched with turns of R, U, F and L, as they are or after one turn of the whole cube (y, y2 or y'), with the
cross of the chosen colour at the bottom. The cross and the pairs already in must be there again at the end. The search
deepens one move at a time, cut short by the distances of xcross.py and by a small table of all positions a few moves from
the end. Every way is played on the simulator before it is given out."""
from __future__ import annotations

import threading
import time
from functools import lru_cache
from typing import Callable

from . import cross, cross_colours, eo, handcost, roux, solve_split, xcross
from .cube import Cube, parse_moves

SLOTS = ("FR", "FL", "BL", "BR")
COLOURS = ("white", "yellow", "green", "blue", "red", "orange")
FRAMES = ("", "y", "y'", "y2")
TURNS = [cross.MOVES.index(f + t) for f in "RUFL" for t in ("", "2", "'")]
NEAR = 4                      # moves from the end that are looked up instead of searched
WANT = 3                      # ways shown for a slot
LONGEST = 16
_DOWN = (0, -1, 0)
_NORMAL = {"F": (0, 0, 1), "R": (1, 0, 0), "B": (0, 0, -1), "L": (-1, 0, 0)}
_SIDES = ("F", "R", "B", "L")                         # the order of the cross edges: DF, DR, DB, DL
_TO_BOTTOM = {"D": "", "U": "z2", "F": "x'", "B": "x", "R": "z", "L": "z'"}
_FACES = "".join(m[0] for m in cross.MOVES)
_SKIP = {("D", "U"), ("R", "L"), ("B", "F")}
_NEXT = {last: [i for i in TURNS if _FACES[i] != last and (last, _FACES[i]) not in _SKIP] for last in ("", *"RUFL")}


# ---------------- where things are ----------------
def _loc_c(loc: tuple, turn: str) -> int:
    return xcross._CIDX[cross._move_loc(loc, turn) if turn else loc]


def _loc_e(loc: tuple, turn: str) -> int:
    return cross._IDX[cross._move_loc(loc, turn) if turn else loc]


def _frame_of(slot: str) -> str:
    return xcross._TURN[slot]                         # the turn of the whole cube that brings this slot to the front right


def _back(turn: str) -> str:
    return {"": "", "y": "y'", "y'": "y", "y2": "y2"}[turn]


# for each slot: its home stickers (the corner's bottom one, the edge's one on the face the FR table follows), and the face
# whose centre colour the edge sticker has
_HOME_C, _HOME_E, _EDGE_FACE, _RC, _RE, _ORDER = {}, {}, {}, {}, {}, {}
for _s in SLOTS:
    _t = _frame_of(_s)
    _corner = cross._move_loc(((1, -1, 1), _DOWN), _back(_t)) if _t else ((1, -1, 1), _DOWN)
    _edge = cross._move_loc(((1, 0, 1), (0, 0, 1)), _back(_t)) if _t else ((1, 0, 1), (0, 0, 1))
    _HOME_C[_s], _HOME_E[_s] = _corner, _edge
    _EDGE_FACE[_s] = next(f for f, n in _NORMAL.items() if n == _edge[1])
    _RC[_s] = [_loc_c(loc, _t) for loc in xcross._CORNER_LOCS]
    _RE[_s] = [_loc_e(loc, _t) for loc in cross._EDGE_LOCS]
    _there = [_RE[_s][h] for h in cross._SOLVED]      # where each cross home goes
    _ORDER[_s] = [_there.index(h) for h in cross._SOLVED]
_GOAL_CROSS = tuple(cross._SOLVED)


def _read(cube: Cube) -> tuple[tuple, dict]:
    """(the four cross stickers, {slot: (corner, edge)}) of a cube with the cross colour at the bottom."""
    at: dict = {}
    for p, n, c in cube.stickers:
        at.setdefault(p, {})[n] = c
    centre = {n: c for p, m in at.items() if sum(map(abs, p)) == 1 for n, c in m.items()}
    down = centre[_DOWN]
    where = {frozenset(m.values()): (p, m) for p, m in at.items() if sum(map(abs, p)) > 1}

    def find(colours: set, colour: str) -> tuple:
        p, m = where[frozenset(colours)]
        return p, next(n for n, c in m.items() if c == colour)

    xs = tuple(cross._IDX[find({down, centre[_NORMAL[f]]}, down)] for f in _SIDES)
    pairs = {}
    for s in SLOTS:
        a, b = (centre[_NORMAL[f]] for f in s)
        pairs[s] = (xcross._CIDX[find({down, a, b}, down)], cross._IDX[find({a, b}, centre[_NORMAL[_EDGE_FACE[s]]])])
    return xs, pairs


def _at_home(xs: tuple, pair: tuple, slot: str) -> bool:
    return pair == (xcross._CIDX[_HOME_C[slot]], cross._IDX[_HOME_E[slot]])


def bottomed(cube: Cube, colour: str) -> tuple[str, Cube]:
    """The turn of the whole cube that brings this colour's centre to the bottom, and the cube after it."""
    centre = {c: n for p, n, c in cube.stickers if p == n}[cross_colours.COLOURS[colour]]
    face = next(f for f, n in {**_NORMAL, "U": (0, 1, 0), "D": _DOWN}.items() if n == centre)
    turn = _TO_BOTTOM[face]
    return turn, cube.apply(turn) if turn else cube


# ---------------- the search ----------------
def _pack(state: tuple) -> int:
    n = 0
    for v in state:
        n = n * 24 + v
    return n


@lru_cache(maxsize=None)
def _near_end(tracked: tuple) -> dict:
    """Every position at most NEAR moves from the cross and these pairs home: packed state to its distance."""
    start = (*_GOAL_CROSS, *(v for s in tracked for v in (xcross._CIDX[_HOME_C[s]], cross._IDX[_HOME_E[s]])))
    tables = [(xcross._C[i], xcross._E[i]) for i in TURNS]
    corner = [k >= 4 and (k - 4) % 2 == 0 for k in range(len(start))]
    seen, front = {_pack(start): 0}, [start]
    for depth in range(1, NEAR + 1):
        later = []
        for state in front:
            for ct, et in tables:
                new = tuple(ct[v] if c else et[v] for v, c in zip(state, corner))
                key = _pack(new)
                if key not in seen:
                    seen[key] = depth
                    later.append(new)
        front = later
    return seen


_ready = threading.Event()              # the larger tables of xcross.py are there
_warming = threading.Lock()


def warm() -> None:
    """Build or read the tables. The first time on a computer this takes several seconds."""
    with _warming:
        xcross.warm()
        _ready.set()


def warm_behind() -> None:
    if not _ready.is_set() and not _warming.locked():
        threading.Thread(target=warm, daemon=True).start()


class _Stopped(Exception):
    pass


class _Slot:
    """The search for one target pair in one frame."""

    def __init__(self, xs: tuple, pairs: dict, target: str, kept: tuple):
        self.tracked = tuple(s for s in SLOTS if s == target or s in kept)
        self.start = (*xs, *(v for s in self.tracked for v in pairs[s]))
        # until the larger tables are there the search goes with the cross alone, slower but no less exact
        self.near, self.far = (xcross._table("near"), xcross._table("far")) if _ready.is_set() else (None, None)
        self.cross = cross._table()
        self.end = _near_end(self.tracked)
        self.maps = [(4 + 2 * k, _RC[s], _RE[s], _ORDER[s]) for k, s in enumerate(self.tracked)]

    def bound(self, st: tuple) -> int:
        h = self.cross[st[0] * 13824 + st[1] * 576 + st[2] * 24 + st[3]]
        near, far = self.near, self.far
        if near is None:
            return h
        for at, rc, re, (a, b, c, d) in self.maps:
            k = rc[st[at]] * 13824 + re[st[at + 1]] * 576
            v = near[k + re[st[a]] * 24 + re[st[b]]]
            if v > h:
                h = v
            v = far[k + re[st[c]] * 24 + re[st[d]]]
            if v > h:
                h = v
        return h

    def find(self, length: int, cap: int, out: list, clock: Callable[[], None]) -> None:
        """Add to ``out`` the move lists of exactly this many turns that end at the goal and not before."""
        end, bound, corner = self.end, self.bound, [k >= 4 and (k - 4) % 2 == 0 for k in range(len(self.start))]
        tables = [(xcross._C[i], xcross._E[i]) for i in range(len(cross.MOVES))]
        path: list = []
        ticks = 0

        def go(state, left, last):
            nonlocal ticks
            ticks += 1
            if not ticks & 127:
                clock()
            after = left - 1
            for i in _NEXT[last]:
                ct, et = tables[i]
                new = tuple([ct[v] if c else et[v] for v, c in zip(state, corner)])
                if after <= NEAR:
                    d = end.get(_pack(new))
                    if d is None or d > after or (not d and after):
                        continue
                elif bound(new) > after:
                    continue
                path.append(i)
                if after:
                    go(new, after, _FACES[i])
                else:
                    out.append(" ".join(cross.MOVES[k] for k in path))
                path.pop()
                if len(out) >= cap:
                    return

        clock()
        if length:
            go(self.start, length, "")


# ---------------- how a way is written ----------------
_WIDE = ((("L", "F", "L'"), ("r", "U", "r'")), (("L", "F'", "L'"), ("r", "U'", "r'")), (("L", "F2", "L'"), ("r", "U2", "r'")),
         (("R'", "F'", "R"), ("l'", "U'", "l")), (("R'", "F", "R"), ("l'", "U", "l")), (("R'", "F2", "R"), ("l'", "U2", "l")))
_AS_D = {("y'", "U"): "d", ("y", "U'"): "d'", ("y2", "U2"): "d2"}


def _forms(moves: list[str]) -> list[str]:
    """The same turns as people may write them: with wide turns, and a y with the U after it as d."""
    seen = [list(moves)]
    for old, new in _WIDE:
        for m in list(seen):
            for i in range(len(m) - len(old) + 1):
                if tuple(m[i:i + len(old)]) == old:
                    seen.append(m[:i] + list(new) + m[i + len(old):])
                    break
    for m in list(seen):
        if len(m) > 1 and tuple(m[:2]) in _AS_D:
            seen.append([_AS_D[tuple(m[:2])], *m[2:]])
    return [" ".join(m) for m in seen]


def count(way: str) -> int:
    return sum(m[0] not in "xyz" for m in way.split())


def _joined(*parts: str) -> str:
    return " ".join(p for p in parts if p)


# ---------------- the state of the solve ----------------
def start_cube(scramble: list[str], done: list[str]) -> Cube:
    """The cube as scrambled with white on top and green in front, then the moves done."""
    return Cube.solved().apply(["z2", *scramble, *done])


def progress(cube: Cube, colour: str) -> tuple[bool, list[str]]:
    """(whether the cross of this colour is done, the names of the pairs that are in)."""
    col = solve_split.Colour(cross_colours.COLOURS[colour])
    home = solve_split._home(cube)
    return col.crossed(home), [solve_split.pair_name(s) for s in col.done(home)] if col.crossed(home) else []


def _slot_colours(cube: Cube) -> dict:
    """{slot: the pair's name} for a cube with the cross colour at the bottom."""
    centre = {n: c for p, n, c in cube.stickers if p == n}
    return {s: solve_split.pair_name(frozenset(centre[_NORMAL[f]] for f in s)) for s in SLOTS}


def pair_ways(cube: Cube, colour: str, seconds: float = 2.0, stop: Callable[[], bool] = lambda: False) -> dict:
    """For a cube with the cross of ``colour`` done: {done: pair names, slots: [...]}, each open slot with its ways.

    A way is what is to be done from this cube, turns of the whole cube included. ``complete`` is False when the time
    ran out: ``length`` is then None if nothing was found, and ``searched`` says no way has that many moves or fewer."""
    turn, held = bottomed(cube, colour)
    warm_behind()
    frames = {f: _read(held.apply(f) if f else held) for f in FRAMES}
    xs, pairs = frames[""]
    names = _slot_colours(held)
    inside = [s for s in SLOTS if _at_home(xs, pairs[s], s)]
    open_ = [s for s in SLOTS if s not in inside]
    deadline = time.monotonic() + seconds
    result = []
    for n, slot in enumerate(open_):
        # the slot's place moves with the turn of the whole cube
        def moved(s, f):
            return next(t for t in SLOTS if _HOME_C[t] == cross._move_loc(_HOME_C[s], f)) if f else s

        searches = {f: _Slot(frames[f][0], frames[f][1], moved(slot, f), tuple(moved(s, f) for s in inside)) for f in FRAMES}
        until = time.monotonic() + max(0.05, (deadline - time.monotonic()) / (len(open_) - n))

        def clock():
            if time.monotonic() > until or stop():
                raise _Stopped

        found: dict = {}                               # the turns as sides only -> the way to write them
        length = min(s.bound(s.start) for s in searches.values())
        shortest, searched, complete = None, length - 1, True
        while length <= LONGEST and (shortest is None or (len(found) < WANT and length <= shortest + 2)):
            batch: list = []
            try:
                for f, search in searches.items():
                    got: list = []
                    try:
                        search.find(length, 40, got, clock)
                    finally:
                        batch += [_joined(f, m).split() for m in got]
            except _Stopped:
                complete = False
            for moves in batch:
                key = tuple(cross_colours.sides_only(" ".join(moves)))
                best = min(_forms(moves), key=handcost.cost)
                if key not in found or handcost.cost(best) < handcost.cost(found[key]):
                    found[key] = best
            if found and shortest is None:
                shortest = length
            if not complete:
                break
            searched = length
            length += 1
        ways = sorted(found.values(), key=lambda w: (count(w), handcost.cost(w), w))[:WANT]
        checked = [_checked(cube, colour, _joined(turn, w), inside + [slot]) for w in ways]
        result.append({"slot": slot, "colours": names[slot], "length": shortest, "searched": searched, "complete": complete,
                       "ways": [{"moves": w, "turns": count(w)} for w in checked]})
        if stop():
            break
    result.sort(key=lambda r: (r["length"] is None, r["length"] or 0))
    return {"done": [names[s] for s in inside], "slots": result}


def _checked(cube: Cube, colour: str, way: str, want: list[str]) -> str:
    """The way played on the simulator: the cross and these slots of the start must be home at the end."""
    turn, held = bottomed(cube, colour)
    col = solve_split.Colour(cross_colours.COLOURS[colour])
    centre = {n: c for p, n, c in held.stickers if p == n}
    slots = {s: frozenset(centre[_NORMAL[f]] for f in s) for s in SLOTS}
    after = cube.apply(parse_moves(way))
    home = solve_split._home(after)
    if not (col.crossed(home) and {slots[s] for s in want} <= col.done(home)):
        raise AssertionError(f"a way that does not work: {way}")
    return way


# ---------------- the cross ----------------
def cross_ways(cube: Cube, colour: str, limit: int = WANT) -> dict:
    """The shortest crosses of this colour from where the cube is, each with the turn that brings the colour down."""
    turn, held = bottomed(cube, colour)
    col = solve_split.Colour(cross_colours.COLOURS[colour])
    got = solve_split.shortest_cross(held, col, limit)
    ways = []
    for alg in got["algs"]:
        way = _joined(turn, alg)
        if not col.crossed(solve_split._home(cube.apply(parse_moves(way)))):
            raise AssertionError(f"a cross that does not work: {way}")
        ways.append({"moves": way, "turns": count(way)})
    ways.sort(key=lambda w: (w["turns"], handcost.cost(w["moves"])))
    return {"length": got["turns"], "ways": ways}


# ---------------- EOCross ----------------
def eo_cross(scramble: str, colour: str, seconds: float = 2.0) -> dict:
    """The shortest EOCross after a scramble, for the cube held as ``hold`` says."""
    frame = cross_colours.frame(colour, "W")
    cube = Cube.solved().apply(cross_colours.renamed(scramble, frame))
    got = eo.solve_cross(cube, seconds=seconds)
    ways = []
    for alg in got["solutions"] if got["length"] is not None else []:
        after = cube.apply(parse_moves(alg))
        if not eo.done(after, "cross")["done"]:
            raise AssertionError(f"an EOCross that does not work: {alg}")
        ways.append({"moves": _joined(frame["turn"], alg), "turns": count(alg)})
    return {"length": got["length"], "hold": frame["hold"], "ways": ways, "complete": got["length"] is not None}


# ---------------- Roux ----------------
def roux_blocks(moves: str, colour: str, left: str | None = None, seconds: float = 2.0) -> dict:
    """The shortest first block (bottom of this colour; ``left`` the side colour, or any of the four) and the second
    block after it, from a scramble made with white on top and what was done since."""
    bottom = cross_colours.COLOURS[colour]
    left = cross_colours.COLOURS[left] if left else None
    state = roux.play(f"z2 {moves}")
    # the block's colours by its left and bottom sides, and the turn of the cube as it is now that brings those centres there
    # (whatever was turned, the centres stand as on a cube held some way, so there is always one)
    scheme = {roux._colours(r)[:2]: roux._colours(r) for r in roux.nxn.rotations()}
    sides = [m for (m, d) in scheme if d == bottom and left in (None, m)]
    if not sides:
        raise ValueError("That side is not next to the bottom colour.")
    colours, holds = [scheme[m, bottom] for m in sides], []
    for mine in sides:
        holds.append(next(r for r in roux.nxn.rotations()
                          if (now := roux.play(r, state))[roux.sticker("L")] == mine and now[roux.sticker("D")] == bottom))
    starts = [roux._start(roux.play(r, state), "L", c) for r, c in zip(holds, colours)]
    first = roux._search(starts, roux.FB_MOVES, "L", WANT, seconds * .5)
    out = {"first": [], "second": [], "complete": bool(first)}
    for k, alg in first:
        way = _joined(holds[k], alg)
        after = roux.play(way, state)
        mine, down = colours[k][:2]
        if not (roux.built(after, "L") and after[roux.sticker("DL")] == down and after[roux.sticker("LD")] == mine):
            raise AssertionError(f"a first block that does not work: {way}")
        out["first"].append({"moves": way, "turns": count(way), "left": roux.NAMES[mine], "bottom": roux.NAMES[down]})
    if not first:
        return out
    k, alg = first[0]
    mine, down, front, back = colours[k]
    after = roux.play(_joined(holds[k], alg), state)
    other = roux.NAMES[solve_split.OPPOSITE[mine]]
    start = roux._start(after, "R", (solve_split.OPPOSITE[mine], down, front, back))
    second = roux._search([start], roux.SB_MOVES, "R", WANT, seconds * .5)
    for _, more in second:
        end = roux.play(more, after)
        if not (roux.built(end, "L") and roux.built(end, "R")):
            raise AssertionError(f"a second block that does not work: {more}")
        out["second"].append({"moves": more, "turns": count(more), "side": other})
    out["complete"] = bool(second)
    return out
