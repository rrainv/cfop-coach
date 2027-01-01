"""The guide "Your first solve": the moves solve the cube, and what Atlas says about each piece is true on the simulator."""
import json, re, shutil, subprocess
from pathlib import Path

import pytest

from app import beginner
from pipeline.cube import Cube

WEB = Path(__file__).resolve().parent.parent / "web"
TEXT = (WEB / "first-solve.js").read_text(encoding="utf-8")
pytestmark = pytest.mark.skipif(not shutil.which("node"), reason="needs node")


@pytest.fixture(scope="module")
def guide():
    block = re.search(r"export const SCRAMBLE.*?\n\];\n", TEXT, re.S).group(0).replace("export ", "")
    r = subprocess.run([shutil.which("node"), "-e", block + "console.log(JSON.stringify([SCRAMBLE, SOLVE]))"], capture_output=True, text=True, encoding="utf-8")
    assert r.returncode == 0, r.stderr
    return json.loads(r.stdout)


def states(guide):
    """(step, the cube as Atlas holds it, the cube afterwards)."""
    cube = Cube.solved().apply(guide[0])
    for step in guide[1]:
        held = cube.apply(step[1]) if step[1] else cube
        cube = held.apply(step[2])
        yield step, held, cube


def front(cube):
    return beginner._at(cube)[(0, 0, 1), (0, 0, 1)]


def test_the_guide_is_the_solve_that_the_app_finds(guide):
    walk = beginner.walk(Cube.solved().apply(guide[0]), True)
    assert " ".join(x["alg"] for x in walk) == " ".join(f"{s[1]} {s[2]}".strip() for s in guide[1])
    assert [x["stage"] for x in walk if not x.get("over")] == [s[0] for s in guide[1]]
    assert list(states(guide))[-1][2].is_solved()


def test_you_only_turn_sides_and_atlas_only_turns_the_whole_cube(guide):
    for s in guide[1]:
        assert re.fullmatch(r"(?:[URFDLB][2']?)(?: [URFDLB][2']?)*", s[2]), s
        assert re.fullmatch(r"(?:[xyz][2']?(?: [xyz][2']?)*)?", s[1]), s


def test_what_he_says_about_the_pieces(guide):
    all_ = list(states(guide))
    where = lambda cube, piece: beginner._where(cube, piece)
    home = beginner.at_home
    # the cross: the piece, the side in front, and where it lies
    for i, (piece, colour) in enumerate([("WO", "O"), ("WB", "B"), ("WR", "R")]):
        _, held, after = all_[i]
        assert front(held) == colour and not home(held, piece) and home(after, piece)
    assert where(all_[0][1], "WO")["O"] == ((1, 0, 1), (0, 0, 1))                              # middle layer, right of the front, orange matches
    assert where(all_[1][1], "WB")["W"][0] == (0, -1, 1)                                       # at the bottom, below its place
    assert where(all_[2][1], "WR")["W"][0] == (0, -1, -1)                                      # at the bottom, on the other side
    assert home(all_[0][1], "WG") or home(all_[2][1], "WG")                                    # white and green was right already
    assert all(home(all_[2][2], p) for p in ("WG", "WO", "WB", "WR"))
    # the corners: each goes home in its own step, the fourth was there from the start of this part
    for i, piece in ((3, "WGO"), (4, "WBR"), (5, "WOB")):
        assert not home(all_[i][1], piece) and home(all_[i][2], piece) and where(all_[i][1], piece)["W"][0][1] == 1
        assert where(all_[i][2], piece)["W"][1] == (0, -1, 0)
    assert home(all_[3][1], "WRG")
    # the middle: one edge is missing, blue is in front, red on its right
    _, held, after = all_[6]
    assert [p for p in ("BR", "RG", "GO", "OB") if not home(held, p)] == ["BR"] and front(held) == "B" and where(held, "BR")["B"][1] == (0, 0, 1)
    assert all(home(after, p) for p in ("BR", "RG", "GO", "OB"))


def test_what_he_says_about_the_last_layer(guide):
    all_ = list(states(guide))
    top = lambda cube: {p: c for p, n, c in cube.stickers if n == (0, 1, 0)}
    edges = lambda cube: [top(cube)[p] == "Y" for p in ((-1, 1, 0), (1, 1, 0), (0, 1, 1), (0, 1, -1))]
    corners = lambda cube: [p for p in ((-1, 1, -1), (1, 1, -1), (-1, 1, 1), (1, 1, 1)) if top(cube)[p] == "Y"]
    assert edges(all_[7][1]) == [True, True, False, False] and all(edges(all_[7][2]))
    assert corners(all_[8][1]) == [(1, 1, -1)] and corners(all_[9][1]) == [(1, 1, -1)] and len(corners(all_[8][2])) == 1
    assert set(top(all_[9][2]).values()) == {"Y"}
    _, held, after = all_[10]
    at = beginner._at(held)
    assert at[(1, 1, 1), (1, 0, 0)] == at[(1, 1, -1), (1, 0, 0)] == "R"
    back = [c for p, n, c in after.stickers if n == (0, 0, -1)]
    assert len(set(back)) == 1
    three = [p for p in ((-1, 1, 0), (1, 1, 0), (0, 1, 1), (0, 1, -1)) if beginner._at(after)[p, (p[0], 0, p[2])] != beginner._at(after)[(p[0], 0, p[2]), (p[0], 0, p[2])]]
    assert len(three) == 3


def test_the_words_are_plain():
    assert not re.search(r"[\u2013\u2014!]", re.sub(r"!=+|![a-zA-Z(\[$]", "", TEXT))


def test_every_lesson_of_the_way_has_a_picture():
    """Every list with these rows draws them: Today and the route."""
    import re
    from pathlib import Path
    web = Path(__file__).resolve().parent.parent / "web"
    depth = (web / "depth-text.js").read_text("utf-8")
    text = (web / "route-text.js").read_text("utf-8").split("export const FIRST")[1]
    ids = re.findall(r"^  \{ id: '([\w-]+)',", text, re.M)
    assert len(ids) > 18 and not [i for i in ids if not re.search(rf"^  '?{i}'?: \{{ level: \d, thumb: ", depth, re.M)]
    for page in web.glob("*.js"):
        js = page.read_text("utf-8")
        assert "${routeRows(" not in js and "${guideRows(" not in js or "drawFigs(" in js, page.name
