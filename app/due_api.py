"""Everything due: what waits in every event at once, for one practice queue. Only `/api/due/sort` writes: the status and the date of a case."""
from __future__ import annotations

import json
import zlib
from datetime import datetime, timedelta
from statistics import median

from fastapi import APIRouter, Body, HTTPException

from pipeline import sets

from . import cards_api, queue, sets_api

router = APIRouter()

PAIRS = "pairs"                              # blindfolded letter pairs: kept as stage "bld", not a case of a library
GAP_MIN, GAP_MAX = 2.0, 180.0                # a longer pause between two ratings is a break, not one case
ENOUGH = 5                                   # gaps needed before the app calls a time yours
LEAST = 8.0                                  # quicker than this is a run of clicks, not practice
GUESS = 30.0                                 # seconds for one case while there is nothing to measure


def _main():
    from . import main                       # main includes this router, so it is imported when a request comes
    return main


def _states_of(main, event: str) -> dict:
    """What main knows of one event with a library of its own, keyed by case id."""
    if event in main.big_cases.EVENTS:
        return main.big_states(event)
    states = getattr(main, f"{event}_states")()
    if event == "bld" and states:            # another buffer has other cases
        mine = {c["id"] for c in main.bld_library_all()["cases"]}
        states = {k: s for k, s in states.items() if k in mine}
    return states


def _paces(main) -> tuple[dict[str, float], float | None]:
    """Seconds per case, measured from the pauses between your ratings: per stage, and over everything."""
    rows = main.con.execute("SELECT stage, ts FROM review_log WHERE ts IS NOT NULL ORDER BY id DESC LIMIT 3000").fetchall()
    gaps: dict[str, list[float]] = {}
    later = None
    for r in rows:
        stage = "333" if r["stage"] in ("oll", "pll", "f2l") else r["stage"]
        at = datetime.fromisoformat(r["ts"])
        if later and later[0] == stage:
            gap = (later[1] - at).total_seconds()
            if GAP_MIN <= gap <= GAP_MAX:
                gaps.setdefault(stage, []).append(gap)
        later = (stage, at)
    every = [g for found in gaps.values() for g in found]
    return ({s: median(g) for s, g in gaps.items() if len(g) >= ENOUGH},
            median(every) if len(every) >= ENOUGH else None)


def _sorted(states: dict, now: datetime) -> dict:
    """Due cases, the ones being learned or shaky first, then the longest waiting."""
    live = {k: s for k, s in states.items() if s.get("status") not in ("unseen", "suspended")}

    def order(k):
        s = live[k]
        shaky = s["status"] in queue.SHAKY or s.get("comfort", 3) <= 2
        return (not shaky, s.get("due") or "", -s.get("lapses", 0), k)

    due = sorted((k for k in live if queue.is_due(live[k], now)), key=order)
    later = [live[k]["due"] for k in live if live[k].get("due") and not queue.is_due(live[k], now)]
    # what you ticked at the setup and were never asked: perhaps you knew it years ago
    asked_never = sorted((k for k, s in live.items() if s["status"] in queue.KNOWN and not s.get("reps") and s.get("comfort", 3) > 2 and not queue.is_due(s, now)),
                         key=lambda k: (live[k].get("due") or "", k))
    return {"due": due, "unasked": asked_never,
            "learning": sorted((k for k, s in live.items() if s["status"] in queue.SHAKY), key=order),
            "known": sum(s["status"] in queue.KNOWN for s in live.values()),
            "touched": any(s.get("status") != "unseen" or s.get("reps") for s in states.values()),
            "next_due": min(later, key=datetime.fromisoformat) if later else None}


@router.get("/api/due")
def everything_due():
    """For each event: cases due now, cases being learned, and the next new ones where the server knows the plan.

    ``next`` is null where the study plan is put together in the browser. 3x3 ids are "stage:case".
    """
    main = _main()
    now = main._now()
    paces, overall = _paces(main)

    def entry(event: str, stage: str, found: dict, upcoming) -> dict:
        own = paces.get(stage)
        return {"event": event, **found, "next": upcoming,
                "seconds": round(max(LEAST, own or overall or GUESS), 1), "measured": "own" if own else "other" if overall else "guess"}

    states = main._states()                  # all 3x3 cases, with their place in the study plan
    found = _sorted(states, now)
    learning, upcoming = queue.lineup(states)
    at_once = main._settings()["new_per_day"]
    out = [entry("333", "333", found, upcoming[:max(0, at_once - len(learning))] if found["touched"] else [])]
    for event, stage in main.OTHER.items():
        out.append(entry(event, stage, _sorted(_states_of(main, event), now), None))
    mine = sets_api.states()                 # the extra 3x3 sets, one entry a pack so that a round does not mix them
    for pack, cases in sets.packs().items():
        ids = {c["id"] for c in cases}
        out.append(entry(f"sets-{pack}", "sets", _sorted({k: s for k, s in mine.items() if k in ids}, now), None))
    rows = main.con.execute("SELECT stage, case_id, status, comfort, due, lapses, reps, fsrs_json FROM case_state WHERE stage IN ('bld','bldword')").fetchall()     # both ways round
    out.append(entry(PAIRS, "bld", _sorted({p if stage == "bld" else f"word:{p}": dict(r) for (stage, p), r in cards_api.for_reviews(main, {(r["stage"], r["case_id"]): r for r in rows}).items()}, now), None))
    week = (now - timedelta(days=7)).isoformat()
    return {"events": out, "reviews_week": main.con.execute("SELECT COUNT(*) n FROM review_log WHERE ts>=?", (week,)).fetchone()["n"]}


SORTS = ("known", "rusty", "gone")
def _back(back) -> tuple[str, str | None, dict | None]:
    """The status, date and days that an answer gave as ``was``, or 422."""
    try:
        status, due, held = back["status"], back["due"], back.get("held")
        if due is not None and datetime.fromisoformat(due).tzinfo is None:
            raise ValueError("a date needs its time zone")
        if held is not None:
            held = {"days": [datetime.fromisoformat(d).date().isoformat() for d in held["days"]][-queue.GRADUATE_ON:],
                    "last": held["last"] and datetime.fromisoformat(held["last"]).date().isoformat()}
        if not isinstance(status, str) or status not in queue.KNOWN | queue.SHAKY:
            raise ValueError("not a status of a case you practise")
    except (AttributeError, KeyError, TypeError, ValueError):
        raise HTTPException(422, "back needs a status and a date") from None
    return status, due, held


SPREAD = (3, 21)                             # days until a case you still know comes back: spread out, so that they do not wait together again


@router.post("/api/due/sort")
def sort_due(body: dict = Body(...)):
    """After a break: you look at a case and say whether you still know it. That is no practice, so it is not written down as a review.

    ``known`` puts it off for 3 to 20 days, ``rusty`` leaves it due, ``gone`` makes it shaky, which puts it first.
    ``back`` instead of ``answer`` takes back what an answer changed: the status and the date it gave as ``was``.
    """
    main = _main()
    stage, case_id, answer, back = (body.get(k) for k in ("stage", "case_id", "answer", "back"))
    if not isinstance(stage, str) or not isinstance(case_id, str) or stage not in {"oll", "pll", "f2l", "sets", *main.OTHER.values()}:
        raise HTTPException(422, "need stage and case_id")
    with main.con:
        row = main.con.execute("SELECT status,due,telemetry FROM case_state WHERE stage=? AND case_id=?", (stage, case_id)).fetchone()
        if not row or row["status"] in ("unseen", "suspended"):
            raise HTTPException(404, "you are not practising this case")
        was, now = {"status": row["status"], "due": row["due"]}, main._now()
        status, due, tel = was["status"], was["due"], json.loads(row["telemetry"] or "{}")
        if back is not None:
            status, due, held = _back(back)
            if held:
                tel["held"] = held
        elif answer == "known":
            first, last = SPREAD
            due = (now + timedelta(days=first + zlib.crc32(f"{stage}:{case_id}".encode()) % (last - first))).isoformat()
        elif answer == "gone":
            if status in queue.KNOWN:                    # the days it was right count anew, or one good answer would make it known again
                held = tel.get("held") or main._held_before(stage, case_id) or {"days": [], "last": None}
                status, was["held"], tel["held"] = "shaky", held, {"days": [], "last": held["last"]}
            if not queue.is_due(was, now):               # what has waited longer keeps its place in front
                due = now.isoformat()
        elif answer not in SORTS:
            raise HTTPException(422, "answer: known, rusty or gone")
        main.con.execute("UPDATE case_state SET status=?, due=?, telemetry=?, updated=? WHERE stage=? AND case_id=?", (status, due, json.dumps(tel), now.isoformat(), stage, case_id))
    return {"was": was, "status": status, "due": due}
