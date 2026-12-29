"""The VLS, ELL, CMLL and EO4A packs: every case once, every alg does its case, clues tell the cases of a group apart."""
import json
import re
from collections import Counter
from functools import lru_cache
from pathlib import Path

from pipeline import more_sets as m

DATA = Path(__file__).resolve().parent.parent / "data"
FILES = ("vls_cases.json", "ell_cases.json", "roux_cases.json")


@lru_cache(None)
def cases():
    return [c for f in FILES for c in json.loads((DATA / f).read_text("utf-8"))["cases"]]


def goal(case):
    if case["set"].startswith("vls-"):
        return m.VLS_GOAL
    return {"ell": m.SOLVED, "cmll": m.CMLL_GOAL, "eo4a": m.EO_GOAL}[case["set"]]


def state(case):
    return m.apply(goal(case), case["setup"])


def test_counts():
    n = Counter(c["set"] for c in cases())
    assert {k: v for k, v in n.items() if not k.startswith("vls")} == {"ell": 29, "cmll": 42, "eo4a": 11}
    assert [v for k, v in sorted(n.items()) if k.startswith("vls")] == [27] * 7
    assert len({c["id"] for c in cases()}) == len(cases())
    assert len({(c["set"], c["name"]) for c in cases()}) == len(cases())


def test_every_case_once():
    """No two cases are one another with the top turned before or after."""
    seen = {}
    for c in cases():
        key = c["set"].split("-")[0]
        turns = ("",) if key == "vls" else m.TURNS
        assert state(c) not in {m.apply(goal(c), t) for t in turns}, c["id"]
        for a in turns:                                       # seen from another side, then the top turned back
            for b in turns:
                view = m.apply(m.apply(m.apply(goal(c), a), c["setup"]), b)
                assert seen.setdefault((key, view), c["id"]) == c["id"], (c["id"], seen[key, view])
        assert seen.setdefault((key, state(c)), c["id"]) == c["id"], c["id"]


def test_every_alg_does_its_case():
    for c in cases():
        ends = {m.apply(goal(c), t) for t in m.TURNS}
        assert 2 <= len(c["algs"]) <= 5, c["id"]
        for a in c["algs"]:
            assert m.apply(state(c), m.join(a["turn"], a["alg"], a["last"])) in ends, (c["id"], a)
            assert a["from"] in ("scdb", "app")


def test_vls_clues_are_read_from_the_picture():
    for c in cases():
        if c["set"].startswith("vls"):
            assert c["clue"] == m.vls_clue(state(c)), c["id"]


def test_clues():
    seen = set()
    for c in cases():
        assert not re.search("[\u2013\u2014]", c["clue"] + c["name"] + c["group"])
        key = (c["set"], c["group"], c["clue"])
        assert key not in seen, key
        seen.add(key)


def test_roux_and_ell_clues_are_read_from_the_picture():
    """The setup must leave the case seen from the same side as the words describe it."""
    base = {f"cmll-{c['shape']}": [] for c in m.coll._cases()}
    for c in m.coll._cases():
        base[f"cmll-{c['shape']}"].append(c["state"])
    for c in cases():
        s = state(c)
        if c["set"] == "ell":
            said = [x + "." for x in c["clue"].split(". ", 1)[1].rstrip(".").split(". ")]
            assert set(said) <= set(m.ell_facts(s)), c["id"]
        elif c["set"] == "eo4a":
            assert c["clue"] == m.eo_clue(tuple(int(s[a] != m.EO_GOAL[a]) for a, _ in m.LSE)), c["id"]
        elif c["set"] == "cmll":
            shape, n = c["id"].split("-")[1:]
            assert s == m.cmll_state(base[f"cmll-{shape}"][int(n) - 1]), c["id"]
