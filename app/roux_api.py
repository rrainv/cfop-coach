"""The addresses of the Roux page: exercises and the look-up for the last six edges. Nothing is stored.

Wiring in app.main: ``app.include_router(roux_api.router)`` before the "/" mount."""
from __future__ import annotations

import random

from fastapi import APIRouter, Body, HTTPException

from pipeline import roux, roux_tasks

router = APIRouter()


def _kind(kind) -> str:
    if kind not in roux_tasks.KINDS:
        raise HTTPException(404, "no such exercise")
    return kind


@router.get("/api/roux/task")
def task(kind: str):
    return roux_tasks.make(_kind(kind), random.Random())


@router.post("/api/roux/task")
def answer(body: dict = Body(...)):
    kind = _kind(body.get("kind"))
    try:
        return roux_tasks.check(kind, str(body.get("setup") or ""), str(body.get("text") or ""), bool(body.get("neutral")))
    except ValueError as e:
        raise HTTPException(422, str(e))


@router.post("/api/roux/lse")
def lookup(body: dict = Body(...)):
    """The shortest ways to finish the last six edges, from a scramble or from colours tapped in."""
    try:
        if isinstance(body.get("stickers"), dict):
            at = roux.from_stickers({str(k): str(v) for k, v in body["stickers"].items()})
        else:
            text = roux.clean(body.get("scramble"))
            if not text:
                raise ValueError("Type a scramble first.")
            at = roux.lse_state(text)
        setup = roux.setup_of(at)
        return {"setup": setup, "state": roux.play(setup), "bad": roux.bad_edges(at), "ways": roux.ways(at),
                "steps": roux.by_steps(at)}
    except ValueError as e:
        raise HTTPException(422, str(e))
