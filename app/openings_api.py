"""The start of a 3x3 solve: the EOLine and EOCross trainer, the inspection planner and the two-pair search.
Nothing is stored and the database is not touched, so a long search holds nobody else up.

Wiring in app.main: ``app.include_router(openings_api.router)`` before the "/" mount."""
from __future__ import annotations

import random
import re
import threading
import time

from fastapi import APIRouter, Body, HTTPException

from pipeline import eo, inspect_own, openings, xxcross
from pipeline.cube import Cube, parse_moves

router = APIRouter()
_MOVES = re.compile(r"(?:[RUFLDB](?:2'|2|')?|\s)*")
_newest = [0]                       # a new two-pair search ends the one before it


def _moves(text, what: str = "a scramble") -> str:
    text = str(text or "").replace("’", "'").strip()
    if len(text) > 600 or not _MOVES.fullmatch(text):
        raise HTTPException(422, f"That is not {what}. Use R, U, F, L, D and B, with ' or 2.")
    return text


def _colour(color: str) -> str:
    if color not in ("white", "yellow"):
        raise HTTPException(422, "color is white or yellow")
    return color


def _kind(kind) -> str:
    if kind not in ("line", "cross"):
        raise HTTPException(422, "kind is line or cross")
    return kind


def _picture(cube: Cube) -> dict:
    places = eo.bad_places(cube)
    return {"net": cube.net(), "squares": eo.squares(places), "bad": len(places)}


@router.get("/api/eo/task")
def task(color: str = "white"):
    color = _colour(color)
    scramble = openings.scramble(random.Random())
    threading.Thread(target=eo.warm, daemon=True).start()      # so the first answer is ready when it is asked for
    return {"scramble": scramble, "color": color, "hold": openings.hold(color), **_picture(eo.held(scramble, color))}


@router.post("/api/eo/check")
def check(body: dict = Body(...)):
    kind, color = _kind(body.get("kind")), _colour(body.get("color"))
    scramble, text = _moves(body.get("scramble")), _moves(body.get("moves"), "moves this trainer reads")
    typed = parse_moves(text)
    cube = eo.held(scramble, color).apply(typed)
    return {"moves": len(typed), **eo.done(cube, kind), **_picture(cube)}


@router.get("/api/eo/solve")
def shortest(scramble: str, color: str = "white", kind: str = "line"):
    cube = eo.held(_moves(scramble), _colour(color))
    began = time.monotonic()
    result = eo.solve_line(cube) if _kind(kind) == "line" else eo.solve_cross(cube)
    return {**result, "seconds": round(time.monotonic() - began, 2)}


@router.get("/api/eo/lesson")
def lesson():
    return openings.LESSON


@router.get("/api/inspect/task")
def inspect(color: str = "white", n: int = 5):
    if not 3 <= n <= 7:
        raise HTTPException(422, "n is 3 to 7")
    return openings.inspection(random.Random(), _colour(color), n)


@router.get("/api/inspect/own")
def own(color: str = "white", level: str = "one", n: int = 5):
    if level not in inspect_own.LEVELS or not 3 <= n <= 7:
        raise HTTPException(422, f"level is one of {', '.join(inspect_own.LEVELS)}, n is 3 to 7")
    return inspect_own.task(random.Random(), _colour(color), level, n)


@router.post("/api/inspect/own")
def own_check(body: dict = Body(...)):
    """Your plan for a scramble: {"scramble", "color", "moves", "edges": [colours], "ask": [colours]}."""
    color, lists = _colour(body.get("color")), [body.get("edges"), body.get("ask")]
    if not all(isinstance(x, list) and len(x) <= 4 and all(isinstance(p, list) and all(isinstance(c, str) for c in p) for p in x) for x in lists) or not lists[0]:
        raise HTTPException(422, "edges and ask are lists of pieces, each a list of colours")
    moves = parse_moves(_moves(body.get("moves"), "a plan this trainer reads"))
    try:
        return inspect_own.judge(_moves(body.get("scramble")), color, moves, *lists, random.Random())
    except ValueError as e:
        raise HTTPException(422, str(e))


@router.get("/api/tools/xxcross")
def two_pairs(scramble: str, color: str = "white", held: str = "W", seconds: int = 10):
    """The shortest cross with two pairs. ``held`` as for /api/tools/pairs: W a normal scramble, Y a Cross page scramble."""
    moves, color = _moves(scramble), _colour(color)
    if not 1 <= seconds <= 60:
        raise HTTPException(422, "seconds is 1 to 60")
    cube = (Cube.solved().apply("z2") if held == "W" else Cube.solved()).apply(moves)
    if color == "white":
        hold = "Rotate z2 (white on the bottom, green front)" if held == "W" else "Yellow on top, green in front"
    else:
        hold = "Hold as scrambled (yellow on the bottom)" if held == "W" else "Turn it over with z2 (yellow on the bottom, green front)"
    _newest[0] += 1
    mine = _newest[0]
    found = xxcross.solve(cube, "D" if color == "white" else "U", seconds=seconds, stop=lambda: mine != _newest[0])
    return {**found, "seconds": seconds, "hold": hold}
