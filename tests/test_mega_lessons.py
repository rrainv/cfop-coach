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
    assert len({x["id"] for x in lessons}) == len(lessons) == 15
    for x in lessons:
        assert x["text"] and x["about"].endswith(".") and all(i in mc.by_id() for i in x.get("list", []))
        for k in x["cases"]:
            start = mega.play(k["setup"])
            if k["ends"] == "seen":                                        # white and strong stay whole, and the pieces that are shown come home
                to = dict(zip(white, k["to"]))
                base, own = [], []
                for i, (p, _) in enumerate(mega.KEYS):
                    name = [to[f] for f in p]
                    (base if all(f[0] == "D" for f in name) else own if " ".join(sorted(name)) in k["see"] else []).append(i)
                right = lambda s, some: all(s[i] == mega.SOLVED[i] for i in some)
                after = mega.play(k["alg"], start)
                assert len(own) in (2, 7) and right(start, base) and not right(start, own) and right(after, base + own), k["t"]
                assert to["U"][0] != "D" and to["U"] != "U"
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
    data = [k for k in CASES if k["set"] != "pair"]
    got = node(STUB + """const r = await import(web + '/mega-rules.js'), m = await import(web + '/mega3d.js');
      console.log(JSON.stringify(data.map(c => r.TURNS.map(t => { const s = m.apply(m.apply(m.solved(), c.setup), t + (['ep', 'cp'].includes(c.set) ? ' y2' : ''));
        if (['eo', 'co'].includes(c.set)) return r.greyFits(data, new Set([...r.TOP, ...r.BARS].filter(i => s[i] === 'U'))).map(x => [x[0].id, x[1], 'F']);
        return r.homeFits(data, Object.fromEntries(r.BARS.map(i => [i, s[i]]))).map(x => [x[0].id, x[1], x[2]]); }))))""", data)
    for k, rows in zip(data, got):
        for t, found in zip(mc.TURNS, rows):
            assert [f[0] for f in found] == [k["id"]], (k["id"], t, found)
            seen = mega.play(t, mega.play(k["setup"]))
            a = k["algs"][0]
            turns = found[0][1]
            if k["set"] in ("ep", "cp"):                                  # any hold will do: the answer names the front side and the edge above it
                _, front, edge = found[0]
                seen = next(x for x in (mega.play(" ".join(["y"] * n), seen) for n in range(5)) if x[mega.IX[frozenset("F"), "F"]] == front)
                turns = [x for x in mc.TURNS if mega.play(x, seen)[mc.EDGE[0][1]] == edge]
                assert len(turns) == 1
            for turn in turns:
                now = mega.play(mc.join(turn, a["turn"], a["alg"]), seen)
                assert any(mc.done(k["set"], mega.play(mc.join(x, " ".join(["y"] * n)), now)) for x in mc.TURNS for n in range(5)), (k["id"], t, turn)


def test_addresses():
    assert len(c.get("/api/mega/cases").json()["cases"]) == 84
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


def test_words_have_no_dashes():
    for f in WEB.glob("mega*.js"):
        assert not re.search("[\u2013\u2014]", f.read_text("utf-8")), f.name
