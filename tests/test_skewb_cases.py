"""The Skewb library: every last layer there is, every alg checked, clues that tell the cases apart."""
import random
import re

from pipeline import skewb
from pipeline import skewb_cases as sc

CASES = sc.load()["cases"]
SET = lambda s: [c for c in CASES if c["set"] == s]
FULL = SET("centres") + SET("all")
TWISTED = SET("twist-corners") + SET("twist")
LAYERED = [c for c in CASES if c not in TWISTED]


def goal(c):
    return sc.corners_done if c["set"] in ("corners", "twist-corners") else skewb.solved


def test_every_last_layer_is_there():
    states = sc._states()
    count = {}
    for s in states:
        k = sc.key(s)
        count[k] = count.get(k, 0) + 1
    mine = {sc.key(skewb.state(c["net"])): c for c in FULL}
    assert len(states) == 540 and len(mine) == len(FULL) == 134 and set(count) - set(mine) == {sc.key(skewb.play(""))}
    assert all(c["odds"] == count[k] for k, c in mine.items())
    assert len(SET("centres")) == 14 and len(SET("all")) == 120 and len({c["id"] for c in LAYERED}) == len(LAYERED) == 136 and len(TWISTED) == 54
    assert [c["id"] for c in SET("corners")] == ["corners-pi", "corners-peanut"] and [c["odds"] for c in SET("corners")] == [240, 240]
    for c in FULL:
        assert sc.corners_done(skewb.state(c["net"])) == (c["set"] == "centres")


def test_every_alg_does_its_case():
    for c in CASES:
        assert c["algs"]
        for a in c["algs"]:
            assert goal(c)(sc.play(sc.join(a["turn"], a["alg"], a["last"]), sc.play(c["setup"]))), (c["id"], a)
            assert a["moves"] == sc.length(a["alg"]) and a["from"] in ("scdb", "solver", "app")
    assert any("S" in a["alg"] for c in FULL for a in c["algs"]) and any("H" in a["alg"] for c in FULL for a in c["algs"])


def test_the_first_alg_is_a_good_one_to_learn():
    for c in FULL:
        listed = [a["alg"] for a in c["algs"] if a["from"] == "scdb"]
        if listed:
            assert c["algs"][0]["alg"] == listed[0]
            triggers = [n for a in listed if (n := sc._triggers(a))]
            assert sc._triggers(listed[0]) == (min(triggers) if triggers else 0), c["id"]
    for c in SET("corners") + SET("centres"):
        assert c["algs"][0]["turn"] == "", c["id"]


def test_the_shortest_is_there():
    for c in FULL:
        best = skewb.solve(c["net"], 1)["moves"]
        assert min(a["moves"] for a in c["algs"]) == best and all(a["shortest"] == (a["moves"] == best) for a in c["algs"])


def test_pictures_have_the_layer_at_the_bottom():
    for c in LAYERED:
        assert c["net"] == skewb.net(c["setup"], "scdb") and c["net"]["D"] == "WWWWW" and sc.layer(skewb.state(c["net"]))
    # in one alg for all the corners are held as in their own case
    for corners in SET("corners"):
        same = sc.upper(skewb.state(corners["net"]))
        assert sum(sc.upper(skewb.state(c["net"])) == same for c in SET("all")) == 60


def test_clues_tell_the_cases_apart():
    for s in sc.SETS:
        assert len({c["clue"] for c in SET(s)}) == len(SET(s))
    seen = {}
    for c in LAYERED:
        for v in [c, *c["angles"]]:
            text = v["clue"]
            corners = sc.upper(skewb.state(v["net"])) if c["set"] == "all" else ""
            assert seen.setdefault((c["set"], corners, text), c["id"]) == c["id"], text
            assert "no " not in text.lower() and " not " not in text
    assert all(c["clue"].startswith(("Pi. ", "Peanut. ")) for c in SET("all"))


# Read back from the words: the three centres you see and the yellow on the upper corners
_SIDE = {"front": "F", "top": "U", "right": "R", "back": "B", "left": "L"}
_HAS = {"G": "F", "O": "R", "B": "B", "R": "L", "Y": "U", "W": "D"}
_YELLOW = {"in front": {"at the left": ["UFL"], "at the right": ["UFR"], "at both ends": ["UFL", "UFR"]},
           "on the right": {"at the near end": ["UFR"], "at the far end": ["UBR"], "at both ends": ["UFR", "UBR"]}}
_CORNER = {"front left": "UFL", "front right": "UFR", "back right": "UBR", "back left": "UBL"}


def _face_of_yellow(s, name):
    return next(skewb.FACES[i // 5] for i in skewb.SLOTS[name] if s[i] == "Y")


def _centre(s, f):
    return _HAS[s[skewb.CENTRE[f]]]


def _said_yellow(line, s):
    want = {f: set() for f in "FRU"}
    for words, ends in _YELLOW.items():
        for end, names in ends.items():
            if f"{words} {end}" in line:
                want[words == "in front" and "F" or "R"] |= set(names)
    if "on top at the " in line:
        want["U"] = {_CORNER[n] for n in re.split(", | and ", line.split("on top at the ")[1].rstrip("."))}
    seen = {f: {n for n in _CORNER.values() if _face_of_yellow(s, n) == f} for f in "FRU"}
    if line.startswith("The only yellow"):
        return seen == want
    assert any(want.values()), line
    return all(want[f] <= seen[f] for f in "FRU")


def _said_centres(line, s):
    if m := re.fullmatch(r"The (\w+) and (\w+) centres trade places\.", line):
        a, b = _SIDE[m[1]], _SIDE[m[2]]
        return _centre(s, a) == b and _centre(s, b) == a
    if line.startswith("Centres: "):
        parts = [re.fullmatch(r"(front|top|right) (?:(home)|from (\w+))", p).groups() for p in line[9:-1].split(", ")]
        return all(_centre(s, _SIDE[at]) == _SIDE[at if home else to] for at, home, to in parts)
    for part in line.rstrip(".").split(", "):
        m = re.fullmatch(r"(?i:the) (front|top|right)(?: centre| one)? (?:(is home)|(?:shows )?(yellow|the (\w+?)(?: side)?'s(?: colour)?))", part)
        assert m, f"cannot read: {line}"
        to = m[1] if m[2] else "top" if m[3] == "yellow" else m[4]
        if _centre(s, _SIDE[m[1]]) != _SIDE[to]:
            return False
    return True


def _true(text, s, white=None):
    for line in (x.rstrip(".") + "." for x in text.split(". ")):
        if line in ("Pi.", "Peanut."):
            continue
        if line.startswith("Corner white "):
            ok = white == ("front" if "front" in line else "right")
        elif "ellow" in line and "centre" not in line and "Centres" not in line:
            ok = _said_yellow(line, s)
        else:
            ok = _said_centres(line, s)
        if not ok:
            return False
    return True


def test_what_a_clue_says_is_seen_and_fits_no_other_case():
    """Catches a long clue, a wrong one, and one that also fits another case of its set."""
    for s in sc.SETS + ("twist", "twist-corners"):
        mine = SET(s)
        views = {c["id"]: [c, *c["angles"]] for c in mine}
        for c in mine:
            for v in views[c["id"]]:
                at, text = skewb.state(v["net"]), v["clue"]
                white = sc.twist_kind(at)[0] if s.startswith("twist") else None
                assert len(text.split()) <= 30, (c["id"], text)
                assert _true(text, at, white), (c["id"], text)
                for o in mine:
                    for w in views[o["id"]] if o is not c else []:
                        other = skewb.state(w["net"])
                        if s == "all" and sc.upper(other) != sc.upper(at):
                            continue
                        theirs = sc.twist_kind(other)[0] if s.startswith("twist") else None
                        assert not _true(text, other, theirs), (c["id"], o["id"], text)


def test_a_case_is_known_however_it_is_held():
    rng = random.Random(2)
    for c in CASES:
        r = rng.choice(skewb.rotations())[0]
        got = sc.which(skewb.net(sc.join(c["setup"], r), "scdb"))
        assert any(w["case"] == c["id"] and w["bottom"] == "white" for w in got), (c["id"], r)
        for w in got:                                                    # now and then a second layer is solved too
            assert goal(sc.by_id()[w["case"]])(sc.play(sc.join(w["turn"], w["alg"]), skewb.state(w["net"])))
        if c["set"] in sc.TWIST:
            assert {w["set"] for w in got} >= {c["set"]}
        if c["set"] == "all":
            assert {w["set"] for w in got} >= {"corners", "all"}
    assert sc.which(skewb.net("")) == []


def test_own_algs():
    for cid in ("corners-pi", "all-1a"):
        c = sc.by_id()[cid]
        for a in c["algs"]:
            got = sc.check(cid, sc.join(a["turn"], a["alg"]))
            assert got and got["moves"] == a["moves"]
        assert not sc.check(cid, "R r")


def test_drills_lead_to_the_case():
    rng = random.Random(7)
    for c in CASES:
        d = sc.drill(c["id"], rng)
        assert set(d["scramble"]) <= set("RULB' ")
        assert c["id"] in [w["case"] for w in sc.which(skewb.net(d["scramble"]))]


def test_text_has_no_long_dashes():
    text = str(sc.load())
    assert "\u2014" not in text and "\u2013" not in text
