"""The outermost layer of the server: who may ask, and the files of the app, straight from memory.

The app is some 250 small files, and each one used to pass every layer and every route before it was found, which was most
of the time a start took. Here a file costs one look at the disk, to see whether it changed."""
from __future__ import annotations

import hashlib
import json
import re
from pathlib import Path
from urllib.parse import urlsplit

from fastapi.responses import JSONResponse

HOSTS = {"127.0.0.1", "localhost", "testserver"}
# pywebview runs its own calls through eval, hence unsafe-eval; nothing else may come from outside or stand in the page itself
POLICY = ("default-src 'self'; script-src 'self' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; "
          "object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'")
SAFE = [(b"content-security-policy", POLICY.encode()), (b"x-content-type-options", b"nosniff"), (b"referrer-policy", b"no-referrer")]
# written out, because Windows lets other programs change what it says about a file ending
TYPES = {".html": b"text/html; charset=utf-8", ".js": b"text/javascript; charset=utf-8", ".css": b"text/css; charset=utf-8",
         ".json": b"application/json", ".svg": b"image/svg+xml", ".ico": b"image/x-icon"}


_HALF = re.compile(rb"\\u[dD][89a-fA-F]")


async def _whole(receive):
    """The body of a request, with half an emoji (a name cut in the middle of one) put right: the database cannot hold half a letter,
    and neither can an answer. Everything else comes through as it is."""
    parts, more = [], True
    while more:
        message = await receive()
        if message["type"] != "http.request":
            return receive, message
        parts.append(message.get("body", b""))
        more = message.get("more_body", False)
    body = b"".join(parts)
    if _HALF.search(body):
        try:
            body = json.dumps(json.loads(body), ensure_ascii=False).encode("utf-8", "replace")
        except (ValueError, RecursionError):
            pass                                                # not JSON: the page it is for says so
    return receive, {"type": "http.request", "body": body, "more_body": False}


def _host(value: str) -> str | None:
    try:
        return urlsplit(f"//{value}").hostname
    except ValueError:
        return None


class Front:
    def __init__(self, app, web: Path):
        self.app, self.web, self.kept = app, Path(web).resolve(), {}

    def _file(self, path: str):
        """(mark, body, etag, type) of a file of the app, or None for anything else."""
        name = path.lstrip("/") or "index.html"
        if name not in self.kept:
            if any(c in name for c in "\\:\0") or ".." in name:
                return None
            file = (self.web / name).resolve()
            if file.suffix not in TYPES or not file.is_relative_to(self.web) or not file.is_file():
                return None
            if file.relative_to(self.web).as_posix() != name:            # Windows knows a file by many spellings; one is kept
                return None
        else:
            file = self.kept[name][0]
        st = file.stat()
        mark, had = (st.st_mtime_ns, st.st_size), self.kept.get(name)
        if had is None or had[1] != mark:
            body = file.read_bytes()
            had = self.kept[name] = (file, mark, body, b'"' + hashlib.blake2b(body, digest_size=12).hexdigest().encode() + b'"')
        return had

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        headers = {}
        for k, v in scope["headers"]:
            headers.setdefault(k, v.decode("latin-1"))
        if not self._allowed(scope, headers):
            return await JSONResponse({"detail": "not allowed"}, 403)(scope, receive, send)
        if scope["method"] in ("GET", "HEAD") and not scope["path"].startswith("/api/") and b"range" not in headers:
            try:
                found = self._file(scope["path"])
            except (OSError, ValueError):
                found = None                                 # the plain way says what is wrong with it
            if found:
                return await self._send(scope, send, headers, found)

        if scope["method"] not in ("GET", "HEAD"):
            rest, first = await _whole(receive)

            async def receive():
                nonlocal first
                if first is not None:
                    message, first = first, None
                    return message
                return await rest()

        async def safe(message):
            if message["type"] == "http.response.start":
                message = {**message, "headers": [*message.get("headers", []), *SAFE]}
            await send(message)
        await self.app(scope, receive, safe)

    @staticmethod
    def _allowed(scope, headers) -> bool:
        """The server listens on this computer only, yet any website open in a browser could still send it something. So a request must be
        meant for this computer by name (a foreign name that points here is refused), and one that changes data must not come from another site."""
        host, origin = headers.get(b"host", ""), headers.get(b"origin")
        if _host(host) not in HOSTS:
            return False
        return scope["method"] in ("GET", "HEAD") or not (headers.get(b"sec-fetch-site") in ("cross-site", "same-site")
                                                          or origin is not None and origin != f"{scope['scheme']}://{host}")

    @staticmethod
    async def _send(scope, send, headers, found):
        file, _, body, etag = found
        same = etag.decode() in headers.get(b"if-none-match", "")
        # the browser asks each time whether a file changed, so an update never runs half old and half new
        out = [(b"etag", etag), (b"cache-control", b"no-cache"), *SAFE]
        if not same:
            out += [(b"content-type", TYPES[file.suffix]), (b"content-length", str(len(body)).encode())]
        await send({"type": "http.response.start", "status": 304 if same else 200, "headers": out})
        await send({"type": "http.response.body", "body": b"" if same or scope["method"] == "HEAD" else body})
