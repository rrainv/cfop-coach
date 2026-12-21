"""Machine-discovered practice loops from the verified OLL catalogue.
* inverse pairs: two algs (of different cases) where one is the exact inverse of the other, so doing A then B returns to start;
* fidget loops: an alg whose k-th power is the identity for small k; the states passed through are reported."""
from __future__ import annotations

from .cube import Cube, parse_moves
from .oll import canonical_mask
from .scrambles import dataset, inverse


def _norm(alg: str) -> str:
    return " ".join(parse_moves(alg))


def inverse_pairs() -> list[dict]:
    cases = dataset()["stages"]["oll"]
    by_alg: dict[str, list[tuple]] = {}
    for c in cases:
        for i, a in enumerate(c["algs"]):
            by_alg.setdefault(_norm(a["alg"]), []).append((c["id"], i))
    out, seen = [], set()
    for c in cases:
        for i, a in enumerate(c["algs"]):
            inv = _norm(inverse(a["alg"]))
            for cid, j in by_alg.get(inv, []):
                key = tuple(sorted([(c["id"], i), (cid, j)]))
                if cid != c["id"] and key not in seen:
                    seen.add(key)
                    out.append({"a": c["id"], "a_alg": i, "b": cid, "b_alg": j})
    return out


def fidget_loops(max_order: int = 6) -> list[dict]:
    cases = dataset()["stages"]["oll"]
    ids = {canonical_mask(c["canonical_mask"]): c["id"] for c in cases}
    out = []
    for c in cases:
        for i, a in enumerate(c["algs"]):
            toks = parse_moves(a["alg"])
            if any(t[0] in "xyz" for t in toks):
                continue
            cube, visited = Cube.solved(), []
            for k in range(1, max_order + 1):
                cube = cube.apply(toks)
                if cube.is_solved():
                    if k > 1:
                        out.append({"case": c["id"], "alg": i, "order": k, "visits": visited})
                    break
                visited.append({"f2l_intact": cube.f2l_solved(), "oll": ids.get(canonical_mask(cube.u_layer_mask())) if cube.f2l_solved() else None})
    return out
