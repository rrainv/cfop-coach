"""OLL verification against the exact simulator."""
from __future__ import annotations

from dataclasses import dataclass
from fractions import Fraction

from .algs import strip_leading_rotations
from .cube import Cube, parse_moves

# New index i reads from old index U_CW_FROM[i] (one clockwise U turn).
U_CW_FROM = [6, 3, 0, 7, 4, 1, 8, 5, 2, 20, 19, 18, 9, 10, 11, 14, 13, 12, 15, 16, 17]


def rotate_mask(mask: str, steps: int) -> str:
    for _ in range(steps % 4):
        mask = "".join(mask[i] for i in U_CW_FROM)
    return mask


def canonical_mask(mask: str) -> str:
    return min(rotate_mask(mask, k) for k in range(4))


@dataclass
class VerifyResult:
    ok: bool
    exec_mask: str = ""
    pre_auf: str = ""
    alg: str = ""
    reason: str = ""


def verify_alg(fixed_setup: str, alg: str) -> VerifyResult:
    """Find the pre-AUF so ``AUF + alg`` solves the case built by ``fixed_setup``."""
    clean, _ = strip_leading_rotations(alg)
    toks = parse_moves(clean)
    if not toks:
        return VerifyResult(False, reason="empty algorithm")
    case = Cube.solved().apply(fixed_setup)
    for auf in ("", "U", "U2", "U'"):
        pre = case.apply(auf) if auf else case
        if pre.apply(toks).u_layer_solved_below():
            return VerifyResult(True, pre.u_layer_mask(), auf, " ".join(toks))
    return VerifyResult(False, reason="does not solve this OLL or breaks F2L")


def case_weight(mask: str) -> Fraction:
    """Probability of an OLL case among 216 orientation states (U-rotation class)."""
    return Fraction(len({rotate_mask(mask, k) for k in range(4)}), 216)
