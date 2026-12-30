"""The guide "Which 2x2 case is it?": its puzzles are the Ortega cases, and its rule for the bars holds for every position."""
import json
from itertools import product
from pathlib import Path

from tests.test_player import node

ROOT = Path(__file__).resolve().parent.parent
CASES = {c["id"]: c for c in json.loads((ROOT / "data" / "two_cases.json").read_text("utf-8"))["cases"] if c["set"] == "ortega"}
TOPS = {k: c for k, c in CASES.items() if c["kind"] == "top"}
BARS = {k: c for k, c in CASES.items() if c["kind"] == "bars"}
OPPOSITE = {"G": "B", "B": "G", "R": "O", "O": "R"}


def ask(code, data=None):
    return node(f"await import(web + '/../tests/page_stub.mjs'); const g = await import(web + '/read-two.js'); console.log(JSON.stringify({code})); process.exit(0)", data)


def nets(setups):
    return ask("data.map(s => g.netOf(s))", setups)


def count(net, row):
    """The bars of a layer, counted on all four sides."""
    return [s for s in "FRBL" if net[s][2 * row] == net[s][2 * row + 1]]


NAME = {4: "It is finished", 1: "It has one bar", 0: "It has no bar"}


def test_the_colours_are_read_like_in_the_library():
    got = nets([c["setup"] for c in CASES.values()])
    for c, n in zip(CASES.values(), got):
        assert all(c["net"][f] == n[f] for f in "UFRBL"), c["id"]


def test_every_top_is_the_case_it_is_called():
    def yellow(n):
        return "".join("Y" if x == "Y" else "." for f in "URFBL" for x in n[f][:4 if f == "U" else 2])
    known = {}
    ids = list(TOPS)
    turns = ("", " U", " U2", " U'")
    for i, n in zip([i for i in ids for _ in turns], nets([TOPS[i]["setup"] + t for i in ids for t in turns])):
        known[yellow(n)] = TOPS[i]["name"]
    tops = [t for pair in ask("g.TOPS") for t in pair]
    assert [known[yellow(n)] for n in nets([t[0] for t in tops])] == [t[1] for t in tops]
    assert {t[1] for t in tops} == {c["name"] for c in TOPS.values()}
    # what is said about each: the number of yellow corners on top, and the yellow in front
    for (setup, name, _), n in zip(tops, nets([t[0] for t in tops])):
        assert n["U"].count("Y") == {"Pi": 0, "H": 0, "Sune": 1, "Anti-Sune": 1}.get(name, 2), name
        front, right = n["F"][:2], n["R"][:2]
        ok = {"Sune": n["U"][2] == "Y" and front[1] == "Y", "Anti-Sune": n["U"][2] == "Y" and right[0] == "Y",
              "U": n["U"][1] == n["U"][3] == "Y" and "Y" not in front and n["L"][:2] == "YY", "T": n["U"][1] == n["U"][3] == "Y" and front[0] == "Y",
              "Pi": front.count("Y") == 1, "H": front == "YY" and n["B"][:2] == "YY", "L": (n["U"][0] == n["U"][3] == "Y") or (n["U"][1] == n["U"][2] == "Y")}
        assert ok[name], (name, setup, n)


def test_two_sides_are_enough_to_read_a_layer():
    setups = [f"{c['setup']}{a}{b}" for c in BARS.values() for a, b in product(("", " U", " U2", " U'"), ("", " D", " D2", " D'"))]
    got = nets(setups)
    read = ask("data.map(n => [0, 1].map(r => g.layerOf(n, r)))", got)
    assert len(setups) == 80
    for s, n, layers in zip(setups, got, read):
        for row in (0, 1):
            bars = count(n, row)
            assert layers[row][0] == NAME[len(bars)], s
            if len(bars) == 1:
                assert layers[row][1] == {"F": "front", "R": "right", "B": "back", "L": "left"}[bars[0]], s


def test_the_bar_puzzles_are_what_they_say():
    layers, both = ask("[g.LAYERS, g.BOTH]")
    for (setup, name), n in zip(layers, nets([x[0] for x in layers])):
        assert n["U"] == "YYYY" and name == NAME[len(count(n, 0))], setup
    assert {x[1] for x in layers} == set(NAME.values())
    words = {(1, 1): "A bar in both layers", (0, 0): "No bar at all", (0, 1): "A bar in one, none in the other", (1, 4): "One finished, a bar in the other", (0, 4): "One finished, no bar in the other"}
    assert len(both) == len(BARS) == 5
    for (setup, name), n in zip(both, nets([x[0] for x in both])):
        assert words[tuple(sorted((len(count(n, 0)), len(count(n, 1)))))] == name, setup
    # the two single questions: a bar in front only, and one at the back that you do not see
    a, b = nets([layers[0][0], layers[1][0]])
    assert count(a, 0) == ["F"] and count(b, 0) == ["B"] and OPPOSITE[b["F"][0]] == b["F"][1]


def test_the_top_algs_keep_the_bottom():
    """The last words say so: the bottom layer can be read before the top alg."""
    for c in TOPS.values():
        start = nets([f"{c['setup']}"])[0]
        done = nets([f"{c['setup']} {c['algs'][0].get('turn') or ''} {c['algs'][0]['alg']}"])[0]
        assert len(count(done, 1)) == 4 and len(count(start, 1)) == 4, c["id"]

