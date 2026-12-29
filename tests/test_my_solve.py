"""My solve, step by step. Solves are built backwards on the simulator (the scramble is the solve undone), so the step
every move belongs to is known, and the split must give exactly those steps back."""
import random
import time

import pytest
from fastapi.testclient import TestClient

from app import main
from pipeline import solve_split as ss
from pipeline.cube import Cube, parse_moves
from pipeline.scrambles import dataset, inverse

client = TestClient(main.app)
CASES = dataset()["stages"]
TOPS = ["", "U", "U2", "U'"]
FACES = "UDRLFB"


def centres(cube):
    return tuple(sorted((n, c) for p, n, c in cube.stickers if p == n))


def stays_level(moves):
    """No rotation left over at the end, so the moves after it mean the same."""
    return centres(Cube.solved().apply(moves)) == centres(Cube.solved())


def trim(moves):
    moves = list(moves)
    while moves and moves[-1][0] in "Uy":
        moves.pop()
    return moves


def pair_algs():
    out = []
    for c in CASES["f2l"]:
        for i in c["slots"]["FR"]["algs"]:
            a = c["algs"][i]
            moves = trim(parse_moves(f"{a.get('pre_auf', '')} {a['alg']}"))
            if not a["disturbs_other_slots"] and stays_level(moves) and Cube.solved().apply(inverse(" ".join(moves))).f2l_solved() is False:
                out.append(moves)
    return out


def listed(stage):
    return [(str(c["id"]), trim(parse_moves(a["alg"]))) for c in CASES[stage] for a in c["algs"] if stays_level(trim(parse_moves(a["alg"])))]


PAIRS, OLLS, PLLS = pair_algs(), listed("oll"), listed("pll")


def random_moves(rng, n):
    out = []
    while len(out) < n:
        f = rng.choice(FACES)
        if not out or out[-1][0] != f:
            out.append(f + rng.choice(["", "2", "'"]))
    return out


def cross_whole(cube):
    """Written apart from the code under test: the four edges with the bottom colour match the centres."""
    at = {}
    for p, n, c in cube.stickers:
        at.setdefault(p, {})[n] = c
    colour = {p: next(iter(m.values())) for p, m in at.items() if len(m) == 1}
    return all(at[p][n] == colour[n] for p in at if p[1] == -1 and sum(map(abs, p)) == 2 for n in at[p])


def build(parts, turn=()):
    """``parts`` = [(kind, moves)] -> (scramble, solution) as a person would type them."""
    solution = [m for _, moves in parts for m in moves]
    return " ".join([*turn, inverse(" ".join(solution))]), " ".join(solution)


def made(rng, skip_oll=False, skip_pll=False, two_oll=None, two_pll=None):
    """A CFOP solve with known steps: [(kind, case, moves)]."""
    turn = [rng.choice(["", "x", "x'", "x2", "z", "z'"])] if rng.random() < .9 else []
    turn = [t for t in turn if t]
    inspect = [rng.choice(["x2", "y", "z'", "x y"])] if rng.random() < .3 else []
    inspect = parse_moves(" ".join(inspect))
    cross = random_moves(rng, rng.randint(5, 9))
    parts, at = [("cross", None, inspect + cross)], 0
    for slot in rng.sample(range(4), 4):
        by, at = (slot - at) % 4, slot
        spin = [["y"], ["y2"], ["y'"]][by - 1] if by else []
        top = [rng.choice(["U", "U'", "U2"])] if rng.random() < .3 else []
        parts.append(("pair", None, spin + top + rng.choice(PAIRS)))
    if not skip_oll:
        oid, alg = rng.choice(OLLS)
        top = [t for t in [rng.choice(TOPS)] if t]
        parts.append(("oll", oid, top + alg))
    if not skip_pll:
        pid, alg = rng.choice(PLLS)
        top = [t for t in [rng.choice(TOPS)] if t]
        parts.append(("pll", pid, top + alg))
    last = [t for t in [rng.choice(TOPS)] if t]
    if last:
        parts.append(("last", None, last))
    scramble, solution = build([(k, m) for k, _, m in parts], turn)
    return scramble, solution, parts, turn, inspect + cross


def steps_of(r):
    return [s for s in r["steps"]]


def check(scramble, solution, parts, turn, first):
    r = ss.split(scramble, solution, CASES)
    assert r["solved"] and r["cfop"], (scramble, solution, r)
    want, at = [], 0
    for kind, case, moves in parts:
        want.append((kind, at, at + len(moves), case))
        at += len(moves)
    got = [(s["kind"], s["from"], s["to"], s.get("case", [None, None])[1] if s["kind"] in ("oll", "pll") else None)
           for s in r["steps"] if not s.get("skip")]
    assert got == want, (scramble, solution, [s["name"] for s in r["steps"]])
    bottom = next(c for p, n, c in Cube.solved().apply(["z2", *turn]).stickers if p == n == (0, -1, 0))
    assert r["colour"] == ss.COLOUR[bottom]
    assert sum(s["turns"] for s in r["steps"]) == r["turns"] == ss.turns(parse_moves(solution))
    assert sum(s["rotations"] for s in r["steps"]) == r["rotations"]
    return r


def early(scramble, turn, first):
    """A solve where the random cross was whole before its last move is not the one that was meant."""
    cube = Cube.solved().apply(f"z2 {scramble}")
    for i, m in enumerate(first[:-1]):
        cube = cube.apply([m])
        held = cube
        if i + 1 >= sum(x[0] in "xyz" for x in first) and cross_whole(held):
            return True
    return False


def some_solve(seed, **kw):
    for k in range(50):
        rng = random.Random(f"{seed}-{k}")
        got = made(rng, **kw)
        if not early(got[0], got[3], got[4]):
            return got
    raise AssertionError("no clean solve")


def test_300_random_solves_come_back_with_exactly_their_steps():
    """Catches a boundary one move off, a wrong cross colour, a wrong OLL or PLL name."""
    colours = set()
    for seed in range(300):
        r = check(*some_solve(seed))
        colours.add(r["colour"])
        pairs = [s for s in r["steps"] if s["kind"] == "pair"]
        assert len(pairs) == 4 and all("beside" in s for s in pairs)
    assert colours == set(ss.COLOUR.values())


@pytest.mark.parametrize("oll,pll", [(True, False), (False, True), (True, True)])
def test_skips_are_said(oll, pll):
    for seed in range(20):
        r = check(*some_solve(f"skip{oll}{pll}{seed}", skip_oll=oll, skip_pll=pll))
        names = [s["name"] for s in r["steps"] if s.get("skip")]
        assert names == ["OLL skip"] * oll + ["PLL skip"] * pll


def test_the_shortest_cross_and_the_listed_pair_ways_do_what_they_say():
    """Catches a cross or a pair alg given for the wrong colour, frame or slot."""
    for seed in range(60):
        scramble, solution, parts, turn, first = some_solve(f"ways{seed}")
        r = ss.split(scramble, solution, CASES)
        cube, col = Cube.solved().apply(f"z2 {scramble}"), next(c for c in ss.COLOURS if ss.COLOUR[c.colour] == r["colour"])
        states = [cube]
        for m in r["moves"]:
            states.append(states[-1].apply([m]))
        cross = r["steps"][0]
        start = states[sum(1 for i, m in enumerate(r["moves"]) if all(x[0] in "xyz" for x in r["moves"][:i + 1]))]
        held = start.apply(ss.TO_BOTTOM[ss.FACE[ss._centres(start)[col.colour]]])
        for alg in cross["beside"]["algs"]:
            assert cross_whole(held.apply(alg)) and len(alg.split()) == cross["beside"]["turns"] <= cross["turns"]
        for s in (s for s in r["steps"] if s["kind"] == "pair"):
            before = states[s["from"]]
            had = col.done(ss._home(before))
            now = before.apply(ss.TO_BOTTOM[ss.FACE[ss._centres(before)[col.colour]]])
            front = s["beside"]["hold"].split(" in front")[0]
            for spin in ("", "y", "y2", "y'"):
                turned = now.apply(spin) if spin else now
                if ss.COLOUR[{ss.FACE[n]: c for c, n in ss._centres(turned).items()}["F"]] == front:
                    break
            done = col.done(ss._home(turned.apply(s["beside"]["alg"])))
            assert len(done) > len(had) and had <= done and col.crossed(ss._home(turned.apply(s["beside"]["alg"])))


def test_an_xcross_is_named_and_the_other_pairs_follow():
    clean = 0
    for seed in range(20):
        rng = random.Random(f"x{seed}")
        first = random_moves(rng, 9)
        rest, at = [("cross", first)], 0
        for slot in rng.sample(range(1, 4), 3):
            by, at = (slot - at) % 4, slot
            rest.append(("pair", ([["y"], ["y2"], ["y'"]][by - 1] if by else []) + rng.choice(PAIRS)))
        oid, alg = rng.choice(OLLS)
        rest.append(("oll", alg))
        r = ss.split(*build(rest), CASES)
        if r["steps"][0]["to"] < 9:                                # the last random moves turned nothing that matters
            continue
        clean += 1
        assert r["steps"][0]["name"].startswith("XCross with the ") and r["steps"][0]["to"] == 9, r["steps"]
        assert [s["name"].split(":")[0] for s in r["steps"][1:4]] == ["Pair 2", "Pair 3", "Pair 4"]
        assert [s["to"] - s["from"] for s in r["steps"][1:5]] == [len(m) for _, m in rest[1:]]
    assert clean >= 10


def test_two_pairs_finished_by_one_move_are_one_step():
    cross, both = ["F", "R", "D"], ["R2", "F", "R2", "F'"]
    third, fourth = ["y'", *PAIRS[0]], ["y'", *PAIRS[0]]
    r = ss.split(*build([("cross", cross), ("pair", both), ("pair", third), ("pair", fourth)]), CASES)
    assert r["cfop"]
    two = [s for s in r["steps"] if s.get("together")]
    assert len(two) == 1 and two[0]["moves"] == both and two[0]["name"].startswith("Pairs 1 and 2: ") and "beside" not in two[0]


def test_a_pair_taken_out_for_a_moment_keeps_its_first_time():
    rng = random.Random(7)
    a, b = ["U", *PAIRS[0]], ["y", *PAIRS[1]]
    detour = ["R", "U", "R'", "R", "U'", "R'"]
    parts = [("cross", ["F", "D", "L"]), ("pair", a), ("pair", detour + b), ("pair", ["y", *rng.choice(PAIRS)]), ("pair", ["y", *rng.choice(PAIRS)])]
    r = ss.split(*build(parts), CASES)
    assert [s["to"] - s["from"] for s in r["steps"] if s["kind"] == "pair"] == [len(m) for _, m in parts[1:]], r["steps"]


def alg_of(stage, cid):
    return next(c for c in CASES[stage] if str(c["id"]) == cid)["algs"][0]["alg"]


def test_two_look_last_layer():
    """Catches one 2-look step reported as a single case with the wrong name."""
    pairs = [("pair", PAIRS[0])] + [("pair", ["y", *PAIRS[0]]) for _ in range(3)]
    looks = [("oll", parse_moves("F R U R' U' F'")), ("oll", parse_moves("R U R' U R U2 R'")),
             ("pll", parse_moves(alg_of("pll", "T"))), ("pll", parse_moves(alg_of("pll", "Ua")))]
    r = ss.split(*build([("cross", ["F", "D", "L"]), *pairs, *looks]), CASES, lambda s, i: alg_of(s, i))
    last = [s for s in r["steps"] if s["kind"] in ("oll", "pll")]
    assert [s["name"].split(":")[0] for s in last] == ["2-look OLL, first look", "2-look OLL, second look", "2-look PLL, first look", "2-look PLL, second look"]
    assert [s["to"] - s["from"] for s in last] == [len(m) for _, m in looks]
    assert last[1]["case"][0] == "oll" and last[1]["case"][1] in ("26", "27") and last[3]["case"] == ["pll", "Ua"]
    assert any("Two looks took" in x["text"] and x["case"][0] == "oll" for x in r["remarks"])


def test_a_one_alg_oll_is_not_called_two_look():
    for seed in range(60):
        r = ss.split(*some_solve(f"one{seed}")[:2], CASES)
        assert not any("2-look" in s["name"] for s in r["steps"])


def test_wide_and_slice_turns_are_followed():
    """R is r then M, U is u then E, F is f then S'. The steps and cases must not change."""
    swap = {"R": "r M", "U": "u E", "F": "f S'", "R'": "r' M'", "U'": "u' E'", "F'": "f' S", "R2": "r2 M2", "U2": "u2 E2", "F2": "f2 S2"}
    for seed in range(30):
        scramble, solution, *_ = some_solve(f"wide{seed}")
        plain = ss.split(scramble, solution, CASES)
        wide = ss.split(scramble, " ".join(swap.get(m, m) for m in solution.split()), CASES)
        assert wide["cfop"]
        key = lambda r: [(s["kind"], s["name"], s.get("case")) for s in r["steps"]]
        assert key(wide) == key(plain)
        assert wide["turns"] > plain["turns"]


def test_remarks_name_the_long_steps_only():
    scramble, solution = build([("cross", ["F", "R", "U", "U'", "D", "D", "D", "D", "R'", "F'", "L", "D"])]
                               + [("pair", PAIRS[0])] + [("pair", ["y", *PAIRS[0]]) for _ in range(3)])
    r = ss.split(scramble, solution, CASES)
    assert r["remarks"][0]["go"] == "cross" and r["remarks"][0]["text"].startswith("The cross took 12 turns.")
    short = ss.split(*build([("cross", ["F", "D", "L"]), ("pair", PAIRS[0])] + [("pair", ["y", *PAIRS[0]]) for _ in range(3)]), CASES)
    assert short["remarks"] == []


def test_a_solve_that_is_not_cfop_gets_a_count_only():
    for seed in range(10):
        s = " ".join(random_moves(random.Random(seed), 40))
        r = ss.split(s, inverse(s), CASES)
        assert r["solved"] and not r["cfop"] and "steps" not in r and r["turns"] == 40 and r["rotations"] == 0


def test_comments_lines_and_brackets_are_read():
    moves = ss.read("x2 // inspection\n(R U R' U') Rw U2' M' // pair ’\n\nF’,R2'", "solution")
    assert moves == ["x2", "R", "U", "R'", "U'", "r", "U2", "M'", "F'", "R2"]
    assert ss.read("R U R'U'", "solution") == ["R", "U", "R'", "U'"]


@pytest.mark.parametrize("text,word,line,at", [("R U Q F", "Q", 1, 3), ("R U\nF2 hello", "hello", 2, 2), ("R X", "X", 1, 2),
                                               ("R U4", "U4", 1, 2), ("m U", "m", 1, 1), ("R U // ok\n3Rw", "3Rw", 2, 1),
                                               ("<b>", "<b>", 1, 1)])
def test_a_wrong_word_is_named_with_its_place(text, word, line, at):
    for body in ({"scramble": text, "solution": "R"}, {"scramble": "R", "solution": text}):
        r = client.post("/api/my-solve", json=body)
        assert r.status_code == 422
        assert f'"{word}" (line {line}, word {at})' in r.json()["detail"]


@pytest.mark.parametrize("body", [{}, {"scramble": "R"}, {"scramble": 5, "solution": "R"}, {"scramble": "", "solution": "R"},
                                  {"scramble": "R", "solution": " // nothing"}, {"scramble": "R R'", "solution": "U"},
                                  {"scramble": "R " * 3000, "solution": "R"}, {"scramble": "R", "solution": "U " * 500}])
def test_other_bad_input_is_refused(body):
    r = client.post("/api/my-solve", json=body)
    assert r.status_code == 422 and isinstance(r.json()["detail"], str)


def left(state_is_after):
    """The message for a solution that stops with the cube as ``state_is_after`` leaves a solved one."""
    r = ss.split(state_is_after, "y y'", CASES)
    assert not r["solved"]
    return r["left"]


def test_what_is_left_is_said():
    assert left("R U R' U R U2 R'") == "The F2L is done (cross on yellow), the last layer is not."
    assert "the OLL are done" in left(alg_of("pll", "T"))
    assert left("R").startswith("Only one turn is missing at the end: R'")
    assert left("R U R' U'") == "The yellow cross and 3 of the 4 pairs are done, the rest is not."
    assert "pieces are not in their place" in left(" ".join(random_moves(random.Random(3), 30)))


def test_your_chosen_alg_stands_beside_the_case():
    pairs = [("pair", PAIRS[0])] + [("pair", ["y", *PAIRS[0]]) for _ in range(3)]
    scramble, solution = build([("cross", ["F", "D", "L"]), *pairs, ("pll", parse_moves(alg_of("pll", "Aa")))])
    case = next(c for c in CASES["pll"] if c["id"] == "Aa")
    def beside():
        r = client.post("/api/my-solve", json={"scramble": scramble, "solution": solution}).json()
        return next(s for s in r["steps"] if s["kind"] == "pll")["beside"]["alg"]
    assert beside() == case["algs"][0]["alg"]
    client.put("/api/state/pll/Aa", json={"active_alg": 1})
    try:
        assert beside() == case["algs"][1]["alg"]
    finally:
        client.put("/api/state/pll/Aa", json={"active_alg": 0})


def test_a_solve_is_split_well_within_a_second():
    scramble, solution, *_ = some_solve("time")
    ss.split(scramble, solution, CASES)                  # the tables are read once
    start = time.perf_counter()
    ss.split(scramble, solution, CASES)
    assert time.perf_counter() - start < .5
