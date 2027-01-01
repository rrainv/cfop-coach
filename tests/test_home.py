"""Small things behind the home view: wing parity per buffer, the extra sets in the overview, levels without times."""
import json, os, shutil, subprocess, tempfile
from pathlib import Path

os.environ.setdefault("CFOP_DB", os.path.join(tempfile.mkdtemp(), "t.db"))

import pytest
from fastapi.testclient import TestClient

from app import main

c = TestClient(main.app)
WEB = Path(__file__).resolve().parent.parent / "web"


def _status(case):
    return c.get("/api/fourbld/states").json().get(case, {}).get("status")


def test_a_known_wing_parity_case_stays_with_its_buffer():
    wing = c.get("/api/bigbld/setup").json()["orbits"]["wing"]
    letter = {p["speffz"]: p["letter"] for p in wing["places"]}
    old = letter[wing["buffer"]]
    case = next(x["id"] for x in c.get("/api/fourbld/cases").json()["cases"] if x["id"].startswith("wpar-"))
    assert c.put(f"/api/state/bigbld/{case}", json={"status": "comfortable"}).status_code == 200
    for other in (x for x in letter.values() if x not in (old, case[-1])):
        assert c.put("/api/bigbld/setup", json={"wing_buffer": other}).status_code == 200
        if case in {x["id"] for x in c.get("/api/fourbld/cases").json()["cases"]}:
            break
    try:
        assert _status(case) is None                                   # not known with another buffer
        assert c.put(f"/api/state/bigbld/{case}", json={"status": "learning"}).status_code == 200
    finally:
        assert c.put("/api/bigbld/setup", json={"wing_buffer": old}).status_code == 200
    assert _status(case) == "comfortable"                              # and nothing of it was lost
    assert c.put("/api/bigbld/setup", json={"wing_buffer": old}).status_code == 200 and _status(case) == "comfortable"


def test_the_overview_of_events_has_the_extra_sets():
    case = c.get("/api/sets/cases?pack=coll").json()["cases"][0]["id"]
    assert c.put(f"/api/state/sets/{case}", json={"status": "learning"}).status_code == 200
    row = next(e for e in c.get("/api/events/overview").json() if e["event"] == "sets")
    assert row["learning"] >= 1 and set(row) == {"event", "known", "learning", "due", "reviews"}


@pytest.mark.skipif(not shutil.which("node"), reason="needs node")
def test_the_level_of_a_blindfolded_event_without_times():
    # the function alone: the module around it needs a page
    source = (WEB / "levels.js").read_text(encoding="utf-8")
    start = source.index("export function blindLevel")
    code = source[start:source.index("\n}", start) + 2].replace("export ", "")
    rows = lambda marks: [{"penalty": "" if m == "y" else "DNF"} for m in marks]
    asked = [rows(m) for m in ("", "nnnnn", "y", "nnnnny", "yynnn", "nyyny")]
    r = subprocess.run([shutil.which("node"), "-e", f"{code}\nconsole.log(JSON.stringify({json.dumps(asked)}.map(x => blindLevel(x).at)))"], capture_output=True, text=True, encoding="utf-8")
    assert r.returncode == 0, r.stderr
    assert json.loads(r.stdout) == [-1, -1, 2, 2, 3, 4]


def test_cases_marked_as_known_and_never_asked_are_offered_until_they_are():
    case = c.get("/api/two/cases").json()["cases"][-1]["id"]
    unasked = lambda: next(e for e in c.get("/api/due").json()["events"] if e["event"] == "two")["unasked"]
    assert c.put(f"/api/state/two/{case}", json={"status": "comfortable"}).status_code == 200
    assert case in unasked()
    after = c.post("/api/review", json={"stage": "two", "case_id": case, "rating": 1}).json()
    assert after["status"] == "shaky" and case not in unasked()                 # forgotten: it is one to learn again
    assert case in next(e for e in c.get("/api/due").json()["events"] if e["event"] == "two")["learning"]


def test_today_offers_the_check_and_the_competition_week():
    from tests.test_player import node
    got = node("""await import(web + '/../tests/page_stub.mjs');
      const { store } = await import(web + '/store.js'), { homeHtml } = await import(web + '/home.js'), out = {};
      const row = n => [{ event: '333', due: [], unasked: Array.from({ length: n }, (_, i) => 'oll:' + (i + 1)) }], day = n => new Date(Date.now() + n * 864e5).toLocaleDateString('en-CA');
      out.few = homeHtml(row(2), '').includes('data-unasked='); out.some = homeHtml(row(12), '').includes('Check 10 of them'); out.comp = homeHtml([], '').includes('data-comp');
      store.setItem('unaskedOff', String(Date.now() + 1e6)); out.off = homeHtml(row(12), '').includes('data-unasked=');
      for (const n of [3, 1, 0, 20]) { store.setItem('compWeek', JSON.stringify({ date: day(n), events: ['3x3'] })); out['in' + n] = (/<h3>Competition week<\/h3>.*?<b>([^<]*)/.exec(homeHtml([], '')) || [])[1] || null; }
      store.setItem('compWeek', 'null'); out.broken = homeHtml([], '').includes('data-comp');
      console.log(JSON.stringify(out)); process.exit(0);""", None)
    assert not got["few"] and got["some"] and not got["off"] and not got["comp"] and not got["broken"]
    assert [got["in3"], got["in1"], got["in0"], got["in20"]] == ["3 days to your competition", "Your competition is tomorrow", "Competition day", None]
