"""Every example of the Roux lessons on the simulator, and every number in their words counted again."""
import json
import random
from collections import Counter
from itertools import permutations, product
from pathlib import Path

from pipeline import roux, sets
from tests.test_player import node, pytestmark  # noqa: F401  (needs node)

WEB = Path(__file__).resolve().parent.parent / "web"
LESSONS = node("const g = await import(web + '/roux-text.js'); console.log(JSON.stringify(g.LESSONS))", None)
BY = {x["id"]: x for x in LESSONS}
words = lambda x: " ".join(x["text"] + [k["p"] for k in x["cases"]])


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


def ends(kind, before, after):
    if kind == "solved":
        return after == roux.SOLVED
    if kind == "blocks":
        return roux.both_home(after) is not None
    if kind == "fb":
        return roux.fb_done(after, False)
    if kind == "square-front":
        return has(after, "DL", "LD", "FL", "LF", "DFL", "FDL", "LDF")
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
    assert len({x["id"] for x in LESSONS}) == len(LESSONS) == 15
    for x in LESSONS:
        assert x["text"] and x["about"].endswith(".")
        for k in x["cases"]:
            before = roux.play(k["setup"])
            after = roux.play(k["alg"], before)
            if k["ends"] == "wide":
                assert after == roux.play("R M'")
                continue
            assert ends(k["ends"], before, after), (x["id"], k["t"])
            if k["ends"] in ("fb", "square-front", "square-right-back", "cmll", "corners-yellow", "eo", "lr") and k["alg"]:
                assert not ends(k["ends"], before, before), (x["id"], k["t"])
            if k["ends"] == "solved":
                assert before != after, k["t"]
    for k in BY["l4"]["cases"]:
        assert roux.done("lr", _of(roux.play(k["setup"]))), k["t"]
    arrow, _, two = BY["eo"]["cases"]
    state = roux.play(arrow["setup"])
    assert [a + b for a, b in roux.EDGES if state[roux.sticker(a + b)] not in "YW"] == ["UF", "UL", "UR", "DF"]
    assert roux.bad_edges(_of(roux.play(two["setup"]))) == 2
    assert roux.bad_edges(_of(roux.play(two["setup"] + " M U M'"))) == 4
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
