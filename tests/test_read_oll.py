"""The guide "Which OLL is it?": its cubes are the cases it names, and its numbers and words are right."""
import json
import re
from collections import Counter, defaultdict
from pathlib import Path

from pipeline.cube import Cube
from pipeline.scrambles import dataset

TEXT = (Path(__file__).resolve().parent.parent / "web" / "read-oll.js").read_text("utf-8")


def const(name):
    return json.loads(re.search(rf"export const {name} = (\[.+?\]);\n", TEXT, re.S).group(1))


GROUPS, PAIRS = const("GROUPS"), const("PAIRS")
FRONT = dict(re.findall(r"'([01]{3})': '([^']+)'", TEXT))


def turned(m):
    """The mask after a quarter turn of the top, made by the simulator's own order of the stickers."""
    top = "".join(m[i] for i in (6, 3, 0, 7, 4, 1, 8, 5, 2))
    b, r, f, left = m[9:12], m[12:15], m[15:18], m[18:]
    return top + left[::-1] + b + r[::-1] + f


def mask(setup):
    return "".join(str(int(x)) for x in Cube.solved().apply(setup).u_layer_mask())


def ways(m):
    out = [m]
    for _ in range(3):
        out.append(turned(out[-1]))
    return out


CASES = {str(c["id"]): mask(c["fixed_setup"]) for c in dataset()["stages"]["oll"]}


def group(m):
    e = [m[i] == "1" for i in (1, 3, 5, 7)]
    return {0: "Dot", 4: "Cross"}.get(sum(e)) or ("Line" if e[0] == e[3] else "L")


def test_turning_the_mask_is_turning_the_top():
    s = "F U R U' R' F'"
    assert turned(mask(s)) == mask(s + " U")


def test_the_cubes_are_the_cases_they_are_named_after():
    for cid, setup, *_ in GROUPS + [c for p in PAIRS for c in p]:
        assert Cube.solved().apply(setup).f2l_solved(), cid
        assert mask(setup) in ways(CASES[cid]), cid


def test_the_groups_and_their_sizes():
    assert sorted(g for _, _, g in GROUPS) == ["Cross", "Dot", "L", "Line"]
    assert all(group(mask(s)) == g for _, s, g in GROUPS)
    n = Counter(group(m) for m in CASES.values())
    assert f"8 are dots, 15 are lines, 27 are Ls and 7 are crosses" in TEXT and n == {"Dot": 8, "Line": 15, "L": 27, "Cross": 7}


def test_the_shapes_on_top():
    tops = defaultdict(set)
    for cid, m in CASES.items():
        tops[min(w[:9] for w in ways(m))].add(cid)
    assert len(tops) == 29 and sum(len(v) <= 2 for v in tops.values()) == 27                # "29 shapes in all, and 27 of them"
    many = {group(t): len(v) for t, v in tops.items() if len(v) > 2 and all(t[i] == "0" for i in (0, 2, 6, 8))}
    assert many == {"L": 6, "Line": 4}
    for t, ids in tops.items():                                                             # the front and the right side settle the crowded shapes
        if len(ids) > 2:
            seen = [(cid, w[12:18]) for cid in ids for w in set(ways(CASES[cid])) if w[:9] == t]
            assert len({sides for _, sides in seen}) == len(set(seen))
    t = min(w[:9] for w in ways(CASES["45"]))
    assert tops[t] == {"33", "45"}


def test_only_the_front_tells_a_pair_apart():
    for (a, sa), (b, sb) in PAIRS:
        ma, mb = mask(sa), mask(sb)
        assert ma[:9] == mb[:9] and ma[15:18] != mb[15:18], (a, b)
        assert FRONT[ma[15:18]] != FRONT[mb[15:18]]
    assert [mask(s)[15:18] for _, s in PAIRS[0]] == ["010", "110"]                          # one sticker for 45, a block at the left for 33


def test_the_words_for_the_front():
    assert len(FRONT) == 8
    for k, words in FRONT.items():
        assert ("no yellow" in words) == (k == "000") and ("block" in words) == (k in ("110", "011")) and ("bar" in words) == (k == "111")
        assert ("left" in words) == (k in ("100", "110")) and ("right" in words) == (k in ("001", "011"))


def test_the_words_are_plain():
    assert "\u2013" not in TEXT and "\u2014" not in TEXT
    for s in re.findall(r"(?:say|title): [`'\"]((?:[^`'\"\\]|\\.)+)", TEXT):
        assert "!" not in s, s
