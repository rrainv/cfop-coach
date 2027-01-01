"""Statistics over all sessions of an event, and the scrambles on paper."""
from fastapi.testclient import TestClient

from app import main
from pipeline import nxn
from tests.test_scramblers import needs_node, node

c = TestClient(main.app)


def add(session, times, ts, event="5x5"):
    with main.con:
        for t in times:
            main.con.execute("INSERT INTO solves(event,session,scramble,time_ms,penalty,ts) VALUES(?,?,?,?,?,?)", (event, session, "", abs(t), "DNF" if t < 0 else "", ts))


def test_every_session_and_month_gets_a_line_and_averages_stay_inside_a_session():
    with main.con:
        main.con.execute("DELETE FROM solves WHERE event='5x5'")
    empty = c.get("/api/solve-list/across", params={"event": "5x5"}).json()
    assert empty["sessions"] == empty["months"] == [] and empty["all"]["count"] == 0 and empty["all"]["best"] is None
    add("old", [60000, 61000, 62000], "2026-03-15T12:00:00+00:00")
    add("new", [50000, -1000, 52000, 53000, 54000], "2026-04-15T12:00:00+00:00")
    add("new", [51000], None)
    r = c.get("/api/solve-list/across", params={"event": "5x5", "under": 53000}).json()
    assert [(x["name"], x["count"], x["dnf"], x["best"], x["under"]) for x in r["sessions"]] == [("new", 6, 1, 50000, 3), ("old", 3, 0, 60000, 0)]
    assert [(x["name"], x["count"], x["under"]) for x in r["months"]] == [("2026-04", 5, 2), ("2026-03", 3, 0)]
    a = r["all"]
    assert (a["count"], a["dnf"], a["best"], a["under"], a["mean"]) == (9, 1, 50000, 3, 55375)
    assert a["best_ao5"] == r["sessions"][0]["best_ao5"] == 53000 and a["best_ao12"] is None and r["sessions"][1]["best_ao5"] is None
    assert c.get("/api/solve-list/across", params={"event": "5x5", "under": 50001}).json()["all"]["under"] == 1
    add("old", [40000], "2026-05-01T12:00:00+00:00")
    assert c.get("/api/solve-list/across", params={"event": "5x5"}).json()["all"]["best"] == 40000
    assert c.get("/api/solve-list/across", params={"event": "5x5", "under": -1}).status_code == 422


def test_a_blindfolded_scramble_may_leave_the_cube_any_of_24_ways(monkeypatch):
    from pipeline import randstate
    monkeypatch.setattr(randstate, "scramble_for", lambda *a, **k: "R U F")          # only the end is looked at here; tests/test_randstate.py tests the moves
    seen = {nxn.play(" ".join(m for m in c.get("/api/scramble?event=3bld").json()["scramble"].split() if "w" in m), 3)[4::9] for _ in range(500)}
    assert len(seen) == 24


@needs_node
def test_a_sheet_numbers_its_scrambles_and_reads_only_choices_it_knows():
    got = node("""await import(web + '/../tests/page_stub.mjs'); const { labels, readChoice, sheetOf } = await import(web + '/scramble-sheet.js'), { firstLimit, share } = await import(web + '/all-sessions.js');
      console.log(JSON.stringify([labels({ size: 5, extra: 2 }), readChoice('{"rounds":999,"size":12,"extra":"x"'), readChoice('{"rounds":999,"size":12,"pictures":false}'), sheetOf('A <b>', [[{ scramble: 'R <U>' }], [{ scramble: 'F', pic: '<svg></svg>' }]], ['1'], ''), firstLimit(14780), firstLimit(null), share(1, 4)])); process.exit(0);""")
    assert got[0] == ["1", "2", "3", "4", "5", "E1", "E2"] and got[1] == {"rounds": 1, "size": 5, "extra": 0, "pictures": True}
    assert got[2] == {"rounds": 1, "size": 12, "extra": 0, "pictures": False}
    assert "A &lt;b&gt;" in got[3] and "R &lt;U&gt;" in got[3] and "Round 2" in got[3] and got[3].count("spict") == 1
    assert got[4:6] == [14000, 15000] and got[6].startswith("1 ")
