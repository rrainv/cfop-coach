"""Builds data/two_cases.json: every case of Ortega, CLL, EG-1 and EG-2, with algs, a clue and how often it comes up.
The app reads TCLL+ and TCLL- along with them, from data/two_packs.json (see two_packs.py), and LEG-1 from
data/leg1_cases.json (see leg1_cases.py).

The algs come from SpeedCubeDB pages saved by fetch_raw.py. Each is checked here on the simulator, and the shortest
alg there is for a case is found by our own solver. Run: python -m pipeline.two_cases"""
from __future__ import annotations

import json
import sys
from functools import lru_cache
from itertools import combinations, permutations, product
from pathlib import Path

from . import own_puzzles, clue_words, handcost, two
from .cube import Cube, parse_moves

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "two_cases.json"
SPIN, WHOLE = ("", "U", "U2", "U'"), ("", "y", "y2", "y'")
TIPS = ("", "x", "x'", "z", "z'", "x2")
SHAPES = {"Sune": "sune", "S": "sune", "AS": "antisune", "U": "u", "T": "t", "L": "l", "Pi": "pi", "H": "h"}
SETS = {"cll": ("CLL", "solved"), "eg1": ("EG1", "bar"), "eg2": ("EG2", "none")}
OPPOSITE = two.OPPOSITE


def undo(alg: str) -> str:
    return " ".join(m[:-1] if m[-1] == "'" else m if m[-1] == "2" else m + "'" for m in reversed(alg.split()))


def join(*parts: str) -> str:
    return " ".join(p for p in parts if p)


def bare(alg: str) -> str:
    """The alg without turns of the top or of the whole cube before and after it: they depend on how you hold the cube."""
    t = alg.replace("2'", "2").split()
    while t and t[0][0] in "Uy":
        t.pop(0)
    while t and t[-1][0] in "Uyxz":
        t.pop()
    return " ".join(t)


def top_key(net: dict) -> tuple:
    """The top layer on its own: which corner sits where and how it is turned, the same for every angle and colour."""
    if net["D"][0] != "W":                                                   # some algs end with another colour at the bottom
        net = two.net(written(net))
    ring = {c: i for i, c in enumerate("GOBR")}
    up, spots = OPPOSITE[net["D"][0]], []
    for c in two._AROUND:
        got = [net[f][two._ROWS[f].index(c)] for f in c]
        side = sorted(ring[x] for x in got if x in ring)
        spots.append((got.index(up), 3 if side == [0, 3] else side[0]))
    return min(tuple((t, (p + k) % 4) for t, p in spots[i:] + spots[:i]) for i in range(4) for k in range(4))


@lru_cache(None)
def top_counts() -> dict:
    """How many of the 648 ways the top can be lie in each case."""
    out: dict = {}
    for perm in permutations(range(4)):
        for t in product(range(3), repeat=3):
            spots = list(zip((*t, -sum(t) % 3), perm))
            key = min(tuple((a, (p + k) % 4) for a, p in spots[i:] + spots[:i]) for i in range(4) for k in range(4))
            out[key] = out.get(key, 0) + 1
    return out


def written(net: dict) -> str:
    return " ".join(two.invert(two.solve_faces(net, 1)["solutions"][0].split()))


def fits(start: str, alg: str) -> tuple[str, str] | None:
    """The turn that brings the picture to where the alg starts, and the turn of the top that is left afterwards."""
    for y, u in sorted(product(WHOLE, SPIN), key=lambda p: (bool(p[0]) + bool(p[1]), bool(p[0]))):
        end = Cube.solved().apply(join(start, y, u, alg))
        for tip, last in product(TIPS, SPIN):                                # some algs leave the whole cube tipped over
            then = join(tip, last)
            if last and two._faces(end.apply(tip) if tip else end)["U"][0] not in "YW":
                continue                                                     # that would turn a side, which is a move of its own
            if two.solved(end.apply(then) if then else end):
                return join(y, u), then
    return None


def shortest(start: str) -> tuple[int, list[str]]:
    """The fewest moves for this case from any angle, not counting turns of the top before and after."""
    best, algs = 99, []
    for before, u, y in product(SPIN, SPIN, WHOLE):
        got = two.solve_faces(two.net(join(before, start, u, y)), 6)
        if got["moves"] < best:
            best, algs = got["moves"], []
        if got["moves"] == best:
            algs += [a for a in got["solutions"] if a not in algs]
    return best, algs


# ---------------- the clue ----------------
# what you see of the top layer when you hold the cube: the top itself, the front and the right side
SEEN = [("U", 0, "back left"), ("U", 1, "back right"), ("U", 2, "front left"), ("U", 3, "front right"),
        ("F", 0, "left"), ("F", 1, "right"), ("R", 0, "front"), ("R", 1, "back")]
PLACE = {"U": "on top", "F": "in front", "R": "on the right"}


def relations(net: dict) -> dict:
    up, out = OPPOSITE[net["D"][0]], {}
    for a, b in combinations(range(8), 2):
        x, y = (net[SEEN[i][0]][SEEN[i][1]] for i in (a, b))
        if up not in (x, y):
            out[a, b] = "same" if x == y else "opposite" if OPPOSITE[x] == y else "next"
    return out


def _cost(rel) -> tuple:
    (a, b), kind = rel
    fa, fb = SEEN[a][0], SEEN[b][0]
    if fa == fb != "U":
        near = 0                                                             # one side at a glance
    else:
        near = {("U", "U"): 1, ("F", "R"): 1}.get((fa, fb), 2)
    return near, kind == "opposite", a, b


def _say(rel) -> str:
    (a, b), kind = rel
    (fa, _, na), (fb, _, nb) = SEEN[a], SEEN[b]
    if fa == fb != "U":
        return f"{'In front' if fa == 'F' else 'On the right'}, two {'equal' if kind == 'same' else 'opposite'} colours."
    first = f"On top, the {na} sticker" if fa == fb else f"The {na} top sticker" if fa == "U" else f"The {na} sticker {PLACE[fa]}"
    second = f"the {nb} one" if fa == fb else f"the {nb} top one" if fb == "U" else f"the {nb} one {PLACE[fb]}"
    return f"{first} matches {second}." if kind == "same" else f"{first} is the opposite of {second}."


def clue(net: dict, others: list[dict]) -> str:
    """The least you have to see to know this case among those with the same shape, held in the same way."""
    mine = [r for r in relations(net).items() if r[1] != "next"]
    rest = [set(relations(n).items()) for n in others]
    for n in (1, 2, 3, 4):
        found = [s for s in combinations(sorted(mine, key=_cost), n) if not any(set(s) <= r for r in rest)]
        if found:
            best = min(found, key=lambda s: (sum(_cost(r)[0] for r in s), sum(r[1] == "opposite" for r in s)))
            return " ".join(_say(r) for r in best)
    raise ValueError("no clue tells this case apart")


def _twins(net: dict, other: dict) -> list[dict]:
    """Every way the other case can lie with the same shape. Pi and H look the same from more than one side."""
    want = two._twists(net)
    return [n for n in (two._faces(two.play(other, u)) for u in SPIN) if two._twists(n) == want]


def angles(c: dict, others: list[dict]) -> list[dict]:
    """The same case seen from the right, the back and the left, each with the clue that works from there."""
    out = []
    for y in WHOLE[1:]:
        net = two._faces(two.play(c["net"], y))
        out.append({"turn": y, "net": net, "clue": clue(net, [n for o in others for n in _twins(net, o["net"])])})
    return out


# ---------------- all of it ----------------
def bar_text(net: dict) -> str:
    """Where the bar of the bottom layer of an EG-1 case is. A bar at the back or on the left is out of sight, and shows
    as two opposite colours on the side across from it."""
    at = two.bars(net, 1)[0]
    if at in "FR":
        return f"The bar of the bottom layer is {WORDS[at]}."
    return f"The bottom layer shows two opposite colours {'in front' if at == 'B' else 'on the right'}."


def write_clues(cases: list[dict]) -> None:
    """The clues and holds of CLL, EG-1 and EG-2, and those of Ortega as two.py words them now."""
    words = {c["id"]: c for c in two.cases()}
    for c in cases:
        if c["set"] == "ortega":
            c["clue"], c["hold"] = words[c["id"]]["clue"], words[c["id"]]["hold"]
            continue
        others = [o for o in cases if (o["set"], o["shape"]) == (c["set"], c["shape"]) and o is not c]
        c["clue"] = clue(c["net"], [n for o in others for n in _twins(c["net"], o["net"])])
        c["angles"] = angles(c, others)
        c["hold"] = words[c["shape"]]["hold"] + (f" {bar_text(c['net'])}" if c["set"] == "eg1" else "")


WORDS = {"F": "in front", "B": "at the back", "L": "on the left", "R": "on the right"}


def _algs(start: str, listed: list[str]) -> list[dict]:
    least, quick = shortest(start)
    out = []
    for source, algs in (("scdb", listed), ("solver", quick)):
        kept = 0
        for alg in algs:
            alg = bare(alg)
            if any(a["alg"] == alg for a in out) or (source == "solver" and (kept == 2 or any(a["shortest"] for a in out if a["from"] == "scdb"))):
                continue
            got = fits(start, alg)
            if not got:                                                      # it may need one more turn after tipping the cube
                alg, got = next(((f"{alg} {u}", f) for u in SPIN[1:] if (f := fits(start, f"{alg} {u}"))), (alg, None))
            if not got:
                print("left out, solves another case:", alg)
                continue
            n = len([m for m in alg.split() if m[0] not in "xyz"])
            out.append({"alg": alg, "turn": got[0], "last": got[1], "moves": n, "shortest": n == least, "from": source})
            kept += 1
    return out


def build(raw: Path = ROOT / "data" / "raw") -> dict:
    from .ingest import parse_page
    page = lambda n: parse_page((raw / f"two_2x2_{n}.html").read_text("utf-8"))
    cases, counts = [], top_counts()

    more: dict[str, list[str]] = {}
    for name in ("OrtegaOLL", "OrtegaPBL"):
        for c in page(name):
            for alg in (a for v in c.algs.values() for a in v):
                n = two.net(undo(bare(alg)))
                if len(set(n["D"])) > 1:
                    print("left out, not a case held with a finished side at the bottom:", name, c.name, alg)
                    continue
                cid = two.shape(n) or two.layers_of(two.layer(n, 0), two.layer(n, 1))
                more.setdefault(cid, []).append(alg)
    for c in two.cases():
        algs = [{**a, "shortest": False, "from": "app"} for a in c["algs"]]
        for alg in more.get(c["id"], []):
            alg = bare(alg)
            while c["kind"] == "bars" and alg.split()[0] in ("z2", "x2", "y", "y2", "y'"):   # how to hold it is worked out below
                alg = bare(alg.split(" ", 1)[1])
            if any(a["alg"] == alg for a in algs):
                continue
            over = WHOLE if c["kind"] == "top" else WHOLE + ("x2", "x2 y", "x2 y2", "x2 y'")
            turn = next((join(y, u) for y, u in sorted(product(over, SPIN), key=lambda p: (len(p[0].split()) + bool(p[1]), bool(p[0])))
                         if _does(c, join(c["setup"], y, u, alg))), None)
            if turn is None:
                print("left out, needs the cube upside down:", c["id"], alg)
                continue
            last = next((u for u in SPIN if two.solved(Cube.solved().apply(join(c["setup"], turn, alg, u)))), "")
            algs.append({"alg": alg, "turn": turn, "last": last, "moves": len([m for m in alg.split() if m[0] not in "xyz"]), "shortest": False, "from": "scdb"})
        cases.append({"id": c["id"], "set": "ortega", "group": "The top" if c["kind"] == "top" else "Both layers", "shape": c["id"] if c["kind"] == "top" else "",
                      "kind": c["kind"], "name": c["name"], "clue": c["clue"], "hold": c["hold"], "setup": c["setup"], "net": two.net(c["setup"]), "algs": algs})

    names = {c["id"]: c["name"] for c in two.cases()}
    held = {c["id"]: two._twists(two.net(c["setup"])) for c in two.cases() if c["kind"] == "top"}
    holds = {c["id"]: c["hold"] for c in two.cases()}
    for sid, (name, bottom) in SETS.items():
        found = []
        for c in page(name):
            algs = [a for v in c.algs.values() for a in v]
            start = written(two.net(undo(bare(algs[0]))))
            shape, number = SHAPES[c.subgroup], c.name.split()[-1]
            net = two.net(start)
            for u in SPIN:                                                   # every case of a shape is shown from the same side
                turned = two._faces(two.play(net, u))
                if two._twists(turned) == held[shape]:
                    net, start = turned, written(turned)
                    break
            if two.shape(net) != shape or two.layer(net, 1) != bottom:
                raise ValueError(f"{c.name} is not what its page says")
            key = top_key(net)
            found.append({"id": f"{sid}-{shape}-{number}", "set": sid, "group": names[shape], "shape": shape, "kind": "both", "name": f"{names[shape]} {number}",
                          "setup": start, "net": net, "key": key, "odds": counts[key], "algs": _algs(start, algs)})
        for c in found:
            c["clue"] = clue(c["net"], [n for o in found if o["shape"] == c["shape"] and o is not c for n in _twins(c["net"], o["net"])])
            c["angles"] = angles(c, [o for o in found if o["shape"] == c["shape"] and o is not c])
            c["hold"] = holds[c["shape"]]
            if sid == "eg1":
                c["hold"] += f" {bar_text(c['net'])}"
        cases += found
    for c in cases:
        if "key" in c:
            c["same_top"] = [o["id"] for o in cases if o.get("key") == c["key"] and o is not c]
    for c in cases:
        c.pop("key", None)
    return handcost.reorder({"source": "speedcubedb.com/a/2x2", "cases": cases})


def _does(c: dict, moves: str) -> bool:
    end = two.net(moves)
    return len(set(end["U"])) == len(set(end["D"])) == 1 and (c["kind"] == "top" or {two.layer(end, 0), two.layer(end, 1)} == {"solved"})


@lru_cache(None)
def load() -> dict:
    from .paths import bundle_root
    from .leg1_cases import load as leg1
    from .two_packs import load as packs
    mine = json.loads((bundle_root() / "data" / "two_cases.json").read_text("utf-8"))
    return {**mine, "cases": mine["cases"] + leg1()["cases"] + packs()["cases"]}


@lru_cache(None)
def _fixed() -> dict[str, dict]:
    return {c["id"]: c for c in load()["cases"]}


def by_id() -> dict[str, dict]:
    """Every case of the library, and the ones you made yourself."""
    return own_puzzles.with_own("two", _fixed())


@lru_cache(None)
def _tops() -> dict:
    return {(c["set"], top_key(c["net"])): c["id"] for c in load()["cases"] if c["set"] in SETS}


def which(net: dict) -> str | None:
    """The case on a cube with one finished side, however it is held. "solved" when only turns of a side are left."""
    whole = [f for f in "DUFBRL" if len(set(net[f])) == 1]
    pair = next((a for a, b in ("DU", "FB", "RL") if a in whole and b in whole), None)
    side = pair or next(iter(whole), None)
    if side is None:
        from .two_packs import which as twisted
        return twisted(net)
    n = two._faces(two.play(net, two._OVER[side])) if two._OVER[side] else net
    if pair:
        return two.layers_of(two.layer(n, 0), two.layer(n, 1)) or "solved"
    return _tops()[{"solved": "cll", "bar": "eg1", "none": "eg2"}[two.layer(n, 1)], top_key(n)]


def check(cid: str, alg: str) -> dict | None:
    """The turns an alg of your own needs from the picture, or None when it does not solve the case."""
    c = by_id()[cid]
    if c["set"] == own_puzzles.SET:
        return own_puzzles.check("two", c, alg)
    if c["kind"] == "both":
        got = fits(c["setup"], alg)
    else:
        over = WHOLE if c["kind"] == "top" else WHOLE + ("x2", "x2 y", "x2 y2", "x2 y'")
        turn = next((join(y, u) for y, u in sorted(product(over, SPIN), key=lambda p: (len(p[0].split()) + bool(p[1]), bool(p[0])))
                     if _does(c, join(c["setup"], y, u, alg))), None)
        got = None if turn is None else (turn, "")
    return got and {"turn": got[0], "last": got[1], "moves": len([m for m in alg.split() if m[0] not in "xyz"])}


CORNER = {"URF": "front right", "UFL": "front left", "UBR": "back right", "ULB": "back left"}


def travels(alg: str) -> dict[str, str]:
    """Where each corner of the top layer is after the alg, for the ones that stay on top."""
    before, after, out = two.net(""), two.net(alg), {}
    for c in CORNER:
        piece = {before[f][two._ROWS[f].index(c)] for f in c}
        to = next(x for x in two.CORNERS if {after[f][two._ROWS[f].index(x)] for f in x} == piece)
        if to in CORNER:
            out[c] = to
    return out


def simple(alg: str) -> bool:
    """Only R, U and F: the corner at the bottom back left never moves, so the bottom layer ends where it began."""
    return all(m[0] in "RUF" for m in alg.split())


def last_turn(cid: str, alg: str, rng) -> dict:
    """A CLL case, held so that the alg starts at once, and the turn of the top that is left over at the end."""
    c = by_id()[cid]
    if c["set"] != "cll":
        raise KeyError(cid)
    known = check(cid, alg) if alg and simple(alg) else None
    a = {"alg": alg, **known} if known else next((a for a in c["algs"] if simple(a["alg"]) and a["last"] in SPIN), None)
    if not a:
        raise KeyError(cid)
    setup = join(rng.choice(SPIN), c["setup"], a["turn"])
    last = next(u for u in SPIN if two.solved(Cube.solved().apply(join(setup, a["alg"], u))))
    way = travels(a["alg"])
    start = next(x for x in CORNER if x in way)
    home = travels(last)[way[start]] if last else way[start]
    return {"kind": "turn", "case": cid, "setup": setup, "alg": a["alg"], "last": last, "from": CORNER[start], "to": CORNER[way[start]], "home": CORNER[home]}


def drill(cid: str, rng) -> dict:
    """A scramble that leaves this case, from a solved cube with yellow on top, at any angle and in any colours."""
    c = by_id()[cid]
    if c["set"] == own_puzzles.SET:
        return own_puzzles.drill("two", c, rng)
    if c["kind"] != "both":
        return two.drill(cid, rng)
    # a turn of the whole cube would move the twisted corner of TCLL to where the colours are read from
    # and LEG-1 is for a bar that is already on the left
    spun = ("",) if c["set"].startswith("tcll") or c["set"] == "leg1" else WHOLE
    return {"case": cid, "scramble": two.written(two.net(join(rng.choice(spun), rng.choice(SPIN), c["setup"], rng.choice(SPIN), rng.choice(spun))), rng)}


if __name__ == "__main__":
    if "--clues" in sys.argv:                                                # only the words, from the file as it is
        clue_words.rewrite(OUT, write_clues)
        sys.exit()
    data = build()
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(len(data["cases"]), "cases,", sum(len(c["algs"]) for c in data["cases"]), "algs,", OUT.stat().st_size // 1024, "KB", file=sys.stderr)
