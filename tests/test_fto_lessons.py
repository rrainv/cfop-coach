"""What the FTO lessons show and claim, and the three exercises."""
import random
import re
from operator import itemgetter
from pathlib import Path

from pipeline import fto
from pipeline import fto_tasks as ft
from tests.test_player import node, pytestmark  # noqa: F401  (needs node)

WEB = Path(__file__).resolve().parent.parent / "web"
MINE = ["fto.js", "fto-data.js", "fto-lib.js", "fto-plan.js", "fto-text.js", "fto-tasks.js", "fto-find.js", "fto-rules.js", "read-fto.js"]
STUB = "globalThis.document = { querySelector: () => null, addEventListener() {}, documentElement: {} };"
IDS = ["parts", "moves", "blocks", "scramble", "first-centre", "first-triples", "centres", "white-centre", "green-centre",
       "last-bottom", "first-triangle", "three-corner", "pair", "finish", "whole-solve", "order", "ahead", "triangles", "whole-top", "first-plan", "no-stops"]
TOP = ("u1", "u2", "u3")
BOTTOM = ("cBL", "cBR", "cU", "cF", "t1", "t2")
# the pieces that are done when each of these examples is shown
FINISHED = {"The grey centre": ("cBL", "t1", "t2"), "Three edges, one of them white": ("cBL", "cBR", "t1", "t2"),
            "One way round": ("cBL", "cBR", "cU", "t1", "t2"), "The other way round": ("cBL", "cBR", "cU", "t1", "t2")}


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


def perm(alg):                                                          # moves as positions, to be quick
    p = tuple(range(72))
    for m in alg.split():
        p = ft._TURN[m](p)
    return p


def inverse(alg):
    return " ".join(m[:-1] if m.endswith("'") else m + "'" for m in reversed(alg.split()))


def test_the_last_bottom_triple_from_every_position():
    """The two lessons followed on every way the corner and its two kinds of triangles can lie: the table of the lesson
    brings the yellow triangle onto the corner, and a case of the library then finishes. A wrong or missing row, or a
    move that breaks a finished block, fails here."""
    from itertools import permutations
    from pipeline import fto_cases as fc
    by = {x["id"]: x for x in lessons()}
    rows = next(p["table"] for p in by["first-triangle"]["text"] if isinstance(p, dict))[1:]
    free = [*fc.TOP_TRIANGLES, fc.CENTRE["R", fc.SLOT], fc.CENTRE["D", fc.SLOT]]
    names = ["On R, beside the front corner", "On L, beside the front corner", "On R, beside the back right corner",
             "On L, beside the back left corner", "On B, beside the back right corner", "On B, beside the back left corner",
             "On R, down at the slot", "Underneath, on D, down at the slot"]
    assert [r[0] for r in rows] == names
    lib = [x["algs"][0] for x in fc.load()["cases"] if x["set"] in ("insert", "join")]
    known = {a["alg"] for a in lib} | {inverse(a["alg"]) for a in lib}
    on_corner = []
    for r in rows:
        for cell in r[1:]:
            if cell == "it is on the corner":
                on_corner.append(cell)
                continue
            words = cell.split()
            assert " ".join(words[1:] if words[0] in ("U", "U'") else words) in known, cell        # from the app's data
    assert len(on_corner) == 2
    finishers = [itemgetter(*perm(fc.join(u, a["turn"], a["alg"], a["last"], v))) for a in lib for u in fc.TURNS for v in fc.TURNS]
    rest = [i for i in range(72) if i not in {*fc.FREE_TOP, *fc.CORNERS[fc.SLOT], *fc.TRIANGLES[fc.SLOT]}]
    corners = [fc.SLOT, fc.FRONT, fc.RIGHT, fc.LEFT]
    yellow_at = {}                                                      # front corner sticker that is yellow: face
    act_all = {}

    def play(s, alg):
        if alg not in act_all:
            act_all[alg] = itemgetter(*perm(alg))
        return act_all[alg](s)

    placings = {at: fc._placings(fc.SLOT, at) for at in corners}

    def corner_at(s):
        for at in corners:
            for r in placings[at]:
                if all(s[r[i]] == fto.SOLVED[i] for i in fc.CORNERS[fc.SLOT]):
                    return at, r
        raise AssertionError("the corner is lost")

    def done(s):
        return all(s[i] == fto.SOLVED[i] for i in range(72) if i not in fc.FREE_TOP)

    def on(s, face):
        at, r = corner_at(s)
        return s[r[fc.CENTRE[face, fc.SLOT]]] == face

    seen = 0
    for at in corners:
        for r in fc._placings(fc.SLOT, at):
            for order in sorted(set(permutations("RRRLLBBD"))):
                loose = {*fc.FREE_TOP, *fc.CORNERS[fc.SLOT], *fc.TRIANGLES[fc.SLOT]}
                s = [fto.SOLVED[i] if i not in loose else "X" for i in range(72)]
                for i in fc.CORNERS[fc.SLOT]:
                    s[r[i]] = fto.SOLVED[i]
                for i, c in zip(free, order):
                    s[i] = c
                # places next to the corner that are not free keep what they hold
                spots = [r[fc.CENTRE["R", fc.SLOT]], r[fc.CENTRE["D", fc.SLOT]]]
                if not all(i in free for i in spots):
                    continue
                s = tuple(s)
                if done(s):
                    continue
                seen += 1
                have = on(s, "R"), on(s, "D")
                both = all(have)
                other = (have[0] and "D" in [s[i] for i in fc.TOP_TRIANGLES] and not have[1]) or (have[1] and not have[0])
                if not (both or other):
                    at_now, r_now = corner_at(s)
                    if at_now == fc.SLOT:
                        s = play(s, "F' U F U'")
                        assert corner_at(s)[0] != fc.SLOT
                    for turn in ("", "U", "U'"):
                        t2 = play(s, turn) if turn else s
                        if corner_at(t2)[0] == fc.FRONT:
                            s = t2
                            break
                    _, r_now = corner_at(s)
                    if not on(s, "D"):
                        face = fto.KEYS[r_now[fc.CORNERS[fc.SLOT][[fto.SOLVED[i] for i in fc.CORNERS[fc.SLOT]].index("D")]]][1]
                        assert face in ("L", "R")
                        row = rows[free.index(next(i for i in free if s[i] == "D"))]
                        s = play(s, row[1 if face == "L" else 2])
                    assert on(s, "D"), (order, at)
                    # turns of U carry the white edges round: one of the three puts everything below the top back
                    assert any(all(e[i] == fto.SOLVED[i] for i in rest)
                               for e in (s, play(s, "U"), play(s, "U'")))
                assert any(done(p(s)) for p in finishers), (order, at)
    assert seen > 3000


def test_the_centre_words():
    """White: edges can never be only two wrong, and every three-cycle or swap the words name has a case. Green: with
    white done only a ring of three is left, and the two runs are the two rings."""
    for m in ft.MOVES:                                                  # a turn moves three edges in a ring: always even
        moved = {p for i, j in enumerate(fto._GO[m]) if i != j and (p := fto.KEYS[i][0])[0] == "edge"}
        assert len(moved) == 3, m
    green = [a for a, _ in [("BL F BL'", 0), ("BL F' BL'", 0)]]
    cf = ft.BLOCKS["cF"]
    for a in green:
        assert not ft.placed(fto.play(inverse(a)), ("cF",)) and ft.placed(fto.play(a, fto.play(inverse(a))), ("cF",))
    assert fto.play(green[0]) != fto.play(green[1]) and fto.play(green[0] + " " + green[0]) == fto.play(green[1])
    assert len(cf) == 9


def test_every_lesson_does_what_it_says():
    got = lessons()
    assert [x["id"] for x in got] == IDS
    for x in got:
        assert x["text"] and x["about"].endswith(".") and (x.get("cases") or x["level"] == "Advanced") and x["level"] in ("Your first solve", "Getting faster", "Extra sets", "Advanced")
        for k in x.get("cases", []):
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
            elif ends == "onto":
                assert joined(start)[0] == "front" and not joined(start)[1] and "D" in joined(end)[1], name
                assert ft.placed(start, BOTTOM) and ft.placed(end, BOTTOM), name
            elif ends == "up":
                assert joined(start) == ("slot", []) and joined(end)[0] != "slot", name
                assert ft.placed(start, BOTTOM) and ft.placed(end, BOTTOM), name
            elif ends == "step":
                assert ft.placed(start, k["keep"]) and ft.placed(end, k["keep"] + k["blocks"]), name
                assert not ft.placed(start, k["blocks"]) if k["blocks"] != ["half"] else not ft.whole(start, ("half",)), name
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
    moves = {x["id"]: [fto.length(k["alg"]) for k in x.get("cases", [])] for x in by.values()}
    # R L R' L' moves no edge and takes all four centres apart
    s = fto.play("R L R' L'")
    assert not any(fto.KEYS[i][0][0] == "edge" and s[i] != fto.SOLVED[i] for i in range(72))
    assert not any(ft.whole(s, (f"c{f}",)) for f in ("U", "F", "BR", "BL"))
    assert fto.solved(fto.play("R L R' L' " * 3))                         # three times brings everything back
    assert moves["last-bottom"] == [4, 6] and moves["green-centre"] == [3, 3] and moves["ahead"] == [6] and moves["order"] == [1, 3]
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
    cases = [x for x in fc.load()["cases"] if x["set"] in fc.TOPSETS and x["set"] != "whole"]      # those do both steps at once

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


def test_the_whole_solve_follows_on():
    """Each picture starts where the one before ended, from the scramble of the text, and the last ends solved."""
    x = next(x for x in lessons() if x["id"] == "whole-solve")
    scramble = x["text"][1]
    assert len(x["cases"]) == 10
    s = fto.play(scramble)
    for k in x["cases"]:
        assert fto.play(k["setup"]) == s, k["t"]
        s = fto.play(k["alg"], s)
    assert fto.solved(s)


def test_first_solve_lessons_say_what_went_wrong_and_link_real_pages():
    """Every lesson of the first solve has `slips` and `doit`, and no page named there is one the app does not have."""
    from pipeline import fto_cases as fc
    pages = {"solver", "timer", "atlas:read-fto", *(f"library:{s}" for s in (*fc.SETS, "whole")), *(f"practice:{m}" for m in ("alg", "name", *ft.KINDS))}
    for x in lessons():
        assert all(d[0] in pages and d[1] and d[2] for d in x.get("doit", [])), x["id"]
        assert "link" not in x, x["id"]
        if x["level"] == "Your first solve":
            assert x.get("slips") and x.get("doit"), x["id"]


def test_the_grey_centre_by_the_lesson():
    """The method of the lesson followed word for word from many positions, with any grey triangle that the words allow.
    A run that breaks a finished block, or a step that is missing for some position, fails here."""
    text = str(next(x for x in lessons() if x["id"] == "centres")["text"])
    f_run, br_run = "BL F BL'", "BL' BR BL"
    assert all(run in text for run in (f_run, "BL F' BL'", br_run))
    names = ["U", "U'", "R", "R'", f_run, br_run, "BL' BR' BL"]
    turn = {a: itemgetter(*perm(a)) for a in names}
    kept = stickers("cBL", "t1", "t2")
    whole = tuple(range(72))
    assert all([turn[a](whole)[i] for i in kept] == kept for a in names)
    corner = {"front": fto._corner(2, 1), "back right": fto._corner(0, 1), "bottom right": fto._corner(1, -1)}
    side = {(k[1], g): i for i, k in enumerate(fto.KEYS) if k[0][0] == "edge" for g in k[0][1] if g != k[1]}
    end = {(k[1], n): i for i, k in enumerate(fto.KEYS) if k[0][0] == "centre" for n, c in corner.items() if k[0][2] == c}
    back = next(i for i in stickers("cBR") if fto.KEYS[i][0][0] == "centre" and i not in end.values())          # the triangle that is in already
    yellow, blue, red = (side["BR", g] for g in ("D", "B", "R"))
    rng = random.Random(4)

    def follow(s):
        n = 0

        def do(a):
            nonlocal s, n
            s, n = turn[a](s), n + 1
            assert n < 60, "the steps go round in a circle"

        def edge_up(e, beside):
            if fto.SOLVED[s.index(e)] == "F":
                while s.index(e) != side["F", "R"]:
                    do(f_run)
                do("R")
            elif fto.SOLVED[s.index(e)] == "BR":
                runs = 0
                while s.index(e) != side["BR", "R"]:
                    do(br_run)
                    runs += 1
                do("R'")
                for _ in range(runs):
                    do("BL' BR' BL")
            while s.index(e) != side["U", beside]:
                do("U")

        def triangle(at, other_end):
            """One grey triangle to a corner of the top. The one at the other end of the edge stays where it is."""
            grey = lambda i: fto.KEYS[s[i]][0][0] == "centre" and fto.SOLVED[s[i]] == "BR"
            if grey(end["U", at]):
                return
            taken = {back, *(i for i, k in enumerate(fto.KEYS) if k[1] == "U" and k[0][0] == "centre" and (i not in end.values()) == (other_end == "back left")
                             and (other_end == "back left" or i == end["U", other_end]))}
            t = s[rng.choice([i for i in range(72) if grey(i) and i not in taken])]
            from_f, from_br = ("bottom right", "back right") if at == "front" else ("front", "bottom right")
            if fto.SOLVED[s.index(t)] == "BR":
                if s.index(t) == end["BR", from_br]:
                    return do("R'")
                do("R")
            elif fto.SOLVED[s.index(t)] == "U":
                do("R'")
            assert fto.SOLVED[s.index(t)] == "F"
            while s.index(t) != end["F", from_f]:
                do(f_run)
            do("R")

        edge_up(yellow, "R")
        do("R"), do(br_run)
        edge_up(blue, "B")
        triangle("back right", "back left")
        do("U"), do("R"), do(br_run)
        edge_up(red, "L")
        triangle("front", "back left")
        do("U")
        triangle("back right", "back left")
        do("U"), do("R")
        return s, n

    worst = 0
    for _ in range(3000):
        s = whole
        for _ in range(40):
            s = turn[rng.choice(names)](s)
        s, n = follow(s)
        assert all(fto.SOLVED[s[i]] == fto.SOLVED[i] for i in stickers("cBR", "cBL", "t1", "t2"))
        worst = max(worst, n)
    assert worst <= 40


def test_what_the_lesson_says_about_the_length_of_the_first_centre():
    """"Six or seven moves on most scrambles", and more than seven is rarely needed: every place its six pieces can be in, counted."""
    go = [g for m, g in fto._GO.items() if "w" not in m]
    mine = [(i, piece[0]) for i, (piece, face) in enumerate(fto.KEYS) if face == "BL"]
    start = (*(i for i, kind in mine if kind == "edge"), *sorted(i for i, kind in mine if kind == "centre"))
    seen, front, sizes = {start}, [start], [1]
    while front:
        front = list({(g[a], g[b], g[c], *sorted((g[d], g[e], g[f]))) for a, b, c, d, e, f in front for g in go} - seen)
        seen.update(front); sizes.append(len(front))
    assert len(seen) == 290400
    assert (sizes[6] + sizes[7]) / len(seen) > 0.8 and sum(sizes[:8]) / len(seen) > 0.95
