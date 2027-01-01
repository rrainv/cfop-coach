"""Left-hand algs for OLL and PLL: the mirror image of an alg solves the mirror image of its case.

Nothing is typed in and nothing is stored: each alg is mirrored from the library and then has to solve its new case on the
simulator, as an alg of your own does."""
from __future__ import annotations

from functools import lru_cache

from .algs import mirror_alg, parse_moves
from .oll import verify_alg
from .pll import verify_pll_alg


def lead(alg: str) -> int:
    """Above zero when the left hand turns more than the right one, below zero when it turns less."""
    return sum((m[0] in "Ll") - (m[0] in "Rr") for m in parse_moves(alg))


def solves(stage: str, case: dict, alg: str) -> str | None:
    r = verify_alg(case["fixed_setup"], alg) if stage == "oll" else verify_pll_alg(case["setup"], alg)
    return r.alg if r.ok else None


def _twin(stage: str, case: dict, cases: list[dict]) -> dict:
    """The case whose algs solve this one when they are mirrored. A case can be its own mirror image."""
    return next(x for x in cases if solves(stage, case, mirror_alg(x["algs"][0]["alg"])))


def build(stage: str, cases: list[dict]) -> dict[str, list[str]]:
    """{case id: its left-hand algs, in the order the library has them}."""
    left, out = list(cases), {}
    for c in cases:
        if str(c["id"]) in out:
            continue
        x = _twin(stage, c, left)
        for a, b in {(str(c["id"]), str(x["id"])): (c, x), (str(x["id"]), str(c["id"])): (x, c)}.values():
            got = [solves(stage, a, mirror_alg(y["alg"])) for y in b["algs"]]
            out[str(a["id"])] = list(dict.fromkeys(g for g in got if g and lead(g) > 0))
        left = [y for y in left if y is not c and y is not x]
    return out


@lru_cache(maxsize=1)
def _kept(key: int) -> dict:
    return {}


def library(stages: dict) -> dict[str, list[str]]:
    """{"oll:27": [...]} for both stages, worked out once while the app runs."""
    kept = _kept(id(stages))
    if not kept:
        kept.update({f"{s}:{i}": algs for s in ("oll", "pll") for i, algs in build(s, stages[s]).items()})
    return kept
