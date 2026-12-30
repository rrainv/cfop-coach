"""Adding the data of another computer (app/joining.py): two copies that lived apart end the same, and nothing is lost."""
import copy
import json
import random
from datetime import datetime, timedelta, timezone

import pytest

from app import backup_api, joining
from tests.test_backups import OWN, b, c, fresh, names, solve, times  # noqa: F401

T0 = datetime(2026, 12, 1, tzinfo=timezone.utc)


def at(minutes):
    return (T0 + timedelta(minutes=minutes)).isoformat()


def row(n, minute, **more):
    return {"id": n, "event": "3x3", "session": "main", "scramble": f"R{minute}", "time_ms": 10000 + minute, "penalty": "", "splits": "[]", "extra": "{}",
            "note": "", "ts": at(minute), **more}


def case(cid, minute, **more):
    return {"stage": "oll", "case_id": cid, "status": "learning", "comfort": 3, "active_alg": 0, "custom_algs": "[]", "fsrs_json": None, "lapses": 0, "reps": 1,
            "due": None, "telemetry": "{}", "updated": at(minute), **more}


def data(solves=(), cases=(), **more):
    return {"format": "cfop-coach-backup", "version": 1, "solves": list(solves), "case_state": list(cases), "review_log": [], "confusion": [], "settings": [], **more}


def minutes(d):
    return [round((datetime.fromisoformat(r["ts"]) - T0).total_seconds() / 60) for r in d["solves"]]


def test_solves_come_in_by_time_and_only_once():
    mine, theirs = data([row(1, 1), row(2, 5), row(3, 9)]), data([row(1, 1), row(2, 3), row(3, 7), row(4, 20)])
    out, came = joining.joined(mine, theirs)
    assert minutes(out) == [1, 3, 5, 7, 9, 20] and came["solves"] == 3
    assert [r["id"] for r in out["solves"]] == [1, 2, 3, 4, 5, 6]
    again, came = joining.joined(out, theirs)
    assert again == out and not any(came.values())


def test_a_changed_solve_is_not_doubled_and_stays_as_it_is_here():
    mine = data([row(1, 1, penalty="+2", note="oops", session="slow")])
    out, came = joining.joined(mine, data([row(9, 1)]))
    assert out["solves"] == mine["solves"] and came["solves"] == 0


def test_two_equal_solves_without_a_date_both_stay():
    twin = [row(1, 0, ts=None), row(2, 0, ts=None)]
    out, came = joining.joined(data(twin[:1]), data(twin))
    assert len(out["solves"]) == 2 and came["solves"] == 1


def test_own_order_of_an_import_is_kept():
    """Old solves imported later stand after the newer ones, and that stays so."""
    mine = data([row(1, 100), row(2, 1), row(3, 2), row(4, 200)])
    assert minutes(joining.joined(mine, data([row(1, 150)]))[0]) == [100, 1, 2, 150, 200]


def test_the_later_state_of_a_case_counts_and_own_algs_of_both_stay():
    mine = data(cases=[case("1", 5, custom_algs='["R U"]', active_alg=7), case("2", 9, status="mastered"), case("4", 1)])
    theirs = data(cases=[case("1", 8, custom_algs='["F R"]', active_alg=6, status="shaky"), case("2", 3), case("3", 1), case("5", 1, status="unseen", reps=0)])
    out, came = joining.joined(mine, theirs)
    got = {r["case_id"]: r for r in out["case_state"]}
    assert got["1"]["status"] == "shaky" and got["1"]["active_alg"] == 7 and json.loads(got["1"]["custom_algs"]) == ["R U", "F R"]
    assert got["2"]["status"] == "mastered" and set(got) == {"1", "2", "3", "4"} and came["cases"] == 2


def test_a_case_never_touched_there_does_not_undo_yours():
    mine = data(cases=[case("1", 1)])
    out, came = joining.joined(mine, data(cases=[case("1", 9, status="unseen", reps=0)]))
    assert out["case_state"] == mine["case_state"] and not any(came.values())


def test_words_mistakes_and_first_times():
    mine = data(confusion=[{"stage": "oll", "a": "1", "b": "2", "count": 3, "last_ts": at(1)}], bld_words=[{"pair": "AB", "word": "abbey"}, {"pair": "AC", "word": ""}],
                milestones=[{"stage": "oll", "case_id": "1", "ts": at(9)}])
    theirs = data(confusion=[{"stage": "oll", "a": "1", "b": "2", "count": 2, "last_ts": at(2)}], bld_words=[{"pair": "AB", "word": "abbot"}, {"pair": "AC", "word": "ace"}],
                  milestones=[{"stage": "oll", "case_id": "1", "ts": at(4)}])
    out, _ = joining.joined(mine, theirs)
    assert out["confusion"][0]["count"] == 3 and {r["pair"]: r["word"] for r in out["bld_words"]} == {"AB": "abbey", "AC": "ace"} and out["milestones"][0]["ts"] == at(4)


def test_apart_and_together_again_in_any_order():
    for seed in range(60):
        rnd = random.Random(seed)
        whole = sorted(rnd.sample(range(1000), 40))
        shared = whole[:15]
        apart = [[], []]
        for m in whole[15:]:
            apart[rnd.randrange(2)].append(m)
        one, two = ([row(n, m) for n, m in enumerate(shared + a, 1)] for a in apart)
        logs = [[{"id": n, "stage": "oll", "case_id": "1", "rating": 3, "ts": at(m)} for n, m in enumerate(shared + a, 1)] for a in apart]
        cases = [[case(str(i), rnd.randrange(1000)) for i in rnd.sample(range(30), 12)] for _ in "ab"]
        a, d = data(one, cases[0], review_log=logs[0]), data(two, cases[1], review_log=logs[1])
        keep = copy.deepcopy((a, d))
        x, y = joining.joined(a, d)[0], joining.joined(d, a)[0]
        assert (a, d) == keep                                       # neither is changed on the way
        assert minutes(x) == minutes(y) == whole and x["review_log"] == y["review_log"]
        assert {r["case_id"]: r for r in x["case_state"]} == {r["case_id"]: r for r in y["case_state"]}


def join(**body):
    return c.post("/api/backups/join", json=body, headers=OWN)


def test_through_the_app(fresh):
    solve(1000)
    other = c.get("/api/export").json()
    other["solves"].append({**other["solves"][0], "id": 2, "time_ms": 2000, "ts": at(0)})
    solve(3000)
    assert c.post("/api/backups/join", json={"data": other}).status_code == 403
    assert join(data=other, look=True).json() == {"solves": 1, "reviews": 0, "cases": 0, "other": 0}
    assert times() == [1000, 3000] and names() == []
    assert join(data=other).json()["solves"] == 1
    assert times() == [1000, 2000, 3000] and len(names()) == 1                # what there was is backed up first
    assert not any(join(data=other).json().values()) and len(names()) == 1
    c.post(f"/api/backups/{names()[0]}/restore", headers=OWN)
    assert times() == [1000, 3000]


def test_what_does_not_fit_changes_nothing(fresh):
    solve(1000)
    good = c.get("/api/export").json()
    old = {**good, "settings": [r for r in good["settings"] if r["key"] != "alg_lists_order"]}
    r = join(data=old)
    assert r.status_code == 422 and "another version" in r.json()["detail"]
    for bad in ({}, {"format": "x"}, {**good, "solves": [{"nonsense": 1}]}, {**good, "case_state": [{"stage": "oll", "case_id": "1", "custom_algs": "no"}]},
                {**good, "solves": [{"event": "3x3", "time_ms": 5, "ts": ["x"]}]}, {**good, "confusion": [{"stage": "oll", "a": "1", "b": "2", "count": "many"}, ] * 1,
                                                                                    "solves": [{"event": None, "time_ms": 5}]}):
        assert join(data=bad).status_code == 422, bad
    assert times() == [1000]


def test_another_computer_in_the_shared_folder(fresh, tmp_path, monkeypatch):
    solve(1000)
    assert c.get("/api/backups/others").json() == []
    c.put("/api/backups/folder", json={"path": str(tmp_path)}, headers=OWN)
    monkeypatch.setattr(backup_api, "_computer", lambda: "laptop")
    c.post("/api/backups", headers=OWN)
    b.wait_for_copy(10)
    assert c.get("/api/backups/others").json() == []                         # its own copies are not another computer
    solve(2000)
    monkeypatch.setattr(backup_api, "_computer", lambda: "desk")
    sent = c.get("/api/backups/others").json()
    assert [(r["computer"], r["solves"], r["profile"]) for r in sent] == [("laptop", 1, "Main")]
    where = {k: sent[0][k] for k in ("computer", "name")}
    assert not any(join(**where, look=True).json().values())
    assert join(computer="..", name=sent[0]["name"]).status_code == 404 and join(computer="laptop", name="../x.json").status_code == 404 and join().status_code == 404
    (tmp_path / backup_api.SUBFOLDER / "laptop" / sent[0]["name"]).write_text("{", "utf-8")
    assert join(**where).status_code == 422


@pytest.mark.parametrize("n", [20000])
def test_many_solves_are_quick(n):
    import time
    mine, theirs = data([row(i, 2 * i) for i in range(n)]), data([row(i, 2 * i + i % 2) for i in range(n)])
    start = time.perf_counter()
    out, came = joining.joined(mine, theirs)
    assert came["solves"] == n // 2 and len(out["solves"]) == n + n // 2 and time.perf_counter() - start < 8


def test_a_new_laptop_does_not_wipe_what_you_know():
    """Every case gets a row with a date when the app first opens, and an own alg added there says nothing about knowing it."""
    mine = data(cases=[case("1", 5, status="mastered", reps=50, fsrs_json='{"last_review": "%s"}' % at(5))])
    theirs = data(cases=[case("1", 9, status="unseen", reps=0, custom_algs='["R U"]')])
    got = joining.joined(mine, theirs)[0]["case_state"][0]
    assert got["status"] == "mastered" and got["reps"] == 50 and got["custom_algs"] == '["R U"]'
    there = joining.joined(theirs, mine)[0]["case_state"][0]                 # and the laptop learns what you know
    assert there["status"] == "mastered" and there["custom_algs"] == '["R U"]'


def test_a_case_started_anew_here_stays_so():
    mine = data(cases=[case("1", 9, status="unseen", reps=0, telemetry='{"held": {"days": [], "last": null}}')])
    assert not any(joining.joined(mine, data(cases=[case("1", 5, status="comfortable")]))[1].values())


def test_the_alg_you_use_stays():
    mine = data(cases=[case("1", 5, active_alg=3)])
    got = joining.joined(mine, data(cases=[case("1", 6, active_alg=0, status="shaky")]))[0]["case_state"][0]
    assert got["active_alg"] == 3 and got["status"] == "shaky"


def test_a_later_choice_there_does_not_undo_a_later_review_here():
    mine = data(cases=[case("1", 15, reps=9, fsrs_json='{"last_review": "%s"}' % at(15))])
    theirs = data(cases=[case("1", 20, reps=2, active_alg=1, fsrs_json='{"last_review": "%s"}' % at(5))])
    assert joining.joined(mine, theirs)[0]["case_state"][0]["reps"] == 9


def test_the_same_old_file_read_on_both_computers():
    """Without dates in it, each import gives the solves the time of the import."""
    mine, theirs = data([row(1, 1, ts=at(50), scramble="R U", time_ms=9870)]), data([row(1, 1, ts=at(60), scramble="R  U", time_ms=9872.0)])
    assert joining.joined(mine, theirs)[1]["solves"] == 0


def test_wing_parity_of_another_buffer_stays_out():
    wing = lambda x: {"settings": [{"key": joining.WING_BUFFER, "value": f'"{x}"'}]}
    theirs = [case("wpar-B", 9, stage="bigbld", status="mastered")]
    assert not any(joining.joined(data(**wing("A")), data(cases=theirs, **wing("U")))[1].values())
    assert joining.joined(data(**wing("A")), data(cases=theirs, **wing("A")))[1]["cases"] == 1


def test_notes_of_sessions_come_along_and_other_settings_do_not():
    mine = data(settings=[{"key": 'session:["3x3", "a"]', "value": "mine"}, {"key": "new_per_day", "value": "2"}])
    theirs = data(settings=[{"key": 'session:["3x3", "a"]', "value": "x"}, {"key": 'session:["3x3", "b"]', "value": "y"}, {"key": "new_per_day", "value": "9"}, {"key": "suggest", "value": "false"}])
    out, came = joining.joined(mine, theirs)
    assert {r["key"]: r["value"] for r in out["settings"]} == {'session:["3x3", "a"]': "mine", 'session:["3x3", "b"]': "y", "new_per_day": "2"} and came["other"] == 1
