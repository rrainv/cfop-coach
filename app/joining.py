"""Two backups made into one: what this computer has, plus what only the other one has.

Nothing of yours is taken away, and doing it twice adds nothing the second time. What was only ever added (solves, reviews,
drills) is put together in the order it happened. Of a case both know, the later state counts, unless something speaks for the one
here. Your own algs of both are kept, and which one you use stays as it is here, as do settings and plans. Only notes and goals of
sessions that have none here come along.

Pure functions on the JSON of app.main.export_all; the writing is the ordinary restore."""
from __future__ import annotations

import json
import math
from collections import Counter
from datetime import datetime, timezone

GROWING = ("solves", "review_log", "drills", "looks", "rounds", "tries")
WING_BUFFER = "bigbld_wing_buffer"
LEFT = "left_switch"


def _time(row: dict, column: str = "ts") -> datetime | None:
    try:
        d = datetime.fromisoformat(row[column].replace("Z", "+00:00"))
        return d if d.tzinfo else d.replace(tzinfo=timezone.utc)
    except (KeyError, AttributeError, ValueError):
        return None


def _mark(table: str, row: dict) -> str:
    if table == "solves":
        # The penalty, the note and the session may have been changed since. An old file without dates gives each computer that reads it
        # dates of its own, so the scramble says which solve it is, and the date only when there is none.
        words = " ".join((row.get("scramble") or "").split())
        return json.dumps([row.get("event"), math.floor(row["time_ms"] / 10 + .5), words] if words else [row.get("event"), float(row["time_ms"]), None, row.get("ts")])
    keys = sorted(k for k in row if k != "id" and row[k] is not None)
    return json.dumps([(k, float(v) if type(v) is int else v) for k in keys for v in [row.get(k)]], sort_keys=True)


def _by_time(mine: list, new: list) -> list:
    """Both in one row by time, each keeping its own order. The app reads these tables in the order of their ids."""
    out, i = [], 0
    for row in new:
        t = _time(row)
        while i < len(mine) and (t is None or (m := _time(mine[i])) is None or m <= t):
            out.append(mine[i])
            i += 1
        out.append(row)
    return [{**r, "id": n} for n, r in enumerate(out + mine[i:], 1)]


def _grown(table: str, mine: list, theirs: list) -> tuple[list, int]:
    mine, theirs = sorted(mine, key=lambda r: r.get("id") or 0), sorted(theirs, key=lambda r: r.get("id") or 0)
    have, new = Counter(_mark(table, r) for r in mine), []
    for r in theirs:
        mark = _mark(table, r)
        if have[mark]:
            have[mark] -= 1
        else:
            new.append(r)
    return (_by_time(mine, new) if new else mine), len(new)


def _with_trash(mine: dict, theirs: dict) -> tuple[list, int, list]:
    """Solves you deleted here keep their place among the numbers, so that they can go back to it. They do not come in again."""
    gone = [{**json.loads(r["solve"]), "in trash": n} for n, r in enumerate(mine["trash"])]
    both, new = _grown("solves", [*(mine.get("solves") or []), *gone], theirs.get("solves") or [])
    at = {r["in trash"]: {k: v for k, v in r.items() if k != "in trash"} for r in both if "in trash" in r}
    return [r for r in both if "in trash" not in r], new, [{**r, "solve": json.dumps(at[n])} for n, r in enumerate(mine["trash"])]


ALGS = ("active_alg", "custom_algs", "comfort")            # what you chose for a case; the rest of a row is what you know of it


def _practised(r: dict) -> bool:
    """Something was done with the case: every case gets a row when the app first opens, with a date that means nothing."""
    return r.get("status", "unseen") != "unseen" or bool(r.get("reps") or r.get("fsrs_json")) or r.get("telemetry", "{}") != "{}"


def _chosen(r: dict) -> bool:
    return bool(r.get("active_alg")) or r.get("custom_algs", "[]") != "[]" or r.get("comfort", 3) != 3


def _last_review(r: dict) -> datetime | None:
    try:
        return _time(json.loads(r["fsrs_json"]), "last_review")
    except (KeyError, TypeError, ValueError):
        return None


def _theirs_is_newer(mine: dict, theirs: dict) -> bool:
    """Only when nothing speaks against it: later in both the last change and the last review."""
    if not _practised(theirs) or theirs.get("status") == "unseen":        # starting a case anew there does not undo it here
        return False
    if not _practised(mine):
        return True
    a, b, mine_seen, their_seen = _time(mine, "updated"), _time(theirs, "updated"), _last_review(mine), _last_review(theirs)
    return b is not None and (a is None or b > a) and (mine_seen is None or their_seen is not None and their_seen >= mine_seen)


def _case(mine: dict, theirs: dict) -> dict:
    out = {**theirs, **{k: mine[k] for k in ALGS if k in mine}} if _theirs_is_newer(mine, theirs) else dict(mine)
    if not _chosen(mine) and not _practised(mine):                        # never looked at here: their choice comes along
        out.update({k: theirs[k] for k in ALGS if k in theirs})
        return out
    own, more = (json.loads(r.get("custom_algs") or "[]") for r in (mine, theirs))
    more = [x for x in more if x not in own]                              # at the end, so the place you chose stays right
    return {**out, "custom_algs": json.dumps(own + more)} if more else out


def _algs(row: dict) -> list:
    return [row.get(k) for k in ALGS]


def _record(settings: dict) -> dict:
    """What the switch for left-hand algs did (app/left_api.py)."""
    try:
        got = json.loads(settings.get(LEFT) or "{}")
    except (TypeError, ValueError):
        return {}
    return {k: v for k, v in got.items() if isinstance(v, dict) and {"alg", "was", "added"} <= v.keys()} if isinstance(got, dict) else {}


def _keyed(rows: list, *keys: str) -> dict:
    return {tuple(r.get(k) for k in keys): r for r in rows}


def joined(mine: dict, theirs: dict) -> tuple[dict, dict]:
    """(the backup that holds both, what came in: {"solves", "reviews", "cases", "other"})."""
    out, came = dict(mine), {}
    for t in GROWING:
        out[t], came[t] = _grown(t, mine.get(t) or [], theirs.get(t) or [])
    if came["solves"] and mine.get("trash"):
        out["solves"], came["solves"], out["trash"] = _with_trash(mine, theirs)

    here, there = ({r.get("key"): r.get("value") for r in d.get("settings") or []} for d in (mine, theirs))
    same_wing = here.get(WING_BUFFER) == there.get(WING_BUFFER)
    cases, changed = _keyed(mine["case_state"], "stage", "case_id"), 0
    made_here, made_there = ({r["id"]: [r.get(k) for k in ("setup", "goal", "algs")] for r in d.get("own_cases") or []} for d in (mine, theirs))
    switched, gave = _record(here), _record(there)                        # left-hand algs the switch gave, here and there
    for key, r in _keyed(theirs.get("case_state") or [], "stage", "case_id").items():
        if key[0] == "bigbld" and str(key[1]).startswith("wpar-") and not same_wing:
            continue                                                      # these names mean other cases with another buffer
        if key[0] == "sets" and key[1] in made_here and made_there.get(key[1]) != made_here[key[1]]:      # changed on one side: their algs may not fit the case here
            r = {**r, **{k: cases[key][k] if key in cases else v for k, v in zip(ALGS, (0, "[]", 3))}}
        new = _case(cases[key], r) if key in cases else r
        if key not in cases and not _practised(r) and not _chosen(r) or key in cases and new == cases[key]:
            continue
        cases[key], changed = new, changed + 1
        name = ":".join(map(str, key))
        if name in gave and name not in switched and _algs(new) == _algs(r):   # so that "Back to the usual algs" works here too
            switched[name] = gave[name]
    out["case_state"] = list(cases.values())

    other = came["drills"] + came["looks"] + came["rounds"] + came["tries"]
    mixed = _keyed(mine.get("confusion") or [], "stage", "a", "b")
    for key, r in _keyed(theirs.get("confusion") or [], "stage", "a", "b").items():
        if key not in mixed or r["count"] > mixed[key]["count"]:         # the larger: added up, the same mistakes would count twice
            mixed[key], other = r, other + 1
    first = _keyed(mine.get("milestones") or [], "stage", "case_id")
    for key, r in _keyed(theirs.get("milestones") or [], "stage", "case_id").items():
        if key not in first or (_time(r) and _time(first[key]) and _time(r) < _time(first[key])):
            first[key], other = r, other + 1
    out["confusion"], out["milestones"] = list(mixed.values()), list(first.values())
    for t, column in (("bld_words", "word"), ("bld_ideas", "words"), ("bld_defaults", "word")):
        words = _keyed(mine.get(t) or [], "pair")
        for key, r in _keyed(theirs.get(t) or [], "pair").items():
            if r.get(column) and not (key in words and words[key].get(column)):
                words[key], other = r, other + 1
        out[t] = list(words.values())
    written = _keyed(mine.get("notes") or [], "stage", "case_id", "alg")
    for key, r in _keyed(theirs.get("notes") or [], "stage", "case_id", "alg").items():
        if key not in written:                                            # your own note here stays
            written[key], other = r, other + 1
    out["notes"] = list(written.values())
    sets = _keyed(mine.get("own_sets") or [], "id")
    for key, r in _keyed(theirs.get("own_sets") or [], "id").items():
        if key not in sets:                                               # a set of the same origin stays as it is here
            sets[key], other = r, other + 1
    out["own_sets"] = list(sets.values())
    made = _keyed(mine.get("own_cases") or [], "id")
    for key, r in _keyed(theirs.get("own_cases") or [], "id").items():
        if key not in made:
            made[key], other = r, other + 1
    out["own_cases"] = list(made.values())
    notes = [r for r in theirs.get("settings") or [] if str(r.get("key")).startswith("session:") and r["key"] not in here]
    own = [r for r in mine.get("settings") or [] if r.get("key") != LEFT or not switched]
    out["settings"], other = [*own, *([{"key": LEFT, "value": json.dumps(switched)}] if switched else []), *notes], other + len(notes)
    return out, {"solves": came["solves"], "reviews": came["review_log"], "cases": changed, "other": other}
