"""The alg you chose stays chosen when the lists of 2x2, COLL, OLLCP and CLS are put in another order (app/alg_moves.py,
data/old_order.json). Each test goes over every case whose order changed and every place in its list."""
import json
import subprocess

from app import alg_moves, main
from pipeline import old_lists
from tests.test_old_choices import place, put, restore, unmark
from tests.test_profiles import c, fresh      # noqa: F401  (fresh: a database of its own for each test)

ORDER = "alg_lists_order"
EARLIER = ("alg_lists", "alg_lists_1lll", "alg_lists_oh")
OWN = "R U R' U R U R'"                       # stands for an alg of your own: it comes after the listed ones


def chosen(key):
    """The alg that the saved place of this case means now."""
    stage, cid = key.split(":", 1)
    row = main.con.execute("SELECT custom_algs FROM case_state WHERE stage=? AND case_id=?", (stage, cid)).fetchone()
    algs = [a for a, _ in alg_moves._listed(key, main.CASES)] + json.loads(row["custom_algs"])
    return algs[place(main.con, key)]


def fill(lists, i, status="learning"):
    """Place ``i`` (or the alg of your own, past the end) in every case. Returns {case: the alg that was chosen}."""
    want = {}
    for key, old in lists.items():
        at = min(i, len(old))
        put(main.con, key, at, f'["{OWN}"]')
        stage, cid = key.split(":", 1)
        with main.con:
            main.con.execute("UPDATE case_state SET status=? WHERE stage=? AND case_id=?", (status, stage, cid))
        want[key] = old[at][0] if at < len(old) else OWN
    return want


def deepest(lists):
    return max(len(v) for v in lists.values())


def check(want):
    for key, alg in want.items():
        got = chosen(key)
        assert alg_moves.normal.key(got) == alg_moves.normal.key(alg), (key, alg, got)


def test_the_file_is_what_the_builder_would_write():
    now = old_lists.orders(old_lists.now)
    for key, old in alg_moves.old_order().items():
        assert now[key] != old and sorted(now[key]) == sorted(old), key
    assert len(alg_moves.old_order()) > 500


def test_a_database_of_before_the_new_order_keeps_every_choice(fresh):
    old = alg_moves.old_order()
    for i in range(deepest(old) + 1):                    # every listed place, the first too, and one of your own
        want = fill(old, i)
        unmark(main.con, *EARLIER)
        alg_moves.run(main.con, main.CASES)
        check(want)
        alg_moves.run(main.con, main.CASES)             # and nothing moves twice
        check(want)


def test_a_database_without_any_marker_goes_through_both_steps(fresh):
    """Places counted in the lists from before one alg in two spellings was listed once, then moved by both steps."""
    first = {k: v for k, v in alg_moves.old_lists().items() if k in alg_moves.old_order()}
    every = {**alg_moves.old_order(), **first}
    assert len(first) > 30
    for i in range(1, deepest(every) + 1):               # place 0 follows the app in the earlier step
        want = fill(every, i)
        unmark(main.con)
        alg_moves.run(main.con, main.CASES)
        check(want)


def test_place_0_of_a_case_you_have_not_started_gets_the_new_first_alg(fresh):
    old = alg_moves.old_order()
    for status in ("unseen", "learning", "shaky", "comfortable", "mastered", "suspended"):
        fill(old, 0, status)
        unmark(main.con, *EARLIER)
        alg_moves.run(main.con, main.CASES)
        for key, algs in old.items():
            want = alg_moves._listed(key, main.CASES)[0][0] if status == "unseen" else algs[0][0]
            assert chosen(key) == want, (status, key)


def test_backups_keep_every_choice_and_move_it_once(fresh):
    old = alg_moves.old_order()
    want = fill(old, 1)
    unmark(main.con, *EARLIER)
    backup = c.get("/api/export").json()                 # as the app wrote it before the new order
    alg_moves.run(main.con, main.CASES)
    after = c.get("/api/export").json()
    for one in (backup, backup, after, after):
        assert restore(one).status_code == 200
        check(want)


def test_a_fresh_database_is_marked_and_nothing_moves(fresh):
    alg_moves.run(main.con, main.CASES)
    assert main.con.execute("SELECT value FROM settings WHERE key=?", (ORDER,)).fetchone()
    now = {k: alg_moves._listed(k, main.CASES) for k in alg_moves.old_order()}
    want = fill(now, 1)
    alg_moves.run(main.con, main.CASES)
    assert restore(c.get("/api/export").json()).status_code == 200
    check(want)


def test_a_release_0_9_0_database_has_none_of_these_lists(fresh):
    """Why a release database needs no more than the steps running over rows it cannot have."""
    got = subprocess.run(["git", "ls-tree", "--name-only", "95fd8fb", "data/"], cwd=old_lists.ROOT, capture_output=True, text=True)
    assert got.returncode or not [n for n in old_lists.REORDERED if f"data/{n}.json" in got.stdout.split()]
    unmark(main.con)
    alg_moves.run(main.con, main.CASES)
    assert not main.con.execute("SELECT 1 FROM case_state WHERE stage IN ('two','sets') AND (active_alg!=0 OR custom_algs!='[]')").fetchone()


def test_a_blindfolded_case_you_began_keeps_its_first_alg(fresh):
    """The 3-style algs of twelve more buffers came later and are sorted in among the others."""
    from pipeline import bld_library
    first = lambda cid: next(x for x in bld_library.cycles(cid.split("-")[0], cid.split("-")[1][0]) if x["id"] == cid)["algs"]
    ids = {"edge-UAD": "learning", "edge-UAE": "unseen", "edge-CAE": "learning", "corner-XAB": "learning"}
    for cid, status in ids.items():
        main.con.execute("INSERT INTO case_state(stage,case_id,status,active_alg) VALUES('bldalg',?,?,0)", (cid, status))
    main.con.execute("DELETE FROM settings WHERE key='alg_lists_bld'")
    for _ in range(2):
        alg_moves.run(main.con, main.CASES)
        assert {r["case_id"]: r["active_alg"] for r in main.con.execute("SELECT case_id,active_alg FROM case_state WHERE stage='bldalg'")} == {"edge-UAD": 999, "edge-UAE": 0, "edge-CAE": 0, "corner-XAB": 999}
    assert next(a for a in first("edge-UAD") if a["key"] == 999)["alg"] == bld_library.case("edge-UAD")["algs"][0]["alg"]
