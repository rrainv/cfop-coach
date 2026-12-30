"""What the case panel says an alg does, held against the Python simulator for every alg of the library."""
import itertools
import json
import re
from pathlib import Path

from fastapi.testclient import TestClient

from app import main
from pipeline import sets
from pipeline.cube import Cube
from tests.test_player import node, pytestmark  # noqa: F401  (needs node)

ROOT = Path(__file__).resolve().parent.parent
STAGES = json.loads((ROOT / "data" / "cfop_dataset.json").read_text("utf-8"))["stages"]


def cases(stage):
    s = STAGES[stage]
    return s["cases"] if "cases" in s else s


def undo(alg):
    out = []
    for m in reversed(alg.replace("(", " ").replace(")", " ").split()):
        out.append(m[:-1] if m.endswith("'") and not m.endswith("2'") else m.rstrip("'") if "2" in m else m + "'")
    return " ".join(out)


def ran(rows):
    return node("""globalThis.matchMedia = () => ({ matches: true, addEventListener() {} }); globalThis.addEventListener = () => {}; globalThis.window = globalThis;
        globalThis.localStorage = { getItem: () => null, setItem() {} }; globalThis.document = { querySelector: () => null, addEventListener() {}, documentElement: { dataset: {}, style: {} } };
        const m = await import(web + '/alg-story.js');
        console.log(JSON.stringify(data.map(([stage, setup, alg]) => { const s = m.story(setup, alg), r = stage === 'pll' ? m.rings(setup, alg) : null;
          return { ...s, start: 0, end: 0, rings: r, text: r && m.ringText(r), html: m.storyHtml(stage, setup, alg) }; }))); process.exit(0)""", rows)


def test_every_alg_brings_back_what_it_takes_and_says_when():
    rows = [[s, f"{c.get('fixed_setup') or c['setup']} {a['pre_auf']}", a["alg"]] for s in ("oll", "pll") for c in cases(s) for a in c["algs"]]      # as the case panel does
    assert len(rows) > 300
    for (stage, _, alg), got in zip(rows, ran(rows)):
        pairs = [r["name"].removesuffix(" pair") for r in got["rows"] if r["name"].endswith(" pair")]
        assert sorted(pairs + got["still"]) == (["back left", "back right", "front left", "front right"] if not set("xyz") & set(alg) else ["blue and orange", "blue and red", "green and orange", "green and red"]), alg      # every pair is told once
        for r in got["rows"]:
            for t in r["trips"]:
                assert 0 <= t["from"] < t["to"] < len(got["moves"]), alg
            assert any(t["far"] for t in r["trips"]), alg
            assert all(a["to"] < b["from"] for a, b in itertools.pairwise(r["trips"])), alg
        assert "undefined" not in got["html"] and "NaN" not in got["html"]
        assert len(re.findall(r"<b>", got["html"])) in (0, len(got["moves"]))


def test_the_other_sets():
    """More sets: every alg of the small packs and some of 1LLL. The Roux sets are left out, their middle slice is open."""
    rows = []
    for pack, cs in sets.packs().items():
        if pack in ("cmll", "eo4a", "sbls"):
            continue
        for c in list(cs)[::40 if pack == "1lll" else 1]:
            whole = c["set"].startswith(("zbll", "ell", "1lll"))
            rows += [["pll" if whole else "oll", f"{c['setup']} {a['turn']}", a["alg"]] for a in c["algs"]]
    assert len(rows) > 3000
    for (stage, setup, alg), got in zip(rows, ran(rows)):
        pairs = [r for r in got["rows"] if r["name"].endswith(" pair")]
        assert len(pairs) + len(got["still"]) in (3, 4), (setup, alg)
        assert "undefined" not in got["html"]
        if stage == "pll":
            assert sum(len(r) - 1 for r in got["rings"]["corners"]) % 2 == sum(len(r) - 1 for r in got["rings"]["edges"]) % 2, (setup, alg)


def test_pairs_of_f2l():
    rows = [["f2l", f"{s['setup']} {s['turn'][str(i)]}", c["algs"][i]["alg"]] for c in cases("f2l") for s in c["slots"].values() for i in s["algs"]]
    assert len(rows) > 300
    for (_, setup, alg), got in zip(rows, ran(rows)):
        assert len([r for r in got["rows"] if r["name"].endswith(" pair")]) + len(got["still"]) == 3, (setup, alg)          # the three pairs that are not this case
        assert "undefined" not in got["html"]


def test_known_algs():
    algs = ["R U R' U' R' F R2 U' R' U' R U R' F'", "M2 U M U2 M' U M2", "r U2 R' U' R U' r'", "R U R' U'"]
    t, ua, wide, _ = ran([["pll" if i < 2 else "oll", undo(a), a] for i, a in enumerate(algs)])
    assert t["text"] == ["Corners: front right and back right change places.", "Edges: right and left change places."]
    assert [(r["name"], [(x["from"], x["to"]) for x in r["trips"]]) for r in t["rows"]] == [("front right pair", [(0, 4), (5, 13)]), ("front left pair", [(5, 13)])]
    assert ua["rings"]["corners"] == [] and len(ua["rings"]["edges"][0]) == 3 and len(ua["still"]) == 4
    assert [r["name"] for r in wide["rows"]] == ["front right pair", "front cross edge"]            # as you hold it, not as the centres go


def test_the_pieces_that_change_places_are_the_ones_the_simulator_moves():
    rows = [["pll", undo(c["algs"][0]["alg"]), c["algs"][0]["alg"]] for c in cases("pll")]
    pieces = lambda cube: {p: frozenset(c for q, _, c in cube.stickers if q == p) for p, _, _ in cube.stickers if p[1] == 1}
    home = pieces(Cube.solved())
    for (_, setup, alg), got in zip(rows, ran(rows)):
        # what the alg does to a solved cube, without the last turn of the top
        moved = min(sum(home[p] != x for p, x in pieces(Cube.solved().apply(f"{alg} {t}".strip())).items()) for t in ("", "U", "U'", "U2"))
        assert moved == sum(len(r) for kind in ("corners", "edges") for r in got["rings"][kind]), alg
        swaps = lambda kind: sum(len(r) - 1 for r in got["rings"][kind])
        assert swaps("corners") % 2 == swaps("edges") % 2, alg       # corners and edges always change parity together


SIDES = {"front right pair": "GO", "front left pair": "GR", "back left pair": "BR", "back right pair": "BO",
         "front cross edge": "GW", "right cross edge": "OW", "back cross edge": "BW", "left cross edge": "RW"}


def test_every_part_is_away_exactly_when_the_simulator_says_so():
    """Algs of outer turns only, where the sides never change: at each point of each alg."""
    rows = [[s, f"{c['fixed_setup']} {a['pre_auf']}".strip(), a["alg"]] for s in ("oll", "pll") for c in cases(s) for a in c["algs"] if not re.search("[xyzrludfbMESw]", a["alg"])]
    assert len(rows) > 120
    sticker = {c: n for n, c in ((n, c) for p, n, c in Cube.solved().stickers if sum(map(bool, p)) == 1)}
    for (_, setup, alg), got in zip(rows, ran(rows)):
        cube = Cube.solved().apply(setup) if setup else Cube.solved()
        for i, m in enumerate([None, *got["moves"]]):
            cube = cube.apply(m) if m else cube
            pieces = {}
            for p, n, c in cube.stickers:
                pieces.setdefault(p, []).append((n, c))
            home = {"".join(sorted(c for _, c in x)): all(sticker[c] == n for n, c in x) for x in pieces.values()}
            for part in got["parts"]:
                ids = SIDES[part["name"]]
                whole = home["".join(sorted(ids))] and (part["kind"] != "pair" or home["".join(sorted(ids + "W"))])
                assert whole != any(t["from"] < i <= t["to"] for t in part["trips"]), (alg, i, part)


def test_what_is_said_of_the_g_perms_and_the_h_perm():
    rows = [["pll", f"{c['fixed_setup']} {a['pre_auf']}".strip(), a["alg"]] for c in cases("pll") if str(c["name"])[0] in "GH" for a in c["algs"]]
    names = [str(c["name"])[0] for c in cases("pll") if str(c["name"])[0] in "GH" for _ in c["algs"]]
    for name, got in zip(names, ran(rows)):
        lengths = [sorted(len(r) for r in got["rings"][k]) for k in ("corners", "edges")]
        assert lengths == ([[3], [3]] if name == "G" else [[], [2, 2]])


def test_what_the_lesson_on_the_way_says():
    algs = ["R U R' U R U2 R'", "F R U R' U' F'", "R U R' U' R' F R2 U' R' U' R U R' F'"]
    sune, door, t = [{r["name"]: [(x["from"] + 1, x["to"] + 1) for x in r["trips"]] for r in got["rows"]} for got in ran([["oll", undo(a), a] for a in algs])]
    assert sune == {"front right pair": [(1, 7)]}
    assert door == {"front left pair": [(1, 6)]}
    assert t == {"front right pair": [(1, 5), (6, 14)], "front left pair": [(6, 14)]}
    parts = {p["name"]: [(x["from"] + 1, x["to"] + 1) for x in p["trips"]] for p in ran([["oll", undo(algs[1]), algs[1]]])[0]["parts"]}
    assert parts["front right pair"] == [(1, 6)]                    # it only goes down and back with F
    rest = {p["name"] for p in ran([["pll", undo(algs[2]), algs[2]]])[0]["parts"] if any(t["from"] < 5 <= t["to"] for t in p["trips"])}
    assert rest == {"back right pair", "right cross edge"}         # out at the place to rest
    text = (ROOT / "web" / "guide-text.js").read_text("utf-8")
    assert all(f'...from("{a}")' in text for a in algs)


def test_only_this_app_may_change_data():
    with TestClient(main.app) as c:
        body = {"known": []}
        assert c.get("/api/version").status_code == 200
        assert c.get("/api/version", headers={"host": "evil.example"}).status_code == 403
        assert c.get("/", headers={"host": "evil.example:8765"}).status_code == 403
        for bad in ({"origin": "https://evil.example"}, {"origin": "null"}, {"sec-fetch-site": "cross-site"}, {"origin": "http://localhost:1"}):
            assert c.post("/api/welcome/done", json=body, headers=bad).status_code == 403, bad
        assert c.post("/api/tools/none", json=body, headers={"origin": "http://testserver"}).status_code in (404, 405)
        r = c.get("/")
        assert "script-src 'self'" in r.headers["content-security-policy"] and "nosniff" in r.headers["x-content-type-options"]
        page = (ROOT / "web" / "index.html").read_text("utf-8")
        assert not re.search(r"<script(?![^>]*\bsrc=)|\son\w+=|https?://[^\"]*\.js", page)
        assert c.get("/docs").status_code == 404
