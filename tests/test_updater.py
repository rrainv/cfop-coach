import hashlib, os, tempfile
os.environ.setdefault("CFOP_NO_RANDSTATE", "1")
os.environ.setdefault("CFOP_DB", os.path.join(tempfile.mkdtemp(), "t.db"))
import pytest
from fastapi.testclient import TestClient

from app import updater
from app.main import app

c = TestClient(app)


def release(tag, data=b"new exe"):
    return {"tag_name": tag, "body": "notes", "assets": [{"name": "CFOPCoach.exe", "size": len(data),
                                                          "digest": "sha256:" + hashlib.sha256(data).hexdigest()}]}


def test_versions_compare_numerically():
    assert updater.parse_version("v0.10.0") > updater.parse_version("0.9.9")
    with pytest.raises(updater.UpdateError):
        updater.parse_version("latest")


@pytest.mark.parametrize("tag,newer", [("v99.0.0", True), ("v0.0.1", False), ("v" + updater.VERSION, False)])
def test_check_reports_only_newer_releases(monkeypatch, tag, newer):
    monkeypatch.setattr(updater, "_latest_release", lambda: release(tag))
    r = c.get("/api/update/check").json()
    assert r["newer"] is newer and r["installable"] is False


def test_a_tampered_download_is_refused(tmp_path):
    good = release("v99.0.0")["assets"][0]
    f = tmp_path / "x.exe"
    f.write_bytes(b"new exe")
    updater.verify(f, good)
    f.write_bytes(b"evil ex")
    with pytest.raises(updater.UpdateError):
        updater.verify(f, good)
    with pytest.raises(updater.UpdateError):
        updater.verify(f, {**good, "digest": None})


def test_swap_replaces_and_keeps_the_old_one_aside(tmp_path):
    cur, new = tmp_path / "CFOPCoach.exe", tmp_path / "download.bin"
    cur.write_bytes(b"old")
    new.write_bytes(b"new")
    updater.swap(new, cur)
    assert cur.read_bytes() == b"new" and (tmp_path / "CFOPCoach.old.exe").read_bytes() == b"old"


def test_failed_swap_leaves_the_program_in_place(tmp_path, monkeypatch):
    cur, new = tmp_path / "CFOPCoach.exe", tmp_path / "download.bin"
    cur.write_bytes(b"old")
    new.write_bytes(b"new")
    real = os.replace
    monkeypatch.setattr(updater.os, "replace", lambda a, b: (_ for _ in ()).throw(OSError()) if str(a).endswith(".new.exe") else real(a, b))
    with pytest.raises(OSError):
        updater.swap(new, cur)
    assert cur.read_bytes() == b"old"


def test_install_needs_our_own_page_and_a_packaged_copy():
    assert c.post("/api/update/install").status_code == 403
    r = c.post("/api/update/install", headers={"x-cfop": "1"})
    assert r.status_code == 409 and "can't update itself" in r.json()["detail"]
    assert c.post("/api/update/restart", headers={"x-cfop": "1"}).status_code == 409


def test_an_app_moved_while_open_says_so_and_leaves_nothing_behind(tmp_path, monkeypatch):
    gone, new = tmp_path / "CFOPCoach.exe", tmp_path / "download"
    new.write_bytes(b"new")
    with pytest.raises(OSError):
        updater.swap(new, gone)
    assert sorted(p.name for p in tmp_path.iterdir()) == ["download"]
    monkeypatch.setattr(updater, "installable", lambda: True)
    monkeypatch.setattr(updater, "_latest_release", lambda: release("v99.0.0"))
    monkeypatch.setattr(updater.sys, "executable", str(gone))
    for action in (updater.install, updater.relaunch):
        with pytest.raises(updater.UpdateError, match="moved or renamed"):
            action()
