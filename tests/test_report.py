"""Bug reports: what is noted, what is taken out of it, and the mail that opens."""
import json, logging, shutil, subprocess
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app import report_api as rep
from version import VERSION

ROOT = Path(__file__).resolve().parent.parent
OWN = {"x-cfop": "1"}


@pytest.fixture
def made(tmp_path):
    app, root = FastAPI(), logging.getLogger()
    before = list(root.handlers)
    log = rep.install(app, tmp_path)

    @app.get("/breaks")
    def breaks():
        raise KeyError("no such case")
    yield TestClient(app, raise_server_exceptions=False), log
    root.handlers[:] = before


def test_the_real_app_answers():
    from app.main import app
    r = TestClient(app).get("/api/report").json()
    assert r["address"] == rep.ADDRESS and r["version"] == VERSION and r["system"]


def test_an_unexpected_error_is_noted_and_still_an_error(made):
    c, log = made
    assert c.get("/breaks?word=secret").status_code == 500
    text = c.get("/api/report").json()["log"]
    assert "server GET /breaks" in text and "KeyError" in text and VERSION in text and "secret" not in text
    logging.getLogger("x").warning("a backup could not be restored")
    assert "a backup could not be restored" in log.read()


def test_names_of_folders_and_people_are_taken_out(monkeypatch):
    monkeypatch.setenv("USERPROFILE", r"D:\People\Ann Lee")
    for path in (r"D:\People\Ann Lee\x.py", "D:/people/ann lee/x.py", r"D:\\People\\Ann Lee\\x.py", r"C:\Users\Ann Lee\x.py", "C:/Users/ann/x.py", r"C:\\Users\\ann\\x.py", r"\\srv\users\ann\x.py", r"C:\Users\Ann O'Lee\x.py"):
        got = rep.scrub(f'File "{path}", line 3')
        assert "ann" not in got.lower() and "lee" not in got.lower() and "x.py" in got and "line 3" in got, got
    assert rep.scrub("R U R' U'") == "R U R' U'"


def test_the_log_stays_small_and_does_not_repeat(tmp_path):
    log = rep.Log(tmp_path / "errors.log")
    log.add("page", "same"); log.add("page", "same")
    assert log.read().count("same") == 1
    for i in range(400):
        log.add("page", f"error {i} " + "x" * 300)
    assert len(log.read()) <= rep.KEEP and "error 399 " in log.read()
    assert len(log.tail()) <= rep.SHOW and log.tail().startswith("[") and "error 399 " in log.tail()
    rep.Log(tmp_path / "missing" / "errors.log").add("page", "no folder")          # says nothing, breaks nothing


def test_an_odd_character_does_not_cost_the_log(made):
    c, log = made
    log.add("page", "the first")
    assert c.post("/api/report/error", content=b'{"text": "x \\ud83d"}', headers={**OWN, "content-type": "application/json"}).status_code == 200
    assert "the first" in log.read() and "x ?" in log.read()
    assert rep.mail_link("bug", "x \ud83d")[1]


def test_a_broken_database_is_noted_and_can_be_reported(tmp_path, monkeypatch):
    from app.main import app
    def broken():
        raise RuntimeError("database disk image is malformed")
    monkeypatch.setattr(app.state.profiles, "mark", broken)
    c = TestClient(app, raise_server_exceptions=False)
    assert c.get("/api/state").status_code == 500
    r = c.get("/api/report")
    assert r.status_code == 200 and "disk image is malformed" in r.json()["log"]


def test_only_the_app_itself_may_note_or_open_mail(made, monkeypatch):
    c, log = made
    opened = []
    monkeypatch.setattr(rep, "_open", opened.append)
    assert c.post("/api/report/mail", json={"kind": "bug", "text": "x"}).status_code == 403
    assert c.post("/api/report/error", json={"text": "x"}).status_code == 403
    assert not opened and not log.read()
    assert c.post("/api/report/error", json={"where": "error two", "text": "TypeError: x"}, headers=OWN).json() == {"ok": True}
    assert "page error two" in log.read()


def test_the_mail_goes_to_the_address_with_the_text(made, monkeypatch):
    c, _ = made
    opened = []
    monkeypatch.setattr(rep, "_open", opened.append)
    text = "It broke & I saw 50% + more?\nBcc: someone@example.com"
    assert c.post("/api/report/mail", json={"kind": "bug", "text": text}, headers=OWN).json() == {"whole": True}
    u = urlsplit(opened[0])
    q = parse_qs(u.query)
    assert (u.scheme, u.path) == ("mailto", rep.ADDRESS) and set(q) == {"subject", "body"}
    assert q["body"][0].replace("\r\n", "\n") == text and "Bug report" in q["subject"][0]
    assert c.post("/api/report/mail", json={"kind": "idea", "text": "long " * 900}, headers=OWN).json() == {"whole": False}
    assert len(opened[1]) <= rep.LINK and "Paste" not in opened[1]                    # nothing was copied
    link, whole = rep.mail_link("bug", "x" * 5000, "My message", True)
    assert not whole and "My%20message" in link and "Paste" in link
    link, whole = rep.mail_link("bug", "x" * 9000, "y" * 4000, True)
    assert not whole and "Paste" in link and len(link) <= rep.LINK
    for bad in ({"kind": "x", "text": "a"}, {"kind": "bug", "text": " "}, {"kind": "bug"}):
        assert c.post("/api/report/mail", json=bad, headers=OWN).status_code == 422


def test_no_mail_program_is_said(made, monkeypatch):
    def none(_):
        raise OSError("no program")
    monkeypatch.setattr(rep, "_open", none)
    assert made[0].post("/api/report/mail", json={"kind": "bug", "text": "x"}, headers=OWN).status_code == 409


@pytest.mark.skipif(not shutil.which("node"), reason="needs node")
def test_the_text_of_the_report():
    code = """globalThis.document = { querySelector: () => null }; globalThis.addEventListener = () => {};
      const { reportText } = await import(process.argv[1]); const i = { version: '1.2.3', system: 'Windows 11', log: 'LOG' };
      console.log(JSON.stringify([['bug', true], ['bug', false], ['idea', true]].map(([kind, details]) => reportText({ kind, details, text: ' hi ' }, i, 'timer'))))"""
    r = subprocess.run([shutil.which("node"), "--input-type=module", "-e", code, (ROOT / "web/report.js").as_uri()], capture_output=True, text=True, encoding="utf-8")
    assert r.returncode == 0, r.stderr
    bug, plain, idea = json.loads(r.stdout)
    assert bug.startswith("hi\n") and all(x in bug for x in ("1.2.3", "Page: timer", "LOG")) and plain == "hi"
    assert "1.2.3" in idea and "LOG" not in idea and "Page" not in idea


@pytest.mark.skipif(not shutil.which("node"), reason="needs node")
def test_which_page_errors_are_noted():
    code = """globalThis.document = { querySelector: () => null };
      const { worth } = await import(process.argv[1]); const e = m => ({ message: m });
      const out = [worth(e('a'), 0), worth(e('a'), 1000), worth(e('b'), 1000), worth(e('a'), 70000), worth({ message: 'no', status: 422 }, 70000), worth({ name: 'AbortError' }, 70000)];
      let n = 0; for (let i = 0; i < 100; i++) n += worth(e('m' + i), 200000); console.log(JSON.stringify([out, n, worth(e('later'), 300000)]))"""
    r = subprocess.run([shutil.which("node"), "--input-type=module", "-e", code, (ROOT / "web/report.js").as_uri()], capture_output=True, text=True, encoding="utf-8")
    assert r.returncode == 0, r.stderr
    assert json.loads(r.stdout) == [[True, False, True, True, False, False], 20, True]


def test_both_sides_know_the_same_address():
    assert f"'{rep.ADDRESS}'" in (ROOT / "web/report.js").read_text("utf-8")
