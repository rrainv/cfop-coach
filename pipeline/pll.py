"""PLL / F2L verification via the exact simulator."""
from __future__ import annotations

from dataclasses import dataclass
from fractions import Fraction

from .algs import mirror_alg, strip_leading_rotations
from .cube import Cube, parse_moves

AUFS = ["", "U", "U2", "U'"]


def _conj(setup: str, k: int, mirror: bool = False) -> Cube:
    s = mirror_alg(setup) if mirror else setup
    pre = ["", "y", "y2", "y'"][k]
    post = ["", "y'", "y2", "y"][k]
    return Cube.solved().apply(f"{pre} {s} {post}")


@dataclass
class PllResult:
    ok: bool
    alg: str = ""
    angle: int = 0      # y-conjugation of the case view the alg executes from
    pre_auf: str = ""
    post_auf: str = ""
    reason: str = ""


def _tilts(toks: list) -> bool:
    return Cube.solved().apply(toks)._centre_normal("Y") != (0, 1, 0)


def verify_pll_alg(setup: str, alg: str) -> PllResult:
    clean, _ = strip_leading_rotations(alg)
    toks = parse_moves(clean)
    if not toks:
        return PllResult(False, reason="empty algorithm")
    for last in ([""], AUFS[1:]) if _tilts(toks) else (AUFS,):      # an alg that tilts the cube first without a turn after it
        for k in range(4):
            case = _conj(setup, k)
            for pre in AUFS:
                c = (case.apply(pre) if pre else case).apply(toks).held()       # the last turn is one of the yellow side
                for post in last:
                    if (c.apply(post) if post else c).is_solved():
                        return PllResult(True, " ".join(toks), k, pre, post)
    return PllResult(False, reason="does not solve this PLL up to AUF")


def _ring(c: Cube) -> str:
    """12 U-layer side-sticker colours, clockwise from above starting at B-left."""
    s = c.normalised()
    m = {(p, n): col for p, n, col in s.stickers}
    r = []
    r += [m[((x, 1, -1), (0, 0, -1))] for x in (-1, 0, 1)]
    r += [m[((1, 1, z), (1, 0, 0))] for z in (-1, 0, 1)]
    r += [m[((x, 1, 1), (0, 0, 1))] for x in (1, 0, -1)]
    r += [m[((-1, 1, z), (-1, 0, 0))] for z in (1, 0, -1)]
    return "".join(r)


def _relabel(s: str) -> str:
    seen: dict[str, str] = {}
    return "".join(seen.setdefault(ch, "abcdefghij"[len(seen)]) for ch in s)


def pll_fingerprint(case: Cube) -> str:
    ring = _ring(case)
    return min(_relabel(ring[i:] + ring[:i]) for i in (0, 3, 6, 9))


def pll_orbit_weight(setup: str) -> Fraction:
    """Probability: distinct states U^a . case . U^b over the 288 LL permutations."""
    seen = set()
    for a in AUFS:
        for b in AUFS:
            c = Cube.solved().apply(f"{a} {setup} {b}")
            seen.add(tuple(sorted(c.stickers)))
    return Fraction(len(seen), 288)


def verify_f2l_alg(setup: str, alg: str) -> PllResult:
    """Alg must solve some slot-instance (rotation and/or mirror) of the case's setup."""
    toks = parse_moves(alg)
    if not toks:
        return PllResult(False, reason="empty algorithm")
    for mirror in (False, True):
        for k in range(4):
            base = _conj(setup, k, mirror)
            for pre in AUFS:
                if (base.apply(pre) if pre else base).apply(toks).f2l_solved():
                    return PllResult(True, " ".join(toks), k, pre, "M" if mirror else "")
    return PllResult(False, reason="does not solve this F2L case from any slot")
