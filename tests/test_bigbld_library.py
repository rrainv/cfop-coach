"""The 4x4 and 5x5 blindfolded library: every alg does what its letters say, on the simulator."""
import random

from pipeline import bigbld as bb, bigbld_library as lib, bld_moves, nxn

A = bb.ALPHA


def numbered(alg: str, n: int) -> list:
    """Replayed apart from the builder: new[i] = the number of the sticker now at i."""
    state = list(range(6 * n * n))
    for m in nxn.parse(alg, n):
        state = [state[i] for i in nxn.move(n, m)]
    return state


def expected(orbit: str, n: int, cycle: str) -> list:
    st = bb.stickers(orbit, n)
    out = list(range(6 * n * n))
    for a, b in zip(cycle, cycle[1:] + cycle[0]):
        for i, j in zip(st[a], st[b]):
            out[j] = i
    return out


def to_the_eye(got: list, want: list, n: int) -> bool:
    centres = {i for o in bb.CENTRES if o in bb.ORBITS[n] for i in bb.index(o, n).values()}
    return all(g == w or (i in centres and g in centres and g // (n * n) == w // (n * n)) for i, (g, w) in enumerate(zip(got, want)))


def test_every_buffer_has_all_506_pairs():
    for orbit in ("wing", "x", "t"):
        for buffer in A:
            ids = lib.cycle_ids(orbit, buffer)
            assert len(ids) == 506 and all(lib.exists(f"{orbit}-{c}") for c in ids)
            data = lib._data()[orbit]
            assert all(data[lib._key(c)] for c in ids)


def test_searched_algs_move_their_three_pieces_and_nothing_else():
    rng = random.Random(4)
    for orbit in ("wing", "x", "t"):
        for buffer in rng.sample(A, 3) + [bb.BUFFERS[orbit]]:
            for cycle in rng.sample(lib.cycle_ids(orbit, buffer), 25):
                row = lib.case(f"{orbit}-{cycle}")
                assert 1 <= len(row["algs"]) <= 4
                for a in row["algs"]:
                    assert a["notation"].count("[") == (2 if a["setup"] else 1)
                    for n in ((5,) if orbit == "t" else (4, 5)):
                        assert numbered(a["alg"], n) == expected(orbit, n, cycle), (orbit, cycle, a["alg"])


def test_every_middle_edge_and_corner_cycle_has_a_clean_alg():
    for orbit, kind, buffers in (("midge", "edge", "BU"), ("corner", "corner", "EC")):
        for buffer in buffers:
            rows = lib.cycles(orbit, buffer)
            assert len(rows) == (440 if orbit == "midge" else 378)
            assert all(r["algs"] and r["id"].startswith(kind) for r in rows)
    rng = random.Random(5)
    ours = lib._data()["midge"]
    for cycle in [*sorted(ours)]:
        for x in ours[cycle]:
            assert numbered(lib._entry(*x)["alg"], 5) == expected("midge", 5, cycle)
    for row in rng.sample(lib.cycles("midge", "B"), 80) + rng.sample(lib.cycles("corner", "E"), 80):
        for n in ((5,) if row["kind"] == "midge" else (4, 5)):
            assert to_the_eye(numbered(row["algs"][0]["alg"], n), expected(row["kind"], n, row["buffer"] + row["first"] + row["second"]), n)


def swapped(n: int, pairs) -> list:
    out = list(range(6 * n * n))
    for orbit, a, b in pairs:
        st = bb.stickers(orbit, n)
        for i, j in zip(st[a], st[b]):
            out[i], out[j] = j, i
    return out


def test_wing_parity_swaps_two_wings_for_every_buffer_and_target():
    rng = random.Random(6)
    for buffer in ["K", *rng.sample(A, 3)]:
        table = lib.wing_parity(buffer)
        assert len(table) == 23
        for x, row in table.items():
            for n in (4, 5):
                assert to_the_eye(numbered(row["alg"], n), swapped(n, [("wing", buffer, x)]), n)


def test_r2_solves_random_even_and_odd_wing_memos():
    table = lib.r2_table()
    parity = lib.wing_parity("K")
    assert set(table) == set(A) - {"K"}
    assert {x: r["trade"] for x, r in table.items() if r["trade"] != x} == {"C": "W", "W": "C"}       # UFr and DBr
    rng = random.Random(8)
    for n in (4, 5):
        want = bb.target(n)
        odd = set()
        for _ in range(40):
            state = bb.held(bb.scramble(n, rng), n)
            letters = bb.memo(state, n, "wing", want)["letters"]
            even = len(letters) - len(letters) % 2
            odd.add(len(letters) % 2)
            moves = [table[x if i % 2 == 0 else table[x]["trade"]]["alg"] for i, x in enumerate(letters[:even])]
            if len(letters) % 2:
                moves.append(parity[letters[-1]]["alg"])
            end = nxn.play(" ".join(moves), n, state)
            ideal = bb.replay(state, n, "wing", letters)
            wings = [i for s in bb.stickers("wing", n).values() for i in s]
            assert all(end[i] == ideal[i] == want[i] for i in wings)
            # r2 letters cancel each other's side effects exactly; the parity alg moves centres about on their own side,
            # so it belongs after the centres
            if len(letters) % 2 == 0:
                assert end == ideal
        assert odd == {0, 1}


def test_corner_parity_on_the_4x4_and_the_5x5():
    corners = bld_moves.tables("op")["corner"]
    fix = lib.corner_parity_4()["alg"]
    for x, row in corners.items():
        assert to_the_eye(numbered(f"{row['alg']} {fix}", 4), swapped(4, [("corner", "E", x)]), 4)
    rng = random.Random(9)
    pairs = [(m, c) for m in A if bb.piece("midge", 5, m) != bb.piece("midge", 5, "B")
             for c in A if bb.piece("corner", 5, c) != bb.piece("corner", 5, "E")]
    wings = {i for s in bb.stickers("wing", 5).values() for i in s}
    for m, c in rng.sample(pairs, 40):
        row = lib.parity_5("B", m, "E", c)
        got = numbered(row["alg"], 5)
        want = swapped(5, [("midge", "B", m), ("corner", "E", c)])
        assert to_the_eye([want[i] if i in wings else v for i, v in enumerate(got)], want, 5)
        state = bb.held(bb.scramble(5, rng), 5)
        after = nxn.play(row["alg"], 5, state)
        traced = bb.edge_swap_wings(state, "B", m)
        assert all(after[i] == traced[i] for i in wings)


def test_cases_by_id():
    for case_id in ("wing-KAC", "x-CAB", "t-CAB", "edge-BCD", "corner-EBD", "r2-A", "wpar-A", "cpar-4"):
        assert lib.exists(case_id)
        assert lib.case(case_id)["algs"][0]["alg"]
    assert not lib.exists("wing-AAB") and not lib.exists("r2-K") and not lib.exists("nonsense")
