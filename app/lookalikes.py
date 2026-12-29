"""Lookalike sets and which of them to practise first. Answers here say how well you tell cases apart, not how well
you know an alg, so they never touch the review schedule."""
from __future__ import annotations

from datetime import date, timedelta
from statistics import median

from pipeline.wording import SHAPES

RECENT = 12                                            # one round
RETURNS = (1, 4, 14)                                   # days until a set you once mixed up is offered again, after each clean round
CLEAN = 1                                              # wrong answers a clean round may have: a slip, not a mix-up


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


def in_order(stage: str, ids: list[str]) -> list[str]:
    """The cases of a set in the order the set has them, so that a round is found again however it was started."""
    known = next((s["ids"] for s in SETS if s["stage"] == stage and set(s["ids"]) == set(ids)), None)
    return known or sorted(set(ids), key=lambda i: (len(i), i))


def comes_back(rounds: list[dict]) -> date | None:
    """The day a set is due again, from its finished rounds (oldest first, each with its `day`), or None once it has held.
    Only a clean round on or after that day goes one step on; another one before it changes nothing."""
    step, due = 0, None
    for r in rounds:
        if r["wrong"] > CLEAN:
            step, due = 0, r["day"] + timedelta(days=RETURNS[0])
        elif due is None and step == 0 or due is not None and r["day"] >= due:
            step = step if due is None else step + 1
            due = r["day"] + timedelta(days=RETURNS[step]) if step < len(RETURNS) else None
    return due


def history(done: list[dict], looks: list[dict], confusions: list[dict]) -> list[dict]:
    """The finished rounds of one set with what happened outside them: a round you broke off after mixing the cases up, a
    mix-up in the quiz once the set had held, and, for a set last looked at before rounds were kept, that last look."""
    looks = [r for r in looks if r.get("ts")]
    wrong = lambda after, to: [r for r in looks if r["shown"] != r["said"] and after < r["ts"] <= to]
    if not done:
        return [{"day": looks[-1]["day"], "wrong": 0}] if looks else []
    out, since = [], ""
    for r in done:
        missed = wrong(since, r["ts"])
        if len(missed) - r["wrong"] > CLEAN:                   # more wrong answers than the round itself had
            out.append({"day": missed[0]["day"], "wrong": len(missed) - r["wrong"]})
        out.append(r); since = r["ts"]
    missed = wrong(since, "~")
    if len(missed) > CLEAN:
        out.append({"day": missed[-1]["day"], "wrong": len(missed)})
    late = [c["day"] for c in confusions if (c.get("last_ts") or "") > since]
    if late and comes_back(out) is None:
        out.append({"day": max(late), "wrong": CLEAN + 1})
    return out


def ordered(looks: list[dict], confusions: list[dict], states: dict, rounds: list[dict] = (), today: date | None = None) -> list[dict]:
    """Every set with your recent answers: the ones you mix up first, then those due again, then those with a case you are
    learning. `back` is the day a set you once mixed up comes back."""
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
        done = [r for r in rounds if r["stage"] == s["stage"] and r["ids"] == s["ids"]]
        ever = any(r["wrong"] for r in done) or any(stage == s["stage"] and pair <= ids for stage, pair in pairs)
        seen = [r for r in looks if r["stage"] == s["stage"] and {r["shown"], r["said"]} <= ids]
        back = comes_back(history(done, seen, [c for c in confusions if c["stage"] == s["stage"] and {str(c["a"]), str(c["b"])} <= ids])) if ever else None
        days = [r["day"] for r in (*done, *seen) if r.get("day")]
        learning = any(states.get(f"{s['stage']}:{i}", {}).get("status") in ("learning", "shaky") for i in s["ids"])
        out.append({**s, "tries": len(mine), "wrong": wrong, "ms": median(times) if times else None,
                    "back": back and back.isoformat(), "last_look": max(days).isoformat() if days else None,
                    "why": "back" if back and today and back <= today and wrong < 2 else "mixed" if wrong or noted else "learning" if learning else "rest"})
    return sorted(out, key=lambda r: (["mixed", "back", "learning", "rest"].index(r["why"]), -r["wrong"]))
