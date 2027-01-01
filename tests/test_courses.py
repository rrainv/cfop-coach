"""The lessons you practise in, of every event: each round can be played, each link leads somewhere, and the plans are complete."""
import json, os, re, shutil, socket, subprocess, threading, time
from pathlib import Path

import pytest
import uvicorn

ROOT = Path(__file__).resolve().parent.parent
FILE = {"333": "start", "four": "big", "five": "big", "six": "big", "seven": "big", "fourbld": "bigbld", "fivebld": "bigbld"}
EVENTS = ["333", "two", "pyra", "skewb", "mega", "sq", "fto", "oh", "roux", "four", "five", "six", "seven", "fourbld", "fivebld", "mbld", "fmc"]
WANT = [e for e in os.environ.get("COURSES", "").split(",") if e] or EVENTS          # COURSES=two,pyra tests only these
# the pages app.js really opens, not a list of our own: a link to "ahead" led nowhere for weeks
APP = (ROOT / "web" / "app.js").read_text("utf-8")
PAGES = set(re.findall(r"(\w+): (?:\(|from|plain|event|big)", APP.split("const PAGES = {")[1].split("const remembered")[0])) | {"oll", "f2l", "pll"} | set(re.findall(r"tab === '(ahead)'\) \{ store", APP))


@pytest.fixture(scope="module")
def site():
    if not shutil.which("node"):
        pytest.skip("needs node")
    from app import main
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0)); port = s.getsockname()[1]
    server = uvicorn.Server(uvicorn.Config(main.app, port=port, log_level="error"))
    thread = threading.Thread(target=server.run, daemon=True); thread.start()
    until = time.monotonic() + 60
    while not server.started and time.monotonic() < until:
        time.sleep(.05)
    yield f"http://127.0.0.1:{port}"
    server.should_exit = True
    thread.join(20)


SEEN = {}


@pytest.fixture(params=WANT)
def course(request, site):
    e = request.param
    if e not in SEEN:
        env = {**os.environ, "BASE": site, "WEB": (ROOT / "web").as_uri(), "EVENT": e, "FILE": FILE.get(e, e)}
        r = subprocess.run([shutil.which("node"), str(ROOT / "tests" / "courses_run.mjs")], env=env, capture_output=True, text=True, encoding="utf-8", timeout=200)
        line = next((x for x in r.stdout.splitlines() if x.startswith("RESULT")), None)
        odd = [x for x in r.stdout.splitlines() if "UNHANDLED" in x]
        SEEN[e] = json.loads(line[6:]) if line and not odd else "\n".join(odd) or r.stdout[-3000:] + r.stderr[-3000:]
    assert isinstance(SEEN[e], dict), SEEN[e]
    return SEEN[e]


def test_every_lesson_has_one_thing_to_keep_and_most_have_rounds(course):
    assert set(course["keys"]) == set(course["lessons"])
    assert set(course["rounds"]) <= set(course["lessons"])
    assert len(course["rounds"]) >= .7 * len(course["lessons"]), sorted(set(course["lessons"]) - set(course["rounds"]))
    assert all(len(k) <= 130 for k in course["keys"].values()), [k for k in course["keys"].values() if len(k) > 130]


def test_every_round_can_be_played(course):
    for lesson, rows in course["rounds"].items():
        for r in rows:
            assert "failed" not in r, (lesson, r)
            assert len(r["html"]) > 40, (lesson, r)
            assert r.get("cases", 9) > 1, (lesson, r)
            if r["kind"] == "ask":
                assert len(r["questions"]) >= 5, (lesson, "at least five questions, so that a passed lesson was not learned by heart")
                assert all(n >= 3 and n == different and why for _, n, different, why in r["questions"]), (lesson, r["questions"])
            if r["bar"]:
                assert 1 <= r["bar"].get("check", 2) <= r["bar"].get("need", 4) <= r["bar"].get("of", 5) <= 5, lesson


def test_what_went_wrong_can_be_kept(course):
    from app.skills_api import NAME, SLIP
    for lesson, names in course["slips"].items():
        assert NAME.fullmatch(lesson) and all(SLIP.fullmatch(x) for x in names), (lesson, names)


def test_the_check_up_has_rounds_the_app_judges(course):
    assert 3 <= len(course["check"]) <= 6
    for lesson in course["check"]:
        assert course["rounds"][lesson][0]["kind"] != "do", lesson
    assert not course["selfJudged"]


def test_every_plan_is_complete_and_leads_somewhere(course):
    assert len(course["stuck"]) >= 5
    names, ids = [w for w in course["watch"] if isinstance(w, str)], [t["id"] for t in course["stuck"]]
    assert len(set(ids)) == len(ids)
    assert all(any(s in t["stages"] for t in course["stuck"]) for s in "smf"), "each stage has something"
    for t in course["stuck"]:
        assert t["watch"] in names and t["points"] == ["boolean", "boolean"], t
        assert len(t["links"]) >= 2, t
        assert t["stages"] and set(t["stages"]) <= set("smf") and t["kind"] in course["kinds"], t
        assert t["not"] in ids and t["not"] != t["id"], (t["id"], "says where to look when it is not this one", t["not"])
        for to in t["links"]:
            assert to and to[0] in PAGES, (t["id"], to)
            if to[0] == course["event"] and str(to[1]).startswith("lesson:"):
                assert to[1][7:] in course["lessons"], (t["id"], to)
    assert all(read is None or isinstance(read, (int, float)) for _, read, *_ in (w for w in course["watch"] if not isinstance(w, str)))


def test_the_words_are_plain(course):
    for x in course["text"]:
        assert not re.search("[\u2013\u2014]", x), x
        assert not re.search(r"\b(great|awesome|streak|well done|perfect!)\b", x, re.I), x
        assert len(x) <= 330, x


def test_every_page_opens(course):
    assert all(isinstance(n, int) and n > 80 for n in course["pages"].values()), {k: v for k, v in course["pages"].items() if not isinstance(v, int) or v <= 80}


def test_the_rules_of_a_round():
    """The first sentence of a slip is what you see, the rest is what to do."""
    if not shutil.which("node"):
        pytest.skip("needs node")
    web = (ROOT / "web").as_uri()
    code = f"const m = await import('{web}/course-rules.js'); console.log(JSON.stringify([m.slipsOf({{ id: 'a', slips: ['It is wrong. Turn it back.'] }})['a-1'], m.choicesOf([1, 2, 3, 4, 5], 4, 3).includes(4), m.choicesOf([1, 2, 3], 2, 3), m.other([1, 2], 1), m.other([1], 1), m.split('The cross broke: turn back. Every R needs its R.'), m.standsStill({{}})]))"
    r = subprocess.run(["node", "--input-type=module", "-e", code], capture_output=True, text=True, encoding="utf-8")
    assert json.loads(r.stdout) == [{"what": "It is wrong.", "fix": "Turn it back."}, True, [1, 2, 3], 2, 1, {"what": "The cross broke.", "fix": "Turn back. Every R needs its R."}, False], r.stderr
