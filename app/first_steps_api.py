"""The solver for the first steps of a 3x3 solve (pipeline/first_steps.py). Nothing is stored and the database is not
touched, so a search holds nobody else up.

Wiring in app.main: ``app.include_router(first_steps_api.router)`` before the "/" mount."""
from __future__ import annotations

import random
import threading

from fastapi import APIRouter, Body, HTTPException

from pipeline import cross, eo, first_steps, solve_split

router = APIRouter()
SECONDS = 2.0                       # a search answers within about this, with what it has found
_newest = [0]                       # a new pair search ends the one before it


def _read(body: dict, key: str, what: str, most: int) -> list[str]:
    text = body.get(key) or ""
    if not isinstance(text, str):
        raise HTTPException(422, f"The {what} must be text.")
    if len(text) > most:
        raise HTTPException(422, f"The {what} is too long.")
    try:
        return solve_split.read(text, what)
    except solve_split.BadInput as e:
        raise HTTPException(422, str(e))


def _scramble(body: dict) -> list[str]:
    moves = _read(body, "scramble", "scramble", 600)
    if not moves:
        raise HTTPException(422, "Type the scramble first.")
    if len(moves) > 100:
        raise HTTPException(422, "The scramble is too long: 100 moves at most.")
    return moves


def _colour(body: dict) -> str:
    colour = body.get("color") or "white"
    if colour not in first_steps.COLOURS:
        raise HTTPException(422, "The colour is white, yellow, green, blue, red or orange.")
    return colour


@router.get("/api/first/scramble")
def new_scramble():
    first_steps.warm_behind()                                   # so the first answer is ready when it is asked for
    threading.Thread(target=eo.warm, daemon=True).start()
    return {"scramble": cross.random_scramble(random.Random())}


@router.post("/api/first/pairs")
def pairs(body: dict = Body(...)):
    """Where the solve stands, and from there the ways for every open pair; before the cross, the ways to the cross."""
    scramble, done, colour = _scramble(body), _read(body, "moves", "list of moves", 2000), _colour(body)
    cube = first_steps.start_cube(scramble, done)
    crossed, inside = first_steps.progress(cube, colour)
    out = {"setup": " ".join(["z2", *scramble, *done]), "net": cube.net(), "turns": solve_split.turns(done),
           "crossed": crossed, "done": inside}
    _newest[0] += 1
    mine = _newest[0]
    if not crossed:
        return {**out, "cross": first_steps.cross_ways(cube, colour)}
    return {**out, **first_steps.pair_ways(cube, colour, SECONDS, lambda: mine != _newest[0])}


@router.post("/api/first/eocross")
def eo_cross(body: dict = Body(...)):
    scramble, colour = _scramble(body), _colour(body)
    return {"setup": " ".join(["z2", *scramble]), **first_steps.eo_cross(" ".join(scramble), colour, SECONDS)}


@router.post("/api/first/roux")
def roux_blocks(body: dict = Body(...)):
    scramble, done, colour = _scramble(body), _read(body, "moves", "list of moves", 2000), _colour(body)
    left = body.get("left") or None
    if left is not None and left not in first_steps.COLOURS:
        raise HTTPException(422, "The left side is one of the six colours.")
    try:
        found = first_steps.roux_blocks(" ".join(scramble + done), colour, left, SECONDS)
    except ValueError as e:
        raise HTTPException(422, str(e))
    cube = first_steps.start_cube(scramble, done)
    return {"setup": " ".join(["z2", *scramble, *done]), "net": cube.net(), **found}
