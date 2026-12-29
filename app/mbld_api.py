"""Addresses of multi-blind. The open attempt is one settings row; a finished one is a row in ``solves``."""
from __future__ import annotations

import json
import time

from fastapi import APIRouter, Body, HTTPException

from . import mbld

KEY = "mbld_current"
PHASES = ("ready", "memo", "solve", "marking")
MOST = 100


def make_router(con, scramble, now, clock=time.time) -> APIRouter:
    """``con``: the database. ``scramble``: a function giving one 3BLD scramble. ``now``: the time as a datetime."""
    api = APIRouter()
    epoch = lambda: int(clock() * 1000)

    def load():
        r = con.execute("SELECT value FROM settings WHERE key=?", (KEY,)).fetchone()
        return json.loads(r["value"]) if r else None

    def save(a):
        con.execute("INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", (KEY, json.dumps(a)))
        con.commit()

    def seen(a):
        """The attempt with the time that has passed; the clock runs on while the app is shut, and stops at the limit."""
        passed = 0 if a["started"] is None else max(0, epoch() - a["started"])
        if a["phase"] in ("memo", "solve") and passed >= a["limit_ms"]:
            a.update(phase="marking", stopped_ms=a["limit_ms"])
            save(a)
        return {**a, "elapsed_ms": a["stopped_ms"] if a["stopped_ms"] is not None else passed}

    def open_attempt():
        a = load()
        if not a:
            raise HTTPException(404, "no attempt is open")
        return a

    def ms(v, limit):
        if isinstance(v, bool) or not isinstance(v, (int, float)) or not 0 <= v <= limit + 1000:
            raise HTTPException(422, "a time is a number of milliseconds inside the limit")
        return int(v)

    @api.get("/api/mbld/current")
    def current():
        with con:
            a = load()
            return {"attempt": seen(a) if a else None}

    @api.put("/api/mbld/current")
    def put_current(body: dict = Body(...)):
        if "count" in body:
            n = body["count"]
            if type(n) is not int or not 2 <= n <= MOST:
                raise HTTPException(422, f"choose from 2 to {MOST} cubes")
            a = {"phase": "ready", "started": None, "stopped_ms": None, "limit_ms": mbld.limit_ms(n), "at": 0, "mark_ms": 0,
                 "cubes": [{"scramble": scramble(), "memo_ms": 0, "exec_ms": 0, "done": False, "ok": None, "plus2": False} for _ in range(n)]}
            with con:                                      # the scrambles are made before, so that nobody waits for them
                if load():
                    raise HTTPException(409, "an attempt is already open")
                save(a)
                return {"attempt": seen(a)}
        with con:                                          # read, change and write as one step: a finish in between would be undone
            return change(body)

    def change(body):
        a = seen(open_attempt())
        del a["elapsed_ms"]
        phase = body.get("phase", a["phase"])
        if phase not in PHASES or a["phase"] == "marking" and phase != "marking" or a["phase"] != "ready" and phase == "ready":
            raise HTTPException(409, "the attempt cannot go back to that")
        if a["started"] is None and phase != "ready":
            a["started"] = epoch()
        at = body.get("at", a["at"])
        if type(at) is not int or not 0 <= at < len(a["cubes"]):
            raise HTTPException(422, "no such cube")
        a["at"] = at
        if "mark_ms" in body:
            a["mark_ms"] = ms(body["mark_ms"], a["limit_ms"])
        given = body.get("cubes")
        if given is not None:
            if not isinstance(given, list) or len(given) != len(a["cubes"]) or not all(isinstance(c, dict) for c in given):
                raise HTTPException(422, "one entry for each cube")
            for mine, c in zip(a["cubes"], given):           # the scrambles stay the server's
                for k in ("memo_ms", "exec_ms"):
                    if k in c:
                        mine[k] = ms(c[k], a["limit_ms"])
                for k, allowed in (("done", (True, False)), ("plus2", (True, False)), ("ok", (True, False, None))):
                    if k in c:
                        if not any(c[k] is x for x in allowed):
                            raise HTTPException(422, f"{k} is true or false")
                        mine[k] = c[k]
        if phase == "marking" and a["stopped_ms"] is None:
            passed = 0 if a["started"] is None else max(0, epoch() - a["started"])
            stopped = body.get("stopped_ms", passed)
            a["stopped_ms"] = min(ms(stopped, a["limit_ms"]), a["limit_ms"])
        a["phase"] = phase
        save(a)
        return {"attempt": seen(a)}

    @api.delete("/api/mbld/current")
    def drop_current():
        con.execute("DELETE FROM settings WHERE key=?", (KEY,))
        con.commit()
        return {"attempt": None}

    @api.post("/api/mbld/finish")
    def finish():
        with con:
            a = open_attempt()
            if a["phase"] != "marking" or any(c["ok"] is None for c in a["cubes"]):
                raise HTTPException(409, "stop the clock and mark every cube first")
            r = mbld.result(a["cubes"], a["stopped_ms"])
            keep = [{k: c[k] for k in ("scramble", "ok", "plus2", "memo_ms", "exec_ms")} for c in a["cubes"]]
            extra = {"attempted": r["attempted"], "solved": r["solved"], "points": r["points"], "limit_ms": r["limit_ms"], "raw_ms": a["stopped_ms"], "cubes": keep}
            cur = con.execute("INSERT INTO solves(event,session,scramble,time_ms,penalty,splits,extra,ts) VALUES('mbld','main',NULL,?,?,'[]',?,?)",
                              (r["time_ms"], "DNF" if r["dnf"] else "", json.dumps(extra), now().isoformat()))
            sid = cur.lastrowid
            con.execute("DELETE FROM settings WHERE key=?", (KEY,))
        return {"id": sid, **r}

    @api.get("/api/mbld/results")
    def results():
        out = []
        for row in con.execute("SELECT id,time_ms,penalty,extra,ts FROM solves WHERE event='mbld' ORDER BY id DESC"):
            e = json.loads(row["extra"])
            cubes = e.get("cubes")
            if not isinstance(cubes, list) or len(cubes) < 2:        # a time from elsewhere has no cubes
                continue
            r = mbld.result(cubes, e.get("raw_ms", row["time_ms"]))
            r["dnf"] = r["dnf"] or row["penalty"] == "DNF"
            out.append({"id": row["id"], "ts": row["ts"], **r, "raw_ms": min(e.get("raw_ms", row["time_ms"]), r["limit_ms"]), "cubes": cubes})
        ranked = sorted((r for r in out if not r["dnf"]), key=mbld.rank_key)
        return {"results": out, "best": ranked[0]["id"] if ranked else None}

    return api
