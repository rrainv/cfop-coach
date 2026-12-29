"""The addresses of the inspection trainers of the Pyraminx and the 2x2. Nothing is stored.

Wiring in app.main: ``app.include_router(inspect_api.router)`` before the "/" mount."""
from __future__ import annotations

from fastapi import APIRouter, Body, HTTPException

from pipeline import inspect_short as ins

router = APIRouter()


@router.post("/api/inspect/{event}")
def analyse(event: str, body: dict = Body(...)):
    """{method, scramble?, text?, algs?: {case: alg}, known?: [case]}. Without a scramble a new one is made."""
    method, algs, known = str(body.get("method") or ""), body.get("algs") or {}, body.get("known")
    if method not in ins.METHODS.get(event, ()):
        raise HTTPException(404, "no such trainer")
    scramble, text = str(body.get("scramble") or ""), str(body.get("text") or "")
    if len(scramble) > 200 or len(text) > 200 or not isinstance(algs, dict) or known is not None and not isinstance(known, list):
        raise HTTPException(422, "check what was sent")
    try:
        return ins.analyse(event, method, scramble, text, {str(k): str(v)[:200] for k, v in algs.items()}, known)
    except ins.Problem as e:
        raise HTTPException(422, str(e))
    except ValueError:
        raise HTTPException(422, "that scramble has a move the puzzle does not have")
