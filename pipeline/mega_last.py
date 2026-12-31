"""The set "last" of data/mega_packs.json: with the top of the Megaminx grey, edges and corners go home in one alg.

All 136 cases in which the edges are not home. Turning the top before or after an alg makes no new case, so there are
60 x 60 / 25 of them, less the ones the step for the corners has already. Which cases there are is counted on the simulator, and the
algs are from our own search: every effect of short sequences, and two of those with a turn of the top between them.
Built by python -m pipeline.top_packs, with the other set of the file."""
from __future__ import annotations

from collections import Counter, defaultdict
from functools import lru_cache
from itertools import permutations

from . import mega
from . import mega_cases as mc

JOBS = [(("R", "U"), 9, 18, False), *((("R", "U", f), 6, 12, False) for f in ("F", "L", "BR")), (("R", "U", "F", "L"), 5, 10, False)]
KEEP, LONGEST = 4, 25
_ID = tuple(range(5))
EVEN = [p for p in permutations(_ID) if sum(p[i] > p[j] for i in range(5) for j in range(i)) % 2 == 0]


# ---------------- which case ----------------
def key(ep: tuple, cp: tuple) -> tuple:
    """One name for a case, whatever way the top is turned before and after."""
    return min((tuple((ep[(i + t) % 5] - a) % 5 for i in _ID), tuple((cp[(i + t) % 5] - a) % 5 for i in _ID)) for t in _ID for a in _ID)


def _key_of(s: tuple) -> tuple:
    ep, _, cp, _ = mc.read(s)
    return key(ep, cp)


@lru_cache(None)
def every() -> Counter:
    """Every case with how many of the 3,600 positions show it."""
    return Counter(key(e, c) for e in EVEN if mc._placing(e) != mc._placing(_ID) for c in EVEN)


def _away(p: tuple) -> int:
    return sum(x != i for i, x in enumerate(p))


def view(k: tuple) -> tuple:
    """(edges, corners) with the top turned so that the fewest edges are away, then the fewest corners."""
    return min(((tuple((x - a) % 5 for x in k[0]), tuple((x - a) % 5 for x in k[1])) for a in _ID), key=lambda v: (_away(v[0]), _away(v[1]), v))


def group(k: tuple) -> tuple[int, str]:
    e, c = view(k)
    if _away(e) == 4:
        order, edges = 2, "Two pairs of edges"
    else:
        home = [i for i, x in enumerate(e) if x == i]
        near = (home[1] - home[0]) % 5 in (1, 4)                              # the two that are home lie side by side
        order, edges = (0, "Three edges side by side") if near else (1, "Three edges, one apart")
    n = _away(c)
    return order * 10 + n, f"{edges}, {({0: 'corners home', 3: 'three corners', 4: 'two pairs of corners', 5: 'five corners'})[n]}"


# ---------------- algs ----------------
def search(job: tuple) -> list[str]:
    """The algs with these sides that move only edges and corners of the top and leave it grey."""
    out = []
    for ways in mc._find(job).values():
        s = mega.play(" ".join(ways[0]))
        _, eo, _, co = mc.read(s)
        if mega.below_done(s) and not any(eo) and not any(co):
            out += [" ".join(w[:-1] if w[-1][0] == "U" else w) for w in ways[:8]]
    return out


def _joined(algs: list[str]) -> dict[tuple, set]:
    """Two algs with a turn of the top between them. The easiest alg for each effect is enough."""
    best: dict[tuple, tuple] = {}
    for alg in algs:
        ep, _, cp, _ = mc.read(mega.play(alg))
        best[ep, cp] = min(best.get((ep, cp), (999, "")), (mc.cost(alg), alg))
    parts = sorted(((e, c, w, alg, len(alg.split())) for (e, c), (w, alg) in best.items()), key=lambda x: x[4])
    # the case an alg solves is the reverse of its effect
    found: dict[tuple, list] = defaultdict(list)
    for e1, c1, w1, a, n1 in parts:
        for e2, c2, w2, b, n2 in parts:
            if n1 + n2 + 1 > LONGEST:
                break
            for r in range(1, 5):
                e, c = tuple(e1[(x + r) % 5] for x in e2), tuple(c1[(x + r) % 5] for x in c2)
                found[e, c].append((w1 + w2, a, r, b))
    out = defaultdict(set)
    for ways in found.values():
        for _, a, r, b in sorted(ways)[:4]:
            alg = f"{a} U{mc.SUFFIX[r]} {b}"
            out[_key_of(mega.play(mega.undo(alg)))].add(alg)
    return out


# ---------------- words ----------------
# with the front edge home, where the others belong depends on nothing else
HOLD = "Turn the top until the front edge is home. If the clue does not fit, hold the next side in front and do that again."
_SEEN = (("The right edge", 0, 1), ("The front left corner", 1, 4), ("The front right corner", 1, 0), ("The right corner", 1, 1), ("The left edge", 0, 4))


def clue(state: tuple) -> str:
    """Where the five pieces belong that you see. Four of them can fit more than one case."""
    home, away = [], []
    for name, kind, place in _SEEN:
        to = state[kind][place]
        if to == place:
            home.append(name)
        else:
            away.append(f"{name} belongs {(mc.C_WHERE if kind else mc.E_AT)[to]}.")
    names = [n if i == 0 else n[0].lower() + n[1:] for i, n in enumerate(home)]
    return " ".join([*([f"{mc._list(names)} {'are' if len(names) > 1 else 'is'} home."] if names else []), *away])


def _at_home(state: tuple) -> int:
    return sum(state[kind][place] == place for _, kind, place in _SEEN)


# ---------------- the cases ----------------
def build(found: list[list[str]]) -> list[dict]:
    """`found`: what search gives for each of JOBS."""
    direct = list(dict.fromkeys(a for algs in found for a in algs))
    known: dict[tuple, set] = defaultdict(set)
    for alg in direct:
        known[_key_of(mega.play(mega.undo(alg)))].add(alg)
    for k, algs in _joined(direct).items():
        known[k] |= algs
    want = every()
    assert all(len(known[k]) >= 2 for k in want), [k for k in want if len(known[k]) < 2]
    rows = []
    for k, n in want.items():
        algs = mc._choose(known[k])[:KEEP]
        back, pictures = mega.undo(algs[0]), []
        for before in mc.TURNS:
            for after in mc.TURNS:
                setup = mc.join(before, back, after)
                ep, _, cp, _ = mc.read(mega.play(setup))
                if ep[0] == 0:
                    pictures.append(((-_at_home((ep, cp)), after != "", before != "", setup), (ep, cp)))
        (*_, setup), state = min(pictures)
        s, ways = mega.play(setup), []
        for alg in algs:
            turn, last = mc.fits("last", s, alg)
            ways.append({"alg": alg, "turn": turn, "last": last, "moves": mega.length(alg), "from": "app"})
        order, name = group(k)
        rows.append(((order, mc.cost(algs[0]), k), {"group": name, "odds": [n // 5, 720], "setup": setup, "hold": HOLD, "clue": clue(state), "algs": ways}))
    rows.sort(key=lambda r: r[0])
    return [{"id": f"last-{n}", "set": "last", "group": r["group"], "name": f"Home {n}", **{x: r[x] for x in r if x != "group"}} for n, (_, r) in enumerate(rows, 1)]
