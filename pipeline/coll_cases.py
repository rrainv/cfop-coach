"""Builds data/coll_cases.json: COLL, the corners of the last layer solved while its edges stay oriented.

Which cases there are is counted, not looked up: every way the four corners can lie, up to turns of the top before and after.
That is 42, the 40 with a corner to turn and the two where the corners only have to change places. The algs come from
SpeedCubeDB's COLL page, saved in data/raw/ (its numbers name the cases), and from our own: a search that meets in the middle
from a small group of moves, and pieces of the OLL and PLL algs already in data/cfop_dataset.json joined together. Every alg is
played on the simulator. Run: python -m pipeline.coll_cases"""
from __future__ import annotations

import json
import sys
import time
from functools import lru_cache
from itertools import combinations, permutations, product
from pathlib import Path

from . import normal
from .algs import mirror_alg
from .cube import Cube, parse_moves
from .ingest import parse_page

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "coll_cases.json"
TURNS = ("", "U", "U2", "U'")
KEEP = 6                                                                     # algs of a case, or the listed ones and two of ours
PAGE = {"S": "sune", "AS": "antisune", "H": "h", "Pi": "pi", "U": "u", "T": "t", "L": "l"}
LONGEST = 17
TOTAL = 648                                                                  # ways the four corners can lie
# the shapes of the corners, by the OLL case that shows each of them with the edges done
SHAPES = (("sune", "Sune", 27), ("antisune", "Antisune", 26), ("h", "H", 21), ("pi", "Pi", 22), ("u", "U", 23), ("t", "T", 24), ("l", "L", 25))
ORIENTED = ("cp", "Corners oriented")
# a judgement of what a turn costs with two hands: a quarter turn, a half turn
COST = {"R": (1, 1.4), "U": (1, 1.3), "r": (1.2, 1.7), "L": (1.4, 1.9), "D": (1.4, 2), "F": (1.5, 2.1), "M": (1.8, 2.2), "f": (2, 2.7),
        "l": (2, 2.7), "d": (2, 2.7), "u": (1.9, 2.6), "B": (2.4, 3.2), "b": (2.8, 3.6), "E": (3, 3.5), "S": (3, 3.5), "x": (.8, 1.2), "y": (1.2, 1.6), "z": (1.5, 2)}
# move groups with how deep the search goes from each end
GROUPS = (("RU", 10, 10), ("RUF", 7, 6), ("RUL", 7, 6), ("RUD", 7, 6), ("RUr", 6, 6), ("RUFL", 6, 5), ("RUFD", 6, 5))


# ---------------- the cube as 54 letters ----------------
_STICKERS = Cube.solved().stickers
_AT = {(p, n): i for i, (p, n, _) in enumerate(_STICKERS)}
_PAD = bytes(256 - 54)
SAME = bytes(range(54))


def _move(token: str) -> bytes:
    """The permutation of a move: ``perm.translate(state + pad)`` is the state after it."""
    moved = Cube([(p, n, i) for i, (p, n, _) in enumerate(_STICKERS)]).apply([token]).stickers
    out = [0] * 54
    for p, n, i in moved:
        out[_AT[p, n]] = i
    return bytes(out)


@lru_cache(None)
def move(token: str) -> bytes:
    return _move(token)


def then(state: bytes, perm: bytes) -> bytes:
    return perm.translate(state + _PAD)


def perm_of(alg: str) -> bytes:
    out = SAME
    for t in parse_moves(alg):
        out = then(out, move(t))
    return out


def _solved_blank() -> bytes:
    """Solved, but the side stickers of the last layer's edges are blank: COLL does not care where those edges go."""
    return bytes(ord("X") if p[1] == 1 and n[1] == 0 and sum(map(abs, p)) == 2 else ord(c) for p, n, c in _STICKERS)


SOLVED = _solved_blank()
GOALS = {then(SOLVED, perm_of(t)): t for t in TURNS}                        # solved, up to a turn of the top
CENTRES = tuple(i for i, (p, n, _) in enumerate(_STICKERS) if p == n)
RESTORE = {bytes(then(SOLVED, move(y))[i] for i in CENTRES) if y else bytes(SOLVED[i] for i in CENTRES): back
           for y, back in (("", ""), ("y", "y'"), ("y2", "y2"), ("y'", "y"))}


# ---------------- the corners ----------------
def _corner_spots() -> tuple:
    """For the four places of the top, the sticker on top and then the two sides, turning the same way at each."""
    top = [i for i, (p, n, _) in enumerate(_STICKERS) if p == (1, 1, 1)]
    a = _AT[(1, 1, 1), (0, 1, 0)]
    first = (a, _AT[(1, 1, 1), (0, 0, 1)], _AT[(1, 1, 1), (1, 0, 0)])
    assert set(first) == set(top)
    out = [first]
    for _ in range(3):
        u = move("U")
        out.append(tuple(u.index(i) for i in out[-1]))                      # where U takes each sticker
    return tuple(out)


CORNERS = _corner_spots()
PIECES = tuple(tuple(SOLVED[i] for i in c) for c in CORNERS)
_NUMBER = {frozenset(p): k for k, p in enumerate(PIECES)}


def state_of(cp: tuple, co: tuple) -> bytes:
    """The piece ``cp[i]`` in place i, with its yellow sticker moved ``co[i]`` on from the top."""
    out = bytearray(SOLVED)
    for i, spots in enumerate(CORNERS):
        for k in range(3):
            out[spots[(co[i] + k) % 3]] = PIECES[cp[i]][k]
    return bytes(out)


def read(state: bytes) -> tuple[tuple, tuple]:
    cp, co = [], []
    for spots in CORNERS:
        got = [state[i] for i in spots]
        cp.append(_NUMBER[frozenset(got)])
        co.append(got.index(ord("Y")))
    return tuple(cp), tuple(co)


def turned(cp: tuple, co: tuple, a: int, k: int = 0) -> tuple[tuple, tuple]:
    """The top turned ``a`` quarter turns, and the pieces named ``k`` further on (a turn of the top after the alg)."""
    cp = tuple((x + k) % 4 for x in cp)
    return cp[-a:] + cp[:-a] if a else cp, co[-a:] + co[:-a] if a else co


def key_of(cp: tuple, co: tuple) -> tuple:
    return min(turned(cp, co, a, k) for a in range(4) for k in range(4))


def classes() -> dict:
    """{case key: how many of the 648 ways the corners can lie are this case}, the solved one too."""
    out: dict = {}
    for cp in permutations(range(4)):
        for t in product(range(3), repeat=3):
            key = key_of(cp, (*t, -sum(t) % 3))
            out[key] = out.get(key, 0) + 1
    return out


def _twist_class(co: tuple) -> tuple:
    return min(co[i:] + co[:i] for i in range(4))


# ---------------- what an alg does ----------------
def cost(alg: str) -> float:
    return round(sum(COST[t[0]][t[1:2] == "2"] for t in parse_moves(alg)), 1)


def tidy(alg: str) -> str:
    """Turns of the same side next to each other made into one, and nothing before or after that is only how you hold it."""
    out: list[str] = []
    for t in parse_moves(alg):
        if out and out[-1][0] == t[0]:
            n = sum({"": 1, "2": 2, "'": 3}[x[1:]] for x in (out.pop(), t)) % 4
            if n:
                out.append(t[0] + ("", "", "2", "'")[n])
        else:
            out.append(t)
    while out and out[0][0] in "Uy":
        out.pop(0)
    while out and out[-1][0] in "Uy":
        out.pop()
    return " ".join(out)


def fits(state: bytes, alg: str) -> tuple[str, str] | None:
    """The turn of the top before this alg and the one after it, or None when it does not solve the corners and keep
    the edges oriented. An alg that leaves the cube turned round is fine, one that leaves it tipped over is not."""
    perm = perm_of(alg)
    for turn in TURNS:
        end = then(then(state, perm_of(turn)), perm)
        back = RESTORE.get(bytes(end[i] for i in CENTRES))
        if back is None:
            continue
        end = then(end, perm_of(back))
        for goal, t in GOALS.items():
            if end == goal:
                return turn, TURNS[-TURNS.index(t) % 4]
    return None


# ---------------- the search ----------------
def _moves(faces: str) -> list[str]:
    return [f + k for f in faces for k in ("", "2", "'")]


def _walk(start: bytes, faces: str, depth: int) -> dict:
    """Every state up to ``depth`` moves away, with one of the shortest ways there as numbers of moves."""
    names = _moves(faces)
    tables = [move(n) for n in names]
    # after a face, not that face again, and of two faces that do not touch only one order
    late = {("L", "R"), ("D", "U")}
    follow = {f: [(i, tables[i]) for i, n in enumerate(names) if n[0] != f and (f, n[0]) not in late] for f in faces}
    every = list(enumerate(tables))
    seen, now = {start: b""}, [(start, b"")]
    for _ in range(depth):
        new = []
        for s, way in now:
            padded = s + _PAD
            for i, t in (follow[names[way[-1]][0]] if way else every):
                v = t.translate(padded)
                if v not in seen:
                    seen[v] = path = way + bytes((i,))
                    new.append((v, path))
        now = new
    return seen


def _back(name: str) -> str:
    return name if name.endswith("2") else name[:-1] if name.endswith("'") else name + "'"


def search(states: dict, found: dict, faces: str, deep: int, near: int) -> None:
    names = _moves(faces)
    ends = _walk(SOLVED, faces, deep)
    for cid, state in states.items():
        for middle, way in _walk(state, faces, near).items():
            tail = ends.get(middle)
            if tail is not None:
                alg = [names[i] for i in way] + [_back(names[i]) for i in reversed(tail)]
                if 6 < len(alg) <= LONGEST + 3:
                    found[cid].setdefault(" ".join(alg), "app")


# ---------------- what we know already, joined ----------------
def _known() -> list[str]:
    data = json.loads((ROOT / "data" / "cfop_dataset.json").read_text("utf-8"))["stages"]
    out: dict = {}
    for kind in ("oll", "pll"):
        for c in data[kind]:
            for a in c["algs"]:
                text = " ".join(parse_moves(a["alg"]))
                inverse = " ".join(_back(t) for t in reversed(text.split()))
                for x in (text, mirror_alg(text), inverse, mirror_alg(inverse)):
                    out.setdefault(tidy(x), None)
    return [a for a in out if a]


def joined(states: dict, found: dict) -> None:
    """Each known alg on its own, inside a set-up move, and two of them with a turn of the top between."""
    index = {then(s, perm_of(t)): cid for cid, s in states.items() for t in TURNS}
    pool = []
    short = [a for a in _known() if len(a.split()) <= 14]
    wrapped = short + [f"{s} {a} {_back(s)}" for a in short for s in ("F", "F'", "R", "R'", "r", "r'", "R2", "L'", "f", "f'")]
    for alg in wrapped:
        perm = perm_of(alg)
        inverse = bytes(sorted(range(54), key=perm.__getitem__))
        back = RESTORE.get(bytes(then(SOLVED, perm)[i] for i in CENTRES))
        if back is None:
            continue
        for goal in GOALS:                                                   # which case does it finish?
            cid = index.get(then(then(goal, perm_of(back_to(back))), inverse))
            if cid and len(alg.split()) <= LONGEST + 2:
                found[cid].setdefault(tidy(alg), "app")
    pieces = [a for a in short if len(a.split()) <= 11]
    for alg in pieces:
        perm = perm_of(alg)
        if RESTORE.get(bytes(then(SOLVED, perm)[i] for i in CENTRES)) == "":
            pool.append((alg, perm, bytes(sorted(range(54), key=perm.__getitem__))))
    mids = [(t, bytes(sorted(range(54), key=perm_of(t).__getitem__))) for t in TURNS]
    goals = list(GOALS)
    for second, _, second_inv in pool:
        heads = [(goal, then(goal, second_inv)) for goal in goals]
        for mid, mid_inv in mids:
            befores = [then(s, mid_inv) for _, s in heads]
            for first, _, first_inv in pool:
                padded = None
                for s in befores:
                    padded = first_inv.translate(s + _PAD)
                    cid = index.get(padded)
                    if cid:
                        alg = tidy(f"{first} {mid} {second}")
                        if 6 < len(alg.split()) <= LONGEST:
                            found[cid].setdefault(alg, "app")


def back_to(rotation: str) -> str:
    """The turn of the whole cube that ``rotation`` undoes."""
    return _back(rotation) if rotation else ""


def choose(state: bytes, listed: list[str], ours: dict) -> list[dict]:
    """The listed algs and the best of ours beside them, cheapest first. No two differ only in the turns of the top."""
    out, seen = [], set()

    def add(alg: str, source: str) -> bool:
        alg = tidy(normal.clean(tidy(alg)))
        shape = " ".join(t for t in alg.split() if t[0] not in "Uxy")
        got = fits(state, alg) if alg and not {shape, normal.key(alg)} & seen else None
        if not got:
            return False
        seen.update((shape, normal.key(alg)))
        out.append({"alg": alg, "turn": got[0], "last": got[1], "moves": sum(t[0] not in "xyz" for t in alg.split()), "shortest": False, "from": source})
        return True

    for alg in sorted(listed, key=lambda a: (cost(tidy(a)), len(tidy(a).split()), tidy(a))):     # of two spellings the first stays
        add(alg, "scdb")
    room = max(2, KEEP - len(out))
    for alg in sorted({tidy(normal.clean(tidy(a))) for a in ours} - {""}, key=lambda a: (cost(a), len(a.split()), a)):
        if room and len(alg.split()) <= LONGEST + 2:
            room -= add(alg, "app")
    return sorted(out, key=lambda a: (cost(a["alg"]), a["moves"], a["alg"]))


def page(cases: list[dict], raw: Path) -> dict:
    """{case id: (number on the page, its algs)}. Which case a page entry is, is seen from what its algs solve."""
    out = {}
    for c in parse_page((raw / "set_COLL.html").read_text("utf-8")):
        shape, number = c.name.split()
        algs = [a for v in c.algs.values() for a in v]
        hits = [o["id"] for o in cases if o["shape"] == PAGE[shape] and any(fits(o["state"], tidy(a)) for a in algs)]
        if len(hits) != 1 or hits[0] in out:
            raise ValueError(f"{c.name} is not one case of ours: {hits}")
        for a in algs:
            if not fits(cases[[o["id"] for o in cases].index(hits[0])]["state"], tidy(a)):
                print("left out, does not solve", c.name, a, file=sys.stderr)
        out[hits[0]] = (int(number), algs)
    return out


# ---------------- the clue ----------------
# the side stickers of the four corners, the front first: (side, which of its two, where it is in the state)
def _seen() -> list:
    out = []
    for side, normal, spots in (("front", (0, 0, 1), ((-1, "left"), (1, "right"))), ("right", (1, 0, 0), ((1, "front"), (-1, "back"))),
                                ("left", (-1, 0, 0), ((1, "front"), (-1, "back"))), ("back", (0, 0, -1), ((-1, "left"), (1, "right")))):
        for v, word in spots:
            pos = (v, 1, normal[2]) if normal[2] else (normal[0], 1, v)
            out.append((side, word, _AT[pos, normal]))
    return out


SEEN = _seen()
OPPOSITE = {frozenset(map(ord, p)) for p in ("GB", "OR", "YW")}
WHERE = {"front": "in front", "right": "on the right side", "left": "on the left side", "back": "at the back"}


def relations(state: bytes) -> set:
    """For every two side stickers that are not yellow: the same colour, the opposite one, or a neighbouring one."""
    out = set()
    for a, b in combinations(range(8), 2):
        x, y = state[SEEN[a][2]], state[SEEN[b][2]]
        if ord("Y") not in (x, y):
            out.add((a, b, "same" if x == y else "opposite" if frozenset((x, y)) in OPPOSITE else "next"))
    return out


def alignments(state: bytes) -> list[bytes]:
    """Every way this case can lie with its yellow stickers where they are now."""
    cp, co = read(state)
    return [state_of(*turned(cp, co, a)) for a in range(4) if turned(cp, co, a)[1] == co]


def _weight(f: tuple) -> tuple:
    a, b, kind = f
    side = {"front": 0, "right": 1, "left": 3, "back": 5}
    return (side[SEEN[a][0]] + side[SEEN[b][0]] + (SEEN[a][0] != SEEN[b][0]), {"same": 0, "opposite": 1, "next": 3}[kind], a, b)


def tell(state: bytes, others: list[bytes]) -> list[tuple]:
    """The least you have to see to know this case among those with the same yellow stickers. Some cases can lie more than one
    way with the yellow where it is (H, and the corners that only change places): what is true every way is said if it can be."""
    ways = [relations(s) for s in alignments(state)]
    rest = [relations(o) for s in others for o in alignments(s)]
    for mine in (set.intersection(*ways), relations(state)):
        mine = sorted(mine, key=_weight)
        for n in (1, 2, 3, 4):
            found = [s for s in combinations(mine, n) if not any(set(s) <= r for r in rest)]
            if found:
                return list(min(found, key=lambda s: (sum(_weight(f)[0] + _weight(f)[1] for f in s), [_weight(f) for f in s])))
    raise ValueError("no clue tells this case apart")


def say(facts: list[tuple]) -> str:
    out = []
    for a, b, kind in facts:
        (sa, wa, _), (sb, wb, _) = SEEN[a], SEEN[b]
        if sa == sb:
            what = {"same": "match", "opposite": "are opposite colours", "next": "are neighbouring colours"}[kind]
            text = f"{WHERE[sa]}, the two corner stickers {what}"
        else:
            what = {"same": "matches", "opposite": "is the opposite colour of", "next": "is a neighbouring colour of"}[kind]
            text = f"the {wa} corner sticker {WHERE[sa]} {what} the {wb} one {WHERE[sb]}"
        out.append(text[0].upper() + text[1:] + ".")
    return " ".join(out)


def hold_text(co: tuple) -> str:
    """Where the yellow stickers are, the same for every case of a group."""
    if not any(co):
        return "All four corners show yellow on top."
    stickers = {CORNERS[i][t] for i, t in enumerate(co) if t}
    parts = []
    for side in ("front", "right", "left", "back"):
        here = [w for s, w, i in SEEN if s == side and i in stickers]
        if len(here) == 2:
            parts.append(f"two yellow stickers {WHERE[side]}")
        elif here:
            parts.append(f"a yellow sticker {WHERE[side]} at the {here[0]}")
    tops = [i for i, t in enumerate(co) if not t]
    names = [_place(CORNERS[i][0]) for i in range(4)]
    if tops:
        parts.append("yellow on top at the " + " and the ".join(names[i] for i in tops))
    else:
        parts.append("no corner with yellow on top")
    text = "Hold it with " + ", ".join(parts[:-1]) + " and " + parts[-1] + "."
    return text


def _place(sticker: int) -> str:
    x, _, z = _STICKERS[sticker][0]
    return f"{'front' if z == 1 else 'back'} {'right' if x == 1 else 'left'}"


# ---------------- all of it ----------------
def _shape_holds() -> dict:
    """{twist class: (id, name, the yellow stickers as the OLL page of this shape holds them)}."""
    data = json.loads((ROOT / "data" / "cfop_dataset.json").read_text("utf-8"))["stages"]["oll"]
    setups = {int(c["id"]): c["fixed_setup"] for c in data}
    out = {}
    for sid, name, number in SHAPES:
        full = Cube.solved().apply(setups[number]).held()
        colour = {(p, n): c for p, n, c in full.stickers}
        co = tuple(next(k for k, i in enumerate(spots) if colour[_STICKERS[i][0], _STICKERS[i][1]] == "Y") for spots in CORNERS)
        out[_twist_class(co)] = (sid, name, co)
    out[0, 0, 0, 0] = (*ORIENTED, (0, 0, 0, 0))
    return out


def _cases() -> list[dict]:
    holds, counts = _shape_holds(), classes()
    order = [s[0] for s in SHAPES] + [ORIENTED[0]]
    out = []
    for key, n in counts.items():
        if key == key_of((0, 1, 2, 3), (0, 0, 0, 0)):
            continue
        sid, name, co = holds[_twist_class(key[1])]
        views = [turned(*key, a, k) for a in range(4) for k in range(4)]
        views = sorted({v for v in views if v[1] == co})
        # where there is a choice: matching stickers in front, then on the right, then the front right corner at home
        def rank(v):
            got = relations(state_of(*v))
            return (-((0, 1, "same") in got), -((2, 3, "same") in got), v[0][0] != 0, v)
        best = min(views, key=rank)
        out.append({"shape": sid, "group": name, "odds": [n, TOTAL], "state": state_of(*best)})
    out.sort(key=lambda c: (order.index(c["shape"]), read(c["state"])))
    number: dict = {}
    for c in out:
        number[c["shape"]] = number.get(c["shape"], 0) + 1
        c["id"] = f"coll-{c['shape']}-{number[c['shape']]}"
        c["name"] = f"{c['group']} {number[c['shape']]}"
    for c in out:
        if c["shape"] == "cp":
            adjacent = any((i, i + 1, "same") in relations(a) for i in (0, 2, 4, 6) for a in alignments(c["state"]))
            c["name"] = "Adjacent corner swap" if adjacent else "Diagonal corner swap"
    return out


SWAPS = {"Adjacent corner swap": "Exactly one side has two corner stickers that match. Turn the top to bring them to the front.",
         "Diagonal corner swap": "No side has two corner stickers that match: in front they are opposite colours, and so on all the way round."}


def build(say_time=lambda text: None, raw: Path = ROOT / "data" / "raw") -> dict:
    started = time.time()
    cases = _cases()
    listed = page(cases, raw)
    for c in cases:                                                          # numbered as the page numbers them
        if c["id"] in listed:
            number, c["listed"] = listed[c["id"]]
            c["number"], c["name"] = number, f"{c['group']} {number}"
    for c in cases:
        c["id"] = f"coll-{c['shape']}-{c.get('number', c['id'].rsplit('-', 1)[1])}"
    cases.sort(key=lambda c: (([s[0] for s in SHAPES] + [ORIENTED[0]]).index(c["shape"]), c["id"]))
    states = {c["id"]: c["state"] for c in cases}
    found: dict = {cid: {} for cid in states}
    joined(states, found)
    say_time(f"joined known algs: {sum(map(bool, found.values()))} cases, {time.time() - started:.0f}s")
    for faces, deep, near in GROUPS:
        search(states, found, faces, deep, near)
        say_time(f"<{','.join(faces)}>: {sum(map(bool, found.values()))} cases, {time.time() - started:.0f}s")
    out = []
    for c in cases:
        algs = choose(c["state"], c.get("listed", []), found[c["id"]])
        if not algs:
            raise ValueError(f"no alg for {c['name']}")
        # the picture is what the first alg that keeps the centres leaves when undone, so the setup is exactly it
        setup = next(s for a in algs if (s := setup_of(c["state"], a)))
        state = c["state"]
        real = Cube.solved().apply(setup).held()
        others = [o["state"] for o in cases if o["shape"] == c["shape"] and o is not c]
        # with all yellow on top there are only two cases, and one plain look at all four sides tells them apart
        facts = [] if c["shape"] == "cp" else tell(state, others)
        hold = hold_text(read(state)[1])
        clue = SWAPS[c["name"]] if c["shape"] == "cp" else say(facts)
        if any(not set(facts) <= relations(a) for a in alignments(state)):
            hold += " The yellow can be like this in more than one way: turn the top until the clue fits."
        out.append({"id": c["id"], "set": "coll", "group": c["group"], "shape": c["shape"], "name": c["name"], "odds": c["odds"],
                    "setup": setup, "clue": clue, "tell": facts, "hold": hold,
                    "pic": {"view": real.view27(), "bl": real.back_left()}, "algs": algs})
    return {"source": "speedcubedb.com/a/3x3/COLL", "cases": out}


def setup_of(state: bytes, a: dict) -> str | None:
    """Moves from solved that leave exactly this picture: the alg undone."""
    moves = [_back(t) for t in reversed(f"{a['turn']} {a['alg']} {a['last']}".split())]
    for turn in TURNS:                                                       # the turn that was left over comes out as a turn here
        text = " ".join(moves + [turn]).strip()
        perm = perm_of(text)
        if then(SOLVED, perm) == state:
            return text
    return None


@lru_cache(None)
def load() -> dict:
    from .paths import bundle_root
    return json.loads((bundle_root() / "data" / "coll_cases.json").read_text("utf-8"))


@lru_cache(None)
def by_id() -> dict[str, dict]:
    return {c["id"]: c for c in load()["cases"]}


if __name__ == "__main__":
    data = build(lambda text: print(text, file=sys.stderr, flush=True))
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(len(data["cases"]), "cases,", sum(len(c["algs"]) for c in data["cases"]), "algs,", OUT.stat().st_size // 1024, "KB", file=sys.stderr)
