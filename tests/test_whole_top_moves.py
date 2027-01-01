"""The alg you chose for one of the first 73 whole tops of the FTO stays chosen now that easier ones stand first (app/alg_moves.py)."""
import json

from app import alg_moves, main
from pipeline import fto_cases
from tests.test_old_choices import put, restore
from tests.test_profiles import c, fresh      # noqa: F401  (fresh: a database of its own for each test)

OWN = "R U R' U'"
MOVED = {k: v for k, v in fto_cases.by_id().items() if "was" in v}


def chosen(cid):
    row = main.con.execute("SELECT active_alg,custom_algs FROM case_state WHERE stage='fto' AND case_id=?", (cid,)).fetchone()
    return ([a["alg"] for a in MOVED[cid]["algs"]] + json.loads(row["custom_algs"]))[row["active_alg"]]


def fill(at, status):
    want = {}
    for cid, x in MOVED.items():
        i = min(at, len(x["was"]))
        put(main.con, f"fto:{cid}", i, json.dumps([OWN]))
        with main.con:
            main.con.execute("UPDATE case_state SET status=? WHERE stage='fto' AND case_id=?", (status, cid))
        want[cid] = [*x["was"], OWN][i]
    with main.con:
        main.con.execute("DELETE FROM settings WHERE key='alg_lists_fto'")
    return want


def test_every_choice_stays(fresh):
    assert len(MOVED) > 50
    for at in range(5):
        want = fill(at, "learning")
        for _ in range(2):                               # and nothing moves twice
            alg_moves.run(main.con, main.CASES)
            assert {k: chosen(k) for k in want} == want


def test_a_case_you_have_not_started_gets_the_easier_alg(fresh):
    fill(0, "unseen")
    alg_moves.run(main.con, main.CASES)
    assert all(chosen(k) == x["algs"][0]["alg"] for k, x in MOVED.items())


def test_a_backup_from_before_keeps_the_choice(fresh):
    want = fill(1, "learning")
    backup = c.get("/api/export").json()
    alg_moves.run(main.con, main.CASES)
    after = c.get("/api/export").json()
    for one in (backup, after, after):
        assert restore(one).status_code == 200
        assert {k: chosen(k) for k in want} == want


def test_an_alg_with_a_note_is_still_there(fresh):
    """The new lists leave out some of the old algs. One you wrote a note on stays, also in a case you have not started."""
    lost = {k: next(a for a in x["was"] if a not in {b["alg"] for b in x["algs"]}) for k, x in MOVED.items() if set(x["was"]) - {b["alg"] for b in x["algs"]}}
    first, *rest = lost
    fill(0, "learning")
    with main.con:
        main.con.execute("DELETE FROM case_state WHERE stage='fto' AND case_id=?", (first,))
        for k, a in lost.items():
            main.con.execute("INSERT INTO notes(stage,case_id,alg,text) VALUES('fto',?,?,'mine')", (k, a))
    alg_moves.run(main.con, main.CASES)
    for k, a in lost.items():
        row = main.con.execute("SELECT active_alg,custom_algs FROM case_state WHERE stage='fto' AND case_id=?", (k,)).fetchone()
        assert json.loads(row["custom_algs"]).count(a) == 1
        assert chosen(k) == (MOVED[k]["algs"][0]["alg"] if k == first else MOVED[k]["was"][0])


def test_an_alg_of_your_own_may_be_held_another_way():
    for cid, x in list(fto_cases.by_id().items())[::9]:
        if x["set"] == "whole":
            for k in range(3):
                typed = fto_cases._relabel(x["algs"][0]["alg"], k)
                saved = fto_cases.as_held(cid, typed)
                assert saved and fto_cases.check(cid, saved), (cid, typed)
    assert fto_cases.as_held("whole-2", "R U R'") is None


def test_version_0_14_0_refuses_to_add_a_backup_with_the_new_lists():
    """It compares only the markers it knows, and 2 is what it has in the first one. The steps before run once all the same."""
    def marker():
        return main.con.execute("SELECT value FROM settings WHERE key='alg_lists'").fetchone()["value"]
    alg_moves.run(main.con, main.CASES)
    assert marker() == "3"
    with main.con:
        main.con.execute("UPDATE settings SET value='2' WHERE key='alg_lists'")
    calls, real = [], alg_moves.move_rows
    alg_moves.move_rows = lambda *a: calls.append(a)
    try:
        alg_moves.run(main.con, main.CASES)
    finally:
        alg_moves.move_rows = real
    assert marker() == "3" and not calls
