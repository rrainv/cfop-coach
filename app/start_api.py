"""The addresses of the exercises in the 3x3 lessons (pipeline/start_tasks.py). Nothing is stored.

Wiring in app.main: ``app.include_router(start_api.router)`` before the "/" mount."""
from __future__ import annotations

import random

from fastapi import APIRouter, Body, HTTPException

from pipeline import start_tasks

router = APIRouter()


@router.get("/api/start/task")
def task(kind: str):
    if kind not in start_tasks.KINDS:
        raise HTTPException(404, "no such exercise")
    return start_tasks.make(kind, random.Random())


@router.post("/api/start/task")
def answer(body: dict = Body(...)):
    try:
        return start_tasks.check(str(body.get("kind") or ""), str(body.get("setup") or ""), str(body.get("text") or ""), str(body.get("want") or ""))
    except ValueError as e:
        raise HTTPException(422, str(e))
