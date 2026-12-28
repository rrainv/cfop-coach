"""What a case panel says about looking and turning, for the algs you picked. Runs the page's own code."""
import json

from app import main
from pipeline.cube import Cube
from pipeline.oll import rotate_mask, verify_alg
from tests.test_player import node, pytestmark  # noqa: F401

S = main.DATA["stages"]
OLL = {str(c["id"]): c for c in S["oll"]}


def read(expr, data):
    return node(f"const m = await import(web + '/reading.js'); console.log(JSON.stringify(data.map(d => {expr})))", data)


def test_every_offered_turn_really_brings_the_case_to_the_alg():
    jobs = [(c, a, p) for c in S["oll"] for a in c["algs"] for p in a["recog"]["land"]]
    for (c, a, p), turns in zip(jobs, read("m.turnsTo(d)", [p["r"] for _, _, p in jobs])):
        lands = rotate_mask(a["exec_mask"], p["r"][0])
        count = {"": 0, "U": 1, "U2": 2, "U'": 3}
        assert {t for t in count if rotate_mask(lands, count[t]) == a["exec_mask"]} == set(turns), c["id"]
    half = OLL["21"]["algs"][0]["recog"]["land"]
    assert read("m.turnsTo(d)", [half[0]["r"], half[1]["r"]]) == [["", "U2"], ["U'", "U"]]


def test_pll_turns_count_from_the_start_of_your_alg():
    jobs = [(c, a, p) for c in S["pll"] for a in c["algs"] for p in c["recog"]["land"]]
    got = read("m.turnsTo(d[0], d[1])", [[p["r"], a["pre_auf"]] for _, a, p in jobs])
    for (c, a, p), turns in zip(jobs, got):
        for r in p["r"][:1]:
            lands = Cube.solved().apply(c["fixed_setup"] + ["", " U", " U2", " U'"][r])
            for t in turns:
                end = (lands.apply(t) if t else lands).apply(a["alg"]).held()
                assert any((end.apply(x) if x else end).is_solved() for x in ("", "U", "U2", "U'")), (c["id"], a["alg"], r, t)


def when(me, mine, other, theirs):
    a = OLL[me]["algs"][mine]
    twins = [[other, OLL[other]["algs"][theirs]["exec_mask"]]]
    return read("m.whenToTurn(...d)", [[a["exec_mask"], a["recog"], twins]])[0]


def test_same_start_means_turn_while_you_look():
    assert when("33", 0, "45", 0) == "Turn while you look: both algs start from the same position. In front, a block is OLL 33 and a middle tile is OLL 45."


def test_different_start_means_decide_first():
    text = when("3", 0, "4", 0)
    assert text.startswith("Decide before you turn") and "OLL 4" in text
    # with another alg for OLL 4 that starts like yours, the advice changes by itself
    same = next(i for i, a in enumerate(OLL["4"]["algs"]) if a["exec_mask"][:9] == OLL["3"]["algs"][0]["exec_mask"][:9])
    assert when("3", 0, "4", same).startswith("Turn while you look")


def test_a_top_of_its_own_and_a_top_that_repeats():
    bird, dot = OLL["28"]["algs"][0], OLL["1"]["algs"][0]
    assert read("m.whenToTurn(...d)", [[bird["exec_mask"], bird["recog"], []]])[0] == "No other case has this top, so one look is enough."
    s = OLL["39"]["algs"][0]
    assert "mirror image" in read("m.whenToTurn(...d)", [[s["exec_mask"], s["recog"], []]])[0]
    assert "same from more than one side" in read("m.whenToTurn(...d)", [[dot["exec_mask"], dot["recog"], [["2", OLL["2"]["algs"][0]["exec_mask"]]]]])[0]


def test_the_outlined_stickers_are_the_telling_ones():
    masks = [a["exec_mask"] for c in S["oll"] for a in c["algs"][:1]]
    for m, marks in zip(masks, read("m.telling(d)", masks)):
        sides = {"F": m[15:18], "R": m[12:15][::-1]}
        lop = [f for f, s in sides.items() if s in ("110", "011", "100", "001")]
        assert marks == (lop or [f for f, s in sides.items() if "1" in s])


def test_the_lesson_pictures_show_what_their_captions_say():
    from pipeline.recognition import look
    text = node("const g = await import(web + '/guide-text.js'); console.log(JSON.stringify([g.LOPSIDED, g.LEANING]))", None)
    see = lambda row: look(rotate_mask(OLL[row[0]]["algs"][0]["exec_mask"], row[1]))
    block, middle, corner, bar = (see(r) for r in text[0])
    assert block[0].startswith("block") and middle[0] == "middle" and corner[0].startswith("tile") and bar[1] == "bar"
    for row in text[1]:
        way = "right" if "leans right" in row[3] else "left"
        kind = "block" if "blocks" in row[3] else "tile"
        assert see(row) == (f"{kind} {way}",) * 2, row
    assert sum(not s["rule"] for s in main.DATA["shapes"]) == 5
