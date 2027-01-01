"""The page "Stuck?": what the numbers say, which topic follows, and the two weeks on Today."""
import json, os, shutil, subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
WEB, HERE = (ROOT / "web").as_uri(), Path(__file__).resolve().parent.as_uri()


def node(code):
    if not shutil.which("node"):
        pytest.skip("needs node")
    r = subprocess.run(["node", "--input-type=module", "-e", f"await import('{HERE}/page_stub.mjs'); const more = await import('{WEB}/stuck-more.js'), st = await import('{WEB}/stuck.js'), {{ store }} = await import('{WEB}/store.js'); {code}; process.exit(0)"],
                       capture_output=True, text=True, encoding="utf-8", env={**os.environ, "BASE": "http://localhost:9"}, timeout=60)
    assert not r.returncode, r.stderr[-1500:]
    return json.loads(r.stdout.splitlines()[-1])


def solve(client, ms, event="fto", splits=None, penalty=""):
    kind = {"steps": "fto"} if splits else {}
    r = client.post("/api/solves", json={"event": event, "session": "main", "scramble": "", "time_ms": ms, "penalty": penalty, "splits": splits or [], "extra": kind})
    assert r.status_code == 200, r.text


@pytest.fixture()
def empty():
    from fastapi.testclient import TestClient
    from app import main
    client = TestClient(main.app)
    with main.con:
        main.con.execute("DELETE FROM solves")
    return client


def test_the_numbers_are_empty_without_solves(empty):
    d = empty.get("/api/skills/numbers?event=fto").json()
    assert d == {"lately": None, "before": None, "cold": None, "steps": None, "past": None}


def test_spread_needs_ten_solves_and_counts_the_middle_half(empty):
    for ms in [10000] * 9:
        solve(empty, ms)
    assert empty.get("/api/skills/numbers?event=fto").json()["lately"]["spread"] is None
    for ms in [20000] * 9:
        solve(empty, ms)
    assert empty.get("/api/skills/numbers?event=fto").json()["lately"]["spread"] == pytest.approx(10000 / 15000, abs=.001)


def test_the_first_solve_of_a_day_is_compared_with_that_day(empty):
    from app import main
    with main.con:
        for day in range(1, 6):
            for i, ms in enumerate([12000, 10000, 10000, 10000, 10000]):
                main.con.execute("INSERT INTO solves(event,session,scramble,time_ms,penalty,splits,extra,ts) VALUES('fto','main','',?,'','[]','{}',?)", (ms, f"2026-11-0{day}T10:0{i}:00"))
    assert empty.get("/api/skills/numbers?event=fto").json()["cold"] == pytest.approx(1.2)


def test_steps_name_the_one_that_got_slower(empty):
    for first in [3000] * 12 + [9000] * 12:
        solve(empty, first + 25000, splits=[first, 5000, 5000, 5000, 5000, 5000])
    d = empty.get("/api/skills/numbers?event=fto").json()
    assert d["steps"]["count"] == 24
    said = node(f"console.log(JSON.stringify(more.stepsSay('fto', {json.dumps(d)})))")
    assert said[0]["step"] == "First centre" and said[0]["topic"] == "centre" and said[0]["how"] == "slower" and said[0]["ms"] == 6000


def test_every_step_leads_to_a_topic_of_its_event():
    got = node("""const files = { 333: 'start', four: 'big', five: 'big', six: 'big', seven: 'big' }, timer = { 333: '3x3', oh: '3x3-oh', roux: '3x3', two: '2x2', pyra: 'pyra', skewb: 'skewb', mega: 'megaminx', sq: 'square1', fto: 'fto', four: '4x4', five: '5x5', six: '6x6', seven: '7x7' }, lost = [];
      const { STEPS, EVENT_STEPS } = await import('""" + WEB + """/steps.js');
      for (const [e, t] of Object.entries(timer)) {
        const C = (await import(`""" + WEB + """/${files[e] || e}-course.js`)).courseOf(e), ids = more.topicsOf(e, C.stuck).map(x => x.id), kinds = [...EVENT_STEPS[t], ...(e === 'roux' ? ['roux'] : [])].filter(k => t !== '3x3' && t !== '3x3-oh' || (k === 'roux') === (e === 'roux'));
        for (const k of kinds.filter(k => k !== 'pairs')) for (const name of STEPS[k].names) {
          const steps = STEPS[k].names.map(n => ({ name: n, usual: 1000, slow: 1100, change: n === name ? 900 : 0 })), [s] = more.stepsSay(e, { steps: { kind: k, steps, varies: null } });
          if (!s || !ids.includes(s.topic)) lost.push([e, k, name, s?.topic]);
        } }
      console.log(JSON.stringify(lost))""")
    assert got == []


def test_roux_and_cfop_do_not_read_each_others_steps():
    d = {"steps": {"kind": "cfop", "varies": None, "steps": [{"name": "Cross", "usual": 1000, "slow": 1100, "change": 900}]}}
    assert node(f"console.log(JSON.stringify([more.stepsSay('roux', {json.dumps(d)}).length, more.stepsSay('333', {json.dumps(d)}).length]))") == [0, 1]


def test_whether_the_number_moved():
    got = node("""const w = { up: true }, t = {}; console.log(JSON.stringify([more.movedOn(w, .5, .7), more.movedOn(w, .5, .52), more.movedOn(t, 20000, 18000), more.movedOn(t, 20000, 19900), more.movedOn(t, null, 5), more.movedOn(t, 5, null)]))""")
    assert got == [True, False, True, False, None, None]


def test_the_stage_your_solves_show():
    got = node("""const l = { limits: [30, 16, 9] }, s = (e, x) => st.stageOf(e, { lately: x }, l);
      console.log(JSON.stringify([s('333', null), s('333', { solves: 5, worked: 5, total: 25000 }), s('333', { solves: 20, worked: 20, total: 12000 }), s('bld', { solves: 20, worked: 0 }), s('bld', { solves: 20, worked: 5 }), s('bld', { solves: 20, worked: 15 })]))""")
    assert got == ["s", "m", "f", "s", "m", "f"]


def test_the_topics_of_blindfolded_are_complete_too():
    got = node(f"""const {{ STUCK, WATCH }} = await import('{WEB}/bld-stuck.js'), all = more.topicsOf('bld', STUCK), ids = all.map(t => t.id), kinds = more.KINDS.map(k => k[0]);
      console.log(JSON.stringify(all.filter(t => !t.stages || !kinds.includes(t.kind) || !ids.includes(t.not) || t.not === t.id || !(WATCH[t.watch] || more.WATCH[t.watch])).map(t => t.id)))""")
    assert got == []


def test_two_weeks_on_today():
    got = node(f"""const {{ STUCK }} = await import('{WEB}/bld-stuck.js'); store.setItem('stuck:bld', JSON.stringify({{ id: 'gone', day: 100, from: null }}));
      const a = st.twoWeeks('bld', STUCK, 105), b = st.twoWeeks('bld', STUCK, 114), m = await import('{WEB}/skills.js'), rows = await m.runningWeeks();
      console.log(JSON.stringify([a.day, a.over, !!a.button.to, b.over, st.twoWeeks('two', []), rows.length, m.weekRows([{{ ...a, name: '3BLD', tab: 'bld' }}]).includes('day 6 of 14')]))""")
    assert got == [6, False, True, True, None, 1, True]


def test_a_day_is_the_day_on_this_computer():
    """An evening may lie on two dates in the time the solves are saved in."""
    from datetime import datetime, timedelta, timezone
    from app import skills_api
    rows = []
    for d in range(5):
        start = datetime(2026, 5, 1 + d, 0, 30).astimezone()                        # just after midnight here
        rows += [{"penalty": "", "ts": (start + timedelta(hours=5 * i - 0)).astimezone(timezone.utc).isoformat(), "time_ms": 2000 if i == 0 else 1000} for i in range(5)]
    assert skills_api._cold(rows[::-1]) == 2.0


def test_today_names_a_step_only_when_it_varies_enough():
    from app import suggest
    me = {"solves": 50, "current": 20, "skills": [{"confidence": "none"}]}
    steps = lambda slow, kind="cfop": {"kind": kind, "varies": "F2L", "steps": [{"name": "Cross", "usual": 2000, "slow": 2100, "change": 0}, {"name": "F2L", "usual": 8000, "slow": slow, "change": 0}]}
    assert suggest.measure(me, steps(8200))["id"] == "measure:check"
    assert suggest.measure(me, steps(9500))["id"] == "steps:F2L"
    assert suggest.measure(me, steps(9500, "roux"))["id"] == "measure:check"


def test_the_links_of_the_stuck_page_are_its_own():
    """A page such as 7x7 listens to every data-to inside it, and opened such a link a second time in its own way."""
    text = (Path(__file__).resolve().parent.parent / "web" / "stuck.js").read_text("utf-8")
    assert 'data-to="' not in text and "dataset.to" not in text and 'data-page="' in text


def test_solves_from_before_a_break_do_not_count_as_now(empty):
    from datetime import datetime, timedelta, timezone
    from app import main
    then = datetime.now(timezone.utc) - timedelta(days=1100)
    with main.con:
        for i in range(30):
            main.con.execute("INSERT INTO solves(event,session,scramble,time_ms,penalty,splits,extra,ts) VALUES('3x3','cs:1','',18000,'','[]','{}',?)", ((then + timedelta(minutes=i)).isoformat(),))
    d = empty.get("/api/skills/numbers?event=333").json()
    assert d["lately"] is None and d["past"] == 18000
    for _ in range(12):
        solve(empty, 25000, event="3x3")
    d = empty.get("/api/skills/numbers?event=333").json()
    assert d["lately"]["total"] == 25000 and d["lately"]["solves"] == 12 and d["before"] is None and d["past"] == 18000
    from app import main as app_main
    assert app_main._solve_times() == [25000] * 12                     # and Today goes by the same
    with main.con:                                             # no break: a pause of three weeks
        main.con.execute("UPDATE solves SET ts=? WHERE session='cs:1'", ((datetime.now(timezone.utc) - timedelta(days=21)).isoformat(),))
    d = empty.get("/api/skills/numbers?event=333").json()
    assert d["past"] is None and d["before"]["total"] == 18000


def test_right_after_a_break_nothing_new_is_suggested(empty):
    kinds = lambda q: {x["group"].split(":")[0] for x in empty.get("/api/suggest" + q).json()["choices"]}
    assert "new" in kinds("") and "new" not in kinds("?calm=true")


def test_the_average_of_a_level_leaves_out_the_best_and_the_worst():
    got = node("const { averageOfLast: a } = await import('" + WEB + "/levels.js'); console.log(JSON.stringify([a([1, 10, 11, 12, 99, 5], 5), a([null, 10, 11, 12, 9], 5), a([null, null, 10, 11, 12], 5), a([10, 11], 5)]))")
    assert got == [11, 11, None, None]
