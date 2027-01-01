"""Parse csTimer exports (JSON export file or a plain list of times) into our solve records."""
from __future__ import annotations

import csv
import json
import re
from datetime import datetime

SCR_EVENT = {"333": "3x3", "333ni": "3bld", "444bld": "4bld", "555bld": "5bld", "333oh": "3x3-oh", "222so": "2x2", "pyrso": "pyra", "skbso": "skewb", "mgmp": "megaminx", "sqrs": "square1", "444wca": "4x4", "444m": "4x4", "555wca": "5x5", "666wca": "6x6", "777wca": "7x7", "ftoso": "fto", "fto": "fto", "oll": "oll", "pll": "pll", "f2l": "f2l", "coll": "coll", "zbll": "zbll", "lsll2": "lsll", "2gen": "rug", "corners": "corners", "edges": "edges", "easyc": "easycross"}
LONGEST = 1e15                           # milliseconds: a time from here on is no time, and a backup would refuse it
WAS_FREE = {"oll", "pll", "f2l", "coll", "zbll", "lsll", "rug", "corners", "edges", "easycross"}
# a word of a scramble on any puzzle here: R, Uw2, 3Rw', BR', R++, D--, (1,0), -3,-1 and /
_MOVE = re.compile(r"\d?(?:B[RL]|[UDFBRLMESudfbrlxyz]w?)\d?'?|[RD](?:\+\+|--)|\(?-?\d+,-?\d+\)?|/")


def _time_to_ms(tok: str) -> float:
    m = re.fullmatch(r"(?:(?:(\d+):)?(\d+):)?(\d+(?:\.\d+)?)", tok.replace(",", ".", 1))
    if not m:
        raise ValueError(f"bad time {tok!r}")
    return round((int(m.group(1) or 0) * 3600 + int(m.group(2) or 0) * 60 + float(m.group(3))) * 1000, 1)


def _scramble(rest: str) -> str | None:
    """What follows a time, when every word of it is a turn."""
    words = rest.split()
    return " ".join(words) if words and all(_MOVE.fullmatch(w) for w in words) else None


def parse_csv(text: str) -> list[dict] | None:
    """A table with a heading: the export of this app or of csTimer. None for anything else."""
    lines = text.lstrip("\ufeff").splitlines()
    first = lines[0].lower() if lines else ""
    if "time" not in first or not first.startswith(("number,", "no.;", "no.,")):
        return None
    out = []
    for raw in csv.DictReader(lines, delimiter=";" if ";" in first else ","):
        row = {str(k).strip().lower(): (v or "").strip() for k, v in raw.items() if isinstance(v, str)}
        shown = re.sub(r"^'(?=[=+@-])", "", row.get("time", ""))
        got = parse_text(shown)
        if not got:
            continue
        solve, scramble = got[0], _scramble(re.sub(r"^'", "", row.get("scramble", "")))
        try:
            when = datetime.fromisoformat(row.get("date", "")).timestamp()
        except (ValueError, OverflowError, OSError):
            when = None
        out.append({**solve, "scramble": scramble, "note": re.sub(r"^'(?=[=+@-])", "", row.get("comment", "")), "date": when})
    return out


def parse_text(text: str) -> list[dict]:
    """One solve per line: '12.34', '1:02.50', '12.34+' (+2), 'DNF', optionally followed by a scramble."""
    table = parse_csv(text)
    if table is not None:
        return table
    out = []
    for line in text.splitlines():
        line = line.strip()
        if not line:
            continue
        note, comment = "", re.match(r"^(?:\d+[.)]\s+)?[^\s\[]+\[(.*)\]", line)        # csTimer: 12.34[comment]
        if comment:
            note, line = comment.group(1), line[:comment.start(1) - 1] + " " + line[comment.end():]
        tok = re.sub(r"^\d+[.)]\s+", "", line).split()[0] if re.match(r"^\d+[.)]\s+\S", line) else line.split()[0]
        pen, scramble = "", _scramble(re.sub(r"^\d+[.)]\s+(?=\S)", "", line)[len(tok):])
        if tok.upper().startswith("DNF"):
            m = re.search(r"\(([\d:.]+)\)", line)
            try:
                ms = _time_to_ms(m.group(1)) if m else 0.0
                ms = ms if ms < LONGEST else 0.0
            except ValueError:
                ms = 0.0
            out.append({"time_ms": ms, "penalty": "DNF", "scramble": scramble, "note": note, "ts": None})
            continue
        if tok.endswith("+"):
            tok, pen = tok[:-1], "+2"
        try:
            ms = _time_to_ms(tok)
        except ValueError:
            continue
        if not 0 < ms < LONGEST or pen and ms <= 2000:                        # no time at all; with +2 the time shown has the 2 seconds in it
            continue
        out.append({"time_ms": ms - (2000 if pen else 0), "penalty": pen, "scramble": scramble, "note": note, "ts": None})
    return out


def _whole(text: str) -> str:
    """Without half an emoji, which the database cannot hold."""
    return text.encode("utf-8", "ignore").decode("utf-8")


def parse_json(data: dict) -> list[dict]:
    """-> [{'name', 'event', 'solves': [...]}] for every sessionN in a csTimer export."""
    props = {}
    try:
        props = json.loads(data.get("properties", {}).get("sessionData", "{}")) if isinstance(data.get("properties"), dict) else {}
    except (TypeError, ValueError):
        props = {}
    if not isinstance(props, dict):
        props = {}
    sessions = []
    for key in sorted((k for k in data if re.fullmatch(r"session\d+", k)), key=lambda k: int(k[7:])):
        n = key[7:]
        meta = props.get(n) if isinstance(props.get(n), dict) else {}
        opt = meta.get("opt") if isinstance(meta.get("opt"), dict) else {}
        scr = str(opt.get("scrType", "333"))
        if scr == "333fm":                                   # csTimer keeps a count of moves there, and no solution to check
            continue
        solves = []
        for s in data[key] if isinstance(data[key], list) else []:
            try:
                (pen, t), scramble = s[0][:2], s[1] if len(s) > 1 else None
                t = float(t)
            except (TypeError, ValueError, IndexError, KeyError, OverflowError):
                continue
            if not 0 <= t < LONGEST:
                continue
            penalty = "DNF" if pen == -1 or t == 0 else "+2" if pen == 2000 else ""      # no time is never a best
            solves.append({"time_ms": t, "penalty": penalty, "scramble": _whole(scramble) if isinstance(scramble, str) and scramble else None,
                           "note": _whole(s[2]) if len(s) > 2 and isinstance(s[2], str) else "",
                           "ts": s[3] if len(s) > 3 else None})
        sessions.append({"name": _whole(str(meta.get("name", n))), "event": SCR_EVENT.get(scr, "free"), "solves": solves})
    return sessions
