"""What the Square-1 lessons show and claim, the case finder, the exercises and the addresses."""
from collections import Counter
from itertools import product
from pathlib import Path

from fastapi.testclient import TestClient

from app import main
from pipeline import sq1
from pipeline import sq1_cases as sc
from tests.test_player import node, pytestmark  # noqa: F401  (needs node)

WEB = Path(__file__).resolve().parent.parent / "web"
c = TestClient(main.app)
CASES = [k for k in sc.load()["cases"] if k["set"] in sc.SETS]       # sq1_packs.py: test_sq_packs.py
STUB = "globalThis.document = { querySelector: () => null, addEventListener() {}, documentElement: {} }; globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };"
n = lambda s: [k for k in CASES if k["set"] == s]


def test_every_lesson_does_what_it_says():
    lessons = node(STUB + "const g = await import(web + '/sq-text.js'); console.log(JSON.stringify(g.LESSONS))", None)
    assert len({x["id"] for x in lessons}) == len(lessons) == 20
    for x in lessons:
        assert x["text"] and x["about"].endswith(".") and all(i in sc.by_id() for i in x.get("list", []))
        for k in x.get("cases", []):
            before = sq1.play(k["setup"])
            after = sq1.play(k["alg"], before)
            if k["ends"] == "solved":
                assert after == sq1.SOLVED, k["t"]
                assert x["id"] != "middle" or (before[:2] == sq1.SOLVED[:2] and before[2] == 1 and k["alg"].count("/") == 3)
            elif "-" in k["ends"]:                                       # the case that is left
                assert sc.which(after) == k["ends"], k["t"]
            else:
                assert sc.done(k["ends"], after) and not sc.done(k["ends"], before), k["t"]


def test_what_the_lessons_claim():
    slices = Counter(k["algs"][0]["moves"] for k in n("cs"))
    assert slices == {1: 1, 2: 3, 3: 13, 4: 44, 5: 74, 6: 32, 7: 2} and len(n("cs")) == 169
    assert [len(n(s)) for s in ("co", "eo", "cp", "ep", "par")] == [7, 7, 8, 49, 5]
    assert max(k["algs"][0]["moves"] for k in n("co")) == 3
    kinds = {w for k in n("cs") for w in (k["top"], k["bottom"])}
    assert len(kinds) == 29
    free = []
    for x, y in product((-1, 0, 1), repeat=2):
        try:
            sq1.play("/", sq1.turn(sq1.SOLVED, x, y))
            free.append((x, y))
        except ValueError:
            pass
    assert sorted(free) == [(0, -1), (0, 0), (1, -1), (1, 0)]
    ways = {i: sc.by_id()[i]["algs"][0]["moves"] for i in ("co-1", "eo-1", "eo-2", "ep-9", "ep-10", "par-3")}
    assert ways == {"co-1": 1, "eo-1": 2, "eo-2": 4, "ep-9": 3, "ep-10": 4, "par-3": 10}
    by = sc.by_id()
    assert (by["cp-2"]["name"], by["ep-9"]["name"], by["ep-10"]["name"], by["par-3"]["name"]) == ("Adj / Adj", "Opp / Opp", "Adj / Adj", "Opp parity")
    assert "front shows opposite colours, right neighbouring" in by["cp-2"]["clue"] and by["cp-2"]["odds"] == [256, 576]
    assert max(k["odds"][0] for k in n("ep")) == 16 == by["ep-34"]["odds"][0] == by["ep-35"]["odds"][0] and sum(k["odds"][0] for k in n("ep")) == 287      # and solved
    groups = Counter(k["group"] for k in n("ep"))
    assert groups == {"One layer": 8, "Both layers": 16, "Both layers, two trade or four go round": 25}
    # a counterpart has the numbers of each turn exchanged
    swap = lambda alg: sq1.write([m if m == "/" else (m[1], m[0]) for m in sq1.parse(alg)])
    for a, b in (("cs-5", "cs-6"), ("cs-8", "cs-9"), ("cs-10", "cs-11")):
        assert (by[a]["top"], by[a]["bottom"]) == (by[b]["bottom"], by[b]["top"])
        assert any(sc.check(b, swap(x["alg"])) for x in by[a]["algs"])


def reach(name, ids, most):
    """How many of these algs each case of a step needs at most, with any turn of the layers in between."""
    algs, keys, seen, front = [sc.by_id()[i]["algs"][0]["alg"] for i in ids], sc._keys(), {}, [sq1.SOLVED]
    for depth in range(1, most + 1):
        new = {}
        for s in front:
            for (x, y), a in product(product((0, 3, 6, 9), repeat=2), algs):
                p = sq1.play(sq1.undo(a), sq1.turn(s, x, y))
                p = sq1.turn(p, *sc._square(p))
                k = sc.key(p)
                if k and k[0] == name and seen.setdefault(k, depth) == depth and (k, p[0], p[2]) not in new and len(new) < 400:
                    new[k, p[0], p[2]] = p
        front = list(new.values())
    return {keys[k]: d for k, d in seen.items() if k in keys}


def test_eight_algs_are_enough():
    """The stage of the study plan with one or two algs for each step does every case of that step."""
    first = node(STUB + "const p = await import(web + '/sq-data.js'); console.log(JSON.stringify(p.FIRST))", None)
    assert first == ["co-1", "co-2", "eo-1", "eo-2", "cp-2", "ep-9", "ep-10", "par-3"]
    for name, most in (("co", 2), ("eo", 3), ("cp", 2), ("ep", 4)):
        got = reach(name, [i for i in first if i.startswith(name)], most)
        assert set(got) == {k["id"] for k in n(name)}, name
    # after the parity alg an even number of trades is left, whichever parity it was
    par = sc.by_id()["par-3"]["algs"][0]["alg"]
    for k in n("par"):
        left = sc.key(sq1.play(par, sq1.play(k["setup"])))
        assert left is None or left[0] == "ep"


def test_the_finder_names_every_edge_case():
    """Whichever way the layers are turned, the finder gives the case and the corners to hold in front."""
    data = n("ep") + n("par")
    got = node(STUB + """const r = await import(web + '/sq-rules.js'), g = await import(web + '/sq3d.js');
      const home = u => Math.floor(u % 12 / 3), see = l => [0, 1, 2, 3].map(s => home(l[3 * ((s - home(l[1]) + 4) % 4)])), wrong = [];
      for (const c of data) {
        const s = g.apply(g.solved(), c.setup), f = r.edgeFits(data, see(s.t), see(s.b));
        if (f.case?.id !== c.id || f.parity !== (c.set === 'par')) { wrong.push(c.id); continue; }
        // the same case seen with other colours: rename the sides of the top by one
        const t = see(s.t).map((e, i, l) => (l[(i + 3) % 4] + 1) % 4), h = r.edgeFits(data, t, see(s.b));
        if (h.case?.id !== c.id) wrong.push(c.id + ' renamed');
        // do what it says: with these corners in front, the layers show the edges of the picture
        const pic = l => [0, 1, 2, 3].map(i => (home(l[3 * i]) - home(l[1]) + 4) % 4).join(), seen = (e, front) => [0, 1, 2, 3].map(i => (e[(i + front) % 4] - front + 4) % 4).join();
        for (const [e, side, l] of [[see(s.t), f.top, s.t], [t, h.top, s.t], [see(s.b), f.bottom, s.b]]) if (seen(e, r.AROUND.indexOf(side)) !== pic(l)) wrong.push(c.id + ' front');
      }
      const all = []; const go = (l, rest) => rest.length ? rest.forEach((x, i) => go([...l, x], rest.filter((_, j) => j !== i))) : all.push(l); go([], [0, 1, 2, 3]);
      let known = 0, par = 0, done = 0, none = 0;
      for (const t of all) for (const b of all) { const f = r.edgeFits(data, t, b); if (f.done) done++; else if (f.case && !f.parity) known++; else if (f.parity) par++; else none++; }
      console.log(JSON.stringify([wrong, done, known, par, none]))""", data)
    assert got == [[], 1, 287, 288, 0]


def test_drills_leave_their_case():
    import random
    rng = random.Random(4)
    for x in CASES:
        assert sc.which(sq1.play(sc.drill(x["id"], rng)["scramble"])) == x["id"]


def test_addresses():
    lib = c.get("/api/sq/cases").json()
    assert len(lib["cases"]) == len(sc.load()["cases"]) > 245
    assert "/" in c.get("/api/sq/drill?case=ep-9").json()["scramble"] and c.get("/api/sq/drill?case=nope").status_code == 404
    for kind in ("cs", "co", "eo"):
        for _ in range(12):
            t = c.get(f"/api/sq/task?kind={kind}").json()
            assert t["ways"], t
            for w in t["ways"]:
                r = c.post("/api/sq/task", json={"case": t["case"], "setup": t["setup"], "text": w["alg"]}).json()
                assert r == {"ok": True, "moves": w["moves"]}
            assert not c.post("/api/sq/task", json={"case": t["case"], "setup": t["setup"], "text": "3,0"}).json()["ok"]
    assert c.get("/api/sq/task?kind=ep").status_code == 404
    bad = c.post("/api/sq/task", json={"case": "co-1", "setup": "0,-1 / 0,1", "text": "/ 2,0 / 1,0 /"})
    assert bad.status_code == 422 and "corner is in the way" in bad.json()["detail"]
    assert c.post("/api/sq/task", json={"case": "co-1", "setup": "0,-1 / 0,1", "text": "hello"}).status_code == 422
    try:
        assert c.post("/api/custom_alg/sq/co-1", json={"alg": "1,0 / 3,3"}).status_code == 200
        own = c.get("/api/sq/states").json()["co-1"]
        assert own["custom_algs"][0].startswith("1,0 /") and own["custom_info"][0].get("alg", own["custom_algs"][0]) == own["custom_algs"][0]
        parity = next(x for x in lib["cases"] if x["id"] == "par-3")["algs"][0]["alg"]
        assert c.post("/api/custom_alg/sq/ep-9", json={"alg": parity}).status_code == 422
        assert len(own["custom_algs"]) == 1 and own["custom_info"][0]["moves"] == 1
        assert c.post("/api/custom_alg/sq/co-2", json={"alg": "1,0 / 3,3"}).status_code == 422
        assert c.post("/api/sq/known", json={"ids": ["cp-2"]}).json()["cp-2"]["status"] in ("comfortable", "mastered")
        s = c.get("/api/scramble?event=square1").json()
        assert s["random_moves"] != s["random_state"] and sq1.play(s["scramble"])
        from pipeline import sq1_solver
        sq1_solver.tables()
        s = c.get("/api/scramble?event=square1").json()
        assert s["random_state"] and not s["random_moves"] and sq1.play(s["scramble"])
    finally:
        main.con.execute("DELETE FROM case_state WHERE stage='sq'")
        main.con.commit()


def test_the_corner_places_lesson_ends_in_two_algs():
    """Hold it as the lesson says: Adj / Adj with both pairs at the back; else each matching pair on the left or right. Then the one alg twice at most."""
    alg = next(x for x in n("cp") if x["id"] == "cp-2")["algs"][0]["alg"]
    home = lambda u: (u % 12) // 3                                       # which corner of its layer
    def pairs(layer):                                                   # the places (0 front, 1 right, 2 back, 3 left) of sides whose corners match
        k = [home(layer[3 * i + 1]) for i in range(4)]                   # corner i lies between place i and i + 1
        return [i for i in range(4) if (k[i] - k[i - 1]) % 4 == 1]
    square = lambda s: sc.turn(s, *sc._square(s))
    def ways(s, good):
        for x in range(0, 12, 3):
            for y in range(0, 12, 3):
                t = sc.turn(s, x, y)
                # the bottom is counted along its own turning, so its place 1 is seen on the left: left and right are asked for together
                if all(len(p := pairs(l)) != 1 or p[0] in good for l in t[:2]):
                    yield square(sc.play(alg, t)) if sc.key(square(sc.play(alg, t))) else None
    done = lambda s: s is None or sc.key(s)[0] in ("ep", "par")
    for x in n("cp"):
        s = square(sc.play(x["setup"]))
        if x["id"] == "cp-2":
            assert all(done(t) for t in ways(s, (2,)))
            continue
        for t in ways(s, (1, 3)):
            assert done(t) or sc.which(t) == "cp-2" and all(done(u) for u in ways(t, (2,))), x["id"]


def lesson(i):
    return node(STUB + f"const g = await import(web + '/sq-text.js'); console.log(JSON.stringify(g.LESSONS.find(l => l.id === '{i}')))", None)


def square_case(kind, s):
    """The positions that each case can be held in: its setup turned by quarter turns, the layers square."""
    base = sq1.play(next(k for k in n(kind) if k["id"] == s)["setup"])
    base = sc.turn(base, *sc._square(base))
    return [sc.turn(base, x, y) for x, y in product((0, 3, 6, 9), repeat=2)]


def wrong(s, at):
    """For each layer the places (0 front, 1 right, 2 back, 3 left) of the pieces that belong in the other one. `at` 1: corners, 0: edges."""
    return tuple(frozenset(i for i in range(4) if s[layer][3 * i + at] // 12 != layer) for layer in (0, 1))


def after(alg, s):
    out = sq1.play(alg, s)
    assert sq1.square(out[0]) and sq1.square(out[1]), alg
    return out


def kind(w):
    return ("across" if w in ({0, 2}, {1, 3}) else "near") if len(w) == 2 else len(w)


def test_the_corner_lines_do_every_case():
    """Every way of holding every corner case that a line of the lesson describes gives what the line says."""
    lines = [x for x in lesson("corners")["text"] if isinstance(x, list)][0]
    assert len(lines) == 6
    one, two = "0,-1 / -3,0 / 0,1", "0,-1 / 0,1"
    right = lambda w: w == {0, 1}                                        # front right and back right
    states = [s for k in n("co") for s in square_case("co", k["id"])]
    used = set()

    def step(s):
        t, b = wrong(s, 1)
        sizes, kinds = len(t), (kind(t), kind(b))
        assert len(t) == len(b)
        if right(t) and right(b):
            return 0, two
        if sizes == 3 and {0, 1} <= t and {0, 1} <= b:
            return 1, two
        if sizes == 4:
            return 2, two
        if sorted(map(str, kinds)) == ["across", "near"] and right(t if kinds[0] == "near" else b):
            return 3, two
        if kinds == ("across", "across") and 0 in t and 1 in b:
            return 4, two
        if sizes == 1 and t == {3} and b == {0}:
            return 5, one
        return None

    left = {0: (0,), 1: (1,), 2: ((2, "near"),), 3: (1,), 4: ((2, "near"),), 5: (0,)}
    for s in states:
        got = step(s)
        if got is None:
            continue
        line, alg = got
        used.add(line)
        t, b = wrong(after(alg, s), 1)
        want = left[line][0]
        if isinstance(want, tuple):
            assert (len(t), len(b), kind(t), kind(b)) == (2, 2, "near", "near"), line
        else:
            assert len(t) == len(b) == want, line
    assert used == set(range(6))
    for k in n("co"):                                                    # each case can be held as some line says
        assert any(step(s) for s in square_case("co", k["id"])), k["id"]


def test_the_edge_table_does_every_case():
    table = next(x for x in lesson("edges")["text"] if isinstance(x, dict))["table"]
    algs = {"A": "1,0 / -1,-1 / 0,1", "B": "0,-1 / 0,-3 / 1,1 / 0,3 / -1,0"}
    assert [sc.by_id()[i]["algs"][0]["alg"] for i in ("eo-1", "eo-2")] == [algs["A"], algs["B"]]
    names = {"front": 0, "right": 1, "back": 2, "left": 3}
    places = lambda words: None if words == "anywhere" else frozenset(v for w, v in names.items() if w in words)
    left = {"nothing": (0, 0), "two neighbours on both": ("near", "near"), "two across on both": ("across", "across"),
            "across on top, neighbours below": ("across", "near"), "neighbours on top, across below": ("near", "across")}
    what = {"Two across on both": ("across", "across"), "Two neighbours on both": ("near", "near"), "Neighbours on top, across below": ("near", "across"),
            "Across on top, neighbours below": ("across", "near"), "All four": (4, 4), "One": (1, 1), "Three": (3, 3)}
    seen = set()
    for name, top, bottom, alg, rest in table[1:]:
        held = [s for k in n("eo") for s in square_case("eo", k["id"]) if tuple(map(kind, wrong(s, 0))) == what[name]
                and all(p is None or w == p for w, p in zip(wrong(s, 0), (places(top), places(bottom))))]
        assert held, name
        for s in held:
            t, b = wrong(after(algs[alg], s), 0)
            assert (kind(t), kind(b)) == left[rest], name
        seen.add(what[name])
    assert seen == {tuple(map(kind, wrong(square_case("eo", k["id"])[0], 0))) for k in n("eo")}


def test_the_shape_table_names_every_layer():
    table = next(x for x in lesson("count-edges")["text"] if isinstance(x, dict))["table"]
    rows = {(int(c), "" if g == "none" else g.replace(" ", "")): name for c, g, name in table[1:]}

    def gaps(word):
        w = word[word.index("c"):] + word[:word.index("c")]
        g = [len(x) for x in w.split("c")[1:]]
        ways = [g[i:] + g[:i] for i in range(len(g))]
        return ["".join(map(str, x)) for x in ways + [x[::-1] for x in ways]]

    for k in n("cs"):
        s = sq1.play(k["setup"])
        for name, layer in ((k["top"], s[0]), (k["bottom"], s[1])):
            word = sq1.shape(layer)
            corners = word.count("c")
            assert word.count("e") == 12 - 2 * corners
            found = {rows[corners, g] for g in gaps(word) if (corners, g) in rows} if corners < 6 else {rows[6, ""]}
            if corners in (2, 3):
                plain = name.removeprefix("Left ").removeprefix("Right ")
                assert not found and (plain in ("8", "6") or sorted(plain.split("-")) == sorted(x for x in gaps(word)[0] if x != "0")), name
            else:
                assert len(found) == 1, (name, found)
                got = found.pop()
                assert name == got or got.endswith("left or right") and name.split()[1] == got.split(",")[0].lower(), (name, got)


def test_no_finger_tricks():
    assert not any(w in (WEB / "sq-text.js").read_text("utf-8").lower() for w in ("index finger", "wrist"))


def test_the_whole_solve_goes_from_the_scramble_to_solved():
    x = lesson("whole")
    scramble = x["text"][1]
    done = sq1.play(scramble)
    assert not sq1.square(done[0]) and x["cases"][-1]["ends"] == "solved"
    for k in x["cases"]:
        assert sq1.play(k["setup"]) == done, k["t"]                     # each picture starts where the one before ended
        done = sq1.play(k["alg"], done)
    assert done == sq1.SOLVED


def test_the_numbers_about_the_second_way():
    from pipeline import sq1_parity
    rows = sq1_parity.load()["shapes"]
    total, mean = sum(r["weight"] for r in rows), lambda i: sum(r["slices"][i] * r["weight"] for r in rows) / sum(r["weight"] for r in rows)
    assert (round(mean(0), 1), round(mean(1), 1)) == (4.6, 5.1)
    assert .68 < sum(r["weight"] for r in rows if r["slices"][1] <= r["slices"][0]) / total < .75


def test_the_solve_without_parity_is_what_it_says():
    from pipeline import sq1_parity
    solve = next(x for x in node(STUB + "const g = await import(web + '/sq-text.js'); console.log(JSON.stringify(g.LESSONS))", None) if x["id"] == "fast-solve")
    first = solve["cases"][0]
    start, shape = sq1.play(first["setup"]), next(r for r in sq1_parity.load()["shapes"] if r["id"] == "cs-39")
    n = sq1_parity.count(start)
    assert first["setup"] == solve["text"][1] and first["alg"].strip() == shape["other"].strip() and shape["slices"] == [4, 4] and shape["mark"] == 1
    assert (n["corners"], n["edges"], n["total"]) == ((1, 2, 3), (2, 3, 3), 14)
    assert sq1_parity.odd(sq1.play(shape["first"], start)) == 1 and sq1_parity.odd(sq1.play(shape["other"], start)) == 0
    assert sum(sq1.slices(c["alg"]) for c in solve["cases"]) == 16


def test_the_two_short_algs_bring_every_edge_home():
    """The finder's way with only Opp and Adj on both layers, turned on the puzzle from every edge case without parity."""
    got = node(STUB + """const r = await import(web + '/sq-rules.js'), g = await import(web + '/sq3d.js');
      const home = u => Math.floor(u % 12 / 3), see = l => [0, 1, 2, 3].map(s => home(l[3 * ((s - home(l[1]) + 4) % 4)])), own = ['ep-9', 'ep-10'].map(id => data.find(c => c.id === id)), wrong = [], uses = {};
      const hold = (s, top, bottom) => { for (const x of [0, 3, 6, -3]) for (const y of [0, 3, 6, -3]) { const t = g.apply(s, `${x},${y}`); if (r.AROUND[home(t.t[1])] === top && r.AROUND[home(t.b[1])] === bottom) return t; } };
      for (const c of data) {
        let s = g.apply(g.solved(), c.setup); const way = r.wayWith(own, see(s.t), see(s.b)); if (c.set === 'par') { if (way) wrong.push(c.id); continue; }
        uses[way.length] = (uses[way.length] || 0) + 1;
        for (const w of way) s = g.apply(hold(s, w.top, w.bottom), w.case.algs[0].alg);
        if (!r.edgeFits(data, see(s.t), see(s.b)).done) wrong.push(c.id);
      }
      console.log(JSON.stringify([wrong, uses]))""", n("ep") + n("par"))
    assert got == [[], {"1": 2, "2": 18, "3": 23, "4": 6}]
