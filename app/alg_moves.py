"""Keeps the alg you chose when a case's list of algs has become shorter.

The choice is saved as a place in the list: the listed algs, then your own. data/old_algs.json holds the lists as they were
(pipeline/old_lists.py). This moves every saved place to where the same alg is now, once for each database and once for each
older backup that is restored. An alg that is no longer listed in any spelling is kept as one of your own.

What was added later (1LLL, the one-handed choices, the new order of 2x2, COLL, OLLCP and CLS) is a step with a marker of its own,
so a place is never moved twice. The markers are settings rows, so a backup carries them. A new database gets them all at once
(mark_done).

The steps run one after another, and each must leave places as the next one reads them: the steps before the new order move a
place into the list as it was before that order (data/old_order.json), and the last step moves it from there into the list as it
is now."""
from __future__ import annotations

import json
import logging
from functools import lru_cache

from pipeline import big_cases, bld_library, fto_cases, normal, oh_cases, sets, two_cases
from pipeline.paths import bundle_root

VERSION = 2                                      # the settings row "alg_lists": 2 once the places are moved
LISTS = 3                                        # what stands in that row in the end. A version compares only the markers it knows, so it has to grow whenever
                                                 # a list changes: an older copy then refuses to add this backup to its own data
LLL = "sets:1lll-"
# (settings row, its value): the 3x3 but 1LLL with the F2L choices, then 1LLL, then the one-handed choices, then the new order,
# then the longer lists of the 5x5 to 7x7, then the 3-style algs of twelve more buffers, then a second alg where there was one, then the FTO whole tops
MARKERS = (("alg_lists", VERSION), ("alg_lists_1lll", 1), ("alg_lists_oh", 1), ("alg_lists_order", 1), ("alg_lists_big", 1), ("alg_lists_bld", 1), ("alg_lists_second", 1),
           ("alg_lists_fto", 1))
# the cases that had one listed alg and got a second one: your own algs of these move one place down
SECOND = (("four", "pll-sa"), ("four", "pll-sb"), ("five", "edges-1"), ("seven", "edges-1"), ("pyra", "insert-right"), ("pyra", "insert-left"),
          *(("sq", c) for c in ("cs-1", "co-1", "par-1", "par-2", "par-3", "par-4", "par-5")))


@lru_cache(None)
def old_lists() -> dict:
    return json.loads((bundle_root() / "data" / "old_algs.json").read_text("utf-8"))


@lru_cache(None)
def old_order() -> dict:
    """The lists of 2x2, COLL, OLLCP and CLS before they were put in order of cost."""
    return json.loads((bundle_root() / "data" / "old_order.json").read_text("utf-8"))


def _find(algs: list, alg: str, hand: str) -> int | None:
    """Where this alg is in a list of (alg, hand): the same text first, else the same moves."""
    for same in (lambda a: a == alg, lambda a: normal.key(a) == normal.key(alg)):
        got = next((i for i, (a, h) in enumerate(algs) if h == hand and same(a)), None)
        if got is not None:
            return got
    return None


def moved(old: list, new: list, active: int, own: list) -> tuple[int, list]:
    """(place, your own algs) after the listed algs changed from ``old`` to ``new``. Place 0 means you follow the app."""
    return (active, own) if active <= 0 else _follow(old, new, active, own)


def _follow(old: list, new: list, active: int, own: list) -> tuple[int, list]:
    """(place, your own algs) that keep the alg at ``active`` in the old list, the first one too."""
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
    elif stage == "two":
        case = two_cases.by_id().get(cid)
    else:
        case = cases.get(key)
    return None if case is None else [(a["alg"], a.get("hand", "")) for a in case["algs"]]


def move_rows(con, cases: dict, keys=None) -> None:
    """Every saved place in the cases whose list changed, or only in ``keys``. The caller holds the lock."""
    for key, old in old_lists().items():
        stage, cid = key.split(":", 1)
        if stage == "f2l" or keys is not None and key not in keys:
            continue
        try:                                         # a row that cannot be read stays as it is
            new = _listed(key, cases)
            if new is not None:
                new = old_order().get(key, new)        # the new order is a later step
            row = new is not None and con.execute("SELECT active_alg,custom_algs FROM case_state WHERE stage=? AND case_id=?", (stage, cid)).fetchone()
            if not row:
                continue
            own = json.loads(row["custom_algs"])
            active, kept = moved(old, new, row["active_alg"], own)
            if (active, kept) != (row["active_alg"], own):
                con.execute("UPDATE case_state SET active_alg=?, custom_algs=? WHERE stage=? AND case_id=?", (active, json.dumps(kept), stage, cid))
        except Exception:
            logging.warning("the chosen alg of %s could not be moved", key, exc_info=True)


def reorder_rows(con, cases: dict) -> None:
    """Every saved place in the lists that are now in order of cost. The caller holds the lock.

    Place 0 is what a case has when you never chose, and also when you chose the first alg. So a case you have started on keeps
    the alg that was first, and one you have not gets the new first alg."""
    for key, old in old_order().items():
        stage, cid = key.split(":", 1)
        try:                                         # a row that cannot be read stays as it is
            new = _listed(key, cases)
            row = new is not None and con.execute("SELECT status,active_alg,custom_algs FROM case_state WHERE stage=? AND case_id=?", (stage, cid)).fetchone()
            if not row or row["active_alg"] <= 0 and row["status"] == "unseen":
                continue
            own = json.loads(row["custom_algs"])
            active, kept = _follow(old, new, max(row["active_alg"], 0), own)
            if (active, kept) != (row["active_alg"], own):
                con.execute("UPDATE case_state SET active_alg=?, custom_algs=? WHERE stage=? AND case_id=?", (active, json.dumps(kept), stage, cid))
        except Exception:
            logging.warning("the chosen alg of %s could not be moved", key, exc_info=True)


def lengthen_rows(con) -> None:
    """Your own algs of the 5x5 to 7x7 cases that got more listed ones: they come after those. `was` is how many there were."""
    for event in ("five", "six", "seven"):
        for cid, c in big_cases.by_id(event).items():
            if "was" in c:
                con.execute("UPDATE case_state SET active_alg=active_alg+? WHERE stage=? AND case_id=? AND active_alg>=?", (len(c["algs"]) - c["was"], event, cid, c["was"]))


def second_rows(con) -> None:
    """Your own algs of the cases in SECOND: the new listed alg stands where the first of yours did."""
    for stage, cid in SECOND:
        con.execute("UPDATE case_state SET active_alg=active_alg+1 WHERE stage=? AND case_id=? AND active_alg>=1", (stage, cid))


def whole_top_rows(con) -> None:
    """The first 73 whole tops of the FTO got easier algs. `was` is the list as it was: a case you have started on keeps its alg,
    and an alg with a note of yours stays in the list as one of your own."""
    for cid, c in fto_cases.by_id().items():
        if c["set"] != "whole" or "was" not in c:
            continue
        listed = {a["alg"] for a in c["algs"]}
        noted = [r["alg"] for r in con.execute("SELECT alg FROM notes WHERE stage='fto' AND case_id=? ORDER BY alg", (cid,)) if r["alg"] in c["was"] and r["alg"] not in listed]
        if noted:
            con.execute("INSERT OR IGNORE INTO case_state(stage,case_id,status) VALUES('fto',?,'unseen')", (cid,))
        row = con.execute("SELECT status,active_alg,custom_algs FROM case_state WHERE stage='fto' AND case_id=?", (cid,)).fetchone()
        started = row and (row["active_alg"] > 0 or row["status"] != "unseen")
        if not started and not noted:
            continue
        try:                                         # a row that cannot be read stays as it is
            own = json.loads(row["custom_algs"])
            old, new, active = c["was"], [a["alg"] for a in c["algs"]], max(row["active_alg"], 0)      # by their text: normal.py reads the 3x3 only
            if not started:
                kept = own
            elif active >= len(old):                     # one of your own: they come after the listed ones
                active, kept = len(new) + active - len(old), own
            elif old[active] in new:
                active, kept = new.index(old[active]), own
            else:
                kept = own if old[active] in own else [*own, old[active]]
                active = len(new) + kept.index(old[active])
            kept = [*kept, *(a for a in noted if a not in kept)]
            con.execute("UPDATE case_state SET active_alg=?, custom_algs=? WHERE stage='fto' AND case_id=?", (active, json.dumps(kept), cid))
        except Exception:
            logging.warning("the chosen alg of fto:%s could not be moved", cid, exc_info=True)


def keep_bld_rows(con) -> None:
    """The first alg of a case you have started on, where the 3-style algs of the buffer came later and changed the order."""
    for kind, letters in (("edge", "UJLVXWTR"), ("corner", "VUWX")):
        for b in letters:
            con.execute("UPDATE case_state SET active_alg=? WHERE stage='bldalg' AND active_alg=0 AND status<>'unseen' AND case_id LIKE ?", (bld_library.STORED_FIRST, f"{kind}-{b}__"))


def _move_prefs(con, cases: dict, prefix: str) -> None:
    """A choice saved by its text, "f2lAlg:<case>:<slot>" or "ohAlg:<case>:<hand>": the same moves in the spelling listed now."""
    row = con.execute("SELECT value FROM settings WHERE key='prefs'").fetchone()
    try:
        prefs = json.loads(row["value"]) if row else {}
        names = [n for n in prefs if n.startswith(prefix)]
    except Exception:
        logging.warning("the preferences could not be read", exc_info=True)
        return
    changed = False
    for name in names:
        try:
            alg, (_, cid, last) = prefs[name], name.split(":")
            key, hand = (f"oh:{cid}", last) if prefix == "ohAlg:" else (f"f2l:{cid}", "")
            new = key in old_lists() and _listed(key, cases)
            if not new or (alg, hand) in new or [alg, hand] not in old_lists()[key]:
                continue
            got = _find(new, alg, hand)
            if got is not None:
                prefs[name], changed = new[got][0], True
        except Exception:
            logging.warning("the choice %s could not be moved", name, exc_info=True)
    if changed:
        con.execute("UPDATE settings SET value=? WHERE key='prefs'", (json.dumps(prefs),))


def _done(con, name: str, version: int) -> bool:
    row = con.execute("SELECT value FROM settings WHERE key=?", (name,)).fetchone()
    try:
        return row is not None and json.loads(row["value"]) >= version
    except (TypeError, ValueError):
        return True                              # a marker nobody can read: moving twice would be worse


def _mark(con, name: str, version: int) -> None:
    con.execute("INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", (name, json.dumps(version)))


def mark_done(con) -> None:
    """For a new database: it has no choice from before. The caller holds the transaction."""
    for name, version in MARKERS:
        _mark(con, name, version)
    _mark(con, "alg_lists", LISTS)


def run(con, cases: dict) -> None:
    """Each step once: ``cases`` is app.main's {"stage:id": case}."""
    lll = {k for k in old_lists() if k.startswith(LLL)}
    steps = (lambda: (move_rows(con, cases, set(old_lists()) - lll), _move_prefs(con, cases, "f2lAlg:")),
             lambda: move_rows(con, cases, lll),
             lambda: _move_prefs(con, cases, "ohAlg:"),
             lambda: reorder_rows(con, cases),
             lambda: lengthen_rows(con),
             lambda: keep_bld_rows(con),
             lambda: second_rows(con),
             lambda: whole_top_rows(con))
    for (name, version), step in zip(MARKERS, steps):
        if not _done(con, name, version):
            with con:
                # a write takes the file for us before the marker is read again: the app may have been opened twice
                con.execute("UPDATE settings SET value=value WHERE key=?", (name,))
                if not _done(con, name, version):
                    step()
                    _mark(con, name, version)
    if not _done(con, "alg_lists", LISTS):
        with con:
            _mark(con, "alg_lists", LISTS)
