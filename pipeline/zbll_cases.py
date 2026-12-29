"""Builds data/zbll_cases.json: ZBLL, the whole last layer in one alg when its edges are already oriented.

Which cases there are is counted, not looked up: every way the last layer can lie with its edges oriented, up to turns of
the top before and after, without those whose yellow is already all on top (the PLLs). The algs come from SpeedCubeDB's
seven ZBLL pages, saved in data/raw/. Which case a listed alg belongs to is worked out from what it does on the simulator,
never from the name on the page; the names on the pages only number the cases. A case that is left with fewer than two
algs gets more from the listed algs mirrored and run backwards. The corners are grouped and held as in data/coll_cases.json.
Run: python -m pipeline.zbll_cases"""
from __future__ import annotations

import json
import sys
from collections import Counter
from functools import lru_cache
from itertools import combinations, permutations, product
from pathlib import Path

from . import clue_words, normal
from .algs import mirror_alg
from .coll_cases import CORNERS, MORE_WAYS, PIECES, SEEN, TURNS, _back, cost, perm_of, read, state_of, then, tidy, turned
from .cube import Cube, parse_moves
from .ingest import parse_page

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "zbll_cases.json"
KEEP = 5
TOTAL = 648 * 12                                                             # ways the last layer can lie with its edges oriented
# id of the set, its letter on the page and in the names, the name of its file, the shape as coll_cases calls it
SETS = (("zbll-t", "T", "T", "t"), ("zbll-u", "U", "U", "u"), ("zbll-l", "L", "L", "l"), ("zbll-h", "H", "H", "h"),
        ("zbll-pi", "Pi", "Pi", "pi"), ("zbll-s", "S", "S", "sune"), ("zbll-as", "AS", "AS", "antisune"))


# ---------------- the whole cube as 54 letters ----------------
_STICKERS = Cube.solved().stickers
_AT = {(p, n): i for i, (p, n, _) in enumerate(_STICKERS)}
SOLVED = bytes(ord(c) for _, _, c in _STICKERS)
GOALS = {then(SOLVED, perm_of(t)): t for t in TURNS}
CENTRES = tuple(i for i, (p, n, _) in enumerate(_STICKERS) if p == n)
RESTORE = {bytes(then(SOLVED, perm_of(y))[i] for i in CENTRES): _back(y) if y else "" for y in ("", "y", "y2", "y'")}


def _edge_spots() -> tuple:
    """(top sticker, side sticker) of the edge between corner place i and the next one."""
    out = []
    for i in range(4):
        a, b = _STICKERS[CORNERS[i][0]][0], _STICKERS[CORNERS[(i + 1) % 4][0]][0]
        pos = tuple((x + y) // 2 for x, y in zip(a, b))
        out.append((_AT[pos, (0, 1, 0)], _AT[pos, (pos[0], 0, pos[2])]))
    return tuple(out)


EDGES = _edge_spots()
EDGE_PIECES = tuple((SOLVED[a], SOLVED[b]) for a, b in EDGES)
_EDGE_NUMBER = {p: k for k, p in enumerate(EDGE_PIECES)}


def state(cp: tuple, co: tuple, ep: tuple) -> bytes:
    out = bytearray(SOLVED)
    for i, spots in enumerate(CORNERS):
        for k in range(3):
            out[spots[(co[i] + k) % 3]] = PIECES[cp[i]][k]
    for i, spots in enumerate(EDGES):
        for k in range(2):
            out[spots[k]] = EDGE_PIECES[ep[i]][k]
    return bytes(out)


def read_full(s: bytes) -> tuple | None:
    """(cp, co, ep) of a cube whose first two layers are solved and last-layer edges oriented, else None."""
    try:
        cp, co = read(s)
        ep = tuple(_EDGE_NUMBER[s[a], s[b]] for a, b in EDGES)
    except (KeyError, ValueError):
        return None
    return (cp, co, ep) if state(cp, co, ep) == s else None


def views(c: tuple) -> list[tuple]:
    """The case with the top turned before and after."""
    cp, co, ep = c
    out = set()
    for a, k in product(range(4), range(4)):
        ncp, nco = turned(cp, co, a, k)
        nep = tuple((x + k) % 4 for x in ep)
        out.add((ncp, nco, nep[-a:] + nep[:-a] if a else nep))
    return sorted(out)


def key_of(c: tuple) -> tuple:
    return views(c)[0]


def _parity(p: tuple) -> int:
    return sum(a > b for a, b in combinations(p, 2)) % 2


def classes() -> dict:
    """{case key: how many of the 7776 ways are this case}, without the PLLs and the solved cube."""
    out: dict = {}
    for cp, t, ep in product(permutations(range(4)), product(range(3), repeat=3), permutations(range(4))):
        co = (*t, -sum(t) % 3)
        if any(co) and _parity(cp) == _parity(ep):
            key = key_of((cp, co, ep))
            out[key] = out.get(key, 0) + 1
    return out


# ---------------- what an alg does ----------------
def _inverse(perm: bytes) -> bytes:
    return bytes(sorted(range(54), key=perm.__getitem__))


def solves(alg: str) -> tuple | None:
    """The key of the case this alg solves, None when it does not keep the first two layers and the oriented edges."""
    perm = perm_of(alg)
    back = RESTORE.get(bytes(then(SOLVED, perm)[i] for i in CENTRES))
    if back is None:
        return None
    got = read_full(then(SOLVED, _inverse(then(perm, perm_of(back)))))
    return key_of(got) if got else None


def fits(s: bytes, alg: str) -> tuple[str, str] | None:
    """The turn of the top before this alg and the one after it, or None when the two do not solve the cube."""
    perm = perm_of(alg)
    for turn in TURNS:
        end = then(then(s, perm_of(turn)), perm)
        back = RESTORE.get(bytes(end[i] for i in CENTRES))
        if back is None:
            continue
        end = then(end, perm_of(back))
        if end in GOALS:
            return turn, TURNS[-TURNS.index(GOALS[end]) % 4]
    return None


def setup_of(s: bytes, a: dict) -> str | None:
    """Moves from solved that leave exactly this picture: the alg undone."""
    moves = [_back(t) for t in reversed(f"{a['turn']} {a['alg']} {a['last']}".split())]
    for before, after in product(TURNS, TURNS):
        text = " ".join(f"{before} {' '.join(moves)} {after}".split())
        text = " ".join(_merge(text))
        if then(SOLVED, perm_of(text)) == s:
            return text
    return None


def _merge(text: str) -> list[str]:
    """Turns of the top next to each other made into one."""
    out: list[str] = []
    for t in parse_moves(text):
        if t[0] == "U" and out and out[-1][0] == "U":
            n = sum({"": 1, "2": 2, "'": 3}[x[1:]] for x in (out.pop(), t)) % 4
            if n:
                out.append("U" + ("", "", "2", "'")[n])
        else:
            out.append(t)
    return out


def listed(raw: Path) -> tuple[list, list]:
    """([(set id, number on the page, case key, [(key, alg)])], the algs that solve no ZBLL)."""
    pages, dropped = [], []
    for sid, letter, file, _ in SETS:
        for c in parse_page((raw / f"set_ZBLL{file}.html").read_text("utf-8")):
            got = []
            for text in (a for v in c.algs.values() for a in v):
                alg = tidy(normal.clean(tidy(text)))
                key = solves(alg) if alg else None
                if key and any(key[1]):
                    got.append((key, alg))
                else:
                    dropped.append((c.name, text))
            mine = Counter(k for k, _ in got).most_common(1)
            pages.append((sid, int(c.name.split()[-1]), mine[0][0] if mine else None, got))
    return pages, dropped


# ---------------- how a case looks ----------------
# every side as its two corner stickers and the edge between: (side, sticker of one corner, of the edge, of the other)
_NORMAL = {"front": (0, 0, 1), "right": (1, 0, 0), "back": (0, 0, -1), "left": (-1, 0, 0)}
_ENDS = {"front": ("left", "right"), "right": ("front", "back"), "back": ("left", "right"), "left": ("front", "back")}
WHERE = {"front": "in front", "right": "on the right side", "back": "at the back", "left": "on the left side"}
_WEIGHT = {"front": 0, "right": 1, "left": 3, "back": 5}


def _side(side: str) -> tuple:
    n = _NORMAL[side]
    corners = {word: i for s, word, i in SEEN if s == side}
    a, b = _ENDS[side]
    return corners[a], _AT[(n[0], 1, n[2]), n], corners[b]


LINES = {side: _side(side) for side in _NORMAL}
def blocks(s: bytes) -> tuple:
    """For front, right, back and left: "bar", the end that has a block, or nothing."""
    out = []
    for side, (a, e, b) in LINES.items():
        first, second = s[a] == s[e], s[b] == s[e]
        out.append("bar" if first and second else _ENDS[side][0] if first else _ENDS[side][1] if second else "")
    return tuple(out)


def write_clues(cases: list[dict]) -> None:
    """The clue of every case, told apart from the other cases with the same corners (its group)."""
    yellow = lambda cube: {at for at, c in cube.items() if c == "Y" and at[0][1] == 1}
    seen = {}
    for c in cases:
        ways = [clue_words.look(f"{c['setup']} {t}") for t in TURNS]
        seen[c["id"]] = ways[0], [w for w in ways if yellow(w) == yellow(ways[0])]
    for c in cases:
        shown, ways = seen[c["id"]]
        others = [w for o in cases if (o["set"], o["group"]) == (c["set"], c["group"]) and o is not c for w in seen[o["id"]][1]]
        c["clue"], always = clue_words.colour_clue(ways, shown, others, edges=True, spare=0)
        if not always and MORE_WAYS not in c["hold"]:            # the hold is where the turn of the top is said
            c["hold"] += MORE_WAYS


# ---------------- all of it ----------------
def _coll() -> list[dict]:
    """The corner cases that are not a PLL, with the corners held as data/coll_cases.json shows them."""
    data = json.loads((ROOT / "data" / "coll_cases.json").read_text("utf-8"))["cases"]
    out = []
    for c in data:
        cp, co = read(then(SOLVED, perm_of(c["setup"])))
        if any(co):
            out.append({"shape": c["shape"], "name": c["name"], "cp": cp, "co": co, "hold": c["hold"]})
    return sorted(out, key=lambda c: (c["shape"], int(c["name"].split()[-1])))


def _spread(cases: list[dict]) -> list[dict]:
    """Each next case is the one that looks least like the one before."""
    left = sorted(cases, key=lambda c: c["number"])
    out = [left.pop(0)]
    while left:
        now = out[-1]["state"]
        best = max(left, key=lambda c: (sum(x != y for x, y in zip(blocks(now), blocks(c["state"]))),
                                        sum(now[e] != c["state"][e] for _, e, _ in LINES.values()), -c["number"]))
        out.append(left.pop(left.index(best)))
    return out


def choose(s: bytes, scdb: list[str], ours: list[str]) -> list[dict]:
    """The best turning of the listed algs, and ours only where there are fewer than two of those."""
    out, seen = [], set()
    for source, pool, room in (("scdb", scdb, KEEP), ("app", ours, 2)):
        for alg in sorted(set(pool), key=lambda a: (cost(a), len(a.split()), a)):
            if len(out) >= room:
                break
            shape = " ".join(t for t in alg.split() if t[0] not in "xy")
            got = fits(s, alg)
            if got and not {shape, normal.key(alg)} & seen:
                seen |= {shape, normal.key(alg)}
                out.append({"alg": alg, "turn": got[0], "last": got[1], "moves": sum(t[0] not in "xyz" for t in alg.split()),
                            "shortest": False, "from": source})
    return sorted(out, key=lambda a: (cost(a["alg"]), a["moves"], a["alg"]))


def build(say=lambda text: None, raw: Path = ROOT / "data" / "raw") -> dict:
    counts = classes()
    if len(counts) != 472:
        raise ValueError(f"counted {len(counts)} cases, not 472")
    pages, dropped = listed(raw)
    scdb: dict = {}
    for *_, got in pages:
        for key, alg in got:
            scdb.setdefault(key, []).append(alg)
    ours: dict = {}
    short = {k for k in counts if len({normal.key(a) for a in scdb.get(k, [])}) < 2}
    for alg in sorted({a for v in scdb.values() for a in v}):
        inverse = " ".join(_back(t) for t in reversed(parse_moves(alg)))
        for other in (tidy(normal.clean(tidy(x))) for x in (inverse, mirror_alg(alg), mirror_alg(inverse))):
            key = solves(other) if other else None
            if key in counts:
                ours.setdefault(key, []).append(other)
    say(f"{len(scdb)} cases listed, {len(short)} with fewer than two listed algs, {len(dropped)} algs dropped")
    for name, text in dropped:
        say(f"  dropped, solves no ZBLL: {name}: {text}")

    colls, number_of = _coll(), {}
    for sid, number, key, _ in pages:
        if key and key not in number_of and (sid, number) not in number_of.values():
            number_of[key] = sid, number
    groups = []
    for coll in colls:
        sid = next(s for s, _, _, shape in SETS if shape == coll["shape"])
        here = {}
        for key in counts:
            mine = [v for v in views(key) if v[0] == coll["cp"] and v[1] == coll["co"]]
            if not mine:                                                     # the same corners after a turn of the top
                mine = [v for v in views(key) if v[1] == coll["co"] and any(turned(v[0], v[1], 0, k)[0] == coll["cp"] for k in range(4))]
            if mine:
                here[key] = [state(*v) for v in mine]
        groups.append((sid, coll, here))

    out, used = [], set()
    for sid, letter, *_ in SETS:
        taken = {n for s, n in number_of.values() if s == sid}
        free = iter(n for n in range(1, 500) if n not in taken)
        for gsid, coll, here in groups:
            if gsid != sid:
                continue
            cases = []
            for key, pics in here.items():
                used.add(key)
                pset, number = number_of.get(key, (None, None))
                if pset != sid:
                    number = next(free)
                # hold it so that bars and blocks are in front first, then on the right
                pic = max(pics, key=lambda s: ([2 if b == "bar" else 1 if b else 0 for b in blocks(s)], s))
                cases.append({"key": key, "number": number, "state": pic})
            for c in _spread(cases):
                key, s = c["key"], c["state"]
                algs = choose(s, scdb.get(key, []), ours.get(key, []))
                if len(algs) < 2:
                    raise ValueError(f"fewer than two algs for {letter} {c['number']}")
                setup = next((x for a in algs if (x := setup_of(s, a))), None)
                if not setup:
                    raise ValueError(f"no setup for {letter} {c['number']}")
                out.append({"id": f"{sid}-{c['number']}", "set": sid, "group": f"COLL {coll['name']}", "name": f"{letter} {c['number']}",
                            "odds": [counts[key], TOTAL], "setup": setup, "clue": "", "hold": coll["hold"], "algs": algs})
    if len(out) != 472 or used != set(counts):
        raise ValueError(f"{len(out)} cases written, {len(used)} different ones")
    write_clues(out)
    return {"source": "speedcubedb.com/a/3x3/ZBLL", "cases": out}


@lru_cache(None)
def load() -> dict:
    from .paths import bundle_root
    return json.loads((bundle_root() / "data" / "zbll_cases.json").read_text("utf-8"))


@lru_cache(None)
def by_id() -> dict[str, dict]:
    return {c["id"]: c for c in load()["cases"]}


def write_words(cases: list[dict]) -> None:
    """The holds, as data/coll_cases.json has them now, and the clues."""
    holds = {c["name"]: c["hold"] for c in _coll()}
    for c in cases:
        c["hold"] = holds[c["group"].removeprefix("COLL ")]
    write_clues(cases)


if __name__ == "__main__":
    if "--clues" in sys.argv:                                                # only the words, from the file as it is
        clue_words.rewrite(OUT, write_words)
        sys.exit()
    data = build(lambda text: print(text, file=sys.stderr, flush=True))
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(len(data["cases"]), "cases,", sum(len(c["algs"]) for c in data["cases"]), "algs,", OUT.stat().st_size // 1024, "KB", file=sys.stderr)
