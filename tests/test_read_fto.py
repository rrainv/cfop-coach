"""The guide "Which FTO case is it?": its puzzles, and every rule he says, against the simulator."""
from pipeline import fto
from pipeline import fto_cases as fc
from tests.test_player import node, pytestmark  # noqa: F401  (needs node)

BACK = [i for i in fc.TOP_TRIANGLES if fc.KEYS[i][1] == "B"]
NAMED = {c["name"]: c for c in fc.load()["cases"] if c["set"] == "triple"}
up = lambda s: sum(fc._on(s, c, "U") == "U" for c in fc.TOP)
wrong = lambda s: [i for i in fc.TOP_TRIANGLES if s[i] != fc.SOLVED[i]]
blue = lambda s: sum(fc.COLOURS[s[i]] == "B" for i in BACK)


def ask(code):
    return node(f"await import(web + '/../tests/page_stub.mjs'); const g = await import(web + '/read-fto.js'); console.log(JSON.stringify({code})); process.exit(0)", None)


def test_the_corner_puzzles():
    got = ask("g.CORNERS")
    assert {n for *_, n in got} == set(NAMED) and len(got) == 5
    for setup, place, white, name in got:
        s = fc._after(setup, fc.SOLVED)
        assert (fc.CORNER_NAME[fc._corner_at(s, fc.FRONT)], up(s)) == (place, white), name
        assert fc.matches(fc.colours(s)) == [{"case": NAMED[name]["id"], "turn": "", "last": ""}]


def test_the_corner_rules():
    """White is on top once or three times, and the corner in front tells about all three."""
    states = fc._triple_states() | {fc.SOLVED}
    assert len(states) == 12 and {up(s) for s in states} == {1, 3}
    seen = {}
    for s in states:
        at = tuple(fc._corner_at(s, c) for c in fc.TOP)
        assert seen.setdefault(at[0], at) == at and (at[0] == fc.FRONT) == (at == fc.TOP)
    # the two words for a case tell all five apart, however the top is held
    for c in NAMED.values():
        looks = {(fc._corner_at(fc.turned(fc._pattern(c), k, True), fc.FRONT) == fc.FRONT, up(fc.turned(fc._pattern(c), k, True))) for k in range(3)}
        assert len(looks) == 1
    sides = {c: {f for f in c if f in "RLB"} for c in fc.TOP}
    assert sides[fc.FRONT] == {"R", "L"} and sides[fc.RIGHT] == {"R", "B"} and sides[fc.LEFT] == {"L", "B"}


def test_the_triangle_puzzles():
    got = ask("g.TRIANGLES")
    for setup, n, back in got:
        s = fc._after(setup, fc.SOLVED)
        assert all(s[i] == fc.SOLVED[i] for i in range(72) if i not in fc.TOP_TRIANGLES), setup
        assert (len(wrong(s)), blue(s)) == (n, back), setup
    assert {n for _, n, _ in got} == {2, 3, 4, 5, 6} and {b for *_, b in got} == {0, 1, 2}


def test_the_triangle_rules():
    states = fc._triangle_states()
    assert min(len(wrong(s)) for s in states) == 2                           # never just one
    for s in states:
        assert sorted(fc.COLOURS[s[i]] for i in fc.TOP_TRIANGLES) == list("BBLLRR")
        if len(wrong(s)) == 3:
            assert sorted(fc.KEYS[i][1] for i in wrong(s)) == sorted(fc.COLOURS[s[i]] for i in wrong(s)) == list("BLR")
    assert len([c for c in fc.load()["cases"] if c["set"] == "tri3"]) == 8
    assert fto.OPPOSITE["B"] == "F"                                          # so the two on B are out of sight
