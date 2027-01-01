"""Solves from other timer apps: the export files of Twisty Timer, CubeDesk and Acubemy.

Only the layout of their files is known here; the reading is our own. Every reader gives the same groups as app/cstimer.py:
[{'name', 'event', 'solves': [{'time_ms', 'penalty', 'scramble', 'note', 'ts'}]}], with the time before a +2 and ts in seconds."""
from __future__ import annotations

import csv
import io
import math
import re
from datetime import datetime

from .cstimer import LONGEST, _scramble, _time_to_ms, _whole

TWISTY = "Puzzle,Category,Time(millis),Date(millis),Scramble,Penalty,Comment"
EVENT = {"222": "2x2", "333": "3x3", "444": "4x4", "555": "5x5", "666": "6x6", "777": "7x7", "mega": "megaminx", "minx": "megaminx", "pyra": "pyra", "pyram": "pyra",
         "skewb": "skewb", "sq1": "square1", "fto": "fto", "333oh": "3x3-oh", "333bl": "3bld"}
# Twisty Timer has no events of its own for these: people make a category for them
CATEGORY = {"oh": "3x3-oh", "one handed": "3x3-oh", "one-handed": "3x3-oh", "bld": "3bld", "blind": "3bld", "blindfolded": "3bld", "3bld": "3bld", "3x3 oh": "3x3-oh", "3x3 bld": "3bld"}
MAX_TS = 2e10                                # seconds: later than this is no date


def _line(scramble) -> str | None:
    return " ".join(_whole(scramble).split()) or None if isinstance(scramble, str) else None


def _solve(ms, penalty, scramble, note, ts) -> dict | None:
    """One solve, or None when its time is none. `ms` is the time without the 2 seconds."""
    if isinstance(ms, bool) or not isinstance(ms, (int, float)) or not math.isfinite(ms) or not 0 <= ms < LONGEST:
        return None
    good = isinstance(ts, (int, float)) and not isinstance(ts, bool) and math.isfinite(ts) and 0 < ts < MAX_TS
    return {"time_ms": round(float(ms), 1), "penalty": penalty if ms else "DNF", "scramble": _line(scramble), "note": _whole(note).strip() if isinstance(note, str) else "", "ts": ts if good else None}


class _Groups:
    def __init__(self):
        self.at = {}

    def add(self, event, name, solve):
        if solve:
            self.at.setdefault((event, name), []).append(solve)

    def list(self):
        return [{"event": e, "name": n, "solves": s} for (e, n), s in self.at.items()]


def _twisty_rows(text: str):
    """The quoted rows of Twisty Timer. It writes a quote inside a comment as it is, and a comment can have several lines, so
    a row goes on until the next line that begins like one."""
    row, more = None, []
    for line in text.splitlines():
        cells = line.split('";"', 6)
        if line.startswith('"') and len(cells) == 7 and re.fullmatch(r"\d{1,15}", cells[2], re.A) and re.fullmatch(r"-?\d{1,15}", cells[3], re.A):
            if row:
                yield [*row[:6], "\n".join([row[6], *more])]
            row, more = cells, []
        elif row:
            more.append(line)
    if row:
        yield [*row[:6], "\n".join([row[6], *more])]


def twisty(text: str) -> list[dict] | None:
    """Its backup, with every puzzle and category. None for another file."""
    text = text.lstrip("\ufeff \r\n")
    if not text.startswith(TWISTY):
        return None
    out = _Groups()
    for puzzle, category, time, date, scramble, penalty, comment in _twisty_rows(text):
        puzzle, category = puzzle[1:], category.strip() or "Normal"
        if penalty not in ("0", "1", "2"):                     # 10 is a solve whose time it hides, one of an alg
            continue
        event = EVENT.get(puzzle, "free")
        if puzzle == "333":
            event = CATEGORY.get(category.lower(), event)
        ms, name = int(time), category if event != "free" else f"{puzzle} {category}"
        comment = comment.rstrip()
        out.add(event, _whole(name), _solve(ms - 2000 if penalty == "1" else ms, ["", "+2", "DNF"][int(penalty)], scramble, comment[:-1] if comment.endswith('"') else comment, int(date) / 1000))
    return out.list()


def _iso(text) -> float | None:
    try:
        return datetime.fromisoformat(text.strip().replace("Z", "+00:00")).timestamp()
    except (AttributeError, ValueError, OverflowError, OSError):
        return None


def twisty_list(text: str) -> list[dict] | None:
    """What it gives to other programs: "time";"scramble";"date", and "DNF" after it. One puzzle, and it does not say which."""
    lines = [x.strip() for x in text.lstrip("\ufeff").splitlines() if x.strip()]
    if not lines or not re.match(r'"[\dh:. ]{1,20}";"', lines[0]):
        return None
    out = []
    for line in lines:
        cells = line.strip('"').split('";"')
        try:
            ms = _time_to_ms(re.sub(r"^(\d+)h (?=\d+:)", r"\1:", cells[0]))
        except ValueError:
            continue
        solve = _solve(ms, "DNF" if cells[3:4] == ["DNF"] else "", _scramble(cells[1]) if len(cells) > 1 else None, "", _iso(cells[2]) if len(cells) > 2 else None)
        if solve:
            out.append(solve)
    return out


def _acubemy_rows(data) -> list[dict] | None:
    if isinstance(data, str):
        text = data.lstrip("\ufeff \r\n")
        first = text.split("\n", 1)[0].strip().lower()
        if "total_time" not in first or "date" not in first:
            return None
        return [dict(r) for r in csv.DictReader(io.StringIO(text))]
    rows = [r for r in data if isinstance(r, dict)] if isinstance(data, list) else []
    return rows if rows and any("total_time" in r for r in rows) else None


def acubemy(data) -> list[dict] | None:
    """A table or a list of 3x3 solves, one row each. None for another file."""
    rows = _acubemy_rows(data)
    if rows is None:
        return None
    out = _Groups()
    for r in rows:
        total = r.get("total_time")
        if isinstance(total, str):
            total = int(total) if re.fullmatch(r"\s*\d{1,15}\s*", total, re.A) else None
        name = r.get("session_name")
        out.add("3x3", _whole(name).strip() or "main" if isinstance(name, str) else "main", _solve(total, "", r.get("scramble"), "", _iso(r.get("date"))))
    return out.list()


def _cubedesk_old(data: dict) -> list[dict]:
    """The first kind of file it had: every solve a row without names."""
    names = ("time", "raw_time", "event_type", "scramble", "session_id", "started_at", "ended_at", "id", "dnf", "plus_two", "notes", "trainer_name")
    sessions = data["timer"].get("sessionMap")
    out = []
    for s in sessions.values() if isinstance(sessions, dict) else []:
        solves = s.get("solves") if isinstance(s, dict) else None
        for rows in solves.values() if isinstance(solves, dict) else []:
            for row in rows if isinstance(rows, list) else []:
                if isinstance(row, list):
                    out.append({**dict(zip(names, row)), "session": s.get("name")})
    return out


def cubedesk(data) -> list[dict] | None:
    """Its backup, with every session; a session with several puzzles becomes one for each. None for another file."""
    if not isinstance(data, dict):
        return None
    if isinstance(data.get("solves"), list) and isinstance(data.get("sessions"), list):
        names = {s["id"]: s.get("name") for s in data["sessions"] if isinstance(s, dict) and isinstance(s.get("id"), (str, int))}
        rows = [{**r, "session": names.get(r.get("session_id")) if isinstance(r.get("session_id"), (str, int)) else None} for r in data["solves"] if isinstance(r, dict)]
    elif isinstance(data.get("timer"), dict):
        rows = _cubedesk_old(data)
    else:
        return None
    out = _Groups()
    for r in rows:
        if r.get("trainer_name"):                              # a case from its trainer, not a solve
            continue
        plus, raw, time = bool(r.get("plus_two")), r.get("raw_time"), r.get("time")
        if not isinstance(raw, (int, float)):                  # the time shown has the 2 seconds in it
            raw = time - 2 if plus and isinstance(time, (int, float)) else time
        dnf = bool(r.get("dnf")) or isinstance(time, (int, float)) and time < 0
        raw = raw * 1000 if isinstance(raw, (int, float)) and not isinstance(raw, bool) else None
        if dnf and (raw is None or raw < 0):
            raw = 0
        puzzle = _whole(str(r.get("event_type") or r.get("cube_type") or "333"))
        event, name = EVENT.get(puzzle, "free"), r.get("session")
        name = _whole(name).strip() or "main" if isinstance(name, str) else "main"
        ended = r.get("ended_at") or r.get("started_at")
        if isinstance(ended, str) and re.fullmatch(r"\d{1,15}", ended, re.A):
            ended = int(ended)
        out.add(event, name if event != "free" else f"{puzzle} {name}", _solve(raw, "DNF" if dnf else "+2" if plus else "", r.get("scramble"), r.get("notes"), ended / 1000 if isinstance(ended, (int, float)) else None))
    return out.list()


def read(data) -> tuple[str, list[dict]] | None:
    """(the app it is from, its sessions), or None when it is none of them. `data` is the text, or what the JSON in it says."""
    if isinstance(data, str):
        for name, reader in (("Twisty Timer", twisty), ("Acubemy", acubemy)):
            if (groups := reader(data)) is not None:
                return name, groups
        return None
    for name, reader in (("CubeDesk", cubedesk), ("Acubemy", acubemy)):
        if (groups := reader(data)) is not None:
            return name, groups
    return None
