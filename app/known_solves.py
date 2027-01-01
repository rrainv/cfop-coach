"""Which solves of an import are here already, also when they lie in the trash or you changed a penalty, a session or its name since."""
from __future__ import annotations

import json
import math
from collections import Counter
from difflib import SequenceMatcher

ENOUGH, PART = 10, .8                       # a list of bare times is known elsewhere, or with gaps, from this many equal times and this part of it


def hundredths(ms: float) -> int:
    """A time as a text export keeps it."""
    return math.floor(ms / 10 + .5)


def line(scramble) -> str:
    return " ".join((scramble or "").split())


def _near(ms: float) -> tuple[int, ...]:
    """12.345 is 12.35 in one export and 12.34 in another."""
    h = hundredths(ms)
    return (h, h + 1) if ms % 10 == 0 else (h, h - 1) if ms % 10 >= 5 else (h,)


class Known:
    """``here`` and ``gone`` (the trash): rows with id, session, scramble, time_ms and ts, all of one event."""

    def __init__(self, here: list[dict], gone: list[dict]):
        self._dated, self._scrambled = (Counter(), Counter()), (Counter(), Counter())
        self._sessions: dict[str, list] = {}
        for place, rows in enumerate((here, gone)):
            for r in rows:
                self._dated[place][r["ts"], r["time_ms"], r["scramble"]] += 1
                self._scrambled[place][hundredths(r["time_ms"]), line(r["scramble"])] += 1
                self._sessions.setdefault(r["session"], []).append((r.get("id") or 0, hundredths(r["time_ms"]), place))
        for rows in self._sessions.values():
            rows.sort()

    def find(self, ms: float, scramble, when: str | None) -> int | None:
        """0: here, 1: in the trash, None: not known. Each solve here answers for one of the file. ``when``: its date, if it has one."""
        if when is not None:
            for place, kept in enumerate(self._dated):
                if kept[key := (when, ms, scramble)] > 0:
                    kept[key] -= 1
                    self._scrambled[place][hundredths(ms), line(scramble)] -= 1
                    return place
        if text := line(scramble):
            for place, kept in enumerate(self._scrambled):
                for h in _near(ms):
                    if kept[h, text] > 0:
                        kept[h, text] -= 1
                        return place
        return None

    def repeated(self, name: str, times: list[int]) -> dict[int, int]:
        """For bare times, where one equal time proves nothing: {place in the list: 0 or 1, as in ``find``} of those that are known."""
        best: dict[int, int] = {}
        mine = self._sessions.get(name, [])
        for old in (mine, [r for r in mine if not r[2]]):
            had = [h for _, h, _ in old]
            n = min(len(times), len(had))
            if n > len(best) and times[:n] == had[:n]:                    # the same list again, or a longer one
                best = {i: old[i][2] for i in range(n)}
            if len(times) > max(1, len(best)) and had[-len(times):] == times:       # a list that was added after another
                best = {i: r[2] for i, r in enumerate(old[-len(times):])}
        for old in self._sessions.values() if len(times) >= ENOUGH and len(best) < len(times) else ():
            had = [h for _, h, _ in old]
            need = max(ENOUGH, PART * min(len(had), len(times)))
            if (Counter(had) & Counter(times)).total() < need:
                continue
            same = [(a + i, b + i) for a, b, size in SequenceMatcher(None, had, times, autojunk=False).get_matching_blocks() for i in range(size)]
            if len(same) < need or any(x[-1] - x[0] + 1 > len(same) / PART for x in zip(*same)):       # far apart: found by chance
                continue
            if len(same) > len(best):
                at = {b: old[a][2] for a, b in same}
                best = {i: at.get(i) for i in range(min(at), max(at) + 1)}        # what lacks in between was deleted here
        if len(best) >= ENOUGH:                                           # the first or the last of a known list may lie in the trash, under an older name
            thrown = Counter(h for rows in self._sessions.values() for _, h, place in rows if place) - Counter(times[i] for i, place in best.items() if place)
            for i, place in best.items():
                if place is None:
                    best[i] = int(thrown[times[i]] > 0)
                    thrown[times[i]] -= best[i]
            for i, step in ((min(best) - 1, -1), (max(best) + 1, 1)):
                while 0 <= i < len(times) and thrown[times[i]] > 0:
                    thrown[times[i]] -= 1
                    best[i], i = 1, i + step
        return best


def read(con, events: tuple[str, ...]) -> Known:
    marks = ",".join("?" * len(events))
    here = [dict(r) for r in con.execute(f"SELECT id,session,scramble,time_ms,ts FROM solves WHERE event IN ({marks}) ORDER BY id", events)]
    gone = []
    for r in con.execute("SELECT solve FROM trash"):
        try:
            s = json.loads(r["solve"])
            if s["event"] in events:
                gone.append({"id": s.get("id"), "session": s["session"], "scramble": s["scramble"], "time_ms": float(s["time_ms"]), "ts": s["ts"]})
        except (ValueError, TypeError, KeyError):
            continue                                                      # one that cannot be read answers for nothing
    return Known(here, gone)
