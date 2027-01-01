"""SQLite (WAL) persistence."""
from __future__ import annotations

import json
import logging
import os
import re
import shutil
import sqlite3
import time
from contextlib import contextmanager
from pathlib import Path

SCHEMA = """
CREATE TABLE IF NOT EXISTS case_state(
  stage TEXT NOT NULL, case_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'unseen', comfort INTEGER NOT NULL DEFAULT 3,
  active_alg INTEGER NOT NULL DEFAULT 0, custom_algs TEXT NOT NULL DEFAULT '[]',
  fsrs_json TEXT, lapses INTEGER NOT NULL DEFAULT 0, reps INTEGER NOT NULL DEFAULT 0,
  due TEXT, telemetry TEXT NOT NULL DEFAULT '{}', updated TEXT,
  PRIMARY KEY(stage, case_id));
CREATE TABLE IF NOT EXISTS review_log(
  id INTEGER PRIMARY KEY AUTOINCREMENT, stage TEXT, case_id TEXT, rating INTEGER,
  recog_ms REAL, exec_ms REAL, total_ms REAL, auf_ok INTEGER, ts TEXT);
CREATE INDEX IF NOT EXISTS review_ts ON review_log(ts);
CREATE INDEX IF NOT EXISTS review_case ON review_log(stage, case_id, id);
CREATE TABLE IF NOT EXISTS confusion(
  stage TEXT, a TEXT, b TEXT, count INTEGER NOT NULL DEFAULT 0, last_ts TEXT,
  PRIMARY KEY(stage, a, b));
CREATE TABLE IF NOT EXISTS looks(
  id INTEGER PRIMARY KEY AUTOINCREMENT, stage TEXT NOT NULL, shown TEXT NOT NULL, said TEXT NOT NULL, ms REAL NOT NULL, ts TEXT);
CREATE TABLE IF NOT EXISTS rounds(
  id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, stage TEXT NOT NULL, ids TEXT NOT NULL,
  tries INTEGER NOT NULL, wrong INTEGER NOT NULL, ms REAL, ts TEXT);
CREATE TABLE IF NOT EXISTS solves(
  id INTEGER PRIMARY KEY AUTOINCREMENT, event TEXT NOT NULL, session TEXT NOT NULL DEFAULT 'main',
  scramble TEXT, time_ms REAL NOT NULL, penalty TEXT NOT NULL DEFAULT '',
  splits TEXT NOT NULL DEFAULT '[]', extra TEXT NOT NULL DEFAULT '{}', note TEXT DEFAULT '', ts TEXT);
CREATE INDEX IF NOT EXISTS solves_ev ON solves(event, session, id);
CREATE INDEX IF NOT EXISTS solves_ts ON solves(ts);
CREATE TABLE IF NOT EXISTS trash(id INTEGER PRIMARY KEY AUTOINCREMENT, solve TEXT NOT NULL, ts TEXT);
CREATE TABLE IF NOT EXISTS drills(
  id INTEGER PRIMARY KEY AUTOINCREMENT, skill TEXT NOT NULL, case_id TEXT NOT NULL, time_ms REAL NOT NULL,
  ok INTEGER NOT NULL, source TEXT NOT NULL DEFAULT 'today', ts TEXT);
CREATE TABLE IF NOT EXISTS tries(
  id INTEGER PRIMARY KEY AUTOINCREMENT, event TEXT NOT NULL, skill TEXT NOT NULL, ok INTEGER NOT NULL,
  ms REAL, slip TEXT NOT NULL DEFAULT '', ts TEXT);
CREATE INDEX IF NOT EXISTS tries_skill ON tries(event, skill, id);
CREATE TABLE IF NOT EXISTS bld_words(pair TEXT PRIMARY KEY, word TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS notes(stage TEXT NOT NULL, case_id TEXT NOT NULL, alg TEXT NOT NULL DEFAULT '', text TEXT NOT NULL, ts TEXT, PRIMARY KEY(stage, case_id, alg));
CREATE TABLE IF NOT EXISTS own_sets(id TEXT PRIMARY KEY, name TEXT NOT NULL, src TEXT NOT NULL, cases TEXT NOT NULL, ts TEXT);
CREATE TABLE IF NOT EXISTS bld_defaults(pair TEXT PRIMARY KEY, word TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS bld_ideas(pair TEXT PRIMARY KEY, words TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS milestones(stage TEXT NOT NULL, case_id TEXT NOT NULL, ts TEXT NOT NULL, PRIMARY KEY(stage, case_id));
CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT);
"""


import threading


class _Result:
    """A fully-fetched result, so no cursor is shared between threads."""
    def __init__(self, cur: sqlite3.Cursor):
        self._rows = cur.fetchall() if cur.description else []
        self.rowcount, self.lastrowid = cur.rowcount, cur.lastrowid
        self._i = 0

    def fetchone(self):
        r = self._rows[self._i] if self._i < len(self._rows) else None
        self._i += 1
        return r

    def fetchall(self):
        return self._rows

    def __iter__(self):
        return iter(self._rows)


class LockedConnection:
    """One SQLite connection shared by FastAPI's worker threads: every statement (and every ``with con:``
    transaction) runs under one re-entrant lock."""
    def __init__(self, con: sqlite3.Connection):
        self._con, self._lock, self._depth = con, threading.RLock(), 0
        self.path, self._swaps, self._quiet, self._one = None, 0, 0, False
        self.doubt: Path | None = None           # the file before a repair after which rows may be missing

    def locked(self):
        """Holds the lock without beginning or ending a transaction."""
        return self._lock

    def replace_with(self, other: "LockedConnection") -> None:
        """Everyone who holds this object now reads and writes the other database (see app/profiles.py)."""
        with self._lock:
            self._con.commit()
            old, self._con, self.path, self._swaps, self._quiet = self._con, other._con, other.path, self._swaps + 1, 0
            self.doubt = other.doubt
            old.close()

    def version(self) -> tuple:
        """Differs after every write, from here or from another program, and after a switch of the database. While it stays
        the same, whatever was worked out from the data is still right."""
        with self._lock:
            return self._swaps, self._con.total_changes - self._quiet, self._con.execute("PRAGMA data_version").fetchone()[0]

    def execute_quietly(self, sql, params=()):
        """For what the page remembers about itself, such as the page you left: nothing is worked out from it, so
        ``version()`` stays the same."""
        with self._lock:
            before = self._con.total_changes
            out = _Result(self._con.execute(sql, params))
            self._quiet += self._con.total_changes - before
            return out

    def close(self):
        with self._lock:
            self._con.close()

    def execute(self, sql, params=()):
        with self._lock:
            return _Result(self._con.execute(sql, params))

    def executescript(self, sql):
        with self._lock:
            self._con.executescript(sql)

    def commit(self):
        with self._lock:
            if not self._one:
                self._con.commit()

    @contextmanager
    def as_one(self):
        """Like ``with con:``, but what is called inside cannot commit a part of it either: everything is stored, or nothing."""
        with self:
            before, self._one = self._one, True
            try:
                yield self
            finally:
                self._one = before

    def __enter__(self):
        self._lock.acquire()
        try:
            if not self._depth:              # another thread's write that is waiting for its commit is not ours to undo
                self._con.commit()
        except BaseException:
            self._lock.release()             # __exit__ is not called when this fails
            raise
        self._depth += 1
        return self

    def __exit__(self, exc_type, exc, tb):
        try:
            self._depth -= 1
            if not self._depth:              # one inside another is part of the outer one
                if exc_type is None:
                    try:
                        self._con.commit()
                    except BaseException:
                        self._con.rollback()
                        raise
                else:
                    self._con.rollback()
        finally:
            self._lock.release()


def set_aside(path: str | Path) -> Path | None:
    """A database file that is damaged is put next to where it was, with what SQLite kept beside it. None when that fails."""
    path, stamp = Path(path), time.strftime("%Y%m%d-%H%M%S")
    aside = path.with_name(f"{path.name}.broken-{stamp}")
    try:
        path.rename(aside)
        for end in ("-wal", "-shm"):             # the -wal can hold the last changes, so it stays with its file
            beside = path.with_name(path.name + end)
            if beside.exists():
                beside.rename(aside.with_name(aside.name + end))
    except OSError:
        return None
    return aside


def connect_or_begin(path: str | Path) -> tuple[LockedConnection, Path | None]:
    """Opens the database. One that is damaged is put aside and an empty one begun, so that the app opens
    and a backup can be chosen; the second value then says where the damaged file is."""
    try:
        return connect(path), None
    except sqlite3.OperationalError:             # locked, no room, no rights: nothing is wrong with the file
        raise
    except sqlite3.DatabaseError:
        aside = set_aside(path)
        if not aside:
            raise
        return connect(path), aside


SOUND, INDEX, ROWS = "sound", "index", "rows"          # what is wrong with a file: nothing, only an index, or perhaps rows
MOST_LINES = 200


def _state(raw: sqlite3.Connection) -> str:
    """An index can be built again from its table. Anything else may have cost rows, also when no read fails: a table whose tree
    lost a branch is read to its end without an error, and the rows that are gone are in pages that belong to nothing."""
    try:
        said = raw.execute(f"PRAGMA quick_check({MOST_LINES})").fetchall()
    except sqlite3.OperationalError:
        raise
    except sqlite3.DatabaseError:
        return ROWS                                       # the check itself gives up; copying shows what can be read
    lines = [line for r in said for line in r[0].splitlines() if line != "ok" and not line.startswith("***")]
    if not lines:
        return SOUND
    indexes = {str(r[0]) for r in raw.execute("SELECT rootpage FROM sqlite_master WHERE type='index'")}
    unused, other = [], []
    for line in lines:
        page = re.fullmatch(r"Page (\d+): never used", line)
        unused.append(int(page[1])) if page else other.append(line)

    def of_index(line):
        tree = re.match(r"Tree (\d+) ", line)
        return tree[1] in indexes if tree else bool(re.search(r"(missing from|entries in|entry in) index ", line))
    if len(lines) >= MOST_LINES or not all(map(of_index, other)) or _hold_rows(raw, unused):
        return ROWS
    return INDEX if other else SOUND                      # an empty page that belongs to nothing is only wasted room


def _hold_rows(raw: sqlite3.Connection, pages: list[int]) -> bool:
    """Whether one of these pages is a part of a table, by its first byte."""
    if not pages:
        return False
    if raw.execute("PRAGMA wal_checkpoint(FULL)").fetchone()[0]:
        return True                                      # something else uses the file, so its pages cannot be looked at
    size = raw.execute("PRAGMA page_size").fetchone()[0]
    with open(raw.execute("PRAGMA database_list").fetchone()[2], "rb") as f:
        for page in pages:
            f.seek((page - 1) * size)
            if f.read(1) in (b"\x05", b"\x0d"):
                return True
    return False


def _written_anew(raw: sqlite3.Connection, path: Path) -> tuple[Path, int]:
    """Every row of every table in a new file next to the old one, and how many rows did not fit. What is wrong with an index stays
    behind, for the indexes are built again. Raises sqlite3.DatabaseError when a row cannot be read."""
    new, lost = path.with_name(path.name + ".new"), 0
    new.unlink(missing_ok=True)
    fresh = sqlite3.connect(str(new))
    try:
        parts = raw.execute("SELECT type, name, sql FROM sqlite_master WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%'").fetchall()
        for _, name, sql in [x for x in parts if x[0] == "table"]:
            fresh.execute(sql)
            lost += _copy(raw, fresh, name)
        for _, _, sql in [x for x in parts if x[0] != "table"]:
            fresh.execute(sql)
        try:
            counters = [tuple(r) for r in raw.execute("SELECT name, seq FROM sqlite_sequence")]
        except sqlite3.DatabaseError:
            counters = []                                # each counter is at its highest row already
        for name, seq in counters:
            fresh.execute("UPDATE sqlite_sequence SET seq=max(seq,?) WHERE name=?", (seq, name))
            fresh.execute("INSERT INTO sqlite_sequence(name,seq) SELECT ?,? WHERE NOT EXISTS(SELECT 1 FROM sqlite_sequence WHERE name=?)", (name, seq, name))
        fresh.commit()
        if _state(fresh) != SOUND:
            raise sqlite3.DatabaseError("the database could not be repaired")
    except BaseException:
        fresh.close()
        new.unlink(missing_ok=True)
        raise
    fresh.close()
    return new, lost


def _copy(raw: sqlite3.Connection, fresh: sqlite3.Connection, name: str) -> int:
    """Copies a table. A broken index can have let in two rows with one key: then the newer one stays. Gives the rows left out."""
    def rows():
        return raw.execute(f'SELECT * FROM "{name}" NOT INDEXED')
    into = f'INTO "{name}" VALUES({",".join("?" * len(rows().description))})'
    try:
        fresh.executemany(f"INSERT {into}", (tuple(r) for r in rows()))
        return 0
    except sqlite3.IntegrityError:
        fresh.execute(f'DELETE FROM "{name}"')
    read = 0
    for r in rows():
        read += 1
        try:
            fresh.execute(f"INSERT OR REPLACE {into}", tuple(r))
        except sqlite3.IntegrityError:
            pass
    return read - fresh.execute(f'SELECT COUNT(*) FROM "{name}"').fetchone()[0]


def _swap(new: Path, path: Path) -> Path:
    """Puts the new file in the place of the old one, which stays as `.before-repair-…`. There is a file at `path` at every moment."""
    old = path.with_name(f"{path.name}.before-repair-{time.strftime('%Y%m%d-%H%M%S')}")
    if path.with_name(path.name + "-wal").exists():
        raise OSError("something else has the database open")
    try:
        os.link(path, old)
    except OSError:
        shutil.copy2(path, old)
    try:
        os.replace(new, path)
    except OSError:
        old.unlink(missing_ok=True)
        raise
    return old


def _open(path: str | Path) -> sqlite3.Connection:
    raw = sqlite3.connect(str(path), check_same_thread=False)
    try:
        raw.row_factory = sqlite3.Row
        raw.execute("PRAGMA journal_mode=WAL")
        raw.executescript(SCHEMA)
        if "angle" not in {r[1] for r in raw.execute("PRAGMA table_info(review_log)")}:
            raw.execute("ALTER TABLE review_log ADD COLUMN angle INTEGER")     # the angle a recognition answer was shown at
    except sqlite3.Error:
        raw.close()                                      # or Windows keeps the file locked
        raise
    return raw


def connect(path: str | Path) -> LockedConnection:
    """Opens the database. When something in it is wrong but every row can be read, it is written anew and the old file is kept as
    `.before-repair-…`. When rows may be missing all the same, `doubt` is the old file and the app says so. Raises
    sqlite3.DatabaseError when a part cannot be read."""
    raw, path = _open(path), Path(path)
    state, new, lost, doubt = SOUND, None, 0, None
    try:
        # a bad page inside a table shows only once it is read: then the app would open without its data, or not at all
        state = _state(raw)
        if state != SOUND:
            new, lost = _written_anew(raw, path)
    except (sqlite3.OperationalError, OSError) as e:
        logging.error("the database is damaged and could not be repaired: %s", e)        # no room for a second file: most may still be readable
    except sqlite3.Error:
        raw.close()
        raise
    if new:
        raw.close()
        try:
            old = _swap(new, path)
            logging.error("the database was repaired (%s, %s rows left out), the old file is %s", state, lost, old.name)
            doubt = old if state == ROWS or lost else None
        except OSError as e:
            new.unlink(missing_ok=True)                  # something else holds the file: go on with it as it is
            logging.error("the repaired database could not be put in its place: %s", e)
        raw = _open(path)
    con = LockedConnection(raw)
    con.path, con.doubt = path, doubt
    return con


def row_to_state(r: sqlite3.Row) -> dict:
    d = dict(r)
    d["custom_algs"] = json.loads(d["custom_algs"])
    d["telemetry"] = json.loads(d["telemetry"])
    raw = d.pop("fsrs_json")
    d["fsrs"] = json.loads(raw) if raw else None
    return d
