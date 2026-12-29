"""Every recognition clue names only stickers seen from the top, front and right, has at most 30 words, is true of its own
case and is not true of any other case of the group it is shown in. Read back by tests/clue_reader.py.

Each test catches: a hidden sticker (the reader cannot read it), a long clue, a clue that says something the picture does
not show, and two cases a learner could not tell apart by their clues."""
from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path

from pipeline import more_sets, wording
from pipeline.cube import Cube
from tests import clue_reader as read

DATA = Path(__file__).resolve().parent.parent / "data"
TURNS = ("", "U", "U2", "U'")


@lru_cache(None)
def data(name: str) -> list[dict]:
    return json.loads((DATA / f"{name}.json").read_text("utf-8"))["cases"]


@lru_cache(None)
def cube(moves: str, held: bool = True) -> dict:
    return read.cube(moves, held)


def corners_yellow(c: dict) -> set:
    return {at for at, colour in c.items() if colour == "Y" and all(at[0])}


def top_yellow(c: dict, edges: bool) -> set:
    return {at for at, colour in c.items() if colour == "Y" and at[0][1] == 1 and (edges or all(at[0]))}


def ways(setup: str, held: bool = True) -> list[dict]:
    """The case with the top turned, wherever the yellow stays where the picture has it."""
    shown = top_yellow(cube(setup, held), held)                 # the edges of CMLL are anywhere, so not held there
    return [w for t in TURNS if top_yellow(w := cube(f"{setup} {t}".strip(), held), held) == shown]


def check_colours(cases: list[dict], group_of, head=lambda c: "", held: bool = True) -> None:
    groups: dict = {}
    for c in cases:
        groups.setdefault(group_of(c), []).append(c)
    for c in cases:
        clue, shown = c["clue"], cube(c["setup"], held)
        assert len(clue.split()) <= 30, (c["id"], clue)
        assert clue.startswith(head(c)), (c["id"], clue)
        text = clue[len(head(c)):].strip().removesuffix(" Turn the top until this fits.")
        said = read.sentences(text)
        assert all(read.true(s, shown) for s in said), (c["id"], clue)
        for o in groups[group_of(c)]:
            if o is not c:
                for w in ways(o["setup"], held):
                    assert not all(read.true(s, w) for s in said), (c["id"], o["id"], clue)


def check_hold(cases: list[dict], held: bool = True) -> None:
    for c in cases:
        shown = corners_yellow(cube(c["setup"], held))
        assert read.held_yellow(c["hold"]) == shown & set(read.VISIBLE), (c["id"], c["hold"])


def test_coll():
    check_colours(data("coll_cases"), lambda c: c["shape"])
    check_hold(data("coll_cases"))


def test_a_hold_fits_one_turn_of_the_top_only_or_its_twin():
    """Catches a hold that names so little that the top could be turned to another yellow pattern."""
    for c in data("coll_cases"):
        full = corners_yellow(cube(c["setup"]))
        for t in TURNS[1:]:
            turned = corners_yellow(cube(f"{c['setup']} {t}"))
            if turned != full:
                assert turned & set(read.VISIBLE) != full & set(read.VISIBLE), (c["id"], t)


def test_cmll():
    cases = [c for c in data("roux_cases") if c["set"] == "cmll"]
    check_colours(cases, lambda c: c["group"], held=False)
    check_hold(cases, held=False)


def test_ollcp():
    """The shape is the one the app teaches for this OLL."""
    cases = data("ollcp_cases")
    check_colours(cases, lambda c: c["group"], head=lambda c: wording.shape_of_case(c["group"].split()[1])["name"] + ".")


def test_zbll():
    """Cases are shown by COLL group inside their set."""
    cases = data("zbll_cases")
    check_colours(cases, lambda c: (c["set"], c["group"]))
    check_hold(cases)


def check_sentences(cases: list[dict], group_of, true, look, turns=lambda c: ("",)) -> None:
    """Sets whose pair sits still: a case is looked at as pictured, or with the top turned where ``turns`` allows it."""
    groups: dict = {}
    for c in cases:
        groups.setdefault(group_of(c), []).append(c)
    for c in cases:
        clue, shown = c["clue"], look(c, "")
        assert len(clue.split()) <= 30, (c["id"], clue)
        said = read.sentences(clue.removesuffix(" Turn the top to fit."))
        assert clue.endswith(" Turn the top to fit.") == (len(turns(c)) > 1), (c["id"], clue)
        for s in said:
            assert true(s, shown), (c["id"], s, clue)
        for o in groups[group_of(c)]:
            if o is not c:
                for t in turns(o):
                    assert not all(true(s, look(o, t)) for s in said), (c["id"], o["id"], clue)


def plain(goal: bytes):
    """The cube of a case on a set's own goal, sticker by sticker: ``x`` is any colour that is not yellow."""
    places = [(p, n) for p, n, _ in Cube.solved().stickers]
    return lambda c, turn: dict(zip(places, map(chr, more_sets.apply(goal, f"{c['setup']} {turn}".strip()))))


def test_winter_and_summer_variation():
    check_sentences(data("slot_cases"), lambda c: (c["set"], c["group"]), read.yellow_true, lambda c, t: cube(c["setup"]))


def test_vls():
    check_sentences(data("vls_cases"), lambda c: (c["set"], c["group"]), read.yellow_true, plain(more_sets.VLS_GOAL))


def test_cls():
    """With the slot's corner in the slot the top can be turned, so the others are told apart from every side."""
    check_sentences(data("cls_cases"), lambda c: c["group"], read.yellow_true, plain(more_sets.VLS_GOAL),
                    lambda c: TURNS if c["group"].startswith("In") else ("",))


def test_ell():
    cases = [c for c in data("ell_cases")]
    check_sentences(cases, lambda c: c["group"], read.edge_true, plain(more_sets.SOLVED))


def test_eo4a():
    """The edge at the back underneath cannot be seen, and no clue names it."""
    seen = set()
    for c in data("roux_cases"):
        if c["set"] != "eo4a":
            continue
        now = plain(more_sets.EO_GOAL)(c, "")
        top, low = read.sentences(c["clue"])
        assert len(c["clue"].split()) <= 30 and "back underneath" not in c["clue"]
        bad = [n for n, at in read.TOP_EDGES.items() if now[at, read.U] == "s"]
        want = ("All four top edges are bad." if len(bad) == 4 else
                f"Bad on top: {', '.join(bad[:-1]) + ' and ' + bad[-1] if len(bad) > 1 else bad[0]}." if bad else "All four top edges are good.")
        assert sorted(read.names(top[:-1])) == sorted(read.names(want[:-1])), (c["id"], top, want)
        colour = "white or yellow" if now[(0, -1, 1), read.F] == "o" else "a side colour"
        assert low == f"The edge at the bottom front shows {colour} in front.", c["id"]
        seen.add(c["clue"])
    assert len(seen) == 11
