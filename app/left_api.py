"""Left-hand algs for OLL and PLL (pipeline/left_hand.py): the list, and the switch for every case you have not started."""
from __future__ import annotations

import json

from fastapi import APIRouter, Body, HTTPException

from pipeline import left_hand

router = APIRouter()

RECORD = "left_switch"                       # {case: the alg the switch gave, the one used before, whether the switch added it to your own}


def _main():
    from . import main                       # main includes this router, so it is imported when a request comes
    return main


@router.get("/api/left")
def algs():
    return {"algs": left_hand.library(_main().DATA["stages"])}


@router.post("/api/left")
def switch(body: dict = Body(...)):
    """`use`: true gives every case you have not started its first left-hand alg. False takes back what the switch did, and nothing else:
    the alg you used before comes back, and algs you added yourself stay. Cases started since then stay as they are: `stayed` names them,
    and the record keeps them, so that they can go back once they are not started any more."""
    if not isinstance(body.get("use"), bool):
        raise HTTPException(422, "use must be true or false")
    main = _main()
    with main.con.as_one():
        record = main._setting(RECORD) or {}
        changed, stayed = (_on(main, record), []) if body["use"] else _off(main, record)
        if record:
            main._put_setting(RECORD, record if body["use"] else {k: record[k] for k in stayed})
    return {"changed": changed, "stayed": stayed}


def _algs(main, key: str, st: dict) -> tuple[list[str], str]:
    """Every alg of a case in the order `active_alg` counts them, and the one in use."""
    have = [*(a["alg"] for a in main.CASES[key]["algs"]), *st["custom_algs"]]
    return have, have[st["active_alg"]] if st["active_alg"] < len(have) else have[0]


def _started(st: dict) -> bool:
    return st["status"] != "unseen" or bool(st["reps"])


def _save(main, key: str, own: list[str], active: int) -> None:
    main.con.execute("UPDATE case_state SET custom_algs=?, active_alg=? WHERE stage=? AND case_id=?", (json.dumps(own), active, *key.split(":", 1)))


def _on(main, record: dict) -> int:
    library, changed = left_hand.library(main.DATA["stages"]), 0
    for key, st in main._states().items():
        if not library.get(key) or _started(st):
            continue
        give, (have, now) = library[key][0], _algs(main, key, st)
        if left_hand.lead(now) >= 0:
            continue                                           # the left hand leads already, or neither does
        new = give not in have
        own = [*st["custom_algs"], give] if new else st["custom_algs"]
        _save(main, key, own, len(have) if new else have.index(give))
        record[key] = {"alg": give, "was": now, "added": new or bool(record.get(key, {}).get("added"))}
        changed += 1
    return changed


def _off(main, record: dict) -> tuple[int, list[str]]:
    """How many cases went back, and the started ones that still have the alg of the switch."""
    states, changed, stayed = main._states(), 0, []
    for key, did in record.items():
        st = states.get(key)
        if not st:
            continue
        have, now = _algs(main, key, st)
        if now != did["alg"]:
            continue                                           # you chose another one since
        if _started(st):
            stayed.append(key)
            continue
        noted = main.con.execute("SELECT 1 FROM notes WHERE stage=? AND case_id=? AND alg=?", (*key.split(":", 1), now)).fetchone()
        own = [a for a in st["custom_algs"] if a != now] if did["added"] and not noted else st["custom_algs"]
        have = [*have[:len(have) - len(st["custom_algs"])], *own]
        _save(main, key, own, have.index(did["was"]) if did["was"] in have else 0)
        changed += 1
    return changed, stayed
