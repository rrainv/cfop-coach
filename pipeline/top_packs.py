"""Builds data/mega_packs.json and data/fto_packs.json: the last layer in fewer looks.

Megaminx, "top": edges and corners grey side up in one alg. All 240 ways in which both are wrong.
Megaminx, "last": edges and corners home in one alg, see mega_last.py. "keep": the last pair with the edges of the top, see mega_insert.py.
FTO, "whole": the corners on top and their triangles go home in one alg, all 337 cases. The algs come from fto_whole.py, whose
search meets every alg of up to 14 turns; the fewest turns of each case are proven there. First the cases with an alg of at most
MOST turns, then the longer ones. The first 73 were in the app before the others: they keep their number and how they are held.

Which cases there are is counted on the simulators, and the algs are from our own searches. Every one is played.
Run: python -m pipeline.top_packs, or with "mega" or "fto" after it for one of the files."""
from __future__ import annotations

import json
import sys
import time
from collections import Counter, defaultdict
from concurrent.futures import ProcessPoolExecutor
from itertools import product
from pathlib import Path

from . import fto, fto_whole, mega
from . import fto_cases as fc
from . import mega_cases as mc
from . import mega_insert as mi
from . import mega_last as ml

ROOT = Path(__file__).resolve().parent.parent
MEGA_OUT = ROOT / "data" / "mega_packs.json"
FTO_OUT = ROOT / "data" / "fto_packs.json"
MOST, LONGEST = 10, 14            # FTO: the short whole tops, and what every one can be done in
FIRST = ROOT / "data" / "seed" / "fto_whole_first.json"      # the first 73 as version 0.14.0 had them: setup and algs
WORD = {2: "two", 3: "three", 4: "four", 5: "five", 6: "six"}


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
    return {"source": "app", "cases": [{"id": f"top-{n}", "group": r[2], "name": f"Top {n}", **r[5]} for n, r in enumerate(rows, 1)] + last + mi.build(list(pool.map(mi.search, mi.JOBS)))}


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


def _fto_group(s: bytes, short: bool) -> str:
    n, name = len(loose(s)), fc._group("triple", s)
    return f"{name}, {'three or fewer' if n < 4 else 'four or more'} loose" if short else f"Longer: {name[0].lower()}{name[1:]}, {WORD[n]} loose"


def _step(s: bytes, cases: list[dict], done):
    """The first alg of every case of a step, held each way: for those that get this far, their length and where they lead."""
    for c in cases:
        for k in range(3):
            alg = fc._relabel(c["algs"][0]["alg"], k)
            end = fc._after(alg, s)
            if done(end):
                yield fto.length(alg), end


def two_steps(s: bytes, main: list[dict]) -> int:
    """The turns of the two algs that do this top without the whole-top set: the triples first, then the triangles."""
    triples, triangles = ([c for c in main if c["set"] in sets] for sets in (("triple",), ("tri3", "tri")))
    corners = [i for c in fc.TOP for i in fc.CORNERS[c]]
    return min(n + (0 if end == fc.SOLVED else min(m for m, _ in _step(end, triangles, lambda e: e == fc.SOLVED)))
               for n, end in _step(s, triples, lambda e: all(e[i] == fc.SOLVED[i] for i in corners)))


def _whole_case(same: list[bytes], least: int, found: list[str], held: int | None) -> dict:
    """The case of a top. `same` are the ways to hold it and `found` its algs for the first of them; `held` is one of the ways,
    or None to hold it so that its algs are as easy as they get."""
    limit = MOST if least <= MOST else LONGEST
    lead = [a for a in found if fto.length(a) <= limit]
    held = min(range(3), key=lambda h: (min(fc.cost(fc._relabel(a, h)) for a in lead), h)) if held is None else held
    s, every = same[held], {" ".join(fc.tidy(fc._relabel(a, held).split())) for a in found}
    easy = lambda algs: min(algs, key=lambda a: (fc.cost(a), a))
    rows = [alg for _, alg, _ in fc._choose([(fc.cost(a), a, "") for a in every])]
    first = easy([a for a in every if fto.length(a) <= limit])              # the set promises this of the first alg
    rows = [first, *[a for a in rows if a != first]][:fc.KEEP]
    if all(fto.length(a) > least for a in rows):                            # one of the shortest is always there
        rows[1 if len(rows) < fc.KEEP else -1:] = [easy([a for a in every if fto.length(a) == least])]
    algs = []
    for alg in sorted(rows, key=lambda a: (fto.length(a) > limit, fc.cost(a), a)):
        assert fc._after(alg, s) == fc.SOLVED, alg
        algs.append({"alg": alg, "turn": "", "last": "", "moves": fto.length(alg), "shortest": fto.length(alg) == least, "from": "app"})
    return {"set": "whole", "group": _fto_group(s, limit == MOST), "clue": _fto_clue(s), "odds": [len(set(same)), 1080],
            "setup": fc._setup("whole", s, algs), "view": "flat", "pic": fc.colours(s), "algs": algs}


def _in_order(cases: list[dict]) -> list[dict]:
    count = {f"{w} loose": n for n, w in WORD.items()}
    order = lambda g: (g.startswith("Longer"), "round" in g, "four or more" in g, count.get(g.split(", ")[1], 0))
    return sorted(cases, key=lambda c: (order(c["group"]), fc.cost(c["algs"][0]["alg"]), c["clue"]))


def build_fto(_pool=None) -> dict:
    known = fto_whole.read()
    first = {}
    for n, (setup, algs) in enumerate(json.loads(FIRST.read_text("utf-8")), 1):
        first[fc._after(setup, fc.SOLVED)] = n, algs
    cases, new = [], []
    for same in fto_whole.orbits(fto_all()):
        k = next(k for k, s in enumerate(same) if s in known)
        least, algs = known[same[k]]
        algs = [fc._relabel(a, -k) for a in algs]
        held = next((h for h, s in enumerate(same) if s in first), None)
        c = _whole_case(same, least, algs, held)
        if held is None:
            new.append(c)
        else:
            c["n"], was = first.pop(same[held])
            if was != [a["alg"] for a in c["algs"]]:
                c["was"] = was                                                # app/alg_moves.py moves the saved choices
        cases.append(c)
    assert not first
    for n, c in enumerate(_in_order(new), 74):
        c["n"] = n
    order = ("id", "set", "group", "name", "setup", "clue", "odds", "view", "pic", "algs", "was")
    rows = [{**c, "id": f"whole-{c['n']}", "name": f"Whole top {c['n']}"} for c in _in_order(cases)]
    return {"source": "app", "cases": [{k: c[k] for k in order if k in c} for c in rows]}


if __name__ == "__main__":
    began = time.time()
    which = sys.argv[1:] or ["mega", "fto"]
    assert set(which) <= {"mega", "fto"}, which
    with ProcessPoolExecutor(4 if "mega" in which else 2) as workers:
        for out, build in [x for name, x in (("mega", (MEGA_OUT, build_mega)), ("fto", (FTO_OUT, build_fto))) if name in which]:
            data = build(workers)
            out.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
            print(out.name, len(data["cases"]), "cases,", sum(len(c["algs"]) for c in data["cases"]), "algs,", out.stat().st_size // 1024, "KB,", round(time.time() - began), "s", file=sys.stderr)
