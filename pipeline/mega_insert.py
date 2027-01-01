"""The Megaminx set "keep": the last pair goes in and every edge of the top comes out grey side up, so the step "Edges up" falls away.

It has the four shapes of a pair that three turns put in. With each of them the five edges of the top can lie in sixteen ways; in one
the three turns are enough, the other fifteen are the cases here. Found by search, checked on the simulator. Built by top_packs.py."""
from __future__ import annotations

from collections import defaultdict

from . import mega
from . import mega_cases as mc

JOBS = [(("R", "U", "F"), 6), (("R", "U", "L"), 6), (("R", "U", "BR"), 6), (("R", "U", "F", "L"), 5)]
MOST = 12
KEEP = 4
SHAPES = [("R U' R'", "Right hand, pair joined"), ("R U R'", "Right hand, pair apart"), ("F' U F", "Left hand, pair joined"), ("F' U' F", "Left hand, pair apart")]
_MIRROR = {"F": "R", "R": "F", "BR": "L", "L": "BR", "BL": "BL", "U": "U"}
_TOP = [at for at in mc.EDGE]                                                                   # (top sticker, side sticker)
_SLOT = (mc.IX[mc.SLOT[1], "F"], mc.IX[mc.SLOT[1], "R"])
_COUNT = len(mc._ONE)


def mirrored(alg: str) -> str:
    """The same alg for the other hand: F and R change places, and every turn goes the other way."""
    return " ".join(_MIRROR[f] + {"": "'", "'": "", "2": "2'", "2'": "2"}[x] for f, x in map(mega.split, alg.split()))


def edges_of(s: tuple) -> tuple:
    """Where the grey side of each of the five edges of the top is, in the top or in the open slot."""
    spots = [*_TOP, _SLOT]
    return tuple(sorted(i for a, b in spots for i, other in ((a, b), (b, a)) if s[i] == "U"))


def _setup(way: str) -> tuple:
    return mega.play(mega.undo(way))


def key(s: tuple) -> tuple | None:
    """(shape, where the grey sides are) with the top turned as the shape wants it; None when it is no case of this set."""
    if any(s[i] != mega.SOLVED[i] for i in mc._REST):
        return None
    for t in mc.TURNS:
        now = mega.play(t, s)
        for n, (way, _) in enumerate(SHAPES):
            if mc._pair_at(now) == mc._pair_at(_setup(way)):
                return n, edges_of(now)
    return None


def every() -> list[tuple]:
    """The 60 cases: every even choice of edges to flip, and then the three turns undone."""
    out = []
    for n, (way, _) in enumerate(SHAPES):
        for flips in range(1, 32):
            if bin(flips).count("1") % 2 == 0:
                s = list(mega.SOLVED)
                for i, (a, b) in enumerate(_TOP):
                    if flips >> i & 1:
                        s[a], s[b] = s[b], s[a]
                out.append((n, edges_of(mega.play(mega.undo(way), tuple(s)))))
    return out


def search(job: tuple) -> dict[tuple, list[str]]:
    """For every case the easiest algs with these sides."""
    sides, depth = job
    seen = mc._short(sides, depth)
    same = defaultdict(list)
    for s, way in seen.items():
        same[s[:_COUNT]].append((s, way))
    # the pieces whose way is followed, by the sticker mega_cases follows; for an edge of the top that is the side sticker
    free = [mega.KEYS[i] for i in mc._FREE]
    corner, edge = free.index((mc.SLOT[0], "DR")), free.index((mc.SLOT[1], "F"))
    tops = [k for k, (p, _) in enumerate(free) if len(p) == 2 and "U" in p]
    other = {a: b for spots in (*_TOP, _SLOT) for a, b in (spots, spots[::-1])}
    shape = {}
    for n, (way, _) in enumerate(SHAPES):
        for t in mc.TURNS:
            shape[mc._pair_at(mega.play(t, _setup(way)))] = (n, t)
    want, out = set(every()), defaultdict(set)
    for group in same.values():
        if len(group) < 2:
            continue
        group.sort(key=lambda x: len(x[1]))
        tails = [(s[_COUNT:], way) for s, way in group]
        for sa, a in group:
            into = bytearray(256)
            whole = bytes(range(256))
            for m in a:
                whole = whole.translate(mc._TABLE[m])
            for i, x in enumerate(whole):
                into[x] = i
            into = bytes(into)
            for sb, b in tails:
                if len(a) + len(b) > MOST:
                    break
                if a and b and mega.split(a[-1])[0] == mega.split(b[-1])[0]:
                    continue
                at = sb.translate(into)                                      # a, and then b undone: this is where its case has the pieces
                hit = shape.get((at[corner], at[edge]))
                if hit is None:
                    continue
                grey = tuple(other.get(at[k], -1) for k in tops)
                out[hit, tuple(sorted(grey))].add(" ".join(a + mc._reverse(b)))
    found = defaultdict(set)
    for (_, _), algs in out.items():
        for alg in sorted(algs, key=lambda x: (mc.cost(x), x))[:30]:
            words = alg.split()
            while words and mega.split(words[0])[0] == "U":
                words.pop(0)
            while words and mega.split(words[-1])[0] == "U":
                words.pop()
            alg = " ".join(words)
            k = key(mega.play(mega.undo(alg)))
            if k in want:
                found[k].add(alg)
    return {k: sorted(v, key=lambda x: (mc.cost(x), x))[:20] for k, v in found.items()}


def clue(s: tuple) -> str:
    """Where grey shows: the edges on top beside the one of the pair, and the edge that lies in the open slot."""
    pair = next(k for k, i in enumerate(_TOP) if mega.KEYS[i[0]][0] == mega.KEYS[mc._pair_at(s)[1]][0])
    up = [mc.E_AT[i] for i, (a, _) in enumerate(_TOP) if i != pair and s[a] == "U"]
    top = f"Grey edge{'s' if len(up) > 1 else ''} on top: {mc._list(up)}." if up else "No grey edge on top."
    return f"{top} The edge in the slot shows grey {'in front' if s[_SLOT[0]] == 'U' else 'on the right'}."


def build(found: list[dict]) -> list[dict]:
    """`found`: what search gives for each of JOBS."""
    algs = defaultdict(set)
    for got in found:
        for k, ways in got.items():
            algs[k] |= set(ways)
            algs[key(mega.play(mega.undo(mirrored(ways[0]))))] |= {mirrored(a) for a in ways}
    want = every()
    assert all(len(algs[k]) >= 2 for k in want), [k for k in want if len(algs[k]) < 2]
    rows = []
    for k in want:
        ways = mc._choose(algs[k])[:KEEP]
        shape = mc._pair_at(_setup(SHAPES[k[0]][0]))
        setup = next(x for t in mc.TURNS if mc._pair_at(mega.play(x := mc.join(mega.undo(ways[0]), t))) == shape)
        s, rest = mega.play(setup), []
        assert (k[0], edges_of(s)) == k
        for alg in ways:
            turn, _ = mc.fits("keep", s, alg)
            rest.append({"alg": alg, "turn": turn, "last": "", "moves": mega.length(alg), "from": "app"})
        rows.append(((k[0], mc.cost(ways[0]), k), {"group": SHAPES[k[0]][1], "odds": [1, 16], "setup": setup, "clue": clue(s), "algs": rest}))
    rows.sort(key=lambda r: r[0])
    return [{"id": f"keep-{n}", "set": "keep", "group": r["group"], "name": f"Insert {n}", **{x: r[x] for x in r if x != "group"}} for n, (_, r) in enumerate(rows, 1)]
