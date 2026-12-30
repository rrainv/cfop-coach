"""2x2: every position solved, the scrambles, and the cases of Ortega and the beginner way."""
import random

import pytest

from pipeline import two
from pipeline.cube import Cube, parse_moves
from tests.test_player import node, pytestmark as needs_node


def test_the_table_has_every_position_at_its_known_distance():
    # the published numbers for the 2x2, half turns counted as one move: 3,674,160 positions, none needs more than 11
    assert two.counts() == [1, 9, 54, 321, 1847, 9992, 50136, 227536, 870072, 1887748, 623800, 2644]


@pytest.mark.parametrize("scramble", ["R U R' U'", "L D B2 x U' F y2 R", "z' D2 L' B R2 F' D", "U", ""])
def test_a_solution_solves_the_cube_as_it_is_held(scramble):
    r = two.solve(scramble)
    assert r["solutions"] and all(len(parse_moves(s)) == r["moves"] for s in r["solutions"])
    for s in r["solutions"]:
        assert two.solved(Cube.solved().apply(f"{scramble} {s}"))
        assert set(s) <= set("RUF2' ")


def test_there_is_no_shorter_way_from_any_of_the_first_moves():
    r = two.solve("R U2 F' R2 U F R' U2 F")
    for m in two.TURNS:
        assert abs(two.solve(f"R U2 F' R2 U F R' U2 F {m}")["moves"] - r["moves"]) <= 1


def test_scrambles_are_eleven_moves_and_never_nearly_solved():
    rng = random.Random(4)
    for _ in range(60):
        s = two.scramble(rng)
        toks = parse_moves(s)
        assert len(toks) == 11 and all(a[0] != b[0] for a, b in zip(toks, toks[1:]))
        assert two.solve(s)["moves"] >= 4


def test_faces_you_enter_are_read_and_mistakes_are_named():
    net = two.net("R U F' R2 U'")
    assert two.solve_faces(net)["moves"] == two.solve("R U F' R2 U'")["moves"]
    assert all(two.solved(two.play(net, s)) for s in two.solve_faces(net)["solutions"])
    held = two.net("x y R U F' R2 U'")                                      # any way of holding it
    assert all(two.solved(two.play(held, s)) for s in two.solve_faces(held)["solutions"])
    twisted = dict(net, U=net["U"][:3] + "?")
    with pytest.raises(two.Problem):
        two.solve_faces(twisted)
    f = two.net("")                                                         # one corner turned in place
    f = {k: list(v) for k, v in f.items()}
    f["U"][3], f["R"][0], f["F"][1] = f["R"][0], f["F"][1], f["U"][3]
    with pytest.raises(two.Problem, match="turned"):
        two.solve_faces({k: "".join(v) for k, v in f.items()})


# ---------------- the cases ----------------
WORDS = {"front": "F", "right": "R", "back": "B", "left": "L"}


def test_every_top_is_one_of_the_seven():
    from itertools import product
    seen = set()
    for t in product(range(3), repeat=4):
        if sum(t) % 3 == 0 and any(t):
            seen.add(two.shape_of(t))
    assert seen == {c["id"] for c in two.cases() if c["kind"] == "top"} and len(seen) == 7


def test_every_pair_of_layers_is_one_of_the_five():
    assert {two.layers_of(a, b) for a in ("bar", "none", "solved") for b in ("bar", "none", "solved")} - {None} == {
        c["id"] for c in two.cases() if c["kind"] == "bars"}


def test_every_alg_does_what_its_case_says():
    for c in two.cases():
        assert c["algs"][0]["turn"] == ""                                    # the picture is held for the first alg
        for a in c["algs"]:
            end = two.net(f"{c['setup']} {a['turn']} {a['alg']}")
            assert len(set(end["U"])) == 1 and len(set(end["D"])) == 1, (c["id"], a)
            if c["kind"] == "bars":
                assert two.layer(end, 0) == two.layer(end, 1) == "solved", (c["id"], a)
                assert two.solved(Cube.solved().apply(f"{c['setup']} {a['turn']} {a['alg']} {a['last']}"))


def test_the_words_say_where_the_bars_are():
    for c in two.cases():
        if c["kind"] != "bars":
            continue
        n = two.net(c["setup"])
        for row, words in zip((0, 1), c["bars"]):
            at = two.bars(n, row)
            assert words == {4: "all", 0: "none"}.get(len(at)) or [WORDS[words]] == at, c["id"]
            if words in WORDS:
                assert words in c["hold"], c["id"]


def test_two_sides_are_enough_to_read_a_layer():
    """What the lesson says: a bar, or opposite colours on both sides, or opposite colours on one of them."""
    opp = two.OPPOSITE
    for c in two.cases():
        if c["kind"] != "bars":
            continue
        for y in ("", "y", "y2", "y'"):
            for u in ("", "U", "U2", "U'"):
                n = two.net(f"{c['setup']} {y} {u}")
                for row in (0, 1):
                    seen = [n[f][2 * row:2 * row + 2] for f in "FR"]
                    bar, against = [a == b for a, b in seen], [opp[a] == b for a, b in seen]
                    said = "solved" if all(bar) else "none" if all(against) else "bar"
                    assert said == two.layer(n, row)
                    if said == "bar" and not any(bar):
                        assert two.bars(n, row) == [{"F": "B", "R": "L"}["FR"[against.index(True)]]]


@pytest.mark.parametrize("c", two.cases(), ids=lambda c: c["id"])
def test_a_practice_scramble_leads_to_its_case(c):
    rng, seen = random.Random(2), set()
    for _ in range(8):
        r = two.drill(c["id"], rng)
        n = two.net(r["scramble"])
        assert set(n["D"]) == {"W"}
        if c["kind"] == "top":
            assert two.shape(n) == c["id"]
        else:
            assert set(n["U"]) == {"Y"} and two.layers_of(two.layer(n, 0), two.layer(n, 1)) == c["id"]
        seen.add(r["scramble"])
    assert len(seen) > 4


def test_short_first_faces():
    rng, found = random.Random(7), 0
    for _ in range(12):
        s = two.scramble(rng)
        for w in two.first_faces(two.net(s)):
            found += 1
            n = two.net(f"{s} {w['alg']} {w['over']}")
            assert set(n["D"]) == {w["colour"]} and len(parse_moves(w["alg"])) == w["moves"]
            assert two.shape(n) == (w["top"] or None)
    assert found > 30
    assert two.first_faces(two.net("R U R' U R U2 R'"))[0]["moves"] == 0      # white is still whole


def test_the_server_answers():
    import app.main as m
    r = m.two_solve({"scramble": "R U F' R2 U'"})
    assert r["moves"] == 5 and len(r["net"]["U"]) == 4 and r["faces"]
    assert m.two_solve({"faces": two.net("R U")})["moves"] == 2
    with pytest.raises(m.HTTPException):
        m.two_solve({"faces": dict(two.net(""), U="YYYW")})
    with pytest.raises(m.HTTPException):
        m.two_solve({"scramble": "hello"})
    s = m.scramble(event="2x2")
    assert s["random_state"] and len(s["scramble"].split()) == 11
    assert len(m.two_cases.load()["cases"]) == 218 and m.two_drill("sune")["scramble"]


# ---------------- the lessons ----------------
def test_the_cll_lesson_shows_two_kinds_of_the_same_shape():
    import re
    from pathlib import Path
    from pipeline import two_cases
    text = Path("web/two-text.js").read_text(encoding="utf-8")
    part = text[text.index("{ id: 'cll'"):text.index("{ id: 'eg'")]
    ids = [two_cases.which(two.net(x)) for x in re.findall(r'setup: "([^"]+)"', part)]
    assert len(ids) == 2 and len(set(ids)) == 2 and all(i.startswith("cll-sune-") for i in ids)


@needs_node
def test_every_lesson_example_ends_where_it_says():
    g = node("const g = await import(web + '/two-text.js'); console.log(JSON.stringify(g))", None)
    done = lambda n, f: len(set(n[f])) == 1
    count = lambda n: n["U"].count("Y")
    for lesson in g["LESSONS"]:
        for c in lesson.get("cases", []):
            before, after = two.net(c["setup"]), two.net(f"{c['setup']} {c['alg']}")
            assert {"layer": lambda: done(after, "D") and two.layer(after, 1) == "solved" and not done(before, "D"),
                    "top": lambda: done(after, "D") and done(after, "U") and not done(before, "U"),
                    "one": lambda: done(after, "D") and count(after) == 1 and count(before) != 1,
                    "two": lambda: done(after, "D") and count(after) == 2 and count(before) == 0 and before["R"][1] == "Y",
                    "neighbours": lambda: done(before, "D") and two.layer(before, 1) != "solved" and two.layer(after, 1) == "solved" and done(after, "D"),
                    "kept": lambda: done(after, "D") and done(after, "U") and not done(before, "U") and two.bars(before, 1) == two.bars(after, 1),
                    "side": lambda: done(after, "D") and not any(done(before, f) for f in "UDFBRL"),
                    "bar": lambda: two.layer(before, 0) == "none" and two.bars(after, 0) and two.layer(after, 1) == two.layer(before, 1) == "solved" and done(after, "U"),
                    "matched": lambda: two.bars(before, 0) == ["F"] and two.layer(after, 0) == two.layer(after, 1) == "solved" and done(after, "U"),
                    "solved": lambda: two.solved(Cube.solved().apply(f"{c['setup']} {c['alg']}"))}[c["ends"]](), (lesson["id"], c["t"])
    assert two.solved(Cube.solved().apply(f"z2 {g['SOLVE']['scramble']} {' '.join(g['SOLVE']['steps'])}"))


def test_where_the_words_of_the_first_layer_point():
    insert = parse_moves("R U R' U'")
    for times, face, i in ((1, "R", 0), (5, "F", 1), (3, "U", 3)):
        assert two.net(" ".join(two.invert(insert * times)))[face][i] == "W"
    anti = " ".join(two.invert(parse_moves("R U2 R' U' R U' R'")))
    for setup in (f"{anti} {anti} {anti} U2", "R2 U2 R' U2 R2 U"):
        assert two.net(setup)["R"][1] == "Y"                                 # the back right corner, on the right side


def test_the_number_of_antisunes_is_what_the_lesson_says():
    alg, turns = "R U2 R' U' R U' R'", ("", "U", "U2", "U'")
    ready = lambda n: n["U"][1] == "Y" if n["U"].count("Y") == 1 else n["R"][1] == "Y"
    for c in two.cases():
        if c["kind"] != "top":
            continue
        for first in turns:
            now = f"{c['setup']} {first}"
            if not ready(two.net(now)):
                continue
            yellow, rounds = two.net(now)["U"].count("Y"), 0
            while two.shape(two.net(now)):
                now = next(f"{now} {u}" for u in turns if ready(two.net(f"{now} {u}"))) + f" {alg}"
                rounds += 1
            assert rounds in {0: (4,), 1: (1, 2), 2: (3,)}[yellow], (c["id"], first, rounds)


def test_a_bar_appears_after_one_swap_from_any_side():
    none = next(c for c in two.cases() if c["id"] == "one-none")["setup"]
    for u in ("", "U", "U2", "U'"):
        assert two.layer(two.net(f"{none} {u} R' U R' F2 R F' R' F2 R2"), 0) == "bar"
    # and the Ab perm does the same job with the bar on the right
    one = next(c for c in two.cases() if c["id"] == "one-bar")["setup"]
    assert two.bars(two.net(f"{one} U'"), 0) == ["R"] and two.layer(two.net(f"{one} U' R2 B2 R F R' B2 R F' R"), 0) == "solved"


def test_the_new_lessons_say_what_is_true():
    from pipeline import two_cases as tc
    sune = "R U R' U R U2 R'"
    assert tc.travels(sune)["URF"] == "ULB"
    start = two.net("z2 U R2 F R F' U2 F U' F U2 F'")                         # three of four: where the green ones are, move by move
    assert start["D"].count("G") == 3
    one, two_, end = (two.net(f"z2 U R2 F R F' U2 F U' F U2 F' {a}") for a in ("F'", "F' R2", "F' R2 F"))
    assert one["R"][0] + one["R"][2] == "GG" and two_["R"][1] + two_["R"][3] == "GG" and end["R"] == "GGGG"
    pairs = two.net("z2 F U R F2 R2 F U F2 R2 F' U2")
    assert pairs["F"].count("G") == 2 and pairs["B"].count("G") == 2
    red = two.net("z2 R2 F' U2 F' R2 F R F2 R2 F2 R2")
    assert red["R"][0] == red["R"][1] == "R" or red["R"].count("R") == 2
    for y in ("", "y", "y2", "y'"):                                             # hold it any way you like
        assert two.layer(two.net(f"R U' R F2 R' U R' {y} R2 F2 R2"), 1) == "solved"
    first, turned = two.net("R U2 R' U' R U' R'"), two.net("R U2 R' U' R U' R' U")
    assert first["U"][2] == "Y" and turned["U"][0] == "Y" and first["U"].count("Y") == 1
    same = {c["id"]: len({n for n in range(4) if two._twists(two._faces(two.play(two.net(c["setup"]), ("", "U", "U2", "U'")[n]))) == two._twists(two.net(c["setup"]))}) for c in two.cases() if c["kind"] == "top"}
    assert same.pop("h") == 2 and set(same.values()) == {1}


def test_every_alg_of_the_app_for_the_top_keeps_the_bottom_layer():
    for c in two.cases():
        if c["kind"] == "top":
            for a in c["algs"]:
                n = two.net(a["alg"])
                assert set(n["D"]) == {"W"} and len(two.bars(n, 1)) == 4, (c["id"], a["alg"])


def test_words_have_no_dashes():
    from pathlib import Path
    for f in ("two-text", "two", "two-cube", "two-tasks", "two-lib", "two-data", "event-lib", "event-drill"):
        assert not set("–—") & set((Path(__file__).parent.parent / "web" / f"{f}.js").read_text(encoding="utf-8"))


@needs_node
def test_the_moving_cube_has_the_colours_you_filled_in():
    """The same map the page makes: read off the corner that never moves, and check every sticker against the real sides."""
    import re
    from pathlib import Path
    src = (Path(__file__).parent.parent / "web" / "two.js").read_text(encoding="utf-8")
    code = re.search(r"const OPPOSITE = .*?\n}\n", src, re.S).group(0)
    data = []
    for held in ("x y R U F' R2 U'", "z' F R2 U", "y2 R U' F2 R"):
        faces = two.net(held)
        data.append({"faces": faces, "setup": " ".join(two.invert(parse_moves(two.solve_faces(faces)["solutions"][0])))})
    got = node("const { apply, solved } = await import(web + '/cube3d.js'); " + code +
               " console.log(JSON.stringify(data.map(d => asIn(d.faces, d.setup)(apply(solved(), d.setup)).filter(s => !s[0].includes(0)))))", data)
    for d, stickers in zip(data, got):
        at = {(tuple(p), tuple(n)): c for p, n, c in stickers}
        assert two._faces(Cube([(p, n, at.get((p, n), c)) for p, n, c in Cube.solved().stickers])) == d["faces"]


@needs_node
def test_every_lesson_has_an_exercise_and_the_first_solve_says_what_went_wrong():
    """Every lesson of the 2x2 has "Now do it" with pages that exist, the first solve has "It does not look like the
    picture?" as well, and the only other link left is the one to the move notation."""
    from pipeline import two_cases, two_tasks
    g = node("const g = await import(web + '/two-text.js'); console.log(JSON.stringify(g))", None)
    pages = {"atlas:read-two", "solver", *(f"library:{c['set']}" for c in two_cases.load()["cases"]), *(f"practice:{m}" for m in ("alg", "name", "top", "bars", *two_tasks.KINDS))}
    for x in g["LESSONS"]:
        assert x.get("doit") and all(d[0] in pages and d[1] and d[2] for d in x["doit"]), x["id"]
        assert x.get("link", [""])[0] in ("", "guide:moves"), x["id"]
        if x["level"] == "Your first solve":
            assert x.get("slips"), x["id"]
