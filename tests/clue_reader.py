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
