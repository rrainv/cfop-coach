"""Lookalike sets and which of them to practise first. Answers here say how well you tell cases apart, not how well
you know an alg, so they never touch the review schedule."""
from __future__ import annotations

from statistics import median

from pipeline.wording import SHAPES

RECENT = 12                                            # one round


def _set(stage: str, name: str, ids: list) -> dict:
    ids = [str(i) for i in ids]
    return {"id": f"{stage}:{'-'.join(ids)}", "stage": stage, "name": name, "ids": ids}


SETS = [_set("oll", s["name"], s["ids"]) for s in SHAPES if len(s["ids"]) > 1] + [_set("oll", "S and Z", [39, 40])] + [
    _set("pll", "G perms", ["Ga", "Gb", "Gc", "Gd"]), _set("pll", "Headlights and a touching block", ["Ra", "Rb", "T"]),
    _set("pll", "A perms", ["Aa", "Ab"]), _set("pll", "A or G, block on the right", ["Aa", "Ga"]), _set("pll", "A or G, block on the left", ["Ab", "Gc"]),
    _set("pll", "Only edges move", ["Ua", "Ub", "H", "Z"]), _set("pll", "J perms", ["Ja", "Jb"]), _set("pll", "N perms", ["Na", "Nb"]),
    _set("pll", "J or N, blocks on the left", ["Ja", "Nb"]), _set("pll", "J or N, blocks on the right", ["Jb", "Na"]),
    _set("pll", "V and Y", ["V", "Y"]), _set("pll", "Little that matches", ["E", "F"]),
]


def ordered(looks: list[dict], confusions: list[dict], states: dict) -> list[dict]:
    """Every set with your recent answers: the ones you mix up first, then those with a case you are learning."""
    pairs = [(r["stage"], {str(r["a"]), str(r["b"])}) for r in confusions if r["stage"] in ("oll", "pll")]
    pairs += [(r["stage"], {r["shown"], r["said"]}) for r in looks if r["shown"] != r["said"]]
    sets = list(SETS)
    for stage, pair in pairs:
        if not any(s["stage"] == stage and pair <= set(s["ids"]) for s in sets):
            ids = sorted(pair, key=lambda i: (len(i), i))
            sets.append(_set(stage, f"{stage.upper()} {ids[0]} and {ids[1]}", ids))
    out = []
    for s in sets:
        ids = set(s["ids"])
        mine = [r for r in looks if r["stage"] == s["stage"] and {r["shown"], r["said"]} <= ids][-RECENT:]
        wrong = sum(r["shown"] != r["said"] for r in mine)
        times = [r["ms"] for r in mine if r["shown"] == r["said"]]
        noted = not mine and any(stage == s["stage"] and pair <= ids for stage, pair in pairs)
        learning = any(states.get(f"{s['stage']}:{i}", {}).get("status") in ("learning", "shaky") for i in s["ids"])
        out.append({**s, "tries": len(mine), "wrong": wrong, "ms": median(times) if times else None,
                    "why": "mixed" if wrong or noted else "learning" if learning else "rest"})
    return sorted(out, key=lambda r: (["mixed", "learning", "rest"].index(r["why"]), -r["wrong"]))
