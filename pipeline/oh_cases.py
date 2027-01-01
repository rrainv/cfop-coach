"""One-handed solving: the last pair, OLL and PLL of the 3x3 with the algs that suit one hand, for either hand.

The cases, their names, clues and pictures are those of the 3x3 (data/cfop_dataset.json). Only the algs are chosen anew: every alg
of the 3x3 data and its mirror image, plus what a search with only R and U finds. Each one is checked on the simulator, and the
order is ours: a turn costs what `COST` says, for a cube held in the left hand. For the right hand everything is mirrored.
Run `python -m pipeline.oh_cases` to rebuild data/oh_cases.json."""
from __future__ import annotations

import json
import re
import sys
from functools import lru_cache
from pathlib import Path

from . import normal, nxn
from .algs import mirror_alg
from .cube import Cube, parse_moves
from .nxn import SIDES

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "oh_cases.json"
HANDS = ("left", "right")
SETS = ("f2l", "oll", "pll")
TURNS = ("", "U", "U2", "U'")
KEEP = 5
# What a turn costs with the cube in the left hand: a quarter turn, a half turn. R and U are free for the fingers, L and the
# turns of the front, back and middle need another grip or the table. This is a judgement, not a measurement.
COST = {"R": (1, 1.5), "U": (1, 1.4), "r": (1.5, 2.1), "D": (1.5, 2.1), "F": (1.6, 2.4), "L": (1.8, 2.5), "u": (2, 2.8), "d": (2.2, 3), "l": (2.2, 3), "f": (2.4, 3.4),
        "M": (2.6, 3.2), "B": (3, 4), "b": (3.4, 4.5), "E": (4, 5), "S": (4, 5), "x": (1.2, 1.6), "y": (1.4, 2), "z": (1.2, 1.6)}


def cost(alg: str, hand: str = "left") -> float:
    return round(sum(COST[t[0]][t[1:2] == "2"] for t in parse_moves(alg if hand == "left" else mirror_alg(alg))), 1)


# ---- states: 54 letters, side by side as in nxn
@lru_cache(None)
def _homes() -> dict:
    """For every way to hold a cube: the rotation that puts yellow on top and green in front."""
    return {nxn.play(r, 3)[4::9]: nxn.invert(r, 3) if r else "" for r in nxn.rotations()}


def play(alg: str, state: str | None = None) -> str:
    return nxn.play(alg, 3, state)


def held(state: str) -> str:
    back = _homes()[state[4::9]]
    return play(back, state) if back else state


@lru_cache(None)
def _low() -> tuple:
    """The places of the first two layers."""
    return tuple(i for i, (p, _) in enumerate(nxn.places(3)) if p[1] <= 0)


def pair_done(state: str) -> bool:
    s, home = held(state), nxn.solved(3)
    return all(s[i] == home[i] for i in _low())


def top_done(state: str) -> bool:
    return pair_done(state) and held(state)[:9] == "Y" * 9


def cube_done(state: str) -> bool:
    return held(state) == nxn.solved(3)


DONE = {"f2l": pair_done, "oll": top_done, "pll": cube_done}


def grey(state: str) -> str:
    """The same cube with every piece of the last layer blank."""
    at: dict = {}
    for i, (p, _) in enumerate(nxn.places(3)):
        at.setdefault(p, []).append(i)
    out = list(state)
    for g in at.values():
        if any(state[i] == "Y" for i in g):
            for i in g:
                out[i] = "X"
    return "".join(out)


def _join_top(turn: str, alg: str) -> str:
    """The turn in front of an alg, as one turn with what the alg starts with."""
    moves, n = parse_moves(alg), TURNS.index(turn)
    while moves and moves[0][0] == "U":
        n += TURNS.index(moves.pop(0))
    return " ".join([TURNS[n % 4]] * bool(n % 4) + moves)


def fits(state: str, alg: str, kind: str) -> tuple[str, str] | None:
    """The turn of the top before this alg and what comes after it, or None when it does not do the case. Some algs leave the cube
    tilted. Then the last turn of the top needs the cube upright first, and both are said."""
    for before in TURNS:
        s = play(f"{before} {alg}".strip(), state)
        if not pair_done(s):
            continue
        for after in TURNS if kind == "pll" else ("",):
            if DONE[kind](play(after, held(s)) if after else s):
                return before, f"{_homes()[s[4::9]]} {after}" if after and s[4] != "Y" else after
    return None


# ---- the search with two sides
def _two_sides(goal: str, depth: int) -> dict:
    """Every state that R and U reach from here, with the shortest way back."""
    seen, now = {goal: ()}, [goal]
    for _ in range(depth):
        new = []
        for s in now:
            way = seen[s]
            for side in "RU":
                if way and way[0][0] == side:
                    continue
                for k, back in (("", "'"), ("2", "2"), ("'", "")):
                    v = play([side + k], s)
                    if v not in seen:
                        seen[v] = (side + back, *way)
                        new.append(v)
        now = new
    return seen


def _yellow(state: str) -> str:
    """Only what an OLL looks at: the first two layers and where yellow is."""
    low = set(_low())
    return "".join(c if i in low or c == "Y" else "X" for i, c in enumerate(state))


def _found(kind: str, states: list[str]) -> list[str | None]:
    """The shortest alg of R and U for each of these cases, or None."""
    look = {"f2l": grey, "oll": _yellow, "pll": lambda s: s}[kind]
    back = _two_sides(look(nxn.solved(3)), 9 if kind != "pll" else 8)
    out = []
    for s in states:
        best = None
        for before in TURNS:
            there = _two_sides(look(play(before, s) if before else s), 1 if kind == "f2l" else 6 if kind == "oll" else 8)
            for v, way in there.items():
                if v in back:
                    alg = [*(t for t in nxn.invert(" ".join(way), 3).split()), *back[v]]
                    if best is None or len(alg) < len(best):
                        best = alg
        out.append(None if best is None else " ".join(nxn.parse(" ".join(best), 3)))
    return out


# ---- everything together
def _tidy(alg: str) -> str:
    """Two turns of the same side in a row are one."""
    out: list[str] = []
    for t in parse_moves(alg):
        if out and out[-1][0] == t[0]:
            n = sum({"": 1, "2": 2, "'": 3}[x[1:]] for x in (out.pop(), t)) % 4
            if n:
                out.append(t[0] + ("", "", "2", "'")[n])
        else:
            out.append(t)
    return " ".join(out)


def _trim(alg: str) -> str:
    """Without a turn of the top at either end: the app says those on their own."""
    moves = parse_moves(_tidy(alg))
    while moves and moves[0][0] == "U":
        moves.pop(0)
    while moves and moves[-1][0] == "U":
        moves.pop()
    while moves and moves[-1][0] in "xyz":                                 # how you hold it at the end is up to you
        moves.pop()
    return " ".join(moves)


def _turned_copies(alg: str) -> list[str]:
    """The same alg for a pair in each of the four slots, written without turning the cube."""
    out = [alg]
    for around in ({"R": "F", "F": "L", "L": "B", "B": "R"}, {"R": "L", "L": "R", "F": "B", "B": "F"}, {"R": "B", "B": "L", "L": "F", "F": "R"}):
        around = {**around, **{a.lower(): b.lower() for a, b in around.items()}}
        if not re.search("[MSxz]", alg):
            out.append(" ".join(around.get(t[0], t[0]) + t[1:] for t in parse_moves(alg)))
    return out


def _setups() -> dict:
    """{(set, hand): {id: setup}} as the 3x3 shows them. With the right hand, the pair goes in at the front left."""
    data = json.loads((ROOT / "data" / "cfop_dataset.json").read_text("utf-8"))["stages"]
    text = lambda s: " ".join(parse_moves(s))
    out = {(k, h): {str(c["id"]): text(c["fixed_setup"]) for c in data[k]} for k in ("oll", "pll") for h in HANDS}
    for hand, slot in (("left", "FR"), ("right", "FL")):
        out["f2l", hand] = {str(c["id"]): text(c["slots"][slot]["setup"]) for c in data["f2l"]}
    return out


def _pool(kind: str) -> dict:
    """Every alg we have for this step: {alg: where it is from}."""
    data = json.loads((ROOT / "data" / "cfop_dataset.json").read_text("utf-8"))["stages"][kind]
    out = {}
    if kind == "oll":                  # the 3x3 lists one spelling of an alg; with one hand another can be the easier one
        seed = json.loads((ROOT / "data" / "seed" / "oll_dataset_57_v4.json").read_text("utf-8"))["cases"]
        data = data + [{"algs": c["algs"]} for c in seed]
    for c in data:
        for a in c["algs"]:
            for x in _turned_copies(a["alg"]) if kind == "f2l" else [a["alg"]]:
                for y in (x, mirror_alg(x)):
                    y = _tidy(normal.clean(y)) if kind == "f2l" else _trim(normal.clean(y))
                    out.setdefault(y, "scdb")
    setups = _setups()
    for alg in _found(kind, [play(s) for s in setups[kind, "left"].values()]):
        if alg:
            for y in (alg, mirror_alg(alg)):
                y = normal.clean(y)
                out.setdefault(y if kind == "f2l" else _trim(y), "solver")
    if kind == "f2l":                                                          # for the right hand: the mirror image of what the search finds
        states = [play(mirror_alg(s)) for s in setups[kind, "right"].values()]
        for alg in _found(kind, states):
            if alg:
                out.setdefault(normal.clean(mirror_alg(alg)), "solver")
    return out


def build() -> dict:
    setups, out = _setups(), {}
    for kind in SETS:
        pool = _pool(kind)
        for hand in HANDS:
            order = sorted(pool, key=lambda a: (cost(a, hand), pool[a] == "solver", len(a)))
            look = {}
            for cid, setup in setups[kind, hand].items():
                look[cid] = (setup, play(setup), [])
            for alg in order:
                for cid, (setup, state, algs) in look.items():
                    if len(algs) >= KEEP:
                        continue
                    t = fits(state, alg, kind)
                    if t is None:
                        continue
                    text = _join_top(t[0], alg) if kind == "f2l" else alg
                    if all(normal.key(x["alg"]) != normal.key(text) for x in algs):
                        algs.append({"alg": text, "turn": "" if kind == "f2l" else t[0], "last": t[1], "from": pool[alg]})
            for cid, (setup, state, algs) in look.items():
                if not algs:
                    raise ValueError(f"{kind} {cid}: no alg for the {hand} hand")
                algs.sort(key=lambda a: cost(a["alg"], hand))
                first, by = algs[0]["turn"], 0
                if first:                                                      # hold it so that the first alg starts right away
                    setup, state, by = _end(setup, first), play(first, state), TURNS.index(first)
                    for a in algs:
                        a["turn"], a["last"] = fits(state, a["alg"], kind)
                for a in algs:
                    a["moves"], a["cost"] = sum(t[0] not in "xyz" for t in a["alg"].split()), cost(a["alg"], hand)
                out.setdefault(f"{kind}-{cid.lower()}", {"set": kind, "ref": cid})[hand] = {"setup": setup, "by": by, "pic": picture(kind, setup, hand), "algs": algs}
    return out


def _end(setup: str, turn: str) -> str:
    moves, n = parse_moves(setup), TURNS.index(turn)
    while moves and moves[-1][0] == "U":
        n += TURNS.index(moves.pop())
    return " ".join(moves + [TURNS[n % 4]] * bool(n % 4))


def picture(kind: str, setup: str, hand: str) -> dict:
    """What the drawings of the 3x3 need. A pair for the right hand is drawn as the mirror image of one for the left."""
    from .slots import pair_corner
    c = Cube.solved().apply(setup if kind != "f2l" or hand == "left" else mirror_alg(setup)).held()
    if kind == "oll":
        return {"mask": c.u_layer_mask()}
    if kind == "pll":
        return {"view": c.view27(), "bl": c.back_left()}
    c = c.without_last_layer()
    return {"view": c.view27(), "bl": c.back_left(), "sides": c.back_left_full(), "best": pair_corner(c)}


@lru_cache(None)
def load() -> dict:
    from .paths import bundle_root
    return json.loads((bundle_root() / "data" / "oh_cases.json").read_text("utf-8"))


@lru_cache(None)
def library() -> tuple:
    """Every case with its name, clue and frequency from the 3x3, and its algs for both hands in one list."""
    from .recognition import oll_text
    from .scrambles import dataset
    three = dataset()["stages"]
    masks = {c["id"]: c["algs"][0]["exec_mask"] for c in three["oll"]}
    cap, out = lambda s: s[:1].upper() + s[1:], []
    for cid, c in load().items():
        kind, ref = c["set"], c["ref"]
        old = next(x for x in three[kind] if str(x["id"]) == ref)
        case = {"id": cid, "set": kind, "ref": ref, "group": old["group"], "prob": old.get("prob", ""),
                "name": {"f2l": f"F2L {ref}", "oll": f"OLL {ref}", "pll": f"{ref} perm"}[kind], "also": [old["name"]] if kind == "oll" else [],
                "algs": [{**a, "hand": hand} for hand in HANDS for a in c[hand]["algs"]]}
        for hand in HANDS:
            here = {k: c[hand][k] for k in ("setup", "pic")}
            if kind == "f2l":
                r = old["slots"]["FR" if hand == "left" else "FL"]["recog"]
                here |= {"clue": r["spot"], "check": r["apart"], "hold": f"The empty slot is at the front {'right' if hand == 'left' else 'left'}."}
            elif kind == "oll":
                r = oll_text(old["id"], c[hand]["pic"]["mask"], masks)
                here |= {"clue": f"{r['shape']}. {r['spot']}", "check": r["rule"], "hold": r["hold"]}
            else:
                r = old["recog"]
                at = next(p for p in r["land"] if c[hand]["by"] in p["r"])
                here |= {"clue": r["spot"], "check": " ".join(x for x in (r["rule"], r["apart"]) if x),
                         "hold": "It looks the same from every side." if len(r["land"]) == 1 else f"Start with {at['front']} in front and {at['right']} on the right."}
            case[hand] = {k: cap(v) if isinstance(v, str) and k != "setup" else v for k, v in here.items()}
        out.append(case)
    return tuple(out)


@lru_cache(None)
def by_id() -> dict:
    return {c["id"]: c for c in library()}


def slot(hand: str) -> str:
    return "FR" if hand == "left" else "FL"


def drill(cid: str, hand: str, rng) -> dict:
    """A scramble for a solved cube, yellow on top and green in front, that brings this case."""
    from . import scrambles as sc
    c = load()[cid]
    if c["set"] == "f2l":
        turn = sc.case_of("f2l", c["ref"])["slots"][slot(hand)]["k"]
        r = sc.f2l_scramble(c["ref"], rng, turn)
        return {"scramble": r["scramble"], "first": r["first"]}
    return {"scramble": (sc.oll_scramble if c["set"] == "oll" else sc.pll_scramble)(c["ref"], rng)["scramble"]}


# ---- the exercises: put the pair in, with any moves or with two sides only
KINDS = ("pair", "two")
TWO = {"left": set("RU"), "right": set("LU")}


def _only_two(alg: str, hand: str) -> bool:
    return {t[0] for t in parse_moves(alg)} <= TWO[hand]


def make(kind: str, hand: str, rng) -> dict:
    ids = [k for k, c in load().items() if c["set"] == "f2l" and (kind == "pair" or any(_only_two(a["alg"], hand) for a in c[hand]["algs"]))]
    cid = rng.choice(ids)
    return {"kind": kind, "hand": hand, "case": cid, "setup": load()[cid][hand]["setup"]}


def judge(kind: str, hand: str, cid: str, text: str) -> dict:
    """Whether these moves put the pair in, and the ways that suit one hand."""
    c = load()[cid]
    best = [{k: a[k] for k in ("alg", "moves", "cost")} for a in c[hand]["algs"] if kind == "pair" or _only_two(a["alg"], hand)]
    moves = parse_moves(text)
    out = {"moves": sum(t[0] not in "xyz" for t in moves), "cost": cost(text, hand) if moves else 0, "best": best, "ok": False}
    if kind == "two" and not _only_two(text, hand):
        out["why"] = f"Use only {' and '.join(sorted(TWO[hand]))} here."
    elif not pair_done(play(" ".join(moves), play(c[hand]["setup"]))):
        out["why"] = "The first two layers are not finished after that."
    else:
        out["ok"] = True
    return out


def check(cid: str, alg: str) -> dict | None:
    """What an alg of your own needs, for each hand it does the case with. None when it does it with neither."""
    c, out = load()[cid], {}
    text = " ".join(parse_moves(alg))
    for hand in HANDS:
        t = fits(play(c[hand]["setup"]), text, c["set"])
        if t:
            out[hand] = {"turn": t[0], "last": t[1], "moves": sum(x[0] not in "xyz" for x in text.split()), "cost": cost(text, hand)}
    return out or None


if __name__ == "__main__":
    data = build()
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    for k in SETS:
        mine = [c for c in data.values() if c["set"] == k]
        print(k, len(mine), "cases,", sum(len(c[h]["algs"]) for c in mine for h in HANDS), "algs", file=sys.stderr)
