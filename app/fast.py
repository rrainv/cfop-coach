"""Big answers that seldom change, kept as the bytes that are sent.

FastAPI walks through every value of an answer before it writes the JSON, which for a library of a few hundred cases
takes longer than everything else, and holds up all other requests meanwhile."""
from __future__ import annotations

import json
import threading
from typing import Callable

from fastapi import Response

_kept: dict[str, tuple[object, bytes]] = {}
_lock = threading.Lock()


def answer(name: str, make: Callable[[], object], key: object = None) -> Response:
    """The JSON of ``make()``. It is made again only when ``key`` differs from the last time; one is kept per name."""
    with _lock:
        had = _kept.get(name)
    if had is None or had[0] != key:
        had = (key, json.dumps(make(), ensure_ascii=False, separators=(",", ":")).encode("utf-8"))
        with _lock:
            _kept[name] = had
    return Response(had[1], media_type="application/json")
