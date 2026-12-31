"""The FTO library: every case there is, every alg played, clues that tell the cases apart."""
import random
from collections import Counter
from itertools import permutations, product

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
    assert [len(SET(n)) for n in fc.SETS] == [3, 24, 47, 5, 8, 27] and len(fc.by_id()) == len(CASES) == 114 + 337      # and the whole tops of test_top_packs.py
    # positions: the slot's triple away from home (7), corner and two triangles (72), 40 ways three edges go round and 9
    # trades of two triangles less the two a U turn solves, the formed triples (11), and the 89 ways of six triangles, 16 of them with three wrong
    assert [sum(c["odds"][0] for c in SET(n)) for n in ("insert", "triple", "tri3", "tri")] == [7, 11, 16, 73]
    assert all(c["odds"] is None for n in ("join", "centre3") for c in SET(n))
    # the solved position is counted too, and the two triangle sets share their step
    assert {c["odds"][1] for c in SET("insert")} == {8} and {c["odds"][1] for c in SET("triple")} == {12}
    assert {c["odds"][1] for n in ("tri3", "tri") for c in SET(n)} == {90}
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
        assert (1 if c["set"] == "whole" else 2) <= len(c["algs"]) <= 4 and len({a["alg"] for a in c["algs"]}) == len(c["algs"]), c["id"]
        for a in c["algs"]:
            assert does(c, a), (c["id"], a)
            assert a["last"] == fto.undo(a["turn"]) and a["turn"] in fc.TURNS and a["from"] == "app"
            assert a["moves"] == fto.length(a["alg"]) and fc.tidy(a["alg"].split()) == a["alg"].split(), (c["id"], a)
            assert fc.check(c["id"], a["alg"])["moves"] == a["moves"]
        price = [fc.cost(a["alg"]) for a in c["algs"]]
        late = [c["set"] == "whole" and a["moves"] > (14 if c["group"].startswith("Longer") else 10) for a in c["algs"]]        # a whole top starts with an alg as short as its group promises
        assert list(zip(late, price)) == sorted(zip(late, price)), c["id"]
    assert fc.check("triple-1", "R U") is None


def test_an_alg_does_not_care_how_the_rest_lies():
    """The stickers a case leaves grey, filled in other ways by short algs on the top."""
    rng = random.Random(7)
    mixers = fc._mixers()
    for c in SET("insert") + SET("join") + SET("centre3"):
        while True:
            mix = fc.join(*(rng.choice(mixers) for _ in range(3)))
            if c["set"] == "centre3":                                       # the slot and its triangles are free as well
                mix = fc.join(fto.undo(whole(rng.choice(rng.choice(SET("insert"))["algs"]))), mix)
            if all(not g or fc.COLOURS[g] == x for g, x in zip(fc.GOAL[c["set"]], fto.play(mix))):
                break
        setup = fc.join(mix, fto.undo(whole(c["algs"][0])))
        for a in c["algs"]:
            assert does({**c, "setup": setup}, a), (c["id"], a)


def test_what_is_called_shortest_is():
    """Read again for the short ones: no sequence of fewer face turns does the case as pictured."""
    short = [(c, a) for c in CASES for a in c["algs"] if a["shortest"] and a["moves"] <= 8]
    assert len(short) >= 8 and any(c["set"] == "triple" for c, _ in short)
    assert all(not a["turn"] and a["moves"] <= fc.LONG for c in CASES for a in c["algs"] if a["shortest"] and c["set"] != "whole")      # those are in test_top_packs.py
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
    assert all(c["group"] in fc.GROUPS[c["set"]] for c in CASES if c["set"] != "whole") and len({c["name"] for c in CASES}) == len(CASES)
    text = str(fc.load())
    assert "\u2014" not in text and "\u2013" not in text


def test_what_a_triangle_clue_says_is_what_you_see():
    for c in SET("tri3") + SET("tri"):
        s = fto.play(c["setup"])
        for i in fc.TOP_TRIANGLES:
            assert (fc._place(i).lower() in c["clue"].lower()) == (s[i] != fto.SOLVED[i]), (c["id"], fc._place(i))


def solved_when_held(s, side, alg):
    """Turns the whole puzzle about U until `side` is at F, all 72 stickers of it, then plays the alg."""
    at = fto.SOLVED.index("F")
    for _ in range(3):
        if s[next(i for i in fc.EDGES[frozenset(("F", "D"))] if fc.KEYS[i][1] == "F")] == side:
            break
        s = fto._moved(fc._SPIN, s)
    else:
        raise AssertionError((side, at))
    return fto.solved(fto.play(alg, s))


def test_the_finder():
    assert fc.which(fto.SOLVED) is None and fc.which(fto.play("F")) is None
    assert fc.matches(fto.play("U")) == []                                  # one U turn back is no case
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
            if c["set"] == "whole":                      # held as it says, the first alg solves it
                assert solved_when_held(s, m["hold"], c["algs"][0]["alg"]), (c["id"], scramble)
                continue
            after = fto.play(fc.join(m["turn"], c["algs"][0]["turn"], c["algs"][0]["alg"], c["algs"][0]["last"], m["last"]), s)
            assert all(not g or fc.COLOURS[g] == x for g, x in zip(fc.GOAL[c["set"]], after)), (c["id"], scramble)


def test_the_last_triple_is_free_while_the_centres_are_finished():
    """Free are the top and the slot's corner with its two triangles, and those are in no centre."""
    free = {*fc.FREE_TOP, *fc.CORNERS[fc.SLOT], *fc.TRIANGLES[fc.SLOT]}
    assert {i for i, g in enumerate(fc.GOAL["centre3"]) if not g} == free
    centres = {i for i, (p, f) in enumerate(fto.KEYS) if p[0] == "centre" and f in fc.GROUP_A}
    reach = set(fc.TRIANGLES[fc.SLOT])
    for _ in range(12):
        reach |= {go[i] for go in fto._GO.values() for i in reach}
    assert len(reach) == 12 and not reach & centres                     # no turn takes such a triangle into a centre
    for c in SET("centre3"):
        assert all(c["pic"][i] == "X" for i in free) and c["algs"][0]["alg"] not in ("U", "U'")
    rng, seen = random.Random(11), set()
    for _ in range(30):                                                 # and a drill does mix them
        s = fto.play(fc.drill("centre3-1", rng)["scramble"])
        seen.add(tuple(s[i] for i in (*fc.CORNERS[fc.SLOT], *fc.TRIANGLES[fc.SLOT])))
    assert len(seen) > 5


def test_every_joined_corner_is_a_case_or_one_lift_from_it():
    """The slot's corner at each place, and the eight triangles that can be anywhere around it in every order of their
    colours. With one triangle on the corner it is a case of "join", except with the corner on top, its R triangle on it
    and the D triangle down at the slot. There, with the corner turned to the front, F' U F U' leaves a case."""
    lift = "F' U F U'"
    kept = dict(enumerate(fc._kept("bottom")))
    places = [*fc.TOP_TRIANGLES, *(fc.CENTRE[f, fc.SLOT] for f in ("R", "D"))]
    orders = sorted(set(permutations("RRRLLBBD")))                      # the colours that are not in a finished triple
    lifted, seen = Counter(), 0
    for at in (fc.SLOT, *fc.TOP):
        for r in fc._placings(fc.SLOT, at):
            corner = {r[i]: fc.SOLVED[i] for i in fc.CORNERS[fc.SLOT]}
            beside = {r[i]: fc.COLOURS[fc.SOLVED[i]] for i in fc.TRIANGLES[fc.SLOT]}
            for order in orders[::7]:
                at_place = dict(zip(places, order))
                if at != fc.SLOT and not all(p in places for p in beside):
                    continue
                on = [p for p, c in beside.items() if at_place[p] == c]
                if len(on) != 1:
                    continue
                s = fc._state(kept | corner | {p: fc.COLOURS.index(c) for p, c in at_place.items()})
                names = fc.colours(s)
                seen += 1
                if any(m["case"].startswith("join") for m in fc.matches(names)):
                    continue
                slot = [at_place[fc.CENTRE[f, fc.SLOT]] for f in ("R", "D")]
                assert at != fc.SLOT and beside[on[0]] == "R" and "D" in slot, (at, order)
                turn = next(t for t in fc.TURNS if fc._is_slot_corner(fc._after(t, s), fc.FRONT))
                after = fc.colours(fc._after(fc.join(turn, lift, fto.undo(turn)), s))
                assert any(m["case"].startswith("join") for m in fc.matches(after)), (at, order)
                lifted[at] += 1
    assert seen > 100 and len(lifted) == 3
