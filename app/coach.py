"""The coach (pure functions): the solver's level per skill, what it costs them, and what to practise next.

Parts you never timed on their own are read from solves timed in steps (app/steps.py).
An attempt is {"skill", "case_id", "time_ms", "ok"}, oldest first. States are keyed 'stage:case_id'.
"""
from __future__ import annotations

import random
from fractions import Fraction
from statistics import median

from . import queue

SKILLS = ("cross", "f2l", "oll", "pll")
NAMES = {"cross": "Cross", "f2l": "F2L pair", "oll": "OLL", "pll": "PLL"}
SHARE = {"cross": .12, "f2l": .125, "oll": .11, "pll": .14}        # of the goal time (rule of thumb)
SHARED = sum(s * n for s, n in zip(SHARE.values(), (1, 4, 1, 1)))      # the rest goes into looking, which a step of a real solve has in it
PER_SOLVE = {"cross": 1, "f2l": 4, "oll": 1, "pll": 1}
CHECKUP = {"cross": 5, "f2l": 6, "oll": 6, "pll": 6}
RECENT = 12
SESSION = 16


def goal_seconds(solves_ms: list[float]) -> int:
    """The next multiple of 5 s below the median of the latest solves."""
    if not solves_ms:
        return 25
    now = median(solves_ms[-50:]) / 1000
    return max(5, int((now - .001) // 5) * 5)


def _weight(case: dict) -> float:
    return float(Fraction(case["prob"])) if "prob" in case else float(case.get("weight", 1))


def _cases(cases: dict, stage: str) -> dict[str, dict]:
    return {k.split(":", 1)[1]: c for k, c in cases.items() if k.startswith(stage + ":")}


def _coverage(stage: str, states: dict, cases: dict) -> float:
    cs = _cases(cases, stage)
    total = sum(map(_weight, cs.values()))
    return sum(_weight(c) for i, c in cs.items() if states[f"{stage}:{i}"]["status"] in queue.KNOWN) / total if total else 0.0


def _skill(skill: str, attempts: list[dict], states: dict, cases: dict, goal: int) -> dict:
    mine = [a for a in attempts if a["skill"] == skill]
    recent = mine[-RECENT:]
    good = [a["time_ms"] / 1000 for a in mine if a["ok"]][-RECENT:]
    target = round(goal * SHARE[skill], 2)
    last_layer = skill in ("oll", "pll")
    out = {"skill": skill, "name": NAMES[skill], "target": target, "attempts": len(mine), "seconds": None, "success": None,
           "coverage": round(_coverage(skill, states, cases), 3) if last_layer else None, "cost": None,
           "confidence": "none" if not mine else "rough" if len(mine) < 5 else "measured"}
    if not mine:
        return out
    fail = sum(not a["ok"] for a in recent) / len(recent)
    base = median(good) if good else (queue.TWO_LOOK[skill] if last_layer else 2 * target)
    expected = (1 - fail) * base + fail * 1.5 * max(base, target)
    if last_layer:
        cov = _coverage(skill, states, cases)
        expected = cov * expected + (1 - cov) * queue.TWO_LOOK[skill]
    out.update(seconds=round(median(good), 2) if good else None, success=round(1 - fail, 2),
               cost=round(PER_SOLVE[skill] * max(0.0, expected - target), 2))
    return out


def _from_solves(row: dict, steps: dict | None) -> dict:
    """A part without attempts of its own, by its usual time in solves timed as cross, F2L, OLL and PLL."""
    if row["attempts"] or not steps or steps["kind"] != "cfop":
        return row
    skill, n = row["skill"], PER_SOLVE[row["skill"]]
    usual = steps["steps"][SKILLS.index(skill)]["usual"]
    if not usual:
        return row
    seconds, target = usual / 1000 / n, row["target"] / SHARED
    return {**row, "seconds": round(seconds, 2), "target": round(target, 2), "cost": round(n * max(0.0, seconds - target), 2), "confidence": "solves", "from": steps["count"]}


def profile(attempts: list[dict], states: dict, cases: dict, solves_ms: list[float], steps: dict | None = None) -> dict:
    goal = goal_seconds(solves_ms)
    return {"goal": goal, "current": round(median(solves_ms[-50:]) / 1000, 1) if solves_ms else None, "solves": len(solves_ms),
            "skills": [{**_from_solves(_skill(s, attempts, states, cases, goal), steps), "ready": len(_practisable(s, states, cases)) if s in ("oll", "pll") else None} for s in SKILLS]}


def _practisable(stage: str, states: dict, cases: dict) -> list[str]:
    """Cases it is fair to time: the solver marked them as known or is learning them."""
    return [i for i in _cases(cases, stage) if states[f"{stage}:{i}"]["status"] in queue.KNOWN | queue.SHAKY]


def _item(skill: str, case_id, reason: str) -> dict:
    return {"skill": skill, "case_id": str(case_id), "reason": reason}


def checkup(states: dict, cases: dict, seed: int | None = None) -> list[dict]:
    rng = random.Random(seed)
    items = [_item("cross", rng.choice((5, 6, 6, 7)), "check-up") for _ in range(CHECKUP["cross"])]
    pools = {"f2l": list(_cases(cases, "f2l")), "oll": _practisable("oll", states, cases), "pll": _practisable("pll", states, cases)}
    for skill, pool in pools.items():
        items += [_item(skill, i, "check-up") for i in rng.sample(pool, min(CHECKUP[skill], len(pool)))]
    return items


def _pick(skill: str, n: int, attempts: list[dict], states: dict, cases: dict, target: float, rng: random.Random,
          taken: set) -> list[dict]:
    """Slow or missed cases first, then ones never timed, then the rest."""
    if skill == "cross":
        return [_item(skill, rng.choice((5, 6, 6, 7)), f"cross: aim under {target:.1f} s") for _ in range(n)]
    pool = list(_cases(cases, "f2l")) if skill == "f2l" else _practisable(skill, states, cases)
    rng.shuffle(pool)
    history: dict[str, list[dict]] = {}
    for a in attempts:
        if a["skill"] == skill:
            history.setdefault(str(a["case_id"]), []).append(a)

    def rank(i):
        h = history.get(str(i), [])[-4:]
        if not h:
            return (1, 0.0, "not timed yet")
        if not h[-1]["ok"]:
            return (0, -1e9, "missed last time")
        t = median(a["time_ms"] for a in h) / 1000
        return (0, -t, f"slow: {t:.1f} s, aim {target:.1f} s") if t > target else (2, -t, "keeping it sharp")

    ranked = sorted((i for i in pool if (skill, str(i)) not in taken), key=lambda i: rank(i)[:2])
    return [_item(skill, i, rank(i)[2]) for i in ranked[:n]]


def only(skill: str, attempts: list[dict], states: dict, cases: dict, solves_ms: list[float], seed: int | None = None) -> list[dict]:
    """A short round of one skill: missed and slow cases first."""
    target = next(s["target"] for s in profile(attempts, states, cases, solves_ms)["skills"] if s["skill"] == skill)
    return _pick(skill, SESSION // 2, attempts, states, cases, target, random.Random(seed), set())


def plan(attempts: list[dict], states: dict, cases: dict, solves_ms: list[float], queued: list[dict],
         seed: int | None = None, steps: dict | None = None, new: bool = True) -> list[dict]:
    """Today's attempts. Empty until something has been measured: the check-up comes first."""
    skills = {s["skill"]: s for s in profile(attempts, states, cases, solves_ms, steps)["skills"]}
    if all(s["cost"] is None for s in skills.values()):
        return []
    aim = {k: round(goal_seconds(solves_ms) * SHARE[k], 2) for k in SKILLS}          # here each part is timed on its own
    rng = random.Random(seed)
    first = [_item(q["stage"], q["case_id"], q["reason"]) for q in queued if q["stage"] in SKILLS and q["stage"] != "cross"][:8]
    taken = {(i["skill"], i["case_id"]) for i in first}
    costs = {k: s["cost"] for k, s in skills.items() if s["cost"]}
    if not costs and not first:          # all on target: a short round of everything measured, to stay sharp
        costs = {k: 1.0 for k, s in skills.items() if s["cost"] is not None}
        budget_all = 2 * len(costs)
    else:
        budget_all = SESSION - len(first)
    budget = max(budget_all, 2 * len(costs))
    total = sum(costs.values())
    groups = []
    for skill, cost in sorted(costs.items(), key=lambda kv: -kv[1]):
        n = max(2, round(budget * cost / total))
        s, fresh = skills[skill], []
        if new and skill in ("oll", "pll") and s["coverage"] < 1:
            unseen = [(i, c) for i, c in _cases(cases, skill).items()
                      if states[f"{skill}:{i}"]["status"] == "unseen" and (skill, i) not in taken]
            if unseen:
                i = min(unseen, key=lambda t: states[f"{skill}:{t[0]}"].get("rank", 0))[0]
                fresh = [_item(skill, i, "new: a case you have not learned")]
                taken.add((skill, i))
        groups.append(fresh + _pick(skill, n - len(fresh), attempts, states, cases, aim[skill], rng, taken))
    groups += [_pick(k, 2, attempts, states, cases, aim[k], rng, taken) for k, s in skills.items() if s["cost"] is None]
    mixed = []
    for i in range(max(map(len, groups), default=0)):           # interleave, costliest skill first
        mixed += [g[i] for g in groups if i < len(g)]
    return first + mixed
