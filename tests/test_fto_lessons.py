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


def formed(s):
    return all(ft.whole(s, (t,)) for t in TOP)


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
            elif ends == "formed":
                assert formed(end) and not formed(start), name
            else:
                raise AssertionError(("unknown claim", name))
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
    assert moves["last-bottom"] == [4, 6] and moves["ahead"] == [6] and moves["order"] == [1, 3]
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
