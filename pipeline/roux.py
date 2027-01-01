"""The Roux method on the simulator: first block, second block and the last six edges, with the shortest ways.

The cube is held yellow up and green front, so the usual first block is red on the left and white underneath.
A move is any turn of a face, a wide turn or a slice (R, r, M); turning the whole cube counts nothing.

First block: the face turns and r and M. Second block: R, r, U and M. Both are searched by depth, with small
tables for the two squares of the block. Last six edges: M and U only, so the whole space (184,320 positions)
is walked once from each goal and every answer is exact. All tables are built on first use and kept in memory."""
from __future__ import annotations

import random
import re
import time
from functools import lru_cache
from itertools import permutations

from . import nxn
from .cube import parse_moves

SOLVED = nxn.solved(3)
TURN = ("", "2", "'")
TIME = 2.0                                          # seconds a search may take before it says that nothing was found
FB_MOVES = tuple(f + t for f in "UDFBRLrM" for t in TURN)
SB_MOVES = tuple(f + t for f in "RrUM" for t in TURN)
LSE_MOVES = ("M", "M2", "M'", "U", "U2", "U'")
SIDE = {"U": (0, 1, 0), "D": (0, -1, 0), "F": (0, 0, 1), "B": (0, 0, -1), "R": (1, 0, 0), "L": (-1, 0, 0)}
NAMES = {"W": "white", "Y": "yellow", "G": "green", "B": "blue", "R": "red", "O": "orange"}


def clean(text: str) -> str:
    """The moves as typed, checked. Raises ValueError when something in them is not a move."""
    text = str(text or "").replace("’", "'").replace("‘", "'")
    left = re.sub(r"[RLUDFBMESxyzrludfb]w?(2'|2|3|')?|[\s()\[\],]", "", text)
    if left:
        raise ValueError("The app cannot read these moves. Use R, U, F, L, D, B, the wide turns r or Rw, the slices M, E, S and the turns x, y, z.")
    if len(text) > 600:
        raise ValueError("That is too long.")
    return " ".join(parse_moves(text))


def scramble(rng: random.Random, moves: int = 25) -> str:
    """Random face turns, never two of one axis in a row."""
    out: list = []
    while len(out) < moves:
        side = rng.choice("URFDLB")
        if not out or _AXIS[out[-1][0]] != _AXIS[side]:
            out.append(side + rng.choice(TURN))
    return " ".join(out)


def count(alg: str) -> int:
    return sum(m[0] not in "xyz" for m in parse_moves(alg))


def play(alg: str, state: str = SOLVED) -> str:
    return nxn.play(" ".join(parse_moves(alg)), 3, state)


def invert(alg: str) -> str:
    return " ".join(m if m.endswith("2") else m[:-1] if m.endswith("'") else m + "'" for m in reversed(parse_moves(alg)))


# ---------------- where the stickers are ----------------
def _places():
    return nxn.places(3)


@lru_cache(None)
def sticker(spot: str) -> int:
    """The sticker named by its own side first: "LDF" is the left sticker of the bottom front left corner, "U" the top centre."""
    pos = tuple(2 * sum(SIDE[s][i] for s in spot) for i in range(3))
    return _places().index((pos, SIDE[spot[0]]))


@lru_cache(None)
def slots(size: int) -> tuple:
    """The 24 stickers of the corners (size 3) or of the edges (size 2)."""
    return tuple(i for i, (p, _) in enumerate(_places()) if sum(map(bool, p)) == size)


@lru_cache(None)
def _turns(size: int, move: str) -> tuple:
    """Where the sticker in each slot goes with this move."""
    at, perm = slots(size), nxn.move(3, nxn.parse(move, 3)[0])
    to = {old: new for new, old in enumerate(perm)}
    return tuple(at.index(to[i]) for i in at)


def _piece(state: str, size: int, first: str, *others: str) -> int:
    """The slot where the sticker of colour ``first`` of the piece with these colours is now."""
    want = {first, *others}
    for k, i in enumerate(slots(size)):
        if state[i] != first:
            continue
        p = _places()[i][0]
        if {state[j] for j, (q, _) in enumerate(_places()) if q == p} == want:
            return k
    raise ValueError("no such piece")


# ---------------- the blocks ----------------
BLOCK = {"L": ("DL", "LF", "FL", "BL", "DFL", "DBL"), "R": ("DR", "FR", "BR", "DFR", "DBR")}
# the pieces the search follows, each by one of its stickers: the bottom edge, then the front and the back pair
PIECES = {"L": ("DL", "FL", "DFL", "BL", "DBL"), "R": ("DR", "FR", "DFR", "BR", "DBR")}
# every sticker of a block, by the side it shows
FACES = {side: {side: (f"{side}D", f"{side}F", f"{side}B", f"{side}DF", f"{side}DB", side),
                "D": (f"D{side}", f"DF{side}", f"DB{side}"), "F": (f"F{side}", f"FD{side}"), "B": (f"B{side}", f"BD{side}")}
         for side in "LR"}


def built(state: str, side: str = "L") -> bool:
    """Whether the block on this side of a state is finished, in whatever colours."""
    return all(len({state[sticker(s)] for s in spots}) == 1 for spots in FACES[side].values())


@lru_cache(None)
def _block_stickers() -> tuple:
    return tuple(sticker(s) for side in "LR" for spots in FACES[side].values() for s in spots)


def both_home(state: str) -> str | None:
    """The rotation that puts both blocks where they belong (red left, orange right, white underneath), or None."""
    for r in nxn.rotations():
        s = play(r, state)
        if all(s[i] == SOLVED[i] for i in _block_stickers()):
            return r
    return None


def fb_done(state: str, neutral: bool) -> bool:
    """Whether the block is there as the cube is held now: on the left, at the bottom. Fixed: red with white
    underneath; neutral: any colours."""
    if neutral:
        return built(state)
    return all(state[sticker(s)] == SOLVED[sticker(s)] for spots in FACES["L"].values() for s in spots)


_AXIS = {"R": 0, "r": 0, "M": 0, "L": 0, "U": 1, "D": 1, "F": 2, "B": 2}
_RANK = {"R": 0, "r": 1, "M": 2, "L": 3, "U": 0, "D": 1, "F": 0, "B": 1}


@lru_cache(None)
def _after(moves: tuple) -> tuple:
    """The moves worth trying after each move (the last entry: at the start). Turns of one axis come in one order."""
    def ok(last, m):
        a, b = moves[last][0], moves[m][0]
        return a != b and (_AXIS[a] != _AXIS[b] or _RANK[a] < _RANK[b])
    n = range(len(moves))
    return (*(tuple(m for m in n if ok(last, m)) for last in n), tuple(n))


@lru_cache(None)
def _single(size: int, moves: tuple) -> tuple:
    return tuple(_turns(size, m) for m in moves)


@lru_cache(None)
def _pair(moves: tuple) -> tuple:
    """An edge and a corner followed together, as edge * 24 + corner."""
    return tuple([a * 24 + b for a in e for b in c] for e, c in zip(_single(2, moves), _single(3, moves)))


@lru_cache(None)
def _homes(side: str) -> tuple:
    """The slots of the five pieces of a block when it is built."""
    return tuple(slots(len(p)).index(sticker(p)) for p in PIECES[side])


@lru_cache(None)
def _square(side: str, half: int, moves: tuple) -> bytearray:
    """Moves to the front (0) or back (1) square from every place of its three pieces, as edge * 576 + pair * 24 + corner."""
    home = _homes(side)
    goal = home[0] * 576 + home[1 + 2 * half] * 24 + home[2 + 2 * half]
    dist = bytearray([255]) * (24 * 576)
    dist[goal] = 0
    edge, pair = _single(2, moves), _pair(moves)
    todo, depth = [goal], 0
    while todo:
        depth += 1
        later = []
        for e, p in zip(edge, pair):
            for i in todo:
                j = e[i // 576] * 576 + p[i % 576]
                if dist[j] == 255:
                    dist[j] = depth
                    later.append(j)
        todo = later
    return dist


def _start(state: str, side: str, colours: tuple) -> tuple:
    """(edge, front pair, back pair) of the block with these colours: side, bottom, front, back."""
    mine, bottom, front, back = colours
    e = _piece(state, 2, bottom, mine)
    f = _piece(state, 2, front, mine) * 24 + _piece(state, 3, bottom, mine, front)
    b = _piece(state, 2, back, mine) * 24 + _piece(state, 3, bottom, mine, back)
    return e, f, b


def _colours(rotation: str, side: str = "L") -> tuple:
    s = play(rotation)
    return tuple(s[sticker(x)] for x in (side, "D", "F", "B"))


class _Late(Exception):
    pass


def _search(starts: list, moves: tuple, side: str, want: int, seconds: float) -> list:
    """The shortest ways to build the block from any of the starts, at most ``want``: (start, moves)."""
    edge, pair, after = _single(2, moves), _pair(moves), _after(moves)
    front, back = _square(side, 0, moves), _square(side, 1, moves)
    stop, out, path, ticks = time.perf_counter() + seconds, [], [], [0]

    def go(e, f, b, left, last, which):
        ticks[0] += 1
        if not ticks[0] & 255 and time.perf_counter() > stop:
            raise _Late
        for m in after[last]:
            e2 = edge[m][e]
            f2 = pair[m][f]
            if front[e2 * 576 + f2] >= left:
                continue
            b2 = pair[m][b]
            if back[e2 * 576 + b2] >= left:
                continue
            path.append(m)
            if left == 1:
                out.append((which, " ".join(moves[i] for i in path)))
            else:
                go(e2, f2, b2, left - 1, m, which)
            path.pop()
            if len(out) >= want:
                return

    try:
        done = [(k, "") for k, (e, f, b) in enumerate(starts) if not front[e * 576 + f] and not back[e * 576 + b]]
        if done:
            return done[:want]
        for depth in range(1, 25):
            if time.perf_counter() >= stop:
                raise _Late
            for k, (e, f, b) in enumerate(starts):
                if max(front[e * 576 + f], back[e * 576 + b]) <= depth:
                    go(e, f, b, depth, len(moves), k)
                if len(out) >= want:
                    return out
            if out:
                return out
    except _Late:
        return out
    return out


def first_block(scramble: str, neutral: bool = False, want: int = 1, seconds: float = TIME, moves: tuple = FB_MOVES) -> list:
    """The shortest first blocks after a scramble: {hold, moves, alg, left, bottom}. Empty when the time ran out.

    ``neutral``: any of the 24 blocks; ``hold`` is how to turn the cube first."""
    state = play(scramble)
    holds = nxn.rotations() if neutral else ("",)
    colours = [_colours(r) for r in holds]
    starts = [_start(play(r, state), "L", c) for r, c in zip(holds, colours)]
    return [{"hold": holds[k], "alg": alg, "moves": len(alg.split()), "left": NAMES[colours[k][0]], "bottom": NAMES[colours[k][1]]}
            for k, alg in _search(starts, moves, "L", want, seconds)]


def second_block(scramble: str, want: int = 1, seconds: float = TIME) -> list:
    """The shortest second blocks with R, r, U and M, for a cube whose first block is in place."""
    state = play(scramble)
    if not fb_done(state, False):
        raise ValueError("The first block is not finished: red on the left, white underneath.")
    ways = _search([_start(state, "R", _colours("", "R"))], SB_MOVES, "R", want, seconds)
    return [{"hold": "", "alg": alg, "moves": len(alg.split())} for _, alg in ways]


def square(scramble: str, half: int = 0) -> str:
    """One shortest way to the front (0) or back (1) square of the usual first block."""
    e, f, b = _start(play(scramble), "L", _colours(""))
    at, dist, out = f if not half else b, _square("L", half, FB_MOVES), []
    edge, pair = _single(2, FB_MOVES), _pair(FB_MOVES)
    while dist[e * 576 + at]:
        for m in range(len(FB_MOVES)):
            e2, at2 = edge[m][e], pair[m][at]
            if dist[e2 * 576 + at2] < dist[e * 576 + at]:
                e, at = e2, at2
                out.append(FB_MOVES[m])
                break
    return " ".join(out)


def square_stats() -> dict:
    """Over every place the three pieces of a square can be in: how many moves it takes."""
    dist = _square("L", 0, FB_MOVES)
    found = [d for d in dist if d != 255]
    return {"positions": len(found), "mean": sum(found) / len(found), "max": max(found)}


# ---------------- the last six edges ----------------
EDGES = (("U", "F"), ("U", "B"), ("U", "L"), ("U", "R"), ("D", "F"), ("D", "B"))     # top or bottom side first
_UF, _UB, _UL, _UR = 0, 1, 2, 3
M_CENTRES = ("", "M", "M2", "M'")
U_TURNS = ("", "U", "U2", "U'")
SIZE = 720 * 64 * 16


@lru_cache(None)
def _edge_spots() -> tuple:
    return tuple((sticker(a + b), sticker(b + a)) for a, b in EDGES)


@lru_cache(None)
def _edge_colours() -> tuple:
    return tuple((SOLVED[a], SOLVED[b]) for a, b in _edge_spots())


@lru_cache(None)
def _corner_stickers() -> tuple:
    return tuple(i for i in slots(3) if _places()[i][0][1] > 0)


@lru_cache(None)
def _perms() -> tuple:
    every = tuple(permutations(range(6)))
    return every, {p: i for i, p in enumerate(every)}


def code(perm: tuple, flips: int, centre: int, turn: int) -> int:
    return ((_perms()[1][perm] * 64 + flips) * 4 + centre) * 4 + turn


def read(state: str) -> int:
    """The last six edges of a state whose blocks are home and whose top corners are solved up to a turn of the top."""
    turn = next((k for k, u in enumerate(U_TURNS) if all(state[i] == play(u)[i] for i in _corner_stickers())), None)
    centre = next((k for k, m in enumerate(M_CENTRES) if state[sticker("U")] == play(m)[sticker("U")]
                   and state[sticker("F")] == play(m)[sticker("F")]), None)
    if turn is None or centre is None:
        raise ValueError("The top corners are not solved yet. Finish both blocks and the corners (CMLL) first.")
    names = [frozenset(c) for c in _edge_colours()]
    perm, flips = [], 0
    for k, (a, b) in enumerate(_edge_spots()):
        both = frozenset((state[a], state[b]))
        if both not in names:
            raise ValueError("One of the six edges is not on the cube.")
        perm.append(names.index(both))
        if state[a] not in "YW":
            flips |= 1 << k
    if len(set(perm)) != 6:
        raise ValueError("The same edge is there twice.")
    return code(tuple(perm), flips, centre, turn)


def lse_state(text: str) -> int:
    """The last six edges after these moves on a solved cube."""
    state = play(text)
    back = both_home(state)
    if back is None:
        raise ValueError("The two blocks are not finished: red on the left, orange on the right, white underneath.")
    return read(play(back, state))


@lru_cache(None)
def _lse_turns() -> tuple:
    """For each of the six moves: which position each position takes from, which positions flip, and what the
    centres and the corners count up by. Read off the simulator."""
    out = []
    for m in LSE_MOVES:
        code_after = read(play(m))
        rest, turn = divmod(code_after, 4)
        rest, centre = divmod(rest, 4)
        p, flips = divmod(rest, 64)
        out.append((_perms()[0][p], flips, centre, turn))
    return tuple(out)


@lru_cache(None)
def _tables() -> tuple:
    """Move tables: for each move the new permutation (by old permutation) and the new flips (by old flips)."""
    every, number = _perms()
    out = []
    for takes, flipped, centre, turn in _lse_turns():
        perm = [number[tuple(p[takes[k]] for k in range(6))] for p in every]
        flips = [sum(((f >> takes[k]) & 1) << k for k in range(6)) ^ flipped for f in range(64)]
        out.append((perm, flips, centre, turn))
    return tuple(out)


def step(at: int, move: int) -> int:
    perm, flips, centre, turn = _tables()[move]
    rest, u = divmod(at, 4)
    rest, c = divmod(rest, 4)
    p, f = divmod(rest, 64)
    return ((perm[p] * 64 + flips[f]) * 4 + (c + centre) % 4) * 4 + (u + turn) % 4


@lru_cache(None)
def reachable() -> tuple:
    return tuple(i for i, d in enumerate(distances("solved")) if d != 255)


def _goal(kind: str) -> list:
    """Every position that ends the step. "eo": all six edges and the centres turned well. "lr": also the left and
    right edges and the top corners in place. "solved": everything."""
    if kind == "solved":
        return [code(tuple(range(6)), 0, 0, 0)]
    out = []
    for perm in _perms()[0]:
        if kind == "lr" and (perm[_UL] != _UL or perm[_UR] != _UR):
            continue
        for c in (0, 2):
            out += [code(perm, 0, c, u) for u in ((0,) if kind == "lr" else range(4))]
    return out


@lru_cache(None)
def distances(kind: str) -> bytearray:
    """Moves to the end of the step from every position; 255 where the position cannot happen."""
    goal = _goal(kind)
    if kind != "solved":                                     # half of these cannot happen on a cube
        goal = [g for g in goal if distances("solved")[g] != 255]
    dist = bytearray([255]) * SIZE
    for g in goal:
        dist[g] = 0
    turns, todo, depth = _tables(), goal, 0
    while todo:
        depth += 1
        later = []
        for perm, flips, centre, turn in turns:
            table = [((perm[r >> 10] << 10) + (flips[(r >> 4) & 63] << 4) + (((r >> 2) + centre & 3) << 2) + (r + turn & 3)) for r in todo]
            for j in table:
                if dist[j] == 255:
                    dist[j] = depth
                    later.append(j)
        todo = later
    return dist


def done(kind: str, at: int) -> bool:
    return distances(kind)[at] == 0


def ways(at: int, kind: str = "solved", want: int = 6, look: int = 400) -> list:
    """Shortest ways to the end of the step, the ones we like best first (our own judgement)."""
    dist, found, path = distances(kind), [], []
    if dist[at] == 255:
        raise ValueError("This cannot happen on a real cube. Check the colours again.")

    def go(now, last):
        if not dist[now]:
            found.append(" ".join(path))
            return
        for m, name in enumerate(LSE_MOVES):
            if name[0] == last or len(found) >= look:
                continue
            after = step(now, m)
            if dist[after] < dist[now]:
                path.append(name)
                go(after, name[0])
                path.pop()

    go(at, "")
    return sorted(found, key=liked)[:want]


def liked(alg: str) -> tuple:
    """Our own judgement: fewer M turns forward (M' is the easier flick), then fewer half turns."""
    moves = alg.split()
    return moves.count("M"), sum(m.endswith("2") for m in moves), alg


def by_steps(at: int) -> list:
    """The same position solved in the three steps of the method, each as short as it can be."""
    out = []
    for kind in ("eo", "lr", "solved"):
        alg = ways(at, kind, 1)[0]
        for m in alg.split():
            at = step(at, LSE_MOVES.index(m))
        out.append({"step": kind, "alg": alg, "moves": len(alg.split())})
    return out


def setup_of(at: int) -> str:
    """Moves on a solved cube that give this position."""
    return invert(ways(at, "solved", 1)[0])


def lse_stats() -> dict:
    """Counted over every position: moves for each step, for those a solver can be in when it starts."""
    full, eo, lr, every = distances("solved"), distances("eo"), distances("lr"), reachable()

    def figures(values):
        return {"positions": len(values), "mean": sum(values) / len(values), "max": max(values)}

    return {"all": figures([full[i] for i in every]), "eo": figures([eo[i] for i in every]),
            "lr": figures([lr[i] for i in every if not eo[i]]), "l4": figures([full[i] for i in every if not lr[i]])}


def bad_edges(at: int) -> int:
    rest = at // 16
    return bin(rest % 64).count("1")


def random_state(kind: str, rng: random.Random) -> int:
    """A position for the exercise: "eo" any, "lr" with the edges turned well, "l4" with left and right done too."""
    pool = reachable()
    if kind != "eo":
        dist = distances("eo" if kind == "lr" else "lr")
        pool = [i for i in pool if not dist[i]]
    goal = distances({"eo": "eo", "lr": "lr", "l4": "solved"}[kind])
    while True:
        at = rng.choice(pool)
        if goal[at]:
            return at


# ---------------- a position tapped in, and figures for the lessons ----------------
def from_stickers(given: dict) -> int:
    """The position from the colours tapped in: the twelve stickers of the six edges ("UF" the top one, "FU" the
    front one), the top centre "U", and "FUR", the front sticker of the top front right corner."""
    turn = next((k for k, u in enumerate(U_TURNS) if play(u)[sticker("FUR")] == given.get("FUR")), None)
    centre = next((k for k, m in enumerate(M_CENTRES) if play(m)[sticker("U")] == given.get("U")), None)
    if not given.get("U") or not given.get("FUR"):
        raise ValueError("Tap the top centre and the front corner sticker first.")
    if centre is None:
        raise ValueError("The top centre can not have this colour. With both blocks solved it is yellow, white, green or blue.")
    if turn is None:
        raise ValueError("The front corner sticker can not have this colour. With the corners solved it is green, blue, red or orange.")
    names = [frozenset(c) for c in _edge_colours()]
    perm, flips = [], 0
    for k, (a, b) in enumerate(EDGES):
        one, two = given.get(a + b), given.get(b + a)
        if not one or not two:
            raise ValueError("Some stickers are still empty.")
        both = frozenset((one, two))
        if both not in names:
            raise ValueError(f"There is no {NAMES.get(one, one)} and {NAMES.get(two, two)} edge among these six.")
        if names.index(both) in perm:
            raise ValueError(f"The {NAMES[one]} and {NAMES[two]} edge is there twice.")
        perm.append(names.index(both))
        if one not in "YW":
            flips |= 1 << k
    at = code(tuple(perm), flips, centre, turn)
    if distances("solved")[at] == 255:
        raise ValueError("This cannot happen on a real cube. Check the colours again.")
    return at


def block_sample(kind: str, size: int, seed: int) -> list:
    """Moves of the shortest block over scrambles from a fixed seed, for the figures in the lessons.
    kind: "fixed", "neutral", "outer" (face turns only), "square" (either square of the usual block), "second"."""
    rng, out = random.Random(seed), []
    outer = tuple(f + t for f in "UDFBRL" for t in TURN)
    for _ in range(size):
        if kind == "second":
            mixed = " ".join(rng.choice(SB_MOVES) for _ in range(40))
            out.append(second_block(mixed, seconds=600)[0]["moves"])
            continue
        mixed = scramble(rng)
        if kind == "square":
            out.append(min(len(square(mixed, h).split()) for h in (0, 1)))
        else:
            out.append(first_block(mixed, kind == "neutral", seconds=600, moves=outer if kind == "outer" else FB_MOVES)[0]["moves"])
    return out
