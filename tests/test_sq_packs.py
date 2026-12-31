"""The extra Square-1 sets: orientation in one and one layer in one, and the second algs."""
import json

from pipeline import sq1
from pipeline import sq1_cases as sc
from pipeline import sq1_packs as sp

DATA = json.loads(sp.OUT.read_text("utf-8"))
CASES = DATA["cases"]
ORI = [c for c in CASES if c["set"] == "ori"]
LAYER = [c for c in CASES if c["set"] == "layer"]


def after(c, a):
    s = sq1.play(c["setup"])
    return sq1.play(a["alg"], sq1.play(a["turn"], s) if a["turn"] else s)


def test_every_orientation_once():
    want = sp.ori_all()
    assert len(ORI) == len(want) == 321
    assert {sp.ori_key(sq1.play(c["setup"])) for c in ORI} == set(want)
    assert all(sc.key(sq1.play(c["setup"]))[0] in ("co", "eo") for c in ORI)


def test_orientation_names_say_what_is_wrong():
    assert len({c["group"] for c in ORI}) == 16
    assert [c["name"] for c in sp.arrange([dict(c) for c in CASES]) if c["set"] == "ori"] == [c["name"] for c in ORI]
    for c in ORI:
        k, e = sp.wrong_counts(c)
        assert c["name"].startswith(f"{k} corner") and f", {e} edge" in c["name"] and c["top"] == c["bottom"] == c["name"].split(":")[0]


def test_every_layer_once():
    assert len(LAYER) == len(sp.layer_all()) == 34
    assert len({(c["top"], c["bottom"]) for c in LAYER}) == 34
    assert len(sp.pll_names()) == 21


def test_every_alg_does_its_case():
    assert len({c["id"] for c in CASES}) == len(CASES) == len({(c["set"], c["name"]) for c in CASES})
    for c in CASES:
        assert 1 <= len(c["algs"]) <= 4 and c["algs"][0]["turn"] == "", c["id"]
        for a in c["algs"]:
            t = after(c, a)
            assert sc.done(c["set"], t), (c["id"], a["alg"])
            assert a["moves"] == sq1.slices(a["alg"]) and a["flips"] == (a["moves"] % 2 == 1), c["id"]
            assert c["set"] != "layer" or t[:2] == sq1.SOLVED[:2]
            assert c["set"] != "ori" or all((u < 12) == (i < 1) for i, layer in enumerate(t[:2]) for u in layer), c["id"]


def test_second_algs_are_appended():
    main = json.loads((sp.OUT.parent / "sq_cases.json").read_text("utf-8"))["cases"]
    old = {c["id"]: c for c in main}
    assert set(DATA["more"]) <= {i for i, c in old.items() if len(c["algs"]) == 1}
    for c in sc.load()["cases"]:
        if c["id"] in old:
            assert c["algs"] == old[c["id"]]["algs"] + DATA["more"].get(c["id"], [])
            for a in DATA["more"].get(c["id"], []):
                assert sc.done(c["set"], after(c, a)) and a["alg"] != c["algs"][0]["alg"], c["id"]


def test_clues():
    assert len({c["clue"] for c in CASES}) == len(CASES)
    for c in CASES:
        assert c["clue"] == sp.clue(c) and len(c["clue"].split()) <= 44, (c["id"], c["clue"])
        assert not any(ch in c["clue"] for ch in "\u2013\u2014"), c["id"]


def test_the_app_serves_and_drills_them():
    import random
    ids = sc.by_id()
    assert len(ids) == 245 + len(CASES)
    assert set(sc._keys().values()) == {c["id"] for c in sc.load()["cases"] if c["set"] in sc.SETS}
    for cid in ("ori-1", "ori-200", "layer-1", "layer-34"):
        for seed in range(5):
            s = sq1.play(sc.drill(cid, random.Random(seed))["scramble"])
            assert any(sc.fits(ids[cid]["set"], s, a["alg"]) for a in ids[cid]["algs"]), (cid, seed)
        assert sc.check(cid, ids[cid]["algs"][0]["alg"])
