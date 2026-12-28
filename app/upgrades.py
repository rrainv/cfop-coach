"""F2L beyond intuition: which cases have an alg that beats solving the pair by hand, and what it saves.

The other side of the comparison is worked out, not assumed (pipeline.byhand). It is the best an intuitive solver could
do, so what is claimed here is the least an alg saves. Most of the gain is in not turning the cube, not in fewer moves."""
from __future__ import annotations

from functools import lru_cache

from pipeline import byhand
from pipeline.cube import parse_moves

from .builder import features
from .queue import KNOWN

TURN_COST = 3                       # choosing an alg, a rotation weighs more than its one move: you lose sight of the pieces

GROUPS = [
    ("front", "Insert from the front", "By hand you turn the cube to reach the pair. F' U F does the same insert without turning it."),
    ("sledge", "Sledgehammer and hedge", "R' F R F' and F R' F' R flip the pair into place from the side it is on. Pulling a flipped edge out by hand takes a cube turn."),
    ("wide", "Wide turns", "r reaches the pair from the front and brings the layer along, where R would need the cube turned."),
    ("slices", "Slice moves", "M and S move the edge on its own while the corner waits."),
    ("other", "Longer, but without turning the cube", "One more trigger instead of a rotation. Worth it once your eyes are already on the next pair."),
]


@lru_cache(maxsize=None)
def _hand(setup: str) -> dict:
    return byhand.solve(setup)


def _technique(toks: list[str]) -> str:
    has = lambda text: f" {text} " in f" {' '.join(toks)} "
    if any(t[0] in "MSE" for t in toks):
        return "slices"
    if any(t[0] in "rlfbud" for t in toks):
        return "wide"
    if has("R' F R F'") or has("F R' F' R"):
        return "sledge"
    if any(has(f"F' {u} F") for u in byhand.TOPS):
        return "front"
    return "other"


def _best(case: dict, avoid: set[str]) -> dict | None:
    slot, found = case["slots"]["FR"], []
    for place, i in enumerate(slot["algs"]):
        toks, turn = parse_moves(case["algs"][i]["alg"]), slot["turn"][str(i)]
        if features(case["algs"][i]["alg"]) & avoid:
            continue
        turns = sum(t[0] in "xyz" for t in toks)
        moves = len(toks) - turns + bool(turn)
        # without a rotation first; then the source's ranking counts, so an odd alg has to be clearly shorter
        found.append((turns > 0, moves + TURN_COST * turns + 4 * min(place, 2), place,
                      {"alg": case["algs"][i]["alg"], "turn": turn, "moves": moves, "turns": turns, "technique": _technique(toks)}))
    return min(found, key=lambda f: f[:3])[3] if found else None


def overview(cases: dict[str, dict], states: dict[str, dict], seconds: dict[str, float], avoid: set[str]) -> dict:
    """``seconds`` is your latest time per F2L case, where there is one."""
    rows, by_hand = {}, []
    for key, case in cases.items():
        if not key.startswith("f2l:"):
            continue
        cid, hand, alg = key[4:], _hand(case["slots"]["FR"]["setup"]), _best(case, avoid)
        saved = alg and hand["moves"] + TURN_COST * hand["rotations"] - alg["moves"] - TURN_COST * alg["turns"]
        base = {"case_id": cid, "hand": hand, "status": states[key]["status"], "seconds": seconds.get(cid)}
        if not saved or saved < 1:
            by_hand.append(base)
            continue
        saves = {"turns": hand["rotations"] - alg["turns"], "moves": hand["moves"] - alg["moves"]}
        rows.setdefault(alg.pop("technique"), []).append({**base, **alg, "saves": saves, "saved": saved})
    groups = []
    for gid, title, idea in GROUPS:
        if gid in rows:
            order = sorted(rows[gid], key=lambda r: (r["status"] in KNOWN, -(r["seconds"] or 0), -r["saved"], int(r["case_id"])))
            groups.append({"id": gid, "title": title, "idea": idea, "cases": order, "known": sum(r["status"] in KNOWN for r in order)})
    return {"groups": groups, "by_hand": by_hand}
