"""The ZBLS and SBLS packs. What each case is, what counts and which cases there have to be are read off the cube itself
here, not from what the builders say."""
import json
from functools import lru_cache
from itertools import groupby
from pathlib import Path

from pipeline import coll_cases as coll
from pipeline import sets
from pipeline.cube import Cube
from pipeline.more_sets import undo
from tests.test_player import node, pytestmark  # noqa: F401  (needs node)

ROOT = Path(__file__).resolve().parent.parent
TURNS = ("", "U", "U2", "U'")
UP, DOWN, FRONT, BACK, RIGHT, LEFT = (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1), (1, 0, 0), (-1, 0, 0)
SLOT_CORNER, SLOT_EDGE = (1, -1, 1), (1, 0, 1)
CORNERS = (SLOT_CORNER, (1, 1, 1), (-1, 1, 1), (-1, 1, -1), (1, 1, -1))
TOP_EDGES = {"front": (0, 1, 1), "right": (1, 1, 0), "back": (0, 1, -1), "left": (-1, 1, 0)}
# for an edge's place, the sticker that says which way it lies, when the top edges' yellow is looked at
LEAD = {SLOT_EDGE: FRONT, **{p: UP for p in TOP_EDGES.values()}}


@lru_cache(None)
def data(pack):
    return json.loads((ROOT / "data" / f"{pack}_cases.json").read_text("utf-8"))["cases"]


def stickers(*parts, held=True):
    """The cube after these moves. ``held`` turns it back by its centres; Roux is held by its blocks, so SBLS does not."""
    alg = " ".join(p for p in parts if p)
    cube = Cube.solved().apply(alg) if alg else Cube.solved()
    return {(p, n): c for p, n, c in (cube.held() if held else cube).stickers}


@lru_cache(None)
def home():
    return stickers()


def piece(m, colours):
    """(place, side of the first colour named) of the piece with these colours."""
    at: dict = {}
    for (p, n), c in m.items():
        at.setdefault(p, {})[n] = c
    [(pos, sides)] = [(p, s) for p, s in at.items() if sorted(s.values()) == sorted(colours)]
    return pos, next(n for n, c in sides.items() if c == colours[0])


def seen(pack, m):
    """What tells a case: where the pair is, and for ZBLS which of the other edges show yellow the right way."""
    pair = piece(m, "WGO"), piece(m, "GO")
    if pack == "sbls":
        return pair
    return (*pair, tuple(sorted((p, m[p, side] == "Y") for p, side in LEAD.items() if p != pair[1][0])))


def views(pack, *parts):
    return frozenset(seen(pack, stickers(*parts, turn, held=pack != "sbls")) for turn in TURNS)


def after(c, a, held=True):
    return stickers(c["setup"], a["turn"], a["alg"], a["last"], held=held)


def block(p):
    return p[0] != 0 and p[1] <= 0


def test_every_zbls_alg_does_its_case():
    for c in data("zbls"):
        m = stickers(c["setup"])
        assert all(m[p, n] == col for (p, n), col in home().items() if p[1] <= 0 and p not in (SLOT_CORNER, SLOT_EDGE)), c["id"]
        assert 1 <= len(c["algs"]) <= 4, c["id"]
        for a in c["algs"]:
            end = after(c, a)
            assert all(end[p, n] == col for (p, n), col in home().items() if p[1] <= 0), (c["id"], a)
            assert all(end[p, UP] == "Y" for p in TOP_EDGES.values()), (c["id"], a)
            assert a["from"] == "app"


def test_every_sbls_alg_does_its_case():
    for c in data("sbls"):
        m = stickers(c["setup"], held=False)
        kept = [k for k in home() if block(k[0]) and k[0] not in (SLOT_CORNER, SLOT_EDGE)]
        assert all(m[k] == home()[k] for k in kept), c["id"]
        assert 1 <= len(c["algs"]) <= 4, c["id"]
        for a in c["algs"]:
            assert {t[0] for t in a["alg"].split()} <= set("RrUM"), (c["id"], a)
            end = after(c, a, held=False)
            assert all(end[k] == home()[k] for k in home() if block(k[0])), (c["id"], a)


def test_algs_are_ranked_by_cost_and_none_is_another_written_differently():
    axis = {**dict.fromkeys("RLMrlx", 0), **dict.fromkeys("UDEudy", 1), **dict.fromkeys("FBSfbz", 2)}

    def normal(alg):
        out = []
        for _, run in groupby(alg.split(), key=lambda t: axis[t[0]]):
            run = list(run)
            assert len({t[0] for t in run}) == len(run), alg          # a letter twice in a run has a shorter form
            out += sorted(run)
        return " ".join(out)

    for pack in ("zbls", "sbls"):
        for c in data(pack):
            algs = [a["alg"] for a in c["algs"]]
            assert len({normal(a) for a in algs}) == len(algs), c["id"]
            costs = [coll.cost(a) for a in algs if len(a.split()) <= 18]
            assert costs == sorted(costs), c["id"]


def test_sbls_is_every_case_exactly_once():
    owner: dict = {}
    for c in data("sbls"):
        mine = views("sbls", c["setup"])
        assert c["odds"] == [len(mine), 210], c["id"]
        for v in mine:
            assert owner.setdefault(v, c["id"]) == c["id"]
    solved = views("sbls")
    assert not solved & set(owner)
    # 5 places for the corner, 3 ways each; 7 places for the edge, 2 ways each
    assert len(owner) + len(solved) == 5 * 3 * 7 * 2 == 210 and len(data("sbls")) == 65


def test_zbls_and_what_it_leaves_out_are_every_position():
    owner: dict = {}
    for c in data("zbls"):
        mine = views("zbls", c["setup"])
        assert c["odds"] == [len(mine), 1200], c["id"]
        for v in mine:
            assert owner.setdefault(v, c["id"]) == c["id"]
    solved = views("zbls")
    f2l = json.loads((ROOT / "data" / "cfop_dataset.json").read_text("utf-8"))["stages"]["f2l"]
    plain = set()
    for c in f2l:                                                        # the first alg of each F2L case, from the state it solves
        alg = c["algs"][0]["alg"]
        [rot] = [r for r in ("", "y", "y2", "y'")                        # an alg may leave the cube turned round
                 if all(col == home()[p, n] for (p, n), col in {(p, n): c for p, n, c in Cube.solved().apply(f"{alg} {r}".strip()).stickers}.items() if sum(map(abs, p)) == 1)]
        plain |= views("zbls", undo(f"{alg} {rot}".strip()))
    # the pair joined for R U' R': all eight ways of the edges are Winter Variation's and VLS's
    pairs = {v[:2] for v in views("zbls", "R U R'")}
    every = set(owner) | solved | plain
    winter = set()
    for c in [*json.loads((ROOT / "data" / "vls_cases.json").read_text("utf-8"))["cases"],
              *json.loads((ROOT / "data" / "slot_cases.json").read_text("utf-8"))["cases"]]:
        if c["set"] != "sv":
            winter |= views("zbls", c["setup"])
    assert all(v[:2] in pairs for v in winter)
    assert not set(owner) & (solved | plain | winter)
    assert len(every | winter) == 1200                                   # 15 for the corner, 10 for the edge, 8 for the others
    assert len(data("zbls")) == 257
    assert {v[:2] for v in set(owner)} & pairs == set()


def test_clues_say_what_is_there():
    words = {UP: "on top", DOWN: "underneath", FRONT: "in front", RIGHT: "on the right"}
    name = {"G": "green", "O": "orange"}
    for pack in ("zbls", "sbls"):
        said = set()
        for c in data(pack):
            m = stickers(c["setup"], held=pack != "sbls")
            (corner, white), (edge, green) = piece(m, "WGO"), piece(m, "GO")
            assert f"is {'in' if corner == SLOT_CORNER else 'above'} the slot with white {words[white]}." in c["clue"], c["id"]
            assert corner in (SLOT_CORNER, (1, 1, 1)), c["id"]
            if edge == SLOT_EDGE:
                assert f"Its edge is in the slot, {name[m[edge, FRONT]]} in front." in c["clue"], c["id"]
            elif edge[1] == 1:
                [at] = [k for k, p in TOP_EDGES.items() if p == edge]
                assert f"Its edge is on top at the {at}, {name[m[edge, UP]]} on top." in c["clue"], c["id"]
                if corner == SLOT_CORNER:
                    assert at == "front" and c["clue"].endswith("Turn the top until this fits.")
            elif edge == (0, -1, 1):
                assert f"underneath in front, {name[m[edge, FRONT]]} in front." in c["clue"], c["id"]
            else:
                assert f"underneath at the back, {name[m[edge, DOWN]]} underneath." in c["clue"], c["id"]
            if pack == "zbls":
                up = [k for k, p in TOP_EDGES.items() if m[p, UP] == "Y"]
                said_up = ", ".join(up[:-1]) + " and " + up[-1] if len(up) > 1 else "".join(up) or "none"
                assert f"Yellow edges on top: {said_up}." in c["clue"], c["id"]
                if edge != SLOT_EDGE:
                    side = "in front" if m[SLOT_EDGE, FRONT] == "Y" else "on the right"
                    assert f"The edge in the slot shows yellow {side}." in c["clue"], c["id"]
            assert (c["group"], c["clue"]) not in said, c["id"]
            said.add((c["group"], c["clue"]))
            assert not any(d in c["clue"] + c["name"] + c["group"] for d in (chr(0x2013), chr(0x2014)))
        assert len({c["name"] for c in data(pack)}) == len(data(pack))


def test_in_the_sets_and_the_pictures():
    sets.clear()
    assert len(sets.packs()["zbls"]) == 257 and len(sets.packs()["sbls"]) == 65
    order = list(sets.packs())
    assert order.index("zbls") == order.index("vls") + 1 and order[-1] == "sbls"
    for pack in ("zbls", "sbls"):
        for c in data(pack):
            a = c["algs"][0]
            assert sets.check(c["id"], a["alg"]), c["id"]
            p = sets.picture(c["id"])
            top, sides = p["view"][:9], p["view"][9:] + p["full"]
            if pack == "zbls":
                corner = piece(stickers(c["setup"]), "WGO")[0]                 # the top corners say nothing, the pair's does
                assert sum(top[i] != "X" for i in (0, 2, 6, 8)) <= (corner != SLOT_CORNER), c["id"]
                assert set(top[i] for i in (1, 3, 5, 7)) <= set("YXGO")        # of a top edge yellow, or the pair
            else:
                assert "Y" not in top + sides
                assert p["view"][4] == "X" and p["view"][13] == "X" and p["view"][22] == "O"      # only the block's centre
    assert sets.check(data("zbls")[0]["id"], "U") is None


def test_the_lessons_count_right():
    words = node("const g = await import(web + '/sets-text.js'); console.log(JSON.stringify(g.PACKS))", None)
    moves = lambda pack: [c["algs"][0]["moves"] for c in data(pack)]
    short = sum(n <= 6 for n in moves("zbls"))
    assert words["zbls"]["order"][0].startswith(f"The {short} cases")
    assert "306 cases" in words["zbls"]["idea"][1] and "257" in words["zbls"]["idea"][1]
    assert words["zbls"]["links"] == [["pack:vls", "Open VLS"], ["tab:f2l", "Open F2L"]]
    short = sum(n <= 5 for n in moves("sbls"))
    assert words["sbls"]["order"][0].startswith(f"The {short} cases")
    assert "65 cases" in words["sbls"]["idea"][1]


def test_the_roux_plan_links_the_pack():
    got = node("const g = await import(web + '/roux-text.js'); console.log(JSON.stringify([g.planStages([]), g.LESSONS]))", None)
    stages, lessons = got
    assert next(s for s in stages if s["id"] == "sb")["link"] == ["pack:sbls", "Every last pair (SBLS)"]
    assert next(x for x in lessons if x["id"] == "second")["link"][0] == "sets:pack:sbls"
