"""Multi-blind: the rules of scoring, and an attempt that is saved and finished."""
import itertools
from datetime import datetime, timezone

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app import mbld
from app.db import connect
from app.mbld_api import make_router

MIN = 60_000


def cubes(solved, tried, plus2=0):
    return [{"ok": i < solved, "plus2": i < plus2} for i in range(tried)]


def test_limits():
    assert [mbld.limit_ms(n) / MIN for n in (2, 5, 6, 7, 40)] == [20, 50, 60, 60, 60]
    with pytest.raises(ValueError):
        mbld.limit_ms(1)


@pytest.mark.parametrize("solved,tried,points,dnf", [(2, 2, 2, False), (1, 2, 0, True), (2, 4, 0, False), (2, 5, -1, True), (0, 3, -3, True)])
def test_points_and_dnf(solved, tried, points, dnf):
    r = mbld.result(cubes(solved, tried), 5 * MIN)
    assert (r["points"], r["dnf"], r["unsolved"]) == (points, dnf, tried - solved)


def test_time_limit_penalties_and_whole_seconds():
    assert mbld.result(cubes(6, 6, 2), 61 * MIN)["time_ms"] == 60 * MIN + 4000      # 60:04
    assert mbld.result(cubes(2, 2), 65_999)["time_ms"] == 65_000
    assert mbld.result([{"ok": False, "plus2": True}] * 2, 1000)["plus2"] == 0


def test_ties():
    a, b = mbld.result(cubes(4, 4), 30 * MIN), mbld.result(cubes(5, 6), 20 * MIN)        # 4 points each
    assert mbld.rank_key(b) < mbld.rank_key(a)                                          # shorter time first
    c = mbld.result(cubes(5, 6), 30 * MIN)
    assert mbld.rank_key(a) < mbld.rank_key(c)                                          # same time: fewer unsolved
    assert mbld.rank_key(a) < mbld.rank_key(mbld.result(cubes(1, 2), 1000))             # a DNF is last


def client(path, clock):
    con = connect(path)
    app = FastAPI()
    n = itertools.count()
    app.include_router(make_router(con, lambda: f"R{next(n)}", lambda: datetime.now(timezone.utc), clock))
    return TestClient(app), con


def test_an_attempt_survives_a_restart_and_is_saved(tmp_path):
    t = [1000.0]
    c, _ = client(tmp_path / "a.db", lambda: t[0])
    assert c.get("/api/mbld/current").json() == {"attempt": None}
    assert c.put("/api/mbld/current", json={"count": 1}).status_code == 422
    a = c.put("/api/mbld/current", json={"count": 2}).json()["attempt"]
    assert a["phase"] == "ready" and a["limit_ms"] == 20 * MIN and len(a["cubes"]) == 2
    assert c.put("/api/mbld/current", json={"count": 2}).status_code == 409
    c.put("/api/mbld/current", json={"phase": "memo"})
    t[0] += 90
    c.put("/api/mbld/current", json={"at": 1, "mark_ms": 90_000, "cubes": [{"memo_ms": 90_000}, {}]})
    c2, con = client(tmp_path / "a.db", lambda: t[0])                                    # restart
    a = c2.get("/api/mbld/current").json()["attempt"]
    assert (a["phase"], a["at"], a["elapsed_ms"], a["cubes"][0]["memo_ms"]) == ("memo", 1, 90_000, 90_000)
    assert c2.post("/api/mbld/finish").status_code == 409
    t[0] += 30
    c2.put("/api/mbld/current", json={"phase": "marking"})
    assert c2.put("/api/mbld/current", json={"phase": "memo"}).status_code == 409
    c2.put("/api/mbld/current", json={"cubes": [{"ok": True}, {"ok": True, "plus2": True}]})
    r = c2.post("/api/mbld/finish").json()
    assert (r["solved"], r["points"], r["time_ms"], r["dnf"]) == (2, 2, 122_000, False)
    assert c2.get("/api/mbld/current").json() == {"attempt": None}
    row = con.execute("SELECT * FROM solves").fetchone()
    assert (row["event"], row["time_ms"], row["penalty"]) == ("mbld", 122_000, "")
    res = c2.get("/api/mbld/results").json()
    assert res["best"] == r["id"] and res["results"][0]["cubes"][0]["scramble"] == "R0"


def test_the_clock_stops_at_the_limit_also_while_shut(tmp_path):
    t = [0.0]
    c, _ = client(tmp_path / "b.db", lambda: t[0])
    c.put("/api/mbld/current", json={"count": 3})
    c.put("/api/mbld/current", json={"phase": "memo"})
    t[0] += 3600
    a = c.get("/api/mbld/current").json()["attempt"]
    assert (a["phase"], a["stopped_ms"]) == ("marking", 30 * MIN)
    assert c.delete("/api/mbld/current").json() == {"attempt": None}
