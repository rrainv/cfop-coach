"""Case-targeted scrambles built from the verified dataset. Every scramble is checked by the simulator
before it is returned: applying the stated solution must solve the cube (OLL: up to the LL permutation)."""
from __future__ import annotations

import json
import random
from pathlib import Path

from .cube import Cube, parse_moves
from .pll import _conj, verify_f2l_alg

from .paths import bundle_root

DATA = bundle_root() / "data" / "cfop_dataset.json"
AUF = ["", "U", "U2", "U'"]
_cache: dict | None = None


def dataset() -> dict:
    global _cache
    if _cache is None:
        _cache = json.loads(DATA.read_text("utf-8"))
    return _cache


def case_of(stage: str, cid) -> dict:
    return next(c for c in dataset()["stages"][stage] if str(c["id"]) == str(cid))


def inverse(moves: str) -> str:
    out = []
    for t in reversed(parse_moves(moves)):
        out.append(t if t.endswith("2") else (t[:-1] if t.endswith("'") else t + "'"))
    return " ".join(out)


def _plain(alg: str) -> str | None:
    """Rotation-free version of an alg (trailing rotations dropped), or None if it has any other rotation."""
    t = parse_moves(alg)
    while t and t[-1][0] in "xyz":
        t.pop()
    return None if any(x[0] in "xyz" for x in t) else " ".join(t)


# a wide turn or a slice as outer turns and a turn of the whole cube
_OUTER = {"r": "L x", "l": "R x'", "u": "D y", "d": "U y'", "f": "B z", "b": "F z'", "M": "R L' x'", "E": "U D' y'", "S": "F' B z"}
_ROLL = {"x": "UBDF", "y": "FLBR", "z": "URDL"}                    # where each side goes with a turn of the whole cube


def held_still(alg: str) -> str:
    """The same alg with outer turns only, so the cube is never tilted on the way."""
    at, out = {f: f for f in "URFDLB"}, []                         # at: which side of the start is now at this place
    for t in parse_moves(alg):
        for _ in range({"": 1, "2": 2, "'": 3}[t[1:]]):
            for m in _OUTER.get(t[0], t[0]).split():
                if m[0] in _ROLL:
                    ring = _ROLL[m[0]] if len(m) == 1 else _ROLL[m[0]][::-1]
                    at = {**at, **{ring[(i + 1) % 4]: at[ring[i]] for i in range(4)}}
                else:
                    out.append(at[m[0]] + m[1:])
    done: list[tuple[str, int]] = []
    for m in out:
        n = 3 if m.endswith("'") else 1
        if done and done[-1][0] == m[0]:
            n = (n + done.pop()[1]) % 4
        if n:
            done.append((m[0], n))
    return " ".join(f + ("", "", "2", "'")[n] for f, n in done)


def _level(alg: str) -> bool:
    """Yellow is still on top afterwards. Otherwise a turn of the top in front of the alg would be one of another side."""
    return any(p == (0, 1, 0) and c == "Y" for p, _, c in Cube.solved().apply(alg).stickers)


def pick_alg(case: dict, rng: random.Random) -> str:
    ok = [p for p in (_plain(a["alg"]) for a in case["algs"]) if p and _level(p)]
    return rng.choice(ok or [held_still(a["alg"]) for a in case["algs"]])


def _u(k: str) -> str:   # inverse of an AUF label
    return inverse(k) if k else ""


def oll_scramble(case_id, rng: random.Random | None = None) -> dict:
    rng = rng or random.Random()
    alg, auf = pick_alg(case_of("oll", case_id), rng), rng.choice(AUF)
    scr = f"{inverse(alg)} {auf}".strip()
    sol = f"{_u(auf)} {alg}".strip()
    assert Cube.solved().apply(scr).apply(sol).u_layer_solved_below()
    return {"scramble": scr, "solution": sol, "stage": "oll", "case": str(case_id)}


def pll_scramble(case_id, rng: random.Random | None = None) -> dict:
    rng = rng or random.Random()
    alg, pre, post = pick_alg(case_of("pll", case_id), rng), rng.choice(AUF), rng.choice(AUF)
    scr = f"{post} {inverse(alg)} {pre}".strip()
    sol = f"{_u(pre)} {alg} {_u(post)}".strip()
    assert Cube.solved().apply(scr).apply(sol).is_solved()
    return {"scramble": scr, "solution": sol, "stage": "pll", "case": str(case_id)}


def ll_scramble(oll_id, pll_id, rng: random.Random | None = None) -> dict:
    """Last-layer scramble with OLL case ``oll_id`` whose permutation is built from PLL case ``pll_id``."""
    rng = rng or random.Random()
    o, p = oll_scramble(oll_id, rng), pll_scramble(pll_id, rng)
    scr = f"{inverse(p['solution'])} {inverse(o['solution'])}"
    sol = f"{o['solution']} {p['solution']}"
    assert Cube.solved().apply(scr).apply(sol).is_solved()
    after_oll = Cube.solved().apply(scr).apply(o["solution"])
    assert after_oll.u_layer_solved_below()
    return {"scramble": " ".join(scr.split()), "solution": " ".join(sol.split()), "stage": "ll",
            "oll": str(oll_id), "pll": str(pll_id)}


_Y_MAPS = []
for _s in range(4):
    ring = "FRBL"
    m = {ring[i]: ring[(i + _s) % 4] for i in range(4)}
    m.update({k.lower(): v.lower() for k, v in list(m.items())})
    _Y_MAPS.append(m)

_SLICE = [("M", "M"), ("M", "S"), ("M", "M'"), ("M", "S'")]


def _flip(tok: str) -> str:
    return tok[:-1] if tok.endswith("'") else tok + "'"


def _relabel(alg: str, mp: dict, mrule: str = "M", srule: str = "S") -> str:
    out = []
    for t in parse_moves(alg):
        base, mod = t[0], t[1:]
        if base in "MS":
            r = mrule if base == "M" else srule
            nb, inv = r[0], r.endswith("'")
            tok = nb + mod
            out.append(_flip(tok) if inv and mod != "2" else tok)
        else:
            out.append(mp.get(base, base) + mod)
    return " ".join(out)


def _relabelings(alg: str):
    for m in _Y_MAPS:
        for mr in ("M", "S", "M'", "S'"):
            for sr in ("M", "S", "M'", "S'"):
                yield _relabel(alg, m, mr, sr)


def f2l_scramble(case_id, rng: random.Random | None = None, turn: int | None = None) -> dict:
    rng = rng or random.Random()
    case = case_of("f2l", case_id)
    k = rng.randrange(4) if turn is None else turn % 4
    target = _conj(case["setup"], k)
    scr = next(c for c in _relabelings(case["setup"])
               if sorted(Cube.solved().apply(c).stickers) == sorted(target.stickers))
    auf = rng.choice(AUF)
    scr = f"{scr} {auf}".strip()
    state = Cube.solved().apply(scr)
    ok = any(_solves(state, a["alg"]) for a in case["algs"])
    assert ok, "no catalogue alg solves this F2L scramble"
    first = AUF[-AUF.index(auf) % 4]                         # the turn of the top that brings the picture of the case back
    return {"scramble": scr, "stage": "f2l", "case": str(case_id), "slot_rot": k, "first": first}


def _solves(state: Cube, alg: str) -> bool:
    toks = parse_moves(alg)
    for pre in AUF:
        for conj in range(4):
            c = state.apply(("y " * conj + pre).split()) if (conj or pre) else state
            if c.apply(toks).f2l_solved():
                return True
    return False


def weighted_case(stage: str, rng: random.Random) -> str:
    cs = dataset()["stages"][stage]
    w = [c.get("weight", 1) for c in cs]
    return str(rng.choices(cs, weights=w)[0]["id"])
