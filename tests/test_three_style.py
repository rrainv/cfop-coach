"""data/three_style.json: full 3-style for the UR and LUB buffers, checked on the simulator."""
import pytest

from pipeline import bld, commutator as cm, three_style as ts

DATA = ts.load()
KINDS = ("edge", "corner")


def test_buffers_are_the_ones_the_app_teaches():
    assert DATA["buffers"] == ts.BUFFERS == {k: bld.PRESETS["op"][k] for k in ("edge", "corner")}


@pytest.mark.parametrize("kind,count", [("edge", 22 * 20), ("corner", 21 * 18)])
def test_every_ordered_pair_of_targets_is_there(kind, count):
    place = {x: loc[0] for x, loc in bld.LOCS[kind].items()}
    want = {a + b for a in place for b in place if len({place[a], place[b], place[ts.BUFFERS[kind]]}) == 3}
    assert len(want) == count
    assert set(DATA[kind]) == want == set(ts.cases(kind))


@pytest.mark.parametrize("kind", KINDS)
def test_every_alg_is_exactly_that_three_cycle(kind):
    for case, row in DATA[kind].items():
        assert 1 <= len(row["algs"]) <= ts.KEEP
        assert len({a["m"] for a in row["algs"]}) == len(row["algs"])
        for a in row["algs"]:
            assert cm.verify(kind, [ts.BUFFERS[kind], *case], a["m"]), (case, a)
            assert a["l"] == len(a["m"].split())
            assert ts.cancel(cm.expand(a["n"])) == a["m"].split(), (case, a)


@pytest.mark.parametrize("kind", KINDS)
def test_the_memo_of_an_undone_alg_is_the_case(kind):
    for case, row in DATA[kind].items():
        undone = " ".join(ts.invert(row["algs"][0]["m"].split()))
        memo = bld.memo_for(bld.bld_cube(undone), buffers=ts.BUFFERS)
        assert (memo.edges if kind == "edge" else memo.corners) == list(case)
        assert not (memo.corners if kind == "edge" else memo.edges)


@pytest.mark.parametrize("kind", KINDS)
def test_the_parts_explain_the_alg(kind):
    for case, row in DATA[kind].items():
        for a in row["algs"]:
            setup = a["n"][1:].split(":")[0].split() if ":" in a["n"] else []
            ins, change = a["ins"].split(), a["int"].split()
            first, second = (ins, change) if a["n"].endswith(f"[{a['ins']}, {a['int']}]" + ("]" if setup else "")) else (change, ins)
            assert ts.cancel([*setup, *first, *second, *ts.invert(first), *ts.invert(second), *ts.invert(setup)]) == a["m"].split()
            assert a["k"] in (("pure",) if not setup else ("shift", f"setup{len(setup)}"))
            assert len(change) == 1 and len(ins) <= 3
            assert "link" in a or a is not row["algs"][0]          # the first alg can always be explained
            if "link" in a:
                x, y = a["link"]
                assert {x, y} <= {ts.BUFFERS[kind], *case}
                state = ts._run(setup)
                assert ts._step(change[0])[state[ts._LOC_NUM[kind][x]]] == state[ts._LOC_NUM[kind][y]]


@pytest.mark.parametrize("kind", KINDS)
def test_inverse_cases_share_one_idea(kind):
    for case, row in DATA[kind].items():
        other = DATA[kind][row["inv"]]
        assert row["inv"] == case[::-1] and other["inv"] == case
        assert [a["m"].split() for a in other["algs"]] == [ts.cancel(ts.invert(a["m"].split())) for a in row["algs"]]


@pytest.mark.parametrize("kind", KINDS)
def test_lessons_hold_every_case_once_with_its_inverse_next(kind):
    lessons = DATA["lessons"][kind]
    listed = [c for lesson in lessons for c in lesson["cases"]]
    assert sorted(listed) == sorted(DATA[kind])
    for lesson in lessons:
        assert all(a == b[::-1] for a, b in zip(lesson["cases"][::2], lesson["cases"][1::2]))
    order = [ts.KINDS.index(lesson["kind"]) for lesson in lessons]
    assert order == sorted(order)


def test_turn_tables_match_the_other_simulator_path():
    for m in cm.MOVES:
        assert ts._step(m) == cm._STEP[m]
