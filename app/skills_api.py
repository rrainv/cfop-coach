"""What you can do, one skill at a time: every round of an exercise is kept, and two exercises that need the simulator.

The rules (when a skill is passed, when it comes back) are in web/skill-rules.js; here the rounds are only stored and read.

Wiring in app.main: ``app.include_router(skills_api.router)`` before the "/" mount."""
from __future__ import annotations

import json
import random
import re
from datetime import datetime, timedelta, timezone
from statistics import median, quantiles

from fastapi import APIRouter, Body, HTTPException

from pipeline import bld as bld_mod, bld_course, bld_moves

router = APIRouter()

NAME = re.compile(r"[a-z0-9][a-z0-9:-]{0,39}")
SLIP = re.compile(r"[a-z][a-z0-9-]{0,31}")
KEPT = 3000                                  # rounds of a skill that are sent: the rules replay them from the first one
AWAY = 60                                    # days without a solve that count as a break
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
    from . import steps
    every = _main().con.execute("SELECT time_ms,penalty,splits,extra,ts FROM solves WHERE event=? AND session NOT IN ('warm-up','on-screen cube') ORDER BY ts DESC, id DESC LIMIT ?", (TIMER[event], steps.RECENT)).fetchall()
    fresh, old = _break(every)
    rows = fresh[:2 * LATELY]

    def summed(part: list) -> dict | None:
        if not part:
            return None
        worked = [r for r in part if r["penalty"] != "DNF"]
        split = [s for s in (json.loads(r["splits"]) for r in worked) if len(s) == 2]
        mid = lambda xs: round(median(xs)) if xs else None
        times = [r["time_ms"] + (2000 if r["penalty"] == "+2" else 0) for r in worked]
        quick, _, slow = quantiles(times, n=4, method="inclusive") if len(times) > 9 else (None,) * 3
        return {"spread": round((slow - quick) / median(times), 3) if slow and median(times) else None, "solves": len(part), "worked": len(worked), "memo": mid([s[0] for s in split]), "exec": mid([s[1] for s in split]), "total": mid([r["time_ms"] for r in worked])}
    return {"lately": summed(rows[:LATELY]), "before": summed(rows[LATELY:]), "cold": _cold(every), "steps": step_times(TIMER[event]),
            "past": (summed(old[:LATELY]) or {}).get("total") if len(old) > 4 else None}


def _break(rows: list) -> tuple[list, list]:
    """Solves, newest first, cut where you did not solve for AWAY days or more: (since then, before). What you did before says nothing about you now."""
    later = _main()._now()
    for i, r in enumerate(rows):
        try:
            at = datetime.fromisoformat(r["ts"])
            at = at if at.tzinfo else at.replace(tzinfo=timezone.utc)
        except (TypeError, ValueError):
            continue
        if later - at >= timedelta(days=AWAY):
            return rows[:i], rows[i:]
        later = at
    return rows, []


def since_break(rows: list) -> list:
    return _break(rows)[0]


def _cold(rows: list) -> float | None:
    """The first solve of a day (on this computer's calendar) against the middle of the same day: 1.2 is a fifth slower. Only days with five solves or more, and
    None before there are four of them."""
    days: dict = {}
    for r in reversed(rows):                                  # oldest first
        if r["penalty"] != "DNF" and r["ts"]:
            days.setdefault(_main()._day(r["ts"]), []).append(r["time_ms"] + (2000 if r["penalty"] == "+2" else 0))
    each = [d[0] / median(d[1:]) for d in days.values() if len(d) > 4 and median(d[1:])]
    return round(median(each[-10:]), 3) if len(each) > 3 else None


STEPS_FRESH = 90                                            # days: older step times say little about you now


def step_times(event: str) -> dict | None:
    """The same for one event of the timer, for Today: the newest solves by date that were timed in steps, of the last three months."""
    from . import steps
    since = (_main()._now() - timedelta(days=STEPS_FRESH)).isoformat()
    rows = _main().con.execute("SELECT time_ms,penalty,splits,extra FROM solves WHERE event=? AND session NOT IN ('warm-up','on-screen cube') AND splits NOT IN ('','[]','null') AND ts>=? "
                               "ORDER BY ts DESC, id DESC LIMIT ?", (event, since, steps.RECENT)).fetchall()
    return _steps(rows, event)


def _steps(rows: list, event: str) -> dict | None:
    """Which step takes the most, which one varies most and which one got slower: {kind, steps: [{name, usual, slow, share, change}], varies}."""
    from . import steps
    a = steps.analyse([{"time_ms": r["time_ms"], "penalty": r["penalty"], "splits": json.loads(r["splits"]), "kind": json.loads(r["extra"]).get("steps")}
                       for r in reversed(rows)], event)
    if a["count"] < steps.BLOCK:
        return None
    return {"count": a["count"], "kind": a["kind"], "varies": a["varies"], "steps": [{k: s[k] for k in ("name", "usual", "slow", "share", "change")} for s in a["steps"]]}


# ---------------- blindfolded: twists, and a whole solve with its reasons ----------------
def _hold(cfg: dict) -> tuple:
    return cfg["top"], cfg["front"]


@router.get("/api/bld/turned-count")
def turned_count(kind: str = "corner"):
    """A cube on which only some pieces are turned, which way each has to go, and how many two-piece algs that takes."""
    if kind not in ("edge", "corner"):
        raise HTTPException(422, "kind is edge or corner")
    cfg, rng = _main()._bld_cfg(), random.Random()
    cube = bld_course.only_turned(kind, rng.randint(2, 4) if kind == "corner" else rng.randint(1, 5), cfg["buffers"], *_hold(cfg), rng)
    ways = bld_course.ways(cube, kind, *_hold(cfg))
    mine = lambda x: cfg["scheme"].to_user(kind, [x])[0]
    own = bld_mod.LOCS[kind][cfg["buffers"][kind]][0]
    return {"kind": kind, "net": cube.net(), "algs": bld_course.pair_algs(kind, [w for _, _, w in ways]),
            "pieces": [{"letter": mine(cfg["buffers"][kind] if p == own else x), "buffer": p == own, "way": w} for p, x, w in ways]}


@router.get("/api/bld/commented")
def commented(shape: str = "plain"):
    """A whole scramble with the reason for every letter, and the moves of every letter where your method is known."""
    from pipeline import randstate
    if shape not in bld_course.WHOLE:
        raise HTTPException(422, "no such kind of scramble")
    main, rng = _main(), random.Random()
    cfg, hold = main._bld_cfg(), _hold(main._bld_cfg())
    if randstate.ready():
        cube = bld_course.build_whole(shape, cfg["buffers"], *hold, rng)
        scramble = randstate.scramble_for(bld_course.facelets(cube))
    else:                                        # the solver is not ready: look for a random scramble of this shape
        from pipeline import openings
        for _ in range(4000):
            scramble = openings.scramble(rng)
            cube = bld_mod.bld_cube(scramble, *hold)
            if bld_course.shape_of(cube, cfg["buffers"], *hold) == shape:
                break
        else:
            raise HTTPException(503, "No scramble of this kind was found. Try again.")
    user = lambda kind, x: x and cfg["scheme"].to_user(kind, [x])[0]
    walks = {k: bld_course.walk(cube, k, cfg["buffers"], *hold) for k in ("edge", "corner")}
    out = {"scramble": scramble, "net": cube.net(), "parity": len(walks["edge"]) % 2 == 1, "steps": [],
           "walks": {k: [{**s, "letter": user(k, s["letter"]), "look": user(k, s["look"])} for s in w] for k, w in walks.items()}}
    method = main._moves_method()
    if method:
        steps = bld_moves.plan([s["letter"] for s in walks["edge"]], [s["letter"] for s in walks["corner"]], method, main._my_setups(method))
        out["steps"] = [{"kind": s["kind"], "letter": user(s["kind"], s["letter"]) if len(s["letter"]) == 1 else s["letter"], "alg": s["alg"]} for s in steps]
    return out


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
