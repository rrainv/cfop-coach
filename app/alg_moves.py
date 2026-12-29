"""Keeps the alg you chose when a case's list of algs has become shorter.

The choice is saved as a place in the list: the listed algs, then your own. data/old_algs.json holds the lists as they were
(pipeline/old_lists.py). This moves every saved place to where the same alg is now, once for each database and once for each
older backup that is restored. An alg that is no longer listed in any spelling is kept as one of your own."""
from __future__ import annotations

import json
from functools import lru_cache

from pipeline import normal, oh_cases, sets
from pipeline.paths import bundle_root

VERSION = 2                                      # the settings row "alg_lists": 2 once the places are moved


@lru_cache(None)
def old_lists() -> dict:
    return json.loads((bundle_root() / "data" / "old_algs.json").read_text("utf-8"))


def _find(algs: list, alg: str, hand: str) -> int | None:
    """Where this alg is in a list of (alg, hand): the same text first, else the same moves."""
    for same in (lambda a: a == alg, lambda a: normal.key(a) == normal.key(alg)):
        got = next((i for i, (a, h) in enumerate(algs) if h == hand and same(a)), None)
        if got is not None:
            return got
    return None


def moved(old: list, new: list, active: int, own: list) -> tuple[int, list]:
    """(place, your own algs) after the listed algs changed from ``old`` to ``new``. Place 0 means you follow the app."""
    if active <= 0:
        return active, own
    if active >= len(old):                       # one of your own: they come after the listed ones
        return len(new) + active - len(old), own
    alg, hand = old[active]
    got = _find(new, alg, hand)
    if got is not None:
        return got, own
    own = own if alg in own else [*own, alg]
    return len(new) + own.index(alg), own


def _listed(key: str, cases: dict) -> list | None:
    stage, cid = key.split(":", 1)
    if stage == "sets":
        case = sets.by_id().get(cid)
    elif stage == "oh":
        case = oh_cases.by_id().get(cid)
    else:
        case = cases.get(key)
    return None if case is None else [(a["alg"], a.get("hand", "")) for a in case["algs"]]


def move_rows(con, cases: dict, keys=None) -> None:
    """Every saved place in the cases whose list changed, or only in ``keys``. The caller holds the lock."""
    for key, old in old_lists().items():
        stage, cid = key.split(":", 1)
        new = None if stage == "f2l" or keys is not None and key not in keys else _listed(key, cases)
        row = new is not None and con.execute("SELECT active_alg,custom_algs FROM case_state WHERE stage=? AND case_id=?", (stage, cid)).fetchone()
        if not row:
            continue
        own = json.loads(row["custom_algs"])
        active, kept = moved(old, new, row["active_alg"], own)
        if (active, kept) != (row["active_alg"], own):
            con.execute("UPDATE case_state SET active_alg=?, custom_algs=? WHERE stage=? AND case_id=?", (active, json.dumps(kept), stage, cid))


def _move_prefs(con, cases: dict) -> None:
    """An F2L choice is saved by its text, for each slot: the same moves in the spelling that is listed now."""
    row = con.execute("SELECT value FROM settings WHERE key='prefs'").fetchone()
    prefs = json.loads(row["value"]) if row else {}
    changed = False
    for name, alg in list(prefs.items()):
        if not name.startswith("f2lAlg:"):
            continue
        key = f"f2l:{name.split(':')[1]}"
        new = key in old_lists() and _listed(key, cases)
        if not new or any(a == alg for a, _ in new) or not any(a == alg for a, _ in old_lists()[key]):
            continue
        got = _find(new, alg, "")
        if got is not None:
            prefs[name], changed = new[got][0], True
    if changed:
        con.execute("UPDATE settings SET value=? WHERE key='prefs'", (json.dumps(prefs),))


def run(con, cases: dict) -> None:
    """Once: ``cases`` is app.main's {"stage:id": case}."""
    row = con.execute("SELECT value FROM settings WHERE key='alg_lists'").fetchone()
    if row and json.loads(row["value"]) >= VERSION:
        return
    with con:
        move_rows(con, cases)
        _move_prefs(con, cases)
        con.execute("INSERT INTO settings(key,value) VALUES('alg_lists',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", (json.dumps(VERSION),))
