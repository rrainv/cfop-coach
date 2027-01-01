"""The small pictures of the other puzzles (web/fig-puzzles.js): what is named is what gets a colour."""
from tests.test_depth import PAGE
from tests.test_player import node, pytestmark  # noqa: F401  (needs node)

CASES = [  # puzzle, setup, paint, stickers in colour
    ("two", "", "at:UFR", 3), ("two", "R U", "col:W", 4), ("two", "R", "of:UFR", 3), ("two", "", "side:U", 4),
    ("four", "", "set:centres", 24), ("four", "", "k2", 48), ("four", "", "at:UF", 4), ("four", "R U", "k3", 24), ("five", "", "at:UFR", 3), ("six", "", "k1", 96), ("four", "", "nth:U33", 1), ("four", "", "nth:F43", 2), ("four", "", "lay:R2", 48), ("five", "", "lay:2R", 20), ("five", "", "lay:R", 45), ("seven", "", "side:F", 49),
    ("pyra", "", "at:UL", 2), ("pyra", "R U", "of:UL", 2), ("pyra", "", "col:G", 9), ("pyra", "", "side:F", 9),
    ("skewb", "", "at:UFR", 3), ("skewb", "", "k1", 6), ("skewb", "R", "of:UFR", 3), ("skewb", "", "k3", 24),
    ("mega", "", "at:U", 1), ("mega", "", "at:U.F", 2), ("mega", "", "at:U.F.R", 3), ("mega", "", "at:BR", 1), ("mega", "R U", "of:U.F.R", 3), ("mega", "", "k2", 60), ("mega", "", "set:eo", 112),
    ("fto", "", "side:F", 9), ("fto", "", "k4", 24), ("fto", "", "k2", 24), ("fto", "", "k1", 24), ("fto", "R", "col:F", 9), ("fto", "", "go:cU", 9), ("fto", "", "go:t3", 6),
]


def test_the_paint_finds_the_pieces():
    got = node(PAGE + """const m = await import(web + '/fig-puzzles.js'); const out = [];
        for (const [z, s, p] of data) out.push((await m.figState({ z, s, p })).seen);
        const sq = await m.figState({ z: 'sq', s: '', p: 'set:cs' }); console.log(JSON.stringify([out, !!sq.s.look, m.PUZZLE_NAMES])); process.exit(0)""", CASES)
    assert [(c[0], c[1], c[2], n) for c, n in zip(CASES, got[0])] == CASES
    assert got[1] and len(got[2]) == 10
