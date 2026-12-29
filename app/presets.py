"""Named groups of cases people say they know ("I know 2-look OLL"), so nobody has to tick 78 pictures one by one.

2-look OLL is written as the exact cases its algs solve: the alg for a line is OLL 45, the one for an L is OLL 44 and
the one for a dot is OLL 2; the second look is the seven cross cases. tests/test_presets.py checks that on the cube."""
from __future__ import annotations

CROSS_ALGS = ["oll:45", "oll:44", "oll:2"]                                        # first look: line, L, dot
CROSS_CASES = ["oll:27", "oll:26", "oll:21", "oll:23", "oll:24", "oll:25", "oll:22"]    # second look
TWO_LOOK_PLL = ["pll:T", "pll:Y", "pll:Ua", "pll:Ub", "pll:H", "pll:Z"]           # corners, then edges


def _oll(*ids) -> list[str]:
    return [f"oll:{i}" for i in ids]


def _pll(*ids) -> list[str]:
    return [f"pll:{i}" for i in ids]


# (id, puzzle, label, what it means, cases)
_LEVELS = [
    ("oll-basic", "oll", "Beginner's yellow face", "F R U R' U' F' and the Anti-Sune, repeated", _oll(45, 26)),
    ("oll-2look", "oll", "2-look OLL", "One alg each for a line, an L and a dot, then the 7 cross cases", CROSS_ALGS + CROSS_CASES),
    ("oll-cross", "oll", "All cross cases", "The 7 cases with a yellow cross already made", CROSS_CASES),
    ("pll-2look", "pll", "2-look PLL", "T and Y for the corners, then Ua, Ub, H and Z", TWO_LOOK_PLL),
    ("pll-edges", "pll", "Edges only", "Ua, Ub, H and Z", _pll("Ua", "Ub", "H", "Z")),
    ("pll-no-g", "pll", "Everything except G perms", "The 17 cases most people learn first",
     _pll("Aa", "Ab", "E", "F", "H", "Ja", "Jb", "Na", "Nb", "Ra", "Rb", "T", "Ua", "Ub", "V", "Y", "Z")),
    ("pll-j", "pll", "J perms", "Ja and Jb", _pll("Ja", "Jb")),
    ("pll-r", "pll", "R perms", "Ra and Rb", _pll("Ra", "Rb")),
    ("pll-a", "pll", "A perms", "Aa and Ab", _pll("Aa", "Ab")),
    ("pll-n", "pll", "N perms", "Na and Nb", _pll("Na", "Nb")),
    ("pll-g", "pll", "G perms", "Ga, Gb, Gc and Gd", _pll("Ga", "Gb", "Gc", "Gd")),
]
# the shapes cubers name, from the case groups in the dataset
_SHAPES = {"T-Shape": "T shapes", "C-Shape": "C shapes", "P-Shape": "P shapes", "W-Shape": "W shapes", "Square": "Squares",
           "Corners Oriented": "Corners done", "Small Lightning": "Small lightning", "Big Lightning": "Big lightning",
           "Fish": "Fish", "Knight": "Knight moves", "Awkward": "Awkward shapes", "Small L": "Small L shapes",
           "Line": "Lines", "Dot": "Dots"}


def presets(cases: dict[str, dict]) -> list[dict]:
    out = [{"id": i, "puzzle": p, "label": label, "note": note, "cases": list(keys), "kind": "level"} for i, p, label, note, keys in _LEVELS]
    for group, label in _SHAPES.items():
        keys = [k for k, c in cases.items() if k.startswith("oll:") and c["group"] == group]
        out.append({"id": "oll-" + group.lower().replace(" ", "-"), "puzzle": "oll", "label": label,
                    "note": "OLL " + ", ".join(k[4:] for k in keys), "cases": keys, "kind": "shape"})
    for puzzle in ("oll", "pll"):
        out.append({"id": f"{puzzle}-full", "puzzle": puzzle, "label": f"Full {puzzle.upper()}", "note": "Every case",
                    "cases": [k for k in cases if k.startswith(puzzle + ":")], "kind": "level"})
    return out
