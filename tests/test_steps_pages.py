"""The step times on the real pages: every button to a drill opens what it names, and the choice is kept per event."""
import html, json, os, re, shutil, socket, subprocess, tempfile, threading, time
from pathlib import Path

os.environ.setdefault("CFOP_DB", os.path.join(tempfile.mkdtemp(), "t.db"))

import pytest
import uvicorn

from app import main

ROOT = Path(__file__).resolve().parent.parent
TEXT = {"oh": "oh", "two": "two", "mega": "mega", "sq": "sq", "fto": "fto", "roux": "roux", "pyra": "pyra", "skewb": "skewb"}


@pytest.fixture(scope="module")
def ran():
    if not shutil.which("node"):
        pytest.skip("needs node")
    with main.con:
        for i in range(3):
            main.con.execute("INSERT INTO solves(event,session,scramble,time_ms,penalty,splits,extra,ts) VALUES('skewb','main','R',?,'',?,'{\"steps\": \"skewb\"}','')",
                             (7000 + i, json.dumps([3000, 4000 + i])))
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
    r = subprocess.run([shutil.which("node"), str(ROOT / "tests" / "steps_run.mjs")], env=env, capture_output=True, text=True, encoding="utf-8", timeout=200)
    server.should_exit = True
    thread.join(20)
    line = next((x for x in r.stdout.splitlines() if x.startswith("RESULT")), None)
    assert line, r.stdout[-3000:] + r.stderr[-3000:]
    return json.loads(line[6:])


def titles(page):
    """The lessons of a page, id to title."""
    if page in ("four", "five", "six", "seven"):
        parts = re.split(r"const (?:FIVE|SIX|SEVEN) = ", (ROOT / "web" / "big-text.js").read_text("utf-8"))
        text = parts[("four", "five", "six", "seven").index(page)]
    else:
        text = (ROOT / "web" / f"{TEXT[page]}-text.js").read_text("utf-8")
    return {m[0]: m[1] for m in re.findall(r"\{ id: '([\w-]+)',[^\n]*?title: '([^']*)'", text)}


def test_every_practise_button_opens_the_thing_it_names(ran):
    """Catches a lesson or drill id that does not exist: those pages fall back to their first one."""
    assert len(ran["targets"]) > 40
    for key, shown in ran["targets"].items():
        page, arg = key.split("|")
        assert not shown.startswith("FAILED") and len(shown) > 200, (key, shown[:200])
        if arg.startswith("lesson:"):
            assert html.escape(titles(page)[arg[7:]], quote=False) in html.unescape(shown), key
        elif arg.startswith("practice:") and page not in ("fourbld", "fivebld"):
            assert re.search(rf'data-(?:go|to)="{arg}" class="[^"]*\bon\b', shown) or re.search(rf'class="[^"]*\bon\b[^"]*" data-go="{arg}"', shown), (key, shown[:600])


# the targets that are neither a lesson nor a drill mode named in the address: the heading, and what is switched on
OPEN = {"ahead|": ("F2L", "Look ahead"), "cross|": ("Cross", None), "oll|": ("OLL", None), "pll|": ("PLL", None), "sets|pack:cmll": ("CMLL", None),
        "oh|plan": ("One-handed study plan", None), "bld|memo": ("Blindfolded: memo", None), "bld|train": ("Blindfolded: practice", None),
        **{f"{e}|practice:{k}": (f"{n} blindfolded practice", on) for e, n in (("fourbld", "4x4"), ("fivebld", "5x5"))
           for k, on in (("recall", "Recall after a pause"), ("solve", "One orbit blind"))}}


def test_the_other_buttons_open_their_page(ran):
    """Catches a page or mode name that falls through to another page."""
    assert set(OPEN) <= set(ran["targets"])
    for key, (head, on) in OPEN.items():
        shown = ran["targets"][key]
        assert re.search(rf"<h[12][^>]*>{re.escape(head)}", shown), (key, shown[:300])
        assert on is None or re.search(rf'class="on"[^>]*>{on}', shown), (key, on)


def test_the_timer_keeps_the_choice_of_each_event(ran):
    assert ran["chosen"][0] and "Three cross edges" in ran["chosen"][1]
    assert ran["again"] and not ran["other"] and ran["three"]


def test_the_statistics_show_the_steps_of_the_event_even_with_few_solves(ran):
    assert "Where your time goes" in ran["stats"] and "First layer" in ran["stats"] and 'data-practise="skewb|practice:layer"' in ran["stats"]
