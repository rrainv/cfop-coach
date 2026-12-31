"""The timer's HLS, LEG-1 and Square-1 one-alg sets: every scramble of the drill is played on the simulator and leaves its case."""
import json
import random
import shutil
import subprocess
from pathlib import Path

import pytest

from pipeline import sets, sq1, sq1_cases, two, two_cases
from pipeline.cube import Cube

ROOT = Path(__file__).resolve().parent.parent
ROUNDS = 3


def test_every_hls_scramble_shows_the_case_as_the_library_does():
    def seen(*moves):
        cube = Cube.solved()
        for m in moves:
            cube = cube.apply(m)
        return sorted(sets._grey("hls", cube).stickers)

    cases, rng = [c for c in sets.load().values() if c["set"].startswith("hls-")], random.Random(1)
    assert len(cases) == 189
    for c in cases:
        want = seen(c["setup"])
        for _ in range(ROUNDS):
            s = sets.drill(c["id"], rng)["scramble"]
            assert any(seen(s, turn) == want for turn in ("", "U", "U2", "U'")), (c["id"], s)          # held as it is, only the top turned


def test_every_leg1_scramble_has_its_case_with_the_bar_on_the_left():
    cases, rng = [c for c in two_cases.load()["cases"] if c["set"] == "leg1"], random.Random(2)
    assert len(cases) == 40
    for c in cases:
        for _ in range(ROUNDS):
            s = two_cases.drill(c["id"], rng)["scramble"]
            net = two.net(s)
            assert set(net["D"]) == {"W"} and two.bars(net, 1) == ["L"], (c["id"], s)
            assert two_cases.top_key(net) == two_cases.top_key(c["net"]), (c["id"], s)


def _turned(a, b, same):
    return any(all(same(x) == same(y) for x, y in zip(sq1.turn(a, i, j)[:2], b[:2])) for i in range(12) for j in range(12))


@pytest.mark.parametrize("kind,count,same", [
    ("ori", 321, lambda layer: [u < 12 for u in layer]),                      # only which colour is up counts
    ("layer", 34, lambda layer: list(layer))])
def test_every_square1_scramble_can_be_turned_and_leaves_its_case(kind, count, same):
    cases, rng = [c for c in sq1_cases.load()["cases"] if c["set"] == kind], random.Random(3)
    assert len(cases) == count
    for c in cases:
        s = sq1_cases.drill(c["id"], rng)["scramble"]
        state = sq1.play(s)                                   # raises when a corner is in the way of a slice
        assert sq1.square(state[0]) and sq1.square(state[1]), (c["id"], s)
        assert _turned(state, sq1.play(c["setup"]), same), (c["id"], s)


@pytest.mark.skipif(not shutil.which("node"), reason="Node is missing")
def test_the_timer_asks_the_right_drill_and_knows_every_new_event():
    code = f"""const web = 'file:///{(ROOT / 'web').as_posix()}'; await import(web + '/../tests/page_stub.mjs');
      const {{ CASES, heldTop }} = await import(web + '/timer-events.js'), {{ pictureOf }} = await import(web + '/tools.js');
      console.log(JSON.stringify(['hls', '2x2-leg1', 'square1-ori', 'square1-layer'].map(e => [!!CASES[e], heldTop(e), pictureOf(e)[0]]))); process.exit(0);"""
    r = subprocess.run(["node", "--input-type=module", "-e", code], capture_output=True, text=True, encoding="utf-8", timeout=80)
    assert r.returncode == 0, r.stderr[-1500:]
    got = json.loads(r.stdout.strip().splitlines()[-1])
    assert got[:2] == [[True, "Y", "picture"], [True, "Y", "picture2"]] and [(g[0], g[2]) for g in got[2:]] == [(True, "pictureS")] * 2
