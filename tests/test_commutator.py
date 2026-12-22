"""The commutator finder is judged by an independent oracle: the memo replay in ``bld.execute``. Shooting the two targets
from the buffer on a solved cube gives exactly the state a commutator for that case has to produce."""
import os
import random
import tempfile

import pytest

from pipeline import commutator
from pipeline.bld import CORNER_LOC, EDGE_LOC, Memo, execute
from pipeline.bld_moves import invert
from pipeline.cube import Cube, parse_moves

LOCS = {"corner": CORNER_LOC, "edge": EDGE_LOC}
HELD = Cube.solved().apply("z2")
os.environ.setdefault("CFOP_NO_RANDSTATE", "1")
os.environ.setdefault("CFOP_DB", os.path.join(tempfile.mkdtemp(), "t.db"))


def _state(cube: Cube) -> dict:
    return {(p, n): c for p, n, c in cube.stickers}


def _wanted(kind: str, buffer: str, first: str, second: str) -> dict:
    targets = [first, second]
    memo = Memo(targets if kind == "corner" else [], targets if kind == "edge" else [], [], [], False, [], [])
    return execute(HELD, memo, buffers={"corner": buffer, "edge": buffer})


def _cases(kind: str, buffer: str) -> list[tuple[str, str]]:
    locs = LOCS[kind]
    cubie = lambda x: locs[x][0]
    return [(a, b) for a in locs for b in locs if len({cubie(buffer), cubie(a), cubie(b)}) == 3]


def _expand(r: dict) -> list[str]:
    setup, a, b = parse_moves(r["setup"]), parse_moves(r["a"]), parse_moves(r["b"])
    return [*setup, *a, *b, *invert(a), *invert(b), *invert(setup)]


@pytest.mark.parametrize("kind,buffer", [("corner", "C"), ("corner", "A"), ("edge", "C"), ("edge", "U"), ("edge", "B")])
def test_every_case_has_a_commutator_that_cycles_exactly_those_three_pieces(kind, buffer):
    failed = []
    for first, second in _cases(kind, buffer):
        found = commutator.find(kind, buffer, first, second)
        if not found:
            failed.append((first, second, "nothing found"))
            continue
        want = _wanted(kind, buffer, first, second)
        for r in found:
            if _state(HELD.apply(r["alg"])) != want or _state(HELD.apply(_expand(r))) != want:
                failed.append((first, second, r["notation"]))
    assert not failed, f"{len(failed)} bad cases, e.g. {failed[:5]}"


@pytest.mark.parametrize("kind", ["corner", "edge"])
def test_any_sticker_can_be_the_buffer(kind):
    rng = random.Random(1)
    for buffer in LOCS[kind]:
        first, second = rng.choice(_cases(kind, buffer))
        r = commutator.find(kind, buffer, first, second)[0]
        assert _state(HELD.apply(r["alg"])) == _wanted(kind, buffer, first, second), (buffer, first, second, r)


def test_notation_and_ranking():
    found = commutator.find("corner", "C", "I", "P", limit=5)
    assert 1 < len(found) <= 5
    assert [r["length"] for r in found] == sorted(r["length"] for r in found)
    assert len({r["alg"] for r in found}) == len(found)
    for r in found:
        inner = f"[{r['a']}, {r['b']}]"
        assert r["notation"] == (f"[{r['setup']}: {inner}]" if r["setup"] else inner)
        assert r["length"] == len(parse_moves(r["alg"]))


def test_a_known_pure_commutator_is_as_short_as_it_should_be():
    """[M', U2] is the four-move edge three-cycle every M-slice solver knows: the finder must do no worse."""
    want = _state(HELD.apply("M' U2 M U2"))
    buffer, first, second = next((b, x, y) for b in EDGE_LOC for x, y in _cases("edge", b) if _wanted("edge", b, x, y) == want)
    assert commutator.find("edge", buffer, first, second)[0]["length"] == 4


@pytest.mark.parametrize("moves,short", [("R R", "R2"), ("R R'", ""), ("R L R", "R2 L"), ("U R R' U", "U2"), ("R U R", "R U R")])
def test_cancelling_moves(moves, short):
    assert " ".join(commutator.cancel(parse_moves(moves))) == short


@pytest.mark.parametrize("args", [("corner", "C", "C", "I"), ("corner", "C", "I", "I"), ("corner", "C", "M", "I"),
                                  ("edge", "C", "I", "F"), ("wing", "A", "B", "C"), ("corner", "C", "Z", "I")])
def test_impossible_cases_are_refused(args):
    """Two letters on the same piece, or unknown ones."""
    kind, buffer, first, second = args
    locs = LOCS.get(kind, {})
    if all(x in locs for x in (buffer, first, second)) and len({locs[x][0] for x in (buffer, first, second)}) == 3:
        pytest.skip("three different pieces")
    with pytest.raises(ValueError):
        commutator.find(kind, buffer, first, second)


def _client():
    from fastapi.testclient import TestClient
    from app.main import app
    return TestClient(app)


def test_api_speaks_your_lettering_and_buffers():
    c = _client()
    before = c.get("/api/settings").json()
    speffz = "ABCDEFGHIJKLMNOPQRSTUVWX"
    mine = speffz[::-1]
    mine_of = lambda x: mine[speffz.index(x)]
    try:
        c.put("/api/settings", json={"bld_corner_scheme": mine, "bld_corner_buffer": mine_of("A")})
        r = c.get("/api/bld/commutator", params={"kind": "corner", "first": mine_of("I"), "second": mine_of("P")})
        assert r.status_code == 200, r.text
        body = r.json()
        assert (body["buffer"], body["first"], body["second"]) == (mine_of("A"), mine_of("I"), mine_of("P"))
        assert [p.split()[0] for p in body["pieces"]][0] == "UBL" and len(body["pieces"]) == 3
        assert _state(HELD.apply(body["results"][0]["alg"])) == _wanted("corner", "A", "I", "P")
        other = c.get("/api/bld/commutator", params={"kind": "corner", "buffer": mine_of("C"), "first": mine_of("I"), "second": mine_of("P")}).json()
        assert _state(HELD.apply(other["results"][0]["alg"])) == _wanted("corner", "C", "I", "P")
        bad = c.get("/api/bld/commutator", params={"kind": "corner", "first": mine_of("A"), "second": mine_of("I")})
        assert bad.status_code == 422
        assert c.get("/api/bld/commutator", params={"kind": "corner", "first": "?", "second": "A"}).status_code == 422
    finally:
        c.put("/api/settings", json={k: before[k] for k in ("bld_corner_scheme", "bld_corner_buffer")})


def test_verify_reads_commutator_notation_like_a_published_table():
    """A table entry comes as notation, often with typographic primes or the inner brackets left off."""
    r = next(r for r in commutator.find("corner", "C", "I", "P", limit=12) if r["setup"])
    s, a, b = r["setup"], r["a"], r["b"]
    for text in (r["notation"], f"[{s}: {a}, {b}]", f"{s}: [{a}, {b}]", f"[{s}:[{a},{b}]]".replace("'", "\u2019"), r["alg"]):
        assert commutator.verify("corner", ["C", "I", "P"], text), text
        assert commutator.verify("corner", ["I", "P", "C"], text), "a three-cycle can be named from any of its stickers"
        assert not commutator.verify("corner", ["C", "P", "I"], text), "the reverse cycle is a different case"
    assert not commutator.verify("corner", ["C", "I", "P"], f"[{b}, {a}]")


def test_expanding_notation():
    assert commutator.expand("[U: [R' D R, U2]]") == "U R' D R U2 R' D' R U2 U'".split()
    assert commutator.expand("[Rw U, M2']") == ["r", "U", "M2", "U'", "r'", "M2"]


@pytest.mark.parametrize("text", ["", "[R, U", "R, U]", "[R U R']", "[R, U, F]", "[R: U: F, D]", "R Q U", "(R U)2", "R U2x3"])
def test_unreadable_notation_is_refused_rather_than_guessed_at(text):
    with pytest.raises(ValueError):
        commutator.expand(text)
