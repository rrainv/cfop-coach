"""Older choices and data stay right: profiles, one-handed texts, 1LLL, bad backups, repeated imports and programs."""
import json
import sqlite3

import pytest
from fastapi.testclient import TestClient

from app import alg_moves, db, main
from pipeline import normal
from tests.test_profiles import c, fresh, make, p, switch      # noqa: F401  (fresh: a database of its own for each test)

MARKERS = ("alg_lists", "alg_lists_1lll", "alg_lists_oh", "alg_lists_order", "alg_lists_big", "alg_lists_bld", "alg_lists_second", "alg_lists_fto")


def listed(key):
    return alg_moves._listed(key, main.CASES)


def a_moved_choice(prefix):
    """(key, old place, its new place) for a case whose saved place now means another alg."""
    for key, old in alg_moves.old_lists().items():
        if key.startswith(prefix):
            for i in range(1, len(old)):
                now = alg_moves.moved(old, listed(key), i, [])[0]
                if now != i:
                    return key, i, now
    raise AssertionError(f"nothing moved in {prefix}")


def put(con, key, place, custom="[]"):
    stage, cid = key.split(":", 1)
    with con:
        con.execute("INSERT OR REPLACE INTO case_state(stage,case_id,status,active_alg,custom_algs,updated) VALUES(?,?,'learning',?,?,'2026-01-01')",
                    (stage, cid, place, custom))


def place(con, key):
    stage, cid = key.split(":", 1)
    return con.execute("SELECT active_alg FROM case_state WHERE stage=? AND case_id=?", (stage, cid)).fetchone()["active_alg"]


def marked(con):
    return {r["key"] for r in con.execute("SELECT key FROM settings") if r["key"] in MARKERS}


def unmark(con, *keep):
    with con:
        for name in MARKERS:
            if name not in keep:
                con.execute("DELETE FROM settings WHERE key=?", (name,))
        for name in keep:
            con.execute("INSERT OR REPLACE INTO settings(key,value) VALUES(?,'2')", (name,))


def set_prefs(con, prefs):
    with con:
        con.execute("INSERT OR REPLACE INTO settings(key,value) VALUES('prefs',?)", (json.dumps(prefs),))


def restore(backup):
    return TestClient(main.app, raise_server_exceptions=False).post("/api/import/backup", json=backup)


# ---------------- 1: profiles ----------------
def old_profile():
    """A profile as an older version left it: an old place, no marker."""
    pid = make("Old")
    key, was, now = a_moved_choice("oll:")
    other = db.connect(p.path(pid))
    put(other, key, was)
    unmark(other)
    other.close()
    return pid, key, now


def test_a_new_profile_starts_marked(fresh):
    other = db.connect(p.path(make("Ann")))
    assert marked(other) == set(MARKERS)
    other.close()


def test_switching_to_a_profile_moves_its_choices(fresh):
    pid, key, now = old_profile()
    assert switch(pid).status_code == 200
    assert place(main.con, key) == now and marked(main.con) == set(MARKERS)
    switch("main")
    switch(pid)
    assert place(main.con, key) == now


def test_resuming_a_profile_moves_its_choices(fresh):
    pid, key, now = old_profile()
    data = p.read()
    data["current"] = pid
    p.write(data)
    p.resume()
    assert p.open_id == pid and place(main.con, key) == now


# ---------------- 2 and 3: the new steps run once ----------------
def gone_oh(hand):
    """(case, a text that is no longer listed for this hand, the spelling that is)."""
    for key, old in alg_moves.old_lists().items():
        if key.startswith("oh:"):
            new = [a for a, h in listed(key) if h == hand]
            for alg, h in old:
                if h == hand and alg not in new:
                    same = [a for a in new if normal.key(a) == normal.key(alg)]
                    if same:
                        return key[3:], alg, same[0]
    raise AssertionError("no one-handed text is gone")


@pytest.mark.parametrize("had", [(), ("alg_lists",)], ids=["v0.9.0", "marked"])
def test_one_handed_texts_take_the_spelling_that_stayed(fresh, had):
    prefs, want = {"theme": "dark"}, {"theme": "dark"}
    for hand in ("left", "right"):
        cid, old, new = gone_oh(hand)
        prefs[f"ohAlg:{cid}:{hand}"], want[f"ohAlg:{cid}:{hand}"] = old, new
    set_prefs(main.con, prefs)
    unmark(main.con, *had)
    alg_moves.run(main.con, main.CASES)
    assert c.get("/api/prefs").json() == want and marked(main.con) == set(MARKERS)


def test_the_old_lists_have_every_changed_1lll_case():
    assert sum(k.startswith("sets:1lll-") for k in alg_moves.old_lists()) == 30


@pytest.mark.parametrize("had", [(), ("alg_lists",)], ids=["v0.9.0", "marked"])
def test_1lll_places_move_once_also_across_backups(fresh, had):
    lll, was, now = a_moved_choice("sets:1lll-")
    oll, oll_was, oll_now = a_moved_choice("oll:")
    put(main.con, lll, was)
    put(main.con, oll, oll_was)
    unmark(main.con, *had)
    old_backup = c.get("/api/export").json()
    expect = oll_was if had else oll_now          # a marked database has had its other places moved already
    alg_moves.run(main.con, main.CASES)
    alg_moves.run(main.con, main.CASES)
    assert (place(main.con, lll), place(main.con, oll)) == (now, expect)
    for backup in (old_backup, old_backup, c.get("/api/export").json()):
        assert restore(backup).status_code == 200
        assert (place(main.con, lll), place(main.con, oll)) == (now, expect)


def test_a_fresh_database_is_marked_and_nothing_moves(fresh):
    lll, was, _ = a_moved_choice("sets:1lll-")
    alg_moves.run(main.con, main.CASES)
    put(main.con, lll, was)                       # chosen in the present lists
    alg_moves.run(main.con, main.CASES)
    assert restore(c.get("/api/export").json()).status_code == 200
    assert place(main.con, lll) == was


# ---------------- 4: bad rows and failed restores ----------------
@pytest.mark.parametrize("bad", ["x", "3", -1, 1.5, True, None])
def test_a_backup_with_a_bad_place_is_refused_before_anything_changes(fresh, bad):
    key, was, _ = a_moved_choice("oll:")
    alg_moves.run(main.con, main.CASES)
    put(main.con, key, was)
    backup = c.get("/api/export").json()
    backup["case_state"][0]["active_alg"] = bad
    put(main.con, key, 0)
    r = restore(backup)
    assert r.status_code == 422 and "case_state" in r.json()["detail"]
    assert place(main.con, key) == 0


def test_a_failure_after_the_rows_leaves_the_old_data(fresh, monkeypatch):
    c.post("/api/solves", json={"event": "3x3", "time_ms": 1000, "scramble": "R U"})
    backup = c.get("/api/export").json()
    backup["solves"][0]["time_ms"] = 2000

    def broken(*a):
        raise TypeError("broken")
    monkeypatch.setattr(main.alg_moves, "run", broken)
    r = restore(backup)
    assert r.status_code == 422 and "nothing was changed" in r.json()["detail"]
    assert [s["time_ms"] for s in c.get("/api/export").json()["solves"]] == [1000]


def test_one_bad_row_does_not_stop_the_others(fresh):
    key, was, now = a_moved_choice("oll:")
    put(main.con, key, was)
    bad = [k for k in alg_moves.old_lists() if k.startswith(("oll:", "sets:1lll-")) and k != key]
    put(main.con, bad[0], "abc")
    put(main.con, bad[1], 1, "not json")
    put(main.con, bad[-1], 1.5)
    cid, old, new = gone_oh("left")
    set_prefs(main.con, {"f2lAlg:36:FR": 5, "ohAlg:broken": "R", f"ohAlg:{cid}:left": old})
    unmark(main.con)
    alg_moves.run(main.con, main.CASES)
    assert place(main.con, key) == now and place(main.con, bad[0]) == "abc"
    assert c.get("/api/prefs").json()[f"ohAlg:{cid}:left"] == new and marked(main.con) == set(MARKERS)


# ---------------- 5: a list of bare times again ----------------
def times_in(text):
    r = c.post("/api/import/cstimer", json={"data": text, "session": "s"})
    assert r.status_code == 200, r.text
    return r.json()["imported"][0]["count"], r.json()["skipped"]


def test_a_list_added_after_another_is_not_added_again(fresh):
    a, b = "10.01\n11.02\n12.03", "13.04\n14.05"
    assert times_in(a) == (3, 0) and times_in(b) == (2, 0)
    assert times_in(b) == (0, 2)
    assert times_in(a) == (0, 3)                  # still known from the start


def test_new_times_are_never_dropped(fresh):
    times_in("10.01\n11.02\n12.03")
    assert times_in("12.03") == (1, 0)            # one equal time proves nothing
    assert times_in("12.03\n15.00") == (2, 0)     # only the start of the list is at the end of the session
    assert times_in("11.02\n12.03") == (2, 0)     # in the middle of the session, not at its end


# ---------------- 6: the same program twice ----------------
def test_applying_a_program_twice_keeps_the_plan_before(fresh):
    mine = c.get("/api/plan").json()["stages"]
    mine[0]["cases"].reverse()
    assert c.put("/api/plan", json={"stages": mine}).status_code == 200
    mine = c.get("/api/plan").json()["stages"]
    body = {"known": [], "prefs": {}}
    first = c.post("/api/program", json=body).json()["stages"]
    assert c.post("/api/program", json=body).json()["stages"] == first != mine
    assert c.delete("/api/program").json()["stages"] == mine


def test_your_own_alg_of_a_big_cube_stays_chosen_when_the_list_grew(fresh):
    """Catches a choice of an own alg that means a new listed one after the update, a listed choice that moves, and a second move."""
    from pipeline import big_cases
    grown = [(e, cid, c) for e in ("five", "six", "seven") for cid, c in big_cases.by_id(e).items() if "was" in c]
    assert len(grown) > 60
    for shift in (-1, 0, 1):                     # the last listed one, and two of your own
        unmark(main.con, *MARKERS[:4])
        for e, cid, c in grown:
            put(main.con, f"{e}:{cid}", c["was"] + shift, '["R", "L"]')
        for _ in range(2):
            alg_moves.run(main.con, main.CASES)
            for e, cid, c in grown:
                at = place(main.con, f"{e}:{cid}")
                assert at == (c["was"] - 1 if shift < 0 else len(c["algs"]) + shift), (e, cid)
        assert marked(main.con) == set(MARKERS)
