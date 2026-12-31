"""What you can do, one skill at a time: every round of an exercise is kept, and two exercises that need the simulator.

The rules (when a skill is passed, when it comes back) are in web/skill-rules.js; here the rounds are only stored and read.

Wiring in app.main: ``app.include_router(skills_api.router)`` before the "/" mount."""
from __future__ import annotations

import json
import random
import re
from statistics import median

from fastapi import APIRouter, Body, HTTPException

from pipeline import bld as bld_mod, bld_course, bld_moves

router = APIRouter()

NAME = re.compile(r"[a-z0-9][a-z0-9:-]{0,39}")
SLIP = re.compile(r"[a-z][a-z0-9-]{0,31}")
KEPT = 3000                                  # rounds of a skill that are sent: the rules replay them from the first one
LATELY = 20                                  # solves in "how often it works"
TIMER = {"333": "3x3", "roux": "3x3", "oh": "3x3-oh", "two": "2x2", "four": "4x4", "five": "5x5", "six": "6x6", "seven": "7x7", "pyra": "pyra",
         "skewb": "skewb", "mega": "megaminx", "sq": "square1", "fto": "fto", "bld": "3bld", "fourbld": "4bld", "fivebld": "5bld",
         "fmc": "fmc", "mbld": "mbld"}                  # these two are not solved against the timer, so there is nothing to count


def _main():
    from . import main                       # main includes this router, so it is imported when a request comes
    return main


def _name(value, what: str) -> str:
    if not isinstance(value, str) or not NAME.fullmatch(value):
        raise HTTPException(422, f"{what} is a short name in small letters")
    return value


def _slip(value) -> str:
    if value in (None, ""):
        return ""
    if not isinstance(value, str) or not SLIP.fullmatch(value):
        raise HTTPException(422, "slip is a short name in small letters")
    return value


@router.get("/api/tries")
def tries(event: str = ""):
    """The latest rounds of every skill, oldest first; of one event, or of all."""
    rows = _main().con.execute(
        "SELECT id,event,skill,ok,ms,slip,ts FROM (SELECT *, ROW_NUMBER() OVER (PARTITION BY event,skill ORDER BY id DESC) n FROM tries"
        " WHERE ?='' OR event=?) WHERE n<=? ORDER BY id", (event, event, KEPT))
    return [dict(r) for r in rows]


@router.get("/api/tries/events")
def tried():
    """The events with rounds, so that a page asks for no others."""
    return [r["event"] for r in _main().con.execute("SELECT DISTINCT event FROM tries ORDER BY event")]


@router.post("/api/tries")
def keep(body: dict = Body(...)):
    main, event, skill = _main(), _name(body.get("event"), "event"), _name(body.get("skill"), "skill")
    ok, ms = body.get("ok"), body.get("ms")
    if not isinstance(ok, bool):
        raise HTTPException(422, "ok is true or false")
    if ms is not None and (isinstance(ms, bool) or not isinstance(ms, (int, float)) or not 0 <= ms < 1e8):
        raise HTTPException(422, "ms is a time in milliseconds")
    row = {"event": event, "skill": skill, "ok": int(ok), "ms": ms, "slip": _slip(body.get("slip")), "ts": main._now().isoformat()}
    with main.con:
        cur = main.con.execute("INSERT INTO tries(event,skill,ok,ms,slip,ts) VALUES(:event,:skill,:ok,:ms,:slip,:ts)", row)
    return {"id": cur.lastrowid, **row}


@router.put("/api/tries/{n}")
def say_why(n: int, body: dict = Body(...)):
    """What went wrong is often found only after the round was kept."""
    main = _main()
    with main.con:
        done = main.con.execute("UPDATE tries SET slip=? WHERE id=?", (_slip(body.get("slip")), n)).rowcount
    if not done:
        raise HTTPException(404, "no such round")
    return {"id": n, "slip": body.get("slip") or ""}


@router.get("/api/skills/numbers")
def numbers(event: str):
    """From the Timer: how many of your last solves worked, and how long memorising and solving take. ``before`` is the
    same for the solves before those."""
    if event not in TIMER:
        raise HTTPException(422, "no such event")
    rows = _main().con.execute("SELECT time_ms,penalty,splits FROM solves WHERE event=? ORDER BY id DESC LIMIT ?", (TIMER[event], 2 * LATELY)).fetchall()

    def summed(part: list) -> dict | None:
        if not part:
            return None
        worked = [r for r in part if r["penalty"] != "DNF"]
        split = [s for s in (json.loads(r["splits"]) for r in worked) if len(s) == 2]
        mid = lambda xs: round(median(xs)) if xs else None
        return {"solves": len(part), "worked": len(worked), "memo": mid([s[0] for s in split]), "exec": mid([s[1] for s in split]), "total": mid([r["time_ms"] for r in worked])}
    return {"lately": summed(rows[:LATELY]), "before": summed(rows[LATELY:])}


# ---------------- blindfolded: with your hands ----------------
def _method(main) -> str:
    method = main._moves_method()
    if not method:
        raise HTTPException(409, "The moves are known for white on top, green in front and the Old Pochmann or M2 buffers.")
    return method


def _deal(kind: str, n: int, method: str, rng: random.Random) -> list[str]:
    """``n`` letters on ``n`` different pieces, never the buffer's own."""
    at: dict = {}
    for letter in bld_moves.tables(method)[kind]:
        at.setdefault(bld_mod.LOCS[kind][letter][0], []).append(letter)
    return [rng.choice(at[p]) for p in rng.sample(sorted(at), n)]


@router.get("/api/bld/hands")
def hands(kind: str = "edge", letters: int = 2):
    """A scramble that exactly these letters solve, so that you can do a memo without tracing or remembering one."""
    from pipeline import randstate
    if kind not in ("edge", "corner", "both") or letters not in (2, 4, 6):
        raise HTTPException(422, "kind is edge, corner or both, with 2, 4 or 6 letters of each")
    main, rng = _main(), random.Random()
    method, cfg, mine = _method(main), main._bld_cfg(), None
    mine = main._my_setups(method)
    dealt = {k: _deal(k, letters, method, rng) if kind in (k, "both") else [] for k in ("edge", "corner")}
    steps = bld_moves.plan(dealt["edge"], dealt["corner"], method, mine)
    undo = " ".join(" ".join(bld_moves.invert(s["alg"].split())) for s in reversed(steps))
    cube = bld_mod.bld_cube(undo)
    scramble = randstate.scramble_for(bld_course.facelets(cube)) if randstate.ready() else undo
    user = lambda k, xs: cfg["scheme"].to_user(k, xs)
    return {"scramble": scramble, "method": method, "edges": user("edge", dealt["edge"]), "corners": user("corner", dealt["corner"]),
            "steps": [{**s, "letter": user(s["kind"], [s["letter"]])[0], "as": user(s["kind"], [s["as"]])[0]} for s in steps]}


@router.post("/api/bld/setup")
def check_setup(body: dict = Body(...)):
    """Does this setup work for this letter? Any setup that does is right, not only the one in the table."""
    main, kind = _main(), body.get("kind")
    method, cfg = _method(main), main._bld_cfg()
    if kind not in ("edge", "corner"):
        raise HTTPException(422, "kind is edge or corner")
    try:
        letter = cfg["scheme"].to_speffz(kind, str(body.get("letter", "")))
        row = {**bld_moves.tables(method)[kind][letter], **main._my_setups(method).get((kind, letter), {})}
    except (KeyError, ValueError):
        raise HTTPException(422, "There is no setup for this letter.")
    out = {"mine": row["setup"], "alg": row["alg"]}
    try:
        setup = main._moves_only(str(body.get("setup", ""))).strip()
    except HTTPException:
        return {**out, "ok": False, "why": "That is not a list of moves."}
    try:
        if kind == "edge" and method == "m2":
            moves = setup.split()
            if any(m[0] not in "RLUDFB" for m in moves):
                return {**out, "ok": False, "why": "With M2 a setup turns only outer sides."}
            whole = " ".join([*moves, "M2", *bld_moves.invert(moves)])
            if bld_moves._moved(whole) != bld_moves._moved(row["alg"]):
                return {**out, "ok": False, "why": "This setup does not bring the target to the top back, the right way round, with everything else where M2 needs it."}
        else:
            bld_moves.check_setup(kind, letter, setup)
    except (ValueError, KeyError) as e:
        return {**out, "ok": False, "why": str(e) or "That is not a list of moves."}
    return {**out, "ok": True, "why": ""}
