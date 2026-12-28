"""The words for OLL and PLL are written by hand, so every claim in them is tried on the cube from all four angles."""
import json, re
from pathlib import Path

from pipeline.oll import rotate_mask
from pipeline.recognition import SAID, fact_holds, look, oll_text, pll_side, pll_view
from pipeline.wording import PLLS, SHAPES, shape_of_case

S = json.loads((Path(__file__).parent.parent / "data/cfop_dataset.json").read_text("utf-8"))["stages"]
PLL = {c["id"]: c for c in S["pll"]}
ALL = {str(c["id"]): c["algs"][0]["exec_mask"] for c in S["oll"]}
MASK = {int(i): m for i, m in ALL.items()}
LEAN = ((3, 4), (5, 6), (7, 12), (11, 8), (10, 9), (13, 16), (15, 14), (27, 26))
BLOCKS, TILES = {"block left", "block right"}, {"tile left", "tile right"}


def views(i):
    """(front, right) for the four ways a case can land."""
    return [look(rotate_mask(MASK[i], r)) for r in range(4)]


def off(side):                                      # which half a lopsided side leans to
    return side.split()[1] if side in BLOCKS | TILES else None


# ---------- OLL ----------
def test_every_oll_has_one_shape_and_a_rule_that_names_it():
    assert sorted(i for s in SHAPES for i in s["ids"]) == list(range(1, 58))
    for s in SHAPES:
        assert len({min(rotate_mask(MASK[i], r)[:9] for r in range(4)) for i in s["ids"]}) == 1, s["name"]
        if len(s["ids"]) > 1:
            assert all(re.search(rf"\b{i}\b", s["rule"]) for i in s["ids"]), s["name"]


def test_one_look_shapes_really_have_a_top_of_their_own():
    tops = lambda i: {rotate_mask(MASK[i], r)[:9] for r in range(4)}
    for s in SHAPES:
        for i in s["ids"]:
            twins = {j for j in MASK if j != i and tops(j) & tops(i)}
            assert twins == set(s["ids"]) - {i}, i


def test_a_lopsided_side_splits_twins_from_every_angle():
    lopsided = lambda i: [any(off(x) for x in v) for v in views(i)]
    for i in (2, 19, 22, 24, 29, 30, 31, 32, 33, 34, 47, 48, 49, 50, 51, 52):
        assert all(lopsided(i)), i
    for i in (1, 18, 21, 23, 42, 41, 43, 44, 45, 46, 53, 54, 55, 56):
        assert not any(lopsided(i)), i


def test_lean_pairs_never_lean_the_other_way():
    for right, left in LEAN:
        for i, way in ((right, "right"), (left, "left")):
            assert all({off(x) for x in v} - {None} == {way} for v in views(i)), i
        rule = shape_of_case(right)["rule"]
        assert f"right it is OLL {right}" in rule and f"left it is OLL {left}" in rule


def test_the_other_oll_rules():
    has = lambda i, kind: [bool(kind & set(v)) for v in views(i)]
    only = lambda i, *w: all(set(v) <= set(w) for v in views(i))
    both = lambda i, *w: all(set(v) == set(w) for v in views(i))
    assert all(has(2, BLOCKS)) and both(1, "bar", "middle")
    assert all(has(19, BLOCKS)) and only(18, "bar", "middle")
    assert all(has(33, BLOCKS)) and not any(has(45, BLOCKS))
    assert all(has(22, TILES)) and both(21, "headlights", "clean")
    assert all(has(24, TILES)) and only(23, "headlights", "clean")
    assert all(has(34, TILES)) and all({"bar", "middle"} & set(v) for v in views(46))
    for lop, even in ((29, 42), (30, 41), (31, 43), (32, 44)):
        assert all(has(lop, BLOCKS | TILES)) and not any(has(even, BLOCKS | TILES))
    assert only(42, "headlights", "middle", "clean") and only(41, "headlights", "middle", "clean")
    assert only(43, "bar", "middle", "clean") and only(44, "bar", "middle", "clean")
    assert only(35, "tile left", "tile right", "middle")
    assert all(BLOCKS & set(v) or set(v) == {"clean"} for v in views(37))
    for i, way in ((36, "right"), (38, "left"), (39, "right"), (40, "left")):
        assert all(BLOCKS & set(v) <= {f"block {way}"} for v in views(i)), i
    alone = lambda i: {v for v in views(i) if not BLOCKS & set(v)}
    assert alone(36) == {("middle", "clean"), ("clean", "tile left")} and alone(38) == {("clean", "middle"), ("tile right", "clean")}
    for i in (47, 48, 49, 50):
        first = {"block left", "tile right"} if i in (47, 50) else {"block right", "tile left"}
        second = {"bar", "clean"} if i in (49, 50) else {"headlights", "middle"}
        assert all(len(set(v) & first) == 1 == len(set(v) & second) for v in views(i)), i
    assert {("bar", "clean"), ("headlights", "middle")} <= set(views(53)) and {("clean", "bar"), ("middle", "headlights")} <= set(views(54))
    assert not set(views(53)) & set(views(54))
    assert all(has(51, BLOCKS)) and all(has(52, TILES)) and both(55, "bar", "clean") and both(56, "headlights", "middle")


def test_the_side_across_from_the_p():
    """The other way to read a P: the side facing its flat edge, whenever that side is in view."""
    for i, want in ((31, "middle"), (32, "middle"), (43, "bar"), (44, "bar")):
        seen = 0
        for r in range(4):
            m = rotate_mask(MASK[i], r)
            rows = {"front": (6, 7, 8), "right": (2, 5, 8)}               # the row of the top nearest that side
            for k, side in enumerate(("front", "right")):
                if all(m[j] == "0" for j in rows[side]):
                    seen += 1
                    assert look(m)[k] == want, (i, r)
        assert seen == 2, i


def test_oll_landings_are_what_you_see():
    for c in S["oll"]:
        for a in c["algs"]:
            land, m = a["recog"]["land"], a["exec_mask"]
            assert sorted(r for p in land for r in p["r"]) == [0, 1, 2, 3]
            for p in land:
                assert len({rotate_mask(m, r) for r in p["r"]}) == 1
                assert [p["front"], p["right"]] == [SAID[x] for x in look(rotate_mask(m, p["r"][0]))]


def test_top_front_and_right_settle_every_oll():
    seen = {}
    for i in MASK:
        for r in range(4):
            m = rotate_mask(MASK[i], r)
            assert seen.setdefault((m[:9], m[12:18]), i) == i


def test_the_held_comparison_is_true_for_every_alg():
    compared = 0
    for c in S["oll"]:
        for a in c["algs"]:
            top = a["exec_mask"][:9]
            for h in a["recog"]["held"]:
                k = ("front", "right").index(h["side"])
                (mine, me), *rest = h["is"]
                assert me == str(c["id"]) and mine == [look(a["exec_mask"])[k]]
                for said, other in rest:
                    compared += 1
                    real = {look(m)[k] for m in (rotate_mask(ALL[other], r) for r in range(4)) if m[:9] == top}
                    assert set(said) == real and mine[0] not in real, (me, other)
    assert compared > 100


def test_groups_of_four_and_six_are_not_squeezed_into_one_side():
    for c in S["oll"]:
        if len(shape_of_case(c["id"])["ids"]) > 2:
            assert all(a["recog"]["apart"] == "" and a["recog"]["rule"] for a in c["algs"]), c["id"]


def test_sentences_read_as_agreed():
    t = oll_text("33", ALL["33"], ALL)
    assert t["apart"] == "In front, a block is OLL 33 and a middle tile is OLL 45."
    assert t["hold"].startswith("Start with the two yellow corners on the right.")
    assert oll_text("28", ALL["28"], ALL)["apart"] == ""


def test_no_text_asks_for_a_side_you_cannot_see():
    texts = [a["recog"][k] for c in S["oll"] for a in c["algs"] for k in ("spot", "rule", "apart")]
    texts += [c["recog"][k] for c in S["pll"] for k in ("spot", "rule", "apart")]
    for t in texts:
        assert not re.search(r"(from|at|on|in|check) the (back|left side)\b|the (back|left) shows|[\u2013\u2014]", t), t


# ---------- PLL ----------
RAW = {i: [pll_view(c, r) for r in range(4)] for i, c in PLL.items()}                    # front then right, left to right
V = {i: [(pll_side(x[:3]), pll_side(x[3:])) for x in v] for i, v in RAW.items()}
LIGHTS = {"headlights, opposite", "headlights, neighbour"}
SIDES = {i: [x[0] for x in v] for i, v in V.items()}                                     # all four, clockwise from the front
EDGES = {"Ua", "Ub", "H", "Z"}
ONE = {"Aa", "Ab", "Ra", "Rb", "T", "Ga", "Gb", "Gc", "Gd"}


def test_every_pll_landing_is_told_apart_from_all_others():
    assert set(PLLS) == set(PLL)
    for i, c in PLL.items():
        assert sorted(r for p in c["recog"]["land"] for r in p["r"]) == [0, 1, 2, 3]
        for p in c["recog"]["land"]:
            at = p["r"][0]
            fits = {j for j in PLL for k in range(4) if V[j][k] == V[i][at] and all(fact_holds(f, RAW[j][k]) for f in p["facts"])}
            assert fits == {i}, (i, p, fits)


def test_edges_only_plls():
    assert {i for i in V if all(set(p) <= LIGHTS | {"bar"} for p in V[i])} == EDGES
    for i in ("Ua", "Ub"):
        for p, x in zip(V[i], RAW[i]):
            if "bar" not in p:                                  # one middle sticker matches the headlights next to it
                assert (x[1] == x[3]) == (i == "Ua") and (x[4] == x[0]) == (i == "Ub")
            elif p[0] == "bar":
                assert p[1] == f"headlights, {'neighbour' if i == 'Ua' else 'opposite'}"
            else:
                assert p[0] == f"headlights, {'opposite' if i == 'Ua' else 'neighbour'}"
    assert all((x[1] == x[3]) == (x[4] == x[0]) for x in RAW["Z"]) and set(SIDES["Z"]) == {"headlights, neighbour"}
    assert set(SIDES["H"]) == {"headlights, opposite"}


def around(i):
    """(left of the headlights, right of them, across), each as you face it."""
    s = SIDES[i]
    k = next(k for k, x in enumerate(s) if x in LIGHTS)
    return s[k - 1], s[(k + 1) % 4], s[(k + 2) % 4]


def test_plls_with_one_pair_of_headlights():
    assert {i for i in V if i not in EDGES and LIGHTS & set(SIDES[i])} == ONE
    assert {i for i in ONE if "headlights, opposite" in SIDES[i]} == {"T", "Gb", "Gd"}
    blocks = lambda i: [s for s in SIDES[i] if s in BLOCKS]
    assert blocks("Ga") == blocks("Gb") == ["block right"] and blocks("Gc") == blocks("Gd") == ["block left"]
    assert around("Ga") == ("nothing", "block right", "nothing") and around("Gc") == ("block left", "nothing", "nothing")
    assert around("Gb") == ("nothing", "nothing", "block right") and around("Gd") == ("nothing", "nothing", "block left")
    assert around("Ra")[:2] == ("nothing", "block left") and around("Rb")[:2] == ("block right", "nothing")
    assert around("T")[:2] == ("block right", "block left")
    assert around("Aa")[1] == "block right" and around("Ab")[0] == "block left"
    for a, g in (("Aa", "Ga"), ("Ab", "Gc")):                   # headlights and block in view together
        n = lambda i: {len(set(x)) for p, x in zip(V[i], RAW[i]) if LIGHTS & set(p) and BLOCKS & set(p)}
        assert n(a) == {3} and n(g) == {4}


def test_plls_without_headlights():
    assert sorted(SIDES["F"]) == ["bar"] + ["nothing"] * 3 and set(SIDES["E"]) == {"nothing"}
    assert sorted(SIDES["Ja"]) == ["bar"] + ["block left"] * 3 and sorted(SIDES["Jb"]) == ["bar"] + ["block right"] * 3
    assert set(SIDES["Na"]) == {"block right"} and set(SIDES["Nb"]) == {"block left"}
    assert all(len(set(x)) == 3 for i in ("Ja", "Jb") for x in RAW[i]) and all(len(set(x)) == 4 for i in ("Na", "Nb") for x in RAW[i])
    assert ("block right", "block left") in V["V"] and ("block left", "block right") in V["Y"]
    assert sorted(SIDES["V"]) == sorted(SIDES["Y"]) == ["block left", "block right", "nothing", "nothing"]
