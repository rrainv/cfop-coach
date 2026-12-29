"""The last four edges of the 5x5 to 7x7: the positions, the short ways, and what the lessons say about their example."""
import random
from collections import Counter

import pytest

from pipeline import big_cases as bc
from pipeline import big_last, nxn
from pipeline import big_tasks as bt
from tests.test_big_web import lessons, node, pytestmark  # noqa: F401


@pytest.mark.parametrize("n", [5, 6, 7])
def test_the_quick_look_at_the_edges_agrees_with_the_simulator(n):
    rng = random.Random(n)
    s = nxn.play(big_last.make(n, rng), n)
    for way, go in rng.sample(big_last._rounds(n), 12):
        after = nxn.play(" ".join(way), n, s)
        quick = "".join(go(big_last.edges(s, n)))
        assert quick == big_last.edges(after, n) and nxn.centres_done(after, n)
        assert big_last._score(quick, n - 2)[0] == nxn.edges_done(after, n)


@pytest.mark.parametrize("event,part", [(e, k) for e in ("five", "six", "seven") for k in range(2)])
def test_ways_leave_two_edges_and_the_ending_is_always_known(event, part):
    n, rng, took = bc.EVENTS[event], random.Random(part), Counter()
    for _ in range(6 if event == "five" else 3):
        t = bt.make(event, "last", rng)
        s = nxn.play(t["setup"], n)
        best = big_last.ways(s, n)
        assert best and best[0]["rounds"] > 1 and len({b["alg"] for b in best}) == len(best)
        for w in best:
            e = nxn.play(w["alg"], n, s)
            assert nxn.edges_done(e, n) >= 10 and nxn.centres_done(e, n) and w["moves"] == nxn.length(w["alg"], n)
            assert big_last.tidy(w["alg"].split(), n) == w["alg"].split()
        took[best[0]["rounds"]] += 1
        steps = bt.finish(event, t["setup"], best[0]["alg"])["steps"]
        end = nxn.play(best[0]["alg"], n, s)
        for x in steps:
            end = nxn.play(f"{x['turn']} {x['alg']}", n, end)
        assert nxn.reduced(end, n) and len(steps) <= (1 if n == 5 else 2)
    assert took[2] + took[3] > took.total() / 2, took


@pytest.mark.parametrize("n", [5, 6, 7])
def test_positions_are_as_mixed_as_in_a_solve(n):
    """Each kind of piece has a parity in about half of them, and the open edges do not all stand at the slide."""
    rng, odd, upright = random.Random(n), Counter(), 0
    ids = {i: k for k, i in enumerate(big_last._stickers(n))}
    for _ in range(24):
        text = big_last.make(n, rng)
        assert len(text.split()) <= 110
        s = nxn.play(text, n)
        upright += sum(k[0] not in "UD" and k[1] not in "UD" for k, g in ((("".join(nxn.SIDES[i // (n * n)] for i in g[0])), g) for g in nxn.edge_groups(n)) if len({(s[a], s[b]) for a, b in g}) > 1)
        where = big_last._cut(n, text.split())(range(len(ids)))
        for kind in range(1, n // 2):                                             # every piece of a kind has one sticker that a turn never swaps with the other
            line = [x for x in range(len(ids)) if x % (n - 2) in (kind - 1, n - 2 - kind)]
            seen, cycles = set(), 0
            for x in line:
                cycles += x not in seen
                while x not in seen:
                    seen.add(x)
                    x = where[x]
            odd[kind] += (len(line) - cycles) // 2 % 2
    assert all(4 <= odd[k] <= 20 for k in range(1, n // 2)), odd
    assert upright < 24 * 2.4


def test_an_answer_that_stops_early_can_go_on():
    t = bt.make("six", "last", random.Random(8))
    r = bt.check("six", "last", t["setup"], "U")
    assert not r["ok"] and r["go"] and r["text"] == "U" and r["why"].startswith("8 of the 12")
    r = bt.check("six", "last", t["setup"], "Uw")
    assert not r["ok"] and not r["go"] and "centres" in r["why"]
    with pytest.raises(nxn.Problem):
        bt.finish("six", t["setup"], "U")


def test_what_the_lesson_says_about_single_moves():
    show = lambda alg: nxn.faces(nxn.play(alg, 6))["F"][17]
    assert show("R U R'") == "Y" and nxn.faces(nxn.play("F' U' F", 6))["R"][12] == "Y"      # opposite ways up
    assert show("") == "G" and show("R F' U R' F") == nxn.faces(nxn.solved(6))["R"][12]
    assert all(nxn.edges_done(nxn.play(a, 6), 6) == 12 for a in ("R U R'", "F' U' F", "R F' U R' F"))


@pytest.mark.parametrize("event,inner", [("six", range(1, 3)), ("seven", range(1, 4))])
def test_the_ending_in_two_algs(lessons, event, inner):  # noqa: F811
    n, c = bc.EVENTS[event], next(x for x in lessons[event] if x["id"] == "last-four")["cases"]
    a, b = (big_last.edges(nxn.play(x["setup"], n), n) for x in c[3:5])
    assert len(big_last._open(a, n - 2, inner)) == 2 and not big_last._open(b, n - 2, inner) and len(big_last._open(b, n - 2, range(n - 2))) == 2


def _spots(s, n):
    f, mid, g = nxn.faces(s), range(1, n - 1), {}
    g["FL"] = [{f["F"][r * n], f["L"][r * n + n - 1]} for r in mid]
    g["FR"] = [{f["F"][r * n + n - 1], f["R"][r * n]} for r in mid]
    g["UF"] = [{f["U"][n * n - n + c], f["F"][c]} for c in mid]
    g["UR"] = [{f["U"][(n - 1 - c) * n + n - 1], f["R"][c]} for c in mid]
    return g


@pytest.mark.parametrize("event,first,lack", [("six", "GO", 3), ("seven", "RG", 4)])
def test_the_example_does_what_the_lesson_says(lessons, event, first, lack):  # noqa: F811
    n, c = bc.EVENTS[event], next(x for x in lessons[event] if x["id"] == "last-four")["cases"]
    a, b, d = (_spots(nxn.play(x["setup"], n), n) for x in c[:3])
    assert all(len(set(map(frozenset, a[k]))) > 1 for k in a)                    # all four open edges are in view
    assert a["FR"][1:] == [set(first)] * lack and a["FR"][0] != set(first) and a["FL"][0] == set(first)
    if event == "six":
        assert a["UR"].count(set("GW")) == 3 and b["FR"][1:] == [set("GW")] * 3 and b["FR"][0] != set("GW") and set("GW") in b["UF"]
    else:
        assert b["FL"][:2] == [set("GW")] * 2 and b["UF"].count(set("GW")) == 3 and b["UF"][:3] == [set("GW")] * 3
        assert d["FL"] == [set("GW")] * 5
    turn, alg = c[2]["alg"].split(" ", 1)
    case = "edges-one-piece-each" if event == "six" else "edges-2"
    state = nxn.play(f"{c[2]['setup']} {turn}", n)
    assert nxn.is_solved(nxn.play(alg, n, state)) and alg in [x if isinstance(x, str) else x["alg"] for x in bc.by_id(event)[case]["algs"]]
