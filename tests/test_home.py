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
