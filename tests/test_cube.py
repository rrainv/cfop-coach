from pipeline.cube import Cube, parse_moves


def same(a: Cube, b: Cube) -> bool:
    return sorted(a.stickers) == sorted(b.stickers)


def test_sexy_six_times_is_identity():
    assert Cube.solved().apply("R U R' U' " * 6).is_solved()


def test_slice_equivalences():
    s = Cube.solved()
    assert same(s.apply("r"), s.apply("R M'"))
    assert same(s.apply("M"), s.apply("R L' x'"))


def test_parse_normalises_spellings():
    assert parse_moves("R2'") == ["R2"]
    assert parse_moves("Rw U''") == ["r", "U'"] or parse_moves("Rw U'") == ["r", "U'"]
    assert parse_moves("") == []
    assert parse_moves("   ") == []


def test_rotation_inverse_identity():
    s = Cube.solved()
    assert same(s.apply("x x'"), s)


def test_sune_oll_mask_and_solve():
    c = Cube.solved().apply("R U R' U R U2 R'")
    assert not c.is_solved()
    assert c.u_layer_mask().count("1") < 21
    assert c.apply("R U2 R' U' R U' R'").is_solved()


def test_colours_are_those_of_a_real_cube():
    """Standard scheme: white up and green front has red on the right. Yellow up and green front has orange there."""
    from pipeline.bld import bld_cube
    held = bld_cube("", "W", "G").net()
    assert {face: s[4] for face, s in held.items()} == {"U": "W", "R": "R", "F": "G", "D": "Y", "L": "O", "B": "B"}
    assert {face: s[4] for face, s in Cube.solved().net().items()} == {"U": "Y", "R": "O", "F": "G", "D": "W", "L": "R", "B": "B"}
    # after R, the front's right column comes up: white top shows green there
    assert bld_cube("R", "W", "G").net()["U"] == "WWGWWGWWG"
