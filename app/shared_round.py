"""A competition round with the same scrambles on two computers. A short code holds the event and a seed, and every computer
makes the same scrambles from it, so nothing is sent anywhere. The 3x3, blindfolded and Square-1 get random moves here where
the timer gives a random position: that is written by a search that may end differently on a slower computer."""
from __future__ import annotations

import hashlib
import random
import re
import secrets
from datetime import date

from fastapi import APIRouter, HTTPException

from pipeline import bigbld, cross, fto, mega, nxn, pyra, skewb, sq1, two

router = APIRouter(prefix="/api/shared-round")
LETTERS = "23456789ABCDEFGHJKMNPQRSTVWXYZ"                 # none that is easily read as another one
RECIPE = 1                                                 # raise it when a scrambler changes: an old code is then refused and not answered with other scrambles
SEED = 5                                                   # letters of the seed, and after them two that check the code and the recipe
CHECK = 2
# the place in this list is part of the code, so new events go to the end
EVENTS = ("3x3", "2x2", "4x4", "5x5", "6x6", "7x7", "3x3-oh", "3bld", "pyra", "skewb", "4bld", "5bld", "megaminx", "square1", "fto")
MEAN_OF_3 = ("6x6", "7x7", "4bld", "5bld")


def _check(body: str) -> str:
    return "".join(LETTERS[b % len(LETTERS)] for b in hashlib.sha256(f"{RECIPE}:{body}".encode()).digest()[:CHECK])


def new_code(event: str) -> str:
    body = LETTERS[EVENTS.index(event)] + "".join(secrets.choice(LETTERS) for _ in range(SEED))
    return body + _check(body)


def day_code(event: str, day: str) -> str:
    """The code of the day: the same date and event make the same one on every computer."""
    digest = hashlib.sha256(f"day:{day}:{event}".encode()).digest()
    body = LETTERS[EVENTS.index(event)] + "".join(LETTERS[b % len(LETTERS)] for b in digest[:SEED])
    return body + _check(body)


def read_code(text: str) -> tuple[str, str]:
    """(event, code as it is written). ValueError says what is wrong."""
    code = re.sub(r"[\s-]", "", str(text)).upper()
    if len(code) != 1 + SEED + CHECK or any(c not in LETTERS for c in code):
        raise ValueError(f"A code has {1 + SEED + CHECK} letters and digits")
    if _check(code[:-CHECK]) != code[-CHECK:] or LETTERS.index(code[0]) >= len(EVENTS):
        raise ValueError("This code is not right. Compare it with the one you got, and check that both of you have the same version of the app")
    return EVENTS[LETTERS.index(code[0])], code


def _one(event: str, rng: random.Random) -> str:
    if event in ("3x3", "3x3-oh"):
        return cross.random_scramble(rng)
    if event == "3bld":                                    # held at random at the end, as blindfolded scrambles need
        return f"{cross.random_scramble(rng)} {rng.choice(nxn.rotations())}".strip()
    if event in ("4bld", "5bld"):
        return bigbld.scramble(int(event[0]), rng)
    if event in ("4x4", "5x5", "6x6", "7x7"):
        return nxn.scramble(int(event[0]), rng)
    return {"2x2": two, "pyra": pyra, "skewb": skewb, "megaminx": mega, "square1": sq1, "fto": fto}[event].scramble(rng)


def scrambles(code: str) -> list[str]:
    event, code = read_code(code)
    return [_one(event, random.Random(f"{RECIPE}:{code}:{i}")) for i in range(3 if event in MEAN_OF_3 else 5)]


@router.get("/new")
def new(event: str):
    if event not in EVENTS:
        raise HTTPException(422, "There are no rounds for this event")
    return {"event": event, "code": new_code(event)}


@router.get("/today")
def today(event: str, day: str):
    """`day` is the date where the browser is."""
    if event not in EVENTS:
        raise HTTPException(422, "There are no rounds for this event")
    try:
        if not re.fullmatch(r"\d{4}-\d\d-\d\d", day):
            raise ValueError
        date.fromisoformat(day)
    except ValueError:
        raise HTTPException(422, "That is not a date")
    return {"event": event, "day": day, "code": day_code(event, day)}


@router.get("")
def read(code: str):
    try:
        event, code = read_code(code)
    except ValueError as e:
        raise HTTPException(422, str(e))
    return {"event": event, "code": code, "scrambles": scrambles(code)}
