"""Builds data/ollcp_cases.json: OLLCP, the last layer turned yellow and its corners put in their places by one alg.

Before: the first two layers are solved. After: all of the last layer shows yellow on top and the four top corners are in
their places, up to a turn of the top. Where the four top edges go does not matter, so only an edge PLL can be left.

Which cases there are is counted here: for each of the 57 OLL cases, every way the corners can be out of order, up to turns
of the top before and after. That is 329. An OLL case that looks the same after a half or a quarter turn has fewer than six.

The algs come from what the app already has (its OLL, PLL, COLL, ZBLL, VLS, ELL, CMLL and slot algs, "data" when taken as
they are) and from our own work ("app"): those algs mirrored, run backwards, set up by one turn or joined in pairs, and a
search that meets in the middle. SpeedCubeDB's OLLCP pages are read too when they are in data/raw/ as ollcp_<number>.html
("scdb"). An alg is filed by what it does on the simulator, never by the name over it.
Run: python -m pipeline.ollcp_cases"""
from __future__ import annotations

import json
import sys
import time
from collections import Counter
from concurrent.futures import ProcessPoolExecutor
from itertools import combinations, permutations, product, repeat
from pathlib import Path

from . import coll_cases as coll
from . import normal
from .algs import mirror_alg
from .cube import parse_moves
from .ingest import parse_page
from .more_sets import CORNERS, EDGE_SIDE, EDGE_TOP, apply, join, strip, undo

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "raw"
OUT = ROOT / "data" / "ollcp_cases.json"
TURNS = coll.TURNS
KEEP = 4
LONGEST = 18
TOTAL = 24 * 27 * 8                                  # ways the last layer can lie, the order of the edges left out
# move groups of the search, with how deep it goes from the case and from the goal
SEARCHES = (("RU", 10, 10), ("RUF", 7, 7), ("RUr", 7, 7), ("RUL", 7, 6), ("RUD", 7, 6), ("RUFL", 6, 6), ("RUFr", 6, 6), ("RUFD", 6, 5),
            ("RUrD", 6, 5), ("RUFf", 6, 6))
# what can be done before and undone after a known alg
SETUPS = ("F", "F'", "R", "R'", "r", "r'", "R2", "L", "L'", "f", "f'", "F2", "D", "D'", "x", "x'")
KNOWN_FILES = ("coll_cases.json", "zbll_cases.json", "slot_cases.json", "vls_cases.json", "ell_cases.json", "roux_cases.json")
# cp class of the corners as they are held: which two places have each other's corner (front right, back right, back left
# and front left are places 0 to 3 in the order of coll.CORNERS; the names are worked out from the stickers)
SWAP_ORDER = ("none", "front", "right", "back", "left", "diagonal")
SWAP_NAME = {"none": "corners in place", "front": "front corners swapped", "right": "right corners swapped",
             "back": "back corners swapped", "left": "left corners swapped", "diagonal": "diagonal corners swapped"}


# ---------------- the last layer ----------------
def state(cp: tuple, co: tuple, eo: tuple) -> bytes:
    """The corners as coll.state_of puts them, and edge i (front, left, back, right) flipped when ``eo[i]``."""
    out = bytearray(coll.state_of(cp, co))
    for a, b, f in zip(EDGE_TOP, EDGE_SIDE, eo):
        if f:
            out[a], out[b] = out[b], out[a]
    return bytes(out)


def read(s: bytes) -> tuple | None:
    """(cp, co, eo) of a cube with its first two layers solved, else None."""
    try:
        cp, co = coll.read(s)
    except (KeyError, ValueError):
        return None
    eo = tuple(int(s[a] != ord("Y")) for a in EDGE_TOP)
    return (cp, co, eo) if state(cp, co, eo) == s else None


def _turn_lists(t: tuple, a: int) -> tuple:
    return t[-a:] + t[:-a] if a else t


def _places() -> dict:
    """{place of coll.CORNERS: (side, side)}."""
    return {i: tuple(coll._place(c[0]).split()) for i, c in enumerate(CORNERS)}


def swap_of(cp: tuple) -> str:
    """Which two places have to trade corners, once the top is turned as well as it can be."""
    places = _places()
    for k in range(4):
        moved = [i for i in range(4) if (cp[i] + k) % 4 != i]
        if not moved:
            return "none"
        if len(moved) == 2:
            shared = set(places[moved[0]]) & set(places[moved[1]])
            return next(iter(shared)) if shared else "diagonal"
    raise ValueError(f"no swap for {cp}")


def olls() -> dict:
    """{OLL number: (co, eo)} as the app's OLL page holds each case."""
    data = json.loads((ROOT / "data" / "cfop_dataset.json").read_text("utf-8"))["stages"]["oll"]
    out = {}
    for c in data:
        s = apply(coll.SOLVED, c["fixed_setup"])
        rot = coll.RESTORE[bytes(s[i] for i in coll.CENTRES)]
        got = read(apply(s, rot))
        out[int(c["id"])] = got[1], got[2]
    return out


def cases() -> list[dict]:
    """The 329 cases: the states of each (every way the pieces can be named, as held) and the one that is shown."""
    held = olls()
    out = []
    for number, (co, eo) in sorted(held.items()):
        seen: dict = {}
        for cp in permutations(range(4)):
            views = {(coll.turned(cp, co, a, k)[0], coll.turned(cp, co, a, k)[1], _turn_lists(eo, a)) for a in range(4) for k in range(4)}
            seen.setdefault(frozenset(views), None)
        mine = []
        for views in seen:
            here = [v for v in views if v[1] == co and v[2] == eo]       # held as the OLL page holds it
            best = min(here, key=lambda v: (SWAP_ORDER.index(swap_of(v[0])), v[0]))
            swap = swap_of(best[0])
            mine.append({"id": f"ollcp-{number}-{swap}", "oll": number, "swap": swap, "co": co, "eo": eo, "views": sorted(views),
                         "held": sorted(here), "state": state(*best), "odds": [len(views), TOTAL]})
        out += sorted(mine, key=lambda c: SWAP_ORDER.index(c["swap"]))
    return out


def index_of(all_cases: list[dict]) -> dict:
    """{(cp, co, eo): case id}."""
    out: dict = {}
    for c in all_cases:
        for v in c["views"]:
            if v in out:
                raise ValueError(f"{out[v]} and {c['id']} share a state")
            out[v] = c["id"]
    return out


# ---------------- what an alg does ----------------
def _inverse(perm: bytes) -> bytes:
    return bytes(sorted(range(54), key=perm.__getitem__))


def restored(alg: str) -> bytes | None:
    """The permutation of an alg with the cube turned back the right way, or None when it ends tipped over."""
    perm = coll.perm_of(alg)
    back = coll.RESTORE.get(bytes(coll.then(coll.SOLVED, perm)[i] for i in coll.CENTRES))
    return None if back is None else coll.then(perm, coll.perm_of(back))


def solved_by(inverse: bytes, index: dict) -> str | None:
    """The id of the case that an alg with this inverse solves."""
    got = read(coll.then(coll.SOLVED, inverse))
    return index.get(got) if got else None


def match(s: bytes, alg: str) -> tuple[str, str, str] | None:
    """(turn, last, rotation): the turn of the top before the alg and after it that finish the case held as ``s``."""
    perm = coll.perm_of(alg)
    for turn in TURNS:
        end = apply(s, turn) if turn else s
        end = coll.then(end, perm)
        back = coll.RESTORE.get(bytes(end[i] for i in coll.CENTRES))
        if back is None:
            continue
        end = coll.then(end, coll.perm_of(back))
        got = read(end)
        if not got or any(got[1]) or any(got[2]):
            continue
        for k, last in enumerate(TURNS):
            if coll.turned(got[0], got[1], k)[0] == (0, 1, 2, 3):
                return turn, last, back
    return None


# ---------------- what we know already ----------------
def known() -> dict:
    """{alg: True when it is in the app's data as it stands, False when it is one of those turned round}."""
    out: dict = {}
    texts = []
    data = json.loads((ROOT / "data" / "cfop_dataset.json").read_text("utf-8"))["stages"]
    for kind in ("oll", "pll"):
        texts += [a["alg"] for c in data[kind] for a in c["algs"]]
    for name in KNOWN_FILES:
        for c in json.loads((ROOT / "data" / name).read_text("utf-8"))["cases"]:
            texts += [a["alg"] for a in c["algs"]]
    for text in texts:
        alg = strip(text)
        if alg:
            out[alg] = True
    for alg in list(out):
        back = undo(alg)
        for other in (back, mirror_alg(alg), mirror_alg(back)):
            other = strip(coll.tidy(other))
            if other:
                out.setdefault(other, False)
    return out


def _add(found: dict, cid: str | None, alg: str, source: str) -> None:
    if cid and alg and len(alg.split()) <= LONGEST + 2:
        found[cid].setdefault(alg, source)


def file_known(index: dict, found: dict) -> None:
    """Every known alg on its own, inside a set-up move, and two short ones with a turn of the top between."""
    pool, seen = [], set()
    for alg, listed in known().items():
        perm = restored(alg)
        if perm is None:
            continue
        inverse = _inverse(perm)
        _add(found, solved_by(inverse, index), alg, "data" if listed else "app")
        if len(alg.split()) <= 11 and read(coll.then(coll.SOLVED, inverse)) and perm not in seen:
            seen.add(perm)
            pool.append((alg, inverse))
        if len(alg.split()) <= 14:
            for s in SETUPS:
                wrapped = coll.tidy(f"{s} {alg} {coll._back(s)}")
                p = restored(wrapped) if wrapped else None
                if p is not None:
                    _add(found, solved_by(_inverse(p), index), strip(wrapped), "app")
    mids = [(t, _inverse(coll.perm_of(t))) for t in TURNS]
    for second, second_inv in pool:
        heads = [(t, coll.then(coll.then(coll.SOLVED, second_inv), mid)) for t, mid in mids]
        for first, first_inv in pool:
            for t, s in heads:
                got = read(coll.then(s, first_inv))
                cid = index.get(got) if got else None
                if cid:
                    alg = coll.tidy(join(first, t, second))
                    if len(alg.split()) <= LONGEST:
                        _add(found, cid, strip(alg), "app")


# ---------------- the search ----------------
def search(job: tuple) -> dict:
    """{case id: algs} of one move group: from the case ``near`` moves and from the goal ``deep`` moves."""
    faces, near, deep, states = job
    names = coll._moves(faces)
    ends: dict = {}
    for turn in TURNS:
        for k, v in coll._walk(apply(coll.SOLVED, turn) if turn else coll.SOLVED, faces, deep).items():
            if k not in ends or len(v) < len(ends[k]):
                ends[k] = v
    walk = coll._walk(coll.SAME, faces, near)                                   # every way there, as a permutation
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
                    if 5 < len(alg) <= LONGEST + 2:
                        hits.add(" ".join(alg))
        best = sorted({strip(coll.tidy(a)) for a in hits} - {""}, key=_rank)
        out[cid] = best[:24]
    return out


def _rank(alg: str) -> tuple:
    return (len(alg.split()) > LONGEST, coll.cost(alg), len(alg.split()), alg)


# ---------------- the SpeedCubeDB pages, when they are there ----------------
def file_pages(index: dict, found: dict, raw: Path = RAW) -> int:
    pages = sorted(raw.glob("ollcp_*.html"))
    for path in pages:
        for c in parse_page(path.read_text("utf-8")):
            for text in (a for v in c.algs.values() for a in v):
                try:
                    alg = strip(text)
                    perm = restored(alg) if alg else None
                except (ValueError, KeyError):
                    continue
                cid = solved_by(_inverse(perm), index) if perm is not None else None
                if cid:
                    found[cid][alg] = "scdb"
                else:
                    print("left out, solves no OLLCP case:", path.name, c.name, text, file=sys.stderr)
    return len(pages)


# ---------------- the clue ----------------
def shape_text(co: tuple, eo: tuple) -> str:
    """The yellow on top, short: the edges as a shape, then the corners."""
    up = [side for side, f in zip(("front", "left", "back", "right"), eo) if not f]
    if len(up) == 4:
        text = "Yellow cross"
    elif not up:
        text = "Yellow dot"
    elif set(up) == {"front", "back"}:
        text = "Yellow line from front to back"
    elif set(up) == {"left", "right"}:
        text = "Yellow line from left to right"
    else:
        a, b = sorted(up, key=("back", "front", "left", "right").index)
        text = f"Small yellow L pointing {a} and {b}"
    top = [coll._place(CORNERS[i][0]) for i, t in enumerate(co) if not t]
    top.sort(key=("front left", "front right", "back left", "back right").index)
    if len(top) == 4:
        text += ", all four corners yellow"
    elif top:
        said = " and ".join(top) if len(top) < 3 else f"{top[0]}, {top[1]} and {top[2]}"
        text += f", yellow corner{'s' if len(top) > 1 else ''} at the {said}"
    return text + "."


def tell(case: dict, others: list[dict]) -> tuple[list, bool]:
    """The fewest corner sticker facts that no other case of this OLL shows, held any way, and whether they hold in every
    way this case can be held. Facts about the front and the right side come first, whenever those are enough."""
    ways = [coll.relations(state(*v)) for v in case["held"]]
    rest = [coll.relations(state(*v)) for o in others for v in o["held"]]
    every = set.intersection(*ways)
    for mine in ({f for f in every if f[0] < 4 and f[1] < 4}, every, coll.relations(case["state"])):      # 0 to 3: front and right
        mine = sorted(mine, key=coll._weight)
        for n in range(1, 6):
            found = [s for s in combinations(mine, n) if not any(set(s) <= r for r in rest)]
            if found:
                best = min(found, key=lambda s: (sum(sum(coll._weight(f)[:2]) for f in s), [coll._weight(f) for f in s]))
                return list(best), all(set(best) <= w for w in ways)
    raise ValueError(f"no clue tells {case['id']} apart")


def one_side(case: dict, others: list[dict]) -> bool:
    """With all four corners yellow: whether exactly one of the front and the right side shows two neighbouring colours in
    its corner stickers, held any way, in this case and in no other of its OLL. No single sticker fact says this."""
    def odd(v: tuple) -> bool:
        got = coll.relations(state(*v))
        return ((0, 1, "next") in got) != ((2, 3, "next") in got)
    return not any(case["co"]) and all(map(odd, case["held"])) and not any(odd(v) for o in others for v in o["held"])


def clue_of(case: dict, others: list[dict]) -> str:
    facts, always = tell(case, others)
    if any(max(f[:2]) > 3 for f in facts) and one_side(case, others):            # 0 to 3: front and right
        return f"{shape_text(case['co'], case['eo'])} Exactly one of the front and the right side has two corner stickers of neighbouring colours."
    text = f"{shape_text(case['co'], case['eo'])} {coll.say(facts)}"
    return text if always else text + " Turn the top until this fits."


# ---------------- all of it ----------------
def rows(case: dict, algs: dict) -> list[dict]:
    """The easiest algs to turn, listed ones first where there are any. No two differ only in turns of the top or in
    their spelling."""
    out, seen = [], set()
    algs = normal.cleaned(algs, strip)
    order = sorted(algs, key=lambda a: (algs[a] != "scdb", *_rank(a)))
    for alg in order:
        if len(out) >= KEEP or out and len(alg.split()) > LONGEST:
            break
        shape = " ".join(t for t in alg.split() if t[0] not in "Uxy")
        got = not {shape, normal.key(alg)} & seen and match(case["state"], alg)
        if got:
            turn, last, rot = got
            seen |= {shape, normal.key(alg)}
            out.append({"alg": join(alg, rot), "turn": turn, "last": last, "moves": sum(t[0] not in "xyz" for t in alg.split()),
                        "shortest": False, "from": algs[alg]})
    return sorted(out, key=lambda a: (a["from"] != "scdb", coll.cost(a["alg"]), a["moves"], a["alg"]))


def build(say=lambda text: None, raw: Path = RAW, searches: tuple = SEARCHES) -> dict:
    started = time.time()
    tell_time = lambda text: say(f"{text}, {time.time() - started:.0f}s")
    all_cases = cases()
    if len(all_cases) != 329:
        raise ValueError(f"counted {len(all_cases)} cases, not 329")
    index = index_of(all_cases)
    found: dict = {c["id"]: {} for c in all_cases}
    pages = file_pages(index, found, raw)
    tell_time(f"{pages} pages of listed algs read, {sum(map(bool, found.values()))} cases")
    file_known(index, found)
    tell_time(f"known algs filed: {sum(map(bool, found.values()))} cases")
    states = {c["id"]: c["state"] for c in all_cases}
    with ProcessPoolExecutor() as pool:
        for (faces, _, _), got in zip(searches, pool.map(search, [(f, n, d, states) for f, n, d in searches])):
            for cid, algs in got.items():
                for alg in algs:
                    _add(found, cid, alg, "app")
            tell_time(f"<{faces}>: {sum(map(bool, found.values()))} cases")
    by_oll: dict = {}
    for c in all_cases:
        by_oll.setdefault(c["oll"], []).append(c)
    out = []
    for c in all_cases:
        algs = rows(c, found[c["id"]])
        if not algs:
            raise ValueError(f"no alg for {c['id']}")
        setup = " ".join(undo(join(algs[0]["turn"], algs[0]["alg"], algs[0]["last"])).split())
        out.append({"id": c["id"], "set": "ollcp", "group": f"OLL {c['oll']}", "name": f"OLL {c['oll']}, {SWAP_NAME[c['swap']]}",
                    "clue": clue_of(c, [o for o in by_oll[c["oll"]] if o is not c]), "odds": c["odds"], "setup": setup, "algs": algs})
    sources = "the app's own algs and search" + (", speedcubedb.com/a/3x3/OLLCP" if pages else "")
    return {"source": sources, "cases": out}


def worth(data: dict) -> list[tuple[int, int, int]]:
    """For each OLL: (number, cases with swapped corners whose first alg costs at most 2 more than the cheapest
    alg the app lists for that OLL, how many such cases it has), the best paying first and of equals the more common OLL first."""
    stages = json.loads((ROOT / "data" / "cfop_dataset.json").read_text("utf-8"))["stages"]["oll"]
    base = {int(c["id"]): min(coll.cost(a["alg"]) for a in c["algs"]) for c in stages}
    weight = {int(c["id"]): c["weight"] for c in stages}
    near: Counter = Counter()
    total: Counter = Counter()
    for c in data["cases"]:
        if c["id"].endswith("-none"):
            continue
        n = int(c["group"].split()[1])
        total[n] += 1
        near[n] += coll.cost(c["algs"][0]["alg"]) <= base[n] + 2
    return sorted(((n, near[n], total[n]) for n in total), key=lambda x: (-x[1] / x[2], -weight[x[0]], x[0]))


if __name__ == "__main__":
    data = build(lambda text: print(text, file=sys.stderr, flush=True))
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    firsts = [c["algs"][0] for c in data["cases"]]
    print(len(data["cases"]), "cases,", sum(len(c["algs"]) for c in data["cases"]), "algs,", OUT.stat().st_size // 1024, "KB", file=sys.stderr)
    print("first algs by source", Counter(a["from"] for a in firsts), "by length", sorted(Counter(a["moves"] for a in firsts).items()), file=sys.stderr)
    print("worth", worth(data)[:14], file=sys.stderr)
