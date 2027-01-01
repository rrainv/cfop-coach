"""The scrambles of the day, and the plan for the week of a competition."""
import re
from pathlib import Path

from fastapi.testclient import TestClient

from app import main, shared_round as sr
from tests.test_player import node, pytestmark as needs_node

ROOT = Path(__file__).resolve().parent.parent
c = TestClient(main.app)


def today(event="3x3", day="2027-01-09"):
    return c.get("/api/shared-round/today", params={"event": event, "day": day})


def test_the_code_of_a_day_is_the_same_each_time_and_opens_a_round():
    code = today().json()["code"]
    assert code == today().json()["code"]
    assert code != today(day="2027-01-10").json()["code"] and code != today("2x2").json()["code"]
    got = c.get("/api/shared-round", params={"code": code}).json()
    assert got["event"] == "3x3" and len(got["scrambles"]) == 5
    for event in sr.EVENTS:
        assert sr.read_code(today(event).json()["code"])[0] == event


def test_a_bad_day_or_event_is_refused():
    for day in ("", "today", "2027-02-30", "2027-1-9", "20270109"):
        assert today(day=day).status_code == 422, day
    assert today("fmc").status_code == 422


def plans(*asked):
    return node("const m = await import(web + '/comp-week-rules.js');"
                "console.log(JSON.stringify({ ids: m.IDS, tips: Object.keys(m.TIPS), plans: data.map(a => m.weekPlan(a)) }))", list(asked))


def ask(date="2027-01-09", today="2027-01-02", events=("3x3",)):
    return {"date": date, "today": today, "events": list(events)}


@needs_node
def test_the_days_run_from_today_to_the_day_after():
    far, week, near, after, past, blank, none = plans(
        ask(today="2026-12-01"), ask(), ask(today="2027-01-08"), ask(today="2027-01-10"), ask(today="2027-01-11"), ask(date="soon"), ask(events=[]))["plans"]
    assert far["status"] == "ahead" and far["begins"] == "2027-01-02" and [d["left"] for d in far["days"]] == list(range(7, -2, -1))
    assert not any(d["today"] for d in far["days"])
    assert week["status"] == "now" and week["days"][0]["today"] and week["days"][-1]["date"] == "2027-01-10"
    assert [d["left"] for d in near["days"]] == [1, 0, -1]
    assert [d["left"] for d in after["days"]] == [-1] and after["days"][0]["today"]
    assert past["status"] == "past" and past["days"] == [] and blank["status"] == "none" and none["status"] == "empty"


@needs_node
def test_every_event_has_its_line_and_every_button_leads_somewhere():
    ids = plans()["ids"]
    assert set(ids) == set(sr.EVENTS) | {"fmc", "mbld"}
    out = plans(*(ask(today=f"2027-01-{d:02}", events=ids) for d in (2, 5, 6, 9)), ask())
    assert set(out["tips"]) == set(ids)
    pages = (ROOT / "web" / "app.js").read_text("utf-8").split("const PAGES = {")[1].split("const remembered")[0]
    tasks = [t for p in out["plans"] for d in p["days"] for t in d["tasks"]]
    for tab in {t["go"]["tab"] for t in tasks if t.get("go")}:
        assert re.search(rf"\b{tab}:", pages), tab
    for p in out["plans"]:
        got = [t["id"] for d in p["days"] for t in d["tasks"]]
        assert len(got) == len(set(got)) and len(str(got)) < 1900, "the ticks fit one short preference"
    week = out["plans"][0]["days"]
    for days in ([7, 6, 5], [4, 3]):
        named = [t["name"] for d in week if d["left"] in days for t in d["tasks"] if t.get("name")]
        assert len(named) == len(set(named)) == len(ids), "one of each, spread over the days"


@needs_node
def test_the_plan_says_only_what_the_events_need():
    blind, cube = plans(ask(events=["3bld"]), ask(events=["3x3"]))["plans"]
    text = lambda p: " ".join(t["text"] for d in p["days"] for t in d["tasks"])
    assert "blindfold" in text(blind) and "Inspection is up to" not in text(blind)
    assert "blindfold" not in text(cube).lower() and "Inspection is up to" in text(cube) and "An average of 5" in text(cube)


def test_the_words_are_plain_and_the_page_is_known():
    for name in ("comp-week.js", "comp-week-rules.js"):
        assert not re.search("[\u2013\u2014]", (ROOT / "web" / name).read_text("utf-8")), name
    app = (ROOT / "web" / "app.js").read_text("utf-8")
    assert "'comp-week'" in app and "compweek:" in app and "compweek: 'timer'" in (ROOT / "web" / "places.js").read_text("utf-8")


@needs_node
def test_the_plan_stays_the_same_from_day_to_day():
    where = lambda plan: {t["name"]: d["left"] for d in plan["days"] if d["left"] >= 5 for t in d["tasks"] if t.get("name")}
    events = ["3x3", "2x2", "pyra", "5x5"]
    first = where(plans(ask(events=events))["plans"][0])
    done = [f"7.r.{e}" for e in events]
    then, late = plans({**ask(today="2027-01-03", events=events), "ticked": done}, ask(today="2027-01-04", events=events))["plans"]
    assert where(then) == {n: d for n, d in first.items() if d < 7}, "what was done does not come back, and nothing moves"
    assert set(where(late).values()) == {5} and len(where(late)) == 4, "what was missed comes on a day that is left"
    today = where(plans(ask(today="2027-01-03", events=events))["plans"][0])
    moved = next(e for e in events if first.get({"3x3": "3x3", "2x2": "2x2", "pyra": "Pyraminx", "5x5": "5x5"}[e]) == 7)
    name = "Pyraminx" if moved == "pyra" else moved
    again = where(plans({**ask(today="2027-01-03", events=events), "ticked": [f"{today[name]}.r.{moved}"]})["plans"][0])
    assert again == today, "a tick moves nothing"

@needs_node
def test_a_line_ticked_on_a_day_that_is_gone_does_not_come_back():
    def keys(**kw): return [t["id"] for d in plans({**ask(), **kw})["plans"][0]["days"] for t in d["tasks"]]
    assert "7.expect" in keys(ticked=["7.expect"])                                                    # today it stays, ticked
    assert not any(k.endswith(".expect") for k in keys(today="2027-01-03", ticked=["7.expect"]))
    assert "6.expect" in keys(today="2027-01-03")
    assert not any(k.endswith((".rules", ".order")) for k in keys(today="2027-01-06", ticked=["4.rules"]))
