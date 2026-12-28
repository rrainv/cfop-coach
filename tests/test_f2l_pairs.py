"""Two pairs together: every alg solves both pairs, saves what it says, and the pseudoslotting explanation is true."""
import json, os, tempfile

os.environ.setdefault("CFOP_DB", os.path.join(tempfile.mkdtemp(), "t.db"))

from fastapi.testclient import TestClient

from app import main
from pipeline import f2l_finder as ff, f2l_pairs as fp
from pipeline.cube import Cube

DATA = json.loads((main.ROOT / "data/f2l_pairs.json").read_text("utf-8"))
ROWS = [(side, kind, r) for side, kinds in DATA["sides"].items() for kind, rows in kinds.items() for r in rows]
ALL = {"FR", "FL", "BR", "BL"}


def after(r):
    return Cube.solved().apply(r["setup"])


def test_there_are_cases_for_every_side_and_both_kinds():
    assert {(s, k) for s, k, _ in ROWS} == {(s, k) for s in ("right", "left", "front", "back") for k in ("pseudo", "together")}


def test_the_setup_opens_exactly_the_two_slots_with_all_four_pieces_on_top():
    for side, kind, r in ROWS:
        cube, slots = after(r), fp.SIDES[side]
        assert ff.cross_done(cube) and ff.finished(cube) == ALL - set(slots), (side, r)
        assert all(p[0] == "U" for s in slots for p in ff.position(cube, s).split(".")), (side, r)


def test_both_ways_solve_both_pairs_and_the_saving_is_true():
    for side, kind, r in ROWS:
        for alg in (r["alg"], r["single"]):
            cube = after(r).apply(alg)
            assert ff.cross_done(cube) and ff.finished(cube) == ALL, (side, alg)
        assert r["saves"] == len(r["single"].split()) - len(r["alg"].split()) >= 4
        assert {m[0] for m in r["alg"].split()} <= set("RUFLD" if kind == "pseudo" else "RUFL")


def test_the_first_insert_of_a_pseudoslot_solves_the_pieces_it_names():
    for side, kind, r in ROWS:
        if kind != "pseudo":
            continue
        toks, first = r["alg"].split(), r["first"]
        second_d = [i for i, m in enumerate(toks) if m[0] == "D"][1]
        half = after(r).apply(" ".join(toks[:second_d]))
        fixed = next(c for d in ("D", "D2", "D'") if ff.cross_done(c := half.apply(d)))
        for slot in fp.SIDES[side]:
            corner, edge = ff.position(fixed, slot).split("."), ff.SOLVED_KEY[slot].split(".")
            assert (corner[0] == edge[0]) == (first["corner"] == slot) and (corner[1] == edge[1]) == (first["edge"] == slot), r


def test_no_case_is_listed_twice_not_even_after_a_turn_of_the_top():
    for side in fp.SIDES:
        for kind in ("pseudo", "together"):
            seen = set()
            for r in DATA["sides"][side][kind]:
                turns = {tuple(ff.position(after(r).apply(u), s) for s in fp.SIDES[side]) for u in ("U U'", "U", "U2", "U'")}
                assert not turns & seen, r
                seen |= turns


def test_the_app_serves_them():
    assert TestClient(main.app).get("/api/f2l/pairs").json()["sides"]["back"]["pseudo"]


def test_the_way_by_hand_is_given_for_every_slot():
    c = TestClient(main.app)
    for case in main.DATA["stages"]["f2l"]:
        got = c.get(f"/api/f2l/case/{case['id']}").json()
        assert set(got["hand"]) == ALL
        for slot, h in got["hand"].items():
            cube = Cube.solved().apply(case["slots"][slot]["setup"]).apply(h["alg"])
            assert cube.normalised().f2l_solved(), (case["id"], slot, h)
            assert h["moves"] + h["rotations"] == len(h["alg"].split()), (case["id"], slot, h)
        if got["better"]:
            assert got["better"]["saves"]["moves"] > 0 or got["better"]["saves"]["turns"] > 0
    assert c.get("/api/f2l/case/99").status_code == 404


def test_the_way_by_hand_never_turns_the_cube_twice_in_a_row():
    from app import upgrades                                            # U and y can swap places, so y2 U y' is just y U
    for case in main.DATA["stages"]["f2l"]:
        for slot, h in upgrades.by_hand(case).items():
            run = []
            for t in h["alg"].split():
                run = run + [t[0]] if t[0] in "Uy" else []
                assert len(run) == len(set(run)), (case["id"], slot, h["alg"])
