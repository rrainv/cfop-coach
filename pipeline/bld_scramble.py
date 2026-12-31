"""3BLD scrambles that meet training conditions (parity, number of targets, cycle breaks, flips, twists, one piece type).
States are sampled at random and rejected until the memo fits; only the accepted state is handed to the solver."""
from __future__ import annotations

import random
import time

from . import randstate, two_phase
from .bld import Memo, bld_cube, memo_for
from .cross import random_scramble
from .cube import Cube

RANGES = ("edge_targets", "corner_targets", "edge_breaks", "corner_breaks", "flips", "twists")
WHITE_TOP = {"U": "W", "R": "R", "F": "G", "D": "Y", "L": "O", "B": "B"}       # face letter -> colour as a solver holds it


def measure(m: Memo) -> dict:
    return {"edge_targets": len(m.edges), "corner_targets": len(m.corners), "edge_breaks": max(0, len(m.edge_cycles) - 1),
            "corner_breaks": max(0, len(m.corner_cycles) - 1), "flips": len(m.edge_flips), "twists": len(m.corner_twists),
            "parity": m.parity}


def matches(values: dict, want: dict) -> bool:
    if want.get("parity") in ("yes", "no") and values["parity"] != (want["parity"] == "yes"):
        return False
    return all(want.get(f"{k}_min", 0) <= values[k] <= want.get(f"{k}_max", 99) for k in RANGES)


def conditioned(want: dict, top: str = "W", front: str = "G", buffers: dict | None = None,
                seconds: float = 6.0, rng: random.Random | None = None) -> dict:
    rng = rng or random.Random()
    pieces = want.get("pieces", "all")
    use_solver = randstate.ready()
    if pieces != "all" and not use_solver:
        raise ValueError("Corners-only and edges-only need the file scramble_tables.xz, which is missing.")
    stop = time.monotonic() + seconds
    while time.monotonic() < stop:
        if use_solver:
            state = two_phase.random_position(pieces, rng)
            cube = Cube.from_facelets(state, WHITE_TOP)
        else:
            scramble = random_scramble(rng, 25)
            cube = bld_cube(scramble, top, front)
        m = memo_for(cube, top, front, buffers=buffers)
        if not matches(measure(m), want):
            continue
        if use_solver:
            scramble = randstate.scramble_for(state)
        return {"scramble": scramble, "random_state": use_solver, "values": measure(m)}
    raise ValueError("No scramble matched in time. Loosen a condition and try again.")
