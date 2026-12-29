"""The big cubes on screen turn like the simulator, and every example of the lessons does what it says."""
import random, re
from pathlib import Path

import pytest

from pipeline import big_cases as bc
from pipeline import nxn
from tests.test_player import node, pytestmark  # noqa: F401  (needs node)

WEB = Path(__file__).resolve().parent.parent / "web"


@pytest.fixture(scope="module")
def lessons():
    return node("const m = await import(web + '/big-text.js'); console.log(JSON.stringify(m.LESSONS))", None)


def test_every_turn_moves_the_same_stickers():
    rng, jobs = random.Random(4), []
    for n in (4, 5, 6, 7):
        kinds = [s + w + k for s in "RLUDFB" for w in ("", "w") for k in ("", "'", "2", "2'")] + [m + k for m in "MESxyzrludfb" for k in ("", "'", "2")]
        kinds += [f"{d}{s}{k}" for d in range(2, n) for s in "RLUDFB" for k in ("", "'", "2")] + [f"3{s}w{k}" for s in "RLUDFB" for k in ("", "'", "2")]
        jobs += [[n, a] for a in kinds] + [[n, " ".join(rng.choices(kinds, k=25))] for _ in range(20)]
    got = node("const m = await import(web + '/big3d.js'); console.log(JSON.stringify(data.map(([n, a]) => [m.apply(m.solved(n), a, n), m.parse(a), m.apply(m.solved(n), `${a} ${m.undo(a)}`, n) === m.solved(n)])))", jobs)
    for (n, alg), (state, tokens, back) in zip(jobs, got):
        assert state == nxn.play(alg, n) and tokens == nxn.parse(alg, n) and back, (n, alg)


def test_the_picture_turns_the_way_the_cube_does():
    """The layers that move on screen, turned to the end, are where the next state draws them."""
    jobs = [[n, t] for n in (4, 5) for t in ("R", "L'", "U2", "D", "F'", "B", "Rw", "3Lw'", "2U", "M", "E'", "S", "x", "y'", "z")]
    got = node("""const m = await import(web + '/big3d.js');
      console.log(JSON.stringify(data.map(([n, t]) => { const mv = m.puzzle(n).move(t, true), { axis, from, to, angle } = mv.at(1); return { axis, from, to, angle, read: m.read(t, n) }; })))""", jobs)
    for (n, token), g in zip(jobs, got):
        pl, s = nxn.places(n), nxn.play(token, n, "".join(chr(256 + i) for i in range(6 * n * n)))
        import math
        c, z = round(math.cos(g["angle"])), round(math.sin(g["angle"]))
        def spin(v):
            x, y, w = v
            return {0: (x, y * c - w * z, y * z + w * c), 1: (x * c + w * z, y, w * c - x * z), 2: (x * c - y * z, x * z + y * c, w)}[g["axis"]]
        at = {x: i for i, x in enumerate(pl)}
        for i, (p, nrm) in enumerate(pl):
            moves = g["from"] - 1e-9 < p[g["axis"]] * 1.5 / n < g["to"] + 1e-9
            to = at[(tuple(spin(p)), tuple(spin(nrm)))] if moves else i
            assert ord(s[to]) - 256 == i, (n, token, i)


def _whole(s, n):
    """Colours whose centre is one piece of colour, with the side it is on."""
    f = nxn.faces(s)
    return {f[x][n + 1]: x for x in f if len({f[x][r * n + k] for r in range(1, n - 1) for k in range(1, n - 1)}) == 1}


def _on_left(s):
    """The whole white edges on the left, from the top on: U, F, D, B, as the colour next to white."""
    f = nxn.faces(s)
    pairs = {"U": ((1, 4), (2, 8)), "F": ((7, 4), (11, 8)), "D": ((13, 8), (14, 4)), "B": ((4, 7), (8, 11))}
    return {x: f[x][a[1]] for x, (a, b) in pairs.items() if f["L"][a[0]] == f["L"][b[0]] == "W" and f[x][a[1]] == f[x][b[1]]}


def _fits(ring):
    """The colours lie around white in the right order."""
    order, sides = "OBRG", "UFDB"
    # a solved cube with white on the left gives the order itself
    solved = _on_left(nxn.play("z", 4)); order = "".join(solved[x] for x in sides)
    return len({(order.index(c) - sides.index(x)) % 4 for x, c in ring.items()}) <= 1


def _goal(ends, s, n):
    f, whole = nxn.faces(s), _whole(s, n)
    across = {"U": "D", "D": "U", "R": "L", "L": "R", "F": "B", "B": "F"}
    if ends == "any":
        return True
    if ends.startswith("has "):
        return set(ends[4:]) <= set(whole)
    if ends == "two":
        return whole.get("W") == "L" and whole.get("Y") == "R"
    if ends[:5] == "cross" and ends != "cross":
        ring = _on_left(s)
        return whole.get("W") == "L" and whole.get("Y") == "R" and len(ring) >= int(ends[5]) and _fits(ring)
    if ends[:6] == "centre" and ends[6:].isdigit():
        return len(whole) == int(ends[6:]) and len(_on_left(s)) == 3 and _fits(_on_left(s))
    if ends == "centres":
        return nxn.centres_done(s, n)
    if ends == "edges":
        return nxn.edges_done(s, n) == 12
    if ends[:5] == "edges":
        return nxn.centres_done(s, n) and nxn.edges_done(s, n) == int(ends[5:])
    if ends == "solved":
        return nxn.is_solved(s)
    three = nxn.faces(nxn.as_three(s, n)) if nxn.reduced(s, n) else None
    if ends == "reduced":
        return bool(three)
    if ends == "cross":
        return nxn.centres_done(s, n) and all(f["D"][i] == "W" for i in (1, 2, 4, 8, 7, 11, 13, 14)) and all(len({f[x][13], f[x][14], f[x][5]}) == 1 for x in "FRBL")
    low = bool(three) and set(three["D"]) == {"W"} and all(len(set(three[x][3:])) == 1 for x in "FRBL")
    return {"f2l": low, "top": low and set(three["U"]) == {"Y"}}[ends]


def test_every_example_ends_the_way_it_says(lessons):
    seen = 0
    for event, n in bc.EVENTS.items():
        for l in lessons[event]:
            for x in l.get("cases", []):
                s = nxn.play(x.get("setup", ""), n)
                e = nxn.play(x["alg"], n, s)
                assert _goal(x["ends"], e, n), (event, l["id"], x["t"])
                assert x["ends"] in ("any", "solved", "edges", "top") or x["ends"].startswith("has ") or not _goal(x["ends"], s, n), (event, l["id"], x["t"])
                seen += 1
    assert seen > 45


def test_what_the_yau_example_says_about_itself(lessons):
    got = node("const m = await import(web + '/big-text.js'); console.log(JSON.stringify([m.YAU, m.REDUCE]))", None)
    yau, five = got
    assert len(yau["scramble"].split()) == 40 and len(five["scramble"].split()) == 60
    assert sum(nxn.length(x, 4) for x in yau["steps"][:11]) == 72
    assert nxn.length(yau["steps"][0], 4) == 10 and sum(nxn.length(x, 5) for x in five["steps"][:3]) == 8
    s = nxn.play(f"z2 {yau['scramble']} {' '.join(yau['steps'][:12])}", 4)
    assert not any(nxn.faces(s)["U"][i] == "Y" for i in (1, 2, 4, 8, 7, 11, 13, 14))            # "no edge on top shows yellow"
    rounds = " ".join(five["steps"][12:15]).split()
    assert sum(m[1:2] == "w" for m in rounds) == 22                                              # eleven rounds, there and back


def test_every_lesson_is_complete_and_leads_somewhere(lessons):
    menu = set(re.findall(r'data-tab="(\w+)" data-sub="(\w+)"', (WEB / "index.html").read_text("utf-8")))
    tasks = {"four": ("first", "two", "edge", "parity"), "five": ("first", "two", "edge"), "six": ("first", "edge", "parity"), "seven": ("first", "edge")}
    assert len(lessons["four"]) >= 18 and len(lessons["five"]) >= 12
    for event, ls in lessons.items():
        ids = [l["id"] for l in ls]
        assert len(set(ids)) == len(ids)
        for l in ls:
            assert l["title"] and l["about"].endswith(".") and l["text"], l["id"]
            assert not isinstance(l.get("tail"), str), l["id"]
            if "link" in l:
                tab, _, rest = l["link"][0].partition("/")
                page, _, sub = rest.partition(":")
                assert tab == "timer" or (tab, page) in menu or page == "lesson" and sub in {x["id"] for x in lessons[tab]}, l["link"]
                assert page != "practice" or sub in (*tasks[tab], "alg", "name", ""), l["link"]


def test_the_lists_in_the_lessons_find_their_cases():
    data = {e: bc.load()[e] for e in bc.EVENTS}
    got = node("const m = await import(web + '/big-text.js'); console.log(JSON.stringify(Object.entries(m.LESSONS).flatMap(([e, ls]) => ls.filter(l => l.list).map(l => [e, l.id, data[e].filter(l.list).length]))))", data)
    assert len(got) > 14 and all(k for _, _, k in got), got


def test_every_case_is_in_exactly_one_stage_of_the_plan(lessons):
    text = (WEB / "big-plan.js").read_text("utf-8")
    stages = text[text.index("const short"):text.index("const FIRST")]
    got = node(stages + "const out = {}; for (const e in data) { const D = { active: c => c.algs[0] }; out[e] = [data[e].map(c => STAGES[e](D).filter(s => s[3](c)).length), STAGES[e](D).map(s => s[4])]; } console.log(JSON.stringify(out));", {e: bc.load()[e] for e in bc.EVENTS})
    for e, (counts, leads) in got.items():
        assert set(leads) <= {l["id"] for l in lessons[e]}, e
        assert set(counts) == {1}, (e, [c["id"] for c, k in zip(bc.load()[e], counts) if k != 1])


def test_words_have_no_dashes():
    for f in WEB.glob("big*.js"):
        assert not re.search("[\u2013\u2014]", f.read_text("utf-8")), f.name
