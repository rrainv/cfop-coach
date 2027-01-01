"""The page with all solves: paging, filters, records, edits, the session tools, export and backup."""
import csv, io, json, os, tempfile, time

os.environ.setdefault("CFOP_DB", os.path.join(tempfile.mkdtemp(), "t.db"))

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app import cstimer, main, solves_api, stats as st
from tests.test_player import node, pytestmark as needs_node

app = FastAPI()                       # the router on its own, so the tests do not depend on how app.main is wired
app.include_router(solves_api.router)
app.post("/api/import/backup")(main.import_backup)
app.get("/api/export")(main.export_all)
c = TestClient(app)
API = "/api/solve-list"


@pytest.fixture(autouse=True)
def clean():
    with main.con:
        main.con.execute("DELETE FROM solves")
        main.con.execute("DELETE FROM settings WHERE key LIKE 'session:%'")


def add(times, session="main", event="3x3", start=0):
    ids = []
    with main.con:
        for i, t in enumerate(times):
            ms, pen = t if isinstance(t, tuple) else (t, "")
            ids.append(main.con.execute(
                "INSERT INTO solves(event,session,scramble,time_ms,penalty,splits,extra,note,ts) VALUES(?,?,?,?,?,?,?,?,?)",
                (event, session, f"R U{start + i}", ms, pen, "[1,2]", json.dumps({"case": str(i)}), f"note {start + i}",
                 f"2026-03-{(start + i) % 28 + 1:02d}T12:00:00+00:00")).lastrowid)
    return ids


def rows_of(event="3x3", session=None):
    q = "SELECT * FROM solves WHERE event=?" + (" AND session=?" if session else "") + " ORDER BY id"
    return [dict(r) for r in main.con.execute(q, (event, session) if session else (event,))]


def listed(**q):
    r = c.get(API, params={"event": "3x3", "session": "main", **q})
    assert r.status_code == 200, r.text
    return r.json()


def without_session(rows):
    return [{k: v for k, v in r.items() if k != "session"} for r in rows]


def test_a_page_has_numbers_and_the_averages_that_ended_at_each_solve():
    times = [10000 + 137 * ((i * 7) % 13) for i in range(30)]
    add(times)
    r = listed(size=10)
    assert (r["total"], r["matching"], r["pages"]) == (30, 30, 3)
    assert [x["number"] for x in r["rows"]] == list(range(30, 20, -1))
    x = r["rows"][0]
    assert x["ao5"] == st.ao(times[25:]) and x["ao12"] == st.ao(times[18:]) and x["extra"] == {"case": "29"}
    last = listed(size=10, page=99)
    assert last["page"] == 2 and [x["number"] for x in last["rows"]] == list(range(10, 0, -1))
    assert last["rows"][-1]["ao5"] is None


def test_filters():
    add([9000, (9000, "+2"), (8000, "DNF"), 12000, 15000])
    got = lambda **q: [x["number"] for x in listed(**q)["rows"]]
    assert got(penalty="ok") == [5, 4, 1]
    assert got(penalty="+2") == [2] and got(penalty="dnf") == [3]
    assert got(under=11000) == [1]                      # the +2 counts, and under means under
    assert got(over=11000) == [5, 4]
    assert got(text="NOTE 3") == [4]
    assert got(since="2026-03-02T00:00:00.000Z", until="2026-03-04T00:00:00.000Z") == [3, 2]
    assert listed(under=11000)["matching"] == 1 and listed(under=11000)["total"] == 5
    assert len(c.get(f"{API}/ids", params={"event": "3x3", "penalty": "ok"}).json()["ids"]) == 3
    assert c.get(API, params={"event": "3x3", "penalty": "no"}).status_code == 422


def test_records_point_to_the_solves_that_made_them():
    ids = add([20000] * 10 + [10000] * 5 + [20000] * 10 + [5000])
    r = c.get(f"{API}/records", params={"event": "3x3"}).json()
    assert r["single"]["value"] == 5000 and r["single"]["first"] == r["single"]["last"] == ids[-1]
    assert r["ao5"]["value"] == 10000 and (r["ao5"]["first"], r["ao5"]["last"]) == (ids[9], ids[13])
    assert r["ao12"]["number"] - 12 == ids.index(r["ao12"]["first"])
    assert r["ao100"] is None
    assert [x["number"] for x in listed(first=r["ao5"]["first"], last=r["ao5"]["last"])["rows"]] == [14, 13, 12, 11, 10]


def test_edit_delete_and_undo_put_back_the_very_same_rows():
    ids = add([9000, 10000, 11000])
    assert c.patch(f"{API}/solve/{ids[0]}", json={"penalty": "DNF", "note": "slipped"}).status_code == 200
    assert (rows_of()[0]["penalty"], rows_of()[0]["note"]) == ("DNF", "slipped")
    assert c.patch(f"{API}/solve/999999", json={"penalty": ""}).status_code == 404
    assert c.patch(f"{API}/solve/{ids[0]}", json={"penalty": "+3"}).status_code == 422
    before = rows_of()
    gone = c.post(f"{API}/delete", json={"ids": ids[:2]}).json()["deleted"]
    assert [r["id"] for r in rows_of()] == ids[2:]
    assert c.post(f"{API}/restore", json={"rows": gone}).json() == {"restored": 2}
    assert c.post(f"{API}/restore", json={"rows": gone}).json() == {"restored": 0}
    assert rows_of() == before


def test_restore_refuses_rows_that_do_not_fit_and_changes_nothing():
    ids = add([9000, 10000])
    gone = c.post(f"{API}/delete", json={"ids": ids}).json()["deleted"]
    assert c.post(f"{API}/restore", json={"rows": [gone[0], {**gone[1], "extra": "not json"}]}).status_code == 422
    assert rows_of() == []


def test_move_keeps_everything_and_is_all_or_nothing():
    ids = add([9000, (10000, "+2"), (11000, "DNF")])
    before = rows_of()
    assert c.post(f"{API}/move", json={"ids": [ids[0], 999999], "session": "b"}).status_code == 404
    assert rows_of() == before
    assert c.post(f"{API}/move", json={"ids": ids[1:], "session": "b"}).json()["moved"] == 2
    assert [r["session"] for r in rows_of()] == ["main", "b", "b"]
    assert without_session(rows_of()) == without_session(before)
    assert c.post(f"{API}/move", json={"ids": ids, "session": "x" * 41}).status_code == 422


def info(session, **change):
    return c.put(f"{API}/info", json={"event": "3x3", "session": session, **change}).json()


def test_rename_merge_and_split_lose_nothing():
    add([9000, 10000], "a"); add([11000, 12000], "b", start=2); add([7000], "a", event="oll", start=4)
    info("a", note="old cube", goal_ms=10000); info("b", note="new cube")
    before = rows_of()
    assert c.post(f"{API}/rename", json={"event": "3x3", "session": "a", "name": "b"}).status_code == 409
    assert c.post(f"{API}/rename", json={"event": "3x3", "session": "a", "name": " c "}).json() == {"session": "c"}
    assert listed(session="c")["info"] == {"note": "old cube", "goal_ms": 10000} and listed(session="a")["info"]["note"] == ""
    assert c.post(f"{API}/merge", json={"event": "3x3", "session": "c", "into": "c"}).status_code == 422
    assert c.post(f"{API}/merge", json={"event": "3x3", "session": "c", "into": "nowhere"}).status_code == 404
    assert c.post(f"{API}/merge", json={"event": "3x3", "session": "c", "into": "b"}).json()["moved"] == 2
    merged = listed(session="b")
    assert merged["total"] == 4 and merged["info"] == {"note": "new cube\nFrom c: old cube", "goal_ms": 10000}
    third = rows_of()[2]["id"]
    assert c.post(f"{API}/split", json={"event": "3x3", "session": "b", "from_id": third, "name": "b"}).status_code == 409
    assert c.post(f"{API}/split", json={"event": "3x3", "session": "b", "from_id": third, "name": "d"}).json()["moved"] == 2
    assert [r["session"] for r in rows_of()] == ["b", "b", "d", "d"]
    assert listed(session="d")["info"] == {"note": "", "goal_ms": 10000}
    assert without_session(rows_of()) == without_session(before)
    assert [r["session"] for r in rows_of("oll")] == ["a"]                  # another event's session of the same name


def test_a_change_that_fails_half_way_is_undone(monkeypatch):
    add([9000, 10000], "a"); info("a", note="keep")
    before = rows_of()
    def boom(*a):
        raise RuntimeError("disk")
    monkeypatch.setattr(solves_api, "_keep_info", boom)
    with pytest.raises(RuntimeError):
        c.post(f"{API}/rename", json={"event": "3x3", "session": "a", "name": "z"})
    assert rows_of() == before


def test_goal_share_counts_a_dnf_as_not_under():
    add([9000, 9500, (9000, "DNF"), 15000])
    info("main", goal_ms=10000)
    r = listed()
    assert (r["under_goal"], r["total"], r["dnf"]) == (2, 4, 1)
    assert info("main", goal_ms=None) == {"note": "", "goal_ms": None} and listed()["under_goal"] is None
    assert c.put(f"{API}/info", json={"event": "3x3", "session": "main", "goal_ms": -1}).status_code == 422


def test_export_as_csv_and_as_text_the_importer_reads():
    add([9000, (10000, "+2"), (11000, "DNF"), 62345, 9000], "cs:a/é")
    with main.con:
        main.con.execute("UPDATE solves SET note='=1+1' WHERE time_ms=62345")
    r = c.get(f"{API}/export", params={"event": "3x3", "session": "cs:a/é", "kind": "csv"})
    assert r.headers["content-disposition"].startswith('attachment; filename="3x3-cs_a__.csv"')
    table = list(csv.DictReader(io.StringIO(r.content.decode("utf-8-sig"))))
    assert [x["time"] for x in table] == ["9.00", "12.00+", "DNF(11.00)", "1:02.345", "9.00"]
    assert table[3]["comment"] == "'=1+1" and table[4]["ao5"] != "" and table[3]["ao5"] == ""
    text = c.get(f"{API}/export", params={"event": "3x3", "session": "cs:a/é", "kind": "txt"}).text
    assert "2. 12.00+[note 1]   R U1" in text
    assert [(s["time_ms"], s["penalty"]) for s in cstimer.parse_text(text)] == [(9000, ""), (10000, "+2"), (11000, "DNF"), (62345, ""), (9000, "")]


def test_backup_and_restore_keep_session_notes_and_goals():
    add([9000, 10000], "a"); info("a", note="keep me", goal_ms=12345)
    saved = c.get("/api/export").json()
    with main.con:
        main.con.execute("DELETE FROM solves"); main.con.execute("DELETE FROM settings")
    assert c.post("/api/import/backup", json=saved).status_code == 200
    r = listed(session="a")
    assert r["total"] == 2 and r["info"] == {"note": "keep me", "goal_ms": 12345}


def test_fifty_thousand_solves_stay_quick():
    with main.con:
        for i in range(50000):
            main.con.execute("INSERT INTO solves(event,session,scramble,time_ms,penalty,ts) VALUES('3x3','main','R U',?,'',?)",
                             (8000 + (i * 7919) % 5000, "2026-01-01T00:00:00+00:00"))
    for path, params in (("", {}), ("", {"page": 300, "under": 9000}), ("/records", {})):
        t = time.perf_counter()
        assert c.get(API + path, params={"event": "3x3", **params}).status_code == 200
        assert time.perf_counter() - t < 3, (path, params)


@needs_node
def test_the_pure_functions():
    got = node("""
      const m = await import(web + '/solve-list.js');
      const holder = { nextScramble: { event: '3x3', scramble: 'R U' } };
      const fmt = ms => (ms / 1000).toFixed(2);
      console.log(JSON.stringify({
        times: ['15', '1:02.5', '9,5', '0', 'x', '1:75'].map(m.parseTime),
        query: m.query('3x3', 'a b', { penalty: 'dnf', under: '10', over: 'x', from: '2026-03-02', to: '2026-03-02', first: 4, last: 9 }, 0),
        plain: m.query('3x3', 'main'),
        narrowed: [m.filtered(m.NO_FILTERS), m.filtered({ ...m.NO_FILTERS, text: 'a' })],
        out: [...m.leftOut([10, null, 8, 9, 11])].sort(),
        texts: [m.solveText({ time_ms: 9000, penalty: '+2' }, fmt), m.solveText({ time_ms: 9000, penalty: 'DNF' }, fmt), m.averageText(null, 4, 5, fmt), m.averageText(null, 5, 5, fmt)],
        goal: [m.goalText(1, 4, 10000, fmt), m.goalText(null, 0, null, fmt)],
        take: [m.takeScramble(holder, 'oll'), m.takeScramble(holder, '3x3').scramble, m.takeScramble(holder, '3x3')],
      }));""", None)
    assert got["times"] == [15000, 62500, 9500, None, None, None]
    q = dict(p.split("=") for p in got["query"].split("&"))
    assert q["session"] == "a+b" and q["under"] == "10000" and "over" not in q and q["since"] < q["until"] and q["first"] == "4" and q["page"] == "0"
    assert got["plain"] == "event=3x3&session=main" and got["narrowed"] == [False, True]
    assert got["out"] == [1, 2]
    assert got["texts"] == ["11.00+", "DNF", "-", "DNF"]
    assert got["goal"] == ["1 of 4 solves under 10.00 (25%).", "No goal time for this session."]
    assert got["take"] == [None, "R U", None]


def test_deleting_a_session_takes_its_note_and_goal_along():
    import json
    import app.main as main
    from app import solves_api
    key = solves_api._key("free", "gone soon")
    with main.con:
        main.con.execute("INSERT INTO settings(key,value) VALUES(?,?)", (key, json.dumps({"note": "x"})))
    assert TestClient(main.app).delete("/api/sessions/free/gone soon").status_code == 200
    assert main.con.execute("SELECT 1 FROM settings WHERE key=?", (key,)).fetchone() is None


def test_kept_answers_follow_every_change(tmp_path):
    """Statistics are kept until something is written, by this program or by another, or another database is opened."""
    import sqlite3
    from app.db import connect
    a = connect(tmp_path / "a.db")
    seen = [a.version()]
    assert a.version() == seen[0]
    with a:
        a.execute("INSERT INTO solves(event,time_ms) VALUES('3x3',1000)")
    seen.append(a.version())
    other = sqlite3.connect(tmp_path / "a.db")
    other.execute("INSERT INTO solves(event,time_ms) VALUES('3x3',2000)")
    other.commit()
    other.close()
    seen.append(a.version())
    a.replace_with(connect(tmp_path / "b.db"))
    seen.append(a.version())
    assert len(set(seen)) == 4
    a.close()


@needs_node
def test_events_with_solves_come_first_in_the_list():
    got = node("""
      const { eventOptions } = await import(web + '/solve-list.js'), all = { a: 'A', b: 'B<', c: 'C' };
      const order = html => [...html.matchAll(/label="([^"]+)"|value="([^"]+)"( selected)?/g)].map(m => m[1] || m[2] + (m[3] || ''));
      console.log(JSON.stringify([order(eventOptions(all, 'c', { b: 3, gone: 1 })), eventOptions(all, 'a', {}).includes('optgroup'), eventOptions(all, 'a', { a: 1, b: 1, c: 1 }).includes('optgroup'), eventOptions(all, 'a').includes('B&lt;')]));
    """, None)
    assert got == [["With your solves", "b", "No solves yet", "a", "c selected"], False, False, True]


def test_which_events_have_solves():
    assert c.get(API + "/events").json() == {}
    add([7000], event="skewb")
    add([9000, 9100])
    assert list(c.get(API + "/events").json().items()) == [("3x3", 2), ("skewb", 1)]
