"""Old Pochmann and M2 execution tables, found by search on the simulator (nothing about setups is typed in).

Each letter's algorithm is: setup, swap, undo setup. A setup is only accepted if it leaves alone the buffer and every piece the
swap disturbs as a side effect, so those side effects are identical for every letter and cancel in pairs. An odd count is
repaired by one parity algorithm. ``solve`` replays a whole memo so the tests can check the cube really ends solved."""
from __future__ import annotations

import json
from collections import deque
from functools import lru_cache

from .bld import CORNER_LOC, EDGE_LOC, Memo, bld_cube, memo_for
from .cross import _move_loc
from .cube import Cube, parse_moves
from .paths import bundle_root

# swap algorithms (the verified T and Y permutations) and the M2 parity algorithm (checked by solve())
T_PERM = "R U R' U' R' F R2 U' R' U' R U R' F'"
Y_PERM = "R U' R' U' R U R' F' R U R' U' R' F R"          # the Y perm without its opening F and closing F'
M2_PARITY = "D' L2 D M2 D' L2 D"
BUFFERS = {"op": {"corner": "E", "edge": "B"}, "m2": {"corner": "E", "edge": "U"}}


def invert(moves: list[str]) -> list[str]:
    return [t if t.endswith("2") else t[:-1] if t.endswith("'") else t + "'" for t in reversed(moves)]


def _turns(faces: str) -> list[str]:
    return [f + m for f in faces for m in ("", "'", "2")]


def _moved(alg: str) -> dict:
    """{location: where the sticker at that location goes} for every edge and corner location the alg disturbs."""
    toks = parse_moves(alg)
    out = {}
    for loc in [*CORNER_LOC.values(), *EDGE_LOC.values()]:
        cur = loc
        for t in toks:
            cur = _move_loc(cur, t)
        if cur != loc:
            out[loc] = cur
    return out


def _cubie(loc, table) -> list:
    return [other for other in table.values() if other[0] == loc[0]]


def _search(target, goal, fixed: list, moves: list[str], max_len: int = 6) -> list[str] | None:
    """Shortest move sequence that carries ``target`` to ``goal`` and finishes with every ``fixed`` sticker back home."""
    start = (target, *fixed)
    seen, queue = {start}, deque([(start, [])])
    while queue:
        state, path = queue.popleft()
        if state[0] == goal and list(state[1:]) == fixed:
            return path
        if len(path) == max_len:
            continue
        for m in moves:
            nxt = tuple(_move_loc(s, m) for s in state)
            if nxt not in seen:
                seen.add(nxt)
                queue.append((nxt, path + [m]))
    return None


def _swap_table(kind: str, buffer_letter: str, swap: str) -> dict:
    """Setups for a swap algorithm that exchanges the buffer with one other piece of the same kind (Old Pochmann)."""
    table = CORNER_LOC if kind == "corner" else EDGE_LOC
    moved = _moved(swap)
    buffer = table[buffer_letter]
    partner = moved[buffer]
    own = [*_cubie(buffer, table)]
    side_effects = [loc for loc in moved if loc[0] not in (buffer[0], partner[0])]
    keep = own + side_effects
    usable = lambda faces: [m for m in _turns(faces) if all(_move_loc(s, m) == s for s in keep)]
    plain, wide = usable("RULDFBMES"), usable("RULDFBMESrludfb")
    out = {}
    for letter, loc in table.items():
        if loc[0] == buffer[0]:
            continue
        setup = _search(loc, partner, [buffer], plain)           # wide turns only if nothing else reaches it
        if setup is None:
            setup = _search(loc, partner, [buffer], wide)
        if setup is not None:
            out[letter] = {"setup": " ".join(setup), "alg": " ".join([*setup, *parse_moves(swap), *invert(setup)])}
    return out


def check_setup(kind: str, letter: str, setup: str) -> str:
    """Whether your own setup works with the swap algorithm for this target (Speffz letter). Returns the whole sequence,
    or says what goes wrong."""
    table, swap = (CORNER_LOC, Y_PERM) if kind == "corner" else (EDGE_LOC, T_PERM)
    name = "Y perm" if kind == "corner" else "T perm"
    moved, buffer = _moved(swap), table[BUFFERS["op"][kind]]
    partner, target, toks = moved[buffer], table[letter], parse_moves(setup)
    if target[0] == buffer[0]:
        raise ValueError("That letter is on your buffer piece, which is never a target.")
    if any(_through(s, toks) != s for s in _cubie(buffer, table)):
        raise ValueError("This setup moves your buffer piece.")
    if _through(target, toks) != partner:
        raise ValueError(f"This setup does not bring the target to the swap spot of the {name}, the right way round.")
    if any(_through(s, toks) != s for s in moved if s[0] not in (buffer[0], partner[0])):
        raise ValueError(f"This setup disturbs pieces that the {name} needs left where they are.")
    return " ".join([*toks, *parse_moves(swap), *invert(toks)])


def _m2_table() -> dict:
    """M2: buffer DF. Targets outside the middle slice are set up to UB, then M2. The four slice pieces need their own short
    sequences (found over M and U turns) that have the same side effect as a single M2."""
    buffer = EDGE_LOC["U"]
    partner = _moved("M2")[buffer]                                  # UB
    slice_cubies = {EDGE_LOC[x][0] for x in ("U", "C", "A", "W")}  # DF, UF, UB, DB
    keep = [EDGE_LOC["U"], EDGE_LOC["C"], EDGE_LOC["W"]]           # buffer, UF, DB
    out = {}
    for letter, loc in EDGE_LOC.items():
        if loc[0] in slice_cubies:
            continue
        setup = _search(loc, partner, keep, _turns("RULDFBM"), max_len=5)
        if setup is not None:
            out[letter] = {"setup": " ".join(setup), "alg": " ".join([*setup, "M2", *invert(setup)])}
    out.update(_slice_algs(slice_cubies, buffer))
    return out


def _slice_algs(slice_cubies: set, buffer) -> dict:
    edges = list(EDGE_LOC.values())
    centres = [((0, 1, 0), (0, 1, 0)), ((0, 0, 1), (0, 0, 1))]
    after_m2 = {loc: _through(loc, ["M2"]) for loc in [*edges, *centres]}
    uf_side = {l for l in edges if l[0] == EDGE_LOC["C"][0]}
    db_side = {l for l in edges if l[0] == EDGE_LOC["W"][0]}
    other = {**{l: after_m2[l] for l in uf_side}, **{l: after_m2[l] for l in db_side}}     # the UF <-> DB side effect

    def wanted(target_letter: str) -> tuple:
        swap = _pair_swap(buffer, EDGE_LOC[target_letter])
        return tuple(other.get(swap.get(l, l), swap.get(l, l)) for l in edges) + tuple(after_m2[c] for c in centres)

    targets = {wanted(x): x for x, loc in EDGE_LOC.items() if loc[0] in slice_cubies and loc[0] != buffer[0]}
    moves = ["M", "M'", "M2", "U", "U'", "U2"]
    every_centre = [(n, n) for n in ((1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1))]
    step = {m: {l: _move_loc(l, m) for l in [*edges, *every_centre]} for m in moves}
    start = (*edges, *centres, 0)
    seen, queue, out = {start}, deque([(start, [])]), {}
    while queue and len(out) < len(targets):
        state, path = queue.popleft()
        if state[-1] == 0:                                          # corners are back once the U turns cancel
            letter = targets.get(state[:-1])
            if letter and letter not in out:
                out[letter] = {"setup": "", "alg": " ".join(path)}
        if len(path) == 13:
            continue
        for m in moves:
            if path and path[-1][0] == m[0]:
                continue
            turn = {"U": 1, "U'": 3, "U2": 2}.get(m, 0)
            nxt = (*(step[m][l] for l in state[:-1]), (state[-1] + turn) % 4)
            if nxt not in seen:
                seen.add(nxt)
                queue.append((nxt, path + [m]))
    return out


def _through(loc, moves):
    for m in moves:
        loc = _move_loc(loc, m)
    return loc


def _pair_swap(a, b) -> dict:
    """Location mapping for swapping the two edge cubies so that sticker a lands on b."""
    other = lambda loc: next(l for l in EDGE_LOC.values() if l[0] == loc[0] and l != loc)
    return {a: b, b: a, other(a): other(b), other(b): other(a)}


TABLES_FILE = bundle_root() / "data" / "bld_moves.json"


@lru_cache(maxsize=2)
def tables(method: str) -> dict:
    """The generated tables (``python -m pipeline.bld_moves`` writes them; searching takes about half a minute)."""
    if TABLES_FILE.exists():
        return json.loads(TABLES_FILE.read_text("utf-8"))[method]
    return generate(method)


def generate(method: str) -> dict:
    buf = BUFFERS[method]
    corners = _swap_table("corner", buf["corner"], Y_PERM)
    edges = _m2_table() if method == "m2" else _swap_table("edge", buf["edge"], T_PERM)
    return {"corner": corners, "edge": edges, "parity": M2_PARITY if method == "m2" else _op_parity(), "buffers": buf}


def _op_parity() -> str:
    """Undo one leftover T-perm corner swap and one leftover Y-perm edge swap: search the verified PLL algs for that effect."""
    from .scrambles import dataset

    def side(swap, kind, buffer_letter):
        table = CORNER_LOC if kind == "corner" else EDGE_LOC
        moved = _moved(swap)
        buffer = table[buffer_letter]
        keep = {buffer[0], moved[buffer][0]}
        return {l: d for l, d in moved.items() if l[0] not in keep}

    want = {**side(T_PERM, "edge", "B"), **side(Y_PERM, "corner", "E")}
    for case in dataset()["stages"]["pll"]:
        for a in case["algs"]:
            # a catalogue alg solves its case up to a final U turn, and may need the case turned (y) first
            for y, back in (("", ""), ("y", "y'"), ("y2", "y2"), ("y'", "y")):
                for pre in ("", "U", "U2", "U'"):
                    for post in ("", "U", "U2", "U'"):
                        alg = " ".join(x for x in (y, pre, a["alg"], post, back) if x)
                        if _moved(alg) == want:
                            return alg
    raise RuntimeError("no verified PLL algorithm repairs Old Pochmann parity")


SWITCH = {"C": "W", "W": "C", "I": "S", "S": "I"}               # M2: UF and DB trade places on every second letter


def plan(edges: list[str], corners: list[str], method: str, mine: dict | None = None) -> list[dict]:
    """The moves for these letters, in order: edges, parity if their number is odd, corners. ``mine``: your own setups,
    {(kind, letter): {setup, alg}}."""
    t, mine, out = tables(method), mine or {}, []
    for i, letter in enumerate(edges):
        use = SWITCH.get(letter, letter) if method == "m2" and i % 2 else letter
        out.append({"kind": "edge", "letter": letter, "as": use, **t["edge"][use], **mine.get(("edge", use), {})})
    if len(edges) % 2:
        out.append({"kind": "parity", "letter": "", "as": "", "setup": "", "alg": t["parity"]})
    return out + [{"kind": "corner", "letter": x, "as": x, **t["corner"][x], **mine.get(("corner", x), {})} for x in corners]


def steps(m: Memo, method: str) -> list[dict]:
    """The moves to execute a memo. ``fix``: a letter that flips or twists a piece in its own place."""
    flat = lambda fixes: [x for f in fixes for x in f]
    out = plan(m.edges + flat(m.edge_fixes), m.corners + flat(m.corner_fixes), method)
    seen = {"edge": 0, "corner": 0, "parity": 0}
    for s in out:
        s["fix"] = s["kind"] != "parity" and seen[s["kind"]] >= len(m.edges if s["kind"] == "edge" else m.corners)
        seen[s["kind"]] += 1
    return out


def solve(scramble: str, method: str) -> Cube:
    cube = bld_cube(scramble)
    for s in steps(memo_for(cube, buffers=BUFFERS[method]), method):
        cube = cube.apply(s["alg"])
    return cube


if __name__ == "__main__":
    TABLES_FILE.write_text(json.dumps({m: generate(m) for m in BUFFERS}, indent=1), "utf-8")
    print("wrote", TABLES_FILE)
