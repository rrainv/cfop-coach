"""A summary of some weeks of practice, for the text on Statistics that you can copy for a coach, a friend or yourself (web/summary.js).

Only counts and times, and nothing is stored. app.main is imported inside the functions, because app.main includes this router."""
from __future__ import annotations

import json
from datetime import datetime, timedelta
from statistics import median

from fastapi import APIRouter, HTTPException

from . import calendar_api, solves_api, steps
from . import stats as st

router = APIRouter()
WEEKS = (1, 4, 12)
FEWEST = 5                                       # solves before a time says anything
MISSED = 8                                       # cases named as missed most often
THREE = ("oll", "pll", "f2l")
NO_TIME = ("fmc", "mbld", "relay", "free")       # no times, or times of different things: only counted


def _day(ts):
    when = calendar_api._local(ts)
    return when.date() if when else None


def _times(rows: list) -> dict:
    """Of the solves of one event, oldest first."""
    values = [st.effective(r["time_ms"], r["penalty"]) for r in rows]
    good = [v for v in values if v is not st.DNF]
    sessions: dict = {}
    for r, v in zip(rows, values):
        sessions.setdefault(r["session"], []).append(v)                       # an average is made of solves of one session
    fives = [a for s in sessions.values() for a in st.rolling(s, 5) if a is not st.DNF]
    return {"solves": len(values), "done": len(good), "median": median(good) if len(good) >= FEWEST else None,
            "best": min(good, default=None), "ao5": min(fives, default=None)}


@router.get("/api/summary")
def summary(weeks: int = 4):
    if weeks not in WEEKS:
        raise HTTPException(422, "weeks is 1, 4 or 12")
    from app import main
    after = main._now().astimezone().date() + timedelta(days=1)
    first, before = after - timedelta(weeks=weeks), after - timedelta(weeks=2 * weeks)
    since = (before - timedelta(days=1)).isoformat()
    apart = solves_api.NOT_PRACTICE
    now: dict = {}
    then: dict = {}
    learned: list = []
    missed: dict = {}
    with main.con:                                                            # the parts agree with each other
        days = calendar_api._month(main.con, first, after)
        for r in main.con.execute(f"SELECT event,session,time_ms,penalty,splits,extra,ts FROM solves WHERE ts>=? AND session NOT IN ({','.join('?' * len(apart))}) ORDER BY ts,id", (since, *apart)):
            day = _day(r["ts"])
            if day and before <= day < after:
                (now if day >= first else then).setdefault(r["event"], []).append(r)
        for r in main.con.execute("SELECT stage,case_id,ts FROM milestones WHERE ts>=? ORDER BY ts", (since,)):
            if (day := _day(r["ts"])) and first <= day < after:
                learned.append((r["stage"], r["case_id"]))
        for r in main.con.execute("SELECT stage,case_id,ts FROM review_log WHERE ts>=? AND rating=1", (since,)):
            if r["stage"] in THREE and (day := _day(r["ts"])) and first <= day < after:
                key = f"{r['stage']}:{r['case_id']}"
                missed[key] = missed.get(key, 0) + 1
    events = []
    for event, rows in sorted(now.items(), key=lambda x: -len(x[1])):
        line = {"event": event, **(_times(rows) if event not in NO_TIME else {"solves": len(rows)})}
        line["before"] = _times(then[event])["median"] if event in then and event not in NO_TIME else None
        events.append(line)
    found = steps.analyse([{"time_ms": r["time_ms"], "penalty": r["penalty"], "splits": json.loads(r["splits"]), "kind": json.loads(r["extra"]).get("steps")}
                           for r in now.get("3x3", [])], most=len(now.get("3x3", [])) or 1)
    elsewhere: dict = {}
    event_of = {**{s: e for e, s in main.OTHER.items()}, "sets": "sets"}
    for stage, _ in learned:
        if stage in event_of:
            elsewhere[event_of[stage]] = elsewhere.get(event_of[stage], 0) + 1
    return {"first": first.isoformat(), "last": (after - timedelta(days=1)).isoformat(), "days": len(days), "of": weeks * 7,
            "minutes": round(sum(d["ms"] for d in days.values()) / 60000), "reviews": sum(d["reviews"] for d in days.values()),
            "events": events, "steps": [{"name": s["name"], "usual": s["usual"]} for s in found["steps"]] if found["count"] >= FEWEST else [],
            "learned": [f"{s}:{c}" for s, c in learned if s in THREE], "elsewhere": elsewhere,
            "missed": [[k, n] for k, n in sorted(missed.items(), key=lambda x: -x[1])[:MISSED]]}
