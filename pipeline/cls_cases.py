"""Builds data/cls_cases.json: CLS (corner last slot), the last corner put in and the top corners turned yellow by one alg.

Before: everything below the top is solved but the corner of the front right slot, the slot's edge is in place, and all four
top edges show yellow. After: the first two layers are solved and all of the top shows yellow (where the pieces go does not
matter, so a PLL is left).

Which cases there are is counted here. The slot's corner is on top or twisted in its slot. On top it is turned to lie above
the slot, its white can face three ways and the other corners 27: 81 cases. Twisted in the slot, its white faces front or
right, and the four top corners lie in 8 ways up to turns of the top: 16 cases. That is 97. With the corner already in the
slot the right way, what is left are OLL 21 to 27, which the OLL page has, so they are not here.

The algs come from what the app already has ("data" when taken as they are) and from our own work ("app"): those algs
mirrored, run backwards or set up by one turn, and a search that meets in the middle. No page of another site is read.
An alg is filed by what it does on the simulator, never by the name over it.
Run: python -m pipeline.cls_cases"""
from __future__ import annotations

import json
import sys
import time
from collections import Counter
from concurrent.futures import ProcessPoolExecutor
from itertools import product, repeat
from pathlib import Path

from . import coll_cases as coll
from .algs import mirror_alg
from .more_sets import VLS_GOAL, Set, apply, join, listing, strip, undo
from .ollcp_cases import _inverse, restored

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "cls_cases.json"
TURNS = coll.TURNS
KEEP = 4
LONGEST = 18
TOTAL = 405                                          # the corner in one of 5 places, 81 ways for the corners to be twisted
# move groups of the search, with how deep it goes from the case and from the goal
SEARCHES = (("RU", 10, 10), ("RUF", 7, 7), ("RUr", 7, 7), ("RUL", 7, 6), ("RUD", 7, 6), ("RUFL", 6, 6), ("RUFr", 6, 6), ("RUFD", 6, 5))
SETUPS = ("F", "F'", "R", "R'", "r", "r'", "R2", "L", "L'", "f", "f'", "F2", "D", "D'", "y", "y'")
KNOWN_FILES = ("coll_cases.json", "zbll_cases.json", "slot_cases.json", "vls_cases.json", "ell_cases.json", "roux_cases.json",
               "ollcp_cases.json")
# the places of a corner: the slot, then the top going the way U takes them
PLACES = ("slot", "front right", "front left", "back left", "back right")
GROUPS = (("u", "Above the slot, white on top", "White on top"), ("f", "Above the slot, white in front", "White in front"),
          ("r", "Above the slot, white on the right", "White on the right"), ("sf", "In the slot, white in front", "Slot front"),
          ("sr", "In the slot, white on the right", "Slot right"))


# ---------------- the corners ----------------
def _spots() -> tuple:
    """The stickers of the five places, the top or bottom one first and then turning the same way at each."""
    top = coll.CORNERS                                     # front right, back right, ... in the order U takes them
    by_name = {coll._place(c[0]): c for c in top}
    order = [by_name[n] for n in PLACES[1:]]
    moved = coll.move("R'")                                # R' takes the front right corner down into the slot
    down = [moved.index(i) for i in by_name["front right"]]
    k = next(k for k, i in enumerate(down) if coll._STICKERS[i][1] == (0, -1, 0))
    slot = tuple(down[k:] + down[:k])
    assert coll._STICKERS[slot[0]][0] == (1, -1, 1)
    return (slot, *order)


SPOTS = _spots()
SLOT_LABELS = tuple(VLS_GOAL[i] for i in SPOTS[0])         # the slot's corner: white, green, orange
TOP_LABELS = tuple(VLS_GOAL[i] for i in SPOTS[1])          # a last layer corner: yellow and two that do not count


def state(place: int, twists: tuple) -> bytes:
    """The slot's corner at ``place``, and the corner at place i with its white or yellow sticker moved ``twists[i]`` on."""
    out = bytearray(VLS_GOAL)
    for i, spots in enumerate(SPOTS):
        labels = SLOT_LABELS if i == place else TOP_LABELS
        for k in range(3):
            out[spots[(twists[i] + k) % 3]] = labels[k]
    return bytes(out)


def faces(place: int, twists: tuple) -> list[str]:
    """Where the white or yellow sticker of each place points."""
    out = []
    for i, spots in enumerate(SPOTS):
        n = coll._STICKERS[spots[twists[i]]][1]
        out.append({(0, 1, 0): "top", (0, -1, 0): "under", (0, 0, 1): "front", (0, 0, -1): "back",
                    (1, 0, 0): "right", (-1, 0, 0): "left"}[n])
    return out


def turned(place: int, twists: tuple, a: int) -> tuple[int, tuple]:
    """The same pieces after ``a`` quarter turns of the top: the slot stays, the top moves round."""
    top = twists[1:]
    return (place and (place - 1 + a) % 4 + 1), (twists[0], *(top[-a:] + top[:-a] if a else top))


def cases() -> list[dict]:
    """The 97 cases, with the states each stands for (odds) and the one that is shown."""
    every = [(p, (*t, -sum(t) % 3)) for p in range(5) for t in product(range(3), repeat=4)]
    assert len(every) == TOTAL
    orbits: dict = {}
    for p, t in every:
        orbits.setdefault(frozenset(turned(p, t, a) for a in range(4)), None)
    out = []
    for members in orbits:
        p = min(m[0] for m in members)                     # the slot, or above it
        held = [m for m in members if m[0] == p]
        # of the ways to hold it, the one that shows the most yellow in front, then on the right, then on top
        best = min(held, key=lambda m: ([-faces(*m)[1:].count(side) for side in ("front", "right", "top")], m[1]))
        white = faces(*best)[p]
        if p == 0 and white == "under":
            continue                                       # the corner is in: that is OLL
        key = ("u" if white == "top" else white[0]) if p else "s" + white[0]
        out.append({"key": key, "place": p, "twists": best[1], "state": state(*best), "odds": [len(members), TOTAL]})
    return out


# ---------------- the clue ----------------
# the stickers you can see on each side of the top layer, and on the slot's corner, left to right
SEEN = {"front": (("front left", "at the left of the top layer"), ("front right", "at the right of the top layer"), ("slot", "on the slot corner")),
        "right": (("slot", "on the slot corner"), ("front right", "at the front of the top layer"), ("back right", "at the back of the top layer"))}
ON_TOP = ("front left", "front right", "back left", "back right")


def clue_of(case: dict) -> str:
    """Where the slot's corner is, then every yellow you can see: the front, the right side, the top."""
    p, f = case["place"], faces(case["place"], case["twists"])
    white = {"top": "on top", "front": "in front", "right": "on the right"}[f[p]]
    text = f"The slot's corner is {'above' if p else 'in'} the slot with white {white}. "
    for side, head in (("front", "In front"), ("right", "On the right")):
        here = [words for name, words in SEEN[side] if PLACES.index(name) != p and f[PLACES.index(name)] == side]
        text += f"{head}: {'yellow ' + listing(here) if here else 'no yellow'}. "
    here = [name for name in ON_TOP if PLACES.index(name) != p and f[PLACES.index(name)] == "top"]
    text += f"On top: {'yellow at the ' + listing(here) if here else 'no yellow corner'}."
    return text if p else text + " Turn the top until this fits."


# ---------------- what we know already ----------------
def known() -> dict:
    """{alg: True when it is in the app's data as it stands, False when it is one of those turned round}."""
    out: dict = {}
    texts = []
    for stage in json.loads((ROOT / "data" / "cfop_dataset.json").read_text("utf-8"))["stages"].values():
        texts += [a["alg"] for c in stage for a in c.get("algs", [])]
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


def solves(s: Set, alg: str) -> str | None:
    """The case this alg solves. The same answer as s.match, worked out once an alg, so that thousands are quick."""
    perm = restored(alg)
    if perm is None:
        return None
    before = coll.then(VLS_GOAL, _inverse(perm))
    for turn in TURNS:
        got = s.index.get(apply(before, coll._back(turn)) if turn else before)
        if got:
            return got
    return None


def file_known(s: Set, found: dict) -> None:
    for alg, listed in known().items():
        if len(alg.split()) <= LONGEST:
            cid = solves(s, alg)
            if cid:
                found[cid].setdefault(alg, "data" if listed else "app")
        if len(alg.split()) <= 11:
            for x in SETUPS:
                wrapped = strip(coll.tidy(f"{x} {alg} {coll._back(x)}"))
                cid = wrapped and len(wrapped.split()) <= LONGEST and solves(s, wrapped)
                if cid:
                    found[cid].setdefault(wrapped, "app")


# ---------------- the search ----------------
def search(job: tuple) -> dict:
    """{case id: algs} of one move group: from the case ``near`` moves and from the goal ``deep`` moves."""
    group, near, deep, states = job
    names = coll._moves(group)
    ends = coll._walk(VLS_GOAL, group, deep)               # the goal looks the same after any turn of the top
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
                    if 0 < len(alg) <= LONGEST + 2:
                        hits.add(" ".join(alg))
        best = sorted({strip(coll.tidy(a)) for a in hits} - {""}, key=_rank)
        out[cid] = best[:40]
    return out


def _rank(alg: str) -> tuple:
    return (len(alg.split()) > LONGEST, coll.cost(alg), len(alg.split()), alg)


# ---------------- all of it ----------------
def _shape(alg: str) -> str:
    return " ".join(t for t in alg.split() if t[0] not in "Uxy")


def _wasted(alg: str) -> bool:
    """A side turned again with only the opposite side between, as in R L R': that is shorter written another way."""
    across = {"R": "L", "L": "R", "U": "D", "D": "U", "F": "B", "B": "F"}
    t = alg.split()
    return any(a[0] == c[0] and across.get(a[0]) == b[0] for a, b, c in zip(t, t[1:], t[2:]))


def rows(s: Set, cid: str, algs: dict) -> list[dict]:
    """The easiest algs to turn. No two differ only in turns of the top or of the whole cube."""
    out, seen = [], set()
    for alg in sorted(algs, key=_rank):
        if len(out) >= KEEP or out and len(alg.split()) > LONGEST:
            break
        got = not _wasted(alg) and _shape(alg) not in seen and s.match(alg)
        if got and got[0] == cid:
            _, turn, _, rot = got                          # the turn after it does not matter: the goal has none
            seen.add(_shape(alg))
            out.append({"alg": join(alg, rot), "turn": turn, "last": "", "moves": sum(t[0] not in "xyz" for t in alg.split()),
                        "shortest": False, "from": algs[alg]})
    return sorted(out, key=lambda a: (coll.cost(a["alg"]), a["moves"], a["alg"]))    # a turn back of the cube costs too


def build(say=lambda text: None, searches: tuple = SEARCHES) -> dict:
    started = time.time()
    tell = lambda text: say(f"{text}, {time.time() - started:.0f}s")
    every = cases()
    if len(every) != 97:
        raise ValueError(f"counted {len(every)} cases, not 97")
    number: Counter = Counter()
    order = [g[0] for g in GROUPS]
    # within a group the cases with the most yellow on top first
    every.sort(key=lambda c: (order.index(c["key"]), -faces(c["place"], c["twists"]).count("top"), c["twists"]))
    for c in every:
        number[c["key"]] += 1
        c["id"] = f"cls-{c['key']}-{number[c['key']]}"
    s = Set(VLS_GOAL, {c["id"]: c["state"] for c in every})
    found: dict = {c["id"]: {} for c in every}
    file_known(s, found)
    tell(f"known algs filed: {sum(map(bool, found.values()))} cases")
    with ProcessPoolExecutor() as pool:
        for (group, _, _), got in zip(searches, pool.map(search, [(g, n, d, s.states) for g, n, d in searches])):
            for cid, algs in got.items():
                for alg in algs:
                    found[cid].setdefault(alg, "app")
            tell(f"<{group}>: {sum(map(bool, found.values()))} cases")
    names = {g[0]: g[1:] for g in GROUPS}
    out = []
    for c in every:
        algs = rows(s, c["id"], found[c["id"]])
        if not algs:
            raise ValueError(f"no alg for {c['id']}")
        setup = " ".join(undo(join(algs[0]["turn"], algs[0]["alg"])).split())
        group, short = names[c["key"]]
        out.append({"id": c["id"], "set": "cls", "group": group, "name": f"CLS {short} {c['id'].rsplit('-', 1)[1]}",
                    "clue": clue_of(c), "odds": c["odds"], "setup": setup, "algs": algs})
    return {"source": "the app's own algs and search", "cases": out}


if __name__ == "__main__":
    data = build(lambda text: print(text, file=sys.stderr, flush=True))
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    firsts = [c["algs"][0] for c in data["cases"]]
    print(len(data["cases"]), "cases,", sum(len(c["algs"]) for c in data["cases"]), "algs,", OUT.stat().st_size // 1024, "KB", file=sys.stderr)
    print("first algs by source", Counter(a["from"] for a in firsts), "by length", sorted(Counter(a["moves"] for a in firsts).items()), file=sys.stderr)
