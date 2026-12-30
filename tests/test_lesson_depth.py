"""Lessons of blindfolded, fewest moves and one-handed, and the glossary: order, what they claim and where they link."""
import json
import re
from pathlib import Path

from pipeline import bld_moves
from pipeline.bld import CORNER_LOC, EDGE_LOC
from tests.test_player import node, pytestmark  # noqa: F401  (needs node)

WEB = Path(__file__).resolve().parent.parent / "web"
STUB = "globalThis.document = { querySelector: () => null, addEventListener() {}, documentElement: {} }; "


def lessons(name):
    return node(f"const g = await import(web + '/{name}.js'); console.log(JSON.stringify(g.LESSONS))", None)


def test_the_setup_lesson_names_the_layers_the_apps_setups_use():
    """Catches a setup table that turns a layer the lesson forbids, or a lesson that names the wrong layers."""
    lesson = next(x for x in lessons("bld-text") if x["id"] == "setups")
    edges, corners = lesson["text"]["op"][0][:2]
    assert "only with L, D and the inner layers M and E" in edges and "only R, F and D" in corners
    used = lambda method, kind: {m[0] for row in bld_moves.tables(method)[kind].values() for m in row["setup"].split()}
    assert used("op", "edge") == set("LDME")
    for method in ("op", "m2"):
        assert used(method, "corner") == set("RFD")
    assert not used("m2", "edge") & set("MES") and "never M, E or S" in lesson["text"]["m2"][0][1]
    for letter, row in bld_moves.tables("m2")["edge"].items():                 # ends with the three edges at home
        if not row["setup"]:
            continue
        for keep in ("U", "C", "W"):
            assert bld_moves._through(EDGE_LOC[keep], row["setup"].split()) == EDGE_LOC[keep], letter
    swaps = {"edge": (bld_moves.T_PERM, "B", EDGE_LOC), "corner": (bld_moves.Y_PERM, "E", CORNER_LOC)}
    for kind, (swap, buffer, table) in swaps.items():                          # "never move the buffer or the side pieces"
        moved = bld_moves._moved(swap)
        keep = [table[buffer]] + [x for x in moved if x[0] not in (table[buffer][0], moved[table[buffer]][0])]
        for turn in (("L", "D", "M", "E") if kind == "edge" else ("R", "F", "D")):
            assert all(bld_moves._through(x, [turn]) == x for x in keep), (kind, turn)


def test_the_course_order_and_the_joined_lessons():
    """Catches rooms used before they are taught, a lost id, and an old link with nowhere to go."""
    got = node("""const g = await import(web + '/bld-text.js');
        console.log(JSON.stringify([g.LESSONS.map(l => l.id), g.MOVED,
          g.adopt({ 'comm-swap': {}, 'comm-setup': { runs: [1] }, 'three-setup': { x: 1 } }, ['comm-swap', 'three-find', 'comm-setup'])]))""", None)
    ids, moved, taken = got
    assert len(ids) == len(set(ids))
    assert [ids.index(x) - ids.index("letters") for x in ("setups", "hands", "edges")] == [1, 2, 3]
    assert ids.index("words") < ids.index("places") < ids.index("recall")
    assert moved == {"comm-swap": "three-find", "comm-setup": "three-setup"}
    assert set(moved.values()) <= set(ids) and not set(moved) & set(ids)
    assert taken == {"course": {"three-find": {}, "three-setup": {"runs": [1], "x": 1}}, "done": ["three-find", "three-setup"]}


def test_one_word_for_the_turn_of_a_commutator():
    for lesson in lessons("bld-text"):
        if lesson["id"].startswith(("comm-", "three-")):
            assert not re.search(r"\b(?:the|which turn is the) swap\b", json.dumps(lesson["text"]), re.I), lesson["id"]


def test_fewest_moves_teaches_the_edges_before_it_uses_them():
    all_ = lessons("fmc-text")
    ids = [x["id"] for x in all_]
    assert ids.index("eo") < ids.index("ways") < ids.index("dr") < ids.index("triggers")
    text = json.dumps(next(x for x in all_ if x["id"] == "dr")["text"])
    assert "4c2e" in text and "a position you know" not in text


def test_every_exercise_link_goes_to_a_page_that_is_there():
    pages = {"oh-text": r"library|plan|timer|practice:(alg|name|pair|two)", "roux-text": r"practice:(fb|sb|eo|lr|l4)",
             "bld-text": r"moves", "fmc-text": r"$^"}
    for name, ok in pages.items():
        for x in lessons(name):
            for to, label, say in x.get("doit", []):
                assert re.fullmatch(ok, to) and label and say.endswith("."), (name, x["id"], to)
                assert to != (x.get("link") or [None])[0]
    for x in lessons("oh-text"):
        assert x.get("link") or x.get("doit"), x["id"]


def test_the_grip_reads_right_for_either_hand():
    first = next(x for x in lessons("oh-text") if x["id"] == "first")
    steps = next(t for t in first["text"] if isinstance(t, list))
    said = node(STUB + "const m = await import(web + '/oh-rules.js'); console.log(JSON.stringify(data.map(m.mirrorWords)))", steps)
    assert "left side" in steps[0] and "right side" in said[0]
    assert "R and U" in steps[1] and "L and U" in said[1]


def test_the_new_glossary_words_are_marked_in_lessons():
    got = node("""const g = await import(web + '/glossary.js'), p = await import(web + '/gloss.js');
        console.log(JSON.stringify([Object.keys(g.WORDS), data.map(t => p.markText(t, new Set()).filter(x => typeof x !== 'string').map(x => x.id))]))""",
               ["the empty slot", "insert it", "tracing the edges", "a new cycle", "your memo", "a skeleton", "reduction",
                "two bars", "a wing", "look-ahead", "the insertions", "memorise"])
    words, marked = got
    assert {"slot", "insert", "tracing", "cycle", "memo", "skeleton", "reduction", "bar", "wing", "lookahead"} <= set(words)
    assert marked == [["slot"], ["insert"], ["tracing"], ["cycle"], ["memo"], ["skeleton"], ["reduction"], ["bar"], ["wing"], ["lookahead"], [], []]
    assert "ring finger" not in (WEB / "glossary.js").read_text("utf-8")
