"""The guide "Which PLL is it?": the cubes show what Atlas says, and his rules hold for every case from every side."""
import json
import re
from pathlib import Path

from pipeline.scrambles import dataset
from pipeline.cube import Cube

TEXT = (Path(__file__).resolve().parent.parent / "web" / "read-pll.js").read_text("utf-8")
AUF = ("", "U", "U2", "U'")
OPPOSITE = {"G": "B", "B": "G", "O": "R", "R": "O"}


def const(name):
    return json.loads(re.search(rf"export const {name} = (.+?);\n", TEXT, re.S).group(1))


PERMS, SHOWN, ROUND = const("PERMS"), const("SHOWN"), const("ROUND")


def undo(alg):
    return " ".join(m[:-1] if m.endswith("'") else m if m.endswith("2") else m + "'" for m in reversed(alg.split()))


def sides(cube):
    """The top rows of the front and the right side, each read from its own left."""
    row = lambda n, key: "".join(c for _, c in sorted((key(p), c) for p, m, c in cube.stickers if p[1] == 1 and m == n))
    return row((0, 0, 1), lambda p: p[0]), row((1, 0, 0), lambda p: -p[2])


def shape(r):
    return "bar" if r[0] == r[1] == r[2] else "headlights" if r[0] == r[2] else "left" if r[0] == r[1] else "right" if r[1] == r[2] else "nothing"


def looks(cube):
    f, r = sides(cube)
    return shape(f), shape(r), [f[1] == OPPOSITE[f[0]], r[1] == OPPOSITE[r[0]]]


def made(perm, turn):
    c = Cube.solved().apply(undo(PERMS[perm]))
    return c.apply(turn) if turn else c


def every():
    for case in dataset()["stages"]["pll"]:
        for u in AUF:
            c = Cube.solved().apply(case["fixed_setup"])
            yield case["id"], c.apply(u) if u else c


def test_the_algs_make_the_cases_they_are_named_after():
    known, turned = {}, str.maketrans("GOBR", "OBRG")                     # the same case with the whole cube turned
    for cid, c in every():
        look = sides(c)
        for _ in range(4):
            known[look] = cid
            look = tuple(r.translate(turned) for r in look)
    for name in PERMS:
        assert made(name, "").u_layer_solved_below()
        assert known[sides(made(name, ""))] == name


def test_the_cubes_show_what_he_says():
    at = {k: looks(made(*v)) for k, v in SHOWN.items()}
    assert at["headlights"][0] == "headlights"
    assert at["bar"][:2] == ("bar", "right")
    assert at["block"][0] == "left"
    assert at["ubar"][:2] == ("bar", "headlights")
    assert at["u"][:2] == at["z"][:2] == at["h"][:2] == ("headlights", "headlights")
    assert sides(made(*SHOWN["u"])) == ("GOG", "ORO") and sides(made(*SHOWN["z"])) == ("OBO", "BOB") and sides(made(*SHOWN["h"])) == ("GBG", "ORO")
    assert at["turn"][:2] == ("nothing", "nothing")
    assert looks(made(*SHOWN["turn"]).apply("U'"))[:2] == ("bar", "nothing")


def test_the_rules_hold_for_every_case_from_every_side():
    bars, lights, empty, two = {}, {}, set(), set()
    for cid, c in every():
        f, r, opposite = looks(c)
        if "bar" in (f, r):
            other = r if f == "bar" else f
            bars.setdefault("block" if other in ("left", "right") else other, set()).add(cid[0])
        if f == r == "headlights":
            lights.setdefault((len(set("".join(sides(c)))), sum(opposite)), set()).add(cid[0])
        if f == r == "nothing":
            empty.add(cid)
        if (f, r) == ("left", "right"):
            two.add(cid)
    assert bars == {"block": {"J"}, "headlights": {"U"}, "nothing": {"F"}}
    by_colours = {}
    for (n, opposite), names in lights.items():
        by_colours.setdefault(n if n < 4 else (n, opposite), set()).update(names)
    assert by_colours == {3: {"U"}, 2: {"Z"}, (4, 2): {"H"}, (4, 0): {"Z"}}
    assert len(empty) == 8 and two == {"Y"}


def test_the_round_has_one_answer_for_each_cube():
    word = {"left": "block", "right": "block"}
    assert {r[2] for r in ROUND} == {"J", "U", "F", "H", "Z", "Y"}
    for perm, turn, name, why in ROUND:
        f, r, opposite = looks(made(perm, turn))
        assert perm[0] == name, (perm, name)
        if name in "HZ":
            n = len(set("".join(sides(made(perm, turn)))))
            assert (f, r) == ("headlights", "headlights") and {2: "two", 4: "four"}[n] + " colours in all" in why
            assert sum(opposite) == (2 if name == "H" else 0) and (n == 2 or ("opposite" in why) == (name == "H"))
        elif name == "Y":
            assert (f, r) == ("left", "right")
        elif f == r:
            assert name == "U" and f == "headlights" and "three colours" in why and len(set("".join(sides(made(perm, turn))))) == 3
        else:
            side = "in front" if f == "bar" else "on the right"
            assert why.startswith(f"A bar {side}") and word.get(r if f == "bar" else f, r if f == "bar" else f) in why, (perm, turn, f, r)
            if name == "J":                                                     # the block lies at the edge the two sides share
                assert (f, r) in (("bar", "left"), ("left", "bar"), ("bar", "right"), ("right", "bar"))


def test_the_words_are_plain():
    assert "\u2013" not in TEXT and "\u2014" not in TEXT
    for s in re.findall(r"(?:say|title): [`'\"]((?:[^`'\"\\]|\\.)+)", TEXT):
        assert "!" not in s, s
