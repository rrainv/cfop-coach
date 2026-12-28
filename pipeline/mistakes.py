"""What a case turns into when its alg goes wrong, so the result can be read backwards.

Three things go wrong with an alg you know: you start it from the wrong side, you take the case for another one, or one
move goes wrong. Each is carried out on the simulator, and the results that look the same are put together. More than one
slip in the same alg is not covered."""
from __future__ import annotations

from .algs import _inv, strip_leading_rotations
from .cube import Cube, parse_moves
from .oll import canonical_mask
from .pll import pll_fingerprint

AWAY = {"U": "U'", "U2": "U2", "U'": "U"}               # the top stood this far ahead: the turn that was missing
SLOTS = [("front right", 1, 1), ("front left", -1, 1), ("back left", -1, -1), ("back right", 1, -1)]
SIDES = [(0, 1), (1, 0), (0, -1), (-1, 0)]
ROTATIONS = ("", "x", "x2", "x'", "z", "z'")


def tokens(alg: str) -> list[str]:
    return parse_moves(strip_leading_rotations(alg)[0])


def setup(moves: list[str]) -> str:
    """The moves from a solved cube to the case an alg solves, held with yellow on top as the alg begins."""
    back = [_inv(t) for t in reversed(moves)]
    for turn in ROTATIONS:                              # an alg may leave the cube tipped over
        if Cube.solved().apply(turn).apply(back)._centre_normal("Y") == (0, 1, 0):
            return " ".join([turn] * bool(turn) + back)
    raise ValueError(f"no way to hold the cube for {moves}")


def start(moves: list[str]) -> Cube:
    return Cube.solved().apply(setup(moves))


def slips(moves: list[str]) -> list[dict]:
    """Every way one move of the alg can go wrong. Turning the whole cube is not counted as a move here."""
    out = []
    for i, t in enumerate(moves):
        base, rest = t[0], t[1:]
        if base in "xyz":
            continue
        ways = [("skip", [])]
        if rest == "2":
            ways += [("half", [base]), ("half", [base + "'"])]
        else:
            ways.append(("way", [_inv(t)]))
            if base == "U":
                ways.append(("twice", ["U2"]))
        if base in "rlfbud":
            ways.append(("narrow", [base.upper() + rest]))
        out += [{"kind": kind, "at": i, "did": did[0] if did else "", "moves": moves[:i] + did + moves[i + 1:]} for kind, did in ways]
    return out


def damage(cube: Cube) -> tuple[list[str], int]:
    """The pairs that are out, and how many cross edges, against the centres as the cube is held."""
    centre = {n: c for p, n, c in cube.stickers if p == n}
    wrong = {p for p, n, c in cube.stickers if p[1] <= 0 and c != centre[n]}
    pairs = [name for name, x, z in SLOTS if {(x, -1, z), (x, 0, z)} & wrong]
    return pairs, sum((x, -1, z) in wrong for x, z in SIDES)


def _agree(a: str, b: str) -> int:
    return sum(x == y for x, y in zip(a, b))


def results(stage: str, case_id: str, alg: str, others: dict[str, str], names: dict[str, str]) -> dict:
    """`others`: the algs of the lookalikes. `names`: pattern (OLL) or fingerprint (PLL) -> case id.
    `whole` leaves the first two layers alone, `broken` does not. Each entry has the ways that lead to it."""
    moves = tokens(alg)
    first = setup(moves)
    begin = Cube.solved().apply(first)
    ways = [({"kind": "angle", "did": AWAY[u]}, u, moves) for u in ("U", "U'", "U2")]
    for other, their in others.items():
        theirs = tokens(their)
        want = start(theirs)
        # taken for the other case, you hold it where the two look most alike
        side = max(("", "U", "U2", "U'"), key=lambda u: _agree(_look(stage, begin.apply(u)), _look(stage, want)))
        ways.append(({"kind": "other", "case": other}, side, theirs))
    ways += [({k: s[k] for k in ("kind", "at", "did")}, "", s["moves"]) for s in slips(moves)]
    whole, broken = {}, {}
    for way, turn, done in ways:
        cube = begin.apply(turn).apply(done).normalised()
        way = {**way, "setup": f"{first} {turn}".strip(), "alg": " ".join(done)}      # to watch it happen
        mask = cube.u_layer_mask()
        if cube.f2l_solved():
            found = name_of(stage, cube, names)
            if found is None:
                continue                                # solved after all, up to a turn of the top
            whole.setdefault(found, {"id": found, "stage": "oll" if stage == "oll" or mask[:9] != "1" * 9 else "pll", "mask": mask, "ways": []})["ways"].append(way)
        else:
            pairs, cross = damage(cube)
            key = (mask, tuple(pairs), cross)
            broken.setdefault(key, {"mask": mask, "pairs": pairs, "cross": cross, "ways": []})["ways"].append(way)
    size = lambda b: (len(b["pairs"]) + b["cross"], min(w.get("at", -1) for w in b["ways"]))
    return {"moves": moves, "line": line(stage, case_id, list(whole.values())), "whole": list(whole.values()),
            "broken": sorted(broken.values(), key=size)}


def line(stage: str, case_id: str, whole: list[dict]) -> str:
    """What starting from the wrong side leaves you with, in one or two sentences."""
    by = {"quarter": [], "half": []}
    for r in whole:
        for w in r["ways"]:
            if w["kind"] == "angle" and r["id"] not in by["half" if w["did"] == "U2" else "quarter"]:
                by["half" if w["did"] == "U2" else "quarter"].append(r["id"])
    name = lambda i: "the same case" if i == case_id else "{{%s:%s}}" % (stage.upper(), i)
    said = {k: " or ".join((name(i) for i in sorted(ids, key=lambda i: (i == case_id, len(i), i)))) for k, ids in by.items() if ids}
    if not said:
        return ""
    if said.get("quarter") == said.get("half"):
        return f"If you end up with {said['quarter']}, you started from the wrong side."
    if "quarter" not in said:
        return f"If you end up with {said['half']}, you started half a turn off."
    return f"If you end up with {said['quarter']}, you started a quarter turn off." + (f" With {said['half']}, half a turn." if "half" in said else "")


def _look(stage: str, cube: Cube) -> str:
    if stage == "oll":
        return cube.u_layer_mask()
    m = {(p, n): c for p, n, c in cube.held().stickers}          # which neighbours on the sides match
    ring = [m[((x, 1, 1), (0, 0, 1))] for x in (-1, 0, 1)] + [m[((1, 1, z), (1, 0, 0))] for z in (1, 0, -1)] \
        + [m[((x, 1, -1), (0, 0, -1))] for x in (1, 0, -1)] + [m[((-1, 1, z), (-1, 0, 0))] for z in (-1, 0, 1)]
    return "".join("1" if ring[i] == ring[j] else "0" for s in range(0, 12, 3) for i, j in ((s, s + 1), (s + 1, s + 2), (s, s + 2)))


def name_of(stage: str, cube: Cube, names: dict[str, str]) -> str | None:
    """The case on top, or None when nothing is left to do in this step."""
    mask = cube.u_layer_mask()
    if stage == "oll" or mask[:9] != "1" * 9:
        return None if mask[:9] == "1" * 9 else names[canonical_mask(mask)]
    if any(cube.apply(u).is_solved() if u else cube.is_solved() for u in ("", "U", "U2", "U'")):
        return None
    return names[pll_fingerprint(cube)]
