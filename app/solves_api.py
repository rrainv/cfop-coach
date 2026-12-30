"""The page with all solves of a session, and the tools for sessions.

A session is only a name its solves carry. Its note and goal time are kept in the settings table, under one key a
session, so the backup has them. Every change is one transaction.

app.main is imported inside the functions that need the database, because app.main includes this router."""
from __future__ import annotations

import csv
import io
import json
import math
from datetime import datetime, timezone
from urllib.parse import quote

from fastapi import APIRouter, Body, HTTPException
from fastapi.responses import Response

from app import stats as st
from app.fast import answer

router = APIRouter(prefix="/api/solve-list")
PENALTIES = ("", "+2", "DNF")
NAME_MOST, NOTE_MOST, SESSION_NOTE_MOST, PAGE_MOST = 40, 2000, 20000, 500
COLUMNS = ("id", "event", "session", "scramble", "time_ms", "penalty", "splits", "extra", "note", "ts")
LISTED = "id IN (SELECT value FROM json_each(?))"          # any number of ids in one statement


def _con():
    from app import main
    return main.con


# ---------------- reading ----------------
def _light(event: str, session: str) -> list:
    """What the list, the filters and the averages need, in the order of the session (the order of saving)."""
    return _con().execute("SELECT id,time_ms,penalty,ts,note FROM solves WHERE event=? AND session=? ORDER BY id",
                          (event, session)).fetchall()


def _effective(rows) -> list:
    return [st.effective(r["time_ms"], r["penalty"]) for r in rows]


def _instant(text: str) -> datetime | None:
    try:
        d = datetime.fromisoformat(text.replace("Z", "+00:00"))
    except (AttributeError, ValueError):
        return None
    return d if d.tzinfo else d.replace(tzinfo=timezone.utc)


def _filtered(rows, eff, penalty="all", text="", since="", until="", under=None, over=None, first=None, last=None) -> list[int]:
    """The places (from 0) of the solves that pass. under and over go by the time with its +2; a DNF has no time."""
    want = {"all": None, "ok": "", "+2": "+2", "dnf": "DNF"}
    if penalty not in want:
        raise HTTPException(422, "penalty: all, ok, +2 or dnf")
    a, b = _instant(since) if since else None, _instant(until) if until else None
    if since and not a or until and not b:
        raise HTTPException(422, "a date I cannot read")
    needle, out = text.casefold(), []
    for i, r in enumerate(rows):
        if want[penalty] is not None and r["penalty"] != want[penalty]:
            continue
        if needle and needle not in (r["note"] or "").casefold():
            continue
        if under is not None and (eff[i] is None or eff[i] >= under) or over is not None and (eff[i] is None or eff[i] <= over):
            continue
        if first is not None and r["id"] < first or last is not None and r["id"] > last:
            continue
        if a or b:
            when = _instant(r["ts"])
            if not when or a and when < a or b and when >= b:
                continue
        out.append(i)
    return out


def _full(ids: list[int]) -> dict:
    found = {}
    for r in _con().execute(f"SELECT * FROM solves WHERE {LISTED}", (json.dumps(ids),)):
        d = dict(r)
        d["splits"], d["extra"] = json.loads(d["splits"]), json.loads(d["extra"])
        found[d["id"]] = d
    return found


def _key(event: str, session: str) -> str:
    return "session:" + json.dumps([event, session])


def _info(event: str, session: str) -> dict:
    r = _con().execute("SELECT value FROM settings WHERE key=?", (_key(event, session),)).fetchone()
    d = json.loads(r["value"]) if r else {}
    return {"note": d.get("note", ""), "goal_ms": d.get("goal_ms")}


def _keep_info(event: str, session: str, info: dict) -> None:
    if info.get("note") or info.get("goal_ms"):
        _con().execute("INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
                       (_key(event, session), json.dumps({"note": info.get("note", ""), "goal_ms": info.get("goal_ms")})))
    else:
        _con().execute("DELETE FROM settings WHERE key=?", (_key(event, session),))


def _sessions(event: str) -> list[dict]:
    rows = _con().execute("SELECT session, COUNT(*) n, MAX(id) last FROM solves WHERE event=? GROUP BY session ORDER BY last DESC", (event,)).fetchall()
    return [{"name": r["session"], "count": r["n"]} for r in rows]


@router.get("")
def solve_list(event: str, session: str = "main", page: int = 0, size: int = 100, penalty: str = "all", text: str = "",
               since: str = "", until: str = "", under: float | None = None, over: float | None = None,
               first: int | None = None, last: int | None = None):
    """One page, newest first, with each solve's number in the session and the ao5 and ao12 that ended at it."""
    with _con():                                                      # the parts of the answer agree with each other
        rows = _light(event, session)
        eff = _effective(rows)
        places = _filtered(rows, eff, penalty, text, since, until, under, over, first, last)
        size = max(1, min(size, PAGE_MOST))
        pages = max(1, math.ceil(len(places) / size))
        page = max(0, min(page, pages - 1))
        end = len(places) - page * size
        shown = places[max(0, end - size):end][::-1]
        full = _full([rows[i]["id"] for i in shown])
        info, sessions = _info(event, session), _sessions(event)
    out = [{**full[rows[i]["id"]], "number": i + 1,
            **{f"ao{n}": st.ao(eff[i - n + 1:i + 1]) if i >= n - 1 else None for n in (5, 12)}} for i in shown]
    goal = info["goal_ms"]
    return {"total": len(rows), "matching": len(places), "page": page, "pages": pages, "rows": out, "sessions": sessions, "info": info,
            "dnf": sum(v is None for v in eff), "under_goal": sum(v is not None and v < goal for v in eff) if goal else None}


@router.get("/ids")
def matching_ids(event: str, session: str = "main", penalty: str = "all", text: str = "", since: str = "", until: str = "",
                 under: float | None = None, over: float | None = None, first: int | None = None, last: int | None = None):
    """Every solve that passes the filters, to mark them all."""
    rows = _light(event, session)
    return {"ids": [rows[i]["id"] for i in _filtered(rows, _effective(rows), penalty, text, since, until, under, over, first, last)]}


RECORDS = (("single", 1), ("mo3", 3), ("ao5", 5), ("ao12", 12), ("ao25", 25), ("ao50", 50), ("ao100", 100), ("ao1000", 1000))


@router.get("/records")
def records(event: str, session: str = "main"):
    """The best single, mo3 and each average, when each was set and the first and last solve it is made of."""
    return answer("records", lambda: _records(event, session), (_con().version(), event, session))


def _records(event: str, session: str) -> dict:
    rows = _light(event, session)
    eff = _effective(rows)
    out = {}
    for name, n in RECORDS:
        best = st.best_window(eff, n)
        if best is None:
            out[name] = None
            continue
        part = eff[best - n + 1:best + 1]
        out[name] = {"value": st.mean(part) if n <= 3 else st.ao(part), "ts": rows[best]["ts"], "number": best + 1,
                     "first": rows[best - n + 1]["id"], "last": rows[best]["id"]}
    return out


# ---------------- solves ----------------
def _ids(body: dict) -> list[int]:
    ids = body.get("ids")
    if not isinstance(ids, list) or not ids or not all(type(i) is int and 0 < i < 2 ** 62 for i in ids):
        raise HTTPException(422, "ids: a list of solves")
    return sorted(set(ids))


def keep_dnf(time_ms: float, penalty) -> None:
    """A DNF that came without a time is stored as 0. Any other penalty would make it the best solve there is."""
    if time_ms <= 0 and penalty is not None and penalty != "DNF":
        raise HTTPException(422, "This solve has no time, so it stays a DNF.")


@router.patch("/solve/{sid}")
def edit_solve(sid: int, body: dict = Body(...)):
    """Penalty and comment. Unlike PATCH /api/solves it does not work out the statistics of the whole session."""
    penalty, note = body.get("penalty"), body.get("note")
    if penalty is not None and penalty not in PENALTIES:
        raise HTTPException(422, "penalty '', '+2' or 'DNF'")
    if note is not None and (not isinstance(note, str) or len(note) > NOTE_MOST):
        raise HTTPException(422, f"a note is text of at most {NOTE_MOST} characters")
    con = _con()
    with con:
        r = con.execute("SELECT time_ms FROM solves WHERE id=?", (sid,)).fetchone()
        if r:
            keep_dnf(r["time_ms"], penalty)
        if not con.execute("UPDATE solves SET penalty=COALESCE(?,penalty), note=COALESCE(?,note) WHERE id=?", (penalty, note, sid)).rowcount:
            raise HTTPException(404, "no such solve")
    return {"ok": True}


@router.post("/delete")
def delete_solves(body: dict = Body(...)):
    """Takes the solves out and hands them back whole, so that the page can put them back."""
    ids, con = json.dumps(_ids(body)), _con()
    with con:
        gone = [dict(r) for r in con.execute(f"SELECT * FROM solves WHERE {LISTED} ORDER BY id", (ids,))]
        con.execute(f"DELETE FROM solves WHERE {LISTED}", (ids,))
    return {"deleted": gone}


def _fits(r) -> bool:
    if not (isinstance(r, dict) and set(r) == set(COLUMNS) and type(r["id"]) is int and 0 < r["id"] < 2 ** 62):
        return False
    if not all(isinstance(r[k], str) for k in ("event", "session", "penalty", "splits", "extra")) or r["penalty"] not in PENALTIES:
        return False
    if not all(r[k] is None or isinstance(r[k], str) for k in ("scramble", "note", "ts")):
        return False
    t = r["time_ms"]
    if type(t) not in (int, float) or not 0 <= t < 1e15:
        return False
    try:
        return isinstance(json.loads(r["splits"]), list) and isinstance(json.loads(r["extra"]), dict)
    except ValueError:
        return False


@router.post("/restore")
def restore_solves(body: dict = Body(...)):
    """Puts deleted solves back as they were, in their old places."""
    rows, con = body.get("rows"), _con()
    if not isinstance(rows, list) or not all(_fits(r) for r in rows):
        raise HTTPException(422, "rows: solves as they were deleted")
    put = 0
    with con:
        for r in rows:
            there = con.execute("SELECT * FROM solves WHERE id=?", (r["id"],)).fetchone()
            if there and dict(there) == r:
                continue                                                # pressed twice
            cols = [c for c in COLUMNS if not (there and c == "id")]      # a restored backup may have taken the number
            con.execute(f"INSERT INTO solves({','.join(cols)}) VALUES({','.join('?' * len(cols))})", [r[c] for c in cols])
            put += 1
    return {"restored": put}


# ---------------- sessions ----------------
def _text(body: dict, key: str) -> str:
    v = body.get(key)
    if not isinstance(v, str) or not v:
        raise HTTPException(422, f"{key}: text")
    return v


def _new_name(body: dict, key: str) -> str:
    v = _text(body, key).strip()
    if not v or len(v) > NAME_MOST:
        raise HTTPException(422, f"A session name has 1 to {NAME_MOST} characters.")
    return v


def _taken(event: str, session: str) -> bool:
    """A session is there while it has solves. The note of an emptied one does not keep the name."""
    return bool(_con().execute("SELECT 1 FROM solves WHERE event=? AND session=? LIMIT 1", (event, session)).fetchone())


def _used(event: str, session: str) -> bool:
    return bool(_con().execute("SELECT 1 FROM solves WHERE event=? AND session=? LIMIT 1", (event, session)).fetchone()
                or _con().execute("SELECT 1 FROM settings WHERE key=?", (_key(event, session),)).fetchone())


@router.post("/move")
def move(body: dict = Body(...)):
    """The marked solves go to another session of the same event. Only the session name of each changes."""
    ids, con = _ids(body), _con()
    to = body.get("session")
    with con:
        if not (isinstance(to, str) and to and _used_anywhere(to)):       # an imported name may be longer than a new one
            to = _new_name(body, "session")
        n = con.execute(f"UPDATE solves SET session=? WHERE {LISTED}", (to, json.dumps(ids))).rowcount
        if n != len(ids):
            raise HTTPException(404, "Some of those solves are no longer there. Nothing was moved.")
    return {"moved": n, "session": to}


def _used_anywhere(session: str) -> bool:
    return bool(_con().execute("SELECT 1 FROM solves WHERE session=? LIMIT 1", (session,)).fetchone())


@router.post("/rename")
def rename(body: dict = Body(...)):
    event, old, new, con = _text(body, "event"), _text(body, "session"), _new_name(body, "name"), _con()
    with con:
        if new != old:
            if _taken(event, new):
                raise HTTPException(409, "There is a session with that name. Use Merge to put the two together.")
            info, left = _info(event, old), _info(event, new)          # left: from a session that has no solves any more
            info = {"note": "\n".join(x for x in (left["note"], info["note"]) if x)[:SESSION_NOTE_MOST], "goal_ms": info["goal_ms"] or left["goal_ms"]}
            con.execute("UPDATE solves SET session=? WHERE event=? AND session=?", (new, event, old))
            _keep_info(event, new, info)
            _keep_info(event, old, {})
    return {"session": new}


@router.post("/merge")
def merge(body: dict = Body(...)):
    """All solves of one session go into another. Notes are both kept; the goal of the target stays if it has one."""
    event, old, into, con = _text(body, "event"), _text(body, "session"), _text(body, "into"), _con()
    if old == into:
        raise HTTPException(422, "Choose another session to merge into.")
    with con:
        if not _used(event, into) and into != "main":
            raise HTTPException(404, "There is no such session.")
        a, b = _info(event, old), _info(event, into)
        n = con.execute("UPDATE solves SET session=? WHERE event=? AND session=?", (into, event, old)).rowcount
        note = "\n".join(x for x in (b["note"], f"From {old}: {a['note']}" if a["note"] else "") if x)
        _keep_info(event, into, {"note": note, "goal_ms": b["goal_ms"] or a["goal_ms"]})
        _keep_info(event, old, {})
    return {"moved": n, "session": into}


@router.post("/split")
def split(body: dict = Body(...)):
    """This solve and every later one of its session go to a new session, which takes the same goal."""
    event, old, new, con = _text(body, "event"), _text(body, "session"), _new_name(body, "name"), _con()
    start = body.get("from_id")
    with con:
        if type(start) is not int or not con.execute("SELECT 1 FROM solves WHERE id=? AND event=? AND session=?", (start, event, old)).fetchone():
            raise HTTPException(404, "That solve is no longer in this session.")
        if _taken(event, new):
            raise HTTPException(409, "There is a session with that name. Choose a new one.")
        n = con.execute("UPDATE solves SET session=? WHERE event=? AND session=? AND id>=?", (new, event, old, start)).rowcount
        _keep_info(event, new, {"note": _info(event, new)["note"], "goal_ms": _info(event, old)["goal_ms"]})
    return {"moved": n, "session": new}


@router.put("/info")
def put_info(body: dict = Body(...)):
    """The note and the goal time of a session. What is left out stays as it was."""
    event, session, con = _text(body, "event"), _text(body, "session"), _con()
    note, goal = body.get("note"), body.get("goal_ms")
    if "note" in body and (not isinstance(note, str) or len(note) > SESSION_NOTE_MOST):
        raise HTTPException(422, f"a note is text of at most {SESSION_NOTE_MOST} characters")
    if goal is not None and (type(goal) not in (int, float) or not 0 < goal < 1e9):
        raise HTTPException(422, "a goal time is a time above zero")
    with con:
        info = _info(event, session)
        info.update({k: body[k] for k in ("note", "goal_ms") if k in body})
        _keep_info(event, session, info)
    return info


# ---------------- export ----------------
def _cell(v):
    """A spreadsheet must not run text from a solve as a formula."""
    return "'" + v if isinstance(v, str) and v.startswith(("=", "+", "-", "@", "\t", "\r")) else v


def _date(ts: str) -> str:
    """Your own time of day, in the form a spreadsheet reads as a date."""
    d = _instant(ts) if ts else None
    try:
        return d.astimezone().strftime("%Y-%m-%d %H:%M:%S") if d else ts or ""
    except (OverflowError, OSError, ValueError):
        return ts

def _fmt(ms) -> str:
    """As web/timer.js writes a time."""
    if ms is None:
        return "DNF"
    s = math.floor(ms / 10 + 0.5) / 100
    return f"{s:.2f}" if s < 60 else f"{int(s // 60)}:{s % 60:05.2f}"


def _shown(time_ms: float, penalty: str) -> str:
    if penalty == "DNF":
        return f"DNF({_fmt(time_ms)})" if time_ms > 0 else "DNF"
    return _fmt(st.effective(time_ms, penalty)) + ("+" if penalty == "+2" else "")


@router.get("/export")
def export(event: str, session: str = "main", kind: str = "csv"):
    if kind not in ("csv", "txt"):
        raise HTTPException(422, "kind: csv or txt")
    rows = _con().execute("SELECT scramble,time_ms,penalty,note,ts FROM solves WHERE event=? AND session=? ORDER BY id", (event, session)).fetchall()
    out = io.StringIO()
    if kind == "csv":
        eff = _effective(rows)
        ao = {n: st.rolling(eff, n) for n in (5, 12)}
        w = csv.writer(out)
        w.writerow(["number", "time", "time_ms", "penalty", "ao5", "ao12", "date", "scramble", "comment"])
        for i, r in enumerate(rows):
            w.writerow([_cell(v) for v in (i + 1, _shown(r["time_ms"], r["penalty"]), r["time_ms"] if r["time_ms"] > 0 else "", r["penalty"],
                        *["" if i < n - 1 else _fmt(ao[n][i]) for n in (5, 12)], _date(r["ts"]), r["scramble"] or "", r["note"] or "")])
    else:                                                               # the importer reads this form back
        for i, r in enumerate(rows):
            note = " ".join((r["note"] or "").split())
            scramble = " ".join((r["scramble"] or "").split())
            out.write(f"{i + 1}. {_shown(r['time_ms'], r['penalty'])}{f'[{note}]' if note else ''}   {scramble}".rstrip() + "\r\n")
    plain = "".join(c if c.isascii() and (c.isalnum() or c in "-_") else "_" for c in f"{event}-{session}")
    name = quote(f"{event}-{session}.{kind}", safe="")
    body = out.getvalue().encode("utf-8-sig" if kind == "csv" else "utf-8")       # the mark lets Excel read accents
    return Response(body, media_type="text/csv; charset=utf-8" if kind == "csv" else "text/plain; charset=utf-8",
                    headers={"content-disposition": f"attachment; filename=\"{plain}.{kind}\"; filename*=UTF-8''{name}"})
