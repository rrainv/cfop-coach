"""Roux: the searches, the last six edges, the exercises and the addresses."""
import random

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app import roux_api
from pipeline import nxn, roux, roux_tasks as tasks

app = FastAPI()
app.include_router(roux_api.router)
c = TestClient(app)


def left_built(state, neutral=False):
    return roux.fb_done(state, neutral)


def test_moves_are_checked():
    assert roux.clean("Rw U' (M2)") == "r U' M2" and roux.count("x M U") == 2
    for bad in ("hello", "R Q", "R3'x!"):
        with pytest.raises(ValueError):
            roux.clean(bad)


def test_a_block_is_five_pieces_in_one_of_24_places():
    assert left_built(roux.SOLVED) and roux.both_home(roux.SOLVED) == ""
    assert left_built(roux.play("R U M' r2")) and left_built(roux.play("y")) is False
    assert left_built(roux.play("y"), True)                      # another block is then on the left
    assert left_built(roux.play("x2"), True) and not left_built(roux.play("x2"))
    assert roux.both_home(roux.play("L")) is None
    holds = {roux._colours(r)[:2] for r in nxn.rotations()}
    assert len(holds) == 24


@pytest.mark.parametrize("neutral", [False, True])
def test_the_first_block_found_is_a_block_and_as_short_as_said(neutral):
    rng = random.Random(1)
    for _ in range(5):
        mixed = roux.scramble(rng)
        way = roux.first_block(mixed, neutral, seconds=600)[0]
        assert way["moves"] == len(way["alg"].split())
        assert left_built(roux.play(f"{mixed} {way['hold']} {way['alg']}"), neutral)


def test_no_shorter_block_exists():
    """Every way of up to three moves, on scrambles made to be that close."""
    from itertools import product
    rng = random.Random(3)
    for _ in range(4):
        mixed = roux.invert(" ".join(rng.choice(roux.FB_MOVES) for _ in range(3)))
        n = roux.first_block(mixed, seconds=600)[0]["moves"]
        state = roux.play(mixed)
        for k in range(n):
            assert not any(left_built(roux.play(" ".join(w), state)) for w in product(roux.FB_MOVES, repeat=k))


def test_a_search_out_of_time_says_nothing():
    mixed = roux.scramble(random.Random(8))
    assert roux.first_block(mixed, True, seconds=0) == []


def test_the_second_block_keeps_the_first():
    rng = random.Random(2)
    for _ in range(5):
        setup = tasks.make("sb", rng)["setup"]
        way = roux.second_block(setup, seconds=600)[0]
        assert set(m[0] for m in way["alg"].split()) <= set("RrUM")
        assert roux.both_home(roux.play(f"{setup} {way['alg']}")) is not None
    with pytest.raises(ValueError):
        roux.second_block("L")


def test_the_last_six_edges():
    assert len(roux.reachable()) == 184320 == 720 * 32 * 4 * 4 // 2
    rng = random.Random(4)
    for _ in range(30):                          # the moves of the model are the moves of the cube
        moves = [rng.choice(roux.LSE_MOVES) for _ in range(15)]
        at = roux.read(roux.SOLVED)
        for m in moves:
            at = roux.step(at, roux.LSE_MOVES.index(m))
        assert at == roux.lse_state(" ".join(moves))
        for kind in ("eo", "lr", "solved"):
            for alg in roux.ways(at, kind):
                assert len(alg.split()) == roux.distances(kind)[at]
                assert roux.done(kind, roux.lse_state(" ".join(moves) + " " + alg))
        assert sum(s["moves"] for s in roux.by_steps(at)) >= roux.distances("solved")[at]
        assert roux.lse_state(roux.setup_of(at)) == at
    assert roux.lse_state("x M x' U") == roux.lse_state("M U")
    with pytest.raises(ValueError):
        roux.lse_state("R")


def test_what_the_steps_mean():
    state = roux.play("M2 U M' U M'")
    at = roux.read(state)
    assert roux.done("eo", at) == all(state[roux.sticker(a + b)] in "YW" for a, b in roux.EDGES) and \
        state[roux.sticker("U")] in "YW"
    assert roux.done("lr", roux.read(roux.play("M2 U2"))) is False
    assert roux.done("lr", roux.read(roux.play("M2 U2 M2 U2"))) is True


def test_colours_tapped_in_give_the_same_position():
    rng = random.Random(6)
    for _ in range(20):
        at = roux.random_state("eo", rng)
        state = roux.play(roux.setup_of(at))
        given = {a + b: state[roux.sticker(a + b)] for a, b in roux.EDGES}
        given.update({b + a: state[roux.sticker(b + a)] for a, b in roux.EDGES})
        given.update({"U": state[roux.sticker("U")], "FUR": state[roux.sticker("FUR")]})
        assert roux.from_stickers(given) == at
    with pytest.raises(ValueError, match="twice"):
        roux.from_stickers({**given, "UF": given["UB"], "FU": given["BU"]})
    with pytest.raises(ValueError, match="empty"):
        roux.from_stickers({"U": "Y", "FUR": "G"})
    one = {**given, "UF": given["FU"], "FU": given["UF"]}          # one edge flipped by hand
    with pytest.raises(ValueError, match="cannot happen"):
        roux.from_stickers(one)


def test_the_page_names_the_same_stickers():
    from pathlib import Path
    import re
    text = (Path(__file__).resolve().parent.parent / "web" / "roux.js").read_text("utf-8")
    spots = dict(re.findall(r"(\w+): '([URFDLB]\d)'", text.split("export const SPOTS")[1].split("\n")[0]))
    assert len(spots) == 14
    for name, at in spots.items():
        assert nxn.SIDES[roux.sticker(name) // 9] + str(roux.sticker(name) % 9) == at


@pytest.mark.parametrize("kind", tasks.KINDS)
def test_an_exercise(kind):
    t = c.get(f"/api/roux/task?kind={kind}").json()
    body = {"kind": kind, "setup": t["setup"], "neutral": False}
    r = c.post("/api/roux/task", json={**body, "text": ""}).json()
    if not r["best"]:                                              # out of time on a slow machine
        assert r["why"] == tasks.LATE
        return
    good = c.post("/api/roux/task", json={**body, "text": r["best"][0]["alg"]}).json()
    assert good["ok"] and good["moves"] == r["best"][0]["moves"]
    bad = c.post("/api/roux/task", json={**body, "text": "R U F"}).json()
    assert not bad["ok"] and bad["why"] and bad["best"] is None
    assert c.post("/api/roux/task", json={**body, "text": "what"}).status_code == 422


def test_the_addresses():
    r = c.post("/api/roux/lse", json={"scramble": "M U M' U2 M"}).json()
    assert r["ways"] and roux.done("solved", roux.lse_state(f"{r['setup']} {r['ways'][0]}"))
    assert [s["step"] for s in r["steps"]] == ["eo", "lr", "solved"] and len(r["state"]) == 54
    for bad in ({"scramble": "R U F"}, {"scramble": ""}, {"stickers": {}}):
        assert c.post("/api/roux/lse", json=bad).status_code == 422
    assert c.get("/api/roux/task?kind=nothing").status_code == 404


def test_the_setups_of_the_counting_exercise_never_turn_a_layer_twice_in_a_row():
    import json
    import subprocess
    from pathlib import Path
    web = (Path(__file__).resolve().parents[1] / "web" / "roux-tasks.js").as_uri()
    code = f"""await import({json.dumps((Path(__file__).resolve().parent / 'page_stub.mjs').as_uri())});
      const m = await import({json.dumps(web)}), out = [];
      for (let i = 0; i < 200; i++) {{ const s = m.arrowSetup(); out.push([s, m.badCount(s), m.countable(s), m.badCount(m.countable(s))]); }}
      for (const s of ["U M", "U M2", "U M'", "M' U' M'"]) out.push([s, null, m.countable(s), null]);
      console.log(JSON.stringify(out)); process.exit(0);"""
    r = subprocess.run(["node", "--input-type=module"], input=code, capture_output=True, text=True, encoding="utf-8", timeout=60)
    assert r.returncode == 0, r.stderr
    rows = json.loads(r.stdout)
    for setup, bad, shown, _ in rows:
        for alg in (setup, shown):
            t = alg.split()
            assert all(a[0] != b[0] for a, b in zip(t, t[1:])), alg
        if bad:
            assert sum(bad) == 4 and sorted(bad) == [1, 3], setup
