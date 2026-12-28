"""Plain-language recognition text, derived from the actual sticker pattern of each case (never typed by hand),
so it cannot disagree with the diagram. Three parts: what to look for, how to tell it from lookalikes, how to hold it."""
from __future__ import annotations

from .oll import rotate_mask

OPPOSITE = {("G", "B"), ("B", "G"), ("R", "O"), ("O", "R"), ("Y", "W"), ("W", "Y")}


def _join(parts: list[str]) -> str:
    return parts[0] if len(parts) == 1 else ", ".join(parts[:-1]) + " and " + parts[-1]


def _cap(s: str) -> str:
    return s[:1].upper() + s[1:]


# ------------------------------------------------------------------ which corner to look from
FACES = ("front", "right", "back", "left")          # clockwise from above; corner i shows FACES[i] and FACES[i + 1]
_PREFER = (0, 3, 1, 2)                               # on a tie: the usual front-right corner, then front-left


def best_corner(scores: list[int]) -> dict:
    """``scores`` = how telling each side is, in FACES order. Returns the viewing corner, plus a ``flap`` for the hidden
    side when the two most telling sides are opposite each other and no corner can show both."""
    pair = [scores[i] + scores[(i + 1) % 4] for i in range(4)]
    turn = max(_PREFER, key=lambda i: pair[i])
    first, second = sorted(range(4), key=lambda i: -scores[i])[:2]
    if (first - second) % 4 == 2 and scores[second] >= 2 and scores[first] + scores[second] > pair[turn]:
        # look at the best side plus its better neighbour; the opposite side becomes the flap
        options = [t for t in _PREFER if first in (t, (t + 1) % 4)]
        turn = max(options, key=lambda i: pair[i])
        return {"turn": turn, "flap": "back" if turn == first else "left"}    # which hidden face of that view it is
    return {"turn": turn, "flap": None}


def _pll_score(side: str) -> int:
    if len(set(side)) == 1:
        return 4                                     # solved bar
    if side[0] == side[2]:
        return 3                                     # headlights
    return 2 if side[0] == side[1] or side[1] == side[2] else 0


_OLL_SCORE = {"111": 4, "101": 3, "110": 2, "011": 2, "010": 1, "100": 1, "001": 1, "000": 0}


def oll_corner(mask: str) -> dict:
    # facing order: right and back are stored front->back and left->right as seen from the front, so mirror them
    sides = [mask[15:18], mask[12:15][::-1], mask[9:12][::-1], mask[18:21]]
    return best_corner([_OLL_SCORE[s] for s in sides])


def pll_corner(view: str, bl: str) -> dict:
    return best_corner([_pll_score(s) for s in _sides(view, bl)])


# ------------------------------------------------------------------ OLL
_SIDES = {"front": slice(15, 18), "right": slice(12, 15), "back": slice(9, 12), "left": slice(18, 21)}
_ENDS = {"front": ("left", "right"), "back": ("left", "right"), "right": ("back", "front"), "left": ("back", "front")}


def _strip(bits: str, side: str) -> str:
    a, b = _ENDS[side]
    return {"111": "a full yellow bar", "101": "headlights (a sticker at each end)", "110": f"two together on the {a} side",
            "011": f"two together on the {b} side", "010": "one sticker in the middle", "100": f"one sticker at the {a} end",
            "001": f"one sticker at the {b} end", "000": "nothing"}[bits]


def _top_shape(mask: str) -> str:
    edges = {i for i in (1, 3, 5, 7) if mask[i] == "1"}
    corners = {i for i in (0, 2, 6, 8) if mask[i] == "1"}
    name = {1: "back", 3: "left", 5: "right", 7: "front"}
    if not edges:
        shape = "Only the centre is yellow among the top edges (a dot)"
    elif len(edges) == 4:
        shape = "The top edges make a yellow cross"
    elif edges == {1, 7}:
        shape = "A yellow line runs from back to front"
    elif edges == {3, 5}:
        shape = "A yellow line runs from left to right"
    else:
        shape = f"A small yellow L points {_join([name[i] for i in sorted(edges)])}"
    cn = {0: "back-left", 2: "back-right", 6: "front-left", 8: "front-right"}
    if not corners:
        tail = "with no yellow corners"
    elif len(corners) == 4:
        tail = "with all four corners yellow"
    elif corners in ({0, 8}, {2, 6}):
        tail = f"with two diagonal yellow corners ({_join([cn[i] for i in sorted(corners)])})"
    else:
        names = _join([cn[i] for i in sorted(corners)])
        tail = f"with one yellow corner at {names}" if len(corners) == 1 else f"with yellow corners at {names}"
    return f"{shape}, {tail}."


def _side_sentence(mask: str) -> str:
    return " ".join(f"{_cap(side)}: {_strip(mask[sl], side)}." for side, sl in _SIDES.items())


def oll_text(case_id, mask: str, all_masks: dict) -> dict:
    """``all_masks`` maps every OLL case id to the mask of its default alg angle."""
    twins = []
    for other, om in all_masks.items():
        if other == case_id:
            continue
        options = [r for r in (rotate_mask(om, k) for k in range(4)) if r[:9] == mask[:9]]
        if options:
            best = min(options, key=lambda r: sum(r[s] != mask[s] for s in _SIDES.values()))
            twins.append((sum(a != b for a, b in zip(best[9:], mask[9:])), other, best))
    lines = []
    for _, other, om in sorted(twins)[:3]:
        side = next(s for s in ("front", "right", "left", "back") if om[_SIDES[s]] != mask[_SIDES[s]])
        lines.append(f"Not OLL {other}: there the {side} shows {_strip(om[_SIDES[side]], side)}; "
                     f"here it shows {_strip(mask[_SIDES[side]], side)}.")
    apart = " ".join(lines) if lines else "No other case has this top, so the top alone identifies it."
    return {"spot": _top_shape(mask), "apart": apart,
            "hold": f"Turn the top until the sides match, then start the alg. {_side_sentence(mask)}"}


# ------------------------------------------------------------------ PLL
def _sides(view: str, bl: str) -> list[str]:
    """Front, right, back, left as each looks when you face it, left to right (clockwise from above)."""
    return [view[9:12], view[18:21], bl[0:3][::-1], bl[3:6]]


def _pattern(s: str) -> str:
    if s[0] == s[1] == s[2]:
        return "a solved bar"
    if s[0] == s[2]:
        kind = "opposite" if (s[0], s[1]) in OPPOSITE else "neighbouring"
        return f"headlights around {'an' if kind == 'opposite' else 'a'} {kind} colour"
    if s[0] == s[1]:
        return "a matching pair on the left"
    if s[1] == s[2]:
        return "a matching pair on the right"
    return "three different colours"


def _spot_pll(sides: list[str]) -> str:
    bars = [i for i, s in enumerate(sides) if len(set(s)) == 1]
    lights = [i for i, s in enumerate(sides) if s[0] == s[2]]
    blocks = [(i, "l" if s[0] == s[1] else "r") for i, s in enumerate(sides) if len(set(s)) > 1 and (s[0] == s[1] or s[1] == s[2])]
    if len(lights) == 4:                                     # corners solved: only edges move
        lead = "Headlights on all four sides, so only edges move"
        if bars:
            b = bars[0]
            front = sides[(b + 2) % 4]                       # the side facing you when the bar is at the back
            left, right = sides[(b + 1) % 4], sides[(b + 3) % 4]
            way = "left" if front[1] == left[0] else "right"
            return f"{lead}. One side is a solved bar: put it at the back, and the front middle sticker belongs to the {way} side."
        opp = all((s[0], s[1]) in OPPOSITE for s in sides)
        return f"{lead}. No side is solved, and every middle sticker is the {'opposite' if opp else 'neighbouring'} colour of its headlights."
    if len(lights) == 1:
        h = lights[0]
        lead = "Headlights on one side only, so two neighbouring corners swap"
        if h in bars:
            lead = "One solved bar is the only headlights, so two neighbouring corners swap"
        where = {0: "the headlights side", 1: "the side right of the headlights", 2: "the side opposite the headlights",
                 3: "the side left of the headlights"}
        found = []
        for i, half in blocks:
            d = (i - h) % 4
            if d == 0:
                found.append((d, f"a pair inside the headlights side, on its {'left' if half == 'l' else 'right'}"))
            elif d == 2:                                     # facing the headlights, the far side is mirrored
                found.append((d, f"a pair on {where[d]}, toward your {'right' if half == 'l' else 'left'} as you face the headlights"))
            else:
                near = (d == 1 and half == "l") or (d == 3 and half == "r")
                found.append((d, f"a pair on {where[d]}, {'next to' if near else 'away from'} the headlights"))
        for i in bars:
            if i != h:
                found.append(((i - h) % 4, f"a solved bar on {where[(i - h) % 4]}"))
        if h not in bars:
            mid = "opposite" if (sides[h][0], sides[h][1]) in OPPOSITE else "neighbouring"
            found.append((0, f"{'an' if mid == 'opposite' else 'a'} {mid} colour between the headlights"))
        if not found:
            return f"{lead}. Nothing else in the layer matches."
        return f"{lead}. Look for {'; '.join(text for _, text in sorted(found))}."
    lead = "No headlights anywhere, so two diagonal corners swap"
    if not blocks:
        return f"{lead}. There are no matching pairs on any side."
    meet = [(i, (i + 1) % 4) for i in range(4) if (i, "r") in blocks and ((i + 1) % 4, "l") in blocks]
    if len(blocks) == 2 and meet:
        return f"{lead}. Two pairs wrap around the same corner, so the other swapped corner is diagonally across from them."
    if len(blocks) == 2:
        (a, ha), (b, hb) = blocks
        if (b - a) % 4 == 2:
            if ha == hb:
                return f"{lead}. Two pairs on opposite sides, both on your {'left' if ha == 'l' else 'right'} as you face each one."
            return f"{lead}. Two pairs on opposite sides, one on the left and one on the right as you face each."
        if (b - a) % 4 == 3:
            (a, ha), (b, hb) = (b, hb), (a, ha)                      # order them clockwise
        if ha == "l" and hb == "r":
            return f"{lead}. Two pairs on neighbouring sides, both at the far ends, away from the corner those sides share."
        return f"{lead}. Two pairs on neighbouring sides, both on your {'left' if ha == 'l' else 'right'} as you face each one."
    if len(blocks) == 1:
        return f"{lead}. Only one matching pair in the whole layer."
    if meet:
        return f"{lead}. {len(blocks)} pairs, with {len(meet)} corner{'s' if len(meet) > 1 else ''} where two of them meet."
    hand = 'left' if blocks[0][1] == 'l' else 'right'
    return f"{lead}. A pair on every side, each on your {hand} as you face it." if len(blocks) == 4 else f"{lead}. {len(blocks)} separate pairs."


def pll_text(view: str, bl: str) -> dict:
    sides = _sides(view, bl)
    best = pll_corner(view, bl)
    i = best["turn"]
    left, right = i, (i + 1) % 4
    apart = (f"Read it from the {FACES[left]}-{FACES[right]} corner: the {FACES[left]} shows {_pattern(sides[left])} "
             f"and the {FACES[right]} shows {_pattern(sides[right])}.")
    if best["flap"]:
        hidden = (left + 2) % 4 if best["flap"] == "back" else (right + 2) % 4
        apart += f" Then check the {FACES[hidden]}: {_pattern(sides[hidden])}."
    return {"spot": _spot_pll(sides), "apart": apart,
            "hold": f"To run the alg, hold it so the front shows {_pattern(sides[0])} and the right shows {_pattern(sides[1])}."}


# ------------------------------------------------------------------ F2L (target slot front-right)
_CORNERS = {  # name: ((source, index, facing), ...)
    "front-right": (("v", 8, "up"), ("v", 11, "front"), ("v", 18, "right")),
    "back-right": (("v", 2, "up"), ("v", 20, "right"), ("b", 2, "back")),
    "back-left": (("v", 0, "up"), ("b", 0, "back"), ("b", 3, "left")),
    "front-left": (("v", 6, "up"), ("v", 9, "front"), ("b", 5, "left")),
}
_EDGES = {"front": (("v", 7), ("v", 10)), "right": (("v", 5), ("v", 19)), "back": (("v", 1), ("b", 1)), "left": (("v", 3), ("b", 4))}
_NAME = {"G": "green", "O": "orange", "W": "white"}


def f2l_text(view: str, bl: str, colours: tuple[str, str] = ("green", "orange")) -> dict:
    """``view`` shows the case turned so its slot is at the front right, and ``colours`` names the slot's two colours there.
    The words are for the cube as you hold it, green in front, so every side is named by its own colour."""
    at = {"green": "front", "orange": "right", "blue": "back", "red": "left"}
    front, right = (at[c] for c in colours)
    across = {"front": "back", "back": "front", "left": "right", "right": "left"}
    side = {"front": front, "right": right, "back": across[front], "left": across[right], "up": "up", "down": "down"}
    corner_name = lambda name: "-".join(sorted((side[s] for s in name.split("-")), key=lambda s: s in ("left", "right")))
    name_of = {"G": colours[0], "O": colours[1], "W": "white"}
    get = lambda src, i: view[i] if src == "v" else bl[i]
    corner_at = corner_white = None
    for name, spots in _CORNERS.items():
        if all(get(s, i) in _NAME for s, i, _ in spots):
            corner_at = name
            corner_white = next(f for s, i, f in spots if get(s, i) == "W")
    edge_at = edge_up = None
    for name, spots in _EDGES.items():
        if all(get(*p) in ("G", "O") for p in spots):
            edge_at, edge_up = name, get(*spots[0])
    in_slot_corner, in_slot_edge = corner_at is None, edge_at is None
    if in_slot_corner:
        white = side["front" if view[17] == "W" else "right" if view[24] == "W" else "down"]
        corner = f"Corner: already in the slot, white facing {white}"
    else:
        where = "above the slot" if corner_at == "front-right" else f"{corner_name(corner_at)} of the top layer"
        corner = f"Corner: {where}, white facing {side[corner_white]}"
    if in_slot_edge:
        edge = f"Edge: in the slot, {'the right way round' if view[14] == 'G' else 'flipped'}"
    else:
        edge = f"Edge: {side[edge_at]} of the top layer, {name_of[edge_up]} on top"
    apart = "The pieces are apart, so first set up the pair."
    if not in_slot_corner and not in_slot_edge:
        touching = {"front-right": ("front", "right"), "back-right": ("back", "right"), "back-left": ("back", "left"), "front-left": ("front", "left")}
        if edge_at in touching[corner_at]:
            get_face = {f: get(s, i) for s, i, f in _CORNERS[corner_at]}
            side_colour = get(*_EDGES[edge_at][1])
            match = get_face["up"] == edge_up and get_face[edge_at] == side_colour
            apart = ("They touch and both colours line up: an already connected pair." if match
                     else "They touch but the colours do not line up, so split them first.")
    elif in_slot_corner and in_slot_edge:
        apart = "Both pieces are in the slot, so take the pair out before inserting it."
    else:
        apart = f"Only the {'corner' if in_slot_corner else 'edge'} is in the slot: bring it up to meet its partner."
    return {"spot": f"{corner}. {edge}.", "apart": apart,
            "hold": f"Keep the empty slot at the {corner_name('front-right').replace('-', ' ')}, turn the top to match the diagram, then start the alg."}
