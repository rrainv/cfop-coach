"""The TCLL sets of the 2x2: the cases are counted again, and every alg is played on the simulator."""
import random
from collections import Counter
from itertools import permutations, product

from pipeline import two, two_cases as tc, two_packs as p
from pipeline.cube import Cube

CASES = p.load()["cases"]


def _state(net: dict) -> tuple:
    """(which piece, how turned) for the four top corners, and how the bottom front right one is turned."""
    perm, turn = two._state(net)
    assert perm[4:] == (4, 5, 6) and turn[5] == 0 and set(perm[:4]) == {0, 1, 2, 3}
    last = -sum(turn) % 3
    assert last == 0                                                         # the back bottom left corner never moves
    return tuple(p.TOP.index(perm[s]) for s in p.TOP), tuple(turn[s] for s in p.TOP), turn[4]


def test_every_case_there_is_and_each_only_once():
    assert Counter(c["set"] for c in CASES) == {"tcllp": 43, "tcllm": 43}
    assert len({c["id"] for c in CASES}) == len({c["name"] + c["set"] for c in CASES}) == 86
    for sid, (_, k, _) in p.SETS.items():
        mine = {}
        for c in (c for c in CASES if c["set"] == sid):
            perm, twist, bottom = _state(c["net"])
            assert bottom == k
            mine[p.key_of(perm, twist)] = c
        assert len(mine) == 43 and sum(c["odds"] for c in mine.values()) == 648
        seen = Counter()
        for perm in permutations(range(4)):
            for twist in product(range(3), repeat=4):
                if (sum(twist) + k) % 3 == 0:
                    seen[p.key_of(perm, twist)] += 1
        assert seen == {key: c["odds"] for key, c in mine.items()}


def test_the_twisted_corner_shows_white_where_the_set_says():
    for c in CASES:
        face = "F" if c["set"] == "tcllp" else "R"
        assert c["net"][face][two._ROWS[face].index("DFR")] == "W", c["id"]
        assert c["net"]["D"].count("W") == 3


def test_every_alg_solves_its_case_from_the_picture():
    for c in CASES:
        assert two.net(c["setup"]) == c["net"]
        assert 2 <= len(c["algs"]) <= 6 and len({a["alg"] for a in c["algs"]}) == len(c["algs"])
        for a in c["algs"]:
            assert two.solved(Cube.solved().apply(tc.join(c["setup"], a["turn"], a["alg"], a["last"]))), (c["id"], a)
            assert a["moves"] == len(a["alg"].split()) and {m[0] for m in a["alg"].split()} <= set("RUF")
        best = [a["moves"] for a in c["algs"] if a["shortest"]]
        assert best and set(best) == {min(a["moves"] for a in c["algs"])}


def _perms() -> list:
    """Each turn as a shuffle of the 24 stickers, taken from the simulator."""
    blank = {f: "".join(chr(65 + 4 * i + j) for j in range(4)) for i, f in enumerate(two._ROWS)}
    out = []
    for m in two.TURNS:
        end = two._faces(two.play(blank, m))
        out.append(tuple(ord(x) - 65 for f in two._ROWS for x in end[f]))
    return out


def _spread(front: set, seen: set, perms: list) -> set:
    new = {"".join(s[i] for i in q) for s in front for q in perms} - seen
    seen |= new
    return new


def test_nothing_is_shorter_than_the_shortest():
    """A second search that does not use the app's table: from both ends, over stickers. A sample of the cases."""
    perms = _perms()
    flat = lambda net: "".join(net[f] for f in two._ROWS)
    home = flat(two.net(""))
    near, front = {home}, {home}
    for _ in range(5):
        front = _spread(front, near, perms)
    by_length = sorted(CASES, key=lambda c: (min(a["moves"] for a in c["algs"]), c["id"]))
    for c in [by_length[0], by_length[-1], *random.Random(3).sample(CASES, 4)]:
        least = min(a["moves"] for a in c["algs"])
        front = {flat(n) for n in p._starts(c["setup"])}
        seen = set(front)
        assert least > 5
        for _ in range(least - 1 - 5):
            front = _spread(front, seen, perms)
        assert not seen & near, (c["id"], least)                             # no way of least - 1 moves or fewer


def _true(clue: str, net: dict) -> bool:
    said = {p.say(r) for r in p.relations(net).items()}
    return all(x.strip() + "." in said for x in clue.split(".") if x.strip())


def test_a_clue_tells_its_case_from_the_others_of_its_group():
    for c in CASES:
        others = [o for o in CASES if (o["set"], o["shape"]) == (c["set"], c["shape"]) and o is not c]
        assert len({x["clue"] for x in [c, *others]}) == len(others) + 1
        assert _true(c["clue"], c["net"])
        assert not any(_true(c["clue"], n) for o in others for n in p.twins(c["net"], o["net"])), c["id"]
        for x in c["angles"]:
            assert x["net"] == two._faces(two.play(c["net"], x["turn"])) and _true(x["clue"], x["net"])
            assert not any(_true(x["clue"], n) for o in others for n in p.twins(x["net"], o["net"], x["turn"])), c["id"]


def test_a_group_is_always_seen_from_the_same_side():
    for c in CASES:
        same = [o for o in CASES if (o["set"], o["shape"]) == (c["set"], c["shape"])]
        assert len({p.twists_of(o["net"]) for o in same}) == 1 and len({o["hold"] for o in same}) == 1


def test_the_file_is_what_the_builder_makes():
    assert p.cases_of("tcllp") == [c for c in CASES if c["set"] == "tcllp"]


# ---------------- in the app ----------------
def test_the_app_has_the_sets_along_with_the_others():
    assert Counter(c["set"] for c in tc.load()["cases"]) == {"ortega": 12, "cll": 40, "eg1": 40, "eg2": 40, "leg1": 40, "tcllp": 43, "tcllm": 43}
    for c in CASES:
        assert tc.check(c["id"], c["algs"][0]["alg"]), c["id"]


def test_a_drill_scramble_and_the_finder_name_the_case():
    rng = random.Random(7)
    named = 0
    for c in CASES:
        net = two.net(tc.drill(c["id"], rng)["scramble"])
        assert p.which(net) == c["id"]
        for over in ("", "x", "z'", "x2 y"):                                  # held any way
            faces = two.net(tc.join(c["setup"], rng.choice(tc.SPIN), "y", over))
            assert p.which(faces) == c["id"], (c["id"], over)
            if not any(len(set(v)) == 1 for v in faces.values()):            # with a whole side it has an EG name as well
                assert tc.which(faces) == c["id"]
                named += 1
    assert named > 300 and p.which(two.net("")) is None


def test_the_lesson_says_what_is_true():
    import re
    from pathlib import Path
    text = Path("web/two-text.js").read_text(encoding="utf-8")
    part = text[text.index("{ id: 'tcll'"):]
    setups, algs = re.findall(r'setup: "([^"]+)"', part), re.findall(r'alg: "([^"]+)"', part)
    assert len(setups) == len(algs) == 2
    for setup, alg, sid, face in zip(setups, algs, ("tcllp", "tcllm"), "FR"):
        net = two.net(setup)
        assert p.which(net) .startswith(sid + "-") and net[face][two._ROWS[face].index("DFR")] == "W"
        assert two.solved(Cube.solved().apply(f"{setup} {alg}"))
    assert not any(c["net"]["U"] == "YYYY" for c in CASES)                   # never all yellow
    assert len({c["shape"] for c in CASES}) == 8 and len(CASES) == 86
    assert max(min(a["moves"] for a in c["algs"]) for c in CASES) == 10


def test_the_finder_works_in_any_colours():
    for c in CASES[::5]:
        for over in ("x", "z'", "x2"):                                       # a cube with another colour in the first layer
            assert p.which(two.net(tc.join(over, c["setup"]))) is not None
