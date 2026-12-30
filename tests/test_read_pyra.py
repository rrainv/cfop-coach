"""The guide "Which Pyraminx case is it?": its puzzles are cases of the library, and its numbers and words are right."""
import json
import re
from collections import Counter, defaultdict
from pathlib import Path

from pipeline import pyra
from tests.test_player import node

ROOT = Path(__file__).resolve().parent.parent
TEXT = (ROOT / "web" / "read-pyra.js").read_text("utf-8")
CASES = [c for c in json.loads((ROOT / "data" / "pyra_cases.json").read_text("utf-8"))["cases"] if c["set"] in ("l4e", "l3e")]
TURNS = ("", "U", "U'")


def const(name):
    return node("await import(web + '/../tests/page_stub.mjs'); const g = await import(web + '/read-pyra.js'); console.log(JSON.stringify(g[data])); process.exit(0)", name)


def net(setup):
    return pyra.net(setup)


def place(n):
    f = n["F"]
    return "right" if f[3] == "Y" else "left" if f[1] == "Y" else "flipped" if f[6] == "Y" else "done"


def seen(n):
    """The front and the right side, all the guide asks you to look at."""
    return n["F"] + n["R"]


def bars(n):
    f = n["F"]
    return f[2] in (f[1], f[3]), f[6] == f[2]


# a turn of the top before the case is the last turn of the solve, one after it is how you hold the top: the case stays the same
STATES = [(c, net(f"{a} {c['setup']} {b}".strip())) for c in CASES for a in TURNS for b in TURNS]
ALL = defaultdict(set)
for _c, _n in STATES:
    ALL[json.dumps(_n, sort_keys=True)].add(_c["id"])


def case_of(setup):
    ids = ALL[json.dumps(net(setup), sort_keys=True)]
    assert len(ids) == 1, setup
    return next(iter(ids))


def test_the_puzzles_are_cases_and_their_places_are_right():
    names = {"right": "At the top right", "left": "At the top left", "flipped": "In its place, flipped", "done": "In its place, right"}
    places = const("PLACES")
    assert [names[place(net(s))] for s, _ in places] == [n for _, n in places] and len(places) == 4
    for s, _ in places:
        case_of(s)


def test_a_bar_tells_each_pair_apart():
    for a, b in const("PAIRS"):
        assert case_of(a) != case_of(b)
        assert place(net(a)) == place(net(b)) and bars(net(a)) != bars(net(b)), (a, b)


def test_the_page_reads_the_same_looks():
    pairs = [s for p in const("PAIRS") for s in p]
    got = node("""await import(web + '/../tests/page_stub.mjs'); const g = await import(web + '/read-pyra.js'), p = await import(web + '/pyra3d.js');
        console.log(JSON.stringify(data.map(s => { const l = g.looks(p.apply(p.solved(), s)); return [l.bar, l.down]; }))); process.exit(0)""", pairs)
    assert [tuple(x) for x in got] == [bars(net(s)) for s in pairs]


def test_the_numbers():
    n = Counter(c["yellow"] for c in CASES)
    assert n == {"right": 12, "left": 12, "flipped": 6, "done": 5} and sum(n.values()) == 35
    assert "there are 35 cases" in TEXT and "with 12 cases each" in TEXT and "with 6 cases" in TEXT and "with the 5 you" in TEXT


def test_what_the_questions_show():
    (sexy, sledge), (_, _), *_ = const("PAIRS")
    first = net(const("PLACES")[0][0])["F"]
    assert first[3] == "Y" and "Y" not in (first[1], first[6])
    f = net(sledge)["F"]
    assert f[1] == f[2] != f[3]                                                             # "a bar on the left"
    assert bars(net(sexy)) == (False, True) and place(net(sexy)) == place(net(sledge))


def test_the_front_and_the_right_side_are_enough():
    """With the yellow edge turned to where it looks at you, no two cases of a place look the same."""
    looks = defaultdict(set)
    for c, n in STATES:
        if c["yellow"] not in ("right", "left") or place(n) == c["yellow"]:
            looks[place(n), seen(n)].add(c["id"])
    assert all(len(ids) == 1 for ids in looks.values())


def test_the_left_half_is_the_right_half_in_the_mirror():
    swap = {"L": "R", "R": "L", "U": "U", "B": "B"}
    def mirror(s):
        return " ".join(swap[m[0]] + ("" if m.endswith("'") else "'") for m in s.split())
    by = {c["id"]: c for c in CASES}
    right = {c["id"] for c in CASES if c["yellow"] == "right"}
    assert {by[case_of(mirror(by[i]["setup"]))]["yellow"] for i in right} == {"left"}
    assert len({case_of(mirror(by[i]["setup"])) for i in right}) == 12


def test_the_words_are_plain():
    assert "\u2013" not in TEXT and "\u2014" not in TEXT
    for s in re.findall(r"(?:say|title): [`'\"]((?:[^`'\"\\]|\\.)+)", TEXT):
        assert "!" not in s, s
