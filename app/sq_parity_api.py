"""The address of the Square-1 parity page: the shapes, their marks and both ways (pipeline/sq1_parity.py)."""
from __future__ import annotations

from fastapi import APIRouter

from pipeline import sq1_parity

router = APIRouter()


@router.get("/api/sq/parity")
def parity():
    return sq1_parity.load()
