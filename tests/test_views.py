"""Partial views of the last layer (web/views-rules.js) and the glossary marks on lesson pages (web/gloss.js)."""
import json
from pathlib import Path

from pipeline.cube import Cube
from tests.test_player import node, pytestmark  # noqa: F401

DATA = json.loads((Path(__file__).resolve().parent.parent / "data" / "cfop_dataset.json").read_text("utf-8"))["stages"]
ITEMS = {"pll": [{"key": c["id"], "set": "pll", "data": {"view": c["view"], "bl": c["bl"]}} for c in DATA["pll"]],
         "oll": [{"key": str(c["id"]), "set": "oll", "data": {"mask": c["algs"][0]["exec_mask"]}} for c in DATA["oll"]]}


def groups(stage, view):
    return node("const m = await import(web + '/views-rules.js'); console.log(JSON.stringify(m.lookAlikes(data[0], data[1]).groups()))", [ITEMS[stage], view])


def test_the_sides_of_every_pll_picture_are_the_ones_the_simulator_shows():
    got = node("""const m = await import(web + '/views-rules.js'); console.log(JSON.stringify(data.map(x => [...new Set(m.poses('pll').map(p => {
        const f = m.facesOf('pll', x.data, p); return f.F + f.R + f.B + f.L; }))].sort())))""", ITEMS["pll"])
    for c, seen in zip(DATA["pll"], got):
        want = set()
        for u in ("", "U", "U2", "U'"):
            cube = Cube.solved().apply(c["fixed_setup"]).apply(u)
            v, bl = cube.view27(), cube.back_left()
            sides = v[9:12] + v[18:21] + bl[:3][::-1] + bl[3:6]
            for k in range(4):              # held another way round, the four side colours move on by one
                want.add(sides.translate(str.maketrans("GOBR", "GOBRGOBR"[k:k + 4])))
        assert set(seen) == want, c["id"]


def test_two_sides_settle_every_pll_and_corners_do_not():
    assert node("""const m = await import(web + '/views-rules.js'), f = await import(web + '/views-rules.js');
        console.log(JSON.stringify(m.lookAlikes(data, 'two').groups()))""", ITEMS["pll"]) == []
    same = next(g for g in groups("pll", "corners") if "Ua" in g)
    assert {"Ua", "Ub", "H", "Z"} <= set(same)          # their corners are all in place


def test_a_picture_offers_every_case_that_can_show_it():
    got = node("""const m = await import(web + '/views-rules.js'); const a = m.lookAlikes(data, 'corners');
        console.log(JSON.stringify([a.same('Ua', { k: 0, y: 0 }), a.same('T', { k: 0, y: 0 })]))""", ITEMS["pll"])
    assert got[0][0] == "Ua" and {"Ub", "H", "Z"} <= set(got[0])
    assert got[1][0] == "T" and "Ua" not in got[1]


def test_from_the_top_alone_oll_cases_with_one_shape_are_listed_together():
    found = groups("oll", "top")
    tops = {str(c["id"]): c["algs"][0]["exec_mask"][:9] for c in DATA["oll"]}
    assert any({"21", "22"} <= set(g) for g in found)       # both are a bare cross from above
    assert found and all(len(g) > 1 and set(g) <= set(tops) for g in found)


def test_a_hidden_sticker_is_not_drawn():
    svg = node("""const m = await import(web + '/views-rules.js'); console.log(JSON.stringify(m.netSvg('pll', m.facesOf('pll', data, { k: 0, y: 0 }), 'corners')))""", ITEMS["pll"][0]["data"])
    assert svg.count('fill="none"') == 9 + 12 - 4 - 8 and svg.count("var(--c-") == 12


def marks(text, used=()):
    return node("""const m = await import(web + '/gloss.js'); const used = new Set(data[1]);
        console.log(JSON.stringify(m.markText(data[0], used).map(p => typeof p === 'string' ? p : [p.id, p.text])))""", [text, list(used)])


def test_a_word_inside_another_is_not_marked_and_only_the_first_use_is():
    assert marks("A pre-AUF first. Then AUF, and AUF again.") == ["A ", ["preauf", "pre-AUF"], " first. Then ", ["auf", "AUF"], ", and AUF again."]
    assert marks("the OLLCP set, algebra and Ollie") == ["the OLLCP set, algebra and Ollie"]
    assert marks("Learn 2-look OLL.") == ["Learn ", ["twolook", "2-look OLL"], "."]
    assert marks("Two setup moves.") == ["Two ", ["setupmoves", "setup moves"], "."]
    assert marks("an alg", ["alg"]) == ["an alg"]
