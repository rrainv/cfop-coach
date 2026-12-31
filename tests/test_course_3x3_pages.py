"""The 3x3 course pages, drawn in Node with the stub page against this server: the lists, every lesson, and where its buttons lead."""
import json, os, shutil, socket, subprocess, tempfile, threading, time
from pathlib import Path

os.environ.setdefault("CFOP_DB", os.path.join(tempfile.mkdtemp(), "t.db"))

import pytest
import uvicorn

from app import main

ROOT = Path(__file__).resolve().parent.parent


@pytest.fixture(scope="module")
def ran():
    if not shutil.which("node"):
        pytest.skip("needs node")
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        port = s.getsockname()[1]
    server = uvicorn.Server(uvicorn.Config(main.app, host="127.0.0.1", port=port, log_level="error"))
    thread = threading.Thread(target=server.run, daemon=True)
    thread.start()
    until = time.monotonic() + 60
    while not server.started and time.monotonic() < until:
        time.sleep(.05)
    env = {**os.environ, "BASE": f"http://127.0.0.1:{port}", "WEB": (ROOT / "web").as_uri()}
    r = subprocess.run([shutil.which("node"), str(ROOT / "tests" / "course_run.mjs")], env=env, capture_output=True, text=True, encoding="utf-8", timeout=180)
    server.should_exit = True
    thread.join(20)
    line = next((x for x in r.stdout.splitlines() if x.startswith("RESULT")), None)
    assert "UNHANDLED" not in r.stdout, r.stdout[-2000:]
    assert line, r.stdout[-2000:] + r.stderr[-2000:]
    return json.loads(line[6:])


def test_the_lessons_page_is_in_the_order_of_a_solve(ran):
    heads = ["Your first solve", "The cross", "First two layers: the idea", "The cases, one situation at a time", "Choosing pairs", "The last layer", "Putting it together"]
    at = [ran["list"].index(f"<h2>{h}") for h in heads]
    assert at == sorted(at)


def test_every_lesson_and_guide_draws(ran):
    for lid, html in ran["route"].items():
        assert 'class="page rlesson"' in html and f'data-did="333:{lid}"' in html, lid
    assert "Now do it" in ran["route"]["cross-order"] and 'class="lsteps"' in ran["route"]["f2l-hide"] and "<table" in ran["route"]["cross-mistakes"]
    assert "Hands:" in ran["guides"]["whole-solve"] and ran["guides"]["reading-pll"].count("<table") == 3
    assert 'data-go="ahead:follow"' in ran["guides"]["look-ahead"] and "Now do it" in ran["guides"]["learn-alg"]
    assert 'class="lsteps"' in ran["group"]


def test_now_do_it_opens_what_it_says(ran):
    assert ran["inspect"] == ["cross", "inspect"] and ran["plain"] == ["cross", ""] and ran["plus"] is True
    assert ran["lesson"] and ran["type"] == "type"
