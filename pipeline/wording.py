"""How to recognise every OLL and PLL, written by hand and proven by tests/test_wording.py.
You hold the cube with the top, the front and the right in view, so nothing here asks for the back or the left.
A block is two stickers side by side. A lopsided side shows a block or a single corner tile."""

_LEAN = ("Look at the blocks and corner tiles, and ignore middle tiles. If they sit on the right half of their side, they lean right. "
         "Leaning right it is OLL {}. Leaning left it is OLL {}.")


def _s(ids, name, look, rule=""):
    return {"ids": ids, "name": name, "look": look, "rule": rule}


SHAPES = [
    # ---- a top no other case has
    _s([28], "Bird", "Two wings and a beak. Only two neighbouring edges are dark."),
    _s([57], "H", "Two dark gaps across from each other, which leaves an H."),
    _s([20], "X", "The centre and all four corners, like an X."),
    _s([25], "Bowtie", "Two dark corners across from each other, and the rest is yellow."),
    _s([17], "Slash", "The centre and two corners across from each other, like a slash."),
    _s([39], "S", "A full line with a corner at each end, in the shape of an S.",
       "Its mirror image is OLL 40, the Z, so check a side. If you see a block it leans right on OLL 39 and left on OLL 40."),
    _s([40], "Z", "A full line with a corner at each end, in the shape of a Z.",
       "Its mirror image is OLL 39, the S, so check a side. If you see a block it leans left on OLL 40 and right on OLL 39."),
    # ---- the cross is done
    _s([21, 22], "Cross, no corners", "The yellow cross with four dark corners.",
       "A single corner tile is OLL 22. Headlights next to a clean side are OLL 21."),
    _s([26, 27], "Cross, one corner", "The yellow cross and one corner, like a fish. These are the Sune and the Anti-Sune.", _LEAN.format("27, the Sune", "26, the Anti-Sune")),
    _s([23, 24], "Cross, two corners", "The yellow cross with two corners next to each other.",
       "A single corner tile is OLL 24. Headlights, or two clean sides, are OLL 23."),
    # ---- dots
    _s([1, 2], "Dot, no corners", "Only the centre is yellow.",
       "If you see a block it is OLL 2. A full bar next to a middle tile is OLL 1."),
    _s([3, 4], "Dot, one corner", "The centre and one corner.", _LEAN.format(3, 4)),
    _s([18, 19], "Dot, two corners", "The centre and two corners next to each other, like a face with two ears.",
       "If you see a block it is OLL 19. Only middle tiles or a full bar is OLL 18."),
    # ---- a line
    _s([33, 45], "T", "A full line with two corners at one end, like a T.",
       "Look at the side the long line runs along. A block there is OLL 33, a middle tile is OLL 45."),
    _s([34, 46], "C", "A full line with two corners on the same side of it, like a C.",
       "A single corner tile is OLL 34. A full bar or a middle tile, with no corner tile, is OLL 46."),
    _s([13, 16], "Knight", "A full line and one corner beside one of its ends.", _LEAN.format(13, 16)),
    _s([14, 15], "Knight, mirrored", "A full line and one corner beside one of its ends, the mirror image of 13 and 16.", _LEAN.format(15, 14)),
    _s([51, 52, 55, 56], "Line", "Three in a row and nothing else.",
       "A block is OLL 51.\nA single corner tile is OLL 52.\nA full bar next to a clean side is OLL 55.\nHeadlights next to a middle tile are OLL 56."),
    # ---- a square
    _s([5, 6], "Square", "A two by two square in one corner.", _LEAN.format(5, 6)),
    _s([35, 37], "Square and a corner", "A two by two square, and the corner across from it.",
       "Only single tiles, and no block, is OLL 35. A block, or two clean sides, is OLL 37."),
    _s([31, 43], "P", "A square with one more corner next to it, like a P.",
       "A block or a single corner tile is OLL 31. A full bar, only a middle tile, or two clean sides are OLL 43.\n"
       "Another way: if you can see the side across from the P, a full bar is OLL 43 and a middle tile is OLL 31."),
    _s([32, 44], "P, mirrored", "A square with one more corner next to it, the mirror image of 31 and 43.",
       "A block or a single corner tile is OLL 32. A full bar, only a middle tile, or two clean sides are OLL 44.\n"
       "Another way: if you can see the side across from the P, a full bar is OLL 44 and a middle tile is OLL 32."),
    # ---- a small L
    _s([47, 48, 49, 50, 53, 54], "Small L", "The centre and two edges next to each other, with no corners.",
       "Look for a block or a single corner tile.\n"
       "Block on the left half, or tile at the right end: OLL 47 if the other side has headlights or a middle tile, OLL 50 if it is a full bar or clean.\n"
       "Block on the right half, or tile at the left end: OLL 48 if the other side has headlights or a middle tile, OLL 49 if it is a full bar or clean.\n"
       "Neither: OLL 53 or OLL 54, which are mirror images. A full bar in front and a clean right side is OLL 53. A clean front and a full bar on the right is OLL 54."),
    _s([7, 12], "Small lightning", "A small L with a corner at the tip of one arm, like a little bolt.", _LEAN.format(7, 12)),
    _s([8, 11], "Small lightning, mirrored", "A small L with a corner at the tip of one arm, the mirror image of 7 and 12.", _LEAN.format(11, 8)),
    _s([9, 10], "Kite", "A small L and the corner across from it, like a kite with its tail.", _LEAN.format(10, 9)),
    _s([36, 38], "W", "A small L with a corner at the tip of each arm, like a staircase or a W.",
       "If you see a block it leans right on OLL 36 and left on OLL 38. If there is no block you see one single tile: "
       "a middle tile in front or a corner tile on the right is OLL 36, a corner tile in front or a middle tile on the right is OLL 38."),
    _s([29, 42], "Awkward", "A small L with two corners on one side, one of them touching the L.",
       "A block or a single corner tile is OLL 29. Only headlights or middle tiles are OLL 42."),
    _s([30, 41], "Awkward, mirrored", "A small L with two corners on one side, the mirror image of 29 and 42.",
       "A block or a single corner tile is OLL 30. Only headlights or middle tiles are OLL 41."),
]


def shape_of_case(i) -> dict:
    return next(s for s in SHAPES if int(i) in s["ids"])


# ---------- PLL ----------
# spot = what the case is, rule = what to check, apart = what it gets mixed up with
_G = ("The four G perms take two checks.\nThe block: on the right half of its side it is Ga or Gb, on the left half Gc or Gd.\n"
      "The sticker between the headlights: a neighbouring colour is Ga or Gc, the opposite colour is Gb or Gd.")
_U = ("The stickers in the middle tell Ua from Ub.\nNo bar in view: on Ua the middle of the front matches the headlights on the right, "
      "on Ub the middle of the right matches the headlights in front.\nBar in front: a neighbouring colour between the headlights is Ua, the opposite colour is Ub.\n"
      "Bar on the right: it is the other way round.")


def _p(spot, rule, apart=""):
    return {"spot": spot, "rule": rule, "apart": apart}


PLLS = {
    "Ua": _p("Only edges move. One side is a full bar and three edges go round.", "Every side you see is headlights or a bar.", _U),
    "Ub": _p("Only edges move. One side is a full bar and three edges go round.", "Every side you see is headlights or a bar.", _U),
    "H": _p("Only edges move, and each one swaps with the edge across from it.", "Headlights on both sides, with the opposite colour in the middle of each.",
            "On the Z perm the colours in the middle are neighbours, not opposites."),
    "Z": _p("Only edges move, and each one swaps with an edge next to it.", "Headlights on both sides, with a neighbouring colour in the middle of each.",
            "A U perm can look like this too. On Z the two middles either both match the headlights on the other side, or neither does. If exactly one matches, it is a U perm."),
    "Aa": _p("Three corners go round. One side has headlights, and two blocks meet at a corner.", "Headlights in front with a block at the far end of the right side.",
             "On Ab the block is on the other side of the headlights. Ga looks close, but there you see four colours, and on Aa only three."),
    "Ab": _p("Three corners go round. One side has headlights, and two blocks meet at a corner.", "Headlights on the right with a block at the far end of the front.",
             "On Aa the block is on the other side of the headlights. Gc looks close, but there you see four colours, and on Ab only three."),
    "E": _p("Two pairs of corners swap.", "Nothing matches on any side: no headlights, no block and no bar, whichever way you turn it.",
            "Several other cases can land with two sides where nothing matches. The pictures below say which stickers to compare then."),
    "F": _p("One full bar, and nothing matches anywhere else.", "A full bar, and nothing matching on the side next to it.",
            "The J perms have a bar too, but always with a block next to it."),
    "Ja": _p("One full bar, and a block on every other side. All blocks sit on the left half.", "A full bar next to a block, or two blocks that both sit left with only three colours in view.",
             "On Jb the blocks sit on the right half. Two blocks on the left half with four colours in view are Nb."),
    "Jb": _p("One full bar, and a block on every other side. All blocks sit on the right half.", "A full bar next to a block, or two blocks that both sit right with only three colours in view.",
             "On Ja the blocks sit on the left half. Two blocks on the right half with four colours in view are Na."),
    "Na": _p("A block on every side, always on the right half.", "Two blocks that both sit right, with all four colours in view.",
             "On Nb the blocks sit on the left half. If you only see three colours it is Jb."),
    "Nb": _p("A block on every side, always on the left half.", "Two blocks that both sit left, with all four colours in view.",
             "On Na the blocks sit on the right half. If you only see three colours it is Ja."),
    "Ra": _p("Headlights with a neighbouring colour inside, and one block that touches them.", "The block is to the right of the headlights, right up against them.",
             "On Rb the block is to the left of the headlights. On the T perm the colour between the headlights is the opposite one, and there is a block on both sides."),
    "Rb": _p("Headlights with a neighbouring colour inside, and one block that touches them.", "The block is to the left of the headlights, right up against them.",
             "On Ra the block is to the right of the headlights. On the T perm the colour between the headlights is the opposite one, and there is a block on both sides."),
    "T": _p("Headlights with the opposite colour inside, and a block touching them on both sides.", "Headlights with a block right up against them.",
            "The R perms have a touching block as well, but the colour between their headlights is a neighbouring one."),
    "V": _p("Two corners across from each other swap. Two blocks meet at one corner.", "A block in front on the right half and a block on the right on the left half, so they meet at the corner nearest to you.",
            "On the Y perm the two blocks are at the far ends instead. The A perms have two blocks that meet as well, but only three colours in view. On V there are four."),
    "Y": _p("Two corners across from each other swap. Two blocks sit as far apart as they can.", "A block at the far left of the front and a block at the far right of the right side.",
            "On the V perm the two blocks meet at the corner between them."),
    "Ga": _p("Headlights with a neighbouring colour inside. The block is on the next side to the right, at its far end.", "Block on the right half, neighbouring colour between the headlights.", _G),
    "Gb": _p("Headlights with the opposite colour inside. The block is on the side across from them.", "Block on the right half, opposite colour between the headlights. You never see both at once.", _G),
    "Gc": _p("Headlights with a neighbouring colour inside. The block is on the next side to the left, at its far end.", "Block on the left half, neighbouring colour between the headlights.", _G),
    "Gd": _p("Headlights with the opposite colour inside. The block is on the side across from them.", "Block on the left half, opposite colour between the headlights. You never see both at once.", _G),
}
