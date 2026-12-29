"""The FTO library: every case there is, every alg played, clues that tell the cases apart."""
import random

from pipeline import fto
from pipeline import fto_cases as fc

CASES = fc.load()["cases"]
SET = lambda n: [c for c in CASES if c["set"] == n]


def whole(a):
    return fc.join(a["turn"], a["alg"], a["last"])


def does(c, a):
    """The alg on the simulator, from the position of the setup: everything the set has to finish is finished."""
    s = fto.play(whole(a), fto.play(c["setup"]))
    return all(not g or fc.COLOURS[g] == x for g, x in zip(fc.GOAL[c["set"]], s))


def test_every_case_is_there_once():
    assert [len(SET(n)) for n in fc.SETS] == [3, 24, 49, 5, 8, 27] and len(fc.by_id()) == len(CASES) == 116
    # positions: the slot's triple away from home (7), corner and two triangles (72), 40 ways three edges go round and 9
    # trades of two triangles, the formed triples (11), and the 89 ways of six triangles, 16 of them with three wrong
    assert [sum(c["odds"][0] for c in SET(n)) for n in fc.SETS] == [7, 72, 49, 11, 16, 73]
    assert all(c["odds"][1] == sum(x["odds"][0] for x in SET(c["set"])) for c in CASES)
    for n in fc.SETS:
        turns = range(1 if n == "centre3" else 3)
        seen = [frozenset(fc.turned(fc._pattern(c), k, n in fc.TOPSETS) for k in turns) for c in SET(n)]
        assert len(set().union(*seen)) == sum(map(len, seen)), n                        # no two are one case held two ways
        assert set().union(*seen) == {fc.turned(s, k, n in fc.TOPSETS) for s, _ in fc.cases_of(n) for k in turns}, n


def test_the_setup_shows_the_picture():
    for c in CASES:
        assert len(c["pic"]) == 72 and c["view"] == ("flat" if c["set"] in fc.TOPSETS else "net")
        assert all(p in ("X", x) for p, x in zip(c["pic"], fto.play(c["setup"]))), c["id"]


def test_every_alg_does_its_case():
    for c in CASES:
        assert 2 <= len(c["algs"]) <= 4 and len({a["alg"] for a in c["algs"]}) == len(c["algs"]), c["id"]
        for a in c["algs"]:
            assert does(c, a), (c["id"], a)
            assert a["last"] == fto.undo(a["turn"]) and a["turn"] in fc.TURNS and a["from"] == "app"
            assert a["moves"] == fto.length(a["alg"]) and fc.tidy(a["alg"].split()) == a["alg"].split(), (c["id"], a)
            assert fc.check(c["id"], a["alg"])["moves"] == a["moves"]
        price = [fc.cost(a["alg"]) for a in c["algs"]]
        assert price == sorted(price), c["id"]
    assert fc.check("triple-1", "R U") is None


def test_an_alg_does_not_care_how_the_rest_lies():
    """The stickers a case leaves grey, filled in other ways by short algs on the top."""
    rng = random.Random(7)
    mixers = fc._mixers()
    for c in SET("insert") + SET("join") + SET("centre3"):
        mix = fc.join(*(rng.choice(mixers) for _ in range(3)))
        setup = fc.join(mix, fto.undo(whole(c["algs"][0])))
        for a in c["algs"]:
            assert does({**c, "setup": setup}, a), (c["id"], a)


def test_what_is_called_shortest_is():
    """Read again for the short ones: no sequence of fewer face turns does the case as pictured."""
    short = [(c, a) for c in CASES for a in c["algs"] if a["shortest"] and a["moves"] <= 8]
    assert len(short) >= 8 and any(c["set"] == "triple" for c, _ in short)
    assert all(not a["turn"] and a["moves"] <= fc.LONG for c in CASES for a in c["algs"] if a["shortest"])
    back = {}
    for c, a in short[::max(1, len(short) // 8)]:
        goal = fc.GOAL[c["set"]]
        if goal not in back:
            *_, (_, back[goal]) = fc._reach(goal, tuple(fto.FACES), 4)
        for front, _ in fc._reach(fc._pattern(c), tuple(fto.FACES), 3):
            for s, way, _last in front:
                assert s not in back[goal] or len(fc.tidy(list(way + fc._reverse(back[goal][s])))) >= a["moves"], (c["id"], a)


def test_clues_tell_the_cases_apart():
    for n in fc.SETS:
        assert len({c["clue"] for c in SET(n)}) == len(SET(n)), n
    assert all(c["group"] in fc.GROUPS[c["set"]] for c in CASES) and len({c["name"] for c in CASES}) == len(CASES)
    text = str(fc.load())
    assert "\u2014" not in text and "\u2013" not in text


def test_what_a_triangle_clue_says_is_what_you_see():
    for c in SET("tri3") + SET("tri"):
        s = fto.play(c["setup"])
        for i in fc.TOP_TRIANGLES:
            assert (fc._place(i).lower() in c["clue"].lower()) == (s[i] != fto.SOLVED[i]), (c["id"], fc._place(i))


def test_the_finder():
    assert fc.which(fto.SOLVED) is None and fc.which(fto.play("F")) is None
    # the top may be mixed while the centres are finished, so after a U turn only the three edges of U are out
    assert [m["case"] for m in fc.matches(fto.play("U"))] == [next(c["id"] for c in SET("centre3") if c["setup"] == "U")]
    for c in CASES:
        s = fto.play(c["setup"])
        assert c["id"] in [m["case"] for m in fc.matches(s)], c["id"]
        if c["set"] != "join":
            assert fc.which(s)["case"] == c["id"]
    # a top case held another way is found with the turn it then needs
    for c in SET("triple") + SET("tri3"):
        for k in range(3):
            s = fc.colours(fc.turned(fc._pattern(c), k, True))
            got = fc.which(s)
            assert got["case"] == c["id"]
            turns = fc.join(got["turn"], c["algs"][0]["alg"], got["last"])
            assert fto.play(turns, tuple(s)) == fto.SOLVED, (c["id"], k)


def test_drills_leave_the_case():
    rng = random.Random(4)
    for c in CASES:
        for _ in range(2):
            scramble = fc.drill(c["id"], rng)["scramble"]
            s = fto.play(scramble)
            found = [m for m in fc.matches(s) if m["case"] == c["id"]]
            assert found, (c["id"], scramble)
            m = found[0]
            after = fto.play(fc.join(m["turn"], c["algs"][0]["turn"], c["algs"][0]["alg"], c["algs"][0]["last"], m["last"]), s)
            assert all(not g or fc.COLOURS[g] == x for g, x in zip(fc.GOAL[c["set"]], after)), (c["id"], scramble)
