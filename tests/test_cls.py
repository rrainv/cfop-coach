"""The CLS pack. The goal and the count here are read off the cube itself, not from what the builder says: before the alg
everything below the top is home but the front right corner, and the top edges are yellow; after it the first two layers
are solved and the top is yellow."""
import json
from functools import lru_cache
from itertools import product
from pathlib import Path

from pipeline import coll_cases as coll
from pipeline import sets
from pipeline.cube import Cube
from tests.test_player import node, pytestmark  # noqa: F401  (needs node)

ROOT = Path(__file__).resolve().parent.parent
TURNS = ("", "U", "U2", "U'")
SLOT = (1, -1, 1)
# the five places a corner of the last slot can be, seen from above: the slot, then the top
PLACES = {"slot": SLOT, "front right": (1, 1, 1), "front left": (-1, 1, 1), "back left": (-1, 1, -1), "back right": (1, 1, -1)}
NORMAL = {"top": (0, 1, 0), "under": (0, -1, 0), "front": (0, 0, 1), "right": (1, 0, 0), "back": (0, 0, -1), "left": (-1, 0, 0)}


@lru_cache(None)
def data():
    return json.loads((ROOT / "data" / "cls_cases.json").read_text("utf-8"))["cases"]


def stickers(cube):
    return {(p, n): c for p, n, c in cube.held().stickers}


@lru_cache(None)
def home():
    return stickers(Cube.solved())


def cube(*parts):
    alg = " ".join(p for p in parts if p)
    return Cube.solved().apply(alg) if alg else Cube.solved()


def seen(c):
    """What tells a case: where white and yellow show on the five corners that are not home for sure."""
    m = stickers(c)
    return frozenset((p, n, col) for (p, n), col in m.items() if p in PLACES.values() and col in "YW")


def where(m):
    """(place of the slot's corner, {place: the side its white or yellow sticker is on})."""
    faces, own = {}, None
    for name, p in PLACES.items():
        colours = {n: col for (q, n), col in m.items() if q == p}
        if set(colours.values()) == {"W", "G", "O"}:
            own = name
        mark = "W" if "W" in colours.values() else "Y"
        faces[name] = next(side for side, n in NORMAL.items() if colours.get(n) == mark)
    return own, faces


def test_every_alg_does_its_case():
    for c in data():
        start = cube(c["setup"])
        m = stickers(start)
        assert all(m[p, n] == col for (p, n), col in home().items() if p[1] <= 0 and p != SLOT), c["id"]
        assert all(m[p, (0, 1, 0)] == "Y" for p in ((0, 1, 1), (1, 1, 0), (0, 1, -1), (-1, 1, 0))), c["id"]
        assert not start.f2l_solved() and where(m)[0], c["id"]
        assert 1 <= len(c["algs"]) <= 4, c["id"]
        assert len({a["alg"] for a in c["algs"]}) == len(c["algs"])
        for a in c["algs"]:
            end = cube(c["setup"], a["turn"], a["alg"], a["last"])
            assert end.f2l_solved() and end.u_layer_solved_below(), (c["id"], a)
            assert a["from"] in ("data", "app")
        costs = [coll.cost(a["alg"]) for a in c["algs"]]
        assert costs == sorted(costs), c["id"]


def test_every_case_exactly_once():
    """Turned before and after, the 97 cases and the eight states with the corner home cover all 405."""
    owner = {}
    for c in data():
        views = {seen(cube(c["setup"], turn)) for turn in TURNS}
        assert c["odds"] == [len(views), 405], c["id"]
        for v in views:
            assert owner.setdefault(v, c["id"]) == c["id"], (c["id"], owner[v])
    # with the corner home, what is left is solved or OLL 21 to 27
    oll = json.loads((ROOT / "data" / "cfop_dataset.json").read_text("utf-8"))["stages"]["oll"]
    in_already = {seen(cube(c["fixed_setup"], turn)) for c in oll if 21 <= int(c["id"]) <= 27 for turn in TURNS} | {seen(cube())}
    assert len(in_already) == 27 and not in_already & set(owner)
    # 5 places for the slot's corner, 3^4 ways to twist the five (the last one follows)
    assert len(owner) + len(in_already) == 5 * len(list(product(range(3), repeat=4))) == 405
    assert len(data()) == 97 == len({c["id"] for c in data()}) == len({c["name"] for c in data()})


def test_groups_and_clues_say_what_is_there():
    said = set()
    words = {"top": "on top", "front": "in front", "right": "on the right"}
    for c in data():
        own, faces = where(stickers(cube(c["setup"])))
        white = faces[own]
        above = own != "slot"
        if above:
            assert own == "front right", c["id"]
        assert c["group"] == f"{'Above' if above else 'In'} the slot, white {words[white]}"
        first, rest = c["clue"].split(". In front: ")
        assert first == f"The slot's corner is {'above' if above else 'in'} the slot with white {words[white]}"
        front, rest = rest.split(". On the right: ")
        right, top = rest.removesuffix(" Turn the top until this fits.").removesuffix(".").split(". On top: ")
        assert c["clue"].endswith(" Turn the top until this fits.") != above
        others = {name: side for name, side in faces.items() if name != own}
        spoken = {"front": {"front left": "at the left of the top layer", "front right": "at the right of the top layer", "slot": "on the slot corner"},
                  "right": {"slot": "on the slot corner", "front right": "at the front of the top layer", "back right": "at the back of the top layer"}}
        for side, text in (("front", front), ("right", right)):
            here = [w for name, w in spoken[side].items() if others.get(name) == side]
            assert text == ("yellow " + " and ".join(here) if here else "no yellow"), (c["id"], text)
        here = [n for n in ("front left", "front right", "back left", "back right") if others.get(n) == "top"]
        listed = ", ".join(here[:-1]) + " and " + here[-1] if len(here) > 1 else "".join(here)
        assert top == (f"yellow at the {listed}" if here else "no yellow corner"), (c["id"], top)
        assert (c["group"], c["clue"]) not in said, c["id"]
        said.add((c["group"], c["clue"]))


def test_within_a_group_the_most_yellow_comes_first():
    last: dict = {}
    for c in data():
        m = stickers(cube(c["setup"]))
        yellow = sum(col == "Y" and p[1] == 1 and all(p) and n == (0, 1, 0) for (p, n), col in m.items())
        assert yellow <= last.get(c["group"], 4), c["id"]
        last[c["group"]] = yellow


def test_the_lesson_is_counted():
    words = node("const g = await import(web + '/sets-text.js'); console.log(JSON.stringify(g.PACKS.cls))", None)
    moves: dict = {}
    for c in data():
        moves.setdefault(c["group"], []).append(c["algs"][0]["moves"])
    front, right, top = (moves[f"Above the slot, white {w}"] for w in ("in front", "on the right", "on top"))
    twisted = moves["In the slot, white in front"] + moves["In the slot, white on the right"]
    assert (len(front), len(right), len(top), len(twisted)) == (27, 27, 27, 16)
    assert min(front + right) == 7 and words["order"][0].startswith(f"The {(front + right).count(7)} cases")
    mean = lambda x: sum(x) / len(x)
    assert mean(front + right) < mean(top) < mean(twisted)
    assert "97 cases: 81" in words["idea"][1] and "16 with it twisted" in words["idea"][1]
    for example in words["examples"]:
        mine = [c for c in data() if c["setup"] == example["setup"]]
        assert mine and any(f"{a['turn']} {a['alg']}".strip() == example["alg"] for a in mine[0]["algs"]), example
    assert len(words["examples"][0]["alg"].split()) == 8 and {t[0] for t in words["examples"][0]["alg"].split()} == {"R", "U"}


def test_in_the_sets():
    sets.clear()
    assert list(sets.packs()).index("cls") == list(sets.packs()).index("sv") + 1
    mine = sets.packs()["cls"]
    assert len(mine) == 97 and len({sets.part_of(c) for c in mine}) == 5
    one = mine[0]
    a = one["algs"][0]
    assert sets.check(one["id"], a["alg"]) == {"turn": a["turn"], "last": "", "moves": a["moves"]}
    assert sets.check(one["id"], "R U R'") is None
    # of the last layer only the yellow shows, the slot's own corner shows all its colours
    for c in mine:
        p = sets.picture(c["id"])
        assert len(p["view"]) == 27 and "X" in p["view"] + p["bl"]
        assert (p["view"] + p["full"]).count("W") >= 1 or c["group"].endswith("white on top")


def test_no_long_dashes():
    for c in data():
        assert not any(d in c["clue"] + c["name"] + c["group"] for d in (chr(0x2013), chr(0x2014)))
