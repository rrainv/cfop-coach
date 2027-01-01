"""The extra sets of the 3x3 (COLL, Winter and Summer Variation, CLS, OLLCP, ZBLL, 1LLL, VLS, HLS, ZBLS, ELL, the Roux sets), read from their data files.

Each file that exists is loaded, the others are left out. `check` plays an alg on the simulator from the case and says what
turn it needs, `drill` gives a scramble for a solved cube, and `picture` is the case with the stickers that do not count greyed."""
from __future__ import annotations

import json
from collections import ChainMap
from collections.abc import Mapping
from functools import lru_cache
from pathlib import Path

from . import nxn, own_cases
from .cube import Cube, parse_moves
from .oh_cases import TURNS, _homes, held, pair_done, play, top_done
from .paths import bundle_root

FILES = ("coll_cases.json", "slot_cases.json", "cls_cases.json", "ollcp_cases.json", "zbll_cases.json", "vls_cases.json", "hls_cases.json", "zbls_cases.json", "ell_cases.json",
         "roux_cases.json", "sbls_cases.json", "lll_cases.json")
ORDER = ("coll", "wv", "sv", "cls", "ollcp", "zbll", "1lll", "hls", "vls", "zbls", "ell", "cmll", "eo4a", "sbls")
FOLDER: Path | None = None                       # the tests point this at packs of their own
SLOT_SETS = ("wv", "sv", "cls", "vls", "hls", "zbls", "sbls")          # seen from the front right, the slot in view
BLOCK_SETS = ("cmll", "eo4a", "sbls")              # Roux: the cube is held by its two blocks, not by its centres


def clear() -> None:
    for f in (load, _inferred):
        f.cache_clear()


@lru_cache(None)
def load() -> dict:
    """Every case of every pack there is, by id."""
    folder, out = FOLDER or bundle_root() / "data", {}
    for name in FILES:
        path = folder / name
        if not path.exists():
            continue
        rows = json.loads(path.read_text("utf-8"))["cases"]
        for c in _whole_layer(rows) if name == "lll_cases.json" else rows:
            if c["id"] in out:
                raise ValueError(f"two cases are called {c['id']}")
            out[c["id"]] = c
    return out


# as in pipeline/ollcp_cases.py, which tests/test_lll.py holds this to
SWAP_NAME = {"none": "corners in place", "front": "front corners swapped", "right": "right corners swapped",
             "back": "back corners swapped", "left": "left corners swapped", "diagonal": "diagonal corners swapped"}


def _whole_layer(rows: list):
    """The cases of 1LLL, whose file is kept small: [OLL, corner swap, number, ways, moves of OLL then PLL, algs].
    Their clues are made when a case is shown (`clue`)."""
    # written out here and not with parse_moves: this runs the first time any set is read, and the algs are the builder's own
    for oll, swap, n, ways, _, algs in rows:
        algs = [{"alg": alg, "turn": turn, "last": last, "moves": sum(t[0] not in "xyz" for t in alg.split()),
                 "shortest": False, "from": source} for alg, turn, last, source in algs]
        a = algs[0]
        undone = " ".join(t if t.endswith("2") else t[:-1] if t.endswith("'") else t + "'"
                          for t in reversed(f"{a['turn']} {a['alg']} {a['last']}".split()))
        yield {"id": f"1lll-{oll}-{n}", "set": "1lll", "group": f"OLL {oll}", "name": f"OLL {oll}, {SWAP_NAME[swap]}, {n}",
               "clue": "", "odds": [ways, 62208], "setup": undone, "algs": algs}


def clue(c: dict) -> str:
    """The words to recognise a case by."""
    if c["clue"] or c["set"] == own_cases.PACK:
        return c["clue"]
    from . import lll_cases
    return lll_cases.clue(lll_cases.state_after(c["setup"]))


own = dict                                      # the cases you made yourself, by id; app/own_cases_api.py puts its own function here


def by_id() -> Mapping:
    mine = own()
    return ChainMap(mine, load()) if mine else load()


SHAPES = {"t": "T", "u": "U", "l": "L", "h": "H", "pi": "Pi", "s": "Sune", "as": "Anti-Sune"}


def pack_of(c: dict) -> str:
    """A large set comes as several ("zbll-t", "vls-ub"): they are one pack, and each is a part of it."""
    return c["set"].split("-")[0]


def part_of(c: dict) -> str:
    """The part of a pack a case is in: its own set in a large pack, else its group."""
    pack, _, rest = c["set"].partition("-")
    if not rest:
        return c["group"]
    if pack == "zbll":
        return SHAPES.get(rest, rest.upper())
    return yellow_edges(c["setup"]) if pack in ("vls", "hls") else rest.upper()


def yellow_edges(setup: str) -> str:
    """Which top edges show yellow on top when the case is set up, in words."""
    top = play(setup)[:9]                      # the top side, back row first
    at = [name for name, i in (("front", 7), ("right", 5), ("back", 1), ("left", 3)) if top[i] == "Y"]
    if not at:
        return "No edge yellow on top"
    said = at[0] if len(at) == 1 else f"{', '.join(at[:-1])} and {at[-1]}"
    return f"Yellow on top: {said} {'edge' if len(at) == 1 else 'edges'}"


def packs() -> dict:
    """The cases of each pack, the known packs first and in a fixed order."""
    out: dict = {}
    for c in load().values():
        out.setdefault(pack_of(c), []).append(c)
    known = {k: out[k] for k in sorted(out, key=lambda s: ORDER.index(s) if s in ORDER else len(ORDER))}
    mine = own()
    return {**known, own_cases.PACK: list(mine.values())} if mine else known


# ---------------- what each pack leaves done ----------------
@lru_cache(None)
def _corners() -> tuple:
    return tuple(i for i, (p, _) in enumerate(nxn.places(3)) if p[1] == 1 and all(p))


@lru_cache(None)
def _faces() -> tuple:
    """The top and bottom stickers of the edges and centres that Roux leaves for its last step."""
    return tuple(i for i, (p, n) in enumerate(nxn.places(3)) if n[1] and not all(p) and not (p[0] and p[1] <= 0))


@lru_cache(None)
def _blocks() -> tuple:
    """The two blocks of Roux, with their centres. The middle slice is free."""
    return tuple(i for i, (p, _) in enumerate(nxn.places(3)) if p[0] and p[1] <= 0)


def _home(state: str, at) -> bool:
    home = nxn.solved(3)
    return all(state[i] == home[i] for i in at)


def _hold(kind: str, state: str) -> str | None:
    """The rotation that brings the cube the right way up. The Roux corners go by the two blocks, the others by the centres."""
    if kind not in BLOCK_SETS:
        return _homes()[state[4::9]]
    for r in ("", *nxn.rotations()):
        if _home(play(r, state) if r else state, _blocks()):
            return r
    return None


GOALS = {
    "coll": lambda s: top_done(s) and _home(s, _corners()),
    "cmll": lambda s: _home(s, _blocks()) and _home(s, _corners()),
    "ollcp": lambda s: top_done(s) and _home(s, _corners()),
    "wv": top_done, "sv": top_done, "cls": top_done, "vls": top_done, "hls": top_done,
    "zbll": lambda s: s == nxn.solved(3), "ell": lambda s: s == nxn.solved(3), "1lll": lambda s: s == nxn.solved(3),
    "eo4a": lambda s: _home(s, _blocks()) and _home(s, _corners()) and all(s[i] in "YW" for i in _faces()),
    "zbls": lambda s: pair_done(s) and all(held(s)[i] == "Y" for i in (1, 3, 5, 7)),          # the four top edges
    "sbls": lambda s: _home(s, _blocks()),
}
ALIGNS = ("coll", "ollcp", "cmll", "eo4a", "zbll", "ell", "1lll")   # these may end with a turn of the top; the last slot sets leave that to PLL


@lru_cache(None)
def _inferred(kind: str) -> tuple:
    """For a pack this file does not know: the stickers that the first alg of every case leaves at home."""
    home, at = nxn.solved(3), set(range(54))
    for c in packs()[kind]:
        a = c["algs"][0]
        s = held(play(f"{a.get('turn', '')} {a['alg']} {a.get('last', '')}".strip(), play(c["setup"])))
        at &= {i for i in range(54) if s[i] == home[i]}
    return tuple(sorted(at))


def fits(kind: str, state: str, alg: str) -> tuple[str, str] | None:
    """The turn of the top before this alg and what comes after it, or None when it does not do the case."""
    goal = GOALS.get(kind) or (lambda s: _home(s, _inferred(kind)))
    for before in TURNS:
        s = play(f"{before} {alg}".strip(), state)
        back = _hold(kind, s)
        if back is None:
            continue
        up = play(back, s) if back else s
        for after in TURNS if kind in ALIGNS or kind not in GOALS else ("",):
            if goal(play(after, up) if after else up):
                return before, f"{back} {after}" if after and back and s[4] != "Y" else after
    return None


def check(cid: str, alg: str) -> dict | None:
    """What an alg of your own needs to do this case, or None when it does not do it."""
    c = by_id()[cid]
    if c["set"] == own_cases.PACK:
        return own_cases.check(c, alg)
    moves = parse_moves(alg)
    if not any(m[0] not in "xyz" for m in moves):
        return None
    found = fits(pack_of(c), play(c["setup"]), " ".join(moves))
    return found and {"turn": found[0], "last": found[1], "moves": sum(m[0] not in "xyz" for m in moves)}


def drill(cid: str, rng) -> dict:
    """A scramble for a solved cube, yellow on top and green in front, that brings this case with the top turned any way.

    It is made by undoing one of the algs of the case, so the pieces that do not count lie differently from time to time."""
    c = by_id()[cid]
    if c["set"] == own_cases.PACK:
        return own_cases.drill(c, rng)
    lines = []
    for a in c["algs"]:
        undone = nxn.invert(" ".join(parse_moves(f"{a.get('turn', '')} {a['alg']} {a.get('last', '')}")), 3)
        s = play(undone)
        if _hold(pack_of(c), s) == "" and fits(pack_of(c), s, c["algs"][0]["alg"]):
            lines.append(undone)
    base = rng.choice(lines) if lines else c["setup"]
    moves, quarters = base.split(), TURNS.index(rng.choice(TURNS))
    while moves and moves[-1][0] == "U":                      # one turn of the top at the end, not two in a row
        quarters += TURNS.index(moves.pop())
    return {"scramble": " ".join(moves + [TURNS[quarters % 4]] * bool(quarters % 4))}


# ---------------- the picture ----------------
def _grey(kind: str, cube: Cube) -> Cube:
    """Grey for the stickers that say nothing about the case."""
    if kind not in ("coll", "ollcp", "cmll", "eo4a", *SLOT_SETS):
        return cube
    colours: dict = {}
    for p, _, col in cube.stickers:
        colours.setdefault(p, set()).add(col)

    def says(p, col):
        size = sum(map(abs, p))
        if kind == "cmll":                                    # corners and the two blocks
            return size == 3 or (p[0] != 0 and p[1] <= 0)
        if kind == "eo4a":                                    # of the loose edges only which way up they are
            return size != 2 or (p[0] != 0 and p[1] <= 0) or col in "YW"
        if kind == "sbls":                                    # the two blocks and the pair: red or orange, never yellow
            return bool(colours[p] & {"R", "O"}) and "Y" not in colours[p]
        if kind == "zbls" and size == 3 and "Y" in colours[p]:  # the top corners do not count at all
            return False
        if size < 2 or "Y" not in colours[p] or col == "Y":
            return True
        return kind in ("coll", "ollcp") and size == 3           # of the edges only which way up they are
    return Cube([(p, n, col if says(p, col) else "X") for p, n, col in cube.stickers])


def picture(cid: str) -> dict:
    """U, F and R (`view`), the top layer of the back and left sides (`bl`) and all three layers of them (`full`)."""
    c = by_id()[cid]
    return own_picture(c) if c["set"] == own_cases.PACK else _picture(c)


def own_picture(c: dict) -> dict:
    """The same for a case you made, which need not be stored yet."""
    cube, colours = Cube.solved().apply(c["setup"]), {}
    for p, _, col in cube.stickers:
        colours.setdefault(p, set()).add(col)
    return _views(Cube([(p, n, col if own_cases.says(c, colours[p], col, sum(map(abs, p))) else "X") for p, n, col in cube.stickers]))


def _picture(c: dict) -> dict:
    back = _hold(pack_of(c), play(c["setup"]))
    cube = Cube.solved().apply(c["setup"])
    if back:
        cube = cube.apply(back)
    return _views(_grey(pack_of(c), cube))


def _views(cube: Cube) -> dict:
    m = {(p, n): col for p, n, col in cube.stickers}
    r, down = (-1, 0, 1), (1, 0, -1)
    view = "".join(m[(x, 1, z), (0, 1, 0)] for z in r for x in r)
    view += "".join(m[(x, y, 1), (0, 0, 1)] for y in down for x in r)
    view += "".join(m[(1, y, z), (1, 0, 0)] for y in down for z in down)
    behind = ["".join(m[(x, y, -1), (0, 0, -1)] for x in r) for y in down]
    left = ["".join(m[(-1, y, z), (-1, 0, 0)] for z in r) for y in down]
    return {"view": view, "bl": behind[0] + left[0], "full": "".join(behind + left)}
