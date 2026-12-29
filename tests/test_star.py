"""The star of the Megaminx: the solver of the page agrees with the simulator, and finds the shortest ways."""
import random

from pipeline import mega
from tests.test_player import node, pytestmark  # noqa: F401  (needs node)

LOAD = "const m = await import(web + '/star-solve.js'); "
LOW = mega.LOW
CENTRE = {f: mega.IX[frozenset((f,)), f] for f in mega.FACES}
EDGE = [k for k in mega.KEYS if len(k[0]) == 2]
FACE_TURNS = [f + k for f in mega.FACES for k in ("", "2", "2'", "'")]
# the colours of a puzzle that is held with white on top and green in front, for each side
HELD = {"top": ("D", "DB"), "bottom": ("U", "F")}


def held(hold):
    """The same turn of the whole puzzle as in the page, worked out here from the sides around the top."""
    top, front = HELD[hold]
    ring = mega.AROUND[top][::-1]                                            # against the clock, as F R BR BL L run
    k = ring.index(front)
    to = {"U": top, "D": mega.OPPOSITE[top], **{f: ring[(k + i) % 5] for i, f in enumerate(mega.RING)}}
    return to | {mega.OPPOSITE[f]: mega.OPPOSITE[to[f]] for f in mega.RING}


def star(alg, hold="top"):
    """Where the white edges are: between which centres, by colour, the one under the white sticker first. It does not matter how the puzzle lies."""
    to = held(hold)
    s = [to[c] for c in mega.play(alg)]
    at = {}
    for p, f in EDGE:
        g = next(x for x in p if x != f)
        if s[mega.IX[p, f]] == "D":
            at[s[mega.IX[p, g]]] = [s[CENTRE[f]], s[CENTRE[g]]]
    return [at[c] for c in LOW]


DONE = [["D", c] for c in LOW]


def test_the_turns_of_the_page_are_those_of_the_simulator():
    rng = random.Random(5)
    every = FACE_TURNS + ["y", "y2", "y2'", "y'"]
    asked = [(m, h) for m in [*every, "R++", "R--", "D++", "D--"] for h in HELD]
    asked += [(" ".join(rng.choices(every, k=25)), h) for h in HELD for _ in range(20)] + [(mega.scramble(rng), "top") for _ in range(10)]
    got = node(LOAD + "console.log(JSON.stringify(data.map(([a, h]) => m.after(m.DONE, m.turnsOf(a, h)).map(m.placeOf))))", asked)
    assert [m.split() for m, _ in asked]
    for (alg, hold), places in zip(asked, got):
        assert places == star(alg, hold), (alg, hold)


def _step():
    """What each turn does to a place, from the simulator alone."""
    keys = [(f, next(x for x in p if x != f)) for p, f in EDGE]
    return keys, [{(f, g): (mega.KEYS[go[mega.IX[frozenset((f, g)), f]]]) for f, g in keys} for go in (mega._GO[m] for m in FACE_TURNS)]


def test_the_shortest_ways_are_the_shortest():
    keys, turns = _step()
    n = {k: i for i, k in enumerate(keys)}
    go = [[n[(f, next(x for x in p if x != f))] for p, f in (t[k] for k in keys)] for t in turns]
    home = tuple(n[("D", c)] for c in LOW)

    def rings(start, deep):
        out = [{start}]
        for _ in range(deep):
            seen = set().union(*out)
            out.append({tuple(g[x] for x in s) for s in out[-1] for g in go} - seen)
        return out
    near = rings(home, 4)
    assert [len(r) for r in near] == [1, 24, 395, 5560, 67540]
    rng = random.Random(8)
    asked = [[list(keys[x]) for x in s] for r in near for s in rng.sample(sorted(r), min(len(r), 40))]
    far = [mega.scramble(rng) for _ in range(8)]
    read = "const at = Object.fromEntries(Array.from({ length: 60 }, (_, i) => [m.placeOf(i).join(), i])); const S = p => p.map(x => at[x.join()]); "
    close, wide = node(LOAD + read + """console.log(JSON.stringify([data[0].map(p => m.distance(S(p))),
      data[1].map(a => { const s = m.after(m.DONE, m.turnsOf(a)), d = m.distance(s); return [d, m.waysIn(s, d, 300).map(w => m.named(w))]; })]))""", [asked, far])
    want = [d for d, r in enumerate(near) for _ in range(min(len(r), 40))]
    assert close == want
    within = set().union(*near)
    for setup, (d, ways) in zip(far, wide):
        s = tuple(n[tuple(p)] for p in star(setup))
        assert ways and len({_sorted(w) for w in ways}) == len(ways)
        for w in ways:
            assert mega.length(w) == d and _after(setup, w) == DONE, (setup, w)
        # nothing shorter: from both ends together, no star is reached in fewer turns, as far as a search of this size can see
        reach = 0
        for k, r in enumerate(rings(s, 2)):
            if r & within:
                reach = k + min(i for i, x in enumerate(near) if r & x)
                break
        assert d >= 7 or d == reach


def _sorted(way):
    """The same for two ways that only change the order of sides that do not touch: the first side that can go first goes first."""
    rest, out = mega.parse(way), []
    side = lambda m: mega.split(m)[0]
    while rest:
        free = [m for i, m in enumerate(rest) if all(side(x) != side(m) and side(x) not in mega.AROUND[side(m)] for x in rest[:i])]
        out.append(min(free))
        rest.remove(out[-1])
    return " ".join(out)


def _after(setup, way):
    """The puzzle is picked up again after the scramble, with white on top and green in front."""
    to = {c: f for f, c in held("top").items()}
    places = star(setup)
    s = {c: [to[a], to[b]] for c, (a, b) in zip(LOW, places)}
    for m in mega.parse(way):
        for c, (f, g) in s.items():
            p, f2 = mega.KEYS[mega._GO[m][mega.IX[frozenset((f, g)), f]]]
            s[c] = [f2, next(x for x in p if x != f2)]
    back = held("top")
    return [[back[f] for f in s[c]] for c in LOW]


def test_a_short_setup_needs_as_many_turns_as_it_says():
    got = node(LOAD + """let z = 9; const rnd = () => (z = z * 48271 % 2147483647) / 2147483647;
      console.log(JSON.stringify([2, 3, 4, 5, 6].flatMap(n => Array.from({ length: 12 }, () => { const s = m.shortSetup(n, rnd), b = m.shortest(m.after(m.DONE, m.turnsOf(s)), 'bottom'); return [n, s, b.n, b.ways.map(w => [m.named(w, 'top'), m.named(w, 'bottom'), m.effort(w, 'bottom')])]; }))))""", None)
    for n, setup, d, ways in got:
        assert n == d < mega.length(setup) and set(mega.split(x)[0] for x in mega.parse(setup)) <= {"U", *mega.RING}
        assert 0 < len(ways) <= 5 and [w[2] for w in ways] == sorted(w[2] for w in ways)
        for top, bottom, _ in ways:
            assert _after(setup, top) == DONE
            low, high = held("bottom"), held("top")                          # the same sides, named by another hold
            assert [low[mega.split(a)[0]] + mega.split(a)[1] for a in bottom.split()] == [high[mega.split(a)[0]] + mega.split(a)[1] for a in top.split()]


def test_the_turns_that_did_not_help_are_named():
    got = node(LOAD + """globalThis.document = { querySelector: () => null, addEventListener() {}, documentElement: {} }; globalThis.localStorage = { getItem: () => null, setItem() {} };
      const star = m.after(m.DONE, m.turnsOf("F2 R")), run = t => m.judge(star, m.turnsOf(t));
      console.log(JSON.stringify([run("R' F2'"), run("D R' F2' D'"), run("R'"), m.strange("R' F2 y BR'2 (DR) R++ x Q2 M"), m.turnsOf("y R") , m.turnsOf("BR")]))""", None)
    right, longer, half, odd, y, br = got
    assert right == {"ok": True, "left": [2, 1, 0], "lost": [], "home": 5}
    assert longer == {"ok": True, "left": [2, 2, 1, 0, 0], "lost": [0, 3], "home": 5}      # D has no white edge on it
    assert not half["ok"] and half["left"] == [2, 1] and half["home"] == 4
    assert odd == ["R++", "x", "Q2", "M"] and y == br
