"""Timer: your own scrambles, importing a file twice, a DNF without a time, the CSV export and the records."""
import csv, io, os, tempfile

os.environ.setdefault("CFOP_DB", os.path.join(tempfile.mkdtemp(), "t.db"))

import pytest
from fastapi.testclient import TestClient

from app import main, scrambles_api, stats as st

c = TestClient(main.app)


@pytest.fixture(autouse=True)
def clean():
    with main.con:
        main.con.execute("DELETE FROM solves")


def check(event, text):
    r = c.post("/api/own-scrambles/check", json={"event": event, "text": text})
    assert r.status_code == 200, r.text
    return r.json()


@pytest.mark.parametrize("event", [*scrambles_api.CUBES, *scrambles_api.OTHERS])
def test_the_apps_own_scrambles_pass_the_check(event):
    if event == "pyra-l4e":                                      # as the timer asks for it
        assert c.get("/api/scramble", params={"event": event}).status_code == 422
        case = next(x["id"] for x in c.get("/api/pyra/cases").json()["cases"] if x["set"] == "l4e")
        made = c.get("/api/pyra/drill", params={"case": case}).json()["scramble"]
    elif event.startswith("square1-"):                           # these come from the Square-1 drill, as the timer asks
        case = next(x["id"] for x in c.get("/api/sq/cases").json()["cases"] if x["set"] == event.split("-")[1])
        made = c.get("/api/sq/drill", params={"case": case}).json()["scramble"]
    else:
        made = c.get("/api/scramble", params={"event": event}).json()["scramble"]
    r = check(event, f"1. {made}\n\n2) {made}")
    assert r["errors"] == [] and len(r["scrambles"]) == 2 and r["scrambles"][0] == r["scrambles"][1]
    assert check(event, r["scrambles"][0])["scrambles"] == r["scrambles"][:1]


def test_the_line_that_is_wrong_is_named():
    assert [e["line"] for e in check("3x3", "R U\nR Q U\n\nF hello")["errors"]] == [2, 4]
    assert check("2x2", "R M U")["errors"][0]["line"] == 1 and check("4x4", "R 5Rw")["errors"]
    assert check("square1", "(1,0) / (-3,-3)\n(2,0) / (0,0) /")["errors"][0]["line"] == 2      # the slice meets a corner
    mega = c.get("/api/scramble", params={"event": "megaminx"}).json()["scramble"]
    rows = mega.split("\n")
    rows[3] = rows[3].replace("R", "Q", 1)
    assert [e["line"] for e in check("megaminx", mega + "\n\n" + "\n".join(rows))["errors"]] == [12]
    assert len(check("megaminx", mega + "\n" + mega)["scrambles"]) == 2                        # seven lines are one
    assert c.post("/api/own-scrambles/check", json={"event": "clock", "text": "x"}).status_code == 422
    assert c.post("/api/own-scrambles/check", json={"event": "3x3", "text": " \n"}).status_code == 422


def count():
    return main.con.execute("SELECT COUNT(*) n FROM solves").fetchone()["n"]


def test_the_same_cstimer_file_twice_adds_nothing():
    data = {"session1": [[[0, 12340], "R U", "", 1700000000], [[0, 12340], "R U", "", 1700000100]], "session2": []}
    send = lambda d, **k: c.post("/api/import/cstimer", json={"data": d, **k}).json()
    assert send(data)["skipped"] == 0 and count() == 2
    again = send(data)
    assert again["skipped"] == 2 and again["imported"][0]["count"] == 0 and count() == 2
    with main.con:
        main.con.execute("UPDATE solves SET session='moved', penalty='+2' WHERE id=(SELECT MIN(id) FROM solves)")
    assert send(data)["skipped"] == 2 and count() == 2
    data["session1"].append([[0, 9000], "F", "", 1700000200])
    assert send(data)["skipped"] == 2 and count() == 3


def test_a_text_list_keeps_its_equal_times_and_is_not_added_twice():
    send = lambda: c.post("/api/import/cstimer", json={"data": "12.34\n12.34\nDNF", "event": "3x3", "session": "t"}).json()
    assert send()["skipped"] == 0 and count() == 3
    assert send()["skipped"] == 3 and count() == 3


def test_a_dnf_without_a_time_can_never_be_a_time():
    c.post("/api/import/cstimer", json={"data": "10.00\nDNF\n0.00", "event": "3x3", "session": "z"})
    rows = c.get("/api/solves", params={"event": "3x3", "session": "z"}).json()
    assert [x["penalty"] for x in rows["solves"]] == ["DNF", ""] and rows["stats"]["best"] == 10000 == rows["stats"]["mean"]
    dnf = rows["solves"][0]["id"]
    for penalty in ("", "+2"):
        assert c.patch(f"/api/solves/{dnf}", json={"penalty": penalty}).status_code == 422
        assert c.patch(f"/api/solve-list/solve/{dnf}", json={"penalty": penalty}).status_code == 422
    assert c.patch(f"/api/solve-list/solve/{dnf}", json={"note": "lost", "penalty": "DNF"}).status_code == 200
    text = c.get("/api/solve-list/export", params={"event": "3x3", "session": "z", "kind": "txt"}).text
    assert "2. DNF[lost]" in text and "0.00" not in text.split("\n")[1]
    zero = {"session1": [[[0, 0], "R", "", 1700000000]]}
    c.post("/api/import/cstimer", json={"data": zero})
    assert main.con.execute("SELECT penalty FROM solves WHERE session='cs:1'").fetchone()["penalty"] == "DNF"


def test_the_csv_cannot_start_a_formula():
    with main.con:
        main.con.execute("INSERT INTO solves(event,session,scramble,time_ms,penalty,note,ts) VALUES('3x3','main','=HYPERLINK(1)',9000,'+2','@x','2026-03-01T12:00:00+00:00')")
    text = c.get("/api/solve-list/export", params={"event": "3x3"}).content.decode("utf-8-sig")
    [row] = list(csv.DictReader(io.StringIO(text)))
    assert (row["scramble"], row["comment"], row["penalty"]) == ("'=HYPERLINK(1)", "'@x", "'+2")
    assert not any(v.startswith(("=", "+", "-", "@")) for v in row.values())
    assert len(row["date"]) == 19 and row["date"].startswith("2026-0")


def test_records_and_current_averages_use_the_wca_trim():
    times = [20000 - i * 10 for i in range(30)]
    with main.con:
        for t in times:
            main.con.execute("INSERT INTO solves(event,session,time_ms,penalty,ts) VALUES('3x3','main',?,'','2026-03-01T12:00:00+00:00')", (t,))
    r = c.get("/api/solve-list/records", params={"event": "3x3"}).json()
    assert r["mo3"]["value"] == sum(times[-3:]) / 3 and r["ao25"]["value"] == sum(sorted(times[-25:])[2:-2]) / 21
    assert r["ao25"]["number"] == 30 and r["ao50"] is None and r["ao1000"] is None
    s = c.get("/api/solves", params={"event": "3x3"}).json()["stats"]
    assert s["ao25"] == st.ao(times[-25:]) and s["ao1000"] is None


def test_the_quick_search_for_records_agrees_with_every_window_worked_out():
    import random
    rng = random.Random(7)
    for dnfs in (0, .02, .3):
        times = [None if rng.random() < dnfs else rng.choice((9000.0, 9500.5, 10000.0, rng.uniform(8000, 20000))) for _ in range(260)]
        for n in (1, 3, 5, 12, 25, 50, 100):
            each = [(times[i] if n == 1 else st.mean(times[i - 2:i + 1]) if n == 3 else st.ao(times[i - n + 1:i + 1])) for i in range(n - 1, len(times))]
            real = [round(v, 6) for v in each if v is not None]
            want = None if not real else next(i + n - 1 for i, v in enumerate(each) if v is not None and round(v, 6) == min(real))
            assert st.best_window(times, n) == want, (dnfs, n)
