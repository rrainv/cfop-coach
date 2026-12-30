"""What the case panel says an alg does, held against the Python simulator for every alg of the library."""
import itertools
import json
import re
from pathlib import Path

from fastapi.testclient import TestClient

from app import main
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
        assert sorted(pairs + got["still"]) == ["back left", "back right", "front left", "front right"], alg      # every pair is told once
        for r in got["rows"]:
            for t in r["trips"]:
                assert 0 <= t["from"] < t["to"] < len(got["moves"]), alg
            assert all(a["to"] + 1 < b["from"] for a, b in itertools.pairwise(r["trips"])), alg
        assert "undefined" not in got["html"] and "NaN" not in got["html"]
        assert len(re.findall(r"<b>", got["html"])) in (0, len(got["moves"]))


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
    assert [(r["name"], r["trips"]) for r in t["rows"]] == [("front right pair", [{"from": 0, "to": 4}]), ("front left pair", [{"from": 5, "to": 13}])]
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
