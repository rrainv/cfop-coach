"""Adaptive scheduling: composite priority and the daily session (pure functions)."""
from __future__ import annotations

import zlib
from datetime import datetime, timedelta, timezone
from fractions import Fraction

TWO_LOOK = {"oll": 4.0, "pll": 4.5, "f2l": 3.0}      # configurable 2-look fallback (s)
TARGET = {"oll": 1.2, "pll": 1.3, "f2l": 1.0}        # target recog+exec time (s)
DEFAULT_SETTINGS = {"two_look_oll": 4.0, "two_look_pll": 4.5, "two_look_f2l": 3.0, "target_oll": 1.2, "target_pll": 1.3,
                    "target_f2l": 1.0, "new_per_day": 2, "daily_goal": 20, "hold_to_start": False, "inspection_calls": False, "call_sound": "beep", "hide_running": False, "any_key_stop": False,
                    "hold_ms": 0, "running_clock": "tenths", "time_digits": 3, "scramble_size": "normal", "auto_update": True, "bld_method": "op", "simple_mode": True, "suggest": True,
                    "bld_setups": {}, "bld_corner_buffer": "E", "bld_edge_buffer": "B", "bld_corner_scheme": "ABCDEFGHIJKLMNOPQRSTUVWX",
                    "bld_edge_scheme": "ABCDEFGHIJKLMNOPQRSTUVWX", "bld_top": "W", "bld_front": "G"}
SETTING_CHOICES = {"call_sound": ("beep", "voice"), "hold_ms": (0, 300, 550, 1000), "running_clock": ("tenths", "hundredths", "seconds", "inspection", "nothing"),
                   "time_digits": (2, 3), "scramble_size": ("small", "normal", "large", "largest")}
KNOWN = {"comfortable", "mastered"}
SHAKY = {"learning", "shaky"}
TOTAL = {"oll": 216, "pll": 72, "f2l": 1}


def configure(cfg: dict) -> None:
    """Apply user settings to the scheduling constants."""
    for st in ("oll", "pll", "f2l"):
        TWO_LOOK[st] = float(cfg.get(f"two_look_{st}", TWO_LOOK[st]))
        TARGET[st] = float(cfg.get(f"target_{st}", TARGET[st]))


def initial_status(stage: str, case: dict) -> str:
    return "unseen"                                   # nobody's known cases are assumed for anyone else


def est_time(stage: str, st: dict) -> float:
    t = st.get("telemetry", {}).get("total_ms", [])
    if st["status"] in KNOWN and t:
        return sum(t[-10:]) / len(t[-10:]) / 1000
    if st["status"] in KNOWN:
        return TARGET[stage] + 0.8
    return TWO_LOOK[stage]


def prob(case: dict) -> float:
    return float(Fraction(case["prob"])) if "prob" in case else 1 / 41


def known_triggers(cases: dict, states: dict) -> set[str]:
    out: set[str] = set()
    for key, c in cases.items():
        if states[key]["status"] in KNOWN:
            idx = min(states[key]["active_alg"], len(c["algs"]) - 1)
            out.update(c["algs"][idx].get("triggers", []))
    return out


def readiness(case: dict, known: set[str]) -> float:
    trig = case["algs"][0].get("triggers", [])
    return 1.0 if not trig else sum(t in known for t in trig) / len(trig)


def priority(stage: str, case: dict, st: dict, known: set[str]) -> float:
    p = prob(case) * 216  # scale so numbers are readable
    roi = p * max(0.0, est_time(stage, st) - TARGET[stage])
    if st["status"] == "suspended":
        return -1.0
    boost = 1.0
    if st["status"] in SHAKY:
        boost += 1.5
    if st["comfort"] <= 2:
        boost += 0.75 * (3 - st["comfort"])
    if st["status"] == "unseen":
        boost += readiness(case, known)
    boost += min(st.get("lapses", 0), 5) * 0.2
    return roi * boost


def holds(st: dict) -> bool:
    """A case being learned holds once its review interval has grown to days."""
    return ((st.get("fsrs") or {}).get("stability") or 0) >= 3


def lineup(states: dict[str, dict]) -> tuple[list[str], list[str]]:
    """(cases still being learned, unseen cases waiting their turn), both in the order of the study plan."""
    planned = sorted((k for k, s in states.items() if s.get("tier") and s.get("rank") is not None), key=lambda k: states[k]["rank"])
    return ([k for k in planned if states[k]["status"] in SHAKY and not holds(states[k])],
            [k for k in planned if states[k]["status"] == "unseen"])


GRADUATE_DAYS, GRADUATE_ON = 7, 3


def held(before: dict | None, rating: int, today: str) -> dict:
    """The days a case went right on the first try: {"days": the last of them, "last": the day of the latest try}.
    A later try on the same day shows little, since the alg is still in your hands. A miss starts the count again."""
    before = before or {"days": [], "last": None}
    days = [] if rating == 1 else before["days"]
    if rating >= 3 and before["last"] != today:
        days = [*days, today][-GRADUATE_ON:]
    return {"days": days, "last": today}


def graduates(rating: int, stability: float, days: int) -> bool:
    """A case being learned becomes known once it went right on enough different days and is likely to last a week."""
    return rating >= 3 and stability >= GRADUATE_DAYS and days >= GRADUATE_ON


def first_review(key: str, now: datetime) -> datetime:
    """When to first check a case you only marked as known: one to four weeks out, so they do not all land together."""
    return now + timedelta(days=7 + zlib.crc32(key.encode()) % 21)


def is_due(st: dict, now: datetime) -> bool:
    if not st.get("due"):
        return False
    return datetime.fromisoformat(st["due"]) <= now


def mixed(items: list[dict], cases: dict[str, dict], last: dict | None = None) -> list[dict]:
    """Known cases practised together come mixed over the sets: the next one is of another set than the one before when
    there is such a case, and never of the same look (set and shape group) when another is left. Else the order stays."""
    look = lambda i: (i["stage"], cases[f"{i['stage']}:{i['case_id']}"].get("group"))
    left, out = list(items), []
    while left:
        before = out[-1] if out else last
        pick = 0
        if before:
            pick = next((n for n, i in enumerate(left) if i["stage"] != before["stage"]),
                        next((n for n, i in enumerate(left) if look(i) != look(before)), 0))
        out.append(left.pop(pick))
    return out


def daily_session(stage_cases: dict[str, dict], states: dict[str, dict], confusions: list[dict],
                  now: datetime | None = None, new_n: int = 2) -> list[dict]:
    """stage_cases/states keyed by 'stage:case_id'."""
    now = now or datetime.now(timezone.utc)
    items: list[dict] = []
    used: set[str] = set()

    def add(kind: str, key: str, reason: str):
        if key in used:
            return
        used.add(key)
        stage, cid = key.split(":", 1)
        items.append({"kind": kind, "stage": stage, "case_id": cid, "reason": reason})

    live = {k: s for k, s in states.items() if s["status"] != "suspended"}
    for k, s in sorted(live.items(), key=lambda kv: kv[1]["due"] or ""):
        if is_due(s, now) and s["status"] in KNOWN and s["comfort"] > 2:          # a flagged one is practice, below
            add("overdue", k, "due for review")
    known = {st: known_triggers({k: c for k, c in stage_cases.items() if k.startswith(st + ":")}, states)
             for st in TOTAL}
    repair = [k for k, s in live.items() if (s["status"] in SHAKY or (s["comfort"] <= 2 and s["status"] != "unseen"))
              and (not s.get("due") or is_due(s, now))]
    repair.sort(key=lambda k: -priority(k.split(":")[0], stage_cases[k], states[k], known[k.split(":")[0]]))
    for k in repair:
        s = states[k]
        add("repair", k, "shaky" if s["status"] in SHAKY else "you flagged it")
    # the overdue ones and the ones to repair, each mixed; confused pairs below stay side by side to be told apart
    over = mixed([i for i in items if i["kind"] == "overdue"], stage_cases)
    items[:] = over + mixed(items[len(over):], stage_cases, over[-1] if over else None)
    for c in sorted(confusions, key=lambda c: -c["count"]):
        if c["count"] >= 2:
            a, b = f"{c['stage']}:{c['a']}", f"{c['stage']}:{c['b']}"
            if a in live and b in live:
                add("isolation", a, f"confused with {c['b']} ×{c['count']}")
                add("isolation", b, f"confused with {c['a']} ×{c['count']}")
    # new cases in the order of the study plan; only new_n are learned at once, so the next wait until these hold
    learning, upcoming = lineup(states)
    for k in upcoming[:max(0, new_n - len(learning))]:
        add("new", k, "next in your plan")
    return items
