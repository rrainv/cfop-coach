"""The last-layer cases of real solves: which OLL and PLL came up, and how they went.

You say it after a solve; the app cannot see your cube. It is kept in the solve ({"met": {"oll": {"case": "33", "how": "think"}}}),
so it goes with it into the trash, a backup and another computer. How it went counts as a review of a case you have started.

app.main is imported inside the functions, because app.main includes this router."""
from __future__ import annotations

import json
from datetime import datetime, timedelta

from fastapi import APIRouter, Body, HTTPException

router = APIRouter(prefix="/api/met")
EVENTS = {"3x3": "", "3x3-oh": "oh"}                 # whose cases are reviewed: your 3x3 ones, or those for one hand
HOW = {"fine": 3, "think": 2, "wrong": 1}            # the rating it is worth
SKIP = "skip"

# (profile, solve, when it was, its time, stage) -> (case, its schedule before the review, the schedule after it, the review itself,
# whether it had a milestone). As long as nothing else was reviewed, a changed answer takes the first one back. Another alg or
# comfort for the case is no review. Joining the data of another computer gives solves and reviews new numbers: hence the rest of them.
_undo: dict[tuple, tuple] = {}


PLAN = ("status", "fsrs_json", "lapses", "reps", "due", "telemetry", "updated")


def _row(con, case: tuple):
    r = con.execute(f"SELECT {','.join(PLAN)} FROM case_state WHERE stage=? AND case_id=?", case).fetchone()
    return tuple(r) if r else None


def _last(con, case: tuple):
    r = con.execute("SELECT * FROM review_log WHERE stage=? AND case_id=? ORDER BY id DESC LIMIT 1", case).fetchone()
    return tuple(r) if r else None


def _due(con, case: tuple) -> str | None:
    return con.execute("SELECT due FROM case_state WHERE stage=? AND case_id=?", case).fetchone()["due"]


def _milestone(con, case: tuple) -> bool:
    return con.execute("SELECT 1 FROM milestones WHERE stage=? AND case_id=?", case).fetchone() is not None


def _take_back(con, at: tuple) -> bool:
    """Whether the review that came from this solve is gone, or there was none in the first place."""
    case, before, after, log, had = _undo[at]
    now = _row(con, case)
    if now is None or now[:-1] != after[:-1] or _last(con, case) != log:
        return False                                  # reviewed again since: that review stands on this one
    con.execute(f"UPDATE case_state SET {','.join(f'{k}=?' for k in PLAN)} WHERE stage=? AND case_id=?", (*before, *case))
    con.execute("DELETE FROM review_log WHERE id=?", (log[0],))
    if not had:
        con.execute("DELETE FROM milestones WHERE stage=? AND case_id=?", case)
    del _undo[at]
    return True


def count_review(main, case: tuple, how: str, **times) -> None:
    """A review that comes from a solve or an exam (exam_api.py), of a case you have started."""
    con, planned = main.con, _due(main.con, case)
    main.review({"stage": case[0], "case_id": case[1], "rating": HOW[how], **times})
    if how == "fine":                                 # a real solve is the best proof there is: never sooner than planned, nor today again
        due = max([datetime.fromisoformat(x) for x in (planned, _due(con, case)) if x] + [main._now() + timedelta(days=1)])
        con.execute("UPDATE case_state SET due=? WHERE stage=? AND case_id=?", (due.isoformat(), *case))
    else:                                             # wrong, or known but not at sight: it is worth a look today
        con.execute("UPDATE case_state SET due=? WHERE stage=? AND case_id=?", (main._now().isoformat(), *case))


def _review(main, at: tuple, case: tuple, how: str) -> None:
    con, before, had = main.con, _row(main.con, case), _milestone(main.con, case)
    count_review(main, case, how)
    _undo[at] = (case, before, _row(con, case), _last(con, case), had)
    while len(_undo) > 200:
        del _undo[next(iter(_undo))]


@router.put("/{sid}")
def met(sid: int, body: dict = Body(...)):
    """body: {stage: oll | pll, case: id, "skip" or null to take it off, how?: fine | think | wrong,
    auto?: worked out from the moves you typed, so it never replaces what you picked}."""
    from app import main
    stage, case, how = body.get("stage"), body.get("case"), body.get("how")
    if stage not in ("oll", "pll"):
        raise HTTPException(422, "stage is oll or pll")
    if case is not None and case != SKIP and f"{stage}:{case}" not in main.CASES:
        raise HTTPException(404, "no such case")
    if how is not None and (how not in HOW or case in (None, SKIP)):
        raise HTTPException(422, "how is fine, think or wrong, and needs a case")
    con = main.con
    with con.as_one():
        r = con.execute("SELECT event,extra,ts,time_ms FROM solves WHERE id=?", (sid,)).fetchone()
        if not r:
            raise HTTPException(404, "no such solve")
        if r["event"] not in EVENTS:
            raise HTTPException(422, "Only a whole 3x3 solve has these cases.")
        extra, at = json.loads(r["extra"]), (con.version()[0], sid, r["ts"], r["time_ms"], stage)       # the first number changes with the profile
        kept = {k: v for k, v in (extra.get("met") or {}).items() if k != stage}
        was = (extra.get("met") or {}).get(stage) or {}
        target = (EVENTS[r["event"]], f"{stage}-{case}".lower()) if EVENTS[r["event"]] else (stage, str(case))
        counted = None                               # stays None when nothing was said about how it went
        if (was.get("case") != case or was.get("how") != how) and not (body.get("auto") and was.get("case")):
            # the answer of before is taken back; when that is no longer possible, a second one would count the solve twice
            free = _take_back(con, at) if at in _undo else not was.get("counted")
            if how:
                row = con.execute("SELECT status FROM case_state WHERE stage=? AND case_id=?", target).fetchone()
                started = row is not None and row["status"] not in ("unseen", "suspended")
                counted = free and started
                if counted:
                    _review(main, at, target, how)
            if case is None and not free:
                kept[stage] = {"counted": True}              # its review stands, so another pick must not bring a second one
            if case is not None:
                kept[stage] = {"case": str(case), **({"how": how} if how else {}), **({"counted": True} if counted or not free else {})}
            extra = {k: v for k, v in extra.items() if k != "met"} | ({"met": kept} if kept else {})
            con.execute("UPDATE solves SET extra=? WHERE id=?", (json.dumps(extra), sid))
    return {"met": extra.get("met") or {}, "counted": counted, "state": main._state_of(*target) if case not in (None, SKIP) else None}


@router.get("")
def seen(event: str = "3x3"):
    """How often each case came up in the solves you named it for, the hardest first."""
    from app import main
    out: dict = {"solves": 0, "oll": {}, "pll": {}}
    for r in main.con.execute("SELECT json_extract(extra,'$.met') met FROM solves WHERE event=? AND session!='warm-up' AND json_extract(extra,'$.met') IS NOT NULL ORDER BY id", (event,)):
        found = json.loads(r["met"])
        if not isinstance(found, dict):
            continue
        out["solves"] += any(isinstance(x, dict) and x.get("case") for x in found.values())
        for stage in ("oll", "pll"):
            x = found.get(stage)
            if not isinstance(x, dict) or x.get("case") != SKIP and f"{stage}:{x.get('case')}" not in main.CASES:
                continue
            row = out[stage].setdefault(x["case"], {"case": x["case"], "times": 0, **dict.fromkeys(HOW, 0)})
            row["times"] += 1
            if x.get("how") in HOW:
                row[x["how"]] += 1
    for stage in ("oll", "pll"):
        out[stage] = sorted(out[stage].values(), key=lambda x: (x["case"] == SKIP, -2 * x["wrong"] - x["think"], -x["times"]))
    return out
