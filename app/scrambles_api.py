"""Scrambles you paste in yourself: each one is read by the simulator of its event before the timer uses it."""
from __future__ import annotations

import re

from fastapi import APIRouter, Body, HTTPException

from pipeline import fto, mega, nxn, pyra, skewb, sq1

router = APIRouter(prefix="/api/own-scrambles")
MOST, TEXT_MOST = 1000, 100000
ONE_MOST = 1000                                            # no scramble of any event is half as long
CUBES = {"2x2": 2, "3x3": 3, "oll": 3, "pll": 3, "ll": 3, "f2l": 3, "3x3-oh": 3, "3bld": 3,
         "4x4": 4, "4bld": 4, "5x5": 5, "5bld": 5, "6x6": 6, "7x7": 7,
         **dict.fromkeys(("coll", "zbll", "hls", "cmll", "own", "easycross", "lsll", "corners", "edges", "rug", "lse"), 3),
         **dict.fromkeys(("2x2-ortega", "2x2-cll", "2x2-eg1", "2x2-eg2", "2x2-leg1"), 2), **dict.fromkeys(("4x4-edges", "4x4-three", "4x4-ll"), 4)}
OTHERS = {"pyra": pyra.parse, "pyra-l4e": pyra.parse, "skewb": skewb.parse, "megaminx": mega.parse, "square1": sq1.parse, "square1-ori": sq1.parse, "square1-layer": sq1.parse, "fto": fto.parse}
NUMBER = re.compile(r"^\s*\d+\s*[.)](\s+|$)")
MEGA_MOVES, MEGA_LINES = 77, 7


def read(event: str, text: str) -> str:
    """The scramble in the app's own writing. ValueError says what is wrong with it."""
    text = text.replace("\u2019", "'")
    if event in CUBES:
        moves = nxn.parse(text, CUBES[event])
        if event.startswith("2x2") and any(m[0] in "MES" for m in moves):
            raise ValueError("A 2x2 has no middle layer")
    else:
        moves = OTHERS[event](text)
    if not moves:
        raise ValueError("There are no moves here")
    if OTHERS.get(event) is sq1.parse:
        sq1.play(moves)                                    # a slice through a corner cannot be done
        return sq1.write(moves)
    if event == "megaminx":                                # shown as competitions print it, a line for each turn of the top
        return re.sub(r"(U'?) ", "\\1\n", " ".join(moves))
    return " ".join(moves)


def split(event: str, text: str) -> list[tuple[int, str]]:
    """(line number it starts on, text of one scramble). A Megaminx scramble may run over several lines."""
    out, part, start = [], [], 0

    def close():
        if part:
            out.append((start, "\n".join(part)))
            part.clear()

    for n, line in enumerate(text.splitlines(), 1):
        number = NUMBER.match(line)
        rest = (line[number.end():] if number else line).strip()
        if number or not rest or event != "megaminx":
            close()
        if not rest:
            continue
        if not part:
            start = n
        part.append(rest)
        if event != "megaminx" or len(part) >= MEGA_LINES or sum(len(x.split()) for x in part) >= MEGA_MOVES:
            close()
    close()
    return out


@router.post("/check")
def check(body: dict = Body(...)):
    """{event, text} -> {scrambles, errors: [{line, why}]}"""
    event, text = body.get("event"), body.get("text")
    if not isinstance(event, str) or event not in CUBES and event not in OTHERS:
        raise HTTPException(422, "no simulator for that event")
    if not isinstance(text, str) or len(text) > TEXT_MOST:
        raise HTTPException(422, "text: the scrambles, one on a line")
    parts = split(event, text)
    if not parts or len(parts) > MOST:
        raise HTTPException(422, f"paste 1 to {MOST} scrambles")
    good, bad = [], []
    for line, one in parts:
        if len(one) > ONE_MOST:
            bad.append({"line": line, "why": f"This is longer than {ONE_MOST} characters, too long for one scramble"})
            continue
        if event == "megaminx":                            # name the very line when a word on it is wrong
            found = None
            for i, row in enumerate(one.split("\n")):
                try:
                    mega.parse(row)
                except ValueError as e:
                    found = {"line": line + i, "why": str(e)}
                    break
            if found:
                bad.append(found)
                continue
        try:
            good.append(read(event, one))
        except ValueError as e:
            bad.append({"line": line, "why": str(e)})
    return {"scrambles": good, "errors": bad}
