"""My solve, step by step: one typed solve split into its CFOP steps. Nothing is stored.

app.main is imported inside the functions, because app.main includes this router."""
from __future__ import annotations

from fastapi import APIRouter, Body, HTTPException

from pipeline import solve_split

router = APIRouter()
LONGEST = 4000                                                               # characters of typed text


def _chosen(stage: str, cid: str) -> str:
    """The alg you use for this case: the one you picked, else the first listed."""
    from app import main
    algs = [a["alg"] for a in main.CASES[f"{stage}:{cid}"]["algs"]]
    row = main.con.execute("SELECT * FROM case_state WHERE stage=? AND case_id=?", (stage, cid)).fetchone()
    state = main.row_to_state(row) if row else {}
    algs += state.get("custom_algs") or []
    return algs[min(state.get("active_alg") or 0, len(algs) - 1)]


@router.post("/api/my-solve")
def my_solve(body: dict = Body(...)):
    from app import main
    scramble, solution = body.get("scramble"), body.get("solution")
    if not isinstance(scramble, str) or not isinstance(solution, str):
        raise HTTPException(422, "Type the scramble and the moves of your solve.")
    if len(scramble) > LONGEST or len(solution) > LONGEST:
        raise HTTPException(422, "That is too long.")
    try:
        return solve_split.split(scramble, solution, main.DATA["stages"], _chosen)
    except solve_split.BadInput as e:
        raise HTTPException(422, str(e))
