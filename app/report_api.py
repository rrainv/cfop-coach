"""Bug reports and ideas, by the user's own email.

The app sends nothing itself: the page shows the report, and the user copies it or opens it in their mail program.
What failed is kept in a small file beside the database, so a report written after a restart still has it. Names of
folders and of the Windows user are taken out before anything is stored.

Wiring in app.main: ``report_api.install(app, folder)`` before the "/" mount."""
from __future__ import annotations

import logging
import os
import platform
import re
import sys
import threading
import traceback
from datetime import datetime
from pathlib import Path
from urllib.parse import quote

from fastapi import APIRouter, Body, HTTPException, Request

from version import VERSION

ADDRESS = "htdglr4x1@mozmail.com"
KEEP = 40_000                 # characters of log on the disk
SHOW = 6_000                  # and in a report: the newest part
LINK = 1_900                  # Windows cuts a mailto link at about 2,000 characters
KINDS = {"bug": "Bug report", "idea": "Suggestion"}


def scrub(text: str) -> str:
    """The text without the user's name: home folders become ~, in either way of writing a path."""
    homes = {str(Path.home()), os.environ.get("USERPROFILE") or ""}
    for home in sorted(filter(lambda h: len(h) > 3, homes), key=len, reverse=True):
        path = r"[\\/]+".join(re.escape(p) for p in re.split(r"[\\/]+", home))
        text = re.sub(path + r"(?![\w.-])", "~", text, flags=re.I)
    text = re.sub(r"(?i)([\\/]users[\\/]+)[^\\/\r\n\"<>|:]+(?=[\\/])", r"\1~", text)          # with a folder after it a name may have any letter
    return re.sub(r"(?i)([a-z]:[\\/]+users[\\/]+)[^\\/\r\n\"'<>|:~]+", r"\1~", text)


class Log:
    """The last errors, newest at the end. Never raises: a full disk must not turn one error into two."""

    def __init__(self, file: Path) -> None:
        self.file, self._lock = file, threading.Lock()

    def read(self) -> str:
        try:
            return self.file.read_text("utf-8", errors="replace")
        except OSError:
            return ""

    def add(self, where: str, text: str) -> None:
        text = scrub(text).strip()[-4000:]
        entry = f"[{datetime.now():%Y-%m-%d %H:%M:%S}] {VERSION} {scrub(where)}\n{text}\n\n"
        with self._lock:
            old = self.read()
            if old.endswith(entry[21:]):                       # the same again at once, as from a page that keeps asking
                return
            new = self.file.with_suffix(".tmp")
            try:
                new.write_bytes((old + entry)[-KEEP:].encode("utf-8", "replace"))
                os.replace(new, self.file)                     # whole or not at all
            except OSError:
                pass

    def tail(self) -> str:
        text = self.read().strip()
        if len(text) <= SHOW:
            return text
        cut = text[-SHOW:]
        at = cut.find("\n[")
        return cut[at + 1:] if at >= 0 else cut


class _Handler(logging.Handler):
    def __init__(self, log: Log) -> None:
        super().__init__(logging.WARNING)
        self.log = log

    def emit(self, record: logging.LogRecord) -> None:
        try:
            self.log.add(f"{record.levelname.lower()} {record.name}", self.format(record))
        except Exception:                                      # logging must not break what it watches
            pass


class Watch:
    """Notes every request that ends in an unexpected error, and lets the error go on as before."""

    def __init__(self, app, log: Log) -> None:
        self.app, self.log = app, log

    async def __call__(self, scope, receive, send):
        try:
            await self.app(scope, receive, send)
        except Exception:
            if scope["type"] == "http":
                self.log.add(f"server {scope['method']} {scope['path']}", traceback.format_exc())
            raise


def _system() -> str:
    build = sys.getwindowsversion().build if os.name == "nt" else 0
    return f"Windows {'11' if build >= 22000 else '10'} ({build})" if build else platform.system()


def _open(link: str) -> None:
    os.startfile(link)


def mail_link(kind: str, body: str, message: str = "", copied: bool = False) -> tuple[str, bool]:
    """The mailto link, and whether the whole text fitted. When not, it has the message alone, if that fits, and asks
    for the copied report to be pasted, if it was copied."""
    start = f"mailto:{ADDRESS}?subject={quote(f'Cubing Atlas {VERSION}: {KINDS[kind]}')}&body="
    paste = "The report is copied. Paste it here with Ctrl+V." if copied else ""
    texts = [body, "\n\n".join(filter(None, (message, paste))), paste]
    links = [start + quote(t.replace("\n", "\r\n"), errors="replace") for t in texts]
    at = next(i for i, x in enumerate(links) if len(x) <= LINK)
    return links[at], at == 0


def install(app, folder: Path) -> Log:
    log, router = Log(Path(folder) / "errors.log"), APIRouter()
    root = logging.getLogger()
    if not root.handlers:
        root.addHandler(logging.StreamHandler())               # with a handler of our own, Python stops printing warnings
    root.addHandler(_Handler(log))
    app.add_middleware(Watch, log=log)

    def own_page(request: Request) -> None:
        if request.headers.get("x-cfop") != "1":               # see _own_page in app.main
            raise HTTPException(403, "not allowed")

    @router.get("/api/report")
    def report():
        return {"address": ADDRESS, "version": VERSION, "system": _system(), "log": log.tail()}

    @router.post("/api/report/error")
    def page_error(request: Request, body: dict = Body(...)):
        """An error in the page: {where, text}."""
        own_page(request)
        log.add("page " + str(body.get("where") or "")[:80], str(body.get("text") or "")[:4000])
        return {"ok": True}

    @router.post("/api/report/mail")
    def mail(request: Request, body: dict = Body(...)):
        """Opens the user's mail program with the report: {kind, text, message, copied}. Nothing is sent before
        they press Send there."""
        own_page(request)
        kind, text = body.get("kind"), str(body.get("text") or "").strip()
        if kind not in KINDS or not text or len(text) > 30_000:
            raise HTTPException(422, "check what was sent")
        link, whole = mail_link(kind, text, str(body.get("message") or "").strip(), body.get("copied") is True)
        try:
            _open(link)
        except (OSError, AttributeError):
            raise HTTPException(409, "No mail program opened.")
        return {"whole": whole}

    app.include_router(router)
    return log
