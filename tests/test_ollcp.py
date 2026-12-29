"""The OLLCP pack. The goal and the count here are read off the cube itself, not from what the builder or a source says:
after the alg the first two layers are solved, the top is yellow and the four top corners are home."""
import json
import re
from collections import Counter
from functools import lru_cache
from itertools import permutations, product
from pathlib import Path

from pipeline import coll_cases as coll, ollcp_cases, sets
from pipeline.cube import Cube
from tests.test_player import node, pytestmark  # noqa: F401  (needs node)

ROOT = Path(__file__).resolve().parent.parent
TURNS = ("", "U", "U2", "U'")
SIDES = {"front": (0, 0, 1), "right": (1, 0, 0), "back": (0, 0, -1), "left": (-1, 0, 0)}
CORNER_AT = [(1, 1, 1), (1, 1, -1), (-1, 1, -1), (-1, 1, 1)]


@lru_cache(None)
def data():
    return json.loads((ROOT / "data" / "ollcp_cases.json").read_text("utf-8"))


def stickers(cube):
    return {(p, n): c for p, n, c in cube.held().stickers}


@lru_cache(None)
def home():
    return stickers(Cube.solved())


def moves(*parts):
    return " ".join(p for p in parts if p)


def cube(alg):
    return Cube.solved().apply(alg) if alg else Cube.solved()


def seen(c):
    """What tells a case: every sticker of the top corners, and where the edges of the top show yellow."""
    m = stickers(c)
    corners = tuple(col for (p, n), col in sorted(m.items()) if p[1] == 1 and all(p))
    edges = tuple(col == "Y" for (p, n), col in sorted(m.items()) if p[1] == 1 and sum(map(abs, p)) == 2)
    return corners, edges


def done(c):
    """First two layers solved, top yellow, and the corners home once the top is turned."""
    for t in TURNS:
        end = c.apply(t) if t else c
        if end.u_layer_solved_below():
            m = stickers(end)
            if all(m[k] == home()[k] for k in m if all(k[0]) and k[0][1] == 1):
                return True
    return False


def test_every_alg_does_its_case():
    for c in data()["cases"]:
        start = cube(c["setup"])
        assert start.f2l_solved() and not start.u_layer_solved_below(), c["id"]
        assert c["algs"], c["id"]
        for a in c["algs"]:
            end = start.apply(moves(a["turn"], a["alg"], a["last"]))
            m = stickers(end)
            assert end.u_layer_solved_below(), (c["id"], a)
            assert all(m[k] == home()[k] for k in m if all(k[0]) and k[0][1] == 1), (c["id"], a)
            assert a["from"] in ("data", "app", "scdb")


def test_every_case_exactly_once():
    """Turned before and after, the cases cover every last layer that is not yellow all over, and none of them twice."""
    owner = {}
    for c in data()["cases"]:
        views = {seen(cube(moves(after, c["setup"], before))) for before in TURNS for after in TURNS}
        assert c["odds"] == [len(views), 5184], c["id"]
        for v in views:
            assert owner.setdefault(v, c["id"]) == c["id"], (c["id"], owner[v])
    # corners 4! orders and 3^3 twists, edges 2^3 flips, less the 4! with the top already yellow (those are PLLs)
    assert len(owner) == 24 * 27 * 8 - 24
    assert len(data()["cases"]) == 329
    assert len({c["id"] for c in data()["cases"]}) == len({c["name"] for c in data()["cases"]}) == 329


def test_grouped_by_oll():
    """Each group has the yellow of its OLL case, held as the OLL page holds it."""
    olls = json.loads((ROOT / "data" / "cfop_dataset.json").read_text("utf-8"))["stages"]["oll"]
    held = {int(c["id"]): {k for k, v in stickers(cube(c["fixed_setup"])).items() if v == "Y"} for c in olls}
    sizes = Counter()
    for c in data()["cases"]:
        number = int(c["group"].split()[1])
        assert c["name"].startswith(f"OLL {number}, ") and c["id"].startswith(f"ollcp-{number}-")
        assert {k for k, v in stickers(cube(c["setup"])).items() if v == "Y"} == held[number], c["id"]
        sizes[number] += 1
    assert sorted(sizes) == list(range(1, 58))
    assert Counter(sizes.values()) == {6: 51, 4: 5, 3: 1}


def test_the_names_say_which_corners_to_swap():
    for c in data()["cases"]:
        m = stickers(cube(c["setup"]))
        colours = lambda of, at: frozenset(v for (p, n), v in of.items() if p == at)
        here = [colours(m, p) for p in CORNER_AT]
        goal = [colours(home(), p) for p in CORNER_AT]
        said = c["name"].split(", ", 1)[1]
        ordered = lambda x: x in [goal[k:] + goal[:k] for k in range(4)]
        if said == "corners in place":
            assert ordered(here), c["id"]
            continue
        assert not ordered(here), c["id"]
        if said == "diagonal corners swapped":
            pairs = [(0, 2), (1, 3)]
        else:
            side = SIDES[said.split()[0]]
            axis = 0 if side[0] else 2
            pairs = [tuple(i for i, p in enumerate(CORNER_AT) if p[axis] == side[axis])]
        swapped = []
        for i, j in pairs:
            x = list(here)
            x[i], x[j] = x[j], x[i]
            swapped.append(ordered(x))
        assert any(swapped), c["id"]


# ---------------- the clue ----------------
def sticker(m, side, end):
    """A corner sticker on a side of the top layer, toward ``end``."""
    n, e = SIDES[side], SIDES[end]
    return m[(n[0] + e[0], 1, n[2] + e[2]), n]


WHERE = {"in front": "front", "on the right side": "right", "on the left side": "left", "at the back": "back"}
ENDS = {"front": ("left", "right"), "back": ("left", "right"), "right": ("front", "back"), "left": ("front", "back")}
OPPOSITES = [set("GB"), set("OR"), set("YW")]


def holds(kind, x, y):
    assert "Y" not in (x, y)
    return x == y if kind == "same" else {x, y} in OPPOSITES if kind == "opposite" else x != y and {x, y} not in OPPOSITES


def test_what_the_clue_says_is_there():
    place = "|".join(WHERE)
    pair = re.compile(rf"({place}), the two corner stickers (match|are opposite colours|are neighbouring colours)\.", re.I)
    two = re.compile(rf"the (\w+) corner sticker ({place}) (matches|is the opposite colour of|is a neighbouring colour of) "
                     rf"the (\w+) one ({place})\.", re.I)
    kind = lambda text: "opposite" if "opposite" in text else "next" if "neighbouring" in text else "same"
    for c in data()["cases"]:
        m = stickers(cube(c["setup"]))
        shape, _, rest = c["clue"].partition(". ")
        rest = rest.replace(" Turn the top until this fits.", "")
        said = 0
        for where, what in pair.findall(rest):
            side = WHERE[where.lower()]
            assert holds(kind(what), *(sticker(m, side, e) for e in ENDS[side])), c["id"]
            said += 1
        one = "Exactly one of the front and the right side has two corner stickers of neighbouring colours."
        if one in rest:
            near = [holds("next", *(sticker(m, side, e) for e in ENDS[side])) for side in ("front", "right")]
            assert near[0] != near[1], c["id"]
            said += 1
        for a, first, what, b, second in two.findall(rest):
            assert holds(kind(what), sticker(m, WHERE[first], a.lower()), sticker(m, WHERE[second], b)), c["id"]
            said += 1
        assert said == rest.count(".") and said, (c["id"], c["clue"])
        assert shape.startswith(("Yellow", "Small yellow L"))


def test_clues_tell_the_cases_of_an_oll_apart():
    had = set()
    for c in data()["cases"]:
        assert not re.search("[\u2013\u2014]", c["clue"] + c["name"] + c["group"])
        assert (c["group"], c["clue"]) not in had, c["id"]
        had.add((c["group"], c["clue"]))


# ---------------- in the app ----------------
def test_in_the_sets():
    sets.clear()
    mine = sets.packs()["ollcp"]
    assert len(mine) == 329 and len({sets.part_of(c) for c in mine}) == 57
    one = mine[0]
    assert sets.check(one["id"], one["algs"][0]["alg"]) and sets.check(one["id"], "R U R'") is None
    # the side colours of the top edges are greyed, the corners are not
    p = sets.picture("ollcp-27-none")
    assert "X" in p["view"] + p["bl"] and all(p["view"][i] != "X" for i in (9, 11, 18, 20))
    assert not sets.GOALS["ollcp"](sets.play("R U R' U' R' F R F'"))


def test_the_order_in_the_lesson_is_counted():
    words = node("const g = await import(web + '/sets-text.js'); console.log(JSON.stringify(g.PACKS.ollcp))", None)
    ranked = ollcp_cases.worth(data())
    # the ruler is the cheapest alg the app lists for the OLL, counted here from the two data files
    stages = json.loads((ROOT / "data" / "cfop_dataset.json").read_text("utf-8"))["stages"]["oll"]
    base = {int(c["id"]): min(coll.cost(a["alg"]) for a in c["algs"]) for c in stages}
    swapped = [(int(c["group"].split()[1]), c["algs"][0]["alg"]) for c in data()["cases"] if not c["id"].endswith("-none")]
    best = sorted(n for n in {n for n, _ in swapped} if all(coll.cost(a) <= base[n] + 2 for m, a in swapped if m == n))
    assert best == sorted(n for n, near, total in ranked if near == total)
    text = words["order"][0]
    assert [int(x) for x in re.findall(r"\d+", text.split(":", 1)[1])] == best
    assert str(len(best)) in text.split(":")[0] and "by our own estimate of how easy an alg is to turn" in text
    assert "329" in words["idea"][1]
    # an edge PLL is skipped once in 12: with the corners home the edges can lie 12 ways, counting the turn of the top
    assert sum(1 for p in permutations(range(4)) if sum(a > b for i, a in enumerate(p) for b in p[i + 1:]) % 2 == 0) == 12
    assert "one time in 12" in words["saves"]


def test_listed_pages_are_filed_by_what_they_do(tmp_path):
    """A made up page: the alg goes to the case it solves, whatever the page calls it."""
    (tmp_path / "ollcp_1.html").write_text(
        '<div class="row singlealgorithm x" data-subgroup="s" data-alg="OLLCP 1 1">'
        "<div data-ori='0'><div class=\"formatted-alg\">(R U R' U) (R U2' R')</div></div></div>", encoding="utf-8")
    index = ollcp_cases.index_of(ollcp_cases.cases())
    found = {c: {} for c in index.values()}
    assert ollcp_cases.file_pages(index, found, tmp_path) == 1
    got = {k: v for k, v in found.items() if v}
    assert len(got) == 1 and next(iter(got)).startswith("ollcp-27-") and list(next(iter(got.values())).values()) == ["scdb"]


def test_the_one_case_front_and_right_can_tell_is_told_from_there():
    clue = next(c for c in data()["cases"] if c["id"] == "ollcp-20-front")["clue"]
    assert "left side" not in clue and "at the back" not in clue and "Turn the top" not in clue, clue
    words = node("const g = await import(web + '/sets-text.js'); console.log(JSON.stringify(g.PACKS.ollcp.idea))", None)
    assert any("left side or the back" in line for line in words)
