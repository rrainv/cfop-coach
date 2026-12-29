"""Reads a 3x3 clue back, apart from the code that wrote it. It knows only the stickers seen from the top, the front and
the right, so a sentence about any other one cannot be read at all."""
from __future__ import annotations

import re

from pipeline.cube import Cube

F, R, U = (0, 0, 1), (1, 0, 0), (0, 1, 0)
STICKERS = {
    "the left sticker in front": ((-1, 1, 1), F), "the edge in front": ((0, 1, 1), F), "the right sticker in front": ((1, 1, 1), F),
    "the near sticker on the right": ((1, 1, 1), R), "the edge on the right": ((1, 1, 0), R), "the far sticker on the right": ((1, 1, -1), R),
    "the front left top sticker": ((-1, 1, 1), U), "the front right top sticker": ((1, 1, 1), U),
    "the back left top sticker": ((-1, 1, -1), U), "the back right top sticker": ((1, 1, -1), U),
}
SIDES = {"in front": ("the left sticker in front", "the edge in front", "the right sticker in front"),
         "on the right": ("the near sticker on the right", "the edge on the right", "the far sticker on the right")}
BOTH = {"in front": ("in front",), "on the right": ("on the right",), "in front and on the right": ("in front", "on the right")}
NAME = "|".join(sorted(STICKERS, key=len, reverse=True))
OPPOSITES = [{"G", "B"}, {"O", "R"}, {"Y", "W"}]


def cube(moves: str, held: bool = True) -> dict:
    """``held``: turn the whole cube back to green in front. Not for a set whose algs move the middle slice and leave it."""
    end = Cube.solved().apply(moves)
    return {(p, n): c for p, n, c in (end.held() if held else end).stickers}


def sentences(text: str) -> list[str]:
    assert text.endswith("."), text
    return [s + "." for s in text[:-1].split(". ")]


def _colour(x: str, y: str, kind: str) -> bool:
    if "Y" in (x, y):
        return False                                          # yellow is said by the hold, not by these
    if kind == "matches":
        return x == y
    if kind == "opposite":
        return {x, y} in OPPOSITES
    return x != y and {x, y} not in OPPOSITES


def true(line: str, c: dict) -> bool:
    """Whether one sentence about colours is true of the cube. A sentence that cannot be read is an error."""
    at = lambda name: c[STICKERS[name]]
    where = "|".join(sorted(BOTH, key=len, reverse=True))
    if m := re.fullmatch(rf"(Headlights|A bar) ({where})\.", line):
        out = []
        for side in BOTH[m[2]]:
            a, mid, b = (at(n) for n in SIDES[side])
            out.append(a == b != "Y" and (m[1] == "Headlights" or mid == a))
        return all(out)
    if m := re.fullmatch(r"A block (in front), on the (left|right)\.|A block (on the right), at the (near|far) end\.", line):
        side, end = m[1] or m[3], m[2] or m[4]
        a, mid, b = (at(n) for n in SIDES[side])
        return (a if end in ("left", "near") else b) == mid != "Y"
    if m := re.fullmatch(rf"({where}), the two corners are (opposite|neighbouring) colours\.", line, re.I):
        return all(_colour(at(SIDES[s][0]), at(SIDES[s][2]), m[2]) for s in BOTH[m[1].lower()])
    if m := re.fullmatch(r"(Matching|Opposite|Neighbouring) colours: (.+)\.", line):
        kind = {"Matching": "matches", "Opposite": "opposite", "Neighbouring": "neighbouring"}[m[1]]
        out = []
        for pair in re.split(r", and |, ", m[2]):
            full = lambda x: x + " sticker" if x.endswith(" top") else x
            one, others = pair.split(" with ")
            out += [_colour(at(full(one)), at(full(b)), kind) for b in others.split(" and ")]
        return all(out)
    if line == "Only one of front and right has two neighbouring corner colours.":
        sides = [(at(SIDES[s][0]), at(SIDES[s][2])) for s in SIDES]
        return all("Y" not in p for p in sides) and sum(x != y and {x, y} not in OPPOSITES for x, y in sides) == 1
    for pattern, kind in ((rf"({NAME}) matches ({NAME})\.", "matches"), (rf"({NAME}) is the opposite of ({NAME})\.", "opposite"),
                          (rf"({NAME}) and ({NAME}) are neighbouring colours\.", "neighbouring")):
        if m := re.fullmatch(pattern, line, re.I):
            return _colour(at(m[1][0].lower() + m[1][1:]), at(m[2]), kind)
    raise AssertionError(f"cannot read: {line}")


# ---------------- where yellow is ----------------
HOLDS = {"a yellow sticker in front at the left": [((-1, 1, 1), F)], "a yellow sticker in front at the right": [((1, 1, 1), F)],
         "a yellow sticker on the right side at the near end": [((1, 1, 1), R)],
         "a yellow sticker on the right side at the far end": [((1, 1, -1), R)],
         "two yellow stickers in front": [((-1, 1, 1), F), ((1, 1, 1), F)],
         "two yellow stickers on the right side": [((1, 1, 1), R), ((1, 1, -1), R)]}
PLACES = {"front left": (-1, 1, 1), "front right": (1, 1, 1), "back left": (-1, 1, -1), "back right": (1, 1, -1)}
VISIBLE = [at for at in STICKERS.values() if all(at[0])]
MORE = " The yellow can be like this in more than one way: turn the top until the clue fits."


def held_yellow(hold: str) -> set:
    """The corner stickers a hold says are yellow."""
    text = hold.removesuffix(MORE)
    if text == "All four corners show yellow on top.":
        return {(p, U) for p in PLACES.values()}
    assert text.startswith("Hold it with ") and text.endswith("."), hold
    out: set = set()
    for part in re.split(r", | and (?=a |two |yellow )", text[len("Hold it with "):-1]):
        if part.startswith("yellow on top at the "):
            tops = re.split(r", | and ", part[len("yellow on top at the "):])
            out |= {(PLACES[t], U) for t in tops}
        elif part in HOLDS:
            out |= set(HOLDS[part])
        else:                                                 # a later place in the list of tops
            assert part in PLACES, (hold, part)
            out.add((PLACES[part], U))
    return out


# ---------------- sets where only yellow counts ----------------
SLOT = {"in front": ((1, -1, 1), F), "on the right": ((1, -1, 1), R)}
ENDS = {("in front", "left"): ((-1, 1, 1), F), ("in front", "right"): ((1, 1, 1), F),
        ("on the right", "near"): ((1, 1, 1), R), ("on the right", "far"): ((1, 1, -1), R)}
# what you see of each corner of the last layer, by face
CORNERS = {"front left": {"on top": ((-1, 1, 1), U), "in front": ((-1, 1, 1), F)},
           "front right": {"on top": ((1, 1, 1), U), "in front": ((1, 1, 1), F), "on the right": ((1, 1, 1), R)},
           "back right": {"on top": ((1, 1, -1), U), "on the right": ((1, 1, -1), R)},
           "back left": {"on top": ((-1, 1, -1), U)}}
SEEN_OF_CORNERS = [at for spots in CORNERS.values() for at in spots.values()] + list(SLOT.values())
TOP_EDGES = {"front": (0, 1, 1), "right": (1, 1, 0), "left": (-1, 1, 0), "back": (0, 1, -1)}
SIDE_COLOUR = {"the front's colour": "G", "the right side's colour": "O",
               "the opposite of the front's colour": "B", "the opposite of the right side's colour": "R"}
LIST = r"[a-z ]+?(?:, [a-z ]+?)*(?: and [a-z ]+?)?"


def names(text: str) -> list[str]:
    return re.split(r", | and ", text)


def faces(text: str) -> list[str]:
    return re.findall("in front|on top|on the right", text)


def _listed(text: str) -> set:
    """The stickers named after "The only yellow is"."""
    out: set = set()
    for head, rest in re.findall(r"(in front at the|on the right at the|on top at the|down in the slot) (.+?)(?=, (?:in front at|on the right at|on top at|down in)|$)", text):
        if head == "down in the slot":
            out |= {SLOT[f] for f in faces(rest)}
        elif head == "on top at the":
            out |= {CORNERS[n]["on top"] for n in names(rest)}
        else:
            face = head.removesuffix(" at the")
            out |= {ENDS[face, end] for end in names(rest.removesuffix(" ends").removesuffix(" end"))}
    assert out, text
    return out


def yellow_true(line: str, c: dict) -> bool:
    """Whether one sentence about where yellow shows is true of the cube."""
    yellow = lambda at: c[at] == "Y"
    if m := re.fullmatch(r"Yellow (in front|on the right), at (both ends|the (\w+) end)\.", line):
        ends = [e for f, e in ENDS if f == m[1]] if m[2] == "both ends" else [m[3]]
        return all(yellow(ENDS[m[1], e]) for e in ends)
    if m := re.fullmatch(rf"Yellow on top at the ({LIST})\.", line):
        return all(yellow(CORNERS[n]["on top"]) for n in names(m[1]))
    if m := re.fullmatch(r"Down in the slot, yellow shows ([a-z ]+)\.", line):
        return all(yellow(SLOT[f]) for f in faces(m[1]))
    if m := re.fullmatch(r"Down in the slot, (?:a side colour shows|side colours show) ([a-z ]+)\.", line):
        return not any(yellow(SLOT[f]) for f in faces(m[1]))
    if m := re.fullmatch(rf"The ({LIST}) corners? shows? (?:a side colour|side colours) ([a-z ]+)\.", line):
        return not any(yellow(CORNERS[n][f]) for n in names(m[1]) for f in faces(m[2]))
    if line == "Every corner sticker you see is a side colour.":
        return not any(map(yellow, SEEN_OF_CORNERS))
    if m := re.fullmatch(r"The only yellow is (.+)\.", line):
        return {at for at in SEEN_OF_CORNERS if yellow(at)} == _listed(m[1])
    if m := re.fullmatch(rf"Yellow top edges?: ({LIST})\.", line):
        return {n for n, at in TOP_EDGES.items() if c[at, U] == "Y"} == set(names(m[1]))
    if line == "All three top edges show side colours.":
        return not any(c[at, U] == "Y" for at in TOP_EDGES.values())
    raise AssertionError(f"cannot read: {line}")


# ---------------- ELL and EO4A ----------------
def edge_true(line: str, c: dict) -> bool:
    """Whether one sentence about the last layer's edges is true. Only the sides in front and on the right are looked at."""
    top = lambda n: c[TOP_EDGES[n], U]
    side = {"front": (TOP_EDGES["front"], F), "right": (TOP_EDGES["right"], R)}
    if m := re.fullmatch(r"The (\w+) and (\w+) edges are flipped\.", line):
        return {n for n in TOP_EDGES if top(n) != "Y"} == {m[1], m[2]}
    if line == "All four edges show a side colour on top.":
        return all(top(n) != "Y" for n in TOP_EDGES)
    if line == "All four edges are yellow on top.":
        return all(top(n) == "Y" for n in TOP_EDGES)
    if m := re.fullmatch(r"In front, the edge shows (.+)\.", line):
        return c[side["front"]] == SIDE_COLOUR[m[1]]
    if m := re.fullmatch(r"On the right, the edge shows (.+)\.", line):
        return c[side["right"]] == SIDE_COLOUR[m[1]]
    if m := re.fullmatch(r"On top, the (\w+) edge shows (.+?)(?:, and the (\w+) edge (.+))?\.", line):
        return top(m[1]) == SIDE_COLOUR[m[2]] and (not m[3] or top(m[3]) == SIDE_COLOUR[m[4]])
    raise AssertionError(f"cannot read: {line}")
