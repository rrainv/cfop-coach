import os, tempfile
os.environ["CFOP_NO_RANDSTATE"] = "1"
os.environ["CFOP_DB"] = os.path.join(tempfile.mkdtemp(), "t.db")
from fastapi.testclient import TestClient
from app.main import app

c = TestClient(app)
# the cases these tests treat as already known (a new profile knows none)
from app.main import CASES
for key, case in CASES.items():
    if case.get("suggested_tier") == 0:
        c.put(f"/api/state/oll/{case['id']}", json={"status": "comfortable"})


def use_first_plan():
    """These tests were written against the plan of 0.7: PLL first, then named OLL stages, with some cases left out."""
    import app.main as main
    with main.con:
        main._put_setting("study_program", [{"name": n, "cases": k} for n, k in main.plan_mod.FIRST_PLAN])


use_first_plan()


def kinds():
    return {(i["stage"], i["case_id"]): i["kind"] for i in c.get("/api/session").json()}


def test_demoting_baseline_case_enters_session_immediately():
    assert c.get("/api/state").json()["oll:21"]["status"] == "comfortable"  # Baseline
    assert ("oll", "21") not in kinds()
    c.put("/api/state/oll/21", json={"status": "shaky"})
    assert kinds()[("oll", "21")] == "repair"


def test_low_comfort_flag_enters_repair():
    c.put("/api/state/oll/22", json={"comfort": 1})
    assert kinds()[("oll", "22")] == "repair"


def test_fsrs_review_and_demotion_on_again():
    r = c.post("/api/review", json={"stage": "oll", "case_id": 23, "rating": 1, "total_ms": 3000}).json()
    assert r["status"] == "shaky" and r["lapses"] == 1 and r["fsrs"]


def test_confused_pair_isolation_block():
    for _ in range(2):
        c.post("/api/review", json={"stage": "oll", "case_id": 33, "rating": 3, "confused_with": 32})
    k = kinds()
    assert k[("oll", "33")] in ("isolation", "repair", "overdue") and ("oll", "32") in k


def _settle():
    """Forget the cases earlier tests left half-learned."""
    import app.main as main
    main.con.execute("UPDATE case_state SET status='comfortable' WHERE status IN ('learning','shaky')")
    main.con.commit()


def test_two_new_cases_by_default():
    _settle()
    assert len([i for i in c.get("/api/session").json() if i["kind"] == "new"]) == 2


def test_custom_alg_rejected_if_wrong():
    assert c.post("/api/custom_alg/oll/27", json={"alg": "R U R'"}).status_code == 422
    assert c.post("/api/custom_alg/oll/27", json={"alg": "R U R' U R U2 R'"}).status_code == 200


def test_v4_import_skips_unknown_ids():
    r = c.post("/api/import/v4", json={"status": {"1": "new", "999": "mastered"}}).json()
    assert r["imported"] == 1 and r["skipped"] == ["999"]


def test_solves_crud_and_stats():
    for t in (1000, 2000, 3000, 4000, 5000):
        r = c.post("/api/solves", json={"event": "cross", "time_ms": t, "scramble": "R"}).json()
    assert r["stats"]["ao5"] == 3000
    sid = r["id"]
    assert c.patch(f"/api/solves/{sid}", json={"penalty": "DNF"}).json()["stats"]["ao5"] == 3000  # one DNF dropped as worst
    assert c.patch(f"/api/solves/{sid}", json={"penalty": "bad"}).status_code == 422
    assert c.delete(f"/api/solves/{sid}").json()["stats"]["count"] == 4
    assert c.delete("/api/solves/99999").status_code == 404


def test_cross_endpoints():
    r = c.get("/api/cross/scramble?n=5").json()[0]
    assert r["length"] == 5 and r["solutions"]
    assert c.get("/api/cross/scramble?n=9").status_code == 422
    assert c.get("/api/cross/solve", params={"scramble": "R U R'"}).json()["length"] == 0   # the DR edge is only parked in the U-layer-safe FR slot
    assert c.get("/api/cross/solve", params={"scramble": "F R"}).json()["length"] == 2
    assert c.get("/api/cross/solve", params={"scramble": "r U"}).status_code == 422


def test_bld_scramble_has_enough_moves():
    r = c.get("/api/scramble?event=3bld").json()
    assert len(r["scramble"].split()) >= 15          # the way to a random position is mostly 18 to 21 turns, now and then fewer


def test_case_scramble_endpoints():
    from pipeline.cube import Cube
    r = c.get("/api/scramble?event=oll&case=27").json()
    assert r["case_scramble"] and Cube.solved().apply(r["scramble"]).apply(r["solution"]).u_layer_solved_below()
    r = c.get("/api/scramble?event=ll&oll=21&pll=H").json()
    assert Cube.solved().apply(r["scramble"]).apply(r["solution"]).is_solved()
    assert c.get("/api/scramble?event=pll").json()["case"]
    assert c.get("/api/scramble?event=oll&case=999").status_code == 404
    assert "random_state_ready" in c.get("/api/scramble/status").json()


def test_backup_roundtrip_and_rejects_foreign_files():
    c.post("/api/solves", json={"event": "backup-test", "time_ms": 1234})
    c.put("/api/state/oll/2", json={"status": "mastered", "comfort": 5})
    b = c.get("/api/export").json()
    c.put("/api/state/oll/2", json={"status": "unseen"})
    c.delete(f"/api/solves/{c.get('/api/solves?event=backup-test').json()['solves'][0]['id']}")
    r = c.post("/api/import/backup", json=b).json()
    assert r["case_state"] >= 1 and c.get("/api/state").json()["oll:2"]["status"] == "mastered"
    assert c.get("/api/solves?event=backup-test").json()["stats"]["count"] == 1
    assert c.post("/api/import/backup", json={"x": 1}).status_code == 422


def test_cstimer_import_sessions_and_series():
    export = {"session1": [[[0, 10000], "R", "", 1700000000], [[0, 9000], "U", "", 1700000100], [[-1, 8000], "L", "", 1700000200],
                           [[0, 7000], "F", "", 1700000300], [[0, 11000], "B", "", 1700000400]],
              "properties": {"sessionData": '{"1":{"name":"old","opt":{"scrType":"333ni"}}}'}}
    r = c.post("/api/import/cstimer", json={"data": export}).json()
    assert r["imported"] == [{"event": "3bld", "session": "cs:old", "count": 5}]
    assert {"name": "cs:old", "count": 5} in c.get("/api/sessions?event=3bld").json()["sessions"]
    s = c.get("/api/solves/series?event=3bld&session=cs:old").json()
    assert s["times"] == [10000, 9000, None, 7000, 11000] and s["ao5"][-1] == 10000.0   # DNF dropped as worst, 7000 best dropped
    assert [p["time_ms"] for p in s["pbs"]] == [10000, 9000, 7000]
    assert c.post("/api/import/cstimer", json={"data": "12.34\n9.8+\nDNF", "event": "3x3", "session": "txt"}).json()["imported"][0]["count"] == 3
    assert c.post("/api/import/cstimer", json={"data": "nonsense"}).status_code == 422
    assert c.delete("/api/sessions/3bld/cs:old").json()["deleted"] == 5


def test_bld_memo_check_and_pair_srs():
    scr = "R U R' U' R' F R2 U' R' U' R U R' F'"          # T-perm
    m = c.get("/api/bld/memo", params={"scramble": scr, "method": "3style"}).json()
    assert m["corners"] == ["B"] and m["edges"] == ["B", "D", "B"] and m["parity"] is True and m["edge_pairs"] == ["BD", "B"]
    ok = c.post("/api/bld/check", json={"scramble": scr, "corners": "b", "edges": "B D B", "method": "3style"}).json()
    assert ok["all_correct"]
    bad = c.post("/api/bld/check", json={"scramble": scr, "corners": "B", "edges": "BDD", "method": "3style"}).json()
    assert not bad["all_correct"] and bad["edges"]["first_error"] == 2
    assert c.get("/api/bld/memo", params={"scramble": "Q"}).status_code in (200, 422)
    due = c.get("/api/bld/pairs/due?new=5").json()
    assert len(due) == 5 and all(len(d["pair"]) == 2 for d in due)
    pair = due[0]["pair"]
    assert c.put(f"/api/bld/word/{pair}", json={"word": "banana"}).json()["word"] == "banana"
    r = c.post("/api/review", json={"stage": "bld", "case_id": pair, "rating": 3, "total_ms": 1500}).json()
    assert r["fsrs"] and pair not in [d["pair"] for d in c.get("/api/bld/pairs/due?new=30").json() if not d["due"]]
    assert c.put("/api/bld/word/A1", json={"word": "x"}).status_code == 422


def test_settings_validate_and_affect_scheduling():
    assert c.get("/api/settings").json()["two_look_oll"] == 4.0
    assert c.put("/api/settings", json={"new_per_day": 5, "target_oll": 1}).json()["new_per_day"] == 5
    assert c.put("/api/settings", json={"nope": 1}).status_code == 422
    assert c.put("/api/settings", json={"new_per_day": "x"}).status_code == 422
    _settle()
    assert len([i for i in c.get("/api/session").json() if i["kind"] == "new"]) == 5
    c.put("/api/settings", json={"new_per_day": 2})


def test_today_focus_loops_audit():
    t = c.get("/api/today").json()
    assert {"reviews_today", "streak", "goal", "queued"} <= set(t) and t["streak"] >= 1 and t["reviews_today"] >= 1
    f = c.get("/api/focus?n=3").json()
    assert len(f["cases"]) == 3 and f["after_pct"] > f["known_pct"] and sum(x["known"] for x in f["tiers"]) >= 1
    lp = c.get("/api/loops").json()
    assert any(p["a"] == 6 and p["b"] == 7 for p in lp["inverse_pairs"]) and lp["fidget"]
    a = c.get("/api/audit").json()
    assert a["failures"] == [] and a["algs_checked"] == 921 and a["leading_rotations_in_oll_pll"] == 0


def test_bld_methods_change_the_memo_buffers():
    scr = "R U R' U' R' F R2 U' R' U' R U R' F'"
    ms = c.get("/api/bld/methods").json()
    assert set(ms["methods"]) == {"op", "m2", "3style"} and ms["names"]["corner"]["A"].startswith("UBL")
    op = c.get("/api/bld/memo", params={"scramble": scr, "method": "op"}).json()
    m2 = c.get("/api/bld/memo", params={"scramble": scr, "method": "m2"}).json()
    assert op["scheme"]["edge_buffer"] == "B" and m2["scheme"]["edge_buffer"] == "U" and op["edges"] != m2["edges"]
    assert c.get("/api/bld/memo", params={"scramble": scr, "method": "zzz"}).status_code == 422


def test_custom_buffers_scheme_and_orientation_are_saved_and_used():
    scr = "R U R' U' R' F R2 U' R' U' R U R' F'"
    base = c.get("/api/bld/memo", params={"scramble": scr, "method": "3style"}).json()
    # same buffers as 3-style (C, C) saved as custom settings give the identical memo
    c.put("/api/settings", json={"bld_corner_buffer": "C", "bld_edge_buffer": "C"})
    assert c.get("/api/bld/memo", params={"scramble": scr}).json()["edges"] == base["edges"]
    # a reshuffled scheme renames the letters (here: A<->B swapped for edges) and the check follows
    scheme = "BA" + "CDEFGHIJKLMNOPQRSTUVWX"
    assert c.put("/api/settings", json={"bld_edge_scheme": scheme, "bld_edge_buffer": "C"}).json()["bld_edge_scheme"] == scheme
    sw = c.get("/api/bld/memo", params={"scramble": scr}).json()
    swap = {"A": "B", "B": "A"}
    assert sw["edges"] == [swap.get(x, x) for x in base["edges"]]
    assert c.post("/api/bld/check", json={"scramble": scr, "corners": "".join(base["corners"]), "edges": "".join(sw["edges"])}).json()["all_correct"]
    # validation
    assert c.put("/api/settings", json={"bld_edge_scheme": "AAAA"}).status_code == 422
    assert c.put("/api/settings", json={"bld_top": "Q"}).status_code == 422
    assert c.put("/api/settings", json={"bld_edge_buffer": "Z"}).status_code == 200      # saved, but unusable until in scheme
    assert c.get("/api/bld/memo", params={"scramble": scr}).status_code == 422
    c.put("/api/settings", json={"bld_edge_scheme": "ABCDEFGHIJKLMNOPQRSTUVWX", "bld_edge_buffer": "B", "bld_corner_buffer": "E"})
    c.put("/api/settings", json={"bld_top": "Y", "bld_front": "R"})
    assert c.get("/api/bld/memo", params={"scramble": scr}).json()["scheme"]["top"] == "Y"
    c.put("/api/settings", json={"bld_top": "W", "bld_front": "G"})



def test_parallel_requests_do_not_corrupt_the_shared_connection():
    """The UI fires many requests at once; they all share one SQLite connection."""
    import concurrent.futures as cf
    urls = ["/api/today", "/api/focus?n=4", "/api/state", "/api/session", "/api/settings", "/api/stats", "/api/loops"] * 8
    with cf.ThreadPoolExecutor(12) as ex:
        codes = list(ex.map(lambda u: c.get(u).status_code, urls))
    assert set(codes) == {200}


def test_locked_connection_threads():
    import concurrent.futures as cf, tempfile, os
    from app.db import connect
    db = connect(os.path.join(tempfile.mkdtemp(), "x.db"))
    def work(i):
        for k in range(50):
            db.execute("INSERT OR IGNORE INTO case_state(stage,case_id) VALUES('t',?)", (str(k),))
            db.execute("SELECT * FROM case_state").fetchall()
        with db:
            db.execute("INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", ("k", str(i)))
        return True
    with cf.ThreadPoolExecutor(8) as ex:
        assert all(ex.map(work, range(16)))
    assert len(db.execute("SELECT * FROM case_state WHERE stage='t'").fetchall()) == 50


def test_triggers_can_be_edited_added_and_restored():
    base = c.get("/api/triggers").json()
    assert {"sexy", "insert", "antisune"} <= {t["id"] for t in base} and len({t["id"] for t in base}) == len(base)
    mine = base + [{"name": "Almost sexy", "moves": "R U R' U", "color": "#888888"}]
    saved = c.put("/api/triggers", json=mine).json()
    assert saved[-1]["id"] == "almostsexy" and c.get("/api/triggers").json() == saved
    for bad in [{"name": "", "moves": "R U", "color": "#888888"}, {"name": "x", "moves": "R", "color": "#888888"},
                {"name": "x", "moves": "R U hello", "color": "#888888"}, {"name": "x", "moves": "R U", "color": "red"}]:
        assert c.put("/api/triggers", json=[bad]).status_code == 422
    assert c.get("/api/triggers").json() == saved                      # a rejected save changes nothing
    assert c.delete("/api/triggers").json() == base


def _tiers():
    return {t["tier"]: t for t in c.get("/api/focus").json()["tiers"]}


def _plan():
    return c.get("/api/plan").json()["stages"]


def test_a_built_plan_sets_stage_and_rank():
    stages = _plan()
    assert [s["name"] for s in stages][:2] == ["Finish PLL", "Sunes and wide moves"] and stages[1]["cases"][0] == "oll:7"
    states = c.get("/api/state").json()
    assert states["oll:7"]["tier"] == 2 and states["pll:Gc"]["tier"] == 1


def test_a_case_you_do_not_know_outside_the_plan_joins_the_end_of_the_first_oll_stage():
    before = _tiers()
    assert c.get("/api/state").json()["oll:45"]["tier"] == 0
    r = c.put("/api/state/oll/45", json={"status": "unseen"}).json()
    assert r["tier"] == 2 and r["rank"] > c.get("/api/state").json()["oll:35"]["rank"]
    assert _tiers()[0]["cases"] == before[0]["cases"] - 1 and _tiers()[2]["cases"] == before[2]["cases"] + 1
    assert c.put("/api/state/oll/45", json={"status": "comfortable"}).json()["tier"] == 0


def test_new_cases_follow_the_plan_two_at_a_time_and_wait_until_they_hold():
    import app.main as main
    _settle()
    main.con.execute("UPDATE case_state SET status='comfortable', fsrs_json=NULL WHERE stage='pll'")
    main.con.execute("UPDATE case_state SET status='unseen' WHERE stage='pll' AND case_id IN ('Gc','Nb','Gd','Ga','Gb')")
    main.con.commit()
    new = lambda: [f"{i['stage']}:{i['case_id']}" for i in c.get("/api/session?new_n=2").json() if i["kind"] == "new"]
    assert new() == ["pll:Gc", "pll:Nb"]
    c.put("/api/state/pll/Gc", json={"status": "learning"})
    assert new() == ["pll:Nb"]
    c.put("/api/state/pll/Nb", json={"status": "learning"})
    assert new() == []
    main.con.execute("""UPDATE case_state SET fsrs_json='{"stability": 6}' WHERE stage='pll' AND case_id='Gc'""")
    main.con.commit()
    assert new() == ["pll:Gd"]


def test_moving_cases_changes_what_comes_next_and_can_be_undone():
    stages = _plan()
    stages[2]["cases"].remove("oll:40")
    stages[0]["cases"].insert(0, "oll:40")
    r = c.put("/api/plan", json={"stages": stages}).json()
    assert r["custom"] and r["stages"][0]["cases"][0] == "oll:40" and c.get("/api/state").json()["oll:40"]["tier"] == 1
    assert c.get("/api/focus?n=1").json()["cases"][0]["id"] in (40, "40")
    stages[0]["cases"].pop(0)
    assert c.put("/api/plan", json={"stages": stages}).status_code == 422          # a case may not disappear
    r = c.delete("/api/plan").json()
    assert not r["custom"] and r["stages"][0]["cases"][0] == "pll:Gc"


def test_the_plan_says_what_you_are_learning_and_what_comes_next():
    import app.main as main
    _settle()
    main.con.execute("UPDATE case_state SET status='comfortable', fsrs_json=NULL WHERE stage='pll'")
    main.con.execute("UPDATE case_state SET status='unseen' WHERE stage='pll' AND case_id IN ('Gc','Nb','Gd')")
    main.con.commit()
    p = c.get("/api/plan").json()
    assert p["learning"] == [] and p["next"] == ["pll:Gc", "pll:Nb"] and p["limit"] == 2
    c.put("/api/state/pll/Gc", json={"status": "shaky"})
    c.put("/api/state/pll/Nb", json={"status": "learning"})
    p = c.get("/api/plan").json()
    assert p["learning"] == ["pll:Gc", "pll:Nb"] and p["next"] == ["pll:Gd", "oll:7"]          # who is waiting, not yet taken


def test_f2l_practice_does_not_hold_back_the_plan():
    import app.main as main
    _settle()
    main.con.execute("UPDATE case_state SET status='learning', fsrs_json=NULL WHERE stage='f2l'")
    main.con.commit()
    p = c.get("/api/plan").json()
    assert p["learning"] == [] and p["next"]
    _settle()
