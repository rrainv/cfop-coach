"""What the exercises in seeing say after an answer (fewest moves)."""
from pathlib import Path

from tests.test_player import node, pytestmark  # noqa: F401


def said(task, given):
    source = (Path(__file__).parent.parent / "web" / "fmc-look.js").read_text("utf-8")
    assert "\u2013" not in source and "\u2014" not in source
    # only the pure part: the rest of the file draws on the page
    part = source[source.index("const many"):source.index("export function look")].replace("export ", "")
    return node("const movesOf = n => n === 1 ? '1 move' : `${n} moves`; const [t, g] = data; "
                f"const f = new Function('movesOf', {part!r} + '; return verdict'); console.log(JSON.stringify(f(movesOf)(t, g)))", [task, given])


def test_the_count_of_a_domino():
    t = {"kind": "see", "right": {"corners": 4, "edges": 2}, "best": [{"alg": "R", "moves": 1}]}
    assert said(t, {"corners": "4", "edges": "2"}) == {"ok": True, "text": "Right, it is 4c2e. The shortest way to a domino has 1 move."}
    assert said(t, {"corners": "3", "edges": "2"}) == {"ok": False, "text": "It is 4c2e. The shortest way to a domino has 1 move."}


def test_the_groups():
    t = {"kind": "groups", "right": {"corners": 0, "edges": 0, "enough": "no"}, "best": [{"alg": "U R2 U", "moves": 3}]}
    r = said(t, {"corners": "0", "edges": "0", "enough": "yes"})
    assert not r["ok"] and "Still, the corners are mixed inside their groups. Half turns are not enough yet. The shortest way there has 3 moves." in r["text"]
    t = {"kind": "groups", "right": {"corners": 0, "edges": 0, "enough": "yes"}, "best": []}
    assert said(t, {"corners": "0", "edges": "0", "enough": "yes"}) == {"ok": True, "text": "Right. No corner and no edge is in the wrong group. Half turns are enough."}
