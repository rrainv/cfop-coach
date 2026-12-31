"""Exercises for the 3BLD course. A cube is built backwards from the letters it should trace to, so a lesson about new
cycles always shows a new cycle, and nothing it has not explained yet."""
from __future__ import annotations

import random

from .bld import LETTER, LOCS, _shoot, _solved_maps, _home_fn, memo_for, oriented
from .bld_scramble import WHITE_TOP
from .cube import Cube

# How many letters the first cycle has and how many pieces a second one visits; ``turned`` pieces sit in their own place.
# The number of letters is always even: only one kind of piece is scrambled, and an odd count would need both.
TASKS = {
    "edge-first": [{"first": 4}, {"first": 6}, {"first": 8}],
    "corner-first": [{"first": 4}, {"first": 6}],
    "edge-new": [{"first": 5, "second": 2}, {"first": 3, "second": 4}, {"first": 4, "second": 3}, {"first": 0, "second": 5}],
    "corner-new": [{"first": 3, "second": 2}, {"first": 2, "second": 3}, {"first": 0, "second": 5}],
    "edge-turned": [{"first": 4, "turned": 1}, {"first": 4, "turned": 2}, {"first": 2, "turned": 2}],
    "edge-mixed": [{"first": 3, "second": [2], "turned": 1}, {"first": 0, "second": [2, 2], "turned": 1}, {"first": 2, "second": [3], "turned": 1}],
    "corner-mixed": [{"first": 1, "second": [2], "turned": 1}, {"first": 0, "second": [2, 2], "turned": 1}, {"first": 2, "second": [3], "turned": 1}],
    "corner-turned": [{"first": 4, "turned": 1}, {"first": 2, "turned": 2}, {"first": 2, "turned": 1}],
}
# what a lesson shows first: short, with one of each thing
EXAMPLES = {
    "edge-new": {"first": 2, "second": 3}, "corner-new": {"first": 2, "second": 3},
    "edge-turned": {"first": 2, "turned": 1}, "corner-turned": {"first": 2, "turned": 1},
    "edge-mixed": {"first": 1, "second": [2], "turned": 1}, "corner-mixed": {"first": 1, "second": [2], "turned": 1},
}
# whole scrambles for "One whole solve, every reason": the shape of the edges and of the corners. Both have an even or both an odd
# number of letters, as on every cube.
WHOLE = {
    "plain": ({"first": 6}, {"first": 4}),
    "parity": ({"first": 7}, {"first": 5}),
    "everything": ({"first": 3, "second": [3], "turned": 1}, {"first": 2, "second": [2], "turned": 1}),
}
# the same situations as scramble conditions, for when a state can not be turned into a scramble yet
CONDITIONS = {
    "first": {"breaks_max": 0, "turned_max": 0, "targets_min": 4},
    "new": {"breaks_min": 1, "turned_max": 0},
    "turned": {"breaks_max": 0, "turned_min": 1},
    "mixed": {"breaks_min": 1, "turned_min": 1},
}


def conditions(task: str) -> dict:
    kind, what = task.split("-")
    turned = "flips" if kind == "edge" else "twists"
    out = {}
    for key, n in CONDITIONS[what].items():
        name, end = key.split("_")
        out[f"{turned if name == 'turned' else f'{kind}_{name}'}_{end}"] = n
    return out


def build(task: str, buffers: dict, top: str, front: str, rng: random.Random, example: bool = False) -> Cube:
    """The cube, held your way, that traces to a random memo of this shape."""
    kind, shape = task.split("-")[0], (example and EXAMPLES.get(task)) or rng.choice(TASKS[task])
    held = oriented(Cube.solved(), top, front)
    state = {(p, n): c for p, n, c in held.stickers}
    _undo(state, kind, buffers, _letters(kind, shape, buffers, rng))
    return Cube([(p, n, c) for (p, n), c in state.items()])


def build_whole(shape: str, buffers: dict, top: str, front: str, rng: random.Random) -> Cube:
    """The same for edges and corners together. The parity of a whole scramble is right by the number of letters."""
    held = oriented(Cube.solved(), top, front)
    state = {(p, n): c for p, n, c in held.stickers}
    for kind, part in zip(("edge", "corner"), WHOLE[shape]):
        _undo(state, kind, buffers, _letters(kind, part, buffers, rng))
    return Cube([(p, n, c) for (p, n), c in state.items()])


def shape_of(cube: Cube, buffers: dict, top: str, front: str) -> str:
    """Which of WHOLE a scramble is like, or ''."""
    m = memo_for(oriented(cube, top, front), top, front, buffers=buffers)
    extra, odd = len(m.edge_cycles) + len(m.corner_cycles) > 2 or m.edge_fixes or m.corner_fixes, sum(map(len, [*m.edge_cycles, *m.edge_fixes])) % 2
    if not extra:
        return "parity" if odd else "plain"
    return "everything" if odd and len(m.edge_cycles) > 1 and m.corner_fixes else ""


def only_turned(kind: str, n: int, buffers: dict, top: str, front: str, rng: random.Random) -> Cube:
    """Nothing but turned pieces: ``n`` of them, and the buffer with them when their turns do not add up to nothing."""
    held = oriented(Cube.solved(), top, front)
    state = {(p, x): c for p, x, c in held.stickers}
    _undo(state, kind, buffers, _letters(kind, {"first": 0, "turned": n}, buffers, rng))
    return Cube([(p, x, c) for (p, x), c in state.items()])


def ways(cube: Cube, kind: str, top: str, front: str) -> list[tuple]:
    """Every turned piece as (place, one of its letters, way): 1 has to turn clockwise, -1 the other way, 0 an edge."""
    state = {(p, n): c for p, n, c in oriented(cube, top, front).stickers}
    solved, _ = _solved_maps(top, front)
    at: dict = {}
    for letter, (p, n) in LOCS[kind].items():
        at.setdefault(p, []).append((letter, n))
    out = []
    for p, stickers in at.items():
        now, right = {n: state[p, n] for _, n in stickers}, {n: solved[p, n] for _, n in stickers}
        if now == right or sorted(now.values()) != sorted(right.values()):
            continue
        way = 0
        if kind == "corner":
            a = stickers[0][1]
            b = next(n for n in right if right[n] == now[a])                 # where the sticker on ``a`` has to go
            c = next(n for n in right if n not in (a, b))
            det = (a[1] * b[2] - a[2] * b[1]) * c[0] + (a[2] * b[0] - a[0] * b[2]) * c[1] + (a[0] * b[1] - a[1] * b[0]) * c[2]
            way = -1 if det > 0 else 1                                       # a, b, c run against the clock, seen from outside, when det > 0
        out.append((p, stickers[0][0], way))
    return out


def pair_algs(kind: str, turns: list[int]) -> int:
    """How many algs for two turned pieces it takes. Two edges each time; two corners that turn opposite ways, or two algs for three alike."""
    if kind == "edge":
        return len(turns) // 2
    both = min(turns.count(1), turns.count(-1))
    return both + 2 * ((len(turns) - 2 * both) // 3)


def _letters(kind: str, shape: dict, buffers: dict, rng: random.Random) -> list[str]:
    locs = LOCS[kind]
    at = {}
    for letter, (p, _) in locs.items():
        at.setdefault(p, []).append(letter)
    pieces = [p for p in at if p != locs[buffers[kind]][0]]
    rng.shuffle(pieces)
    letters = [rng.choice(at[pieces.pop()]) for _ in range(shape["first"])]
    second = shape.get("second") or []
    for size in second if isinstance(second, list) else [second]:
        cycle = [pieces.pop() for _ in range(size)]
        letters += [rng.choice(at[p]) for p in cycle] + [rng.choice(at[cycle[0]])]       # it ends on the piece it began on
    for _ in range(shape.get("turned", 0)):
        letters += rng.sample(at[pieces.pop()], 2)
    return letters


def _undo(state: dict, kind: str, buffers: dict, letters: list[str]) -> None:
    for letter in reversed(letters):                   # a swap undoes itself
        _shoot(state, kind, buffers[kind], letter)


def facelets(cube: Cube) -> str:
    """The solver's string for this cube turned to white top, green front."""
    net, face = oriented(cube, "W", "G").net(), {c: f for f, c in WHITE_TOP.items()}
    return "".join(face[c] for f in "URFDLB" for c in net[f])


def look_at(cube: Cube, kind: str, letter: str) -> dict:
    """The sticker on a place of the scrambled cube and the other colours of its piece."""
    colour = {(p, n): c for p, n, c in cube.stickers}
    p, n = LOCS[kind][letter]
    return {"look": letter, "colour": colour[(p, n)], "others": [colour[l] for l in LOCS[kind].values() if l[0] == p and l[1] != n]}


def turned(cube: Cube, kind: str, buffers: dict, top: str, front: str, letters: list[str] = ()) -> list[list[str]]:
    """Pieces in their own place with the wrong colour up, as groups of letters, that ``letters`` has not dealt with."""
    held = oriented(cube, top, front)
    state, (solved, homes) = {(p, n): c for p, n, c in held.stickers}, _solved_maps(top, front)
    home, locs = _home_fn(state, kind, homes), LOCS[kind]
    skip = {locs[x][0] for x in [buffers[kind], *letters]}
    out: dict = {}
    for x, loc in locs.items():
        if loc[0] not in skip and home(loc)[0] == loc[0] and state[loc] != solved[loc]:
            out.setdefault(loc[0], []).append(x)
    return list(out.values())


def walk(cube: Cube, kind: str, buffers: dict, top: str, front: str) -> list[dict]:
    """Every letter of the memo with its reason. ``follow``: the sticker on ``look`` belongs there. ``new``: the cycle was
    closed, so any unsolved piece will do. ``closes``: this is the piece the cycle began on."""
    cube = oriented(cube, top, front)
    m = memo_for(cube, top, front, buffers=buffers)
    cycles, fixes = (m.edge_cycles, m.edge_fixes) if kind == "edge" else (m.corner_cycles, m.corner_fixes)
    out = []
    for i, cycle in enumerate([*cycles, *fixes]):
        for j, letter in enumerate(cycle):
            begins = i > 0 and j == 0
            before = cycle[j - 1] if j else buffers[kind]
            seen = {"look": None, "colour": None, "others": []} if begins else look_at(cube, kind, before)
            same = i > 0 and j > 0 and LOCS[kind][letter][0] == LOCS[kind][cycle[0]][0]
            out.append({"letter": letter, "why": "new" if begins else "follow", **seen, "closes": same, "turned": begins and i >= len(cycles)})
    return out


def pieces(cube: Cube, kind: str, buffers: dict, top: str, front: str) -> dict:
    """The pieces themselves, before the first letter and after each one. ``groups``: the buffer with its cycle, then every
    new cycle and every turned piece. A place lists its letters, the colours on them, and where the sticker on the first
    letter belongs (``to``)."""
    held = oriented(cube, top, front)
    steps, locs = walk(cube, kind, buffers, top, front), LOCS[kind]
    solved, homes = _solved_maps(top, front)
    state = {(p, n): c for p, n, c in held.stickers}
    home = _home_fn(state, kind, homes)
    places, groups = [buffers[kind]], [{"what": "first", "places": [0]}]
    for s in steps:
        if s["why"] == "new":
            groups.append({"what": "turned" if s["turned"] else "new", "places": []})
        if locs[s["letter"]][0] not in {locs[x][0] for x in places}:
            groups[-1]["places"].append(len(places))
            places.append(s["letter"])

    def frame() -> list[dict]:
        out = []
        for x in places:
            letters = [x, *sorted(y for y, l in locs.items() if l[0] == locs[x][0] and y != x)]
            right = all(state[locs[y]] == solved[locs[y]] for y in letters)
            to = home(locs[x])
            out.append({"letters": letters, "colours": [state[locs[y]] for y in letters], "to": LETTER[kind][to],
                        "status": "home" if right else "turned" if to[0] == locs[x][0] else "away"})
        return out
    frames = [frame()]
    for s in steps:
        _shoot(state, kind, buffers[kind], s["letter"])
        frames.append(frame())
    return {"groups": groups, "frames": frames}


def cells() -> dict:
    """Where each letter sits on the unfolded picture: face and square, counted from 0 as the picture is read."""
    key = {}
    for kind, locs in LOCS.items():
        blank = [(p, n, None) for p, n, _ in Cube.solved().stickers]
        key[kind] = {}
        net = Cube([(p, n, LETTER[kind].get((p, n), " ")) for p, n, _ in blank]).net()
        for face, squares in net.items():
            key[kind].update({x: f"{face}{i}" for i, x in enumerate(squares) if x in locs})
    return key
