"""Profiles: several sets of data on one computer. No accounts and no passwords, only files.

The database the app always had is the first profile ("Main") and is never moved. Every other profile is a database of
its own in a folder beside it, and a small JSON file there remembers the names and which one was open. The files in the
folder are what counts: a database the list does not know is offered again, and a broken list falls back to Main.

One connection object is shared by the whole app, so switching swaps what is inside it. A gate keeps that apart from
requests: each one holds it while it runs, and a switch waits until none does. The page sends the profile it was made
for with every request, and one that was made for another profile is refused.
"""
from __future__ import annotations

import asyncio
import json
import os
import re
import secrets
import sqlite3
import threading
import time
import unicodedata
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path

from fastapi import APIRouter, Body, HTTPException, Request
from starlette.concurrency import run_in_threadpool

from . import alg_moves
from .db import connect

MAIN = "main"
MAIN_NAME = "Main"
NAME_MOST = 40
WAIT = 5.0                  # seconds a switch waits for running requests; new ones are held meanwhile, so it is short
_ID = re.compile(r"[A-Za-z0-9_-]{1,64}\Z")                   # a file name and nothing else: no dots, no slashes
_GONE = re.compile(r"([A-Za-z0-9_-]{1,64}?)-(\d{14})-[0-9a-f]{4}\Z")        # a deleted one: id, when, and something random
ENDS = (".db", ".db-wal", ".db-shm", ".name")                # the files of one profile
_BIDI = set(range(0x202A, 0x202F)) | set(range(0x2066, 0x206A))
STALE = "Another profile has been opened since this page was loaded, so nothing was done. Reload the page."
RESTORED = "This profile was restored from a backup since this page was loaded, so nothing was done. Reload the page."
# these may take a long time and touch no profile
NO_DATABASE = ("/api/version", "/api/update/", "/api/eo/", "/api/inspect/", "/api/tools/xxcross", "/api/report")


class Gate:
    """Many requests at once, or one switch alone."""
    def __init__(self):
        self._cond, self._inside, self._switching = threading.Condition(), 0, False

    def enter(self) -> bool:
        with self._cond:
            if self._switching:
                return False
            self._inside += 1
            return True

    def leave(self) -> None:
        with self._cond:
            self._inside -= 1
            self._cond.notify_all()

    @contextmanager
    def alone(self, wait: float, mine: int = 0):
        """``mine``: how many of the requests inside are the caller's own, for one that has to be alone."""
        with self._cond:
            until = time.monotonic() + wait
            while self._switching:                            # one switch at a time
                if mine or not self._cond.wait(until - time.monotonic()) and time.monotonic() >= until:
                    raise TimeoutError
            self._switching = True                            # nobody new comes in from here on
            while self._inside > mine:
                left = until - time.monotonic()
                if left <= 0:
                    self._switching = False
                    self._cond.notify_all()
                    raise TimeoutError
                self._cond.wait(left)
        try:
            yield
        finally:
            with self._cond:
                self._switching = False
                self._cond.notify_all()


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


LOOK = ("theme", "tone-dark", "tone-light", "contrast", "textSize", "lang")           # what a new profile takes along


def clean_name(value) -> str:
    """A name as typed, without control characters and needless spaces. It is only ever shown, never a file name."""
    if not isinstance(value, str):
        raise HTTPException(422, "type a name")
    kept = "".join(c for c in value if c.isspace() or unicodedata.category(c) not in ("Cc", "Cs") and ord(c) not in _BIDI)
    name = " ".join(kept.split())
    if not 1 <= len(name) <= NAME_MOST:
        raise HTTPException(422, f"a name has 1 to {NAME_MOST} characters")
    return name


def places(main_path: Path) -> tuple[Path, Path]:
    """The folder and the list for this main database. Only user.db uses the plain names, so that an experiment with
    another database in the same folder never sees, opens or removes the real profiles."""
    s = stem(main_path)
    return main_path.parent / f"{s}profiles", main_path.parent / f"{s}profiles.json"


def stem(main_path: Path) -> str:
    """What the names of the files beside this main database begin with."""
    return "" if main_path.name == "user.db" else main_path.stem + "."


class Profiles:
    def __init__(self, con, opened):
        self.con, self.opened = con, opened                   # opened(): what the app does with a database it has just got
        self.main_path = Path(con.path)
        self.folder, self.listing = places(self.main_path)
        self.open_id = MAIN
        self.gate, self.lock = Gate(), threading.RLock()
        self.unopened = None                                  # the profile that could not be opened at the start

    # ---------------- the files ----------------
    def path(self, pid: str) -> Path:
        return self.main_path if pid == MAIN else self.folder / f"{pid}.db"

    def ids(self) -> list[str]:
        try:
            found = sorted(p.stem for p in self.folder.glob("*.db") if p.is_file() and p.suffix == ".db")
        except OSError:
            found = []
        return [MAIN] + [i for i in found if _ID.match(i) and i != MAIN]

    def _parse(self) -> dict | None:
        """The list, {} when there is none, None when it cannot be read."""
        try:
            data = json.loads(self.listing.read_text("utf-8"))
        except FileNotFoundError:
            return {}
        except (OSError, ValueError, RecursionError):
            return None
        return data if isinstance(data, dict) and isinstance(data.get("profiles", {}), dict) else None

    def read(self) -> dict:
        data = self._parse() or {}
        entries = {k: v for k, v in data.get("profiles", {}).items() if isinstance(v, dict)}
        return {"current": data.get("current") if isinstance(data.get("current"), str) else MAIN, "profiles": entries}

    def write(self, data: dict) -> None:
        self.listing.parent.mkdir(parents=True, exist_ok=True)
        if self._parse() is None:                             # kept, not written over: its names may still be wanted
            os.replace(self.listing, self.listing.with_name(f"{self.listing.name}.broken-{secrets.token_hex(3)}"))
        temp = self.listing.with_name(self.listing.name + ".tmp")
        with open(temp, "w", encoding="utf-8") as f:
            json.dump({"version": 1, **data}, f, indent=1)
            f.flush()
            os.fsync(f.fileno())
        os.replace(temp, self.listing)

    def name(self, pid: str, data: dict | None = None) -> str:
        entry = (data or self.read())["profiles"].get(pid, {})
        said = entry.get("name")
        if not said and pid != MAIN:                          # the list is lost: the file beside the database still knows
            try:
                said = (self.folder / f"{pid}.name").read_text("utf-8")
            except (OSError, ValueError):
                said = None
        try:
            return clean_name(said)
        except HTTPException:
            return MAIN_NAME if pid == MAIN else f"Found profile {pid[-4:]}"

    def _free_name(self, name: str, but: str | None = None) -> None:
        data = self.read()
        if any(self.name(i, data).casefold() == name.casefold() for i in self.ids() if i != but):
            raise HTTPException(422, "another profile already has that name")

    def _count(self, pid: str) -> int | None:
        """How many solves it holds, or None for a file that cannot be read."""
        if pid == self.open_id:
            return self.con.execute("SELECT COUNT(*) FROM solves").fetchone()[0]
        if not self.path(pid).is_file():
            return None
        raw = None
        try:
            raw = sqlite3.connect(str(self.path(pid)))
            raw.execute("PRAGMA query_only=1")
            return raw.execute("SELECT COUNT(*) FROM solves").fetchone()[0]
        except sqlite3.Error:
            return None
        finally:
            if raw:
                raw.close()

    # ---------------- restores ----------------
    def mark(self) -> str:
        """What a page is made for and sends back: the profile, and which restore of it. The database keeps the latter."""
        with self.con.locked():
            row = self.con.execute("SELECT value FROM settings WHERE key='restored'").fetchone()
            return f"{self.open_id}.{row['value'].strip(chr(34))}" if row else self.open_id

    @staticmethod
    def renew_mark(con) -> None:
        """After a restore: ids may now mean other solves, so pages made before it are refused."""
        con.execute("INSERT INTO settings(key,value) VALUES('restored',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
                    (json.dumps(secrets.token_hex(8)),))

    # ---------------- what you can do ----------------
    def listed(self) -> dict:
        with self.lock:
            data = self.read()
            rows = [{"id": i, "name": self.name(i, data), "main": i == MAIN, "solves": self._count(i),
                     "last": data["profiles"].get(i, {}).get("last")} for i in self.ids()]
            return {"open": self.open_id, "profiles": rows, "removed": self.removed()}

    def create(self, name) -> str:
        name = clean_name(name)
        with self.lock:
            self._free_name(name)
            self.folder.mkdir(parents=True, exist_ok=True)
            pid = "p" + secrets.token_hex(6)
            new = connect(self.path(pid))
            try:
                # the look you have now, and whether updates install by themselves, which is about this computer
                prefs = self.con.execute("SELECT value FROM settings WHERE key='prefs'").fetchone()
                look = {k: v for k, v in json.loads(prefs["value"]).items() if k in LOOK} if prefs else {}
                with new:
                    if look:
                        new.execute("INSERT INTO settings(key,value) VALUES('prefs',?)", (json.dumps(look),))
                    self._carry(self._auto_update(self.con), new)
                    alg_moves.mark_done(new)          # nothing in it was chosen from an older list
            finally:
                new.close()
            (self.folder / f"{pid}.name").write_text(name, "utf-8")
            data = self.read()
            data["profiles"][pid] = {"name": name, "last": None}
            self.write(data)
            return pid

    def rename(self, pid: str, name) -> None:
        name = clean_name(name)
        with self.lock:
            self._known(pid)
            self._free_name(name, but=pid)
            data = self.read()
            data["profiles"].setdefault(pid, {})["name"] = name
            if pid != MAIN:
                (self.folder / f"{pid}.name").write_text(name, "utf-8")
            self.write(data)

    def remove(self, pid: str) -> str:
        """Moves the files into profiles/removed. Nothing is erased."""
        with self.lock:
            self._known(pid)
            if pid == MAIN:
                raise HTTPException(409, "the first profile cannot be deleted")
            if pid == self.open_id:
                raise HTTPException(409, "switch to another profile before deleting this one")
            away = self.folder / "removed"
            away.mkdir(parents=True, exist_ok=True)
            new = f"{pid}-{datetime.now():%Y%m%d%H%M%S}-{secrets.token_hex(2)}"
            moved = []
            try:
                for end in ENDS:
                    old = self.folder / (pid + end)
                    if old.exists():
                        os.replace(old, away / (new + end))
                        moved.append((old, away / (new + end)))
            except OSError:
                for old, there in reversed(moved):
                    os.replace(there, old)
                raise HTTPException(409, "the file is in use, perhaps by a second copy of the app; nothing was deleted")
            data = self.read()
            data["profiles"].pop(pid, None)
            self.write(data)
            return new

    def _gone(self) -> dict[str, Path]:
        """The deleted profiles: file name without its ending -> database. A link is not one of ours."""
        try:
            found = sorted((self.folder / "removed").glob("*.db"), reverse=True)
        except OSError:
            found = []
        return {f.stem: f for f in found if _GONE.match(f.stem) and f.is_file() and not f.is_symlink()}

    def removed(self) -> list[dict]:
        """What can be brought back, the newest first."""
        with self.lock:
            out = []
            for key, file in self._gone().items():
                try:
                    name = clean_name(file.with_suffix(".name").read_text("utf-8"))
                except (OSError, ValueError, HTTPException):
                    name = f"Found profile {key.partition('-')[0][-4:]}"
                stamp = _GONE.match(key)[2]
                try:
                    when = datetime.strptime(stamp, "%Y%m%d%H%M%S").isoformat()
                except ValueError:
                    when = None
                out.append({"key": key, "name": name, "when": when})
            return sorted(out, key=lambda x: x["when"] or "", reverse=True)

    def bring_back(self, key: str) -> str:
        """Moves a deleted profile's files to where they were. Its name gets a number if another one has it by now."""
        with self.lock:
            if key not in self._gone():
                raise HTTPException(404, "there is no such deleted profile")
            name = next(x["name"] for x in self.removed() if x["key"] == key)
            pid, away = _GONE.match(key)[1], self.folder / "removed"
            if any((self.folder / (pid + end)).exists() for end in ENDS):
                pid = "p" + secrets.token_hex(6)
            data, plain, n = self.read(), name[:NAME_MOST - 4], 2
            taken = {self.name(i, data).casefold() for i in self.ids()}
            while name.casefold() in taken:
                name, n = f"{plain} {n}", n + 1
            moved = []
            try:
                for end in ENDS:
                    old = away / (key + end)
                    if old.exists():
                        os.replace(old, self.folder / (pid + end))
                        moved.append((old, self.folder / (pid + end)))
            except OSError:
                for old, there in reversed(moved):
                    os.replace(there, old)
                raise HTTPException(409, "the file is in use, so nothing was changed")
            (self.folder / f"{pid}.name").write_text(name, "utf-8")
            data["profiles"][pid] = {"name": name, "last": None}
            self.write(data)
            return pid

    def _known(self, pid: str) -> None:
        if pid not in self.ids():
            raise HTTPException(404, "there is no such profile")

    @staticmethod
    def _auto_update(con):
        row = con.execute("SELECT value FROM settings WHERE key='auto_update'").fetchone()
        return row["value"] if row else None

    @staticmethod
    def _carry(value, con) -> None:
        if value is None:
            con.execute("DELETE FROM settings WHERE key='auto_update'")
        else:
            con.execute("INSERT INTO settings(key,value) VALUES('auto_update',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", (value,))

    def open(self, pid: str, carry: bool = True) -> None:
        with self.lock:
            self._known(pid)
            if pid == self.open_id:
                return
            try:
                with self.gate.alone(WAIT):
                    self._swap(pid, carry)
            except TimeoutError:
                raise HTTPException(409, "the app is still busy with something; try again in a moment")

    def _swap(self, pid: str, carry: bool) -> None:
        broken = HTTPException(409, "that profile's file cannot be read, so nothing was changed")
        try:
            new = connect(self.path(pid))
        except (sqlite3.Error, OSError):
            raise broken
        with self.con.locked():                               # a write that is running finishes first
            old_id, keep = self.open_id, self._auto_update(self.con)
            try:
                if carry:
                    with new:
                        self._carry(keep, new)
                self.con.replace_with(new)
                self.open_id = pid
                self.opened()
            except Exception:
                if self.open_id == pid:
                    self.con.replace_with(connect(self.path(old_id)))
                    self.open_id = old_id
                    self.opened()
                else:
                    new.close()
                raise broken
        data = self.read()
        for i in (old_id, pid):
            data["profiles"].setdefault(i, {"name": self.name(i, data)})["last"] = _now()
        data["current"] = pid
        try:
            self.write(data)
        except OSError:
            pass                                              # it is open; only the memory of it for next time is lost

    def resume(self) -> None:
        """At the start: the profile that was open last, or Main if anything is wrong with it."""
        current = self.read()["current"]
        if current == MAIN:
            return
        if current in self.ids():
            try:
                return self.open(current, carry=False)
            except HTTPException:
                pass
        self.unopened = {"name": self.name(current) if _ID.match(current) else current[:NAME_MOST], "main": self.name(MAIN)}


class ProfileGate:
    """Holds the gate for every request that uses the database, and refuses a page made for another profile."""
    def __init__(self, app, profiles: Profiles):
        self.app, self.profiles = app, profiles

    async def __call__(self, scope, receive, send):
        path = scope.get("path", "")
        if scope["type"] != "http" or not path.startswith("/api/") or path.startswith(NO_DATABASE):
            return await self.app(scope, receive, send)
        managing = path == "/api/profiles" or path.startswith("/api/profiles/")     # a switch must not wait for itself
        if not managing:
            while not self.profiles.gate.enter():
                await asyncio.sleep(.01)
        try:
            mark = (await run_in_threadpool(self.profiles.mark)).encode()
            sent = dict(scope["headers"]).get(b"x-profile")
            if sent and sent != mark:
                restored = sent.partition(b".")[0] == mark.partition(b".")[0]
                await send({"type": "http.response.start", "status": 409,
                            "headers": [(b"content-type", b"application/json"), (b"x-profile-stale", b"restore" if restored else b"1")]})
                return await send({"type": "http.response.body", "body": json.dumps({"detail": RESTORED if restored else STALE}).encode()})

            async def named(message):
                if message["type"] == "http.response.start":
                    message = {**message, "headers": [*message.get("headers", []), (b"x-profile", mark)]}
                await send(message)
            await self.app(scope, receive, named)
        finally:
            if not managing:
                self.profiles.gate.leave()


def _router(p: Profiles) -> APIRouter:
    api = APIRouter()

    def own_page(request: Request) -> None:
        """A custom header forces a CORS preflight, so another website cannot switch profiles from a browser."""
        if request.headers.get("x-cfop") != "1":
            raise HTTPException(403, "not allowed")

    @api.get("/api/profiles")
    def listed():
        out = p.listed()
        if p.unopened:                                        # said once, to the first page that asks
            out["unopened"], p.unopened = p.unopened, None
        return out

    @api.post("/api/profiles")
    def create(body: dict = Body(...)):
        return {"id": p.create(body.get("name"))}

    @api.put("/api/profiles/{pid}")
    def rename(pid: str, body: dict = Body(...)):
        p.rename(pid, body.get("name"))
        return p.listed()

    @api.post("/api/profiles/{pid}/open")
    def switch(pid: str, request: Request):
        own_page(request)
        p.open(pid)
        return {"open": p.open_id}

    @api.post("/api/profiles/removed/{key}")
    def bring_back(key: str):
        p.bring_back(key)
        return p.listed()

    @api.delete("/api/profiles/{pid}")
    def remove(pid: str):
        p.remove(pid)
        return p.listed()

    return api


def install(app, con, opened) -> Profiles:
    profiles = Profiles(con, opened)
    app.add_middleware(ProfileGate, profiles=profiles)
    app.include_router(_router(profiles))
    app.state.profiles = profiles
    profiles.resume()
    return profiles
