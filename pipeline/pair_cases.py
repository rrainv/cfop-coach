"""What the ZBLS and SBLS builders share: the places of the last pair, the words of a clue, and the search.

Both packs finish one pair (a corner and an edge) and differ in what has to be true besides. A case is a state of the
cube as 54 labels, taken up to turns of the top. Algs come only from a search that meets in the middle, from the case and
from the goal, with a few kinds of turns (and, where asked, the same algs written with a turn of the whole cube in front).
No alg of another site or of our other data is taken. Each one is played on the simulator from the case before it is kept."""
from __future__ import annotations

from concurrent.futures import ProcessPoolExecutor
from itertools import groupby, repeat

from . import coll_cases as coll
from .cls_cases import PLACES, SPOTS
from .more_sets import TURNS, Set, apply

KEEP = 4
LONGEST = 18
# the edges' places: the two stickers, the one that says which way it lies first
EDGES = {"front": ((0, 1, 1), ((0, 1, 0), (0, 0, 1))), "right": ((1, 1, 0), ((0, 1, 0), (1, 0, 0))),
         "back": ((0, 1, -1), ((0, 1, 0), (0, 0, -1))), "left": ((-1, 1, 0), ((0, 1, 0), (-1, 0, 0))),
         "slot": ((1, 0, 1), ((0, 0, 1), (1, 0, 0))), "under front": ((0, -1, 1), ((0, 0, 1), (0, -1, 0))),
         "under back": ((0, -1, -1), ((0, -1, 0), (0, 0, -1)))}
ON_TOP = ("front", "right", "back", "left")
NAMES = {"G": "green", "O": "orange"}
CORNER = tuple(SPOTS[0])                                  # the slot's corner: under, then the two sides


def edge(place: str) -> tuple[int, int]:
    pos, normals = EDGES[place]
    return tuple(coll._AT[pos, n] for n in normals)


def listing(words: list[str]) -> str:
    return words[0] if len(words) == 1 else f"{', '.join(words[:-1])} and {words[-1]}"


def pair_places(state: bytes) -> tuple[tuple[str, int], tuple[str, int]]:
    """Where the slot's corner is (place, how it is twisted) and where its edge is (place, 0 when green leads)."""
    corner = edge_at = None
    for name, spots in zip(PLACES, SPOTS):
        got = bytes(state[i] for i in spots)
        if set(got) == set(b"WGO"):
            corner = name, got.index(ord("W"))
    for name in EDGES:
        got = bytes(state[i] for i in edge(name))
        if set(got) == set(b"GO"):
            edge_at = name, got.index(ord("G"))
    return corner, edge_at


def faces(spot: int) -> str:
    n = coll._STICKERS[spot][1]
    return {(0, 1, 0): "on top", (0, -1, 0): "underneath", (0, 0, 1): "in front", (0, 0, -1): "at the back",
            (1, 0, 0): "on the right", (-1, 0, 0): "on the left"}[n]


def corner_words(state: bytes) -> str:
    (place, twist), _ = pair_places(state)
    where = faces(SPOTS[PLACES.index(place)][twist])
    return f"The pair's corner is {'in' if place == 'slot' else 'above'} the slot with white {where}."


def edge_words(state: bytes) -> str:
    """Of the edge only stickers that show from the front, the right or the top, or the one underneath."""
    _, (place, flip) = pair_places(state)
    lead, other = ("green", "orange") if not flip else ("orange", "green")
    if place == "slot":
        return f"Its edge is in the slot, {lead} in front."
    if place == "under front":
        return f"Its edge is underneath in front, {lead} in front."
    if place == "under back":
        return f"Its edge is underneath at the back, {lead} underneath."
    return f"Its edge is on top at the {place}, {lead} on top."


def group_of(state: bytes) -> str:
    """One of: u, f, r (both on top, by where white points), e (edge underneath), es (edge in the slot),
    cs (corner in the slot), ce (corner in, edge underneath), ss (both in the slot)."""
    (corner, twist), (place, _) = pair_places(state)
    if corner == "slot":
        return "ss" if place == "slot" else "ce" if place.startswith("under") else "cs"
    if place == "slot":
        return "es"
    if place.startswith("under"):
        return "e"
    return {"on top": "u", "in front": "f", "on the right": "r"}[faces(SPOTS[PLACES.index(corner)][twist])]


def orbits(states: list[bytes]) -> list[list[bytes]]:
    """The states that are one case: the same after some turn of the top."""
    every, out, seen = set(states), [], set()
    for s in states:
        if s in seen:
            continue
        orbit = list(dict.fromkeys(apply(s, t) for t in TURNS))
        assert every.issuperset(orbit)
        seen.update(orbit)
        out.append(orbit)
    return out


def shown(orbit: list[bytes], tell=lambda s: ()) -> bytes:
    """How a case is held: the corner above the slot, else the edge in front; ``tell`` settles what is left."""
    def rank(s):
        (corner, _), (place, _) = pair_places(s)
        return (corner in ("slot", "front right"), corner != "slot" or place not in ON_TOP or place == "front", tell(s), s)
    return max(orbit, key=rank)


# ---------------- the search ----------------
_Y = {"y": {"F": "L", "L": "B", "B": "R", "R": "F"}, "y'": {"F": "R", "R": "B", "B": "L", "L": "F"},
      "y2": {"F": "B", "B": "F", "R": "L", "L": "R"}}


def rotated(alg: str) -> list[str]:
    """The same turns said after turning the whole cube, so that another side is the right one."""
    out = []
    for y, to in _Y.items():
        moves = [to.get(t[0], to.get(t[0].upper(), t[0]).lower() if t[0] in "rlfb" else t[0]) + t[1:] for t in alg.split()]
        out.append(" ".join([y, *moves]))
    return out


def rank(alg: str) -> tuple:
    return (len(alg.split()) > LONGEST, coll.cost(alg), len(alg.split()), alg)


def search(job: tuple) -> dict:
    """{case id: algs} of one move group: from the case ``near`` moves and from the goal ``deep`` moves."""
    goal, group, near, deep, states = job
    names = coll._moves(group)
    ends = coll._walk(goal, group, deep)                   # the goal looks the same after any turn of the top
    walk = coll._walk(coll.SAME, group, near)              # every way there, as a permutation
    perms, ways = list(walk), list(walk.values())
    out = {}
    for cid, s in states.items():
        hits = set()
        for turn in TURNS:
            start = (apply(s, turn) if turn else s) + coll._PAD
            for n, middle in enumerate(map(bytes.translate, perms, repeat(start))):
                tail = ends.get(middle)
                if tail is not None:
                    alg = [names[i] for i in ways[n]] + [coll._back(names[i]) for i in reversed(tail)]
                    if 0 < len(alg) <= LONGEST:
                        hits.add(" ".join(alg))
        out[cid] = sorted({coll.tidy(a) for a in hits} - {""}, key=rank)[:80]
    return out


def find(goal: bytes, states: dict, searches: tuple, say=lambda text: None) -> dict:
    """{case id: every alg the searches found}. Each search is shared out over the processor."""
    found: dict = {cid: set() for cid in states}
    ids = list(states)
    chunks = [{cid: states[cid] for cid in ids[i::24]} for i in range(24)]
    with ProcessPoolExecutor(8) as pool:
        for group, near, deep in searches:
            for got in pool.map(search, [(goal, group, near, deep, c) for c in chunks if c]):
                for cid, algs in got.items():
                    found[cid].update(algs)
            say(f"<{group}> {near}+{deep}: {sum(map(bool, found.values()))} of {len(ids)} cases")
    return found


# ---------------- choosing ----------------
def shape(alg: str) -> str:
    return " ".join(t for t in alg.split() if t[0] not in "Uxy")


def _idle(s: Set, cid: str, alg: str) -> bool:
    """A turn that could be left out: then the alg without it is the one to give."""
    moves = alg.split()
    return any((s.match(" ".join(moves[:i] + moves[i + 1:])) or ("",))[0] == cid
               for i, m in enumerate(moves) if m[0] not in "xy" and len(moves) > 1)


_AXIS = {**dict.fromkeys("RLMrlx", 0), **dict.fromkeys("UDEudy", 1), **dict.fromkeys("FBSfbz", 2)}


def normal(alg: str) -> str | None:
    """Turns of one axis can change places, so in each run of them they are added up letter by letter, the ones that come
    to nothing dropped and the rest put in order. None when a letter comes twice in a run: the alg has a shorter form."""
    out: list[str] = []
    for _, run in groupby(alg.split(), key=lambda t: _AXIS[t[0]]):
        turns: dict = {}
        for t in run:
            if t[0] in turns:
                return None
            turns[t[0]] = t[1:]
        out += [k + turns[k] for k in sorted(turns)]
    return " ".join(out)


def folded(alg: str) -> str:
    """The alg with the middle slice taken out of it, for where the slice is free: r as R, M as nothing."""
    return " ".join("R" + t[1:] if t[0] == "r" else t for t in alg.split() if t[0] != "M")


_SLICED = {"R": (1, 0), "M": (0, 1), "r": (1, -1)}             # quarter turns of the right side and of the middle slice
_TURNS = {"": 1, "2": 2, "'": 3}


def longer(alg: str) -> bool:
    """R, r and M next to each other that come to a single turn (R M' is r, r R' is M'), or three of them."""
    for axis, run in groupby(alg.split(), key=lambda t: _AXIS[t[0]]):
        run = [t for t in run if t[0] in _SLICED] if axis == 0 else []
        if len(run) > 1:
            right, middle = (sum(_SLICED[t[0]][i] * _TURNS[t[1:]] for t in run) % 4 for i in (0, 1))
            if len(run) > 2 or not right or not middle or (right + middle) % 4 == 0:
                return True
    return False


def rows(s: Set, cid: str, algs, turning: bool) -> list[dict]:
    """The easiest to turn. No two differ only in turns of the top or of the whole cube."""
    pool = set(algs)
    if turning:                                            # an alg with a lot of F or L may be easier from another side
        for a in sorted(pool, key=rank)[:12]:
            pool.update(rotated(a))
    out, seen = [], set()
    for alg in sorted(pool, key=rank):
        if len(out) >= KEEP or out and len(alg.split()) > LONGEST:
            break
        # None: turns that could be fewer. Where the slice is free, algs that differ only in how it goes along are one.
        same = normal(alg)
        if same:
            same = None if longer(same) else same if turning else folded(same)
        if same is None or shape(same) in seen:
            continue
        got = s.match(alg)
        if got and got[0] == cid and not _idle(s, cid, alg):
            _, turn, _, _ = got                            # what is turned after it does not matter
            seen.add(shape(same))
            out.append({"alg": alg, "turn": turn, "last": "", "moves": sum(t[0] not in "xyz" for t in alg.split()),
                        "shortest": False, "from": "app"})
    return out
