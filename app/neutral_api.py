"""Addresses of the course in colour neutrality and of crosses on any colour (pipeline/neutral.py).

Wiring in app.main: ``app.include_router(neutral_api.router)`` before the "/" mount."""
from __future__ import annotations

import json
import random
from statistics import median

from fastapi import APIRouter, Body, HTTPException

from pipeline import neutral

router = APIRouter(prefix="/api/neutral")
LATELY = 12                                            # solves in "your usual time"


@router.get("/task")
def task(kind: str, colours: str = ""):
    if kind not in neutral.KINDS:
        raise HTTPException(404, "no such exercise")
    return neutral.make(kind, random.Random(), colours)


@router.post("/task")
def answer(body: dict = Body(...)):
    try:
        return neutral.check(*(str(body.get(k) or "") for k in ("kind", "colour", "setup", "text")))
    except ValueError as e:
        raise HTTPException(422, str(e))


@router.get("/scramble")
def scramble(mode: str = "any", colours: str = "", n: int = 4):
    try:
        return neutral.trainer(random.Random(), mode, colours, n)
    except ValueError as e:
        raise HTTPException(422, str(e))


@router.get("/times")
def times():
    """Your usual cross time for each colour, from the solves of the cross trainer. "best": the best of your colours."""
    from . import main
    got: dict[str, list[int]] = {k: [] for k in (*neutral.ALL, "best")}
    for r in main.con.execute("SELECT time_ms,penalty,extra FROM solves WHERE event='cross' AND penalty!='DNF' ORDER BY id DESC LIMIT 2000"):
        x = json.loads(r["extra"] or "{}")
        if x.get("plus1"):                                  # with a pair it is no cross time
            continue
        key = "best" if x.get("mode") == "best" else x.get("colour") or {"D": "white", "U": "yellow"}.get(x.get("face"))
        if key in got and len(got[key]) < LATELY:
            got[key].append(r["time_ms"] + (2000 if r["penalty"] == "+2" else 0))
    return {k: {"solves": len(v), "usual": round(median(v)) if v else None} for k, v in got.items()}
