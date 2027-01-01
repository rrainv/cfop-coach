"""Builds data/mega_cases.json: the Megaminx cases, in the order of a solve, as five sets:
"pair"  the last pair next to the top: a corner and an edge go into the slot between F and R,
"eo"    turn the last layer's edges grey side up,
"co"    then its corners,
"ep"    then bring the edges to their sides,
"cp"    then the corners.
Which cases there are is counted, not looked up. The algs come from SpeedCubeDB's Megaminx pages, saved in data/raw/,
and from our own search. Every one is played on the simulator.
What a step does to the parts that come later is left open, so its algs are shorter.

The search: all short move sequences are listed once. Two that leave the lower parts alike differ only on top, so one
followed by the reverse of the other is an alg. Corner cases too long for that are two such algs with a turn between them.
Run: python -m pipeline.mega_cases"""
from __future__ import annotations

import json
import sys
import time
from collections import Counter, defaultdict
from concurrent.futures import ProcessPoolExecutor
from functools import lru_cache
from itertools import combinations, permutations, product
from pathlib import Path

from . import own_puzzles, clue_words, mega
from .ingest import parse_page
from .mega import IX, KEYS, RING, SOLVED, SUFFIX

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "mega_cases.json"
SETS = ("pair", "eo", "co", "ep", "cp")
TURNS = ("", "U", "U2", "U2'", "U'")
KEEP = 5
SLOT = (frozenset(("F", "R", "DR")), frozenset(("F", "R")))
EDGE = [tuple(IX[frozenset(("U", f)), x] for x in ("U", f)) for f in RING]                              # the top sticker first
CORNER = [tuple(IX[frozenset(("U", RING[i], RING[(i + 1) % 5])), x] for x in ("U", RING[i], RING[(i + 1) % 5])) for i in range(5)]
_LOW = [i for i, (p, _) in enumerate(KEYS) if "U" not in p]
_REST = [i for i in _LOW if KEYS[i][0] not in SLOT]
E_AT = ["in front", "on the right", "at the back right", "at the back left", "on the left"]
C_AT = ["front right", "right", "back", "left", "front left"]


def join(*parts: str) -> str:
    return " ".join(p for p in parts if p)


# ---------------- which case it is ----------------
def read(s: tuple) -> tuple:
    """The last layer: at each place the edge that lies there, whether it is flipped, the corner, and how it is twisted."""
    ep, eo, cp, co = [], [], [], []
    for a, b in EDGE:
        eo.append(int(s[a] != "U"))
        ep.append(RING.index(s[b] if s[a] == "U" else s[a]))
    for spots in CORNER:
        c = [s[i] for i in spots]
        t = c.index("U")
        co.append(t)
        cp.append(RING.index(c[(t + 1) % 3]))
    return tuple(ep), tuple(eo), tuple(cp), tuple(co)


def _ways(t: tuple) -> list[tuple]:
    return [t[k:] + t[:k] for k in range(5)]


def _turning(t: tuple) -> tuple:
    return min(_ways(t))


def _placing(t: tuple) -> tuple:
    return min(tuple((x + j) % 5 for x in w) for w in _ways(t) for j in range(5))


def _relative(t: tuple) -> tuple:
    return min(tuple((x - k) % 5 for x in w) for k, w in enumerate(_ways(t)))


_ID = tuple(range(5))


def key(s: tuple) -> tuple | None:
    """(set, which case) of the next step, None when nothing is left but a turn of the top or when more is unsolved."""
    if any(s[i] != SOLVED[i] for i in _REST):
        return None
    if any(s[i] != SOLVED[i] for i in _LOW):
        return "pair", min(_pair_at(mega.play(t, s)) for t in TURNS)
    ep, eo, cp, co = read(s)
    if any(eo):
        return "eo", _turning(eo)
    if any(co):
        return "co", _turning(co)
    if _placing(ep) != _placing(_ID):
        return "ep", _placing(ep)
    k = _relative(tuple((c - ep[0]) % 5 for c in cp))
    return None if k == _ID else ("cp", k)


def _pair_at(s: tuple) -> tuple:
    """Where the two pieces of the slot are: the sticker of the side below, and the F sticker of the edge."""
    out = []
    for piece, mark in ((SLOT[0], "DR"), (SLOT[1], "F")):
        for i, (p, _) in enumerate(KEYS):
            if s[i] == mark and len(p) == len(piece) and {s[IX[p, f]] for f in p} == set(piece):
                out.append(i)
    return tuple(out)


def _all() -> dict[tuple, int]:
    """Every case of the last layer, with how many of its set's positions show it."""
    even = [p for p in permutations(_ID) if sum(p[i] > p[j] for i in range(5) for j in range(i)) % 2 == 0]
    count = Counter()
    count.update(("eo", _turning(t)) for t in product((0, 1), repeat=5) if sum(t) % 2 == 0)
    count.update(("co", _turning(t)) for t in product((0, 1, 2), repeat=5) if sum(t) % 3 == 0)
    count.update(("ep", _placing(p)) for p in even)
    count.update(("cp", _relative(p)) for p in even)
    done = {("eo", (0,) * 5), ("co", (0,) * 5), ("ep", _placing(_ID)), ("cp", _ID)}
    return {k: n for k, n in count.items() if k not in done}


TOTAL = {"eo": 16, "co": 81, "ep": 60, "cp": 60}


def _pairs() -> dict[tuple, int]:
    """Every place the two pieces of the last slot can lie in, the solved one left out."""
    places = {n: [p for p in {q for q, _ in KEYS} if len(p) == n and ("U" in p or p in SLOT)] for n in (2, 3)}
    count = Counter()
    for c in places[3]:
        for f in c:
            for e in places[2]:
                for g in e:
                    at = (IX[c, f], IX[e, g])
                    count["pair", min(tuple(mega._GO["U" + x][i] if x is not None else i for i in at) for x in (None, *SUFFIX.values()))] += 1
    del count["pair", (IX[SLOT[0], "DR"], IX[SLOT[1], "F"])]
    return dict(count)


# ---------------- the search ----------------
_PIECES = mega.EDGES + mega.CORNERS
_ONE = [IX[p, min(p)] for p in _PIECES if "U" not in p and p not in SLOT]                   # one sticker of each piece that must stay
_FREE = [IX[p, min(p)] for p in _PIECES if "U" in p or p in SLOT]
_START = bytes(_ONE + _FREE)
_TABLE = {k: bytes(v) + bytes(range(132, 256)) for k, v in mega._GO.items()}


def _short(sides: tuple, depth: int) -> dict[bytes, tuple]:
    """Every position these sides reach in so many turns, with a shortest way there. It says where each piece has gone."""
    seen, front = {_START: ()}, [_START]
    moves = [(f, f + x, _TABLE[f + x]) for f in sides for x in mega.POWER]
    for _ in range(depth):
        new = []
        for s in front:
            way = seen[s]
            last = mega.split(way[-1])[0] if way else ""
            for f, m, t in moves:
                if f != last and (n := s.translate(t)) not in seen:
                    seen[n] = way + (m,)
                    new.append(n)
        front = new
    return seen


def _reverse(way: tuple) -> tuple:
    return tuple(mega.undo(" ".join(way)).split())


def _find(job: tuple) -> dict[bytes, list[tuple]]:
    """For every effect on the free pieces, the shortest algs with these sides."""
    sides, depth, most, pairs = job
    same = defaultdict(list)
    keep = len(_ONE)
    slot = [_FREE.index(IX[p, min(p)]) for p in SLOT]
    for s, way in _short(sides, depth).items():
        k = s[:keep] if pairs else s[:keep] + bytes(s[keep + i] for i in slot)
        same[k].append((s, way))
    out: dict[bytes, list[tuple]] = {}
    for group in same.values():
        group.sort(key=lambda x: len(x[1]))
        for sa, a in group:
            for sb, b in group:
                if len(a) + len(b) > most:
                    break
                if sa is sb or not a or a[0][0] == "U" or b and (b[0][0] == "U" or mega.split(a[-1])[0] == mega.split(b[-1])[0]):
                    continue
                alg = a + _reverse(b)
                s = _START[keep:]
                for m in alg:
                    s = s.translate(_TABLE[m])
                got = out.setdefault(s, [])
                if len(got) < 12:
                    got.append(alg)
                elif len(alg) < len(got[-1]):
                    got[-1] = alg
                    got.sort(key=len)
    return out


JOBS = [(("R", "U"), 8, 16, False), *(((("R", "U", f)), 6, 11, False) for f in ("F", "L", "BR")),
        (("R", "U"), 7, 13, True), (("R", "U", "F"), 5, 10, True)]
_EASE = {"R": 1, "U": 1, "F": 1.4, "L": 1.3, "BR": 1.8, "BL": 2}


def cost(alg: str) -> float:
    """How we sort the algs: easy sides first, then few turns. Two fifths cost a little more than one. Our own judgement."""
    t = [mega.split(m) for m in alg.split()]
    return round(sum(_EASE.get(f, 2.4) + (.25 if "2" in x else 0) for f, x in t) + len({f for f, _ in t} - {"R", "U"}) * .8, 2)


def _joined(found: dict[bytes, list[tuple]], want: set) -> dict[tuple, set]:
    """Corner cases made of two algs with a turn of the top between them."""
    # only algs that leave the lower parts and every top sticker alone
    good = []
    for s, algs in found.items():
        alg = min(algs, key=lambda a: cost(" ".join(a)))
        alg = alg[:-1] if alg[-1][0] == "U" else alg
        if len(alg) <= 15:
            ep, eo, cp, co = read(mega.play(" ".join(alg)))
            if not any(eo) and not any(co):
                good.append((alg, ep, cp))
    good.sort(key=lambda g: len(g[0]))
    best = {}
    for alg, ep, cp in good:                                              # the easiest for each effect is enough
        if (ep, cp) not in best or cost(" ".join(alg)) < cost(" ".join(best[ep, cp])):
            best[ep, cp] = alg
    out, small = defaultdict(set), sorted(best.items(), key=lambda x: len(x[1]))
    for (e1, c1), a in small:
        for (e2, c2), b in small:
            if len(a) + len(b) > 25:
                break
            for k in range(1, 5):
                # after a the top turns: place i then holds what lay k places further on. b carries places to places
                e = [e1[(x + k) % 5] for x in e2]
                c = [c1[(x + k) % 5] for x in c2]
                if all((e[i] - e[0]) % 5 == i for i in range(5)):
                    # this is the effect of the whole alg on a solved puzzle; the case it solves is the reverse of it
                    whole = " ".join(a + ("U" + SUFFIX[k],) + b)
                    at = key(mega.play(mega.undo(whole)))
                    if at in want:
                        out[at].add(whole)
    return out


# ---------------- algs on a case ----------------
def done(name: str, s: tuple) -> bool:
    if not mega.below_done(s):
        return False
    if name == "pair":
        return True
    if name == "keep":
        return not any(read(s)[1])
    ep, eo, cp, co = read(s)
    return not any(eo) and (name == "eo" or not any(co) and (name in ("co", "top") or _placing(ep) == _placing(_ID) and (name == "ep" or s == SOLVED)))


def fits(name: str, s: tuple, alg: str) -> tuple[str, str] | None:
    """The turn of the top this alg needs first, and the one that finishes the corners. None when it does not do the case."""
    for turn in TURNS:
        t = mega.play(join(turn, alg), s)
        for last in TURNS if name in ("cp", "last") else ("",):
            if done(name, mega.play(last, t)):
                return turn, last
    return None


# ---------------- words ----------------
def _list(words: list[str]) -> str:
    return words[0] if len(words) == 1 else f"{', '.join(words[:-1])} and {words[-1]}"


C_WHERE = ["at the front right", "on the right", "at the back", "on the left", "at the front left"]


def clue(name: str, s: tuple) -> str:
    """Names only what is seen on top, in front and on the right. The clues of the corners, and of the steps that move
    pieces, depend on the other cases of their group: see write_clues."""
    if name == "pair":
        c, e = _pair_at(s)
        (cp, cf), (ep, ef) = KEYS[c], KEYS[e]
        if cp == SLOT[0]:
            first = ("The corner is in the slot, the way it should be." if cf == "DR" else
                     f"The corner is in the slot, lower colour {'in front' if cf == 'F' else 'on the right'}.")
        else:
            i = next(i for i in range(5) if KEYS[CORNER[i][0]][0] == cp)
            spots = CORNER[i]
            # the colour on top says how it is twisted, wherever it lies
            top = next(KEYS[j][1] for j in range(len(KEYS)) if j == c) if cf == "U" else None
            up = next(s[j] for j in spots if KEYS[j][1] == "U")
            first = f"The corner is on top {C_WHERE[i]}, {dict(DR='lower', F='front', R='right')[up]} colour up."
        if ep == SLOT[1]:
            return f"{first} The edge is in the slot{', the way it should be' if ef == 'F' else ', flipped'}."
        i = next(i for i in range(5) if KEYS[EDGE[i][0]][0] == ep)
        return f"{first} The edge is on top {E_AT[i]}, {'front' if ef == 'U' else 'right'} colour up."
    ep, eo, cp, co = read(s)
    up = [E_AT[i] for i in range(5) if not eo[i]]
    return f"Grey edge{'s' if len(up) > 1 else ''} on top: {_list(up)}."


# ---------------- the clues that depend on the group ----------------
def _corner_view(s: tuple) -> tuple:
    """Where grey is on the corners: on top, and at the left and right end of the front and of the right side."""
    co = read(s)[3]
    top = tuple(co[i] == 0 for i in range(5))
    return (top, *((co[RING.index(f) - 1] == 2, co[RING.index(f)] == 1) for f in "FR"))


def _ends(end: tuple) -> str:
    return "both ends" if all(end) else "the left end" if end[0] else "the right end"


def _corner_clue(s: tuple, others: list[tuple]) -> str:
    top, *sides = _corner_view(s)
    up = [C_AT[i] for i in range(5) if top[i]]
    tail = f" Grey corner{'s' if len(up) > 1 else ''} on top: {_list(up)}." if up else " All five corners are twisted."
    said = [(n, words, end) for n, (words, end) in enumerate(zip(("In front", "On the right"), sides), 1) if any(end)]
    text = " ".join(f"{words}: grey at {_ends(end)}." for _, words, end in said) + tail
    if not any(o[0] == top and all(o[n] == end for n, _, end in said) for o in others):
        return text.strip()
    where = " and ".join(f"{words.lower()} at {_ends(end)}" for _, words, end in said)
    return f"In front and on the right, grey shows only {where}.{tail}"


# (name, where) of the pieces whose sides you see, and the number of the place
_SEEN = {"ep": (("The front edge", 0), ("The right edge", 1)),
         "cp": (("The front left corner", 4), ("The front right corner", 0), ("The right corner", 1))}


def _move_clue(name: str, s: tuple, others: list[tuple]) -> str:
    """Where the pieces you see belong: the fewest of them that no other case of the group shows."""
    mine = read(s)[0 if name == "ep" else 2]
    at = E_AT if name == "ep" else C_WHERE
    views = [read(o)[0 if name == "ep" else 2] for o in others]
    said = [(f"{what} is home." if mine[i] == i else f"{what} belongs {at[mine[i]]}.", i) for what, i in _SEEN[name]]
    for n in range(1, len(said) + 1):
        for chosen in combinations(said, n):
            if not any(all(v[i] == mine[i] for _, i in chosen) for v in views):
                return " ".join(text for text, _ in chosen)
    raise ValueError(f"no clue tells this {name} case apart")


def write_clues(cases: list[dict]) -> None:
    """Every clue from the setup of its case."""
    states = {c["id"]: mega.play(c["setup"]) for c in cases}
    for c in cases:
        name, s = c["set"], states[c["id"]]
        # with the corners to move the edges are home, so the top is not turned; anywhere else it may be
        turns = ("",) if name == "cp" else TURNS
        others = [mega.play(t, states[o["id"]]) for o in cases
                  if o["set"] == name and o is not c for t in turns]
        if name == "co":
            c["clue"] = _corner_clue(s, [_corner_view(o) for o in others])
        elif name in _SEEN:
            c["clue"] = _move_clue(name, s, others)
        else:
            c["clue"] = clue(name, s)


EO_NAMES = {(0, 0, 0, 1, 1): "Two side by side", (0, 0, 1, 0, 1): "Two apart", (0, 1, 1, 1, 1): "Four"}


def _group(name: str, k: tuple) -> str:
    if name == "pair":
        c, e = KEYS[k[0]][0] == SLOT[0], KEYS[k[1]][0] == SLOT[1]
        return "Both in the slot" if c and e else "Corner in the slot" if c else "Edge in the slot" if e else "Both on top"
    if name == "co":
        return {3: "Two corners to twist", 2: "Three corners to twist", 1: "Four corners to twist", 0: "Five corners to twist"}[k.count(0)]
    if name == "cp":
        moved = sum(x != i for i, x in enumerate(k))
        return "Three corners" if moved == 3 else "Two pairs trade" if moved == 4 else "All five corners"
    return {"eo": "Edges to flip", "ep": "Edges to move"}[name]


def _listed(raw: Path) -> dict[tuple, dict[str, None]]:
    """The algs of SpeedCubeDB by the case they do, without turns before and after them. What does no case is named and left out."""
    out, left = defaultdict(dict), []
    for page in ("EO", "CO", "EP", "CP"):
        for case in parse_page((raw / f"mega_{page}.html").read_text("utf-8")):
            for text in (a for algs in case.algs.values() for a in algs):
                try:
                    moves = mega.parse(text)
                except ValueError as e:
                    left.append(f"{page} {case.name}: {e}")
                    continue
                while moves and moves[0][0] in "yU":
                    moves = moves[1:]
                while moves and moves[-1][0] in "yU":
                    moves = moves[:-1]
                alg = " ".join(moves)
                k = None if any(m[0] == "y" for m in moves) else key(mega.play(mega.undo(alg)))
                if k and k[0] == page.lower():
                    out[k][alg] = None
                else:
                    left.append(f"{page} {case.name}: {text} does not do a case of this step")
    print(sum(map(len, out.values())), "listed algs for", len(out), "cases; left out:", *left, sep="\n  ", file=sys.stderr)
    return out


def build(raw: Path = ROOT / "data" / "raw") -> dict:
    began, want = time.time(), {**_pairs(), **_all()}
    algs: dict[tuple, set] = defaultdict(set)
    listed = _listed(raw)
    top: dict[bytes, list[tuple]] = defaultdict(list)
    with ProcessPoolExecutor(4) as pool:
        for job, found in zip(JOBS, pool.map(_find, JOBS)):
            print(job, len(found), "effects", round(time.time() - began), "s", file=sys.stderr, flush=True)
            for effect, ways in found.items():
                k = key(mega.play(mega.undo(" ".join(ways[0]))))          # the same effect is the same case
                if k in want and (k[0] == "pair") == job[3]:
                    algs[k] |= {" ".join(w[:-1] if w[-1][0] == "U" else w) for w in ways}   # a last turn of the top is no part of an alg
                if not job[3]:
                    top[effect] += ways
    for k, ways in _joined(top, {k for k in want if k[0] == "cp"}).items():
        algs[k] |= ways
    print("joined", round(time.time() - began), "s", file=sys.stderr, flush=True)
    missing = [k for k in want if not algs[k]]
    assert not missing, missing

    cases, number = [], Counter()
    order = sorted(want, key=lambda k: (SETS.index(k[0]), min(map(cost, algs[k])), k[1]))
    groups = {n: list(dict.fromkeys(_group(*k) for k in order if k[0] == n)) for n in SETS}
    groups |= {"pair": ["Both on top", "Edge in the slot", "Corner in the slot", "Both in the slot"], "co": ["Two corners to twist", "Three corners to twist", "Four corners to twist", "Five corners to twist"],
               "cp": ["Three corners", "Two pairs trade", "All five corners"]}
    order.sort(key=lambda k: (SETS.index(k[0]), groups[k[0]].index(_group(*k))))
    for k in order:
        name = k[0]
        number[name] += 1
        known = listed.get(k, {})
        ways = sorted({*_choose(algs[k]), *known}, key=lambda a: (cost(a), a))
        # held so that the first alg needs no turn; edges and corners that move are shown with as many at home as can be
        ends = [mega.play(mega.undo(join(ways[0], t))) for t in (TURNS if name in ("ep", "cp") else ("",))]
        home = lambda s: sum(x == i for i, x in enumerate(read(s)[0]))
        n = max(range(len(ends)), key=lambda i: (home(ends[i]), -i)) if name in ("ep", "cp") else 0
        s, setup = ends[n], mega.undo(join(ways[0], TURNS[n]))
        rows = []
        for alg in ways:
            turn, last = fits(name, s, alg)
            rows.append({"alg": alg, "turn": turn, "last": last, "moves": mega.length(alg), "from": "scdb" if alg in known else "app"})
        word = {"pair": "Pair", "co": "Corners", "ep": "Edges", "cp": "Corner move"}.get(name)
        cases.append({"id": f"{name}-{number[name]}", "set": name, "group": _group(*k), "name": EO_NAMES.get(k[1]) if name == "eo" else f"{word} {number[name]}",
                      "odds": [want[k], TOTAL.get(name, 0)], "setup": setup, "clue": "", "algs": rows})
    write_clues(cases)
    return {"source": "app", "cases": cases}


def _choose(ways: set[str]) -> list[str]:
    """The easiest, then others that use different sides or start differently, so that there is a choice."""
    out, kinds = [], Counter()
    for alg in sorted(ways, key=lambda a: (cost(a), a)):
        kind = frozenset(mega.split(m)[0] for m in alg.split())
        if kinds[kind] < 2:
            kinds[kind] += 1
            out.append(alg)
        if len(out) == KEEP:
            break
    return out


# ---------------- what the app asks for ----------------
@lru_cache(None)
def load() -> dict:
    from .paths import bundle_root
    read = lambda name: json.loads((bundle_root() / "data" / name).read_text("utf-8"))
    main = read("mega_cases.json")
    return {**main, "cases": main["cases"] + read("mega_packs.json")["cases"]}        # the extra sets of top_packs.py


@lru_cache(None)
def _fixed() -> dict[str, dict]:
    return {c["id"]: c for c in load()["cases"]}


def by_id() -> dict[str, dict]:
    """Every case of the library, and the ones you made yourself."""
    return own_puzzles.with_own("mega", _fixed())


@lru_cache(None)
def _keys() -> dict[tuple, str]:
    return {key(mega.play(c["setup"])): c["id"] for c in load()["cases"] if c["set"] not in ("keep", "top", "last")}


def which(s: tuple) -> str | None:
    """The case of the next step, when everything below the top is solved or only the slot between F and R is open."""
    return _keys().get(key(s))


def check(cid: str, alg: str) -> dict | None:
    """What an alg of your own needs before and after it from the picture, or None when it does not do the case."""
    c = by_id()[cid]
    if c["set"] == own_puzzles.SET:
        return own_puzzles.check("mega", c, alg)
    got = fits(c["set"], mega.play(c["setup"]), alg)
    return got and {"turn": got[0], "last": got[1], "moves": mega.length(alg)}


def drill(cid: str, rng) -> dict:
    """A scramble that leaves this case, from a solved puzzle. What later steps do is mixed as well."""
    c = by_id()[cid]
    if c["set"] == own_puzzles.SET:
        return own_puzzles.drill("mega", c, rng)
    scramble = scrambled(c, rng)
    return {"case": cid, "scramble": scramble, **({"front": front(c, mega.play(scramble))} if c["set"] == "last" else {})}


def scrambled(c: dict, rng) -> str:
    """Moves from a solved puzzle to this case, with what later steps do mixed as well."""
    later = {"pair": ("co", "eo"), "eo": ("ep", "co"), "keep": ("ep", "co"), "co": ("cp", "ep"), "top": ("cp", "ep"), "ep": ("cp",), "cp": (), "last": ()}[c["set"]]
    parts = [rng.choice(TURNS)] if c["set"] == "last" else []
    for name in later:
        other = rng.choice([x for x in load()["cases"] if x["set"] == name])
        parts += [mega.undo(other["algs"][0]["alg"]), rng.choice(TURNS)]
    parts += [mega.undo(join(rng.choice(c["algs"])["alg"])), rng.choice(TURNS)]
    return join(*parts)


def front(c: dict, s: tuple) -> str:
    """The side to hold in front so that a case of the set "last" looks like its picture once the front edge is home."""
    want, (ep, _, cp, _) = read(mega.play(c["setup"]))[::2], read(s)
    for r in range(5):
        for a in range(5):
            if tuple(tuple((p[(i + a + r) % 5] - r) % 5 for i in range(5)) for p in (ep, cp)) == want:
                return ("F", "R", "BR", "BL", "L")[r]
    raise ValueError(c["id"])


def pair_task(cid: str, rng) -> dict:
    """A pair to put in, with the top turned some way: how it lies, and the easiest ways of the library from there."""
    turn = rng.choice(TURNS)
    c = by_id()[cid]
    s = mega.play(turn, mega.play(c["setup"]))
    ways = []
    for a in c["algs"]:
        pre, _ = fits("pair", s, a["alg"])
        ways.append({"alg": join(pre, a["alg"]), "moves": mega.length(join(pre, a["alg"]))})
    return {"setup": join(c["setup"], turn), "ways": ways}


def judge_pair(setup: str, text: str) -> dict:
    """Turning the whole puzzle on the way (y) is allowed, so it may end up held another way."""
    s = mega.play(text, mega.play(setup))
    return {"ok": any(done("pair", mega.play(" ".join(["y"] * n), s)) for n in range(5)), "moves": mega.length(text)}


if __name__ == "__main__":
    if "--clues" in sys.argv:                                                # only the words, from the file as it is
        clue_words.rewrite(OUT, write_clues)
        sys.exit()
    data = build()
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(Counter(c["set"] for c in data["cases"]), sum(len(c["algs"]) for c in data["cases"]), "algs,", OUT.stat().st_size // 1024, "KB", file=sys.stderr)
