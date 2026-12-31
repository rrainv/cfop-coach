"""Builds data/pyra_packs.json and data/skewb_packs.json: more one-alg sets for the Pyraminx and the Skewb, all
found by our own exact search. Every case is listed by computation, not taken from a list. The shape of a case is that
of pyra_cases.py and skewb_cases.py. Run: python -m pipeline.small_packs

Pyraminx (held as in the app: the layer at the bottom, the edge at the bottom in front still open; all corners right).
  "flip"  the hidden left bottom edge is solved, the right one is in its place but flipped, and the front one is not solved.
  "vleft"  the other way round: the right bottom edge is solved, the hidden left one is in its place but flipped,
  "vfront" the left bottom edge is solved, and the right one sits in front, in the open place.
  "vright" the left bottom edge is solved, and the front one sits on the right, in the other open place.
  "vtop"   the left bottom edge is solved, and the two others are both among the edges of the top.
With the last four edges these are all positions in which the corners are right and at least one bottom edge is.
One alg finishes the whole puzzle. Turning the top before or after makes no new case. With the front one solved too, two
bottom edges are right: that is a V, and the position is a case of the last four edges, so it is not listed again.

Skewb (layer at the bottom; its front right corner is twisted in place, the other seven things of the layer right):
  "twist-corners"  bring all eight corners right, then finish with a case of the centres set,
  "twist"          one alg for everything, for the positions that need six moves or fewer."""
from __future__ import annotations

import json
import sys
from collections import Counter
from concurrent.futures import ProcessPoolExecutor
from functools import lru_cache
from itertools import combinations, product
from pathlib import Path

from . import clue_words, pyra, skewb
from . import pyra_cases as pc
from . import skewb_cases as sc

ROOT = Path(__file__).resolve().parent.parent
PYRA_OUT = ROOT / "data" / "pyra_packs.json"
SKEWB_OUT = ROOT / "data" / "skewb_packs.json"
_LR, _LB, _RB = (pyra.EDGES.index(e) for e in ("LR", "LB", "RB"))
MOST_MOVES = 6                                                               # longest "twist" case in the pack
TWISTS = ("front", "right")                                                  # where the white of the twisted corner shows


# ---------------- Pyraminx: which positions ----------------
def in_flip(p: tuple, f: tuple) -> bool:
    return p[_LB] == _LB and not f[_LB] and p[_RB] == _RB and bool(f[_RB]) and not (p[_LR] == _LR and not f[_LR])


def in_left(p: tuple, f: tuple) -> bool:
    return p[_RB] == _RB and not f[_RB] and p[_LB] == _LB and bool(f[_LB]) and not (p[_LR] == _LR and not f[_LR])


def in_front(p: tuple, f: tuple) -> bool:
    return p[_LB] == _LB and not f[_LB] and p[_LR] == _RB


def in_right(p: tuple, f: tuple) -> bool:
    return p[_LB] == _LB and not f[_LB] and p[_RB] == _LR and p[_LR] != _RB


def in_top(p: tuple, f: tuple) -> bool:
    return p[_LB] == _LB and not f[_LB] and not {p[_LR], p[_RB]} & {_LR, _RB}


PYRA_SETS = {"flip": in_flip, "vleft": in_left, "vfront": in_front, "vright": in_right, "vtop": in_top}


def positions(which: str) -> list[int]:
    """The numbers of the edges of every position of a set, with all the corners right."""
    goal = PYRA_SETS[which]
    return [e for e in range(360 * 32) if goal(pyra._PERMS[e // 32], pyra._FLIPS[e % 32])]


def pyra_classes(which: str) -> dict[tuple, list[int]]:
    out: dict[tuple, list[int]] = {}
    for e in positions(which):
        out.setdefault(pc.key((e, 0)), []).append(e)
    return out


# ---------------- Pyraminx: algs ----------------
def variants(setup: str):
    """The same case with the top turned before and after, and the puzzle turned around."""
    for before, u, y in product(pc.SPIN, pc.SPIN, pc.WHOLE):
        yield pc.join(before, setup, u, y)


def pyra_algs(setup: str) -> list[dict]:
    least, quick = pc._solver(setup)                                         # every shortest way of every variant
    near = set()
    for moves in variants(setup):
        at = pyra._read(pyra._plain(pyra.net(moves)))[:2]
        if pyra._far()[at[0] * 81 + at[1]] <= least + 1:
            near.update(" ".join(w) for w in pyra._ways(at, least + 1, 400))
    out: list[dict] = []

    def add(found, most):
        kept = 0
        for alg in sorted({pc.bare(a) for a in found}, key=pc._ease):
            if kept == most:
                break
            got = pc.fits(setup, alg)
            if not got or any(a["alg"] == alg for a in out):
                continue
            n = pyra.length(alg)
            out.append({"alg": alg, "turn": got[0], "last": got[1], "moves": n, "shortest": n == least, "from": "solver"})
            kept += 1

    add(quick, 3)
    # a longer one only where it is easier to turn than the best of the shortest
    add([a for a in near if pyra.length(pc.bare(a)) > least and pc._ease(pc.bare(a))[:2] < pc._ease(out[0]["alg"])[:2]], 2)
    if len(out) < 2:
        add(near, 2 - len(out))
    return out


# ---------------- Pyraminx: clues ----------------
def flip_clue(s: dict, others: list[dict]) -> str:
    return pc.clue(s, others).replace("The layer is done.", "The front bottom edge is done.")


_SPOTS = {**pc.SPOT, ("RB", "R"): "at the bottom"}
_BOTTOM = {("LR", "F"), ("RB", "R")}
# In these sets some yellow edges hide their yellow, so a clue may name their other colour. That one stands still when the top
# turns, and the colours of the top do not. So these cases are read with the top corner turned to fit the corners below it.
OPEN = {"vfront": ("LR", "F"), "vright": ("RB", "R"), "vtop": None}          # the open place that holds a yellow edge
HOLD = "The solved bottom edge is hidden on the left. Turn the top until its corner fits the corners below, then read."
AGAIN = "Another case looks the same from here, so do U and look again."       # what follows it is what you see then
SOLVED_LOOK = "From here the puzzle looks solved, so do U and look again."


def _seen(s: dict) -> dict:
    """Every sticker of an edge you see in front and on the right, by the side of the top corner that shows the same colour."""
    where = {pc._colour(s, "U", f): f for f in "FLR"} | {"Y": "Y"}
    return {k: where[pc._colour(s, *k)] for k in _SPOTS}


def fitting(setup: str) -> list[str]:
    """The case in the three ways it can come with the top corner turned to fit: as pictured, and with U or U' first."""
    return [pc.join(u, setup, undo) for u, undo in zip(pc.SPIN, ("", "U'", "U"))]


def _first(which: str, seen: dict) -> str:
    where = {"vfront": "in front", "vright": "on the right side"}.get(which)
    return where and f"The bottom edge {where} {'shows' if seen[OPEN[which]] == 'Y' else 'hides its'} yellow." or ""


def _words(mine: dict, best: tuple) -> str:
    return pc._by_side([(k[1], ("a bar pointing down" if k in _BOTTOM else "a bar") if mine[k] == k[1] else pc.HUE[mine[k]],
                         "" if k in _BOTTOM and mine[k] == k[1] else _SPOTS[k]) for k in _SPOTS if k in best])


def _fewest(mine: dict, theirs: list[dict], spots: list) -> tuple | None:
    """The fewest stickers that none of the others shows, the easiest to name among those."""
    found = [c for n in range(len(spots) + 1) for c in combinations(spots, n) if not any(all(o[k] == mine[k] for k in c) for o in theirs)]
    cost = lambda k: {k[1]: 1, "Y": 1.2, "L": 2.3}.get(mine[k], 2)
    return min((c for c in found if len(c) == len(found[0])), key=lambda c: sum(map(cost, c))) if found else None


def open_clue(which: str, s: dict, others: list[dict]) -> str:
    """For the sets of OPEN: first how the yellow edge in the open place lies, then the fewest other stickers. The others are
    pictured with the top corner fitting, as this one is."""
    mine = _seen(s)
    first = _first(which, mine)
    alike = [o for o in others if _first(which, _seen(o)) == first]
    best = _fewest(mine, [_seen(o) for o in alike], [k for k in mine if k != OPEN[which]])
    if best is not None:
        return pc.join(first, _words(mine, best))
    # what tells it from most cases, and then one turn of the top for those that look the same now
    look = _fewest(mine, [n for o in alike if (n := _seen(o)) != mine], [k for k in mine if k != OPEN[which]])
    then = _seen(pyra.play("U", s))
    twins = [o for o in alike if _seen(o) == mine]
    after = _words(then, _fewest(then, [_seen(pyra.play("U", o)) for o in twins], list(then)))
    return pc.join(SOLVED_LOOK, after) if all(map(pyra.solved, twins)) else pc.join(first, _words(mine, look), AGAIN, after)


# ---------------- Pyraminx: the file ----------------
_FLIP_GROUPS = {"flipped": "Front edge flipped", "left": "Yellow edge on the left", "right": "Yellow edge on the right"}
_LEFT_GROUPS = {"flipped": "Left V, front edge flipped", "left": "Left V, yellow edge on the left", "right": "Left V, yellow edge on the right"}
_FRONT_GROUPS = {"hidden": "Front edge hides its yellow", "shown": "Front edge shows yellow"}
_RIGHT_GROUPS = {"hidden": "Right edge hides its yellow", "shown": "Right edge shows yellow"}
_TOP_GROUPS = {"both": "Yellow on the left and at the far end", "left": "Yellow on the left", "far": "Yellow at the far end", "none": "No yellow in view"}
def _yellows(s: dict) -> str:
    """Which of the two yellow edges at the top show their yellow, pictured with the third edge at the front right."""
    left, far = (_seen(s)[k] == "Y" for k in (("UL", "F"), ("UB", "R")))
    return "both" if left and far else "left" if left else "far" if far else "none"


def _open_edge(s: dict) -> bool:
    """Is one of the bottom edges at the front right of the top?"""
    return "Y" in {pc._colour(s, "UR", f) for f in "FR"}


def _side_of(s: dict) -> str:
    e, f = pc.yellow(s)
    return ("done" if f == "D" else "flipped") if e == "LR" else "left" if (e, f) in (("UL", "F"), ("UR", "R"), ("UB", "L")) else "right"


def _kind(which: str, s: dict) -> str:
    if which == "vtop":
        return _yellows(s)
    return ("shown" if _seen(s)[OPEN[which]] == "Y" else "hidden") if which in OPEN else _side_of(s)


def pyra_cases(which: str, pool) -> list[dict]:
    cases = []
    groups = {"flip": _FLIP_GROUPS, "vleft": _LEFT_GROUPS, "vfront": _FRONT_GROUPS, "vright": _RIGHT_GROUPS, "vtop": _TOP_GROUPS}[which]
    order = list(groups)
    view = lambda m: tuple(_seen(pyra.play(m)).items())
    views = Counter(view(pc._back((e, 0))) for e in positions(which)) if which in OPEN else {}
    for es in pyra_classes(which).values():
        pictures = [pc._back((e, 0)) for e in es]
        if which == "vtop":
            clear = [m for m in pictures if not _open_edge(pyra.play(m))]
        else:                                                                # pictured from an angle that no other case shares
            clear = [m for m in pictures if which not in OPEN or views[view(m)] == 1]
        setup = min(clear, key=lambda m: (order.index(_kind(which, pyra.play(m))), m.count("B"), len(m), m))
        yellow = _kind(which, pyra.play(setup))
        cases.append({"set": which, "group": groups[yellow], "setup": setup, "net": pyra.net(setup), "also": [], "odds": len(es), "yellow": yellow})
    for c, algs in zip(cases, pool.map(pyra_algs, [c["setup"] for c in cases], chunksize=2)):
        c["algs"] = algs
    cases.sort(key=lambda c: (order.index(c["yellow"]), min(a["moves"] for a in c["algs"]), c["algs"][0]["alg"]))
    if which in OPEN:
        ways = [[pyra.play(m) for m in fitting(c["setup"])] for c in cases]
        write = lambda s, others: open_clue(which, s, others)
    else:
        ways = [pc._views(pyra.play(c["setup"])) for c in cases]
        write = flip_clue
    done = pyra.play("")
    count: dict[str, int] = {}
    for n, (c, mine) in enumerate(zip(cases, ways)):
        others = [v for i, o in enumerate(ways) if i != n for v in o] + [done]
        c["id"] = f"{which}-{n + 1}"
        count[c["group"]] = count.get(c["group"], 0) + 1
        c["name"] = f"{c['group']} {count[c['group']]}"
        c["clue"] = write(mine[0], others)
        if which in OPEN:
            c["hold"] = HOLD
        after = {"U": "U'", "U'": "U"} if which in OPEN else {}               # the turn that brings the top back at the end
        c["angles"] = [{"turn": u, **({"then": after[u]} if after else {}), "net": pyra.faces(v), "clue": write(v, others)} for u, v in zip(pc.SPIN[1:], mine[1:])]
    return cases


def build_pyra(pool) -> dict:
    return {"source": "our own search", "sets": {
        "flip": {"name": "Flipped V edge", "about": "One bottom edge of the V is solved, the other is in its place but flipped. One alg finishes the puzzle."},
        "vleft": {"name": "Left V edge flipped", "about": "The right bottom edge is solved, the hidden left one is in its place but flipped. One alg finishes the puzzle."},
        "vfront": {"name": "V edge in front", "about": "The edge that belongs on the right sits in front, in the open place. One alg finishes the puzzle."},
        "vright": {"name": "Front edge on the right", "about": "The edge that belongs in front sits on the right, in the other open place. One alg finishes the puzzle."},
        "vtop": {"name": "Both edges at the top", "about": "One bottom edge is solved and the two others are at the top. One alg finishes the puzzle."}},
        "cases": [c for s in PYRA_SETS for c in pyra_cases(s, pool)]}


# ---------------- Skewb: which positions ----------------
def twisted_states() -> list[tuple[str, tuple]]:
    """(where the white of the twisted corner shows, picture) for every position with the front right corner of the
    bottom layer twisted and the rest of that layer right. White is at the bottom, green in front."""
    corners, centres, _, _ = skewb._tables()
    out = []
    for c in corners:
        # built with the layer on top, where the second corner comes to the front right of the bottom after z2
        if (c[0], c[2], c[3]) != (0, 6, 9) or c[1] not in (4, 5):
            continue
        s = [""] * 30
        for name, piece in zip(skewb.CORNERS, c):
            home, t = skewb.CORNERS[piece // 3], piece % 3
            for i, slot in enumerate(skewb.SLOTS[name]):
                s[slot] = skewb._HOME[home][(i - t) % 3]
        for z in centres:
            if z[0] != "W":
                continue
            for f, colour in zip(skewb.FACES, z):
                s[skewb.CENTRE[f]] = colour
            t = sc._turned(tuple(s), skewb._ROT["z2"])
            # the stickers of that corner on the front and on the right
            front = any(t[i] == "W" for i in skewb.SLOTS["DFR"] if skewb.KEYS[i][1] == skewb._N["F"])
            out.append(("front" if front else "right", t))
    return out


# every corner of the Skewb, each way, as a move of the stickers
_HALVES = {m + k: skewb._GO["scdb"][m + k] for m in "RrBbLlFf" for k in ("", "'")}


def masked(s: tuple) -> tuple:
    """The corners, and a mark on the bottom centre: what an alg for the corners has to bring home."""
    return tuple("x" if i == skewb.CENTRE["D"] else "-" if i % 5 == 2 else c for i, c in enumerate(s))


def around(starts: list[tuple], depth: int) -> dict:
    """Every state within so many turns of one of these, with a shortest way to it."""
    found = {s: () for s in starts}
    front = list(starts)
    for _ in range(depth):
        new = []
        for s in front:
            for m, go in _HALVES.items():
                t = [""] * 30
                for i, j in enumerate(go):
                    t[j] = s[i]
                t = tuple(t)
                if t not in found:
                    found[t] = found[s] + (m,)
                    new.append(t)
        front = new
    return found


@lru_cache(None)
def _finished(depth: int) -> dict:
    return around([masked(sc.play(sc.join("z2", y))) for y in sc.WHOLE], depth)


def corner_ways(s: tuple, most: int = 3, longer_than: int = 0) -> tuple[int, list[str]]:
    """The shortest ways that bring all eight corners right with the layer and its centre still at the bottom.
    Searched from both ends, with a turn around any of the eight corners."""
    start = masked(s)
    for size in range(longer_than + 1, 12):
        back = _finished(size // 2)
        found = set()
        for state, path in around([start], size - size // 2).items():
            if len(path) == size - size // 2 and state in back and len(back[state]) == size // 2:
                found.add(" ".join([*path, *(sc.skewb._flip(m) for m in reversed(back[state]))]))
        found = {a for a in found if sc.fits(s, a, layer_kept) == ""}
        if found:
            return size, sorted(found, key=sc._ease)[:most]
    raise ValueError("no way to the corners")


def layer_kept(s: tuple) -> bool:
    return sc.corners_done(s) and sc.layer(s, "D")


def skewb_ways(s: tuple) -> list[dict]:
    least, quick = sc._solver(s)
    out = []
    longer: list[str] = []
    n = skewb._read(skewb._plain(skewb.faces(s)))
    for more in (1, 2, 3, 4):
        longer = [" ".join(sc.FROM_WCA[m[0]] + m[1:] for m in w) for w in skewb._ways(n, least + more, 2000)]
        if longer:
            break
    best = quick[:3]
    easier = [a for a in sorted(longer, key=sc._ease) if sc._ease(a)[:2] < sc._ease(best[0])[:2]]
    extra = easier[:2] or (sorted(longer, key=sc._ease)[:1] if len(best) < 2 else [])
    for alg in [*best, *extra]:
        turn = sc.fits(s, alg)
        assert turn is not None, alg
        out.append({"alg": alg, "turn": turn, "last": "", "moves": sc.length(alg), "shortest": sc.length(alg) == least, "from": "solver"})
    return out


def _setup(s: tuple) -> str:
    front = skewb.written(skewb.faces(s))
    turn = next(r for r, _ in skewb.rotations() if skewb.play(sc.join(r, front)) == s)
    return sc.join(turn, *(sc.FROM_WCA[m[0]] + m[1:] for m in front.split()))


def _where(white: str) -> str:
    return f"Corner white {'in front' if white == 'front' else 'on the right'}."


def _corner_words(white: str, s: tuple, kinds: dict) -> str:
    others = [group[0] for (w, up), group in kinds.items() if w == white and up != sc.upper(s)]
    return f"{_where(white)} {sc.corner_clue(s, others)}"


def _full_clue(white: str, t: tuple, kinds: dict) -> str:
    """One alg for all: the fewest yellow stickers and centres, of those you see, that no other position with this
    twisted corner shows."""
    others = [o for (w, _), group in kinds.items() if w == white for o in group if o != t]
    yellow = [(("y", y), {n for n, o in enumerate(others) if y in sc._yellow(o)})
              for y in sorted(sc._yellow(t), key=lambda y: ("FRU".index(y[1]), y[0]))]
    centres = []
    for f, word, _ in sc._CENTRES:
        i = skewb.CENTRE[f]
        centres.append((("c", (f, word, sc._THE[t[i]])), {n for n, o in enumerate(others) if o[i] == t[i]}))
    everyone = set(range(len(others)))
    found = []
    for size in range(1, len(yellow) + len(centres) + 1):
        for chosen in combinations(yellow + centres, size):
            if not everyone.intersection(*(m for _, m in chosen)):
                seen = {y for (kind, y), _ in chosen if kind == "y"}
                middle = [c for (kind, c), _ in chosen if kind == "c"]
                found.append(" ".join([_where(white), *([sc.yellow_words(seen)] if seen else []), *([sc.centre_list(middle)] if middle else [])]))
    if found:
        return min(found, key=lambda x: len(x.split()))                       # the quickest to read
    # another way of turning the corners shows all the yellow this one does: say that there is no more
    return f"{_where(white)} {sc.yellow_words(sc._yellow(t), only=True)} {sc.clue(t, [o for o in others if sc._yellow(o) == sc._yellow(t)], short=True)}"


def write_skewb_clues(cases: list[dict]) -> None:
    """The clue of every twisted corner case, from its picture."""
    kinds: dict[tuple, list[tuple]] = {}
    for white, s in twisted_states():
        kinds.setdefault((white, sc.upper(s)), []).append(s)
    for c in cases:
        s = skewb.state(c["net"])
        white = sc.twist_kind(s)[0]
        c["clue"] = _corner_words(white, s, kinds) if c["set"] == "twist-corners" else _full_clue(white, s, kinds)


def build_skewb() -> dict:
    states = twisted_states()
    kinds: dict[tuple, list[tuple]] = {}
    for white, s in states:
        kinds.setdefault((white, sc.upper(s)), []).append(s)
    names = {k: i for w in TWISTS for i, k in enumerate(sorted(k for k in kinds if k[0] == w), 1)}
    step, full = [], []
    for (white, up), group in sorted(kinds.items(), key=lambda k: (TWISTS.index(k[0][0]), names[k[0]])):
        group_name = f"White {'in front' if white == 'front' else 'on the right'}, corners {names[white, up]}"
        s = next((t for t in group if t[skewb.CENTRE["F"]] == "G"), group[0])
        size, algs = corner_ways(s)
        ways = [(size, a) for a in algs]
        if len(ways) < 2:                                                    # one shortest way only: a longer one beside it
            more, other = corner_ways(s, 1, size)
            ways += [(more, a) for a in other]
        step.append({"set": "twist-corners", "group": "The corners", "name": group_name, "also": [], "odds": len(group), "setup": _setup(s),
                     "net": skewb.faces(s), "clue": _corner_words(white, s, kinds), "angles": [],
                     "algs": [{"alg": a, "turn": "", "last": "", "moves": m, "shortest": m == size, "from": "solver"} for m, a in ways]})
        short = [(skewb.solve(skewb.faces(t), 1)["moves"], "".join(t), t) for t in group]
        count = 0
        for moves, _, t in sorted(short):
            if moves > MOST_MOVES:
                continue
            count += 1
            full.append({"set": "twist", "group": group_name.split(",")[0], "name": f"{white.title()} {names[white, up]}.{count}", "also": [], "odds": 1, "setup": _setup(t),
                         "net": skewb.faces(t), "clue": _full_clue(white, t, kinds), "angles": [],
                         "algs": skewb_ways(t)})
    for n, c in enumerate(step, 1):
        c["id"] = f"twist-corners-{n}"
    for n, c in enumerate(full, 1):
        c["id"] = f"twist-{n}"
    return {"source": "our own search", "notation": "scdb", "positions": len(states), "sets": {
        "twist-corners": {"name": "Twisted corner: corners first", "about": "The layer is done but its front right corner is twisted. Bring all corners right, then solve the centres."},
        "twist": {"name": "Twisted corner: one alg", "about": f"The same start, solved in one alg. These are all the positions that need {MOST_MOVES} moves or fewer."}},
        "cases": step + full}


@lru_cache(None)
def load(name: str) -> dict:
    from .paths import bundle_root
    return json.loads((bundle_root() / "data" / f"{name}_packs.json").read_text("utf-8"))


if __name__ == "__main__":
    if "--clues" in sys.argv:                          # the words of the Skewb pack only; the Pyraminx one names no case anew
        clue_words.rewrite(SKEWB_OUT, write_skewb_clues)
        sys.exit()
    with ProcessPoolExecutor(5) as workers:
        built = [(PYRA_OUT, build_pyra(workers))]
    if "--pyra" not in sys.argv:
        built.append((SKEWB_OUT, build_skewb()))
    for out, data in built:
        out.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        print(out.name, len(data["cases"]), "cases,", sum(len(c["algs"]) for c in data["cases"]), "algs,", out.stat().st_size // 1024, "KB", file=sys.stderr)
