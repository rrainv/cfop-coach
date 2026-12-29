import json
from pathlib import Path

S = json.loads((Path(__file__).parent.parent / "data/cfop_dataset.json").read_text("utf-8"))["stages"]
PLL = {c["id"]: c for c in S["pll"]}


def test_every_case_has_three_parts():
    texts = [a["recog"] for c in S["oll"] for a in c["algs"]] + [c["recog"] for c in S["pll"] + S["f2l"]]
    assert all(t["spot"] and t["hold"] for t in texts)
    assert all(t["apart"] or not t["twins"] or t["rule"] for t in texts if "twins" in t)


def test_f2l_descriptions_identify_exactly_one_case():
    seen = {}
    for c in S["f2l"]:
        key = c["recog"]["spot"]
        assert key not in seen, f"{c['id']} reads the same as {seen.get(key)}: {key}"
        seen[key] = c["id"]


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


# ------------------------------------------------------------------ the words against the pictures
def test_oll_hold_says_what_the_picture_shows():
    from pipeline.recognition import SAID, look
    for c in S["oll"]:
        for a in c["algs"]:
            front, right = (SAID[x] for x in look(a["exec_mask"]))
            hold = a["recog"]["hold"]
            if hold.startswith("Turn"):
                want = f"both sides show {front}." if front == right else f"the front shows {front} and the right shows {right}."
            else:
                want = f"Both sides: {front}." if front == right else f"Front: {front}. Right: {right}."
            assert hold.endswith(want), (c["id"], a["alg"], hold)


def test_pll_side_words_and_extra_facts_match_the_stickers():
    from pipeline.recognition import OPPOSITE, pll_view

    def said(s):
        if s[0] == s[1] == s[2]:
            return "a full bar"
        if s[0] == s[2]:
            return f"headlights around {'the opposite' if (s[0], s[1]) in OPPOSITE else 'a neighbouring'} colour"
        if s[0] == s[1] or s[1] == s[2]:
            return f"a block on the {'left' if s[0] == s[1] else 'right'} half"
        assert len(set(s)) == 3
        return "three different colours"

    for c in S["pll"]:
        for p in c["recog"]["land"]:
            v = pll_view(c, p["r"][0])
            assert [p["front"], p["right"]] == [said(v[:3]), said(v[3:])], (c["id"], p)
            if "taking turns" in p["also"]:
                assert v[1] == v[3] != v[2] == v[4], (c["id"], v)


def test_f2l_top_colour_hint_is_true():
    from pipeline.cube import Cube
    seen = 0
    for c in S["f2l"]:
        r = c["slots"]["FR"]["recog"]
        if "top colours" not in r["apart"]:
            continue
        up = {p: col for p, n, col in Cube.solved().apply(c["slots"]["FR"]["setup"]).stickers if n == (0, 1, 0) and p[1] == 1}
        pieces = {}
        for p, n, col in Cube.solved().apply(c["slots"]["FR"]["setup"]).stickers:
            pieces.setdefault(p, set()).add(col)
        corner = next(p for p, f in pieces.items() if f == {"G", "O", "W"})
        edge = next(p for p, f in pieces.items() if f == {"G", "O"})
        assert ("top colours match" in r["apart"]) == (up[corner] == up[edge]), (c["id"], r)
        seen += 1
    assert seen >= 8


def test_clues_in_a_group_differ():
    from pipeline.wording import SHAPES
    oll = {int(c["id"]): c["algs"][0]["recog"] for c in S["oll"]}
    for s in SHAPES:
        assert len({oll[i]["hold"] for i in s["ids"]}) == len(s["ids"]), s["name"]
    lands = {}
    for c in S["pll"]:                                  # one case may look alike from two turns, two cases never
        for p in c["recog"]["land"]:
            assert lands.setdefault((p["front"], p["right"], p["also"]), c["id"]) == c["id"], (c["id"], p)


def test_clues_are_short_and_have_no_dashes():
    recogs = [a["recog"] for c in S["oll"] for a in c["algs"]] + [c["recog"] for c in S["pll"]] + [s["recog"] for c in S["f2l"] for s in c["slots"].values()]
    for r in recogs:
        assert len(r["hold"]) <= 170, r["hold"]
        for p in r.get("land", []):
            assert len(p.get("also", "")) <= 140, p["also"]
        for k in ("spot", "apart", "rule", "hold"):
            if k in r:
                assert not set("\u2013\u2014") & set(r[k]), r[k]
    for r in (s["recog"] for c in S["f2l"] for s in c["slots"].values()):
        assert len(r["spot"]) <= 110 and len(r["apart"]) <= 90, r
