"""Builds data/slot_cases.json: Winter and Summer Variation, the two ways to finish the last slot and the corners in one go.

The last layer's edges already show yellow, the pair is joined on top, and instead of the plain insert (R U' R' for Winter,
R U R' for Summer) an alg puts the pair in and turns every corner yellow side up. Which cases there are is counted here: the
three corners you see can each lie three ways, and the fourth follows from them, so there are 27.

The algs come from SpeedCubeDB's pages, saved as data/raw/set_WV.html and set_SV.html (from "scdb"), and from our own search
(from "app"), with R and U and at most one of F, L and D, met in the middle. Every one is played on the simulator.
"shortest" comes from a second search with all face turns: no alg of any kind has fewer, turns of the top before it aside.
Run: python -m pipeline.slot_cases"""
from __future__ import annotations

import json
import sys
import time
from concurrent.futures import ProcessPoolExecutor
from functools import lru_cache
from itertools import product
from pathlib import Path

from . import clue_words, normal
from .cube import Cube, parse_moves
from .ingest import parse_page

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "slot_cases.json"
SETS = {"wv": ("Winter Variation", "R U' R'"), "sv": ("Summer Variation", "R U R'")}
GENS = {"RU": (8, 7), "RUF": (6, 6), "RUL": (6, 6), "RUD": (6, 6)}       # sides: depth back from solved, depth on from the case
TURNS = ("", "U", "U2", "U'")
KEEP = 6
FULL = "RUFLDB"
BACK, ON = 5, 5                                                          # all face turns: proves lengths up to BACK + ON
# How a turn sits in the fingers, two hands: R and U are free, the others need a finger moved or the grip changed. Our judgement.
EASE = {"R": 1, "U": 1, "F": 1.5, "L": 1.4, "D": 1.7, "B": 2.4, "r": 1.3, "l": 1.8, "f": 2, "u": 2.2, "d": 2.2, "b": 3,
        "M": 2.6, "S": 3.5, "E": 3.5, "x": .8, "y": 1.4, "z": 1.6}
OPPOSITE_FIRST = {"D": "U", "L": "R", "B": "F"}                          # of two turns that pass each other, one order is enough


def undo(alg: str) -> str:
    return " ".join(m[:-1] if m[-1] == "'" else m if m[-1] == "2" else m + "'" for m in reversed(alg.split()))


def join(*parts: str) -> str:
    return " ".join(p for p in parts if p)


# ---------------- the cube as 54 places ----------------
_SPOTS = [(p, n) for p, n, _ in Cube.solved().stickers]


def _perm(move: str) -> bytes:
    """new[i] = old[perm[i]]"""
    marked = Cube([(p, n, i) for i, (p, n) in enumerate(_SPOTS)]).apply(move)
    at = {(p, n): i for p, n, i in marked.stickers}
    return bytes(at[s] for s in _SPOTS)


PERM = {f + x: _perm(f + x) for f in FULL for x in ("", "2", "'")}
_PAD = bytes(256 - len(_SPOTS))


def play(state: bytes, moves: str) -> bytes:
    for m in moves.split():
        state = PERM[m].translate(state + _PAD)
    return state


def generic(cube: Cube) -> bytes:
    """What matters here: every sticker of the two lower layers by name, of the last layer only whether it is yellow."""
    colours: dict = {}
    for p, _, c in cube.stickers:
        colours.setdefault(p, set()).add(c)
    at = {(p, n): (p, c) for p, n, c in cube.stickers}
    home = {(p, c): i for i, (p, n, c) in enumerate(Cube.solved().stickers)}
    piece = {frozenset(cs): p for p, cs in _colours(Cube.solved()).items()}
    out = []
    for s in _SPOTS:
        p, c = at[s]
        cs = frozenset(colours[p])
        out.append((100 if c == "Y" else 101) if "Y" in cs and len(cs) > 1 else home[piece[cs], c])
    return bytes(out)


def _colours(cube: Cube) -> dict:
    out: dict = {}
    for p, _, c in cube.stickers:
        out.setdefault(p, set()).add(c)
    return out


SOLVED = generic(Cube.solved())


# ---------------- the cases ----------------
# the last layer's corners, and each one's stickers clockwise from the top
CORNERS = {"front left": ((-1, 1, 1), ((0, 1, 0), (-1, 0, 0), (0, 0, 1))), "front right": ((1, 1, 1), ((0, 1, 0), (0, 0, 1), (1, 0, 0))),
           "back right": ((1, 1, -1), ((0, 1, 0), (1, 0, 0), (0, 0, -1))), "back left": ((-1, 1, -1), ((0, 1, 0), (0, 0, -1), (-1, 0, 0)))}
FACE = {(0, 0, 1): "front", (1, 0, 0): "right", (0, 0, -1): "back", (-1, 0, 0): "left", (0, 1, 0): "top"}
_IDX = {s: i for i, s in enumerate(_SPOTS)}


def seen(state: bytes) -> dict[str, str]:
    """For every corner of the last layer that is on top, the side its yellow sticker faces."""
    out = {}
    for name, (p, normals) in CORNERS.items():
        got = [state[_IDX[p, n]] for n in normals]
        if 100 in got:
            out[name] = FACE[normals[got.index(100)]]
    return out


def starts(kind: str) -> list[bytes]:
    """The 27 positions of one set, all with the pair where the plain insert takes it from."""
    base = generic(Cube.solved().apply(undo(SETS[kind][1])))
    # the corners of the last layer: the three on top, and the one down in the slot, each with its places clockwise
    spots = [[_IDX[CORNERS[c][0], n] for n in CORNERS[c][1]] for c in seen(base)]
    spots.append([_IDX[(1, -1, 1), n] for n in ((0, -1, 0), (1, 0, 0), (0, 0, 1))])
    now = [next(i for i, x in enumerate(places) if base[x] == 100) for places in spots]
    out = []
    # the three you see lie any way; the fourth makes up the difference, as twists always add to a whole turn
    for twists in product(range(3), repeat=3):
        last = (now[3] - sum(t - n for t, n in zip(twists, now))) % 3
        s = bytearray(base)
        for places, t in zip(spots, (*twists, last)):
            for i, x in enumerate(places):
                s[x] = 100 if i == t else 101
        out.append(bytes(s))
    return out


# ---------------- the search ----------------
def _follows(sides: str) -> dict:
    """The turns that may come after a turn of each side (None: at the start)."""
    out = {}
    for last in (None, *sides):
        out[last] = [(m, f, PERM[m]) for f in sides if f != last and OPPOSITE_FIRST.get(last) != f for m in (f, f + "2", f + "'")]
    return out


def _back(sides: str, depth: int, keep: int) -> dict[bytes, list[str]]:
    """Every position within so many turns of solved, with up to `keep` shortest ways from it to solved."""
    nxt = _follows(sides)
    seen_at: dict[bytes, list[str]] = {SOLVED: [""]}
    front = [(SOLVED, None)]
    for _ in range(depth):
        new: dict[bytes, list[str]] = {}
        more = []
        for s, last in front:
            table = s + _PAD
            ways = seen_at[s]
            for m, f, p in nxt[last]:
                n = p.translate(table)
                if n in seen_at:
                    continue
                got = new.get(n)
                if got is None:
                    got = new[n] = []
                    more.append((n, f))
                for w in ways:
                    if len(got) >= keep:
                        break
                    got.append(join(undo(m), w))
        seen_at.update(new)
        front = more
    return seen_at


def _on(start: bytes, sides: str, depth: int, table: dict) -> list[str]:
    """Algs (with a turn of the top before them if they need one) that join the case to a position near solved."""
    nxt = _follows(sides)
    first = [(play(start, u), None, u) for u in TURNS]
    done = {s for s, _, _ in first}
    out, front = [], first
    for d in range(depth + 1):
        for s, _, way in front:
            for rest in table.get(s, ()):
                out.append(join(way, rest))
        if d == depth:
            break
        new = []
        for s, last, way in front:
            t = s + _PAD
            for m, f, p in nxt[last]:
                if d == 0 and f == "U":                                  # the turns of the top are all among the starts
                    continue
                n = p.translate(t)
                if n not in done:
                    done.add(n)
                    new.append((n, f, join(way, m)))
        front = new
    return out


def split(alg: str) -> tuple[str, str]:
    """The turn of the top before the alg, and the alg without it and without one after it."""
    moves = alg.split()
    turn = moves.pop(0) if moves and moves[0][0] == "U" else ""
    while moves and moves[-1][0] == "U":
        moves.pop()
    return turn, " ".join(moves)


def cost(alg: str) -> float:
    """How well an alg turns, lower is better: easy sides, few turns, and few different sides."""
    moves = alg.split()
    extra = len({m[0] for m in moves} - {"R", "U"})
    return round(sum(EASE[m[0]] + (.3 if m.endswith("2") else 0) for m in moves) + extra * .8, 2)


@lru_cache(None)
def _full() -> dict[bytes, int]:
    """How far from solved every position within BACK turns is, all face turns allowed."""
    nxt = _follows(FULL)
    far = {SOLVED: 0}
    front = [(SOLVED, None)]
    for d in range(1, BACK + 1):
        new = []
        for s, last in front:
            t = s + _PAD
            for _, f, p in nxt[last]:
                n = p.translate(t)
                if n not in far:
                    far[n] = d
                    new.append((n, f))
        front = new
    return far


def least(start: bytes) -> int | None:
    """The fewest face turns for this case after any turn of the top; None when that is more than BACK + ON."""
    far, nxt = _full(), _follows(FULL)
    front = [(play(start, u), None) for u in TURNS]
    done = {s for s, _ in front}
    for d in range(ON):
        hit = [far[s] for s, _ in front if s in far]
        if hit:                                                          # the first hit is the shortest: nearer ones would have hit before
            return d + min(hit)
        if d == ON - 1:
            break
        new = []
        for s, last in front:
            t = s + _PAD
            for _, f, p in nxt[last]:
                n = p.translate(t)
                if n not in done:
                    done.add(n)
                    new.append((n, f))
        front = new
    # the last turn is looked up without keeping the positions
    get, best = far.get, None
    for s, last in front:
        t = s + _PAD
        for _, _, p in nxt[last]:
            got = get(p.translate(t))
            if got is not None and (best is None or got < best):
                best = got
    return None if best is None else ON + best


# ---------------- words ----------------
def write_clues(cases: list[dict]) -> None:
    """Where yellow shows on the corners you see, told apart from the other cases of the group."""
    seen = {c["id"]: clue_words.look(c["setup"]) for c in cases}
    for c in cases:
        shown = seen[c["id"]]
        others = [seen[o["id"]] for o in cases if (o["set"], o["group"]) == (c["set"], c["group"]) and o is not c]
        c["clue"] = clue_words.yellow_clue(shown, others, clue_words.last_layer_corners(shown))


GROUPS = ("All three corners yellow on top", "Two corners yellow on top", "One corner yellow on top", "No yellow corner on top")


def group(s: bytes) -> str:
    return GROUPS[3 - list(seen(s).values()).count("top")]


# ---------------- the listed algs ----------------
def length(alg: str) -> int:
    return sum(m[0] not in "xyz" for m in alg.split())


def does(cube: Cube, moves: str) -> bool:
    """The two lower layers solved and the whole top yellow."""
    end = cube.apply(moves)
    return end.f2l_solved() and end.u_layer_mask()[:9] == "1" * 9


def listed(raw: Path, kind: str, cubes: list[Cube]) -> list[dict[str, str]]:
    """For every case of a set, the algs of SpeedCubeDB that do it, each with the turn of the top it needs first.
    What does none of the cases from this picture is named and left out."""
    page = raw / f"set_{kind.upper()}.html"
    out: list[dict[str, str]] = [{} for _ in cubes]
    for case in parse_page(page.read_text("utf-8")):
        for text in (a for algs in case.algs.values() for a in algs):
            moves = parse_moves(normal.clean(text))
            while moves and moves[0][0] == "U":
                moves.pop(0)
            while moves and moves[-1][0] in "Uxyz":
                moves.pop()
            alg = " ".join(moves)
            got = next(((i, u) for u in TURNS for i, c in enumerate(cubes) if alg and does(c, join(u, alg))), None)
            if got is None:
                print("left out, does none of the cases:", kind, case.name, text, file=sys.stderr)
                continue
            out[got[0]].setdefault(alg, got[1])
    return out


# ---------------- all of it ----------------
def choose(mine: dict[str, str], theirs: dict[str, str]) -> list[tuple[str, str, str]]:
    """(turn, alg, from): the best turning first, then others that start differently or use other sides."""
    turns = {**mine, **theirs}
    rank = lambda a: (cost(a) + (.3 if turns[a] else 0), a)
    best: dict = {}                                          # one alg in two spellings: the one that turns best stays
    for alg in sorted(turns, key=rank):
        best.setdefault(normal.key(alg), alg)
    listed_too = {normal.key(a) for a in theirs}
    theirs = {a: turns[a] for k, a in best.items() if k in listed_too}
    order = sorted(best.values(), key=rank)
    out: list[str] = []
    for alg in order:
        if len(out) == KEEP or len(out) >= 2 and cost(alg) > cost(order[0]) * 1.6 + 1:
            break
        sides = {m[0] for m in alg.split()}
        if sum({m[0] for m in a.split()} == sides for a in out) >= 2 or any(a.split()[:4] == alg.split()[:4] for a in out):
            continue
        out.append(alg)
    out += [a for a in order if a not in out][:max(0, 2 - len(out))]
    # the shortest there is here and the best of the listed ones are always among them
    for must in (min(order, key=lambda a: (length(a), cost(a))), min(theirs, key=rank, default=None)):
        if must and must not in out and not any(a in theirs if must in theirs else length(a) <= length(must) for a in out):
            out = out[:KEEP - 1] + [must]
    return [(turns[a], a, "scdb" if a in theirs else "app") for a in sorted(out, key=rank)]


def _ours(ways: list[str]) -> dict[str, str]:
    best: dict[str, str] = {}
    for w in ways:
        turn, alg = split(normal.clean(w))
        if alg and (alg not in best or (len(turn), turn) < (len(best[alg]), best[alg])):
            best[alg] = turn
    return best


def _search(sides: str) -> list[list[str]]:
    back, on = GENS[sides]
    table = _back(sides, back, 3)
    return [_on(s, sides, on, table) for kind in SETS for s in starts(kind)]


def build(raw: Path = ROOT / "data" / "raw") -> dict:
    began = time.time()
    all_starts = [(kind, i, s) for kind in SETS for i, s in enumerate(starts(kind))]
    with ProcessPoolExecutor(2) as pool:
        found = list(pool.map(_search, GENS))
        print("algs found", round(time.time() - began), "s", file=sys.stderr, flush=True)
        fewest = list(pool.map(least, [s for _, _, s in all_starts], chunksize=27))
    print("shortest proven for", sum(f is not None for f in fewest), "of", len(fewest), round(time.time() - began), "s", file=sys.stderr, flush=True)

    ours = [_ours([w for per in found for w in per[n]]) for n in range(len(all_starts))]
    # a picture of every case, from our own best alg: it has face turns only, so the cube stays as it is held
    setups = []
    for mine in ours:
        best = min(mine, key=lambda a: (cost(a) + (.3 if mine[a] else 0), a))
        setups.append(undo(join(mine[best], best)))
    cubes = [Cube.solved().apply(x) for x in setups]
    theirs: list[dict[str, str]] = []
    for kind in SETS:
        theirs += listed(raw, kind, [c for c, (k, _, _) in zip(cubes, all_starts) if k == kind])
    print("listed algs placed", round(time.time() - began), "s", file=sys.stderr, flush=True)

    cases = []
    for n, (kind, _, s) in enumerate(all_starts):
        assert generic(cubes[n]) == s, (kind, setups[n])
        # None means the second search saw nothing up to BACK + ON turns, so an alg with one more is still the shortest
        least_here = fewest[n] if fewest[n] is not None else BACK + ON + 1
        rows = []
        for turn, alg, source in choose(ours[n], theirs[n]):
            assert does(cubes[n], join(turn, alg)), (kind, setups[n], alg)
            moves = length(alg)
            slices = any(m[0] in "MES" for m in alg.split())             # a slice is two turns to the second search
            assert slices or moves >= least_here, (kind, alg)
            rows.append({"alg": alg, "turn": turn, "last": "", "moves": moves, "shortest": not slices and moves == least_here, "from": source})
        cases.append({"set": kind, "group": group(s), "setup": setups[n], "clue": "", "odds": [1, 27],
                      "net": cubes[n].net(), "view": cubes[n].view27(), "algs": rows})

    # two cases that turn equally well keep the order they had, because the number is the id a learner's progress is saved under
    before = {c["setup"]: n for n, c in enumerate(json.loads(OUT.read_text("utf-8"))["cases"])} if OUT.exists() else {}
    cases.sort(key=lambda c: (list(SETS).index(c["set"]), GROUPS.index(c["group"]), cost(c["algs"][0]["alg"]), before.get(c["setup"], len(before)), c["setup"]))
    number = dict.fromkeys(SETS, 0)
    out = []
    for c in cases:
        number[c["set"]] += 1
        kind, k = c["set"], number[c["set"]]
        out.append({"id": f"{kind}-{k}", "name": f"{SETS[kind][0].split()[0]} {k}", **c})
    write_clues(out)
    return {"source": "speedcubedb.com, and our own search", "cases": out}


@lru_cache(None)
def load() -> dict:
    from .paths import bundle_root
    return json.loads((bundle_root() / "data" / "slot_cases.json").read_text("utf-8"))


if __name__ == "__main__":
    if "--clues" in sys.argv:                                                # only the words, from the file as it is
        clue_words.rewrite(OUT, write_clues)
        sys.exit()
    data = build()
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(len(data["cases"]), "cases,", sum(len(c["algs"]) for c in data["cases"]), "algs,", OUT.stat().st_size // 1024, "KB", file=sys.stderr)
