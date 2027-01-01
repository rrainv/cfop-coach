"""Cases you make yourself for the other puzzles: 2x2, 4x4 to 7x7, Pyraminx, Skewb, Megaminx, Square-1 and FTO. (The 3x3 is in own_cases.py.)

Your first alg, undone, gives the position. Every alg is then checked with the same test as the cases of the library: each goal here
stands for one of its sets, which a case names as `like`, so that the pages draw it in the same way. Nothing is stored in a data file."""
from __future__ import annotations

from collections import ChainMap
from functools import lru_cache
from typing import Callable

from . import nxn
ALGS, LONG = 20, 500                                   # algs in a case, letters in an alg

# the cases you made for an event, by id. app/own_cases_api.py puts the real one here.
own: Callable[[str], dict] = lambda event: {}
SET = "own"
GOALS = {
    "two": {"solved": "cll", "top": "ortega", "layer": "layer"},
    "pyra": {"solved": "l3e", "layer": "insert", "turn": "turn"},
    "skewb": {"solved": "all", "corners": "corners"},
    "mega": {"solved": "cp", "top": "co", "edges": "eo", "below": "pair"},
    "sq": {"solved": "ep", "corners": "cp", "colours": "ori", "shape": "cs"},
    "fto": {"solved": "whole", "below": "insert", "centres": "centre3"},
    **dict.fromkeys(("four", "five", "six", "seven"), {"solved": "pll", "top": "oll", "edges": "edges", "centres": "centres"}),
}


def with_own(event: str, fixed: dict) -> dict:
    mine = own(event)
    return ChainMap(mine, fixed) if mine else fixed


def _join(*parts: str) -> str:
    return " ".join(p for p in parts if p)


class _Puzzle:
    """One puzzle: how its moves are read, undone and checked, and what a picture of it needs."""

    def __init__(self, event: str):
        self.event = event

    def clean(self, text: str) -> str: ...
    def length(self, alg: str) -> int: ...
    def undone(self, alg: str) -> str: ...
    def fit(self, c: dict, alg: str) -> dict | None: ...

    def look(self, c: dict) -> dict:
        return {}

    def finished(self, c: dict) -> bool:
        return self.fit(c, "") is not None

    def write(self, setup: str, c: dict, rng) -> str:
        return setup

    def drill(self, c: dict, rng) -> str:
        """Moves from a solved puzzle to the case. What the goal leaves open lies differently from time to time, as the other algs leave it."""
        first = c["algs"][0]
        ways = [c["setup"], *(self.undone(_join(a["turn"], a["alg"], a["last"])) for a in c["algs"])]
        good = [w for w in ways if (got := self.fit({**c, "setup": w}, first["alg"])) and (got["turn"], got["last"]) == (first["turn"], first["last"])]
        return self.write(rng.choice(good or ways[:1]), c, rng)


def _upright(back: str, turns_whole: bool, play, rotations) -> str:
    """The setup held so that white is at the bottom as far as it can be. Only an alg that turns the whole puzzle needs another hold."""
    if not turns_whole:
        return back
    ways = [_join(r, back) for r in dict.fromkeys(("", *rotations))]
    return max(ways, key=lambda w: (play(w)["D"].count("W"), play(w)["U"].count("Y"), -len(w)))


class _Two(_Puzzle):
    def clean(self, text):
        from .cube import typed_moves
        moves = typed_moves(text)
        if any(m[0] in "MES" for m in moves.split()):
            raise ValueError("A 2x2 has no middle layers. Type moves like R U R'.")
        return moves

    def length(self, alg):
        return sum(m[0] not in "xyz" for m in alg.split())

    def undone(self, alg):
        from . import two
        from .two_cases import undo
        return _upright(undo(alg.replace("2'", "2")), any(m[0] not in "URFDLB" for m in alg.split()), two.net, nxn.rotations())

    def fit(self, c, alg):
        from . import two, two_cases as tc
        if c["goal"] == "solved":
            got = tc.fits(c["setup"], alg)
        else:
            does = (lambda m: tc._does({"kind": "top"}, m)) if c["goal"] == "top" else (lambda m: (n := two.net(m)) and len(set(n["D"])) == 1 and two.layer_done(n))
            turn = next((t for y in tc.WHOLE for u in tc.SPIN if does(_join(c["setup"], t := _join(y, u), alg))), None)
            got = None if turn is None else (turn, "")
        return got and {"turn": got[0], "last": got[1], "moves": self.length(alg)}

    def look(self, c):
        from . import two
        return {"net": two.net(c["setup"]), "kind": "top" if c["goal"] == "top" else "own", "shape": ""}

    def write(self, setup, c, rng):
        from . import two
        return two.written(two.net(setup), rng)


class _Pyra(_Puzzle):
    def clean(self, text):
        from . import pyra
        return " ".join(pyra.parse(text))

    def length(self, alg):
        from . import pyra
        return pyra.length(alg)

    def undone(self, alg):
        from . import pyra
        return pyra.undo(alg)

    def fit(self, c, alg):
        from . import pyra_cases as pc
        got = pc.fits(c["setup"], alg, {"set": c["like"]})
        return got and {"turn": got[0], "last": got[1], "moves": self.length(alg)}

    def look(self, c):
        """`keep`: the places whose pieces the goal looks at."""
        from . import pyra
        out = {"net": pyra.net(c["setup"]), "angles": []}
        if c["goal"] != "solved":
            counts = lambda p: "U" not in p.upper() if c["goal"] == "layer" else len(p) == 1 or "U" in p
            start = {k: s if counts(pyra.NAME[k[0]]) else "X" for k, s in pyra.play("").items()}
            out["keep"] = sorted({pyra.NAME[k[0]] for k, s in pyra.play(c["setup"], start).items() if s != "X"})
        return out

    def finished(self, c):
        """With nothing but the tips left there is no case: the drill turns those back by themselves."""
        return self.fit({**c, "setup": " ".join(m for m in c["setup"].split() if m[0].isupper())}, "") is not None

    def drill(self, c, rng):
        from . import pyra, pyra_cases as pc
        first = ""
        if c["goal"] != "solved":                             # what the goal leaves open is mixed
            es, turned = pyra._good("layer" if c["goal"] == "layer" else "top")[("U", "")][0]
            first = pc._back((rng.choice(sorted(es)), rng.choice(sorted(turned)) if c["goal"] == "layer" else 0))
        tips = {t: sum(2 if "'" in m else 1 for m in c["setup"].split() if m[0] == t) % 3 for t in "ulrb"}      # a tip turns by itself
        return _join(pyra.written(pyra.net(_join(first, c["setup"])), rng, 9), *(t + ("'" if n == 2 else "") for t, n in tips.items() if n))


class _Skewb(_Puzzle):
    def clean(self, text):
        from . import skewb
        return " ".join(skewb.parse(text, "scdb"))

    def length(self, alg):
        from . import skewb_cases as sc
        return sc.length(alg)

    def undone(self, alg):
        from . import skewb
        return _upright(skewb.undo(alg, "scdb"), True, lambda m: skewb.net(m, "scdb"), [r for r, _ in skewb.rotations()])

    def fit(self, c, alg):
        from . import skewb, skewb_cases as sc
        turn = sc.fits(c["setup"], alg, skewb.solved if c["goal"] == "solved" else sc.corners_done)
        return None if turn is None else {"turn": turn, "last": "", "moves": self.length(alg)}

    def look(self, c):
        from . import skewb
        return {"net": skewb.net(c["setup"], "scdb"), "angles": []}

    def write(self, setup, c, rng):
        from . import skewb
        return skewb.written(skewb.net(setup, "scdb"), rng, 9)


class _Mega(_Puzzle):
    def clean(self, text):
        from . import mega
        moves = mega.parse(text)
        if any(m[0] == "y" for m in moves):
            raise ValueError("Write the alg without y. The app turns the top for you when you hold it another way.")
        return " ".join(moves)

    def length(self, alg):
        from . import mega
        return mega.length(alg)

    def undone(self, alg):
        from . import mega
        return mega.undo(alg)

    def fit(self, c, alg):
        from . import mega, mega_cases as mc
        got = mc.fits(c["like"], mega.play(c["setup"]), alg)
        return got and {"turn": got[0], "last": got[1], "moves": self.length(alg)}

    def drill(self, c, rng):
        from . import mega_cases as mc
        return mc.scrambled({**c, "set": c["like"]}, rng)


def sq1_undone(alg: str, shape: bool) -> str:
    """The setup of a Square-1 alg. Many people leave out the small turn at either end, so the end is turned until the undone alg can be done,
    and the start until both layers stand square to the front. Before the goal `shape` the layers are not square."""
    from . import sq1, sq1_cases as qc
    typed = sq1.parse(alg)
    core = qc._core(typed)
    ends = sorted(((x, y) for x in range(-5, 7) for y in range(-5, 7)), key=lambda t: (abs(t[0]) + abs(t[1]), t))
    for back in (sq1.undo(alg), *(sq1.undo(sq1.write([*(typed[:1] if shape and typed[0] != "/" else []), *core, t])) for t in ends)):
        try:
            s = sq1.play(back)
        except ValueError:
            continue
        if shape:
            return back
        if all(sq1.square(layer) for layer in s[:2]):
            return sq1.write([*sq1.parse(back), qc._square(s)])
    raise ValueError("The app cannot read these moves.")


class _Sq(_Puzzle):
    def clean(self, text):
        from . import sq1
        moves = sq1.clean(text)
        if moves and "/" not in moves:
            raise ValueError("An alg has to turn something.")
        return moves

    def length(self, alg):
        from . import sq1
        return sq1.slices(alg)

    def undone(self, alg):
        return sq1_undone(alg, False)

    def fit(self, c, alg):
        from . import sq1, sq1_cases as qc
        typed = sq1.parse(alg)
        return qc.fits(c["like"], sq1.play(c["setup"]), alg, typed[0] if typed and typed[0] != "/" else (0, 0))

    def finished(self, c):
        from . import sq1, sq1_cases as qc
        return qc.done(c["like"], sq1.play(c["setup"]))

    def drill(self, c, rng):
        from . import sq1_cases as qc
        return qc.scrambled({**c, "set": c["like"]}, rng)


class _Fto(_Puzzle):
    def clean(self, text):
        from . import fto
        return fto.clean(text)

    def length(self, alg):
        from . import fto
        return fto.length(alg)

    def undone(self, alg):
        from . import fto
        return fto.undo(alg)

    def look(self, c):
        """The colours that count: those that end in a place the goal looks at."""
        from . import fto_cases as fc
        return {"pic": fc.colours(fc._after(c["setup"], fc.GOAL[c["like"]])), "view": "net"}

    def finished(self, c):
        from . import fto_cases as fc
        goal = fc.GOAL[c["like"]]
        return any(fc.colours(fc._after(_join(c["setup"], t), goal)) == fc.colours(goal) for t in ("", "U", "U'"))

    def fit(self, c, alg):
        from . import fto_cases as fc
        s, goal = fc._pattern({"pic": c.get("pic") or self.look(c)["pic"]}), fc.GOAL[c["like"]]
        pairs = sorted(((a, b) for a in fc.TURNS for b in fc.TURNS), key=lambda p: (p != ("", ""), _join(*p) not in ("U U'", "U' U")))      # as in the library first
        got = next(((a, b) for a, b in pairs if fc._after(_join(a, alg, b), s) == goal), None)
        return got and {"turn": got[0], "last": got[1], "moves": self.length(alg)}

    def drill(self, c, rng):
        from . import fto_cases as fc
        row = rng.choice(c["algs"])
        for _ in range(100):
            scramble = _join(*fc.tidy(_join(fc._fill(c["like"], rng), self.undone(fc._whole(row))).split()))
            if fc._holds(fc._after(scramble, fc.SOLVED), fc._pattern(c)):
                return scramble
        return c["setup"]


class _Big(_Puzzle):
    @property
    def n(self):
        from .big_cases import EVENTS
        return EVENTS[self.event]

    def clean(self, text):
        return " ".join(nxn.parse(text, self.n))

    def length(self, alg):
        return nxn.length(alg, self.n)

    def undone(self, alg):
        from .big_cases import held
        return " ".join(nxn.parse(held(alg, self.n) or nxn.invert(alg, self.n), self.n))

    def fit(self, c, alg):
        from .big_cases import fits
        start = nxn.play(c["setup"], self.n)
        got = fits(start, alg, self.n, c["like"])
        if not got and c["goal"] in ("solved", "top"):                       # the alg ends with the cube held another way
            ends = ((t, nxn.faces(nxn.play(_join(t, alg), self.n, start))) for t in ("", "U", "U2", "U'"))
            turned = [r for r in nxn.rotations() if r] if any(set(f) == {"Y"} for _, e in ends for f in e.values()) else []
            got = next(((g[0], _join(r, g[1])) for r in turned if (g := fits(start, _join(alg, r), self.n, c["like"]))), None)
        return got and {"turn": got[0], "last": got[1], "moves": self.length(alg)}

    def look(self, c):
        return {"net": nxn.faces(nxn.play(c["setup"], self.n))}


PUZZLES: dict[str, _Puzzle] = {"two": _Two("two"), "pyra": _Pyra("pyra"), "skewb": _Skewb("skewb"), "mega": _Mega("mega"), "sq": _Sq("sq"), "fto": _Fto("fto"),
                               **{e: _Big(e) for e in ("four", "five", "six", "seven")}}


def _read(p: _Puzzle, text: str) -> str:
    try:
        return p.clean(text)
    except ValueError as e:
        said = str(e)
        raise ValueError(said if said.endswith(".") else "The app cannot read these moves.") from None


@lru_cache(4000)
def made(event: str, goal: str, algs: tuple) -> dict:
    """What the algs make: setup, picture, and each alg with the turns it needs. ValueError says what is wrong."""
    p = PUZZLES[event]
    if goal not in GOALS[event]:
        raise ValueError("Choose what an alg has to leave done.")
    lines = list(dict.fromkeys(_read(p, a) for a in algs if a.strip()))
    if not lines:
        raise ValueError("Type at least one alg.")
    if len(lines) > ALGS or any(len(a) > LONG for a in lines):
        raise ValueError(f"A case has up to {ALGS} algs of up to {LONG} letters.")
    if any(not p.length(a) for a in lines):
        raise ValueError("An alg has to turn something.")
    try:
        c = {"set": SET, "like": GOALS[event][goal], "goal": goal, "setup": p.undone(lines[0]) if event != "sq" else sq1_undone(lines[0], goal == "shape")}
        c.update(p.look(c))
        done = p.finished(c)
    except (ValueError, KeyError, IndexError):
        raise ValueError("The app cannot read these moves.") from None
    if done:
        raise ValueError("Before the first move, this is already done. Check the alg and what it has to leave done.")
    out = []
    for a in lines:
        got = p.fit(c, a)
        if not got:
            raise ValueError(f"This alg does not do the case: {a}")
        out.append({"alg": a, "shortest": False, "from": SET, **got})
    return {**c, "algs": out}


def case_of(event: str, cid: str, name: str, group: str, goal: str, clue: str, algs: list) -> dict:
    """A case in the shape of the library."""
    c = made(event, goal, tuple(algs))
    return {"id": cid, "group": group, "name": name, "clue": clue, "odds": None, "also": [], "angles": [], "typed": "", **c, "algs": [dict(a) for a in c["algs"]]}


def check(event: str, c: dict, alg: str) -> dict | None:
    return PUZZLES[event].fit(c, alg)


def drill(event: str, c: dict, rng) -> dict:
    return {"case": c["id"], "scramble": PUZZLES[event].drill(c, rng)}
