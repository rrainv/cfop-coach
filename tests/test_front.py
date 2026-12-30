"""The outermost layer: files from memory, and who may ask."""
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.front import POLICY, TYPES, Front
from app.main import app

WEB = Path(__file__).resolve().parent.parent / "web"
c = TestClient(app)


def test_every_file_of_the_app_arrives_whole_and_typed():
    files = [f for f in WEB.rglob("*") if f.is_file()]
    assert len(files) > 200 and {f.suffix for f in files} <= set(TYPES)
    for f in files:
        r = c.get("/" + f.relative_to(WEB).as_posix())
        assert r.status_code == 200 and r.content == f.read_bytes(), f
        assert r.headers["content-type"].encode() == TYPES[f.suffix] and r.headers["cache-control"] == "no-cache"
        assert r.headers["content-security-policy"] == POLICY and r.headers["x-content-type-options"] == "nosniff"
    assert c.get("/").content == (WEB / "index.html").read_bytes()


def test_an_unchanged_file_is_not_sent_again():
    first = c.get("/app.js")
    again = c.get("/app.js", headers={"if-none-match": first.headers["etag"]})
    assert again.status_code == 304 and again.content == b""
    assert c.get("/app.js", headers={"if-none-match": '"old"'}).content == first.content
    head = c.head("/app.js")
    assert head.status_code == 200 and head.content == b"" and int(head.headers["content-length"]) == len(first.content)


def test_a_changed_file_is_read_again(tmp_path):
    f = tmp_path / "a.js"
    f.write_text("1")
    front = TestClient(Front(app, tmp_path))
    old = front.get("/a.js")
    f.write_text("let two = 2")
    new = front.get("/a.js", headers={"if-none-match": old.headers["etag"]})
    assert old.text == "1" and new.status_code == 200 and new.text == "let two = 2"
    f.unlink()
    assert front.get("/a.js").status_code == 404


@pytest.mark.parametrize("path", ["/../app/main.py", "/%2e%2e/app/main.py", "/..%5capp%5cmain.py", "/%2e%2e%2fCLAUDE.md", "/C:/Windows/win.ini", "/lang", "/nothing.js",
                                  "/%00.js", "//etc/passwd", "/app.js/", "/lang/../../app/main.py"])
def test_nothing_outside_the_folder(path):
    r = c.get(path)
    assert r.status_code in (404, 405) or "/app.js" in path and r.status_code < 500, (path, r.status_code)
    assert "FastAPI" not in r.text


def test_other_spellings_of_a_name_are_not_kept(tmp_path):
    (tmp_path / "a.js").write_text("1")
    front = Front(app, tmp_path)
    assert front._file("/a.js")
    for name in ("/a.js ", "/a.js  ", "/a.js.", "/A.js", "/A.JS", "/./a.js"):
        try:
            assert front._file(name) is None, name
        except OSError:
            pass
    assert list(front.kept) == ["a.js"]


def test_strangers_are_refused():
    for path in ("/app.js", "/", "/api/version"):
        assert c.get(path, headers={"host": "evil.example"}).status_code == 403
        assert c.get(path, headers={"host": "127.0.0.1.evil.example"}).status_code == 403
        assert c.get(path, headers={"host": "[bad"}).status_code == 403
        assert c.get(path, headers={"host": "localhost:8765"}).status_code == 200
    for h in ({"origin": "http://evil.example"}, {"origin": "null"}, {"sec-fetch-site": "cross-site"}):
        assert c.put("/api/prefs", json={}, headers=h).status_code == 403
