"""The guide "Which Skewb case is it?": its puzzles, and its rule for the centres, in every position after a layer."""
import json
from itertools import permutations
from pathlib import Path

from tests.test_player import node

ROOT = Path(__file__).resolve().parent.parent
CASES = json.loads((ROOT / "data" / "skewb_cases.json").read_text("utf-8"))["cases"]
HOME = dict(zip("YGOBRW", "UFRBLD"))
KIND = {(): "They are all home", (3,): "Three go round", (2, 2): "Two pairs trade places", (5,): "All five move"}


def ask(code, data=None):
    return node(f"await import(web + '/../tests/page_stub.mjs'); const g = await import(web + '/read-skewb.js'); console.log(JSON.stringify({code})); process.exit(0)", data)


def cycles(goes):
    seen, out = set(), []
    for f in goes:
        n = 0
        while f not in seen:
            seen.add(f)
            f, n = goes[f], n + 1
        if n > 1:
            out.append(n)
    return tuple(sorted(out))


def kind(net):
    return KIND[cycles({f: HOME[net[f][2]] for f in "UFRBLD"})]


def test_three_centres_tell_the_kind_in_every_view_of_every_case():
    nets = [v["net"] for c in CASES for v in (c, *c["angles"])]
    assert len(nets) == 4 * len(CASES) == 544
    assert [x[0] for x in ask("data.map(g.centresOf)", nets)] == [kind(n) for n in nets]


def test_three_centres_tell_the_kind_in_all_sixty_ways():
    colour = {v: k for k, v in HOME.items()}
    ways = [dict(zip("UFRBL", p)) for p in permutations("UFRBL")]
    ways = [w for w in ways if cycles(w) in KIND]              # the others cannot come up: only an even number of trades can
    assert len(ways) == 60
    nets = [{"D": "WWWWW", **{f: f"..{colour[w[f]]}.." for f in w}} for w in ways]
    assert [x[0] for x in ask("data.map(g.centresOf)", nets)] == [KIND[cycles(w)] for w in ways]


def test_the_top_tells_pi_from_peanut():
    for c, got in zip(CASES, ask("data.map(n => n.map(g.cornersOf))", [[v["net"] for v in (c, *c["angles"])] for c in CASES])):
        assert len(set(got)) == 1, c["id"]
        if c["set"] == "centres":
            assert got[0] == "All right already"
        elif c["group"].startswith(("Pi", "Peanut")):
            assert got[0] == c["group"].split(" ")[0], c["id"]


def test_the_puzzles_are_what_they_say():
    corners, centres, whole = ask("[g.CORNERS, g.CENTRES, g.WHOLE].map(l => l.map(([s, x]) => [s, x, g.netOf(s), g.cornersOf(g.netOf(s))]))")
    short = {"Three go round": "three go round", "Two pairs trade places": "two pairs", "All five move": "all five"}
    for _, name, net, top in corners + centres + whole:
        assert net["D"] == "WWWWW" and all(net[f][3] == net[f][4] == c for c, f in HOME.items() if f in "FRBL")
    assert [x[1] for x in corners] == [x[3] for x in corners] and len({x[1] for x in corners}) == 3
    assert all(x[1] == kind(x[2]) and x[3] == "All right already" for x in centres) and len({x[1] for x in centres}) == 3
    assert all(x[1] == f"{x[3]}, {short[kind(x[2])]}" for x in whole) and len({x[1] for x in whole}) == len(whole)


def test_what_is_said_about_the_single_cubes():
    peanut, one, pair = ask("""[g.CORNERS[1][0], g.CENTRES[0][0], "z2 B' b' r b B r B' r' y"].map(g.netOf)""")
    assert [i for i in (0, 1, 3, 4) if peanut["U"][i] == "Y"] == [1, 3]                              # front left and back right
    assert [one[f][2] for f in "UFR"] == ["B", "G", "O"]
    assert pair["F"][2] == "O" and pair["R"][2] == "G" and pair["U"][2] == "B" and pair["B"][2] == "Y"
    seen = {}
    for c in CASES:
        if c["set"] == "all":
            seen.setdefault((sum(c["net"]["U"][i] == "Y" for i in (0, 1, 3, 4)), kind(c["net"])), []).append(c["id"])
    sizes = [len(v) for k, v in seen.items() if k[1] != "They are all home"]
    assert (min(sizes), max(sizes), len(sizes)) == (15, 24, 6)
