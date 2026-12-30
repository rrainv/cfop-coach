"""The lessons of COLL, OLLCP, ZBLL and ELL say that the top, the front and the right always settle the case. Counted here."""
from collections import defaultdict
from pathlib import Path

import pytest

from pipeline import sets
from pipeline.cube import Cube

LINE = "The top, the front and the right are always enough."
RANGE = (-1, 0, 1)


def seen(cube, corners_only):
    """The top and the upper row of the front and the right. In a set about corners an edge only shows whether it is yellow."""
    at = {(p, n): c for p, n, c in cube.stickers}
    dull = lambda c: c if c == "Y" else "."
    out = [at[(x, 1, z), (0, 1, 0)] if x and z or not corners_only else dull(at[(x, 1, z), (0, 1, 0)]) for z in RANGE for x in RANGE]
    out += [at[(x, 1, 1), (0, 0, 1)] if x or not corners_only else dull(at[(x, 1, 1), (0, 0, 1)]) for x in RANGE]
    return "".join(out + [at[(1, 1, z), (1, 0, 0)] if z or not corners_only else dull(at[(1, 1, z), (1, 0, 0)]) for z in RANGE])


@pytest.mark.parametrize("pack", ["coll", "ollcp", "zbll", "ell"])
def test_three_sides_settle_every_case_from_every_angle(pack):
    by = defaultdict(set)
    cases = list(sets.packs()[pack])
    for c in cases:
        base = Cube.solved().apply(c["setup"])
        for top in ("", "U", "U2", "U'"):
            for hold in ("", "y", "y2", "y'"):
                by[seen(base.apply(f"{top} {hold}".strip()) if top or hold else base, pack in ("coll", "ollcp"))].add(c["id"])
    assert len(by) >= 4 * len(cases) and all(len(v) == 1 for v in by.values())


def test_only_those_sets_say_so():
    assert (Path(__file__).resolve().parent.parent / "web" / "sets-text.js").read_text("utf-8").count(LINE) == 4
