"""3BLD scrambles that meet training conditions (parity, number of targets, cycle breaks, flips, twists, one piece type).
States are sampled at random and rejected until the memo fits; only the accepted state is handed to the solver."""
from __future__ import annotations

import random
import time

from . import randstate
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


def _sample_state(pieces: str) -> str:
    cubie, _ = randstate._load()
    cc, solved = cubie.CubieCube(), cubie.CubieCube()
    cc.randomize()
    if pieces == "corners":
        cc.ep, cc.eo = list(solved.ep), list(solved.eo)
    elif pieces == "edges":
        cc.cp, cc.co = list(solved.cp), list(solved.co)
    if pieces != "all" and cc.corner_parity() != cc.edge_parity():
        arr = cc.cp if pieces == "corners" else cc.ep                      # keep the cube solvable
        arr[0], arr[1] = arr[1], arr[0]
    return cc.to_facelet_cube().to_string()


def conditioned(want: dict, top: str = "W", front: str = "G", buffers: dict | None = None,
                seconds: float = 6.0, rng: random.Random | None = None) -> dict:
    rng = rng or random.Random()
    pieces = want.get("pieces", "all")
    use_solver = randstate.ready()
    if pieces != "all" and not use_solver:
        raise ValueError("Corners-only and edges-only need the random-state tables, which are still being built.")
    stop = time.monotonic() + seconds
    while time.monotonic() < stop:
        if use_solver:
            state = _sample_state(pieces)
            cube = Cube.from_facelets(state, WHITE_TOP)
        else:
            scramble = random_scramble(rng, 25)
            cube = bld_cube(scramble, top, front)
        m = memo_for(cube, top, front, buffers=buffers)
        if not matches(measure(m), want):
            continue
        if use_solver:
            _, solver = randstate._load()
            sol = solver.solve(state, 21, 2)
            scramble = randstate._invert(sol[:sol.index("(")].strip())
        return {"scramble": scramble, "random_state": use_solver, "values": measure(m)}
    raise ValueError("No scramble matched in time. Loosen a condition and try again.")
