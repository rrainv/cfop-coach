"""What to practise today: a few choices, each with the numbers it comes from (pure functions).

Nothing is suggested without data behind it. The order is fixed and said on the page: what you mix up or are about to
forget, then what costs you time, then something new. What you turn down stays away for as long as you said."""
from __future__ import annotations

from datetime import date, datetime, timedelta
from fractions import Fraction
from statistics import median

from . import queue

SHOWN = 3                                   # choices at once
AT_ONCE = 10                                # cases in one round of reviews
LOOKS = 12                                  # a round of lookalikes
MIXED, SLOW, COST = 2, 1.4, .5              # wrong answers, times your usual time, seconds per solve before it is worth a word
REST = 3                                    # days a case is left alone after a speed round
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


def returning(sets: list[dict], now: datetime) -> list[dict]:
    """Sets you once mixed up whose day has come, the longest waiting first. A set you still mix up is in `mixed`."""
    today = now.astimezone().date()
    out = []
    for s in sorted((s for s in sets if s.get("why") == "back"), key=lambda s: s["back"]):
        days = (today - date.fromisoformat(s["last_look"])).days
        few = len(s["ids"]) <= 3
        title = _and([name(f"{s['stage']}:{i}") for i in s["ids"]]) if few else f"{s['stage'].upper()}, {s['name']}"
        out.append(_item(f"back:{s['id']}", "back", f"Still apart? {title}", [f"You have mixed these up before. You last looked at them {_many(days, 'day')} ago.", "One round shows whether you still tell them apart."], 3,
                         {"type": "look", "stage": s["stage"], "ids": s["ids"], "name": s["name"]}, [f"{s['stage']}:{i}" for i in s["ids"]]))
    return out


def _moves(key: str, state: dict, cases: dict) -> int:
    """The length of the alg you use."""
    algs = [a["alg"] for a in cases[key]["algs"]] + (state.get("custom_algs") or [])
    return len(algs[min(state.get("active_alg") or 0, len(algs) - 1)].split())


def slow(states: dict, cases: dict, rounds: list[dict] = (), now: datetime | None = None) -> dict | None:
    """A case you know whose alg takes you clearly longer than your others, for its length. Slow recognition is another matter:
    see the notes of web/coach-notes.js, which use the same limits."""
    best = None
    for stage in ("oll", "pll"):
        mine = {k: (median(t[-10:]) / 1000, _moves(k, s, cases)) for k, s in states.items() if k.startswith(stage + ":") and s["status"] in queue.KNOWN
                for t in [s.get("telemetry", {}).get("exec_ms") or []] if len(t) >= ENOUGH}
        if len(mine) < 4:                                   # nothing to compare with
            continue
        for key, (took, n) in mine.items():
            want = n * median(t / m for k, (t, m) in mine.items() if k != key)
            lately = now and any(r["stage"] == stage and r["ids"] == [key.split(":")[1]] and (now.astimezone().date() - r["day"]).days < REST for r in rounds)
            if took >= SLOW * want and took - want >= .5 and not lately and (best is None or took - want > best[1] - best[2]):
                best = (key, took, want, n)
    if not best:
        return None
    key, took, want, n = best
    stage, cid = key.split(":")
    return _item(f"slow:{key}", "slow", f"Speed round: {name(key)}", [f"Your alg has {n} moves and takes you {took:.1f} s. At the speed of your other {stage.upper()}s it would take {want:.1f} s.",
                                                                      "Two slow tries, five fast ones, then four timed among other cases."], 5,
                 {"type": "speed", "stage": stage, "case_id": cid}, [key],
                 bars=[{"label": "You", "value": round(took, 1)}, {"label": "At your usual speed", "value": round(want, 1)}])


PART = {"cross": ("your cross", "crosses"), "f2l": ("your F2L pairs", "pairs"), "oll": ("your OLL", "OLLs"), "pll": ("your PLL", "PLLs")}


def skill(profile: dict) -> list[dict]:
    if profile["solves"] < ENOUGH:                          # without your solves the targets would be a guess
        return []
    worst = sorted((s for s in profile["skills"] if s["confidence"] in ("measured", "solves") and s["seconds"] and (s["cost"] or 0) >= COST), key=lambda s: -s["cost"])
    out = []
    for i, s in enumerate(worst):
        part, many = PART[s["skill"]]
        why = [f"Your {many} take {s['seconds']:.1f} s. A sub-{profile['goal']} solve leaves about {s['target']:.1f} s for {'each' if s['skill'] == 'f2l' else 'it'}."]
        if s["confidence"] == "solves":
            whole = {"cross": "cross", "f2l": "F2L", "oll": "OLL", "pll": "PLL"}[s["skill"]]
            each, aim = (f", {s['seconds']:.1f} s for each pair", 4 * s["target"]) if s["skill"] == "f2l" else ("", s["target"])
            why = [f"In your last {s['from']} solves timed in steps your {whole} usually took {s['seconds'] * (4 if each else 1):.1f} s{each}. A sub-{profile['goal']} solve leaves about {aim:.1f} s for it, looking included."]
        if s["success"] is not None and s["success"] < .8:
            why.append(f"{round((1 - s['success']) * 100)}% of the last ones did not work out.")
        unmarked = s["coverage"] == 0 and not s.get("ready")      # a case you are learning can be practised too
        if unmarked:
            why.append(f"No {part[5:].removesuffix('s')} is marked as known. Mark yours, and you can practise the slow ones.")
        elif s["coverage"] is not None and s["coverage"] < .95:
            why.append(f"You know {round(s['coverage'] * 100)}% of what comes up. The rest costs you a second look.")
        why.append(f"{'More to gain here than anywhere else' if i == 0 and len(worst) > 1 else 'To gain'}: about {s['cost']:.1f} s per solve.")
        out.append(_item(f"skill:{s['skill']}", f"skill:{s['skill']}", f"Work on {part}", why, 8, {"type": "known", "stage": s["skill"]} if unmarked else {"type": "coach", "skill": s["skill"]},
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


def rounds(comp: dict) -> dict | None:
    """In the week of a competition rounds take the place of new cases; on the day before and the day itself only a warm-up is due."""
    if comp["days"] < 2 or not comp.get("rounds", True):
        return None
    alone = comp["event"] in ("mbld", "fmc")                # no rounds for these in the app: one attempt
    return _item(f"comp:{comp['event']}", "comp", "Do an attempt by competition rules" if alone else "Do a round by competition rules", [f"Your competition is in {comp['days']} days.", "Until then there is no new alg here: make the ones you know solid."],
                 12, {"type": "attempt" if alone else "round", "event": comp["event"]})


def lesson(lessons: list[dict]) -> dict | None:
    started = [l for l in lessons if 0 < l["done"] < l["total"]]
    if not started:
        return None
    l = started[0]
    return _item(f"lesson:{l['id']}", "lesson", f"Go on with the lesson {l['title']}", [f"{l['done']} of its {l['total']} cases are done."], 5, {"type": "lesson", "id": l["id"]})


def measure(profile: dict, steps: dict | None = None) -> dict | None:
    """The app says so when it does not know enough about you."""
    if profile["solves"] < ENOUGH:
        n = profile["solves"]
        return _item("measure:solves", "measure", "Time five solves", [f"The app has {_many(n, 'solve') if n else 'no solves'} of yours. With five it can say what fits your level."], 5, {"type": "timer"})
    if all(s["confidence"] in ("none", "solves") for s in profile["skills"]):
        if steps and steps["kind"] != "roux":           # solves timed in steps say it already
            whole = sum(s["usual"] or 0 for s in steps["steps"])
            slower = max((s for s in steps["steps"] if (s["change"] or 0) > 300), key=lambda s: s["change"], default=None)
            wide = next((s for s in steps["steps"] if s["name"] == steps["varies"] and s["slow"] - s["usual"] > whole * .05), None)      # as on the Stuck page
            if slower or wide:
                s = slower or wide
                why = f"Your last 12 solves took {slower['change'] / 1000:.1f} s longer there than the 12 before." if slower else f"In one solve of four it takes at least {(wide['slow'] - wide['usual']) / 1000:.1f} s longer than usual."
                return _item(f"steps:{s['name']}", "measure", f"{s['name']}: find out what is behind it", [why, "This comes from the step times of your own solves."], 5, {"type": "stuck"})
        if any(s["confidence"] == "solves" for s in profile["skills"]):
            return None
        return _item("measure:check", "measure", "Run the timed check-up", [f"Your solves are around {profile['current']} s, but the app does not know which part takes the time.",
                     "It times your cross, pairs, OLL and PLL apart. You can stop at any point."], 15, {"type": "checkup"})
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
            lessons: list[dict], at_once: int, noes: list[dict], now: datetime, speed: list[dict] = (), steps: dict | None = None, comp: dict | None = None) -> list[dict]:
    review, mixes = due(queued, states, now), mixed(sets, looks, confusions)
    waiting = sum(q["kind"] in ("overdue", "repair") for q in queued)
    often = [m for m in mixes if m["rate"] >= .5]
    ranked = [*often, review, *[m for m in mixes if m not in often], *returning(sets, now), *skill(profile), slow(states, cases, speed, now),
              rounds(comp) if comp else fresh(states, cases, at_once, waiting), lesson(lessons), measure(profile, steps)]
    out, kinds = [], set()
    for item in ranked:
        if item and item["group"].split(":")[0] not in kinds and not turned_down(item, noes, now):      # one of each kind
            kinds.add(item["group"].split(":")[0]); out.append(item)
    return out[:SHOWN]
