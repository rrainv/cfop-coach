"""Backups that make themselves, and starting again from nothing.

A backup is the same JSON as the downloaded one, one file for the open profile, in a folder beside the main database. The
newest ten of each profile are kept, and a second copy can go to a folder the user chooses, which belongs to the computer and
not to a profile. The last of each of ten days stays as well, so that many in one day do not push out the days before.
The factory reset empties the main database and removes the other profiles, by default after copying them.

Only files whose names are the app's own are ever removed, and nothing is removed through a link.

Wiring in app.main: ``backup_api.install(app, keeper, export_all, restore_backup)`` before the "/" mount."""
from __future__ import annotations

import hashlib
import json
import logging
import os
import platform
import re
import secrets
import shutil
import sqlite3
import tempfile
import threading
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path

from fastapi import APIRouter, Body, HTTPException, Request

from . import profiles

KEEP = 10                                    # the newest backups of each profile, and the last one of as many days
COPY_WAIT = 4                                # seconds "Back up now" waits for the second copy, to tell how it went
QUIET = {"plan_version", "restored", "prefs", "auto_update"}      # settings the app writes by itself
EVERY = timedelta(hours=24)
FIRST, AGAIN = 60, 3600                      # seconds after the start, and between looks
SUBFOLDER = "Cubing Atlas backups"
PHRASE = "DELETE EVERYTHING"
_NAME = re.compile(r"([A-Za-z0-9_-]{1,64})-([0-9]{8}-[0-9]{6})(?:-[0-9a-f]{4})?\.json")
_STAMP = "%Y%m%d-%H%M%S"
_LINKS = (0xA0000003, 0xA000000C)            # Windows: a junction and a symbolic link

_installed = None


def maybe_backup() -> None:
    """What the timer calls: a backup of the open profile, if it is due. Never raises."""
    if _installed:
        _installed.maybe_backup()


def _computer() -> str:
    """The name of this computer, as a folder name. One in other letters gets a mark, or two such computers would share a folder."""
    name, plain = platform.node(), _plain_computer()
    return plain if name.isascii() else f"{plain}-{hashlib.sha256(name.encode('utf-8', 'replace')).hexdigest()[:6]}"


def _plain_computer() -> str:
    """The folder before 0.13, when names were only cleaned."""
    return re.sub(r"[^A-Za-z0-9_-]+", "-", platform.node()).strip("-")[:40] or "computer"


def _is_link(path: Path) -> bool:
    try:
        return path.is_symlink() or getattr(os.lstat(path), "st_reparse_tag", 0) in _LINKS
    except OSError:
        return False


def _real_folder(path: Path) -> bool:
    return path.is_dir() and not _is_link(path)


def _inside(folder: Path) -> list[Path]:
    """What a folder holds, or nothing for a link, a file or a folder that cannot be read."""
    try:
        return list(folder.iterdir()) if _real_folder(folder) else []
    except OSError:
        return []


def _delete(path: Path, failed: list) -> bool:
    try:
        path.unlink(missing_ok=True)
        return True
    except OSError:
        failed.append(path.name)
        return False


def _drop_if_empty(folder: Path) -> None:
    try:
        if _real_folder(folder):
            folder.rmdir()
    except OSError:
        pass                                  # something else is in it, and stays


def _found(folder: Path, profile: str) -> list[tuple[str, int, str]]:
    """(time in the name, time of the file, name) of a profile's backups, newest first."""
    out = []
    for f in folder.iterdir() if folder.is_dir() else []:
        m = _NAME.fullmatch(f.name)
        if m and m[1] == profile and f.is_file() and not _is_link(f):
            out.append((m[2], f.stat().st_mtime_ns, f.name))
    return sorted(out, reverse=True)


def _when(stamp: str) -> datetime | None:
    try:
        return datetime.strptime(stamp, _STAMP).replace(tzinfo=timezone.utc)      # so a journey does not mix them up
    except ValueError:
        return None


def _write(folder: Path, profile: str, text: str) -> str:
    """A new backup file, whole or not at all. Returns its name."""
    handle, temp = tempfile.mkstemp(prefix="writing-", suffix=".tmp", dir=folder)
    try:
        with open(handle, "w", encoding="utf-8") as f:
            f.write(text)
            f.flush()
            os.fsync(f.fileno())
        json.loads(Path(temp).read_text("utf-8"))
        stem = f"{profile}-{datetime.now(timezone.utc):{_STAMP}}"
        name = stem + ".json"
        while (folder / name).exists():
            name = f"{stem}-{secrets.token_hex(2)}.json"
        os.replace(temp, folder / name)
        return name
    finally:
        Path(temp).unlink(missing_ok=True)


def _prune(folder: Path, profile: str, keep: set) -> None:
    found, days = _found(folder, profile), {}
    for stamp, _, name in found:
        days.setdefault(stamp[:8], name)
    keep = {*keep, *(name for _, _, name in found[:KEEP]), *list(days.values())[:KEEP]}
    for _, _, name in found:
        if name not in keep:
            try:
                (folder / name).unlink()
            except OSError:
                pass                          # next time


def _untouched(data: dict) -> bool:
    """Nothing of the user's own: no case that was ever rated, chosen or changed, no setting, and nothing in the other tables."""
    if any(rows for t, rows in data.items() if isinstance(rows, list) and t not in ("case_state", "settings")):
        return False
    if any(r["key"] not in QUIET and not r["key"].startswith("alg_lists") for r in data["settings"]):
        return False
    return all(_blank(r) for r in data["case_state"])


def _blank(r: dict) -> bool:
    """A case nothing was ever done with. The app adds such a row for every case it knows by itself."""
    return (r.get("status") == "unseen" and not r.get("reps") and r.get("custom_algs") == "[]" and not r.get("active_alg")
            and r.get("comfort") == 3)


def _content(data: dict) -> dict:
    """What a backup says, without when it was made and the mark a restore leaves."""
    out = json.loads(json.dumps(data))
    out.pop("exported", None)
    out.pop("profile", None)
    out["settings"] = [r for r in out.get("settings") or [] if r.get("key") != "restored"]
    out["case_state"] = [r for r in out.get("case_state") or [] if not _blank(r)]
    return out


class Backups:
    def __init__(self, app, keeper: profiles.Profiles, export, restore, join=None):
        self.app, self.keeper, self.export, self.restore, self.join = app, keeper, export, restore, join
        self.lock = threading.RLock()
        self._solves = {}                     # (path, size, time) -> solves in that file
        self._names = {}                      # the same -> name of the profile it came from
        self._copies = threading.Lock()       # guards the two below
        self._waiting = None                  # (profile, text) the second folder should get next
        self._copying = None                  # the thread that writes there

    # ---------------- the places, beside the main database ----------------
    def _beside(self, name: str) -> Path:
        main = self.keeper.main_path
        return main.parent / (profiles.stem(main) + name)

    @property
    def folder(self) -> Path:
        return self._beside("backups")

    @property
    def setting(self) -> Path:
        return self._beside("backups.json")

    def chosen(self) -> dict:
        """The second folder and what went wrong with it last: {"folder", "problem"}."""
        try:
            data = json.loads(self.setting.read_text("utf-8"))
            return {k: data[k] if isinstance(data.get(k), str) else "" for k in ("folder", "problem")}
        except (OSError, ValueError, AttributeError, RecursionError):
            return {"folder": "", "problem": ""}

    def _remember(self, folder: str, problem: str) -> None:
        temp = self.setting.with_name(self.setting.name + ".tmp")
        with open(temp, "w", encoding="utf-8") as f:
            json.dump({"folder": folder, "problem": problem}, f)
            f.flush()
            os.fsync(f.fileno())
        os.replace(temp, self.setting)

    # ---------------- writing ----------------
    def _data(self) -> dict:
        with self.keeper.con.locked():        # one moment of the data, not a write half done
            return {**self.export(), "profile": self.keeper.name(self.keeper.open_id)}

    def write_now(self, data: dict | None = None, prune: bool = True) -> str:
        """A backup of the open profile. Raises OSError and the like when it cannot be saved."""
        with self.lock:
            data = data or self._data()
            profile, text = self.keeper.open_id, json.dumps(data)
            self.folder.mkdir(parents=True, exist_ok=True)
            name = _write(self.folder, profile, text)
            st = (self.folder / name).stat()
            self._solves[str(self.folder / name), st.st_size, st.st_mtime_ns] = len(data["solves"])
            if prune:
                _prune(self.folder, profile, {name})
            self._copy_later(profile, text)
            return name

    def _copy_later(self, profile: str, text: str) -> None:
        """In a thread of its own: a network drive that does not answer must not hold up the app."""
        if not self.chosen()["folder"]:
            return
        with self._copies:
            self._waiting = (profile, text)
            if not self._copying:
                self._copying = threading.Thread(target=self._copy_all_waiting, daemon=True)
                self._copying.start()

    def _copy_all_waiting(self) -> None:
        while True:
            with self._copies:
                job, self._waiting = self._waiting, None
                if not job:
                    self._copying = None
                    return
            try:
                self._copy(*job)
            except Exception:
                logging.warning("the second copy failed", exc_info=True)

    def wait_for_copy(self, seconds: float) -> None:
        thread = self._copying
        if thread:
            thread.join(seconds)

    def _copy(self, profile: str, text: str) -> None:
        """The second copy. A failure is remembered, and the backup beside the database still counts."""
        chosen = self.chosen()
        folder = chosen["folder"]
        if not folder:
            return
        problem = ""
        try:
            if not Path(folder).is_dir():
                problem = f"The second copy was not saved, because the folder {folder} cannot be found."
            else:
                sub = Path(folder) / SUBFOLDER
                sub.mkdir(exist_ok=True)      # never the chosen folder itself
                sub = sub / _computer()       # two computers may share one cloud folder; each keeps to its own part
                sub.mkdir(exist_ok=True)
                name = _write(sub, profile, text)
                _prune(sub, profile, {name})
        except (OSError, ValueError):
            problem = f"The second copy could not be written to the folder {folder}."
        with self.lock:
            now = self.chosen()               # another folder may have been chosen meanwhile, or the app reset
            if now["folder"] == folder and now["problem"] != problem:
                try:
                    self._remember(folder, problem)
                except OSError:
                    logging.warning("the backup setting could not be saved", exc_info=True)

    def due(self, data: dict) -> bool:
        if _untouched(data):
            return False
        now = datetime.now(timezone.utc)      # one from the future, after the clock was put right, does not count
        found = [(made, name) for stamp, _, name in _found(self.folder, self.keeper.open_id) if (made := _when(stamp)) and made <= now]
        if not found:
            return True
        return now - found[0][0] >= EVERY and not self._holds(found[0][1], _content(data))

    def _holds(self, name: str, content: dict) -> bool:
        try:
            return _content(json.loads((self.folder / name).read_text("utf-8"))) == content
        except (OSError, ValueError, AttributeError, TypeError, RecursionError):
            return False

    def maybe_backup(self) -> None:
        """Takes the gate as a request does, so it never runs across a switch, a restore or a reset. Never raises."""
        gate = self.keeper.gate
        try:
            for _ in range(600):
                if gate.enter():
                    break
                time.sleep(.1)
            else:
                return
            try:
                with self.lock:
                    data = self._data()
                    if self.due(data):
                        self.write_now(data)
            finally:
                gate.leave()
        except Exception:
            logging.warning("the automatic backup failed", exc_info=True)

    def before_restore(self) -> None:
        """Saves what there is, unless a backup has it already: you may try one backup after another.
        None is removed here, or the next one you want to try could be gone."""
        try:
            with self.lock:
                data = self._data()
                content = _content(data)
                if not any(self._holds(name, content) for _, _, name in _found(self.folder, self.keeper.open_id)):
                    self.write_now(data, prune=False)
        except Exception:
            logging.warning("no backup before a restore", exc_info=True)
            raise HTTPException(409, "A backup of your current data could not be saved first, so nothing was changed.")

    # ---------------- reading ----------------
    def _count(self, path: Path, st) -> int | None:
        key = (str(path), st.st_size, st.st_mtime_ns)
        if key not in self._solves:
            try:
                data = json.loads(path.read_text("utf-8"))
                self._solves[key] = len(data["solves"])
                self._names[key] = str(data.get("profile") or "")[:60]
            except (OSError, ValueError, KeyError, TypeError, RecursionError):
                self._solves[key] = None
        return self._solves[key]

    def listed(self) -> dict:
        with self.lock:
            rows = []
            for stamp, _, name in _found(self.folder, self.keeper.open_id):
                st, made = (self.folder / name).stat(), _when(stamp)
                rows.append({"name": name, "profile": self.keeper.open_id, "when": made.astimezone().isoformat() if made else "",
                             "size": st.st_size, "solves": self._count(self.folder / name, st)})
            chosen = self.chosen()
            return {"folder": str(self.folder), "second": chosen["folder"], "problem": chosen["problem"], "backups": rows}

    def read(self, name: str) -> dict:
        m = _NAME.fullmatch(name)
        path = self.folder / name
        if not m or m[1] != self.keeper.open_id or not path.is_file() or _is_link(path):
            raise HTTPException(404, "there is no such backup")
        try:
            data = json.loads(path.read_text("utf-8"))
        except (OSError, ValueError, RecursionError):
            data = None
        if not isinstance(data, dict):
            raise HTTPException(422, "this backup file cannot be read; nothing was changed")
        return data

    # ---------------- other computers that share the second folder ----------------
    def others(self) -> list[dict]:
        """The newest backup of each profile of every other computer there, newest first."""
        folder, out = self.chosen()["folder"], []
        for sub in _inside(Path(folder) / SUBFOLDER) if folder else []:
            if sub.name == _computer() or not _real_folder(sub):
                continue
            newest = {}
            for f in _inside(sub):
                m = _NAME.fullmatch(f.name)
                if m and f.is_file() and not _is_link(f) and (m[1] not in newest or (m[2], f.name) > newest[m[1]]):
                    newest[m[1]] = (m[2], f.name)
            for profile, (stamp, name) in newest.items():
                made, st = _when(stamp), (sub / name).stat()
                solves = self._count(sub / name, st)
                said = self._names.get((str(sub / name), st.st_size, st.st_mtime_ns))
                out.append({"computer": sub.name, "name": name, "when": made.astimezone().isoformat() if made else "", "solves": solves,
                            "profile": said or ("Main" if profile == profiles.MAIN else "another profile")})
        return sorted(out, key=lambda r: r["when"], reverse=True)

    def read_other(self, computer, name) -> dict:
        if not any((r["computer"], r["name"]) == (computer, name) for r in self.others()):
            raise HTTPException(404, "there is no such backup")
        try:
            data = json.loads((Path(self.chosen()["folder"]) / SUBFOLDER / computer / name).read_text("utf-8"))
        except (OSError, ValueError, RecursionError):
            data = None
        if not isinstance(data, dict):
            raise HTTPException(422, "this backup file cannot be read; nothing was changed")
        return data

    def choose(self, path) -> None:
        if not isinstance(path, str):
            raise HTTPException(422, "Choose a folder, or leave it empty.")
        if path:
            chosen = Path(path)
            try:
                if not chosen.is_absolute() or not chosen.is_dir():
                    raise HTTPException(422, "Type the full path of a folder that exists.")
                if os.path.normcase(chosen.resolve()) == os.path.normcase(self.folder.resolve()):
                    raise HTTPException(422, "That is where the backups already are. Choose another folder.")
                with tempfile.TemporaryFile(dir=chosen):
                    pass
            except (OSError, ValueError):
                raise HTTPException(422, "The app cannot write to that folder.")
        with self.lock:
            try:
                self._remember(path, "")
            except (OSError, UnicodeError):
                raise HTTPException(409, "The folder could not be saved.")

    # ---------------- factory reset ----------------
    def reset(self, keep: bool) -> dict:
        p = self.keeper
        busy = HTTPException(409, "the app is still busy with something; try again in a moment")
        with p.lock:                          # before the gate, as a switch does
            try:
                with p.gate.alone(profiles.WAIT, mine=1), self.lock:
                    return self._reset(keep)
            except TimeoutError:
                raise busy

    def _reset(self, keep: bool) -> dict:
        p = self.keeper
        elsewhere = self.chosen()["folder"]
        kept = self._copy_all() if keep else ""
        note = f" Copies of everything are in {kept}." if keep else ""
        try:
            if p.open_id != profiles.MAIN:
                p._swap(profiles.MAIN, carry=False)
            self._empty_main()
        except Exception:
            logging.warning("the reset could not start", exc_info=True)
            raise HTTPException(409, "The data could not be cleared, so nothing was deleted." + note)
        failed = []
        try:
            p.opened()                        # what a new database gets
            p.unopened = None
            self._remove_profiles(failed)
            for f in (self.setting, self.setting.with_name(self.setting.name + ".tmp")):
                _delete(f, failed)
            if not keep:
                self._remove_saved(failed)
            _drop_if_empty(p.folder)
            self._solves.clear()
            self._shrink(failed)
            self._remove_errors(failed)       # last, so that what went wrong above leaves no file either
        except Exception:
            logging.warning("the reset stopped half way", exc_info=True)
            raise HTTPException(409, "The reset stopped half way. Close the app, open it and try again." + note)
        if failed:
            raise HTTPException(409, f"Not everything could be deleted: {', '.join(failed[:5])}. "
                                     "Close any other copy of the app and try again." + note)
        return {"kept": kept} if keep else {"kept": "", "elsewhere": elsewhere}

    def _lists(self) -> list[Path]:
        """The profiles list and what is left of writing it."""
        listing = self.keeper.listing
        ours = re.compile(re.escape(listing.name) + r"(\.tmp|\.broken-[0-9a-f]{6})?")
        return [f for f in _inside(listing.parent) if ours.fullmatch(f.name) and f.is_file()]

    def _copy_all(self) -> str:
        """Every profile and the list, laid out as they are now. All of it or nothing."""
        p = self.keeper
        base = target = self._beside(f"before-reset-{datetime.now():{_STAMP}}")
        made = False
        try:
            while target.exists():
                target = base.with_name(f"{base.name}-{secrets.token_hex(2)}")
            target.mkdir()
            made = True
            for pid in p.ids():
                source = p.path(pid)
                copy = target / source.relative_to(p.main_path.parent)
                copy.parent.mkdir(exist_ok=True)
                if not source.is_file():
                    raise OSError(f"{source.name} is missing")
                old = sqlite3.connect(str(source))
                try:
                    new = sqlite3.connect(str(copy))
                    try:
                        old.backup(new)
                    finally:
                        new.close()
                finally:
                    old.close()
                said = p.folder / f"{pid}.name"
                if pid != profiles.MAIN and said.is_file():
                    shutil.copyfile(said, copy.with_suffix(".name"))
            for f in self._lists():
                shutil.copyfile(f, target / f.name)
        except (OSError, sqlite3.Error, ValueError):
            logging.warning("the copies before a reset failed", exc_info=True)
            if made:
                shutil.rmtree(target, ignore_errors=True)        # made just now, by us
            raise HTTPException(409, "A copy of every profile could not be saved first, so nothing was changed.")
        return str(target)

    def _empty_main(self) -> None:
        con = self.keeper.con
        with con:
            tables = [r[0] for r in con.execute("SELECT name FROM sqlite_master WHERE type='table'")]
            for t in sorted(tables, key=lambda t: t == "sqlite_sequence"):       # the counters last
                con.execute('DELETE FROM "' + t.replace('"', '""') + '"')
            self.keeper.renew_mark(con)

    def _remove_profiles(self, failed: list) -> None:
        p = self.keeper
        for f in self._lists():
            _delete(f, failed)
        if _is_link(p.folder):
            failed.append(f"{p.folder.name} (a link)")
            return
        for pid in p.ids()[1:]:
            if _delete(p.folder / f"{pid}.db", failed):          # its other files only once it is gone
                for end in (".db-wal", ".db-shm", ".db-journal", ".name"):
                    _delete(p.folder / (pid + end), failed)
        for f in _inside(p.folder):                              # left over from profiles that are gone
            if re.fullmatch(r"p[0-9a-f]{12}(\.db-wal|\.db-shm|\.db-journal|\.name)", f.name) and not (p.folder / f"{f.name[:13]}.db").exists():
                _delete(f, failed)

    def _remove_saved(self, failed: list) -> None:
        """Backups, deleted profiles and the copies of earlier resets."""
        p = self.keeper
        for f in _inside(self.folder):
            if _NAME.fullmatch(f.name) or re.fullmatch(r"writing-\w+\.tmp", f.name):
                _delete(f, failed)
        _drop_if_empty(self.folder)
        removed = p.folder / "removed"
        if not _is_link(p.folder):
            for f in _inside(removed):
                if re.fullmatch(r"[A-Za-z0-9_-]+-[0-9]{14}-[0-9a-f]{4}(\.db|\.db-wal|\.db-shm|\.name)", f.name):
                    _delete(f, failed)
            _drop_if_empty(removed)
        aside = re.compile(r"(%s|[A-Za-z0-9_-]{1,64}\.db)\.(broken|before-repair)-[0-9]{8}-[0-9]{6}(-wal|-shm)?" % re.escape(p.main_path.name))
        for folder in (p.main_path.parent, p.folder):            # databases that were damaged once
            if not _is_link(folder):
                for f in _inside(folder):
                    if aside.fullmatch(f.name) and (folder == p.folder or f.name.startswith(p.main_path.name + ".")):
                        _delete(f, failed)
        ours = re.compile(re.escape(self._beside("before-reset-").name) + r"[0-9]{8}-[0-9]{6}(-[0-9a-f]{4})?")
        db = r"(\.db|\.db-wal|\.db-shm|\.name)"
        main, listing = re.escape(p.main_path.name), re.escape(p.listing.name)
        top = re.compile(rf"{main}(-wal|-shm)?|{listing}(\.tmp|\.broken-[0-9a-f]{{6}})?")
        for old in _inside(p.main_path.parent):
            if not ours.fullmatch(old.name) or not _real_folder(old):
                continue
            for f in _inside(old):
                if top.fullmatch(f.name):
                    _delete(f, failed)
            sub = old / p.folder.name
            for f in _inside(sub):
                if re.fullmatch("[A-Za-z0-9_-]{1,64}" + db, f.name):
                    _delete(f, failed)
            _drop_if_empty(sub)
            _drop_if_empty(old)

    def _shrink(self, failed: list) -> None:
        """So that deleted data does not stay in the file or its log."""
        con = self.keeper.con
        try:
            with con.locked():
                con.commit()
                con.execute("VACUUM")
                if con.execute("PRAGMA wal_checkpoint(TRUNCATE)").fetchone()[0]:
                    failed.append("old data inside the database file")
        except sqlite3.Error:
            logging.warning("the database could not be compacted", exc_info=True)
            failed.append("old data inside the database file")

    def _remove_errors(self, failed: list) -> None:
        log = getattr(self.app.state, "error_log", None)
        if log:
            with log._lock:
                _delete(log.file, failed)
                _delete(log.file.with_suffix(".tmp"), failed)


def _router(b: Backups) -> APIRouter:
    api = APIRouter()

    def own_page(request: Request) -> None:
        if request.headers.get("x-cfop") != "1":               # see app.profiles
            raise HTTPException(403, "not allowed")

    @api.get("/api/backups")
    def listed():
        return b.listed()

    @api.post("/api/backups")
    def make(request: Request):
        own_page(request)
        try:
            b.write_now()
        except (OSError, ValueError):
            logging.warning("a backup could not be saved", exc_info=True)
            raise HTTPException(409, "The backup could not be saved. Check that there is room on the disk.")
        b.wait_for_copy(COPY_WAIT)
        return b.listed()

    @api.post("/api/backups/{name}/restore")
    def restore(name: str, request: Request):
        own_page(request)
        data = b.read(name)                                     # read before anything can be pruned
        return b.restore(data, b.before_restore)

    @api.get("/api/backups/others")
    def others():
        try:
            return b.others()
        except (OSError, ValueError):                           # a drive that went away while it was read
            return []

    @api.post("/api/backups/join")
    def join(request: Request, body: dict = Body(...)):
        """{data: a backup} or {computer, name}: adds what only that backup has; with {look: true} it only says how much."""
        own_page(request)
        data = body["data"] if isinstance(body.get("data"), dict) else b.read_other(body.get("computer"), body.get("name"))
        return b.join(data, b.before_restore, body.get("look") is True)

    @api.put("/api/backups/folder")
    def folder(request: Request, body: dict = Body(...)):
        own_page(request)
        b.choose(body.get("path"))
        return b.listed()

    @api.post("/api/reset")
    def reset(request: Request, body: dict = Body(...)):
        own_page(request)
        phrase, keep = body.get("phrase"), body.get("keep", True)
        if not isinstance(phrase, str) or phrase.strip().upper() != PHRASE:
            raise HTTPException(422, f"Type {PHRASE} to confirm.")
        if not isinstance(keep, bool):
            raise HTTPException(422, "keep must be true or false")
        return b.reset(keep)

    return api


def _timer() -> None:
    time.sleep(FIRST)
    while True:
        maybe_backup()
        time.sleep(AGAIN)


def install(app, keeper: profiles.Profiles, export, restore, join=None) -> Backups:
    """``export()``: the backup of the open profile. ``restore(data, first)``: replaces it, calling ``first`` just before.
    ``join(data, first, look)``: adds what only ``data`` has."""
    global _installed
    _installed = Backups(app, keeper, export, restore, join)
    app.include_router(_router(_installed))
    app.state.backups = _installed

    @app.on_event("startup")
    def start():
        if not os.environ.get("CFOP_NO_BACKUP"):
            threading.Thread(target=_timer, daemon=True).start()

    return _installed
