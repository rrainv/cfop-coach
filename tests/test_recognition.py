import json
from pathlib import Path

from pipeline.recognition import pll_text

S = json.loads((Path(__file__).parent.parent / "data/cfop_dataset.json").read_text("utf-8"))["stages"]
PLL = {c["id"]: c for c in S["pll"]}


def test_every_case_has_three_parts():
    texts = [a["recog"] for c in S["oll"] for a in c["algs"]] + [c["recog"] for c in S["pll"] + S["f2l"]]
    assert all(t["spot"] and t["apart"] and t["hold"] for t in texts)


def test_descriptions_identify_exactly_one_case():
    for stage in ("pll", "f2l"):
        seen = {}
        for c in S[stage]:
            key = c["recog"]["spot"]
            assert key not in seen, f"{stage} {c['id']} reads the same as {seen.get(key)}: {key}"
            seen[key] = c["id"]
    oll = {(c["algs"][0]["recog"]["spot"], c["algs"][0]["recog"]["hold"]) for c in S["oll"]}
    assert len(oll) == 57


def test_pll_wording_does_not_depend_on_the_viewing_side():
    """Turning the whole layer must not change the 'what to look for' sentence."""
    for c in S["pll"]:
        v, bl = c["view"], c["bl"]
        front, right, back, left = v[9:12], v[18:21], bl[:3][::-1], bl[3:]
        turned_view = v[:9] + right + v[12:18] + back + v[21:]
        turned_bl = left[::-1] + front
        assert pll_text(turned_view, turned_bl)["spot"] == c["recog"]["spot"], c["id"]


def test_known_cases_say_the_right_thing():
    assert "diagonal corners" in PLL["Y"]["recog"]["spot"] and "far ends" in PLL["Y"]["recog"]["spot"]
    assert "wrap around the same corner" in PLL["V"]["recog"]["spot"]
    assert "only edges move" in PLL["H"]["recog"]["spot"] and "opposite" in PLL["H"]["recog"]["spot"]
    assert "neighbouring" in PLL["Z"]["recog"]["spot"]
    assert "neighbouring corners" in PLL["T"]["recog"]["spot"]
    assert PLL["Ua"]["recog"]["spot"] != PLL["Ub"]["recog"]["spot"]


def test_preview_corner_shows_the_most_telling_sides():
    from pipeline.recognition import best_corner
    assert best_corner([0, 0, 0, 0]) == {"turn": 0, "flap": None}            # nothing to prefer: front-right
    assert best_corner([3, 3, 3, 3]) == {"turn": 0, "flap": None}
    assert best_corner([0, 0, 4, 3]) == {"turn": 2, "flap": None}            # back-left corner
    assert best_corner([3, 0, 4, 0]) == {"turn": 2, "flap": "left"} or best_corner([3, 0, 4, 0])["flap"] in ("back", "left")
    opposite = best_corner([4, 0, 3, 0])
    seen = {opposite["turn"], (opposite["turn"] + 1) % 4}
    hidden = (opposite["turn"] + 2) % 4 if opposite["flap"] == "back" else (opposite["turn"] + 3) % 4
    assert 0 in seen and hidden == 2                                         # best side visible, its opposite in the flap


def test_every_case_has_a_viewing_corner():
    for c in S["pll"]:
        assert c["best"]["turn"] in range(4) and c["best"]["flap"] in (None, "back", "left"), c["id"]
    assert all(a["best"]["turn"] in range(4) for c in S["oll"] for a in c["algs"])


def test_f2l_views_show_the_whole_pair():
    for c in S["f2l"]:
        best = c["slots"]["FR"]["best"]
        assert best["turn"] == 0 and all(face in (2, 3) and col in (0, 1, 2) for face, col in best["flaps"]), c["id"]
    assert any(c["slots"]["FR"]["best"]["flaps"] for c in S["f2l"])


def test_f2l_text_names_the_places_you_see_in_every_slot():
    """You keep green in front for all four slots, so the words must be about that cube, not a turned one."""
    from pipeline.cube import Cube
    side = {(0, 0, 1): "front", (1, 0, 0): "right", (0, 0, -1): "back", (-1, 0, 0): "left", (0, 1, 0): "up", (0, -1, 0): "down"}
    colour = {(0, 0, 1): "G", (1, 0, 0): "O", (0, 0, -1): "B", (-1, 0, 0): "R"}
    word = {"G": "green", "O": "orange", "B": "blue", "R": "red"}
    homes = {"FR": ((0, 0, 1), (1, 0, 0)), "FL": ((0, 0, 1), (-1, 0, 0)), "BL": ((0, 0, -1), (-1, 0, 0)), "BR": ((0, 0, -1), (1, 0, 0))}
    for c in S["f2l"]:
        for slot, info in c["slots"].items():
            pieces, pair, text = {}, {colour[n] for n in homes[slot]}, info["recog"]
            for p, n, col in Cube.solved().apply(info["setup"]).stickers:
                pieces.setdefault(p, {})[n] = col
            place = lambda p: "-".join(side[(0, 0, p[2])] if ax else side[(p[0], 0, 0)] for ax in (1, 0) if p[2 if ax else 0])
            at = next(p for p, f in pieces.items() if set(f.values()) == pair | {"W"})
            white = side[next(n for n, col in pieces[at].items() if col == "W")]
            home = "-".join(side[n] for n in homes[slot])
            assert f"white facing {white}" in text["spot"], (c["id"], slot, text)
            if at[1] == 1:
                assert ("above the slot" if place(at) == home else f"Corner: {place(at)} of the top layer") in text["spot"], (c["id"], slot, text)
            at = next(p for p, f in pieces.items() if set(f.values()) == pair)
            if at[1] == 1:
                assert f"Edge: {place(at)} of the top layer, {word[pieces[at][(0, 1, 0)]]} on top" in text["spot"], (c["id"], slot, text)
            assert f"empty slot at the {home.replace('-', ' ')}" in text["hold"]
