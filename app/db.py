"""SQLite (WAL) persistence."""
from __future__ import annotations

import json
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

    def locked(self):
        """Holds the lock without beginning or ending a transaction."""
        return self._lock

    def replace_with(self, other: "LockedConnection") -> None:
        """Everyone who holds this object now reads and writes the other database (see app/profiles.py)."""
        with self._lock:
            self._con.commit()
            old, self._con, self.path, self._swaps, self._quiet = self._con, other._con, other.path, self._swaps + 1, 0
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


def _sound(raw: sqlite3.Connection) -> bool:
    """A page that belongs to nothing is only wasted room, and no reason to touch the file."""
    said = [r[0] for r in raw.execute("PRAGMA quick_check(50)")]
    return all(line == "ok" or line.startswith("***") or line.endswith("never used") for text in said for line in text.splitlines())


def _written_anew(raw: sqlite3.Connection, path: Path) -> Path:
    """Every row of every table in a new file next to the old one. What is wrong with an index stays behind, for the indexes are
    built again. Raises sqlite3.DatabaseError when a row cannot be read."""
    new = path.with_name(path.name + ".new")
    new.unlink(missing_ok=True)
    fresh = sqlite3.connect(str(new))
    try:
        parts = raw.execute("SELECT type, name, sql FROM sqlite_master WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%'").fetchall()
        for _, name, sql in [x for x in parts if x[0] == "table"]:
            fresh.execute(sql)
            rows = raw.execute(f'SELECT * FROM "{name}" NOT INDEXED')
            fresh.executemany(f'INSERT INTO "{name}" VALUES({",".join("?" * len(rows.description))})', (tuple(r) for r in rows))
        for _, _, sql in [x for x in parts if x[0] != "table"]:
            fresh.execute(sql)
        if raw.execute("SELECT 1 FROM sqlite_master WHERE name='sqlite_sequence'").fetchone():
            fresh.execute("DELETE FROM sqlite_sequence")
            fresh.executemany("INSERT INTO sqlite_sequence VALUES(?,?)", [tuple(r) for r in raw.execute("SELECT name, seq FROM sqlite_sequence")])
        fresh.commit()
        if not _sound(fresh):
            raise sqlite3.DatabaseError("the database could not be repaired")
    except BaseException:
        fresh.close()
        new.unlink(missing_ok=True)
        raise
    fresh.close()
    return new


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
    `.before-repair-…`. Raises sqlite3.DatabaseError when a part cannot be read."""
    raw, path = _open(path), Path(path)
    try:
        # a bad page inside a table shows only once it is read: then the app would open without its data, or not at all
        new = None if _sound(raw) else _written_anew(raw, path)
    except (sqlite3.OperationalError, OSError):
        new = None                                       # no room for a second file: everything that is asked for may still be readable
    except sqlite3.Error:
        raw.close()
        raise
    if new:
        raw.close()
        old = path.with_name(f"{path.name}.before-repair-{time.strftime('%Y%m%d-%H%M%S')}")
        try:
            path.rename(old)
            try:
                new.rename(path)
            except OSError:
                old.rename(path)
                raise
        except OSError:
            new.unlink(missing_ok=True)                  # something else holds the file: go on with it as it is
        raw = _open(path)
    con = LockedConnection(raw)
    con.path = path
    return con


def row_to_state(r: sqlite3.Row) -> dict:
    d = dict(r)
    d["custom_algs"] = json.loads(d["custom_algs"])
    d["telemetry"] = json.loads(d["telemetry"])
    raw = d.pop("fsrs_json")
    d["fsrs"] = json.loads(raw) if raw else None
    return d
