"""Cases you make yourself for the 3x3: a setup and your algs, all checked on the simulator (app/own_cases_api.py stores them).

Your own cases are one more pack of pipeline/sets.py, called "own". A case says what an alg has to leave done:
the whole cube, a yellow top, the first two layers, the cross with the front right pair, or the two blocks of Roux, alone or with the top corners."""
from __future__ import annotations

from functools import lru_cache

from . import nxn
from .cube import parse_moves, typed_moves
from .oh_cases import TURNS, _homes, cube_done, held, pair_done, play, top_done

GOALS = ("solved", "top", "f2l", "pair", "cmll", "blocks")
ROUX = ("cmll", "blocks")                              # the cube is held by its two blocks, not by its centres
PACK = "own"
ALGS, LONG = 20, 500                                   # algs of a case, letters in one

# every turn as turns of the outer sides and a turn of the whole cube after them
_WIDE = {"r": ("L", "x"), "l": ("R", "x'"), "u": ("D", "y"), "d": ("U", "y'"), "f": ("B", "z"), "b": ("F", "z'")}
_SLICE = {"M": ("R", "L'", "x'"), "E": ("U", "D'", "y'"), "S": ("F'", "B", "z")}
# what comes to each side when the whole cube turns
_ROUND = {"x": {"U": "F", "B": "U", "D": "B", "F": "D"}, "y": {"L": "F", "B": "L", "R": "B", "F": "R"}, "z": {"R": "U", "D": "R", "L": "D", "U": "L"}}
_TIMES, _END = {"": 1, "2": 2, "'": 3}, ("", "", "2", "'")


def plain(moves: str) -> str:
    """The same position with turns of the outer sides only, held with the centres at home."""
    at, out = {s: s for s in "URFDLB"}, []
    for t in parse_moves(moves):
        for _ in range(_TIMES[t[1:]]):
            for p in (*_WIDE[t[0]],) if t[0] in _WIDE else _SLICE[t[0]] if t[0] in _SLICE else (t[0],):
                n = _TIMES[p[1:]]
                if p[0] in "xyz":
                    for _ in range(n):
                        at = {**at, **{to: at[here] for to, here in _ROUND[p[0]].items()}}
                else:
                    out.append((at[p[0]], n))
    short: list = []
    for side, n in out:
        if short and short[-1][0] == side:
            n += short.pop()[1]
        elif len(short) > 1 and short[-2][0] == side and {side, short[-1][0]} in ({"U", "D"}, {"R", "L"}, {"F", "B"}):
            n += short.pop(-2)[1]
        if n % 4:
            short.append((side, n % 4))
    done = " ".join(s + _END[n] for s, n in short)
    if play(done) != held(play(moves)):
        raise ValueError("The app cannot read these moves.")
    return done


def undone(moves: str) -> str:
    """The position from which these moves, done with yellow on top and green in front, lead to a solved cube."""
    back = nxn.invert(" ".join(parse_moves(moves)), 3)
    for r in ("", *nxn.rotations()):
        whole = f"{r} {back}".strip()
        if play(whole)[4::9] == nxn.solved(3)[4::9]:
            return plain(whole)
    raise ValueError("The app cannot read these moves.")


def _free(moves: str, holds=("",)) -> str | None:
    """These moves from a cube whose middle slice was turned first, so that the centres end at home. For Roux, where that slice may be anything."""
    for r in holds:
        for m in ("", "M", "M2", "M'"):
            whole = " ".join(x for x in (m, r, moves) if x)
            if play(whole)[4::9] == nxn.solved(3)[4::9]:
                return plain(whole)
    return None


def _places(want) -> tuple:
    return tuple(i for i, (p, _) in enumerate(nxn.places(3)) if want(*(c // 2 for c in p)))


@lru_cache(None)
def _parts() -> dict:
    """The stickers each goal needs at home. In a place x goes to the right, y up and z to the front."""
    blocks = _places(lambda x, y, z: x and y <= 0)
    return {"blocks": blocks, "corners": _places(lambda x, y, z: y == 1 and x and z),
            "pair": _places(lambda x, y, z: (x, y, z).count(0) == 2 or y == -1 and not (x and z) or x == 1 and z == 1 and y <= 0)}


def _home(state: str, part: str) -> bool:
    home = nxn.solved(3)
    return all(state[i] == home[i] for i in _parts()[part])


TESTS = {"solved": cube_done, "top": top_done, "f2l": pair_done, "pair": lambda s: _home(held(s), "pair"),
         "blocks": lambda s: _home(s, "blocks"), "cmll": lambda s: _home(s, "blocks") and _home(s, "corners")}


def _hold(goal: str, state: str) -> str | None:
    """The turn of the whole cube that brings it back to yellow on top and green in front, or for Roux to where the blocks belong."""
    if goal not in ROUX:
        return _homes()[state[4::9]]
    return next((r for r in ("", *nxn.rotations()) if _home(play(r, state) if r else state, "blocks")), None)


def _fits(goal: str, state: str, alg: str) -> tuple[str, str] | None:
    """The turn of the top before this alg and what comes after it, or None when it does not do the case."""
    for before in TURNS:
        s = play(f"{before} {alg}".strip(), state)
        back = _hold(goal, s)
        if back is None:
            continue
        up = play(back, s) if back else s
        for after in TURNS if goal in ("solved", "cmll") else ("",):
            if TESTS[goal](play(after, up) if after else up):
                return before, f"{back} {after}" if after and back and s[4] != "Y" else after
    return None


@lru_cache(4000)
def made(setup: str, goal: str, algs: tuple) -> tuple[str, list, bool]:
    """(setup in turns of the outer sides, the algs with what each needs, whether the first two layers are done). ValueError says what is wrong."""
    if goal not in GOALS:
        raise ValueError("Choose what an alg has to leave done.")
    lines = list(dict.fromkeys(typed_moves(a) for a in algs if a.strip()))
    if not lines:
        raise ValueError("Type at least one alg.")
    if len(lines) > ALGS or any(len(a) > LONG for a in lines):
        raise ValueError(f"A case has up to {ALGS} algs of up to {LONG} letters.")
    for a in lines:
        if not any(m[0] not in "xyz" for m in a.split()):
            raise ValueError("An alg has to turn something.")
    typed = typed_moves(setup)
    if goal in ROUX:
        setup = (_free(typed) or plain(typed)) if typed else _free(nxn.invert(" ".join(parse_moves(lines[0])), 3), ("", *nxn.rotations()))
    else:
        setup = plain(typed) if typed else undone(lines[0])
    state = play(setup)
    if _fits(goal, state, ""):
        raise ValueError("Before the first move, this is already done. Check the setup and what an alg has to leave done.")
    out = []
    for a in lines:
        found = _fits(goal, state, a)
        if not found:
            raise ValueError(f"This alg does not do the case: {a}")
        out.append({"alg": a, "turn": found[0], "last": found[1], "moves": sum(m[0] not in "xyz" for m in a.split()), "shortest": False, "from": "own"})
    return setup, out, pair_done(state) or goal == "cmll" and _home(state, "blocks")


def case_of(cid: str, name: str, group: str, setup: str, goal: str, clue: str, algs: list) -> dict:
    """A case in the shape the packs have."""
    at, lines, flat = made(setup, goal, tuple(algs))
    return {"id": cid, "set": PACK, "group": group, "name": name, "clue": clue, "odds": None, "setup": at, "typed": setup, "algs": [dict(a) for a in lines], "goal": goal, "flat": flat}


def check(c: dict, alg: str) -> dict | None:
    """What another alg needs to do this case, or None when it does not do it."""
    moves = parse_moves(alg)
    if not any(m[0] not in "xyz" for m in moves):
        return None
    found = _fits(c["goal"], play(c["setup"]), " ".join(moves))
    return found and {"turn": found[0], "last": found[1], "moves": sum(m[0] not in "xyz" for m in moves)}


def drill(c: dict, rng) -> dict:
    """A scramble for a solved cube that brings the case. With the first two layers done, the top may be turned any way."""
    lines = [c["setup"]]
    if c["goal"] in ("top", "f2l", "pair"):                     # the pieces that do not count lie differently from time to time
        lines += [undone(f"{a['turn']} {a['alg']}") for a in c["algs"]]
    first = c["algs"][0]
    good = [x for x in lines if _fits(c["goal"], play(x), f"{first['turn']} {first['alg']}".strip()) == ("", first["last"])]
    return {"scramble": plain(f"{rng.choice(good or lines[:1])} {rng.choice(TURNS) if c['flat'] else ''}")}


def says(c: dict, colours: set, colour: str, size: int) -> bool:
    """Whether a sticker counts for the case: the others are grey in the picture."""
    if size < 2 or c["goal"] == "solved":
        return True
    if c["goal"] in ROUX:                                 # red or orange is in every piece of the blocks
        return "Y" not in colours and bool(colours & {"R", "O"}) or c["goal"] == "cmll" and size == 3
    if c["goal"] == "pair":
        return "Y" not in colours and (colours >= {"G", "O"} or size == 2 and "W" in colours)
    if "Y" not in colours:
        return True
    return c["goal"] == "top" and colour == "Y"
