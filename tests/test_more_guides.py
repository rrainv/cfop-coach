"""The guides "Reading a picture" and "How to learn an alg": pictures and moves against the simulator."""
import json, re, shutil, subprocess
from pathlib import Path

import pytest

from pipeline.cube import Cube

WEB = Path(__file__).resolve().parent.parent / "web"
PICTURE, LEARN = ((WEB / f).read_text(encoding="utf-8") for f in ("read-picture.js", "learn-alg.js"))
pytestmark = pytest.mark.skipif(not shutil.which("node"), reason="needs node")


def node(code):
    r = subprocess.run([shutil.which("node"), "--input-type=module", "-e", code, WEB.as_uri()], capture_output=True, text=True, encoding="utf-8")
    assert r.returncode == 0, r.stderr
    return json.loads(r.stdout)


def part(text, start, end):
    i = text.index(start)
    return text[i:text.index(end, i) + len(end)].replace("export ", "")


def turned(cube):
    return [cube.apply(m).u_layer_mask() if m else cube.u_layer_mask() for m in ("", "U", "U2", "U'")]


def test_the_picture_of_a_cube_is_the_one_the_library_draws():
    code = "globalThis.matchMedia=()=>({matches:true,addEventListener(){}});const {apply,solved}=await import(process.argv[1]+'/cube3d.js');" + part(PICTURE, "export function maskOfCube", "\n}\n") + part(PICTURE, "export const TOPS", "];") + \
        "console.log(JSON.stringify(TOPS.map(t=>['','U',\"U'\",'U2'].map(m=>[t[0]+(m&&' '+m),maskOfCube(apply(solved(),t[0]+(m&&' '+m)))]))));process.exit(0)"
    for ways in node(code):
        for setup, mask in ways:
            assert Cube.solved().apply(setup).u_layer_mask() == mask, setup


def test_the_tops_look_different_from_every_side_and_from_each_other():
    tops = node(part(PICTURE, "export const TOPS", "];") + "console.log(JSON.stringify(TOPS))")
    seen = [turned(Cube.solved().apply(t[0])) for t in tops]
    flat = [m for ways in seen for m in ways]
    assert len(set(flat)) == 4 * len(tops)


def test_the_two_groups_are_the_alg_and_solve_the_cube():
    setup = re.search(r'SETUP = "([^"]+)"', LEARN).group(1)
    groups = re.findall(r'"([^"]+)"', re.search(r"GROUPS = \[([^\]]+)\]", LEARN).group(1))
    start = Cube.solved().apply(setup)
    assert sum(c == "1" for c in (start.u_layer_mask()[i] for i in (0, 2, 6, 8))) == 1
    assert start.apply(" ".join(groups)).is_solved() and len(" ".join(groups).split()) == 7 and groups[0] == "R U2 R'"


def test_the_words_are_plain():
    for text in (PICTURE, LEARN):
        assert not re.search(r"[\u2013\u2014]", text) and not re.search(r"(?:say: |tell\()'[^']*!", text)
