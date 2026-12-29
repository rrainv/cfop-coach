"""Multi-blind routes: which one has rested, and what the last results say about the next attempt."""
from app import mbld
from tests.test_player import node, pytestmark  # noqa: F401

NOW = "new Date(2027, 0, 20, 9, 0)"


def run(expr, data=None):
    return node(f"const m = await import(web + '/mbld-rules.js'); console.log(JSON.stringify({expr}))", data)


def route(rid, places, used=None):
    return {"id": rid, "name": rid.upper(), "places": [f"p{i}" for i in range(places)], "used": used}


def result(oks, each=300000, memo=200000, plus=0, untried=()):
    return {"attempted": len(oks), "raw_ms": each * len(oks), "time_ms": each * len(oks) + plus,
            "cubes": [{"ok": bool(o), "memo_ms": memo, "exec_ms": 0 if i in untried else 60000} for i, o in enumerate(oks)]}


def test_days_are_counted_by_the_calendar():
    days = run(f"[new Date(2027, 0, 20, 0, 5), new Date(2027, 0, 19, 23, 50), new Date(2027, 0, 10), new Date(2027, 0, 25)].map(d => m.daysSince(d.toISOString(), {NOW}))")
    assert days == [0, 1, 10, 0]
    assert run(f"[null, 0, 1, 4].map(m.usedText)") == ["not used yet", "used today", "used yesterday", "used 4 days ago"]


def test_each_cube_has_its_own_places():
    r = route("a", 10)
    assert run("[0, 1, 2].map(i => m.placesFor(data, i, 4))", r) == [["p0", "p1", "p2", "p3"], ["p4", "p5", "p6", "p7"], ["p8", "p9"]]
    assert run("m.cubesIn(data, 4)", r) == 2
    assert run("m.placesOf(data)", " hall \n\n  desk\r\n") == ["hall", "desk"]


def test_the_route_that_rested_longest_is_offered():
    ago = lambda d: f"2027-01-{20 - d:02d}T10:00:00.000Z"
    rs = [route("a", 12, ago(1)), route("b", 12, ago(6)), route("c", 4), route("d", 12, ago(3))]
    offer = lambda n, data=rs: run(f"m.offer(data, {n}, 4, {NOW})?.id ?? null", data)
    assert offer(3) == "b" and offer(1) == "c" and offer(4) is None
    say = lambda i, n: run(f"m.advice(data[{i}], data, {n}, 4, {NOW})", rs)
    assert say(0, 3) == {"warn": True, "text": "You used it yesterday. Pictures from then may still be there. B has rested longer."}
    assert say(1, 3) == {"warn": False, "text": "12 places, used 6 days ago."}
    assert say(2, 2) == {"warn": True, "text": "This route has places for 1 cube. 2 cubes need 8 places."}
    assert say(0, 5)["text"] == "This route has places for 3 cubes. 5 cubes need 20 places. You used it yesterday. Pictures from then may still be there."
    assert run(f"m.advice(data[0], data, 3, 4, {NOW})", rs[:1])["text"].endswith("still be there.")


def test_how_many_cubes_next():
    say = lambda *rs: run("m.nextCount(data)", list(rs))
    clean, one, bad = result([1, 1, 1]), result([1, 1, 0]), result([1, 0, 0])
    assert say(clean, clean) is None and say() is None
    up = say(clean, clean, one)
    assert up["n"] == 4 and up["text"] == "In your last three attempts with 3 cubes you solved 8 of 9, and 4 cubes fit the time. Try 4."
    assert say(one, one, clean)["n"] == 3 and say(bad, bad, one)["n"] == 2
    assert say(result([1, 0]), result([1, 0]), result([1, 0]))["n"] == 2                      # two cubes is the smallest attempt
    assert say(clean, bad, result([1, 1]), clean, clean)["text"].count("7 of 9") == 1          # other sizes do not count
    six = result([1] * 6, each=590000)
    late = say(six, six, six)
    assert late["n"] == 6 and "7 cubes do not fit into 60 minutes" in late["text"]
    edge = result([1] * 6, each=60 * 60000 / 7)                                                # seven would end exactly at the limit
    assert say(edge, edge, edge)["n"] == 6
    full = result([1, 1, 1], each=600000, plus=2000)
    assert say(full, full, clean) == {"n": 3, "text": "In your last three attempts with 3 cubes you solved 9 of 9, and 2 of the three ran out of time. Stay with 3 until they fit the time."}
    assert say(result([1, 1, 1], each=599500, plus=2000), clean, clean)["n"] == 4                 # the +2 seconds are no time on the clock
    long = result([1] * 8, each=450000)
    assert say(long, long, long)["n"] == 7
    for n in range(2, 12):
        assert run(f"Math.min({n}, 6) * 600000") == mbld.limit_ms(n)


def test_the_part_that_loses_cubes():
    say = lambda rs: run("m.weakPart(data)", rs)
    assert say([result([1, 1, 0])] * 4) is None                                               # too few
    last = say([result([1, 1, 0])] * 6)
    assert last["part"] == 2 and "6 of 6 were not solved" in last["text"]
    assert say([result([0, 1, 1])] * 6)["part"] == 0 and say([result([1, 0, 1])] * 6)["part"] == 1
    assert say([result([1, 1, 0], untried=[2])] * 6) is None                                  # never begun: the clock, not the memory
    assert say([result([0, 1, 1]), result([1, 0, 1])] * 3) is None                            # two parts are equally bad
    assert say([result([0, 0, 0])] * 6) is None and say([result([1, 1])] * 9) is None


def test_long_routes_are_kept():
    from fastapi.testclient import TestClient
    from app.main import LONG_PREFS, app
    c, most = TestClient(app), LONG_PREFS["mbldRoutes"]
    assert c.put("/api/prefs", json={"mbldRoutes": "x" * most}).status_code == 200 and len(c.get("/api/prefs").json()["mbldRoutes"]) == most
    assert c.put("/api/prefs", json={"mbldRoutes": "x" * (most + 1)}).status_code == 422
    assert c.put("/api/prefs", json={"other": "x" * 2001}).status_code == 422
    c.put("/api/prefs", json={"mbldRoutes": None})
    from pathlib import Path
    assert f"const MOST = {most};" in (Path(__file__).parent.parent / "web" / "mbld-places.js").read_text("utf-8")


def test_time_for_one_cube_and_plain_text():
    assert run("m.perCube(data)", [result([1, 0])]) == {"memo": 200000, "exec": 60000, "cubes": 2}
    assert run("m.perCube(data)", [result([1, 0], memo=0)]) is None
    from pathlib import Path
    for f in ("mbld-rules.js", "mbld-places.js"):
        text = (Path(__file__).parent.parent / "web" / f).read_text("utf-8")
        assert "\u2013" not in text and "\u2014" not in text
