"""Roux exercises that the app checks: the two blocks and the three parts of the last six edges."""
from __future__ import annotations

import random

from . import roux

KINDS = ("fb", "sb", "eo", "lr", "l4")
GOAL = {"eo": "eo", "lr": "lr", "l4": "solved"}
LATE = "No way was found in time."


def make(kind: str, rng: random.Random) -> dict:
    """{kind, setup}: the moves to do on a solved cube, yellow on top and green in front."""
    if kind == "fb":
        return {"kind": kind, "setup": roux.scramble(rng)}
    if kind == "sb":
        while True:
            out: list = []
            while len(out) < 30:
                m = rng.choice(roux.SB_MOVES)
                if not out or m[0] != out[-1][0]:
                    out.append(m)
            setup = " ".join(out)
            if not roux.built(roux.play(setup), "R"):
                return {"kind": kind, "setup": setup}
    return {"kind": kind, "setup": roux.setup_of(roux.random_state(kind, rng))}


def _best(kind: str, setup: str, neutral: bool) -> list:
    if kind == "fb":
        return roux.first_block(setup, neutral, want=4)
    if kind == "sb":
        return roux.second_block(setup, want=4)
    return [{"alg": a, "moves": len(a.split()), "hold": ""} for a in roux.ways(roux.lse_state(setup), GOAL[kind], 4)]


def _last(kind: str, state: str) -> tuple:
    """(done, what is wrong) for a step of the last six edges."""
    back = roux.both_home(state)
    if back is None:
        return False, "A block is broken now. In this step only M and U are needed."
    try:
        at = roux.read(roux.play(back, state))
    except ValueError:
        return False, "The top corners are not solved any more. In this step only M and U are needed."
    if roux.done(GOAL[kind], at):
        return True, ""
    return False, {"eo": "Not every edge shows white or yellow on top or underneath, with a white or yellow centre there.",
                   "lr": "The left and right edges are not both in place with the other edges still turned well.",
                   "l4": "The cube is not solved yet."}[kind]


def check(kind: str, setup: str, text: str, neutral: bool = False) -> dict:
    """{ok, moves, why, note, best}. Without moves it only shows the shortest ways."""
    setup = roux.clean(setup)
    best = _best(kind, setup, neutral)
    out = {"ok": False, "moves": None, "why": "" if best else LATE, "note": "", "best": best}
    if not text:
        return out
    text = roux.clean(text)
    out["moves"], state = roux.count(text), roux.play(f"{setup} {text}")
    if kind == "fb":
        out["ok"] = roux.fb_done(state, neutral)
        if not out["ok"]:
            out["why"] = ("There is no finished block on the left at the bottom. Write the turns of the whole cube too." if neutral
                          else "The block with red on the left and white underneath is not finished at the bottom left.")
    elif kind == "sb":
        out["ok"] = roux.both_home(state) is not None
        if not out["ok"]:
            out["why"] = "Both blocks have to be finished at the end, and one of them is not."
        elif any(m[0] not in "RrUMxyz" for m in text.split()):
            out["note"] = "You used other turns than R, r, U and M. It works here, but it is harder to keep the first block that way."
    else:
        out["ok"], out["why"] = _last(kind, state)
    if not out["ok"]:
        out["best"] = None
    return out
