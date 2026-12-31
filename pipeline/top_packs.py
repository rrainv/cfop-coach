"""Builds data/mega_packs.json and data/fto_packs.json: the last layer in fewer looks.

Megaminx, "top": edges and corners grey side up in one alg. All 240 ways in which both are wrong.
Megaminx, "last": edges and corners home in one alg, see mega_last.py.
FTO, "whole": the corners on top and their triangles go home in one alg. All cases of at most MOST face turns: the search
lists every sequence of up to five turns and joins any two, so nothing that short is missed.

Which cases there are is counted on the simulators, and the algs are from our own search. Every one is played.
Run: python -m pipeline.top_packs"""
from __future__ import annotations

import json
import sys
import time
from collections import Counter, defaultdict
from concurrent.futures import ProcessPoolExecutor
from itertools import product
from pathlib import Path

from . import fto, mega
from . import fto_cases as fc
from . import mega_cases as mc
from . import mega_last as ml

ROOT = Path(__file__).resolve().parent.parent
MEGA_OUT = ROOT / "data" / "mega_packs.json"
FTO_OUT = ROOT / "data" / "fto_packs.json"
MOST = 10
WORD = {2: "two", 3: "three", 4: "four", 5: "five"}


# ---------------- Megaminx: which case ----------------
def top_key(eo: tuple, co: tuple) -> tuple:
    return min(tuple(zip(eo[i:] + eo[:i], co[i:] + co[:i])) for i in range(5))


def _key(s: tuple) -> tuple:
    _, eo, _, co = mc.read(s)
    return top_key(eo, co)


def mega_all() -> Counter:
    """Every case with how many of the 1,296 positions show it."""
    out = Counter()
    for eo in product((0, 1), repeat=5):
        for co in product((0, 1, 2), repeat=5):
            if any(eo) and any(co) and sum(eo) % 2 == 0 and sum(co) % 3 == 0:
                out[top_key(eo, co)] += 1
    return out


# ---------------- Megaminx: algs ----------------
MEGA_JOBS = [(("R", "U"), 7, 14, False), *((("R", "U", f), 6, 12, False) for f in ("F", "L")), (("R", "U", "BR"), 6, 11, False)]


def _cheap(algs) -> list[str]:
    return sorted(set(algs), key=lambda a: (mc.cost(a), a))[:12]


def _mega_job(job: tuple) -> dict[tuple, list[str]]:
    out = defaultdict(set)
    for ways in mc._find(job).values():
        first = " ".join(ways[0])
        k = _key(mega.play(mega.undo(first)))
        for w in ways:
            out[k].add(" ".join(w[:-1] if w[-1][0] == "U" else w))
    return {k: _cheap(a) for k, a in out.items()}


def _join_two(want: list[tuple], known: dict[tuple, list[str]]) -> dict[tuple, list[str]]:
    """For the cases short of algs: two known ones with a turn of the top between them."""
    best = {k: v[0] for k, v in known.items() if v and any(any(p) for p in k)}
    does = []                                                              # what an alg does to the flips and twists
    for alg in sorted(set(best.values()), key=mc.cost):
        ep, eo, cp, co = mc.read(mega.play(alg))
        does.append((alg, ep, eo, cp, co))
    out = {}
    for k in want:
        ways = set()
        for t in range(5):
            at = k[t:] + k[:t]
            for alg, ep, eo, cp, co in does:
                # place i now holds the piece that lay at ep[i] (cp[i]), flipped or twisted once more
                e = tuple((at[ep[i]][0] + eo[i]) % 2 for i in range(5))
                c = tuple((at[cp[i]][1] + co[i]) % 3 for i in range(5))
                then = best.get(top_key(e, c))
                if then:
                    start = mega.play(mega.undo(then))
                    _, e0, _, c0 = mc.read(start)
                    for n, turn in enumerate(mc.TURNS):
                        _, e1, _, c1 = mc.read(mega.play(turn, start))
                        if (e1, c1) == (e, c):
                            whole = mc.join(alg, mega.undo(turn), then).split()
                            sides = [mega.split(m)[0] for m in whole]
                            if all(a != b for a, b in zip(sides, sides[1:])):
                                ways.add(" ".join(whole))
        out[k] = [a for a in _cheap(ways) if _key(mega.play(mega.undo(a))) == k]
    return out


# ---------------- Megaminx: words ----------------
def view(s: tuple) -> tuple:
    """What you see of a case: which edges are grey on top, and where the corners show grey on top, in front and on the right."""
    return mc.read(s)[1], mc._corner_view(s)


def _mega_clue(s: tuple) -> str:
    top, *sides = mc._corner_view(s)
    up = [mc.C_AT[i] for i in range(5) if top[i]]
    said = [f"{words}: grey at {mc._ends(end)}." for words, end in zip(("In front", "On the right"), sides) if any(end)]
    if len(said) < 2:
        gone = [w for w, end in zip(("in front", "on the right"), sides) if not any(end)]
        said.append(f"No grey corner {' or '.join(gone)}.")
    last = f"Grey corner{'s' if len(up) > 1 else ''} on top: {mc._list(up)}." if up else "All five corners are twisted."
    return " ".join([mc.clue("eo", s), *said, last])


_EDGES = {k: n for k, n in mc.EO_NAMES.items()}


def _mega_group(k: tuple) -> tuple[int, int, str]:
    edges = _EDGES[mc._turning(tuple(e for e, _ in k))]
    n = sum(c > 0 for _, c in k)
    name = {"Two side by side": "Two edges side by side", "Two apart": "Two edges apart", "Four": "Four edges"}[edges]
    return list(_EDGES.values()).index(edges), n, f"{name}, {WORD[n]} corners"


def build_mega(pool) -> dict:
    want = mega_all()
    algs: dict[tuple, set] = defaultdict(set)
    for found in pool.map(_mega_job, MEGA_JOBS):
        for k, a in found.items():
            algs[k] |= set(a)
    for c in json.loads(mc.OUT.read_text("utf-8"))["cases"]:                # the steps by themselves, to build from
        if c["set"] in ("eo", "co"):
            s = mega.play(mega.undo(c["algs"][0]["alg"]))
            algs[_key(s)].add(c["algs"][0]["alg"])
    known = {k: _cheap(a) for k, a in algs.items()}
    short = [k for k in want if len(known.get(k, ())) < 2]
    print("megaminx:", len(short), "cases filled from two algs", file=sys.stderr, flush=True)
    for k, more in _join_two(short, known).items():
        known[k] = _cheap([*known.get(k, ()), *more])
    assert all(len(known.get(k, ())) >= 2 for k in want), [k for k in want if len(known.get(k, ())) < 2]
    # how each case is held: so that what you see tells it apart, and the first alg needs no turn where that can be
    states = {k: [mega.play(mc.join(mega.undo(known[k][0]), t)) for t in mc.TURNS] for k in want}
    seen = Counter(view(s) for k in want for s in {mc.read(s)[1::2]: s for s in states[k]}.values())
    rows = []
    for k, odds in want.items():
        n = next(n for n, s in enumerate(states[k]) if seen[view(s)] == 1)
        s, setup = states[k][n], mc.join(mega.undo(known[k][0]), mc.TURNS[n])
        ways = []
        for alg in mc._choose(set(known[k]))[:4]:
            turn, last = mc.fits("top", s, alg)
            ways.append({"alg": alg, "turn": turn, "last": last, "moves": mega.length(alg), "from": "app"})
        rows.append((*_mega_group(k), mc.cost(ways[0]["alg"]), k, {"set": "top", "odds": [odds, 1296], "setup": setup, "clue": _mega_clue(s), "algs": ways}))
    rows.sort(key=lambda r: r[:2] + r[3:5])
    last = ml.build(list(pool.map(ml.search, ml.JOBS)))
    return {"source": "app", "cases": [{"id": f"top-{n}", "group": r[2], "name": f"Top {n}", **r[5]} for n, r in enumerate(rows, 1)] + last}


# ---------------- FTO ----------------
def fto_all() -> set[bytes]:
    """Every way the top can lie with its corners not home, less the ones where each corner has its own triangles."""
    corners = [i for c in fc.TOP for i in fc.CORNERS[c]]
    formed = fc._triple_states()
    out = set()
    for c in formed:
        for t in fc._triangle_states() | {fc.SOLVED}:
            s = bytearray(t)
            for i in corners:
                s[i] = c[i]
            out.add(bytes(s))
    return out - formed


def _fto_job(job: tuple) -> dict[bytes, list[str]]:
    return fc._pairs(("top", *job), fto_all())


FTO_JOBS = [(fc._ALL, 5, 11), (("R", "U", "L"), 7, 14), (("R", "U", "F"), 7, 14), (("R", "U", "L", "F"), 6, 12)]


def loose(s: bytes) -> list[int]:
    """The triangles that have another colour than the corner beside them shows on that face."""
    return [i for c in fc.TOP for i in fc.TRIANGLES[c] if i in fc.TOP_TRIANGLES
            and s[i] != next(s[j] for j in fc.CORNERS[c] if fc.KEYS[j][1] == fc.KEYS[i][1])]


def _fto_clue(s: bytes) -> str:
    out = [fc.clue("triple", s)]
    for i in loose(s):
        c, place = fc.COLOURS[s[i]], fc._place(i)
        out.append(f"{place[0].upper()}{place[1:]}: {'an' if c in 'RL' else 'a'} {c} triangle.")
    return " ".join(out)


def _fto_group(s: bytes) -> str:
    n = len(loose(s))
    return f"{fc._group('triple', s)}, {'three or fewer' if n < 4 else 'four or more'} loose"


def build_fto(pool) -> dict:
    everything = fto_all()
    found: dict[bytes, set] = defaultdict(set)
    for got in pool.map(_fto_job, FTO_JOBS):
        for p, a in got.items():
            found[p] |= set(a)
    left = {p for p in everything if any(len(a.split()) <= MOST for a in found.get(p, ()))}
    cases = []
    short = []
    for s in sorted(left):
        held = [fc.turned(s, k, True) for k in range(3)]
        if len({fc._relabel(a, -k) for k in range(3) for a in found.get(held[k], ())}) < 2:
            short.append(s)
    fc._from_known(short, found, fc.SOLVED)
    print("fto:", len(left), "positions,", len(short), "filled from known algs", file=sys.stderr, flush=True)
    while left:
        s = min(left)
        same = {fc.turned(s, k, True) for k in range(3)}
        assert same <= left
        left -= same
        ways = [(k, a) for k in range(3) for a in found[fc.turned(s, k, True)]]
        held = min(range(3), key=lambda h: (min(fc.cost(fc._relabel(a, h - k)) for k, a in ways), h))
        s = fc.turned(s, held, True)
        every = {fc._relabel(a, held - k) for k, a in ways}
        least = min(fto.length(a) for a in every)
        algs = []
        for _, alg, _ in fc._choose([(fc.cost(a), a, "") for a in every]):
            assert fc._after(alg, s) == fc.SOLVED, alg
            algs.append({"alg": alg, "turn": "", "last": "", "moves": fto.length(alg), "shortest": fto.length(alg) == least, "from": "app"})
        algs.sort(key=lambda a: a["moves"] > MOST)                           # the set promises ten moves, so the first alg keeps to it
        cases.append({"set": "whole", "group": _fto_group(s), "clue": _fto_clue(s), "odds": [len(same), 1080], "setup": fc._setup("whole", s, algs),
                      "view": "flat", "pic": fc.colours(s), "algs": algs})
    groups = sorted({c["group"] for c in cases}, key=lambda g: ("round" in g, "four" in g))
    cases.sort(key=lambda c: (groups.index(c["group"]), fc.cost(c["algs"][0]["alg"]), c["clue"]))
    order = ("id", "set", "group", "name", "setup", "clue", "odds", "view", "pic", "algs")
    return {"source": "app", "cases": [{k: {**c, "id": f"whole-{n}", "name": f"Whole top {n}"}[k] for k in order} for n, c in enumerate(cases, 1)]}


if __name__ == "__main__":
    began = time.time()
    with ProcessPoolExecutor(4) as workers:
        for out, build in ((MEGA_OUT, build_mega), (FTO_OUT, build_fto)):
            data = build(workers)
            out.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
            print(out.name, len(data["cases"]), "cases,", sum(len(c["algs"]) for c in data["cases"]), "algs,", out.stat().st_size // 1024, "KB,", round(time.time() - began), "s", file=sys.stderr)
