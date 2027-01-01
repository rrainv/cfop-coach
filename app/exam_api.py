"""The set exam: every case of a set once, in random order, on the clock (web/exam.js).

What was slow or went wrong comes back in the reviews of today, the rest counts as a good review. A case you have not started
stays that way: an exam never starts one for you. app.main is imported inside the functions, because app.main includes this router."""
from __future__ import annotations

from fastapi import APIRouter, Body, HTTPException

from app.met_api import count_review

router = APIRouter(prefix="/api/exam")
HOW = {"fine": "fine", "slow": "think", "wrong": "wrong"}          # the same rules as for the cases of a real solve
MOST = 350
_saved: dict[tuple, dict] = {}                                     # answers by exam, so that a save sent twice counts once


@router.post("")
def save(body: dict = Body(...)):
    """body: {id: any text that names this exam, stage, set, results: [{case, how: fine | slow | wrong, ms or null}]}."""
    from app import main
    stage, name, results, exam = body.get("stage"), body.get("set"), body.get("results"), body.get("id")
    if not isinstance(stage, str) or not isinstance(name, str) or len(name) > 200 or not isinstance(exam, str) or not 1 <= len(exam) <= 80:
        raise HTTPException(422, "need id, stage and set")
    if not isinstance(results, list) or not 1 <= len(results) <= MOST or not all(isinstance(r, dict) and r.get("case") is not None and isinstance(r.get("how"), str) and r["how"] in HOW for r in results):
        raise HTTPException(422, f"results are 1 to {MOST} cases, each fine, slow or wrong")
    cases = [str(r["case"]) for r in results]
    if len(set(cases)) != len(cases):
        raise HTTPException(422, "a case comes up once in an exam")
    for case in cases:
        main._key(stage, case)
    times = [None if r.get("ms") is None else main._number(r["ms"], "ms") for r in results]
    if any(t is not None and not 0 < t < 3_600_000 for t in times):
        raise HTTPException(422, "ms is the time for one case")
    con = main.con
    with con.as_one():                                             # the reviews of a set all count, or none of them
        at = (con.version()[0], exam)                              # the first number changes with the profile
        if at in _saved:
            return _saved[at]
        last, counted = history(stage, name)[:1], []
        for case, r, ms in zip(cases, results, times):
            row = con.execute("SELECT status FROM case_state WHERE stage=? AND case_id=?", (stage, case)).fetchone()
            if row is None or row["status"] in ("unseen", "suspended"):
                continue
            # the time of a try that went wrong says nothing about how long the case takes
            count_review(main, (stage, case), HOW[r["how"]], total_ms=None if r["how"] == "wrong" else ms)
            counted.append(case)
        whole = sum(times) if None not in times else None          # a time with a gap in it is not the time for the set
        con.execute("INSERT INTO rounds(kind,stage,ids,tries,wrong,ms,ts) VALUES('exam',?,?,?,?,?,?)",
                    (stage, name, len(cases), sum(r["how"] == "wrong" for r in results), whole, main._now().isoformat()))
        # what counted is part of the answer: a save sent again after a lost answer may say something else
        out = {"counted": counted, "how": {k: r["how"] for k, r in zip(cases, results)}, "last": last[0] if last else None, "states": {c: main._state_of(stage, c) for c in counted}}
    _saved[at] = out
    while len(_saved) > 20:
        del _saved[next(iter(_saved))]
    return out


def _names(name: str) -> tuple[str, str]:
    """A set as it is kept. One-handed exams name the hand since 0.15.0; those from before do not say it, so they show for both."""
    bare, _, hand = name.rpartition("@")
    return (name, bare) if bare and hand in ("left", "right") else (name, name)


@router.get("")
def history(stage: str, set: str):
    """The last exams of one set, the newest first."""
    from app import main
    return [dict(r) for r in main.con.execute("SELECT tries,wrong,ms,ts FROM rounds WHERE kind='exam' AND stage=? AND ids IN (?,?) ORDER BY ts DESC, id DESC LIMIT 8", (stage, *_names(set)))]
