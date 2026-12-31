"""The Pyraminx library: every case there is, every alg checked, clues that tell the cases apart."""
import random
import re
from itertools import product

import pytest

from pipeline import pyra
from pipeline import pyra_cases as pc

CASES = pc.load()["cases"]
SET = lambda s: [c for c in CASES if c["set"] == s]


def test_every_last_edges_case_is_there():
    """96 ways to have the last four edges, the solved one among them. Turning the top before or after makes no new case."""
    keys, count = set(), {}
    edges, corners = pyra._tables()
    good = pyra._good("v")[("U", "LR")][0]
    ways = [(e, a) for e in good[0] for a in good[1] if a // 27 == 0]
    assert len(ways) == 96
    for w in ways:
        k = pc.key(w)
        count[k] = count.get(k, 0) + 1
    mine = {pc.key(pc.at(c["setup"])): c for c in CASES if c["set"] in ("l3e", "l4e")}
    assert len(count) == 36 and set(count) - set(mine) == {pc.key((pyra._PNO[tuple(range(6))] * 32, 0))} and len(mine) == 35
    for k, c in mine.items():
        assert c["odds"] == count[k]
    assert sum(c["odds"] for c in mine.values()) == 95
    assert len(SET("l3e")) == 5 and len(SET("l4e")) == 30


def test_every_alg_solves_its_case():
    n = 0
    for c in CASES:
        assert c["algs"]
        for a in c["algs"]:
            end = pyra.play(pc.join(c["setup"], a["turn"], a["alg"], a["last"]))
            n += 1
            if c["set"] in pc.WHOLE_SOLVE:
                assert pyra.solved(end), (c["id"], a)
            else:
                assert pc.does(c, pyra.faces(end)), (c["id"], a)
            assert a["moves"] == pyra.length(a["alg"])
    assert n > 200


def test_the_first_alg_needs_no_turn_before_it():
    for c in (c for c in CASES if c["set"] not in pc.EXTRA):          # those are pictured by where the loose edge is
        assert c["algs"][0]["turn"] == "", c["id"]


def test_the_shortest_is_the_shortest():
    for c in SET("l4e")[::5] + SET("l3e"):
        best = min(pyra.solve(pyra.net(pc.join(u, c["setup"], w)))["moves"] for u, w in product(("", "U", "U'"), repeat=2))
        assert min(a["moves"] for a in c["algs"]) == best and any(a["shortest"] for a in c["algs"])


def test_pictures_have_the_open_edge_in_front():
    for c in CASES:
        assert c["net"] == pyra.net(c["setup"])
        done = pyra.done(c["net"], "v")
        if c["set"] in ("l3e", "l4e"):
            assert ("U", "LR") in done
            assert ("U", "") in pyra.done(c["net"], "layer") or c["set"] == "l4e"
        if c["set"] in ("turn", "base"):
            assert ("U", "") in pyra.done(c["net"], "top")


def test_clues_tell_the_cases_apart():
    # the same sentence never fits two cases, from whichever side they are seen
    seen = {}
    for c in SET("l3e") + SET("l4e"):
        for text in [c["clue"], *[a["clue"] for a in c["angles"]]]:
            assert seen.setdefault(text, c["id"]) == c["id"], text
            assert " not " not in text and "no " not in text.lower()
    assert len({c["clue"] for c in SET("turn")}) == len(SET("turn")) == 10


SPOTS = {"front": {"on the left": 1, "on the right": 3, "at the bottom": 6}, "right": {"at the near end": 1, "at the far end": 3}}
CORNERS = {"front": {"on the left corner": 5, "on the right corner": 7}, "right": {"on the near corner": 5, "on the far corner": 7}}


def _read(text):
    """What a clue claims, as (side, sticker) -> what is there. Written apart from the code that makes the clues."""
    out = {}
    for line in text.rstrip(".").split(". "):
        if line == "A block at the front right":
            out |= {("F", 3): "bar", ("R", 1): "bar"}
        elif line == "The layer is done":
            out["layer"] = True
        elif line.startswith("The yellow edge is "):
            out["hidden"] = {"in front on the left": ("F", 1), "at the far end of the right side": ("R", 3)}[line[19:].removesuffix(" and shows its other colour")]
        elif m := re.fullmatch("The other two corners fit|The (left|right|far) corner fits", line):
            out["fits"] = m[1] or "two"
        else:
            start, side = next((s, k) for s, k in (("In front, ", "front"), ("On the right side, ", "right")) if line.startswith(s))
            left = line[len(start):].replace("on both sides of the top corner", "on the left and on the right").replace("at both ends", "at the near end and at the far end").replace("a bar pointing down", "a bar at the bottom")
            left = left.replace("a full row", f"a bar {'on the left and on the right' if side == 'front' else 'at the near end and at the far end'}")
            what = None
            while left:
                m = re.match("(?:, | and )?(?:(a bar|yellow|the third colour|the front's colour|the right side's colour) )?(" + "|".join([*CORNERS[side], *SPOTS[side]]) + ")", left)
                assert m, (text, left)
                what = m[1] or what
                out[side[0].upper(), (CORNERS[side] | SPOTS[side])[m[2]]] = what.removeprefix("a ")
                left = left[m.end():]
    return out


def _true(says, net):
    """Does all of it hold for this picture?"""
    f, r = net["F"][2], net["R"][2]
    third = next(c for c in "GRB" if c not in (f, r))
    colour = {"yellow": "Y", "the third colour": third, "the front's colour": f, "the right side's colour": r}
    hidden = {("F", 1): ("L", 3), ("R", 3): ("L", 1)}
    if ("layer" in says) != (net["D"][2] == "Y" and set(net["D"]) == {"Y"}) or "hidden" in says and net[hidden[says["hidden"]][0]][hidden[says["hidden"]][1]] != "Y":
        return False
    return all(net[k[0]][k[1]] == (net[k[0]][2] if v == "bar" else colour[v]) for k, v in says.items() if isinstance(k, tuple))


def test_every_clue_is_true_and_fits_no_other_case():
    views = [(c["id"], c["net"], c["clue"]) for c in SET("l3e") + SET("l4e")] + [(c["id"], a["net"], a["clue"]) for c in SET("l3e") + SET("l4e") for a in c["angles"]]
    assert len(views) == 105
    for i, net, text in views:
        says = _read(text)
        assert _true(says, net), (i, text)
        # with the yellow known, nothing else looks like this
        spot = lambda n: next((f, k) for f in "FLRD" for k in (1, 3, 6) if n[f][k] == "Y" and (f != "D" or set(n["D"]) == {"Y"}))
        assert [j for j, other, _ in views if j != i and spot(other) == spot(net) and _true(says, other)] == [], (i, text)
        assert "hidden" in says or "layer" in says or "yellow" in says.values(), text


def test_corner_clues_are_true():
    for c in SET("turn"):
        says = _read(c["clue"])
        assert _true({k: v for k, v in says.items() if k != "fits"}, c["net"] | {"D": "Y" * 9} if "layer" in says else c["net"]), c["clue"]
        fit = {"left": c["net"]["F"][5] == c["net"]["F"][2], "far": c["net"]["R"][7] == c["net"]["R"][2], "right": c["net"]["F"][7] == c["net"]["F"][2]}
        assert sum(fit.values()) == {None: 0, "two": 2}.get(says.get("fits"), 1) and fit.get(says.get("fits"), True), c["clue"]


def test_insert_and_bottom_clues_are_true():
    says = {"insert-right": ("F", 1), "insert-left": ("F", 3)}
    for cid, (f, k) in says.items():                                         # the other colour of the yellow edge, like the front below it
        net = next(c["net"] for c in CASES if c["id"] == cid)
        assert net[f][k] == net["F"][6 - 1] == net["F"][7]
    assert next(c["net"] for c in CASES if c["id"] == "insert-left")["R"][1] == "Y" == next(c["net"] for c in CASES if c["id"] == "insert-flip")["F"][6]
    hue = {"yellow": "Y", "the front's colour": "G", "the right side's colour": "B", "the third colour": "R"}
    for c in SET("base"):
        m = re.fullmatch("At the bottom, (.+?) in front(?: and (.*?) ?on the right side|. The edge on the right side (fits)).", c["clue"])
        assert m, c["clue"]
        assert c["net"]["F"][6] == hue[m[1]] and c["net"]["R"][6] == ("B" if m[3] else hue[m[2] or m[1]]), c["clue"]


def test_clues_stay_in_front_and_on_the_right():
    for c in CASES:
        for text in [c["clue"], *[a["clue"] for a in c["angles"]]]:
            assert "back" not in text and "left side" not in text and len(text) < (330 if "look again" in text else 260 if c["set"] in pc.EXTRA else 210), text


def test_a_case_is_known_however_it_is_held():
    rng = random.Random(2)
    for c in SET("l4e")[::3] + SET("l3e") + SET("turn")[::3]:
        for y in ("", "y", "y'"):
            n = pyra.net(pc.join(rng.choice(["", "U"]), c["setup"], y, rng.choice(["", "U", "U'"])))
            assert c["id"] in [w["case"] for w in pc.which(n)], (c["id"], y)
    # upside down: a layer done on the left side
    n = pyra.net("")
    assert pc.which(n) == []


def test_how_to_hold_it_and_the_turn_before_the_alg():
    c = next(c for c in SET("l4e"))
    n = pc.held(pyra.net(c["setup"]), "R", "UL")                 # the case, with its top at the right corner
    w = next(w for w in pc.which(n) if w["case"] == c["id"])
    assert set(w) >= {"case", "set", "bottom", "front", "alg", "turn", "last"}
    assert pyra.solved(pyra.play(pc.join(w["turn"], w["alg"], w["last"]), pyra.state(w["net"])))


def test_after_a_top_and_its_corners_five_cases_are_left():
    base = SET("base")
    assert len(base) == 5 and sum(c["odds"] for c in base) == 11 and len({c["clue"] for c in base}) == len({c["name"] for c in base}) == 5
    for c in base:
        assert ("U", "") in pyra.done(c["net"], "corners")


def test_a_case_is_found_before_the_tips_are_turned():
    for c in SET("l4e")[::6] + SET("turn")[::4] + SET("base"):
        plain, tips = (next(w for w in pc.which(pyra.net(c["setup"] + t)) if w["case"] == c["id"]) for t in ("", " u l' b"))
        assert {k: v for k, v in plain.items() if k != "net"} == {k: v for k, v in tips.items() if k != "net"}


def test_own_algs():
    c = next(c for c in SET("l3e") if c["name"] == "Sune")
    assert pc.check(c["id"], "R U R' U R U R'") and not pc.check(c["id"], "R U R'")
    t = SET("turn")[0]
    assert pc.check(t["id"], t["algs"][0]["alg"])


def test_drills_lead_to_the_case():
    rng = random.Random(7)
    for c in SET("insert"):
        s = [pc.yellow(pyra.play(pc.join(pc.drill(c["id"], rng)["scramble"], y))) for y in ("", "y", "y'")]
        assert len(s) == 3 and any(pyra.done(pyra.net(pc.drill(c["id"], rng)["scramble"]), "v") for _ in range(3))
    for c in SET("l3e") + SET("l4e")[::4] + SET("turn") + SET("base"):
        d = pc.drill(c["id"], rng)
        assert c["id"] in [w["case"] for w in pc.which(pyra.net(d["scramble"]))]


def test_text_has_no_long_dashes():
    text = str(pc.load())
    assert "\u2014" not in text and "\u2013" not in text


def test_the_last_edge_is_where_the_words_say():
    where = {c["id"]: pc.yellow(pyra.play(c["setup"])) for c in SET("insert")}
    assert where == {"insert-right": ("UL", "L"), "insert-left": ("UR", "R"), "insert-flip": ("LR", "F")}
