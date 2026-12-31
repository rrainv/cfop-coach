"""Flashcards for the letter pairs of blindfolded solving: which cards come today, what each answer would mean, and taking an answer back.
Two decks: from the letters to the word (stage "bld", the reviews there always were) and from the word to the letters ("bldword").
The ideas come from Anki, the code does not."""
from __future__ import annotations

import json
import random
import re
import secrets
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Body, HTTPException
from fsrs import Card, Rating, Scheduler, State

from . import colpi, met_api

router = APIRouter(prefix="/api/cards")
DECKS = {"word": "bld", "letters": "bldword"}              # what you have to say -> where its reviews are kept
HARD_TO_KEEP = 6                                            # forgotten this often: a better word helps more than another review
MOST = 500                                                  # cards in one answer
EVEN = Scheduler(enable_fuzzing=False)                      # what a button promises: the real plan moves it by a day or so
_undo: dict[str, tuple] = {}


def _main():
    from . import main
    return main


def _midnight(main) -> str:
    """When today began where you are, as the reviews keep the time."""
    return main._now().astimezone().replace(hour=0, minute=0, second=0, microsecond=0).astimezone(timezone.utc).isoformat()


def _letters(cfg: dict) -> set:
    return {*cfg["bld_edge_scheme"], *cfg["bld_corner_scheme"]}


def _words() -> dict:
    return {k: v for k, v in {**colpi.defaults(), **_main().bld_words()}.items() if v}


def _rows(stage: str) -> dict:
    return {r["case_id"]: r for r in _main().con.execute("SELECT case_id,status,due,reps,lapses,fsrs_json FROM case_state WHERE stage=?", (stage,))}


def _seconds(main, fsrs_json: str | None) -> list:
    """For Again, Hard, Good and Easy: how many seconds until the card comes back."""
    now = main._now().astimezone(timezone.utc)
    out = []
    for rating in Rating:
        card = Card.from_dict(json.loads(fsrs_json)) if fsrs_json else Card()
        out.append(max(0, round((EVEN.review_card(card, rating, review_datetime=now)[0].due - now).total_seconds())))
    return out


def _card(main, deck: str, pair: str, row, words: dict) -> dict:
    learning = bool(row and row["fsrs_json"]) and json.loads(row["fsrs_json"]).get("state") != 2
    return {"deck": deck, "pair": pair, "word": words.get(pair, ""), "new": not (row and row["reps"]), "learning": learning, "due": row["due"] if row else None,
            "lapses": row["lapses"] if row else 0, "hard": bool(row and row["lapses"] >= HARD_TO_KEEP), "next": _seconds(main, row["fsrs_json"] if row else None)}


def _decks(ask: str) -> list[str]:
    if ask not in ("word", "letters", "both"):
        raise HTTPException(422, "ask is word, letters or both")
    return list(DECKS) if ask == "both" else [ask]


def _live(row) -> bool:
    return bool(row["reps"]) and row["status"] not in ("suspended", "unseen") and bool(row["due"])


def _today(main, stages: list[str]) -> tuple[int, int, set]:
    """Of today: how many cards were new, how many were reviews, and which (stage, pair) were asked. A card that was still being learned is no review."""
    marks = ",".join("?" * len(stages))
    first, seen = 0, set()
    since = _midnight(main)
    rows = main.con.execute(f"SELECT stage,case_id,MIN(ts) first,MAX(ts) last FROM review_log WHERE stage IN ({marks}) GROUP BY stage,case_id HAVING last>=?", (*stages, since)).fetchall()
    for r in rows:
        seen.add((r["stage"], r["case_id"]))
        first += r["first"] >= since
    old, reviews = [r for r in rows if r["first"] < since], 0
    before: dict = {}
    for r in main.con.execute(f"SELECT stage,case_id,rating,ts FROM review_log WHERE stage IN ({marks}) AND ts<? ORDER BY id", (*stages, since)).fetchall() if old else []:
        if (r["stage"], r["case_id"]) in seen:
            before.setdefault((r["stage"], r["case_id"]), []).append(r)
    for r in old:                                           # the log does not say how far a card was, so its answers are gone through again
        card = Card()
        for x in before[r["stage"], r["case_id"]]:
            card = EVEN.review_card(card, Rating(x["rating"]), review_datetime=datetime.fromisoformat(x["ts"]).astimezone(timezone.utc))[0]
        reviews += card.state == State.Review
    return first, reviews, seen


def _step(row) -> bool:
    """In the middle of being learned: such a card comes when it is due, whatever the limits say."""
    return json.loads(row["fsrs_json"] or "{}").get("state") != 2


def _other(stage: str) -> str:
    return "bldword" if stage == "bld" else "bld"


def for_reviews(main, states: dict) -> dict:
    """Of {(stage, pair): row} those the Reviews page may offer now: what can be asked, and only one way round of a pair a day."""
    letters, words, now = _letters(main._settings()), _words(), main._now()
    states = {k: r for k, r in states.items() if set(k[1]) <= letters and (k[0] == "bld" or k[1] in words)}
    if not states:
        return states
    seen = _today(main, list(DECKS.values()))[2]
    due = {k for k, r in states.items() if _live(r) and datetime.fromisoformat(r["due"]) <= now}

    def held(k) -> bool:
        way_back = (_other(k[0]), k[1])
        return way_back in seen or way_back in due and (k[0] == "bldword" or _step(states[way_back]))

    return {k: r for k, r in states.items() if k not in due or _step(r) or not held(k)}


@router.get("")
def cards(ask: str = "word", new: int = 10, most: int = 100, order: str = "mixed", first: str = "", extra: str = "", only: str = ""):
    """The cards of today. `new` and `most`: new cards and reviews for a day, what you did today counts. `first`: only pairs beginning with one of these letters.
    `extra`: practice beside the plan, "forgotten" (missed in the last week), "learning", "tomorrow" or "all" (every card you have started).
    `only`: exactly these, as the Reviews page names them (AB, or word:AB for the way back)."""
    main = _main()
    if not 0 <= new <= MOST or not 0 <= most <= 10_000 or order not in ("mixed", "az") or extra not in ("", "forgotten", "learning", "tomorrow", "all") or not re.fullmatch(r"[A-Z]*", first) or not re.fullmatch(r"(?:(?:word:)?[A-Z]{2}(?:,|$))*", only):
        raise HTTPException(422, "that is not a choice of cards")
    decks = _decks(ask)
    cfg, words, now = main._settings(), _words(), main._now()
    letters = _letters(cfg)
    mine = lambda p: set(p) <= letters and (not first or p[0] in first)
    state = {d: {p: r for p, r in _rows(DECKS[d]).items() if mine(p)} for d in decks}
    when = lambda r: datetime.fromisoformat(r["due"])
    if only:
        ids = [("letters" if i.startswith("word:") else "word", i[-2:]) for i in dict.fromkeys(only.split(",")) if i]
        out = [(d, p, state[d][p]) for d, p in ids if d in decks and p in state[d] and _live(state[d][p]) and (d == "word" or p in words)]
        return {"cards": [_card(main, *x, words) for x in out[:MOST]], "waiting": 0}
    if extra:
        week = (now - timedelta(days=7)).isoformat()
        missed = {(r["stage"], r["case_id"]) for r in main.con.execute("SELECT DISTINCT stage,case_id FROM review_log WHERE stage IN ('bld','bldword') AND rating=1 AND ts>=?", (week,))}
        take = {"forgotten": lambda d, p, r: (DECKS[d], p) in missed, "learning": lambda d, p, r: r["status"] in ("learning", "shaky"),
                "tomorrow": lambda d, p, r: when(r) <= now + timedelta(days=1), "all": lambda d, p, r: True}[extra]
        out = [(d, p, r) for d in decks for p, r in state[d].items() if _live(r) and take(d, p, r) and (d == "word" or p in words)]
        random.shuffle(out)
        return {"cards": [_card(main, *x, words) for x in out[:MOST]], "waiting": 0}
    fresh, again, _seen = _today(main, [DECKS[d] for d in decks])
    seen = _today(main, list(DECKS.values()))[2] if len(decks) == 1 else _seen
    due = sorted(((d, p, r) for d in decks for p, r in state[d].items() if _live(r) and when(r) <= now and (d == "word" or p in words)), key=lambda x: when(x[2]))
    waiting, out, asked = 0, [], set()
    steps = [x for x in due if _step(x[2])]                # they do not count for the limit
    for x in steps:
        out.append(x); asked.add(x[1])
    room = max(0, most - again)
    for x in due:
        if x in steps:
            continue
        if x[1] in asked or (_other(DECKS[x[0]]), x[1]) in seen or room <= 0:                     # one way round a day, and no more than you asked for
            waiting += 1
            continue
        out.append(x); asked.add(x[1]); room -= 1
    pool = [(d, a + b, state[d].get(a + b)) for d in decks for a in sorted(letters) for b in sorted(letters)
            if a != b and mine(a + b) and not (state[d].get(a + b) and (state[d][a + b]["reps"] or state[d][a + b]["status"] == "suspended")) and (d == "word" or a + b in words)]
    if order == "mixed":
        random.shuffle(pool)
    else:
        pool.sort(key=lambda x: x[1])
    pool.sort(key=lambda x: x[1] not in words)              # a pair with a word can be learned at once
    picked = 0
    for x in pool:
        if picked >= max(0, new - fresh):
            break
        if x[1] in asked or ("bld", x[1]) in seen or ("bldword", x[1]) in seen:
            continue
        out.append(x); asked.add(x[1]); picked += 1
    return {"cards": [_card(main, *x, words) for x in out[:MOST]], "waiting": waiting + max(0, len(out) - MOST)}


@router.get("/overview")
def overview(ask: str = "word"):
    """The numbers above the start button: started, waiting, set aside, hard to keep, how often you were right, and the days to come."""
    main = _main()
    decks, now, words = _decks(ask), main._now(), _words()
    letters = _letters(main._settings())
    rows = [(d, p, r) for d in decks for p, r in _rows(DECKS[d]).items() if set(p) <= letters]
    live = [(d, p, r) for d, p, r in rows if _live(r)]
    today, days = now.astimezone().date(), [0] * 14
    for _d, _p, r in live:
        n = max(0, (datetime.fromisoformat(r["due"]).astimezone().date() - today).days)
        if n < len(days):
            days[n] += 1
    month, marks = (now - timedelta(days=30)).isoformat(), ",".join("?" * len(decks))
    # only answers to cards that had been learned before that day: the first tries say nothing about keeping
    kept = main.con.execute(f"""SELECT COUNT(*) n, SUM(rating>1) good FROM (SELECT rating, ROW_NUMBER() OVER (PARTITION BY stage,case_id,date(ts,'localtime') ORDER BY id) nth, ts,
        MIN(date(ts,'localtime')) OVER (PARTITION BY stage,case_id) born FROM review_log WHERE stage IN ({marks})) WHERE nth=1 AND ts>=? AND date(ts,'localtime')>born""", (*[DECKS[d] for d in decks], month)).fetchone()
    fresh, again, _seen = _today(main, [DECKS[d] for d in decks])
    named = lambda l: [{"deck": d, "pair": p, "word": words.get(p, ""), "lapses": r["lapses"]} for d, p, r in l]
    return {"started": len(live), "possible": len(letters) * (len(letters) - 1) * len(decks), "words": sum(set(p) <= letters and p[0] != p[1] for p in words),
            "known": sum(r["status"] in ("comfortable", "mastered") for _d, _p, r in live), "due": sum(datetime.fromisoformat(r["due"]) <= now for _d, _p, r in live),
            "today": {"new": fresh, "reviews": again}, "days": days, "kept": {"n": kept["n"], "good": kept["good"] or 0},
            "aside": named([x for x in rows if x[2]["status"] == "suspended"]), "hard": named(sorted((x for x in live if x[2]["lapses"] >= HARD_TO_KEEP), key=lambda x: -x[2]["lapses"])[:30])}


def _case(body: dict) -> tuple[str, str, str]:
    deck, pair = body.get("deck"), body.get("pair")
    if deck not in DECKS or not isinstance(pair, str) or not re.fullmatch(r"[A-Z]{2}", pair) or pair[0] == pair[1]:
        raise HTTPException(422, "need a deck and a pair of two different letters")
    return deck, DECKS[deck], pair


@router.post("/answer")
def answer(body: dict = Body(...)):
    """{deck, pair, rating, ms}: a review. The answer has a token that takes it back."""
    main = _main()
    deck, stage, pair = _case(body)
    with main.con.as_one():
        case = (stage, pair)
        main._ensure(main._key(stage, pair))
        before = met_api._row(main.con, case)
        main.review({"stage": stage, "case_id": pair, "rating": body.get("rating"), **({"total_ms": min(main._number(body["ms"], "ms"), 600_000)} if body.get("ms") is not None else {})})
        token = secrets.token_hex(8)
        _undo[token] = (id(main.con), main.con.version()[0], case, before, met_api._row(main.con, case), met_api._last(main.con, case))
        while len(_undo) > 300:
            del _undo[next(iter(_undo))]
        return {"token": token, "card": _card(main, deck, pair, _rows(stage)[pair], _words())}


@router.post("/undo")
def undo(body: dict = Body(...)):
    main = _main()
    kept = _undo.get(str(body.get("token")))
    with main.con.as_one():
        if not kept or kept[:2] != (id(main.con), main.con.version()[0]) or met_api._row(main.con, kept[2]) != kept[4] or met_api._last(main.con, kept[2]) != kept[5]:
            raise HTTPException(409, "This answer cannot be taken back any more.")
        main.con.execute(f"UPDATE case_state SET {','.join(f'{k}=?' for k in met_api.PLAN)} WHERE stage=? AND case_id=?", (*kept[3], *kept[2]))
        main.con.execute("DELETE FROM review_log WHERE id=?", (kept[5][0],))
        del _undo[str(body.get("token"))]
        deck = next(d for d, s in DECKS.items() if s == kept[2][0])
        return {"card": _card(main, deck, kept[2][1], _rows(kept[2][0])[kept[2][1]], _words())}


@router.post("/aside")
def aside(body: dict = Body(...)):
    """{deck, pair, on}: a card you set aside never comes, until you take it back. Its plan stays as it was."""
    main = _main()
    deck, stage, pair = _case(body)
    if not isinstance(body.get("on"), bool):
        raise HTTPException(422, "on is true or false")
    with main.con.as_one():
        main._ensure(main._key(stage, pair))
        row = main.con.execute("SELECT status,reps,telemetry,updated FROM case_state WHERE stage=? AND case_id=?", (stage, pair)).fetchone()
        if body["on"] != (row["status"] == "suspended"):
            notes, status, updated = json.loads(row["telemetry"] or "{}"), "suspended", main._now().isoformat()
            if body["on"]:
                notes["aside"] = [row["status"], row["updated"]]        # what it was, so that taking it back changes nothing
            else:
                status, updated = notes.pop("aside", None) or ("shaky" if row["reps"] else "unseen", updated)
            main.con.execute("UPDATE case_state SET status=?,updated=?,telemetry=? WHERE stage=? AND case_id=?", (status, updated, json.dumps(notes), stage, pair))
        return {"card": _card(main, deck, pair, _rows(stage)[pair], _words())}
