"""Recognition text. For OLL and PLL the words come from wording.py, and this file adds what depends on the alg you use:
where it starts, what you see from there, and the four ways the case can land. F2L text is built from the stickers."""
from __future__ import annotations

from itertools import combinations

from .oll import rotate_mask
from .wording import PLLS, shape_of_case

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
_SEEN = {"111": "bar", "101": "headlights", "110": "block left", "011": "block right", "010": "middle",
         "100": "tile left", "001": "tile right", "000": "clean"}
SAID = {"bar": "a full bar", "headlights": "headlights", "block left": "a block on the left half", "block right": "a block on the right half",
        "middle": "a middle tile", "tile left": "a tile at the left end", "tile right": "a tile at the right end", "clean": "a clean side"}
_SHORT = {"block left": "a block", "block right": "a block", "tile left": "a corner tile", "tile right": "a corner tile", "clean": "a clean side"}


def look(mask: str) -> tuple[str, str]:
    """What the front and the right show, each read from left to right as you face it."""
    return _SEEN[mask[15:18]], _SEEN[mask[12:15][::-1]]


def _landmark(top: str) -> str:
    """The part of the top that fixes how you hold it, and where it goes. Empty when the top looks the same all round."""
    edge = {1: "back", 5: "right", 7: "front", 3: "left"}
    corner = {0: "back left", 2: "back right", 6: "front left", 8: "front right"}
    e = [i for i in edge if top[i] == "1"]
    k = [i for i in corner if top[i] == "1"]
    line = "the line from left to right" if e == [5, 3] else "the line from front to back"
    if len(k) == 4 and len(e) == 2:
        dark = [edge[i] for i in edge if i not in e]
        return f"the two dark edges at the {dark[0]} and the {dark[1]}"
    if len(e) == 2 and set(e) not in ({5, 3}, {1, 7}):                       # a small L, with the corner between its arms
        between = next(i for i in corner if set(corner[i].split()) == {edge[x] for x in e})
        if between in k:
            return f"the square at the {corner[between]}"
        if len(k) != 1 and not (len(k) == 2 and set(corner[k[0]].split()) & set(corner[k[1]].split())):
            return f"the small L pointing to the {edge[e[0]]} and the {edge[e[1]]}"
    if len(k) == 1:
        return f"the yellow corner at the {corner[k[0]]}"
    if len(k) == 2:
        shared = set(corner[k[0]].split()) & set(corner[k[1]].split())
        if shared:
            side = shared.pop()
            return f"the two yellow corners {'on' if side in ('left', 'right') else 'at'} the {side}"
        return line if len(e) == 2 else f"the two {'dark' if len(e) == 4 else 'yellow'} corners at the " + _join(
            [corner[i] for i in corner if (i in k) != (len(e) == 4)])
    return line if len(e) == 2 else ""


def _held(me: str, mask: str, twins: dict) -> list[dict]:
    """With the shape already where your alg starts, the side that tells the lookalikes apart."""
    out = {}
    for other, seen in twins.items():
        for k, side in enumerate(("front", "right")):
            if look(mask)[k] not in {v[k] for v in seen}:
                out.setdefault(side, [([look(mask)[k]], me)]).append((list(dict.fromkeys(v[k] for v in seen)), other))
                break
    return [{"side": side, "is": rows} for side, rows in out.items()]


def oll_text(case_id, mask: str, all_masks: dict) -> dict:
    """``all_masks`` maps every OLL case id to the mask of its default alg angle."""
    shape, all_masks = shape_of_case(case_id), {str(i): m for i, m in all_masks.items()}
    twins = {str(i): [look(m) for m in (rotate_mask(all_masks[str(i)], r) for r in range(4)) if m[:9] == mask[:9]]
             for i in shape["ids"] if str(i) != str(case_id)}
    held = _held(str(case_id), mask, twins) if len(twins) == 1 else []       # one side can't settle a group of four or six
    lines = []
    for h in held:
        words = [x for said, _ in h["is"] for x in said]
        short = lambda x: _SHORT.get(x, SAID[x]) if len({w for w in words if _SHORT.get(w, SAID[w]) == _SHORT.get(x, SAID[x])}) == 1 else SAID[x]
        verb = lambda said: "are" if said[-1] == "headlights" else "is"
        lines.append(f"{'In front' if h['side'] == 'front' else 'On the right'}, "
                     + _join([f"{' or '.join(short(x) for x in said)} {verb(said)} OLL {i}" for said, i in h["is"]]) + ".")
    land = {}
    for r in range(4):
        m = rotate_mask(mask, r)
        land.setdefault(m, {"r": [], "front": SAID[look(m)[0]], "right": SAID[look(m)[1]]})["r"].append(r)
    mark, (front, right) = _landmark(mask[:9]), look(mask)
    seen = f"Both sides: {SAID[front]}." if front == right else f"Front: {SAID[front]}. Right: {SAID[right]}."
    turn = f"both sides show {SAID[front]}." if front == right else f"the front shows {SAID[front]} and the right shows {SAID[right]}."
    return {"shape": shape["name"], "spot": shape["look"], "rule": shape["rule"], "apart": " ".join(lines), "held": held,
            "twins": [str(i) for i in shape["ids"] if str(i) != str(case_id)],
            "hold": f"Start with {mark}. {seen}" if mark else f"Turn the top until {turn}", "land": list(land.values())}


# ------------------------------------------------------------------ PLL
def _sides(view: str, bl: str) -> list[str]:
    """Front, right, back, left as each looks when you face it, left to right (clockwise from above)."""
    return [view[9:12], view[18:21], bl[0:3][::-1], bl[3:6]]


def pll_side(s: str) -> str:
    if s[0] == s[1] == s[2]:
        return "bar"
    if s[0] == s[2]:
        return f"headlights, {'opposite' if (s[0], s[1]) in OPPOSITE else 'neighbour'}"
    return "block left" if s[0] == s[1] else "block right" if s[1] == s[2] else "nothing"


_PLL_SAID = {"bar": "a full bar", "headlights, opposite": "headlights around the opposite colour", "headlights, neighbour": "headlights around a neighbouring colour",
             "block left": "a block on the left half", "block right": "a block on the right half", "nothing": "three different colours"}


def pll_view(case: dict, r: int) -> str:
    """The six stickers on the front and the right after ``r`` clockwise U turns, each side read from left to right."""
    s = _sides(case["view"], case["bl"])
    return s[r % 4] + s[(r + 1) % 4]


# What else can settle two sides, easiest first. Places: 0 1 2 are the front from left to right, 3 4 5 the right side.
_FACTS = [("checker", 1, 2, "two colours taking turns across the near corner"),
          ("n", 3, "only three colours in view"), ("n", 4, "all four colours in view"),
          ("same", 0, 5, "the two outer corners match"), ("opposite", 0, 5, "the outer corners are opposite colours"),
          ("same", 1, 4, "the two middles match"), ("opposite", 1, 4, "the middles are opposite colours"),
          ("same", 1, 5, "the front middle matches the far right corner"), ("same", 0, 4, "the right middle matches the far front corner"),
          ("same", 1, 3, "the front middle matches the near right corner"), ("same", 2, 4, "the right middle matches the near front corner"),
          ("opposite", 1, 5, "the front middle and the far right corner are opposite colours"),
          ("opposite", 0, 4, "the right middle and the far front corner are opposite colours"),
          ("opposite", 1, 3, "the front middle and the near right corner are opposite colours"),
          ("opposite", 2, 4, "the right middle and the near front corner are opposite colours"),
          ("opposite", 0, 2, "the front corners are opposite colours"), ("opposite", 3, 5, "the right corners are opposite colours")]


def fact_holds(i: int, v: str) -> bool:
    kind, *rest = _FACTS[i][:-1]
    if kind == "n":
        return len(set(v)) == rest[0]
    a, b = v[rest[0]], v[rest[1]]
    if kind == "checker":                            # two colours taking turns: front middle and corner, then right corner and middle
        return a != b and v[3] == a and v[4] == b
    return a == b if kind == "same" else (a, b) in OPPOSITE


def _facts(v: str, others: list[str]) -> list[int]:
    """The fewest facts that no other case with the same two sides shares."""
    mine = [i for i in range(len(_FACTS)) if fact_holds(i, v)]
    for n in range(4):
        for pick in combinations(mine, n):
            if not any(all(fact_holds(i, o) for i in pick) for o in others):
                return list(pick)
    raise ValueError(f"nothing settles {v}")


def pll_text(case: dict, cases: list[dict]) -> dict:
    kinds = lambda v: (pll_side(v[:3]), pll_side(v[3:]))
    others = [pll_view(c, r) for c in cases if c["id"] != case["id"] for r in range(4)]
    land = {}
    for r in range(4):
        v = pll_view(case, r)
        spin = min("".join("0123"[("GOBR".index(x) - t) % 4] for x in v) for t in range(4))      # the same view in other colours
        facts = _facts(v, [o for o in others if kinds(o) == kinds(v)])
        land.setdefault(spin, {"r": [], "front": _PLL_SAID[kinds(v)[0]], "right": _PLL_SAID[kinds(v)[1]],
                               "facts": facts, "also": _join([_FACTS[i][-1] for i in facts]) if facts else ""})["r"].append(r)
    first = next(p for p in land.values() if 0 in p["r"])
    return {**PLLS[case["id"]], "hold": f"Start with {first['front']} in front and {first['right']} on the right.", "land": list(land.values())}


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
    apart = "Pieces apart: set up the pair first."
    if not in_slot_corner and not in_slot_edge:
        touching = {"front-right": ("front", "right"), "back-right": ("back", "right"), "back-left": ("back", "left"), "front-left": ("front", "left")}
        if edge_at in touching[corner_at]:
            get_face = {f: get(s, i) for s, i, f in _CORNERS[corner_at]}
            side_colour = get(*_EDGES[edge_at][1])
            match = get_face["up"] == edge_up and get_face[edge_at] == side_colour
            apart = ("They touch and both colours line up: a connected pair." if match
                     else "They touch but the colours clash: split them first.")
        elif corner_white != "up":                   # the sticker to compare: what each piece has on top
            top = next(get(s, i) for s, i, f in _CORNERS[corner_at] if f == "up")
            apart = f"Pieces apart, top colours {'match' if top == edge_up else 'differ'}: set up the pair first."
    elif in_slot_corner and in_slot_edge:
        apart = "Both pieces are in the slot: take the pair out, then insert it."
    else:
        apart = ("Only the corner is in the slot: take it out to meet the edge." if in_slot_corner
                 else "Only the edge is in the slot: lift it out to meet the corner.")
    return {"spot": f"{corner}. {edge}.", "apart": apart,
            "hold": f"Keep the empty slot at the {corner_name('front-right').replace('-', ' ')}, turn the top to match the diagram, then start the alg."}
