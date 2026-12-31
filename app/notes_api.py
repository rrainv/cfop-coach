"""Your own notes on a case, or on one alg of a case. The note on the case has an empty alg.

Until 0.13 the cases of OLL, PLL and F2L had a "cue", kept with the preferences; `take_cues` moves it here once."""
from __future__ import annotations

import json
from datetime import datetime, timezone

from fastapi import APIRouter, Body, HTTPException

router = APIRouter()
MOST = 500                                   # letters in one note
CUE = "cue:"


def _con():
    from .main import con
    return con


def _put(con, stage: str, case_id: str, alg: str, text: str) -> None:
    if text:
        con.execute("INSERT INTO notes(stage,case_id,alg,text,ts) VALUES(?,?,?,?,?) ON CONFLICT(stage,case_id,alg) DO UPDATE SET text=excluded.text, ts=excluded.ts",
                    (stage, case_id, alg, text, datetime.now(timezone.utc).isoformat()))
    else:
        con.execute("DELETE FROM notes WHERE stage=? AND case_id=? AND alg=?", (stage, case_id, alg))


def take_cues(con) -> None:
    """Cues from the preferences become notes. A note that is there already stays, and the cue goes below it."""
    row = con.execute("SELECT value FROM settings WHERE key='prefs'").fetchone()
    try:
        prefs = json.loads(row["value"]) if row else {}
    except ValueError:
        return
    cues = {k: v for k, v in prefs.items() if k.startswith(CUE) and k.count(":") >= 2} if isinstance(prefs, dict) else {}
    if not cues:
        return
    with con:
        for key, text in cues.items():
            _, stage, case_id = key.split(":", 2)
            if isinstance(text, str) and text.strip():
                text = text.strip()[:MOST]
                now = con.execute("SELECT text FROM notes WHERE stage=? AND case_id=? AND alg=''", (stage, case_id)).fetchone()
                if now and text not in now["text"]:                 # after an old backup was restored: keep both, the note first
                    text = f"{now['text']}\n{text}"[:2 * MOST + 1]
                elif now:
                    continue
                _put(con, stage, case_id, "", text)
        con.execute_quietly("UPDATE settings SET value=? WHERE key='prefs'", (json.dumps({k: v for k, v in prefs.items() if k not in cues}),))


@router.get("/api/notes")
def all_notes():
    con = _con()
    take_cues(con)
    return [{k: r[k] for k in ("stage", "case_id", "alg", "text")} for r in con.execute("SELECT * FROM notes ORDER BY stage, case_id, alg")]


@router.put("/api/notes")
def save_note(body: dict = Body(...)):
    stage, case_id, alg, text = (body.get(k, "") for k in ("stage", "case_id", "alg", "text"))
    if not all(isinstance(v, str) for v in (stage, case_id, alg, text)) or not stage or not case_id or len(stage) > 20 or len(case_id) > 80 or len(alg) > 500:
        raise HTTPException(422, "a note belongs to a case")
    if len(text) > MOST:
        raise HTTPException(422, f"a note is at most {MOST} letters long")
    con = _con()
    with con:
        _put(con, stage, case_id, alg.strip(), text.strip())
    return {"text": text.strip()}
