"""What the FTO lessons show and claim, and the three exercises."""
import random
import re
from pathlib import Path

from pipeline import fto
from pipeline import fto_tasks as ft
from tests.test_player import node, pytestmark  # noqa: F401  (needs node)

WEB = Path(__file__).resolve().parent.parent / "web"
MINE = ["fto.js", "fto-data.js", "fto-lib.js", "fto-plan.js", "fto-text.js", "fto-tasks.js", "fto-find.js", "fto-rules.js"]
STUB = "globalThis.document = { querySelector: () => null, addEventListener() {}, documentElement: {} };"
IDS = ["parts", "moves", "blocks", "scramble", "first-centre", "first-triples", "centres", "last-bottom", "three-corner", "pair", "finish", "order", "ahead", "triangles"]
TOP = ("u1", "u2", "u3")
BOTTOM = ("cBL", "cBR", "cU", "cF", "t1", "t2")
# the pieces that are done when each of these examples is shown
FINISHED = {"The grey centre": ("cBL", "t1", "t2"), "Three edges of the green centre": ("cBL", "cBR", "t1", "t2")}


def lessons():
    return node(STUB + "const g = await import(web + '/fto-text.js'); console.log(JSON.stringify(g.LESSONS))", None)


def stickers(*blocks):
    return [i for b in blocks for i in ft.BLOCKS[b]]


def test_the_blocks_are_the_same_on_both_sides():
    got = node("const r = await import(web + '/fto-rules.js'); console.log(JSON.stringify([r.BLOCKS, r.PIECES.length, r.TOP_CORNERS, r.TOP_TRIANGLES]))", None)
    blocks = got[0]
    assert {k: sorted(v) for k, v in blocks.items()} == {k: sorted(v) for k, v in ft.BLOCKS.items()}
    assert all(len(ft.BLOCKS[f"c{f}"]) == 9 for f in ("U", "F", "BR", "BL"))          # three edges on two faces, three triangles
    assert all(len(ft.BLOCKS[k]) == 6 for k in ft.CORNERS)                           # a corner on four faces, two triangles
    assert len(got[2]) == 12 and len(got[3]) == 6
    assert set(got[2]) | set(got[3]) == set(stickers(*TOP))
    assert all(fto.KEYS[i][0][0] == "corner" for i in got[2]) and all(fto.KEYS[i][0][0] == "centre" for i in got[3])


def joined(s):
    """Where the slot's corner is, and which of its two triangles are on it."""
    from pipeline import fto_cases as fc
    for at, name in ((fc.SLOT, "slot"), (fc.FRONT, "front"), (fc.RIGHT, "back right"), (fc.LEFT, "back left")):
        for r in fc._placings(fc.SLOT, at):
            if all(s[r[i]] == fto.SOLVED[i] for i in fc.CORNERS[fc.SLOT]):
                return name, [fto.SOLVED[i] for i in fc.TRIANGLES[fc.SLOT] if s[r[i]] == fto.SOLVED[i]]


def test_the_two_ways_to_a_first_triangle_work_from_every_such_position():
    """The corner in the slot the right way round, neither triangle on it, and the one named where the lesson says."""
    from itertools import permutations
    from pipeline import fto_cases as fc
    under = fc.CENTRE["D", fc.SLOT]
    left = next(i for i in fc.TOP_TRIANGLES if fto.KEYS[i][1] == "L" and fto.KEYS[i][0][2] == fto.KEYS[fc.CORNERS[fc.LEFT][0]][0][1])
    places = [*fc.TOP_TRIANGLES, fc.CENTRE["R", fc.SLOT], under]
    text = next(x for x in lessons() if x["id"] == "last-bottom")["text"]
    for alg, spot, colour in (("R U F' U' F R'", under, "R"), ("F B' BR' F' BR B", left, "D")):
        assert any(alg in t for t in text)
        p = tuple(range(72))
        for m in alg.split():
            p = ft._TURN[m](p)
        seen = 0
        for order in set(permutations("RRRLLBBD")):
            s = list(fto.SOLVED)
            for i, c in zip(places, order):
                s[i] = c
            if s[spot] != colour or joined(tuple(s))[1]:
                continue
            seen += 1
            e = tuple(s[i] for i in p)
            assert ft.placed(e, BOTTOM) and colour in joined(e)[1], (alg, order)
        assert seen > 20, alg


def test_every_lesson_does_what_it_says():
    got = lessons()
    assert [x["id"] for x in got] == IDS
    for x in got:
        assert x["text"] and x["about"].endswith(".") and x["cases"] and x["level"] in ("Your first solve", "Getting faster")
        for k in x["cases"]:
            name = (x["id"], k["t"])
            start = fto.play(k["setup"])
            end = fto.play(k["alg"], start)
            ends = k["ends"]
            if ends == "solved":
                assert fto.solved(end), name
            elif ends == "whole":
                assert all(ft.whole(end, (b,)) for b in k["blocks"]), name
            elif ends == "built":
                assert ft.whole(end, k["blocks"]) and not ft.whole(start, (k["fresh"],)), name
                assert all(ft.whole(start, (b,)) and ft.whole(end, (b,)) for b in k.get("keep", [])), name
            elif ends == "home":
                assert ft.placed(start, k["keep"]) and ft.placed(end, k["keep"] + k["blocks"]), name
                assert not ft.placed(start, k["blocks"]), name
            elif ends == "split":
                assert all(ft.whole(start, (b,)) and not ft.whole(end, (b,)) for b in k["blocks"]), name
                assert all(ft.whole(end, (b,)) for b in ft.BLOCKS if b not in k["blocks"] and b != "half"), name
            elif ends == "three":
                moved = [p for p in {q for q, _ in fto.KEYS} if any(start[i] != end[i] for i, (q, _f) in enumerate(fto.KEYS) if q == p)]
                assert sum(p[0] == "corner" for p in moved) == 3 and not [p for p in moved if p[0] == "edge"], name
            elif ends == "first":
                assert joined(start) == ("slot", []) and joined(end) == ("back right", ["R"]), name
                assert ft.placed(start, BOTTOM) and ft.placed(end, BOTTOM), name
            elif ends == "corners":
                corner = [i for i in stickers(*TOP) if fto.KEYS[i][0][0] == "corner"]
                assert any(start[i] != fto.SOLVED[i] for i in corner) and all(end[i] == fto.SOLVED[i] for i in corner), name
                assert not fto.solved(end) and ft.placed(start, BOTTOM) and ft.placed(end, BOTTOM), name
            else:
                raise AssertionError(("unknown claim", name))
            # what the text calls finished stays, and an example is never just one turn in disguise
            if ends == "home":
                assert set(FINISHED.get(k["t"], ())) <= set(k["keep"]), name
            if len(fto.clean(k["alg"]).split()) > 1:
                assert all(fto.play(k["alg"]) != fto.play(m) for m in ft.MOVES), name
            if "counts" in k:
                assert fto.length(k["alg"]) == k["counts"], name


def test_the_claims_in_the_words():
    by = {x["id"]: x for x in lessons()}
    assert len({p for p, _ in fto.KEYS if p[0] == "corner"}) == 6 and len({p for p, _ in fto.KEYS if p[0] == "edge"}) == 12
    assert sum(p[0] == "centre" for p, _ in fto.KEYS) == 24
    one = fto.play("R")
    where = [i for i, j in enumerate(fto._GO["R"]) if i != j]
    assert len(where) == 27 and len({fto.KEYS[i][1] for i in where}) == 7 and not fto.solved(one)
    assert fto.solved(fto.play("R R R"))
    # turns of U, F, BR and BL never take a block apart
    rng = random.Random(3)
    for _ in range(50):
        s = fto.play(" ".join(rng.choice("U F BR BL".split()) + rng.choice(["", "'"]) for _ in range(12)))
        assert all(ft.whole(s, (b,)) for b in ft.BLOCKS if b != "half")
    moves = {x["id"]: [fto.length(k["alg"]) for k in x["cases"]] for x in by.values()}
    # R L R' L' moves no edge and takes all four centres apart
    s = fto.play("R L R' L'")
    assert not any(fto.KEYS[i][0][0] == "edge" and s[i] != fto.SOLVED[i] for i in range(72))
    assert not any(ft.whole(s, (f"c{f}",)) for f in ("U", "F", "BR", "BL"))
    assert moves["last-bottom"] == [6, 4, 6] and moves["ahead"] == [6] and moves["order"] == [1, 3]
    assert moves["first-centre"][1] == 3 and len(fto.clean(by["scramble"]["cases"][0]["alg"]).split()) == 16
    assert len(fto.scramble(rng).split()) == 30


def test_the_words_are_plain_and_credit_the_method():
    for name in MINE:
        text = (WEB / name).read_text("utf-8")
        assert "–" not in text and "—" not in text, name
    text = (WEB / "fto-text.js").read_text("utf-8")
    assert "Ben Streeter" in text and "random moves" in text
    assert "Ben Streeter" in (WEB / "fto-lib.js").read_text("utf-8")
    assert not re.search(r"random.state", text)


def test_the_exercises_give_a_way_that_is_right():
    rng = random.Random(1)
    for kind in ft.KINDS:
        for _ in range(3):
            x = ft.make(kind, rng)
            s = fto.play(x["scramble"])
            assert not ft.whole(s, ft.NEED[kind]) and (not ft.HAVE[kind] or ft.whole(s, ft.HAVE[kind])), kind
            for way in x["ways"]:
                assert ft.judge(kind, x["scramble"], way["alg"]) == {"ok": True, "moves": way["moves"]}, (kind, way)
            assert not ft.judge(kind, x["scramble"], "U U U")["ok"]


def test_a_short_way_to_the_centre_is_the_shortest():
    """Against every sequence up to three moves."""
    for scramble in ("R U' L", "BL R'", "D F L"):
        s = fto.play(scramble)
        if ft.whole(s, ("cBL",)):
            continue
        ways = ft.centre_ways(s)
        brute = ft._depth_first(s, ft._goals_of(("cBL",)), 3)
        assert ways and fto.length(ways[0]) == len(brute[0]), scramble


def test_the_way_to_the_top_from_every_position():
    """The lesson's way, played on every position: the finder reads the corners and its alg brings them home, then it
    reads the triangles and its alg finishes. Two algs at most."""
    from app import fto_api
    from pipeline import fto_cases as fc
    free = set(fc.FREE_TOP)
    kept = [i for i in range(72) if i not in free]
    corners = [i for i in fc.FREE_TOP if fto.KEYS[i][0][0] == "corner"]
    cases = [x for x in fc.load()["cases"] if x["set"] in fc.TOPSETS]

    def perm(alg):                                                      # moves as positions, to be quick
        p = tuple(range(72))
        for m in alg.split():
            p = ft._TURN[m](p)
        return p

    act = lambda s, p: tuple(s[i] for i in p)
    way = lambda x, k: fc.join(fc.TURNS[k], x["algs"][0]["turn"], x["algs"][0]["alg"], x["algs"][0]["last"], fc.TURNS[-k % 3])
    gens = [perm(way(x, k)) for x in cases for k in range(3)]
    for p in gens:                                                      # none of them disturbs what is below the top
        assert all(p[i] not in free and fto.SOLVED[p[i]] == fto.SOLVED[i] for i in kept)
    seen, front = {fto.SOLVED}, [fto.SOLVED]
    while front:
        front = list({act(s, p) for s in front for p in gens} - seen)
        seen.update(front)
    assert len(seen) == 12 * 90                                         # the ways the corners and the triangles lie
    by = {x["id"]: x for x in cases}
    answers = {}

    def step(s, mode):
        stickers = {i: s[i] for i in fc.FREE_TOP if (i in corners) == (mode == "formed")}
        key = mode, tuple(stickers.values())
        if key not in answers:
            r = fto_api.finder({"mode": mode, "stickers": stickers})["cases"]
            assert r, key
            answers[key] = r[0]
        hit = answers[key]
        alg = by[hit["case"]]["algs"][0]
        return act(s, perm(fc.join(hit["turn"], alg["turn"], alg["alg"], alg["last"], hit["last"])))

    for s in seen:
        if any(s[i] != fto.SOLVED[i] for i in corners):
            s = step(s, "formed")
        assert all(s[i] == fto.SOLVED[i] for i in corners)
        if s != fto.SOLVED:
            s = step(s, "triangles")
        assert s == fto.SOLVED
