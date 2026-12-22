import os, tempfile
os.environ.setdefault("CFOP_NO_RANDSTATE", "1")
os.environ.setdefault("CFOP_DB", os.path.join(tempfile.mkdtemp(), "t.db"))
from fastapi.testclient import TestClient

import winmemory
from app.main import app

c = TestClient(app)


def test_window_memory_falls_back_on_bad_or_silly_files(tmp_path, monkeypatch):
    monkeypatch.setattr(winmemory, "_file", lambda: tmp_path / "window.json")
    assert winmemory.load_window() == winmemory.DEFAULT
    (tmp_path / "window.json").write_text("{not json")
    assert winmemory.load_window() == winmemory.DEFAULT
    (tmp_path / "window.json").write_text('{"width": 10, "height": 99999, "maximized": true}')
    assert winmemory.load_window() == {"width": 900, "height": 4320, "maximized": True}


def test_custom_oll_alg_gets_its_own_angle_and_description():
    assert c.post("/api/custom_alg/oll/27", json={"alg": "y2 R U R' U R U2 R'"}).status_code == 200
    st = c.get("/api/state").json()["oll:27"]
    info = st["custom_info"][-1]
    assert len(info["exec_mask"]) == 21 and info["recog"]["hold"]


def test_session_names_with_awkward_characters_can_be_deleted():
    name = "a/b & c#"
    c.post("/api/solves", json={"event": "3x3", "session": name, "time_ms": 1000})
    assert c.get("/api/solves", params={"event": "3x3", "session": name}).json()["stats"]["count"] == 1
    assert c.delete("/api/sessions/3x3/a%2Fb%20%26%20c%23").json()["deleted"] == 1
