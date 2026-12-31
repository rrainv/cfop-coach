"""COLL and ZBLL for one hand: every alg does its case, and the easy ones come first."""
from pipeline import oh_sets, sets
from pipeline.oh_cases import HANDS, cost


def test_every_case_has_algs_for_both_hands_and_they_are_right():
    data, ids = oh_sets.load(), [c["id"] for p in oh_sets.PACKS for c in sets.packs()[p]]
    assert set(data) == set(ids) and len(ids) == 514
    for cid in ids:
        for hand in HANDS:
            algs = data[cid][hand]
            assert 1 <= len(algs) <= oh_sets.KEEP
            for a in algs[:2] if cid.startswith("zbll") else algs:
                fit = sets.check(cid, a["alg"])
                assert fit and all(a[k] == fit[k] for k in fit), (cid, a)


def test_the_first_alg_costs_one_hand_the_least():
    for cid, c in oh_sets.load().items():
        for hand in HANDS:
            costs = [cost(a["alg"], hand) for a in c[hand]]
            assert costs == sorted(costs)
            assert costs[0] <= min(cost(a["alg"], hand) for a in sets.by_id()[cid]["algs"])


def test_the_two_hands_are_mirror_images():
    """A case is as easy for one hand as its mirror image is for the other, so both hands have the same costs over a whole set."""
    for pack in oh_sets.PACKS:
        firsts = [sorted(cost(oh_sets.load()[c["id"]][hand][0]["alg"], hand) for c in sets.packs()[pack]) for hand in HANDS]
        assert firsts[0] == firsts[1]


def test_the_page_gets_them():
    from fastapi.testclient import TestClient
    from app import main
    with TestClient(main.app) as c:
        assert all(set(x["oh"]) == set(HANDS) for x in c.get("/api/sets/cases?pack=coll").json()["cases"])
        assert "oh" not in c.get("/api/sets/cases?pack=wv").json()["cases"][0]
