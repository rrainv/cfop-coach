"""Atlas and his first guide: every move, picture and answer is held against the simulator."""
import json, os, random, re, shutil, subprocess, tempfile
from pathlib import Path

os.environ.setdefault("CFOP_DB", os.path.join(tempfile.mkdtemp(), "t.db"))

import pytest

from app import main
from pipeline import atlas, logo
from pipeline.cube import Cube

ROOT = Path(__file__).resolve().parent.parent
OLL = {str(c["id"]): c for c in main.DATA["stages"]["oll"]}
needs_node = pytest.mark.skipif(not shutil.which("node"), reason="needs node")


def text(name):
    return (ROOT / "web" / name).read_text(encoding="utf-8")


def const(name):
    return re.search(rf"\b{name} = (?:'([^']*)'|\"([^\"]*)\")", text("first-case.js")).group(1) or re.search(rf"\b{name} = \"([^\"]*)\"", text("first-case.js")).group(1)


def edges(cube):
    m = cube.u_layer_mask()
    return "".join(m[i] for i in (1, 3, 5, 7))              # back, left, right, front


def node(code, data):
    script = f"""import {{ readFileSync }} from 'node:fs'; const web = process.argv[1], data = JSON.parse(readFileSync(0, 'utf8'));
        globalThis.matchMedia = () => ({{ matches: true, addEventListener() {{}} }}); {code}"""
    r = subprocess.run([shutil.which("node"), "--input-type=module", "-e", script, (ROOT / "web").as_uri()], input=json.dumps(data), capture_output=True, text=True, encoding="utf-8")
    assert r.returncode == 0, r.stderr
    return json.loads(r.stdout)


def body(name, start):
    """One function or constant of first-case.js by itself: the whole file needs a page."""
    s = text("first-case.js"); i = s.index(start); return s[i:s.index("\n}\n", i) + 2] if name == "function" else s[i:s.index("\n", i)]


def test_atlas_is_what_the_script_draws():
    assert text("atlas.js") == atlas.build()["atlas.js"], "run python -m pipeline.atlas"
    used = set(re.findall(r"pose: '(\w+)'", text("first-case.js")))
    assert used <= set(atlas.NAMES.values())
    assert set(re.findall(r'class="(\w+)"', text("atlas.js"))) <= set(logo.STYLE)


def test_the_six_moves_solve_the_line_that_the_first_moves_make():
    setup, alg = const("SETUP"), const("ALG")
    line = Cube.solved().apply(setup)
    assert line.f2l_solved() and edges(line) == "0110" and line.apply(alg).is_solved()
    case = OLL[const("ID")]
    assert case["canonical_mask"] == line.u_layer_mask() and alg == next(a for a in case["algs"] if a["is_default"])["alg"]


def test_the_plain_words_of_each_move_say_where_the_layer_goes():
    say = dict(re.findall(r"""["']?([RLUDFB]'?2?)["']?: '(Turn [^']*)'""", text("turner.js")))
    assert len(say) == 18
    up, down, left, right, front, back = (0, 1, 0), (0, -1, 0), (-1, 0, 0), (1, 0, 0), (0, 0, 1), (0, 0, -1)
    def goes(move, piece, side):
        """The side on which a sticker of the front (or the top, for F and B) ends."""
        colour = next(c for p, n, c in Cube.solved().stickers if p == piece and n == side)
        after = {(p, n): c for p, n, c in Cube.solved().apply(move).stickers}
        return {n for (p, n), c in after.items() if c == colour and n != side}
    where = {"up": up, "down": down, "left": left, "right": right}
    start = {"R": ((1, 0, 1), front), "L": ((-1, 0, 1), front), "U": ((0, 1, 1), front), "D": ((0, -1, 1), front), "F": ((0, 1, 1), up), "B": ((0, 1, -1), up)}
    for move, words in say.items():
        if move.endswith("2"):
            assert words.endswith("twice."); continue
        way = re.search(r"\b(up|down|left|right)[.,]", words.replace("right side", "side").replace("left side", "side")).group(1)
        assert goes(move, *start[move[0]]) == {where[way]}, (move, words)


@needs_node
def test_the_cube_you_turn_follows_the_simulator_and_names_what_went_wrong():
    rng = random.Random(7)
    moves = [f + m for f in "RLUDFB" for m in ("", "'")]
    runs = [rng.choices(moves, k=8) for _ in range(40)]
    setup, alg = const("SETUP"), const("ALG")
    got = node("""const { createTry, moveOf } = await import(web + '/turner.js');
        const { setup, alg, runs } = data, kinds = (a, ms) => { const t = createTry({ setup, alg: a }); return ms.map(m => (m === '<' ? t.back() : t.turn(m)).kind); };
        console.log(JSON.stringify({
          states: runs.map(ms => { const t = createTry({ setup, alg }); ms.forEach(m => t.turn(m)); const s = t.state.map(String).sort(); ms.forEach(() => t.back()); return [s, t.back().kind, t.next]; }),
          right: kinds(alg, alg.split(' ')), way: kinds(alg, ['F', "R'", '<', 'R']), undone: kinds(alg, ['F', "R'", 'R', 'R']), layer: kinds(alg, ['F', 'U', 'L', '<', '<', 'R']),
          half: kinds('F2 R', ['F', 'F', 'R']), other: kinds('F2 R', ["F'", "F'"]),
          around: kinds(alg, ['F', 'R', 'U', "R'", "U'", 'F', 'F', 'F']),
          keys: [['r'], ['R', 1], ['к', 0, 'KeyR'], ['x'], ['r', 0, '', 1]].map(([key, shiftKey, code, ctrlKey]) => moveOf({ key, shiftKey: !!shiftKey, code, ctrlKey: !!ctrlKey })) }));""", {"setup": setup, "alg": alg, "runs": runs})
    for run, (state, kind, following) in zip(runs, got["states"]):
        want = sorted(",".join(map(str, (*p, *n, c))) for p, n, c in Cube.solved().apply(setup).apply(" ".join(run)).stickers)
        assert state == want, run
        assert (kind, following) == ("start", "F")
    assert got["right"] == ["on"] * 5 + ["done"]
    assert got["way"] == ["on", "way", "on", "on"] and got["undone"] == ["on", "way", "on", "on"]
    assert got["layer"] == ["on", "layer", "off", "off", "on", "on"]
    assert got["half"] == ["half", "on", "done"] and got["other"] == ["half", "on"]
    assert got["around"] == ["on"] * 5 + ["way", "off", "done"]                 # three turns one way are one the other way
    assert got["keys"] == ["R", "R'", "R", None, None]


@needs_node
def test_the_shapes_and_the_turns_asked_for_are_right():
    masks = {k: c["canonical_mask"] for k, c in OLL.items()}
    code = f"{body('function', 'export function shapeOf')}; {body('line', 'export const linesUp')}".replace("export ", "")
    got = node(f"""const {{ rotateMask }} = await import(web + '/svg.js'); {code}
        console.log(JSON.stringify(Object.entries(data).flatMap(([id, m]) => [0, 1, 2, 3].map(r => [id, r, shapeOf(m), shapeOf(rotateMask(m, r)), linesUp(rotateMask(m, r))]))));""", masks)
    kind = {"0000": "dot", "1111": "cross", "0110": "line", "1001": "line"}
    spoken = dict(re.findall(r"(line|L|dot|cross): '([^']*yellow edges?[^']*)'", text("first-case.js").split("aria-label")[1]))
    assert spoken["L"] == "Two yellow edges, front and left" and "".join(masks["44"][k] for k in (1, 3, 5, 7)) == "0101"
    lines = 0
    for i, r, shape, turned, answers in got:
        assert shape == turned == kind.get("".join(masks[i][k] for k in (1, 3, 5, 7)), "L"), i
        if shape != "line":
            continue
        lines += 1
        case = next(c for t in ("U U'", "U", "U'", "U2") if (c := Cube.solved().apply(OLL[i]["fixed_setup"]).apply(t)).u_layer_mask() == masks[i])
        works = [t for t in ("", "U", "U'", "U2") if edges(case.apply(" ".join(["U"] * r + [t]).strip() or "U U'").apply(const("ALG"))) == "1111"]
        assert sorted(works) == sorted(answers), (i, r)
    assert lines >= 4 * 5
    shapes = dict(re.findall(r"\['(line|L|dot|cross)', '?(\w+)'?\]", text("first-case.js")))
    for shape, i in shapes.items():
        assert next(s for k, _, s, _, _ in got if k == (const("ID") if i == "ID" else i)) == shape


@needs_node
def test_atlas_does_not_give_a_covered_move_away():
    code = body("function", "export function reply").replace("export ", "")
    got = node(f"""const {{ SAY }} = await import(web + '/turner.js'); {code}
        console.log(JSON.stringify(['on', 'way', 'layer', 'off', 'half', 'start'].map(kind => [true, false].map(hidden => reply({{ kind, next: 'R' }}, hidden, 'end')[0]))));""", {})
    for hidden, open_ in got:
        assert "side up" not in hidden
    assert all("Turn the right side up." in got[i][1] for i in (0, 1, 2, 5))


def test_the_words_are_plain_and_the_guide_can_be_found():
    s = text("first-case.js")
    assert not re.search("[\u2013\u2014!]", re.sub(r"!=|!\w|!\(|!!", "", "\n".join(re.findall(r"(?:say|title): '([^']*)'", s))))
    steps = re.findall(r"\{ id: '([\w-]+)', pose", s)
    assert len(steps) == 10 and len(set(steps)) == 10
    assert "from './atlas-guide.js'" in text("app.js")
    for name in ("today.js", "lessons.js"):
        assert "startFirstCase" in text(name)
    level = text("welcome.js")
    assert "16 algs that finish every cube" in level and "Sixteen algs" in s
