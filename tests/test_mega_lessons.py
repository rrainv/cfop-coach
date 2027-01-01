"""What the Megaminx lessons show and claim, the case finder, and the addresses."""
import re
from itertools import product
from pathlib import Path

from fastapi.testclient import TestClient

from app import main
from pipeline import mega
from pipeline import mega_cases as mc
from tests.test_player import node, pytestmark  # noqa: F401  (needs node)

WEB = Path(__file__).resolve().parent.parent / "web"
c = TestClient(main.app)
CASES = mc.load()["cases"]
STUB = "globalThis.document = { querySelector: () => null, addEventListener() {}, documentElement: {} };"


def star(s):
    return all(s[i] == x for i, (p, x) in enumerate(mega.KEYS) if "U" in p and len(p) < 3)


def test_every_lesson_does_what_it_says():
    lessons, white = node(STUB + "const g = await import(web + '/mega-text.js'), m = await import(web + '/mega3d.js'); console.log(JSON.stringify([g.LESSONS.map(l => ({ ...l, cases: (l.cases || []).map(c => ({ ...c, to: c.held && m.heldAs(...c.held)(m.SIDES) })) })), m.SIDES]))", None)
    ends = {"solved": lambda s: s == mega.SOLVED, "star": star, "pair": mega.below_done}
    assert len({x["id"] for x in lessons}) == len(lessons) == 25
    for x in lessons:
        assert x["text"] and x["about"].endswith(".") and all(i in mc.by_id() for i in x.get("list", []))
        for k in x["cases"]:
            start = mega.play(k["setup"])
            if k["ends"] == "step":                                        # the whole solve has a test of its own
                continue
            if k["ends"] == "seen":                                        # white and strong stay whole, and the pieces that are shown come home
                to = dict(zip(white, k.get("to") or white))
                base, shown, new = [], [], []
                for i, (p, _) in enumerate(mega.KEYS):
                    name = [to[f] for f in p]
                    word = " ".join(sorted(name))
                    if all(f[0] == "D" for f in name):
                        base.append(i)
                    elif word in k["see"]:
                        shown.append(i)
                        if word in k["new"]:
                            new.append(i)
                assert len({" ".join(sorted(to[f] for f in mega.KEYS[i][0])) for i in shown}) == len(k["see"]), k["t"]
                right = lambda s, some: all(s[i] == mega.SOLVED[i] for i in some)
                after = mega.play(k["alg"], start)
                assert right(start, base + [i for i in shown if i not in new]) and not right(start, new) and right(after, base + shown), k["t"]
                assert to["U"][0] != "D"
                continue
            assert ends[k["ends"]](mega.play(k["alg"], start)), (x["id"], k["t"])
            assert k["ends"] == "solved" or not ends[k["ends"]](start), (x["id"], k["t"])
            if k.get("to"):
                assert sorted(k["to"]) == sorted(white)                   # still twelve different colours
                at = dict(zip(white, k["to"]))
                assert at["U"] == "D" if k["ends"] != "pair" else at["DR"] == "D" and "U" not in (at["F"], at["R"], at["U"])


def test_what_the_lessons_claim():
    n = lambda s: [k for k in CASES if k["set"] == s]
    assert (len(n("eo")), len(n("co")), len(n("ep")), len(n("cp")), len(n("pair"))) == (3, 16, 3, 15, 47)
    edges = lambda i: mc.read(mega.play(mc.by_id()[i]["setup"]))[0]
    apart = lambda p: [i for i in range(5) if p[i] == i]
    assert apart(edges("ep-1")) in ([0, 2], [1, 3], [2, 4], [0, 3], [1, 4]) and len(apart(edges("ep-2"))) == 2 and apart(edges("ep-2")) not in ([0, 2], [1, 3], [2, 4], [0, 3], [1, 4])
    most = lambda p: max(sum((x + j) % 5 == i for i, x in enumerate(p)) for j in range(5))
    assert [most(edges(f"ep-{i}")) for i in (1, 2, 3)] == [2, 2, 1]
    assert set(re.sub(r"[2' ]", "", mc.by_id()["ep-1"]["algs"][0]["alg"])) == {"R", "U"}
    assert all(k["algs"][0]["moves"] == 11 for k in n("cp") if k["group"] == "Three corners") and [k["algs"][0]["moves"] for k in n("co")][4:8] == [7] * 4
    assert sorted(k["algs"][0]["moves"] for k in n("cp") if k["group"] == "All five corners")[:3] > [15, 15, 15]
    a, b = (mc.by_id()[i]["algs"][0]["alg"] for i in ("eo-1", "eo-2"))
    assert mega.play(a) == mega.play(mega.undo(b))


def test_a_few_corner_algs_do_every_case():
    """Two in a row, for the corners up and for the corners home."""
    of = lambda s, g: [k["algs"][0]["alg"] for k in CASES if k["set"] == s and k["group"] == g]
    for name, algs, most in (("co", of("co", "Three corners to twist"), 2), ("cp", of("cp", "Three corners"), 2)):
        todo = {}
        for k in CASES:
            if k["set"] == name:
                todo[mc.key(mega.play(k["setup"]))] = k["id"]
        front, seen = {mega.SOLVED}, set()
        for _ in range(most):
            front = {mega.play(mega.undo(mc.join(a, t)), s) for s in front for t in mc.TURNS for a in algs}
            keys = {}
            for s in front:
                k = mc.key(s)
                if k and k[0] == name:
                    keys.setdefault(k, s)
            seen |= set(keys)
            front = set(keys.values()) | {mega.SOLVED}
        assert set(todo) <= seen, (name, [todo[k] for k in todo if k not in seen])


def test_the_finder_names_every_case_and_the_turn():
    by = mc.by_id()
    data = [k for k in CASES if k["set"] not in ("pair", "keep", "top", "last")] + [k for k in CASES if k["set"] in ("top", "last")]
    got = node(STUB + """const r = await import(web + '/mega-rules.js'), m = await import(web + '/mega3d.js');
      console.log(JSON.stringify(data.map(c => r.TURNS.map(t => { const s = m.apply(m.apply(m.solved(), c.setup), t + (['ep', 'cp', 'last'].includes(c.set) ? ' y2' : ''));
        if (['eo', 'co', 'top'].includes(c.set)) return r.greyFits(data, new Set([...r.TOP, ...r.BARS].filter(i => s[i] === 'U'))).map(x => [x[0].id, x[1], 'F']);
        return r.homeFits(data, Object.fromEntries(r.BARS.map(i => [i, s[i]]))).map(x => [x[0].id, x[1], x[2]]); }))))""", data)
    for k, rows in zip(data, got):
        for t, found in zip(mc.TURNS, rows):
            if k["set"] == "top":                                         # first the step for the edges, then the one alg for all
                assert by[found[0][0]]["set"] == "eo", (k["id"], t, found)
                found = found[1:]
            if k["set"] == "last":                                        # the same here: the edges, then the one alg for edges and corners
                assert by[found[0][0]]["set"] == "ep", (k["id"], t, found)
                found = found[1:]
            if k["set"] == "ep" and len(found) == 2:
                assert by[found[1][0]]["set"] == "last", (k["id"], t, found)
                found = found[:1]
            if k["set"] == "eo" and len(found) == 2:                      # the example of an edge case has twisted corners, so it is one of those too
                assert by[found[1][0]]["set"] == "top", (k["id"], t, found)
                found = found[:1]
            assert [f[0] for f in found] == [k["id"]], (k["id"], t, found)
            seen = mega.play(t, mega.play(k["setup"]))
            a = k["algs"][0]
            turns = found[0][1]
            if k["set"] in ("ep", "cp", "last"):                                  # any hold will do: the answer names the front side and the edge above it
                _, front, edge = found[0]
                seen = next(x for x in (mega.play(" ".join(["y"] * n), seen) for n in range(5)) if x[mega.IX[frozenset("F"), "F"]] == front)
                turns = [x for x in mc.TURNS if mega.play(x, seen)[mc.EDGE[0][1]] == edge]
                assert len(turns) == 1
            for turn in turns:
                now = mega.play(mc.join(turn, a["turn"], a["alg"]), seen)
                assert any(mc.done(k["set"], mega.play(mc.join(x, " ".join(["y"] * n)), now)) for x in mc.TURNS for n in range(5)), (k["id"], t, turn)


def test_addresses():
    assert len(c.get("/api/mega/cases").json()["cases"]) == 84 + 240 + 136 + 60
    t = c.get("/api/mega/task").json()
    ok = c.post("/api/mega/task", json={**t, "text": t["ways"][0]["alg"]}).json()
    assert ok["ok"] and ok["moves"] == t["ways"][0]["moves"]
    assert not c.post("/api/mega/task", json={**t, "text": "R"}).json()["ok"]
    assert c.post("/api/mega/task", json={**t, "text": t["ways"][0]["alg"] + " y"}).json()["ok"]
    assert c.post("/api/mega/task", json={"case": "pair-1", "setup": mc.by_id()["pair-1"]["setup"], "text": "y F U' F'"}).json()["ok"]
    assert "without y" in c.post("/api/custom_alg/mega/pair-1", json={"alg": "y F U' F'"}).json()["detail"]
    for bad in ({"case": "nope"}, {**t, "text": "x"}, {**t, "text": ""}, {**t, "setup": 5}, {**t, "text": "R " * 300}):
        assert c.post("/api/mega/task", json=bad).status_code in (404, 422), bad
    assert c.get("/api/mega/drill?case=nope").status_code == 404
    assert mc.which(mega.play(c.get("/api/mega/drill?case=cp-3").json()["scramble"])) == "cp-3"
    assert c.post("/api/custom_alg/mega/co-5", json={"alg": "R"}).status_code == 422
    a = mc.by_id()["co-5"]["algs"][0]
    r = c.post("/api/custom_alg/mega/co-5", json={"alg": mc.join(a["turn"], a["alg"], "U U'")})   # not in the library this way
    assert r.status_code == 200, r.text
    assert "co-5" in c.post("/api/mega/known", json={"ids": ["co-5"]}).json()


def lesson(i):
    return node(STUB + f"const g = await import(web + '/mega-text.js'); console.log(JSON.stringify(g.LESSONS.find(l => l.id === '{i}')))", None)


def tables(i):
    return [x["table"][1:] for x in lesson(i)["text"] if isinstance(x, dict)]


def full(i):
    a = mc.by_id()[i]["algs"][0]
    return mc.join(a["turn"], a["alg"])


def test_the_tables_of_the_last_layer_do_every_other_case():
    """Held as the library shows the case, the row finishes the step."""
    by, seen = mc.by_id(), {}
    for lid, rows in (("corners-up", tables("corners-up")[0]), ("edges-home", tables("edges-home")[0]), ("corners-home", tables("corners-home")[0])):
        for row in rows:
            name, steps = row[0], [x.strip() for cell in row[1:] for x in cell.split(",")]
            case = next(k for k in CASES if k["name"] == name)
            s, turn = mega.play(case["setup"]), ""
            for x in steps:
                if x.startswith("U"):
                    turn = x
                    continue
                alg = full({"corners-up": f"co-{x}", "edges-home": f"ep-{x}", "corners-home": f"cp-{x}"}[lid])
                s, turn = mega.play(mc.join(turn, alg), s), ""
            assert any(mc.done(case["set"], mega.play(u, s)) for u in mc.TURNS), name
            seen.setdefault(lid, set()).add(case["id"])
    assert seen["corners-up"] == {f"co-{i}" for i in (1, 2, 3, 4, 9, 10, 11, 12, 13, 14, 15, 16)}
    assert seen["edges-home"] == {"ep-2", "ep-3"} and seen["corners-home"] == {f"cp-{i}" for i in range(5, 16)}
    assert [by[f"cp-{i}"]["group"] for i in range(1, 5)] == ["Three corners"] * 4


def test_the_steps_for_the_edges_up():
    """Side by side, apart, and all four with the grey edge at the back right."""
    words = " ".join(x for y in lesson("edges-up")["text"] if isinstance(y, list) for x in y)
    near, apart = "F U R U' R' F'", "F R U R' U' F'"
    assert near in words and apart in words
    flipped = lambda s: {i for i, x in enumerate(mc.read(s)[1]) if x}                      # 0 front, 1 right, 2 back right
    turned = lambda s: [mega.play(u, s) for u in mc.TURNS]
    for i in ("eo-1", "eo-2", "eo-3"):
        s = mega.play(mc.by_id()[i]["setup"])
        for _ in range(2):
            f = flipped(s)
            if not f:
                break
            if len(f) == 4:
                s = mega.play(near, next(x for x in turned(s) if 2 not in flipped(x)))
            else:
                x = next((x for x in turned(s) if flipped(x) == {0, 1}), None)
                s = mega.play(near, x) if x else mega.play(apart, next(x for x in turned(s) if flipped(x) == {0, 2}))
        assert not flipped(s), i


def piece(*sides):
    return frozenset(sides)


def at(s, p):
    """Where the piece `p` is, and which side its sticker of each colour is on."""
    pos = next(q for q, _ in mega.KEYS if len(q) == len(p) and {s[mega.IX[q, f]] for f in q} == p)
    return pos, {s[mega.IX[pos, f]]: f for f in pos}


def home(s, pieces):
    return all(s[i] == mega.SOLVED[i] for i, (p, _) in enumerate(mega.KEYS) if p in pieces)


def test_the_words_about_the_middle_pairs():
    """The moves in the text: the corner with R U R' U', the edge from the two places, and the tables of the fifth side."""
    words = lesson("middle-pair")["text"]
    said = str(lesson("middle-pair")["slips"])
    right, left, corner = "U R U' R' U' F' U F", "U' F' U F U R U' R'", "R U R' U'"
    flat = str(words)
    assert right in flat and left in flat and corner in flat
    edge, slot = piece("F", "R"), piece("F", "R", "DR")
    white = [p for p, _ in mega.KEYS if all(f.startswith("D") for f in p)]
    for alg, place, colour in ((right, piece("U", "F"), ("F", "F")), (left, piece("U", "R"), ("F", "U"))):
        s = mega.play(mega.undo(alg))
        pos, on = at(s, edge)
        assert pos == place and on[colour[0]] == colour[1] and home(s, white), alg
        assert home(mega.play(alg, s), white + [edge, slot])
    for n in (1, 3, 5):                                                   # a corner above its place, however it is twisted
        s = mega.play(mega.undo(" ".join([corner] * n)))
        assert at(s, slot)[0] == piece("U", "F", "R") and home(mega.play(" ".join([corner] * n), s), [slot])
    # the fifth side: front is strong, right is the light side, the finished side is on top
    done = white + [piece("R", "F"), piece("U", "F"), piece("U", "DR"), piece("U", "F", "DR")]
    lower = [piece("U", x) for x in mega.AROUND["U"]] + [piece("U", "F", "R")]
    fifth = fifth_side()
    corners, edges = [t for t in words if isinstance(t, dict)]
    corner_colours = dict(zip(("the colour of the front", "the colour of your side", "its third colour"), ("F", "R", "DR")))
    for shown, alg in corners["table"][1:]:
        s = mega.play(mega.undo(alg))
        pos, on = at(s, slot)
        assert pos == piece("BR", "R", "U") and on[corner_colours[shown]] == "BR" and fifth(s), alg
        assert home(mega.play(alg, s), [slot]) and fifth(mega.play(alg, s))
    for shown, alg in edges["table"][1:]:
        s = mega.play(mega.undo(alg))
        pos, on = at(s, edge)
        assert pos == piece("BR", "R") and on["R" if shown == "its own colour" else "F"] == "R" and fifth(s) and home(s, [slot]), alg
        assert home(mega.play(alg, s), [slot, edge]) and fifth(mega.play(alg, s))
    for alg in ("R2 BR R2' BR'", "R2 BR' R2' BR R U R' U'", "R U R'", "U R U' R'"):
        assert alg in flat + said
    out = mega.play("R2 BR R2' BR'")                                            # a twisted corner comes out of its place
    assert at(out, slot)[0] == piece("BR", "R", "U") and fifth(out)
    assert at(mega.play("R2 BR' R2' BR R U R' U'"), edge)[0] == piece("BR", "R")
    assert at(mega.play(right), edge)[0] != edge


def fifth_side():
    """True when what was finished before the fifth light side still is: held with that side on the right and the next one on top."""
    case = lesson("middle-pair")["cases"][-1]
    to = node(STUB + "const m = await import(web + '/mega3d.js'); console.log(JSON.stringify(m.heldAs(...data)(m.SIDES)))", case["held"])
    names = dict(zip(mega.FACES, to)) if len(to) == 12 else None
    order = node(STUB + "const m = await import(web + '/mega3d.js'); console.log(JSON.stringify(m.SIDES))", None)
    names = dict(zip(order, to))
    new = set(case["new"])
    keep = [i for i, (p, _) in enumerate(mega.KEYS) if all(names[f].startswith("D") for f in p) or " ".join(sorted(names[f] for f in p)) in set(case["see"]) - new]
    return lambda s: all(s[i] == mega.SOLVED[i] for i in keep)


def test_no_finger_tricks():
    assert "fingers" not in (WEB / "mega-text.js").read_text("utf-8")


def test_words_have_no_dashes():
    for f in WEB.glob("mega*.js"):
        assert not re.search("[\u2013\u2014]", f.read_text("utf-8")), f.name


def test_the_whole_solve_goes_from_the_scramble_to_solved():
    """Each picture starts where the one before ended, as its own hold sees it, and nothing of the two lower layers is lost on the way."""
    x = lesson("whole")
    order = node(STUB + "const m = await import(web + '/mega3d.js'); console.log(JSON.stringify(m.SIDES))", None)
    holds = node(STUB + "const m = await import(web + '/mega3d.js'); console.log(JSON.stringify(data.map(h => h ? m.heldAs(...h)(m.SIDES) : m.SIDES)))",
                 [["D", "DB"], *[k.get("held") for k in x["cases"]]])
    real = lambda to, alg: " ".join(dict(zip(order, to))[f] + s for f, s in map(mega.split, mega.parse(alg)))     # the same moves as seen with grey on top
    moves = lambda to, alg: real(to, unturned(alg))                  # the y turns of a picture add up to whole turns
    state = mega.play(moves(holds[0], x["text"][1]))
    assert not mega.solved(state)
    pieces = lambda s: {p for p, _ in mega.KEYS if len(p) > 1 and all(s[mega.IX[p, f]] == f for f in p)}
    lower = set()
    for i, (k, to) in enumerate(zip(x["cases"], holds[1:])):
        assert mega.play(moves(to, k["setup"])) == state, k["t"]
        after = mega.play(moves(to, k["alg"]), state)
        gained = pieces(after) - pieces(state)
        if i < 11:                                                       # the star, the first layer and the five light sides: at most one light colour
            lower |= {p for p in gained if "U" not in p and len(p & set(mega.RING)) <= 1}
        assert lower <= pieces(after), k["t"]
        if i == 10:
            assert lower == {p for p, _ in mega.KEYS if len(p) > 1 and "U" not in p and len(p & set(mega.RING)) <= 1}
        if i == 11:
            assert {p for p, _ in mega.KEYS if len(p) > 1 and "U" not in p} <= pieces(after)
            lower = {p for p, _ in mega.KEYS if len(p) > 1 and "U" not in p}
        state = after
    assert mega.solved(state) and len(x["cases"]) == 16


def unturned(alg):
    """The same moves without the turns of the whole puzzle: every later side is named as it was before the turn."""
    spin = mega._spin("U")
    back = {v: k for k, v in spin.items()}
    rot, out = {f: f for f in mega.FACES}, []
    for m in mega.parse(alg):
        f, s = mega.split(m)
        if f == "y":
            for _ in range(mega.POWER[s]):
                rot = {a: rot[back[a]] for a in mega.FACES}
        else:
            out.append(rot[f] + s)
    return " ".join(out)
