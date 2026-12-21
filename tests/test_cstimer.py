from app.cstimer import parse_json, parse_text

EXPORT = {"session1": [[[0, 12340], "R U R'", "", 1700000000], [[2000, 9000], "F2", "good", 1700000100], [[-1, 15000], "L", "", 1700000200]],
          "session2": [[[0, 61000], "x", "", 1]],
          "properties": {"sessionData": '{"1":{"name":"main","opt":{}},"2":{"name":"blind","opt":{"scrType":"333ni"}}}'}}


def test_json_export():
    s = parse_json(EXPORT)
    assert [x["name"] for x in s] == ["main", "blind"] and s[1]["event"] == "3bld" and s[0]["event"] == "3x3"
    a = s[0]["solves"]
    assert [x["penalty"] for x in a] == ["", "+2", "DNF"] and a[0]["time_ms"] == 12340 and a[1]["note"] == "good"


def test_text_formats():
    r = parse_text("12.34\n1:02.50\n8.00+\nDNF\n\n3. 11.1 R U\nnot a time")
    assert [x["time_ms"] for x in r] == [12340, 62500, 6000, 0, 11100]
    assert [x["penalty"] for x in r] == ["", "", "+2", "DNF", ""]


def test_garbage_does_not_crash():
    assert parse_json({"x": 1}) == [] and parse_text("") == []
    assert parse_json({"session1": [[], "bad", [[0]]]})[0]["solves"] == []
