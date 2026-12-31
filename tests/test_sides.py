"""Another alg for a slow angle, the left hand and back slots, and known cases mixed over the sets."""
import pytest

from app import main, queue
from pipeline.cube import Cube
from pipeline.oll import rotate_mask
from tests.test_player import node, pytestmark as needs_node

TOP = ["", "U", "U2", "U'"]
CASES = {(s, c["id"]): c for s in ("oll", "pll") for c in main.DATA["stages"][s]}


def turned(cube, move):
    return cube.apply(move) if move else cube


def solves(stage, state, alg):
    after = state.apply(alg).held()
    if stage == "oll":
        return after.u_layer_solved_below()
    return any(turned(after, t).is_solved() for t in TOP)


def picture(stage, c, k):
    """A cube that shows the case at angle ``k``: PLL turns of the top from the picture, OLL the data's mask turned."""
    if stage == "pll":
        return Cube.solved().apply(f"{c['fixed_setup']} {TOP[k]}")
    want = rotate_mask(c["canonical_mask"], k)
    return next(x for x in (Cube.solved().apply(f"{c['fixed_setup']} {t}") for t in TOP) if x.u_layer_mask() == want)


@needs_node
def test_the_other_alg_starts_at_once_from_that_angle():
    """Every OLL and PLL case, every angle, whichever alg is yours: checked on the simulator."""
    jobs = [[s, c] for (s, _), c in CASES.items()]
    got = node("""const m = await import(web + '/practice.js');
        console.log(JSON.stringify(data.map(([s, c]) => c.algs.map((_, use) => [0, 1, 2, 3].map(k => m.atOnce(s, c, c.algs, use, k))))))""", jobs)
    found = {"oll": 0, "pll": 0}
    for (stage, c), per_alg in zip(jobs, got):
        states = [picture(stage, c, k) for k in range(4)]
        for use, per_angle in enumerate(per_alg):
            for k, hit in enumerate(per_angle):
                if hit is None:
                    continue
                found[stage] += 1
                own = c["algs"][use]["alg"]
                assert hit["turn"] and solves(stage, turned(states[k], hit["turn"]), own), (stage, c["id"], own, k)
                assert not solves(stage, states[k], own), (stage, c["id"], own, k)
                assert 1 <= len(hit["picks"]) <= 2 and use not in hit["picks"]
                for i in hit["picks"]:
                    assert solves(stage, states[k], c["algs"][i]["alg"]), (stage, c["id"], c["algs"][i]["alg"], k)
    assert found["oll"] > 100 and found["pll"] > 40, found


def mirrored(cube):
    """The mirror image: left and right change places, and so do the two colours of those sides."""
    side = {"R": "O", "O": "R"}
    return sorted(((-p[0], p[1], p[2]), (-n[0], n[1], n[2]), side.get(c, c)) for p, n, c in cube.stickers)


@needs_node
def test_the_left_hand_forms_are_true_mirrors():
    moves = [f + m for f in "RLUDFBrludfbMESxyz" for m in ("", "2", "'")]
    algs = moves + [t["moves"] for t in main.get_triggers()] + ["R U R' U'", "R U2' R' d R' F R F'", "(r U R') y M' U M x"]
    got = node("const m = await import(web + '/triggers.js'); console.log(JSON.stringify([data.map(m.mirrorAlg), m.mirrorAlg(\"R U R' U'\")]))", algs)
    assert got[1] == "L' U' L U"
    start = "R U F' L2 D B' M E S"
    other = got[0][algs.index("R")]
    assert other == "L'"
    for alg, left in zip(algs, got[0]):
        assert mirrored(Cube.solved().apply(alg)) == sorted(Cube.solved().apply(left).stickers), alg
    # from a mixed cube too: mirror the start and the alg, and the end is the mirror of the end
    lefts = node("const m = await import(web + '/triggers.js'); console.log(JSON.stringify(data.map(m.mirrorAlg)))", [start, *algs])
    for alg, left in zip(algs, lefts[1:]):
        assert mirrored(Cube.solved().apply(f"{start} {alg}")) == sorted(Cube.solved().apply(f"{lefts[0]} {left}").stickers), alg


@needs_node
def test_round_and_usual_time():
    got = node("""const m = await import(web + '/practice.js'), t = await import(web + '/triggers.js');
        let kept = {}; for (let i = 1; i <= 40; i++) kept = m.keepSide(kept, 'FL', i);
        console.log(JSON.stringify([m.sideRound(['TL', 'FL', 'BL']), m.sideRound(['BR']).length, kept.FL.length, m.usualSide(kept.FL), m.usualSide([]),
          t.rightHanded([{ moves: "R U R'" }, { moves: "L' U' L" }, { moves: "r U L'" }, { moves: "F U F'" }]).map(x => x.moves)]))""", None)
    kinds, one, kept, usual, none, hand = got
    assert len(kinds) == 12 and one == 12 and {kinds.count(k) for k in ("TL", "FL", "BL")} == {4}
    assert all(a != b for a, b in zip(kinds, kinds[1:]))
    assert (kept, usual, none, hand) == (30, 25.5, None, ["R U R'"])


def test_known_cases_come_mixed_over_the_sets():
    cases = {f"{s}:{i}": {"group": g} for s, i, g in [("oll", 1, "Dot"), ("oll", 2, "Dot"), ("oll", 3, "Line"), ("pll", "T", "Adj"), ("f2l", 1, "Basic")]}
    items = [{"stage": k.split(":")[0], "case_id": k.split(":")[1], "kind": "overdue"} for k in cases]
    got = [(i["stage"], i["case_id"]) for i in queue.mixed(items, cases)]
    assert got == [("oll", "1"), ("pll", "T"), ("oll", "2"), ("f2l", "1"), ("oll", "3")]
    one_set = queue.mixed(items[:3], cases)                                          # one set: not the same look twice running
    assert [i["case_id"] for i in one_set] == ["1", "3", "2"]
    assert queue.mixed(items[:2], cases) == items[:2]                                # nothing else left: the order stays


@needs_node
def test_a_new_case_comes_in_a_block():
    got = node("""const { comeAgain } = await import(web + '/event-data.js'), q = ['N', 'M', 'x', 'y', 'z'], seen = new Map();
        comeAgain(q, 'N', seen, 'n', 1, 0); const first = [...q]; comeAgain(q, 'N', seen, 'n', 2); console.log(JSON.stringify([first, q]))""", None)
    assert got == [["N", "N", "M", "x", "y", "z"], ["N", "N", "M", "x", "y", "N", "z"]]
