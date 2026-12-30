"""The word for every letter pair from CoLPI (Roman Strakhov, bestsiteever.net/colpi), as a start for people without a list.

The words are not part of this project. They are fetched once, when the user asks for them, and kept on this computer as
defaults: a word of your own always comes first, pair by pair. The list was voted for by cubers, so a few words are crude;
those pairs stay empty unless the user wants them too."""
from __future__ import annotations

import csv
import hashlib
import http.client
import io
import re
import time
import urllib.request

from fastapi import APIRouter, Body, HTTPException

router = APIRouter()
URL = "https://bestsiteever.net/colpi/export/csv"
MOST, ENOUGH = 200_000, 400                    # bytes that a list can have, and words that a whole one has at least
# first 10 digits of the SHA-256 of words that are left out, so that the words are not written down here
CRUDE = frozenset("""
    2062f80093 665cb762e3 d75a838dc7 594810adcb e5add58bef 6ac3c336e4 c80bd9c790 fd70ad909b 32c2aaad55 8ca2dcb019
    4426e54cf6 24a63bdcc0 395facfa08 4d9128c239 7bc671151c 354c163b9b 98d44e13f4 0508a63444 586acb3c6b a008b48962
    1ac2d3568d f6952d6eef 796e43a5a8 13a465fc66 ad505b0be8 8c5c043913 85fc17f706 2a6937d721 9ae315a94e c2c3b68b48
    566f532d48
""".split())


def _main():
    from . import main                       # main includes this router, so it is imported when a request comes
    return main


def _mark(text: str) -> str:
    return hashlib.sha256(text.encode()).hexdigest()[:10]


def crude(word: str) -> bool:
    return any(_mark(x) in CRUDE for x in {word, *re.findall(r"[^\W\d_]+", word)})


def read(text: str) -> dict[str, str]:
    """{pair: word} from the grid: the second letter across the top, the first down the side."""
    rows = list(csv.reader(io.StringIO(text.lstrip("\ufeff"))))
    out: dict[str, str] = {}
    for r in rows[1:]:
        for second, word in zip(rows[0][1:], r[1:]):
            word = " ".join(word.strip(' "').lower().split())
            if re.fullmatch("[A-Z]{2}", r[0] + second) and word:
                out[r[0] + second] = word[:120]
    return out


def fetch() -> str:
    req = urllib.request.Request(URL, headers={"User-Agent": "cfop-coach"})
    data, until = b"", time.monotonic() + 30                 # a page that only drips would hold up a restore or a change of profile
    with urllib.request.urlopen(req, timeout=8) as r:
        while len(data) <= MOST and (more := r.read1(65536)):
            data += more
            if time.monotonic() > until:
                raise ValueError("too slow")
    if len(data) > MOST:
        raise ValueError("too large")
    return data.decode("utf-8", "replace")


@router.get("/api/bld/defaults")
def defaults():
    """The word a pair has as long as you have none of your own."""
    return {r["pair"]: r["word"] for r in _main().con.execute("SELECT pair,word FROM bld_defaults")}


@router.post("/api/bld/defaults")
def load_defaults(body: dict = Body({})):
    """Fetch the list. ``all`` keeps the crude words too."""
    main = _main()
    try:
        words = read(fetch())
    except (OSError, ValueError, csv.Error, http.client.HTTPException):
        raise HTTPException(502, "The list could not be fetched. Check your connection and try again.")
    if len(words) < ENOUGH:
        raise HTTPException(502, "The page answered with something that is not the list. Nothing was changed.")
    kept = {p: w for p, w in words.items() if body.get("all") or not crude(w)}
    with main.con:
        main.con.execute("DELETE FROM bld_defaults")
        for row in kept.items():
            main.con.execute("INSERT INTO bld_defaults(pair,word) VALUES(?,?)", row)
    return {"words": len(kept), "left_out": len(words) - len(kept)}


@router.delete("/api/bld/defaults")
def drop_defaults():
    main = _main()
    with main.con:
        main.con.execute("DELETE FROM bld_defaults")
    return {"words": 0}
