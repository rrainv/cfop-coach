"""The blindfolded database: every three-cycle for every buffer, every flipped or twisted pair, and your own algs."""
import json
import os
import random
import shutil
import subprocess
import tempfile
from pathlib import Path

import pytest

from pipeline import bld_library as lib, bld_moves, commutator, three_style as ts
from pipeline.bld import CORNER_LOC, EDGE_LOC, LOCS, piece_names
from pipeline.cube import Cube

HELD = Cube.solved().apply("z2")
piece = lambda kind, x: LOCS[kind][x][0]


def test_every_cycle_is_there_whatever_your_buffer():
    for kind, buffers, each in (("corner", CORNER_LOC, 378), ("edge", EDGE_LOC, 440)):
        for b in buffers:
            rows = lib.cycles(kind, b)
            assert len(rows) == each and len({r["id"] for r in rows}) == each
            assert all(r["algs"] for r in rows)


def test_the_algs_do_what_the_letters_say():
    rng = random.Random(3)
    rows = [("corner", r) for r in lib.cycles("corner", "E")] + [("edge", r) for r in lib.cycles("edge", "U")]
    rows += [(k, r) for k, b in (("corner", "C"), ("edge", "C"), ("edge", "B")) for r in rng.sample(lib.cycles(k, b), 60)]
    for kind, r in rows:
        for a in r["algs"]:
            assert commutator.verify(kind, [r["buffer"], r["first"], r["second"]], a["alg"])
            assert ts.cancel(commutator.expand(a["notation"])) == ts.cancel(a["alg"].split())     # turns on one axis in either order
            assert a["length"] == len(a["alg"].split())


def test_the_file_is_what_the_finder_finds():
    for kind, cyc in (("corner", "EBD"), ("corner", "CTK"), ("edge", "UAL"), ("edge", "BJX")):
        assert [a["alg"] for a in lib.case(f"{kind}-{cyc}")["algs"]] == [r["alg"] for r in lib.choose(commutator.find(kind, *cyc, limit=lib.POOL))]


def test_the_first_alg_is_the_easiest_and_a_shortest_one_is_kept():
    for kind, b in (("corner", "N"), ("edge", "M")):                  # other stickers than the ones people use, without 3-style algs
        for r in lib.cycles(kind, b):
            efforts = [lib.effort(a["alg"]) for a in r["algs"]]
            assert efforts[0] == min(efforts)
            assert min(a["length"] for a in r["algs"]) == commutator.find(kind, r["buffer"], r["first"], r["second"], limit=1)[0]["length"]


def test_every_flipped_and_twisted_pair_once_and_nothing_else_moves():
    rows = lib.turned()
    assert [sum(r["kind"] == k for r in rows) for k in ("flip", "twist")] == [66, 56]
    assert len({r["id"] for r in rows}) == 122
    start = {(p, n): c for p, n, c in HELD.stickers}
    for r in rows:
        kind = "edge" if r["kind"] == "flip" else "corner"
        for a in r["algs"]:
            now = {(p, n): c for p, n, c in HELD.apply(a["alg"]).stickers}
            assert {p for (p, n) in now if now[p, n] != start[p, n]} == {piece(kind, r["first"]), piece(kind, r["second"])}
            for p in {p for p, _ in now}:                       # turned in place: every piece keeps its colours
                assert sorted(c for (q, _), c in now.items() if q == p) == sorted(c for (q, _), c in start.items() if q == p)


def test_clockwise_is_clockwise():
    # (R' D' R D) twice takes the sticker on the right of the front right corner to the top: against the clock
    assert lib.twist_of(lib.effect("R' D' R D R' D' R D"), piece("corner", "C")) == -1
    for r in lib.turned():
        if r["kind"] == "twist":
            moved = lib.effect(r["algs"][0]["alg"])
            assert (lib.twist_of(moved, piece("corner", r["first"])), lib.twist_of(moved, piece("corner", r["second"]))) == (1, -1)


@pytest.mark.parametrize("method,kind", [("op", "corner"), ("op", "edge"), ("m2", "edge")])
def test_two_letters_and_the_commutator_of_the_pair_are_the_same(method, kind):
    """The course says you can swap one pair at a time over to commutators. That holds for every single pair."""
    table, rows = bld_moves.tables(method)[kind], lib.cycles(kind, bld_moves.BUFFERS[method][kind])
    for r in rows:
        x, y = r["first"], r["second"]
        y = bld_moves.SWITCH.get(y, y) if method == "m2" else y
        assert commutator.verify(kind, [r["buffer"], r["first"], r["second"]], f"{table[x]['alg']} {table[y]['alg']}")


def test_the_swapping_turn_of_a_commutator():
    for kind in ("corner", "edge"):
        for seed in range(25):
            q = lib.question(kind, "E" if kind == "corner" else "U", random.Random(seed))
            assert len(q["options"]) == 4 and len([o for o in q["options"] if o in q["right"]]) == 1
            assert q["right"] and set(q["right"]) & set(q["options"])


# ---- the 3-style algs of the buffers in the top layer
@pytest.mark.parametrize("kind,buffer", [(k, b) for k in ("corner", "edge") for b in ts.buffers_of(k)])
def test_the_3_style_algs_join_the_stored_ones(kind, buffer):
    rows = lib.cycles(kind, buffer)
    for r in rows:
        stored, case = lib.case(r["id"]), ts.of(kind, buffer)[0][r["first"] + r["second"]]
        listed = [" ".join(ts.cancel(a["alg"].split())) for a in r["algs"]]
        old = [" ".join(ts.cancel(a["alg"].split())) for a in stored["algs"]]
        assert set(listed) == set(old) | {a["m"] for a in case["algs"]}
        assert len(listed) == len(old) + len({a["m"] for a in case["algs"]} - set(old))          # the joined ones add no doubles
        assert stored["also"] == [a["m"] for a in case["algs"]]
        assert [lib._rank(a) for a in r["algs"]] == sorted(lib._rank(a) for a in r["algs"])
        # the key of a stored alg is the place it was saved by, so a choice made earlier still means the same alg
        for a, moves in zip(r["algs"], listed):
            if a["key"] < lib.EXTRA:
                assert moves == old[0 if a["key"] == lib.STORED_FIRST else a["key"]]
            else:
                assert moves == case["algs"][a["key"] - lib.EXTRA]["m"]
        assert sorted(a["key"] for a in r["algs"] if a["key"] < lib.EXTRA) == sorted([*range(1, len(old)), lib.STORED_FIRST])
        for a in r["algs"]:
            if "k" in a:
                assert {a["ins"], a["int"]} == {a["a"], a["b"]}
    # where each case is learned: every one once, in the order of the file
    learn = sorted((r["algs"][0]["learn"][:2], r["first"] + r["second"]) for r in rows)
    assert [c for _, c in learn] == [c for lesson in ts.of(kind, buffer)[1] for c in lesson["cases"]]


def test_another_buffer_gets_no_3_style_algs():
    for kind, b in (("corner", "N"), ("edge", "M")):
        for r in lib.cycles(kind, b):
            assert not any({"key", "k", "learn"} & set(a) for a in r["algs"])
            assert lib.case(r["id"])["also"] == []


@pytest.mark.skipif(not shutil.which("node"), reason="needs Node")
def test_the_examples_of_the_commutator_lessons_work(tmp_path):
    web = Path(__file__).parent.parent / "web"
    shutil.copy(web / "bld-text.js", tmp_path / "text.mjs")
    (tmp_path / "out.mjs").write_text("import { LESSONS } from './text.mjs';\nconsole.log(JSON.stringify(LESSONS.filter(l => l.examples)));", "utf-8")
    lessons = json.loads(subprocess.run(["node", "out.mjs"], cwd=tmp_path, capture_output=True, encoding="utf-8", check=True).stdout)
    assert [l["id"] for l in lessons] == ["three-find", "three-setup"]
    names = piece_names()
    for lesson in lessons:
        text = " ".join(s for t in lesson["text"]["all"] for s in (t if isinstance(t, list) else [t]))      # steps one by one
        assert "\u2013" not in text and "\u2014" not in text
        for x in lesson["examples"]:
            kind = x["kind"]
            letter = {}
            for k, name in names[kind].items():
                place, side = name.replace("(", "").split(" ")[:2]
                letter[side + place.replace(side, "")] = k
            cycle = [letter[s] for s in x["stickers"]]
            assert cycle[0] == ts.BUFFERS[kind] and commutator.verify(kind, cycle, x["alg"]), x
            assert x["alg"] in text and all(s in text for s in x["stickers"])
            if "moves" in x:
                assert ts.cancel(commutator.expand(x["alg"])) == ts.cancel(commutator.expand(x["moves"])) and x["moves"] in text
    # what the text says about single steps
    held = lambda moves: ts._run(moves.split())
    at = lambda kind, sticker: ts._LOC_NUM[kind][next(k for k, n in names[kind].items() if (lambda p, s: s + p.replace(s, ""))(*n.replace("(", "").split(" ")[:2]) == sticker)]
    for kind, moves, start, end in (("corner", "U", "LUB", "BUR"), ("corner", "R D R'", "BDR", "BUR"), ("edge", "R", "FR", "UR"), ("edge", "U M U'", "LU", "UR"),
                                    ("corner", "U'", "UFR", "UBR"), ("corner", "R", "UFR", "BUR"), ("corner", "R", "UBR", "BDR"), ("corner", "R", "LUB", "LUB")):
        assert held(moves)[at(kind, start)] == at(kind, end), (moves, start, end)


# ---- through the app
@pytest.fixture(scope="module")
def client():
    os.environ["CFOP_DB"] = os.path.join(tempfile.mkdtemp(), "t.db")
    from fastapi.testclient import TestClient
    import app.main as m
    keys = ("bld_method", "bld_corner_scheme", "bld_edge_scheme", "bld_corner_buffer", "bld_edge_buffer")
    before = {k: m._settings()[k] for k in keys}
    yield TestClient(m.app)
    m.put_settings(before)


def test_the_library_speaks_your_letters(client):
    mine = "XWVUTSRQPONMLKJIHGFEDCBA"
    client.put("/api/settings", json={"bld_corner_scheme": mine, "bld_edge_scheme": mine, "bld_corner_buffer": "T", "bld_edge_buffer": "D"})
    r = client.get("/api/bld/library").json()
    assert r["buffers"] == {"corner": "T", "edge": "D"} and r["method"] == "m2"
    sets = {s: [c for c in r["cases"] if c["set"] == s] for s in ("letters", "corner", "edge", "turned")}
    assert [len(sets[s]) for s in ("corner", "edge", "turned")] == [378, 440, 122]
    c = next(c for c in sets["corner"] if c["id"] == "corner-EBD")
    assert (c["name"], c["pieces"], c["spots"]) == ("WU", ["UBR", "UFL"], ["UBR", "UFL"])
    assert next(c for c in sets["letters"] if c["name"] == "P")["spots"] == ["FU"]             # Speffz I, the front of UF
    assert {x["id"].rsplit("-", 1)[0] for x in sets["letters"]} == {"m2-edge", "op-corner"}


def test_a_status_and_your_own_alg_for_a_pair(client):
    before = client.get("/api/state").json().keys()
    assert client.put("/api/state/bldalg/corner-EBD", json={"status": "learning"}).json()["status"] == "learning"
    listed = {a["alg"] for a in lib.case("corner-EBD")["algs"]}
    alg = next(a for a in commutator.find("corner", "E", "B", "D", limit=lib.POOL) if a["alg"] not in listed)
    r = client.post("/api/custom_alg/bldalg/corner-EBD", json={"alg": alg["notation"]})
    assert r.status_code == 200, r.text
    st = client.get("/api/bld/states").json()["corner-EBD"]
    assert st["custom_algs"] == [alg["notation"]] and st["custom_info"][0]["alg"] == alg["alg"]
    assert client.post("/api/custom_alg/bldalg/corner-EBD", json={"alg": "R U R'"}).status_code == 422
    assert client.post("/api/custom_alg/bldalg/corner-EBD", json={"alg": "[R, "}).status_code == 422
    assert client.put("/api/state/bldalg/corner-EEE", json={"status": "learning"}).status_code == 404
    assert client.post("/api/review", json={"stage": "bldalg", "case_id": "flip-AB", "rating": 3}).status_code == 200
    assert client.get("/api/state").json().keys() == before               # the 3x3 numbers stay as they are
    client.request("DELETE", "/api/custom_alg/bldalg/corner-EBD", json={"alg": alg["notation"]})
    assert client.get("/api/bld/states").json()["corner-EBD"]["custom_algs"] == []


def test_marking_several_as_known_never_takes_anything_back(client):
    client.put("/api/state/bldalg/op-corner-B", json={"status": "mastered"})
    st = client.post("/api/bld/known", json={"ids": ["op-corner-B", "op-corner-C"]}).json()
    assert (st["op-corner-B"]["status"], st["op-corner-C"]["status"]) == ("mastered", "comfortable")


def test_doing_it_again_brings_the_cube_back():
    """What the practice page tells you to check: a commutator or a twist three times, a letter or a flip twice. The other letters
    inside the M2 layer are left out there: they do not come back that way."""
    for i, n in (("corner-EBD", 3), ("edge-UAL", 3), ("twist-AB", 3), ("flip-AC", 2), ("op-corner-C", 2), ("op-edge-J", 2), ("m2-edge-B", 2), ("m2-edge-A", 2)):
        for a in lib.case(i)["algs"]:
            assert Cube.solved().apply(" ".join([a["alg"]] * n)).is_solved(), i


def test_your_own_setup_shows_up_in_the_library(client):
    client.put("/api/settings", json={"bld_corner_scheme": lib.ALPHA, "bld_edge_scheme": lib.ALPHA, "bld_corner_buffer": "E", "bld_edge_buffer": "B"})
    assert client.put("/api/bld/setup", json={"kind": "corner", "letter": "D", "setup": "F2"}).status_code == 200
    r = client.get("/api/bld/library").json()
    c = next(c for c in r["cases"] if c["id"] == "op-corner-D")
    assert r["method"] == "op" and c["mine"] and c["algs"][0]["setup"] == "F2"
    client.put("/api/bld/setup", json={"kind": "corner", "letter": "D", "setup": None})


def test_another_buffer_still_has_its_commutators(client):
    client.put("/api/settings", json={"bld_corner_buffer": "C", "bld_edge_buffer": "C"})
    r = client.get("/api/bld/library").json()
    assert r["method"] is None and not [c for c in r["cases"] if c["set"] == "letters"]
    assert len([c for c in r["cases"] if c["set"] == "corner"]) == 378


def test_the_endings_come_with_a_corner_buffer_at_ufr_or_lub(client):
    for buffer, spot in (("C", "UFR"), ("E", "LUB"), ("N", None)):
        client.put("/api/settings", json={"bld_corner_scheme": lib.ALPHA, "bld_edge_scheme": lib.ALPHA, "bld_corner_buffer": buffer})
        rows = client.get("/api/bld/library").json()["cases"]
        sets = [[c for c in rows if c["set"] == s] for s in ("parity", "ltct")]
        assert [len(x) for x in sets] == ([21, 252] if spot else [0, 0])
        if spot:
            assert {c["from"] for x in sets for c in x} == {spot}
    assert client.put("/api/state/bldalg/parity-CB", json={"status": "learning"}).status_code == 200
    alg = lib.case("parity-CB")["algs"][0]["alg"]
    r = client.post("/api/custom_alg/bldalg/parity-CB", json={"alg": f"U U' {alg} U U'"})
    assert r.status_code == 409, r.text                                  # it is in the list already
    assert client.post("/api/custom_alg/bldalg/parity-CB", json={"alg": lib.case("parity-CD")["algs"][0]["alg"]}).status_code == 422


def test_the_swap_question_comes_in_your_own_letters(client):
    for kind in ("corner", "edge"):
        q = client.get("/api/bld/swap-question", params={"kind": kind}).json()
        b = client.get("/api/bld/library").json()
        assert q["buffer"] == b["buffers"][kind] and len(q["options"]) == 4 and len(q["links"]) == 1
        case = next(c for c in b["cases"] if c["id"] == q["id"])
        assert case["letters"] == [q["first"], q["second"]] and set(sum(q["links"].values(), [])) <= {q["buffer"], q["first"], q["second"]}
    assert client.get("/api/bld/swap-question", params={"kind": "x"}).status_code == 422


def test_an_alg_you_already_have_is_not_added_twice(client):
    listed = lib.case("corner-EBG")["algs"][1]
    for text in (listed["notation"], listed["alg"]):
        r = client.post("/api/custom_alg/bldalg/corner-EBG", json={"alg": text})
        assert r.status_code == 409 and r.json()["detail"] == "This one is already in the list."
    assert not client.get("/api/bld/states").json().get("corner-EBG", {}).get("custom_algs")


# ---- the two endings: parity and LTCT
def _swap_and_twist(r):
    """What an ending has to do, sticker by sticker, worked out from its letters alone: {place: where its sticker goes}."""
    def turns(loc):                                    # the three stickers of a corner, going round the same way
        (x, y, z), normal = loc
        round_ = [(x, 0, 0), (0, y, 0), (0, 0, z)][:: 1 if x * y * z > 0 else -1]
        i = round_.index(normal)
        return [(loc[0], round_[(i + k) % 3]) for k in range(3)]
    buffer, target = (CORNER_LOC[x] for x in (r["buffer"], r["first"]))
    want = dict(zip(turns(buffer), turns(target)))
    lost = 0
    if r["second"]:
        shows = CORNER_LOC[r["second"]]
        lost = next(k for k in (1, 2) if turns(shows)[k][1][1])           # that sticker goes to the top or bottom
        want.update({loc: turns(loc)[lost] for loc in turns(shows)})
    # the other piece comes back turned so that all twists together stay nothing
    want.update({loc: turns(buffer)[(i - lost) % 3] for i, loc in enumerate(turns(target))})
    ub, ul = EDGE_LOC["A"], EDGE_LOC["D"]
    flip = {x: next(l for l in EDGE_LOC.values() if l[0] == x[0] and l != x) for x in (ub, ul)}
    want.update({ub: ul, ul: ub, flip[ub]: flip[ul], flip[ul]: flip[ub]})
    return want


def test_every_parity_and_ltct_case_is_there():
    for b in lib.LAST_BUFFERS:
        rows = lib.endings(b)
        others = [x for x in lib.ALPHA if piece("corner", x) != piece("corner", b)]
        assert {r["first"] for r in rows if r["kind"] == "parity"} == set(others)
        third = {(t, s) for t in others for s in lib.ALPHA if piece("corner", s) not in (piece("corner", b), piece("corner", t)) and not CORNER_LOC[s][1][1]}
        assert {(r["first"], r["second"]) for r in rows if r["kind"] == "ltct"} == third
        assert (len(others), len(third)) == (21, 252)
    assert not lib.endings("N") and lib.exists("parity-CB") and not lib.exists("parity-CC") and not lib.exists("ltct-CB")


def test_the_endings_do_what_their_names_say():
    colours = {(p, n): c for p, n, c in HELD.stickers}
    for r in lib.endings("C") + lib.endings("E"):
        want = dict(colours)
        for a, b in _swap_and_twist(r).items():
            want[b] = colours[a]
        for a in r["algs"]:
            assert {(p, n): c for p, n, c in HELD.apply(a["alg"]).stickers} == want, (r["id"], a["alg"])
            assert a["length"] == len(a["alg"].split())


def test_the_parity_edges_are_the_ones_the_app_swaps():
    moved = bld_moves._moved(bld_moves.tables("op")["parity"])
    assert {a[0] for a in moved if a in EDGE_LOC.values()} == {piece("edge", x) for x in lib.LAST_EDGES}


def test_how_often_an_ending_is_done_to_bring_the_cube_back():
    for case_id, n in (("parity-CB", 2), ("parity-EM", 2), ("ltct-CBM", 6), ("ltct-ECJ", 6)):
        if lib.exists(case_id):
            for a in lib.case(case_id)["algs"]:
                assert Cube.solved().apply(" ".join([a["alg"]] * n)).is_solved(), case_id
