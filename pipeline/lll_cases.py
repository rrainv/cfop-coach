"""Builds data/lll_cases.json: 1LLL, the whole last layer in one alg.

Which cases there are is counted here: every way the last layer can lie, up to turns of the top before and after. Three parts
of that have pages of their own and are not stored again: the top already yellow (PLL), the edges already yellow (ZBLL, and
COLL with PLL) and the corners already solved (ELL). A case keeps its OLL number, its corners are held as on the OLLCP page.

The algs come from our own work only, and from what the app already has ("data" when taken as they are): those algs mirrored,
run backwards, set up by one turn and joined in pairs, and a search that meets in the middle and finds every alg of a move
group up to a length at once. An alg is filed by what it does on the simulator.

One alg or two: for every case the shortest "an OLL alg, then a PLL alg" made from the app's own algs is worked out, with
turns that cancel taken off. An alg counts as a true one-alg answer only when it is at least SAVES moves shorter than that
and no longer than LONGEST. A case with no such alg keeps the OLL and PLL pair, marked "two".

The file is compact: a case is [OLL, corner swap, number, ways, moves of the pair, [[alg, turn, last, from], ...]].
pipeline/sets.py makes the names and the setups from it, and `clue` below the words to recognise it.
Run: python -m pipeline.lll_cases   (ten minutes or so, on all of a few cores)"""
from __future__ import annotations

import gc
import json
import sys
import time
from collections import Counter
from concurrent.futures import ProcessPoolExecutor
from functools import lru_cache
from itertools import permutations, product
from pathlib import Path
from statistics import median

from . import coll_cases as coll
from . import ollcp_cases as ollcp
from . import zbll_cases as zbll
from .algs import mirror_alg
from .cube import parse_moves
from .more_sets import EDGE_SIDE, EDGE_TOP, join, listing, strip, undo

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "lll_cases.json"
TURNS = coll.TURNS
KEEP = 4
LONGEST = 18                      # the longest a one-alg answer may be
SAVES = 3                         # how many moves shorter than OLL then PLL it has to be
HOLD = 8                          # candidates of a case kept while looking
SOLVED = zbll.SOLVED              # the whole solved cube as 54 letters
_PAD = coll._PAD
# move groups of the search and the longest half of each: an alg of up to twice as many moves is found
SEARCHES = (("RU", 11), ("RUF", 8), ("RUr", 8), ("RUL", 7), ("RUD", 7), ("RUFL", 6), ("RUFr", 6), ("RUrD", 6), ("MURr", 6))
WORKERS = 4                       # each search holds up to a few million move sequences
JOB_PARTS = 16                    # the joining in pairs is shared out in this many parts
SETUPS = ollcp.SETUPS
KNOWN_FILES = (*ollcp.KNOWN_FILES, "cls_cases.json", "ollcp_cases.json")


# ---------------- the last layer ----------------
# a case is (cp, co, ep, eo): which piece is in each of the four places and how it is turned; places and pieces go the way U takes them
def state(cp: tuple, co: tuple, ep: tuple, eo: tuple) -> bytes:
    out = bytearray(SOLVED)
    for i, spots in enumerate(coll.CORNERS):
        for k in range(3):
            out[spots[(co[i] + k) % 3]] = SOLVED[coll.CORNERS[cp[i]][k]]
    for i in range(4):
        pair = SOLVED[EDGE_TOP[ep[i]]], SOLVED[EDGE_SIDE[ep[i]]]
        out[EDGE_TOP[i]], out[EDGE_SIDE[i]] = pair[::-1] if eo[i] else pair
    return bytes(out)


def _parity(p: tuple) -> int:
    return sum(a > b for i, a in enumerate(p) for b in p[i + 1:]) % 2


def positions():
    """Every way the last layer can lie over solved first two layers."""
    for cp, t, ep, f in product(permutations(range(4)), product(range(3), repeat=3), permutations(range(4)),
                                product(range(2), repeat=3)):
        if _parity(cp) == _parity(ep):
            yield cp, (*t, -sum(t) % 3), ep, (*f, sum(f) % 2)


def views(c: tuple) -> set:
    """The same case with the top turned before (a) and after (k)."""
    cp, co, ep, eo = c
    out = set()
    for k in range(4):
        ncp, nep = tuple((x + k) % 4 for x in cp), tuple((x + k) % 4 for x in ep)
        for a in range(4):
            out.add(tuple(t[-a:] + t[:-a] if a else t for t in (ncp, co, nep, eo)))
    return out


def inverse_of(c: tuple) -> tuple:
    """The case that the moves which make this one solve."""
    cp, co, ep, eo = c
    out = [[0] * 4 for _ in range(4)]
    for i in range(4):
        out[0][cp[i]], out[1][cp[i]] = i, -co[i] % 3
        out[2][ep[i]], out[3][ep[i]] = i, eo[i]
    return tuple(map(tuple, out))


def _mirror_table() -> tuple:
    at = {(p, n): i for i, (p, n, _) in enumerate(coll._STICKERS)}
    return tuple(at[(-p[0], p[1], p[2]), (-n[0], n[1], n[2])] for p, n, _ in coll._STICKERS)


def mirrored(s: bytes, table: tuple = ()) -> bytes:
    """The state in a mirror from left to right, orange and red changing names so that the centres stay."""
    return bytes(s[i] for i in table or _mirror_table()).translate(bytes.maketrans(b"OR", b"RO"))


@lru_cache(None)
def orbits() -> tuple:
    """(the cases as sets of positions, {position: number of its case}), all of them: solved, PLL and the rest too."""
    found, number = [], {}
    for c in positions():
        if c not in number:
            v = views(c)
            number.update(dict.fromkeys(v, len(found)))
            found.append(v)
    return tuple(found), number


def kind(case_views: set) -> str:
    """Which page of the app has this case: "solved", "pll", "zbll", "ell" or "1lll"."""
    cp, co, ep, eo = next(iter(case_views))
    if not any(eo):
        if not any(co):
            return "solved" if any(v[0] == v[2] == (0, 1, 2, 3) for v in case_views) else "pll"
        return "zbll"
    if any(v[0] == (0, 1, 2, 3) and not any(v[1]) for v in case_views):
        return "ell"
    return "1lll"


def counts() -> dict:
    """What there is to count, all worked out from the positions."""
    every, number = orbits()
    table = _mirror_table()
    where = {state(*c): n for c, n in number.items()}
    seen, alike = set(), Counter()
    for n, v in enumerate(every):
        if n in seen:
            continue
        c = next(iter(v))
        group = {n, number[inverse_of(c)]}
        group |= {where[mirrored(state(*next(iter(every[m]))), table)] for m in list(group)}
        seen |= group
        alike[kind(v)] += 1
    kinds = Counter(map(kind, every))
    return {"positions": len(number), "cases": len(every), "mirror_inverse": sum(alike.values()),
            "kinds": dict(kinds), "kinds_mirror_inverse": dict(alike)}


def cases() -> list[dict]:
    """The cases of this set, each held as the OLL page holds its yellow and the OLLCP page its corners."""
    held = ollcp.olls()
    olls = {v: n for n, v in held.items()}
    colls = ollcp.index_of(ollcp.cases())
    swaps = {c["id"]: c for c in ollcp.cases()}
    out = []
    for v in orbits()[0]:
        if kind(v) != "1lll":
            continue
        # ollcp names the flips of the edges the same way round as here: front, left, back, right
        mine = []
        for c in v:
            if (c[1], c[3]) in olls:
                cid = colls[c[0], c[1], c[3]]
                if coll.read(swaps[cid]["state"]) == (c[0], c[1]):
                    mine.append((c, cid))
        best, cid = min(mine)
        out.append({"oll": swaps[cid]["oll"], "swap": swaps[cid]["swap"], "at": best, "views": v, "ways": len(v)})
    out.sort(key=lambda c: (c["oll"], ollcp.SWAP_ORDER.index(c["swap"]), c["at"]))
    n: Counter = Counter()
    for c in out:
        n[c["oll"]] += 1
        c["number"] = n[c["oll"]]
        c["id"] = f"1lll-{c['oll']}-{c['number']}"
    return out


def state_after(alg: str) -> bytes:
    """The cube after these moves on a solved one."""
    return coll.then(SOLVED, coll.perm_of(alg))



@lru_cache(None)
def effects() -> dict:
    """{what an alg leaves of a solved cube: number of the case that alg solves}."""
    number = orbits()[1]
    return {state(*c): number[inverse_of(c)] for c in number}


# ---------------- one way to write an alg ----------------
# moves about the same axis can change places (R r R' is r), so an alg is compared and stored with each such run added up
_AXIS = {**dict.fromkeys("RLMrlx", 0), **dict.fromkeys("UDEudy", 1), **dict.fromkeys("FBSfbz", 2)}


def _runs(alg: str) -> list[dict]:
    """The alg as runs about one axis, each {letter: quarter turns} with no letter twice and none that adds up to nothing."""
    out: list[tuple] = []
    for t in parse_moves(alg):
        axis = _AXIS[t[0]]
        if not out or out[-1][0] != axis:
            out.append((axis, {}))
        run = out[-1][1]
        run[t[0]] = (run.get(t[0], 0) + {"": 1, "2": 2, "'": 3}[t[1:]]) % 4
        if not run[t[0]]:
            del run[t[0]]
        if not run:
            out.pop()                                     # the runs on either side may now be one
    return [run for _, run in out]


def _write(runs) -> str:
    return " ".join(f + ("", "", "2", "'")[n] for run in runs for f, n in run)


def normal(alg: str) -> str:
    """The alg with nothing written twice, the moves of a run in the order they first came."""
    return _write(run.items() for run in _runs(alg))


def shape(alg: str) -> str:
    """What two algs share when they differ only in turns of the top, of the whole cube, or in the order within a run."""
    return " ".join(t for t in _write(sorted(run.items()) for run in _runs(alg)).split() if t[0] not in "Uxy")


# ---------------- keeping the best ----------------


def keep(found: dict, n: int, alg: str, source: str) -> None:
    """Holds the HOLD cheapest algs of case ``n``; no two differ only in turns of the top or in the order within a run."""
    alg = coll.tidy(normal(alg))
    if not alg:
        return
    rank = (coll.cost(alg), len(alg.split()), alg)
    mine = found.setdefault(n, {})
    key = shape(alg)
    old = mine.get(key)
    if old:
        if rank < old[0]:
            mine[key] = rank, source
        return
    if len(mine) >= HOLD:
        worst = max(mine, key=lambda k: mine[k][0])
        if mine[worst][0] <= rank:
            return
        del mine[worst]
    mine[key] = rank, source


def merge(found: dict, other: dict) -> None:
    for n, algs in other.items():
        for rank, source in algs.values():
            keep(found, n, rank[2], source)


def solves(alg: str) -> int | None:
    perm = ollcp.restored(alg)
    return None if perm is None else effects().get(coll.then(SOLVED, perm))


def moves(alg: str) -> int:
    return sum(t[0] not in "xyz" for t in alg.split())


# ---------------- the search ----------------
def search(job: tuple) -> dict:
    """Every alg of one move group up to twice ``half`` moves that keeps the first two layers: {case: {shape: (rank, "app")}}.

    Two sequences that leave the pieces of the first two layers the same way make such an alg: one, then the other undone."""
    faces, half = job
    gc.disable()
    names = coll._moves(faces)
    backs = [coll._back(n) for n in names]
    price = [coll.cost(n) for n in names]
    face = [n[0] for n in names]
    # solved, with the stickers of the last layer's pieces left blank
    blank = bytes(ord("X") if p[1] == 1 and p != n else SOLVED[i] for i, (p, n, _) in enumerate(coll._STICKERS)) + _PAD
    walk = coll._walk(coll.SAME, faces, half)
    buckets: dict = {}
    for perm, way in walk.items():
        if way and face[way[0]] == "U":                  # a turn of the top at the start or end of an alg is not part of it
            continue
        key = perm.translate(blank)
        had = buckets.get(key)
        if had is None:
            buckets[key] = perm
        elif type(had) is bytes:
            buckets[key] = [had, perm]
        else:
            had.append(perm)
    index = effects()
    bound: dict = {}                                     # the cost an alg has to beat, once a case is full
    found: dict = {}
    for group in buckets.values():
        if type(group) is bytes:
            continue
        rows = []
        for perm in group:
            way = walk[perm]
            rows.append((way, coll.then(SOLVED, perm) + _PAD, bytes(sorted(range(54), key=perm.__getitem__)),
                         sum(price[i] for i in way), len(way), face[way[-1]] if way else ""))
        for way, s, _, cost, length, last in rows:
            for other, _, back, cost2, length2, last2 in rows:
                if not 0 <= length - length2 <= 1 or last == last2:
                    continue
                n = index.get(back.translate(s))
                if n is None or cost + cost2 >= bound.get(n, 1000):
                    continue
                alg = " ".join([names[i] for i in way] + [backs[i] for i in reversed(other)])
                if coll.tidy(alg) != alg:                # it would be shorter written another way
                    continue
                keep(found, n, alg, "app")
                mine = found[n]
                if len(mine) >= HOLD:
                    bound[n] = max(r[0][0] for r in mine.values())
    return found


# ---------------- what we know already ----------------
def known() -> dict:
    """{alg: True when it is in the app's data as it stands}."""
    out: dict = {}
    texts = []
    data = json.loads((ROOT / "data" / "cfop_dataset.json").read_text("utf-8"))["stages"]
    for kind_ in ("oll", "pll"):
        texts += [a["alg"] for c in data[kind_] for a in c["algs"]]
    for name in KNOWN_FILES:
        for c in json.loads((ROOT / "data" / name).read_text("utf-8"))["cases"]:
            texts += [a["alg"] for a in c["algs"]]
    for text in texts:
        alg = strip(text)
        if alg:
            out[alg] = True
    return out


def turned_round(alg: str) -> list[str]:
    """Run backwards, mirrored, and both."""
    back = undo(alg)
    return [a for a in (strip(coll.tidy(x)) for x in (back, mirror_alg(alg), mirror_alg(back))) if a]


def file_known(found: dict) -> None:
    mine = known()
    for alg in list(mine):
        for other in turned_round(alg):
            mine.setdefault(other, False)
    for alg, listed in mine.items():
        n = solves(alg)
        if n is not None:
            keep(found, n, alg, "data" if listed else "app")
        if len(alg.split()) <= 14:
            for s in SETUPS:
                wrapped = strip(coll.tidy(f"{s} {alg} {coll._back(s)}"))
                m = solves(wrapped) if wrapped else None
                if m is not None:
                    keep(found, m, wrapped, "app")


def file_mirrors(found: dict) -> None:
    """Each alg found so far solves three more cases when mirrored or run backwards."""
    for alg in [r[0][2] for algs in found.values() for r in algs.values()]:
        for other in turned_round(alg):
            n = solves(other)
            if n is not None:
                keep(found, n, other, "app")


def pool_of(found: dict, each: int, longest: int) -> list[str]:
    out = []
    for algs in found.values():
        out += [r[0][2] for r in sorted(algs.values())[:each] if len(r[0][2].split()) <= longest]
    return out


def turned_back(alg: str) -> str | None:
    """The alg with the turn of the whole cube that leaves it as it was, or None when it ends tipped over."""
    perm = ollcp.restored(alg)
    if perm is None:
        return None
    plain = coll.perm_of(alg)
    tail = "" if plain == perm else coll.RESTORE[bytes(coll.then(coll.SOLVED, plain)[i] for i in coll.CENTRES)]
    return normal(join(alg, tail))


def _rows(algs: list[str]) -> list[tuple]:
    """(alg as written, what it does, cost). What follows it in a joined alg depends on the cube ending as it started."""
    out = []
    for alg in algs:
        text = turned_back(alg)
        if text:
            out.append((text, coll.perm_of(text), coll.cost(text)))
    return out


def joins(firsts: list[tuple], seconds: list[tuple]):
    """(case, first, turn of the top, second) for every alg of ``firsts`` followed by one of ``seconds``."""
    index = effects()
    mids = [(t, coll.perm_of(t)) for t in TURNS]
    for first, perm, cost in firsts:
        heads = [(t, coll.then(coll.then(SOLVED, perm), mid) + _PAD) for t, mid in mids]
        for second, perm2, cost2 in seconds:
            for t, s in heads:
                n = index.get(perm2.translate(s))
                if n is not None:
                    yield n, first, cost, t, second, cost2


def file_joined(found: dict, firsts: list, seconds: list, limit: dict) -> None:
    """Two short algs with a turn of the top between, kept where the result has at most ``limit[case]`` moves."""
    index = effects()
    mids = [(t, coll.perm_of(t)) for t in TURNS]
    # (alg, what it does, cost, moves, axis it starts on, axis it ends on), the short ones first
    def rows(algs):
        out = []
        for alg, perm, cost in _rows(algs):
            t = alg.split()
            out.append((alg, perm, cost, len(t), _AXIS[t[0][0]], _AXIS[t[-1][0]]))
        return sorted(out, key=lambda r: r[3])
    seconds = rows(seconds)
    bound: dict = {}
    longest = max(limit.values())
    for first, perm, cost, length, _, end in rows(firsts):
        heads = [(t, coll.then(coll.then(SOLVED, perm), mid) + _PAD) for t, mid in mids]
        for second, perm2, cost2, length2, start, _ in seconds:
            if length + length2 - 4 > longest:                      # turns that cancel save four moves at the very most
                break
            for t, s in heads:
                n = index.get(perm2.translate(s))
                if n is None or n not in limit:
                    continue
                slack = 4 if (end == 1 or start == 1 if t else end == start) else 0
                if length + length2 + bool(t) - slack > limit[n] or cost + cost2 - slack >= bound.get(n, 1000):
                    continue
                alg = strip(coll.tidy(normal(join(first, t, second))))
                if alg and len(alg.split()) <= limit[n]:
                    keep(found, n, alg, "joined")
                    mine = found[n]
                    if len(mine) >= HOLD:
                        bound[n] = max(r[0][0] for r in mine.values())


def joined_part(job: tuple) -> dict:
    gc.disable()
    found: dict = {}
    file_joined(found, *job)
    return found


def pairs() -> dict:
    """{case: (moves of the shortest OLL alg then PLL alg, the easiest such pair to turn)}."""
    data = json.loads((ROOT / "data" / "cfop_dataset.json").read_text("utf-8"))["stages"]
    # one OLL alg at a time, so the state between is the one after it
    olls = _rows([a for a in (strip(x["alg"]) for c in data["oll"] for x in c["algs"]) if a])
    plls = _rows([a for a in (strip(x["alg"]) for c in data["pll"] for x in c["algs"]) if a])
    short: dict = {}
    easy: dict = {}
    for n, first, _, t, second, _ in joins(olls, [("", coll.SAME, 0), *plls]):     # nothing after the OLL: PLL skipped
        alg = strip(coll.tidy(normal(join(first, t if second else "", second))))
        rank = (coll.cost(alg), moves(alg), alg)
        short[n] = min(short.get(n, 99), rank[1])
        if n not in easy or rank < easy[n]:
            easy[n] = rank
    return {n: (short[n], easy[n][2]) for n in short}


# ---------------- all of it ----------------
def row(s: bytes, alg: str) -> tuple[str, str, str] | None:
    """(alg with the turn back of the cube it needs, turn before, turn after) for the case held as ``s``."""
    text = turned_back(alg)
    got = text and zbll.fits(s, text)
    return got and (text, got[0], got[1])


def pick(s: bytes, algs: dict, limit: int) -> list[list]:
    """The easiest algs of at most ``limit`` moves."""
    out = []
    for rank, source in sorted(algs.values()):
        if moves(rank[2]) > limit:
            continue
        got = row(s, rank[2])
        if not got:
            raise ValueError(f"{rank[2]} does not solve its case")
        out.append([*got, source])
        if len(out) == KEEP:
            break
    return out


def build(say=lambda text: None, searches: tuple = SEARCHES, workers: int = WORKERS) -> dict:
    started = time.time()
    tell = lambda text: say(f"{text}, {time.time() - started:.0f}s")
    every = cases()
    number = orbits()[1]
    wanted = {number[c["at"]]: c for c in every}
    # algs are filed under the number orbits() gives a case, for every case: those of other pages are good to join
    two = pairs()
    base = {n: two[n][0] for n in wanted}
    limit = {n: min(LONGEST, base[n] - SAVES) for n in wanted}
    done = lambda: sum(any(moves(r[0][2]) <= limit[n] for r in found.get(n, {}).values()) for n in wanted)
    found: dict = {}
    tell(f"{len(every)} cases, pairs of OLL and PLL worked out")
    file_known(found)
    tell(f"known algs filed: {done()} cases with one alg")
    with ProcessPoolExecutor(max_workers=workers) as pool:
        for (faces, half), got in zip(searches, pool.map(search, searches)):
            merge(found, got)
            tell(f"<{faces}> to {2 * half} moves: {done()} cases with one alg")
        file_mirrors(found)
        tell(f"mirrored and run backwards: {done()}")
        parts = pool_of(found, 1, 14)
        for got in pool.map(joined_part, [(parts[i::JOB_PARTS], parts, limit) for i in range(JOB_PARTS)]):
            merge(found, got)
        file_mirrors(found)
        tell(f"joined in pairs: {done()}")
    out = []
    for c in every:
        n = number[c["at"]]
        s = state(*c["at"])
        algs = pick(s, found.get(n, {}), limit[n])
        if not algs:
            got = row(s, two[n][1])
            if not got:
                raise ValueError(f"no alg for {c['id']}")
            algs = [[*got, "two"]]
        out.append([c["oll"], c["swap"], c["number"], c["ways"], base[n], algs])
    return {"source": "the app's own algs and search", "cases": out}


def report(data: dict) -> dict:
    single = [c[5][0] for c in data["cases"] if c[5][0][3] != "two"]
    lengths = [moves(a[0]) for a in single]
    return {"cases": len(data["cases"]), "single": len(single), "algs": sum(len(c[5]) for c in data["cases"]),
            "median": median(lengths) if lengths else None, "worst": max(lengths, default=None),
            "lengths": sorted(Counter(lengths).items()), "from": dict(Counter(a[3] for a in single)),
            "saved": median(c[4] - moves(c[5][0][0]) for c in data["cases"] if c[5][0][3] != "two") if single else None}


# ---------------- the clue ----------------
# the six side stickers in view, front first: (words, sticker)
def _seen() -> tuple:
    at = {(p, n): i for i, (p, n, _) in enumerate(coll._STICKERS)}
    f, r = (0, 0, 1), (1, 0, 0)
    return (("the left corner", at[(-1, 1, 1), f]), ("the edge", at[(0, 1, 1), f]), ("the right corner", at[(1, 1, 1), f]),
            ("the front corner", at[(1, 1, 1), r]), ("the edge", at[(1, 1, 0), r]), ("the back corner", at[(1, 1, -1), r]))


SEEN = _seen()


def clue(s: bytes) -> str:
    """What is there: the yellow on top, then the front and the right side, and which colours there match."""
    co = tuple(coll.read(s)[1])
    eo = tuple(int(s[i] != ord("Y")) for i in EDGE_TOP)
    out = [ollcp.shape_text(co, eo)]
    name = lambda i: f"{SEEN[i][0]} {'in front' if i < 3 else 'on the right'}"
    for head, part in (("In front", range(3)), ("On the right", range(3, 6))):
        here = [SEEN[i][0] for i in part if s[SEEN[i][1]] == ord("Y")]
        out.append(f"{head}: {'yellow on ' + listing(here) if here else 'no yellow'}.")
    groups: dict = {}
    for i, (_, at) in enumerate(SEEN):
        if s[at] != ord("Y"):
            groups.setdefault(chr(s[at]), []).append(i)
    for colour, mine in groups.items():
        if len(mine) > 1:
            out.append(f"Same colour: {listing([name(i) for i in mine])}.")
    for a, b in ("GB", "OR"):
        if a in groups and b in groups:
            out.append(f"Opposite colours: {name(groups[a][0])} and {name(groups[b][0])}.")
    return " ".join(out)


if __name__ == "__main__":
    print(counts(), file=sys.stderr, flush=True)
    data = build(lambda text: print(text, file=sys.stderr, flush=True))
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(report(data), OUT.stat().st_size // 1024, "KB", file=sys.stderr)
