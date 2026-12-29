"""The lessons and practice of 4x4 and 5x5 blindfolded: every example does what it says, every number holds on the
simulator, and the order of solving works."""
import os
import random
import re
from datetime import datetime
from functools import lru_cache

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app import bigbld_api, db
from pipeline import bigbld as bb
from pipeline import bigbld_library as lib
from pipeline import bld_moves, nxn
from tests.test_player import node, pytestmark  # noqa: F401  (needs node)

A = bb.ALPHA
N = {"fourbld": 4, "fivebld": 5}


@pytest.fixture(scope="module")
def got():
    return node("const m = await import(web + '/bigbld-text.js'); console.log(JSON.stringify([m.LESSONS, m.WHOLE5]))", None)


@pytest.fixture(scope="module")
def lessons(got):
    return got[0]


def says(lessons, event, ident):
    lesson = next(l for l in lessons[event] if l["id"] == ident)
    return " ".join([lesson["title"], lesson["about"], *lesson["text"], *[c["t"] + " " + c["p"] for c in lesson.get("cases", [])]])


def case(lessons, event, ident, title):
    return next(c for c in next(l for l in lessons[event] if l["id"] == ident)["cases"] if c["t"] == title)


def home(state, n, orbit):
    want = nxn.play("z2", n)
    return all(state[i] == want[i] for s in bb.stickers(orbit, n).values() for i in s)


def test_fourteen_and_nine_plain_lessons(lessons):
    assert [len(lessons[e]) for e in ("fourbld", "fivebld")] == [14, 9]
    for event, ls in lessons.items():
        assert len({l["id"] for l in ls}) == len(ls)
        for l in ls:
            assert l["title"] and l["level"] and l["about"].endswith(".") and l["text"], l["id"]
            words = says(lessons, event, l["id"]) + " ".join(l.get("tail", []))
            assert "\u2013" not in words and "\u2014" not in words and "!" not in words, l["id"]
            if "link" in l:
                assert l["link"][0].startswith((f"{event}/practice:", f"{event}/library:")), l["link"]


def test_the_course_goes_in_the_order_of_the_solve(lessons):
    four, five = ([l["id"] for l in lessons[e]] for e in ("fourbld", "fivebld"))
    assert four.index("centre-letters") < four.index("centre-setups") < four.index("wing-letters") < four.index("parity")
    assert five[:2] == ["from-four", "hold"] and five.index("t-commutators") < five.index("midges") < five.index("parity")
    for ls in lessons.values():                                 # each heading stands once
        heads = [l["level"] for k, l in enumerate(ls) if not k or ls[k - 1]["level"] != l["level"]]
        assert len(heads) == len(set(heads)), heads
    assert [l["level"] for l in lessons["fivebld"] if l["id"] == "midges"] == ["Middle edges"]
    # the order of the sides is told where the first letters come
    assert "top, left, front, right, back, bottom" in says(lessons, "fourbld", "centre-letters")
    # the ids people have marked are all still there
    assert sorted(four) == sorted(["start", "kinds", "wing-letters", "wing-trace", "r2", "r2-slice", "centre-letters", "centre-trace", "hold",
                                   "commutator", "centre-setups", "parity", "order", "wing-commutators"])
    assert sorted(five) == sorted(["from-four", "t-letters", "t-trace", "t-commutators", "midges", "hold", "parity", "memo", "whole"])


def test_every_example_ends_the_way_it_says(lessons):
    seen = 0
    for event, ls in lessons.items():
        for l in ls:
            for c in l.get("cases", []):
                n = c.get("n", N[event])
                s = nxn.play(c.get("setup", ""), n)
                e = nxn.play(c["alg"], n, s)
                if c["ends"] == "solved":
                    assert nxn.is_solved(e), (event, l["id"], c["t"])
                elif c["ends"] != "any":
                    assert all(home(e, n, o) for o in c["ends"].split()), (event, l["id"], c["t"])
                assert c["ends"] == "solved" or c["ends"] != "any" or e != s
                assert "M" not in c["alg"] or n == 5, "on a 4x4 M turns two layers"
                seen += 1
    assert seen > 25


def test_the_moves_named_in_the_examples_solve_the_letters_named(lessons):
    for event, ident, title, orbit, letters in [
        ("fourbld", "wing-trace", "Two letters, one cycle", "wing", "BJ"), ("fourbld", "r2", "B and D together", "wing", "BD"),
        ("fourbld", "r2-slice", "B, then C", "wing", "BC"), ("fourbld", "commutator", "The whole commutator", "x", "EB"),
        ("fourbld", "centre-setups", "A setup of one turn", "x", "AF"), ("fourbld", "wing-commutators", "Without a setup", "wing", "CJ"),
        ("fourbld", "wing-commutators", "With a setup", "wing", "JV"), ("fivebld", "t-commutators", "Without a setup", "t", "JQ"),
        ("fivebld", "t-commutators", "With a setup", "t", "IT"), ("fivebld", "midges", "Three middle edges", "midge", "AC")]:
        c = case(lessons, event, ident, title)
        n = c.get("n", N[event])
        state = nxn.play(c["setup"], n)
        out = bb.trace(state, n, orbit, letters, nxn.play("z2", n))
        assert out["wrong"] is None and out["state"] == "done", (ident, title, out)
        assert re.search(f"memo (is )?{letters}", says(lessons, event, ident)) or letters in ("BD", "BC"), (ident, letters)
    # exactly these three places go round
    assert lib.verify("x", "CEB", case(lessons, "fourbld", "commutator", "The whole commutator")["alg"])
    assert lib.verify("t", "CJQ", case(lessons, "fivebld", "t-commutators", "Without a setup")["alg"])
    assert lib.verify("wing", "KCJ", case(lessons, "fourbld", "wing-commutators", "Without a setup")["alg"])


def test_the_letters_and_buffers(lessons):
    for orbit, place in (("wing", "FDr"), ("x", "Ufr"), ("t", "Uf")):
        assert bigbld_api.names(orbit)[bb.BUFFERS[orbit]] == place and place in " ".join(
            says(lessons, e, i) for e, i in (("fourbld", "wing-letters"), ("fourbld", "centre-letters"), ("fivebld", "t-letters")))
    assert bb.BUFFERS == {"corner": "E", "midge": "B", "wing": "K", "x": "C", "t": "C"}
    assert bigbld_api.names("wing")["Q"] == "BUr" and lib._partner() == "Q"
    # clockwise round a side, the first wing on each edge carries the letter: A on the top row left of the middle, and on
    for n in (4, 5):
        e = n - 1
        assert [divmod(bb.index("wing", n)[x], n) for x in "ABCD"] == [(0, 1), (1, e), (e, e - 1), (e - 1, 0)]
        assert [divmod(bb.index("x", n)[x], n) for x in "ABCD"] == [(1, 1), (1, e - 1), (e - 1, e - 1), (e - 1, 1)]
    assert [divmod(bb.index("t", 5)[x], 5) for x in "ABCD"] == [(1, 2), (2, 3), (3, 2), (2, 1)]
    # two wings of the same colours differ in which colour the lettered sticker shows
    st, want = bb.stickers("wing", 4), nxn.solved(4)
    assert len({(want[s[0]], want[s[1]]) for s in st.values()}) == 24


def test_what_is_said_about_r2(lessons):
    table = lib.r2_table()
    hard = {x for x, r in table.items() if r["cycle"]}
    assert hard == set("ACISUW") and len(table) - len(hard) == 17
    text = says(lessons, "fourbld", "r2") + says(lessons, "fourbld", "r2-slice")
    assert "17 of the 23" in text and "A, C, I, S, U and W" in text and table["Q"]["alg"] == "2R2"
    pos = {x: bigbld_api.names("wing")[x] for x in hard}
    assert {x for x in hard if pos[x].endswith("r")} == set("CW") and {x for x in hard if pos[x].endswith("l")} == set("AISU")
    assert {x: r["trade"] for x, r in table.items() if r["trade"] != x} == {"C": "W", "W": "C"}
    assert case(lessons, "fourbld", "r2", "The letter B")["alg"] == table["B"]["alg"]
    assert case(lessons, "fourbld", "r2-slice", "B, then C")["alg"] == f"{table['B']['alg']} {table['W']['alg']}"


def test_what_is_said_about_commutators(lessons):
    x = [r["algs"][0] for r in lib.cycles("x", "C")]
    assert sum(a["length"] == 8 for a in x) > .45 * len(x) and max(a["length"] for r in lib.cycles("x", "C") for a in r["algs"][:1]) == 12
    wing = [r["algs"][0] for r in lib.cycles("wing", "K")]
    assert sum(a["length"] == 8 for a in wing) > .45 * len(wing) and {a["length"] for a in wing} <= set(range(8, 13))
    assert {r["algs"][0]["length"] for r in lib.cycles("t", "C")} <= {8, 9, 10}
    for rows in (x, wing):                                      # one setup turn is enough for most of the rest
        setups = [len(a["setup"].split()) for a in rows if a["setup"]]
        assert setups.count(1) > len(setups) / 2 and max(setups) == 2
    # "A changes only one piece on the side that B turns"
    part = nxn.play("z2 2R 2U 2R'", 4)
    top = [i for i in bb.index("x", 4).values() if i < 16]
    moved = lib._run(4, "2R 2U 2R'".split())
    assert sum(moved[i] != i for i in top) == 1 and part != nxn.play("z2", 4)


def test_what_is_said_about_parity(lessons):
    assert len(lib.WING_PARITY.split()) == 15 and len(lib.CORNER_PARITY_4.split()) == 6
    swapped = lib._run(5, lib.WING_PARITY.split())
    assert sorted(x for x, i in bb.index("wing", 5).items() if swapped[i] != i) == ["C", "I"]
    assert case(lessons, "fourbld", "parity", "The wing swap")["alg"] == lib.WING_PARITY
    assert case(lessons, "fourbld", "parity", "The corner parity alg")["alg"] == lib.corner_parity_4()["alg"]
    row = lib.parity_5("B", "D", "E", "B")
    assert case(lessons, "fivebld", "parity", "The last edge and corner")["alg"] == row["alg"]
    rng, want, seen = random.Random(3), bb.target(5), set()
    for _ in range(100):
        p = bb.memo_all(bb.held(bb.scramble(5, rng), 5), 5, want)["parity"]
        assert p["corner"] == p["midge"]
        seen.add((p["wing"], p["corner"]))
    assert len(seen) == 4


def test_habits_of_the_3x3_that_do_not_carry_over(lessons):
    wings = [i for s in bb.stickers("wing", 5).values() for i in s]
    t_perm = lib._run(5, bld_moves.T_PERM.split())
    assert any(t_perm[i] != i for i in wings)
    pairs = [(x, y) for x in A for y in A if len({bb.piece("midge", 5, c) for c in ("U", x, y)}) == 3]
    centres = lib._centre_places(5)
    bad = 0
    for x, y in pairs:
        state = lib._run(5, " ".join(s["alg"] for s in bld_moves.plan([x, y], [], "m2")).split())
        bad += any(state[i] // 25 != i // 25 for i in centres)
        assert all(state[i] == i for i in wings)
    assert bad > len(pairs) / 2 and "more than half of the pairs" in says(lessons, "fivebld", "midges")
    # while the 3x3 corner algs, shot in pairs, do nothing else on the 5x5
    for x, y in (("B", "C"), ("G", "T"), ("V", "M")):
        state = lib._run(5, " ".join(s["alg"] for s in bld_moves.plan([], [x, y], "op")).split())
        assert lib._same_to_the_eye(5, state, lib._wanted("corner", 5, "E" + x + y))


def test_the_counts(lessons):
    for n, total, orbits in ((4, 56, {"corner": 8, "wing": 24, "x": 24}), (5, 92, {"corner": 8, "midge": 12, "wing": 24, "x": 24, "t": 24})):
        assert {o: len({bb.piece(o, n, x) for x in A}) for o in bb.ORBITS[n]} == orbits
    rng = random.Random(1)
    letters = lambda n, m: {o: len(m[o]["letters"]) + 2 * len(m[o]["turned"]) for o in bb.ORBITS[n]}
    four, five, best = [], [], []
    for _ in range(60):
        state = bb.held(bb.scramble(4, rng), 4)
        four.append(letters(4, bb.memo_all(state, 4, bb.target(4))))
        best.append(min(h["letters"] for h in bb.holds(state, 4, bb.target(4))))
        five.append(letters(5, bb.memo_all(bb.held(bb.scramble(5, rng), 5), 5, bb.target(5))))
    mean = lambda v: sum(v) / len(v)
    assert 22 <= mean([m["wing"] for m in four]) <= 26                                    # "about 24 letters"
    assert 11 <= mean([m["midge"] for m in five]) <= 13                                   # "about 12"
    assert 48 <= mean([sum(m.values()) for m in four]) <= 55                              # "about 50"
    assert 3 <= mean([m["x"] for m in four]) - mean(best) <= 5                            # "about four"
    assert 81 <= mean([sum(m.values()) for m in five]) <= 88                              # "about 85"
    assert "about 24 wing letters" in says(lessons, "fourbld", "wing-trace") and "about 50" in says(lessons, "fourbld", "start")
    assert "about four" in says(lessons, "fourbld", "hold") and "85" in says(lessons, "fivebld", "memo")


def test_the_whole_solve_of_the_last_lesson(lessons, got):
    w = got[1]
    want = nxn.play("z2", 5)
    state = bb.held(w["scramble"], 5)
    assert state == nxn.play(f"z2 {w['scramble']}", 5) and w["scramble"] in says(lessons, "fivebld", "whole")
    m = bb.memo_all(state, 5, want)
    assert {o: "".join(m[o]["letters"]) for o in bb.ORBITS[5]} == w["memo"]
    assert m["parity"] == {"corner": True, "midge": True, "wing": True} and not m["corner"]["turned"] and not m["midge"]["turned"]

    def pairs(orbit):
        let, head = w["memo"][orbit], "edge" if orbit == "midge" else orbit
        return " ".join(lib.case(f"{head}-{bb.BUFFERS[orbit]}{let[i:i + 2]}")["algs"][0]["alg"] for i in range(0, len(let) - 1, 2))

    steps = [pairs("x"), pairs("t"), pairs("midge"), pairs("corner"),
             lib.parity_5("B", w["memo"]["midge"][-1], "E", w["memo"]["corner"][-1])["alg"], pairs("wing"),
             lib.wing_parity("K")[w["memo"]["wing"][-1]]["alg"]]
    assert steps == w["steps"]
    for k, c in enumerate(next(l for l in lessons["fivebld"] if l["id"] == "whole")["cases"]):
        assert c["alg"] == steps[k] and nxn.play(c["setup"], 5) == nxn.play(" ".join(["z2", w["scramble"], *steps[:k]]), 5)


# ---------------- practice ----------------
@lru_cache(None)
def client():
    app = FastAPI()
    app.include_router(bigbld_api.make_router(db.connect(os.environ["CFOP_DB"]), datetime.now))
    return TestClient(app)


def memos(event, seed, count):
    n, rng = N[event], random.Random(seed)
    for _ in range(count):
        text = bb.scramble(n, rng)
        yield n, text, client().get(f"/api/{event}/memo", params={"scramble": text}).json()


def alg_of(step, memo):
    if step["kind"] == "pair":
        return client().get("/api/bigbld/case", params={"id": step["case"]}).json()["algs"][0]["alg"] if step["case"] else None
    if step["kind"] == "shoot":
        return bld_moves.tables("op")["corner"][step["letters"][0]]["alg"]
    return step["alg"] if step["kind"] == "alg" else ""


@pytest.mark.parametrize("event", ["fourbld", "fivebld"])
def test_the_order_of_the_practice_solves_the_cube(event):
    jobs = list(memos(event, 17, 14))
    plans = node("const m = await import(web + '/bigbld-memo.js'); console.log(JSON.stringify(data.map(m.planSteps)))", [m for _, _, m in jobs])
    parities = set()
    for (n, text, memo), steps in zip(jobs, plans):
        algs = [alg_of(s, memo) for s in steps]
        assert None not in algs
        end = nxn.play(" ".join(algs), n, memo["state"])
        # the pieces turned in their own place wait for flip and twist algs
        turned = {i for o in ("corner", "midge") if o in memo["orbits"] and memo["orbits"][o]["turned"]
                  for x in [*memo["orbits"][o]["turned"], memo["orbits"][o]["buffer"]] for i in bb.stickers(o, n)[x]}
        assert all(end[i] == memo["want"][i] for i in range(6 * n * n) if i not in turned), (text, [s.get("id") or s["kind"] for s in steps])
        first = [s.get("orbit") or s["id"].split("-")[0] for s in steps]
        assert first[0] == "x" and ("par5" not in first or first.index("par5") < first.index("wing"))
        parities.add((memo["parity"]["wing"], memo["parity"]["corner"]))
    assert len(parities) >= 3


def test_the_wings_after_the_parity_step_and_the_turn_of_the_hold():
    setup = client().get("/api/bigbld/setup").json()
    jobs, want = [], []
    for n, text, memo in memos("fivebld", 23, 12):
        state, mids = memo["state"], memo["orbits"]["midge"]["letters"]
        if len(mids) % 2:
            jobs.append([state, mids[-1]])
            want.append(bb.edge_swap_wings(state, "B", mids[-1]))
    assert jobs
    holds = [[t, f] for t in "WYGBRO" for f in "WYGBRO" if t != f and {t, f} not in ({"W", "Y"}, {"G", "B"}, {"R", "O"})]
    swapped, turns = node("""const m = await import(web + '/bigbld-trace.js');
      console.log(JSON.stringify([data.jobs.map(([s, l]) => m.edgeSwapWings(s, data.setup, l)), data.holds.map(([t, f]) => m.turnTo(t, f))]))""",
                          {"setup": setup, "jobs": jobs, "holds": holds})
    assert swapped == want
    for (top, front), turn in zip(holds, turns):
        s = nxn.play(f"z2 {turn}", 3)
        assert s[4] == top and s[22] == front


def test_last_five():
    rows = [{"penalty": "", "time_ms": 90000, "splits": [60000, 30000]}, {"penalty": "DNF", "time_ms": 1000, "splits": [500, 500]},
            {"penalty": "", "time_ms": 80000, "splits": [50000, 30000]}, {"penalty": "", "time_ms": 70000, "splits": [40000, 30000]},
            {"penalty": "DNF", "time_ms": 1000, "splits": [500, 500]}, {"penalty": "", "time_ms": 1, "splits": [0, 1]}]
    out = node("const m = await import(web + '/bigbld-solve.js'); console.log(JSON.stringify([m.lastFive(data), m.lastFive([data[1]]), m.TIMER]))", rows)
    assert "Best of 5: <b>1:10</b>" in out[0] and "Worked: 3 of 5" in out[0] and "Mean of" not in out[0]    # the sixth is not counted
    assert "Best of 1 so far: <b>DNF</b>" in out[1] and out[2] == {"fourbld": "4bld", "fivebld": "5bld"}


def test_no_dashes_in_the_practice_words():
    from pathlib import Path
    web = Path(__file__).resolve().parent.parent / "web"
    for f in [web / f"bigbld-{x}.js" for x in ("text", "trace", "memo", "solve")]:
        assert "\u2013" not in f.read_text("utf-8") and "\u2014" not in f.read_text("utf-8"), f.name
