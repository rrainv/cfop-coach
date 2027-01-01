"""The timer after 0.13: times to the thousandth, own averages, odd times, the trash, and the choices for the clock."""
import json, random, statistics, time

import pytest
from fastapi.testclient import TestClient

from app import main, solves_api, stats as st
from tests.test_player import node, pytestmark as needs_node
from tests.test_stackmat_timer import RUN

c = TestClient(main.app)
API = "/api/solve-list"


@pytest.fixture(autouse=True)
def clean():
    with main.con:
        for t in ("solves", "trash", "settings"):
            main.con.execute(f"DELETE FROM {t}")


def add(times, session="main", event="3x3"):
    return [c.post("/api/solves", json={"event": event, "session": session, "scramble": f"R U{i}", "time_ms": t[0] if isinstance(t, tuple) else t,
                                        "penalty": t[1] if isinstance(t, tuple) else ""}).json()["id"] for i, t in enumerate(times)]


def rows():
    return [dict(r) for r in main.con.execute("SELECT * FROM solves ORDER BY id")]


# ---- thousandths
def test_a_time_keeps_its_thousandths_through_export_and_import():
    add([14523, (12345, "+2"), (61007, "DNF"), 62345])
    text = c.get(f"{API}/export", params={"event": "3x3", "kind": "txt"}).text
    assert [line.split()[1] for line in text.splitlines()] == ["14.523", "14.345+", "DNF(1:01.007)", "1:02.345"]
    with main.con:
        main.con.execute("DELETE FROM solves")
    c.post("/api/import/cstimer", json={"data": text, "event": "3x3", "session": "main"})
    assert [(r["time_ms"], r["penalty"]) for r in rows()] == [(14523, ""), (12345, "+2"), (61007, "DNF"), (62345, "")]


@needs_node
def test_how_times_are_written():
    got = node("""const { S } = await import(web + '/core.js'), T = await import(web + '/clock-text.js'), out = {};
      for (const d of [2, 3]) { S.settings = { time_digits: d }; out[d] = [T.single(14526), T.fmt(14526), T.single(59999), T.fmt(59999.6), T.single(null), T.solveStr({ time_ms: 12526, penalty: '+2' }), T.step()]; }
      out.run = T.RUNNING.map(k => [T.running(9876.5, k), T.running(83456.7, k)]); out.plain = [T.plainTime(15000), T.plainTime(14995)];
      console.log(JSON.stringify(out));""", None)
    assert got["2"] == ["14.52", "14.53", "59.99", "1:00.00", "\u2014", "14.52+", 10]
    assert got["3"] == ["14.526", "14.526", "59.999", "1:00.000", "\u2014", "14.526+", 1]
    assert got["run"] == [["9.8", "1:23.4"], ["9.87", "1:23.45"], ["9", "1:23"], ["solve", "solve"], ["solve", "solve"]]
    assert got["plain"] == ["15.00", "14.995"]


@needs_node
def test_a_stackmat_time_is_saved_to_the_thousandth_and_a_locked_scramble_stays():
    code = RUN + """const m = mount(); await w(20); const solve = async ms => { see(m, 'I0', ' 100', ' 200', `S${ms}`, `S${ms}`, `I${ms}`, 'I0'); await w(40); };
      await solve(9873); m.root.querySelector('#tLock').onclick(); await solve(9874); await solve(9875); m.root.querySelector('#tNew').onclick(); await w(20);
      m.timer.unlock(); await solve(9876); await solve(9877); console.log(JSON.stringify(out())); process.exit(0);"""
    assert node(code, None) == [["S1", 9873, 0], ["S2", 9874, 0], ["S2", 9875, 0], ["S2", 9876, 0], ["S3", 9877, 0]]


# ---- targets
@needs_node
def test_what_the_next_solve_needs_in_thousandths_and_what_it_made_better():
    got = node("""const S = await import(web + '/solve-stats.js');
      const t = [10001, 11002, 12003, 13004], x = S.needed(t, 5, 11500, 1);
      const better = S.newBests({ best: 9000, best_ao5: 10000, best_ao12: null, best_ao50: null }, { best: 9000, best_ao5: 9900, best_ao12: 9950, best_ao50: null });
      console.log(JSON.stringify([x, S.average([...t, x.ms], 1), S.average([...t, x.ms + 1], 1), better]));""", None)
    assert got[0]["ms"] % 10 and got[1] <= 11500 < got[2]
    two = node("""const S = await import(web + '/solve-stats.js'), t = [9000, 10000, 10010, 11000], x = S.needed(t, 5, 9994.99, 10, true);
      console.log(JSON.stringify([x.ms, S.average([...t, x.ms + 9], 1), S.average([...t, x.ms + 19], 1), S.newBests({ best: 9009, best_ao5: 10000 }, { best: 9001, best_ao5: 9996.3 }, 10)]));""", None)
    assert two[0] % 10 == 0 and two[1] <= 9994.99 < two[2] and two[3] == []        # with two decimals: 9.97x has to do as well, and 10.00 is not better than 10.00
    assert got[3] == [{"name": "ao5", "was": 10000, "now": 9900}]              # a first ao12 is no record


# ---- own averages
def test_own_averages_agree_with_the_plain_way():
    rng = random.Random(5)
    times = [(rng.randrange(8000, 20000), "DNF" if rng.random() < .04 else "") for _ in range(120)]
    add(times)
    eff = [None if p else t for t, p in times]
    def plain(part, trim):
        kept = sorted(float("inf") if v is None else v for v in part)[trim:len(part) - trim]
        return None if float("inf") in kept else sum(kept) / len(kept)
    got = c.get(f"{API}/averages", params={"event": "3x3", "keys": "mo10,ao20,ao12x2,ao3,ao60x20,ao500"}).json()
    records = c.get(f"{API}/records", params={"event": "3x3", "keys": "mo10,ao12x2"}).json()
    for key, n, trim in (("mo10", 10, 0), ("ao20", 20, 1), ("ao12x2", 12, 2), ("ao3", 3, 1), ("ao60x20", 60, 20)):
        every = [plain(eff[i:i + n], trim) for i in range(len(eff) - n + 1)]
        best = min(v for v in every if v is not None)
        assert got[key]["now"] == (every[-1] if every[-1] is None else pytest.approx(every[-1])) and got[key]["best"] == pytest.approx(best)
        if key in records:
            assert records[key]["value"] == pytest.approx(best)
    assert got["ao500"] == {"n": 500, "now": None, "best": None}
    for bad in ("ao", "mo1", "ao5x3", "ao20000", "mo10x1", "x'; DROP"):
        assert c.get(f"{API}/averages", params={"event": "3x3", "keys": bad}).status_code == 422, bad


@needs_node
def test_the_names_of_own_averages_and_the_sheet_to_copy():
    got = node("""await import(web + '/../tests/page_stub.mjs'); const O = await import(web + '/own-averages.js'), { S } = await import(web + '/core.js'), { sheetText } = await import(web + '/average-sheet.js'); S.settings = { time_digits: 3 };
      const row = (time_ms, penalty = '') => ({ time_ms, penalty, scramble: 'R U\\nF', ts: '2026-12-31T12:00:00Z' });
      console.log(JSON.stringify([[O.keyOf(10, '0'), O.keyOf(200, ''), O.keyOf(12, '1'), O.keyOf(12, '2'), O.keyOf(4, '2'), O.keyOf(2.5, '')], O.readKey('ao5'), O.readKey('ao3').trim + O.nameOf('ao12x2'),
        sheetText({ key: 'ao5', event: '3x3', session: 'main', rows: [row(10001), row(9000), row(11002), row(12003), row(5000, 'DNF')] })])); process.exit(0);""", None)
    assert got[0] == ["mo10", "ao200", "ao12", "ao12x2", None, None] and got[1] == {"key": "ao5", "n": 5, "trim": 1} and got[2] == "1ao12 \u22122"
    lines = got[3].split("\n")
    assert lines[0] == "ao5: 11.002" and lines[1] == "3x3, main, 2026-12-31" and lines[4:] == ["1. 10.001   R U F", "2. (9.000)   R U F", "3. 11.002   R U F", "4. 12.003   R U F", "5. (DNF)   R U F"]


def test_the_deviation_is_that_of_a_sample():
    assert st.deviation([1, None, 2, 4]) == pytest.approx(statistics.stdev([1, 2, 4])) and st.deviation([1, None]) is None
    add([10000, 12000, (1, "DNF")])
    assert c.get("/api/solves", params={"event": "3x3"}).json()["stats"]["sd"] == pytest.approx(statistics.stdev([10000, 12000]))


# ---- odd times
def test_odd_times_are_found_by_what_is_around_them():
    ids = add([10000 + i * 10 for i in range(12)] + [95000] + [20000 + i * 10 for i in range(12)] + [4000])
    r = c.get(API, params={"event": "3x3", "slow": 1.8, "fast": .5}).json()
    assert [x["id"] for x in r["rows"]] == [ids[-1], ids[12]] and 10000 < r["rows"][1]["around"] < 20200
    assert c.get(f"{API}/ids", params={"event": "3x3", "slow": 1.8}).json()["ids"] == [ids[12]]
    assert "around" not in c.get(API, params={"event": "3x3"}).json()["rows"][0]
    with main.con:
        main.con.execute("DELETE FROM solves")
    add([10000, 90000, 10000])                                  # too few to say what is usual
    assert c.get(API, params={"event": "3x3", "slow": 1.7}).json()["matching"] == 0


# ---- the trash
def test_every_way_of_deleting_goes_through_the_trash():
    ids = add([9001, 9002, 9003, 9004]) + add([8000, 8001], "old")
    before = rows()
    c.post(f"{API}/delete", json={"ids": [ids[0]]}); c.delete(f"/api/solves/{ids[1]}"); c.delete("/api/sessions/3x3/old")
    r = c.get(f"{API}/trash").json()
    assert r["total"] == 4 and [x["time_ms"] for x in r["rows"]] == [8001, 8000, 9002, 9001] and c.get(API, params={"event": "3x3"}).json()["trash"] == 4
    assert c.post(f"{API}/trash/restore", json={"ids": [r["rows"][0]["id"]]}).json() == {"restored": 1, "left": 0}
    assert c.post(f"{API}/trash/restore", json={"all": True}).json() == {"restored": 3, "left": 0}
    assert rows() == before and c.get(f"{API}/trash").json() == {"total": 0, "rows": []}


def test_undo_takes_it_out_of_the_trash_and_emptying_is_for_good():
    ids = add([9001, 9002])
    gone = c.post(f"{API}/delete", json={"ids": ids}).json()["deleted"]
    c.post(f"{API}/restore", json={"rows": gone[:1]})
    r = c.get(f"{API}/trash").json()
    assert [x["time_ms"] for x in r["rows"]] == [9002]
    assert c.post(f"{API}/trash/empty", json={}).status_code == 422
    assert c.post(f"{API}/trash/empty", json={"all": True}).json() == {"deleted": 1}
    assert [x["time_ms"] for x in rows()] == [9001]


def test_a_backup_holds_the_trash():
    c.post(f"{API}/delete", json={"ids": add([9001])})
    saved = c.get("/api/export").json()
    c.post(f"{API}/trash/empty", json={"all": True})
    assert c.post("/api/import/backup", json=saved).status_code == 200 and c.get(f"{API}/trash").json()["total"] == 1
    assert c.post("/api/import/backup", json={**saved, "trash": [{"id": 1, "solve": "[1]", "ts": None}]}).status_code == 422


def test_a_large_session_comes_back_quickly_and_a_strange_time_blocks_nothing():
    with main.con:
        for i in range(6000):
            main.con.execute("INSERT INTO solves(event,session,scramble,time_ms,penalty,splits,extra,ts) VALUES('3x3','big','R',?,'','[]','{}','2026-01-01T00:00:00+00:00')", (9000 + i,))
        main.con.execute("INSERT INTO solves(event,session,scramble,time_ms,penalty,splits,extra,ts) VALUES('3x3','big','R',-5,'','[]','{}',NULL)")
        main.con.execute("INSERT INTO trash(solve,ts) VALUES('{\"id\": 0}','2026-01-01T00:00:00+00:00')")
    before = rows()
    c.delete("/api/sessions/3x3/big")
    t = time.perf_counter()
    assert c.post(f"{API}/trash/restore", json={"all": True}).json() == {"restored": 6001, "left": 1}
    assert time.perf_counter() - t < 5 and rows() == before and c.get(f"{API}/trash").json()["total"] == 1
    gone = c.post(f"{API}/delete", json={"ids": [r["id"] for r in before]}).json()["deleted"]
    t = time.perf_counter()
    c.post(f"{API}/restore", json={"rows": gone})
    assert time.perf_counter() - t < 5 and rows() == before


def test_a_deleted_solve_goes_back_to_its_place_after_the_data_of_another_computer_came_in():
    from app.joining import joined
    day = lambda n: f"2026-01-{n:02}T00:00:00+00:00"
    solve = lambda i, d, ms: {"id": i, "event": "3x3", "session": "main", "scramble": f"R U{ms}", "time_ms": ms, "penalty": "", "splits": "[]", "extra": "{}", "ts": day(d), "note": None}
    mine = {"case_state": [], "solves": [solve(1, 1, 100), solve(2, 3, 200), solve(4, 7, 400)], "trash": [{"id": 1, "solve": json.dumps(solve(3, 5, 300)), "ts": day(9)}]}
    out, came = joined(mine, {"case_state": [], "solves": [solve(1, 2, 150), solve(2, 5, 300)]})
    assert came["solves"] == 1 and [r["time_ms"] for r in out["solves"]] == [100, 150, 200, 400]
    back = json.loads(out["trash"][0]["solve"])
    assert [r["time_ms"] for r in sorted([*out["solves"], back], key=lambda r: r["id"])] == [100, 150, 200, 300, 400] and len({r["id"] for r in [*out["solves"], back]}) == 5


@needs_node
def test_a_scramble_locked_while_the_next_is_on_its_way_stays():
    got = node("""await import(web + '/../tests/page_stub.mjs'); const { El } = await import(web + '/../tests/page_stub.mjs'), { mountTimer } = await import(web + '/timer.js');
      const w = ms => new Promise(r => setTimeout(r, ms)); let n = 0, slow = 0; globalThis.fetch = async () => ({ ok: true, headers: { get: () => null }, json: async () => ({ solves: [], stats: { count: 0 } }) });
      const root = new El('t'); mountTimer(root, { event: '3x3', scramble: async () => { const s = 'S' + ++n; await w(slow); return { scramble: s, extra: {} }; } }); await w(30);
      slow = 60; root.querySelector('#tNew').onclick(); root.querySelector('#tLock').onclick(); await w(120);
      console.log(JSON.stringify(root.querySelector('#tScr').textContent)); process.exit(0);""", None)
    assert got == "S1"


# ---- the settings
def test_the_old_switches_become_the_new_choices():
    assert {k: c.get("/api/settings").json()[k] for k in ("hold_ms", "running_clock", "time_digits", "scramble_size")} == {"hold_ms": 0, "running_clock": "tenths", "time_digits": 3, "scramble_size": "normal"}
    c.put("/api/settings", json={"hold_to_start": True, "hide_running": True})
    r = c.get("/api/settings").json()
    assert (r["hold_ms"], r["running_clock"]) == (300, "inspection")
    c.put("/api/settings", json={"hold_ms": 0, "running_clock": "tenths"})
    r = c.get("/api/settings").json()
    assert (r["hold_ms"], r["running_clock"]) == (0, "tenths")
    for bad in ({"hold_ms": 400}, {"running_clock": "minutes"}, {"time_digits": 4}, {"scramble_size": ""}):
        assert c.put("/api/settings", json=bad).status_code == 422


def test_a_time_far_from_the_usual_is_named():
    """A start by mistake would stand there as a new record. A fast or a bad solve is left alone, and so is a beginning session."""
    got = node("""const T = await import(web + '/clock-text.js'), b = [14000, 13000, null, 15000, 13500, 12000, 16000, 14500, 13900];
        console.log(JSON.stringify([T.farOff(1500, b), T.farOff(7000, b), T.farOff(40000, b), T.farOff(90000, b), T.farOff(null, b), T.farOff(1500, b.slice(0, 7)), T.farOff(100, [])]));""", None)
    assert got == [14000, None, None, 14000, None, None, None]
