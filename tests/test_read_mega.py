"""The guide "Which Megaminx case is it?": its puzzles, and its rule for the way twisted corners look."""
import json
from itertools import product
from pathlib import Path

from tests.test_player import node

ROOT = Path(__file__).resolve().parent.parent
CASES = {c["name"]: c for c in json.loads((ROOT / "data" / "mega_cases.json").read_text("utf-8"))["cases"] if c["set"] in ("eo", "co")}
CORNERS = {n: c for n, c in CASES.items() if c["set"] == "co"}
TURNS = ("", " U", " U2", " U2'", " U'")


def ask(code, data=None):
    return node(f"await import(web + '/../tests/page_stub.mjs'); const g = await import(web + '/read-mega.js'), m = await import(web + '/mega3d.js'); const at = s => m.apply(m.solved(), s); console.log(JSON.stringify({code})); process.exit(0)", data)


def test_the_rule_holds_for_every_way_the_corners_can_be():
    """All 81 ways: three look the same way, two and four half and half, five are four and one. And every one is a case of the library."""
    seen = set()
    for t in ask("data.map(s => g.twists(at(s)))", [c["setup"] + u for c in CORNERS.values() for u in TURNS]):
        n = sorted((t.count("left"), t.count("right")))
        assert n in ([1, 1], [0, 3], [2, 2], [1, 4])
        seen.add(tuple(t))
    allowed = {t for t in product(("", "left", "right"), repeat=5) if (t.count("left") - t.count("right")) % 3 == 0 and any(t)}
    assert seen == allowed and len(seen) == 80


def test_left_is_left():
    """Corners 5, as its clue says: grey in front at the right end, which is the left side of the front right corner."""
    assert "In front: grey at the right end" in CORNERS["Corners 5"]["clue"]
    assert ask("g.twists(at(data))", CORNERS["Corners 5"]["setup"])[3] == "left"
    assert ask("[g.TRIOS[0][0], g.EDGES[0][0]]") == [CORNERS["Corners 5"]["setup"], CASES["Two apart"]["setup"]]


def test_the_edge_puzzles():
    for (setup, name), f in zip(*ask("[g.EDGES, g.EDGES.map(e => g.flipped(at(e[0])))]")):
        i = [k for k, x in enumerate(f) if x]
        side = len(i) == 2 and (i[1] - i[0]) in (1, 4)
        assert name == {0: "None is flipped", 4: "Four are flipped"}.get(len(i), "Two, side by side" if side else "Two, with one between them"), setup
    front, back_right = 4, 2                                    # clockwise from the left: left, back left, back right, right, front
    assert [k for k, x in enumerate(ask("g.flipped(at(g.EDGES[0][0]))")) if x] == [back_right, front]


def test_the_corner_puzzles():
    known = {}
    names = [n for n in CORNERS for _ in TURNS]
    for n, t in zip(names, ask("data.map(s => g.twists(at(s)))", [CORNERS[n]["setup"] + u for n in CORNERS for u in TURNS])):
        known[tuple(t)] = n
    for (setup, lie, way, name), t in zip(*ask("[g.TRIOS, g.TRIOS.map(e => g.twists(at(e[0])))]")):
        good = [k for k, x in enumerate(t) if not x]
        assert known[tuple(t)] == name and t.count(way) == 3
        assert ("next to" in lie) == ((good[1] - good[0]) in (1, 4)), setup
    used = set()
    for a, b in ask("g.TWINS.map(p => p.map(s => g.twists(at(s))))"):
        assert [not x for x in a] == [not x for x in b] and a != b
        used |= {known[tuple(a)], known[tuple(b)]}
    assert used == set(CORNERS)
    assert not any(any(f) for f in ask("g.TWINS.flat().concat(g.TRIOS.map(t => t[0])).map(s => g.flipped(at(s)))"))
