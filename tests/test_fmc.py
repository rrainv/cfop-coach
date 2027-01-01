"""Fewest moves: counting and checking as the rules say, reading a draft, insertions, and the searches after an attempt."""
import os, random, tempfile

os.environ.setdefault("CFOP_DB", os.path.join(tempfile.mkdtemp(), "t.db"))

import pytest
from fastapi.testclient import TestClient

from app import main
from pipeline import fmc as f
from pipeline.cube import Cube
from tests.test_player import node, pytestmark as needs_node

c = TestClient(main.app)
RNG = random.Random(3)
SCRAMBLES = [" ".join(f.cancel([RNG.choice(f.TURNS) for _ in range(26)])) for _ in range(12)]
EXAMPLE = "R' U' F D' B2 U2 F2 D' F2 U' F2 L2 U2 F' D2 U' R' F' U' F' D2 F L' F R' U' F"
SKELETON = "D F' D' L' U F U R' F' R' U R2 F' U F U' F' U F"


def solved(*parts):
    return Cube.solved().apply(" ".join(p for p in parts if p)).is_solved()


# ---- reading and counting
def test_reads_what_the_rules_allow():
    assert f.read("R U2' Fw (x' y) r’") == ["R", "U2", "f", "x'", "y", "r'"]
    assert f.read("RUR'U'") == ["R", "U", "R'", "U'"]
    for bad in ("R M U", "R3", "R Q", "2R"):
        with pytest.raises(f.Unreadable):
            f.read(bad)


def test_wide_turns_count_one_and_cube_turns_none():
    assert f.count(f.read("x R Uw2 y' F")) == 3


def test_plain_does_the_same_to_the_cube():
    for _ in range(60):
        moves = [RNG.choice("RLUDFBrludfbxyz") + RNG.choice(["", "2", "'"]) for _ in range(12)]
        assert Cube.solved().apply(f.undo(f.plain(moves))).apply(moves).is_solved(), moves


def test_check():
    s = "R U F"
    assert f.check(s, "F' U' R'") == {"ok": True, "moves": 3}
    assert f.check(s, "x y F' U' R'")["ok"] is False
    r = f.check(s, "F' U U' U' R'")
    assert r["ok"] and r["moves"] == 5 and r["shorter"] == {"moves": 3, "solution": "F' U' R'"}
    assert "2 corners" in f.check("R U R' U' " * 3, "U U'")["why"] or f.check("R U R' U' " * 3, "U U'")["ok"] is False
    long = "F' U' R'" + " U U'" * 39
    assert f.check(s, long)["ok"] is False and "80" in f.check(s, long)["why"]
    assert not f.check(s, "")["ok"]


def test_warns_about_undoing_the_scramble():
    back = f.undo(EXAMPLE.split())
    for text in (back, [*back, "U", "U'"]):
        r = f.check(EXAMPLE, " ".join(text))
        assert not r["ok"] and r["kind"] == "copied" and r["moves"] == len(text)
    assert "warning" in f.check(EXAMPLE, " ".join([*back[:4], "R"]))
    assert "warning" not in f.check(EXAMPLE, f.chain(EXAMPLE)["solution"])


# ---- what a cube has
def test_describe():
    assert f.describe([])["solved"]
    assert f.describe(["F"])["eo"] == {"FB": 4, "RL": 0, "UD": 0}
    assert f.describe("R U R' U'".split())["best"].startswith("Everything but one layer")
    assert f.describe(["R2", "U2", "F2"])["htr"] and len(f.describe(["R2", "U2", "F2"])["dr"]) == 3
    assert f.describe(["R2", "U", "F2"])["dr"] == ["UD"] and not f.describe(["R2", "U", "F2"])["htr"]


def test_eo_means_solvable_without_quarter_turns_of_that_axis():
    keep = [m for m in f.TURNS if m[0] not in "FB" or m[1:] == "2"]
    for _ in range(20):
        moves = [RNG.choice(keep) for _ in range(15)]
        assert f.describe(moves)["eo"]["FB"] == 0
        assert f.describe([*moves, "F"])["eo"]["FB"] == 4


def test_draft_follows_both_directions():
    r = f.draft("R U F", ["F' // front", "", "(R U)"])
    assert [x.get("total") for x in r["lines"]] == [1, None, 3]
    assert r["lines"][0]["note"] == "front" and r["lines"][2]["solved"]
    assert r["solution"] == "F' U' R'" and f.check("R U F", r["solution"])["ok"]


def test_a_turn_of_the_whole_cube_holds_for_the_lines_below():
    lines = ["B' L U' F D2 R2 B2 U", "y B' L' D F' U2 R'", "B2 D' L2 U F U' F'"]
    s = " ".join(f.undo(f.plain(" ".join(lines).split())))               # the scramble that these lines solve
    assert Cube.solved().apply(s).apply(" ".join(lines)).is_solved()
    r = f.draft(s, lines)
    assert r["lines"][-1]["solved"] and Cube.solved().apply(s).apply(r["solution"]).is_solved()
    for _ in range(40):                                    # the same for wide turns, and for lines on the inverse side
        moves = [RNG.choice("RLUDFBrludfbxyz") + RNG.choice(["", "2", "'"]) for _ in range(12)]
        for a, b in (("", ""), ("(", ")")):
            cut = [f"{a}{' '.join(moves[i:i + 4])}{b}" for i in (0, 4, 8)]
            assert f.draft("R U F", cut)["solution"] == f.draft("R U F", [f"{a}{' '.join(moves)}{b}"])["solution"]


def test_draft_says_which_line_it_cannot_read():
    assert "error" in f.draft("R U F", ["F'", "(R"])["lines"][1]
    assert "error" in f.draft("R U F", ["R)"])["lines"][0]
    assert "error" in f.draft("R U F", ["R ((U) F)"])["lines"][0]
    assert "error" in f.draft("R U F", ["hello"])["lines"][0]


# ---- insertions
def test_the_three_cycles_are_complete_and_right():
    cycles = f.three_cycles()
    corners = [k for k in cycles if len(f._moved(k)) == 9]
    assert len(corners) == 56 * 2 * 9                              # every three corners, both ways, every twist
    for state, algs in RNG.sample(list(cycles.items()), 80):
        for alg in algs[:4]:
            d = f.describe(list(alg))
            assert f._effect(alg) == state and d["pieces"] == 3, alg


def test_insertion_into_the_example():
    r = f.insertions(EXAMPLE, SKELETON)
    assert r["left"] == "Left: 3 corners in a cycle" and r["skeleton"] == 19
    best = r["found"][0]
    assert best["moves"] == 21 and f.check(EXAMPLE, best["solution"])["ok"]
    step = best["steps"][0]
    assert f.cancel(f"{step['before']} {step['alg']} {step['rest']}".split()) == step["solution"].split()


def test_two_insertions():
    cycles, skeleton = f.three_cycles(), SKELETON.split()
    corners = [k for k in cycles if len(f._moved(k)) == 9]
    for _ in range(3):
        a, b = (RNG.choice(corners) for _ in range(2))
        s = f.undo([*skeleton, *cycles[a][0], *cycles[b][0]])
        r = f.insertions(" ".join(s), SKELETON)
        for x in r.get("found", []):
            assert f.check(" ".join(s), x["solution"])["ok"]
        assert r.get("found") or r["why"]


def test_insertions_explain_when_there_are_none():
    assert "already" in f.insertions("R U F", "F' U' R'")["why"]
    assert "Too much" in f.insertions(EXAMPLE, "D")["why"]


# ---- the searches
@pytest.mark.parametrize("s", SCRAMBLES)
def test_a_whole_solution(s):
    r = f.chain(s)
    assert f.check(s, r["solution"])["ok"] and r["moves"] == len(r["solution"].split()) <= 30
    base = f.undo(s.split()) if r["inverse"] else s.split()
    eo, dr, htr, end = [x.split() for x in r["steps"]]
    assert f.describe([*base, *eo])["eo"][r["eo"]] == 0
    assert r["dr"] in f.describe([*base, *eo, *dr])["dr"]
    assert f.describe([*base, *eo, *dr, *htr])["htr"]
    assert all(m.endswith("2") for m in end)
    assert f.describe([*base, *eo, *dr, *htr, *end])["solved"]


@pytest.mark.parametrize("s", SCRAMBLES[:4])
def test_starts_and_blocks_do_what_they_say(s):
    found = f.starts(s)
    assert len(found) == 6
    for x in found:
        base = f.undo(s.split()) if x["inverse"] else s.split()
        for b in x["best"]:
            assert f.describe([*base, *b["alg"].split()])["eo"][x["axis"]] == 0 and len(b["alg"].split()) == x["moves"]
    for b in f.blocks(s):
        base = f.undo(s.split()) if b["inverse"] else s.split()
        d = f.describe([*base, *b["alg"].split()])
        assert d["solved"] or d["best"], b
        home = Cube.solved().apply(base + b["alg"].split())
        want = {n: k for p, n, k in home.stickers if p == n}
        at = [f._NORMAL[x] for x in b["at"]]
        inside = [(p, n, k) for p, n, k in home.stickers if all(p[i] == 0 or p[i] == sum(v[i] for v in at) for i in range(3))]
        assert len(inside) == 12 and all(k == want[n] for _, n, k in inside)


def test_block_distances_are_shortest():
    """Against a plain search of every sequence up to three turns."""
    s = SCRAMBLES[0].split()
    best = {}
    line = [[]]
    for depth in range(4):
        line = [[*p, m] for p in line for m in f.TURNS if not p or p[-1][0] != m[0]] if depth < 2 else []
        for path in line:
            d = f.describe([*s, *path])
            if d["best"]:
                best.setdefault(len(path), path)
    shortest = min(b["moves"] for b in f.blocks(" ".join(s)) if not b["inverse"])
    assert shortest == min(best) if best else shortest > 2


# ---- the app
def test_scramble_has_the_official_ends():
    r = c.get("/api/fmc/scramble").json()
    moves = r["scramble"].split()
    assert moves[:3] == ["R'", "U'", "F"] == moves[-3:] and f.cancel(moves) == moves


def test_attempts():
    good = f.insertions(EXAMPLE, SKELETON)["found"][0]["solution"]
    a = c.post("/api/fmc/attempts", json={"scramble": EXAMPLE, "solution": good, "draft": "D F' // x", "time_ms": 1000, "clock": True}).json()
    assert a["ok"] and a["moves"] == 21 and a["best"] == 21 and a["mean"] is None
    b = c.post("/api/fmc/attempts", json={"scramble": EXAMPLE, "solution": "R", "draft": "", "time_ms": 5, "clock": False}).json()
    assert not b["ok"] and b["best"] == 21
    for _ in range(3):
        c.post("/api/fmc/attempts", json={"scramble": "R U F", "solution": "F' U' R'", "draft": "", "time_ms": 5, "clock": False})
    r = c.get("/api/fmc/attempts").json()
    assert r["best"] == 3 and r["mean"] == 3 and r["best_mean"] == 3 and len(r["attempts"]) == 5
    assert r["attempts"][-1]["draft"] == "D F' // x" and r["attempts"][-2]["moves"] is None
    assert c.get("/api/solves?event=3x3").json()["solves"] == []    # apart from the timed solves
    assert c.post("/api/fmc/attempts", json={"scramble": "hello", "solution": "R", "time_ms": 5}).status_code == 422


def test_current_attempt_is_kept():
    now = {"scramble": EXAMPLE, "draft": "R\n" * 400, "started": 5}
    assert c.put("/api/fmc/current", json=now).status_code == 200
    assert c.get("/api/fmc/current").json() == now
    c.put("/api/fmc/current", json={})
    assert c.get("/api/fmc/current").json() == {}
    assert c.put("/api/fmc/current", json={"draft": "x" * 30000}).status_code == 422


def test_tools_over_the_api():
    assert c.post("/api/fmc/draft", json={"scramble": "R U F", "draft": "F'\n(R U)"}).json()["solution"] == "F' U' R'"
    r = c.post("/api/fmc/insertions", json={"scramble": EXAMPLE, "skeleton": SKELETON}).json()
    assert r["found"][0]["moves"] == 21
    assert "not a move" in c.post("/api/fmc/insertions", json={"scramble": EXAMPLE, "skeleton": "Q"}).json()["why"]
    r = c.post("/api/fmc/review", json={"scramble": EXAMPLE}).json()
    assert r["chain"]["moves"] <= 23 and len(r["starts"]) == 6 and r["blocks"][0]["moves"] <= 4


# ---- the lessons
@pytest.fixture(scope="module")
def text():
    return node("const m = await import(web + '/fmc-text.js'); console.log(JSON.stringify({ ...m }))", None)


@needs_node
def test_every_example_does_what_the_lesson_says(text):
    for lesson in text["LESSONS"]:
        for x in lesson.get("cases", []):
            before = f.plain(f.read(x["setup"])) if x["setup"] else []
            d = f.describe(before + f.plain(f.read(x["alg"])))
            ends = x["ends"]
            assert {"solved": d["solved"], "three corners": d["left"] == "Left: 3 corners in a cycle", "EO": d["eo"]["FB"] == 0,
                    "DR": d["dr"] == ["UD"], "half turns": d["htr"]}.get(ends, d["best"] == ends), x["t"]


@needs_node
def test_the_numbers_in_the_lessons(text):
    skeleton = " ".join(text["STEPS"]).split()
    assert len(skeleton) == 18 and len(" ".join(text["STEPS"][:3]).split()) == 10
    r = f.insertions(text["SCRAMBLE"], " ".join(skeleton))["found"][0]
    assert r["solution"] == text["INSERT"]["gives"] and r["moves"] == 20 and r["steps"][0]["after"] == 3
    assert r["steps"][0]["alg"] == text["INSERT"]["alg"] and r["steps"][0]["cancelled"] == 6
    b = next(x for x in f.blocks(text["SCRAMBLE"]) if not x["inverse"])
    assert b["moves"] == 3                                          # the block shown is as short as it gets
    s = text["MODERN"].split()
    eo = [f.describe(s + text["CHAIN"][0].split()[:n])["eo"]["FB"] for n in range(5)]
    assert eo == [6, 6, 4, 4, 0], eo
    chain = " ".join(text["CHAIN"]).split()
    assert len(chain) == 24 and len(f.cancel(chain)) == 23
    assert f.cancel("R U R' R U2 R'".split()) == ["R", "U'", "R'"] and f.cancel("R L R".split()) == ["R2", "L"]
    for scramble in (text["SCRAMBLE"], text["MODERN"]):
        assert scramble.split()[:3] == ["R'", "U'", "F"] == scramble.split()[-3:]


@needs_node
def test_the_numbers_in_the_newer_lessons(text):
    near = text["NEAR"]
    assert min(b["moves"] for b in f.blocks(near) if not b["inverse"]) == 5
    d = f.draft(near, ["(L)", "D2 F"])["lines"][-1]
    assert d["best"] == "2x2x2 block" and d["total"] == 3
    r = f.draft(text["WHOLE"], text["LINES"])
    assert r["solution"] == text["WHOLE_GIVES"] and r["moves"] == 22 and [x["total"] for x in r["lines"]] == [4, 12, 21, 22]
    assert sum(len(x.strip("()").split()) for x in text["LINES"]) == 24
    lesson = {x["id"]: x for x in text["LESSONS"]}
    five = f.cancel(f.undo(lesson["more-insertions"]["cases"][0]["setup"].split()))
    assert len(five) == 13 and f.describe(f.undo(five))["left"] == "Left: 5 corners in a cycle"
    ways = lesson["ways"]["cases"]
    before = f.describe(ways[1]["setup"].split())
    assert before["eo"]["FB"] == 2 and "2x2x3" in before["best"]
    assert f.describe([*ways[1]["setup"].split(), *ways[1]["alg"].split()])["best"]
    assert f.describe(ways[0]["setup"].split())["eo"]["FB"] == 0 and set(ways[0]["alg"].replace("'", "").replace("2", "").split()) == {"R", "U"}
    for plain, turned in (("B U B'", "y R U R'"), ("L F L'", "Rw U Rw'")):
        assert f.cancel(f.plain(f.read(turned))) == plain.split()
    assert f.plain(f.read("Rw U")) == f.plain(f.read("L x U"))
    tasks = {None, "write", "block", "eo", "dr", "htr", "three", "insert", "count", "see", "groups"}
    assert {x.get("practice") for x in text["LESSONS"]} <= tasks


def test_what_the_lesson_says_about_the_two_groups_of_corners():
    """Half turns keep them apart, and 4c4e in one layer is one turn away."""
    group = {"UFR", "UBL", "DFL", "DBR"}
    from pipeline import fmc_library as lib
    names = [lib.place(p) for p in f._CORNER]
    for m in ("U2", "D2", "F2", "B2", "R2", "L2"):
        cp = f._cubies([m])[0]
        assert all((names[i] in group) == (names[x] in group) for i, x in enumerate(cp))
    cp = f._cubies(["U"])[0]
    assert sum((names[i] in group) != (names[x] in group) for i, x in enumerate(cp)) == 4


def test_how_the_lesson_tells_bad_edges():
    """White on top, green in front: the sticker to look at, and what makes an edge bad."""
    for s in SCRAMBLES:
        at, bad = {}, 0
        for p, n, k in Cube.solved().apply("z2").apply(s).stickers:
            at.setdefault(p, {})[n] = k
        for p, v in at.items():
            if sum(map(abs, p)) == 2:
                look = next((n for n in v if n[1]), None) or next(n for n in v if n[2])
                other = next(k for n, k in v.items() if n != look)
                bad += v[look] in "RO" or (v[look] in "GB" and other in "WY")
        assert bad == f.describe(s.split())["eo"]["FB"]


@needs_node
def test_lessons_use_plain_punctuation(text):
    import re
    for lesson in text["LESSONS"]:
        words = " ".join([lesson["title"], lesson["about"], *(s for t in lesson["text"] for s in (t if isinstance(t, list) else [t])), *(x["t"] + x["p"] for x in lesson.get("cases", []))])
        assert not re.search("[—–]", words)


def test_the_advice_for_middle_turns():
    assert Cube.solved().apply("M").apply(f.undo(["R", "L'", "x'"])).is_solved()
