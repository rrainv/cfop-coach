"""The practice calendar: for every day of a month, how many minutes and what they were made of.

app.main is imported inside the functions, because app.main includes this router."""
from __future__ import annotations

import math
import re
from datetime import date, datetime, timedelta, timezone

from fastapi import APIRouter, HTTPException

router = APIRouter()
MOST = 600_000                                   # one entry counts 10 minutes at most: a clock left running would lie
LONG = {"3bld", "4bld", "5bld", "fmc", "mbld"}   # solves that really can take longer
LONG_MOST = 3_600_000
SAME = 10                                        # seconds between two rows that one answer wrote

# The same work is often written twice, and is counted once:
# - app.main.coach_attempt writes a drill and then a review of the same case with the same time: the drill is left out.
# - app.exam_api writes a review for each case and then one round with the time of them all: the round adds only what
#   its reviews do not already hold (the cases that went wrong or were never started).
# - a review from a real solve (app.met_api) has no time, so the solve's time is not counted twice.
# - the ms of a 'look' or 'speed' round is the usual time of one try (a median), so the round is that times its tries.


def _local(ts) -> datetime | None:
    """The moment on your own calendar; None for what cannot be read. A time without a zone is UTC."""
    try:
        d = datetime.fromisoformat(ts.replace("Z", "+00:00"))
        return (d if d.tzinfo else d.replace(tzinfo=timezone.utc)).astimezone()
    except (AttributeError, TypeError, ValueError, OverflowError, OSError):
        return None


def _ms(value, most: float = MOST) -> float:
    return min(value, most) if isinstance(value, (int, float)) and math.isfinite(value) and value > 0 else 0


def _near(rows: list, key, when: datetime) -> list:
    """The reviews of this key written just before or after `when`."""
    return [r for r in rows if r["key"] == key and abs((r["when"] - when).total_seconds()) <= SAME]


def _month(con, first: date, after: date) -> dict:
    """{day: {ms, solves, reviews, exercises, events}} for the days from `first` up to `after`."""
    span = ((first - timedelta(days=1)).isoformat(), (after + timedelta(days=2)).isoformat())     # a day more on each side for time zones

    def read(table: str, columns: str) -> list:
        out = []
        for r in con.execute(f"SELECT {columns},ts FROM {table} WHERE ts>=? AND ts<? ORDER BY ts, id", span):
            if when := _local(r["ts"]):
                out.append({**dict(r), "when": when})
        return out

    days: dict = {}

    def add(row: dict, what: str, ms: float) -> None:
        day = row["when"].date()
        if first <= day < after:
            d = days.setdefault(day, {"ms": 0, "solves": 0, "reviews": 0, "exercises": 0, "events": {}})
            d["ms"] += ms
            d[what] += 1
            if what == "solves":
                d["events"][row["event"]] = d["events"].get(row["event"], 0) + 1

    for r in read("solves", "event,time_ms"):
        add(r, "solves", _ms(r["time_ms"], LONG_MOST if r["event"] in LONG else MOST))
    reviews = read("review_log", "stage,case_id,total_ms,exec_ms,recog_ms")
    for r in reviews:
        took = r["total_ms"] if r["total_ms"] is not None else (r["exec_ms"] or 0) + (r["recog_ms"] or 0)
        r["key"], r["ms"] = (r["stage"], r["case_id"]), _ms(took)
        add(r, "reviews", r["ms"])
    by_stage: dict = {}
    for r in reviews:
        by_stage.setdefault(r["stage"], []).append(r)
    for r in read("drills", "skill,case_id,time_ms"):
        if not _near(by_stage.get(r["skill"], []), (r["skill"], r["case_id"]), r["when"]):
            add(r, "exercises", _ms(r["time_ms"]))
    used: set = set()
    for r in read("rounds", "kind,stage,tries,ms"):
        ms = r["ms"] if isinstance(r["ms"], (int, float)) else 0
        if r["kind"] in ("look", "speed"):
            ms *= r["tries"]
        elif r["kind"] == "exam":
            mine = [x for x in by_stage.get(r["stage"], []) if id(x) not in used and 0 <= (r["when"] - x["when"]).total_seconds() <= SAME]
            used.update(map(id, mine))
            ms -= sum(x["ms"] for x in mine)
        add(r, "exercises", _ms(ms))
    for r in read("tries", "ms"):
        add(r, "exercises", _ms(r["ms"]))
    return days


def _oldest(con) -> str | None:
    found = []
    for table in ("solves", "review_log", "rounds", "drills", "tries"):
        r = con.execute(f"SELECT MIN(ts) t FROM {table} WHERE ts GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-*'").fetchone()
        if when := _local(r["t"]):
            found.append(when.strftime("%Y-%m"))
    return min(found, default=None)


@router.get("/api/calendar")
def calendar(month: str = ""):
    from app import main
    month = month or datetime.now().astimezone().strftime("%Y-%m")
    if not re.fullmatch(r"(19[7-9]\d|2\d{3})-(0[1-9]|1[0-2])", month):
        raise HTTPException(422, "month is YYYY-MM")
    first = date(int(month[:4]), int(month[5:]), 1)
    after = (first + timedelta(days=32)).replace(day=1)
    with main.con:                                            # the parts of the answer agree with each other
        days, oldest = _month(main.con, first, after), _oldest(main.con)
    return {"month": month, "first": oldest, "days_practised": len(days), "total_minutes": round(sum(d["ms"] for d in days.values()) / 60000),
            "days": [{"day": k.isoformat(), "minutes": round(d["ms"] / 60000), **{n: d[n] for n in ("solves", "reviews", "exercises", "events")}}
                     for k, d in sorted(days.items())]}
