"""What to practise today: a few choices, each with the numbers it comes from (pure functions).

Nothing is suggested without data behind it. The order is fixed and said on the page: what you mix up or are about to
forget, then what costs you time, then something new. What you turn down stays away for as long as you said."""
from __future__ import annotations

from datetime import datetime, timedelta
from fractions import Fraction
from statistics import median

from . import queue

SHOWN = 3                                   # choices at once
AT_ONCE = 10                                # cases in one round of reviews
LOOKS = 12                                  # a round of lookalikes
MIXED, SLOW, COST = 2, 1.4, .5              # wrong answers, times your usual time, seconds per solve before it is worth a word
ENOUGH = 5                                  # timings or solves before the app says anything about them
HOW = {"today": "Not today", "weeks": "Known well enough", "kind": "Not wanted"}
RULE = "First what you mix up or are about to forget, then what costs you time, then something new."


def name(key: str) -> str:
    stage, cid = key.split(":", 1)
    return f"{stage.upper()} {cid}"


def _many(n: int, one: str, more: str | None = None) -> str:
    return f"{n} {one if n == 1 else more or one + 's'}"


def _and(items: list[str]) -> str:
    return items[0] if len(items) == 1 else f"{', '.join(items[:-1])} and {items[-1]}"


def _item(id: str, group: str, title: str, why: list[str], minutes: int, action: dict, cases: list[str] = (), **more) -> dict:
    return {"id": id, "group": group, "title": title, "why": why, "minutes": minutes, "action": action, "cases": list(cases), **more}


def due(queued: list[dict], states: dict, now: datetime) -> dict | None:
    keys = [f"{q['stage']}:{q['case_id']}" for q in queued if q["kind"] in ("overdue", "repair")]
    if not keys:
        return None
    waited = {k: (now - datetime.fromisoformat(states[k]["due"])).days for k in keys if states[k].get("due")}
    flagged = [k for k in keys if states[k]["comfort"] <= 2]
    learning = [k for k in keys if k not in flagged and states[k]["status"] in queue.SHAKY]
    known = len(keys) - len(flagged) - len(learning)
    parts = [t for n, t in ((known, f"{known} you know"), (len(learning), f"{len(learning)} you are learning"), (len(flagged), f"{len(flagged)} you flagged")) if n]
    why = [f"{_many(len(keys), 'case')} waiting: {_and(parts)}." if len(keys) > AT_ONCE else f"{_and(parts)}."]
    if waited and max(waited.values()) >= 1:
        first = max(waited, key=waited.get)
        why.append(f"{name(first)} has waited longest, {_many(waited[first], 'day')} past its date.")
    now_ = keys[:AT_ONCE]
    if len(keys) > AT_ONCE:
        why.append(f"This round takes the first {AT_ONCE}.")
    return _item("due", "due", f"Review {_many(len(now_), 'case')}", why, max(1, round(len(now_) * .5)),
                 {"type": "drill", "items": [q for q in queued if f"{q['stage']}:{q['case_id']}" in now_ and q["kind"] in ("overdue", "repair")]}, now_)


def mixed(sets: list[dict], looks: list[dict], confusions: list[dict]) -> list[dict]:
    out = []
    for s in sets:
        ids = set(s["ids"])
        mine = [r for r in looks if r["stage"] == s["stage"] and {r["shown"], r["said"]} <= ids][-LOOKS:]
        wrong = [r for r in mine if r["shown"] != r["said"]]
        if len(wrong) >= MIXED:
            pairs = [tuple(sorted((r["shown"], r["said"]), key=s["ids"].index)) for r in wrong]
            most = max(set(pairs), key=lambda p: (pairs.count(p), [-s["ids"].index(i) for i in p]))
            why = [f"You named the wrong case in {len(wrong)} of your last {len(mine)} looks at this set."]
            if len(s["ids"]) > 2:
                why.append(f"Mostly {_and([name(s['stage'] + ':' + i) for i in most])}, {_many(pairs.count(most), 'time')}.")
            out.append((len(wrong) / len(mine), s, why, {"marks": [r["shown"] == r["said"] for r in mine]}, most))
        elif not mine:
            quiz = [c for c in confusions if c["stage"] == s["stage"] and {str(c["a"]), str(c["b"])} <= ids and c["count"] >= MIXED]
            if quiz:
                c = max(quiz, key=lambda c: c["count"])
                pair = sorted((str(c["a"]), str(c["b"])), key=s["ids"].index)
                out.append((0, s, [f"You took {_and([name(s['stage'] + ':' + i) for i in pair])} for each other {c['count']} times in the quiz."], {}, pair))
    out.sort(key=lambda t: -t[0])
    return [_item(f"mix:{s['id']}", "mix", f"Tell them apart: {_and([name(s['stage'] + ':' + i) for i in (s['ids'] if len(s['ids']) <= 3 else pair)])}", why, 3,
                  {"type": "look", "stage": s["stage"], "ids": s["ids"], "name": s["name"]},
                  [f"{s['stage']}:{i}" for i in (s["ids"] if len(s["ids"]) <= 3 else pair)], rate=rate, **more) for rate, s, why, more, pair in out]


def slow(states: dict) -> dict | None:
    """A case you know that takes clearly longer than your others of the same kind."""
    best = None
    for stage in ("oll", "pll"):
        mine = {k: median(t[-10:]) / 1000 for k, s in states.items() if k.startswith(stage + ":") and s["status"] in queue.KNOWN
                for t in [s.get("telemetry", {}).get("total_ms") or []] if len(t) >= ENOUGH}
        if len(mine) < 4:                                   # nothing to compare with
            continue
        key = max(mine, key=mine.get)
        rest = median(v for k, v in mine.items() if k != key)
        if mine[key] >= SLOW * rest and mine[key] - rest >= .5 and (best is None or mine[key] - rest > best[1] - best[2]):
            best = (key, mine[key], rest, len(mine) - 1, sorted((k for k in mine if k != key), key=lambda k: -mine[k])[:3])
    if not best:
        return None
    key, took, rest, others, mix = best
    stage = key.split(":")[0]
    return _item(f"slow:{key}", "slow", f"Speed up {name(key)}", [f"It takes you {took:.1f} s. Your other {others} timed {stage.upper()}s take {rest:.1f} s.",
                                                                    "The round mixes it with three others, so you still have to recognise it."], 3,
                 {"type": "drill", "items": [{"kind": "repair", "stage": stage, "case_id": k.split(":")[1], "reason": "Speed round"} for k in (mix[0], key, mix[1], mix[2], key)]}, [key],
                 bars=[{"label": name(key), "value": round(took, 1)}, {"label": f"Your other {stage.upper()}s", "value": round(rest, 1)}])


PART = {"cross": ("your cross", "crosses"), "f2l": ("your F2L pairs", "pairs"), "oll": ("your OLL", "OLLs"), "pll": ("your PLL", "PLLs")}


def skill(profile: dict) -> list[dict]:
    if profile["solves"] < ENOUGH:                          # without your solves the targets would be a guess
        return []
    worst = sorted((s for s in profile["skills"] if s["confidence"] == "measured" and s["seconds"] and (s["cost"] or 0) >= COST), key=lambda s: -s["cost"])
    out = []
    for i, s in enumerate(worst):
        part, many = PART[s["skill"]]
        why = [f"Your {many} take {s['seconds']:.1f} s. A sub-{profile['goal']} solve leaves about {s['target']:.1f} s for {'each' if s['skill'] == 'f2l' else 'it'}."]
        if s["success"] is not None and s["success"] < .8:
            why.append(f"{round((1 - s['success']) * 100)}% of the last ones did not work out.")
        if s["coverage"] is not None and s["coverage"] < .95:
            why.append(f"You know {round(s['coverage'] * 100)}% of what comes up. The rest costs you a second look.")
        why.append(f"{'More to gain here than anywhere else' if i == 0 and len(worst) > 1 else 'To gain'}: about {s['cost']:.1f} s per solve.")
        out.append(_item(f"skill:{s['skill']}", f"skill:{s['skill']}", f"Work on {part}", why, 8, {"type": "coach", "skill": s["skill"]},
                         bars=[{"label": "You", "value": round(s["seconds"], 1)}, {"label": "Aim", "value": round(s["target"], 1)}]))
    return out


def fresh(states: dict, cases: dict, at_once: int, waiting: int) -> dict | None:
    learning, upcoming = queue.lineup(states)
    if len(learning) >= at_once or not upcoming or waiting > AT_ONCE:
        return None
    key = upcoming[0]
    why = [f"You are learning {_many(len(learning), 'case')} and set yourself {at_once} at once." if learning else "You are not learning a case right now.",
           "It is next in your study plan."]
    if "prob" in cases[key]:
        why.append(f"It comes up about once in {round(1 / Fraction(cases[key]['prob']))} solves.")
    stage, cid = key.split(":", 1)
    return _item(f"new:{key}", "new", f"Learn {name(key)}", why, 5, {"type": "drill", "items": [{"kind": "new", "stage": stage, "case_id": cid, "reason": "next in your plan"}]}, [key])


def lesson(lessons: list[dict]) -> dict | None:
    started = [l for l in lessons if 0 < l["done"] < l["total"]]
    if not started:
        return None
    l = started[0]
    return _item(f"lesson:{l['id']}", "lesson", f"Go on with the lesson {l['title']}", [f"{l['done']} of its {l['total']} cases are done."], 5, {"type": "lesson", "id": l["id"]})


def measure(profile: dict) -> dict | None:
    """The app says so when it does not know enough about you."""
    if profile["solves"] < ENOUGH:
        n = profile["solves"]
        return _item("measure:solves", "measure", "Time five solves", [f"The app has {_many(n, 'solve') if n else 'no solves'} of yours. With five it can say what fits your level."], 5, {"type": "timer"})
    if all(s["confidence"] == "none" for s in profile["skills"]):
        return _item("measure:check", "measure", "Run the check-up", [f"Your solves are around {profile['current']} s, but the app does not know which part takes the time.",
                     "The check-up times your cross, pairs, OLL and PLL apart. You can stop at any point."], 15, {"type": "checkup"})
    return None


def turned_down(item: dict, noes: list[dict], now: datetime) -> bool:
    return any((n["group"] == item["group"] if n["how"] == "kind" else n["id"] == item["id"]) and active(n, now) for n in noes)


def active(no: dict, now: datetime) -> bool:
    return no["until"] is None or datetime.fromisoformat(no["until"]) > now


def until(how: str, now: datetime) -> str | None:
    """`now` carries your time zone: today ends at your midnight."""
    if how == "kind":
        return None
    midnight = now.replace(hour=0, minute=0, second=0, microsecond=0)
    return (midnight + timedelta(days=1 if how == "today" else 14)).isoformat()


def choices(*, queued: list[dict], states: dict, cases: dict, sets: list[dict], looks: list[dict], confusions: list[dict], profile: dict,
            lessons: list[dict], at_once: int, noes: list[dict], now: datetime) -> list[dict]:
    review, mixes = due(queued, states, now), mixed(sets, looks, confusions)
    waiting = sum(q["kind"] in ("overdue", "repair") for q in queued)
    often = [m for m in mixes if m["rate"] >= .5]
    ranked = [*often, review, *[m for m in mixes if m not in often], *skill(profile), slow(states),
              fresh(states, cases, at_once, waiting), lesson(lessons), measure(profile)]
    out, kinds = [], set()
    for item in ranked:
        if item and item["group"].split(":")[0] not in kinds and not turned_down(item, noes, now):      # one of each kind
            kinds.add(item["group"].split(":")[0]); out.append(item)
    return out[:SHOWN]
