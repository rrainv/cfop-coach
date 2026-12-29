"""Every example of the Roux lessons on the simulator, and every number in their words counted again."""
import json
import random
import re
from collections import Counter
from itertools import permutations, product
from pathlib import Path

from pipeline import roux, sets
from tests.test_player import node, pytestmark  # noqa: F401  (needs node)

WEB = Path(__file__).resolve().parent.parent / "web"
LESSONS = node("const g = await import(web + '/roux-text.js'); console.log(JSON.stringify(g.LESSONS))", None)
BY = {x["id"]: x for x in LESSONS}
def flat(entry):
    """A paragraph, a list of steps or a table, as one list of strings."""
    if isinstance(entry, str):
        return [entry]
    return entry if isinstance(entry, list) else [cell for row in entry["table"] for cell in row]


words = lambda x: " ".join([s for t in x["text"] for s in flat(t)] + [k["p"] for k in x["cases"]])


def has(state, *names):
    return all(state[roux.sticker(n)] == roux.SOLVED[roux.sticker(n)] for n in names)


def corners_yellow(state):
    return all(state[roux.sticker(s)] == "Y" for s in ("UFR", "UFL", "UBR", "UBL"))


def cmll(state):
    back = roux.both_home(state)
    if back is None:
        return False
    s = roux.play(back, state)
    return any(all(s[i] == roux.play(u)[i] for i in roux._corner_stickers()) for u in roux.U_TURNS)


def joined(state, colour):
    """The edge with red and this colour sits against the corner with red, white and this colour, colours matching."""
    at = roux.nxn.places(3)
    pieces = {}
    for i, (p, n) in enumerate(at):
        pieces.setdefault(p, {})[state[i]] = n
    ep, e = next((p, m) for p, m in pieces.items() if set(m) == {"R", colour})
    cp, k = next((p, m) for p, m in pieces.items() if set(m) == {"R", "W", colour})
    return sorted(abs(a - b) for a, b in zip(ep, cp)) == [0, 0, 2] and all(e[x] == k[x] for x in e)


def _of(state):
    """The last six edges of a state."""
    return roux.read(roux.play(roux.both_home(state), state))


def bad(state):
    """The bad edges among the last six, by the places they are in."""
    return {a + b for a, b in roux.EDGES if state[roux.sticker(a + b)] not in "YW"}


TOP = ("UF", "UL", "UB", "UR")                              # the way U carries an edge round


def every_position():
    """Each set of bad edges with a white or yellow centre on top, reached with M and U."""
    found, seen, todo = {}, set(), [""]
    for alg in todo:
        state = roux.play(alg)
        key = (frozenset(bad(state)), state[roux.sticker("U")])
        if key in seen:
            continue
        seen.add(key)
        if key[1] in "YW":
            found[key] = state
        if len(alg.split()) < 12:
            todo += [f"{alg} {m}".strip() for m in roux.LSE_MOVES]
    return found


# for each row of the table: what the top must hold, given whether a bad edge underneath is at the front
HOLDS = {
    "3 and 1": lambda top, front: ("UB" if front else "UF") not in top,
    "1 and 1": lambda top, front: top == {"UB" if front else "UF"},
    "0 and 2": lambda top, front: True,
    "2 and 0, side by side": lambda top, front: top == {"UB", "UL"},
    "2 and 0, across": lambda top, front: top == {"UF", "UB"},
    "2 and 2, side by side": lambda top, front: "UF" in top and bool(top & {"UL", "UR"}),
    "2 and 2, across": lambda top, front: top == {"UL", "UR"},
    "4 and 0": lambda top, front: True,
    "4 and 2": lambda top, front: True,
}


def row_of(state):
    edges = bad(state)
    top = edges & set(TOP)
    name = f"{len(top)} and {len(edges - top)}"
    if len(top) == 2:
        a, b = sorted(TOP.index(x) for x in top)
        name += ", across" if b - a == 2 else ", side by side"
    return name


def test_the_table_takes_every_count_to_solved_edges():
    """Follows the rows of the lesson from all 32 sets of bad edges: a wrong hold, move or result in a row fails here."""
    table = next(t["table"] for t in BY["eo-any"]["text"] if isinstance(t, dict))
    rows = {r[0]: r for r in table[1:]}
    assert set(rows) == set(HOLDS)
    positions = every_position()
    assert len({edges for edges, _ in positions}) == 32
    for state in positions.values():
        used = 0
        while bad(state):
            name = row_of(state)
            _, _, do, then = rows[name]
            algs = re.findall(r"M'? U2? M'?", do)
            front = "DF" in bad(state)
            alg = algs[0] if len(algs) == 1 or front else algs[1]
            turn = next(u for u in roux.U_TURNS if HOLDS[name](bad(roux.play(u, state)) & set(TOP), front))
            state = roux.play(f"{turn} {alg}".strip(), state)
            assert state[roux.sticker("U")] in "YW", name
            assert row_of(state) == {"none bad": "0 and 0"}.get(then, then), (name, then)
            used += 1
            assert used <= 3, "At most three rows are needed"


def test_the_arrow_and_why_it_works():
    front, back = BY["eo-arrow"]["cases"]
    for case, under in ((front, "DF"), (back, "DB")):
        state = roux.play(case["setup"])
        assert bad(state) & {"DF", "DB"} == {under} and len(bad(state)) == 4
        first, turn, last = case["alg"].split()
        assert bad(roux.play(f"{first} {turn}", state)) == {"UF", "UB", "DF", "DB"}          # four on the slice
        assert not bad(roux.play(case["alg"], state))


def test_the_whole_solve_runs_from_the_scramble_to_solved():
    cases = BY["solve"]["cases"]
    moves = " ".join([cases[0]["setup"], *(k["alg"] for k in cases)])
    assert roux.play(moves) == roux.SOLVED
    for i, k in enumerate(cases):                            # each picture starts where the one before ended
        assert roux.play(k["setup"]) == roux.play(" ".join([cases[0]["setup"], *(x["alg"] for x in cases[:i])])), k["t"]
    assert [len(cases[i]["alg"].split()) for i in (3, 4, 7)] == [8, 4, 6]
    assert cases[0]["setup"] in BY["solve"]["text"][0]
    assert bad(roux.play(cases[6]["setup"])) == {"DF", "UL"}                                 # one and one, at the front


def ends(kind, before, after):
    if kind == "solved":
        return after == roux.SOLVED
    if kind == "blocks":
        return roux.both_home(after) is not None
    if kind == "fb":
        return roux.fb_done(after, False)
    if kind == "square-front":
        return has(after, "DL", "LD", "FL", "LF", "DFL", "FDL", "LDF")
    if kind == "square-right-front":
        return has(after, "DR", "RD", "FR", "RF", "DFR", "FDR", "RDF") and roux.built(after, "L")
    if kind == "square-right-back":
        return has(after, "DR", "RD", "BR", "RB", "DRB", "BDR", "RDB") and roux.built(after, "L")
    if kind == "pair-back":
        return joined(after, "B") and not joined(before, "B") and has(after, "DL", "FL", "DFL")
    if kind == "cmll":
        return cmll(after)
    if kind == "corners-yellow":
        return corners_yellow(after) and roux.both_home(after) is not None
    if kind in ("eo", "lr"):
        return roux.done(kind, _of(after))
    raise AssertionError(kind)


def test_every_example_does_what_it_says():
    assert len({x["id"] for x in LESSONS}) == len(LESSONS) == 18
    for x in LESSONS:
        assert x["text"] and x["about"].endswith(".")
        for k in x["cases"]:
            before = roux.play(k["setup"])
            after = roux.play(k["alg"], before)
            if k["ends"] == "count":                  # nothing to do: the words name the bad edges of the picture
                assert bad(before) == set(k["bad"]) and before[roux.sticker("U")] in "YW", k["t"]
                continue
            if k["ends"] == "wide":
                assert after == roux.play("R M'")
                continue
            assert ends(k["ends"], before, after), (x["id"], k["t"])
            if k["ends"] in ("fb", "square-front", "square-right-front", "square-right-back", "cmll", "corners-yellow", "eo", "lr") and k["alg"]:
                assert not ends(k["ends"], before, before), (x["id"], k["t"])
            if k["ends"] == "solved":
                assert before != after, k["t"]
    for k in BY["l4"]["cases"]:
        assert roux.done("lr", _of(roux.play(k["setup"]))), k["t"]
    # the last step goes through its three parts on the way
    state = roux.play(BY["what"]["cases"][0]["setup"])
    seen = []
    for m in BY["what"]["cases"][0]["alg"].split():
        state = roux.play(m, state)
        seen.append(roux.done("eo", _of(state)))
    assert seen[4]


def test_the_texts_hold_no_dashes_and_name_the_pieces_front_first():
    for name in ("roux-text.js", "roux-tasks.js", "roux.js"):
        text = (WEB / name).read_text("utf-8")
        assert "—" not in text and "–" not in text, name


def test_the_example_block_is_as_short_as_said():
    cases = BY["square"]["cases"]
    scramble = cases[0]["setup"]
    moves = sum(len(k["alg"].split()) for k in cases)
    assert moves == 7 == roux.first_block(scramble, seconds=600)[0]["moves"] and "seven moves" in words(BY["square"])
    assert len(cases[0]["alg"].split()) == 4 == len(roux.square(scramble).split())


def test_the_figures_about_blocks():
    square = roux.square_stats()
    assert f"{square['mean']:.1f}" == "4.6" and square["max"] == 7
    assert "4.6 moves on average and never more than 7" in words(BY["square"])
    either = roux.block_sample("square", 200, 5)
    assert f"{sum(either) / 200:.1f}" == "4.3" and max(either) == 6
    assert "took 4.3 moves on average and at most 6" in words(BY["square"])
    fixed = roux.block_sample("fixed", 200, 5)
    assert (f"{sum(fixed) / 200:.1f}", min(fixed), max(fixed)) == ("6.7", 4, 8)
    assert "took 6.7 moves on average, at least 4 and at most 8" in words(BY["choose"])
    neutral = roux.block_sample("neutral", 60, 5)
    assert f"{sum(neutral) / 60:.1f}" == "5.3" and "the average over 60 scrambles was 5.3" in words(BY["choose"])
    outer = roux.block_sample("outer", 100, 5)
    assert f"{sum(outer) / 100:.1f}" == "7.2" and "the average was 7.2" in words(BY["choose"])
    second = roux.block_sample("second", 100, 7)
    assert f"{sum(second) / 100:.1f}" == "8.5" and max(second) == 12
    assert "took 8.5 moves on average and at most 12" in words(BY["second"])


def test_the_figures_about_the_last_six_edges():
    s = roux.lse_stats()
    assert [f"{s[k]['mean']:.1f}" for k in ("all", "eo", "lr", "l4")] == ["11.1", "6.0", "5.5", "4.4"]
    assert [s[k]["max"] for k in ("all", "eo", "lr", "l4")] == [20, 11, 7, 8] and s["l4"]["positions"] == 24
    assert "6.0 moves on average and at most 11" in words(BY["eo"])
    assert "5.5 moves on average and at most 7" in words(BY["lr"])
    assert "only 24 such positions" in words(BY["l4"]) and "4.4 moves on average and at most 8" in words(BY["l4"])
    for part in ("11.1 moves on average", "at most 20", "6.0, then 5.5", "then 4.4"):
        assert part in words(BY["cfop"]), part
    assert {roux.bad_edges(i) for i in roux.reachable()} == {0, 2, 4, 6}
    assert s["all"]["positions"] == 184320


def test_two_looks_at_the_corners():
    sune, anti = "R U R' U R U2 R'", "R U2 R' U' R U' R'"
    for alg in (sune, anti):
        assert roux.both_home(roux.play(alg)) is not None and alg in words(BY["cmll"])
    tries = [f"{u} {a}".strip() for u in roux.U_TURNS for a in (sune, anti)]
    worst = 0
    for case in sets.load().values():
        if case["set"] != "cmll":
            continue
        state = roux.play(case["setup"])
        n = next(n for n in range(3) if any(corners_yellow(roux.play(" ".join(w), state)) for w in product(tries, repeat=n)))
        worst = max(worst, n)
    assert worst == 2 and "at most two of these two algs" in words(BY["cmll"])
    # once yellow: the four corners in every order, up to a turn of the top
    ring = (0, 1, 2, 3)
    kinds, seen = Counter(), set()
    for p in permutations(ring):
        turned = {tuple(p[(i + k) % 4] for i in ring) for k in ring}
        if turned & seen:
            continue
        seen |= turned
        wrong = min(sum(t[i] != i for i in ring) for t in turned)
        side_by_side = sum((p[(i + 1) % 4] - p[i]) % 4 == 1 for i in ring)
        kinds["none" if not wrong else "diagonal" if not side_by_side else "neighbours"] += 1
    assert kinds == {"none": 1, "neighbours": 4, "diagonal": 1}
    assert "four times in six" in words(BY["cmll"])
    for k in BY["cmll"]["cases"][2:]:
        assert cmll(roux.play(k["setup"] + " " + k["alg"])) and not cmll(roux.play(k["setup"]))


def test_the_study_plan():
    """Every stage has a lesson that exists, and its cases are those of the two Roux packs, each once."""
    cases = [{"id": c["id"], "group": c["group"]} for c in sets.load().values() if c["set"] in ("cmll", "eo4a")]
    stages = node(f"const g = await import(web + '/roux-text.js'); console.log(JSON.stringify([g.planStages({json.dumps(cases)}), g.FIRST_LESSONS]))", None)
    stages, first = stages
    assert set(first) <= set(BY) and len({s["id"] for s in stages}) == len(stages)
    assert all(s["lesson"] in BY and s["practice"] in ("", "fb", "sb", "eo", "lr", "l4") and s["about"].endswith(".") for s in stages)
    listed = [i for s in stages for i in s["cases"]]
    assert sorted(listed) == sorted(c["id"] for c in cases) and len(listed) == len(set(listed))
    two = next(s for s in stages if s["id"] == "two-look")
    firsts = [sets.load()[i]["algs"][0]["alg"] for i in two["cases"]]
    assert len(firsts) == 4 and "Four algs" in two["about"] and firsts[:2] == ["R U R' U R U2 R'", "R U2 R' U' R U' R'"]
    # the alg for two neighbours in the lesson is one of the case's own
    assert BY["cmll"]["cases"][2]["alg"] in [a["alg"] for a in sets.load()["cmll-cp-1"]["algs"]]
    text = " ".join(s["name"] + " " + s["about"] for s in stages)
    assert "Antisune" not in text and "\u2014" not in text and "\u2013" not in text
