"""The alg you chose stays chosen when a case's list has become shorter (app/alg_moves.py, data/old_algs.json)."""
import json
import os
import tempfile

os.environ.setdefault("CFOP_DB", os.path.join(tempfile.mkdtemp(), "t.db"))

from fastapi.testclient import TestClient

from app import alg_moves, main
from pipeline import normal, old_lists, sets

c = TestClient(main.app)


def listed(key):
    return alg_moves._listed(key, main.CASES)


def a_moved_choice(stage):
    """A case where an alg has another place than before: (key, its old place, its new place)."""
    for key, old in alg_moves.old_lists().items():
        if not key.startswith(stage + ":"):
            continue
        new = [a for a, _ in listed(key)]
        for i, (alg, _) in enumerate(old):
            if i and alg in new and new.index(alg) != i:
                return key, i, new.index(alg)
    raise AssertionError(f"nothing moved in {stage}")


def test_the_file_is_what_the_builder_would_write():
    new = old_lists.lists(old_lists.now)
    old = alg_moves.old_lists()
    assert old and all(key in new and new[key] != algs for key, algs in old.items())


def test_a_place_follows_the_alg():
    old = [("R U R'", ""), ("R U U2 R'", ""), ("R U' R'", ""), ("F R F'", "")]
    new = [("R U R'", ""), ("R U' R'", ""), ("F R F'", "")]
    assert alg_moves.moved(old, new, 0, []) == (0, [])
    assert alg_moves.moved(old, new, 3, []) == (2, [])                   # the same text
    assert alg_moves.moved(old, new, 1, []) == (1, [])                   # the same moves in the spelling that stayed
    assert alg_moves.moved(old, new, 5, ["a", "b"]) == (4, ["a", "b"])   # your own stay yours
    assert alg_moves.moved(old, new[:2], 3, ["a"]) == (3, ["a", "F R F'"])   # no longer listed: kept as your own


def test_an_older_backup_keeps_the_chosen_alg():
    picks = [a_moved_choice("oll"), a_moved_choice("sets")]
    for key, was, _ in picks:
        stage, cid = key.split(":", 1)
        with main.con:
            main.con.execute("INSERT OR IGNORE INTO case_state(stage,case_id,status,updated) VALUES(?,?,'learning','2026-01-01')", (stage, cid))
            main.con.execute("UPDATE case_state SET active_alg=?, custom_algs='[]' WHERE stage=? AND case_id=?", (was, stage, cid))
    backup = c.get("/api/export").json()
    backup["settings"] = [r for r in backup["settings"] if not r["key"].startswith("alg_lists")]  # as an older version wrote it
    for _ in range(2):                                                                       # the second time nothing moves again
        assert c.post("/api/import/backup", json=backup).status_code == 200
        for key, was, now in picks:
            stage, cid = key.split(":", 1)
            row = main.con.execute("SELECT active_alg FROM case_state WHERE stage=? AND case_id=?", (stage, cid)).fetchone()
            assert row["active_alg"] == now, key
        backup = c.get("/api/export").json()
    assert any(r["key"] == "alg_lists" for r in backup["settings"])


def test_an_alg_of_your_own_that_was_listed_shows_again():
    """An alg that is gone in every spelling is added to your own algs, and the page gets what it needs to draw it."""
    key = next(k for k in alg_moves.old_lists() if k.startswith("sets:wv-"))
    cid = key.split(":", 1)[1]
    case = sets.by_id()[cid]
    alg = case["algs"][-1]["alg"]
    active, own = alg_moves.moved([("x", ""), (alg, "")], [("x", "")], 1, [])
    assert (active, own) == (1, [alg]) and sets.check(cid, alg)


def test_an_f2l_choice_saved_as_text_is_still_found():
    key = "f2l:36"
    old = [a for a, _ in alg_moves.old_lists()[key]]
    new = [a for a, _ in listed(key)]
    gone = next(a for a in old if a not in new)
    name = "f2lAlg:36:FR"
    with main.con:
        main.con.execute("DELETE FROM settings WHERE key IN ('alg_lists','prefs')")
        main.con.execute("INSERT INTO settings(key,value) VALUES('prefs',?)", (json.dumps({name: gone}),))
    alg_moves.run(main.con, main.CASES)
    now = c.get("/api/prefs").json()[name]
    assert now in new and normal.key(now) == normal.key(gone)


def test_your_own_alg_stays_chosen_where_a_case_got_a_second_listed_one():
    import json
    from pipeline import big_cases, pyra_cases, sq1_cases
    more = json.loads((main.ROOT / "data" / "sq_packs.json").read_text("utf-8"))["more"] if hasattr(main, "ROOT") else json.load(open("data/sq_packs.json", encoding="utf-8"))["more"]
    assert {c for s, c in alg_moves.SECOND if s == "sq"} == set(more)
    sq = {c["id"]: c for c in sq1_cases.load()["cases"]}
    for stage, cid in alg_moves.SECOND:
        case = (sq if stage == "sq" else pyra_cases.by_id() if stage == "pyra" else big_cases.by_id(stage))[cid]
        assert len(case["algs"]) == 2, (stage, cid)
    with main.con:
        main.con.execute("DELETE FROM case_state")
        main.con.execute("DELETE FROM settings WHERE key='alg_lists_second'")
        for cid, active in (("insert-right", 1), ("insert-left", 0)):
            main.con.execute("INSERT INTO case_state(stage,case_id,status,active_alg,custom_algs) VALUES('pyra',?,'learning',?,'[\"x\"]')", (cid, active))
    alg_moves.run(main.con, main.CASES)
    alg_moves.run(main.con, main.CASES)                                  # and nothing moves twice
    got = {r["case_id"]: r["active_alg"] for r in main.con.execute("SELECT case_id, active_alg FROM case_state")}
    assert got == {"insert-right": 2, "insert-left": 0}
