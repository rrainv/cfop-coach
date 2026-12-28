"""What went wrong in a blindfolded solve, read from the pieces that are wrong at the end.

The memo is replayed with one slip at a time, and the slips that leave exactly those pieces wrong are the answer. Every
algorithm is worked out once as a map from place to place, so a whole solve is a few dozen lookups per sticker."""
from __future__ import annotations

from functools import lru_cache

from .bld import LOCS, _ROT_SEQS
from .bld_moves import _through, invert, plan, tables
from .cube import Cube, parse_moves

ALL = [(p, n) for p, n, _ in Cube.solved().stickers]
SLICES = ("", "M", "M'", "M2", "E", "E'", "E2", "S", "S'", "S2")
# the likeliest first; each is one slip, two at once are not covered
ORDER = ["memo", "parity", "switch", "undo", "skip", "sticker", "order", "undoway"]


@lru_cache(maxsize=4096)
def effect(alg: str) -> dict:
    moves = parse_moves(alg)
    return {loc: _through(loc, moves) for loc in ALL}


TARGET = {(p, n): c for p, n, c in Cube.solved().apply("z2").stickers}              # white on top, green in front
CENTRES = [loc for loc in ALL if loc[0] == loc[1]]


@lru_cache(maxsize=1)
def _views() -> dict:
    """Centres as they are -> the ways to look at such a cube: turned to white top, green front, with a middle layer put
    back or not. For each: the colour every place should show, and whether a middle layer was moved."""
    out: dict = {}
    for s in SLICES:
        for r in _ROT_SEQS:
            seq = r if isinstance(r, str) else " ".join(r)
            e = effect(f"{s} {seq}".strip())
            should = {loc: TARGET[e[loc]] for loc in ALL}
            out.setdefault(tuple(should[c] for c in CENTRES), []).append((should, e, bool(s)))
    return out


def _run(state: dict, algs: list[str]) -> dict:
    for a in algs:
        e = effect(a)
        state = {e[loc]: c for loc, c in state.items()}
    return state


def _wrong(state: dict) -> frozenset:
    """The pieces out of place, held white top and green front. A middle layer that is off is put back first when that
    leaves fewer pieces wrong, as anyone would do."""
    return _both(state)[0]


def _both(state: dict) -> tuple[frozenset, frozenset]:
    """The same, and what is wrong when the middle layer is left as it is."""
    best, key, left = frozenset(), None, frozenset()
    for should, e, sliced in _views()[tuple(state[c] for c in CENTRES)]:
        out = {e[loc][0] for loc, c in state.items() if should[loc] != c}
        if not sliced:
            left = frozenset(out)
        if key is None or (len(out), sliced) < key:
            best, key = frozenset(out), (len(out), sliced)
    return best, left


def _state(cube: Cube) -> dict:
    return {(p, n): c for p, n, c in cube.stickers}


def leftover(cube: Cube, steps: list[dict]) -> frozenset:
    return _wrong(_run(_state(cube), [s["alg"] for s in steps]))


def letter_at(place) -> str:
    kind = "corner" if all(place) else "edge"
    return min(x for x, l in LOCS[kind].items() if l[0] == place)


def slips(cube: Cube, edges: list[str], corners: list[str], method: str, mine: dict | None = None) -> list[dict]:
    """Every single slip with the pieces it leaves wrong. ``at`` counts the letters of its part from 0."""
    steps = plan(edges, corners, method, mine)
    table = {**{(k, x): row for k in ("edge", "corner") for x, row in tables(method)[k].items()}, **(mine or {})}
    algs, states = [s["alg"] for s in steps], [_state(cube)]
    for a in algs:
        states.append(_run(states[-1], [a]))
    out = []

    def add(kind: str, i: int, at: int, instead: list[str], upto: int, did: str = "") -> None:
        best, left = _both(_run(_run(states[i], instead), algs[upto:]))
        s = steps[i] if i < len(steps) else {"kind": "parity", "letter": "", "as": "", "setup": "", "alg": tables(method)["parity"]}
        out.append({"kind": kind, "part": s["kind"], "at": at, "letter": s["letter"], "as": s["as"], "setup": s["setup"], "alg": s["alg"],
                    "did": did, "wrong": best, "left": left})

    count = {"edge": 0, "corner": 0, "parity": 0}
    for i, s in enumerate(steps):
        part, at = s["kind"], count[s["kind"]]
        count[part] += 1
        if part == "parity":
            add("parity", i, 0, [], i + 1, "forgot")
            continue
        add("skip", i, at, [], i + 1)
        here = LOCS[part][s["letter"]]
        for x, loc in LOCS[part].items():
            if loc[0] == here[0] and x != s["letter"]:
                use = {"C": "W", "W": "C", "I": "S", "S": "I"}.get(x, x) if method == "m2" and part == "edge" and at % 2 else x
                add("sticker", i, at, [table[part, use]["alg"]], i + 1, x)
        if s["as"] != s["letter"]:
            add("switch", i, at, [table[part, s["letter"]]["alg"]], i + 1)
        if at % 2 == 0 and i + 1 < len(steps) and steps[i + 1]["kind"] == part:
            pair = [steps[i + 1]["letter"], s["letter"]]
            again = plan(pair, [], method, mine) if part == "edge" else plan([], pair, method, mine)
            add("order", i, at, [a["alg"] for a in again if a["kind"] == part], i + 2, steps[i + 1]["letter"])
        if s["setup"]:
            setup, moves = parse_moves(s["setup"]), parse_moves(s["alg"])
            back = invert(setup)
            assert moves[-len(back):] == back
            add("undo", i, at, [" ".join(moves[:-len(back)])], i + 1, " ".join(back))
            for j, t in enumerate(back):
                if not t.endswith("2"):
                    slip = back[:j] + invert([t]) + back[j + 1:]
                    add("undoway", i, at, [" ".join(moves[:-len(back)] + slip)], i + 1, t)
    if not count["parity"]:                                # an even memo, and the parity alg done all the same
        add("parity", len(edges), 0, [tables(method)["parity"]], len(edges), "extra")
        out[-1].update(part="parity", letter="", setup="", alg=tables(method)["parity"], **{"as": ""})
    return out


def search(cube: Cube, edges: list[str], corners: list[str], method: str, wrong, mine: dict | None = None, limit: int | None = 4) -> dict:
    """The slips that leave exactly these pieces wrong, or the closest ones when none does (a piece tapped by mistake)."""
    clean = {"kind": "memo", "part": "", "at": -1, "letter": "", "as": "", "setup": "", "alg": "", "did": "", "wrong": leftover(cube, plan(edges, corners, method, mine))}
    return match([clean, *slips(cube, edges, corners, method, mine)], wrong, limit)


def match(tried: list[dict], wrong, limit: int | None = 4) -> dict:
    wrong, tried = frozenset(wrong), [w for w in tried if w["wrong"]]
    off = lambda w: min(len(w["wrong"] ^ wrong), len(w.get("left", w["wrong"]) ^ wrong))
    near = min(map(off, tried), default=99)
    if near > 2:
        return {"exact": False, "ways": [], "more": 0}
    found = sorted((w for w in tried if off(w) == near), key=lambda w: (ORDER.index(w["kind"]), w["part"] == "corner", w["at"]))
    return {"exact": near == 0, "ways": found[:limit], "more": max(0, len(found) - limit) if limit else 0}
