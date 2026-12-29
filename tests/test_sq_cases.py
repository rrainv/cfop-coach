"""The Square-1 library: every case is there once and every alg does it."""
from pipeline import sq1
from pipeline import sq1_cases as sc

CASES = sc.load()["cases"]


def test_every_case_once():
    assert len({c["id"] for c in CASES}) == len(CASES) == 245
    want = sc._all()
    assert {sc.key(sq1.play(c["setup"])) for c in CASES} == {k for k in want if k[0] != "par" or k[1][1] == (0, 1, 2, 3)}
    assert len({(c["set"], c["name"]) for c in CASES}) == len(CASES)


def test_every_alg_does_its_case():
    for c in CASES:
        s = sq1.play(c["setup"])
        assert c["algs"] and c["algs"][0]["turn"] == "", c["id"]
        for a in c["algs"]:
            t = sq1.play(a["alg"], sq1.play(a["turn"], s)) if a["turn"] else sq1.play(a["alg"], s)
            assert sc.done(c["set"], t), (c["id"], a["alg"])
            assert a["moves"] == sq1.slices(a["alg"]) and a["flips"] == (a["moves"] % 2 == 1) and a["from"] in ("scdb", "app")
            assert c["set"] not in ("ep", "par") or t[:2] == sq1.SOLVED[:2]
        least = min(a["moves"] for a in c["algs"])
        assert all(a["moves"] == least for a in c["algs"] if a["shortest"]), c["id"]


def test_shapes_are_as_short_as_they_can_be():
    far = sc._shape_ways()
    for c in CASES:
        if c["set"] == "cs":
            assert c["algs"][0]["moves"] == far[sc.key_shape(sq1.play(c["setup"]))] and c["algs"][0]["shortest"]
